const express = require("express");
const axios = require("axios");
const pdf = require("pdf-parse");
require("dotenv").config();

const { procesarMensaje } = require("./gemini");
const {
  guardarPedido,
  actualizarPedido,
  obtenerConversacion,
  guardarConversacion,
  obtenerPedidos
} = require("./firebase");
const { generarLinkPago } = require("./mercadopago");

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const CONFIG = {
  token: process.env.WHATSAPP_TOKEN,
  phoneId: process.env.PHONE_NUMBER_ID,
  verifyToken: process.env.WEBHOOK_VERIFY_TOKEN,
  adminNumber: "542804308136",
  mpToken: process.env.MP_ACCESS_TOKEN
};

// --- Webhook Verification ---
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === CONFIG.verifyToken) {
    console.log("Webhook verified");
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

// --- WhatsApp Webhook ---
app.post("/webhook", async (req, res) => {
  res.sendStatus(200);

  try {
    const { body } = req;
    if (body.object !== "whatsapp_business_account") return;

    const message = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (!message) return;

    let from = message.from;
    if (from.startsWith("549")) from = "54" + from.substring(3);

    const contactName = body.entry?.[0]?.changes?.[0]?.value?.contacts?.[0]?.profile?.name || "Cliente";

    const conversation = await obtenerConversacion(from) || {
      estado: "esperando_archivo",
      archivo: null,
      nombre: contactName
    };

    // Handling Media (Documents/Images)
    if (["document", "image"].includes(message.type)) {
      const media = message[message.type];
      const buffer = await downloadMedia(media.id);

      let pageCount = null;
      if (media.mime_type === "application/pdf") {
        try {
          const data = await pdf(buffer);
          pageCount = data.numpages;
        } catch (e) {
          console.error("PDF parse error:", e);
        }
      }

      const analysis = await procesarMensaje({
        tipo: "analizar_archivo",
        buffer,
        mimeType: media.mime_type,
        fileName: media.filename || "archivo",
        conv: conversation,
        paginasForzadas: pageCount
      });

      conversation.archivo = {
        id: media.id,
        nombre: media.filename || "archivo",
        mime: media.mime_type,
        paginas: analysis.paginas || 1,
        buffer: buffer.toString("base64")
      };
      conversation.estado = "preguntando_color";

      await guardarConversacion(from, conversation);
      await sendMessage(from, analysis.respuesta);
      await sendButtons(from, "¿Cómo querés imprimirlo?", [
        { id: "color", title: "🎨 Color" },
        { id: "bn", title: "⬛ Blanco y negro" }
      ]);
      return;
    }

    // Process Text/Button Interactions
    let input = "";
    if (message.type === "text") input = message.text.body.toLowerCase().trim();
    else if (message.type === "interactive") {
      input = message.interactive?.button_reply?.id || message.interactive?.list_reply?.id || "";
    }

    switch (conversation.estado) {
      case "preguntando_color":
        const isColor = input.includes("color");
        const isBN = input.includes("blanco") || input.includes("negro") || input === "bn";

        if (!isColor && !isBN) {
          return await sendButtons(from, "¿Color o blanco y negro?", [
            { id: "color", title: "🎨 Color" },
            { id: "bn", title: "⬛ Blanco y negro" }
          ]);
        }

        conversation.color = isColor ? "color" : "bn";
        conversation.estado = "preguntando_tamaño";
        await guardarConversacion(from, conversation);
        await sendMessage(from, `Perfecto, ${isColor ? "color 🎨" : "B&N ⬛"}. ¿Qué tamaño necesitás?`);
        await sendSizeList(from);
        break;

      case "preguntando_tamaño":
        const sizes = ["a4", "a3", "legal", "foto_10x15", "foto_13x18"];
        const selectedSize = sizes.find(s => input.includes(s));

        if (!selectedSize) return await sendSizeList(from);

        conversation.tamaño = selectedSize.toUpperCase();
        conversation.estado = "preguntando_copias";
        await guardarConversacion(from, conversation);
        await sendMessage(from, `Tamaño ${conversation.tamaño} ✅ ¿Cuántas copias necesitás? (Escribí el número)`);
        break;

      case "preguntando_copias":
        const copies = parseInt(input.replace(/\D/g, ""));
        if (!copies || copies < 1) return await sendMessage(from, "Escribí un número de copias válido.");

        const { unitPrice, total } = calculatePrice(conversation.tamaño, conversation.color, conversation.archivo.paginas, copies);

        const paymentLink = await generarLinkPago({
          titulo: `Impresión ${conversation.tamaño} × ${copies} cop.`,
          monto: total,
          telefono: from
        });

        conversation.precio = { unitPrice, total };
        conversation.linkPago = paymentLink;
        conversation.estado = "esperando_pago";
        conversation.copias = copies;

        const pedidoId = await guardarPedido({
          cliente: { nombre: contactName, telefono: from },
          archivo: conversation.archivo,
          config: { color: conversation.color, tamaño: conversation.tamaño, copias: copies },
          precio: { unitario: unitPrice, total },
          linkPago: paymentLink,
          estado: "esperando_pago",
          creadoEn: new Date().toISOString()
        });

        conversation.pedidoId = pedidoId;
        await guardarConversacion(from, conversation);
        await sendMessage(from, buildResumen(conversation));
        break;

      case "esperando_pago":
        if (/pagu[eé]|pagué|listo/.test(input)) {
          await sendMessage(from, "Estamos verificando tu pago. En breve te avisamos 🖨️");
          await sendMessage(CONFIG.adminNumber, `Aviso de pago: ${contactName} (${from})`);
        }
        break;

      default:
        await sendMessage(from, `¡Hola ${contactName}! Mandame el archivo que querés imprimir 📎`);
    }

  } catch (err) {
    console.error("Webhook error:", err);
  }
});

// --- Mercado Pago Webhook ---
app.post("/mp-webhook", async (req, res) => {
  res.sendStatus(200);
  try {
    const { type, data } = req.body;
    if (type !== "payment") return;

    const { data: payment } = await axios.get(
      `https://api.mercadopago.com/v1/payments/${data.id}`,
      { headers: { Authorization: `Bearer ${CONFIG.mpToken}` } }
    );

    if (payment.status === "approved") {
      const phone = payment.external_reference;
      const conversation = await obtenerConversacion(phone);
      if (conversation && conversation.estado === "esperando_pago") {
        await finalizePayment(conversation, phone, data.id, payment.transaction_amount);
      }
    }
  } catch (err) {
    console.error("MP Webhook error:", err);
  }
});

async function finalizePayment(conv, phone, paymentId, amount) {
  conv.estado = "pagado";
  await guardarConversacion(phone, conv);
  await actualizarPedido(conv.pedidoId, {
    estado: "pagado",
    pagoId: paymentId,
    impresoLocal: false
  });

  await sendMessage(phone, `¡Pago confirmado! $${amount}. Ya estamos preparando tu pedido.`);
  await sendMessage(CONFIG.adminNumber, `💰 Pago: ${conv.nombre} ($${amount})`);
}

// --- Dashboard ---
app.get("/", async (req, res) => {
  const pedidos = await obtenerPedidos();
  res.send(renderDashboard(pedidos));
});

app.post("/admin/actualizar-pedido", async (req, res) => {
  const { id, nuevoEstado } = req.body;
  await actualizarPedido(id, { estado: nuevoEstado });
  res.redirect("/");
});

// --- API Agents ---
app.get("/api/pedidos-pendientes", async (req, res) => {
  const pedidos = await obtenerPedidos();
  res.json(pedidos.filter(p => p.estado === "listo_para_imprimir" && !p.impresoLocal));
});

app.post("/api/marcar-impreso", async (req, res) => {
  await actualizarPedido(req.body.id, {
    impresoLocal: true,
    estado: "listo",
    impresoEn: new Date().toISOString()
  });
  res.json({ ok: true });
});

// --- Helpers ---
async function downloadMedia(id) {
  const { data: { url } } = await axios.get(`https://graph.facebook.com/v18.0/${id}`, {
    headers: { Authorization: `Bearer ${CONFIG.token}` }
  });
  const { data } = await axios.get(url, {
    headers: { Authorization: `Bearer ${CONFIG.token}` },
    responseType: "arraybuffer"
  });
  return Buffer.from(data);
}

async function sendMessage(to, text) {
  await axios.post(`https://graph.facebook.com/v18.0/${CONFIG.phoneId}/messages`, {
    messaging_product: "whatsapp", to, type: "text", text: { body: text }
  }, { headers: { Authorization: `Bearer ${CONFIG.token}` } });
}

async function sendButtons(to, body, buttons) {
  await axios.post(`https://graph.facebook.com/v18.0/${CONFIG.phoneId}/messages`, {
    messaging_product: "whatsapp", to, type: "interactive",
    interactive: {
      type: "button",
      body: { text: body },
      action: { buttons: buttons.map(b => ({ type: "reply", reply: { id: b.id, title: b.title } })) }
    }
  }, { headers: { Authorization: `Bearer ${CONFIG.token}` } });
}

async function sendSizeList(to) {
  await axios.post(`https://graph.facebook.com/v18.0/${CONFIG.phoneId}/messages`, {
    messaging_product: "whatsapp", to, type: "interactive",
    interactive: {
      type: "list", body: { text: "Seleccioná el tamaño de hoja:" },
      action: {
        button: "Ver tamaños",
        sections: [{
          title: "Disponibles",
          rows: [
            { id: "a4", title: "A4" }, { id: "a3", title: "A3" }, { id: "legal", title: "Legal" }
          ]
        }]
      }
    }
  }, { headers: { Authorization: `Bearer ${CONFIG.token}` } });
}

function calculatePrice(size, color, pages, copies) {
  const rates = { A4: { bn: 100, color: 350 }, A3: { bn: 180, color: 600 }, LEGAL: { bn: 120, color: 400 } };
  const unitPrice = rates[size]?.[color] || rates.A4[color];
  return { unitPrice, total: unitPrice * pages * copies };
}

function buildResumen(conv) {
  return `📋 *PEDIDO CONFIRMADO*\nArchivo: ${conv.archivo.nombre}\nConfig: ${conv.tamaño} / ${conv.color}\nCopias: ${conv.copias}\nTotal: *$${conv.precio.total}*\n\nLink de pago: ${conv.linkPago}`;
}

function renderDashboard(pedidos) {
  return `<html><body style="font-family:sans-serif; background:#121212; color:white; padding:40px;">
    <h1>🖨️ PrintBot Dashboard</h1>
    <table border="1" style="width:100%; border-collapse:collapse;">
      <tr style="background:#222"><th>Cliente</th><th>Archivo</th><th>Estado</th><th>Acciones</th></tr>
      ${pedidos.map(p => `<tr>
        <td>${p.cliente.nombre}</td>
        <td>${p.archivo.nombre}</td>
        <td>${p.estado}</td>
        <td>
          <form method="POST" action="/admin/actualizar-pedido">
            <input type="hidden" name="id" value="${p.id}">
            <select name="nuevoEstado">
              <option value="esperando_pago">Pendiente</option>
              <option value="listo_para_imprimir">Aprobar Impresión</option>
            </select>
            <button>Actualizar</button>
          </form>
        </td>
      </tr>`).join("")}
    </table>
  </body></html>`;
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// ============================================================
// PrintBot Real — Servidor Principal
// Express + WhatsApp Cloud API Webhook
// ============================================================
require("dotenv").config();
const express = require("express");
const axios   = require("axios");
const { procesarMensaje } = require("./gemini");
const pdf = require("pdf-parse");
const { guardarPedido, actualizarPedido, obtenerConversacion, guardarConversacion, obtenerPedidos } = require("./firebase");
const { generarLinkPago } = require("./mercadopago");
const { imprimirArchivo } = require("./printer");

const app  = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const WHATSAPP_TOKEN    = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID   = process.env.PHONE_NUMBER_ID;
const VERIFY_TOKEN      = process.env.WEBHOOK_VERIFY_TOKEN;
const ADMIN_NUMBER      = "542804308136"; // Tu número configurado

// ── VERIFICACIÓN DEL WEBHOOK (Meta lo llama 1 vez al registrar) ──────────────
app.get("/webhook", (req, res) => {
  const mode      = req.query["hub.mode"];
  const token     = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("✅ Webhook verificado");
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

// ── RECIBIR MENSAJES DE WHATSAPP ─────────────────────────────────────────────
app.post("/webhook", async (req, res) => {
  res.sendStatus(200); // siempre responder 200 rápido a Meta

  try {
    const body = req.body;
    if (body.object !== "whatsapp_business_account") return;

    const entry   = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value   = changes?.value;
    if (!value?.messages) return;

    const msg    = value.messages[0];
    let from     = msg.from;           // número del cliente ej: 549111234567

    // Normalización para Argentina (Meta suele enviar 549... pero espera 54... en el envío)
    if (from.startsWith("549")) {
      from = "54" + from.substring(3);
    }

    const nombre = value.contacts?.[0]?.profile?.name || "Cliente";

    console.log(`📲 Mensaje de ${nombre} (${from}):`, msg.type);

    // Cargar historial de conversación desde Firebase
    console.log(`🔍 Buscando conversación para ${from}...`);
    const conv = await obtenerConversacion(from) || {
      estado: "esperando_archivo",  // estados: esperando_archivo | preguntando_color | preguntando_tamaño | preguntando_copias | esperando_pago | pagado
      archivo: null,
      color: null,
      tamaño: null,
      copias: null,
      precio: null,
      linkPago: null,
      nombre,
    };
    conv.nombre = nombre;
    console.log(`📌 Estado actual: ${conv.estado}`);

    // ── RECIBIR ARCHIVO ──────────────────────────────────────────────────────
    if (["document", "image"].includes(msg.type)) {
      console.log(`📎 Procesando archivo recibido...`);
      if (conv.estado !== "esperando_archivo") {
        console.log(`⚠️ Advertencia: Recibido archivo en estado ${conv.estado}. Forzando reinicio de flujo.`);
        conv.estado = "esperando_archivo";
      }

      const media = msg[msg.type];
      const mediaId  = media.id;
      const mimeType = media.mime_type;
      const fileName = media.filename || `archivo.${mimeType.split("/")[1]}`;

      console.log(`📥 Descargando archivo ${fileName} (ID: ${mediaId})...`);

      // Descargar archivo de Meta
      const fileBuffer = await descargarMedia(mediaId);
      console.log(`✅ Archivo descargado. Tamaño: ${fileBuffer.length} bytes`);

      let paginasContadas = null;
      if (mimeType === "application/pdf") {
        try {
          const data = await pdf(fileBuffer);
          paginasContadas = data.numpages;
          console.log(`📄 PDF Parse detectó: ${paginasContadas} páginas`);
        } catch (e) {
          console.error("Error al parsear PDF:", e);
        }
      }

      console.log(`🤖 Analizando con Gemini...`);
      // Analizar el archivo con Gemini
      const analisis = await procesarMensaje({
        tipo: "analizar_archivo",
        buffer: fileBuffer,
        mimeType,
        fileName,
        conv,
        paginasForzadas: paginasContadas,
      });
      console.log(`✅ Análisis completado:`, analisis);

      conv.archivo = {
        id: mediaId,
        nombre: fileName,
        mime: mimeType,
        paginas: analisis.paginas || 1,
        tieneColor: analisis.tieneColor,
        buffer: fileBuffer.toString("base64"), // guardamos para imprimir después
      };
      conv.estado = "preguntando_color";

      console.log(`💾 Guardando conversación...`);
      await guardarConversacion(from, conv);

      console.log(`📤 Enviando respuesta al cliente...`);
      await enviarMensaje(from, analisis.respuesta);

      // Notificar al admin
      await enviarMensaje(ADMIN_NUMBER, `📎 *Nuevo archivo:* ${nombre} (${from}) envió "${fileName}" (${analisis.paginas} pág).`);

      // Enviar botones de respuesta rápida
      await enviarBotones(from,
        `¿Cómo querés imprimirlo?`,
        [
          { id: "color",    title: "🎨 Color" },
          { id: "bn",       title: "⬛ Blanco y negro" },
        ]
      );
      return;
    }

    // ── PROCESAR RESPUESTAS DE TEXTO / BOTONES ───────────────────────────────
    let textoUsuario = "";
    if (msg.type === "text") {
      textoUsuario = msg.text.body.toLowerCase().trim();
    } else if (msg.type === "interactive") {
      // Respuesta a botón
      textoUsuario = msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id || "";
    }

    // ── FLUJO SEGÚN ESTADO ───────────────────────────────────────────────────

    // ESTADO: esperando color
    if (conv.estado === "preguntando_color") {
      const esColor = textoUsuario.includes("color") || textoUsuario === "color";
      const esBN    = textoUsuario.includes("blanco") || textoUsuario.includes("negro") || textoUsuario === "bn";
      if (!esColor && !esBN) {
        await enviarMensaje(from, "Por favor elegí una opción 👇");
        await enviarBotones(from, "¿Color o blanco y negro?", [
          { id: "color", title: "🎨 Color" },
          { id: "bn",    title: "⬛ Blanco y negro" },
        ]);
        return;
      }
      conv.color  = esColor ? "color" : "bn";
      conv.estado = "preguntando_tamaño";
      await guardarConversacion(from, conv);

      await enviarMensaje(from, `Perfecto, ${esColor ? "color 🎨" : "blanco y negro ⬛"}.\n\n¿Qué tamaño necesitás?`);
      await enviarListaTamaños(from);
      return;
    }

    // ESTADO: esperando tamaño
    if (conv.estado === "preguntando_tamaño") {
      const tamaños = { a4: "A4", a3: "A3", legal: "Legal", foto_10x15: "Foto 10x15", foto_13x18: "Foto 13x18" };
      const tam = tamaños[textoUsuario] || (
        textoUsuario.includes("a4") ? "A4" :
        textoUsuario.includes("a3") ? "A3" :
        textoUsuario.includes("legal") ? "Legal" :
        textoUsuario.includes("10x15") ? "Foto 10x15" :
        textoUsuario.includes("13x18") ? "Foto 13x18" : null
      );
      if (!tam) {
        await enviarMensaje(from, "Elegí el tamaño por favor 👇");
        await enviarListaTamaños(from);
        return;
      }
      conv.tamaño = tam;
      conv.estado = "preguntando_copias";
      await guardarConversacion(from, conv);
      await enviarMensaje(from, `Tamaño ${tam} ✅\n\n¿Cuántas copias necesitás? Escribí el número.`);
      return;
    }

    // ESTADO: esperando copias
    if (conv.estado === "preguntando_copias") {
      const num = parseInt(textoUsuario.replace(/\D/g, ""));
      if (!num || num < 1 || num > 10000) {
        await enviarMensaje(from, "Escribí un número de copias válido (ej: 1, 5, 50)");
        return;
      }
      conv.copias = num;

      // Calcular precio
      const { precioUnit, total } = calcularPrecio(conv.tamaño, conv.color, conv.archivo?.paginas || 1, num);
      conv.precio = { precioUnit, total };

      // Generar link de Mercado Pago
      const linkPago = await generarLinkPago({
        titulo: `Impresión ${conv.tamaño} ${conv.color === "color" ? "Color" : "B&N"} × ${num} cop.`,
        monto: total,
        descripcion: `Archivo: ${conv.archivo?.nombre} | ${conv.archivo?.paginas} pág × ${num} cop ${conv.color === "color" ? "color" : "B&N"} ${conv.tamaño}`,
        nombreCliente: nombre,
        telefono: from,
      });
      conv.linkPago = linkPago;
      conv.estado   = "esperando_pago";

      await guardarConversacion(from, conv);

      // Guardar pedido en Firebase
      const pedidoId = await guardarPedido({
        cliente: { nombre, telefono: from },
        archivo: { nombre: conv.archivo.nombre, paginas: conv.archivo.paginas, mime: conv.archivo.mime, buffer: conv.archivo.buffer },
        config:  { color: conv.color, tamaño: conv.tamaño, copias: num },
        precio:  { unitario: precioUnit, total },
        linkPago,
        estado: "esperando_pago",
        creadoEn: new Date().toISOString(),
      });
      conv.pedidoId = pedidoId;
      await guardarConversacion(from, conv);

      // Enviar resumen + link de pago
      const resumen = buildResumenPago(conv, precioUnit, total, linkPago);
      await enviarMensaje(from, resumen);
      return;
    }

    // ESTADO: esperando pago
    if (conv.estado === "esperando_pago") {
      // El cliente puede preguntar algo
      const resp = await procesarMensaje({
        tipo: "responder_consulta",
        texto: textoUsuario,
        conv,
      });
      await enviarMensaje(from, resp.respuesta);

      // Si el cliente manda "listo" o "pague" o "pagué"
      if (/pagu[eé]|pag[uo]|listo|pagado/.test(textoUsuario)) {
        await enviarMensaje(from, "✅ ¡Gracias! Estamos verificando tu pago. En cuanto se confirme, imprimimos y te avisamos 🖨️");
        await enviarMensaje(ADMIN_NUMBER, `💰 *Aviso de pago:* ${nombre} (${from}) dice que ya pagó $${conv.precio?.total}.`);
      }
      return;
    }

    // Sin archivo y sin estado claro → saludar
    if (conv.estado === "esperando_archivo") {
      await enviarMensaje(from,
        `¡Hola ${nombre}! 👋 Soy PrintBot, el sistema de impresión de la librería.\n\nMandame el archivo que querés imprimir (PDF, imagen, Word, etc.) y te ayudo con todo 📎`
      );
      return;
    }

  } catch (err) {
    console.error("Error en webhook:", err);
  }
});

// ── WEBHOOK DE MERCADO PAGO (confirmar pagos) ─────────────────────────────────
app.post("/mp-webhook", async (req, res) => {
  res.sendStatus(200);
  try {
    const { type, data } = req.body;
    if (type !== "payment") return;

    // Obtener datos del pago
    const pagoRes = await axios.get(
      `https://api.mercadopago.com/v1/payments/${data.id}`,
      { headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` } }
    );
    const pago = pagoRes.data;

    if (pago.status !== "approved") return;

    // Buscar pedido por external_reference (teléfono del cliente)
    const telefono    = pago.external_reference;
    const conv        = await obtenerConversacion(telefono);
    if (!conv || conv.estado !== "esperando_pago") return;

    ejecutarImpresion(conv, telefono, data.id, pago.transaction_amount);

  } catch (err) {
    console.error("Error MP webhook:", err);
  }
});

async function ejecutarImpresion(conv, telefono, pagoId, monto) {
  console.log(`💰 Pago aprobado de ${telefono}: $${monto}`);

  conv.estado   = "pagado";
  conv.pagoId   = pagoId;
  await guardarConversacion(telefono, conv);

  // ACTUALIZACIÓN: Marcamos como pagado, pero el admin debe dar el "Ok" para imprimir
  await actualizarPedido(conv.pedidoId, {
    estado: "pagado",
    pagoId: pagoId,
    impresoLocal: false
  });

  // Notificar al cliente
  await enviarMensaje(telefono,
    `✅ *¡Pago confirmado!* $${monto.toLocaleString("es-AR")}\n\n🖨️ Ya recibimos tu pedido. En breve el administrador lo enviará a la impresora y te avisaremos cuando esté listo 📦`
  );

  // Notificar al admin
  await enviarMensaje(ADMIN_NUMBER, `💰 *Pago confirmado:* ${conv.nombre} (${telefono}) pagó $${monto}. Pendiente de aprobación para imprimir.`);
}

// ── PANEL WEB (ver pedidos) ───────────────────────────────────────────────────
app.get("/", async (req, res) => {
  const pedidos = await obtenerPedidos();

  const rows = pedidos.map(p => {
    const statusColor = p.estado === 'pagado' || p.estado === 'imprimiendo' ? '#2ecc71' :
                       p.estado === 'esperando_pago' ? '#f1c40f' : '#3498db';

    return `
      <tr style="border-bottom: 1px solid #333;">
        <td style="padding: 12px;">${new Date(p.creadoEn).toLocaleString('es-AR')}</td>
        <td style="padding: 12px;"><b>${p.cliente.nombre}</b><br><small>${p.cliente.telefono}</small></td>
        <td style="padding: 12px;">${p.archivo.nombre}<br><small>${p.archivo.paginas} pág</small></td>
        <td style="padding: 12px;">${p.config.tamaño} / ${p.config.color === 'color' ? '🎨' : '⬛'}<br>${p.config.copias} cop.</td>
        <td style="padding: 12px;">$${p.precio.total}</td>
        <td style="padding: 12px;"><span style="background: ${statusColor}; color: #000; padding: 4px 8px; border-radius: 4px; font-weight: bold;">${p.estado.toUpperCase()}</span></td>
        <td style="padding: 12px;">
          ${p.estado === 'esperando_pago' ? `
            <form action="/admin/actualizar-pedido" method="POST" style="display:inline;">
              <input type="hidden" name="id" value="${p.id}">
              <input type="hidden" name="nuevoEstado" value="pagado_efectivo">
              <button type="submit" style="background:#2ecc71; border:none; padding:8px; cursor:pointer; border-radius:4px; font-weight:bold;">Cobré Efectivo</button>
            </form>
          ` : ''}
          ${p.estado === 'pagado' || p.estado === 'pagado_efectivo' ? `
            <form action="/admin/actualizar-pedido" method="POST" style="display:inline;">
              <input type="hidden" name="id" value="${p.id}">
              <input type="hidden" name="nuevoEstado" value="listo_para_imprimir">
              <button type="submit" style="background:#3498db; border:none; padding:10px 15px; cursor:pointer; border-radius:4px; font-weight:bold; color:white; box-shadow: 0 4px 6px rgba(0,0,0,0.3);">🚀 MANDAR A IMPRIMIR</button>
            </form>
          ` : ''}
          ${p.estado === 'listo_para_imprimir' ? `
            <span style="color: #3498db; font-weight: bold;">⏳ Enviando a PC...</span>
          ` : ''}
        </td>
      </tr>
    `;
  }).join('');

  res.send(`
    <html><head><title>PrintBot Dashboard</title>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
      body{font-family:sans-serif;padding:20px;background:#0f0f0f;color:#eee}
      h1{color:#25D366}
      table{width:100%; border-collapse:collapse; background:#1a1a1a; border-radius:8px; overflow:hidden}
      th{background:#222; text-align:left; padding:12px; color:#25D366}
      .card{background:#1a1a1a; padding:15px; border-radius:8px; margin-bottom:20px; border-left: 5px solid #25D366}
    </style>
    </head><body>
      <h1>🖨️ PrintBot Dashboard <small style="font-size: 0.5em; color: #777;">v2.1</small></h1>
      <div class="card">
        <b>Panel del Administrador</b><br>
        Gestioná tus pedidos aquí. Los pedidos en <span style="color: #2ecc71;">verde</span> ya están pagados y listos para enviar a la impresora.
      </div>

      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Cliente</th>
            <th>Archivo</th>
            <th>Config</th>
            <th>Total</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${rows.length > 0 ? rows : '<tr><td colspan="7" style="padding:20px; text-align:center;">No hay pedidos recientes</td></tr>'}
        </tbody>
      </table>

      <script>
        // Recargar cada 30 segundos
        setTimeout(() => location.reload(), 30000);
      </script>
    </body></html>
  `);
});

app.post("/admin/actualizar-pedido", async (req, res) => {
  const { id, nuevoEstado } = req.body;
  const pedidos = await obtenerPedidos();
  const pedido = pedidos.find(p => p.id === id);

  if (pedido) {
    if (nuevoEstado === "pagado_efectivo") {
      const conv = await obtenerConversacion(pedido.cliente.telefono);
      if (conv) {
        await ejecutarImpresion(conv, pedido.cliente.telefono, "EFECTIVO", pedido.precio.total);
      }
    } else {
      await actualizarPedido(id, { estado: nuevoEstado });
    }
  }

  res.redirect("/");
});

// ── API PARA EL AGENTE LOCAL (POLLING) ───────────────────────────────────────
app.get("/api/pedidos-pendientes", async (req, res) => {
  try {
    const pedidos = await obtenerPedidos();
    // AHORA SOLO filtramos los que el administrador aprobó manualmente
    const pendientes = pedidos.filter(p =>
      p.estado === "listo_para_imprimir" && !p.impresoLocal
    );
    res.json(pendientes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/marcar-impreso", async (req, res) => {
  const { id } = req.body;
  await actualizarPedido(id, {
    impresoLocal: true,
    estado: "listo",
    impresoEn: new Date().toISOString()
  });
  res.json({ ok: true });
});


// ── HELPERS ──────────────────────────────────────────────────────────────────

async function descargarMedia(mediaId) {
  // 1. Obtener URL del archivo
  const urlRes = await axios.get(
    `https://graph.facebook.com/v18.0/${mediaId}`,
    { headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` } }
  );
  const mediaUrl = urlRes.data.url;

  // 2. Descargar el archivo binario
  const fileRes = await axios.get(mediaUrl, {
    headers:      { Authorization: `Bearer ${WHATSAPP_TOKEN}` },
    responseType: "arraybuffer",
  });
  return Buffer.from(fileRes.data);
}

async function enviarMensaje(to, texto) {
  try {
    await axios.post(
      `https://graph.facebook.com/v18.0/${PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: texto },
      },
      { headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" } }
    );
  } catch (err) {
    if (err.response) {
      console.error("🔴 ERROR DE META:", JSON.stringify(err.response.data, null, 2));
    } else {
      console.error("❌ Error enviando mensaje:", err.message);
    }
    throw err;
  }
}

async function enviarBotones(to, cuerpo, botones) {
  await axios.post(
    `https://graph.facebook.com/v18.0/${PHONE_NUMBER_ID}/messages`,
    {
      messaging_product: "whatsapp",
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: cuerpo },
        action: {
          buttons: botones.map(b => ({
            type: "reply",
            reply: { id: b.id, title: b.title },
          })),
        },
      },
    },
    { headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" } }
  );
}

async function enviarListaTamaños(to) {
  await axios.post(
    `https://graph.facebook.com/v18.0/${PHONE_NUMBER_ID}/messages`,
    {
      messaging_product: "whatsapp",
      to,
      type: "interactive",
      interactive: {
        type: "list",
        body: { text: "Seleccioná el tamaño de hoja:" },
        action: {
          button: "Ver tamaños",
          sections: [{
            title: "Tamaños disponibles",
            rows: [
              { id: "a4",        title: "A4",         description: "21 × 29.7 cm (el más común)" },
              { id: "a3",        title: "A3",         description: "29.7 × 42 cm (doble A4)" },
              { id: "legal",     title: "Legal",      description: "21.6 × 35.6 cm" },
              { id: "foto_10x15",title: "Foto 10×15", description: "Tamaño foto estándar" },
              { id: "foto_13x18",title: "Foto 13×18", description: "Foto grande" },
            ],
          }],
        },
      },
    },
    { headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" } }
  );
}

function calcularPrecio(tamaño, color, paginas, copias) {
  const tabla = {
    "A4":       { bn: 100,  color: 350 },
    "A3":       { bn: 180,  color: 600 },
    "Legal":    { bn: 120,  color: 400 },
    "Foto 10x15": { bn: 200, color: 250 },
    "Foto 13x18": { bn: 300, color: 350 },
  };
  const precios = tabla[tamaño] || tabla["A4"];
  const precioUnit = color === "color" ? precios.color : precios.bn;
  const total = precioUnit * paginas * copias;
  return { precioUnit, total };
}

function buildResumenPago(conv, precioUnit, total, linkPago) {
  return (
    `📋 *RESUMEN DE TU PEDIDO*\n` +
    `────────────────────\n` +
    `📄 Archivo: ${conv.archivo.nombre}\n` +
    `📃 Páginas: ${conv.archivo.paginas}\n` +
    `🎨 Tipo: ${conv.color === "color" ? "Color" : "Blanco y negro"}\n` +
    `📐 Tamaño: ${conv.tamaño}\n` +
    `🔢 Copias: ${conv.copias}\n` +
    `────────────────────\n` +
    `💲 Precio por hoja: $${precioUnit.toLocaleString("es-AR")}\n` +
    `📊 ${conv.archivo.paginas} pág × ${conv.copias} cop × $${precioUnit} =\n` +
    `💰 *TOTAL: $${total.toLocaleString("es-AR")}*\n` +
    `────────────────────\n` +
    `💳 *Pagá con Mercado Pago:*\n` +
    `${linkPago}\n\n` +
    `También podés transferir al alias:\n` +
    `🏦 *almendra.2019*\n\n` +
    `Avisanos cuando pagues y enviamos a imprimir enseguida 🖨️`
  );
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🖨️ PrintBot escuchando en puerto ${PORT}`));

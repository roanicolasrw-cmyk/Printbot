// ============================================================
// claude.js — Agente IA con Anthropic
// ============================================================
const axios = require("axios");

const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY;

async function procesarMensaje({ tipo, buffer, mimeType, fileName, texto, conv }) {

  // ── ANALIZAR ARCHIVO ────────────────────────────────────────────────────────
  if (tipo === "analizar_archivo") {
    const esImagen = mimeType.startsWith("image/");
    const esPDF    = mimeType === "application/pdf";

    // Construir mensaje multimodal si es imagen
    const content = [];

    if (esImagen && buffer) {
      content.push({
        type: "image",
        source: {
          type:       "base64",
          media_type: mimeType,
          data:       buffer.toString("base64"),
        },
      });
    }

    content.push({
      type: "text",
      text: `Analizá este archivo para una librería/imprenta argentina.
Nombre: ${fileName}
Tipo: ${mimeType}
${esImagen ? "La imagen está adjunta arriba." : "Es un documento (no podés verlo directamente)."}

Respondé SOLO con JSON válido, sin markdown, así:
{
  "paginas": <número estimado de páginas>,
  "tieneColor": <true si tiene fotos/colores, false si es solo texto negro>,
  "respuesta": "<mensaje amigable en español para el cliente, máximo 2 líneas, mencioná el archivo y cuántas páginas detectaste>"
}

Para imágenes: tieneColor=true casi siempre. paginas=1.
Para PDFs de texto: tieneColor=false generalmente, estimá páginas por el tamaño.
Para documentos Word: estimá 1 página cada 30KB.`,
    });

    const res = await callClaude(content, "Sos el agente IA de una librería argentina. Respondés SOLO con JSON válido.");
    try {
      return JSON.parse(res);
    } catch {
      // Si falla el parse, retornar valores por defecto
      return {
        paginas: 1,
        tieneColor: esImagen,
        respuesta: `Recibí tu archivo "${fileName}" ✅\n¿Lo querés en color o blanco y negro?`,
      };
    }
  }

  // ── RESPONDER CONSULTA LIBRE ────────────────────────────────────────────────
  if (tipo === "responder_consulta") {
    const prompt = `Sos PrintBot, agente IA de una librería argentina. Hablás en español rioplatense, sos amable.
Estado actual del pedido:
- Archivo: ${conv.archivo?.nombre}
- Color: ${conv.color}
- Tamaño: ${conv.tamaño}
- Copias: ${conv.copias}
- Total: $${conv.precio?.total?.toLocaleString("es-AR")}
- Estado: ${conv.estado}
- Link pago: ${conv.linkPago}

El cliente dice: "${texto}"

Respondé brevemente (máximo 3 líneas). Si pregunta por el precio, confirmalo. 
Si dice que ya pagó, avisale que vas a verificar. Si pregunta cuándo estará listo, decí que 
depende de la cola pero que lo avisás por este chat. No inventes información.`;

    const respuesta = await callClaude([{ type: "text", text: prompt }]);
    return { respuesta };
  }
}

async function callClaude(content, systemPrompt = "") {
  const body = {
    model: "claude-sonnet-4-20250514",
    max_tokens: 500,
    messages: [{ role: "user", content }],
  };
  if (systemPrompt) body.system = systemPrompt;

  const res = await axios.post(
    "https://api.anthropic.com/v1/messages",
    body,
    {
      headers: {
        "x-api-key":         ANTHROPIC_KEY,
        "anthropic-version": "2023-06-01",
        "Content-Type":      "application/json",
      },
    }
  );
  return res.data.content[0].text;
}

module.exports = { procesarMensaje };

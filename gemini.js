// ============================================================
// gemini.js — Agente IA con Google Gemini
// ============================================================
const axios = require("axios");

const GEMINI_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-1.5-flash";

async function procesarMensaje({ tipo, buffer, mimeType, fileName, texto, conv }) {

  // ── ANALIZAR ARCHIVO ────────────────────────────────────────────────────────
  if (tipo === "analizar_archivo") {
    const esImagen = mimeType.startsWith("image/");
    const esPDF    = mimeType === "application/pdf";
    const esDoc    = mimeType.includes("word") || mimeType.includes("officedocument") || fileName.endsWith(".docx") || fileName.endsWith(".doc");

    const prompt = `Analizá este archivo para una librería/imprenta argentina.
Nombre: ${fileName}
Tipo: ${mimeType}
${(esImagen || esPDF || esDoc) ? "El contenido del archivo está adjunto." : "Es un documento (no podés verlo directamente)."}

Respondé SOLO con JSON válido, sin markdown, así:
{
  "paginas": <número REAL de páginas que ves en el documento, si es imagen poné 1>,
  "tieneColor": <true si tiene fotos/colores, false si es solo texto negro>,
  "respuesta": "<mensaje amigable en español para el cliente, máximo 2 líneas, mencioná el archivo y cuántas páginas detectaste>"
}

Para imágenes: tieneColor=true. paginas=1.
Para documentos: contá las páginas con precisión. Si no podés ver el contenido, estimá 1 página cada 30KB.`;

    const parts = [{ text: prompt }];

    if ((esImagen || esPDF || esDoc) && buffer) {
      parts.push({
        inline_data: {
          mime_type: esDoc ? "application/pdf" : mimeType, // Truco: Gemini analiza mejor docs si se le dice que son PDF o similar
          data: buffer.toString("base64"),
        },
      });
    }

    const res = await callGemini(parts);
    try {
      // Limpiar posible markdown del JSON
      const jsonStr = res.replace(/```json|```/gi, "").trim();
      return JSON.parse(jsonStr);
    } catch (e) {
      console.error("Error parseando JSON de Gemini:", e, res);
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

    const respuesta = await callGemini([{ text: prompt }]);
    return { respuesta };
  }
}

async function callGemini(parts) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_KEY}`;

  const body = {
    contents: [{ parts }],
    generationConfig: {
        temperature: 0.4,
        topK: 32,
        topP: 1,
        maxOutputTokens: 1024,
    }
  };

  try {
    const res = await axios.post(url, body, {
      headers: { "Content-Type": "application/json" }
    });

    if (res.data.candidates && res.data.candidates[0].content) {
      return res.data.candidates[0].content.parts[0].text;
    }
    throw new Error("Respuesta inválida de Gemini");
  } catch (err) {
    console.error("Error calling Gemini:", err.response?.data || err.message);
    return "Lo siento, tuve un error al procesar tu mensaje.";
  }
}

module.exports = { procesarMensaje };

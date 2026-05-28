// ============================================================
// gemini.js — Agente IA con Google Gemini
// ============================================================
const axios = require("axios");

const GEMINI_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-1.5-flash-latest";

async function procesarMensaje({ tipo, buffer, mimeType, fileName, texto, conv }) {

  // ── ANALIZAR ARCHIVO ────────────────────────────────────────────────────────
  if (tipo === "analizar_archivo") {
    const esImagen = mimeType.startsWith("image/");
    const esPDF    = mimeType === "application/pdf";
    const esDoc    = mimeType.includes("word") || mimeType.includes("officedocument") || fileName.endsWith(".docx") || fileName.endsWith(".doc");

    const prompt = `Analizá este archivo para una imprenta.
Nombre: ${fileName}
Tipo: ${mimeType}

Respondé SOLO con JSON válido, así:
{
  "paginas": <total de páginas>,
  "tieneColor": <true o false>,
  "respuesta": "<mensaje corto>"
}

IMPORTANTE: Contá las páginas del documento adjunto.`;

    const parts = [{ text: prompt }];

    if ((esImagen || esPDF || esDoc) && buffer) {
      parts.push({
        inline_data: {
          mime_type: esPDF ? "application/pdf" : (esImagen ? mimeType : "application/pdf"),
          data: buffer.toString("base64"),
        },
      });
    }

    const res = await callGemini(parts);
    try {
      // Limpiar markdown
      const jsonStr = res.replace(/```json|```/gi, "").trim();
      return JSON.parse(jsonStr);
    } catch (e) {
      return {
        paginas: 1,
        tieneColor: esImagen,
        respuesta: `Recibí "${fileName}" ✅ ¿Color o B&N?`,
      };
    }
  }

  // ── RESPONDER CONSULTA LIBRE ────────────────────────────────────────────────
  if (tipo === "responder_consulta") {
    const prompt = `Sos PrintBot, agente IA de una librería.
Estado: ${conv.estado}
Cliente dice: "${texto}"
Respondé brevemente.`;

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

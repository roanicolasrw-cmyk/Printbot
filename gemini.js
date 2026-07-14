const axios = require("axios");

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-1.5-flash";

/**
 * Handles communication with Google Gemini for file analysis and conversation.
 */
async function procesarMensaje({ tipo, buffer, mimeType, fileName, texto, conv, paginasForzadas }) {

  if (tipo === "analizar_archivo") {
    const isImage = mimeType.startsWith("image/");

    const prompt = `Analizá este archivo para una imprenta.
Nombre: ${fileName}
Tipo: ${mimeType}
${paginasForzadas ? `Páginas: ${paginasForzadas}` : ""}

Responde estrictamente en formato JSON:
{
  "paginas": ${paginasForzadas || 1},
  "tieneColor": boolean,
  "respuesta": "string descriptivo para el cliente"
}`;

    const parts = [{ text: prompt }];

    if (isImage && buffer) {
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: buffer.toString("base64"),
        },
      });
    }

    const responseText = await callGemini(parts);
    try {
      const cleaned = responseText.replace(/```json|```/gi, "").trim();
      return JSON.parse(cleaned);
    } catch (e) {
      return {
        paginas: paginasForzadas || 1,
        tieneColor: isImage,
        respuesta: `Recibí "${fileName}" (${paginasForzadas || 1} pág) ✅ ¿Color o B&N?`,
      };
    }
  }

  if (tipo === "responder_consulta") {
    const prompt = `Sos PrintBot, asistente de imprenta.
Estado: ${conv.estado}
Archivo: ${conv.archivo?.nombre}
Cliente dice: "${texto}"
Responde breve (máx 3 líneas) y amable.`;

    const responseText = await callGemini([{ text: prompt }]);
    return { respuesta: responseText };
  }
}

async function callGemini(parts) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

  try {
    const { data } = await axios.post(url, {
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1024,
      }
    });

    return data.candidates?.[0]?.content?.parts?.[0]?.text || "Lo siento, hubo un error.";
  } catch (err) {
    console.error("Gemini API Error:", err.response?.data || err.message);
    return "Error de procesamiento.";
  }
}

module.exports = { procesarMensaje };

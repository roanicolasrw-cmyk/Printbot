// ============================================================
// printer.js — Envío a impresora real via CUPS (Linux/Mac)
// ============================================================
const { exec } = require("child_process");
const fs   = require("fs");
const path = require("path");
const os   = require("os");

/**
 * Imprime un archivo en la impresora configurada.
 * Usa el comando `lp` (CUPS) disponible en Linux y macOS.
 * En Windows se puede usar `print` o `SumatraPDF`.
 */
async function imprimirArchivo({ buffer, mimeType, nombre, color, copias, tamaño }) {
  // Guardar el buffer en un archivo temporal
  const ext      = getExtension(mimeType);
  const tmpPath  = path.join(os.tmpdir(), `printbot_${Date.now()}.${ext}`);
  fs.writeFileSync(tmpPath, buffer);

  // Elegir impresora según tipo
  const impresora = color
    ? (process.env.PRINTER_COLOR_NAME || process.env.PRINTER_NAME || "default")
    : (process.env.PRINTER_NAME || "default");

  // Mapear tamaño a código de papel CUPS
  const mediaMap = {
    "A4":        "A4",
    "A3":        "A3",
    "Legal":     "Legal",
    "Foto 10x15":"w288h432",   // 10x15 cm en puntos
    "Foto 13x18":"w360h504",   // 13x18 cm
  };
  const media = mediaMap[tamaño] || "A4";

  // Construir comando lp (CUPS)
  // -d = impresora
  // -n = copias
  // -o media = tamaño
  // -o fit-to-page = escalar al papel
  // -o ColorModel = color/grayscale
  const colorOpt = color ? "RGB" : "Gray";
  const cmd = [
    "lp",
    `-d "${impresora}"`,
    `-n ${copias}`,
    `-o media=${media}`,
    `-o fit-to-page`,
    `-o ColorModel=${colorOpt}`,
    `-o sides=one-sided`,
    `"${tmpPath}"`,
  ].join(" ");

  console.log(`🖨️ Imprimiendo: ${cmd}`);

  return new Promise((resolve, reject) => {
    exec(cmd, (error, stdout, stderr) => {
      // Limpiar archivo temporal
      try { fs.unlinkSync(tmpPath); } catch {}

      if (error) {
        console.error("Error de impresión:", stderr);
        // En modo demo, no falla
        if (process.env.DEMO_MODE === "true") {
          console.log("🔧 [DEMO] Simulando impresión exitosa");
          resolve({ ok: true, demo: true });
        } else {
          reject(new Error(stderr));
        }
      } else {
        console.log("✅ Impresión enviada:", stdout);
        resolve({ ok: true, jobId: stdout.trim() });
      }
    });
  });
}

function getExtension(mimeType) {
  const map = {
    "application/pdf":    "pdf",
    "image/jpeg":         "jpg",
    "image/png":          "png",
    "image/webp":         "webp",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  };
  return map[mimeType] || "pdf";
}

module.exports = { imprimirArchivo };

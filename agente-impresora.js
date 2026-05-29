// ============================================================
// PrintBot — Agente de Impresión Local (Windows)
// ============================================================
const admin = require("firebase-admin");
const ptp   = require("pdf-to-printer");
const fs    = require("fs");
const path  = require("path");
const axios = require("axios");

// --- CONFIGURACIÓN ---
const PRINTER_NAME = "Microsoft Print to PDF"; // Cambiar por tu impresora real
const FIREBASE_DB  = "https://print-bot-3e637-default-rtdb.firebaseio.com/";
const KEY_FILENAME = "firebase-key.json";
// ---------------------

const keyPath = path.join(__dirname, KEY_FILENAME);

if (!fs.existsSync(keyPath)) {
    console.error(`❌ ERROR: No se encontró el archivo ${KEY_FILENAME} en esta carpeta.`);
    process.exit(1);
}

try {
    const serviceAccount = JSON.parse(fs.readFileSync(keyPath, "utf8"));
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL: FIREBASE_DB
    });
    console.log("🔥 Conectado a Firebase correctamente.");
} catch (error) {
    console.error("❌ Error al inicializar Firebase. Verificá que el JSON sea válido.");
    console.error("Detalle:", error.message);
    process.exit(1);
}

const db = admin.database();
const pedidosRef = db.ref("pedidos");

console.log("🚀 Agente de Impresión iniciado...");
console.log(`🖨️  Impresora: ${PRINTER_NAME}`);
console.log("⏳ Esperando pedidos pagados...");

// Escuchar cambios
pedidosRef.on("value", async (snapshot) => {
    const pedidos = snapshot.val();
    if (!pedidos) return;

    for (let id in pedidos) {
        const pedido = pedidos[id];

        // Solo imprimir si está pagado y no impreso localmente
        if ((pedido.estado === "pagado" || pedido.estado === "pagado_efectivo") && !pedido.impresoLocal) {
            await procesarPedido(pedido, id);
        }
    }
});

async function procesarPedido(pedido, id) {
    console.log(`\n📦 ¡Nuevo pedido! ID: ${id}`);
    console.log(`📄 Archivo: ${pedido.archivo.nombre}`);

    let tempPath;
    try {
        // 1. Crear archivo temporal
        tempPath = path.join(__dirname, `temp_${id}.pdf`);
        const buffer = Buffer.from(pedido.archivo.buffer, 'base64');
        fs.writeFileSync(tempPath, buffer);

        console.log("🖨️  Mandando a la impresora...");

        // 2. Imprimir
        await ptp.print(tempPath, {
            printer: PRINTER_NAME,
            copies: pedido.config.copias || 1
        });

        console.log("✅ Impreso con éxito.");

        // 3. Notificar a Firebase para no repetir
        await pedidosRef.child(id).update({
            impresoLocal: true,
            estado: "listo",
            impresoEn: new Date().toISOString()
        });

    } catch (error) {
        console.error("❌ Error procesando pedido:", error.message);
    } finally {
        if (tempPath && fs.existsSync(tempPath)) {
            fs.unlinkSync(tempPath);
        }
    }
}

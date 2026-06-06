const axios = require("axios");
const ptp   = require("pdf-to-printer");
const fs    = require("fs");
const path  = require("path");

// --- CARGAR CONFIGURACIÓN DESDE ARCHIVO EXTERNO ---
let CONFIG;
try {
    const configPath = path.join(__dirname, "config.json");
    CONFIG = JSON.parse(fs.readFileSync(configPath, "utf8"));
} catch (e) {
    console.error("❌ ERROR: No se pudo leer el archivo config.json");
    process.exit(1);
}

const SERVER_URL    = CONFIG.SERVER_URL;
const PRINTER_BN    = CONFIG.PRINTER_BN;
const PRINTER_COLOR = CONFIG.PRINTER_COLOR;
const INTERVALO     = CONFIG.INTERVALO_POLLING || 5000;
// --------------------------------------------------

let pedidosEnProceso = new Set();

console.log(`\n🚀 Agente "${CONFIG.NOMBRE_NEGOCIO}" iniciado...`);
console.log(`⬛ Impresora B&N: ${PRINTER_BN}`);
console.log(`🎨 Impresora Color: ${PRINTER_COLOR}`);
console.log(`🔗 Servidor: ${SERVER_URL}\n`);

async function buscarPedidos() {
    try {
        const res = await axios.get(`${SERVER_URL}/api/pedidos-pendientes`);
        const pedidos = res.data;

        if (pedidos.length > 0) {
            for (let pedido of pedidos) {
                if (!pedidosEnProceso.has(pedido.id)) {
                    pedidosEnProceso.add(pedido.id);
                    await procesarPedido(pedido);
                }
            }
        }
    } catch (error) {
        console.error("❌ Error de conexión:", error.message);
    }
}

async function procesarPedido(pedido) {
    console.log(`📄 Procesando: ${pedido.archivo.nombre} (${pedido.config.color})`);
    const tempPath = path.join(__dirname, `temp_${pedido.id}.pdf`);

    try {
        const buffer = Buffer.from(pedido.archivo.buffer, 'base64');
        fs.writeFileSync(tempPath, buffer);

        // Selección inteligente de impresora
        const printerToUse = pedido.config.color === "color" ? PRINTER_COLOR : PRINTER_BN;
        console.log(`🖨️  Enviando a: ${printerToUse}...`);

        await ptp.print(tempPath, {
            printer: printerToUse,
            copies: pedido.config.copias || 1,
            color: pedido.config.color === "color"
        });

        console.log(`✅ Impresión completada.`);
        await axios.post(`${SERVER_URL}/api/marcar-impreso`, { id: pedido.id });
        pedidosEnProceso.delete(pedido.id);

    } catch (error) {
        console.error(`❌ Error:`, error.message);
        pedidosEnProceso.delete(pedido.id);
    } finally {
        if (fs.existsSync(tempPath)) {
            try { fs.unlinkSync(tempPath); } catch(e) {}
        }
    }
}

setInterval(buscarPedidos, INTERVALO);
buscarPedidos();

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

const SERVER_URL   = CONFIG.SERVER_URL;
const PRINTER_NAME = CONFIG.PRINTER_NAME;
const INTERVALO    = CONFIG.INTERVALO_POLLING || 5000;
// --------------------------------------------------

// Set para evitar disparar la misma impresión mientras se está procesando
let pedidosEnProceso = new Set();

console.log("🚀 Agente de Polling v2.1 iniciado...");
console.log(`🔗 Conectado a: ${SERVER_URL}`);
console.log(`🖨️  Impresora: ${PRINTER_NAME}`);

async function buscarPedidos() {
    try {
        const res = await axios.get(`${SERVER_URL}/api/pedidos-pendientes`);
        const pedidos = res.data;

        if (pedidos.length > 0) {
            for (let pedido of pedidos) {
                // Verificar si ya lo estamos procesando localmente para evitar duplicados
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
    console.log(`\n📄 Procesando pedido ${pedido.id}...`);
    const tempPath = path.join(__dirname, `temp_${pedido.id}.pdf`);

    try {
        // 1. Guardar PDF temporal
        const buffer = Buffer.from(pedido.archivo.buffer, 'base64');
        fs.writeFileSync(tempPath, buffer);

        console.log(`🖨️  Enviando "${pedido.archivo.nombre}" a la impresora...`);

        // 2. Mandar a imprimir con parámetros de color
        await ptp.print(tempPath, {
            printer: PRINTER_NAME,
            copies: pedido.config.copias || 1,
            color: pedido.config.color === "color" // Le indica al driver si usar color
        });

        console.log(`✅ Impresión completada para pedido ${pedido.id}.`);

        // 3. Avisar al servidor para que lo marque como terminado definitivamente
        await axios.post(`${SERVER_URL}/api/marcar-impreso`, { id: pedido.id });

        // Liberar el pedido del bloqueo local
        pedidosEnProceso.delete(pedido.id);

    } catch (error) {
        console.error(`❌ Error procesando pedido ${pedido.id}:`, error.message);
        // Si falla, lo liberamos para que pueda reintentar en el próximo ciclo
        pedidosEnProceso.delete(pedido.id);
    } finally {
        // Limpiar archivo temporal
        if (fs.existsSync(tempPath)) {
            try { fs.unlinkSync(tempPath); } catch(e) {}
        }
    }
}

// Iniciar el ciclo de consulta
setInterval(buscarPedidos, INTERVALO);
buscarPedidos();

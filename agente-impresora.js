const axios = require("axios");
const ptp   = require("pdf-to-printer");
const fs    = require("fs");
const path  = require("path");

// CONFIGURACIÓN
const SERVER_URL   = "https://printbot-apu0.onrender.com";
const PRINTER_NAME = "Microsoft Print to PDF"; // O tu impresora real
const INTERVALO    = 5000; // 5 segundos

console.log("🚀 Agente de Polling iniciado...");
console.log(`🔗 Conectado a: ${SERVER_URL}`);
console.log(`🖨️  Impresora: ${PRINTER_NAME}`);

async function buscarPedidos() {
    try {
        const res = await axios.get(`${SERVER_URL}/api/pedidos-pendientes`);
        const pedidos = res.data;

        if (pedidos.length > 0) {
            console.log(`📦 Se encontraron ${pedidos.length} pedido(s).`);
            for (let pedido of pedidos) {
                await procesarPedido(pedido);
            }
        }
    } catch (error) {
        console.error("❌ Error conectando con el servidor:", error.message);
    }
}

async function procesarPedido(pedido) {
    console.log(`📄 Imprimiendo pedido ${pedido.id}...`);
    const tempPath = path.join(__dirname, `temp_${pedido.id}.pdf`);

    try {
        // 1. Guardar PDF
        const buffer = Buffer.from(pedido.archivo.buffer, 'base64');
        fs.writeFileSync(tempPath, buffer);

        // 2. Imprimir
        await ptp.print(tempPath, {
            printer: PRINTER_NAME,
            copies: pedido.config.copias || 1
        });

        console.log(`✅ Pedido ${pedido.id} impreso con éxito.`);

        // 3. Avisar al servidor para que lo saque de la cola
        await axios.post(`${SERVER_URL}/api/marcar-impreso`, { id: pedido.id });

    } catch (error) {
        console.error(`❌ Error procesando ${pedido.id}:`, error.message);
    } finally {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    }
}

// Iniciar el ciclo de consulta
setInterval(buscarPedidos, INTERVALO);
buscarPedidos();
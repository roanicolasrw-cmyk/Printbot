const axios = require("axios");
const ptp = require("pdf-to-printer");
const fs = require("fs");
const path = require("path");

/**
 * PrintBot Agent
 * Local service to handle physical printer queue.
 */

const loadConfig = () => {
  try {
    const configPath = path.join(__dirname, "config.json");
    return JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch (e) {
    console.error("Critical: Could not read config.json");
    process.exit(1);
  }
};

const CONFIG = loadConfig();
const activeJobs = new Set();

console.log(`\n🚀 Agent "${CONFIG.NOMBRE_NEGOCIO}" online`);
console.log(`🔗 Connected to: ${CONFIG.SERVER_URL}\n`);

const fetchPendingJobs = async () => {
  try {
    const { data: jobs } = await axios.get(`${CONFIG.SERVER_URL}/api/pedidos-pendientes`);

    for (const job of jobs) {
      if (!activeJobs.has(job.id)) {
        activeJobs.add(job.id);
        processJob(job).catch(err => {
          console.error(`Error processing job ${job.id}:`, err.message);
          activeJobs.delete(job.id);
        });
      }
    }
  } catch (err) {
    console.error("Connection error:", err.message);
  }
};

const processJob = async (job) => {
  const tempFile = path.join(__dirname, `temp_${job.id}.pdf`);
  console.log(`📄 Job detected: ${job.archivo.nombre}`);

  try {
    const buffer = Buffer.from(job.archivo.buffer, "base64");
    fs.writeFileSync(tempFile, buffer);

    const printer = job.config.color === "color" ? CONFIG.PRINTER_COLOR : CONFIG.PRINTER_BN;
    console.log(`🖨️  Printing to: ${printer}...`);

    await ptp.print(tempFile, {
      printer,
      copies: job.config.copias || 1,
      color: job.config.color === "color"
    });

    await axios.post(`${CONFIG.SERVER_URL}/api/marcar-impreso`, { id: job.id });
    console.log(`✅ Job ${job.id} completed.`);
  } finally {
    activeJobs.delete(job.id);
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
  }
};

// Polling initialization
const POLLING_INTERVAL = CONFIG.INTERVALO_POLLING || 5000;
setInterval(fetchPendingJobs, POLLING_INTERVAL);
fetchPendingJobs();

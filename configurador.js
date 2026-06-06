const fs = require('fs');
const { execSync } = require('child_process');
const readline = require('readline');
const path = require('path');
const admin = require('firebase-admin');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

console.log("\n====================================================");
console.log("   🛠️  ASISTENTE DE CONFIGURACIÓN PRINTBOT v2.0");
console.log("====================================================\n");

async function start() {
    try {
        // 1. Datos del Negocio
        const nombreNegocio = await ask("🏢 Nombre del Negocio: ");
        const serverUrl = await ask("🌐 URL de Render (ej: https://app.onrender.com): ");

        // 2. Selección de Impresoras
        console.log("\n🔍 Buscando impresoras instaladas...");
        const printers = execSync('powershell -Command "Get-Printer | Select-Object Name | format-table -HideTableHeaders"').toString();
        console.log("----------------------------------------------------");
        console.log(printers);
        console.log("----------------------------------------------------");

        const pBN = await ask("⬛ Nombre exacto Impresora B&N: ");
        let pColor = await ask("🎨 Nombre exacto Impresora Color (dejar vacío si es la misma): ");
        if (!pColor) pColor = pBN;

        // 3. Configuración de Precios
        console.log("\n💰 CONFIGURACIÓN DE PRECIOS (Solo números)");
        const precioBN = await ask("💵 Precio carilla A4 B&N: $");
        const precioColor = await ask("💵 Precio carilla A4 Color: $");

        // 4. Guardar Localmente
        const config = {
            NOMBRE_NEGOCIO: nombreNegocio,
            SERVER_URL: serverUrl.trim(),
            PRINTER_BN: pBN.trim(),
            PRINTER_COLOR: pColor.trim(),
            INTERVALO_POLLING: 5000
        };
        fs.writeFileSync(path.join(__dirname, 'config.json'), JSON.stringify(config, null, 2));

        // 5. Subir Precios a Firebase
        console.log("\n🚀 Sincronizando precios con la nube...");
        const keyPath = path.join(__dirname, 'firebase-key.json');
        if (fs.existsSync(keyPath)) {
            const serviceAccount = require(keyPath);
            if (!admin.apps.length) {
                admin.initializeApp({
                    credential: admin.credential.cert(serviceAccount),
                    databaseURL: "https://print-bot-3e637-default-rtdb.firebaseio.com/" // Cambiar si es otra DB
                });
            }
            await admin.database().ref('config').set({
                nombreNegocio,
                precios: {
                    a4_bn: parseInt(precioBN),
                    a4_color: parseInt(precioColor)
                }
            });
            console.log("✅ Precios actualizados en la nube.");
        }

        // 6. Instalar dependencias
        console.log("\n📦 Verificando librerías...");
        execSync('npm install', { stdio: 'inherit' });

        console.log("\n====================================================");
        console.log("   ✨ ¡CONFIGURACIÓN COMPLETADA!");
        console.log("   Ya podés usar INICIAR-PRINTBOT.bat");
        console.log("====================================================\n");

    } catch (error) {
        console.error("\n❌ Error:", error.message);
    } finally {
        rl.close();
        process.exit(0);
    }
}

function ask(question) {
    return new Promise((resolve) => rl.question(question, resolve));
}

start();

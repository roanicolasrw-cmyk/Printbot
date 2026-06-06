const fs = require('fs');
const { execSync } = require('child_process');
const readline = require('readline');
const path = require('path');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

console.log("\n====================================================");
console.log("   🛠️  ASISTENTE DE CONFIGURACIÓN PRINTBOT v1.0");
console.log("====================================================\n");

async function start() {
    try {
        // 1. URL de Render
        const serverUrl = await ask("🌐 Ingresá la URL de Render del cliente (ej: https://libreria-perez.onrender.com): ");

        // 2. Selección de Impresora
        console.log("\n🔍 Buscando impresoras instaladas...");
        const printers = execSync('powershell -Command "Get-Printer | Select-Object Name | format-table -HideTableHeaders"').toString();
        console.log("----------------------------------------------------");
        console.log(printers);
        console.log("----------------------------------------------------");
        const printerName = await ask("🖨️  Escribí el nombre exacto de la impresora a usar: ");

        // 3. Crear config.json
        const config = {
            SERVER_URL: serverUrl.trim(),
            PRINTER_NAME: printerName.trim(),
            INTERVALO_POLLING: 5000
        };
        fs.writeFileSync(path.join(__dirname, 'config.json'), JSON.stringify(config, null, 2));
        console.log("\n✅ Archivo config.json creado con éxito.");

        // 4. Verificar Firebase Key
        if (!fs.existsSync(path.join(__dirname, 'firebase-key.json'))) {
            console.log("⚠️  ADVERTENCIA: No se encontró 'firebase-key.json' en esta carpeta.");
            console.log("Recordá pegarlo antes de iniciar el bot.");
        }

        // 5. Instalar dependencias
        console.log("\n📦 Instalando librerías necesarias... (esto puede tardar)");
        execSync('npm install', { stdio: 'inherit' });
        console.log("\n✅ Instalación de módulos completada.");

        console.log("\n====================================================");
        console.log("   ✨ ¡CONFIGURACIÓN FINALIZADA CON ÉXITO!");
        console.log("   Ya podés ejecutar INICIAR-PRINTBOT.bat");
        console.log("====================================================\n");

    } catch (error) {
        console.error("\n❌ Hubo un error durante la configuración:", error.message);
    } finally {
        rl.close();
    }
}

function ask(question) {
    return new Promise((resolve) => {
        rl.question(question, (answer) => resolve(resolve(answer)));
    });
}

start();

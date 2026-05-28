# 🖨️ PrintBot Real — Guía Completa de Implementación
## WhatsApp Business API + Firebase + Mercado Pago + Impresora real

---

## 🗺️ ARQUITECTURA GENERAL

```
Cliente WhatsApp
      │
      │ Envía archivo + mensajes
      ▼
Meta Cloud API (WhatsApp)
      │
      │ Webhook POST
      ▼
Tu Servidor Node.js (Railway / Render)
      │
      ├─► Claude IA (analiza archivo, hace preguntas)
      ├─► Firebase (guarda pedidos)
      ├─► Mercado Pago (genera link de pago)
      └─► Impresora (CUPS / red local)
```

---

## PARTE 1 — CUENTAS NECESARIAS (todo gratis para empezar)

### 1.1 Meta for Developers (WhatsApp API)
1. Entrá a https://developers.facebook.com
2. Creá una cuenta si no tenés
3. "Crear app" → tipo: **Negocios**
4. Agregá el producto **WhatsApp**
5. Anotá estos datos (los vas a necesitar):
   - `WHATSAPP_TOKEN` (token de acceso permanente)
   - `PHONE_NUMBER_ID` (ID del número de WP)
   - `WEBHOOK_VERIFY_TOKEN` (inventalo vos, ej: "mitoken2024")

### 1.2 Firebase (base de datos)
1. Entrá a https://console.firebase.google.com
2. "Nuevo proyecto" → nombre: "printbot"
3. Activá **Realtime Database** → modo de prueba
4. Anotá la URL: `https://printbot-default-rtdb.firebaseio.com`
5. Configuración del proyecto → Cuentas de servicio → Generar clave privada JSON

### 1.3 Mercado Pago
1. Entrá a https://www.mercadopago.com.ar/developers
2. Creá una app
3. Anotá el `ACCESS_TOKEN` de producción
4. Tu alias de cobro: **almendra.2019**

### 1.4 Railway (servidor gratis)
1. https://railway.app → login con GitHub
2. Vas a hacer deploy del servidor desde ahí
3. Te da una URL pública tipo: `https://printbot-xxx.railway.app`

---

## PARTE 2 — CÓDIGO DEL SERVIDOR

### 2.1 Estructura de archivos

```
printbot-server/
├── index.js          ← servidor principal
├── claude.js         ← lógica del agente IA
├── firebase.js       ← guardado en DB
├── mercadopago.js    ← generación de pago
├── printer.js        ← envío a impresora
├── .env              ← variables secretas
└── package.json
```

### 2.2 package.json

```json
{
  "name": "printbot-server",
  "version": "1.0.0",
  "main": "index.js",
  "scripts": { "start": "node index.js" },
  "dependencies": {
    "express": "^4.18.2",
    "axios": "^1.6.0",
    "firebase-admin": "^11.11.0",
    "dotenv": "^16.3.1",
    "multer": "^1.4.5",
    "node-printer": "^0.0.3",
    "pdf-parse": "^1.1.1",
    "sharp": "^0.32.6"
  }
}
```

### 2.3 .env (variables de entorno)

```env
# WhatsApp
WHATSAPP_TOKEN=EAAxxxxxxxxxxxxx
PHONE_NUMBER_ID=12345678901234
WEBHOOK_VERIFY_TOKEN=mitoken2024

# Anthropic
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxx

# Firebase
FIREBASE_DATABASE_URL=https://printbot-default-rtdb.firebaseio.com
FIREBASE_SERVICE_ACCOUNT={"type":"service_account","project_id":"printbot",...}

# Mercado Pago
MP_ACCESS_TOKEN=APP_USR-xxxxxxxxxxxx
MP_ALIAS=almendra.2019

# Impresora (nombre exacto del sistema)
PRINTER_NAME=HP_LaserJet_Pro
PRINTER_COLOR_NAME=Epson_L8050
```

---

## PARTE 3 — CÓDIGO COMPLETO


---

## PARTE 4 — DEPLOY PASO A PASO

### 4.1 Instalar Node.js en tu PC
1. Descargá Node.js desde https://nodejs.org (versión LTS)
2. Verificá: `node --version` → debe mostrar v18 o superior

### 4.2 Crear el proyecto
```bash
# En tu PC, abrí una terminal y ejecutá:
mkdir printbot-server
cd printbot-server

# Copiá todos los archivos de esta carpeta ahí dentro
# Luego instalá las dependencias:
npm install
```

### 4.3 Configurar el .env
Creá un archivo llamado `.env` en la carpeta con:
```
WHATSAPP_TOKEN=EAAxxxxx          ← de Meta for Developers
PHONE_NUMBER_ID=12345678         ← de Meta for Developers  
WEBHOOK_VERIFY_TOKEN=mitoken2024 ← inventalo vos
ANTHROPIC_API_KEY=sk-ant-xxxxx   ← de console.anthropic.com
FIREBASE_DATABASE_URL=https://tu-proyecto-rtdb.firebaseio.com
FIREBASE_SERVICE_ACCOUNT={"type":"service_account",...}  ← JSON en una sola línea
MP_ACCESS_TOKEN=APP_USR-xxxxx    ← de mercadopago.com/developers
MP_ALIAS=almendra.2019
PRINTER_NAME=HP_LaserJet_Pro     ← nombre exacto (ver paso 4.7)
PRINTER_COLOR_NAME=Epson_L8050   ← impresora color (si tenés)
SERVER_URL=https://tu-app.railway.app
DEMO_MODE=false
```

### 4.4 Probar local con ngrok
```bash
# Terminal 1: iniciar el servidor
node index.js

# Terminal 2: exponer al internet
npx ngrok http 3000
# Te da una URL como: https://abc123.ngrok.io
```

### 4.5 Configurar Webhook en Meta
1. Ir a https://developers.facebook.com → tu app → WhatsApp → Configuración
2. En "Webhooks": URL = `https://abc123.ngrok.io/webhook`
3. Token de verificación = el que pusiste en WEBHOOK_VERIFY_TOKEN
4. Suscribir a: `messages`

### 4.6 Deploy en Railway (servidor permanente)
```bash
# 1. Instalá Railway CLI
npm install -g @railway/cli

# 2. Login
railway login

# 3. Desde la carpeta del proyecto
railway init
railway up

# 4. Configurar variables de entorno en el dashboard de Railway
# railway.app → tu proyecto → Variables → agregar cada variable del .env
```

### 4.7 Encontrar el nombre de tu impresora
```bash
# En Linux/Mac
lpstat -p -d

# En Windows (PowerShell)
Get-Printer | Select-Object Name

# El nombre que aparece es el que va en PRINTER_NAME
```

### 4.8 Configurar webhook de Mercado Pago
1. ir a https://www.mercadopago.com.ar/developers/panel/app
2. Webhooks → Agregar
3. URL: `https://tu-app.railway.app/mp-webhook`
4. Eventos: `payment`

---

## PARTE 5 — FLUJO REAL DE USO

```
1. Cliente te manda mensaje por WhatsApp
      ↓
2. PrintBot responde: "Mandame el archivo"
      ↓
3. Cliente manda el PDF/foto
      ↓
4. IA analiza el archivo y pregunta: ¿Color o B&N?
      ↓
5. Cliente elige (botones en WhatsApp)
      ↓
6. IA pregunta tamaño (lista desplegable en WP)
      ↓
7. IA pregunta copias (escribe el número)
      ↓
8. PrintBot muestra resumen + precio + link Mercado Pago
   (o alias almendra.2019)
      ↓
9. Cliente paga por Mercado Pago
      ↓
10. MP notifica al servidor automáticamente
      ↓
11. Servidor verifica el pago ✅
      ↓
12. Envía el archivo a la impresora (comando lp)
      ↓
13. WhatsApp: "¡Pago confirmado! Imprimiendo..."
      ↓
14. WhatsApp: "¡Tu pedido está listo para retirar!"
```

---

## PARTE 6 — COSTOS ESTIMADOS

| Servicio | Costo |
|---|---|
| Meta WhatsApp Cloud API | Gratis (hasta 1000 conv/mes) |
| Railway (servidor) | Gratis hasta 500hs/mes, luego ~$5 USD |
| Anthropic Claude API | ~$0.003 por pedido (muy barato) |
| Firebase Realtime DB | Gratis (1GB) |
| Mercado Pago | Sin costo fijo, cobra % por transacción |

**Costo total para empezar: $0 USD** 🎉

---

## PARTE 7 — CHECKLIST FINAL

- [ ] Cuenta Meta for Developers creada
- [ ] App de WhatsApp creada y número verificado
- [ ] Firebase proyecto creado con Realtime DB
- [ ] Cuenta Mercado Pago con Access Token
- [ ] Node.js instalado en la PC
- [ ] Archivos del servidor copiados
- [ ] `.env` configurado con todos los valores
- [ ] `npm install` ejecutado
- [ ] Servidor probado local con ngrok
- [ ] Webhook verificado en Meta
- [ ] Deploy en Railway
- [ ] Webhook de MP configurado
- [ ] Impresora conectada y nombre verificado
- [ ] Prueba completa enviando un archivo real


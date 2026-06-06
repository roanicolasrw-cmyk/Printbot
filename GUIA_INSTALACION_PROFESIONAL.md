# 🖨️ Guía Maestra de Instalación: PrintBot

Esta guía detalla el proceso completo para dar de alta un nuevo cliente, desde la configuración en la nube hasta la puesta en marcha en el local.

---

## ☁️ FASE 1: Configuración en la Nube (Pre-Instalación)

### 1. Meta (WhatsApp Business API)
*   **Crear App:** Entrar a [developers.facebook.com](https://developers.facebook.com/), crear una App tipo "Negocios" llamada `PrintBot - [Nombre Cliente]`.
*   **Configurar WhatsApp:** Agregar el producto "WhatsApp" a la App.
*   **Vincular Número:** En "Configuración de la API", agregar el número real de la librería. Validar mediante el código SMS/Llamada.
*   **Token Permanente (CRÍTICO):**
    1. Ir al [Business Manager](https://business.facebook.com/settings).
    2. Usuarios -> Usuarios del Sistema -> Agregar (Nombre: `admin-bot`, Rol: Administrador).
    3. Clic en "Generar nuevo token" -> Seleccionar la App del cliente.
    4. Marcar permisos: `whatsapp_business_messaging` y `whatsapp_business_management`.
    5. **Copiar y guardar este Token.** No volverá a aparecer.
*   **Webhook:**
    1. Ir a WhatsApp -> Configuración en el panel de Meta.
    2. URL: `https://[app-cliente].onrender.com/webhook`
    3. Token de verificación: El que elijas (ej: `bot123`).
    4. Clic en "Administrar" y marcar la casilla **messages**.

### 2. Mercado Pago (Cobros Automáticos)
*   **App en MP:** Entrar a [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app).
*   **Credenciales:** Ir a "Credenciales de producción". Completar el formulario legal del cliente.
*   **Token:** Copiar el `Access Token` (`APP_USR-...`).
*   **Webhook:** Ir a la sección "Webhooks" en el panel de la App.
    *   URL: `https://[app-cliente].onrender.com/mp-webhook`
    *   Evento: Marcar **"Pagos" (payment)**.

### 3. Firebase (Base de Datos y Memoria)
*   **Proyecto:** Crear un nuevo proyecto en [console.firebase.google.com](https://console.firebase.google.com/).
*   **Database:** Crear una **Realtime Database** (Ubicación: us-central1).
*   **Llave JSON:** 
    1. Ajustes del proyecto ⚙️ -> Cuentas de servicio.
    2. Clic en "Generar nueva clave privada".
    3. Se descargará un archivo `.json`. Renómbralo a `firebase-key.json`.

### 4. Render (El Servidor)
*   **Web Service:** Crear un nuevo Web Service conectado a tu repositorio de GitHub.
*   **Variables de Entorno (Environment):** Cargar las siguientes:
    *   `WHATSAPP_TOKEN`: El token permanente de Meta.
    *   `PHONE_NUMBER_ID`: El ID que te da Meta en la sección API.
    *   `MP_ACCESS_TOKEN`: El del cliente.
    *   `GEMINI_API_KEY`: Tu clave de Google.
    *   `FIREBASE_SERVICE_ACCOUNT`: El contenido del JSON de Firebase (minificado en una sola línea).
    *   `SERVER_URL`: La URL que te da Render.

---

## 💻 FASE 2: Preparación del "Paquete de Instalación"

Crea una carpeta en un pendrive llamada `PrintBot-Local` con estos archivos:
1. `agente-impresora.js`
2. `config.json`
3. `package.json`
4. `firebase-key.json` (La del cliente específico)
5. `INICIAR-PRINTBOT.bat`
6. `LISTAR-IMPRESORAS.bat`

---

## 🏠 FASE 3: Instalación en el Local (PC del Cliente)

1.  **Instalar Node.js:** Bajar la versión LTS de [nodejs.org](https://nodejs.org/).
2.  **Copiar Carpeta:** Pegar la carpeta del pendrive en `C:\Printbot`.
3.  **Instalar Módulos:** Abrir terminal en la carpeta y correr `npm install`.
4.  **Detectar Impresora:** 
    *   Correr `LISTAR-IMPRESORAS.bat`.
    *   Copiar el nombre exacto de la impresora que usará el cliente.
5.  **Configurar:** Abrir `config.json` y poner la URL de Render del cliente y el nombre de la impresora.
6.  **Prueba Final:** Correr `INICIAR-PRINTBOT.bat`.
7.  **Auto-Arranque:**
    *   Crear acceso directo de `INICIAR-PRINTBOT.bat` en el escritorio.
    *   Presionar `Win + R`, escribir `shell:startup` y pegar el acceso directo allí.

---

## ⚠️ Checklist de Errores Comunes
*   **Reloj de Windows:** Si Firebase da error de conexión, sincronizar la hora de Windows.
*   **Antivirus:** Si el bot no conecta, agregar la carpeta `C:\Printbot` a las exclusiones del antivirus.
*   **Ahorro de energía:** Configurar la PC para que **nunca entre en suspensión** ni apague los discos.
*   **AnyDesk:** Instalar AnyDesk en la PC del cliente para dar soporte remoto.

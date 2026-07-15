# 🖨️ PrintBot: El Futuro de las Impresiones Automatizadas

**PrintBot** es una solución integral que transforma cualquier librería o centro de copiado en una unidad autosuficiente. Permite que los clientes envíen archivos por **WhatsApp**, reciban una cotización mediante **Inteligencia Artificial**, paguen de forma segura con **Mercado Pago** y el documento se **imprima automáticamente** en el local sin intervención humana.

---

## El Problema
Las imprentas y gráficas suelen estar saturadas por procesos manuales: recibir archivos por WhatsApp o mail, calcular costos a ojo, esperar que el cliente pague en mostrador y recién ahí mandar a imprimir. Esto genera filas, errores en el cobro y pérdida de tiempo tanto para el dueño como para el cliente.

## La Solución
**PrintBot** nace para automatizar todo ese flujo. El cliente envía su archivo por WhatsApp, una IA entiende qué necesita, Mercado Pago gestiona el cobro y, una vez aprobado, el archivo se imprime solo en el local. Sin vueltas, sin errores y funcionando las 24 horas.

## Arquitectura del Sistema

```mermaid
graph TD
    User((Cliente)) -->|Envía PDF/Foto| WA[WhatsApp API]
    WA -->|Webhook| Cloud[Cerebro Node.js / Make.com]
    Cloud -->|Analiza| IA[Google Gemini]
    IA -->|Cotiza| Cloud
    Cloud -->|Link de Pago| User
    User -->|Paga| MP[Mercado Pago]
    MP -->|Confirma| Cloud
    Cloud -->|Notifica| DB[(Firebase)]
    DB <-->|Sync| Agent[Agente Local en PC]
    Agent -->|Imprime| Printer(Impresora Física)
```

---

---

## 💻 Stack Tecnológico
- **Lenguajes:** Node.js, JavaScript, PowerShell.
- **IA:** Google Gemini API.
- **Pagos:** Mercado Pago SDK.
- **No-Code / Automations:** Make.com (Integromat).
- **Base de Datos:** Firebase (Realtime Database & Storage).
- **Despliegue:** Render / GitHub.

---

## 📁 Estructura del Trabajo Realizado

```text
├── ☁️ Servidor (Logic & APIs)
│   ├── index.js          # Punto de entrada y Webhooks
│   ├── gemini.js         # Integración con IA de Google
│   ├── mercadopago.js    # Lógica de cobros automáticos
│   └── firebase.js       # Sincronización de pedidos
│
├── 🖨️ Agente Local (PC Local)
│   ├── agente-impresora.js # Script de control de impresión
│   ├── config.json         # Configuración de impresoras locales
│   └── INICIAR-PRINTBOT.bat # Lanzador simplificado para el usuario
│
└── 📚 Documentación
    ├── README.md           # Presentación profesional
    └── GUIA_INSTALACION.md # Manual técnico para nuevos clientes
```

---

## 📈 Evolución
Originalmente desarrollado como un servidor completo en Node.js, el proyecto permite una integración híbrida con herramientas de automatización como **Make.com**. Esto facilita el escalado para nuevos clientes y permite un monitoreo visual de cada pedido en tiempo real.

---

## 🚀 Cómo empezar
Si eres desarrollador y quieres probar el Agente Local:
1. Clona el repositorio: `git clone https://github.com/roanicolasrw-cmyk/Printbot.git`
2. Instala dependencias: `npm install`
3. Configura tu `config.json` con los IDs de tus impresoras.
4. Ejecuta `node agente-impresora.js`.

---

## ✒️ Autoría y Licencia
Este proyecto ha sido desarrollado íntegramente por **roanicolasrw-cmyk**.

Distribuido bajo la **Licencia MIT**. Consulta el archivo `LICENSE` para más detalles.

---

**Desarrollado con ❤️ para optimizar negocios locales.**
[LinkedIn Profile](https://www.linkedin.com/in/nicolas-roa-rw) | [GitHub](https://github.com/roanicolasrw-cmyk)

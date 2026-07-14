# 🖨️ PrintBot: El Futuro de las Impresiones Automatizadas

**PrintBot** es una solución integral que transforma cualquier librería o centro de copiado en una unidad autosuficiente. Permite que los clientes envíen archivos por **WhatsApp**, reciban una cotización mediante **Inteligencia Artificial**, paguen de forma segura con **Mercado Pago** y el documento se **imprima automáticamente** en el local sin intervención humana.

---

## 🌟 Propuesta de Valor
- **Cero Filas:** Los clientes no necesitan esperar a ser atendidos.
- **Cobros Asegurados:** El sistema solo imprime una vez confirmado el pago.
- **IA de Vanguardia:** Uso de Google Gemini para entender lenguaje natural ("Haceme 2 copias de este PDF en color").
- **Versatilidad Técnica:** Transición fluida de una arquitectura basada en código (Node.js/Render) hacia un ecosistema ágil (Make.com).

---

## 🛠️ Arquitectura del Sistema

El proyecto se divide en dos componentes principales que se sincronizan en tiempo real:

### 1. El Cerebro (Nube / Cloud)
- **WhatsApp Business API:** Interfaz de comunicación oficial con el usuario.
- **Google Gemini (IA):** Analiza el contenido de los mensajes y archivos para extraer: número de páginas, tipo de impresión (B&N o Color) y cantidad de copias.
- **Mercado Pago API:** Genera links de pago y procesa webhooks de confirmación.
- **Firebase Realtime Database:** Actúa como el puente de datos instantáneo entre la nube y el hardware local.

### 2. El Agente Local (Hardware / Windows)
- **Script Node.js:** Un servicio ligero que corre en la PC del local.
- **Escucha Activa:** Monitorea Firebase y, al detectar un pago exitoso, descarga el archivo.
- **Driver Bridge:** Se comunica con la cola de impresión de Windows para enviar el trabajo a la impresora correspondiente.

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

## 📈 Evolución y Escalabilidad
Actualmente, el proyecto está migrando su lógica central hacia **Make.com**. Esta evolución permite:
1. **Mayor Velocidad de Despliegue:** Dar de alta un nuevo cliente en minutos.
2. **Monitoreo Visual:** Ver el flujo de cada pedido en tiempo real.
3. **Mantenimiento Simplificado:** Menos dependencia de servidores dedicados y mayor robustez ante cambios en las APIs externas.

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

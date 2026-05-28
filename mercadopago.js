// ============================================================
// mercadopago.js — Generar link de pago con Checkout Pro
// ============================================================
const axios = require("axios");

const MP_TOKEN = process.env.MP_ACCESS_TOKEN;
const MP_ALIAS = process.env.MP_ALIAS || "almendra.2019";

/**
 * Genera un link de pago de Mercado Pago (Checkout Pro)
 * Retorna la init_point (URL de pago)
 */
async function generarLinkPago({ titulo, monto, descripcion, nombreCliente, telefono }) {
  // Si no hay token configurado, retornar el alias directo
  if (!MP_TOKEN || MP_TOKEN === "APP_USR-xxxxxxxxxxxx") {
    console.warn("⚠️  MP_ACCESS_TOKEN no configurado — usando alias directo");
    return buildAliasLink(monto);
  }

  try {
    const preference = {
      items: [{
        title:       titulo,
        description: descripcion,
        quantity:    1,
        unit_price:  monto,
        currency_id: "ARS",
      }],
      payer: {
        name:  nombreCliente,
        phone: { number: telefono },
      },
      // El external_reference nos permite identificar al cliente cuando MP notifica
      external_reference: telefono,

      // URLs de retorno (opcionales, para web)
      back_urls: {
        success: `${process.env.SERVER_URL || "https://tu-servidor.railway.app"}/pago-ok`,
        failure: `${process.env.SERVER_URL || "https://tu-servidor.railway.app"}/pago-error`,
      },
      auto_return: "approved",

      // Webhook de notificación de pago
      notification_url: `${process.env.SERVER_URL || "https://tu-servidor.railway.app"}/mp-webhook`,

      // Expiración: 24 horas
      expiration_date_to: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),

      statement_descriptor: "PRINTBOT LIBRERIA",
    };

    const res = await axios.post(
      "https://api.mercadopago.com/checkout/preferences",
      preference,
      {
        headers: {
          Authorization:  `Bearer ${MP_TOKEN}`,
          "Content-Type": "application/json",
        },
      }
    );

    // init_point es la URL de producción
    return res.data.init_point;

  } catch (err) {
    console.error("Error Mercado Pago:", err.response?.data || err.message);
    // Fallback: retornar el alias
    return buildAliasLink(monto);
  }
}

// Genera un texto con el alias cuando no hay API configurada
function buildAliasLink(monto) {
  return `💳 Transferí $${monto.toLocaleString("es-AR")} al alias:\n*${MP_ALIAS}*`;
}

module.exports = { generarLinkPago };

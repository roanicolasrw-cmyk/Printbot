// ============================================================
// firebase.js — Realtime Database
// ============================================================
const admin = require("firebase-admin");

let db;

function initFirebase() {
  if (db) return db;
  
  let serviceAccount;
  try {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  } catch {
    console.warn("⚠️  FIREBASE_SERVICE_ACCOUNT no configurado — usando modo demo");
    return null;
  }

  if (!admin.apps.length) {
    admin.initializeApp({
      credential:  admin.credential.cert(serviceAccount),
      databaseURL: process.env.FIREBASE_DATABASE_URL,
    });
  }
  db = admin.database();
  console.log("🔥 Firebase conectado");
  return db;
}

// Guardar / actualizar conversación activa de un cliente
async function guardarConversacion(telefono, datos) {
  const database = initFirebase();
  if (!database) return;
  // Sanitizamos la key (los números de teléfono van directo)
  await database.ref(`conversaciones/${telefono}`).set({
    ...datos,
    updatedAt: Date.now(),
  });
}

async function obtenerConversacion(telefono) {
  const database = initFirebase();
  if (!database) return null;
  const snap = await database.ref(`conversaciones/${telefono}`).once("value");
  return snap.val();
}

// Guardar pedido con ID único
async function guardarPedido(pedido) {
  const database = initFirebase();
  const id = `ORD-${Date.now()}`;
  if (!database) {
    console.log("📋 [DEMO] Pedido:", { id, ...pedido });
    return id;
  }
  await database.ref(`pedidos/${id}`).set({ id, ...pedido });
  console.log(`✅ Pedido guardado: ${id}`);
  return id;
}

async function actualizarPedido(id, datos) {
  const database = initFirebase();
  if (!database) return;
  await database.ref(`pedidos/${id}`).update({ ...datos, updatedAt: Date.now() });
}

async function obtenerPedidos() {
  const database = initFirebase();
  if (!database) return [];
  const snap = await database.ref("pedidos").limitToLast(50).once("value");
  const data = snap.val();
  if (!data) return [];
  return Object.values(data).reverse();
}

module.exports = { guardarConversacion, obtenerConversacion, guardarPedido, actualizarPedido, obtenerPedidos };

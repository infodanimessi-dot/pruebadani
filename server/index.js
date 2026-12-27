import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { User, ensureIndexes } from './models/index.js';
import { hashPassword } from './services/auth.js';
import { reconcilePending } from './services/orders.js';

async function ensureAdmin() {
  if (!config.ADMIN_EMAIL || !config.ADMIN_PASSWORD) return;
  const email = config.ADMIN_EMAIL.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'admin') console.warn(`${email} ya existe como usuario común; no se lo convirtió en administrador.`);
    return;
  }
  if (config.ADMIN_PASSWORD.length < 8) throw new Error('ADMIN_PASSWORD necesita al menos 8 caracteres');
  await User.create({ name: 'Administrador', email, role: 'admin', passwordHash: await hashPassword(config.ADMIN_PASSWORD) });
  console.log(`Administrador creado: ${email}`);
}

try {
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await ensureIndexes();
  await ensureAdmin();
} catch (e) {
  console.error('No se pudo iniciar:', e.message);
  console.error('Si es un error de conexión, revisá MONGODB_URI y el acceso de red en Atlas.');
  process.exit(1);
}

const server = createApp().listen(config.PORT, '0.0.0.0', () => console.log(`Servidor listo en el puerto ${config.PORT}`));

if (config.PAYMENTS_MODE === 'mercadopago') {
  reconcilePending();
  setInterval(reconcilePending, 15 * 60 * 1000).unref();
}

process.on('SIGTERM', () => server.close(() => mongoose.disconnect().finally(() => process.exit(0))));

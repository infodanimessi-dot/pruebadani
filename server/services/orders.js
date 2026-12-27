import mongoose from 'mongoose';
import { config } from '../config.js';
import { Course, Enrollment, Order, upsert } from '../models/index.js';
import { HttpError } from '../middleware/index.js';
import { mp } from './mercadopago.js';

const HOUR = 60 * 60 * 1000;

/** Da acceso al curso. Se puede llamar varias veces sin duplicar nada. */
export async function grantAccess(userId, courseId, orderId) {
  await upsert(Enrollment, { userId, courseId }, {
    $set: { status: 'active', ...(orderId && { orderId }) },
    $setOnInsert: { startedAt: new Date() },
  });
}

export async function startCheckout(user, courseId) {
  const course = await Course.findOne({ _id: courseId, published: true });
  if (!course) throw new HttpError(404, 'Curso no encontrado');
  const existing = await Enrollment.findOne({ userId: user._id, courseId });
  if (existing?.status === 'active') throw new HttpError(409, 'Ya tenés este curso');

  if (course.price === 0) {
    if (existing) throw new HttpError(403, 'Tu acceso está suspendido. Escribinos.');
    await grantAccess(user._id, courseId);
    return { enrolled: true };
  }
  if (config.PAYMENTS_MODE === 'off') throw new HttpError(503, 'Los pagos todavía no están habilitados');

  // Si dejó una compra a medias y el precio no cambió, se retoma la misma orden.
  let order = await Order.findOne({
    userId: user._id, courseId, status: 'pending', provider: config.PAYMENTS_MODE,
    amount: course.price, currency: config.CURRENCY, createdAt: { $gt: new Date(Date.now() - 24 * HOUR) },
  });
  order ??= await Order.create({
    userId: user._id, courseId, provider: config.PAYMENTS_MODE,
    amount: course.price, currency: config.CURRENCY, // el precio sale siempre de la base
  });

  if (config.PAYMENTS_MODE === 'mercadopago' && !order.checkoutUrl) {
    order.checkoutUrl = await mp.createCheckout(order, course, user.email);
    await order.save();
  }
  return { orderId: order._id, checkoutUrl: order.checkoutUrl };
}

/** Aplica un pago consultado a Mercado Pago. Soporta avisos repetidos o desordenados. */
export async function applyPayment(payment) {
  const ref = payment.external_reference;
  if (!ref || !mongoose.isValidObjectId(ref)) return;
  const order = await Order.findById(ref);
  if (!order) return;
  const paymentId = String(payment.id);

  if (payment.status === 'approved') {
    if (order.status === 'refunded' && order.paymentId === paymentId) return;
    if (Number(payment.transaction_amount) < order.amount || payment.currency_id !== order.currency) {
      console.error(`Orden ${order._id}: el monto o la moneda del pago ${paymentId} no coinciden.`);
      return;
    }
    const enrollment = await Enrollment.findOne({ userId: order.userId, courseId: order.courseId });
    if (order.status === 'paid' && enrollment) return; // aviso repetido

    if (enrollment?.status === 'active' && String(enrollment.orderId) !== String(order._id)) {
      console.warn(`Orden ${order._id}: el usuario ya tenía el curso. Revisá si corresponde devolver el pago ${paymentId}.`);
    } else {
      await grantAccess(order.userId, order.courseId, order._id);
    }
    order.status = 'paid';
    order.paymentId = paymentId;
    await order.save();
  } else if (['refunded', 'charged_back'].includes(payment.status) && order.paymentId === paymentId) {
    // Se corta el acceso pero se conserva el progreso.
    await Enrollment.updateOne({ orderId: order._id }, { $set: { status: 'suspended' } });
    order.status = 'refunded';
    await order.save();
  }
}

/** Consulta a Mercado Pago por una orden, por si el aviso no llegó. */
export async function syncOrder(order) {
  if (order.provider === 'mercadopago' && order.status === 'pending' && config.PAYMENTS_MODE === 'mercadopago') {
    for (const p of await mp.findPayments(order._id)) await applyPayment(p);
  }
  return Order.findById(order._id);
}

export async function reconcilePending() {
  const orders = await Order.find({
    provider: 'mercadopago', status: 'pending', createdAt: { $gt: new Date(Date.now() - 72 * HOUR) },
  }).sort({ createdAt: -1 }).limit(100);
  for (const o of orders) {
    try { await syncOrder(o); } catch (e) { console.error(`No se pudo revisar la orden ${o._id}:`, e.message); }
  }
}

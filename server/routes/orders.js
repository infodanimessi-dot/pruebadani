import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { Order } from '../models/index.js';
import { HttpError, checkId, requireAuth, validate } from '../middleware/index.js';
import { applyPayment, startCheckout, syncOrder } from '../services/orders.js';
import { mp, validSignature } from '../services/mercadopago.js';

const router = Router();
router.param('id', checkId);

router.post('/orders', requireAuth, validate(z.object({
  courseId: z.string().refine(mongoose.isValidObjectId, 'Curso inválido'),
})), async (req, res) => {
  res.status(201).json(await startCheckout(req.user, req.body.courseId));
});

async function ownOrder(req) {
  const order = await Order.findOne({ _id: req.params.id, userId: req.user._id });
  if (!order) throw new HttpError(404, 'Orden no encontrada');
  return order;
}
const view = (o) => ({ id: o._id, courseId: o.courseId, status: o.status, amount: o.amount, currency: o.currency, provider: o.provider });

/** La página de retorno consulta acá. El pago se verifica contra Mercado Pago, no contra la URL. */
router.get('/orders/:id', requireAuth, async (req, res) => {
  res.json({ order: view(await syncOrder(await ownOrder(req))) });
});

/** Solo existe en modo demo. */
router.post('/orders/:id/demo-pay', requireAuth, async (req, res) => {
  const order = await ownOrder(req);
  if (config.PAYMENTS_MODE !== 'demo' || order.provider !== 'demo') throw new HttpError(404, 'No encontrado');
  await applyPayment({
    id: `demo-${order._id}`, status: 'approved', external_reference: String(order._id),
    transaction_amount: order.amount, currency_id: order.currency,
  });
  res.json({ order: view(await Order.findById(order._id)) });
});

router.post('/webhooks/mercadopago', async (req, res) => {
  if (config.PAYMENTS_MODE !== 'mercadopago') throw new HttpError(404, 'No encontrado');
  const dataId = String(req.query['data.id'] ?? '');
  const ok = validSignature({ signature: req.get('x-signature'), requestId: req.get('x-request-id'), dataId });
  if (!ok) throw new HttpError(401, 'Firma inválida');
  if ((req.query.type ?? req.body?.type) === 'payment' && dataId) {
    let payment;
    try { payment = await mp.getPayment(dataId); } catch (e) {
      if (e?.status !== 404) throw e; // un 500 hace que Mercado Pago vuelva a avisar
    }
    if (payment) await applyPayment(payment);
  }
  res.sendStatus(200);
});

export default router;

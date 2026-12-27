import crypto from 'node:crypto';
import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';
import { config } from '../config.js';

const client = config.MP_ACCESS_TOKEN
  ? new MercadoPagoConfig({ accessToken: config.MP_ACCESS_TOKEN, options: { timeout: 10000 } })
  : null;

/** Único lugar que habla con Mercado Pago (en los tests se reemplazan estos métodos). */
export const mp = {
  async createCheckout(order, course, payerEmail) {
    const back = `${config.appUrl}/pago/${order._id}`;
    const pref = await new Preference(client).create({
      body: {
        items: [{
          id: String(course._id), title: course.title, quantity: 1,
          unit_price: order.amount, currency_id: order.currency,
        }],
        payer: { email: payerEmail },
        external_reference: String(order._id),
        back_urls: { success: back, pending: back, failure: back },
        // Mercado Pago solo acepta el retorno automático con una dirección https.
        ...(back.startsWith('https://') && { auto_return: 'approved' }),
      },
      requestOptions: { idempotencyKey: String(order._id) },
    });
    return pref.init_point;
  },
  getPayment: (id) => new Payment(client).get({ id }),
  async findPayments(orderId) {
    const r = await new Payment(client).search({ options: { external_reference: String(orderId) } });
    return r.results || [];
  },
};

/** Comprueba que el aviso venga de Mercado Pago (cabecera x-signature). */
export function validSignature({ signature = '', requestId = '', dataId = '' }, secret = config.MP_WEBHOOK_SECRET) {
  if (!secret) return false;
  const parts = Object.fromEntries(signature.split(',').map((s) => s.trim().split('=')));
  if (!parts.ts || !parts.v1) return false;
  let manifest = '';
  if (dataId) manifest += `id:${dataId.toLowerCase()};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${parts.ts};`;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(manifest).digest('hex'));
  const received = Buffer.from(parts.v1);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

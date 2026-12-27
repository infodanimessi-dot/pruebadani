// Prueba la API completa. Necesita una base VACÍA y descartable:
//   MONGODB_URI_TEST="mongodb+srv://.../cursos-test" npm test
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const uri = process.env.MONGODB_URI_TEST;
const skip = uri ? false : 'definí MONGODB_URI_TEST para correrla';
Object.assign(process.env, {
  NODE_ENV: 'test', MONGODB_URI: uri || 'x', JWT_SECRET: 'x'.repeat(40),
  PAYMENTS_MODE: 'mercadopago', MP_ACCESS_TOKEN: 'TEST', MP_WEBHOOK_SECRET: 'secreto', CURRENCY: 'ARS',
});

let server, base, mongoose, M, mp, payments;
const run = Date.now();

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, {
      method, headers: { cookie, ...(body && { 'Content-Type': 'application/json' }), ...headers }, body: body && JSON.stringify(body),
    });
    const set = res.headers.getSetCookie().find((c) => c.startsWith('session='));
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, set, text, cookie };
  };
}
const notify = (id, secret = 'secreto') => {
  const ts = '1700000000';
  const v1 = crypto.createHmac('sha256', secret).update(`id:${id};request-id:r1;ts:${ts};`).digest('hex');
  return client()('POST', `/api/webhooks/mercadopago?data.id=${id}&type=payment`, { type: 'payment' }, { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': 'r1' });
};

before(async () => {
  if (skip) return;
  mongoose = (await import('mongoose')).default;
  M = await import('../server/models/index.js');
  ({ mp } = await import('../server/services/mercadopago.js'));
  const { createApp } = await import('../server/app.js');
  await mongoose.connect(uri);
  await M.ensureIndexes();
  payments = new Map();
  mp.createCheckout = async (o) => `https://pago.test/${o._id}`;
  mp.getPayment = async (id) => { const p = payments.get(id); if (!p) throw Object.assign(new Error('no'), { status: 404 }); return p; };
  mp.findPayments = async (ref) => [...payments.values()].filter((p) => p.external_reference === String(ref));
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.close(); await mongoose?.disconnect(); });

test('recorrido completo: registro, compra, avance y reembolso', { skip }, async (t) => {
  const ana = client(), admin = client(), otro = client();
  const mail = (n) => `${n}-${run}@test.com`;
  const pass = 'clave-segura-1';
  let courseId, lessons, orderId;

  await t.test('login y permisos', async () => {
    assert.equal((await ana('GET', '/api/auth/me')).status, 401);
    const r = await ana('POST', '/api/auth/register', { name: 'Ana', email: mail('ANA'), password: pass, role: 'admin' });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.role, 'user', 'nadie puede registrarse como admin');
    assert.match(r.set, /HttpOnly/); assert.match(r.set, /SameSite=Lax/);
    assert.ok(!r.text.includes('passwordHash'));
    assert.equal((await ana('GET', '/api/auth/me')).status, 200);
    assert.equal((await otro('POST', '/api/auth/register', { name: 'Ana', email: mail('ana'), password: pass })).status, 409);
    assert.equal((await otro('POST', '/api/auth/login', { email: mail('ana'), password: 'incorrecta' })).status, 401);
    assert.equal((await otro('POST', '/api/auth/login', { email: { $ne: null }, password: 'x' })).status, 400);
    assert.equal((await ana('GET', '/api/admin/courses')).status, 403);
    assert.equal((await otro('GET', '/api/admin/courses')).status, 401);
  });

  await t.test('el admin arma y publica un curso', async () => {
    await admin('POST', '/api/auth/register', { name: 'Admin', email: mail('admin'), password: pass });
    await M.User.updateOne({ email: mail('admin') }, { $set: { role: 'admin' } });
    let r = await admin('POST', '/api/admin/courses', { title: 'Curso', price: 5000 });
    assert.equal(r.status, 201);
    courseId = r.data.course._id;
    assert.equal((await admin('POST', `/api/admin/courses/${courseId}/publish`, { published: true })).status, 400);
    const add = (b) => admin('POST', `/api/admin/courses/${courseId}/lessons`, b);
    lessons = [];
    for (const b of [
      { title: 'Quiz', type: 'quiz', questions: [{ prompt: '1+1', options: ['1', '2'], correct: 1 }] },
      { title: 'Intro', type: 'text', content: 'CONTENIDO-1' },
      { title: 'Final', type: 'video', videoUrl: 'https://youtu.be/aqz-KE-bpKQ', content: 'SECRETO-3' },
    ]) { r = await add(b); assert.equal(r.status, 201, r.text); lessons.push(r.data.lesson._id); }
    assert.equal((await add({ title: 'Malo', type: 'quiz' })).status, 400);
    lessons = [lessons[1], lessons[0], lessons[2]];
    r = await admin('PUT', `/api/admin/courses/${courseId}/lesson-order`, { ids: lessons });
    assert.deepEqual(r.data.lessons.map((l) => l.title), ['Intro', 'Quiz', 'Final']);
    assert.equal((await ana('GET', `/api/courses/${courseId}`)).status, 404, 'un borrador no es público');
    assert.equal((await admin('POST', `/api/admin/courses/${courseId}/publish`, { published: true })).status, 200);
    r = await ana('GET', `/api/courses/${courseId}`);
    assert.ok(!r.text.includes('CONTENIDO') && !r.text.includes('SECRETO') && !r.text.includes('correct'));
  });

  await t.test('sin pago verificado no hay acceso', async () => {
    let r = await ana('POST', '/api/orders', { courseId, amount: 1 });
    orderId = r.data.orderId;
    assert.ok(r.data.checkoutUrl);
    assert.equal((await ana('POST', '/api/orders', { courseId })).data.orderId, orderId, 'retoma la misma orden');
    assert.equal((await M.Order.findById(orderId)).amount, 5000, 'el precio sale de la base');
    assert.equal((await ana('POST', `/api/orders/${orderId}/demo-pay`)).status, 404, 'el demo no existe con pagos reales');
    assert.equal((await ana('GET', `/api/courses/${courseId}/timeline`)).status, 403);
    assert.equal((await ana('GET', `/api/lessons/${lessons[0]}`)).status, 403);
    assert.equal((await admin('GET', `/api/orders/${orderId}`)).status, 404, 'orden ajena');
    const pay = (id, extra) => payments.set(id, { id, status: 'approved', external_reference: orderId, transaction_amount: 5000, currency_id: 'ARS', ...extra });
    pay('10', { transaction_amount: 1 });
    assert.equal((await notify('10')).status, 200);
    pay('11', { status: 'rejected' });
    await notify('11');
    assert.equal((await M.Order.findById(orderId)).status, 'pending');
    pay('12');
    assert.equal((await notify('12', 'otro-secreto')).status, 401);
    assert.equal((await M.Order.findById(orderId)).status, 'pending');
    assert.equal((await notify('999')).status, 200, 'la simulación de MP usa un id inexistente');
  });

  await t.test('el pago habilita una sola vez, aunque el aviso se repita', async () => {
    await Promise.all([notify('12'), notify('12'), notify('12')]);
    await notify('12');
    assert.equal(await M.Enrollment.countDocuments({ courseId }), 1);
    assert.equal((await ana('GET', `/api/orders/${orderId}`)).data.order.status, 'paid');
    assert.equal((await ana('POST', '/api/orders', { courseId })).status, 409);
  });

  await t.test('el camino se abre paso a paso', async () => {
    let r = await ana('GET', `/api/courses/${courseId}/timeline`);
    assert.deepEqual(r.data.items.map((i) => i.state), ['available', 'locked', 'locked']);
    r = await ana('GET', `/api/lessons/${lessons[2]}`);
    assert.equal(r.status, 403); assert.ok(!r.text.includes('SECRETO'));
    assert.equal((await ana('POST', `/api/lessons/${lessons[2]}/complete`)).status, 403, 'no se puede saltear');
    r = await ana('POST', `/api/lessons/${lessons[0]}/complete`);
    assert.equal(r.data.percent, 33);
    r = await ana('GET', `/api/lessons/${lessons[1]}`);
    assert.ok(!r.text.includes('"correct"'), 'la respuesta correcta no viaja');
    assert.equal((await ana('POST', `/api/lessons/${lessons[1]}/complete`)).status, 400);
    r = await ana('POST', `/api/lessons/${lessons[1]}/complete`, { answers: [0] });
    assert.equal(r.data.result.passed, false);
    assert.equal(r.data.items[2].state, 'locked');
    r = await ana('POST', `/api/lessons/${lessons[1]}/complete`, { answers: [1] });
    assert.equal(r.data.items[2].state, 'available');
    r = await ana('GET', `/api/lessons/${lessons[2]}`);
    assert.match(r.data.lesson.video.src, /youtube-nocookie/);
    r = await ana('POST', `/api/lessons/${lessons[2]}/complete`);
    assert.equal(r.data.percent, 100);
    assert.equal((await admin('GET', `/api/admin/courses/${courseId}/students`)).data.students[0].percent, 100);
    assert.equal((await ana('GET', '/api/my-courses')).data.courses[0].percent, 100);
  });

  await t.test('el reembolso corta el acceso y una nueva compra conserva el avance', async () => {
    payments.get('12').status = 'refunded';
    await notify('12');
    assert.equal((await ana('GET', `/api/lessons/${lessons[0]}`)).status, 403);
    const r = await ana('POST', '/api/orders', { courseId });
    assert.notEqual(r.data.orderId, orderId);
    payments.set('13', { id: '13', status: 'approved', external_reference: r.data.orderId, transaction_amount: 5000, currency_id: 'ARS' });
    // Sin aviso: la página de retorno consulta y lo resuelve.
    assert.equal((await ana('GET', `/api/orders/${r.data.orderId}`)).data.order.status, 'paid');
    assert.equal((await ana('GET', `/api/courses/${courseId}/timeline`)).data.percent, 100);
  });

  await t.test('cambiar o recuperar la contraseña cierra las otras sesiones', async () => {
    const otra = client();
    await otra('POST', '/api/auth/login', { email: mail('ana'), password: pass });
    assert.equal((await ana('POST', '/api/auth/password', { current: pass, password: 'nueva-clave-2' })).status, 200);
    assert.equal((await otra('GET', '/api/auth/me')).status, 401);
    assert.equal((await ana('GET', '/api/auth/me')).status, 200);
    const token = 'a'.repeat(64);
    await M.User.updateOne({ email: mail('ana') }, { $set: { resetHash: crypto.createHash('sha256').update(token).digest('hex'), resetExpires: new Date(Date.now() + 60000) } });
    assert.equal((await otra('POST', '/api/auth/reset', { token, password: 'tercera-clave-3' })).status, 200);
    assert.equal((await ana('GET', '/api/auth/me')).status, 401);
    assert.equal((await otra('POST', '/api/auth/reset', { token, password: 'cuarta-clave-4' })).status, 400, 'el enlace sirve una vez');
    await otra('POST', '/api/auth/logout');
  });

  await t.test('frena los intentos repetidos de login', async () => {
    let last;
    for (let i = 0; i < 11; i++) last = await otro('POST', '/api/auth/login', { email: mail('nadie'), password: 'x' });
    assert.equal(last.status, 429);
  });
});

import crypto from 'node:crypto';
import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { User } from '../models/index.js';
import { HttpError, requireAuth, validate } from '../middleware/index.js';
import { checkPassword, endSession, hashPassword, publicUser, sha256, startSession } from '../services/auth.js';
import { sendResetEmail } from '../services/email.js';

const router = Router();
const email = z.string('Falta el email').trim().toLowerCase().max(200).pipe(z.email('El email no es válido'));
const password = z.string('Falta la contraseña').min(8, 'La contraseña necesita al menos 8 caracteres')
  .refine((v) => Buffer.byteLength(v) <= 72, 'La contraseña es demasiado larga');

const limiter = (limit, keyGenerator) => rateLimit({
  windowMs: 15 * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false,
  ...(keyGenerator && { keyGenerator }),
  message: { error: 'Demasiados intentos. Esperá unos minutos.' },
});
const perIp = limiter(60);
const perAccount = limiter(10, (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.email ?? '').toLowerCase().trim()}`);

router.post('/register', perIp, validate(z.object({
  name: z.string('Falta tu nombre').trim().min(2, 'Escribí tu nombre').max(80), email, password,
})), async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.exists({ email })) throw new HttpError(409, 'Ya existe una cuenta con ese email');
  const user = await User.create({ name, email, passwordHash: await hashPassword(password) });
  startSession(res, user);
  res.status(201).json({ user: publicUser(user) });
});

router.post('/login', perIp, perAccount, validate(z.object({ email, password: z.string('Falta la contraseña').max(200) })), async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  const ok = await checkPassword(req.body.password, user?.passwordHash);
  if (!user || !ok) throw new HttpError(401, 'Email o contraseña incorrectos');
  startSession(res, user);
  res.json({ user: publicUser(user) });
});

router.post('/logout', (_req, res) => { endSession(res); res.json({ ok: true }); });

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

router.post('/password', requireAuth, perIp, validate(z.object({ current: z.string('Falta la contraseña actual').max(200), password })), async (req, res) => {
  if (!(await checkPassword(req.body.current, req.user.passwordHash))) throw new HttpError(400, 'La contraseña actual no es correcta');
  req.user.passwordHash = await hashPassword(req.body.password);
  req.user.tokenVersion += 1; // cierra las demás sesiones
  await req.user.save();
  startSession(res, req.user);
  res.json({ ok: true });
});

router.post('/forgot', perIp, perAccount, validate(z.object({ email })), async (req, res) => {
  // Responde lo mismo exista o no la cuenta, y sin esperar al envío.
  res.json({ ok: true });
  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user) return;
    const token = crypto.randomBytes(32).toString('hex');
    user.resetHash = sha256(token);
    user.resetExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();
    await sendResetEmail(user.email, `${config.appUrl}/restablecer#${token}`);
  } catch (e) { console.error('Error al recuperar contraseña:', e); }
});

router.post('/reset', perIp, validate(z.object({ token: z.string().length(64, 'El enlace no es válido'), password })), async (req, res) => {
  const user = await User.findOneAndUpdate(
    { resetHash: sha256(req.body.token), resetExpires: { $gt: new Date() } },
    { $set: { passwordHash: await hashPassword(req.body.password) }, $inc: { tokenVersion: 1 }, $unset: { resetHash: 1, resetExpires: 1 } },
    { returnDocument: 'after' },
  );
  if (!user) throw new HttpError(400, 'El enlace venció o ya se usó. Pedí uno nuevo.');
  startSession(res, user);
  res.json({ user: publicUser(user) });
});

export default router;

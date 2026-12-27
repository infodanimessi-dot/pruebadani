import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { readToken } from '../services/auth.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Valida req.body con un esquema de Zod y deja solo los campos permitidos. */
export const validate = (schema) => (req, _res, next) => {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) throw new HttpError(400, r.error.issues[0].message);
  req.body = r.data;
  next();
};

export const checkId = (_req, _res, next, value) =>
  next(mongoose.isValidObjectId(value) ? undefined : new HttpError(404, 'No encontrado'));

/** Carga req.user si la cookie es válida y la sesión no fue revocada. */
export async function loadUser(req, _res, next) {
  const data = readToken(req.cookies?.session);
  if (data) {
    const user = await User.findById(data.sub);
    if (user && user.tokenVersion === data.tv) req.user = user;
  }
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Tenés que iniciar sesión');
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Tenés que iniciar sesión');
  if (req.user.role !== 'admin') throw new HttpError(403, 'No tenés permiso');
  next();
}

export function errorHandler(err, _req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  if (err.code === 11000) { status = 409; message = 'Ese dato ya existe'; }
  if (status >= 500) { console.error(err); message = 'Ocurrió un error. Probá de nuevo.'; }
  else if (err.type === 'entity.parse.failed') message = 'Datos inválidos';
  res.status(status).json({ error: message });
}

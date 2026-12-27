import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

const WEEK = 7 * 24 * 60 * 60;
const cookieOptions = { httpOnly: true, secure: config.isProd, sameSite: 'lax', path: '/' };
// Se compara contra este hash cuando el email no existe, para que ambos casos tarden lo mismo.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 12);

export const hashPassword = (password) => bcrypt.hash(password, 12);
export const checkPassword = (password, hash) => bcrypt.compare(password, hash || DUMMY_HASH);

export function startSession(res, user) {
  const token = jwt.sign({ role: user.role, tv: user.tokenVersion }, config.JWT_SECRET, {
    subject: String(user._id), expiresIn: WEEK, algorithm: 'HS256',
  });
  res.cookie('session', token, { ...cookieOptions, maxAge: WEEK * 1000 });
}

export const endSession = (res) => res.clearCookie('session', cookieOptions);

export function readToken(token) {
  if (!token) return null;
  try { return jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] }); } catch { return null; }
}

export const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
export const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role });

import path from 'node:path';
import { existsSync } from 'node:fs';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { config } from './config.js';
import { errorHandler, loadUser } from './middleware/index.js';
import authRoutes from './routes/auth.js';
import courseRoutes from './routes/courses.js';
import orderRoutes from './routes/orders.js';
import adminRoutes from './routes/admin.js';

const dist = path.join(import.meta.dirname, '../client/dist');

export function createApp() {
  const app = express();
  app.set('trust proxy', config.TRUST_PROXY); // Render recibe el tráfico a través de un proxy
  app.use(helmet({
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, // YouTube exige conocer el origen
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", 'data:', 'https:'],
        mediaSrc: ["'self'", 'https:'],
        frameSrc: ['https://www.youtube-nocookie.com', 'https://player.vimeo.com', 'https://iframe.mediadelivery.net'],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
  }));

  app.get('/api/health', (_req, res) => {
    const ok = mongoose.connection.readyState === 1;
    res.status(ok ? 200 : 503).json({ ok });
  });
  app.get('/api/config', (_req, res) => res.json({ paymentsMode: config.PAYMENTS_MODE, currency: config.CURRENCY }));

  app.use('/api', express.json({ limit: '500kb' }), cookieParser(), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, loadUser);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', courseRoutes, orderRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'No encontrado' }));

  if (existsSync(dist)) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(dist, { index: false }));
    app.get('/{*path}', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dist }));
  }
  app.use(errorHandler);
  return app;
}

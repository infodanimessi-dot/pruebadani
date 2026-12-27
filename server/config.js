import { z } from 'zod';

const optional = z.string().trim().optional().transform((v) => v || undefined);

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(3000),
  MONGODB_URI: z.string().min(1, 'Falta MONGODB_URI'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  APP_URL: optional,
  RENDER_EXTERNAL_URL: optional,
  TRUST_PROXY: z.coerce.number().default(1),
  ADMIN_EMAIL: optional,
  ADMIN_PASSWORD: optional,
  PAYMENTS_MODE: z.enum(['demo', 'mercadopago', 'off']).default('off'),
  CURRENCY: z.string().length(3).default('ARS'),
  MP_ACCESS_TOKEN: optional,
  MP_WEBHOOK_SECRET: optional,
  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,
  BUNNY_LIBRARY_ID: optional,
  BUNNY_TOKEN_KEY: optional,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Configuración incompleta:');
  for (const i of parsed.error.issues) console.error(` - ${i.path.join('.')}: ${i.message}`);
  process.exit(1);
}

export const config = parsed.data;
config.isProd = config.NODE_ENV === 'production';
config.appUrl = (config.APP_URL || config.RENDER_EXTERNAL_URL || 'http://localhost:5173').replace(/\/$/, '');

if (config.PAYMENTS_MODE === 'mercadopago' && (!config.MP_ACCESS_TOKEN || !config.MP_WEBHOOK_SECRET)) {
  console.error('PAYMENTS_MODE=mercadopago necesita MP_ACCESS_TOKEN y MP_WEBHOOK_SECRET.');
  process.exit(1);
}
if (config.isProd && config.PAYMENTS_MODE === 'demo') {
  console.warn('ATENCIÓN: pagos en modo demo. Cualquier usuario puede acceder a los cursos sin pagar.');
}

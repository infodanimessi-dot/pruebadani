import { config } from '../config.js';

export const emailEnabled = Boolean(config.RESEND_API_KEY && config.EMAIL_FROM);

export async function sendResetEmail(to, link) {
  if (!emailEnabled) {
    // En desarrollo el enlace aparece en la consola. En producción no se registra: da acceso a la cuenta.
    if (!config.isProd) console.log(`Enlace para restablecer la contraseña de ${to}: ${link}`);
    else console.warn('Se pidió recuperar una contraseña, pero falta configurar RESEND_API_KEY y EMAIL_FROM.');
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: config.EMAIL_FROM,
      to,
      subject: 'Restablecé tu contraseña',
      text: `Para elegir una contraseña nueva, entrá a este enlace (vence en 1 hora):\n\n${link}\n\nSi no lo pediste, ignorá este mensaje.`,
    }),
  });
  if (!res.ok) console.error('Resend rechazó el email:', res.status, await res.text());
}

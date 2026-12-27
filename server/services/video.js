import { sha256 } from './auth.js';
import { config } from '../config.js';

/**
 * Convierte lo que cargó el administrador en algo que el front puede mostrar.
 * Acepta YouTube, Vimeo, un .mp4 por https o "bunny:ID_DEL_VIDEO" (enlace firmado, vence en 4 horas).
 */
export function resolveVideo(raw) {
  if (!raw) return null;
  if (raw.startsWith('bunny:')) {
    if (!config.BUNNY_LIBRARY_ID || !config.BUNNY_TOKEN_KEY) return null;
    const id = raw.slice(6).trim();
    const expires = Math.floor(Date.now() / 1000) + 4 * 60 * 60;
    const token = sha256(config.BUNNY_TOKEN_KEY + id + expires);
    return {
      kind: 'iframe',
      src: `https://iframe.mediadelivery.net/embed/${config.BUNNY_LIBRARY_ID}/${encodeURIComponent(id)}?token=${token}&expires=${expires}`,
    };
  }
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.replace(/^(www|m)\./, '');
  if (host === 'youtu.be' || host === 'youtube.com') {
    const id = host === 'youtu.be'
      ? url.pathname.slice(1)
      : url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
    return /^[\w-]{6,20}$/.test(id || '') ? { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = url.pathname.match(/(\d+)(?:\/(\w+))?/);
    if (!m) return null;
    const hash = url.searchParams.get('h') || m[2];
    return { kind: 'iframe', src: `https://player.vimeo.com/video/${m[1]}${hash ? `?h=${hash}` : ''}` };
  }
  return { kind: 'file', src: url.href };
}

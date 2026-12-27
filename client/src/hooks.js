import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { APP_NAME } from './settings.js';

/** Carga datos de la API: { data, error, reload, setData }. */
export function useLoad(url) {
  const [state, setState] = useState({ url: null, data: null, error: null });
  const reload = useCallback(async () => {
    try { setState({ url, data: await api.get(url), error: null }); }
    catch (error) { setState({ url, data: null, error }); }
  }, [url]);
  useEffect(() => {
    let alive = true;
    api.get(url).then(
      (data) => alive && setState({ url, data, error: null }),
      (error) => alive && setState({ url, data: null, error }),
    );
    return () => { alive = false; };
  }, [url]);
  const fresh = state.url === url;
  return {
    data: fresh ? state.data : null,
    error: fresh ? state.error : null,
    reload,
    setData: (data) => setState({ url, data, error: null }),
  };
}

/** Ejecuta una acción mostrando espera y error: { run, busy, error }. */
export function useAction(fn) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (...args) => {
    setBusy(true); setError('');
    try { return await fn(...args); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  return { run, busy, error };
}

export function useTitle(title) {
  useEffect(() => { document.title = title ? `${title} | ${APP_NAME}` : APP_NAME; }, [title]);
}

export const money = (n, currency = 'ARS') =>
  n === 0 ? 'Gratis' : new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
export const date = (d) => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

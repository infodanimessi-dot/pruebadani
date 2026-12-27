import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, config: {}, error: '' });

  useEffect(() => {
    Promise.all([
      api.get('/auth/me').catch((e) => { if (e.status === 401) return { user: null }; throw e; }),
      api.get('/config'),
    ]).then(
      ([{ user }, config]) => setState({ loading: false, user, config, error: '' }),
      (e) => setState({ loading: false, user: null, config: {}, error: e.message }),
    );
  }, []);

  const setUser = (user) => setState((s) => ({ ...s, user }));
  const logout = async () => { await api.post('/auth/logout'); setUser(null); };

  if (state.loading) return <div className="center-screen"><div className="spinner-border" role="status"><span className="visually-hidden">Cargando</span></div></div>;
  if (state.error) return (
    <div className="center-screen text-center p-4">
      <div><h1 className="h4">No pudimos cargar la página</h1><p>{state.error}</p>
        <button className="btn btn-primary" onClick={() => location.reload()}>Reintentar</button></div>
    </div>
  );
  return <Ctx.Provider value={{ ...state, setUser, logout }}>{children}</Ctx.Provider>;
}

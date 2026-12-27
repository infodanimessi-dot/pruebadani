import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { ErrorNote, Field } from '../components/ui.jsx';
import { useAction, useTitle } from '../hooks.js';

const values = (form) => Object.fromEntries(new FormData(form));
const Box = ({ title, children }) => <div className="container auth-box"><h1 className="h2 mb-4">{title}</h1>{children}</div>;

function AuthForm({ register }) {
  useTitle(register ? 'Crear cuenta' : 'Ingresar');
  const { user, setUser } = useApp();
  const loc = useLocation();
  const from = loc.state?.from || '/mis-cursos';
  const { run, busy, error } = useAction(async (data) => {
    const r = await api.post(register ? '/auth/register' : '/auth/login', data);
    setUser(r.user);
  });
  if (user) return <Navigate to={from} replace />;
  return (
    <Box title={register ? 'Creá tu cuenta' : 'Ingresá a tu cuenta'}>
      <form onSubmit={(e) => { e.preventDefault(); run(values(e.currentTarget)); }}>
        {register && <Field label="Nombre" name="name" autoComplete="name" required minLength={2} />}
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Contraseña" name="password" type="password" required autoComplete={register ? 'new-password' : 'current-password'}
          minLength={register ? 8 : undefined} hint={register ? 'Al menos 8 caracteres' : undefined} />
        <ErrorNote>{error}</ErrorNote>
        <button className="btn btn-primary w-100" disabled={busy}>{register ? 'Crear cuenta' : 'Ingresar'}</button>
      </form>
      <p className="mt-4 mb-1">{register
        ? <>¿Ya tenés cuenta? <Link to="/ingresar" state={loc.state}>Ingresá</Link></>
        : <>¿No tenés cuenta? <Link to="/registro" state={loc.state}>Creala</Link></>}</p>
      {!register && <Link to="/olvide">Olvidé mi contraseña</Link>}
    </Box>
  );
}
export const Login = () => <AuthForm key="login" />;
export const Register = () => <AuthForm key="register" register />;

export function Forgot() {
  useTitle('Recuperar contraseña');
  const [sent, setSent] = useState(false);
  const { run, busy, error } = useAction(async (d) => { await api.post('/auth/forgot', d); setSent(true); });
  return (
    <Box title="Recuperá tu contraseña">
      {sent ? <p role="status">Si hay una cuenta con ese email, te va a llegar un enlace que vence en 1 hora. Revisá también el correo no deseado.</p> : (
        <form onSubmit={(e) => { e.preventDefault(); run(values(e.currentTarget)); }}>
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          <ErrorNote>{error}</ErrorNote>
          <button className="btn btn-primary w-100" disabled={busy}>Enviar enlace</button>
        </form>
      )}
    </Box>
  );
}

export function Reset() {
  useTitle('Nueva contraseña');
  const { setUser } = useApp();
  const navigate = useNavigate();
  const token = useLocation().hash.slice(1);
  const { run, busy, error } = useAction(async (d) => {
    const r = await api.post('/auth/reset', { ...d, token });
    setUser(r.user);
    navigate('/mis-cursos', { replace: true });
  });
  return (
    <Box title="Elegí una contraseña nueva">
      <form onSubmit={(e) => { e.preventDefault(); run(values(e.currentTarget)); }}>
        <Field label="Contraseña nueva" name="password" type="password" autoComplete="new-password" required minLength={8} hint="Al menos 8 caracteres" />
        <ErrorNote>{error}</ErrorNote>
        <button className="btn btn-primary w-100" disabled={busy}>Guardar e ingresar</button>
      </form>
    </Box>
  );
}

export function Account() {
  useTitle('Mi cuenta');
  const { user } = useApp();
  const [ok, setOk] = useState(false);
  const { run, busy, error } = useAction(async (form) => { setOk(false); await api.post('/auth/password', values(form)); form.reset(); setOk(true); });
  return (
    <Box title="Mi cuenta">
      <p className="mb-4"><strong>{user.name}</strong><br />{user.email}</p>
      <h2 className="h5">Cambiar contraseña</h2>
      <form onSubmit={(e) => { e.preventDefault(); run(e.currentTarget); }}>
        <Field label="Contraseña actual" name="current" type="password" autoComplete="current-password" required />
        <Field label="Contraseña nueva" name="password" type="password" autoComplete="new-password" required minLength={8} hint="Al menos 8 caracteres. Se cierran las demás sesiones." />
        <ErrorNote>{error}</ErrorNote>
        {ok && <div className="alert alert-success py-2" role="status">Contraseña actualizada</div>}
        <button className="btn btn-primary" disabled={busy}>Guardar</button>
      </form>
    </Box>
  );
}

import { Link, Navigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';

export function Status({ error }) {
  if (error) return (
    <div className="container py-5"><div className="alert alert-danger">{error.message}</div><Link to="/">Volver al inicio</Link></div>
  );
  return <div className="text-center py-5"><div className="spinner-border" role="status"><span className="visually-hidden">Cargando</span></div></div>;
}

export const ErrorNote = ({ children }) => children ? <div className="alert alert-danger py-2" role="alert">{children}</div> : null;

export function Field({ label, hint, id, children, ...input }) {
  const key = id || input.name;
  return (
    <div className="mb-3">
      <label className="form-label" htmlFor={key}>{label}</label>
      {children || <input id={key} className="form-control" {...input} />}
      {hint && <div className="form-text">{hint}</div>}
    </div>
  );
}

export function Progress({ percent }) {
  return (
    <div className="d-flex align-items-center gap-2">
      <div className="progress flex-grow-1" role="progressbar" aria-label="Avance" aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100">
        <div className="progress-bar" style={{ width: `${percent}%` }} />
      </div>
      <span className="small fw-semibold">{percent}%</span>
    </div>
  );
}

/** Protege rutas en la interfaz. La protección real está en el backend. */
export function Protected({ admin, children }) {
  const { user } = useApp();
  const loc = useLocation();
  if (!user) return <Navigate to="/ingresar" replace state={{ from: loc.pathname }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}

export const TYPE_LABEL = { video: 'Video', text: 'Lectura', quiz: 'Quiz' };

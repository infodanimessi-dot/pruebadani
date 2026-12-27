import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { APP_NAME } from '../settings.js';

export default function Navbar() {
  const { user, logout, config } = useApp();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const close = () => setOpen(false);
  const item = (to, label) => <li className="nav-item"><NavLink className="nav-link" to={to} onClick={close}>{label}</NavLink></li>;

  return (
    <>
      {config.paymentsMode === 'demo' && <div className="demo-bar">Pagos en modo demo: no se cobra nada</div>}
      <nav className="navbar navbar-expand-md app-nav" data-bs-theme="dark">
        <div className="container">
          <Link className="navbar-brand" to="/" onClick={close}>{APP_NAME}</Link>
          <button className="navbar-toggler" aria-label="Menú" aria-expanded={open} onClick={() => setOpen(!open)}><span className="navbar-toggler-icon" /></button>
          <div className={`collapse navbar-collapse ${open ? 'show' : ''}`}>
            <ul className="navbar-nav ms-auto align-items-md-center">
              {item('/cursos', 'Cursos')}
              {user && item('/mis-cursos', 'Mis cursos')}
              {user?.role === 'admin' && item('/admin', 'Panel')}
              {user && item('/cuenta', 'Mi cuenta')}
              {user
                ? <li className="nav-item"><button className="nav-link btn btn-link" onClick={async () => { close(); await logout(); navigate('/'); }}>Salir</button></li>
                : <>{item('/ingresar', 'Ingresar')}<li className="nav-item ms-md-2"><Link className="btn btn-accent btn-sm" to="/registro" onClick={close}>Crear cuenta</Link></li></>}
            </ul>
          </div>
        </div>
      </nav>
    </>
  );
}

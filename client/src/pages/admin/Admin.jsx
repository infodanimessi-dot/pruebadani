import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { api } from '../../api.js';
import { useApp } from '../../context/AppContext.jsx';
import { ErrorNote, Status } from '../../components/ui.jsx';
import { date, money, useAction, useLoad, useTitle } from '../../hooks.js';

export function AdminLayout() {
  useTitle('Panel');
  return (
    <div className="container py-4">
      <ul className="nav nav-underline mb-4">
        <li className="nav-item"><NavLink end className="nav-link" to="/admin">Cursos</NavLink></li>
        <li className="nav-item"><NavLink className="nav-link" to="/admin/ordenes">Órdenes</NavLink></li>
      </ul>
      <Outlet />
    </div>
  );
}

export function AdminCourses() {
  const { config } = useApp();
  const navigate = useNavigate();
  const { data, error } = useLoad('/admin/courses');
  const demo = useAction(async () => { const r = await api.post('/admin/demo-course'); navigate(`/admin/cursos/${r.course._id}`); });
  if (!data) return <Status error={error} />;
  return (
    <>
      <div className="d-flex flex-wrap justify-content-between gap-2 mb-3">
        <h1 className="h3">Cursos</h1>
        <div className="d-flex gap-2">
          {data.courses.length === 0 && <button className="btn btn-outline-primary" disabled={demo.busy} onClick={demo.run}>Cargar curso de ejemplo</button>}
          <Link className="btn btn-primary" to="/admin/cursos/nuevo">Nuevo curso</Link>
        </div>
      </div>
      <ErrorNote>{demo.error}</ErrorNote>
      {data.courses.length === 0 ? <p>Todavía no creaste ningún curso.</p> : (
        <div className="table-responsive"><table className="table align-middle">
          <thead><tr><th>Curso</th><th>Estado</th><th className="text-end">Precio</th><th className="text-end">Lecciones</th><th className="text-end">Alumnos</th></tr></thead>
          <tbody>{data.courses.map((c) => (
            <tr key={c._id}>
              <td><Link to={`/admin/cursos/${c._id}`}>{c.title}</Link></td>
              <td>{c.published ? 'Publicado' : 'Borrador'}</td>
              <td className="text-end">{money(c.price, config.currency)}</td><td className="text-end">{c.lessons}</td><td className="text-end">{c.students}</td>
            </tr>))}</tbody>
        </table></div>
      )}
    </>
  );
}

const ORDER = { pending: 'Pendiente', paid: 'Pagada', refunded: 'Devuelta' };
export function AdminOrders() {
  const { data, error } = useLoad('/admin/orders');
  if (!data) return <Status error={error} />;
  return (
    <>
      <h1 className="h3 mb-3">Órdenes</h1>
      {data.orders.length === 0 ? <p>Todavía no hay compras.</p> : (
        <div className="table-responsive"><table className="table align-middle">
          <thead><tr><th>Fecha</th><th>Alumno</th><th>Curso</th><th className="text-end">Monto</th><th>Estado</th><th>Pago</th></tr></thead>
          <tbody>{data.orders.map((o) => (
            <tr key={o.id}><td className="text-nowrap">{date(o.createdAt)}</td><td>{o.user}</td><td>{o.course}</td><td className="text-end">{money(o.amount, o.currency)}</td>
              <td>{ORDER[o.status]}</td><td>{o.provider === 'demo' ? 'Demo' : o.paymentId || 'Sin pago'}</td></tr>))}</tbody>
        </table></div>
      )}
    </>
  );
}

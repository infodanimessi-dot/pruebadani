import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../context/AppContext.jsx';
import { ErrorNote, Progress, Status, TYPE_LABEL } from '../components/ui.jsx';
import { money, useAction, useLoad, useTitle } from '../hooks.js';

const Cover = ({ course }) => course.imageUrl
  ? <img className="cover" src={course.imageUrl} alt="" loading="lazy" />
  : <div className="cover cover-empty" aria-hidden="true"><i /><i /><i /><i /></div>;

export function Catalog({ home }) {
  useTitle(home ? '' : 'Cursos');
  const { config } = useApp();
  const { data, error } = useLoad('/courses');
  return (
    <>
      {home && (
        <header className="hero"><div className="container">
          <h1>Aprendé un paso a la vez</h1>
          <p>Cada curso es un camino: completás una lección y se abre la siguiente.</p>
        </div></header>
      )}
      <section className="container py-5">
        <h2 className="mb-4">Cursos</h2>
        {!data ? <Status error={error} /> : data.courses.length === 0 ? <p>Todavía no hay cursos publicados.</p> : (
          <div className="course-grid">
            {data.courses.map((c) => (
              <Link key={c.id} to={`/cursos/${c.id}`} className="course-card">
                <Cover course={c} />
                <div className="p-3">
                  <h3 className="h5">{c.title}</h3>
                  <p className="text-secondary">{c.summary}</p>
                  <strong>{money(c.price, config.currency)}</strong>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function CourseDetail() {
  const { id } = useParams();
  const { user, config } = useApp();
  const navigate = useNavigate();
  const { data, error } = useLoad(`/courses/${id}`);
  useTitle(data?.course.title);
  const buy = useAction(async () => {
    if (!user) return navigate('/ingresar', { state: { from: `/cursos/${id}` } });
    const r = await api.post('/orders', { courseId: id });
    if (r.enrolled) navigate(`/aprender/${id}`);
    else if (r.checkoutUrl) window.location.assign(r.checkoutUrl);
    else navigate(`/pago/${r.orderId}`);
  });
  if (!data) return <Status error={error} />;
  const { course, lessons, enrollment } = data;
  const minutes = lessons.reduce((n, l) => n + l.durationMin, 0);
  return (
    <div className="container py-5">
      <div className="row g-5">
        <div className="col-lg-7">
          <h1>{course.title}</h1>
          <p className="lead">{course.summary}</p>
          <div className="lesson-text mb-5">{course.description}</div>
          <h2 className="h4">Qué vas a recorrer</h2>
          <ol className="syllabus">
            {lessons.map((l) => <li key={l.id}><span>{l.title}</span><small>{TYPE_LABEL[l.type]}</small></li>)}
          </ol>
        </div>
        <aside className="col-lg-5">
          <div className="buy-box">
            <Cover course={course} />
            <div className="p-4">
              <div className="price">{money(course.price, config.currency)}</div>
              <p className="text-secondary">{lessons.length} lecciones{minutes > 0 && ` · ${minutes} min`}</p>
              <ErrorNote>{buy.error}</ErrorNote>
              {enrollment === 'active' && <Link className="btn btn-primary btn-lg w-100" to={`/aprender/${id}`}>Continuar el curso</Link>}
              {enrollment !== 'active' && (
                <button className="btn btn-primary btn-lg w-100" disabled={buy.busy} onClick={buy.run}>{course.price === 0 ? 'Empezar gratis' : 'Comprar curso'}</button>
              )}
              {enrollment === 'suspended' && <p className="small mt-3 mb-0">Tu acceso anterior está suspendido.</p>}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function MyCourses() {
  useTitle('Mis cursos');
  const { data, error } = useLoad('/my-courses');
  if (!data) return <Status error={error} />;
  return (
    <div className="container py-5">
      <h1 className="h2 mb-4">Mis cursos</h1>
      {data.courses.length === 0 && <p>Todavía no tenés cursos. <Link to="/cursos">Ver los disponibles</Link></p>}
      <div className="course-grid">
        {data.courses.map((c) => c.status === 'active' ? (
          <Link key={c.id} to={`/aprender/${c.id}`} className="course-card"><Cover course={c} /><div className="p-3"><h2 className="h5">{c.title}</h2><Progress percent={c.percent} /></div></Link>
        ) : (
          <div key={c.id} className="course-card is-off"><Cover course={c} /><div className="p-3"><h2 className="h5">{c.title}</h2><p className="mb-0">Acceso suspendido</p></div></div>
        ))}
      </div>
    </div>
  );
}

export function Payment() {
  const { id } = useParams();
  useTitle('Pago');
  const { config } = useApp();
  const { data, error, reload, setData } = useLoad(`/orders/${id}`);
  const [tries, setTries] = useState(0);
  const status = data?.order.status;
  const waiting = status === 'pending' && data.order.provider === 'mercadopago';
  useEffect(() => {
    if (!waiting || tries >= 10) return;
    const t = setTimeout(async () => { await reload(); setTries((n) => n + 1); }, 3000);
    return () => clearTimeout(t);
  }, [waiting, tries, reload]);
  const demo = useAction(async () => setData(await api.post(`/orders/${id}/demo-pay`)));
  if (!data) return <Status error={error} />;
  const { order } = data;
  return (
    <div className="container auth-box">
      {status === 'paid' && <><h1 className="h2">Pago confirmado</h1><p>Ya podés empezar.</p><Link className="btn btn-primary btn-lg" to={`/aprender/${order.courseId}`}>Ir al curso</Link></>}
      {status === 'refunded' && <><h1 className="h2">Pago devuelto</h1><p>Esta compra fue reembolsada.</p></>}
      {waiting && (
        <><h1 className="h2">{tries < 10 ? 'Estamos verificando tu pago' : 'El pago todavía no se confirmó'}</h1>
          <p>{tries < 10 ? 'Suele tardar unos segundos.' : 'Algunos medios de pago demoran más. Cuando se acredite, el curso aparece en Mis cursos.'}</p>
          {tries < 10 ? <div className="spinner-border" role="status"><span className="visually-hidden">Verificando</span></div>
            : <div className="d-flex gap-2"><button className="btn btn-primary" onClick={() => setTries(0)}>Volver a verificar</button><Link className="btn btn-outline-primary" to={`/cursos/${order.courseId}`}>Volver al curso</Link></div>}</>
      )}
      {status === 'pending' && order.provider === 'demo' && (
        <><h1 className="h2">Pago de prueba</h1><p>Total: <strong>{money(order.amount, order.currency)}</strong>. No se cobra nada.</p><ErrorNote>{demo.error}</ErrorNote>
          {config.paymentsMode === 'demo' && <button className="btn btn-primary btn-lg" disabled={demo.busy} onClick={demo.run}>Simular pago aprobado</button>}</>
      )}
    </div>
  );
}

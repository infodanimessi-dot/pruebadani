import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { ErrorNote, Field, Status, TYPE_LABEL } from '../../components/ui.jsx';
import { date, useAction, useLoad } from '../../hooks.js';
import LessonForm from './LessonForm.jsx';

function CourseForm({ course, onSaved }) {
  const [saved, setSaved] = useState(false);
  const save = useAction(async (form) => {
    setSaved(false);
    const f = Object.fromEntries(new FormData(form));
    const body = { ...f, price: Number(f.price) };
    const r = course ? await api.put(`/admin/courses/${course._id}`, body) : await api.post('/admin/courses', body);
    setSaved(true);
    onSaved(r.course);
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.run(e.currentTarget); }}>
      <Field label="Título" name="title" defaultValue={course?.title} required minLength={3} maxLength={120} />
      <Field label="Resumen" name="summary" defaultValue={course?.summary} maxLength={200} hint="Una frase para la tarjeta del catálogo" />
      <Field label="Descripción" id="description"><textarea id="description" name="description" className="form-control" rows={5} defaultValue={course?.description} /></Field>
      <div className="row">
        <div className="col-sm-4"><Field label="Precio" name="price" type="number" min="0" step="0.01" defaultValue={course?.price ?? 0} required hint="0 = gratis" /></div>
        <div className="col-sm-8"><Field label="Imagen de portada" name="imageUrl" type="url" placeholder="https://" defaultValue={course?.imageUrl} hint="Enlace a la imagen (opcional)" /></div>
      </div>
      <ErrorNote>{save.error}</ErrorNote>
      <button className="btn btn-primary" disabled={save.busy}>{course ? 'Guardar cambios' : 'Crear curso'}</button>
      {saved && <span className="ms-3 text-success" role="status">Guardado</span>}
    </form>
  );
}

function Lessons({ courseId, lessons, onChange }) {
  const [editing, setEditing] = useState(null); // null | 'new' | lección
  const move = useAction(async (i, d) => {
    const ids = lessons.map((l) => l._id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    onChange((await api.put(`/admin/courses/${courseId}/lesson-order`, { ids })).lessons);
  });
  const remove = useAction(async (l) => {
    if (!confirm(`¿Borrar "${l.title}"? También se borra el avance de los alumnos en esta lección.`)) return;
    await api.del(`/admin/lessons/${l._id}`);
    onChange(lessons.filter((x) => x._id !== l._id));
  });
  if (editing) return (
    <LessonForm courseId={courseId} lesson={editing === 'new' ? null : editing} onCancel={() => setEditing(null)}
      onSaved={(l) => { onChange(editing === 'new' ? [...lessons, l] : lessons.map((x) => (x._id === l._id ? l : x))); setEditing(null); }} />
  );
  return (
    <>
      <ErrorNote>{move.error || remove.error}</ErrorNote>
      {lessons.length === 0 && <p>Agregá la primera lección del camino.</p>}
      <ol className="admin-lessons">
        {lessons.map((l, i) => (
          <li key={l._id}>
            <div className="flex-grow-1"><strong>{i + 1}. {l.title}</strong>
              <div className="small text-secondary">{TYPE_LABEL[l.type]}{!l.required && ' · Opcional'}{l.unlockAfterDays > 0 && ` · Se abre a los ${l.unlockAfterDays} días`}</div></div>
            <div className="d-flex gap-1">
              <button className="btn btn-sm btn-outline-secondary" aria-label={`Subir ${l.title}`} disabled={i === 0 || move.busy} onClick={() => move.run(i, -1)}>↑</button>
              <button className="btn btn-sm btn-outline-secondary" aria-label={`Bajar ${l.title}`} disabled={i === lessons.length - 1 || move.busy} onClick={() => move.run(i, 1)}>↓</button>
              <button className="btn btn-sm btn-outline-primary" onClick={() => setEditing(l)}>Editar</button>
              <button className="btn btn-sm btn-outline-danger" disabled={remove.busy} onClick={() => remove.run(l)}>Borrar</button>
            </div>
          </li>
        ))}
      </ol>
      <button className="btn btn-primary" onClick={() => setEditing('new')}>Agregar lección</button>
    </>
  );
}

function Students({ courseId }) {
  const { data, error, reload } = useLoad(`/admin/courses/${courseId}/students`);
  const add = useAction(async (form) => { await api.post(`/admin/courses/${courseId}/students`, { email: new FormData(form).get('email') }); form.reset(); await reload(); });
  const toggle = useAction(async (s) => { await api.put(`/admin/enrollments/${s.id}`, { status: s.status === 'active' ? 'suspended' : 'active' }); await reload(); });
  if (!data) return <Status error={error} />;
  return (
    <>
      <form className="d-flex gap-2 mb-3" onSubmit={(e) => { e.preventDefault(); add.run(e.currentTarget); }}>
        <input className="form-control" type="email" name="email" required placeholder="Email de una cuenta existente" aria-label="Email del alumno" />
        <button className="btn btn-outline-primary text-nowrap" disabled={add.busy}>Dar acceso</button>
      </form>
      <ErrorNote>{add.error || toggle.error}</ErrorNote>
      {data.students.length === 0 ? <p>Todavía no hay alumnos.</p> : (
        <div className="table-responsive"><table className="table align-middle">
          <thead><tr><th>Alumno</th><th>Desde</th><th className="text-end">Avance</th><th>Acceso</th><th /></tr></thead>
          <tbody>{data.students.map((s) => (
            <tr key={s.id}><td>{s.name}<div className="small text-secondary">{s.email}</div></td><td className="text-nowrap">{date(s.startedAt)}</td><td className="text-end">{s.percent}%</td>
              <td>{s.status === 'active' ? 'Activo' : 'Suspendido'}</td>
              <td className="text-end"><button className="btn btn-sm btn-outline-secondary" disabled={toggle.busy} onClick={() => toggle.run(s)}>{s.status === 'active' ? 'Suspender' : 'Reactivar'}</button></td></tr>))}</tbody>
        </table></div>
      )}
    </>
  );
}

export default function CourseEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  if (id === 'nuevo') return <div className="admin-form"><h1 className="h3 mb-3">Nuevo curso</h1><CourseForm onSaved={(c) => navigate(`/admin/cursos/${c._id}`, { replace: true })} /></div>;
  return <Editor key={id} id={id} />;
}

function Editor({ id }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState('lessons');
  const { data, error, setData } = useLoad(`/admin/courses/${id}`);
  const publish = useAction(async () => setData({ ...data, course: (await api.post(`/admin/courses/${id}/publish`, { published: !data.course.published })).course }));
  const remove = useAction(async () => {
    if (!confirm('¿Borrar este curso y todas sus lecciones? No se puede deshacer.')) return;
    await api.del(`/admin/courses/${id}`); navigate('/admin');
  });
  if (!data) return <Status error={error} />;
  const { course, lessons } = data;
  const tabs = { lessons: 'Lecciones', info: 'Datos', students: 'Alumnos' };
  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <div><h1 className="h3 mb-1">{course.title}</h1><span className="text-secondary">{course.published ? 'Publicado' : 'Borrador'}</span></div>
        <div className="d-flex gap-2">
          {course.published && <Link className="btn btn-outline-primary" to={`/cursos/${id}`}>Ver página</Link>}
          <button className={`btn ${course.published ? 'btn-outline-secondary' : 'btn-accent'}`} disabled={publish.busy} onClick={publish.run}>{course.published ? 'Despublicar' : 'Publicar'}</button>
        </div>
      </div>
      <ErrorNote>{publish.error || remove.error}</ErrorNote>
      <div className="btn-group mb-4" role="group" aria-label="Secciones">
        {Object.entries(tabs).map(([k, v]) => <button key={k} className={`btn btn-outline-primary ${tab === k ? 'active' : ''}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{v}</button>)}
      </div>
      <div className="admin-form">
        {tab === 'lessons' && <Lessons courseId={id} lessons={lessons} onChange={(l) => setData({ ...data, lessons: l })} />}
        {tab === 'info' && <><CourseForm course={course} onSaved={(c) => setData({ ...data, course: c })} />
          <hr className="my-4" /><button className="btn btn-outline-danger btn-sm" disabled={remove.busy} onClick={remove.run}>Borrar curso</button></>}
        {tab === 'students' && <Students courseId={id} />}
      </div>
    </>
  );
}

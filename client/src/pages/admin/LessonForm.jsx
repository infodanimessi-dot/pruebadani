import { useState } from 'react';
import { api } from '../../api.js';
import { ErrorNote, Field } from '../../components/ui.jsx';
import { useAction } from '../../hooks.js';

const EMPTY = { title: '', type: 'video', content: '', videoUrl: '', durationMin: 0, required: true, unlockAfterDays: 0, minScore: 70, questions: [] };
const NEW_Q = { prompt: '', options: ['', ''], correct: 0 };

function Questions({ value, onChange }) {
  const set = (i, patch) => onChange(value.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  return (
    <div className="mb-3">
      <h3 className="h6">Preguntas</h3>
      <p className="form-text">Marcá el círculo de la respuesta correcta.</p>
      {value.map((q, i) => (
        <fieldset key={i} className="quiz-q">
          <legend className="visually-hidden">Pregunta {i + 1}</legend>
          <div className="d-flex gap-2 mb-2">
            <input className="form-control" aria-label={`Pregunta ${i + 1}`} placeholder={`Pregunta ${i + 1}`} value={q.prompt} onChange={(e) => set(i, { prompt: e.target.value })} required />
            <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => onChange(value.filter((_, k) => k !== i))}>Quitar</button>
          </div>
          {q.options.map((o, j) => (
            <div key={j} className="input-group input-group-sm mb-1">
              <span className="input-group-text"><input type="radio" name={`correct${i}`} aria-label={`La opción ${j + 1} es la correcta`} checked={q.correct === j} onChange={() => set(i, { correct: j })} /></span>
              <input className="form-control" aria-label={`Opción ${j + 1}`} placeholder={`Opción ${j + 1}`} value={o} required onChange={(e) => set(i, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} />
              {q.options.length > 2 && <button type="button" className="btn btn-outline-secondary" aria-label={`Quitar opción ${j + 1}`}
                onClick={() => set(i, { options: q.options.filter((_, k) => k !== j), correct: q.correct === j ? 0 : q.correct > j ? q.correct - 1 : q.correct })}>×</button>}
            </div>
          ))}
          {q.options.length < 6 && <button type="button" className="btn btn-link btn-sm px-0" onClick={() => set(i, { options: [...q.options, ''] })}>Agregar opción</button>}
        </fieldset>
      ))}
      <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => onChange([...value, NEW_Q])}>Agregar pregunta</button>
    </div>
  );
}

export default function LessonForm({ courseId, lesson, onSaved, onCancel }) {
  const [f, setF] = useState(() => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, lesson?.[k] ?? EMPTY[k]])));
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const save = useAction(async () => {
    const body = { ...f, durationMin: Number(f.durationMin), unlockAfterDays: Number(f.unlockAfterDays), minScore: Number(f.minScore) };
    const r = lesson ? await api.put(`/admin/lessons/${lesson._id}`, body) : await api.post(`/admin/courses/${courseId}/lessons`, body);
    onSaved(r.lesson);
  });
  const bind = (name) => ({ name, value: f[name], onChange: (e) => set({ [name]: e.target.value }) });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <h2 className="h5 mb-3">{lesson ? 'Editar lección' : 'Nueva lección'}</h2>
      <Field label="Título" {...bind('title')} required minLength={2} maxLength={120} />
      <Field label="Tipo" id="type"><select id="type" className="form-select" {...bind('type')}><option value="video">Video</option><option value="text">Lectura</option><option value="quiz">Quiz</option></select></Field>
      {f.type === 'video' && <Field label="Enlace del video" {...bind('videoUrl')} required hint="YouTube, Vimeo, un .mp4 con https, o bunny:ID para videos protegidos" />}
      <Field label={f.type === 'text' ? 'Contenido' : 'Texto de apoyo (opcional)'} id="content"><textarea id="content" className="form-control" rows={f.type === 'text' ? 12 : 4} {...bind('content')} /></Field>
      {f.type === 'quiz' && <Questions value={f.questions} onChange={(questions) => set({ questions })} />}
      <div className="row">
        <div className="col-sm-4"><Field label="Duración (min)" type="number" min="0" {...bind('durationMin')} /></div>
        <div className="col-sm-4"><Field label="Abrir a los (días)" type="number" min="0" {...bind('unlockAfterDays')} hint="0 = sin espera" /></div>
        {f.type === 'quiz' && <div className="col-sm-4"><Field label="Nota mínima" type="number" min="1" max="100" {...bind('minScore')} /></div>}
      </div>
      <div className="form-check mb-3">
        <input className="form-check-input" type="checkbox" id="required" checked={f.required} onChange={(e) => set({ required: e.target.checked })} />
        <label className="form-check-label" htmlFor="required">Obligatoria: hay que completarla para seguir</label>
      </div>
      <ErrorNote>{save.error}</ErrorNote>
      <div className="d-flex gap-2"><button className="btn btn-primary" disabled={save.busy}>Guardar lección</button><button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancelar</button></div>
    </form>
  );
}

import { useState } from 'react';
import { api } from '../api.js';
import { useAction, useLoad } from '../hooks.js';
import { ErrorNote, Status, TYPE_LABEL } from './ui.jsx';

function Video({ video, title }) {
  if (!video) return <div className="alert alert-warning">El video no está disponible. Avisale al instructor.</div>;
  if (video.kind === 'file') return <video className="lesson-video" src={video.src} controls controlsList="nodownload" />;
  return <iframe className="lesson-video" src={video.src} title={title} allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen />;
}

function Quiz({ lesson, onSubmit, busy, result }) {
  const [answers, setAnswers] = useState(() => lesson.questions.map(() => null));
  const missing = answers.filter((a) => a === null).length;
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(answers); }}>
      <p className="text-secondary">Necesitás {lesson.minScore} puntos sobre 100. Podés intentarlo las veces que quieras.</p>
      {lesson.questions.map((q, i) => (
        <fieldset key={i} className={`quiz-q ${result?.wrong?.includes(i) ? 'is-wrong' : ''}`}>
          <legend>{i + 1}. {q.prompt}</legend>
          {q.options.map((o, j) => (
            <label key={j} className={`quiz-opt ${answers[i] === j ? 'is-picked' : ''}`}>
              <input type="radio" className="form-check-input" name={`q${i}`} checked={answers[i] === j}
                onChange={() => setAnswers(answers.map((a, k) => (k === i ? j : a)))} />{o}
            </label>
          ))}
          {result?.wrong?.includes(i) && <div className="quiz-note">Revisá esta respuesta</div>}
        </fieldset>
      ))}
      <button className="btn btn-primary" disabled={busy || missing > 0}>{missing > 0 ? `Faltan ${missing} respuestas` : 'Enviar respuestas'}</button>
    </form>
  );
}

export default function Lesson({ id, nextId, finished, onProgress, onOpen }) {
  const { data, error } = useLoad(`/lessons/${id}`);
  const [result, setResult] = useState(null);
  const complete = useAction(async (answers) => {
    const r = await api.post(`/lessons/${id}/complete`, answers ? { answers } : {});
    setResult(r.result);
    onProgress(r);
  });

  if (error) return <div className="alert alert-warning">{error.message}</div>;
  if (!data) return <Status />;
  const { lesson } = data;
  const done = lesson.state === 'completed' || result?.passed;

  return (
    <article className="lesson">
      <div className="lesson-kind">{TYPE_LABEL[lesson.type]}{lesson.durationMin > 0 && ` · ${lesson.durationMin} min`}</div>
      <h1 className="h2 mb-4">{lesson.title}</h1>
      {lesson.type === 'video' && <Video video={lesson.video} title={lesson.title} />}
      {lesson.content && <div className="lesson-text">{lesson.content}</div>}
      <ErrorNote>{complete.error}</ErrorNote>
      {result?.score !== undefined && (
        <div className={`alert ${result.passed ? 'alert-success' : 'alert-warning'}`} role="status">
          {result.passed ? `Aprobaste con ${result.score} puntos.` : `Sacaste ${result.score} puntos. Repasá las respuestas marcadas y volvé a intentar.`}
        </div>
      )}
      {lesson.type === 'quiz' && !done && <Quiz lesson={lesson} result={result} busy={complete.busy} onSubmit={complete.run} />}
      {lesson.type !== 'quiz' && !done && (
        <button className="btn btn-primary btn-lg" disabled={complete.busy} onClick={() => complete.run()}>Marcar como completada</button>
      )}
      {done && (
        <div className="lesson-done" role="status">
          <strong>{finished ? '¡Completaste el curso!' : 'Lección completada'}</strong>
          {nextId && <button className="btn btn-accent" onClick={() => onOpen(nextId)}>Seguir con la próxima</button>}
        </div>
      )}
    </article>
  );
}

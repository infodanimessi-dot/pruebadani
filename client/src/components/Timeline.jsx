import { useState } from 'react';
import { date } from '../hooks.js';
import { TYPE_LABEL } from './ui.jsx';

const Icon = ({ state, n }) => {
  if (state === 'completed') return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  if (state === 'locked') return <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5" fill="currentColor" /><path d="M5.5 7V5a2.5 2.5 0 015 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;
  return n;
};
const STATE = { completed: 'Completada', available: 'Disponible', locked: 'Bloqueada' };

/** El camino del curso. El estado de cada nodo viene del servidor; acá solo se dibuja. */
export default function Timeline({ items, currentId, onOpen }) {
  const [hint, setHint] = useState(null);
  return (
    <ol className="timeline">
      {items.map((it, i) => {
        const locked = it.state === 'locked';
        return (
          <li key={it.id} className={`tl-item is-${it.state} ${it.id === currentId ? 'is-current' : ''}`}>
            <button className="tl-btn" aria-current={it.id === currentId ? 'step' : undefined}
              onClick={() => { if (locked) setHint(hint === it.id ? null : it.id); else { setHint(null); onOpen(it.id); } }}>
              <span className="tl-node"><Icon state={it.state} n={i + 1} /></span>
              <span className="tl-text">
                <span className="tl-title">{it.title}</span>
                <span className="tl-meta">
                  {TYPE_LABEL[it.type]}{it.durationMin > 0 && ` · ${it.durationMin} min`}{!it.required && ' · Opcional'}
                  {it.type === 'quiz' && it.score !== null && ` · Nota ${it.score}`}
                  <span className="visually-hidden"> · {STATE[it.state]}</span>
                </span>
                {locked && hint === it.id && (
                  <span className="tl-hint" role="status">{it.reason}.{it.opensAt && ` Se abre el ${date(it.opensAt)}.`}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

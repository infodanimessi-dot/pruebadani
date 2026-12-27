const DAY = 24 * 60 * 60 * 1000;

/**
 * REGLA CENTRAL: decide el estado de cada lección. Es una función pura: no toca la base.
 *
 * Una lección se abre cuando:
 *   1. todas las lecciones obligatorias anteriores están completas, y
 *   2. pasaron los días indicados desde la inscripción.
 * Una lección ya completada queda siempre abierta, aunque después cambie el orden del curso.
 */
export function buildTimeline(lessons, progress, startedAt, now = new Date()) {
  const byLesson = new Map(progress.map((p) => [String(p.lessonId), p]));
  let blocker = null;

  const items = [...lessons].sort((a, b) => a.order - b.order).map((lesson) => {
    const p = byLesson.get(String(lesson._id));
    const opensAt = new Date(new Date(startedAt).getTime() + (lesson.unlockAfterDays || 0) * DAY);
    let state = 'available';
    let reason = null;

    if (p?.completed) state = 'completed';
    else if (blocker) { state = 'locked'; reason = `Completá primero "${blocker}"`; }
    else if (opensAt > now) { state = 'locked'; reason = 'Todavía no llegó la fecha'; }

    if (lesson.required && !p?.completed && !blocker) blocker = lesson.title;

    return {
      id: String(lesson._id),
      title: lesson.title,
      type: lesson.type,
      durationMin: lesson.durationMin,
      required: lesson.required,
      state,
      reason,
      opensAt: state === 'locked' && opensAt > now ? opensAt : null,
      score: p?.score ?? null,
      attempts: p?.attempts ?? 0,
    };
  });

  const must = items.filter((i) => i.required);
  const base = must.length ? must : items;
  const done = base.filter((i) => i.state === 'completed').length;
  return { items, percent: base.length ? Math.floor((done / base.length) * 100) : 0 };
}

/** Corrige un quiz. Devuelve solo cuáles están mal, nunca la respuesta correcta. */
export function gradeQuiz(lesson, answers) {
  const wrong = [];
  lesson.questions.forEach((q, i) => { if (answers[i] !== q.correct) wrong.push(i); });
  const total = lesson.questions.length;
  const score = total ? Math.round(((total - wrong.length) / total) * 100) : 0;
  return { score, wrong, passed: total > 0 && score >= lesson.minScore };
}

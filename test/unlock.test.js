import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline, gradeQuiz } from '../server/services/unlock.js';

const L = (n, extra = {}) => ({ _id: `l${n}`, order: n, title: `L${n}`, type: 'text', required: true, unlockAfterDays: 0, ...extra });
const done = (n) => ({ lessonId: `l${n}`, completed: true });
const start = new Date('2026-01-01T00:00:00Z');
const states = (t) => t.items.map((i) => i.state);

test('al empezar solo está abierta la primera', () => {
  const t = buildTimeline([L(2), L(1), L(3)], [], start);
  assert.deepEqual(states(t), ['available', 'locked', 'locked']);
  assert.equal(t.percent, 0);
});
test('completar una abre la siguiente', () => {
  const t = buildTimeline([L(1), L(2), L(3)], [done(1)], start);
  assert.deepEqual(states(t), ['completed', 'available', 'locked']);
  assert.equal(t.percent, 33);
});
test('las opcionales no bloquean ni cuentan para el avance', () => {
  const t = buildTimeline([L(1), L(2, { required: false }), L(3)], [done(1), done(3)], start);
  assert.deepEqual(states(t), ['completed', 'available', 'completed']);
  assert.equal(t.percent, 100);
});
test('respeta los días desde la inscripción', () => {
  const lessons = [L(1), L(2, { unlockAfterDays: 7 })];
  assert.equal(buildTimeline(lessons, [done(1)], start, new Date('2026-01-07T23:59:00Z')).items[1].state, 'locked');
  assert.equal(buildTimeline(lessons, [done(1)], start, new Date('2026-01-08T00:00:00Z')).items[1].state, 'available');
});
test('corrige el quiz según la nota mínima', () => {
  const quiz = { minScore: 70, questions: [{ correct: 1 }, { correct: 0 }] };
  assert.deepEqual(gradeQuiz(quiz, [1, 1]), { score: 50, wrong: [1], passed: false });
  assert.equal(gradeQuiz(quiz, [1, 0]).passed, true);
});

import { Router } from 'express';
import { z } from 'zod';
import { Course, Enrollment, Lesson, Progress, upsert } from '../models/index.js';
import { HttpError, checkId, requireAuth, validate } from '../middleware/index.js';
import { buildTimeline, gradeQuiz } from '../services/unlock.js';
import { resolveVideo } from '../services/video.js';

const router = Router();
router.param('id', checkId);

const card = (c) => ({ id: c._id, title: c.title, summary: c.summary, imageUrl: c.imageUrl, price: c.price });

router.get('/courses', async (_req, res) => {
  const courses = await Course.find({ published: true }).sort({ createdAt: -1 });
  res.json({ courses: courses.map(card) });
});

router.get('/courses/:id', async (req, res) => {
  const course = await Course.findOne({ _id: req.params.id, published: true });
  if (!course) throw new HttpError(404, 'Curso no encontrado');
  // El temario es público, pero solo títulos: nunca el contenido.
  const lessons = await Lesson.find({ courseId: course._id }).sort({ order: 1 }).select('title type durationMin');
  const enrollment = req.user && await Enrollment.findOne({ userId: req.user._id, courseId: course._id });
  res.json({
    course: { ...card(course), description: course.description },
    lessons: lessons.map((l) => ({ id: l._id, title: l.title, type: l.type, durationMin: l.durationMin })),
    enrollment: enrollment?.status ?? null,
  });
});

async function loadTimeline(user, courseId) {
  const enrollment = await Enrollment.findOne({ userId: user._id, courseId });
  if (!enrollment) throw new HttpError(403, 'No tenés este curso');
  if (enrollment.status !== 'active') throw new HttpError(403, 'Tu acceso a este curso está suspendido');
  const [lessons, progress] = await Promise.all([
    Lesson.find({ courseId }).select('-questions -content -videoUrl').lean(),
    Progress.find({ userId: user._id, courseId }).lean(),
  ]);
  return buildTimeline(lessons, progress, enrollment.startedAt);
}

router.get('/my-courses', requireAuth, async (req, res) => {
  const enrollments = await Enrollment.find({ userId: req.user._id }).populate('courseId').sort({ createdAt: -1 });
  const courses = await Promise.all(enrollments.filter((e) => e.courseId).map(async (e) => ({
    ...card(e.courseId),
    status: e.status,
    percent: e.status === 'active' ? (await loadTimeline(req.user, e.courseId._id)).percent : null,
  })));
  res.json({ courses });
});

router.get('/courses/:id/timeline', requireAuth, async (req, res) => {
  const course = await Course.findById(req.params.id);
  if (!course) throw new HttpError(404, 'Curso no encontrado');
  res.json({ course: { id: course._id, title: course.title }, ...(await loadTimeline(req.user, course._id)) });
});

/** Devuelve la lección solo si el usuario la tiene desbloqueada. */
async function openLesson(user, lessonId) {
  const lesson = await Lesson.findById(lessonId);
  if (!lesson) throw new HttpError(404, 'Lección no encontrada');
  const { items } = await loadTimeline(user, lesson.courseId);
  const item = items.find((i) => i.id === String(lesson._id));
  if (item.state === 'locked') throw new HttpError(403, item.reason);
  return { lesson, item };
}

router.get('/lessons/:id', requireAuth, async (req, res) => {
  const { lesson, item } = await openLesson(req.user, req.params.id);
  res.json({
    lesson: {
      ...item,
      content: lesson.content,
      video: lesson.type === 'video' ? resolveVideo(lesson.videoUrl) : null,
      minScore: lesson.minScore,
      questions: lesson.questions.map((q) => ({ prompt: q.prompt, options: q.options })), // sin "correct"
    },
  });
});

router.post('/lessons/:id/complete', requireAuth, validate(z.object({
  answers: z.array(z.number().int().nullable()).max(100).optional(),
})), async (req, res) => {
  const { lesson } = await openLesson(req.user, req.params.id);
  let result = { passed: true };
  if (lesson.type === 'quiz') {
    if (req.body.answers?.length !== lesson.questions.length) throw new HttpError(400, 'Respondé todas las preguntas');
    result = gradeQuiz(lesson, req.body.answers);
  }

  const key = { userId: req.user._id, lessonId: lesson._id };
  await upsert(Progress, key, {
    $setOnInsert: { courseId: lesson.courseId },
    $inc: { attempts: 1 },
    ...(result.score !== undefined && { $max: { score: result.score } }), // se guarda la mejor nota
  });
  if (result.passed) {
    await Progress.updateOne({ ...key, completed: { $ne: true } }, { $set: { completed: true, completedAt: new Date() } });
  }
  res.json({ result, ...(await loadTimeline(req.user, lesson.courseId)) });
});

export default router;

import { Router } from 'express';
import { z } from 'zod';
import { Course, Enrollment, Lesson, Order, Progress, User } from '../models/index.js';
import { HttpError, checkId, requireAdmin, validate } from '../middleware/index.js';
import { buildTimeline } from '../services/unlock.js';
import { grantAccess } from '../services/orders.js';
import { createDemoCourse } from '../services/demo.js';

const router = Router();
router.use(requireAdmin);
router.param('id', checkId);

const httpsUrl = z.string().trim().max(500).refine((v) => !v || /^https:\/\//.test(v), 'La imagen debe empezar con https://');
const courseSchema = z.object({
  title: z.string().trim().min(3, 'El título es muy corto').max(120),
  summary: z.string().trim().max(200).default(''),
  description: z.string().trim().max(10000).default(''),
  imageUrl: httpsUrl.default(''),
  price: z.number('El precio debe ser un número').min(0, 'El precio no puede ser negativo').multipleOf(0.01, 'Usá hasta dos decimales'),
});
const lessonSchema = z.object({
  title: z.string().trim().min(2, 'El título es muy corto').max(120),
  type: z.enum(['video', 'text', 'quiz']),
  content: z.string().max(50000).default(''),
  videoUrl: z.string().trim().max(500).default(''),
  durationMin: z.number().min(0).max(1000).default(0),
  required: z.boolean().default(true),
  unlockAfterDays: z.number().int().min(0).max(3650).default(0),
  minScore: z.number().int().min(1, 'La nota mínima va de 1 a 100').max(100, 'La nota mínima va de 1 a 100').default(70),
  questions: z.array(z.object({
    prompt: z.string().trim().min(1, 'Hay una pregunta vacía').max(500),
    options: z.array(z.string().trim().min(1, 'Hay una opción vacía').max(300)).min(2, 'Cada pregunta necesita 2 opciones').max(6),
    correct: z.number().int().min(0),
  }).refine((q) => q.correct < q.options.length, 'Marcá la opción correcta')).max(100).default([]),
}).refine((l) => l.type !== 'quiz' || l.questions.length > 0, 'El quiz necesita al menos una pregunta')
  .refine((l) => l.type !== 'video' || l.videoUrl, 'Falta el enlace del video');

const findCourse = async (id) => {
  const c = await Course.findById(id);
  if (!c) throw new HttpError(404, 'Curso no encontrado');
  return c;
};
const lessonsOf = (courseId) => Lesson.find({ courseId }).sort({ order: 1 });

router.get('/courses', async (_req, res) => {
  const courses = await Course.find().sort({ createdAt: -1 }).lean();
  const rows = await Promise.all(courses.map(async (c) => ({
    ...c,
    lessons: await Lesson.countDocuments({ courseId: c._id }),
    students: await Enrollment.countDocuments({ courseId: c._id, status: 'active' }),
  })));
  res.json({ courses: rows });
});
router.post('/courses', validate(courseSchema), async (req, res) => res.status(201).json({ course: await Course.create(req.body) }));
router.post('/demo-course', async (_req, res) => res.status(201).json({ course: await createDemoCourse() }));
router.get('/courses/:id', async (req, res) => res.json({ course: await findCourse(req.params.id), lessons: await lessonsOf(req.params.id) }));
router.put('/courses/:id', validate(courseSchema), async (req, res) => {
  const course = await findCourse(req.params.id);
  res.json({ course: await course.set(req.body).save() });
});
router.post('/courses/:id/publish', validate(z.object({ published: z.boolean() })), async (req, res) => {
  const course = await findCourse(req.params.id);
  if (req.body.published && !(await Lesson.exists({ courseId: course._id }))) throw new HttpError(400, 'Agregá al menos una lección antes de publicar');
  course.published = req.body.published;
  res.json({ course: await course.save() });
});
router.delete('/courses/:id', async (req, res) => {
  const course = await findCourse(req.params.id);
  if (await Enrollment.exists({ courseId: course._id }) || await Order.exists({ courseId: course._id })) {
    throw new HttpError(409, 'Este curso ya tiene alumnos u órdenes. Despublicalo en lugar de borrarlo.');
  }
  await Lesson.deleteMany({ courseId: course._id });
  await course.deleteOne();
  res.json({ ok: true });
});

router.post('/courses/:id/lessons', validate(lessonSchema), async (req, res) => {
  const course = await findCourse(req.params.id);
  const last = await Lesson.findOne({ courseId: course._id }).sort({ order: -1 });
  res.status(201).json({ lesson: await Lesson.create({ ...req.body, courseId: course._id, order: (last?.order ?? 0) + 1 }) });
});
router.put('/courses/:id/lesson-order', validate(z.object({ ids: z.array(z.string()).max(1000) })), async (req, res) => {
  const current = (await lessonsOf(req.params.id)).map((l) => String(l._id));
  const { ids } = req.body;
  if (new Set(ids).size !== current.length || ids.length !== current.length || !ids.every((i) => current.includes(i))) {
    throw new HttpError(409, 'La lista de lecciones cambió. Recargá la página.');
  }
  await Promise.all(ids.map((id, i) => Lesson.updateOne({ _id: id }, { $set: { order: i + 1 } })));
  res.json({ lessons: await lessonsOf(req.params.id) });
});
router.put('/lessons/:id', validate(lessonSchema), async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) throw new HttpError(404, 'Lección no encontrada');
  res.json({ lesson: await lesson.set(req.body).save() });
});
router.delete('/lessons/:id', async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) throw new HttpError(404, 'Lección no encontrada');
  if (await Lesson.countDocuments({ courseId: lesson.courseId }) === 1 && await Course.exists({ _id: lesson.courseId, published: true })) {
    throw new HttpError(409, 'Un curso publicado necesita al menos una lección');
  }
  await Progress.deleteMany({ lessonId: lesson._id });
  await lesson.deleteOne();
  res.json({ ok: true });
});

router.get('/courses/:id/students', async (req, res) => {
  const courseId = req.params.id;
  const [enrollments, lessons, progress] = await Promise.all([
    Enrollment.find({ courseId }).populate('userId', 'name email').sort({ createdAt: -1 }).limit(500),
    Lesson.find({ courseId }).lean(),
    Progress.find({ courseId }).lean(),
  ]);
  const byUser = Map.groupBy(progress, (p) => String(p.userId));
  res.json({
    students: enrollments.filter((e) => e.userId).map((e) => ({
      id: e._id, name: e.userId.name, email: e.userId.email, status: e.status, startedAt: e.startedAt,
      percent: buildTimeline(lessons, byUser.get(String(e.userId._id)) || [], e.startedAt).percent,
    })),
  });
});
router.post('/courses/:id/students', validate(z.object({ email: z.string().trim().toLowerCase() })), async (req, res) => {
  const course = await findCourse(req.params.id);
  const user = await User.findOne({ email: req.body.email });
  if (!user) throw new HttpError(404, 'No hay ninguna cuenta con ese email');
  await grantAccess(user._id, course._id);
  res.status(201).json({ ok: true });
});
router.put('/enrollments/:id', validate(z.object({ status: z.enum(['active', 'suspended']) })), async (req, res) => {
  const e = await Enrollment.findByIdAndUpdate(req.params.id, { $set: { status: req.body.status } });
  if (!e) throw new HttpError(404, 'Inscripción no encontrada');
  res.json({ ok: true });
});

router.get('/orders', async (_req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 }).limit(200).populate('userId', 'name email').populate('courseId', 'title');
  res.json({
    orders: orders.map((o) => ({
      id: o._id, user: o.userId?.email ?? '(cuenta borrada)', course: o.courseId?.title ?? '(curso borrado)',
      amount: o.amount, currency: o.currency, status: o.status, provider: o.provider, paymentId: o.paymentId, createdAt: o.createdAt,
    })),
  });
});

export default router;

import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const id = (ref) => ({ type: Schema.Types.ObjectId, ref, required: true });
const opts = { timestamps: true };

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  tokenVersion: { type: Number, default: 0 }, // al aumentarlo se cierran todas las sesiones
  resetHash: String,
  resetExpires: Date,
}, opts));

export const Course = model('Course', new Schema({
  title: { type: String, required: true },
  summary: { type: String, default: '' },
  description: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 },
  published: { type: Boolean, default: false },
}, opts));

const lessonSchema = new Schema({
  courseId: id('Course'),
  order: { type: Number, required: true },
  title: { type: String, required: true },
  type: { type: String, enum: ['video', 'text', 'quiz'], required: true },
  content: { type: String, default: '' },
  videoUrl: { type: String, default: '' },
  durationMin: { type: Number, default: 0 },
  required: { type: Boolean, default: true },       // ¿bloquea a las siguientes?
  unlockAfterDays: { type: Number, default: 0 },    // días desde la inscripción
  minScore: { type: Number, default: 70 },          // solo quizzes
  questions: [{ _id: false, prompt: String, options: [String], correct: Number }],
}, opts);
lessonSchema.index({ courseId: 1, order: 1 });
export const Lesson = model('Lesson', lessonSchema);

const orderSchema = new Schema({
  userId: id('User'),
  courseId: id('Course'),
  amount: { type: Number, required: true },
  currency: { type: String, required: true },
  provider: { type: String, required: true },
  status: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' },
  paymentId: String,
  checkoutUrl: String,
}, opts);
orderSchema.index({ userId: 1, courseId: 1 });
orderSchema.index({ status: 1, createdAt: 1 });
export const Order = model('Order', orderSchema);

const enrollmentSchema = new Schema({
  userId: id('User'),
  courseId: id('Course'),
  orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
  status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  startedAt: { type: Date, default: Date.now },
}, opts);
enrollmentSchema.index({ userId: 1, courseId: 1 }, { unique: true });
export const Enrollment = model('Enrollment', enrollmentSchema);

const progressSchema = new Schema({
  userId: id('User'),
  courseId: id('Course'),
  lessonId: id('Lesson'),
  completed: { type: Boolean, default: false },
  completedAt: Date,
  score: Number,
  attempts: { type: Number, default: 0 },
}, opts);
progressSchema.index({ userId: 1, lessonId: 1 }, { unique: true });
progressSchema.index({ userId: 1, courseId: 1 });
export const Progress = model('Progress', progressSchema);

/** Upsert seguro: si dos pedidos simultáneos intentan crear lo mismo, el segundo reintenta y actualiza. */
export async function upsert(Model, filter, update) {
  try { return await Model.updateOne(filter, update, { upsert: true }); } catch (e) {
    if (e.code !== 11000) throw e;
    return Model.updateOne(filter, update, { upsert: true });
  }
}

export const ensureIndexes = () =>
  Promise.all([User, Course, Lesson, Order, Enrollment, Progress].map((m) => m.init()));

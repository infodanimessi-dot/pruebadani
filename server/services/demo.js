import { Course, Lesson } from '../models/index.js';

export async function createDemoCourse() {
  const course = await Course.create({
    title: 'Curso de ejemplo: tu primer curso online',
    summary: 'Recorrelo para ver cómo funciona el camino de lecciones.',
    description: 'Este curso muestra los tres tipos de lección: texto, video y quiz.\n\nEditalo desde el panel o usalo de modelo para el tuyo.',
    price: 1000,
    published: true,
  });
  const lessons = [
    { title: 'Bienvenida', type: 'text', durationMin: 2, content: 'Cada curso es un camino.\n\nAl completar una lección se abre la siguiente. Tocá "Marcar como completada" para avanzar.' },
    { title: 'Definí a quién le enseñás', type: 'text', durationMin: 5, content: 'Escribí en una frase a quién ayuda tu curso y qué va a poder hacer esa persona al terminar.\n\nEjemplo: "Ayudo a quienes recién abren un local a llevar sus cuentas sin planillas complicadas".' },
    { title: 'Video de ejemplo', type: 'video', durationMin: 10, videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', content: 'Reemplazá este video por el tuyo desde el panel.' },
    { title: 'Material extra', type: 'text', durationMin: 3, required: false, content: 'Esta lección es opcional: no bloquea a las que siguen.' },
    {
      title: 'Quiz: lo que aprendiste', type: 'quiz', durationMin: 3, minScore: 70, questions: [
        { prompt: '¿Qué pasa al completar una lección obligatoria?', options: ['Se reinicia el curso', 'Se abre la siguiente', 'Se borra el avance'], correct: 1 },
        { prompt: '¿Las lecciones opcionales bloquean el camino?', options: ['Sí', 'No'], correct: 1 },
      ],
    },
    { title: 'Cierre', type: 'text', durationMin: 2, content: '¡Llegaste al final! Ahora armá tu propio curso desde el panel.' },
  ];
  await Lesson.insertMany(lessons.map((l, i) => ({ ...l, courseId: course._id, order: i + 1 })));
  return course;
}

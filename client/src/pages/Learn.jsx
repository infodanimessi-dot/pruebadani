import { useRef } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Lesson from '../components/Lesson.jsx';
import Timeline from '../components/Timeline.jsx';
import { Progress, Status } from '../components/ui.jsx';
import { useLoad, useTitle } from '../hooks.js';

export default function Learn() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();
  const panel = useRef(null);
  const { data, error, setData } = useLoad(`/courses/${courseId}/timeline`);
  useTitle(data?.course.title);
  if (!data) return <Status error={error} />;
  const { items, percent, course } = data;
  if (!lessonId && items.length) {
    const first = items.find((i) => i.state === 'available') || items.findLast((i) => i.state === 'completed');
    if (first) return <Navigate to={`/aprender/${courseId}/${first.id}`} replace />;
  }
  const open = (id) => {
    navigate(`/aprender/${courseId}/${id}`);
    requestAnimationFrame(() => {
      if (panel.current?.getBoundingClientRect().top > 200 || window.scrollY > 200) panel.current.scrollIntoView();
    });
  };
  const at = items.findIndex((i) => i.id === lessonId);
  const next = items.slice(at + 1).find((i) => i.state === 'available') || items.find((i) => i.state === 'available' && i.id !== lessonId);

  return (
    <div className="container learn">
      <aside className="learn-side">
        <h2 className="h5">{course.title}</h2>
        <Progress percent={percent} />
        <Timeline items={items} currentId={lessonId} onOpen={open} />
      </aside>
      <section className="learn-main" ref={panel}>
        {lessonId
          ? <Lesson key={lessonId} id={lessonId} nextId={next?.id} finished={percent === 100} onOpen={open}
              onProgress={(r) => setData({ course, items: r.items, percent: r.percent })} />
          : <p>{items.length ? 'La primera lección todavía no está abierta. Tocá un candado para ver cuándo se habilita.' : 'Este curso todavía no tiene lecciones.'}</p>}
      </section>
    </div>
  );
}

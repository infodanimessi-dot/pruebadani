import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '@fontsource-variable/bricolage-grotesque';
import './styles.css';
import { AppProvider } from './context/AppContext.jsx';
import Navbar from './components/Navbar.jsx';
import { Protected } from './components/ui.jsx';
import { Account, Forgot, Login, Register, Reset } from './pages/Auth.jsx';
import { Catalog, CourseDetail, MyCourses, Payment } from './pages/Courses.jsx';
import Learn from './pages/Learn.jsx';
import { AdminCourses, AdminLayout, AdminOrders } from './pages/admin/Admin.jsx';
import CourseEditor from './pages/admin/CourseEditor.jsx';

const NotFound = () => <div className="container py-5"><h1 className="h3">Esta página no existe</h1><Link to="/">Volver al inicio</Link></div>;
const priv = (el) => <Protected>{el}</Protected>;

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AppProvider>
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<Catalog home />} />
          <Route path="/cursos" element={<Catalog />} />
          <Route path="/cursos/:id" element={<CourseDetail />} />
          <Route path="/ingresar" element={<Login />} />
          <Route path="/registro" element={<Register />} />
          <Route path="/olvide" element={<Forgot />} />
          <Route path="/restablecer" element={<Reset />} />
          <Route path="/mis-cursos" element={priv(<MyCourses />)} />
          <Route path="/cuenta" element={priv(<Account />)} />
          <Route path="/pago/:id" element={priv(<Payment />)} />
          <Route path="/aprender/:courseId/:lessonId?" element={priv(<Learn />)} />
          <Route path="/admin" element={<Protected admin><AdminLayout /></Protected>}>
            <Route index element={<AdminCourses />} />
            <Route path="cursos/:id" element={<CourseEditor />} />
            <Route path="ordenes" element={<AdminOrders />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </AppProvider>
  </BrowserRouter>,
);

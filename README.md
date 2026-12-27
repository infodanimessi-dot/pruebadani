# Plataforma de cursos

React + Vite + Bootstrap, Express y MongoDB Atlas. Un solo servicio en Render sirve la web y la API.

## 1. MongoDB Atlas

1. Creá una cuenta en https://cloud.mongodb.com y un cluster **Free**.
2. **Database Access**: creá un usuario con una contraseña larga, solo letras y números (los símbolos hay que codificarlos en la URL).
3. **Network Access**: agregá tu IP para trabajar en tu computadora. Para Render, agregá las IP que muestra tu servicio en *Connect > Outbound*.
4. **Connect > Drivers**: copiá la cadena de conexión, poné tu contraseña y agregá el nombre de la base antes del `?`:
   `mongodb+srv://usuario:clave@cluster.xxxxx.mongodb.net/cursos?retryWrites=true&w=majority`

## 2. Probar en tu computadora

Necesitás Node.js 22.12 o superior.

```bash
npm run setup
cp .env.example .env     # en Windows: copy .env.example .env
```

Completá en `.env`: `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`. Después:

```bash
npm run dev
```

Abrí http://localhost:5173, ingresá con el administrador y tocá **Panel > Cargar curso de ejemplo**.

## 3. Subir a Render

1. Subí esta carpeta a un repositorio de GitHub (el `.env` queda afuera solo).
2. En Render: **New > Blueprint** y elegí el repositorio. Lee `render.yaml` y te pide `MONGODB_URI`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
3. Si el primer deploy falla con "No se pudo iniciar", falta habilitar las IP de Render en Atlas (paso 1.3). Agregalas y tocá **Manual Deploy**.

`JWT_SECRET` se genera solo. Si lo cambiás, se cierran todas las sesiones.

> Arranca en **modo demo**: cualquiera puede "comprar" sin pagar. No lo difundas hasta activar Mercado Pago.

## 4. Cobrar con Mercado Pago

1. Pasá el servicio de Render a un plan pago: el gratuito se duerme y puede perder avisos.
2. En https://www.mercadopago.com.ar/developers creá una aplicación con **Checkout Pro**.
3. En **Webhooks > Configurar notificaciones** cargá `https://TU-APP.onrender.com/api/webhooks/mercadopago`, elegí el evento **Pagos** y copiá la clave secreta.
4. En Render, **Environment**: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` y `PAYMENTS_MODE=mercadopago`.
5. Hacé una compra con usuarios de prueba antes de usar las credenciales productivas.

Quienes entraron en modo demo conservan el acceso. Podés suspenderlos en la pestaña **Alumnos**.

## 5. Opcionales

| Para | Variables |
|---|---|
| Emails de recuperar contraseña (resend.com) | `RESEND_API_KEY`, `EMAIL_FROM` |
| Videos protegidos (Bunny Stream, con *Token Authentication* activado) | `BUNNY_LIBRARY_ID`, `BUNNY_TOKEN_KEY`. En la lección escribí `bunny:ID_DEL_VIDEO` |
| Dominio propio | `APP_URL=https://tudominio.com` |

Sin Resend configurado, la recuperación de contraseña **no envía nada** en producción.

## Qué hace cada parte

```
server/
  index.js              arranque: conecta la base y crea el administrador
  app.js                arma Express y sirve el front compilado
  config.js             lee y valida las variables de entorno
  models/               colecciones de Mongo e índices únicos
  middleware/           sesión, permisos, validación y errores
  routes/auth.js        registro, login, contraseña
  routes/courses.js     catálogo, timeline, lecciones, completar
  routes/orders.js      compra y avisos de Mercado Pago
  routes/admin.js       panel
  services/unlock.js    LA REGLA de desbloqueo y la corrección de quizzes
  services/orders.js    LA REGLA de pagos: cuándo se da o se quita el acceso
client/src/
  components/Timeline   el camino con candados
  components/Lesson     video, lectura o quiz
  pages/                pantallas de alumno y panel
  settings.js           nombre de tu plataforma
  styles.css            colores (arriba de todo)
```

## Reglas

- Una lección se abre cuando están completas las obligatorias anteriores **y** pasaron los días indicados desde la inscripción.
- El contenido bloqueado y las respuestas correctas nunca salen del servidor.
- Solo un pago verificado contra Mercado Pago, con monto y moneda correctos, habilita el curso.
- Un reembolso total o contracargo suspende el acceso y conserva el avance. Un reembolso parcial no lo cambia.

## Pruebas

`npm test` corre las reglas de desbloqueo. Para probar toda la API, definí `MONGODB_URI_TEST` con una base vacía y descartable.

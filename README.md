# EduSync · Proyecto de UX / Diseño de experiencia de usuario

**Abrir EduSync:** https://quispeyuber06-tech.github.io/EduSync-UX/ (te lleva directo a iniciar sesión)

**Código en GitHub:** https://github.com/quispeyuber06-tech/EduSync-UX

**Wireframe en Figma:** [Wireframe digital · Quispe, Pérez y Velasquez](https://www.figma.com/design/MbeCZ5Y3vrjMHxB4e78RMo/Wireframe-Digital-Quispe--P%C3%A9rez-y-Velasquez?node-id=37-2&t=68S8xtkENeatxt5O-1)

Universidad Peruana Los Andes (UPLA) · Proyecto de UX · YUBER QUISPE COMUN, DANIEL PEREZ VILLALVA, DEYVID VELASQUEZ DURAN

**EduSync** es una aplicación web para estudiantes universitarios que reúne en un solo lugar sus **tareas**, **trabajos grupales** y **exámenes**, con calendario, progreso y recordatorios. Se construyó a partir de un wireframe y está hecha solo con **HTML, CSS y JavaScript** (sin librerías ni frameworks).

> El diseño visual sigue el lenguaje de las apps de Apple (claridad, jerarquía, bordes redondeados, vidrio translúcido, modo claro/oscuro), pero todos los gráficos, íconos y sonidos son propios.

---

## 1. Problema y objetivo

| | |
|---|---|
| **Problema** | Un estudiante lleva sus pendientes repartidos entre chats, notas y el aula virtual: se olvida de entregas, no sabe cuánto avanzó el grupo y llega justo a los exámenes. |
| **Objetivo** | Que en menos de un minuto pueda ver *qué vence pronto*, *qué falta en su equipo* y *cuánto le queda para estudiar*, y que **le avisen a tiempo**. |
| **Usuario** | Estudiante universitario (por eso el registro pide universidad, carrera y ciclo). |
| **Plataforma** | Web responsiva: sidebar en escritorio, barra de pestañas inferior en móvil. |

## 2. Flujos del wireframe

El wireframe digital está en [Figma](https://www.figma.com/design/MbeCZ5Y3vrjMHxB4e78RMo/Wireframe-Digital-Quispe--P%C3%A9rez-y-Velasquez?node-id=37-2&t=68S8xtkENeatxt5O-1): portada, acceso y tres flujos, cada uno con su persona (Valeria, Diego y Lucero).

| Flujo | Qué resuelve | Pantallas |
|---|---|---|
| **Acceso** | Entrar, recuperar contraseña y crear cuenta | Iniciar sesión · Crear cuenta · Recuperar · Verificar código · Nueva contraseña · Completar perfil |
| **1 · Tareas** | Registrar entregas y no olvidarlas | Lista con filtros · Detalle · Crear/editar · Recordatorio |
| **2 · Trabajos grupales** | Repartir el trabajo y ver el avance del equipo | Lista · Detalle con integrantes y tareas · Asistente de 3 pasos |
| **3 · Exámenes** | Prepararse con tiempo | Cuenta regresiva · Plan de estudio · Nota |

Además: Inicio (resumen del día), Calendario, Cursos, Notificaciones y Perfil.

## 3. Decisiones de UX

**Registro y perfil**
- **Todos los campos son obligatorios** (nombre y apellidos, universidad, carrera, ciclo, correo y contraseña). Se avisa al inicio del formulario para que nadie descubra la regla al final.
- Los errores aparecen **junto al campo**, en lenguaje claro ("Escribe tu nombre y apellidos…"), y el foco salta al primer campo con error.
- Universidad y carrera tienen **sugerencias** (autocompletar) pero aceptan texto libre, para no excluir a nadie.
- El **perfil** muestra nombre, correo, universidad, carrera y ciclo, y se puede editar con las mismas reglas.
- Las cuentas antiguas sin esos datos pasan por **"Completa tu perfil"** una sola vez, antes de entrar.
- Una cuenta nueva **empieza vacía** (con un mensaje de bienvenida), sin datos de otra persona que confundan.

**Claridad y confianza**
- Estados vacíos con una acción concreta ("Aún no tienes tareas · Crear tarea").
- Acciones destructivas siempre piden confirmación; el botón peligroso va en rojo.
- Medidor de seguridad de contraseña mientras se escribe.
- El perfil muestra **dónde se guardan los datos** (base de datos conectada / solo este navegador) para que no haya sorpresas.

**Notificaciones**
- Tareas (con el recordatorio que el usuario elija), exámenes (1 semana, 3 días, 1 día y el mismo día), entrega de trabajos grupales y resumen diario opcional.
- Aviso dentro de la app (tarjeta) + notificación del navegador/sistema + número de avisos en el icono de la app instalada (donde el sistema lo permite).
- **Sonido propio de tres notas** con timbre de campanilla, parecido en estilo a los avisos de iOS. No es un archivo de Apple: se genera con la Web Audio API. Se puede apagar y probar desde *Notificaciones*.

**Accesibilidad**
- Etiquetas en todos los campos, `aria-live` en errores y medidor, foco visible, navegación por teclado, `Esc` cierra hojas.
- Modo claro, oscuro y automático; respeta `prefers-reduced-motion`.
- Objetivos táctiles amplios en móvil y hojas inferiores (*bottom sheets*) en pantallas pequeñas.

## 4. Datos y seguridad (qué hace y qué no)

- **Con `Iniciar-EduSync.bat`** (Windows): un pequeño servidor local guarda **todas las cuentas** (usuarios, contraseñas y datos) en `datos/edusync-db.json`. Esa carpeta está en `.gitignore`: **nunca se sube a GitHub**.
- **Sin servidor** (abriendo `web/index.html`, `web/EduSync.html` o desde GitHub Pages): funciona igual, pero guarda solo en el navegador (`localStorage`).
- Las contraseñas **no se guardan en texto**: PBKDF2-SHA256 con 120 000 vueltas y sal propia por usuario.
- El servidor solo escucha en `localhost` y exige una cabecera propia (`X-EduSync`) para que otras páginas web no puedan leer o escribir la base de datos.
- **Preparada para crecer:** el acceso a datos está concentrado en pocas funciones de `app.js` (`initBackend`, `pushRemote`, `syncPull`), para pasar a un servicio alojado con cuentas (por ejemplo Supabase o Firebase) cuando la app tenga muchos usuarios.
- En la web, los avisos llegan **mientras EduSync está abierta en alguna pestaña**; en Android, el APK además los programa en el sistema.

## 5. Cómo usarlo

**Windows (recomendado):** doble clic en `Iniciar-EduSync.bat`. Se abre `http://localhost:5199` (o el siguiente puerto libre). Deja la ventana negra abierta mientras uses la app.

**Sin instalar nada:** abre `web/EduSync.html` (un solo archivo). Los datos quedan en ese navegador.

**Cuenta de ejemplo:** `demo@edusync.com` · `Edusync123`, o crea la tuya.

## 5b. Versión para celular (iPhone y Android)

La misma app está adaptada a pantalla táctil y se puede **instalar como app** en el teléfono.

- **Zonas seguras:** respeta la **isla dinámica** / notch arriba y la barra de inicio abajo (`env(safe-area-inset-*)`), con `viewport-fit=cover` y barra de estado translúcida.
- **Navegación móvil:** barra de pestañas inferior, hojas que suben desde abajo (*bottom sheets*), objetivos táctiles de al menos 44 px y campos de 16 px (para que iOS no haga zoom al escribir).
- **Instalable:** `manifest.webmanifest` (modo `standalone`, íconos 192/512 y *maskable*) y `apple-touch-icon`. iPhone: Safari → Compartir → *Agregar a inicio*. Android: Chrome → ⋮ → *Instalar app*.
- **Vista de celular en la PC:** abre `movil/index.html` para ver la app dentro de un marco **iPhone con isla dinámica** o **Android**; es la app real, no una maqueta. En un teléfono de verdad, `movil/index.html` abre la app a pantalla completa.
- **Instalación:** se instala desde el navegador por **HTTPS** (la dirección de GitHub Pages de arriba), sin pasar por las tiendas. En iPhone los avisos funcionan con la app instalada en el inicio (iOS 16.4 o superior), abierta o en segundo plano.

### App instalable por plataforma

| | **Android** | **iPhone / iPad** |
|---|---|---|
| Cómo se instala | **APK** de la pestaña [Releases](https://github.com/quispeyuber06-tech/EduSync-UX/releases/tag/latest-apk) (app nativa con Capacitor) o Chrome → ⋮ → *Instalar aplicación* | Safari → Compartir → *Añadir a pantalla de inicio* (app web instalada) |
| Avisos | La app nativa programa los avisos en el sistema: suenan **con la app cerrada** | Avisos del sistema con la app abierta o en segundo plano (iOS 16.4+) |
| Propio de la plataforma | Botón **Atrás** del teléfono, vibración, barra de estado según el tema, accesos directos al mantener pulsado el icono, número de avisos en el icono | Zonas seguras / isla dinámica, número de avisos en el icono (instalada) |

El APK se construye solo en GitHub (**Actions → Android APK**) a partir de `web/` y de `movil/app-android/`; no hace falta instalar Android Studio. Al abrirlo, Android pide permitir la instalación desde esa fuente.

## 6. Estructura

```
index.html                 abre EduSync directo (redirige a web/index.html)
web/                       la app (index.html · styles.css · app.js · sw.js · manifest · icons/)
web/EduSync.html           versión de un solo archivo
movil/app-android/         app de Android (Capacitor): configuración, iconos y pantalla de inicio
.github/workflows/         construcción automática del APK
movil/index.html           sección móvil: la app dentro de un teléfono (iPhone / Android)
servidor.ps1               servidor local con base de datos (Windows)
Iniciar-EduSync.bat        doble clic para abrir todo en http://localhost
datos/                     se crea sola; NO se versiona
```
## 7. Validación

Cada flujo (acceso, tareas, trabajos grupales y exámenes) se recorrió de principio a fin en computadora y en celular de 375 px, sin errores de JavaScript:
registro con validación de cada campo obligatorio · guardado en la base de datos y recuperación desde un navegador "vacío" · inicio de sesión con contraseña incorrecta y correcta · edición de perfil con validación · cuenta antigua sin universidad forzada a completar perfil · cuenta nueva vacía · crear curso y tarea · recordatorios (vencimiento en 30 min genera aviso y sonido) · modo claro/oscuro.

**Siguientes pasos:** sesiones de prueba con estudiantes de la UPLA, servicio con cuentas y notificaciones *push*, y publicación en las tiendas.

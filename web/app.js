/* ==========================================================
   EduSync · Web app (HTML + CSS + JavaScript puro)
   Acceso · Tareas · Trabajos grupales · Exámenes · Calendario
   Base de datos (servidor local) o localStorage · Notificaciones del navegador
   ========================================================== */
(function () {
'use strict';

/* ---------------------------------------------------------- utilidades */
const KEY = 'edusync.v1', SK = 'edusync.session', THEME_KEY = 'edusync.theme';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const pad = n => String(n).padStart(2, '0');
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => s.replace(/\b\w/g, c => c.toUpperCase());
const up1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const first = n => (n || '').trim().split(/\s+/)[0] || '';
const initials = n => (n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIA3 = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayISO = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
const fmtDate = s => { const d = parse(s); return `${DIA3[d.getDay()]} ${d.getDate()} ${MES3[d.getMonth()]}`; };
const fmtLong = s => { const d = parse(s); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
const dt = (s, t) => { const d = parse(s); const [h, m] = (t || '23:59').split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
function rel(s) {
  const n = diffDays(s, todayISO());
  if (n === 0) return 'Hoy'; if (n === 1) return 'Mañana'; if (n === -1) return 'Ayer';
  return n < 0 ? `Hace ${-n} días` : `En ${n} días`;
}
function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'ahora'; if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400); return d === 1 ? 'ayer' : `hace ${d} días`;
}
function simpleHash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return 'h' + (h >>> 0).toString(36) + s.length; }
const hex = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
/* Contraseñas: nunca se guardan en texto. PBKDF2-SHA256 (120 000 vueltas) con sal propia por usuario. */
async function hashPass(p, salt) {
  salt = salt || uid() + uid() + uid();
  try {
    if (window.crypto && crypto.subtle) {
      const enc = new TextEncoder(), key = await crypto.subtle.importKey('raw', enc.encode(p), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, key, 256);
      return 'p1:' + salt + ':' + hex(bits);
    }
  } catch (e) { /* usa respaldo */ }
  return 'h2:' + salt + ':' + simpleHash(salt + p);
}
async function checkPass(u, p) {
  if (/^p1:/.test(u.pass)) return (await hashPass(p, u.pass.split(':')[1])) === u.pass;
  if (/^s2:/.test(u.pass)) { // formato anterior (SHA-256)
    try { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(u.pass.split(':')[1] + ':' + p)); return 's2:' + u.pass.split(':')[1] + ':' + hex(buf) === u.pass; } catch (e) { return false; }
  }
  if (/^h2:/.test(u.pass)) return 'h2:' + u.pass.split(':')[1] + ':' + simpleHash(u.pass.split(':')[1] + p) === u.pass;
  return u.pass === simpleHash(p);
}
/* Si la contraseña es correcta pero está en un formato antiguo, se vuelve a guardar con el formato seguro. */
async function upgradePass(u, p) { if (!/^p1:/.test(u.pass)) { const n = await hashPass(p); if (/^p1:/.test(n)) { u.pass = n; dirty = true; flush(); } } }
const AV_COLORS = ['#0a84ff', '#bf5af2', '#ff375f', '#ff9f0a', '#30d158', '#64d2ff', '#ff453a', '#8e8e93'];
const avColor = n => AV_COLORS[[...(n || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % AV_COLORS.length];
const COURSE_COLORS = ['#0a84ff', '#bf5af2', '#ff375f', '#ff453a', '#ff9f0a', '#30d158', '#64d2ff', '#8e8e93'];
const PRIO = { alta: 'Alta', media: 'Media', baja: 'Baja' };
const REMIND = { none: 'Sin recordatorio', at: 'A la hora de entrega', '10m': '10 minutos antes', '1h': '1 hora antes', '1d': '1 día antes' };
const REMIND_MS = { at: 0, '10m': 6e5, '1h': 36e5, '1d': 864e5 };
const EXAM_REM = [[0, 'El mismo día'], [1, '1 día antes'], [3, '3 días antes'], [7, '1 semana antes']];
const SUGGESTED = ['Diego Mendoza Ccora', 'Lucero Rojas Paucar', 'Ana Torres Vega', 'Luis Condori Huanca', 'María Flores Quispe'];

/* ---------------------------------------------------------- iconos */
const P = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
  tasks: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 12l3 3 5-6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14c2.6 0 4.5 1.8 4.5 5"/>',
  exam: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 17h5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6C3.9 9.3 2 12 2 12s3.6 6 10 6c1.6 0 3-.4 4.2-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 7l9 6 9-6"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  logout: '<path d="M9 4H5v16h4"/><path d="M16 8l4 4-4 4M20 12H9"/>',
  book: '<path d="M4 4h10a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 9h6"/>',
  flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  userPlus: '<circle cx="10" cy="8" r="4"/><path d="M2.5 21c0-4 3.4-7 7.5-7"/><path d="M18 14v6M15 17h6"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
  pin: '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  sparkle: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  half: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  bellOff: '<path d="M3 3l18 18"/><path d="M8.3 4.9A6 6 0 0 1 18 11v4M6 11v5l-2 2h13"/><path d="M10 21h4"/>',
  download: '<path d="M12 3v12M7 11l5 5 5-5M4 20h16"/>'
};
const ic = (n, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[n] || ''}</svg>`;
const logo = (s = 'md') => `<span class="logo ${s}" aria-hidden="true"><b>E</b></span>`;

/* ---------------------------------------------------------- almacenamiento */
const memStore = {};
const store = {
  get: k => { try { return localStorage.getItem(k); } catch (e) { return memStore[k] || null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { memStore[k] = v; } },
  del: k => { try { localStorage.removeItem(k); } catch (e) { delete memStore[k]; } }
};
const sess = {
  get: () => { try { return sessionStorage.getItem(SK); } catch (e) { return null; } },
  set: v => { try { sessionStorage.setItem(SK, v); } catch (e) { /* noop */ } },
  del: () => { try { sessionStorage.removeItem(SK); } catch (e) { /* noop */ } }
};
const sid = () => sess.get() || store.get(SK);
function startSession(id, remember) { endSession(); if (remember) store.set(SK, id); else sess.set(id); }
function endSession() { sess.del(); store.del(SK); setBadge(0); syncNativeSoon(); }

/* ---------------------------------------------------------- datos de ejemplo */
function examTrig(e, n) { const d = parse(e.date); d.setHours(8, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); }
function primeExam(e) { e.notified = (e.remind || []).filter(n => Date.now() >= examTrig(e, n)); }
function gTrig(g, k) { const d = parse(g.due); d.setHours(k ? 9 : 8, 0, 0, 0); d.setDate(d.getDate() - k); return d.getTime(); }
function primeGroup(g) { g.notified = [1, 0].filter(k => Date.now() >= gTrig(g, k)); }
function makePlan(topics, date) {
  let items = String(topics || '').split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
  items = items.length ? items.map(s => 'Repasar: ' + s) : ['Repasar apuntes de clase', 'Resolver ejercicios de práctica'];
  items.push('Simulacro y repaso final');
  const left = Math.max(diffDays(date, todayISO()), 0), n = items.length;
  return items.map((title, i) => ({ id: uid(), title, done: false, day: addDays(todayISO(), left > 1 ? Math.floor(i * (left - 1) / Math.max(n - 1, 1)) : 0) }));
}
function seedData() {
  const t = todayISO(), p = n => addDays(t, n);
  const ex1 = { id: 'e1', courseId: 'c1', topic: 'Funciones, límites y derivadas', date: p(7), time: '08:00', place: 'Aula 204', remind: [7, 3, 1], notified: [], grade: null, study: [] };
  ex1.study = makePlan('Funciones, Límites, Derivadas, Problemas de optimización', ex1.date); ex1.study[0].done = true;
  const ex2 = { id: 'e2', courseId: 'c4', topic: 'Estructuras de datos y algoritmos', date: p(15), time: '09:00', place: 'Laboratorio 3', remind: [1, 7], notified: [], grade: null, study: [] };
  ex2.study = makePlan('Listas, Pilas y colas, Árboles', ex2.date);
  const ex3 = { id: 'e3', courseId: 'c3', topic: 'Independencia y República temprana', date: p(-6), time: '10:00', place: 'Aula 110', remind: [1], notified: [1], grade: 16, study: [] };
  [ex1, ex2].forEach(primeExam);
  const g1 = {
    id: 'g1', title: 'App web para el curso de Programación', courseId: 'c4', desc: 'Proyecto final: una aplicación web con HTML, CSS y JavaScript.', due: p(9), delivered: false,
    members: [{ id: 'me' }, { id: 'm1', name: 'Diego Mendoza Ccora', email: 'diego@correo.com' }, { id: 'm2', name: 'Lucero Rojas Paucar', email: 'lucero@correo.com' }],
    tasks: [
      { id: 'gt1', title: 'Diseñar wireframes', memberId: 'm2', done: true },
      { id: 'gt2', title: 'Maquetar pantallas en HTML/CSS', memberId: 'me', done: true },
      { id: 'gt3', title: 'Programar la lógica en JavaScript', memberId: 'm1', done: false },
      { id: 'gt4', title: 'Redactar la documentación', memberId: 'm2', done: false }
    ]
  };
  const g2 = {
    id: 'g2', title: 'Informe grupal de Historia', courseId: 'c3', desc: 'Investigación sobre el siglo XIX.', due: p(14), delivered: false,
    members: [{ id: 'me' }, { id: 'm3', name: 'Ana Torres Vega', email: '' }],
    tasks: [{ id: 'gt5', title: 'Buscar fuentes bibliográficas', memberId: 'm3', done: false }, { id: 'gt6', title: 'Redactar introducción', memberId: 'me', done: false }]
  };
  [g1, g2].forEach(primeGroup);
  return {
    courses: [
      { id: 'c1', name: 'Matemática', color: '#0a84ff' }, { id: 'c2', name: 'Comunicación', color: '#ff9f0a' },
      { id: 'c3', name: 'Historia', color: '#ff453a' }, { id: 'c4', name: 'Programación', color: '#bf5af2' }, { id: 'c5', name: 'Inglés', color: '#30d158' }
    ],
    tasks: [
      { id: 't1', title: 'Resolver práctica de álgebra', courseId: 'c1', desc: 'Ejercicios 1 al 15 del capítulo 3. Subir foto del desarrollo al aula virtual.', due: p(1), time: '09:00', prio: 'alta', remind: '1h', done: false, notified: false },
      { id: 't2', title: 'Lectura del capítulo 4', courseId: 'c2', desc: 'Leer y subrayar ideas principales para la discusión del jueves.', due: t, time: '23:00', prio: 'baja', remind: '1h', done: false, notified: false },
      { id: 't3', title: 'Ensayo sobre la Independencia', courseId: 'c3', desc: 'Mínimo 3 páginas, formato APA, con 2 fuentes.', due: p(3), time: '18:00', prio: 'media', remind: '1d', done: false, notified: false },
      { id: 't4', title: 'Subir proyecto de Python', courseId: 'c4', desc: 'Repositorio con README y capturas de pantalla.', due: p(5), time: '12:00', prio: 'alta', remind: '1d', done: false, notified: false },
      { id: 't5', title: 'Exposición de vocabulario', courseId: 'c5', desc: '', due: p(-2), time: '10:00', prio: 'media', remind: 'none', done: true, notified: true }
    ],
    groups: [g1, g2], exams: [ex1, ex2, ex3],
    notifs: [
      { id: 'n1', title: 'Bienvenido a EduSync', text: 'Aquí verás tus recordatorios de tareas, trabajos grupales y exámenes.', type: 'info', ts: Date.now() - 36e5, read: false },
      { id: 'n2', title: 'Examen próximo', text: 'Tu examen de Matemática es en 7 días. Revisa tu plan de estudio.', type: 'exam', ts: Date.now() - 72e5, read: false, ref: 'e1' }
    ],
    settings: { push: true, sound: true, daily: false, lastDaily: '' }
  };
}
/* Una cuenta nueva empieza limpia: sin tareas ni cursos de otra persona. */
function emptyData(name) {
  return {
    courses: [], tasks: [], groups: [], exams: [],
    notifs: [{ id: uid(), title: 'Te damos la bienvenida a EduSync', text: `Hola ${first(name)}, empieza creando tu primer curso y luego agrega tus tareas, trabajos y exámenes.`, type: 'info', ts: Date.now(), read: false }],
    settings: { push: true, sound: true, daily: false, lastDaily: '' }
  };
}
function makeDemo() { return { id: 'u_demo', name: 'Valeria Quispe Huamán', email: 'demo@edusync.com', pass: simpleHash('Edusync123'), uni: 'Universidad Nacional de San Antonio Abad del Cusco', career: 'Ingeniería de Sistemas', cycle: '5', created: Date.now() }; }
function migrate(db) {
  db.users.forEach(u => { if (u.inst && !u.uni) { u.uni = u.inst; } delete u.inst; if (u.id === 'u_demo') { const d = makeDemo(); u.uni = d.uni; u.career = d.career; u.cycle = d.cycle; } });
  Object.values(db.data || {}).forEach(d => {
    d.settings = Object.assign({ push: true, sound: true, daily: false, lastDaily: '' }, d.settings);
    (d.groups || []).forEach(g => { if (!g.notified) primeGroup(g); });
    (d.notifs || []).forEach(n => { if (!n.title) n.title = 'EduSync'; });
  });
  return db;
}
function loadDB() {
  try { const r = JSON.parse(store.get(KEY)); if (r && Array.isArray(r.users) && r.data) return migrate(r); } catch (e) { /* noop */ }
  const demo = makeDemo();
  return { users: [demo], data: { [demo.id]: seedData() } };
}
let db = loadDB();
let saveT = 0;
let dirty = false;

/* ---------------------------------------------------------- base de datos
   Con Iniciar-EduSync.bat la app habla con un servidor local que guarda TODAS las cuentas
   (usuarios, contraseñas cifradas y datos) en el archivo datos/edusync-db.json.
   Sin servidor, funciona igual guardando en este navegador (localStorage). */
const backend = { mode: 'local', rev: 0, state: 'local' };
const HDR = { 'X-EduSync': '1' };
let pushing = false, pending = null;
async function pushRemote(s) {
  if (backend.mode !== 'server') return;
  pending = s; if (pushing) return; pushing = true;
  while (pending !== null) {
    const body = pending; pending = null;
    try {
      const r = await fetch('api/db', { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, HDR), body, keepalive: body.length < 60000 });
      if (!r.ok) throw new Error(String(r.status));
      backend.rev = (await r.json()).rev; backend.state = 'ok';
    } catch (e) { backend.state = 'error'; }
  }
  pushing = false;
  if (ui.mode === 'app' && ui.route.name === 'perfil' && !$('#dlg').open) refreshView();
}
const flush = () => { clearTimeout(saveT); if (dirty) { dirty = false; const s = JSON.stringify(db); store.set(KEY, s); pushRemote(s); } };
const save = () => { dirty = true; clearTimeout(saveT); saveT = setTimeout(flush, 180); syncNativeSoon(); };
async function initBackend() {
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 2500);
    const r = await fetch('api/db', { headers: HDR, cache: 'no-store', signal: ac.signal }); clearTimeout(t);
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return;
    const j = await r.json(); if (!j || j.edusync !== true) return;
    backend.mode = 'server'; backend.state = 'ok'; backend.rev = j.rev || 0;
    if (j.db && Array.isArray(j.db.users) && j.db.data) {
      const local = db; db = migrate(j.db);
      // cuentas que solo existían en este navegador pasan a la base de datos
      local.users.forEach(u => { if (!db.users.some(x => x.id === u.id || x.email === u.email)) { db.users.push(u); db.data[u.id] = local.data[u.id]; dirty = true; } });
      store.set(KEY, JSON.stringify(db)); if (dirty) flush();
    } else { dirty = true; flush(); }
  } catch (e) { /* sin servidor: modo navegador */ }
}
async function syncPull() {
  if (backend.mode !== 'server' || dirty || pushing) return;
  try {
    const r = await fetch('api/db?since=' + backend.rev, { headers: HDR, cache: 'no-store' }); if (!r.ok) throw new Error();
    const j = await r.json(); backend.state = 'ok'; if (j.same || !j.db || dirty || pushing) return;
    backend.rev = j.rev; db = migrate(j.db); store.set(KEY, JSON.stringify(db));
    if (ui.mode === 'app' && !me()) { endSession(); ui.mode = ''; nav('#/login'); } else if (ui.mode && !$('#dlg').open) refreshView();
  } catch (e) { backend.state = 'error'; }
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else { syncPull(); checkReminders(); } });
if (!db.users.some(u => u.id === 'u_demo')) { const d = makeDemo(); db.users.push(d); db.data[d.id] = seedData(); dirty = true; flush(); }

const me = () => db.users.find(u => u.id === sid());
const D = () => db.data[sid()];
const course = id => D().courses.find(c => c.id === id) || { id: '', name: 'Sin curso', color: '#8e8e93' };
const mName = m => (m.id === 'me' ? me().name : m.name);
const byDT = (a, b) => dt(a.due || a.date, a.time) - dt(b.due || b.date, b.time);
const isLate = t => !t.done && dt(t.due, t.time) < new Date();
const unread = () => (sid() && D() ? D().notifs.filter(n => !n.read).length : 0);
function addNotif(title, text, type, ref) {
  const d = D(); d.notifs.unshift({ id: uid(), title, text, type: type || 'info', ts: Date.now(), read: false, ref }); d.notifs = d.notifs.slice(0, 60);
}
function countdown(e) {
  const ms = dt(e.date, e.time) - Date.now();
  if (ms <= 0) return { past: true, big: '—', unit: 'Finalizado', small: '' };
  const days = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
  if (days >= 1) return { big: String(days), unit: days === 1 ? 'día' : 'días', small: `${h} h ${m} min`, soon: days <= 3 };
  return { big: String(h), unit: 'h', small: `${m} min`, soon: true };
}
const gProg = g => g.tasks.length ? Math.round(g.tasks.filter(t => t.done).length / g.tasks.length * 100) : (g.delivered ? 100 : 0);
const sProg = e => e.study.length ? Math.round(e.study.filter(s => s.done).length / e.study.length * 100) : 0;
const T = id => D().tasks.find(x => x.id === id);
const G = id => D().groups.find(x => x.id === id);
const E = id => D().exams.find(x => x.id === id);

/* ---------------------------------------------------------- plataforma: Android · iOS · web
   - App nativa de Android (Capacitor): avisos del sistema programados (suenan con la app cerrada),
     botón Atrás, barra de estado, vibración.
   - Android en el navegador: instalación como app (PWA), vibración, globo con el número de avisos.
   - iPhone/iPad: instalación desde Safari (Compartir → Añadir a pantalla de inicio), zonas seguras,
     avisos mientras la app está abierta o en segundo plano (iOS 16.4+ solo si está instalada). */
const CAP = window.Capacitor || null;
const NATIVE = !!(CAP && typeof CAP.isNativePlatform === 'function' && CAP.isNativePlatform());
const UA = navigator.userAgent || '';
const IS_EMBED = document.documentElement.classList.contains('embed');
const PLAT = NATIVE ? ((CAP.getPlatform && CAP.getPlatform()) || 'android')
  : IS_EMBED ? (document.documentElement.classList.contains('android') ? 'android' : 'ios')
  : /android/i.test(UA) ? 'android'
  : (/iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) ? 'ios' : 'web';
const STANDALONE = NATIVE || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const APK_URL = 'https://github.com/quispeyuber06-tech/EduSync-UX/releases/download/latest-apk/EduSync.apk';
document.documentElement.classList.add('plat-' + PLAT);
if (NATIVE) document.documentElement.classList.add('is-native');
if (STANDALONE) document.documentElement.classList.add('is-app');
const pluginCache = {};
function plugin(n) {
  if (!NATIVE) return null;
  if (pluginCache[n] === undefined) { try { pluginCache[n] = (CAP.Plugins && CAP.Plugins[n]) || (CAP.registerPlugin ? CAP.registerPlugin(n) : null); } catch (e) { pluginCache[n] = null; } }
  return pluginCache[n];
}
function haptic(kind) {
  try {
    const H = plugin('Haptics');
    if (H) { if (kind === 'success' || kind === 'warn') H.notification({ type: kind === 'warn' ? 'WARNING' : 'SUCCESS' }); else H.impact({ style: 'LIGHT' }); return; }
    if (PLAT === 'android' && !IS_EMBED && navigator.vibrate) navigator.vibrate(kind === 'success' ? [16, 40, 16] : kind === 'warn' ? [40, 60, 40] : 10);
  } catch (e) { /* sin vibración */ }
}
function nativeBars(dark) {
  const S = plugin('StatusBar'); if (!S) return;
  try { S.setStyle({ style: dark ? 'DARK' : 'LIGHT' }); if (PLAT === 'android') S.setBackgroundColor({ color: dark ? '#000000' : '#F5F5F7' }); } catch (e) { /* noop */ }
}
function setBadge(n) {
  try { if (n > 0 && navigator.setAppBadge) navigator.setAppBadge(n); else if (navigator.clearAppBadge) navigator.clearAppBadge(); } catch (e) { /* noop */ }
}
let nativePerm = null, syncTimer = null;
const permState = () => NATIVE ? (nativePerm || 'default') : ('Notification' in window ? Notification.permission : 'unsupported');
async function refreshNativePerm() {
  const LN = plugin('LocalNotifications'); if (!LN) return;
  try {
    const r = await LN.checkPermissions(), v = /^prompt/.test(r.display) ? 'default' : r.display;
    if (v !== nativePerm) { nativePerm = v; if (ui.mode) refreshView(); }
  } catch (e) { /* noop */ }
}
const nid = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (Math.abs(h) % 2147480000) + 100; };
function syncNativeSoon() { if (NATIVE) { clearTimeout(syncTimer); syncTimer = setTimeout(syncNative, 900); } }
/* Programa en el teléfono los avisos que faltan (misma lógica que los avisos dentro de la app). */
async function syncNative() {
  const LN = plugin('LocalNotifications'); if (!LN) return;
  try {
    const pend = await LN.getPending();
    if (pend && pend.notifications && pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    if (!sid() || !me() || !D().settings.push) return;
    const perm = await LN.checkPermissions(); if (perm.display !== 'granted') return;
    const d = D(), now = Date.now(), list = [];
    const add = (key, at, title, body, extra) => { if (at > now) list.push({ id: nid(key), at, title, body, extra }); };
    d.tasks.forEach(t => {
      if (t.done || !t.remind || t.remind === 'none' || !t.time) return;
      const due = dt(t.due, t.time).getTime();
      add('t' + t.id, due - (REMIND_MS[t.remind] || 0), 'Recordatorio de tarea', `${t.title} · vence ${rel(t.due).toLowerCase()} a las ${t.time}`, { href: `#/tareas/${t.id}` });
    });
    d.exams.forEach(e => {
      if (dt(e.date, e.time).getTime() < now) return;
      (e.remind || []).forEach(n => add('e' + e.id + n, examTrig(e, n), 'Examen próximo', n === 0 ? `Hoy es tu examen de ${course(e.courseId).name} a las ${e.time}` : `Faltan ${plural(n, 'día', 'días')} para tu examen de ${course(e.courseId).name}`, { href: `#/examenes/${e.id}` }));
    });
    d.groups.forEach(g => {
      if (g.delivered) return;
      [1, 0].forEach(k => add('g' + g.id + k, gTrig(g, k), 'Entrega de trabajo grupal', k === 0 ? `Hoy se entrega "${g.title}" (${gProg(g)}% completado)` : `Mañana se entrega "${g.title}" (${gProg(g)}% completado)`, { href: `#/grupos/${g.id}` }));
    });
    list.sort((a, b) => a.at - b.at);
    const items = list.slice(0, 55).map(x => ({ id: x.id, title: x.title, body: x.body, channelId: 'edusync', smallIcon: 'ic_stat_edusync', iconColor: '#34C759', extra: x.extra, schedule: { at: new Date(x.at), allowWhileIdle: true } }));
    if (d.settings.daily) items.push({ id: 1, title: 'Resumen del día', body: 'Revisa tu agenda de hoy en EduSync.', channelId: 'edusync', smallIcon: 'ic_stat_edusync', iconColor: '#34C759', extra: { href: '#/inicio' }, schedule: { on: { hour: 8, minute: 0 }, allowWhileIdle: true } });
    if (items.length) await LN.schedule({ notifications: items });
  } catch (e) { /* el teléfono no permitió programar */ }
}
function nativeInit() {
  if (!NATIVE) return;
  const LN = plugin('LocalNotifications');
  if (LN) {
    try { LN.createChannel({ id: 'edusync', name: 'Recordatorios', description: 'Avisos de tareas, trabajos y exámenes', importance: 4, visibility: 1, vibration: true, lights: true, lightColor: '#34C759' }); } catch (e) { /* iOS no usa canales */ }
    try { LN.addListener('localNotificationActionPerformed', ev => { const h = ev && ev.notification && ev.notification.extra && ev.notification.extra.href; if (h) nav(h); }); } catch (e) { /* noop */ }
    refreshNativePerm(); syncNativeSoon();
  }
  const A = plugin('App');
  if (A) {
    try { A.addListener('backButton', () => {
      const d = dlgEl();
      if (d && d.open) return dismissDlg();
      if (ui.mode === 'app' && ui.route.name !== 'inicio') return nav('#/inicio');
      if (ui.mode === 'auth' && ui.route.name !== 'login' && !me()) return nav('#/login');
      if (A.exitApp) A.exitApp();
    }); } catch (e) { /* noop */ }
    try { A.addListener('appStateChange', s => { if (s && s.isActive) { checkReminders(); refreshNativePerm(); } }); } catch (e) { /* noop */ }
  }
}
let deferredInstall = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (ui.mode === 'app' && ui.route.name === 'perfil' && !$('#dlg').open) refreshView(); });
addEventListener('appinstalled', () => { deferredInstall = null; toast('EduSync instalada en tu pantalla de inicio'); if (ui.mode === 'app') refreshView(); });
function installCard() {
  if (IS_EMBED) return '';
  const head = (icn, t, p) => `<div class="inst-h"><span class="ti-ic t-task">${ic(icn, 22)}</span><div class="grow"><h2>${t}</h2><p class="muted">${p}</p></div></div>`;
  let h;
  if (NATIVE) h = head('check', `App de ${PLAT === 'ios' ? 'iPhone' : 'Android'} instalada`, PLAT === 'android' ? 'Los recordatorios llegan aunque la app esté cerrada, el botón Atrás del teléfono funciona y la barra de estado sigue el tema.' : 'Estás usando la app instalada en tu iPhone.');
  else if (STANDALONE) h = head('check', 'Instalada en tu pantalla de inicio', PLAT === 'ios' ? 'Ábrela desde su icono. Los avisos llegan mientras esté abierta o en segundo plano.' : 'Ábrela desde su icono. Mantén pulsado el icono para ver los accesos directos.');
  else if (PLAT === 'android') h = head('download','Instala EduSync en tu Android', 'Se abre a pantalla completa, con su icono y accesos directos. La app descargable (APK) además avisa con la app cerrada.')
    + `<div class="inst-a">${deferredInstall ? `<button class="btn primary" data-act="pwa-install">Instalar desde el navegador</button>` : `<p class="hint">En Chrome toca ⋮ y elige «Instalar aplicación».</p>`}<a class="btn gray" href="${APK_URL}">Descargar app (APK)</a></div>`;
  else if (PLAT === 'ios') h = head('download','Instala EduSync en tu iPhone', 'Apple no permite instalar apps fuera de la App Store, pero así queda como una app más:')
    + `<ol class="steps"><li>Abre esta página en <b>Safari</b>.</li><li>Toca <b>Compartir</b> (el cuadrado con una flecha hacia arriba).</li><li>Elige <b>Añadir a pantalla de inicio</b> y luego <b>Añadir</b>.</li><li>Abre EduSync desde su icono y activa los avisos en Notificaciones.</li></ol>`;
  else if (deferredInstall) h = head('download','Instala EduSync en este equipo', 'Se abre en su propia ventana, como una app.') + `<div class="inst-a"><button class="btn primary" data-act="pwa-install">Instalar</button></div>`;
  else return '';
  return `<h2 class="grp-h">Instalar</h2><section class="card pad inst">${h}</section>`;
}

/* ---------------------------------------------------------- tema */
function applyTheme() {
  const pref = store.get(THEME_KEY) || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  nativeBars(dark);
  const m = $('meta[name=theme-color]'); if (m) m.content = dark ? '#000000' : '#f5f5f7';
}
applyTheme();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { /* noop */ }

/* ---------------------------------------------------------- estado de UI */
const ui = {
  route: { name: '', id: '' }, mode: '', q: '', taskFilter: 'all', taskCourse: '', groupFilter: 'active', examFilter: 'next',
  day: todayISO(), weekOff: 0, calMonth: (() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; })(),
  form: {}, errors: {}, cal: {}, fk: null, fid: '', sheet: null, confirm: null, inlineCourse: false, reset: null, timer: null, interval: null, view: null
};
const views = {}, acts = {}, forms = {}, live = {};
const AUTH = ['login', 'registro', 'recuperar', 'verificar', 'nueva-clave'];

/* ---------------------------------------------------------- enrutador por hash */
let curHash = null; // ruta en memoria: funciona aunque el marco no deje cambiar el hash
function parseHash() {
  const raw = curHash !== null ? curHash : (location.hash || '');
  const p = raw.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  return { name: p[0] || '', id: p[1] || '' };
}
function nav(h, replace) {
  curHash = h;
  try { if (replace) history.replaceState(null, '', h); else if (location.hash !== h) location.hash = h; } catch (e) { /* marco sin acceso al hash */ }
  route();
}
function route() {
  closeDlg(true);
  const r = parseHash(), logged = !!me(), needs = logged && !isComplete(me());
  if (!logged && !AUTH.includes(r.name)) return nav('#/login', true);
  if (needs && r.name !== 'completar') return nav('#/completar', true);
  if (logged && !needs && r.name === 'completar') return nav('#/inicio', true);
  if (logged && r.name !== 'completar' && (AUTH.includes(r.name) || !r.name)) return nav('#/inicio', true);
  if (!views[r.name]) return nav(logged ? '#/inicio' : '#/login', true);
  if (r.name !== ui.route.name) { ui.form = {}; ui.errors = {}; }
  if (r.name !== 'registro') ui.reg = null;
  if (r.name !== 'nueva-clave') ui.resetDone = false;
  ui.route = r; renderAll(true);
}
const TITLES = { inicio: 'Inicio', calendario: 'Calendario', tareas: 'Tareas', grupos: 'Trabajos grupales', examenes: 'Exámenes', cursos: 'Cursos', notificaciones: 'Notificaciones', perfil: 'Perfil', completar: 'Completa tu perfil', login: 'Iniciar sesión', registro: 'Crear cuenta', recuperar: 'Recuperar contraseña', verificar: 'Verificación', 'nueva-clave': 'Nueva contraseña' };

function renderAll(anim) {
  clearTimeout(ui.timer); clearInterval(ui.interval);
  const logged = !!me(), want = logged && ui.route.name !== 'completar' ? 'app' : 'auth';
  if (ui.mode !== want) { mountRoot(want); ui.mode = want; }
  renderView(anim);
  if (want === 'app') updateChrome();
  document.title = `${unreadPrefix()}${TITLES[ui.route.name] || 'EduSync'} · EduSync`;
  if (anim) { window.scrollTo(0, 0); const h = $('#view h1, #view .auth-card h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
}
const unreadPrefix = () => (unread() ? `(${unread()}) ` : '');
function renderView(anim) {
  const v = $('#view'); if (!v) return;
  clearInterval(ui.interval);
  const y = window.scrollY;
  v.innerHTML = views[ui.route.name]();
  v.classList.remove('view-in'); if (anim) { void v.offsetWidth; v.classList.add('view-in'); }
  const hook = after[ui.route.name]; if (hook) hook();
  if (!anim) window.scrollTo(0, y);
}
const after = {};
function refreshView() { if (ui.mode) { renderView(false); if (ui.mode === 'app') updateChrome(); document.title = `${unreadPrefix()}${TITLES[ui.route.name] || 'EduSync'} · EduSync`; } }
function refresh() { if (ui.fk && $('#dlg').open) showForm(); else refreshView(); }
function fail(er) {
  ui.errors = er; refresh();
  const e = $('.has-error input, .has-error select, .has-error textarea', ui.fk ? $('#dlg') : document); if (e) e.focus();
}

/* ---------------------------------------------------------- estructura base */
const NAV = [['inicio', 'Inicio', 'home'], ['calendario', 'Calendario', 'calendar'], ['tareas', 'Tareas', 'tasks'], ['grupos', 'Trabajos grupales', 'users'], ['examenes', 'Exámenes', 'exam']];
const NAV2 = [['cursos', 'Cursos', 'book'], ['notificaciones', 'Notificaciones', 'bell'], ['perfil', 'Perfil', 'user']];
const TABS = [['inicio', 'Inicio', 'home'], ['tareas', 'Tareas', 'tasks'], ['grupos', 'Grupos', 'users'], ['examenes', 'Exámenes', 'exam'], ['calendario', 'Calendario', 'calendar']];
function mountRoot(mode) {
  const root = $('#root');
  if (mode === 'auth') { root.innerHTML = '<div id="view"></div>'; return; }
  const u = me();
  root.innerHTML = `<div class="app">
    <aside class="sidebar" aria-label="Navegación principal">
      <a class="brand" href="#/inicio">${logo('md')}<span>EduSync</span></a>
      <nav class="nav">${NAV.map(([r, l, i]) => `<a href="#/${r}" data-nav="${r}">${ic(i, 20)}<span>${l}</span></a>`).join('')}</nav>
      <div class="nav-h">Biblioteca</div>
      <nav class="nav">${NAV2.map(([r, l, i]) => `<a href="#/${r}" data-nav="${r}">${ic(i, 20)}<span>${l}</span><i class="nbadge" data-badge="${r}" hidden></i></a>`).join('')}</nav>
      <div class="side-foot"><a class="usercard" href="#/perfil" aria-label="Mi perfil"><span class="avatar" id="sb-av"></span><span class="grow"><b id="sb-name"></b><small id="sb-mail"></small></span></a></div>
    </aside>
    <div class="main">
      <header class="topbar">
        <a class="brand mobile-only" href="#/inicio">${logo('sm')}<span>EduSync</span></a>
        <div class="gsearch"><span class="gs-i">${ic('search', 17)}</span><input id="gs" type="search" placeholder="Buscar tareas, trabajos y exámenes" autocomplete="off" data-live="gsearch" aria-label="Buscar en EduSync"><kbd>/</kbd><div id="gs-res" class="gs-res" hidden></div></div>
        <div class="top-a">
          <a class="icon-btn" href="#/notificaciones" aria-label="Notificaciones" id="bell">${ic('bell', 20)}<i class="badge" id="bell-b" hidden></i></a>
          <button class="btn primary new-btn" data-act="new-menu">${ic('plus', 18)}<span>Nuevo</span></button>
          <a class="avatar mobile-only" href="#/perfil" id="tb-av" aria-label="Mi perfil"></a>
        </div>
      </header>
      <main id="view" tabindex="-1"></main>
    </div>
    <nav class="tabbar" aria-label="Navegación">${TABS.map(([r, l, i]) => `<a href="#/${r}" data-nav="${r}">${ic(i, 22)}<span>${l}</span></a>`).join('')}</nav>
  </div>`;
  void u;
}
function updateChrome() {
  const u = me(); if (!u) return;
  const cur = ui.route.name;
  $$('[data-nav]').forEach(a => { const on = a.dataset.nav === cur; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const av = (el, big) => { if (!el) return; el.textContent = initials(u.name); el.style.setProperty('--c', avColor(u.name)); void big; };
  av($('#sb-av')); av($('#tb-av'));
  const n = $('#sb-name'); if (n) { n.textContent = u.name; $('#sb-mail').textContent = u.uni || u.email; $('#sb-mail').title = u.uni || ''; }
  const un = unread();
  const b = $('#bell-b'); if (b) { b.hidden = !un; b.textContent = un > 9 ? '9+' : un; }
  const nb = $('[data-badge=notificaciones]'); if (nb) { nb.hidden = !un; nb.textContent = un; }
  if (!IS_EMBED) setBadge(un);
}

/* ---------------------------------------------------------- diálogos (<dialog>) */
const dlgEl = () => $('#dlg');
function dlgSet(html, cls) {
  const d = dlgEl(), sc = $('.sh-b', d), y = sc ? sc.scrollTop : 0, was = d.open;
  d.className = 'sheet ' + (cls || '');
  d.innerHTML = html;
  if (!was) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } const f = $('[autofocus]', d); if (f) setTimeout(() => f.focus(), 40); }
  else { const s2 = $('.sh-b', d); if (s2) s2.scrollTop = y; }
}
function closeDlg(silent) {
  const d = dlgEl(); if (!d) return;
  if (d.open) d.close();
  ui.fk = null; ui.confirm = null; ui.sheet = null; ui.inlineCourse = false; void silent;
}
function dismissDlg() {
  if (ui.inlineCourse) { ui.inlineCourse = false; showForm(); return; }
  closeDlg();
}
const sheetHTML = (title, body, foot, submit) => `<form class="sheet-in" ${submit ? `data-submit="${submit}"` : ''} novalidate><header class="sh-h"><h2>${title}</h2><button type="button" class="icon-btn sm" data-act="dlg-close" aria-label="Cerrar">${ic('x', 18)}</button></header><div class="sh-b">${body}</div>${foot ? `<footer class="sh-f">${foot}</footer>` : ''}</form>`;
function confirmBox(o) {
  ui.confirm = o.fn;
  dlgSet(`<div class="sheet-in al"><div class="dic ${o.danger ? 'red' : ''}">${ic(o.icon || (o.danger ? 'trash' : 'info'), 28)}</div><h2>${o.title}</h2><p>${o.text}</p>
    <div class="al-b"><button class="btn gray" data-act="dlg-close">Cancelar</button><button class="btn ${o.danger ? 'danger' : 'primary'}" data-act="confirm-ok" autofocus>${o.ok}</button></div></div>`, 'alert');
}
function toast(msg, type) {
  const w = $('#toasts'), el = document.createElement('div');
  el.className = 'toast ' + (type || '');
  haptic(type === 'err' || type === 'warn' ? 'warn' : type === 'info' ? 'light' : 'success');
  el.innerHTML = `${type === 'err' || type === 'warn' ? ic('info', 18) : type === 'info' ? ic('bell', 18) : ic('check', 18)}<span>${esc(msg)}</span>`;
  w.appendChild(el);
  while (w.children.length > 3) w.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, type === 'info' ? 6500 : 2600);
}
function toastNote(o) {
  const w = $('#toasts'), el = document.createElement('button');
  el.className = 'toast note'; el.type = 'button';
  el.innerHTML = `${logo('sm')}<span class="tn"><b>${esc(o.title)}</b><small>${esc(o.text)}</small></span>`;
  el.addEventListener('click', () => { if (o.href) nav(o.href); el.remove(); });
  w.appendChild(el);
  while (w.children.length > 3) w.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 8000);
}

/* ---------------------------------------------------------- componentes */
function field(o) {
  const v = o.value != null ? o.value : (ui.form[o.id] != null ? ui.form[o.id] : '');
  const err = ui.errors[o.id], has = err !== undefined;
  const attrs = `id="f-${o.id}" data-f="${o.id}" ${o.live ? `data-live="${o.live}"` : ''} ${o.enter ? `data-enter="${o.enter}"` : ''} ${o.auto ? `autocomplete="${o.auto}"` : 'autocomplete="off"'} ${o.focus ? 'autofocus' : ''} ${has ? 'aria-invalid="true"' : ''}`;
  let input;
  if (o.area) input = `<textarea ${attrs} rows="3" placeholder="${esc(o.ph || '')}">${esc(v)}</textarea>`;
  else if (o.opts) input = `<select ${attrs}>${o.opts.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else input = `<input ${attrs} ${o.list ? `list="${o.list}"` : ''} type="${o.type || 'text'}" value="${esc(v)}" placeholder="${esc(o.ph || '')}" ${o.max ? `maxlength="${o.max}"` : ''} ${o.type === 'email' ? 'inputmode="email" autocapitalize="off" spellcheck="false"' : ''}>`;
  return `<div class="field ${has ? 'has-error' : ''}">${o.label ? `<label for="f-${o.id}">${o.label}</label>` : ''}
    <div class="control ${o.icon ? '' : 'noico'}">${o.icon ? `<span class="ico">${ic(o.icon, 18)}</span>` : ''}${input}${o.toggle ? `<button type="button" class="eye" data-act="toggle-pass" aria-label="Mostrar u ocultar contraseña">${ic('eye', 18)}</button>` : ''}</div>
    ${has && err.trim() ? `<p class="err" role="alert">${esc(err)}</p>` : (o.hint ? `<p class="hint">${o.hint}</p>` : '')}</div>`;
}
const courseOpts = () => { const c = D().courses.map(x => [x.id, x.name]); return c.length ? c : [['', 'Sin cursos — crea uno']]; };
function courseField(label) {
  return `<div class="field ${ui.errors.courseId !== undefined ? 'has-error' : ''}"><div class="row-between"><label for="f-courseId">${label || 'Curso'}</label><button type="button" class="link" data-act="course-new-inline">+ Nuevo curso</button></div>
    <div class="control"><span class="ico">${ic('book', 18)}</span><select id="f-courseId" data-f="courseId">${courseOpts().map(([k, l]) => `<option value="${esc(k)}" ${k === ui.form.courseId ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    ${ui.errors.courseId ? `<p class="err" role="alert">${esc(ui.errors.courseId)}</p>` : ''}</div>`;
}
function calendar(key, sel, min) {
  if (!ui.cal[key]) { const d = parse(sel || todayISO()); ui.cal[key] = { y: d.getFullYear(), m: d.getMonth() }; }
  const { y, m } = ui.cal[key], t = todayISO();
  const off = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  let cells = '';
  for (let i = 0; i < off; i++) cells += '<span></span>';
  for (let d = 1; d <= n; d++) {
    const s = `${y}-${pad(m + 1)}-${pad(d)}`;
    cells += `<button type="button" data-act="cal-pick" data-key="${key}" data-date="${s}" class="${s === sel ? 'sel' : ''} ${s === t ? 'today' : ''}" ${min && s < min ? 'disabled' : ''} aria-label="${fmtLong(s)}" ${s === sel ? 'aria-pressed="true"' : ''}>${d}</button>`;
  }
  return `<div class="cal"><div class="cal-h"><button type="button" class="icon-btn sm" data-act="cal-nav" data-key="${key}" data-d="-1" aria-label="Mes anterior">${ic('chevL', 16)}</button><b>${up1(MESES[m])} ${y}</b><button type="button" class="icon-btn sm" data-act="cal-nav" data-key="${key}" data-d="1" aria-label="Mes siguiente">${ic('chevR', 16)}</button></div>
    <div class="cal-g">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(w => `<span class="w">${w}</span>`).join('')}${cells}</div></div>`;
}
const pageHead = (title, sub, actions) => `<div class="ph"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="ph-a">${actions}</div>` : ''}</div>`;
const backLink = (href, label) => `<a class="back" href="${href}">${ic('chevL', 18)}<span>${label}</span></a>`;
const seg = (arr, active, act) => `<div class="seg" role="tablist">${arr.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === active}" class="${k === active ? 'on' : ''}" data-act="${act}" data-v="${k}">${l}</button>`).join('')}</div>`;
const empty = (icon, title, text, btn) => `<div class="empty"><div class="eic">${ic(icon, 30)}</div><h3>${title}</h3><p>${text}</p>${btn || ''}</div>`;
const tagHTML = id => { const c = course(id); return `<span class="tag" style="--c:${c.color}">${esc(c.name)}</span>`; };
const avatar = (name, cls) => `<span class="avatar ${cls || ''}" style="--c:${avColor(name)}" title="${esc(name)}">${esc(initials(name))}</span>`;
const infoRow = (icon, label, val) => `<div class="irow"><span class="ii">${ic(icon, 18)}</span><div><small>${label}</small><span class="v">${val}</span></div></div>`;
function strength(p) { let s = 0; if (p.length >= 8) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p) || p.length >= 12) s++; return p ? s : 0; }
const strengthHTML = p => { const s = strength(p); return `<div class="strength s${s}" id="strength" aria-live="polite"><i></i><i></i><i></i><i></i><span>${['', 'Débil', 'Regular', 'Buena', 'Fuerte'][s]}</span></div>`; };
const passOK = p => p.length >= 8 && /[A-Z]/.test(p) && /\d/.test(p);
const sw = (on, label) => `<span class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" aria-label="${label}"></span>`;

/* ==========================================================
   ACCESO
   ========================================================== */
function authShell(inner) {
  return `<div class="auth-page"><section class="auth-hero" aria-hidden="true"><div class="ah-in"><a class="brand" href="#/login">${logo('md')}<span>EduSync</span></a>
      <h2>Tu vida académica,<br><em>sincronizada.</em></h2><p>Tareas, trabajos grupales y exámenes en un solo lugar, con recordatorios que sí llegan.</p>
      <ul><li>${ic('tasks', 18)}Tareas con prioridad y recordatorios</li><li>${ic('users', 18)}Trabajos grupales con progreso del equipo</li><li>${ic('exam', 18)}Exámenes con cuenta regresiva y plan de estudio</li></ul></div></section>
    <section class="auth-panel"><div class="auth-card">${inner}</div></section></div>`;
}
views.login = () => authShell(`<a class="brand mobile-only" href="#/login">${logo('md')}<span>EduSync</span></a><h1>Iniciar sesión</h1><p class="sub">Bienvenido de nuevo. Ingresa para continuar con tus pendientes.</p>
  <form data-submit="login" novalidate>
    ${ui.errors._form ? `<div class="alert error" role="alert">${ic('info', 18)}<span>${esc(ui.errors._form)}</span></div>` : ''}
    ${field({ id: 'email', label: 'Correo electrónico', type: 'email', icon: 'mail', ph: 'tucorreo@ejemplo.com', auto: 'email', focus: true })}
    ${field({ id: 'password', label: 'Contraseña', type: 'password', icon: 'lock', ph: 'Tu contraseña', toggle: true, auto: 'current-password' })}
    <div class="row-between" style="margin:2px 0 18px"><label class="check"><input type="checkbox" data-f="remember" ${ui.form.remember === false ? '' : 'checked'}><span class="box">${ic('check', 14)}</span>Recordarme</label><a class="link" href="#/recuperar">¿Olvidaste tu contraseña?</a></div>
    <button class="btn primary block lg" type="submit">Iniciar sesión</button>
  </form>
  <div class="divider"><span>o</span></div>
  <button class="btn gray block lg" data-act="demo-login">Entrar con la cuenta demo</button>
  <p class="foot">¿No tienes cuenta? <a class="link" href="#/registro">Crear cuenta</a></p>`);
forms.login = async () => {
  const f = ui.form, er = {}, email = (f.email || '').trim().toLowerCase();
  if (!email) er.email = 'Ingresa tu correo electrónico'; else if (!EMAIL.test(email)) er.email = 'Ingresa un correo válido';
  if (!f.password) er.password = 'Ingresa tu contraseña';
  if (Object.keys(er).length) return fail(er);
  const u = db.users.find(x => x.email === email);
  if (!u || !(await checkPass(u, f.password))) return fail({ _form: 'Correo o contraseña incorrectos. Inténtalo de nuevo.', email: ' ', password: ' ' });
  upgradePass(u, f.password);
  startSession(u.id, f.remember !== false); ui.form = {};
  toast(`¡Hola, ${first(u.name)}!`); nav('#/inicio');
};
acts['demo-login'] = () => { startSession('u_demo', true); ui.form = {}; toast('Sesión iniciada con la cuenta demo'); nav('#/inicio'); };

/* ---- datos académicos (todos obligatorios) ---- */
const UNIS_RAW = [
  'Universidad Peruana Los Andes (UPLA)',
  /* Universidades públicas */
  'Universidad Nacional Mayor de San Marcos (UNMSM)', 'Universidad Nacional de Ingeniería (UNI)', 'Universidad Nacional Agraria La Molina (UNALM)', 'Universidad Nacional Federico Villarreal (UNFV)',
  'Universidad Nacional del Callao (UNAC)', 'Universidad Nacional de Educación Enrique Guzmán y Valle (La Cantuta)', 'Universidad Nacional José Faustino Sánchez Carrión (UNJFSC)',
  'Universidad Nacional Tecnológica de Lima Sur (UNTELS)', 'Universidad Nacional de Barranca (UNAB)', 'Universidad Nacional de Cañete (UNDC)',
  'Universidad Nacional del Centro del Perú (UNCP)', 'Universidad Nacional Hermilio Valdizán (UNHEVAL)', 'Universidad Nacional Daniel Alomía Robles (UNDAR)', 'Universidad Nacional Autónoma Altoandina de Tarma (UNAAT)',
  'Universidad Nacional San Luis Gonzaga (UNICA)', 'Universidad Nacional de San Cristóbal de Huamanga (UNSCH)', 'Universidad Nacional de Huancavelica (UNH)', 'Universidad Nacional José María Arguedas (UNAJMA)', 'Universidad Nacional Micaela Bastidas de Apurímac (UNAMBA)',
  'Universidad Nacional de San Antonio Abad del Cusco (UNSAAC)', 'Universidad Nacional Intercultural de Quillabamba (UNIQ)', 'Universidad Nacional Amazónica de Madre de Dios (UNAMAD)',
  'Universidad Nacional de San Agustín de Arequipa (UNSA)', 'Universidad Nacional de Moquegua (UNAM)', 'Universidad Nacional Jorge Basadre Grohmann (UNJBG)',
  'Universidad Nacional del Altiplano (UNA Puno)', 'Universidad Nacional de Juliaca (UNAJ)',
  'Universidad Nacional de Trujillo (UNT)', 'Universidad Nacional del Santa (UNS)', 'Universidad Nacional Pedro Ruiz Gallo (UNPRG)', 'Universidad Nacional de Piura (UNP)', 'Universidad Nacional de Tumbes (UNTUMBES)', 'Universidad Nacional de Frontera (UNF)',
  'Universidad Nacional de Cajamarca (UNC)', 'Universidad Nacional de Jaén (UNJ)', 'Universidad Nacional Autónoma de Chota (UNACH)',
  'Universidad Nacional Toribio Rodríguez de Mendoza de Amazonas (UNTRM)', 'Universidad Nacional de San Martín (UNSM)', 'Universidad Nacional de la Amazonía Peruana (UNAP)', 'Universidad Nacional de Ucayali (UNU)',
  'Universidad Nacional Santiago Antúnez de Mayolo (UNASAM)',
  /* Universidades privadas */
  'Pontificia Universidad Católica del Perú (PUCP)', 'Universidad Peruana Cayetano Heredia (UPCH)', 'Universidad del Pacífico (UP)', 'Universidad de Lima (ULima)', 'Universidad de San Martín de Porres (USMP)',
  'Universidad Peruana de Ciencias Aplicadas (UPC)', 'Universidad ESAN', 'Universidad San Ignacio de Loyola (USIL)', 'Universidad Tecnológica del Perú (UTP)', 'Universidad Continental (UC)',
  'Universidad Andina del Cusco (UAC)', 'Universidad Tecnológica de los Andes (UTEA)', 'Universidad César Vallejo (UCV)', 'Universidad Privada del Norte (UPN)', 'Universidad Privada Antenor Orrego (UPAO)',
  'Universidad Católica de Santa María (UCSM)', 'Universidad Católica San Pablo (UCSP)', 'Universidad Católica Santo Toribio de Mogrovejo (USAT)', 'Universidad Católica Sedes Sapientiae (UCSS)', 'Universidad Católica de Trujillo Benedicto XVI (UCT)',
  'Universidad Católica Los Ángeles de Chimbote (ULADECH)', 'Universidad Ricardo Palma (URP)', 'Universidad Femenina del Sagrado Corazón (UNIFE)', 'Universidad Científica del Sur (UCSUR)', 'Universidad Peruana Unión (UPeU)',
  'Universidad Autónoma del Perú', 'Universidad Privada San Juan Bautista (UPSJB)', 'Universidad Norbert Wiener (UPNW)', 'Universidad Alas Peruanas (UAP)', 'Universidad Inca Garcilaso de la Vega (UIGV)',
  'Universidad Privada de Tacna (UPT)', 'Universidad Señor de Sipán (USS)', 'Universidad de Huánuco (UDH)', 'Universidad de Piura (UDEP)', 'Universidad de Ciencias y Humanidades (UCH)',
  'Universidad de Ciencias y Artes de América Latina (UCAL)', 'Universidad Peruana de Ciencias e Informática (UPCI)', 'Universidad Peruana de las Américas', 'Universidad Privada Telesup', 'Universidad Marcelino Champagnat',
  'Universidad Le Cordon Bleu', 'Universidad Peruana Austral del Cusco', 'Universidad Privada de Pucallpa'
];
const UNIS = [UNIS_RAW[0]].concat(UNIS_RAW.slice(1).sort((a, b) => a.localeCompare(b, 'es')));
const CAREERS = ['Administración', 'Arquitectura', 'Contabilidad', 'Derecho', 'Economía', 'Educación', 'Enfermería', 'Psicología', 'Medicina Humana', 'Ingeniería Civil', 'Ingeniería de Sistemas', 'Ingeniería de Software', 'Ingeniería Industrial', 'Ingeniería Mecánica', 'Ingeniería Electrónica', 'Ingeniería Ambiental', 'Comunicación', 'Marketing', 'Turismo', 'Odontología', 'Veterinaria', 'Agronomía', 'Biología', 'Química', 'Matemática', 'Física'];
const CYCLES = [['', 'Elige tu ciclo'], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), `${i + 1}.º ciclo`]), ['egr', 'Egresado/a']];
const cycleName = c => (CYCLES.find(x => x[0] === String(c)) || [0, ''])[1];
const NAME_RE = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'’.-]{2,}(\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'’.-]{1,})+$/;
const SMALL = ['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'di', 'van', 'von'];
const cleanName = n => (n || '').trim().replace(/\s+/g, ' ').split(' ').map((w, i) => (i && SMALL.includes(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
const cleanText = s => (s || '').trim().replace(/\s+/g, ' ');
/** Valida nombre, universidad, carrera y ciclo. Devuelve { campo: mensaje }. */
function profileErrors(f) {
  const er = {}, n = cleanName(f.name);
  if (!n) er.name = 'Ingresa tu nombre completo'; else if (!NAME_RE.test(n)) er.name = 'Escribe tu nombre y apellidos, solo con letras (ej. Jornela Leiva Quispe)';
  const uni = cleanText(f.uni), car = cleanText(f.career);
  if (!uni) er.uni = 'Ingresa el nombre de tu universidad'; else if (uni.length < 3) er.uni = 'El nombre de la universidad es muy corto';
  if (!car) er.career = 'Ingresa tu carrera'; else if (car.length < 3) er.career = 'El nombre de la carrera es muy corto';
  if (!f.cycle) er.cycle = 'Elige tu ciclo';
  return er;
}
const isComplete = u => !!u && !Object.keys(profileErrors(u)).length;
const dataLists = () => `<datalist id="dl-uni">${UNIS.map(x => `<option value="${esc(x)}">`).join('')}</datalist><datalist id="dl-car">${CAREERS.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
const academicFields = () => `${field({ id: 'uni', label: 'Universidad', icon: 'cap', ph: 'Escribe o elige tu universidad (ej. UPLA)', auto: 'organization', list: 'dl-uni', max: 120 })}
    ${field({ id: 'career', label: 'Carrera', icon: 'book', ph: 'Ej. Ingeniería de Sistemas', auto: 'off', list: 'dl-car', max: 80 })}
    ${field({ id: 'cycle', label: 'Ciclo o semestre', icon: 'calendar', opts: CYCLES })}${dataLists()}`;

views.registro = () => ui.reg ? authShell(`<div class="done"><div class="check-big"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l8 8 15-17"/></svg></div><h1>¡Cuenta creada!</h1><p class="sub">Te damos la bienvenida a EduSync, ${esc(first(ui.reg))}. Tu cuenta quedó guardada: la próxima vez entra con tu correo y contraseña.</p><a class="btn primary block lg" href="#/inicio" data-act="reg-done">Comenzar</a></div>`)
  : authShell(`<a class="back" href="#/login">${ic('chevL', 18)}<span>Iniciar sesión</span></a><h1>Crear cuenta</h1><p class="sub">Completa tus datos. <b>Todos los campos son obligatorios.</b></p>
  <form data-submit="register" novalidate>
    ${field({ id: 'name', label: 'Nombre y apellidos', icon: 'user', ph: 'Ej. Jornela Leiva Quispe', auto: 'name', focus: true, max: 80 })}
    ${academicFields()}
    ${field({ id: 'email', label: 'Correo electrónico', type: 'email', icon: 'mail', ph: 'tucorreo@ejemplo.com', auto: 'email' })}
    <div class="field ${ui.errors.password !== undefined ? 'has-error' : ''}"><label for="f-password">Contraseña</label>
      <div class="control"><span class="ico">${ic('lock', 18)}</span><input id="f-password" data-f="password" data-live="strength" type="password" autocomplete="new-password" placeholder="Mínimo 8 caracteres" value="${esc(ui.form.password || '')}"><button type="button" class="eye" data-act="toggle-pass" aria-label="Mostrar u ocultar contraseña">${ic('eye', 18)}</button></div>
      ${strengthHTML(ui.form.password || '')}
      ${ui.errors.password && ui.errors.password.trim() ? `<p class="err" role="alert">${esc(ui.errors.password)}</p>` : '<p class="hint">Usa 8 o más caracteres, una mayúscula y un número.</p>'}</div>
    ${field({ id: 'confirm', label: 'Confirmar contraseña', type: 'password', icon: 'lock', ph: 'Repite tu contraseña', toggle: true, auto: 'new-password' })}
    <div class="field check-wrap ${ui.errors.terms ? 'has-error' : ''}"><label class="check"><input type="checkbox" data-f="terms" ${ui.form.terms ? 'checked' : ''}><span class="box">${ic('check', 14)}</span><span>Acepto los términos de uso y la política de privacidad</span></label>${ui.errors.terms ? `<p class="err" role="alert">${ui.errors.terms}</p>` : ''}</div>
    <button class="btn primary block lg" type="submit">Crear cuenta</button>
  </form>
  <p class="foot">¿Ya tienes cuenta? <a class="link" href="#/login">Iniciar sesión</a></p>`);
live.strength = t => { const el = $('#strength'); if (el) el.outerHTML = strengthHTML(t.value); };
forms.register = async () => {
  const f = ui.form, er = profileErrors(f), email = (f.email || '').trim().toLowerCase(), p = f.password || '';
  if (!email) er.email = 'Ingresa tu correo electrónico'; else if (!EMAIL.test(email)) er.email = 'Ingresa un correo válido'; else if (db.users.some(u => u.email === email)) er.email = 'Ya existe una cuenta con este correo';
  if (!p) er.password = 'Crea una contraseña'; else if (!passOK(p)) er.password = 'Mínimo 8 caracteres, una mayúscula y un número';
  if (!f.confirm) er.confirm = 'Confirma tu contraseña'; else if (f.confirm !== p) er.confirm = 'Las contraseñas no coinciden';
  if (!f.terms) er.terms = 'Debes aceptar los términos para continuar';
  if (Object.keys(er).length) return fail(er);
  const u = { id: 'u_' + uid(), name: cleanName(f.name), email, pass: await hashPass(p), uni: cleanText(f.uni), career: cleanText(f.career), cycle: f.cycle, created: Date.now() };
  if (db.users.some(x => x.email === email)) return fail({ email: 'Ya existe una cuenta con este correo' });
  db.users.push(u); db.data[u.id] = emptyData(u.name); dirty = true; flush();
  startSession(u.id, true); ui.reg = u.name; ui.form = {}; ui.errors = {}; refreshView();
};
acts['reg-done'] = () => { ui.reg = null; };

/* Cuentas antiguas sin universidad/carrera/ciclo: se piden una sola vez, antes de entrar a la app. */
views.completar = () => { const u = me(); ui.form = Object.assign({ name: u.name, uni: u.uni || '', career: u.career || '', cycle: u.cycle || '' }, ui.form);
  return authShell(`<h1>Completa tu perfil</h1><p class="sub">Para continuar necesitamos tus datos académicos. <b>Todos son obligatorios.</b></p>
  <form data-submit="complete" novalidate>
    ${field({ id: 'name', label: 'Nombre y apellidos', icon: 'user', ph: 'Ej. Jornela Leiva Quispe', auto: 'name', max: 80 })}
    ${academicFields()}
    <button class="btn primary block lg" type="submit">Guardar y continuar</button>
  </form><p class="foot"><button type="button" class="link" data-act="logout-now">Cerrar sesión</button></p>`); };
forms.complete = () => {
  const f = ui.form, er = profileErrors(f); if (Object.keys(er).length) return fail(er);
  const u = me(); u.name = cleanName(f.name); u.uni = cleanText(f.uni); u.career = cleanText(f.career); u.cycle = f.cycle;
  save(); flush(); ui.form = {}; ui.errors = {}; toast('Perfil completado'); nav('#/inicio');
};
acts['logout-now'] = () => { endSession(); ui.mode = ''; ui.form = {}; nav('#/login'); };

views.recuperar = () => authShell(`<a class="back" href="#/login">${ic('chevL', 18)}<span>Iniciar sesión</span></a><h1>¿Olvidaste tu contraseña?</h1><p class="sub">Ingresa el correo de tu cuenta y te enviaremos un código de verificación de 6 dígitos.</p>
  <form data-submit="forgot" novalidate>${field({ id: 'email', label: 'Correo electrónico', type: 'email', icon: 'mail', ph: 'tucorreo@ejemplo.com', auto: 'email', focus: true })}
  <button class="btn primary block lg" type="submit">Enviar código</button></form>`);
function sendCode(email) {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  ui.reset = { email, code, ok: false, sent: Date.now() };
  toast(`Modo demostración · tu código es ${code}`, 'info');
}
forms.forgot = () => {
  const email = (ui.form.email || '').trim().toLowerCase(), er = {};
  if (!email) er.email = 'Ingresa tu correo electrónico'; else if (!EMAIL.test(email)) er.email = 'Ingresa un correo válido'; else if (!db.users.some(u => u.email === email)) er.email = 'No encontramos una cuenta con ese correo';
  if (Object.keys(er).length) return fail(er);
  sendCode(email); ui.form = {}; nav('#/verificar');
};
views.verificar = () => {
  if (!ui.reset) { setTimeout(() => nav('#/recuperar', true), 0); return ''; }
  const bad = ui.errors.code;
  return authShell(`<a class="back" href="#/recuperar">${ic('chevL', 18)}<span>Atrás</span></a><h1>Ingresa el código</h1><p class="sub">Enviamos un código de 6 dígitos a <b>${esc(ui.reset.email)}</b></p>
  <form data-submit="verify" novalidate>
    <div class="codes ${bad ? 'bad' : ''}" id="codes">${[0, 1, 2, 3, 4, 5].map(i => `<input inputmode="numeric" maxlength="1" data-code="${i}" aria-label="Dígito ${i + 1}" autocomplete="one-time-code">`).join('')}</div>
    ${bad ? `<p class="err" role="alert">${esc(bad)}</p>` : ''}
    <div class="alert info">${ic('info', 18)}<span>Modo demostración: no hay servidor de correo, por eso el código aparece en la notificación (<b>${ui.reset.code}</b>).</span></div>
    <button class="btn primary block lg" type="submit">Verificar código</button></form>
  <p class="foot" id="resend">Reenviar código en <b>0:30</b></p>`);
};
after.verificar = () => {
  if (!ui.reset) return;
  const b = $('[data-code]'); if (b) b.focus();
  const tick = () => {
    const left = Math.max(0, 30 - Math.floor((Date.now() - ui.reset.sent) / 1000)), r = $('#resend'); if (!r) return;
    r.innerHTML = left ? `Reenviar código en <b>0:${pad(left)}</b>` : `¿No te llegó? <button type="button" class="link" data-act="resend-code">Reenviar código</button>`;
  };
  tick(); ui.interval = setInterval(tick, 1000);
};
acts['resend-code'] = () => { sendCode(ui.reset.email); ui.errors = {}; refreshView(); };
forms.verify = () => {
  const v = $$('[data-code]').map(i => i.value).join('');
  if (v.length < 6) return fail({ code: 'Ingresa los 6 dígitos del código' });
  if (v !== ui.reset.code) { ui.errors = { code: 'El código es incorrecto. Revísalo e inténtalo otra vez.' }; refreshView(); const f = $('[data-code]'); if (f) f.focus(); return; }
  ui.reset.ok = true; ui.errors = {}; nav('#/nueva-clave');
};
views['nueva-clave'] = () => {
  if (ui.resetDone) return authShell(`<div class="done"><div class="check-big"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l8 8 15-17"/></svg></div><h1>¡Contraseña actualizada!</h1><p class="sub">Ya puedes iniciar sesión con tu nueva contraseña.</p><a class="btn primary block lg" href="#/login" data-act="reset-done">Ir a iniciar sesión</a></div>`);
  if (!ui.reset || !ui.reset.ok) { setTimeout(() => nav('#/recuperar', true), 0); return ''; }
  return authShell(`<h1>Crea una nueva contraseña</h1><p class="sub">Elige una contraseña segura que no hayas usado antes.</p>
  <form data-submit="reset" novalidate>
    <div class="field ${ui.errors.password !== undefined ? 'has-error' : ''}"><label for="f-password">Nueva contraseña</label>
      <div class="control"><span class="ico">${ic('lock', 18)}</span><input id="f-password" data-f="password" data-live="strength" type="password" autocomplete="new-password" placeholder="Mínimo 8 caracteres" value="${esc(ui.form.password || '')}" autofocus><button type="button" class="eye" data-act="toggle-pass" aria-label="Mostrar u ocultar contraseña">${ic('eye', 18)}</button></div>
      ${strengthHTML(ui.form.password || '')}
      ${ui.errors.password && ui.errors.password.trim() ? `<p class="err" role="alert">${esc(ui.errors.password)}</p>` : '<p class="hint">Usa 8 o más caracteres, una mayúscula y un número.</p>'}</div>
    ${field({ id: 'confirm', label: 'Confirmar contraseña', type: 'password', icon: 'lock', ph: 'Repite la contraseña', toggle: true, auto: 'new-password' })}
    <button class="btn primary block lg" type="submit">Guardar contraseña</button></form>`);
};
forms.reset = async () => {
  const p = ui.form.password || '', er = {};
  if (!p) er.password = 'Crea una contraseña'; else if (!passOK(p)) er.password = 'Mínimo 8 caracteres, una mayúscula y un número';
  if (!ui.form.confirm) er.confirm = 'Confirma tu contraseña'; else if (ui.form.confirm !== p) er.confirm = 'Las contraseñas no coinciden';
  if (Object.keys(er).length) return fail(er);
  const u = db.users.find(x => x.email === ui.reset.email); if (u) u.pass = await hashPass(p);
  dirty = true; flush(); ui.reset = null; ui.resetDone = true; ui.form = {}; ui.errors = {}; refreshView();
};
acts['reset-done'] = () => { ui.resetDone = false; };

/* ==========================================================
   INICIO
   ========================================================== */
function allItems() {
  const d = D(), out = [];
  d.tasks.forEach(t => out.push({ type: 'task', id: t.id, title: t.title, date: t.due, time: t.time, sub: course(t.courseId).name, done: t.done, href: `#/tareas/${t.id}` }));
  d.groups.forEach(g => out.push({ type: 'group', id: g.id, title: g.title, date: g.due, time: '', sub: `${plural(g.members.length, 'integrante', 'integrantes')} · ${course(g.courseId).name}`, done: g.delivered, href: `#/grupos/${g.id}` }));
  d.exams.forEach(e => out.push({ type: 'exam', id: e.id, title: `Examen · ${course(e.courseId).name}`, date: e.date, time: e.time, sub: e.topic || 'Examen', done: dt(e.date, e.time) < new Date(), href: `#/examenes/${e.id}` }));
  return out;
}
const TYPE_IC = { task: ['tasks', 't-task'], group: ['users', 't-group'], exam: ['exam', 't-exam'] };
const itemRow = (it, showDate) => `<div class="row ${it.done ? 'done' : ''}"><span class="ti-ic ${TYPE_IC[it.type][1]}">${ic(TYPE_IC[it.type][0], 19)}</span>
  <div class="grow"><a class="stretch title" href="${it.href}">${esc(it.title)}</a><p class="sub">${esc(it.sub)}</p></div><span class="time">${showDate ? fmtDate(it.date) : (it.time || '')}</span>${ic('chevR', 16)}</div>`;
views.inicio = () => {
  const u = me(), d = D(), t = todayISO();
  const hr = new Date().getHours(), greet = hr < 12 ? 'Buenos días' : hr < 19 ? 'Buenas tardes' : 'Buenas noches';
  const pending = d.tasks.filter(x => !x.done), today = pending.filter(x => x.due === t).length, late = pending.filter(isLate).length;
  const activeG = d.groups.filter(g => !g.delivered);
  const nextEx = d.exams.filter(e => dt(e.date, e.time) > new Date()).sort(byDT)[0], ncd = nextEx ? countdown(nextEx) : null;
  const base = parse(t); base.setDate(base.getDate() - ((base.getDay() + 6) % 7) + 7 * ui.weekOff);
  const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(base); x.setDate(base.getDate() + i); return iso(x); });
  const items = allItems();
  const dayItems = items.filter(i => i.date === ui.day).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const upcoming = items.filter(i => !i.done && i.date >= t && i.date !== ui.day).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')).slice(0, 5);
  const mid = parse(days[3]);
  return `${pageHead(`${greet}, ${esc(first(u.name))}`, up1(fmtLong(t)))}
  <section class="tiles" aria-label="Resumen">
    <a class="tile mint" href="#/tareas"><span class="n">${pending.length}</span><span class="l">Tareas pendientes</span><small>${today ? plural(today, 'vence hoy', 'vencen hoy') : late ? plural(late, 'vencida', 'vencidas') : 'Todo al día'}</small></a>
    <a class="tile" href="#/grupos"><span class="n">${activeG.length}</span><span class="l">Trabajos grupales</span><small>${activeG.length ? 'Próximo: ' + rel(activeG.slice().sort((a, b) => a.due.localeCompare(b.due))[0].due).toLowerCase() : 'Sin pendientes'}</small></a>
    <a class="tile dark" href="#/examenes"><span class="n">${ncd ? ncd.big : '—'}<em>${ncd ? ncd.unit : ''}</em></span><span class="l">Próximo examen</span><small>${nextEx ? esc(course(nextEx.courseId).name) : 'Sin exámenes'}</small></a>
    <a class="tile" href="#/notificaciones"><span class="n">${unread()}</span><span class="l">Notificaciones nuevas</span><small>${D().settings.push ? 'Recordatorios activos' : 'Recordatorios apagados'}</small></a>
  </section>
  <div class="cols"><div>
    <section class="card pad"><div class="sec-h"><h2>${ui.weekOff || ui.day !== t ? `${up1(MESES[mid.getMonth()])} ${mid.getFullYear()}` : 'Esta semana'}</h2><div class="row-gap">${ui.weekOff || ui.day !== t ? '<button class="link" data-act="today">Hoy</button>' : ''}<button class="icon-btn sm" data-act="week" data-d="-1" aria-label="Semana anterior">${ic('chevL', 16)}</button><button class="icon-btn sm" data-act="week" data-d="1" aria-label="Semana siguiente">${ic('chevR', 16)}</button></div></div>
      <div class="week">${days.map(s => { const dd = parse(s); return `<button class="day ${s === ui.day ? 'sel' : ''} ${s === t ? 'today' : ''} ${items.some(i => i.date === s) ? 'has' : ''}" data-act="day" data-date="${s}" aria-label="${fmtLong(s)}" aria-pressed="${s === ui.day}"><small>${DIA3[dd.getDay()]}</small><b>${dd.getDate()}</b><i></i></button>`; }).join('')}</div>
      <h3 class="mini-h">${ui.day === t ? 'Agenda de hoy' : 'Agenda · ' + fmtDate(ui.day)}</h3>
      ${dayItems.length ? `<div class="list inner">${dayItems.map(i => itemRow(i)).join('')}</div>` : empty('calendar', 'Día libre', 'No tienes tareas, entregas ni exámenes en esta fecha.', `<button class="btn gray" data-act="new-menu">${ic('plus', 16)} Agregar algo</button>`)}
    </section>
    ${upcoming.length ? `<section class="card pad"><div class="sec-h"><h2>Lo que viene</h2></div><div class="list inner">${upcoming.map(i => itemRow(i, true)).join('')}</div></section>` : ''}
  </div><aside>
    ${nextEx ? `<a class="card pad exam-mini" href="#/examenes/${nextEx.id}"><small class="eyebrow">Próximo examen</small><h3>${esc(course(nextEx.courseId).name)}</h3><div class="big-cd"><b>${ncd.big}</b><span>${ncd.unit}</span></div><p>${fmtDate(nextEx.date)} · ${nextEx.time}${nextEx.place ? ' · ' + esc(nextEx.place) : ''}</p><div class="progress"><i style="width:${sProg(nextEx)}%"></i></div><small class="muted">Plan de estudio ${sProg(nextEx)}%</small></a>` : ''}
    <section class="card pad"><div class="sec-h"><h2>Trabajos en curso</h2><a class="link" href="#/grupos">Ver todo</a></div>${activeG.length ? activeG.slice(0, 3).map(g => `<a class="gmini" href="#/grupos/${g.id}"><div class="grow"><b>${esc(g.title)}</b><small>${rel(g.due)} · ${g.tasks.filter(x => x.done).length}/${g.tasks.length} tareas</small><div class="progress"><i style="width:${gProg(g)}%"></i></div></div><span class="pct">${gProg(g)}%</span></a>`).join('') : '<p class="muted pad-s">No tienes trabajos activos.</p>'}</section>
    <section class="card pad"><div class="sec-h"><h2>Recientes</h2><a class="link" href="#/notificaciones">Ver todo</a></div>${d.notifs.slice(0, 3).map(n => `<div class="nmini ${n.read ? '' : 'unread'}"><b>${esc(n.title)}</b><span>${esc(n.text)}</span><small>${ago(n.ts)}</small></div>`).join('') || '<p class="muted pad-s">Sin notificaciones.</p>'}</section>
  </aside></div>`;
};
acts.week = el => { ui.weekOff += +el.dataset.d; refreshView(); };
acts.day = el => { ui.day = el.dataset.date; refreshView(); };
acts.today = () => { ui.weekOff = 0; ui.day = todayISO(); refreshView(); };
acts['new-menu'] = () => dlgSet(sheetHTML('¿Qué quieres agregar?', `<div class="menu-list">
  <button type="button" class="mrow" data-act="new-task"><span class="ti-ic t-task">${ic('tasks', 20)}</span><span class="grow"><b>Nueva tarea</b><small>Con fecha, prioridad y recordatorio</small></span>${ic('chevR', 16)}</button>
  <button type="button" class="mrow" data-act="new-group"><span class="ti-ic t-group">${ic('users', 20)}</span><span class="grow"><b>Nuevo trabajo grupal</b><small>Integrantes y tareas del equipo</small></span>${ic('chevR', 16)}</button>
  <button type="button" class="mrow" data-act="new-exam"><span class="ti-ic t-exam">${ic('exam', 20)}</span><span class="grow"><b>Nuevo examen</b><small>Cuenta regresiva y plan de estudio</small></span>${ic('chevR', 16)}</button></div>`), 'small');

/* ==========================================================
   CALENDARIO
   ========================================================== */
views.calendario = () => {
  const { y, m } = ui.calMonth, t = todayISO(), items = allItems();
  const off = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  let cells = '';
  for (let i = 0; i < off; i++) cells += '<div class="bc-cell empty" aria-hidden="true"></div>';
  for (let d = 1; d <= n; d++) {
    const s = `${y}-${pad(m + 1)}-${pad(d)}`, its = items.filter(i => i.date === s);
    cells += `<button type="button" class="bc-cell ${s === t ? 'today' : ''} ${s === ui.day ? 'sel' : ''}" data-act="bigcal-day" data-date="${s}" aria-label="${fmtLong(s)}${its.length ? ', ' + plural(its.length, 'evento', 'eventos') : ''}" aria-pressed="${s === ui.day}"><span class="dn">${d}</span>
      <span class="chs">${its.slice(0, 3).map(i => `<i class="ch ${TYPE_IC[i.type][1]} ${i.done ? 'dn2' : ''}">${esc(i.type === 'exam' ? 'Examen' : i.title)}</i>`).join('')}${its.length > 3 ? `<i class="more">+${its.length - 3}</i>` : ''}</span>
      <span class="dots">${its.slice(0, 4).map(i => `<u class="${TYPE_IC[i.type][1]}"></u>`).join('')}</span></button>`;
  }
  const sel = items.filter(i => i.date === ui.day).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  return `${pageHead('Calendario', 'Todas tus entregas y exámenes en un vistazo')}
  <div class="cols cols-cal"><section class="card pad"><div class="sec-h"><h2>${up1(MESES[m])} ${y}</h2><div class="row-gap"><button class="btn gray sm" data-act="bigcal-today">Hoy</button><button class="icon-btn sm" data-act="bigcal-nav" data-d="-1" aria-label="Mes anterior">${ic('chevL', 16)}</button><button class="icon-btn sm" data-act="bigcal-nav" data-d="1" aria-label="Mes siguiente">${ic('chevR', 16)}</button></div></div>
    <div class="bc"><div class="bc-w">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(w => `<span>${w}</span>`).join('')}</div><div class="bc-g">${cells}</div></div>
    <div class="legend"><span><u class="t-task"></u>Tareas</span><span><u class="t-group"></u>Trabajos</span><span><u class="t-exam"></u>Exámenes</span></div></section>
  <aside><section class="card pad"><div class="sec-h"><h2>${up1(fmtLong(ui.day))}</h2></div>${sel.length ? `<div class="list inner">${sel.map(i => itemRow(i)).join('')}</div>` : empty('calendar', 'Día libre', 'No hay nada programado para esta fecha.')}</section></aside></div>`;
};
acts['bigcal-nav'] = el => { const c = ui.calMonth; c.m += +el.dataset.d; if (c.m < 0) { c.m = 11; c.y--; } if (c.m > 11) { c.m = 0; c.y++; } refreshView(); };
acts['bigcal-today'] = () => { const d = new Date(); ui.calMonth = { y: d.getFullYear(), m: d.getMonth() }; ui.day = todayISO(); refreshView(); };
acts['bigcal-day'] = el => { ui.day = el.dataset.date; refreshView(); };

/* ==========================================================
   TAREAS
   ========================================================== */
function taskRow(t) {
  const late = isLate(t);
  return `<div class="row task ${t.done ? 'done' : ''}"><button type="button" class="chk ${t.done ? 'on' : ''}" data-act="task-toggle" data-id="${t.id}" role="checkbox" aria-checked="${t.done}" aria-label="${t.done ? 'Marcar como pendiente' : 'Marcar como completada'}: ${esc(t.title)}">${ic('check', 15)}</button>
    <div class="grow"><a class="stretch title" href="#/tareas/${t.id}">${esc(t.title)}</a><div class="meta">${tagHTML(t.courseId)}<span class="when ${late ? 'late' : ''}">${ic('clock', 13)} ${rel(t.due)}${t.time ? ' · ' + t.time : ''}</span>${t.remind !== 'none' && !t.done ? `<span class="when" title="${REMIND[t.remind]}">${ic('bell', 13)}</span>` : ''}</div></div>
    <span class="prio p-${t.prio}">${PRIO[t.prio]}</span></div>`;
}
function taskListHTML() {
  const d = D(), t = todayISO(), q = ui.q.trim().toLowerCase();
  const list = d.tasks.filter(x => {
    if (ui.taskFilter === 'pending' && x.done) return false;
    if (ui.taskFilter === 'today' && (x.done || x.due !== t)) return false;
    if (ui.taskFilter === 'done' && !x.done) return false;
    if (ui.taskCourse && x.courseId !== ui.taskCourse) return false;
    if (q && !(x.title.toLowerCase().includes(q) || course(x.courseId).name.toLowerCase().includes(q))) return false;
    return true;
  });
  if (!list.length) return q || ui.taskFilter !== 'all' || ui.taskCourse
    ? empty('search', 'Sin resultados', 'No encontramos tareas con ese filtro.')
    : empty('tasks', 'Aún no tienes tareas', 'Crea tu primera tarea y recibe recordatorios antes de la fecha de entrega.', `<button class="btn primary" data-act="new-task">${ic('plus', 16)} Crear tarea</button>`);
  const groups = [['Vencidas', x => !x.done && isLate(x)], ['Hoy', x => !x.done && !isLate(x) && x.due === t], ['Próximas', x => !x.done && !isLate(x) && x.due > t], ['Completadas', x => x.done]];
  return groups.map(([name, f]) => {
    const rows = list.filter(f).sort((a, b) => name === 'Completadas' ? byDT(b, a) : byDT(a, b));
    return rows.length ? `<section class="grp"><h2 class="grp-h ${name === 'Vencidas' ? 'late' : ''}">${name} <span>${rows.length}</span></h2><div class="list">${rows.map(taskRow).join('')}</div></section>` : '';
  }).join('');
}
views.tareas = () => ui.route.id ? taskDetail(ui.route.id) : taskPage();
function taskPage() {
  const d = D(), done = d.tasks.filter(x => x.done).length, total = d.tasks.length;
  return `${pageHead('Tareas', `${plural(total - done, 'pendiente', 'pendientes')} · ${done} de ${total} completadas`, `<button class="btn primary" data-act="new-task">${ic('plus', 18)} Nueva tarea</button>`)}
  <div class="card pad summary-bar"><div class="progress"><i style="width:${total ? done / total * 100 : 0}%"></i></div><span>${total ? Math.round(done / total * 100) : 0}%</span></div>
  <div class="toolbar">${seg([['all', 'Todas'], ['pending', 'Pendientes'], ['today', 'Hoy'], ['done', 'Hechas']], ui.taskFilter, 'task-filter')}
    <div class="tb-r"><div class="search">${ic('search', 17)}<input type="search" placeholder="Buscar tarea" value="${esc(ui.q)}" data-live="tasksearch" autocomplete="off" aria-label="Buscar tarea"></div>
    <div class="control noico sel-s"><select data-live="taskcourse" aria-label="Filtrar por curso"><option value="">Todos los cursos</option>${d.courses.map(c => `<option value="${c.id}" ${ui.taskCourse === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div></div></div>
  <div id="list">${taskListHTML()}</div>`;
}
let sT = 0;
live.tasksearch = t => { clearTimeout(sT); sT = setTimeout(() => { ui.q = t.value; const l = $('#list'); if (l) l.innerHTML = taskListHTML(); }, 100); };
live.taskcourse = t => { ui.taskCourse = t.value; const l = $('#list'); if (l) l.innerHTML = taskListHTML(); };
acts['task-filter'] = el => { ui.taskFilter = el.dataset.v; refreshView(); };
acts['task-toggle'] = el => {
  const t = T(el.dataset.id); if (!t) return;
  t.done = !t.done; save(); toast(t.done ? 'Tarea completada' : 'Tarea marcada como pendiente'); refreshView();
};
acts['new-task'] = () => openTaskForm('');
function taskDetail(id) {
  const t = T(id); if (!t) return `${backLink('#/tareas', 'Tareas')}${empty('tasks', 'Tarea no encontrada', 'Es posible que haya sido eliminada.', '<a class="btn primary" href="#/tareas">Volver a tareas</a>')}`;
  const late = isLate(t), c = course(t.courseId);
  return `${backLink('#/tareas', 'Tareas')}
  <div class="detail"><div>
    <section class="card hero-card"><span class="status ${late ? 'late' : t.done ? 'ok' : ''}">${t.done ? '✓ Completada' : late ? 'Vencida' : 'Pendiente'}</span><h1>${esc(t.title)}</h1><div class="meta"><span class="tag" style="--c:${c.color}">${esc(c.name)}</span><span class="prio p-${t.prio}">Prioridad ${PRIO[t.prio].toLowerCase()}</span></div></section>
    ${t.desc ? `<section class="card pad"><h2 class="mini-h" style="margin-top:0">Descripción</h2><p class="prose">${esc(t.desc)}</p></section>` : ''}
  </div><aside>
    <section class="card ilist">${infoRow('calendar', 'Fecha de entrega', `${fmtLong(t.due)} <span class="muted">· ${rel(t.due)}</span>`)}${t.time ? infoRow('clock', 'Hora límite', t.time) : ''}${infoRow('bell', 'Recordatorio', REMIND[t.remind] || REMIND.none)}${infoRow('flag', 'Prioridad', PRIO[t.prio])}</section>
    <div class="actions-col"><button class="btn ${t.done ? 'gray' : 'primary'} block lg" data-act="task-toggle-d" data-id="${t.id}">${ic('check', 18)} ${t.done ? 'Reabrir tarea' : 'Marcar como completada'}</button>
      <div class="two"><button class="btn gray block" data-act="task-edit" data-id="${t.id}">${ic('edit', 17)} Editar</button>${t.remind !== 'none' ? `<button class="btn gray block" data-act="preview-reminder" data-type="task" data-id="${t.id}">${ic('bell', 17)} Probar aviso</button>` : '<span></span>'}</div>
      <button class="btn danger-o block" data-act="task-del" data-id="${t.id}">${ic('trash', 17)} Eliminar tarea</button></div>
  </aside></div>`;
}
acts['task-toggle-d'] = el => { const t = T(el.dataset.id); t.done = !t.done; save(); toast(t.done ? 'Tarea completada' : 'Tarea reabierta'); refreshView(); };
acts['task-edit'] = el => openTaskForm(el.dataset.id);
acts['task-del'] = el => confirmBox({ title: '¿Eliminar esta tarea?', text: 'Esta acción no se puede deshacer.', ok: 'Eliminar', danger: true, fn: () => { D().tasks = D().tasks.filter(x => x.id !== el.dataset.id); save(); toast('Tarea eliminada'); nav('#/tareas'); } });

/* ==========================================================
   FORMULARIOS EN DIÁLOGO
   ========================================================== */
const formViews = {};
function showForm() { dlgSet(formViews[ui.fk](), ui.fk === 'group' ? 'tall' : ''); }
function openForm(kind, id, data) { ui.fk = kind; ui.fid = id || ''; ui.form = data; ui.errors = {}; ui.cal = {}; showForm(); }
function doneStep(title, text, primary, secondary) {
  return `<div class="sheet-in done-step"><div class="check-big"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l8 8 15-17"/></svg></div><h2>${esc(title)}</h2><p>${esc(text)}</p>
  <div class="stack"><button class="btn primary block lg" data-act="dlg-go" data-href="${primary.href}" autofocus>${esc(primary.label)}</button>${secondary ? `<button class="btn gray block" data-act="${secondary.act}">${esc(secondary.label)}</button>` : ''}<button class="btn plain block" data-act="dlg-close">Cerrar</button></div></div>`;
}
function openTaskForm(id) {
  const t = id && T(id), c = D().courses[0];
  openForm('task', id, t ? { ...t } : { title: '', courseId: c ? c.id : '', desc: '', due: todayISO(), time: '09:00', prio: 'media', remind: '1h' });
}
formViews.task = () => {
  const edit = !!ui.fid, f = ui.form;
  if (f._done) return doneStep(f._done.title, f._done.text, { href: f._done.href, label: 'Ver tarea' }, { act: 'new-task', label: 'Crear otra tarea' });
  return sheetHTML(edit ? 'Editar tarea' : 'Nueva tarea', `
    ${field({ id: 'title', label: 'Título', icon: 'tasks', ph: 'Ej. Resolver práctica de álgebra', max: 90, focus: !edit })}
    ${courseField()}
    ${field({ id: 'desc', label: 'Descripción <span class="opt">(opcional)</span>', area: true, ph: 'Detalles, páginas, enlaces…' })}
    <label class="lbl">Fecha de entrega · <span class="acc">${fmtLong(f.due)}</span></label>${calendar('due', f.due, edit ? '' : todayISO())}
    ${ui.errors.due ? `<p class="err" style="margin:-6px 0 12px" role="alert">${esc(ui.errors.due)}</p>` : ''}
    <div class="two"><div class="field"><label for="f-time">Hora límite</label><div class="control"><span class="ico">${ic('clock', 18)}</span><input id="f-time" data-f="time" type="time" value="${esc(f.time || '')}"></div></div>
      ${field({ id: 'remind', label: 'Recordatorio', opts: Object.entries(REMIND), icon: 'bell' })}</div>
    <label class="lbl">Prioridad</label><div class="seg full">${['alta', 'media', 'baja'].map(k => `<button type="button" class="${f.prio === k ? 'on p-' + k : ''}" data-act="set" data-k="prio" data-v="${k}">${PRIO[k]}</button>`).join('')}</div>`,
    `<button type="button" class="btn gray" data-act="dlg-close">Cancelar</button><button type="submit" class="btn primary">${edit ? 'Guardar cambios' : 'Guardar tarea'}</button>`, 'task');
};
forms.task = () => {
  const f = ui.form, er = {}, id = ui.fid;
  if (!(f.title || '').trim()) er.title = 'Escribe un título para la tarea';
  if (!f.courseId) er.courseId = 'Selecciona un curso (o crea uno nuevo)';
  if (!f.due) er.due = 'Selecciona una fecha de entrega'; else if (!id && f.due < todayISO()) er.due = 'La fecha de entrega no puede estar en el pasado';
  if (Object.keys(er).length) return fail(er);
  const data = { title: f.title.trim(), courseId: f.courseId, desc: (f.desc || '').trim(), due: f.due, time: f.time || '', prio: f.prio, remind: f.time ? f.remind : 'none' };
  if (id) { Object.assign(T(id), data, { notified: false }); save(); closeDlg(); toast('Cambios guardados'); refreshView(); return; }
  const t = Object.assign({ id: uid(), done: false, notified: false }, data);
  D().tasks.push(t); addNotif('Tarea creada', t.title, 'task', t.id); save();
  ui.form = { _done: { title: '¡Tarea creada!', text: t.remind !== 'none' ? `Te avisaremos ${REMIND[t.remind].toLowerCase()} de la entrega.` : 'Tu tarea ya está en tu lista de pendientes.', href: `#/tareas/${t.id}` } };
  showForm(); refreshView();
};
acts.set = el => { ui.form[el.dataset.k] = el.dataset.v; refresh(); };
acts['cal-nav'] = el => { const c = ui.cal[el.dataset.key]; c.m += +el.dataset.d; if (c.m < 0) { c.m = 11; c.y--; } if (c.m > 11) { c.m = 0; c.y++; } refresh(); };
acts['cal-pick'] = el => { ui.form[el.dataset.key] = el.dataset.date; delete ui.errors[el.dataset.key]; refresh(); };

/* ---- Trabajos grupales ---- */
function groupCard(g) {
  const pr = gProg(g), left = diffDays(g.due, todayISO()), done = g.tasks.filter(t => t.done).length, mem = g.members.slice(0, 4);
  return `<article class="card gcard"><div class="row-between">${tagHTML(g.courseId)}${g.delivered ? '<span class="prio p-baja">Entregado</span>' : `<span class="prio ${left < 0 ? 'p-alta' : left <= 3 ? 'p-media' : 'p-baja'}">${left < 0 ? 'Vencido' : rel(g.due)}</span>`}</div>
    <h3><a class="stretch" href="#/grupos/${g.id}">${esc(g.title)}</a></h3>
    <div class="pr"><span>${done}/${g.tasks.length} tareas</span><span>${pr}%</span></div><div class="progress"><i style="width:${pr}%"></i></div>
    <div class="row-between foot-row"><div class="stackav">${mem.map(m => avatar(mName(m))).join('')}${g.members.length > 4 ? `<span class="avatar more">+${g.members.length - 4}</span>` : ''}</div><span class="when">${ic('calendar', 14)} ${fmtDate(g.due)}</span></div></article>`;
}
views.grupos = () => ui.route.id ? groupDetail(ui.route.id) : groupPage();
function groupPage() {
  const gs = D().groups, act = gs.filter(g => !g.delivered), dn = gs.filter(g => g.delivered);
  const list = (ui.groupFilter === 'active' ? act : dn).slice().sort((a, b) => a.due.localeCompare(b.due));
  return `${pageHead('Trabajos grupales', `${plural(act.length, 'activo', 'activos')} · ${plural(dn.length, 'entregado', 'entregados')}`, `<button class="btn primary" data-act="new-group">${ic('plus', 18)} Nuevo trabajo</button>`)}
  <div class="toolbar">${seg([['active', `Activos (${act.length})`], ['done', `Entregados (${dn.length})`]], ui.groupFilter, 'group-filter')}</div>
  ${list.length ? `<div class="grid">${list.map(groupCard).join('')}</div>` : empty('users', ui.groupFilter === 'active' ? 'Sin trabajos activos' : 'Aún no hay entregas', ui.groupFilter === 'active' ? 'Crea un grupo, invita a tus compañeros y reparte las tareas.' : 'Cuando marques un trabajo como entregado aparecerá aquí.', ui.groupFilter === 'active' ? `<button class="btn primary" data-act="new-group">${ic('plus', 16)} Crear trabajo grupal</button>` : '')}`;
}
acts['group-filter'] = el => { ui.groupFilter = el.dataset.v; refreshView(); };
acts['new-group'] = () => { const c = D().courses[0]; openForm('group', '', { step: 1, title: '', courseId: c ? c.id : '', desc: '', due: addDays(todayISO(), 7), members: [{ id: 'me' }], mInput: '', tasks: [], aTitle: '', aMember: 'me' }); };
formViews.group = () => {
  const f = ui.form, s = f.step, titles = ['Datos del trabajo', 'Fecha e integrantes', 'Tareas del equipo'];
  if (f._done) return doneStep(f._done.title, f._done.text, { href: f._done.href, label: 'Ver trabajo' });
  let body = '';
  if (s === 1) body = `${field({ id: 'title', label: 'Nombre del trabajo', icon: 'users', ph: 'Ej. Proyecto final de Programación', max: 90, focus: true, enter: 'g-next' })}${courseField()}${field({ id: 'desc', label: 'Descripción <span class="opt">(opcional)</span>', area: true, ph: 'Objetivo, requisitos, formato de entrega…' })}`;
  if (s === 2) body = `<label class="lbl">Fecha de entrega · <span class="acc">${fmtLong(f.due)}</span></label>${calendar('due', f.due, todayISO())}${ui.errors.due ? `<p class="err" role="alert" style="margin:-6px 0 12px">${esc(ui.errors.due)}</p>` : ''}
    <label class="lbl">Integrantes (${f.members.length})</label>
    <div class="list inner tight">${f.members.map(m => `<div class="member">${avatar(mName(m), 'lg')}<div class="grow"><b>${esc(mName(m))}${m.id === 'me' ? ' <span class="muted">(tú)</span>' : ''}</b><small>${m.email ? esc(m.email) : (m.id === 'me' ? 'Organizador' : 'Integrante')}</small></div>${m.id !== 'me' ? `<button type="button" class="x-btn" data-act="g-rm-member" data-id="${m.id}" aria-label="Quitar a ${esc(mName(m))}">${ic('x', 18)}</button>` : ''}</div>`).join('')}</div>
    <div class="addrow"><div class="control noico"><input data-f="mInput" data-enter="g-add-member" placeholder="Nombre o correo del compañero" value="${esc(f.mInput || '')}" autocomplete="off" aria-label="Nombre o correo del compañero"></div><button type="button" class="btn dark" data-act="g-add-member" aria-label="Agregar integrante">${ic('userPlus', 18)}</button></div>
    ${ui.errors.members ? `<p class="err" role="alert">${esc(ui.errors.members)}</p>` : ''}
    <div class="sug">${SUGGESTED.filter(n => !f.members.some(m => mName(m) === n) && n !== me().name).map(n => `<button type="button" data-act="g-add-sug" data-name="${esc(n)}">${ic('plus', 14)} ${esc(first(n))} ${esc(n.split(' ')[1] || '')}</button>`).join('')}</div>`;
  if (s === 3) body = `<p class="hint" style="margin:0 0 12px">Divide el trabajo en tareas y asigna un responsable. Podrás editarlas después.</p>
    ${f.tasks.length ? `<div class="list inner tight" style="margin-bottom:14px">${f.tasks.map(t => { const m = f.members.find(x => x.id === t.memberId); return `<div class="gt"><span class="ti-ic t-group sm">${ic('tasks', 16)}</span><div class="t">${esc(t.title)}<small>${m ? esc(mName(m)) : 'Sin asignar'}</small></div><button type="button" class="x-btn" data-act="g-rm-task" data-id="${t.id}" aria-label="Quitar tarea">${ic('x', 18)}</button></div>`; }).join('')}</div>` : ''}
    <div class="card pad flat"><div class="field"><label for="f-aTitle">Nueva tarea del equipo</label><div class="control noico"><input id="f-aTitle" data-f="aTitle" data-enter="g-add-task" placeholder="Ej. Redactar la introducción" value="${esc(f.aTitle || '')}" autocomplete="off"></div></div>
      <div class="field"><label for="f-aMember">Responsable</label><div class="control noico"><select id="f-aMember" data-f="aMember">${f.members.map(m => `<option value="${m.id}" ${m.id === f.aMember ? 'selected' : ''}>${esc(mName(m))}</option>`).join('')}<option value="" ${f.aMember === '' ? 'selected' : ''}>Sin asignar</option></select></div></div>
      <button type="button" class="btn gray block" data-act="g-add-task">${ic('plus', 16)} Añadir tarea</button></div>
    <div class="card pad flat tint" style="margin-top:12px"><b>${esc(f.title)}</b><p class="muted">${esc(course(f.courseId).name)} · entrega ${fmtDate(f.due)}<br>${plural(f.members.length, 'integrante', 'integrantes')} · ${plural(f.tasks.length, 'tarea', 'tareas')}</p></div>`;
  return sheetHTML(`Nuevo trabajo grupal<small class="step-sm">Paso ${s} de 3 · ${titles[s - 1]}</small>`, `<div class="stepper">${[1, 2, 3].map(i => `<i class="${i <= s ? 'on' : ''}"></i>`).join('')}</div>${body}`,
    `<button type="button" class="btn gray" data-act="g-back">${s > 1 ? 'Atrás' : 'Cancelar'}</button><button type="button" class="btn primary" data-act="g-next">${s === 3 ? 'Crear trabajo' : 'Continuar'}</button>`);
};
acts['g-back'] = () => { if (ui.form.step > 1) { ui.form.step--; ui.errors = {}; refresh(); } else closeDlg(); };
acts['g-next'] = () => {
  const f = ui.form, er = {};
  if (f.step === 1) { if (!(f.title || '').trim() || f.title.trim().length < 3) er.title = 'Escribe un nombre para el trabajo'; if (!f.courseId) er.courseId = 'Selecciona un curso (o crea uno nuevo)'; }
  if (f.step === 2) { if (f.due < todayISO()) er.due = 'La fecha de entrega no puede estar en el pasado'; if (f.members.length < 2) er.members = 'Agrega al menos un compañero al grupo'; }
  if (Object.keys(er).length) return fail(er);
  if (f.step < 3) { f.step++; ui.errors = {}; refresh(); const b = $('#dlg .sh-b'); if (b) b.scrollTop = 0; return; }
  const g = { id: uid(), title: f.title.trim(), courseId: f.courseId, desc: (f.desc || '').trim(), due: f.due, delivered: false, members: f.members, tasks: f.tasks };
  primeGroup(g); D().groups.push(g); addNotif('Trabajo grupal creado', `"${g.title}" con ${plural(g.members.length, 'integrante', 'integrantes')}`, 'group', g.id); save();
  ui.form = { _done: { title: '¡Trabajo creado!', text: `"${g.title}" está listo. Entrega: ${fmtLong(g.due)}.`, href: `#/grupos/${g.id}` } };
  showForm(); refreshView();
};
function addMember(list, raw) {
  raw = (raw || '').trim(); if (!raw) return null;
  let name = raw, email = '';
  if (EMAIL.test(raw)) { email = raw.toLowerCase(); name = cap(raw.split('@')[0].replace(/[._-]+/g, ' ')); }
  if (list.some(m => (email && m.email === email) || mName(m).toLowerCase() === name.toLowerCase())) { toast('Esa persona ya está en el grupo', 'warn'); return null; }
  const m = { id: uid(), name, email }; list.push(m); return m;
}
acts['g-add-member'] = () => { if (addMember(ui.form.members, ui.form.mInput)) { ui.form.mInput = ''; delete ui.errors.members; refresh(); const i = $('[data-f=mInput]'); if (i) i.focus(); } };
acts['g-add-sug'] = el => { if (addMember(ui.form.members, el.dataset.name)) { delete ui.errors.members; refresh(); } };
acts['g-rm-member'] = el => { ui.form.members = ui.form.members.filter(m => m.id !== el.dataset.id); ui.form.tasks.forEach(t => { if (t.memberId === el.dataset.id) t.memberId = ''; }); refresh(); };
acts['g-add-task'] = () => {
  const f = ui.form; if (!(f.aTitle || '').trim()) { toast('Escribe el nombre de la tarea', 'warn'); return; }
  f.tasks.push({ id: uid(), title: f.aTitle.trim(), memberId: f.aMember == null ? 'me' : f.aMember, done: false }); f.aTitle = ''; refresh();
  const i = $('#f-aTitle'); if (i) i.focus();
};
acts['g-rm-task'] = el => { ui.form.tasks = ui.form.tasks.filter(t => t.id !== el.dataset.id); refresh(); };

function groupDetail(id) {
  const g = G(id); if (!g) return `${backLink('#/grupos', 'Trabajos grupales')}${empty('users', 'Trabajo no encontrado', 'Es posible que haya sido eliminado.', '<a class="btn primary" href="#/grupos">Volver</a>')}`;
  const pr = gProg(g), left = diffDays(g.due, todayISO()), c = course(g.courseId), allDone = g.tasks.length && g.tasks.every(t => t.done);
  return `${backLink('#/grupos', 'Trabajos grupales')}
  <section class="card hero-card row-hero"><div class="grow"><span class="status ${left < 0 && !g.delivered ? 'late' : g.delivered ? 'ok' : ''}">${g.delivered ? '✓ Entregado' : left < 0 ? 'Vencido' : rel(g.due)}</span><h1>${esc(g.title)}</h1><div class="meta"><span class="tag" style="--c:${c.color}">${esc(c.name)}</span><span class="when">${ic('calendar', 14)} ${fmtLong(g.due)}</span></div></div><div class="ring" style="--p:${pr}" role="img" aria-label="${pr}% completado"><b>${pr}%</b></div></section>
  ${g.desc ? `<section class="card pad"><p class="prose">${esc(g.desc)}</p></section>` : ''}
  ${allDone && !g.delivered ? `<div class="ready">${ic('sparkle', 20)}<span>¡Todas las tareas están listas! Marca el trabajo como entregado.</span></div>` : ''}
  <div class="cols"><section class="card pad"><div class="sec-h"><h2>Tareas del equipo</h2><button class="link" data-act="group-add-task" data-id="${g.id}">+ Añadir tarea</button></div>
    ${g.tasks.length ? `<div class="list inner">${g.tasks.map(t => { const m = g.members.find(x => x.id === t.memberId); return `<div class="row gt ${t.done ? 'done' : ''}"><button type="button" class="chk ${t.done ? 'on' : ''}" data-act="group-task-toggle" data-id="${g.id}" data-t="${t.id}" role="checkbox" aria-checked="${t.done}" aria-label="Completar: ${esc(t.title)}">${ic('check', 15)}</button><div class="grow t">${esc(t.title)}<small>${m ? esc(mName(m)) : 'Sin asignar'}</small></div><button type="button" class="x-btn" data-act="group-task-rm" data-id="${g.id}" data-t="${t.id}" aria-label="Eliminar tarea">${ic('trash', 17)}</button></div>`; }).join('')}</div>` : '<p class="muted pad-s center">Aún no hay tareas. Añade la primera.</p>'}</section>
  <aside><section class="card pad"><div class="sec-h"><h2>Integrantes (${g.members.length})</h2><button class="link" data-act="group-add-member" data-id="${g.id}">+ Agregar</button></div>
    ${g.members.map(m => { const n = g.tasks.filter(t => t.memberId === m.id), d = n.filter(t => t.done).length; return `<div class="member">${avatar(mName(m), 'lg')}<div class="grow"><b>${esc(mName(m))}${m.id === 'me' ? ' <span class="muted">(tú)</span>' : ''}</b><small>${n.length ? `${d}/${n.length} completadas` : 'Sin tareas asignadas'}</small></div>${m.id !== 'me' ? `<button type="button" class="x-btn" data-act="group-rm-member" data-id="${g.id}" data-m="${m.id}" aria-label="Quitar integrante">${ic('x', 18)}</button>` : ''}</div>`; }).join('')}</section>
    <div class="actions-col"><button class="btn ${g.delivered ? 'gray' : 'primary'} block lg" data-act="group-deliver" data-id="${g.id}">${ic('flag', 18)} ${g.delivered ? 'Reabrir trabajo' : 'Marcar como entregado'}</button>
    <button class="btn gray block" data-act="group-edit" data-id="${g.id}">${ic('edit', 17)} Editar datos</button>
    <button class="btn danger-o block" data-act="group-del" data-id="${g.id}">${ic('trash', 17)} Eliminar trabajo</button></div></aside></div>`;
}
acts['group-task-toggle'] = el => { const g = G(el.dataset.id), t = g.tasks.find(x => x.id === el.dataset.t); t.done = !t.done; save(); if (g.tasks.every(x => x.done)) toast('¡Todas las tareas completadas!'); refreshView(); };
acts['group-task-rm'] = el => { const g = G(el.dataset.id); g.tasks = g.tasks.filter(x => x.id !== el.dataset.t); save(); refreshView(); };
acts['group-rm-member'] = el => { const g = G(el.dataset.id), m = g.members.find(x => x.id === el.dataset.m); confirmBox({ title: '¿Quitar integrante?', text: `${esc(mName(m))} saldrá del grupo y sus tareas quedarán sin asignar.`, ok: 'Quitar', danger: true, icon: 'userPlus', fn: () => { g.members = g.members.filter(x => x.id !== m.id); g.tasks.forEach(t => { if (t.memberId === m.id) t.memberId = ''; }); save(); toast('Integrante eliminado'); refreshView(); } }); };
acts['group-deliver'] = el => { const g = G(el.dataset.id); g.delivered = !g.delivered; if (g.delivered) addNotif('Trabajo entregado', g.title, 'group', g.id); save(); toast(g.delivered ? '¡Trabajo entregado a tiempo!' : 'Trabajo reabierto'); refreshView(); };
acts['group-del'] = el => confirmBox({ title: '¿Eliminar este trabajo?', text: 'Se borrarán el grupo y todas sus tareas. No se puede deshacer.', ok: 'Eliminar', danger: true, fn: () => { D().groups = D().groups.filter(x => x.id !== el.dataset.id); save(); toast('Trabajo eliminado'); nav('#/grupos'); } });
const errLine = (m) => { const e = $('#s-err'); if (e) { e.textContent = m; e.hidden = false; const i = e.previousElementSibling && $('input,select,textarea', e.parentElement); if (i) i.focus(); } };
acts['group-add-member'] = el => { ui.sheet = { id: el.dataset.id }; const g = G(el.dataset.id);
  dlgSet(sheetHTML('Agregar integrante', `<div class="field"><label for="s-name">Nombre o correo</label><div class="control noico"><input id="s-name" name="name" placeholder="Ej. Ana Torres o ana@correo.com" autofocus autocomplete="off"></div><p class="err" id="s-err" role="alert" hidden></p></div>
  <div class="sug">${SUGGESTED.filter(n => !g.members.some(m => mName(m) === n) && n !== me().name).map(n => `<button type="button" data-act="sheet-fill" data-name="${esc(n)}">${ic('plus', 14)} ${esc(first(n))} ${esc(n.split(' ')[1] || '')}</button>`).join('')}</div>`,
  `<button type="button" class="btn gray" data-act="dlg-close">Cancelar</button><button type="submit" class="btn primary">Agregar al grupo</button>`, 'sheet-member'), 'small'); };
acts['sheet-fill'] = el => { const i = $('#s-name'); if (i) { i.value = el.dataset.name; i.focus(); } };
forms['sheet-member'] = f => { const g = G(ui.sheet.id), v = f.elements.name.value; if (!v.trim()) return errLine('Escribe un nombre o correo'); if (addMember(g.members, v)) { save(); closeDlg(); toast('Integrante agregado'); refreshView(); } };
acts['group-add-task'] = el => { ui.sheet = { id: el.dataset.id }; const g = G(el.dataset.id);
  dlgSet(sheetHTML('Nueva tarea del equipo', `<div class="field"><label for="s-t">Tarea</label><div class="control noico"><input id="s-t" name="title" placeholder="Ej. Preparar la presentación" autofocus autocomplete="off"></div><p class="err" id="s-err" role="alert" hidden></p></div>
  <div class="field"><label for="s-m">Responsable</label><div class="control noico"><select id="s-m" name="member">${g.members.map(m => `<option value="${m.id}">${esc(mName(m))}</option>`).join('')}<option value="">Sin asignar</option></select></div></div>`,
  `<button type="button" class="btn gray" data-act="dlg-close">Cancelar</button><button type="submit" class="btn primary">Añadir tarea</button>`, 'sheet-gtask'), 'small'); };
forms['sheet-gtask'] = f => { const v = f.elements.title.value.trim(); if (!v) return errLine('Escribe el nombre de la tarea'); G(ui.sheet.id).tasks.push({ id: uid(), title: v, memberId: f.elements.member.value, done: false }); save(); closeDlg(); toast('Tarea añadida'); refreshView(); };
acts['group-edit'] = el => { const g = G(el.dataset.id); ui.sheet = { id: g.id };
  dlgSet(sheetHTML('Editar trabajo', `<div class="field"><label for="s-ti">Nombre</label><div class="control noico"><input id="s-ti" name="title" value="${esc(g.title)}" autofocus></div><p class="err" id="s-err" role="alert" hidden></p></div>
  <div class="two"><div class="field"><label for="s-co">Curso</label><div class="control noico"><select id="s-co" name="course">${courseOpts().map(([k, l]) => `<option value="${esc(k)}" ${k === g.courseId ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div></div>
  <div class="field"><label for="s-da">Fecha de entrega</label><div class="control noico"><input id="s-da" type="date" name="due" value="${g.due}"></div></div></div>
  <div class="field"><label for="s-de">Descripción</label><div class="control noico"><textarea id="s-de" name="desc">${esc(g.desc)}</textarea></div></div>`,
  `<button type="button" class="btn gray" data-act="dlg-close">Cancelar</button><button type="submit" class="btn primary">Guardar cambios</button>`, 'sheet-group')); };
forms['sheet-group'] = f => { const g = G(ui.sheet.id), t = f.elements.title.value.trim(); if (!t) return errLine('El nombre no puede estar vacío'); const due = f.elements.due.value || g.due; if (due !== g.due) primeGroup(Object.assign(g, { due })); g.title = t; g.courseId = f.elements.course.value; g.desc = f.elements.desc.value.trim(); save(); closeDlg(); toast('Cambios guardados'); refreshView(); };

/* ---- Exámenes ---- */
function examCard(e) {
  const cd = countdown(e), sp = sProg(e);
  return `<article class="card ex"><div class="cd ${cd.past ? 'past' : cd.soon ? 'soon' : ''}"><b>${cd.big}</b><small>${cd.unit}</small></div>
    <div class="grow"><div>${tagHTML(e.courseId)}</div><h3><a class="stretch" href="#/examenes/${e.id}">${esc(e.topic || 'Examen de ' + course(e.courseId).name)}</a></h3>
    <p class="muted">${fmtDate(e.date)} · ${e.time}${e.place ? ' · ' + esc(e.place) : ''}</p>
    ${cd.past ? (e.grade != null ? `<p><b>Nota: ${e.grade} / 20</b></p>` : '<p class="acc"><b>Registrar nota</b></p>') : `<div class="progress"><i style="width:${sp}%"></i></div><small class="muted">Plan de estudio ${sp}%</small>`}</div></article>`;
}
views.examenes = () => ui.route.id ? examDetail(ui.route.id) : examPage();
function examPage() {
  const ex = D().exams, now = new Date(), next = ex.filter(e => dt(e.date, e.time) > now).sort(byDT), past = ex.filter(e => dt(e.date, e.time) <= now).sort((a, b) => byDT(b, a));
  const list = ui.examFilter === 'next' ? next : past;
  return `${pageHead('Exámenes', `${plural(next.length, 'próximo', 'próximos')} · ${plural(past.length, 'pasado', 'pasados')}`, `<button class="btn primary" data-act="new-exam">${ic('plus', 18)} Nuevo examen</button>`)}
  <div class="toolbar">${seg([['next', `Próximos (${next.length})`], ['past', `Pasados (${past.length})`]], ui.examFilter, 'exam-filter')}</div>
  ${list.length ? `<div class="grid">${list.map(examCard).join('')}</div>` : empty('exam', ui.examFilter === 'next' ? 'Sin exámenes próximos' : 'Sin exámenes pasados', ui.examFilter === 'next' ? 'Programa tu próximo examen y organiza tu plan de estudio con recordatorios.' : 'Aquí verás tu historial de exámenes y tus notas.', ui.examFilter === 'next' ? `<button class="btn primary" data-act="new-exam">${ic('plus', 16)} Programar examen</button>` : '')}`;
}
acts['exam-filter'] = el => { ui.examFilter = el.dataset.v; refreshView(); };
acts['new-exam'] = () => { const c = D().courses[0]; openForm('exam', '', { courseId: c ? c.id : '', topic: '', date: addDays(todayISO(), 7), time: '08:00', place: '', remind: [1, 7], plan: true }); };
formViews.exam = () => {
  const edit = !!ui.fid, f = ui.form;
  if (f._done) return doneStep(f._done.title, f._done.text, { href: f._done.href, label: 'Ver cuenta regresiva' });
  return sheetHTML(edit ? 'Editar examen' : 'Nuevo examen', `
    ${courseField('Curso o materia')}
    ${field({ id: 'topic', label: 'Temas a evaluar', area: true, ph: 'Ej. Funciones, Límites, Derivadas', hint: 'Sepáralos con comas: crearemos tu plan de estudio con ellos.' })}
    <label class="lbl">Fecha del examen · <span class="acc">${fmtLong(f.date)}</span></label>${calendar('date', f.date, edit ? '' : todayISO())}
    ${ui.errors.date ? `<p class="err" role="alert" style="margin:-6px 0 12px">${esc(ui.errors.date)}</p>` : ''}
    <div class="two"><div class="field ${ui.errors.time ? 'has-error' : ''}"><label for="f-time">Hora</label><div class="control"><span class="ico">${ic('clock', 18)}</span><input id="f-time" data-f="time" type="time" value="${esc(f.time || '')}"></div>${ui.errors.time && ui.errors.time.trim() ? `<p class="err" role="alert">${esc(ui.errors.time)}</p>` : ''}</div>
      ${field({ id: 'place', label: 'Lugar', icon: 'pin', ph: 'Aula 204' })}</div>
    <label class="lbl">Recordatorios</label>
    <div class="pick">${EXAM_REM.map(([n, l]) => `<button type="button" class="${f.remind.includes(n) ? 'on' : ''}" data-act="toggle-rem" data-v="${n}" aria-pressed="${f.remind.includes(n)}">${f.remind.includes(n) ? ic('check', 15) : ''}${l}</button>`).join('')}</div>
    ${edit ? '' : `<label class="check" style="margin-top:16px"><input type="checkbox" data-f="plan" ${f.plan ? 'checked' : ''}><span class="box">${ic('check', 14)}</span><span>Generar plan de estudio automático</span></label>`}`,
    `<button type="button" class="btn gray" data-act="dlg-close">Cancelar</button><button type="submit" class="btn primary">${edit ? 'Guardar cambios' : 'Programar examen'}</button>`, 'exam');
};
acts['toggle-rem'] = el => { const n = +el.dataset.v, r = ui.form.remind, i = r.indexOf(n); if (i >= 0) r.splice(i, 1); else r.push(n); refresh(); };
forms.exam = () => {
  const f = ui.form, er = {}, id = ui.fid;
  if (!f.courseId) er.courseId = 'Selecciona un curso (o crea uno nuevo)';
  if (!f.date) er.date = 'Selecciona la fecha del examen'; else if (!id && f.date < todayISO()) er.date = 'La fecha no puede estar en el pasado';
  if (!f.time) er.time = 'Indica la hora';
  if (Object.keys(er).length) return fail(er);
  const data = { courseId: f.courseId, topic: (f.topic || '').trim(), date: f.date, time: f.time, place: (f.place || '').trim(), remind: f.remind.slice().sort((a, b) => b - a) };
  if (id) { const e = E(id); Object.assign(e, data); primeExam(e); save(); closeDlg(); toast('Cambios guardados'); refreshView(); return; }
  const e = Object.assign({ id: uid(), grade: null, notified: [], study: f.plan ? makePlan(data.topic, data.date) : [] }, data);
  primeExam(e); D().exams.push(e); addNotif('Examen programado', `${course(e.courseId).name} · ${fmtDate(e.date)}`, 'exam', e.id); save();
  const cd = countdown(e);
  ui.form = { _done: { title: '¡Examen programado!', text: `Faltan ${cd.big} ${cd.unit} para tu examen de ${course(e.courseId).name}. ${e.study.length ? 'Creamos tu plan de estudio.' : ''}`, href: `#/examenes/${e.id}` } };
  showForm(); refreshView();
};
function examDetail(id) {
  const e = E(id); if (!e) return `${backLink('#/examenes', 'Exámenes')}${empty('exam', 'Examen no encontrado', 'Es posible que haya sido eliminado.', '<a class="btn primary" href="#/examenes">Volver</a>')}`;
  const cd = countdown(e), c = course(e.courseId), sp = sProg(e);
  return `${backLink('#/examenes', 'Exámenes')}
  <div class="detail"><div>
    <section class="countdown"><h1>${esc(c.name)}</h1>${cd.past ? `<div class="big small-t">Finalizado</div><div class="small">${fmtLong(e.date)}</div>` : `<div class="big">${cd.big}</div><div class="unit">${cd.unit}</div><div class="small">y ${cd.small} restantes</div>`}</section>
    ${cd.past ? `<section class="card pad grade ${e.grade != null && e.grade < 11 ? 'low' : ''}"><div><small class="muted">Tu nota</small><b>${e.grade != null ? e.grade + ' / 20' : 'Sin registrar'}</b></div><button class="btn dark" data-act="exam-grade" data-id="${e.id}">${e.grade != null ? 'Editar' : 'Registrar nota'}</button></section>` : ''}
    <section class="card pad"><div class="sec-h"><h2>Plan de estudio</h2><button class="link" data-act="study-add" data-id="${e.id}">+ Añadir paso</button></div>
    ${e.study.length ? `<div class="row-gap"><div class="progress grow"><i style="width:${sp}%"></i></div><b>${sp}%</b></div><div class="list inner">${e.study.slice().sort((a, b) => (a.day || '').localeCompare(b.day || '')).map(s => `<div class="row sp ${s.done ? 'done' : ''}"><button type="button" class="chk ${s.done ? 'on' : ''}" data-act="study-toggle" data-id="${e.id}" data-s="${s.id}" role="checkbox" aria-checked="${s.done}" aria-label="Completar: ${esc(s.title)}">${ic('check', 15)}</button><div class="grow t">${esc(s.title)}${s.day ? `<small>${rel(s.day) === 'Hoy' ? 'Hoy' : fmtDate(s.day)}</small>` : ''}</div><button type="button" class="x-btn" data-act="study-rm" data-id="${e.id}" data-s="${s.id}" aria-label="Eliminar paso">${ic('x', 17)}</button></div>`).join('')}</div>`
      : empty('sparkle', 'Sin plan de estudio', 'Genera un plan con tus temas y repártelo hasta el día del examen.', `<button class="btn primary" data-act="study-gen" data-id="${e.id}">${ic('sparkle', 16)} Generar plan</button>`)}</section>
  </div><aside>
    <section class="card ilist">${infoRow('calendar', 'Fecha', fmtLong(e.date))}${infoRow('clock', 'Hora', e.time)}${e.place ? infoRow('pin', 'Lugar', esc(e.place)) : ''}${infoRow('bell', 'Recordatorios', e.remind.length ? e.remind.slice().sort((a, b) => b - a).map(n => EXAM_REM.find(r => r[0] === n)[1]).join(' · ') : 'Sin recordatorios')}</section>
    ${e.topic ? `<section class="card pad"><h2 class="mini-h" style="margin-top:0">Temas a evaluar</h2><p class="prose">${esc(e.topic)}</p></section>` : ''}
    <div class="actions-col"><div class="two"><button class="btn gray block" data-act="exam-edit" data-id="${e.id}">${ic('edit', 17)} Editar</button>${!cd.past ? `<button class="btn gray block" data-act="preview-reminder" data-type="exam" data-id="${e.id}">${ic('bell', 17)} Probar aviso</button>` : '<span></span>'}</div>
    <button class="btn danger-o block" data-act="exam-del" data-id="${e.id}">${ic('trash', 17)} Eliminar examen</button></div>
  </aside></div>`;
}
acts['exam-edit'] = el => { const e = E(el.dataset.id); openForm('exam', e.id, { ...e, remind: e.remind.slice() }); };
acts['exam-del'] = el => confirmBox({ title: '¿Eliminar este examen?', text: 'Se borrará también su plan de estudio. No se puede deshacer.', ok: 'Eliminar', danger: true, fn: () => { D().exams = D().exams.filter(x => x.id !== el.dataset.id); save(); toast('Examen eliminado'); nav('#/examenes'); } });
acts['study-toggle'] = el => { const e = E(el.dataset.id), s = e.study.find(x => x.id === el.dataset.s); s.done = !s.done; save(); if (e.study.every(x => x.done)) toast('¡Plan de estudio completado!'); refreshView(); };
acts['study-rm'] = el => { const e = E(el.dataset.id); e.study = e.study.filter(x => x.id !== el.dataset.s); save(); refreshView(); };
acts['study-gen'] = el => { const e = E(el.dataset.id); e.study = makePlan(e.topic, e.date); save(); toast('Plan de estudio generado'); refreshView(); };
acts['study-add'] = el => { ui.sheet = { id: el.dataset.id };
  dlgSet(sheetHTML('Nuevo paso de estudio', `<div class="field"><label for="s-t">¿Qué vas a estudiar?</label><div class="control noico"><input id="s-t" name="title" placeholder="Ej. Resolver la práctica 2" autofocus autocomplete="off"></div><p class="err" id="s-err" role="alert" hidden></p></div>
  <div class="field"><label for="s-d">Día</label><div class="control noico"><input id="s-d" name="day" type="date" value="${todayISO()}" max="${E(el.dataset.id).date}"></div></div>`,
  `<button type="button" class="btn gray" data-act="dlg-close">Cancelar</button><button type="submit" class="btn primary">Añadir al plan</button>`, 'sheet-study'), 'small'); };
forms['sheet-study'] = f => { const v = f.elements.title.value.trim(); if (!v) return errLine('Escribe qué vas a estudiar'); E(ui.sheet.id).study.push({ id: uid(), title: v, done: false, day: f.elements.day.value || todayISO() }); save(); closeDlg(); toast('Paso añadido'); refreshView(); };
acts['exam-grade'] = el => { ui.sheet = { id: el.dataset.id }; const e = E(el.dataset.id);
  dlgSet(sheetHTML('Registrar nota', `<div class="field"><label for="s-g">Nota obtenida (0 a 20)</label><div class="control noico"><input id="s-g" name="grade" type="number" min="0" max="20" step="0.5" inputmode="decimal" value="${e.grade != null ? e.grade : ''}" autofocus></div><p class="err" id="s-err" role="alert" hidden></p></div>`,
  `<button type="button" class="btn gray" data-act="dlg-close">Cancelar</button><button type="submit" class="btn primary">Guardar nota</button>`, 'sheet-grade'), 'small'); };
forms['sheet-grade'] = f => { const v = parseFloat(f.elements.grade.value); if (isNaN(v) || v < 0 || v > 20) return errLine('Ingresa una nota entre 0 y 20'); E(ui.sheet.id).grade = v; save(); closeDlg(); toast('Nota guardada'); refreshView(); };

/* ==========================================================
   CURSOS · NOTIFICACIONES · PERFIL
   ========================================================== */
views.cursos = () => {
  const d = D();
  return `${backLink('#/perfil', 'Perfil')}${pageHead('Cursos', 'Organiza tus tareas, trabajos y exámenes por materia', `<button class="btn primary" data-act="course-new">${ic('plus', 18)} Nuevo curso</button>`)}
  ${d.courses.length ? `<div class="list">${d.courses.map(c => {
    const n = d.tasks.filter(t => t.courseId === c.id).length, g = d.groups.filter(t => t.courseId === c.id).length, e = d.exams.filter(t => t.courseId === c.id).length;
    return `<div class="row"><span class="cdot" style="--c:${c.color}">${ic('book', 20)}</span><div class="grow"><b>${esc(c.name)}</b><p class="sub">${plural(n, 'tarea', 'tareas')} · ${plural(g, 'trabajo', 'trabajos')} · ${plural(e, 'examen', 'exámenes')}</p></div>
      <button class="x-btn" data-act="course-edit" data-id="${c.id}" aria-label="Editar ${esc(c.name)}">${ic('edit', 18)}</button><button class="x-btn" data-act="course-del" data-id="${c.id}" aria-label="Eliminar ${esc(c.name)}">${ic('trash', 18)}</button></div>`;
  }).join('')}</div>` : empty('book', 'Sin cursos', 'Crea tus cursos para clasificar tareas, trabajos y exámenes.', `<button class="btn primary" data-act="course-new">${ic('plus', 16)} Agregar curso</button>`)}`;
};
function courseSheet(c, inline) {
  ui.sheet = { id: c ? c.id : '' }; ui.inlineCourse = !!inline;
  const col = c ? c.color : COURSE_COLORS[D().courses.length % COURSE_COLORS.length];
  dlgSet(sheetHTML(c ? 'Editar curso' : 'Nuevo curso', `<div class="field"><label for="s-n">Nombre del curso</label><div class="control noico"><input id="s-n" name="name" placeholder="Ej. Física" value="${c ? esc(c.name) : ''}" maxlength="40" autofocus autocomplete="off"></div><p class="err" id="s-err" role="alert" hidden></p></div>
  <label class="lbl">Color</label><div class="swatches" role="radiogroup" aria-label="Color del curso">${COURSE_COLORS.map(x => `<label class="swc"><input type="radio" name="color" value="${x}" ${x === col ? 'checked' : ''}><i style="--c:${x}"></i></label>`).join('')}</div>`,
  `<button type="button" class="btn gray" data-act="dlg-dismiss">Cancelar</button><button type="submit" class="btn primary">${c ? 'Guardar cambios' : 'Crear curso'}</button>`, 'sheet-course'), 'small');
}
acts['course-new'] = () => courseSheet(null, false);
acts['course-new-inline'] = () => courseSheet(null, true);
acts['course-edit'] = el => courseSheet(D().courses.find(c => c.id === el.dataset.id), false);
forms['sheet-course'] = f => {
  const name = f.elements.name.value.trim(), color = f.elements.color.value, d = D(), id = ui.sheet.id, inline = ui.inlineCourse;
  if (!name) return errLine('Escribe el nombre del curso');
  if (d.courses.some(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== id)) return errLine('Ya tienes un curso con ese nombre');
  if (id) { const c = d.courses.find(x => x.id === id); c.name = name; c.color = color; toast('Curso actualizado'); }
  else { const c = { id: uid(), name, color }; d.courses.push(c); if (inline) ui.form.courseId = c.id; toast('Curso creado'); }
  save(); if (inline) { ui.inlineCourse = false; showForm(); } else closeDlg();
  refreshView();
};
acts['course-del'] = el => { const c = D().courses.find(x => x.id === el.dataset.id); confirmBox({ title: `¿Eliminar "${esc(c.name)}"?`, text: 'Las tareas, trabajos y exámenes de este curso quedarán como "Sin curso".', ok: 'Eliminar', danger: true, fn: () => { const d = D(); d.courses = d.courses.filter(x => x.id !== c.id); [...d.tasks, ...d.groups, ...d.exams].forEach(i => { if (i.courseId === c.id) i.courseId = ''; }); save(); toast('Curso eliminado'); refreshView(); } }); };

const N_IC = { task: ['tasks', 't-task'], group: ['users', 't-group'], exam: ['exam', 't-exam'], info: ['bell', 't-task'] };
const N_HREF = { task: 'tareas', group: 'grupos', exam: 'examenes' };
function permCard() {
  const supported = NATIVE ? !!plugin('LocalNotifications') : 'Notification' in window, p = supported ? permState() : 'unsupported', s = D().settings;
  const file = location.protocol === 'file:';
  let status, btn = '';
  if (!supported) status = PLAT === 'ios' && !STANDALONE && !IS_EMBED
    ? 'En iPhone los avisos del sistema solo funcionan si instalas EduSync: toca Compartir y luego «Añadir a pantalla de inicio» (iOS 16.4 o superior). Mientras tanto verás los avisos dentro de la app.'
    : 'Tu navegador no admite notificaciones del sistema. Seguirás viendo los avisos dentro de EduSync.';
  else if (p === 'granted') {
    status = NATIVE ? (PLAT === 'ios' ? 'Activadas. Te avisaremos de tus tareas, trabajos y exámenes.' : 'Activadas. Los recordatorios llegan a tu teléfono aunque EduSync esté cerrada.')
      : PLAT === 'ios' ? 'Activadas. En iPhone los avisos llegan mientras EduSync esté abierta o en segundo plano.'
      : 'Activadas. Te avisaremos aunque EduSync esté en segundo plano (con la pestaña abierta).';
    btn = `<button class="btn gray" data-act="test-notif">${ic('bell', 17)} Enviar notificación de prueba</button>`;
  }
  else if (p === 'denied') status = NATIVE ? 'Bloqueadas. En los ajustes del teléfono abre Aplicaciones → EduSync → Notificaciones y actívalas.' : PLAT === 'ios' ? 'Bloqueadas. En Ajustes del iPhone abre Notificaciones → EduSync y permítelas.' : 'Bloqueadas por el navegador. Haz clic en el candado de la barra de direcciones y permite las notificaciones para este sitio.';
  else { status = NATIVE ? 'Actívalas para recibir recordatorios de tareas, trabajos y exámenes en tu teléfono.' : 'Actívalas para recibir recordatorios de tareas, trabajos y exámenes aunque estés en otra pestaña.'; btn = `<button class="btn primary" data-act="perm">${ic('bell', 17)} Activar notificaciones</button>`; }
  return `<section class="card pad perm"><div class="perm-h"><span class="ti-ic ${p === 'granted' && s.push ? 't-task' : 't-exam'}">${ic(p === 'granted' ? 'bell' : 'bellOff', 22)}</span><div class="grow"><h2>${NATIVE ? 'Notificaciones del teléfono' : 'Notificaciones del navegador'}</h2><p class="muted">${status}</p></div></div>${btn ? `<div class="perm-a">${btn}</div>` : ''}
    ${file && supported ? `<p class="hint">Estás abriendo EduSync como archivo local. Para máxima compatibilidad abre <b>Iniciar-EduSync.bat</b> (usa http://localhost).</p>` : ''}</section>`;
}
views.notificaciones = () => {
  const d = D(), s = d.settings;
  return `${pageHead('Notificaciones', unread() ? plural(unread(), 'nueva', 'nuevas') : 'Todo al día', d.notifs.some(n => !n.read) ? `<button class="btn gray" data-act="notifs-read">${ic('check', 17)} Marcar todo como leído</button>` : '')}
  ${permCard()}
  <div class="cols cols-n"><section><h2 class="grp-h">Recientes</h2>${d.notifs.length ? `<div class="list">${d.notifs.map(n => { const i = N_IC[n.type] || N_IC.info; return `<div class="row notif ${n.read ? '' : 'unread'}"><span class="ti-ic ${i[1]}">${ic(i[0], 19)}</span><div class="grow"><b>${esc(n.title || 'EduSync')}</b><p class="sub">${esc(n.text)}</p><small class="muted">${ago(n.ts)}</small></div>${n.ref && N_HREF[n.type] ? `<button type="button" class="stretch-btn" data-act="notif-open" data-id="${n.id}" aria-label="Abrir"></button>${ic('chevR', 16)}` : `<button type="button" class="stretch-btn" data-act="notif-read" data-id="${n.id}" aria-label="Marcar como leída"></button>`}</div>`; }).join('')}</div>` : empty('bell', 'Todo al día', 'No tienes notificaciones por ahora.')}</section>
  <aside><h2 class="grp-h">Preferencias</h2><div class="list">
    <button type="button" class="row pref" data-act="setting" data-k="push"><span class="ti-ic t-task">${ic('bell', 19)}</span><span class="grow"><b>Recordatorios</b><small>Avisos de entregas y exámenes</small></span>${sw(s.push, 'Recordatorios')}</button>
    <button type="button" class="row pref" data-act="setting" data-k="sound"><span class="ti-ic t-group">${ic('sparkle', 19)}</span><span class="grow"><b>Sonido</b><small>Tono breve al recibir un aviso</small></span>${sw(s.sound, 'Sonido')}</button>
    <button type="button" class="row pref" data-act="setting" data-k="daily"><span class="ti-ic t-exam">${ic('calendar', 19)}</span><span class="grow"><b>Resumen diario</b><small>Tu agenda a las 8:00</small></span>${sw(s.daily, 'Resumen diario')}</button></div>
    <button class="btn gray block" style="margin-top:14px" data-act="preview-reminder" data-type="demo">${ic('bell', 17)} Ver vista previa de un aviso</button>
    <button class="btn gray block" style="margin-top:10px" data-act="test-sound">${ic('sparkle', 17)} Probar sonido</button></aside></div>`;
};
acts['notifs-read'] = () => { D().notifs.forEach(n => n.read = true); save(); refreshView(); };
acts['notif-read'] = el => { const n = D().notifs.find(x => x.id === el.dataset.id); if (n) n.read = true; save(); refreshView(); };
acts['notif-open'] = el => { const n = D().notifs.find(x => x.id === el.dataset.id); n.read = true; save(); const col = { task: D().tasks, group: D().groups, exam: D().exams }[n.type]; if (col && n.ref && col.some(x => x.id === n.ref)) nav(`#/${N_HREF[n.type]}/${n.ref}`); else refreshView(); };
acts.setting = el => {
  const s = D().settings, k = el.dataset.k; s[k] = !s[k]; save();
  if (k === 'push' && s.push) askPermission();
  toast(s[k] ? 'Activado' : 'Desactivado'); refreshView();
};
function askPermission() {
  if (NATIVE) {
    const LN = plugin('LocalNotifications'); if (!LN) return Promise.resolve('denied');
    return LN.requestPermissions().then(r => { nativePerm = r.display === 'granted' ? 'granted' : 'denied'; syncNativeSoon(); refreshView(); return nativePerm; }).catch(() => 'denied');
  }
  if (!('Notification' in window) || Notification.permission !== 'default') return Promise.resolve(permState());
  try { const r = Notification.requestPermission(); return Promise.resolve(r).then(p => { refreshView(); return p; }); } catch (e) { return Promise.resolve('denied'); }
}
acts.perm = async () => {
  const p = await askPermission();
  toast(p === 'granted' ? 'Notificaciones activadas' : p === 'denied' ? 'El navegador bloqueó las notificaciones' : 'Permiso pendiente', p === 'granted' ? '' : 'warn');
  if (p === 'granted') notify({ title: 'Notificaciones activadas', text: 'Te avisaremos de tus tareas, trabajos y exámenes.', type: 'info', force: true });
};
acts['test-sound'] = () => { if (!D().settings.sound) toast('El sonido está desactivado en Preferencias', 'warn'); else chime(); };
acts['test-notif'] = () => notify({ title: 'Recordatorio de prueba', text: 'Así llegarán tus avisos de tareas y exámenes.', type: 'info', force: true, href: '#/notificaciones' });

views.perfil = () => {
  const u = me(), d = D(), pref = store.get(THEME_KEY) || 'auto';
  return `${pageHead('Perfil', 'Tu cuenta y preferencias')}
  <div class="cols cols-p"><section class="card pad profile-c">${avatar(u.name, 'xl')}<h2>${esc(u.name)}</h2><p class="muted">${esc(u.email)}</p>
    <div class="pinfo">${infoRow('cap', 'Universidad', esc(u.uni))}${infoRow('book', 'Carrera', esc(u.career))}${infoRow('calendar', 'Ciclo', esc(cycleName(u.cycle)))}</div>
    <div class="pstats"><div><b>${d.tasks.filter(t => t.done).length}</b><small>Tareas hechas</small></div><div><b>${d.groups.length}</b><small>Trabajos</small></div><div><b>${d.exams.length}</b><small>Exámenes</small></div></div>
    <button class="btn gray block" data-act="profile-edit">${ic('edit', 17)} Editar perfil</button></section>
  <div><h2 class="grp-h">Apariencia</h2><div class="card pad"><div class="seg full">${[['auto', 'Automático', 'half'], ['light', 'Claro', 'sun'], ['dark', 'Oscuro', 'moon']].map(([k, l, i]) => `<button type="button" class="${pref === k ? 'on' : ''}" data-act="theme" data-v="${k}">${ic(i, 16)} ${l}</button>`).join('')}</div></div>
    ${installCard()}
    <h2 class="grp-h">General</h2><div class="list menu">
      <a class="row" href="#/cursos"><span class="ti-ic t-task">${ic('book', 19)}</span><span class="grow"><b>Mis cursos</b></span><span class="muted">${d.courses.length}</span>${ic('chevR', 16)}</a>
      <a class="row" href="#/notificaciones"><span class="ti-ic t-exam">${ic('bell', 19)}</span><span class="grow"><b>Notificaciones</b></span><span class="muted">${unread() ? plural(unread(), 'nueva', 'nuevas') : ''}</span>${ic('chevR', 16)}</a>
      <button type="button" class="row" data-act="about"><span class="ti-ic t-group">${ic('info', 19)}</span><span class="grow"><b>Acerca de EduSync</b></span>${ic('chevR', 16)}</button>
      <button type="button" class="row" data-act="reset-demo"><span class="ti-ic gray">${ic('refresh', 19)}</span><span class="grow"><b>Cargar datos de ejemplo</b><small>Reemplaza tus datos por un ejemplo para probar la app</small></span>${ic('chevR', 16)}</button></div>
    <h2 class="grp-h">Almacenamiento</h2><div class="card pad store-c">${storageInfo()}</div>
    <div class="list menu" style="margin-top:14px"><button type="button" class="row" data-act="logout"><span class="ti-ic red">${ic('logout', 19)}</span><span class="grow"><b class="red-t">Cerrar sesión</b></span></button></div></div></div>`;
};
function storageInfo() {
  if (backend.mode === 'server') {
    const ok = backend.state === 'ok';
    return `<div class="st-row"><span class="st-dot ${ok ? 'ok' : 'bad'}"></span><div><b>${ok ? 'Base de datos conectada' : 'Sin conexión con la base de datos'}</b><p class="muted">${ok ? 'Tu cuenta y tus datos se guardan en el archivo <code>datos/edusync-db.json</code> de tu computadora. Las contraseñas se guardan cifradas.' : 'No se pudo guardar en el servidor. Verifica que la ventana de Iniciar-EduSync siga abierta; tus cambios siguen en este navegador.'}</p></div></div>`;
  }
  const hosted = /^https:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  return `<div class="st-row"><span class="st-dot warn"></span><div><b>Guardado en este dispositivo</b><p class="muted">${hosted ? 'Tu cuenta y tus datos se guardan solo en este navegador de este dispositivo: no se envían a ningún servidor. Si borras los datos del navegador, se pierden.' : 'Tu cuenta y tus datos se guardan solo en este navegador. Para guardarlos en la base de datos abre EduSync con <b>Iniciar-EduSync.bat</b>.'}</p></div></div>`;
}
acts.theme = el => { store.set(THEME_KEY, el.dataset.v); applyTheme(); refreshView(); };
acts.logout = () => confirmBox({ title: '¿Cerrar sesión?', text: 'Tendrás que ingresar tu correo y contraseña para volver a entrar.', ok: 'Cerrar sesión', danger: true, icon: 'logout', fn: () => { endSession(); ui.mode = ''; toast('Sesión cerrada'); nav('#/login'); document.title = 'Iniciar sesión · EduSync'; } });
acts['reset-demo'] = () => confirmBox({ title: '¿Cargar datos de ejemplo?', text: 'Se reemplazarán tus cursos, tareas, trabajos y exámenes por datos de ejemplo. Tu perfil y tu cuenta no cambian.', ok: 'Cargar ejemplo', danger: true, icon: 'refresh', fn: () => { db.data[sid()] = seedData(); save(); toast('Datos de ejemplo cargados'); refreshView(); } });
const sOpts = (arr, v) => arr.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('');
acts['profile-edit'] = () => { const u = me();
  dlgSet(sheetHTML('Editar perfil', `<p class="muted" style="margin:0 0 14px">Todos los datos son obligatorios.</p>
  <div class="field"><label for="s-n">Nombre y apellidos</label><div class="control noico"><input id="s-n" name="name" value="${esc(u.name)}" maxlength="80" autocomplete="name" autofocus></div></div>
  <div class="field"><label for="s-u">Universidad</label><div class="control noico"><input id="s-u" name="uni" list="dl-uni" value="${esc(u.uni || '')}" maxlength="120"></div></div>
  <div class="field"><label for="s-c">Carrera</label><div class="control noico"><input id="s-c" name="career" list="dl-car" value="${esc(u.career || '')}" maxlength="80"></div></div>
  <div class="field"><label for="s-y">Ciclo o semestre</label><div class="control noico"><select id="s-y" name="cycle">${sOpts(CYCLES, u.cycle)}</select></div><p class="err" id="s-err" role="alert" hidden></p></div>
  <div class="field"><label>Correo electrónico</label><p class="muted" style="margin:0">${esc(u.email)} · no se puede cambiar</p></div>${dataLists()}`,
  `<button type="button" class="btn gray" data-act="dlg-close">Cancelar</button><button type="submit" class="btn primary">Guardar</button>`, 'sheet-profile'), 'small'); };
forms['sheet-profile'] = f => {
  const v = { name: f.elements.name.value, uni: f.elements.uni.value, career: f.elements.career.value, cycle: f.elements.cycle.value }, er = profileErrors(v);
  const first1 = ['name', 'uni', 'career', 'cycle'].find(k => er[k]); if (first1) return errLine(er[first1]);
  const u = me(); u.name = cleanName(v.name); u.uni = cleanText(v.uni); u.career = cleanText(v.career); u.cycle = v.cycle;
  save(); closeDlg(); toast('Perfil actualizado'); refreshView();
};
acts.about = () => dlgSet(sheetHTML('Acerca de EduSync', `<p class="muted" style="margin:0 0 14px">Wireframe digital convertido en aplicación web funcional. Flujos del proyecto:</p>
  <div class="about-list"><div><span class="flow-num">00</span><span><b>Acceso</b><small>Iniciar sesión, recuperar contraseña y crear cuenta</small></span></div>
  <div><span class="flow-num">01</span><span><b>Tareas</b><small>Valeria Quispe Huamán</small></span></div>
  <div><span class="flow-num">02</span><span><b>Trabajos grupales</b><small>Diego Mendoza Ccora</small></span></div>
  <div><span class="flow-num">03</span><span><b>Exámenes</b><small>Lucero Rojas Paucar</small></span></div></div>`, `<button type="button" class="btn primary block" data-act="dlg-close">Listo</button>`), 'small');

/* ==========================================================
   NOTIFICACIONES · MOTOR DE RECORDATORIOS
   ========================================================== */
let swReg = null, iconURL = '', audioCtx = null;
function appIcon() {
  if (iconURL) return iconURL;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d');
    x.fillStyle = '#34c759'; x.beginPath(); x.arc(96, 96, 96, 0, 7); x.fill();
    x.fillStyle = '#06260f'; x.font = '800 118px -apple-system,Segoe UI,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('E', 96, 104);
    iconURL = c.toDataURL('image/png');
  } catch (e) { iconURL = ''; }
  return iconURL;
}
function chime() {
  try {
    if (!D().settings.sound) return;
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    /* Campanilla de cristal de tres notas ascendentes (E6 · G6 · B6), con eco corto: suena parecida
       a los avisos de iOS, pero es un sonido propio generado aquí (no es un archivo de Apple). */
    const t = audioCtx.currentTime + 0.02, out = audioCtx.createGain(), echo = audioCtx.createDelay(0.5), fb = audioCtx.createGain(), wet = audioCtx.createGain();
    out.gain.value = 0.55; echo.delayTime.value = 0.19; fb.gain.value = 0.28; wet.gain.value = 0.32;
    out.connect(audioCtx.destination); out.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(audioCtx.destination);
    [[1318.5, 0], [1568, 0.115], [1975.5, 0.23]].forEach(([f, o]) => {
      // cada nota = tono puro + armónico metálico (2.76×) y un toque agudo, con ataque rápido y caída suave
      [[1, 0.5, 1.15], [2.76, 0.16, 0.45], [5.4, 0.05, 0.18]].forEach(([m, a, d]) => {
        const os = audioCtx.createOscillator(), g = audioCtx.createGain();
        os.type = 'sine'; os.frequency.value = f * m;
        g.gain.setValueAtTime(0.0001, t + o); g.gain.exponentialRampToValueAtTime(a, t + o + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + o + d);
        os.connect(g); g.connect(out); os.start(t + o); os.stop(t + o + d + 0.05);
      });
    });
  } catch (e) { /* noop */ }
}
async function nativePush(o) {
  const LN = plugin('LocalNotifications');
  if (LN) {
    if (nativePerm !== 'granted') return false;
    try { await LN.schedule({ notifications: [{ id: nid('n' + Date.now()), title: o.title, body: o.text, channelId: 'edusync', smallIcon: 'ic_stat_edusync', iconColor: '#34C759', extra: { href: o.href || '#/notificaciones' }, schedule: { at: new Date(Date.now() + 700), allowWhileIdle: true } }] }); return true; } catch (e) { return false; }
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  const opts = { body: o.text, silent: false, icon: appIcon() || undefined, badge: appIcon() || undefined, tag: 'edusync-' + (o.id || o.type || 'n'), data: { url: o.href || '#/notificaciones' } };
  try {
    const reg = swReg || (navigator.serviceWorker && await navigator.serviceWorker.getRegistration());
    if (reg && reg.showNotification) { await reg.showNotification(o.title, opts); return true; }
  } catch (e) { /* intenta con Notification */ }
  try { const n = new Notification(o.title, opts); n.onclick = () => { window.focus(); nav(o.href || '#/notificaciones'); n.close(); }; return true; } catch (e) { return false; }
}
async function notify(o) {
  if (!sid() || !me()) return;
  const s = D().settings;
  if (!o.force || o.type !== 'info') { addNotif(o.title, o.text, o.type, o.id); save(); }
  if (!s.push && !o.force) { if (ui.mode === 'app') updateChrome(); return; }
  o.href = o.href || (o.id && N_HREF[o.type] ? `#/${N_HREF[o.type]}/${o.id}` : '#/notificaciones');
  const away = document.hidden || !document.hasFocus();
  let native = false;
  if (away || o.force) native = await nativePush(o);
  if (!away || !native || o.force) toastNote(o);
  chime();
  if (ui.mode === 'app' && !$('#dlg').open && ['inicio', 'notificaciones'].includes(ui.route.name)) refreshView(); else if (ui.mode === 'app') updateChrome();
  document.title = `${unreadPrefix()}${TITLES[ui.route.name] || 'EduSync'} · EduSync`;
}
function lockScreen(o) {
  const n = new Date(), hm = `${pad(n.getHours())}:${pad(n.getMinutes())}`;
  dlgSet(`<div class="sheet-in lockin"><div class="d">${up1(DIAS[n.getDay()])}, ${n.getDate()} de ${MESES[n.getMonth()]}</div><div class="tm">${hm}</div>
    <div class="nc"><div class="nc-h">${logo('sm')}<span>EDUSYNC</span><span>ahora</span></div><h3>${esc(o.title)}</h3><p>${esc(o.text)}</p></div>
    <button type="button" class="btn light block" data-act="dlg-close" autofocus>Cerrar vista previa</button></div>`, 'lock');
}
acts['preview-reminder'] = el => {
  const t = el.dataset.type, id = el.dataset.id;
  if (t === 'task') { const x = T(id); lockScreen({ title: 'Recordatorio de tarea', text: `${x.title} · vence ${rel(x.due).toLowerCase()}${x.time ? ' a las ' + x.time : ''}.` }); }
  else if (t === 'exam') { const x = E(id), cd = countdown(x); lockScreen({ title: 'Examen próximo', text: `${course(x.courseId).name}: faltan ${cd.big} ${cd.unit}. ¡Repasa tu plan de estudio!` }); }
  else lockScreen({ title: 'Recordatorio de tarea', text: 'Resolver práctica de álgebra · vence mañana a las 9:00.' });
};
let checking = false;
function checkReminders() {
  if (checking || !sid() || !me()) return;
  checking = true;
  try {
    const d = D(), now = Date.now(), queue = []; let changed = false;
    d.tasks.forEach(t => {
      if (t.done || t.notified || !t.remind || t.remind === 'none' || !t.time) return;
      const due = dt(t.due, t.time).getTime();
      if (now >= due - (REMIND_MS[t.remind] || 0)) { t.notified = true; changed = true; if (now <= due + 6 * 36e5) queue.push({ title: 'Recordatorio de tarea', text: `${t.title} · vence ${rel(t.due).toLowerCase()} a las ${t.time}`, type: 'task', id: t.id }); }
    });
    d.exams.forEach(e => {
      const ex = dt(e.date, e.time).getTime(); e.notified = e.notified || [];
      if (ex < now) return;
      const due = (e.remind || []).filter(n => !e.notified.includes(n) && now >= examTrig(e, n));
      if (!due.length) return;
      e.notified.push(...due); changed = true; const n = Math.min(...due);
      queue.push({ title: 'Examen próximo', text: n === 0 ? `Hoy es tu examen de ${course(e.courseId).name} a las ${e.time}` : `Faltan ${plural(n, 'día', 'días')} para tu examen de ${course(e.courseId).name}`, type: 'exam', id: e.id });
    });
    d.groups.forEach(g => {
      if (g.delivered) return; g.notified = g.notified || [];
      const due = [1, 0].filter(k => !g.notified.includes(k) && now >= gTrig(g, k)); if (!due.length) return;
      g.notified.push(...due); changed = true; const k = Math.min(...due);
      if (now <= dt(g.due, '23:59').getTime()) queue.push({ title: 'Entrega de trabajo grupal', text: k === 0 ? `Hoy se entrega "${g.title}" (${gProg(g)}% completado)` : `Mañana se entrega "${g.title}" (${gProg(g)}% completado)`, type: 'group', id: g.id });
    });
    const s = d.settings, today = todayISO();
    if (s.daily && s.lastDaily !== today && new Date().getHours() >= 8) {
      s.lastDaily = today; changed = true;
      const n = allItems().filter(i => i.date === today && !i.done).length;
      queue.push({ title: 'Resumen del día', text: n ? `Hoy tienes ${plural(n, 'pendiente', 'pendientes')}. ¡Vamos con todo!` : 'Hoy no tienes pendientes. ¡Buen día!', type: 'info', href: '#/inicio', summary: true });
    }
    if (changed) save();
    queue.slice(0, 4).forEach((q, i) => setTimeout(() => notify(q), i * 700));
  } finally { checking = false; }
}

/* ---------------------------------------------------------- búsqueda global */
live.gsearch = t => {
  const box = $('#gs-res'), q = t.value.trim().toLowerCase(); if (!box) return;
  if (q.length < 2) { box.hidden = true; return; }
  const res = allItems().filter(i => (i.title + ' ' + i.sub).toLowerCase().includes(q)).slice(0, 7);
  box.innerHTML = res.length ? res.map(i => `<a href="${i.href}" class="gs-r" data-act="gs-go"><span class="ti-ic ${TYPE_IC[i.type][1]} sm">${ic(TYPE_IC[i.type][0], 15)}</span><span class="grow"><b>${esc(i.title)}</b><small>${esc(i.sub)} · ${fmtDate(i.date)}</small></span></a>`).join('') : '<div class="gs-none">Sin resultados</div>';
  box.hidden = false;
};
acts['gs-go'] = () => { const i = $('#gs'), b = $('#gs-res'); if (i) i.value = ''; if (b) b.hidden = true; };

/* ---------------------------------------------------------- eventos globales */
acts['dlg-close'] = () => closeDlg();
acts['dlg-dismiss'] = () => dismissDlg();
acts['dlg-go'] = el => { const h = el.dataset.href; closeDlg(); nav(h); };
acts['confirm-ok'] = () => { const fn = ui.confirm; closeDlg(); if (fn) fn(); };
acts['pwa-install'] = async () => {
  if (!deferredInstall) return;
  try { deferredInstall.prompt(); await deferredInstall.userChoice; } catch (e) { /* cancelado */ }
  deferredInstall = null; if (ui.mode === 'app') refreshView();
};
acts['toggle-pass'] = el => { const i = el.parentElement.querySelector('input'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.innerHTML = ic(show ? 'eyeOff' : 'eye', 18); };

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) { const gs = $('#gs-res'); if (gs && !gs.hidden && !e.target.closest('.gsearch')) gs.hidden = true; return; }
  const a = acts[el.dataset.act]; if (!a) return;
  if (el.tagName === 'BUTTON') e.preventDefault();
  a(el, e);
});
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && ui.mode === 'app') { const g = $('#gs'); if (g) { e.preventDefault(); g.focus(); } return; }
  if (e.key === 'Escape') { const gs = $('#gs-res'); if (gs && !gs.hidden) { gs.hidden = true; if (t.id === 'gs') t.blur(); } return; }
  if (e.key === 'Enter' && t.dataset && t.dataset.enter) { e.preventDefault(); acts[t.dataset.enter](t, e); return; }
  if (t.dataset && t.dataset.code !== undefined) {
    const i = +t.dataset.code, boxes = $$('[data-code]');
    if (e.key === 'Backspace' && !t.value && i > 0) { boxes[i - 1].focus(); boxes[i - 1].value = ''; }
    if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1].focus();
    if (e.key === 'ArrowRight' && i < 5) boxes[i + 1].focus();
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.f) {
    ui.form[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
    const fld = t.closest('.field');
    if (fld && fld.classList.contains('has-error')) { fld.classList.remove('has-error'); t.removeAttribute('aria-invalid'); const p = fld.querySelector('.err'); if (p) p.remove(); delete ui.errors[t.dataset.f]; }
  }
  if (t.dataset.live && live[t.dataset.live]) live[t.dataset.live](t);
  if (t.dataset.code !== undefined) {
    t.value = t.value.replace(/\D/g, '').slice(-1);
    const boxes = $$('[data-code]'), i = +t.dataset.code, c = $('#codes'); if (c) c.classList.remove('bad');
    if (ui.errors.code) { delete ui.errors.code; const p = $('.auth-card .err'); if (p) p.remove(); }
    if (t.value && i < 5) boxes[i + 1].focus();
  }
});
document.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.live === 'taskcourse') live.taskcourse(t); });
document.addEventListener('paste', e => {
  const t = e.target;
  if (t.dataset && t.dataset.code !== undefined) {
    const txt = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!txt) return; e.preventDefault();
    const boxes = $$('[data-code]'); boxes.forEach((b, i) => { b.value = txt[i] || ''; }); boxes[Math.min(txt.length, 5)].focus();
  }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target.closest('form[data-submit]'); if (!f) return;
  const h = forms[f.dataset.submit]; if (h) h(f, e);
});
document.addEventListener('focusin', e => { if (e.target.id === 'gs' && e.target.value.trim().length >= 2) live.gsearch(e.target); });

/* ---------------------------------------------------------- arranque */
async function boot() {
  await initBackend();
  const d = dlgEl();
  d.addEventListener('cancel', e => { e.preventDefault(); dismissDlg(); });
  d.addEventListener('click', e => { if (e.target === d) dismissDlg(); });
  addEventListener('hashchange', () => { if (curHash !== null && location.hash === curHash) return; curHash = location.hash; route(); });
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && a.getAttribute('href').length > 1) { e.preventDefault(); nav(a.getAttribute('href')); }
  });
  addEventListener('storage', e => { if (e.key === KEY && e.newValue) { try { db = migrate(JSON.parse(e.newValue)); if (ui.mode === 'app' && me() && !d.open) refreshView(); } catch (x) { /* noop */ } } });
  addEventListener('focus', () => { syncPull(); checkReminders(); });
  setInterval(syncPull, 20000);
  document.addEventListener('pointerdown', () => { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) { /* noop */ } }, { once: true });
  if (/^https?:$/.test(location.protocol) && !NATIVE) {
    const mf = document.createElement('link'); mf.rel = 'manifest'; mf.href = 'manifest.webmanifest'; document.head.appendChild(mf);
  }
  nativeInit();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !NATIVE) {
    navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => { /* sin service worker */ });
  }
  route();
  setTimeout(checkReminders, 1500);
  setInterval(checkReminders, 15000);
}
boot();

})();

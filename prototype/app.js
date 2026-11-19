/* =========================================================
   Campus Map — интерактивный прототип (mock, без сети)
   ========================================================= */

/* ---------- Иконки ---------- */
const ICON_PATHS = {
  star: '<path d="M12 3.2l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 16.95 6.62 19.85l1.03-6L3.3 9.6l6-.9z"/>',
  help: '<circle cx="12" cy="12" r="9.2"/><path d="M9.3 9.2a2.8 2.8 0 0 1 5.45.9c0 1.9-2.7 2.2-2.7 4"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/>',
  alert: '<path d="M12 3.6L21 19.2H3z"/><path d="M12 9v4.4"/><circle cx="12" cy="16.6" r=".9" fill="currentColor" stroke="none"/>',
  info: '<circle cx="12" cy="12" r="9.2"/><path d="M12 10.8v5.6"/><circle cx="12" cy="7.6" r=".9" fill="currentColor" stroke="none"/>',
  search: '<circle cx="11" cy="11" r="6.4"/><path d="M16 16l4.2 4.2"/>',
  sliders: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2.2"/><circle cx="9" cy="16" r="2.2"/>',
  bell: '<path d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4 1.5 5.5 1.5 5.5H5s1.5-1.5 1.5-5.5z"/><path d="M10 18.5a2.2 2.2 0 0 0 4 0"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20a7.4 7.4 0 0 1 14.4 0"/>',
  map: '<path d="M9 3.5L3.6 5.8v14.7L9 18.2l6 2.3 5.4-2.3V3.5L15 5.8z"/><path d="M9 3.5v14.7M15 5.8v14.7"/>',
  'chev-left': '<path d="M15 5l-7 7 7 7"/>',
  'chev-right': '<path d="M9 5l7 7-7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<circle cx="17.5" cy="6" r="2.6"/><circle cx="6.5" cy="12" r="2.6"/><circle cx="17.5" cy="18" r="2.6"/><path d="M8.8 10.8l6.4-3.5M8.8 13.2l6.4 3.5"/>',
  flag: '<path d="M5.5 21V4"/><path d="M5.5 4.5h9.3l-1.4 3.6 1.4 3.6H5.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 6.5"/>',
  send: '<path d="M21 3L10.5 13.5M21 3l-6.6 18-3.9-7.5L3 9.6z"/>',
  camera: '<path d="M4 8.5h3l1.6-2.4h6.8L17 8.5h3v11H4z"/><circle cx="12" cy="13.8" r="3.2"/>',
  locate: '<circle cx="12" cy="12" r="3.4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  shield: '<path d="M12 3l7 2.6v6c0 4.5-3 7.3-7 9.4-4-2.1-7-4.9-7-9.4v-6z"/><path d="M9 12l2.1 2.1L15.2 10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3.2 2"/>',
  logout: '<path d="M14 7V5H5v14h9v-2"/><path d="M10 12h11M18 8.5l3.5 3.5-3.5 3.5"/>',
  pin: '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  comment: '<path d="M21 12a8 8 0 0 1-8 8H4l2.2-3.9A8 8 0 1 1 21 12z"/>',
  thumb: '<path d="M7 21V10l4.5-7c1.6.2 2.4 1.4 2.1 3L13 10h5.2a2.3 2.3 0 0 1 2.2 2.9l-1.7 6.2A2.6 2.6 0 0 1 16.2 21z"/><path d="M7 10H3.8v11H7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.6 2.7 15.4 0 18M12 3c-2.6 2.6-2.6 15.4 0 18"/>',
  building: '<path d="M4 21V5l8-2v18M12 21V8l8 2v11"/><path d="M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  photo: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4.5 17l4.6-4.4 3.2 3.1 2.5-2.4 4.7 4.2"/>',
  edit: '<path d="M4 20h4.2L20 8.2 15.8 4 4 15.8z"/><path d="M13.4 6.4L17.6 10.6"/>'
};

function icon(name, size, stroke) {
  size = size || 18;
  stroke = stroke || 1.8;
  return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="' + stroke +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON_PATHS[name] || '') + '</svg>';
}

/* ---------- Константы ---------- */
const CAT = {
  event:        { label: 'Событие',      short: 'События',        icon: 'star',  color: 'var(--event)' },
  question:     { label: 'Вопрос',       short: 'Вопросы',        icon: 'help',  color: 'var(--question)' },
  incident:     { label: 'Происшествие', short: 'Происшествия',   icon: 'alert', color: 'var(--incident)' },
  announcement: { label: 'Объявление',   short: 'Объявления',     icon: 'info',  color: 'var(--announcement)' }
};
const CAT_COLORS = { event: '#7b61ff', question: '#2f80ed', incident: '#eb5757', announcement: '#27ae60' };
const TYPE_KEYS = ['event', 'question', 'incident', 'announcement'];

const REASONS = {
  spam: 'Спам или реклама',
  abuse: 'Оскорбления и агрессия',
  misinformation: 'Недостоверная информация',
  forbidden: 'Запрещённый контент',
  other: 'Другое'
};

const PLACES = [
  { id: 'p1', title: 'Корпус А', sub: 'Главный корпус · ул. Университетская, 1', x: 21, y: 20, kind: 'building' },
  { id: 'p2', title: 'Корпус Б', sub: 'ФКН · 4 этажа', x: 68, y: 16, kind: 'building' },
  { id: 'p3', title: 'Аудитория 305', sub: 'Корпус Б, 3 этаж', x: 67, y: 17, kind: 'room' },
  { id: 'p4', title: 'Библиотека', sub: 'Читальный зал, коворкинг', x: 38, y: 50, kind: 'poi' },
  { id: 'p5', title: 'Столовая', sub: 'Обеды 12:00–16:00', x: 75, y: 50, kind: 'poi' },
  { id: 'p6', title: 'Общежитие №1', sub: 'Корпус Г', x: 21, y: 75, kind: 'building' },
  { id: 'p7', title: 'Стадион', sub: 'Беговые дорожки, поле', x: 76, y: 79, kind: 'poi' }
];

const BUILDING_CENTERS = [
  { name: 'Корпус А', x: 21, y: 20 },
  { name: 'Корпус Б', x: 68, y: 16 },
  { name: 'Библиотека', x: 38, y: 50 },
  { name: 'Столовая', x: 75, y: 50 },
  { name: 'Общежитие №1', x: 21, y: 75 },
  { name: 'Стадион', x: 76, y: 79 }
];

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

/* ---------- Пользователи и mock-данные ---------- */
const USERS = {
  me:    { id: 'u1', username: 'ivan_p',  display_name: 'Иван Петров', faculty: 'ФКН', course: 2, role: 'student' },
  anna:  { id: 'u2', username: 'anna_k',  display_name: 'Анна К.',     faculty: 'ФКН', course: 3, role: 'student' },
  petya: { id: 'u3', username: 'petya_m', display_name: 'Пётр М.',     faculty: 'ИЭ',  course: 1, role: 'student' },
  mod:   { id: 'u4', username: 'maria_mod', display_name: 'Мария С.',  faculty: '—',   course: null, role: 'moderator' },
  dean:  { id: 'u5', username: 'dean_fkn', display_name: 'Деканат ФКН', faculty: 'ФКН', course: null, role: 'official' }
};

function seed() {
  return {
    markers: [
      { id: 'm1', type: 'event', text: 'Campus Concert: живая музыка во дворе главного корпуса', authorId: 'anna', minutesAgo: 2, x: 27, y: 39, place: 'Главный корпус', likes: 12, liked: false, commentsCount: 3, eventAt: '2026-11-20T19:00', deadline: null, dangerous: null, resolved: false, status: 'published', photos: 1, reports: 0, dist: 40, isNew: false },
      { id: 'm2', type: 'question', text: 'Где найти расписание консультаций к сессии?', authorId: 'petya', minutesAgo: 4, x: 52, y: 24, place: 'Корпус Б', likes: 4, liked: false, commentsCount: 1, eventAt: null, deadline: '2026-11-21T23:59', dangerous: null, resolved: false, status: 'published', photos: 0, reports: 0, dist: 120, isNew: false },
      { id: 'm3', type: 'incident', text: 'Разбито стекло у входа в библиотеку', authorId: 'petya', minutesAgo: 6, x: 48.5, y: 53, place: 'Библиотека', likes: 7, liked: false, commentsCount: 1, eventAt: null, deadline: null, dangerous: true, resolved: false, status: 'published', photos: 1, reports: 0, dist: 180, isNew: false },
      { id: 'm4', type: 'announcement', text: 'Библиотека работает до 23:00 на время сессии', authorId: 'dean', minutesAgo: 12, x: 29.5, y: 47, place: 'Библиотека', likes: 9, liked: false, commentsCount: 0, eventAt: null, deadline: null, dangerous: null, resolved: false, status: 'published', photos: 0, reports: 0, dist: 210, isNew: false },
      { id: 'm5', type: 'question', text: 'Кто идёт на Study Group Q в четверг?', authorId: 'anna', minutesAgo: 18, x: 67, y: 35, place: 'Корпус Б', likes: 3, liked: false, commentsCount: 2, eventAt: null, deadline: '2026-11-22T18:00', dangerous: null, resolved: false, status: 'published', photos: 0, reports: 0, dist: 90, isNew: false },
      { id: 'm6', type: 'announcement', text: 'Отдам учебники по матанализу бесплатно', authorId: 'me', minutesAgo: 26, x: 18, y: 62, place: 'Общежитие №1', likes: 15, liked: true, commentsCount: 0, eventAt: null, deadline: null, dangerous: null, resolved: false, status: 'published', photos: 2, reports: 0, dist: 260, isNew: false },
      { id: 'm7', type: 'incident', text: 'Сломан велосипедный парковочный барьер', authorId: 'petya', minutesAgo: 34, x: 79, y: 68, place: 'Стадион', likes: 2, liked: false, commentsCount: 0, eventAt: null, deadline: null, dangerous: false, resolved: false, status: 'published', photos: 0, reports: 0, dist: 320, isNew: false },
      { id: 'm8', type: 'event', text: 'Movie night в общежитии №1: смотрим «Интерстеллар»', authorId: 'anna', minutesAgo: 48, x: 70, y: 80, place: 'Общежитие №1', likes: 21, liked: false, commentsCount: 0, eventAt: '2026-11-22T21:00', deadline: null, dangerous: null, resolved: false, status: 'published', photos: 0, reports: 0, dist: 380, isNew: false }
    ],
    comments: {
      m1: [
        { id: 'c1', authorId: 'petya', text: 'Отлично, приду!', minutesAgo: 1, parentId: null },
        { id: 'c2', authorId: 'me', text: 'А во сколько начало?', minutesAgo: 1, parentId: null },
        { id: 'c3', authorId: 'anna', text: 'В 19:00, вход свободный', minutesAgo: 0, parentId: 'c2' }
      ],
      m2: [{ id: 'c4', authorId: 'anna', text: 'На сайте факультета, вкладка «Сессия».', minutesAgo: 12, parentId: null }],
      m3: [{ id: 'c5', authorId: 'me', text: 'Уже сообщил в службу кампуса.', minutesAgo: 4, parentId: null }],
      m5: [
        { id: 'c6', authorId: 'me', text: 'Я приду, возьму ноутбук.', minutesAgo: 9, parentId: null },
        { id: 'c7', authorId: 'petya', text: 'Тоже буду.', minutesAgo: 7, parentId: 'c6' }
      ]
    },
    notifications: [
      { id: 'n1', kind: 'marker', icon: 'star', color: '#7b61ff', title: 'Новая метка: Campus Concert', sub: 'Живая музыка во дворе главного корпуса', minutesAgo: 2, markerId: 'm1', unread: true },
      { id: 'n2', kind: 'comment', icon: 'comment', color: '#2f80ed', title: 'Ответ в теме: Study Group Q', sub: '«Тоже буду» · Пётр М.', minutesAgo: 3, markerId: 'm5', unread: true },
      { id: 'n3', kind: 'moderation', icon: 'alert', color: '#eb5757', title: 'Обновление происшествия', sub: 'Разбито стекло: проверено службой кампуса', minutesAgo: 8, markerId: 'm3', unread: true },
      { id: 'n4', kind: 'marker', icon: 'info', color: '#27ae60', title: 'Новая метка: Library Hours Update', sub: 'Библиотека работает до 23:00', minutesAgo: 12, markerId: 'm4', unread: false },
      { id: 'n5', kind: 'moderation', icon: 'check', color: '#27ae60', title: 'Ваша метка одобрена', sub: 'Объявление о учебниках опубликовано', minutesAgo: 15, markerId: 'm6', unread: false }
    ],
    reports: [
      { id: 'r1', markerId: 'm3', reason: 'misinformation', reporterId: 'petya', count: 3, minutesAgo: 5, autoHidden: true },
      { id: 'r2', markerId: 'm7', reason: 'spam', reporterId: 'anna', count: 1, minutesAgo: 18, autoHidden: false }
    ],
    audit: [
      { id: 'a1', action: 'hide', target: 'Комментарий к «Security Incident»', moderatorId: 'mod', minutesAgo: 35, reason: 'Оскорбление' }
    ]
  };
}

/* ---------- Утилиты ---------- */
const $ = function (sel, root) { return (root || document).querySelector(sel); };

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function ago(min) {
  if (min < 1) return 'только что';
  if (min < 60) return min + ' мин назад';
  if (min < 1440) return Math.floor(min / 60) + ' ч назад';
  return Math.floor(min / 1440) + ' дн назад';
}

function fmtDate(v) {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return v;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + hh + ':' + mm;
}

function initials(name) {
  return name.split(' ').filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('');
}

function avatar(user, size) {
  const s = size || 'md';
  const grad = user && user.role === 'official' ? 'linear-gradient(135deg,#7fbf9a,#4d9b72)'
    : user && user.role === 'moderator' ? 'linear-gradient(135deg,#8fa9d6,#5a7fb8)'
    : 'linear-gradient(135deg,#93a6bf,#647c9b)';
  return '<span class="avatar avatar--' + s + '" style="background:' + grad + '">' + esc(initials(user ? user.display_name : '?')) + '</span>';
}

function catTag(type) {
  const c = CAT[type];
  return '<span class="tag tag--' + type + '">' + icon(c.icon, 12) + c.label + '</span>';
}

function activeFiltersCount() {
  let n = 0;
  TYPE_KEYS.forEach(function (k) { if (!state.filters.types[k]) n++; });
  if (state.filters.time !== 'all') n++;
  if (state.filters.radius !== 300) n++;
  if (state.filters.sort !== 'recent') n++;
  return n;
}

function nearestPlace(x, y) {
  let best = BUILDING_CENTERS[0], bd = 1e9;
  BUILDING_CENTERS.forEach(function (b) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bd) { bd = d; best = b; }
  });
  return best.name;
}

/* ---------- Состояние ---------- */
let state;

function emptyDraft() {
  return { type: null, text: '', x: null, y: null, pickX: null, pickY: null, photos: [], eventAt: '', deadline: '', dangerous: null, errors: {}, place: '' };
}

function resetState() {
  const base = seed();
  state = {
    screen: 'login',
    backTo: null,
    isAuth: false,
    user: Object.assign({}, USERS.me, { role: 'student' }),
    markerId: null,
    markers: base.markers,
    comments: base.comments,
    notifications: base.notifications,
    reports: base.reports,
    audit: base.audit,
    filters: {
      types: { event: true, question: true, incident: true, announcement: true },
      time: 'all', radius: 300, sort: 'recent'
    },
    sheetOpen: false,
    draft: emptyDraft(),
    modal: null,
    searchQuery: '',
    privacy: { show_faculty: true, show_course: false, show_activity: false },
    apiLog: [],
    nextMarker: 100,
    nextComment: 100
  };
}

/* ---------- Mock API log ---------- */
function logApi(method, path, status) {
  state.apiLog.unshift({ method: method, path: path, status: status, t: Date.now() });
  if (state.apiLog.length > 40) state.apiLog.pop();
  renderApiLog();
}

function renderApiLog() {
  const box = $('#apiLog');
  if (!box) return;
  if (!state || !state.apiLog.length) {
    box.innerHTML = '<div class="apilog__empty">Совершите действие — здесь появятся вызовы контракта.</div>';
    return;
  }
  box.innerHTML = state.apiLog.slice(0, 14).map(function (e) {
    const m = e.method.toLowerCase();
    return '<div class="apilog__row"><span class="apilog__m apilog__m--' + m + '">' + esc(e.method) + '</span>' +
      '<span class="apilog__p">' + esc(e.path) + '</span>' +
      '<span class="apilog__s">' + (e.status === 101 ? 'event' : e.status) + '</span></div>';
  }).join('');
}

/* ---------- Выборки ---------- */
function visibleMarkers() {
  const f = state.filters;
  return state.markers.filter(function (m) {
    if (m.status !== 'published') return false;
    if (!f.types[m.type]) return false;
    if (f.time === '1h' && m.minutesAgo > 60) return false;
    if (f.time === '6h' && m.minutesAgo > 360) return false;
    if (f.time === '1d' && m.minutesAgo > 1440) return false;
    if (m.dist > f.radius) return false;
    return true;
  }).sort(function (a, b) {
    if (f.sort === 'top') return b.likes - a.likes;
    if (f.sort === 'distance') return a.dist - b.dist;
    return a.minutesAgo - b.minutesAgo;
  });
}

function stateMarker() {
  return state.markers.find(function (m) { return m.id === state.markerId; }) || null;
}

function userById(id) { return USERS[id] || USERS.me; }

function unreadCount() {
  return state.notifications.filter(function (n) { return n.unread; }).length;
}

/* ---------- Общие компоненты ---------- */
function tabbar(active) {
  const n = unreadCount();
  return '<nav class="tabbar">' +
    '<button class="tab' + (active === 'map' ? ' is-active' : '') + '" data-action="tab" data-tab="map">' + icon('map', 20) + '<span>Карта</span></button>' +
    '<button class="tab' + (active === 'notifications' ? ' is-active' : '') + '" data-action="tab" data-tab="notifications">' + icon('bell', 20) +
      (n ? '<span class="tab__badge">' + (n > 9 ? '9+' : n) + '</span>' : '') + '<span>Уведомления</span></button>' +
    '<button class="tab' + (active === 'profile' ? ' is-active' : '') + '" data-action="tab" data-tab="profile">' + icon('user', 20) + '<span>Профиль</span></button>' +
    '</nav>';
}

function topbar(opts) {
  const o = opts || {};
  const left = o.back ? '<button class="icon-btn" data-action="back" aria-label="Назад">' + icon('chev-left', 21) + '</button>'
    : o.close ? '<button class="icon-btn" data-action="back" aria-label="Закрыть">' + icon('x', 20) + '</button>' : '<span style="width:38px"></span>';
  return '<header class="topbar">' + left +
    '<div class="topbar__title">' + esc(o.title || '') + '</div>' +
    '<div class="topbar__right">' + (o.right || '') + '</div></header>';
}

function markerRow(m) {
  const c = CAT[m.type];
  return '<button class="mrow" data-action="open-marker" data-id="' + m.id + '">' +
    '<span class="mrow__icon" style="--c:' + c.color + '">' + icon(c.icon, 17) + '</span>' +
    '<span class="mrow__body"><span class="mrow__title">' + esc(m.text) + '</span>' +
    '<span class="mrow__meta">' + esc(m.place) + ' · ' + ago(m.minutesAgo) + ' · ' + m.dist + ' м</span></span>' +
    '<span class="mrow__chev">' + icon('chev-right', 16) + '</span></button>';
}

function sceneInner() {
  const trees = [
    [4, 8], [12, 6], [36, 12], [44, 24], [5, 40], [48, 38], [90, 12], [95, 34],
    [6, 52], [55, 56], [92, 62], [42, 72], [4, 88], [54, 92], [92, 92], [64, 30]
  ].map(function (t) {
    return '<span class="tree" style="left:' + t[0] + '%;top:' + t[1] + '%"></span>';
  }).join('');
  return '<div class="zone" style="left:-6%;top:-4%;width:44%;height:30%"></div>' +
    '<div class="zone" style="left:52%;top:-3%;width:54%;height:27%"></div>' +
    '<div class="zone" style="left:-5%;top:66%;width:46%;height:40%"></div>' +
    '<div class="zone" style="left:60%;top:66%;width:46%;height:40%"></div>' +
    '<div class="road road--h" style="top:34%;height:5.5%"></div>' +
    '<div class="road road--h" style="top:62.5%;height:4.5%"></div>' +
    '<div class="road road--v" style="left:38.5%;width:5%"></div>' +
    '<div class="road road--v" style="left:59.5%;width:3.5%"></div>' +
    '<div class="bld" style="left:8%;top:12%;width:27%;height:16%">Корпус А</div>' +
    '<div class="bld" style="left:53%;top:7%;width:30%;height:19%">Корпус Б</div>' +
    '<div class="bld" style="left:27%;top:43%;width:23%;height:14%">Библиотека</div>' +
    '<div class="bld" style="left:65%;top:44%;width:22%;height:13%">Столовая</div>' +
    '<div class="bld" style="left:7%;top:68%;width:28%;height:16%">Общежитие</div>' +
    '<div class="stadium" style="left:64%;top:70%;width:27%;height:17%">Стадион</div>' + trees;
}

function pin(m) {
  const c = CAT[m.type];
  return '<button class="pin' + (m.isNew ? ' pin--new' : '') + '" style="left:' + m.x + '%;top:' + m.y + '%;--c:' + c.color + '" ' +
    'data-action="open-marker" data-id="' + m.id + '" aria-label="' + esc(c.label + ': ' + m.text) + '">' +
    '<span class="pin__dot">' + icon(c.icon, 18) + '</span></button>';
}

function miniMap(m) {
  const s = 3;
  let left = 50 - s * m.x;
  let top = 50 - s * m.y;
  left = Math.max(100 - s * 100, Math.min(0, left));
  top = Math.max(100 - s * 100, Math.min(0, top));
  const pinLeft = left + s * m.x;
  const pinTop = top + s * m.y;
  return '<div class="minimap">' +
    '<div class="scene" style="width:' + (s * 100) + '%;height:' + (s * 100) + '%;left:' + left + '%;top:' + top + '%">' + sceneInner() + '</div>' +
    '<span class="minimap__pin" style="left:' + pinLeft + '%;top:' + pinTop + '%;--c:' + CAT_COLORS[m.type] + '">' + icon(CAT[m.type].icon, 16) + '</span>' +
    '<span class="minimap__label">' + icon('pin', 12) + esc(m.place) + '</span></div>';
}

/* ---------- Toast ---------- */
function showToast(text) {
  const phone = $('.phone');
  if (!phone) return;
  phone.querySelectorAll('.toast').forEach(function (t) { t.remove(); });
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  phone.appendChild(el);
  setTimeout(function () { el.classList.add('is-out'); }, 2500);
  setTimeout(function () { el.remove(); }, 2800);
}

/* ---------- Рендер ---------- */
function render() {
  const app = $('#app');
  if (!app) return;
  let html;
  switch (state.screen) {
    case 'register': html = screenRegister(); break;
    case 'map': html = screenMap(); break;
    case 'search': html = screenSearch(); break;
    case 'add': html = screenAdd(); break;
    case 'details': html = screenDetails(); break;
    case 'filters': html = screenFilters(); break;
    case 'notifications': html = screenNotifications(); break;
    case 'profile': html = screenProfile(); break;
    case 'moderation': html = screenModeration(); break;
    default: html = screenLogin();
  }
  app.innerHTML = html + modalHtml();
  if (state.screen === 'search') {
    const input = $('#searchInput');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }
}

function go(screen, backTo) {
  if (screen !== 'login' && screen !== 'register') state.isAuth = true;
  if (screen === 'add') state.draft = emptyDraft();
  if (screen === 'details' && !state.markerId) state.markerId = 'm1';
  state.screen = screen;
  state.backTo = backTo !== undefined ? backTo : null;
  state.modal = null;
  render();
  const body = $('.screen__body');
  if (body) body.scrollTop = 0;
}

function back() {
  if (state.modal) { state.modal = null; render(); return; }
  const target = state.backTo || 'map';
  state.backTo = null;
  state.screen = target;
  render();
}

/* ---------- Экран: вход ---------- */
function screenLogin() {
  return '<div class="screen"><div class="auth">' +
    '<div class="auth__logo">CM</div>' +
    '<h1>Добро пожаловать</h1>' +
    '<p class="auth__lead">Живая карта кампуса: события, вопросы, происшествия и объявления рядом.</p>' +
    '<div class="auth__form">' +
      '<label class="field"><span>Username</span><input class="input" id="loginUser" value="ivan_p" autocomplete="username" spellcheck="false"></label>' +
      '<label class="field"><span>Пароль</span><input class="input" id="loginPass" type="password" value="demo1234" autocomplete="current-password"></label>' +
      '<div class="field-error" id="authError" hidden></div>' +
      '<button class="btn btn--primary" data-action="login">Войти</button>' +
    '</div>' +
    '<div class="auth__alt">Нет аккаунта? <button class="linkbtn" data-action="goto-register">Создать</button></div>' +
    '<p class="demo-note">Демо-режим · mock API · пароль не проверяется по-настоящему</p>' +
  '</div></div>';
}

/* ---------- Экран: регистрация ---------- */
function screenRegister() {
  return '<div class="screen"><div class="auth">' +
    '<div class="auth__logo">CM</div>' +
    '<h1>Новый аккаунт</h1>' +
    '<p class="auth__lead">Минимальный профиль студента — имя, факультет и курс можно добавить позже.</p>' +
    '<div class="auth__form">' +
      '<label class="field"><span>Username</span><input class="input" id="regUser" placeholder="ivan_p" autocomplete="username" spellcheck="false"></label>' +
      '<label class="field"><span>Отображаемое имя</span><input class="input" id="regName" placeholder="Иван Петров"></label>' +
      '<label class="field"><span>Пароль</span><input class="input" id="regPass" type="password" placeholder="Минимум 8 символов" autocomplete="new-password"></label>' +
      '<div class="field-error" id="authError" hidden></div>' +
      '<button class="btn btn--primary" data-action="register">Зарегистрироваться</button>' +
    '</div>' +
    '<div class="auth__alt">Уже есть аккаунт? <button class="linkbtn" data-action="goto-login">Войти</button></div>' +
    '<p class="demo-note">FR-01: username уникален, пароль 8–72 символа (в демо не проверяется)</p>' +
  '</div></div>';
}

/* ---------- Экран: карта ---------- */
function screenMap() {
  const t = state.filters.types;
  const allOn = TYPE_KEYS.every(function (k) { return t[k]; });
  const only = TYPE_KEYS.filter(function (k) { return t[k]; });
  const activeType = allOn ? 'all' : (only.length === 1 ? only[0] : null);
  const chips = [['all', 'Все'], ['event', 'События'], ['question', 'Вопросы'], ['incident', 'Происшествия'], ['announcement', 'Объявления']];
  const visible = visibleMarkers();
  const nearby = visible.slice().sort(function (a, b) { return a.dist - b.dist; });
  const filtersOn = activeFiltersCount();

  const chipHtml = chips.map(function (c) {
    return '<button class="chip' + (activeType === c[0] ? ' is-active' : '') + '" data-action="chip" data-type="' + c[0] + '">' + c[1] + '</button>';
  }).join('');

  const pins = visible.map(pin).join('');
  const sheetRows = nearby.length ? nearby.map(markerRow).join('')
    : '<div class="empty"><div class="empty__ic">' + icon('search', 20) + '</div>В этом радиусе меток нет.<br>Измените фильтры или радиус.</div>';

  return '<div class="screen">' +
    '<header class="topbar">' +
      '<button class="search-pill" data-action="search-open">' + icon('search', 17) + '<span>Поиск по кампусу</span></button>' +
      '<button class="icon-btn' + (filtersOn ? ' icon-btn--badge' : '') + '" data-action="filters-open" aria-label="Фильтры">' + icon('sliders', 20) + '</button>' +
    '</header>' +
    '<div class="chips">' + chipHtml + '</div>' +
    '<div class="map-area' + (state.sheetOpen ? ' is-open' : '') + '">' +
      '<div class="map-canvas"><div class="scene">' + sceneInner() + '</div></div>' +
      '<div class="map-pins">' + pins + '</div>' +
      '<div class="live"><span class="live__dot"></span>Live · реальное время</div>' +
      '<div class="map-controls">' +
        '<button class="round-btn" data-action="locate" aria-label="Моё местоположение">' + icon('locate', 20) + '</button>' +
        '<button class="fab" data-action="fab-add" aria-label="Добавить метку">' + icon('plus', 24) + '</button>' +
      '</div>' +
      '<div class="sheet">' +
        '<button class="sheet__handle" data-action="toggle-sheet" aria-label="Развернуть список"></button>' +
        '<div class="sheet__head"><div><h3>Рядом с вами</h3><p>' + visible.length + ' меток в радиусе ' + state.filters.radius + ' м</p></div>' +
          '<button class="textbtn" data-action="filters-open">Все</button></div>' +
        '<div class="sheet__list">' + sheetRows + '</div>' +
      '</div>' +
    '</div>' +
    tabbar('map') +
  '</div>';
}

/* ---------- Экран: поиск ---------- */
function placeRow(p) {
  const ic = p.kind === 'room' ? 'pin' : p.kind === 'building' ? 'building' : 'map';
  return '<button class="list__row list__row--btn" data-action="open-place" data-id="' + p.id + '">' +
    '<span class="mrow__icon" style="--c:#59697c">' + icon(ic, 16) + '</span>' +
    '<span class="list__body"><span class="list__title">' + esc(p.title) + '</span>' +
    '<span class="list__sub">' + esc(p.sub) + '</span></span>' +
    '<span class="list__chev">' + icon('chev-right', 16) + '</span></button>';
}

function searchResultsHtml(q) {
  q = (q || '').trim().toLowerCase();
  if (!q) {
    return '<div class="section-title">Места кампуса</div><div class="list">' + PLACES.slice(0, 5).map(placeRow).join('') + '</div>';
  }
  if (q.length < 3) {
    return '<p class="hint" style="padding:10px 2px">Введите минимум 3 символа — так работает автодополнение (FR-06).</p>';
  }
  const places = PLACES.filter(function (p) { return (p.title + ' ' + p.sub).toLowerCase().indexOf(q) !== -1; });
  const markers = state.markers.filter(function (m) { return m.status === 'published' && m.text.toLowerCase().indexOf(q) !== -1; });
  if (!places.length && !markers.length) {
    return '<div class="empty"><div class="empty__ic">' + icon('search', 20) + '</div>Ничего не найдено.<br>Попробуйте «305», «библиотека» или «концерт».</div>';
  }
  let out = '';
  if (places.length) out += '<div class="section-title">Места</div><div class="list">' + places.map(placeRow).join('') + '</div>';
  if (markers.length) out += '<div class="section-title">Метки</div><div class="list">' + markers.map(markerRow).join('') + '</div>';
  return out;
}

function renderSearchResults() {
  const box = $('#searchResults');
  if (box) box.innerHTML = searchResultsHtml(state.searchQuery);
}

function screenSearch() {
  return '<div class="screen">' +
    '<header class="topbar">' +
      '<button class="icon-btn" data-action="back" aria-label="Назад">' + icon('chev-left', 21) + '</button>' +
      '<div style="flex:1;position:relative;min-width:0">' +
        '<span style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#8a95a3;pointer-events:none">' + icon('search', 16) + '</span>' +
        '<input class="input" id="searchInput" placeholder="Корпус, аудитория, метка" style="padding-left:35px" value="' + esc(state.searchQuery) + '" autocomplete="off">' +
      '</div>' +
      '<button class="textbtn" data-action="back">Отмена</button>' +
    '</header>' +
    '<div class="screen__body" id="searchResults">' + searchResultsHtml(state.searchQuery) + '</div>' +
  '</div>';
}

/* ---------- Экран: фильтры ---------- */
function screenFilters() {
  const f = state.filters;
  const radiusValues = [100, 300, 1000];
  const rIdx = Math.max(0, radiusValues.indexOf(f.radius));
  const results = visibleMarkers();
  const timeOpts = [['all', 'За всё время'], ['1h', '1 час'], ['6h', '6 часов'], ['1d', '1 день']];

  const catHtml = TYPE_KEYS.map(function (k) {
    const on = f.types[k];
    return '<button class="opt' + (on ? ' is-active' : '') + '" data-action="filter-type" data-type="' + k + '">' +
      '<span class="opt__mark">' + (on ? icon('check', 11, 3) : '') + '</span>' + CAT[k].label + '</button>';
  }).join('');

  const timeHtml = timeOpts.map(function (o) {
    return '<button class="chip' + (f.time === o[0] ? ' is-active' : '') + '" data-action="filter-time" data-value="' + o[0] + '">' + o[1] + '</button>';
  }).join('');

  const rows = results.length ? results.slice(0, 5).map(markerRow).join('')
    : '<div class="empty">Под фильтры не подошла ни одна метка.</div>';

  return '<div class="screen">' +
    topbar({ close: true, title: 'Фильтры', right: '<button class="textbtn" data-action="filter-reset">Сбросить</button>' }) +
    '<div class="screen__body">' +
      '<div class="section-title">Категории</div>' +
      '<div class="filter-options">' + catHtml + '</div>' +
      '<div class="section-title">Период</div>' +
      '<div class="chips" style="padding-left:0;padding-right:0">' + timeHtml + '</div>' +
      '<div class="section-title">Радиус: <span style="color:#161b22">' + f.radius + ' м</span></div>' +
      '<input type="range" class="range" id="radiusRange" min="0" max="2" step="1" value="' + rIdx + '" aria-label="Радиус">' +
      '<div class="range-labels"><span>100 м</span><span>300 м</span><span>1 км</span></div>' +
      '<div class="section-title">Сортировка</div>' +
      '<select class="select" id="sortSelect" aria-label="Сортировка">' +
        '<option value="recent"' + (f.sort === 'recent' ? ' selected' : '') + '>Сначала новые</option>' +
        '<option value="top"' + (f.sort === 'top' ? ' selected' : '') + '>Популярные</option>' +
        '<option value="distance"' + (f.sort === 'distance' ? ' selected' : '') + '>По расстоянию</option>' +
      '</select>' +
      '<div class="results-head"><b>Найдено меток</b><span>' + results.length + '</span></div>' +
      '<div class="list">' + rows + '</div>' +
      '<p class="hint">Фильтры комбинируются: тип × период × радиус (FR-13).</p>' +
    '</div>' +
    '<div class="screen__footer">' +
      '<button class="btn btn--secondary" data-action="back" style="flex:0 0 auto">Закрыть</button>' +
      '<button class="btn btn--primary" data-action="apply-filters">Показать на карте</button>' +
    '</div>' +
  '</div>';
}

/* ---------- Экран: новая метка ---------- */
function coords(x, y) {
  if (x == null || y == null) return '—';
  const lat = (55.9320 - (y / 100) * 0.0024).toFixed(4);
  const lon = (37.7890 + (x / 100) * 0.0040).toFixed(4);
  return lat + ', ' + lon;
}

function fieldError(key) {
  const msg = state.draft.errors[key];
  if (!msg) return '';
  return '<div class="field-error">' + icon('alert', 12) + esc(msg) + '</div>';
}

function screenAdd() {
  const d = state.draft;
  const cats = TYPE_KEYS.map(function (k) {
    const c = CAT[k];
    return '<button class="catcard' + (d.type === k ? ' is-active' : '') + '" style="--c:' + c.color + '" data-action="draft-type" data-type="' + k + '">' +
      '<span class="catcard__ic">' + icon(c.icon, 18) + '</span>' + c.label +
      '<small>' + ({ event: 'дата и время', question: 'дедлайн', incident: 'опасно / нет', announcement: 'без доп. полей' })[k] + '</small></button>';
  }).join('');

  let typeBlock = '<p class="hint" style="margin-top:0">Выберите тип метки — от него зависят обязательные поля (FR-10).</p>';
  if (d.type === 'event') {
    typeBlock = '<label class="field"><span>Дата и время события *</span>' +
      '<input class="input' + (d.errors.eventAt ? ' is-invalid' : '') + '" id="eventAt" type="datetime-local" value="' + esc(d.eventAt) + '"></label>' + fieldError('eventAt');
  } else if (d.type === 'question') {
    typeBlock = '<label class="field"><span>Дедлайн ответа *</span>' +
      '<input class="input' + (d.errors.deadline ? ' is-invalid' : '') + '" id="deadline" type="datetime-local" value="' + esc(d.deadline) + '"></label>' + fieldError('deadline');
  } else if (d.type === 'incident') {
    const val = d.dangerous;
    typeBlock = '<div class="field"><span>Это опасно? *</span><div class="seg">' +
      '<button class="' + (val === true ? 'is-active' : '') + '" data-action="incident-danger" data-value="true">Опасно</button>' +
      '<button class="' + (val === false ? 'is-active' : '') + '" data-action="incident-danger" data-value="false">Не опасно</button></div>' +
      fieldError('dangerous') +
      '<p class="hint">Метки об опасных ситуациях попадают на проверку модератору.</p></div>';
  } else if (d.type === 'announcement') {
    typeBlock = '<div class="banner banner--info">' + icon('info', 15) + '<span>Для объявления дополнительных полей нет — достаточно текста и точки.</span></div>';
  }

  const photos = d.photos.map(function (p, i) {
    return '<div class="photo" style="--c1:' + p.c1 + ';--c2:' + p.c2 + '">' + icon('photo', 20) +
      '<button class="photo__x" data-action="remove-photo" data-idx="' + i + '" aria-label="Удалить фото">✕</button></div>';
  }).join('') + (d.photos.length < 5 ?
    '<button class="photo-add" data-action="add-photo">' + icon('plus', 16) + '<span>' + d.photos.length + '/5</span></button>' : '');

  const pinPreview = d.pickX != null
    ? '<span class="pickmap__pin" style="left:' + d.pickX + '%;top:' + d.pickY + '%">' + icon('pin', 34, 2) + '</span>'
    : '<span class="pickmap__pin pickmap__pin--empty" style="left:50%;top:50%">' + icon('pin', 34, 2) + '</span>';

  return '<div class="screen">' +
    topbar({ close: true, title: 'Новая метка', right: '<span class="tag">' + (d.type ? CAT[d.type].label : 'черновик') + '</span>' }) +
    '<div class="screen__body">' +
      '<div class="pickmap" id="pickmap">' +
        '<div class="scene" style="width:200%;height:200%;left:-50%;top:-50%">' + sceneInner() + '</div>' +
        pinPreview +
        '<div class="pickmap__hint" id="pickHint">' + icon('pin', 14) +
          '<span>' + (d.x != null ? esc(d.place) + ' · ' + coords(d.x, d.y) : 'Коснитесь карты, чтобы поставить точку') + '</span></div>' +
      '</div>' +
      fieldError('location') +
      '<div class="section-title">Тип метки</div>' +
      '<div class="catgrid">' + cats + '</div>' + fieldError('type') +
      '<label class="field"><span>Текст метки *</span>' +
        '<textarea class="textarea' + (d.errors.text ? ' is-invalid' : '') + '" id="markerText" maxlength="2000" placeholder="Что происходит? Добавьте детали, чтобы другим было понятно.">' + esc(d.text) + '</textarea>' +
        '<div class="counter"><span id="textCounter">' + d.text.length + '</span>/2000</div></label>' + fieldError('text') +
      '<div class="section-title">Детали типа</div>' + typeBlock +
      '<div class="section-title">Фото · до 5</div>' +
      '<div class="photos">' + photos + '</div>' +
      '<p class="hint">Загрузка имитируется: файл не уходит в сеть, журнал покажет POST /uploads/presign (FR-11).</p>' +
      '<div class="author-chip">' + avatar(state.user, 'sm') + '<span>Публикуется от имени <b>@' + esc(state.user.username) + '</b></span></div>' +
    '</div>' +
    '<div class="screen__footer">' +
      '<button class="btn btn--primary" data-action="publish"' + (!d.type ? ' disabled' : '') + '>Опубликовать</button>' +
    '</div>' +
  '</div>';
}

/* ---------- Экран: карточка метки ---------- */
function commentHtml(cm, isReply) {
  const author = userById(cm.authorId);
  const parent = cm.parentId ? (state.comments[state.markerId] || []).find(function (c) { return c.id === cm.parentId; }) : null;
  return '<div class="comment' + (isReply ? ' comment--reply' : '') + '">' + avatar(author, 'sm') +
    '<div class="comment__body"><div class="comment__head"><b>' + esc(author.display_name) + '</b>' +
      (author.role === 'official' ? '<span class="tag tag--official">Официально</span>' : '') +
      '<span>' + ago(cm.minutesAgo) + '</span></div>' +
      (parent ? '<div class="comment__to">ответ ' + esc(userById(parent.authorId).display_name) + '</div>' : '') +
      '<div class="comment__text">' + esc(cm.text) + '</div></div></div>';
}

function commentsHtml(markerId) {
  const list = state.comments[markerId] || [];
  if (!list.length) return '<p class="hint">Комментариев пока нет — начните обсуждение.</p>';
  const roots = list.filter(function (c) { return !c.parentId; });
  return roots.map(function (root) {
    const replies = list.filter(function (c) { return c.parentId === root.id; });
    return commentHtml(root, false) + replies.map(function (r) { return commentHtml(r, true); }).join('');
  }).join('');
}

function screenDetails() {
  const m = stateMarker();
  if (!m) return screenMap();
  const author = userById(m.authorId);
  const c = CAT[m.type];
  const isAuthor = m.authorId === 'me';
  const isMod = state.user.role === 'moderator';
  const canResolve = m.type === 'question' && !m.resolved && (isAuthor || isMod);
  const count = state.comments[m.id] ? state.comments[m.id].length : 0;

  const statusTag = m.resolved
    ? '<span class="tag tag--announcement">' + icon('check', 11) + 'Решено</span>'
    : '<span class="tag tag--muted">Активна</span>';

  let special = '';
  if (m.type === 'event' && m.eventAt) special = '<div class="stat"><span>Когда</span><b style="font-size:12px">' + fmtDate(m.eventAt) + '</b></div>';
  if (m.type === 'question' && m.deadline) special = '<div class="stat"><span>Дедлайн</span><b style="font-size:12px">' + fmtDate(m.deadline) + '</b></div>';

  return '<div class="screen">' +
    topbar({ back: true, title: 'Метка', right: '<button class="icon-btn" data-action="share" aria-label="Поделиться">' + icon('share', 19) + '</button>' }) +
    '<div class="screen__body">' +
      '<div class="detail-head"><div style="display:flex;gap:6px;flex-wrap:wrap">' + catTag(m.type) + statusTag + '</div>' +
        (isAuthor ? '<span class="tag tag--muted">моя метка</span>' : '') + '</div>' +
      '<h2 class="detail-title">' + esc(m.text) + '</h2>' +
      '<div class="detail-meta">' + avatar(author, 'sm') + '<span><b style="color:#39434f">' + esc(author.display_name) + '</b>' +
        (author.role === 'official' ? ' · <span class="tag tag--official">Официально</span>' : '') + ' · ' + ago(m.minutesAgo) + '</span></div>' +
      (m.status === 'hidden' ? '<div class="banner banner--muted">' + icon('eye', 15) + '<span>Метка скрыта модератором и не видна другим пользователям.</span></div>' : '') +
      (m.type === 'incident' && m.dangerous ? '<div class="banner banner--danger">' + icon('alert', 16) +
        '<span><b>Опасная ситуация.</b> Информация передана в службу кампуса. Не приближайтесь к месту, если это небезопасно.</span></div>' : '') +
      (m.type === 'incident' && m.dangerous === false ? '<div class="banner banner--info">' + icon('info', 15) +
        '<span>Отмечено как неопасное. Автор просит просто обратить внимание.</span></div>' : '') +
      miniMap(m) +
      '<div class="statrow">' +
        '<button class="stat' + (m.liked ? ' is-active' : '') + '" data-action="like">' + icon('thumb', 16) + '<b>' + m.likes + '</b><span>Подтверждений</span></button>' +
        '<div class="stat">' + icon('comment', 16) + '<b>' + count + '</b><span>Комментариев</span></div>' +
        special +
      '</div>' +
      '<div style="display:flex;gap:8px;margin-top:14px">' +
        (canResolve ? '<button class="btn btn--secondary btn--sm" data-action="resolve" style="flex:1">' + icon('check', 15) + 'Отметить решённым</button>' : '') +
        '<button class="btn btn--secondary btn--sm" data-action="report-open" style="flex:1">' + icon('flag', 15) + 'Пожаловаться</button>' +
      '</div>' +
      (isMod ? '<div style="display:flex;gap:8px;margin-top:8px">' +
        '<button class="btn btn--danger btn--sm" data-action="mod-hide-here" style="flex:1">Скрыть метку</button>' +
        '<button class="btn btn--danger btn--sm" data-action="mod-block-here" style="flex:1">Заблокировать автора</button></div>' : '') +
      '<div class="section-title">Комментарии · ' + count + '</div>' +
      '<div class="card" style="padding:6px 12px">' + commentsHtml(m.id) +
        '<div class="composer">' + avatar(state.user, 'sm') +
          '<input class="input" id="commentInput" maxlength="1000" placeholder="Добавить комментарий…">' +
          '<button class="composer__send" data-action="comment-send" aria-label="Отправить">' + icon('send', 16) + '</button>' +
        '</div>' +
      '</div>' +
      '<p class="hint">Ссылка на метку: campus-map.ru/m/' + m.id + ' · доступна только авторизованным (FR-14).</p>' +
    '</div>' +
  '</div>';
}

/* ---------- Экран: уведомления ---------- */
function screenNotifications() {
  const unread = unreadCount();
  const rows = state.notifications.length ? state.notifications.map(function (n) {
    return '<button class="notif' + (n.unread ? '' : ' is-read') + '" data-action="notif-open" data-id="' + n.id + '">' +
      '<span class="notif__ic" style="--c:' + n.color + '">' + icon(n.icon, 17) + '</span>' +
      '<span class="notif__body"><span class="notif__title">' + esc(n.title) + '</span>' +
      '<span class="notif__sub">' + esc(n.sub) + '</span>' +
      '<span class="notif__time">' + ago(n.minutesAgo) + '</span></span>' +
      (n.unread ? '<span class="notif__dot"></span>' : '') + '</button>';
  }).join('') : '<div class="empty"><div class="empty__ic">' + icon('bell', 20) + '</div>Пока тихо. Новые метки и ответы появятся здесь.</div>';

  return '<div class="screen">' +
    '<header class="topbar"><span style="width:38px"></span><div class="topbar__title">Уведомления</div>' +
      '<div class="topbar__right"><button class="textbtn" data-action="notif-read-all"' + (unread ? '' : ' disabled style="opacity:.4"') + '>Прочитать</button></div></header>' +
    '<div class="screen__body" style="padding-top:2px">' +
      '<p class="hint" style="margin:4px 2px 10px">' + (unread ? unread + ' непрочитанных · обновления приходят по WebSocket' : 'Все уведомления прочитаны') + '</p>' +
      '<div class="card" style="padding:0 6px">' + rows + '</div>' +
      '<p class="hint">Новые метки, ответы и решения модерации — события marker.created, comment.created, notification.mention.</p>' +
    '</div>' + tabbar('notifications') +
  '</div>';
}

/* ---------- Экран: профиль ---------- */
function screenProfile() {
  const u = state.user;
  const pending = state.reports.length;
  const roleLabel = u.role === 'moderator' ? 'Модератор' : u.role === 'official' ? 'Официальный представитель' : 'Студент';
  const roleClass = u.role === 'moderator' ? ' role-badge--mod' : u.role === 'official' ? ' role-badge--official' : '';
  const priv = [
    ['show_faculty', 'Показывать факультет'],
    ['show_course', 'Показывать курс'],
    ['show_activity', 'Показывать статус активности']
  ].map(function (p) {
    const on = state.privacy[p[0]];
    return '<div class="list__row"><div class="list__body"><div class="list__title">' + p[1] + '</div>' +
      '<div class="list__sub">Скрытые поля не попадают в публичный API (FR-04)</div></div>' +
      '<button class="switch' + (on ? ' is-on' : '') + '" data-action="privacy-toggle" data-key="' + p[0] + '" role="switch" aria-checked="' + on + '" aria-label="' + p[1] + '"></button></div>';
  }).join('');

  return '<div class="screen">' +
    '<header class="topbar"><span style="width:38px"></span><div class="topbar__title">Профиль</div><div class="topbar__right"></div></header>' +
    '<div class="screen__body">' +
      '<div class="profile-card">' + avatar(u, 'lg') +
        '<div><h2>' + esc(u.display_name) + '</h2><div class="handle">@' + esc(u.username) + '</div>' +
        '<div class="badges"><span class="tag tag--muted">' + (u.course ? u.course + ' курс' : 'сотрудник') + '</span>' +
        '<span class="tag tag--muted">' + esc(u.faculty || '—') + '</span></div></div></div>' +
      '<div class="list">' +
        '<div class="list__row"><div class="list__body"><div class="list__title">Роль в системе</div>' +
          '<div class="list__sub">В MVP назначает администратор (FR-18)</div></div>' +
          '<span class="role-badge' + roleClass + '">' + icon('shield', 12) + roleLabel + '</span></div>' +
      '</div>' +
      '<div class="section-title">Демо-переключатель роли</div>' +
      '<div class="seg">' +
        '<button class="' + (u.role === 'student' ? 'is-active' : '') + '" data-action="set-role" data-role="student">Студент</button>' +
        '<button class="' + (u.role === 'moderator' ? 'is-active' : '') + '" data-action="set-role" data-role="moderator">Модератор</button>' +
      '</div>' +
      '<div class="section-title">Приватность</div>' +
      '<div class="list">' + priv + '</div>' +
      '<div class="section-title">Аккаунт</div>' +
      '<div class="list">' +
        (u.role === 'moderator' ? '<button class="list__row list__row--btn" data-action="goto-moderation">' +
          '<span class="mrow__icon" style="--c:#2f80ed">' + icon('shield', 17) + '</span>' +
          '<span class="list__body"><span class="list__title">Панель модерации</span>' +
          '<span class="list__sub">' + pending + ' жалоб в очереди</span></span>' +
          '<span class="list__chev">' + icon('chev-right', 16) + '</span></button>' : '') +
        '<button class="list__row list__row--btn" data-action="sessions"><span class="mrow__icon" style="--c:#59697c">' + icon('globe', 17) + '</span>' +
          '<span class="list__body"><span class="list__title">Активные сессии</span><span class="list__sub">Устройства и входы</span></span>' +
          '<span class="list__chev">' + icon('chev-right', 16) + '</span></button>' +
        '<button class="list__row list__row--btn" data-action="logout"><span class="mrow__icon" style="--c:#eb5757">' + icon('logout', 17) + '</span>' +
          '<span class="list__body"><span class="list__title" style="color:#c93b3b">Выйти</span><span class="list__sub">POST /auth/logout</span></span></button>' +
      '</div>' +
      '<p class="hint">Прототип на mock-данных: изменения живут только до перезагрузки страницы.</p>' +
    '</div>' + tabbar('profile') +
  '</div>';
}

/* ---------- Экран: модерация ---------- */
function screenModeration() {
  const cards = state.reports.map(function (r) {
    const m = state.markers.find(function (x) { return x.id === r.markerId; });
    if (!m) return '';
    const rep = userById(r.reporterId);
    return '<div class="report">' +
      '<div class="report__top"><span class="tag tag--incident">' + esc(REASONS[r.reason] || r.reason) + '</span>' +
        '<span class="tag tag--muted">' + r.count + ' жалоб</span></div>' +
      '<div class="report__text"><b>' + CAT[m.type].label + ':</b> ' + esc(m.text) + '</div>' +
      '<div class="report__meta">Автор: ' + esc(userById(m.authorId).display_name) + ' · жалуется @' + esc(rep.username) + ' · ' + ago(r.minutesAgo) +
        (r.autoHidden ? ' · скрыто автоматически' : '') + '</div>' +
      '<div class="report__actions">' +
        '<button class="btn btn--secondary btn--sm" data-action="mod-approve" data-id="' + r.id + '">Одобрить</button>' +
        '<button class="btn btn--primary btn--sm" data-action="mod-hide" data-id="' + r.id + '">Скрыть</button>' +
        '<button class="btn btn--danger btn--sm" data-action="mod-block" data-id="' + r.id + '">Блок</button>' +
      '</div></div>';
  }).join('');

  const audit = state.audit.length ? state.audit.map(function (a) {
    const label = { hide: 'Скрытие', approve: 'Одобрение', delete: 'Удаление', block: 'Блокировка' }[a.action] || a.action;
    return '<div class="audit">' + icon('shield', 15) + '<div><b>' + label + '</b> · ' + esc(a.target) +
      '<div style="color:#929dab;margin-top:2px">' + esc(userById(a.moderatorId).display_name) + ' · ' + ago(a.minutesAgo) + '</div></div></div>';
  }).join('') : '<p class="hint">Действий пока нет.</p>';

  return '<div class="screen">' +
    topbar({ back: true, title: 'Модерация', right: '<span class="tag">' + state.reports.length + ' в очереди</span>' }) +
    '<div class="screen__body">' +
      (cards || '<div class="empty"><div class="empty__ic">' + icon('check', 20) + '</div>Очередь пуста — все жалобы рассмотрены.</div>') +
      '<div class="section-title">Журнал действий</div>' +
      '<div class="card" style="padding:6px 12px">' + audit + '</div>' +
      '<p class="hint">Каждое действие пишется в аудит-лог: кто, что, когда, причина (FR-18, NFR-05).</p>' +
    '</div>' +
  '</div>';
}

/* ---------- Модальное окно жалобы ---------- */
function modalHtml() {
  if (!state.modal || state.modal.type !== 'report') return '';
  const selected = state.modal.reason;
  const reasons = Object.keys(REASONS).map(function (k) {
    return '<button class="reason' + (selected === k ? ' is-active' : '') + '" data-action="report-reason" data-reason="' + k + '">' +
      '<span class="reason__check">' + (selected === k ? icon('check', 11, 3) : '') + '</span>' + REASONS[k] + '</button>';
  }).join('');

  return '<div class="modal" data-action="modal-backdrop">' +
    '<div class="modal__sheet" role="dialog" aria-modal="true" aria-label="Жалоба на метку">' +
      '<div class="modal__head"><h3>Пожаловаться</h3>' +
        '<button class="icon-btn" data-action="modal-close" aria-label="Закрыть">' + icon('x', 18) + '</button></div>' +
      '<p class="hint" style="margin-top:4px">Выберите причину — жалоба уйдёт в очередь модерации (FR-17).</p>' +
      '<div class="reasons">' + reasons + '</div>' +
      '<button class="btn btn--primary" data-action="report-submit"' + (selected ? '' : ' disabled') + '>Отправить жалобу</button>' +
      '<p class="fineprint" style="margin-top:10px">Повторная жалоба на тот же объект вернёт 409 ALREADY_REPORTED. Три жалобы автоматически скрывают метку.</p>' +
    '</div></div>';
}

/* ---------- Действия ---------- */
function openMarker(id) {
  const m = state.markers.find(function (x) { return x.id === id; });
  if (!m) return;
  if (state.screen !== 'details') state.backTo = state.screen;
  state.markerId = id;
  state.screen = 'details';
  state.modal = null;
  logApi('GET', '/markers/' + id, 200);
  render();
}

function authError(msg) {
  const el = $('#authError');
  if (!el) return;
  el.hidden = false;
  el.innerHTML = icon('alert', 12) + esc(msg);
}

function publish() {
  const d = state.draft;
  const errors = {};
  if (!d.type) errors.type = 'Выберите тип метки';
  if (!d.text.trim()) errors.text = 'Добавьте текст метки';
  if (d.x == null) errors.location = 'Укажите точку на карте';
  if (d.type === 'event' && !d.eventAt) errors.eventAt = 'Укажите дату и время события';
  if (d.type === 'question' && !d.deadline) errors.deadline = 'Укажите дедлайн ответа';
  if (d.type === 'incident' && d.dangerous == null) errors.dangerous = 'Отметьте, опасно ли это';

  if (Object.keys(errors).length) {
    d.errors = errors;
    logApi('POST', '/markers', 422);
    render();
    const body = $('.screen__body');
    if (body) body.scrollTop = 0;
    return;
  }

  const m = {
    id: 'm' + (state.nextMarker++),
    type: d.type,
    text: d.text.trim(),
    authorId: 'me',
    minutesAgo: 0,
    x: d.x, y: d.y,
    place: nearestPlace(d.x, d.y),
    likes: 0, liked: false, commentsCount: 0,
    eventAt: d.eventAt || null,
    deadline: d.deadline || null,
    dangerous: d.dangerous,
    resolved: false, status: 'published',
    photos: d.photos.length, reports: 0,
    dist: Math.round(Math.hypot(d.x - 50, d.y - 60) * 8),
    isNew: true
  };
  state.markers.unshift(m);
  state.comments[m.id] = [];
  state.draft = emptyDraft();
  logApi('POST', '/markers', 201);
  logApi('WS', 'marker.created', 101);
  state.markerId = m.id;
  state.backTo = 'map';
  state.screen = 'details';
  render();
  showToast('Метка опубликована');
  setTimeout(function () { m.isNew = false; }, 7000);
}

function toggleLike() {
  const m = stateMarker();
  if (!m) return;
  m.liked = !m.liked;
  m.likes += m.liked ? 1 : -1;
  logApi(m.liked ? 'POST' : 'DELETE', '/markers/' + m.id + '/likes', m.liked ? 201 : 204);
  render();
}

function sendComment() {
  const input = $('#commentInput');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  const m = stateMarker();
  if (!m) return;
  if (!state.comments[m.id]) state.comments[m.id] = [];
  state.comments[m.id].push({ id: 'c' + (state.nextComment++), authorId: 'me', text: text, minutesAgo: 0, parentId: null });
  m.commentsCount += 1;
  logApi('POST', '/markers/' + m.id + '/comments', 201);
  logApi('WS', 'comment.created', 101);
  render();
  showToast('Комментарий добавлен');
}

function resolveMarker() {
  const m = stateMarker();
  if (!m) return;
  m.resolved = true;
  logApi('POST', '/markers/' + m.id + '/resolve', 200);
  logApi('WS', 'marker.resolved', 101);
  render();
  showToast('Вопрос отмечен как решённый');
}

function submitReport() {
  if (!state.modal || !state.modal.reason) return;
  const m = stateMarker();
  if (!m) return;
  m.reports = (m.reports || 0) + 1;
  logApi('POST', '/reports', 201);
  state.modal = null;
  if (m.reports >= 3 && m.status === 'published') {
    m.status = 'hidden';
    logApi('WS', 'marker.hidden', 101);
    showToast('3 жалобы: метка скрыта до решения модератора');
  } else {
    showToast('Жалоба отправлена модератору');
  }
  render();
}

function moderationAction(id, action) {
  const r = state.reports.find(function (x) { return x.id === id; });
  if (!r) return;
  const m = state.markers.find(function (x) { return x.id === r.markerId; });
  if (action === 'hide' && m) m.status = 'hidden';
  state.reports = state.reports.filter(function (x) { return x.id !== id; });
  state.audit.unshift({
    id: 'a' + Date.now(),
    action: action,
    target: m ? '«' + m.text.slice(0, 46) + (m.text.length > 46 ? '…' : '') + '»' : '—',
    moderatorId: 'me',
    minutesAgo: 0
  });
  logApi('POST', '/moderation/actions', 201);
  if (action === 'hide') logApi('WS', 'marker.hidden', 101);
  render();
  showToast(action === 'approve' ? 'Жалоба отклонена' : action === 'hide' ? 'Метка скрыта' : 'Автор заблокирован');
}

function pushNotification(n) {
  state.notifications.unshift({
    id: 'n' + Date.now() + Math.floor(Math.random() * 1000),
    kind: n.kind, icon: n.icon, color: n.color,
    title: n.title, sub: n.sub, minutesAgo: 0,
    markerId: n.markerId, unread: true
  });
}

/* ---------- Обработка кликов ---------- */
function onClick(e) {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const action = t.getAttribute('data-action');

  if (action === 'modal-backdrop') {
    if (e.target === t) { state.modal = null; render(); }
    return;
  }

  switch (action) {
    case 'goto': {
      const screen = t.getAttribute('data-screen');
      if (screen === 'login') {
        state.screen = 'login'; state.isAuth = false; state.backTo = null; state.modal = null; render(); return;
      }
      if (screen === 'register') { state.screen = 'register'; state.backTo = 'login'; state.modal = null; render(); return; }
      if (screen === 'details') state.markerId = state.markerId || 'm1';
      go(screen);
      if (screen === 'map') logApi('GET', '/markers?near=55.9308,37.7913&radius=' + state.filters.radius, 200);
      break;
    }
    case 'tab': {
      const target = t.getAttribute('data-tab');
      state.screen = target;
      state.backTo = null;
      state.modal = null;
      if (target === 'map') logApi('GET', '/markers?near=55.9308,37.7913&radius=' + state.filters.radius, 200);
      if (target === 'notifications') logApi('GET', '/notifications?unread_only=false', 200);
      if (target === 'profile') logApi('GET', '/users/me', 200);
      render();
      break;
    }
    case 'login': {
      const u = $('#loginUser'), p = $('#loginPass');
      const username = u ? u.value.trim() : '';
      const pass = p ? p.value : '';
      if (!username) { authError('Введите username'); logApi('POST', '/auth/login', 422); return; }
      if (pass.length < 8) { authError('Пароль — от 8 до 72 символов (FR-02)'); logApi('POST', '/auth/login', 422); return; }
      state.user = Object.assign({}, USERS.me, { username: username, display_name: username === 'ivan_p' ? 'Иван Петров' : username });
      state.isAuth = true;
      logApi('POST', '/auth/login', 200);
      go('map');
      showToast('Вы вошли как @' + username);
      break;
    }
    case 'goto-register':
      state.screen = 'register'; state.backTo = 'login'; render(); break;
    case 'goto-login':
      state.screen = 'login'; state.backTo = null; render(); break;
    case 'register': {
      const u = $('#regUser'), n = $('#regName'), p = $('#regPass');
      const username = u ? u.value.trim() : '';
      if (!/^[a-z0-9._-]{3,32}$/i.test(username)) { authError('Username: 3–32 символа, латиница, цифры, . _ -'); logApi('POST', '/auth/register', 422); return; }
      if (!p || p.value.length < 8) { authError('Пароль — от 8 до 72 символов'); logApi('POST', '/auth/register', 422); return; }
      state.user = Object.assign({}, USERS.me, { username: username, display_name: (n && n.value.trim()) || username });
      state.isAuth = true;
      logApi('POST', '/auth/register', 201);
      go('map');
      showToast('Аккаунт создан, добро пожаловать!');
      break;
    }
    case 'logout':
      logApi('POST', '/auth/logout', 204);
      state.user = Object.assign({}, USERS.me);
      state.isAuth = false;
      state.screen = 'login';
      state.backTo = null;
      render();
      break;
    case 'back':
      back();
      break;
    case 'search-open':
      state.searchQuery = '';
      go('search', 'map');
      break;
    case 'open-marker':
      openMarker(t.getAttribute('data-id'));
      break;
    case 'open-place': {
      const p = PLACES.find(function (x) { return x.id === t.getAttribute('data-id'); });
      if (!p) return;
      logApi('GET', '/search?q=' + encodeURIComponent(p.title), 200);
      go('map');
      showToast('Карта центрирована: ' + p.title);
      break;
    }
    case 'filters-open':
      go('filters', 'map');
      break;
    case 'fab-add':
      go('add', 'map');
      break;
    case 'toggle-sheet':
      state.sheetOpen = !state.sheetOpen;
      render();
      break;
    case 'locate':
      showToast('Геопозиция обновлена (mock): 55.9308, 37.7913');
      break;
    case 'chip': {
      const type = t.getAttribute('data-type');
      if (type === 'all') {
        TYPE_KEYS.forEach(function (k) { state.filters.types[k] = true; });
      } else {
        TYPE_KEYS.forEach(function (k) { state.filters.types[k] = (k === type); });
      }
      logApi('GET', '/markers?type=' + (type === 'all' ? 'event,question,incident,announcement' : type), 200);
      render();
      break;
    }
    case 'filter-type': {
      const type = t.getAttribute('data-type');
      state.filters.types[type] = !state.filters.types[type];
      render();
      break;
    }
    case 'filter-time':
      state.filters.time = t.getAttribute('data-value');
      render();
      break;
    case 'filter-reset':
      state.filters = { types: { event: true, question: true, incident: true, announcement: true }, time: 'all', radius: 300, sort: 'recent' };
      render();
      showToast('Фильтры сброшены');
      break;
    case 'apply-filters': {
      const n = visibleMarkers().length;
      logApi('GET', '/markers?type=' + TYPE_KEYS.filter(function (k) { return state.filters.types[k]; }).join(',') + '&sort=' + state.filters.sort, 200);
      go('map');
      showToast('Показано меток: ' + n);
      break;
    }
    case 'draft-type': {
      state.draft.type = t.getAttribute('data-type');
      delete state.draft.errors.type;
      render();
      break;
    }
    case 'incident-danger':
      state.draft.dangerous = t.getAttribute('data-value') === 'true';
      delete state.draft.errors.dangerous;
      render();
      break;
    case 'add-photo': {
      if (state.draft.photos.length >= 5) { showToast('Максимум 5 фото'); return; }
      const pairs = [['#8fb0d8', '#5b7fa8'], ['#c8b3e0', '#8f74b8'], ['#d8c3a5', '#a8895f'], ['#a9cdb5', '#6d9c7d'], ['#d8adad', '#a86f6f']];
      const pair = pairs[state.draft.photos.length % pairs.length];
      state.draft.photos.push({ c1: pair[0], c2: pair[1] });
      logApi('POST', '/uploads/presign', 201);
      render();
      showToast('Фото прикреплено (mock, ' + state.draft.photos.length + '/5)');
      break;
    }
    case 'remove-photo':
      state.draft.photos.splice(Number(t.getAttribute('data-idx')), 1);
      render();
      break;
    case 'publish':
      publish();
      break;
    case 'like':
      toggleLike();
      break;
    case 'comment-send':
      sendComment();
      break;
    case 'resolve':
      resolveMarker();
      break;
    case 'report-open':
      state.modal = { type: 'report', targetId: state.markerId, reason: null };
      logApi('GET', '/markers/' + state.markerId, 200);
      render();
      break;
    case 'report-reason':
      state.modal.reason = t.getAttribute('data-reason');
      render();
      break;
    case 'report-submit':
      submitReport();
      break;
    case 'modal-close':
      state.modal = null;
      render();
      break;
    case 'share':
      logApi('GET', '/markers/' + state.markerId, 200);
      if (navigator.clipboard) navigator.clipboard.writeText('https://campus-map.ru/m/' + state.markerId).catch(function () {});
      showToast('Ссылка на метку скопирована');
      break;
    case 'notif-open': {
      const n = state.notifications.find(function (x) { return x.id === t.getAttribute('data-id'); });
      if (!n) return;
      n.unread = false;
      logApi('POST', '/notifications/' + n.id + '/read', 204);
      if (n.markerId) openMarker(n.markerId);
      else { render(); }
      break;
    }
    case 'notif-read-all':
      state.notifications.forEach(function (n) { n.unread = false; });
      logApi('POST', '/notifications/read-all', 204);
      render();
      showToast('Все уведомления прочитаны');
      break;
    case 'privacy-toggle': {
      const key = t.getAttribute('data-key');
      state.privacy[key] = !state.privacy[key];
      logApi('PATCH', '/users/me', 200);
      render();
      showToast('Настройки приватности сохранены');
      break;
    }
    case 'set-role': {
      const role = t.getAttribute('data-role');
      state.user.role = role;
      logApi('PATCH', '/users/me', 200);
      render();
      showToast(role === 'moderator' ? 'Демо: включена роль модератора' : 'Демо: роль студента');
      break;
    }
    case 'goto-moderation':
      if (state.user.role !== 'moderator') { showToast('Доступно только модератору'); return; }
      logApi('GET', '/moderation/queue?status=pending', 200);
      go('moderation', 'profile');
      break;
    case 'mod-approve':
      moderationAction(t.getAttribute('data-id'), 'approve');
      break;
    case 'mod-hide':
      moderationAction(t.getAttribute('data-id'), 'hide');
      break;
    case 'mod-block':
      moderationAction(t.getAttribute('data-id'), 'block');
      break;
    case 'mod-hide-here': {
      const m = stateMarker();
      if (!m) return;
      m.status = 'hidden';
      state.audit.unshift({ id: 'a' + Date.now(), action: 'hide', target: '«' + m.text.slice(0, 46) + '»', moderatorId: 'me', minutesAgo: 0 });
      logApi('POST', '/moderation/actions', 201);
      logApi('WS', 'marker.hidden', 101);
      render();
      showToast('Метка скрыта');
      break;
    }
    case 'mod-block-here': {
      const m = stateMarker();
      if (!m) return;
      state.audit.unshift({ id: 'a' + Date.now(), action: 'block', target: userById(m.authorId).display_name, moderatorId: 'me', minutesAgo: 0 });
      logApi('POST', '/moderation/actions', 201);
      render();
      showToast('Автор заблокирован');
      break;
    }
    case 'sessions':
      showToast('2 активные сессии · это демо');
      break;
    case 'reset-demo':
      location.reload();
      break;
  }
}

/* ---------- Ввод и выбор ---------- */
function onInput(e) {
  const t = e.target;
  if (t.id === 'searchInput') {
    state.searchQuery = t.value;
    renderSearchResults();
  } else if (t.id === 'markerText') {
    state.draft.text = t.value;
    const counter = $('#textCounter');
    if (counter) counter.textContent = t.value.length;
    if (state.draft.errors.text) {
      state.draft.errors.text = null;
      t.classList.remove('is-invalid');
    }
  }
}

function onChange(e) {
  const t = e.target;
  if (t.id === 'radiusRange') {
    state.filters.radius = [100, 300, 1000][Number(t.value)] || 300;
    render();
    logApi('GET', '/markers?near=55.9308,37.7913&radius=' + state.filters.radius, 200);
  } else if (t.id === 'sortSelect') {
    state.filters.sort = t.value;
    render();
  } else if (t.id === 'eventAt') {
    state.draft.eventAt = t.value;
    delete state.draft.errors.eventAt;
  } else if (t.id === 'deadline') {
    state.draft.deadline = t.value;
    delete state.draft.errors.deadline;
  }
}

/* ---------- Выбор точки на карте ---------- */
function onPickMap(e) {
  if (state.screen !== 'add') return;
  const map = e.target.closest('#pickmap');
  if (!map) return;
  const r = map.getBoundingClientRect();
  const fx = Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width));
  const fy = Math.min(0.98, Math.max(0.02, (e.clientY - r.top) / r.height));
  const S = 2;
  const sx = (fx - 0.5 + S * 0.5) / S;
  const sy = (fy - 0.5 + S * 0.5) / S;
  state.draft.x = Math.round(sx * 1000) / 10;
  state.draft.y = Math.round(sy * 1000) / 10;
  state.draft.pickX = Math.round(fx * 1000) / 10;
  state.draft.pickY = Math.round(fy * 1000) / 10;
  state.draft.place = nearestPlace(state.draft.x, state.draft.y);
  delete state.draft.errors.location;
  render();
}

/* ---------- Realtime-симуляция ---------- */
function scheduleRealtime() {
  setTimeout(function () {
    if (!state) return;
    const m = {
      id: 'm' + (state.nextMarker++), type: 'announcement',
      text: 'Кофе-поинт у корпуса Б снова работает', authorId: 'anna',
      minutesAgo: 0, x: 73, y: 24, place: 'Корпус Б',
      likes: 0, liked: false, commentsCount: 0,
      eventAt: null, deadline: null, dangerous: null,
      resolved: false, status: 'published', photos: 0, reports: 0,
      dist: 130, isNew: true
    };
    state.markers.unshift(m);
    state.comments[m.id] = [];
    pushNotification({ kind: 'marker', icon: 'info', color: '#27ae60', title: 'Новая метка: Кофе-поинт', sub: 'Корпус Б · только что', markerId: m.id });
    logApi('WS', 'marker.created', 101);
    if (state.screen === 'map' || state.screen === 'notifications' || state.screen === 'filters') render();
    if (state.isAuth) showToast('Новая метка: «Кофе-поинт у корпуса Б»');
    setTimeout(function () { m.isNew = false; }, 7000);
  }, 9000);

  setTimeout(function () {
    if (!state) return;
    const target = state.markers.find(function (m) { return m.id === 'm1'; });
    if (!target) return;
    if (!state.comments.m1) state.comments.m1 = [];
    state.comments.m1.push({ id: 'c' + (state.nextComment++), authorId: 'anna', text: 'Возьмите пледы, вечером будет прохладно.', minutesAgo: 0, parentId: null });
    target.commentsCount = (target.commentsCount || 0) + 1;
    pushNotification({ kind: 'comment', icon: 'comment', color: '#2f80ed', title: 'Ответ: Campus Concert', sub: '«Возьмите пледы…» · Анна К.', markerId: 'm1' });
    logApi('WS', 'comment.created', 101);
    if (state.screen === 'map' || state.screen === 'notifications' || state.screen === 'filters' || state.screen === 'details') render();
    if (state.isAuth) showToast('Анна К. ответила в «Campus Concert»');
  }, 22000);
}

/* ---------- Клавиатура ---------- */
function onKeyDown(e) {
  if (e.key === 'Escape') {
    if (state.modal) { state.modal = null; render(); }
    else if (state.screen === 'search' || state.screen === 'add' || state.screen === 'filters' || state.screen === 'details' || state.screen === 'moderation') back();
    return;
  }
  if (e.key !== 'Enter') return;
  const t = e.target;
  if (t.id === 'loginPass' || t.id === 'loginUser') { e.preventDefault(); const b = $('[data-action="login"]'); if (b) b.click(); }
  else if (t.id === 'regPass' || t.id === 'regName' || t.id === 'regUser') { e.preventDefault(); const b = $('[data-action="register"]'); if (b) b.click(); }
  else if (t.id === 'commentInput') { e.preventDefault(); sendComment(); }
}

/* ---------- Старт ---------- */
resetState();
render();
logApi('GET', '/markers?near=55.9308,37.7913&radius=300', 200);

document.addEventListener('click', onClick);
document.addEventListener('click', onPickMap);
document.addEventListener('input', onInput);
document.addEventListener('change', onChange);
document.addEventListener('keydown', onKeyDown);
scheduleRealtime();


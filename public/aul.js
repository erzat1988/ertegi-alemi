// Ертегі ауылы: бәрі ауылдың ішінде. Ертегі үйі, оқу, тест, ауызша жауап, нәтиже, үй тұрғызу,
// ойындар, құрмет төбесі, қонаққа шақыру. 3D көрініс aul3d.js-те (WebGL болмаса, батырмалар бәрібір жұмыс істейді).
// API кілті мұнда жоқ: ЖИ сұраулары мен ұпай есебі тек серверде.

import { playGame } from './games.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Бұрынғы автоматты аттардың («Батыл Бота 43») санын ғана қысқартамыз; бала өзі жазған атқа тимейміз
const short = (n) => String(n).replace(/^(\p{L}+ \p{L}+) [1-9]\d$/u, '$1');
const MAX_REC_SECONDS = 90;
function el(tag, cls, text, attrs = {}) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) { if (k === 'on') e.onclick = v; else e.setAttribute(k, v); }
  return e;
}

async function api(path, opts = {}) {
  const init = { method: opts.method || (opts.json || opts.body ? 'POST' : 'GET'), headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (init.method !== 'GET') init.headers['X-Ertegi'] = '1';
  if (opts.json) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.json); }
  if (opts.body) init.body = opts.body;
  let r;
  try { r = await fetch(path, init); } catch { throw new Error('Байланыс үзілді. Интернетті тексеріп, қайта көр.'); }
  if (r.status === 401) { location.href = '/#/welcome'; throw new Error('auth'); }
  let data = {};
  try { data = await r.json(); } catch { /* бос жауап */ }
  if (!r.ok) { const e = new Error(data.error || 'Байланыс үзілді. Қайта көр.'); e.data = data; throw e; }
  return data;
}

// Құрылғыда тек ыңғайлылық үшін: қаріп өлшемі, ашық тест, ауызша жауаптың жобасы
const LKEY = 'ertegi-aul:local';
let L = {};
try { L = JSON.parse(localStorage.getItem(LKEY)) || {}; } catch { L = {}; }
const saveL = () => { try { localStorage.setItem(LKEY, JSON.stringify(L)); } catch { /* жеке режим */ } };
L.font = L.font || 21; L.drafts = L.drafts || {};

// ------------------------------------------------------------ Күй
let V = null;              // /api/village
let ME = null;             // /api/me
let CONFIG = { demo: true };
let STORIES = [];          // жарияланған ертегілер
const storyCache = new Map();
const P = {};              // storyId -> прогресс
let view = null;           // 3D (болмаса null)

const part = (id) => V.parts.find((p) => p.id === id);
const game = (id) => V.games.find((g) => g.id === id);
const myHome = () => V.homes.find((h) => h.me);
const doneCount = () => Object.values(P).filter((p) => p.completed).length;
function buildable() { return (V.me.buildable || []).map(part).filter(Boolean); }
const canBuild = () => buildable().some((p) => p.cost <= V.me.balance);
const gameOpen = (g) => V.me.games.includes(g.id);

function setProgress(list) {
  for (const k of Object.keys(P)) delete P[k];
  for (const p of list) P[p.storyId] = p;
}
async function refreshMe() { ME = await api('/api/me'); setProgress(ME.progress); }

// ------------------------------------------------------------ Ою санағышы
let shown = 0;
function drawOrn(animate) {
  const target = V.me.balance;
  if (!animate || reduce) { shown = target; $('ornNum').textContent = target; return; }
  const from = shown, t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 700); shown = Math.round(from + (target - from) * k);
    $('ornNum').textContent = shown; if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  $('orn').classList.remove('bump'); void $('orn').offsetWidth; $('orn').classList.add('bump');
}
// «+N ою» белгісі санағышқа ұшады
function fly(text, fromEl) {
  const f = el('div', 'fly', text);
  const r = fromEl ? fromEl.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  f.style.left = `${r.left + r.width / 2 - 30}px`; f.style.top = `${r.top + r.height / 2 - 14}px`;
  document.body.append(f);
  const o = $('orn').getBoundingClientRect();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    f.style.transform = `translate(${o.left - r.left - r.width / 2 + 30}px, ${o.top - r.top - r.height / 2 + 6}px) scale(.7)`;
    f.style.opacity = '0.2';
  }));
  setTimeout(() => f.remove(), reduce ? 400 : 1000);
}

// ------------------------------------------------------------ Қарлығаш
let guideMuted = false;
function guide(text, force) {
  if (guideMuted && !force) return;
  $('guideText').textContent = text; $('guide').classList.remove('hide');
}
$('guideClose').onclick = () => { $('guide').classList.add('hide'); guideMuted = true; };
function guideDefault() {
  const nb = buildable().find((p) => p.cost <= V.me.balance);
  if (nb) guide(`${nb.name} орнатуға оюың жетті! «Менің үйім» батырмасын басып, өзің орнат.`, true);
  else if (!doneCount()) guide('Сәлем! Мен Қарлығашпын. Ертегі үйіне барып, бір ертегі таңда!');
  else {
    const nx = buildable()[0];
    guide(nx ? `${nx.name} орнату үшін тағы ${nx.cost - V.me.balance} ою керек. Ертегі үйіне барып оқы!` : 'Киіз үйің толық дайын! Енді досыңды қонаққа шақыр.');
  }
}

// ------------------------------------------------------------ Хабар
let toastTimer = 0;
const toastQueue = [];
function toast(text, ms = 2600) { toastQueue.push([text, ms]); if (toastQueue.length === 1) nextToast(); }
function nextToast() {
  const item = toastQueue[0]; if (!item) return;
  const t = $('toast'); t.textContent = item[0]; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); setTimeout(() => { toastQueue.shift(); nextToast(); }, 250); }, item[1]);
}

// ------------------------------------------------------------ Парақша
let lastFocus = null;
function openSheet(title, build) {
  if (onSheetClose) { const f = onSheetClose; onSheetClose = null; f(); }
  lastFocus = document.activeElement;
  const box = $('sheetIn'); box.textContent = '';
  const head = el('div', 'sheet-head'); head.append(el('h2', null, title, { id: 'sheetTitle' }), el('button', 'close', '×', { 'aria-label': 'Жабу', on: closeSheet }));
  box.append(head); build(box);
  $('sheet').hidden = false; box.querySelector('.close').focus();
}
let onSheetClose = null;
function closeSheet() {
  $('sheet').hidden = true; if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  const f = onSheetClose; onSheetClose = null; if (f) f();
}
$('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
const sheetOpen = () => !$('sheet').hidden;

// ------------------------------------------------------------ Ертегі үйі
const AGES = ['7–9 жас', '8–10 жас', '9–11 жас'];
let inLibrary = false;
let libQuery = '';
function storyState(s) {
  const p = P[s.id];
  if (!p) return 'new';
  if (p.readComplete && !p.completed) return 'quiz';
  if (p.inProgress && !p.completed) return 'reading';
  if (p.completed && p.inProgress && p.page > 0) return 'rereading';
  return p.completed ? 'done' : 'reading';
}
function coverButton(s) {
  const p = P[s.id], st = storyState(s);
  const c = el('button', 'cover', null, { on: () => { closeSheet(); openStory(s.id); } });
  const art = el('div', 'art', null, { 'aria-hidden': 'true' });
  art.append(el('img', null, null, { src: s.cover, alt: '', loading: 'lazy', width: '160', height: '100' }));
  c.append(art, el('b', null, s.title), el('small', null, `${s.age} · ${s.minutes} мин`));
  if (st === 'quiz') c.append(el('span', 'cont', 'Тест күтіп тұр'));
  else if (st === 'reading' || st === 'rereading') c.append(el('span', 'cont', `Оқуды жалғастыру · ${p.page + 1}/${s.pageCount}`));
  else if (st === 'done') c.append(el('span', 'best', `${p.bestPoints} / 100 ою`));
  else c.append(el('small', null, 'Жаңа ертегі'));
  return c;
}
function libraryList(box, filter, again, limit = 24) {
  const done = doneCount();
  box.append(el('p', 'note', `${STORIES.length} ертегі, сен ${done} ертегі оқыдың. Бір ертегіден 100 оюға дейін жинайсың.`));
  const search = el('input', 'search', null, { type: 'search', placeholder: 'Ертегі іздеу…', 'aria-label': 'Ертегі іздеу', maxlength: '60' });
  search.value = libQuery;
  let tm = 0;
  search.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { libQuery = search.value.trim(); again(filter, true); }, 250); };
  box.append(search);
  const f = el('div', 'filters', null, { role: 'group', 'aria-label': 'Сүзгі' });
  [['all', 'Барлығы'], ['reading', 'Оқып жүрмін'], ['new', 'Жаңа'], ['done', 'Оқылған'], ...AGES.map((a) => [a, a])].forEach(([k, t]) => {
    f.append(el('button', null, t, { 'aria-pressed': String(filter === k), on: () => again(k) }));
  });
  box.append(f);
  const q = libQuery.toLocaleLowerCase('kk');
  const list = STORIES.filter((s) => {
    const st = storyState(s);
    if (q && !s.title.toLocaleLowerCase('kk').includes(q)) return false;
    if (filter === 'reading') return st === 'reading' || st === 'quiz' || st === 'rereading';
    if (filter === 'new') return st === 'new';
    if (filter === 'done') return Boolean(P[s.id] && P[s.id].completed);
    if (AGES.includes(filter)) return s.age === filter;
    return true;
  });
  // Бастаған ертегілер алдымен
  if (filter === 'all' && !q) list.sort((a, b) => (['quiz', 'reading', 'rereading'].includes(storyState(b)) ? 1 : 0) - (['quiz', 'reading', 'rereading'].includes(storyState(a)) ? 1 : 0));
  const grid = el('div', 'covers');
  list.slice(0, limit).forEach((s) => grid.append(coverButton(s)));
  if (!list.length) grid.append(el('p', 'note', q ? 'Мұндай ертегі табылмады.' : 'Бұл жерде әзірге ертегі жоқ.'));
  box.append(grid);
  if (list.length > limit) {
    box.append(el('button', 'btn-line wide', `Тағы көрсету (${list.length - limit})`, { on: (e) => { e.currentTarget.remove(); grid.remove(); box.querySelectorAll('.covers').forEach((g) => g.remove()); const g2 = el('div', 'covers'); list.forEach((s) => g2.append(coverButton(s))); box.append(g2); } }));
  }
}
// Ертегі үйі: барлық мұқаба керегеде ілулі тұр. Бала керегені айналдырып қарап, ертегіні басады
let libOrder = [], libFilter = 'all';
const STARTED = ['quiz', 'reading', 'rereading'];
function coverLabel(s, st, p) {
  if (st === 'quiz') return 'Тест күтіп тұр';
  if (st === 'reading' || st === 'rereading') return `Оқып жатырсың · ${p.page + 1}/${s.pageCount}`;
  if (st === 'done') return `Оқылды · ${p.bestPoints} ою`;
  return `${s.age} · ${s.minutes} мин`;
}
function wallItems() {
  const byId = new Map(STORIES.map((s) => [s.id, s]));
  return libOrder.map((id) => byId.get(id)).filter(Boolean).map((s) => { const st = storyState(s); return { id: s.id, title: s.title, cover: s.cover, state: st, label: coverLabel(s, st, P[s.id]) }; });
}
function wallIds(filter) {
  return libOrder.filter((id) => {
    const s = STORIES.find((x) => x.id === id); if (!s) return false;
    const st = storyState(s);
    if (filter === 'reading') return STARTED.includes(st);
    if (filter === 'new') return st === 'new';
    if (filter === 'done') return Boolean(P[s.id] && P[s.id].completed);
    if (AGES.includes(filter)) return s.age === filter;
    return true;
  });
}
function enterLibScene() {
  // Бастаған ертегілер алдыңғы жақта, қалғаны каталог ретімен
  libOrder = [...STORIES].sort((a, b) => (STARTED.includes(storyState(b)) ? 1 : 0) - (STARTED.includes(storyState(a)) ? 1 : 0)).map((s) => s.id);
  if (insideHome) exitHome();
  view.enterLibrary({ items: wallItems() });
  view.libLayout(wallIds(libFilter));
  inLibrary = true;
}
function openSearch() {
  const again = (k, kf) => { closeSheet(); libFilter = k; openSheet('Ертегі іздеу', (box) => libraryList(box, k, again)); if (kf) { const x = $('sheetIn').querySelector('.search'); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } } };
  openSheet('Ертегі іздеу', (box) => libraryList(box, 'all', again));
  const x = $('sheetIn').querySelector('.search'); if (x && matchMedia('(pointer: fine)').matches) x.focus();
}
function openLibrary(filter = libFilter, keepFocus) {
  if (!view) {
    openSheet('Ертегі үйі', (box) => libraryList(box, filter, (k, kf) => { openLibrary(k, kf); }));
    if (keepFocus) { const s = $('sheetIn').querySelector('.search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
    return;
  }
  closeCard();
  libFilter = filter;
  if (!inLibrary) enterLibScene(); else view.libItems(wallItems());
  view.libLayout(wallIds(filter));
  document.body.classList.add('busy');
  $('homeTop').hidden = false; $('homeBottom').hidden = false; $('homeBottom').classList.add('lib');
  $('hTitle').textContent = 'Ертегі үйі';
  $('hSub').textContent = `${STORIES.length} ертегі керегеде · сен ${doneCount()} оқыдың`;
  libPanel();
}
function libPanel() {
  const b = $('homeBottomIn'); b.textContent = '';
  const n = wallIds(libFilter).length;
  b.append(el('p', 'note', n ? 'Керегені саусақпен айналдыр да, ертегінің мұқабасын бас.' : 'Бұл сүзгіде әзірге ертегі жоқ.'));
  const f = el('div', 'filters', null, { role: 'group', 'aria-label': 'Сүзгі' });
  [['all', 'Барлығы'], ['reading', 'Оқып жүрмін'], ['new', 'Жаңа'], ['done', 'Оқылған'], ...AGES.map((a) => [a, a])].forEach(([k, t]) => {
    f.append(el('button', null, t, { 'aria-pressed': String(libFilter === k), on: () => openLibrary(k) }));
  });
  b.append(f);
  const nav = el('div', 'lib-nav');
  nav.append(el('button', 'btn-line turn', '◀', { 'aria-label': 'Солға бұрылу', on: () => view.libTurn(-1) }));
  nav.append(el('button', 'btn-line', 'Іздеу', { id: 'libSearch', on: openSearch }));
  nav.append(el('button', 'btn-line turn', '▶', { 'aria-label': 'Оңға бұрылу', on: () => view.libTurn(1) }));
  b.append(nav);
}
// Мұқаба басылғанда: ертегі туралы қысқаша және «Оқу» батырмасы
function onCover(id) {
  const s = STORIES.find((x) => x.id === id); if (!s || !inLibrary) return;
  const p = P[id], st = storyState(s);
  const b = $('homeBottomIn'); b.textContent = '';
  const box = el('div', 'lib-pick');
  box.append(el('img', null, null, { src: s.cover, alt: '', width: '120', height: '75' }));
  const t = el('div');
  t.append(el('b', null, s.title), el('small', null, `${s.age} · ${s.minutes} мин`), el('span', 'state', st === 'new' ? 'Жаңа ертегі' : coverLabel(s, st, p)));
  box.append(t); b.append(box);
  const go = st === 'quiz' ? 'Тестке өту' : (st === 'reading' || st === 'rereading') ? 'Оқуды жалғастыру' : st === 'done' ? 'Қайта оқу' : 'Оқуды бастау';
  const row = el('div', 'lib-nav');
  row.append(el('button', 'btn-line', '← Басқасы', { on: () => { view.libSelect(null); libPanel(); } }));
  row.append(el('button', 'btn-main', go, { id: 'libRead', on: () => openStory(id) }));
  b.append(row);
  $('libRead').focus({ preventScroll: true });
}
function leaveLibrary() {
  if (!inLibrary) return;
  inLibrary = false; $('homeBottom').classList.remove('lib'); exitHome();
}

// ------------------------------------------------------------ Кітап
let R = null; // { s, page }
async function loadStory(id) {
  if (storyCache.has(id)) return storyCache.get(id);
  const s = await api(`/api/stories/${encodeURIComponent(id)}`);
  storyCache.set(id, s); return s;
}
function saveReading(id, body) {
  return api(`/api/progress/${encodeURIComponent(id)}`, { method: 'PUT', json: body }).then((p) => { P[id] = { ...(P[id] || {}), ...p, storyId: id }; return p; });
}
async function openStory(id, page) {
  const p = P[id];
  if (page == null && p && p.readComplete && !p.completed) return startQuiz(id);
  await openReader(id, page);
}
async function openReader(id, page) {
  let s;
  try { s = await loadStory(id); } catch (e) { toast(e.message); return; }
  const p = P[id] || s.progress || {};
  let start = page != null ? page : (p.page || 0);
  if (page == null && p.completed && !p.inProgress && !p.readComplete) start = 0; // аяқталған ертегіні қайта оқу басынан
  R = { s, page: Math.min(Math.max(start, 0), s.pages.length - 1) };
  $('rTitle').textContent = s.title; $('rSub').textContent = `${s.age} · ${s.minutes} мин`;
  $('rArt').style.backgroundImage = `url("${s.cover}")`;
  document.documentElement.style.setProperty('--fs', `${L.font}px`);
  document.body.classList.add('busy'); closeCard();
  R.fromLib = inLibrary; libScene();
  $('reader').hidden = false; drawPage(); $('rNext').focus();
}
// Оқу мен тест Ертегі үйінің ішінде өтеді: артында киіз үйдің іші көрініп тұрады
function libScene() {
  if (!view) return;
  if (!inLibrary) enterLibScene();
  document.body.classList.add('lib-reading', 'busy');
}
// Оқу/тест біткенде: тізімге оралу немесе ауылға шығу
function libSceneEnd(backToList) {
  setTimeout(() => {
    if (!$('reader').hidden || !$('quiz').hidden) return; // қайта оқу не тест ашылды
    document.body.classList.remove('lib-reading');
    if (!inLibrary) return;
    if (backToList) openLibrary(libFilter); else { leaveLibrary(); guideDefault(); }
  }, 0);
}
function drawPage() {
  const { s, page } = R, last = page === s.pages.length - 1;
  $('rText').textContent = s.pages[page];
  $('rArt').hidden = page !== 0;
  $('rNum').textContent = `${page + 1} / ${s.pages.length}`;
  $('rBar').style.width = `${((page + 1) / s.pages.length) * 100}%`;
  $('rPrev').disabled = page === 0;
  $('rNext').textContent = last ? 'Оқып болдым ✓' : 'Келесі →';
  $('rPage').scrollTop = 0;
  saveReading(s.id, { page }).catch(() => toast('Байланыс үзілді: оқу барысы кейін сақталады'));
}
$('rPrev').onclick = () => { if (R && R.page > 0) { R.page--; drawPage(); } };
$('rNext').onclick = async () => {
  if (!R) return;
  if (R.page < R.s.pages.length - 1) { R.page++; drawPage(); return; }
  const btn = $('rNext'); btn.disabled = true;
  try {
    await saveReading(R.s.id, { page: R.page, readComplete: true });
    const id = R.s.id; $('reader').hidden = true; R = null;
    startQuiz(id);
  } catch (e) { toast(e.message); }
  btn.disabled = false;
};
function closeReader() { const back = R && R.fromLib; $('reader').hidden = true; document.body.classList.remove('busy'); R = null; guideDefault(); libSceneEnd(back); }
$('rClose').onclick = closeReader;
const setFont = (d) => { L.font = Math.max(17, Math.min(32, L.font + d)); saveL(); document.documentElement.style.setProperty('--fs', `${L.font}px`); };
$('fMinus').onclick = () => setFont(-2);
$('fPlus').onclick = () => setFont(2);
// Саусақпен сырғыту және пернетақта
let sx = null, sy = null;
$('rPage').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
$('rPage').addEventListener('touchend', (e) => {
  if (sx === null || !R) return;
  const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0 && R.page < R.s.pages.length - 1) { R.page++; drawPage(); } else if (dx > 0 && R.page > 0) { R.page--; drawPage(); } }
});

// ------------------------------------------------------------ Қарлығаштың сұрақтары
let Q = null;
const QKEY = () => `quiz:${V ? V.me.id : ''}`;
function saveQ() {
  if (!Q || Q.phase === 'result') { delete L[QKEY()]; saveL(); return; }
  const { storyId, title, quizId, mode, questions, openQuestion, answers, i, phase, results, testScore, rereadPages } = Q;
  L[QKEY()] = { storyId, title, quizId, mode, questions, openQuestion, answers, i, phase, results, testScore, rereadPages }; saveL();
}
function quizBox() { const b = $('quizIn'); b.textContent = ''; $('quiz').scrollTop = 0; return b; }
function who(text) {
  const w = el('div', 'q-who'); w.append(el('img', null, null, { src: '/images/swallow.svg', alt: '', width: '56', height: '56' }), el('p', null, text)); return w;
}
function quizOpen() { libScene(); document.body.classList.add('busy', 'quizing'); $('quiz').hidden = false; }
function quizClose(toHome) {
  stopRecording(); stopTracks();
  $('quiz').hidden = true; document.body.classList.remove('busy', 'quizing');
  Q = null; saveQ();
  if (toHome) { document.body.classList.remove('lib-reading'); if (inLibrary) leaveLibrary(); goHome(); } else { guideDefault(); libSceneEnd(false); }
}
async function startQuiz(id) {
  quizOpen();
  const b = quizBox();
  b.append(who('Ертегіні есіңе түсіріп көр! Сұрақтарды дайындап жатырмын…'));
  try {
    const s = STORIES.find((x) => x.id === id) || {};
    const d = await api('/api/quiz/start', { json: { storyId: id } });
    Q = { storyId: id, title: s.title || '', quizId: d.quizId, mode: d.mode, questions: d.questions, openQuestion: d.openQuestion, answers: [null, null, null], i: 0, phase: 'question' };
    askQ();
  } catch (e) {
    if (e.message === 'auth') return;
    if (e.data && e.data.code === 'not_read') { quizClose(false); openReader(id); return; }
    const b2 = quizBox();
    b2.append(who('Кішкене кідіріс болды. Қайта көрейік!'), el('p', 'q-note err', e.message));
    const two = el('div', 'two');
    two.append(el('button', 'btn-line', 'Ауылға қайту', { on: () => quizClose(false) }), el('button', 'btn-main', 'Қайта көру', { on: () => startQuiz(id) }));
    b2.append(two);
  }
}
function askQ() {
  Q.phase = 'question'; saveQ();
  const { i } = Q, q = Q.questions[i];
  const b = quizBox();
  b.append(who(i === 0 ? 'Ертегіні есіңе түсіріп көр! Мен үш сұрақ қоямын.' : 'Жарайсың, келесі сұрақ!'));
  b.append(el('div', 'q-step', `${i + 1}-сұрақ / 3 · дұрыс жауапқа 15 ою`), el('h2', 'q-text', q.question, { id: 'qTitle' }));
  const opts = el('div', 'opts');
  q.options.forEach((o, k) => opts.append(el('button', null, o, { 'aria-pressed': String(Q.answers[i] === k), on: () => choose(k) })));
  b.append(opts);
  const nav = el('div', 'two');
  if (i > 0) nav.append(el('button', 'btn-line', '← Алдыңғы', { on: () => { Q.i--; askQ(); } }));
  b.append(nav);
  (opts.querySelector('[aria-pressed="true"]') || opts.firstChild).focus();
}
async function choose(k) {
  Q.answers[Q.i] = k;
  if (Q.i < 2) { Q.i++; askQ(); return; }
  const b = quizBox();
  b.append(who('Жауаптарыңды тексеріп жатырмын…'));
  try {
    const r = await api(`/api/quiz/${Q.quizId}/answers`, { json: { answers: Q.answers } });
    Q.results = r.results; Q.testScore = r.testScore; Q.phase = 'checked'; saveQ();
    showChecked(true);
  } catch (e) { quizError(e, () => choose(k)); }
}
function quizError(e, retry) {
  if (e.message === 'auth') return;
  const b = quizBox();
  if (e.data && e.data.code === 'quiz_not_found') {
    b.append(who('Тест ескіріп қалыпты. Жаңасын бастайық!'));
    const id = Q.storyId; delete L[QKEY()]; saveL();
    b.append(el('button', 'btn-main', 'Тестті қайта бастау', { on: () => startQuiz(id) }));
    return;
  }
  b.append(who('Кішкене кідіріс болды.'), el('p', 'q-note err', e.message));
  const two = el('div', 'two');
  two.append(el('button', 'btn-line', 'Ауылға қайту', { on: () => quizClose(false) }), el('button', 'btn-main', 'Қайта жіберу', { on: retry }));
  b.append(two);
}
function showChecked(animate) {
  const b = quizBox();
  const right = Q.results.filter((r) => r.correct).length;
  b.append(who(right === 3 ? 'Керемет! Үш сұраққа да дұрыс жауап бердің!' : right ? `Жарайсың! ${right} дұрыс жауап.` : 'Ештеңе етпейді, ертегіні тағы бір оқысаң, есіңде қалады.'));
  b.append(el('h2', 'q-text', 'Тест жауаптары', { id: 'qTitle' }));
  const ul = el('ul', 'answers');
  Q.results.forEach((r, i) => {
    const q = Q.questions[i];
    const li = el('li', r.correct ? 'ok' : 'miss');
    li.append(el('b', null, q.question));
    li.append(el('span', null, r.correct ? `Дұрыс: ${q.options[r.chosen]}` : `Дұрыс жауап: ${q.options[r.correctIndex]}${r.page ? `. Бұл туралы ${r.page}-бетте жазылған.` : ''}`));
    if (r.correct) { const tag = el('em', 'plus', '+15 ою'); li.append(tag); if (animate && !reduce) setTimeout(() => tag.classList.add('pop'), 300 + i * 350); }
    ul.append(li);
  });
  b.append(ul, el('p', 'note', 'Ою ертегі соңында санағышыңа құйылады.'));
  const next = el('button', 'btn-main', 'Ауызша сұраққа өту', { on: () => { Q.phase = 'oral'; saveQ(); askOral(); } });
  b.append(next); next.focus();
}

// ------------------------------------------------------------ Ауызша жауап
let recorder = null, recStream = null, recTimer = null, recSeconds = 0;
let O = null; // { text, method, audioBlob, audioUrl, recState, error, info, busy, retry }
const stopTracks = () => { if (recStream) { recStream.getTracks().forEach((t) => t.stop()); recStream = null; } };
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function askOral() {
  if (!O || O.storyId !== Q.storyId) O = { storyId: Q.storyId, text: L.drafts[Q.storyId] || '', method: 'typed', audioBlob: null, audioUrl: null, recState: 'idle', error: null, info: null, busy: false, retry: false };
  drawOral();
}
function drawOral() {
  const b = quizBox();
  b.append(who('Енді өз сөзіңмен айтып бер. Жауабыңды айтсаң да, жазсаң да бірдей бағаланады.'));
  b.append(el('div', 'q-step', Q.mode === 'demo' ? 'Ауызша сұрақ' : 'Ауызша сұрақ · 40 оюға дейін'), el('h2', 'q-text', Q.openQuestion, { id: 'qTitle' }));
  if (Q.mode === 'demo') b.append(el('p', 'q-note', 'Демо режим: ауызша жауапқа ЖИ бағасы берілмейді. Жауабың сақталады, бірақ оған ою қосылмайды және нөл де қойылмайды.'));
  if (O.error) b.append(el('p', 'q-note err', O.error, { role: 'alert' }));
  if (O.info) b.append(el('p', 'q-note ok', O.info));
  const mic = el('div', 'mic');
  if (O.recState === 'idle') {
    mic.append(el('button', 'btn-rec', '🎤 Жауапты жазу', { id: 'recStart', on: startRecording }), el('small', null, 'немесе төменге теріп жаз'));
  } else if (O.recState === 'recording') {
    const st = el('div', 'rec-status', null, { 'aria-live': 'assertive' });
    st.append(el('span', 'rec-dot', null, { 'aria-hidden': 'true' }), el('b', null, 'Жазылып жатыр… Сөйле!'), el('span', 'rec-time', fmtTime(recSeconds), { id: 'recTime' }));
    mic.append(st, el('button', 'btn-rec', '⏹ Жазуды тоқтату', { id: 'recStop', on: stopRecording }));
  } else {
    const busy = O.recState === 'transcribing';
    const st = el('div', 'rec-status', null, { 'aria-live': 'polite' });
    st.append(el('span', 'rec-dot off', null, { 'aria-hidden': 'true' }), el('b', null, 'Жазу тоқтады'), el('span', 'rec-time', fmtTime(recSeconds)));
    mic.append(st);
    if (O.audioUrl) mic.append(el('audio', null, null, { controls: '', src: O.audioUrl, 'aria-label': 'Жазылған жауапты тыңдау' }));
    const two = el('div', 'two');
    const again = el('button', 'btn-line', '🔁 Қайта жазу', { on: () => { resetAudio(); startRecording(); } });
    const send = el('button', 'btn-main alt', busy ? 'Мәтінге айналуда…' : '📝 Мәтінге айналдыру', { id: 'recSend', on: transcribeAudio });
    again.disabled = busy; send.disabled = busy; two.append(again, send); mic.append(two);
  }
  b.append(mic);
  b.append(el('label', 'lbl', O.method === 'voice' ? 'Мәтінді тексер. Қажет болса, түзет:' : 'Жауабың:', { for: 'answerText' }));
  const ta = el('textarea', null, null, { id: 'answerText', maxlength: '1500', placeholder: 'Мысалы: Ол досына көмектесті, себебі…' });
  ta.value = O.text;
  const cnt = el('small', 'cnt', `${O.text.length} / 1500`);
  ta.oninput = () => { O.text = ta.value; L.drafts[Q.storyId] = O.text; saveL(); cnt.textContent = `${O.text.length} / 1500`; };
  b.append(ta, cnt);
  const send = el('button', 'btn-main', O.busy ? 'Жіберіліп жатыр…' : O.retry ? '🔁 Қайта жіберу' : 'Жауапты жіберу ✓', { id: 'sendAnswer', on: submitOral });
  send.disabled = O.busy; b.append(send);
  if (O.retry) b.append(el('button', 'btn-line', 'Бағасыз нәтижені көру (жауап сақталады)', { on: skipGrade }));
}
function resetAudio() { if (O.audioUrl) URL.revokeObjectURL(O.audioUrl); O.audioUrl = null; O.audioBlob = null; O.recState = 'idle'; }
function focusAnswer() { const ta = $('answerText'); if (ta) { ta.focus(); ta.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); } }
async function startRecording() {
  O.error = null; O.info = null;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined') {
    O.error = 'Бұл құрылғыда дыбыс жазу мүмкін емес. Жауабыңды теріп жаз: ол да дәл солай бағаланады.'; drawOral(); return focusAnswer();
  }
  try { recStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) {
    O.error = e && e.name === 'NotAllowedError'
      ? 'Микрофонға рұқсат берілмеді. Жауабыңды теріп жаза аласың: ол да дәл солай бағаланады.'
      : 'Микрофон табылмады. Жауабыңды теріп жаз: ол да дәл солай бағаланады.';
    drawOral(); return focusAnswer();
  }
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  const mimeType = types.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
  const chunks = [];
  try { recorder = new MediaRecorder(recStream, mimeType ? { mimeType } : undefined); } catch {
    stopTracks(); O.error = 'Дыбыс жазу іске қосылмады. Жауабыңды теріп жаз.'; drawOral(); return focusAnswer();
  }
  recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
  recorder.onstop = () => {
    clearInterval(recTimer); stopTracks();
    if (!Q || !O) return;
    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
    O.audioBlob = blob; O.audioUrl = URL.createObjectURL(blob); O.recState = 'recorded';
    O.info = 'Жазу тоқтады. Тыңдап көр де, «Мәтінге айналдыру» батырмасын бас.';
    drawOral();
  };
  recorder.onerror = () => { clearInterval(recTimer); stopTracks(); O.recState = 'idle'; O.error = 'Дыбыс жазу кезінде қате болды. Қайта көр немесе теріп жаз.'; drawOral(); };
  recSeconds = 0; recorder.start(250); O.recState = 'recording'; drawOral();
  recTimer = setInterval(() => { recSeconds++; const t = $('recTime'); if (t) t.textContent = fmtTime(recSeconds); if (recSeconds >= MAX_REC_SECONDS) stopRecording(); }, 1000);
}
function stopRecording() { if (recorder && recorder.state !== 'inactive') recorder.stop(); }
async function transcribeAudio() {
  if (!O.audioBlob) return;
  if (CONFIG.demo) { resetAudio(); O.error = 'Демо режимде дыбыс мәтінге айналмайды. Жауабыңды теріп жаз: ол да дәл солай есептеледі.'; drawOral(); return focusAnswer(); }
  O.recState = 'transcribing'; O.error = null; O.info = null; drawOral();
  const fd = new FormData(); const type = O.audioBlob.type || '';
  fd.append('audio', O.audioBlob, `answer.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`);
  try {
    // Аудио тек бала өзі батырманы басқанда серверге жіберіледі
    const r = await api('/api/transcribe', { body: fd });
    O.text = (O.text && O.text.trim() ? `${O.text.trim()} ` : '') + (r.text || '');
    O.method = 'voice'; L.drafts[Q.storyId] = O.text; saveL(); resetAudio();
    O.info = r.text ? 'Дайын! Мәтінді оқып шық, қажет болса түзет те, жібер.' : 'Сөз естілмеді. Қайта жазып көр немесе теріп жаз.';
    drawOral(); focusAnswer();
  } catch (e) { O.recState = 'recorded'; O.error = `${e.message} Жазбаң сақталды: «Мәтінге айналдыру» батырмасын қайта бас.`; drawOral(); }
}
async function submitOral() {
  const ta = $('answerText'); if (ta) O.text = ta.value;
  if (O.text.trim().length < 2) { O.error = 'Жауабыңды бірнеше сөзбен жаз немесе айт.'; drawOral(); return focusAnswer(); }
  if (O.recState === 'recording') stopRecording();
  O.busy = true; O.error = null; O.info = null; drawOral();
  try {
    const r = await api(`/api/quiz/${Q.quizId}/oral`, { json: { answer: O.text, method: O.method } });
    O.busy = false; O.retry = false; delete L.drafts[Q.storyId]; saveL();
    showResult(r);
  } catch (e) {
    O.busy = false;
    if (e.message === 'auth') return;
    if (e.data && e.data.code === 'quiz_not_found') { O.error = 'Тест табылмады. Жауабың сақталды: тестті қайта тапсырған соң оны жібере аласың.'; }
    else { O.error = e.message || 'Жауапты жіберу мүмкін болмады. Жауабың сақталды: қайта жіберіп көр.'; O.retry = true; }
    drawOral();
  }
}
async function skipGrade() {
  try { showResult(await api(`/api/quiz/${Q.quizId}/finish`, { json: {} })); } catch (e) { O.error = e.message; drawOral(); }
}

// ------------------------------------------------------------ Нәтиже
async function showResult(r) {
  const res = r.result;
  Q.phase = 'result'; saveQ();
  const gain = r.ornaments || 0;
  if (r.ornamentBalance != null) V.me.balance = r.ornamentBalance;
  V.me.earned += gain;
  try { await refreshMe(); } catch { /* нәтиже бәрібір көрсетіледі */ }
  const mine = myHome(); if (mine) { mine.stories = doneCount(); mine.points = mine.earned = V.me.earned; }
  try { const v = await api('/api/village'); V.me.buildable = v.me.buildable; V.goal = v.goal; } catch { /* */ }
  const b = quizBox();
  b.append(who(res.message || 'Жарайсың!'));
  const big = el('div', 'res-big');
  if (res.complete) big.append(el('b', null, `${res.total}`), el('span', null, 'ою / 100'));
  else big.append(el('b', null, `${res.available.score}`), el('span', null, `ою / ${res.available.max}`));
  b.append(el('h2', 'q-text center', res.storyTitle || Q.title, { id: 'qTitle' }), big);
  const rows = el('div', 'rows');
  const row = (a, c, cls) => { const d = el('div', cls); d.append(el('span', null, a), el('span', null, c)); rows.append(d); };
  row(`Тест: ${res.test.correct} / 3 дұрыс`, `${res.test.score} / 45`);
  if (res.oral.status === 'graded') { row('Сұраққа сәйкес жауап', `${res.oral.relevance} / 20`); row('Ертегімен негіздеу', `${res.oral.evidence} / 20`); }
  else row('Ауызша жауап', res.oral.status === 'demo' ? 'демо: ЖИ бағасы жоқ' : 'әлі бағаланбады', 'na');
  row('Соңына дейін оқу', `${res.reading.score} / 15`);
  b.append(rows);
  if (res.oral.status === 'graded' && res.oral.feedback) b.append(el('p', 'q-note ok', `🐦 ${res.oral.feedback}`));
  if (!res.complete) b.append(el('p', 'note', 'Ауызша жауап бағаланбады, сондықтан оған нөл қойылмады: нәтиже 100-ден емес, қолжетімді ұпайдан көрсетілді.'));
  const before = (res.complete ? res.total : res.available.score) - gain;
  b.append(el('p', 'q-note', gain
    ? (before > 0 && !r.firstTime ? `Бұрынғы ең жақсы нәтижеңнен асып түстің! Айырмасы қосылды: +${gain} ою.` : `+${gain} ою санағышыңа құйылды!`)
    : 'Бұрынғы нәтижең жоғарырақ еді, сондықтан жаңа ою қосылмады. Бірақ ертегіні тағы бір есіңе түсірдің!'));
  if (r.rank) b.append(el('p', 'note', `Құрмет төбесіндегі орның: ${r.rank.rank} · барлығы ${r.rank.points} ою`));
  for (const pg of res.rereadPages || []) {
    b.append(el('button', 'btn-line', `📖 ${pg}-бетті қайта оқу`, { on: () => { const id = Q.storyId; quizClose(false); openReader(id, pg - 1); } }));
  }
  const after = el('div', 'two');
  after.append(el('button', 'btn-line', 'Ауылға қайту', { on: () => quizClose(false) }));
  const go = el('button', 'btn-main', 'Үйіме барып орнату', { on: () => quizClose(true) });
  go.hidden = true; after.append(go); b.append(after);
  if (gain) { fly(`+${gain} ою`, big.querySelector('b')); setTimeout(() => drawOrn(true), reduce ? 0 : 750); }
  if (r.firstTime) { setTimeout(() => { if (view) view.setLanterns(doneCount()); }, 800); toast('Шамдар жолында тағы бір шам жанды!'); }
  after.classList.add('one');
  setTimeout(() => { go.hidden = !canBuild(); after.classList.toggle('one', go.hidden); refreshVillage(); }, reduce ? 10 : 800);
}

// ------------------------------------------------------------ Үй карточкасы
let current = null;
function partsChips(h) {
  const box = el('div', 'parts');
  V.parts.forEach((p) => box.append(el('span', 'part' + (h.parts.includes(p.id) ? ' on' : ''), p.name)));
  return box;
}
function openCard(h) {
  current = h;
  const box = $('cardIn'); box.textContent = '';
  const head = el('div', 'card-head');
  const t = el('div'); t.append(el('h2', null, h.me ? 'Менің үйім' : h.nickname, { id: 'cName' }));
  t.append(el('div', 'sub', h.me ? `${h.nickname} · ${doneCount()} ертегі · барлығы ${V.me.earned} ою жиналды` : `${h.stories} ертегі · ${h.points} ою`));
  head.append(t, el('button', 'close', '×', { 'aria-label': 'Жабу', on: closeCard })); box.append(head);
  box.append(partsChips(h));
  if (h.me) {
    const opts = buildable();
    if (!opts.length) box.append(el('p', 'unlock', 'Киіз үйің толық дайын! Барлық ойын ашық.'));
    else if (opts.length === 1) {
      const p = opts[0], ok = p.cost <= V.me.balance, g = game(p.game);
      const bt = el('button', 'btn-main', ok ? `${p.name} орнату · ${p.cost} ою` : `${p.name}: ${p.cost} ою керек`, { on: (e) => build(p, e.currentTarget) });
      bt.disabled = !ok; box.append(bt);
      box.append(el('p', 'note', ok ? `Орнатсаң, «${g.name}» ойыны ашылады.` : `Тағы ${p.cost - V.me.balance} ою жина: ертегі оқы. Сосын «${g.name}» ойыны ашылады.`));
      if (!ok) box.append(el('button', 'btn-line', 'Ертегі үйіне бару →', { on: () => { closeCard(); goLibrary(); } }));
    } else {
      box.append(el('p', 'q-note', 'Үйіңді өзің безендір: қайсысын бірінші орнатасың?'));
      const d = el('div', 'decor');
      for (const p of opts) {
        const bt = el('button', null, null, { on: (e) => build(p, e.currentTarget) });
        bt.append(el('span', null, p.name), el('small', null, `${p.cost} ою · ${game(p.game).name}`));
        bt.disabled = p.cost > V.me.balance; d.append(bt);
      }
      box.append(d);
      if (!opts.some((p) => p.cost <= V.me.balance)) box.append(el('p', 'note', `Ең арзаны ${Math.min(...opts.map((p) => p.cost))} ою. Ертегі оқып, ою жина!`));
    }
    const two = el('div', 'two');
    two.append(el('button', 'btn-main alt', 'Үйге кіру', { on: () => enterHome(h.id) }), el('button', 'btn-line', 'Ойындарым', { on: openGames }));
    box.append(two);
    const unread = (V.chats || []).reduce((n, c) => n + (c.unread || 0), 0);
    box.append(el('button', 'btn-line', unread ? `Хаттарым · ${unread} жаңа` : 'Хаттарым', { id: 'chatsBtn', on: openChats }));
    box.append(el('button', 'btn-line', 'Бейнемді өзгерту', { id: 'lookBtn', on: openLook }));
    box.append(el('p', 'note', 'Ою = ұпай: тесттің әр дұрыс жауабы 15, ауызша жауап 40-қа дейін, ертегіні аяқтау 15. Бір ертегіден ең көбі 100 ою.'));
  } else {
    const iCan = V.me.parts.includes('tuyrlyq'), theyHave = h.parts.includes('tuyrlyq');
    const two = el('div', 'two');
    two.append(el('button', 'btn-line', 'Сөйлесу', { id: 'chatBtn', on: () => openChat(h.id, h.nickname) }), el('button', 'btn-main', 'Ойынға шақыру', { id: 'duelBtn', on: () => openDuelPick(h) }));
    box.append(two);
    if (theyHave && iCan) box.append(el('button', 'btn-main alt', 'Қонаққа бару', { on: () => enterHome(h.id) }));
    box.append(el('p', 'note', theyHave && !iCan ? 'Қонаққа бару үшін өз үйіңе туырлық орнат.' : 'Балалар тек дайын сөздермен сөйлеседі: еркін чат жоқ.'));
    const bl = el('button', 'link-danger', 'Бұғаттау', { on: async (e) => {
      const btn = e.currentTarget;
      if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'Растау: бұғаттау'; return; }
      try { await api('/api/village/block', { json: { id: h.id } }); toast('Бұғатталды. Бұл бала саған енді жаза алмайды.'); closeCard(); await loadVillage(); } catch (err) { toast(err.message); }
    } });
    box.append(bl);
  }
  $('card').classList.add('open'); $('card').setAttribute('aria-hidden', 'false');
  fitCard();
}
// Карточка ашық тұрғанда 3D көрініс карточканың үстіндегі бос жерге ығысады: үй карточканың артында қалмайды
function fitCard() { if (view && view.setInset) view.setInset($('card').classList.contains('open') ? $('cardIn').offsetHeight + 16 : 0); }
addEventListener('resize', () => { if (current) fitCard(); });
function closeCard() { current = null; $('card').classList.remove('open'); $('card').setAttribute('aria-hidden', 'true'); fitCard(); }
async function build(p, btn) {
  if (p.cost > V.me.balance) return;
  btn.disabled = true;
  try {
    const r = await api('/api/village/buy', { json: { part: p.id } });
    V.me.parts = r.parts; V.me.level = r.level; V.me.balance = r.balance;
    const v = await api('/api/village'); V.me.buildable = v.me.buildable; V.me.games = v.me.games;
    const mine = myHome(); mine.parts = r.parts; mine.level = r.level;
    drawOrn(true);
    // Карточканы жасырып, жаңа бөліктің орнына түскенін толық көрсетеміз, сосын карточка қайта ашылады
    const keep = $('cardIn').offsetHeight + 16;
    closeCard();
    if (view) { view.setInset(keep); view.focusHome(mine.id); view.rebuildHome(mine); }
    toast(`${p.name} орнатылды! Жаңа ойын ашылды: «${r.game}»`);
    refreshVillage();
    setTimeout(() => {
      if (current || !$('sheet').hidden) return;
      openCard(mine);
      guide(`${p.name} орнына түсті! «${r.game}» ойыны ашылды. Ойын алаңына барып көр.`, true);
    }, reduce ? 600 : 2600);
  } catch (e) { toast(e.message); btn.disabled = false; }
}

// ------------------------------------------------------------ Әңгіме: дайын сөздермен екі жақты
let chatTimer = 0;
function openChats() {
  closeCard();
  openSheet('Хаттарым', (box) => {
    const list = V.chats || [];
    box.append(el('p', 'note', list.length ? 'Досыңның атын бас: әңгімең ашылады.' : 'Әзірге хат жоқ. Ауылдағы бір үйді басып, «Сөйлесу» батырмасымен жаз!'));
    const ul = el('div', 'chat-list');
    for (const c of list) {
      const b = el('button', 'chat-row' + (c.unread ? ' unread' : ''), null, { on: () => openChat(c.id, c.nickname) });
      b.append(el('b', null, c.nickname), el('span', null, c.last));
      if (c.unread) b.append(el('i', 'badge', String(c.unread)));
      ul.append(b);
    }
    box.append(ul);
  });
}
function openChat(id, nickname) {
  closeCard();
  clearInterval(chatTimer);
  openSheet(short(nickname), (box) => {
    const log = el('div', 'chat-log', null, { 'aria-live': 'polite', id: 'chatLog' });
    log.append(el('p', 'note', 'Жүктеліп жатыр…'));
    box.append(log);
    const draw = (msgs) => {
      const atEnd = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
      log.textContent = '';
      if (!msgs.length) log.append(el('p', 'note', 'Әлі ештеңе жазылмаған. Төменнен бір сөз таңда!'));
      for (const m of msgs) log.append(el('p', 'msg' + (m.mine ? ' mine' : ''), m.text));
      if (atEnd || !draw.done) log.scrollTop = log.scrollHeight;
      draw.done = true;
    };
    let lastCount = -1;
    const load = async () => {
      try { const r = await api(`/api/village/chat/${id}`); if (r.messages.length !== lastCount) { lastCount = r.messages.length; draw(r.messages); } }
      catch (e) { log.textContent = ''; log.append(el('p', 'q-note err', e.message)); }
    };
    load();
    // Досың жауап берсе, бірнеше секундта көрінеді
    chatTimer = setInterval(() => { if ($('sheet').hidden || !document.getElementById('chatLog')) { clearInterval(chatTimer); return; } load(); }, 6000);
    const mine = STORIES.filter((s) => P[s.id] && P[s.id].completed);
    const pool = mine.length ? mine : STORIES.slice(0, 20);
    let storyId = pool[0] && pool[0].id;
    const pad = el('div', 'phr-pad');
    for (const [gname, ids] of V.phraseGroups) {
      const grp = el('div', 'phr-group'); grp.append(el('h3', null, gname));
      const r = el('div', 'reacts');
      if (ids.some((i) => V.phrases[i].includes('{t}'))) {
        const sel = el('select', 'pick-story', null, { 'aria-label': 'Қай ертегі туралы?' });
        pool.forEach((s) => sel.append(el('option', null, s.title, { value: s.id })));
        sel.onchange = () => { storyId = sel.value; redraw(); };
        grp.append(sel);
      }
      const redraw = () => {
        r.textContent = '';
        for (const i of ids) {
          const title = (STORIES.find((s) => s.id === storyId) || {}).title || '';
          r.append(el('button', null, V.phrases[i].replace('{t}', title), { on: async (e) => {
            const btn = e.currentTarget; btn.disabled = true;
            try {
              const res = await api('/api/village/react', { json: { to: id, phrase: i, story: V.phrases[i].includes('{t}') ? storyId : undefined } });
              if (view) view.floatText(id, res.text);
              await load();
            } catch (err) { toast(err.message); }
            btn.disabled = false;
          } }));
        }
      };
      redraw(); grp.append(r); pad.append(grp);
    }
    box.append(pad);
    box.append(el('p', 'note', 'Еркін чат жоқ: тек дайын сөздер. Ұнамаған баланы оның карточкасынан бұғаттауға болады.'));
  });
}

// ------------------------------------------------------------ Досымен ойын
// Тек екеуінде де ашық ойындар: шақырған бала алдымен ойнайды, досы кейін ойнап, ұпайлар салыстырылады
const theirOpen = (g, parts) => g.id === 'asyq' || parts.includes((V.parts.find((p) => p.game === g.id) || {}).id);
function gameCtx(duel) { return { api, el, reduce, look: V.me.avatar, nick: V.me.nickname, use3d: Boolean(view), onLeft: (n) => { V.me.playsLeft = n; }, duel }; }
function openDuelPick(h) {
  closeCard();
  openSheet(`${short(h.nickname)}: қай ойынды ойнайсыңдар?`, (box) => {
    const common = V.games.filter((g) => gameOpen(g) && theirOpen(g, h.parts || []));
    box.append(el('p', 'note', 'Алдымен сен ойнайсың, сосын досың сол ойынды ойнайды. Кімнің ұпайы көп, сол жеңеді. Тізімде екеуіңде де ашық ойындар ғана тұр.'));
    if (!(V.me.playsLeft > 0)) box.append(el('p', 'q-note err', 'Бүгінгі ойын уақыты бітті. Ертең шақыр!'));
    const tiles = el('div', 'tiles');
    for (const g of common) {
      const t = el('button', 'tile ready', null, { on: async () => {
        if (!(V.me.playsLeft > 0)) { toast('Бүгінгі ойын уақыты бітті. Ертегі оқы, ертең тағы ойнайсың!'); return; }
        t.disabled = true;
        try {
          const r = await api('/api/village/duel', { json: { to: h.id, game: g.id } });
          closeSheet();
          playGame(g, gameCtx({
            label: `${short(h.nickname)} екеуің жарысасыңдар: алдымен сен ойна!`,
            onScore: async (score) => { await api(`/api/village/duel/${r.id}/score`, { json: { score } }); refreshDuels(); return `Ұпайың: ${score}. ${short(h.nickname)} ойнағанда нәтиже «Ойын алаңында» шығады!`; }
          }));
        } catch (e) { toast(e.message); t.disabled = false; }
      } });
      t.append(el('b', null, g.name), el('small', null, g.about));
      tiles.append(t);
    }
    const locked = V.games.filter((g) => gameOpen(g) && !theirOpen(g, h.parts || []));
    box.append(tiles);
    if (locked.length) box.append(el('p', 'note', `Досыңа әлі ашылмаған: ${locked.map((g) => g.name).join(', ')}.`));
  });
}
function playDuelTurn(d) {
  const g = game(d.game);
  if (!g || !gameOpen(g)) { toast('Бұл ойын саған әлі ашылмаған.'); return; }
  if (!(V.me.playsLeft > 0)) { toast('Бүгінгі ойын уақыты бітті. Ертең ойнайсың!'); return; }
  closeSheet();
  playGame(g, gameCtx({
    label: `${short(d.with)} ${d.their} ұпай жинады. Озып көр!`,
    onScore: async (score) => {
      const r = await api(`/api/village/duel/${d.id}/score`, { json: { score } }); refreshDuels();
      const x = r.duel;
      return x.result === 'win' ? `Жеңдің! Сен ${x.my} : ${x.their} ${short(d.with)}.` : x.result === 'tie' ? `Тең түстіңдер: ${x.my} : ${x.their}.` : `Бұл жолы ${short(d.with)} озды: ${x.their} : ${x.my}. Қайта шақырып көр!`;
    }
  }));
}
async function refreshDuels() {
  try { const v = await api('/api/village'); V.duels = v.duels; V.chats = v.chats; drawBadges(); } catch { /* келесі жолы */ }
}
// Ойын алаңы мен «Менің үйім» батырмасындағы белгі: кезегің келген ойын, жаңа хат
function drawBadges() {
  const turns = (V.duels || []).filter((d) => d.role === 'turn').length;
  const unread = (V.chats || []).reduce((n, c) => n + (c.unread || 0), 0);
  $('dGames').classList.toggle('dot', turns > 0);
  $('dHome').classList.toggle('dot', unread > 0);
}
function duelSection(box) {
  const list = V.duels || [];
  const sec = el('div', 'duels');
  sec.append(el('h3', null, 'Достармен ойын'));
  const turns = list.filter((d) => d.role === 'turn'), waiting = list.filter((d) => d.role === 'waiting'), done = list.filter((d) => d.result).slice(0, 5);
  for (const d of turns) {
    const row = el('div', 'duel turn');
    row.append(el('p', null, `${short(d.with)} сені «${d.gameName}» ойынына шақырды. Оның ұпайы: ${d.their}.`));
    const two = el('div', 'two');
    two.append(el('button', 'btn-line', 'Бас тарту', { on: async (e) => { e.currentTarget.disabled = true; try { await api(`/api/village/duel/${d.id}/decline`, { json: {} }); await refreshDuels(); closeSheet(); openGames(); } catch (err) { toast(err.message); } } }),
      el('button', 'btn-main', 'Ойнау', { on: () => playDuelTurn(d) }));
    row.append(two); sec.append(row);
  }
  for (const d of waiting) sec.append(el('p', 'duel wait', `${short(d.with)} «${d.gameName}» ойнауын күтіп тұрсың (сенің ұпайың: ${d.my}).`));
  for (const d of done) sec.append(el('p', 'duel ' + d.result, `«${d.gameName}» · сен ${d.my} : ${d.their} ${short(d.with)} · ${d.result === 'win' ? 'Жеңдің!' : d.result === 'tie' ? 'Тең' : 'Ол озды'}`));
  if (!turns.length && !waiting.length && !done.length) sec.append(el('p', 'note', 'Ауылдағы бір үйді басып, «Ойынға шақыру» батырмасымен досыңмен жарыс!'));
  box.append(sec);
}

// ------------------------------------------------------------ Шақыру
function openInvite() {
  const picks = new Set();
  openSheet('Досыңды қонаққа шақыр', (box) => {
    box.append(el('p', 'note', 'Үш досқа дейін таңда. Олар ауылға кіргенде шақыруды көреді.'));
    const list = el('div', 'picks');
    const others = V.homes.filter((h) => !h.me);
    if (!others.length) list.append(el('p', 'note', 'Ауылда әзірге басқа бала жоқ.'));
    const send = el('button', 'btn-main', 'Шақыру жіберу');
    send.disabled = true;
    for (const h of others.slice(0, 60)) {
      const b = el('button', 'pick', h.nickname, { type: 'button', 'aria-pressed': 'false' });
      b.onclick = () => {
        if (picks.has(h.id)) picks.delete(h.id); else if (picks.size < 3) picks.add(h.id); else { toast('Үш дос таңдауға болады.'); return; }
        b.setAttribute('aria-pressed', String(picks.has(h.id))); send.disabled = !picks.size;
      };
      list.append(b);
    }
    const err = el('p', 'q-note err'); err.hidden = true;
    send.onclick = async () => {
      send.disabled = true;
      try { const r = await api('/api/village/invite', { json: { to: [...picks] } }); closeSheet(); toast(`${r.sent.length} досыңа шақыру кетті! Олар ауылға кіргенде көреді.`); }
      catch (e) { err.textContent = e.message; err.hidden = false; send.disabled = false; }
    };
    box.append(list, err, send);
  });
}
function askInvites(list) {
  const inv = list[0]; if (!inv) return;
  openSheet(`${short(inv.from)} сені қонаққа шақырды!`, (box) => {
    box.append(el('p', 'note', 'Барсаң, оның дастарқанына отырасың.'));
    const answer = async (accept) => {
      closeSheet();
      try { const r = await api(`/api/village/invites/${inv.id}`, { json: { accept } }); if (accept && r.hostId) { await enterHome(r.hostId); return; } } catch (e) { toast(e.message); }
      askInvites(list.slice(1));
    };
    const two = el('div', 'two');
    two.append(el('button', 'btn-line', 'Кейін', { on: () => answer(false) }), el('button', 'btn-main', 'Барамын!', { on: () => answer(true) }));
    box.append(two);
  });
}

// ------------------------------------------------------------ Ойын алаңы
function openGames() {
  closeCard();
  openSheet('Ойын алаңы', (box) => {
    const open = V.games.filter(gameOpen).length;
    box.append(el('p', 'note', `${open} / ${V.games.length} ойын ашық. Үйіңе жаңа бөлік орнатқан сайын бір ұлттық ойын ашылады.`));
    const left = V.me.playsLeft ?? 0;
    box.append(el('p', 'q-note', left > 0 ? `Бүгін тағы ${left} рет ойнай аласың. Ойыннан ою берілмейді: ою тек ертегі оқығанда жиналады.` : 'Бүгінгі ойын уақыты бітті. Ертегі оқы, ертең тағы ойнайсың!'));
    const tiles = el('div', 'tiles');
    for (const g of V.games) {
      const ok = gameOpen(g), p = V.parts.find((x) => x.game === g.id);
      const t = el('button', 'tile' + (ok ? ' ready' : ' locked'), null, {
        on: () => {
          if (!ok) { toast(`${p.name} орнатсаң, «${g.name}» ашылады.`); return; }
          if (!(V.me.playsLeft > 0)) { toast('Бүгінгі ойын уақыты бітті. Ертегі оқы, ертең тағы ойнайсың!'); return; }
          closeSheet();
          playGame(g, gameCtx(null));
        }
      });
      t.append(el('b', null, g.name), el('small', null, ok ? g.about : `${p.name} орнатсаң ашылады`));
      tiles.append(t);
    }
    duelSection(box);
    box.append(tiles);
  });
}
// ------------------------------------------------------------ Шамдар жолы, құрмет төбесі, бәйтерек
function doneList() {
  const ul = el('ul', 'list');
  const done = Object.values(P).filter((p) => p.completed).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  for (const p of done) { const li = el('li'); li.append(el('b', null, p.title), el('span', null, `${p.bestPoints} / 100 ою`)); ul.append(li); }
  if (!done.length) ul.append(el('li', null, 'Әзірге шам жанған жоқ. Бірінші ертегіңді оқы!'));
  return ul;
}
function openLanterns() {
  openSheet('Шамдар жолы', (box) => {
    const n = doneCount();
    box.append(el('p', 'note', `Аяқталған әр ертегі үшін бір шам жанады. Жанған шам: ${n} / ${STORIES.length}.`));
    const l = el('div', 'lamps', null, { 'aria-hidden': 'true' });
    for (let i = 0; i < Math.max(24, Math.min(STORIES.length, n + 6)); i++) l.append(el('i', i < n ? 'on' : null));
    box.append(l, doneList());
  });
}
// Құрмет төбесінде үздік 10 оқырман жалауда тұрады; толық тізім мен баланың өз орны — батырмамен
function showHonorBar() {
  let bar = document.getElementById('honorBar');
  if (!bar) {
    bar = el('div', 'ui honor-bar'); bar.id = 'honorBar';
    bar.append(el('p', null, 'Үздік 10 оқырман жалауда!'), el('button', 'btn-main', 'Толық тізім', { on: () => { hideHonorBar(); openHonor(); } }), el('button', 'btn-line', '×', { on: hideHonorBar, 'aria-label': 'Жабу' }));
    document.body.append(bar);
    // Камераны басқа жерге апарса, жоғалады
    ['dLib', 'dHome', 'dGames'].forEach((id) => $(id) && $(id).addEventListener('click', hideHonorBar));
  }
  bar.hidden = false; document.body.classList.add('honor-on');
}
function hideHonorBar() { const bar = document.getElementById('honorBar'); if (bar) bar.hidden = true; document.body.classList.remove('honor-on'); }
function openHonor() {
  openSheet('Құрмет төбесі', async (box) => {
    const note = el('p', 'note', 'Жүктеліп жатыр…'); box.append(note);
    try {
      const lb = await api('/api/leaderboard?size=10');
      note.textContent = `Рейтинг барлық жиналған ою бойынша (әр ертегіден ең жақсы нәтиже). Үйге жұмсаған оюың рейтингтен азаймайды.${lb.me ? ` Сенің орның: ${lb.me.rank}.` : ' Бірінші ертегіңді оқысаң, рейтингке қосыласың!'}`;
      const ul = el('ul', 'list');
      lb.rows.forEach((r) => { const li = el('li', r.me ? 'me' : null); li.append(el('b', null, `${r.rank}. ${r.me ? 'Сен' : r.nickname}`), el('span', null, `${r.points} ою`)); ul.append(li); });
      if (lb.me && !lb.rows.some((r) => r.me)) { const li = el('li', 'me'); li.append(el('b', null, `${lb.me.rank}. Сен`), el('span', null, `${lb.me.points} ою`)); ul.append(li); }
      if (!lb.rows.length) ul.append(el('li', null, 'Әзірге ешкім жоқ. Бірінші бол!'));
      box.append(ul);
    } catch (e) { note.textContent = e.message; }
  });
}
function openGoal() {
  openSheet('Ауылдың бәйтерегі', (box) => {
    const g = V.goal;
    box.append(el('p', 'q-note', `Осы аптада бүкіл ауыл ${g.pages} бет оқыды. Мақсат: ${g.goal} бет.`));
    box.append(el('p', 'note', g.reached ? 'Осы аптаның мақсаты орындалды! Ауылда той болды.' : `Тағы ${Math.max(0, g.goal - g.pages)} бет оқысақ, бәйтерек жарқырап, ауылда той болады.`));
    if (V.celebration) box.append(el('button', 'btn-main alt', 'Тойды көру', { on: () => { closeSheet(); if (view) { view.replay(); showMemory(6000); } else showMemory(); } }));
  });
}
function showMemory(delay = 0) {
  const c = V.celebration; if (!c) return;
  // Той көрсетіліп болған соң ашылады; бала басқа іспен айналысып жатса, ашылмайды
  if (delay) { setTimeout(() => { if (!document.body.classList.contains('busy') && !sheetOpen()) showMemory(); }, delay); return; }
  openSheet('Той естелігі', (box) => {
    box.append(el('p', 'note', c.myPages ? `Ауыл бірге ${c.pages} бет оқыды (мақсат: ${c.goal}). Сен де ${c.myPages} бет оқып, үлес қостың!` : `Ауыл бірге ${c.pages} бет оқыды (мақсат: ${c.goal}). Келесі тойға сен де үлес қос!`));
    const ul = el('ul', 'list');
    c.top.slice(0, 10).forEach((r, i) => { const li = el('li', r.me ? 'me' : null); li.append(el('b', null, `${i + 1}. ${r.me ? 'Сен' : r.nickname}`), el('span', null, `${r.pages} бет`)); ul.append(li); });
    box.append(ul);
  });
}

// ------------------------------------------------------------ Үйдің іші
let insideHome = null;
async function enterHome(id) {
  let h;
  try { h = await api(`/api/village/homes/${id}`); } catch (e) { toast(e.message); return; }
  closeCard(); insideHome = h;
  if (!view) { showBooks(h); return; }
  document.body.classList.add('busy');
  $('homeTop').hidden = false; $('homeBottom').hidden = false;
  $('hTitle').textContent = h.me ? 'Менің үйім' : `${short(h.nickname)} үйі`;
  $('hSub').textContent = `${h.books.length} кітап · ${h.parts.length}/10 бөлік`;
  const b = $('homeBottomIn'); b.textContent = '';
  if (h.guests.length) b.append(el('p', null, `Қонақтар: ${h.guests.map(short).join(', ')}`));
  if (!h.parts.includes('tuyrlyq')) {
    const next = V.parts.find((p) => !h.parts.includes(p.id));
    b.append(el('p', null, h.me
      ? (h.parts.length ? `Үйің әлі тігіліп жатыр: туырлық жабылғанша аспан көрініп тұрады. Келесі бөлік: ${next.name} (${next.cost} ою).` : `Үйің әлі тігілмеген: әзірге далада отырсың. Алдымен кереге орнат (${next.cost} ою).`)
      : 'Бұл үй әлі тігіліп жатыр.'));
  }
  if (h.me) {
    b.append(el('p', null, h.reading ? `Дастарқанда бетбелгі салынған кітап бар: «${h.reading.title}».` : 'Оқылған әр ертегі сөреге кітап болып қосылады.'));
    const two = el('div', 'two');
    if (h.reading) two.append(el('button', 'btn-main', 'Оқуды жалғастыру', { on: () => { const r = h.reading; exitHome(); openStory(r.id); } }));
    two.append(el('button', 'btn-line', 'Кітап сөресі', { id: 'shelfBtn', on: () => { if (view) view.lookAtThing('books'); showBooks(h); } }));
    two.append(el('button', 'btn-line', 'Жетістіктер сандығы', { id: 'achBtn', on: () => openAchievements(h) }));
    if (V.me.parts.includes('tuyrlyq')) two.append(el('button', 'btn-line', 'Досымды шақыру', { on: openInvite }));
    b.append(two);
  } else {
    b.append(el('p', null, 'Сен қонақсың! Үй иесіне жылы сөз қалдыр.'));
    const two = el('div', 'two');
    two.append(el('button', 'btn-line', 'Кітап сөресі', { on: () => showBooks(h) }), el('button', 'btn-line', 'Жетістіктер', { on: () => openAchievements(h) }), el('button', 'btn-main', 'Сөйлесу', { on: () => openChat(h.id, h.nickname) }));
    b.append(two);
  }
  view.enterHome({ ...h, myLook: V.me.avatar, guests: h.me ? h.guests : ['Сен', ...h.guests.filter((g) => g !== V.me.nickname)] });
}
// ------------------------------------------------------------ Бейне таңдау
async function openLook() {
  let F;
  try { F = await import('./figures.js'); } catch { toast('Бейнені ашу мүмкін болмады. Қайта көр.'); return; }
  const look = V.me.avatar ? F.cleanLook(V.me.avatar) : F.lookFromName(V.me.nickname);
  const NAMES = { type: 'Кім?', skin: 'Бет түсі', hair: 'Шаш', hat: 'Бас киім', coat: 'Шапан' };
  openSheet('Менің бейнем', (box) => {
    const wrap = el('div', 'look');
    const cv = el('canvas', 'look-pv', null, { width: 160, height: 190, 'aria-label': 'Бейненің көрінісі', role: 'img' });
    const draw = () => { if (!view) return; import('./aul3d.js').then((m) => m.previewLook(cv, look)).catch(() => {}); };
    if (view) wrap.append(cv);
    const opts = el('div', 'look-opts');
    for (const k of Object.keys(F.LOOK_OPTIONS)) {
      const row = el('div', 'look-row'); row.append(el('b', null, NAMES[k]));
      const chips = el('div', 'look-chips', null, { role: 'radiogroup', 'aria-label': NAMES[k] });
      for (const [v, label] of F.LOOK_OPTIONS[k]) {
        const isColor = v.startsWith('#');
        const b = el('button', 'look-chip' + (isColor ? ' sw' : ''), isColor ? '' : label, { role: 'radio', 'aria-label': label, title: label, 'data-k': k, 'data-v': v });
        if (isColor) b.style.background = v;
        b.setAttribute('aria-checked', String(look[k] === v));
        b.onclick = () => { look[k] = v; chips.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.v === v))); draw(); };
        chips.append(b);
      }
      row.append(chips); opts.append(row);
    }
    wrap.append(opts); box.append(wrap);
    const msg = el('p', 'note', null, { id: 'lookMsg', role: 'status' });
    const save = el('button', 'btn-main', 'Сақтау', { id: 'lookSave', on: async () => {
      save.disabled = true; msg.textContent = '';
      try {
        const r = await api('/api/village/avatar', { method: 'PUT', json: { avatar: look } });
        V.me.avatar = r.avatar; const mine = V.homes && V.homes.find((x) => x.me); if (mine) mine.avatar = r.avatar;
        if (view) import('./aul3d.js').then((m) => m.setMyLook(r.avatar)).catch(() => {});
        closeSheet(); toast('Бейнең сақталды! Үйіңнің жанында тұрсың.');
      } catch (e) { msg.textContent = e.message; save.disabled = false; }
    } });
    box.append(save, msg);
    requestAnimationFrame(draw);
  });
}

function exitHome() { insideHome = null; $('homeTop').hidden = true; $('homeBottom').hidden = true; document.body.classList.remove('busy'); if (view) view.exitHome(); }
$('hExit').onclick = () => { if (inLibrary) leaveLibrary(); else exitHome(); guideDefault(); };
function showBooks(h) {
  openSheet(h.me ? 'Менің кітап сөрем' : `${short(h.nickname)} оқыған ертегілер`, (box) => {
    box.append(el('p', 'note', h.books.length ? 'Әр оқылған ертегі сөреде кітап болып тұр. Кітапты бассаң, ашылады.' : 'Сөре әлі бос. Ертегі оқысаң, кітап қосылады!'));
    const ul = el('div', 'shelf-list');
    [...h.books].reverse().forEach((bk) => {
      const b = el('button', 'shelf-book', null, { on: () => openBook(h, bk.id) });
      b.append(el('b', null, bk.title), el('span', null, `${bk.points} ою${bk.points >= 100 ? ' ★' : ''}`));
      ul.append(b);
    });
    box.append(ul);
    if (!h.me) box.append(el('button', 'btn-main', 'Сөйлесу', { on: () => openChat(h.id, h.nickname) }));
  });
  onSheetClose = () => { if (view && insideHome) view.pullBook(null); };
}
function openBook(h, id) {
  const bk = h.books.find((x) => x.id === id); const st = STORIES.find((x) => x.id === id);
  if (!bk) return;
  openSheet(bk.title, (box) => {
    const card = el('div', 'book-card');
    if (st && st.cover) card.append(el('img', null, null, { src: st.cover, alt: '', width: '160', height: '100' }));
    const info = el('div');
    info.append(el('p', 'big', `${bk.points} / 100 ою${bk.points >= 100 ? ' ★' : ''}`));
    if (st) info.append(el('p', 'note', `${st.age} · ${st.minutes} мин`));
    info.append(el('p', 'note', h.me ? (bk.points >= 100 ? 'Мінсіз нәтиже! Жарайсың.' : 'Қайта оқып, тестті жақсартсаң, айырмасы оюға қосылады.') : `${short(h.nickname)} осы ертегіні оқыған. Сен де оқып көр!`));
    card.append(info); box.append(card);
    const mine = P[id] && P[id].completed;
    const two = el('div', 'two');
    two.append(el('button', 'btn-main', h.me || mine ? 'Қайта оқу' : 'Мен де оқиын', { id: 'bookRead', on: () => { onSheetClose = null; closeSheet(); exitHome(); openStory(id); } }));
    two.append(el('button', 'btn-line', '← Сөре', { on: () => showBooks(h) }));
    box.append(two);
  });
  onSheetClose = () => { if (view && insideHome) view.pullBook(null); };
}
function achGrid(list) {
  const grid = el('div', 'ach-grid');
  for (const a of list) {
    const c = el('div', a.got ? 'ach got' : 'ach');
    c.append(el('span', 'ach-icon', a.icon, { 'aria-hidden': 'true' }), el('b', null, a.title), el('small', null, a.desc));
    if (!a.got && a.need > 1) { const bar = el('div', 'bar'); const f = el('i'); f.style.width = `${Math.round((a.have / a.need) * 100)}%`; bar.append(f); c.append(bar, el('small', 'ach-n', `${a.have} / ${a.need}`)); }
    c.setAttribute('aria-label', `${a.title}: ${a.got ? 'алынды' : 'әлі жабық'}`);
    grid.append(c);
  }
  return grid;
}
// Жетістіктер сандығы: үйдің ішінде қақпағы ашылып, медальдар шығады, сосын тізім ашылады
async function openAchievements(h) {
  if (!h) { try { h = await api(`/api/village/homes/${V.me.id}`); } catch (e) { toast(e.message); return; } }
  const list = h.achievements || [], got = list.filter((a) => a.got).length;
  const show = () => {
    openSheet(h.me ? 'Жетістіктер сандығы' : `${short(h.nickname)}: жетістіктер сандығы`, (box) => {
      box.append(el('p', 'note', got ? `Сандықта ${got} жетістік бар (барлығы ${list.length}). Сұр түстілері әлі жабық: оларды да ашып көр!` : 'Сандық әлі бос. Ертегі оқысаң, алғашқы жетістік осында түседі!'));
      box.append(achGrid([...list.filter((a) => a.got), ...list.filter((a) => !a.got)]));
      if (h.me) {
        const rows = el('div', 'rows');
        const add = (a, c) => { const r = el('div'); r.append(el('span', null, a), el('span', null, c)); rows.append(r); };
        add('Жиналған ою (барлығы)', `${V.me.earned}`); add('Қолдағы ою', `${V.me.balance}`); add('Оқылған ертегі', `${doneCount()}`);
        add('Құрмет төбесіндегі орын', ME.stats.rank ? `${ME.stats.rank}` : '—');
        add('Үй бөліктері', `${V.me.parts.length} / 10`); add('Ашық ойындар', `${V.games.filter(gameOpen).length} / ${V.games.length}`);
        box.append(el('h3', null, 'Менің есебім'), rows, el('h3', null, 'Әр ертегінің ең жақсы нәтижесі'), doneList());
        const acc = el('div', 'account');
        acc.append(el('h3', null, `Тіркелгім: ${V.me.nickname}`));
        const two = el('div', 'two');
        two.append(el('button', 'btn-line', 'Шығу', { on: async () => { try { await api('/api/auth/logout', { json: {} }); } catch { /* */ } location.href = '/#/welcome'; } }));
        two.append(el('a', 'btn-line', 'Тіркелгіні басқару', { href: '/#/my' }));
        acc.append(two); box.append(acc);
      }
    });
      onSheetClose = () => { if (view && insideHome) view.closeChest(); };
  };
  if (view && insideHome && insideHome.id === h.id) {
    const n = view.openChest();
    setTimeout(show, reduce ? 0 : 900 + Math.min(n, 9) * 120);
  } else show();
}
function openChest() { openAchievements(insideHome && insideHome.me ? insideHome : null); }

// ------------------------------------------------------------ Ауыл
const VILLAGES = ['Жайлау ауылы', 'Көл жағасы', 'Тау етегі'];
let overflow = [];
function refreshVillage() {
  const g = V.goal;
  $('goalNum').textContent = `${Math.min(g.pages, g.goal)}/${g.goal}`;
  if (!view) return;
  view.setMarker(canBuild() ? V.me.id : null);
  view.setGoal(Math.min(1, g.pages / g.goal));
  view.party(Boolean(g.reached));
}
function placeVillage() {
  let fit = V.homes.length;
  if (view) fit = view.placeHomes(V.homes);
  overflow = [];
  const rest = V.homes.slice(fit);
  for (let i = 0; i < rest.length && overflow.length < VILLAGES.length; i += 40) overflow.push({ name: VILLAGES[overflow.length], homes: rest.slice(i, i + 40) });
  if (view) view.setNeighbours(overflow.map((v) => ({ name: v.name, count: v.homes.length })));
}
function openNeighbour(i) {
  const v = overflow[i]; if (!v) return;
  openSheet(v.name, (box) => {
    box.append(el('p', 'note', 'Көрші ауылдағы балалар. Атын бассаң, үйін көресің.'));
    const list = el('div', 'picks');
    v.homes.forEach((h) => list.append(el('button', 'pick', `${h.nickname} · ${h.parts.length}/10`, { on: () => { closeSheet(); openCard(h); } })));
    box.append(list);
  });
}
function openNeighboursFlat() {
  openSheet('Ауылдағы балалар', (box) => {
    const list = el('div', 'picks');
    V.homes.filter((h) => !h.me).forEach((h) => list.append(el('button', 'pick', `${h.nickname} · ${h.parts.length}/10`, { on: () => { closeSheet(); openCard(h); } })));
    if (!list.children.length) list.append(el('p', 'note', 'Ауылда әзірге басқа бала жоқ.'));
    box.append(list);
  });
}

function goLibrary() { closeCard(); if (view) view.focusPlace('library'); setTimeout(() => openLibrary(), view && !reduce ? 900 : 0); }
function goHome() { const h = myHome(); if (view) view.focusHome(h.id); openCard(h); }
$('dLib').onclick = goLibrary;
// Тесттер мұқабаның экрандағы орнын осы арқылы табады
window.__ertegiLib = { room: (kind, id) => (view && insideHome ? view.roomPoint(kind, id) : null), point: (id) => (view && inLibrary ? view.coverPoint(id) : null), card: (id) => { const h = V.homes.find((x) => x.id === id); if (h) openCard(h); return Boolean(h); } };
$('overview').onclick = () => { closeCard(); hideHonorBar(); if (view) view.overview(); };
$('dHome').onclick = goHome;
$('dGames').onclick = () => { closeCard(); if (view) view.focusPlace('games'); setTimeout(openGames, view && !reduce ? 900 : 0); };
$('dHonor').onclick = () => { closeCard(); if (view) { view.focusPlace('honor'); setTimeout(showHonorBar, reduce ? 0 : 900); } else openHonor(); };
$('orn').onclick = openChest;
$('goalChip').onclick = openGoal;
addEventListener('keydown', (e) => {
  if (!$('reader').hidden && !/input|textarea|select/i.test(document.activeElement.tagName)) {
    if (e.key === 'ArrowRight' && R && R.page < R.s.pages.length - 1) { R.page++; drawPage(); }
    if (e.key === 'ArrowLeft' && R && R.page > 0) { R.page--; drawPage(); }
  }
  // Ертегі үйінде компьютерде: көрсеткі пернелер керегені бұрады
  if (inLibrary && view && $('reader').hidden && $('quiz').hidden && !sheetOpen() && !/input|textarea|select/i.test(document.activeElement.tagName)) {
    if (e.key === 'ArrowRight') view.libTurn(1);
    if (e.key === 'ArrowLeft') view.libTurn(-1);
  }
  if (e.key !== 'Escape') return;
  if (sheetOpen()) closeSheet(); else if (current) closeCard();
});

function onPlace(name) {
  closeCard();
  const later = (f) => setTimeout(f, reduce ? 0 : 800);
  if (name === 'library') later(() => openLibrary());
  else if (name === 'games') later(openGames);
  else if (name === 'honor') later(showHonorBar);
  else if (name === 'lanterns') later(openLanterns);
  else if (name.startsWith('neighbour')) { const i = Number(name.split(':')[1]) || 0; if (view) view.focusNeighbour(i); later(() => openNeighbour(i)); }
}
function onShelf() {
  if (inLibrary) { const g = document.querySelector('#homeBottomIn .covers'); if (g) g.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
  else if (insideHome) showBooks(insideHome);
}

async function loadVillage() {
  V = await api('/api/village');
  placeVillage(); refreshVillage(); drawOrn(false);
  // Құрмет төбесіндегі 10 жалау
  if (view && view.setHonor) api('/api/leaderboard?size=10').then((lb) => view.setHonor(lb.rows)).catch(() => {});
  if (V.me && V.me.preview && !document.getElementById('previewBar')) {
    const bar = document.createElement('p');
    bar.id = 'previewBar'; bar.className = 'preview-bar'; bar.setAttribute('role', 'status');
    bar.textContent = 'Тексеру режимі · бәрі ашық · балалар көрмейді';
    document.body.appendChild(bar);
  }
}

// Әлсіз телефон: алғашқы 4 секундта кадр жиілігі төмен болса, контур сызықтары өшеді (келесі жолы да есте қалады)
function watchFps(fig) {
  if (new URLSearchParams(location.search).has('hq')) return; // тексеру: әрқашан толық сапа
  let low = false; try { low = localStorage.getItem('ertegi-lowgfx') === '1'; } catch (e) { /* жеке режим */ }
  if (low) { fig.setOutlines(false); return; }
  let n = 0, t0 = 0;
  const tick = (t) => {
    if (!t0) t0 = t; n++;
    if (t - t0 < 4000) { requestAnimationFrame(tick); return; }
    if (n / ((t - t0) / 1000) < 24) { fig.setOutlines(false); try { localStorage.setItem('ertegi-lowgfx', '1'); } catch (e) { /* жеке режим */ } }
  };
  setTimeout(() => requestAnimationFrame(tick), 1500);
}
function hasWebGL() {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

(async function main() {
  try {
    const [cfg, , list] = await Promise.all([api('/api/config'), refreshMe(), api('/api/stories?size=100')]);
    CONFIG = cfg; STORIES = list.items;
    if (list.pages > 1) {
      for (let p = 2; p <= list.pages; p++) STORIES.push(...(await api(`/api/stories?size=100&page=${p}`)).items);
    }
    if (hasWebGL()) {
      try {
        const mod = await import('./aul3d.js');
        // Балалардың Blender моделі: 6 секундта жүктелмесе, қарапайым бейнелермен жалғасады
        const fig = await import('./figures.js');
        await Promise.race([fig.loadKidModel(), new Promise((r) => setTimeout(r, 6000))]);
        watchFps(fig);
        view = mod.view;
        await Promise.race([mod.start({ onHome: openCard, onEmpty: closeCard, onShelf, onBook: (id) => insideHome && openBook(insideHome, id), onChest: () => insideHome && openAchievements(insideHome), onPlace, onCover, onTouch: () => {} }), new Promise((r) => setTimeout(r, 4000))]);
      } catch (e) { console.warn('3D ашылмады', e); view = null; }
    }
    if (!view) {
      // 3D ашылмаған құрылғы: бос экран емес, түсінікті хабар мен батырмалар
      document.body.classList.add('no3d'); $('scene').hidden = true;
      const m = el('div', 'ui no3d-note');
      m.append(el('p', null, 'Бұл құрылғыда 3D ауыл ашылмады. Төмендегі батырмалар бәрібір жұмыс істейді: ертегі оқып, ою жина!'));
      m.append(el('button', 'btn-line', 'Ауылдағы балалар', { on: openNeighboursFlat }));
      document.body.append(m);
    }
    await loadVillage();
    if (view) view.setLanterns(doneCount());
    $('loading').hidden = true;
    guideDefault();
    // Аяқталмаған тест болса, сол жерден жалғастырамыз
    const saved = L[QKEY()];
    if (saved && saved.quizId) {
      Q = saved; quizOpen();
      if (Q.phase === 'oral') askOral(); else if (Q.phase === 'checked' && Q.results) showChecked(false); else askQ();
    } else {
      // Той болған аптада бала бірінші кіргенде той өзі көрсетіледі
      const c = V.celebration;
      if (c && view) {
        const key = `aul-party-${c.weekStart}`;
        try { if (!localStorage.getItem(key)) { localStorage.setItem(key, '1'); view.replay(); if (!V.invites.length) showMemory(6000); } } catch { /* жеке режим */ }
      }
      if (V.invites.length) askInvites(V.invites);
    }
    for (const n of V.notes) if (n.text) toast(`${short(n.from)}: «${n.text}»`, 3200);
    drawBadges();
    const turn = (V.duels || []).find((d) => d.role === 'turn');
    const unreadChat = (V.chats || []).find((c) => c.unread);
    if (!Q && turn) guide(`${short(turn.with)} сені «${turn.gameName}» ойынына шақырды! «Ойындар» батырмасын бас.`, true);
    else if (!Q && unreadChat) guide(`${short(unreadChat.nickname)} саған жазды! «Менің үйім» → «Хаттарым».`, true);
    // Сілтемемен келсе: /aul.html#read/<id>. Сілтеме бір рет орындалады (қайта жүктегенде тест басынан басталмасын).
    const m = location.hash.match(/^#(read|lib)(?:\/(.+))?$/);
    if (m) history.replaceState(null, '', location.pathname + location.search);
    if (m && !Q && m[1] === 'read' && m[2]) openStory(decodeURIComponent(m[2]));
    else if (m && !Q && m[1] === 'lib') goLibrary();
  } catch (e) {
    if (e.message !== 'auth') console.error('aul start', e);
    if (e.message !== 'auth') { $('loading').hidden = false; $('loading').querySelector('p').textContent = 'Ауыл ашылмады. Бетті қайта жүктеп көр.'; }
  }
})();

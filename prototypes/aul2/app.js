// Ертегі ауылы, нұсқа 2: бәрі ауылдың ішінде. Деректер ойдан алынған, браузерде сақталады.
import { STORIES } from './stories.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function el(tag, cls, text, attrs = {}) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) { if (k === 'on') e.onclick = v; else e.setAttribute(k, v); }
  return e;
}

// ------------------------------------------------------------ Ережелер
// Бір ертегіден ең көбі 100 ою: тест 3×15, ауызша жауап 20+20, соңына дейін оқу 15
const PARTS = [
  { id: 'kerege', name: 'Кереге', cost: 50, game: 'bestas' },
  { id: 'uyq', name: 'Уық', cost: 70, game: 'saqina' },
  { id: 'shanyraq', name: 'Шаңырақ', cost: 90, game: 'togyz' },
  { id: 'tuyrlyq', name: 'Туырлық', cost: 150, game: 'altybaqan' },
  { id: 'esik', name: 'Есік', cost: 110, game: 'arqan' },
  { id: 'baskur', name: 'Баскұр', cost: 120, game: 'zhamby', decor: true },
  { id: 'tekemet', name: 'Текемет', cost: 140, game: 'baige', decor: true },
  { id: 'sandyq', name: 'Сандық', cost: 160, game: 'tenge', decor: true },
  { id: 'dombyra', name: 'Домбыра', cost: 180, game: 'aitys', decor: true },
  { id: 'tutin', name: 'Түтін', cost: 250, game: 'kokpar' }
];
const GAMES = [
  { id: 'asyq', name: 'Асық ату', about: 'Сақамен атып, асықты кенеден шығар.', playable: true },
  { id: 'bestas', name: 'Бес тас', about: 'Тасты лақтырып, жерден іліп ал.' },
  { id: 'saqina', name: 'Сақина салу', about: 'Сақина кімнің алақанында екенін тап.' },
  { id: 'togyz', name: 'Тоғызқұмалақ', about: 'Құмалақтарды жүріп, қазан жина. Досыңмен кезекпен.' },
  { id: 'altybaqan', name: 'Алтыбақан', about: 'Кешкі жиын: тербеліп, ертегіден жұмбақ шеш.' },
  { id: 'arqan', name: 'Арқан тартыс', about: 'Екі топ: кім күштірек тартады?' },
  { id: 'zhamby', name: 'Жамбы ату', about: 'Садақпен нысанаға дәл тигіз.' },
  { id: 'baige', name: 'Бәйге', about: 'Аптасына бір рет. Аттың жылдамдығын оқыған бетің шешеді.' },
  { id: 'tenge', name: 'Теңге алу', about: 'Шауып келе жатып, жерден теңге іліп ал.' },
  { id: 'aitys', name: 'Жұмбақ айтыс', about: 'Досыңмен кезектесіп жұмбақ айтыс.' },
  { id: 'kokpar', name: 'Көкпар', about: 'Балаларға лайық түрі: доп-серкені межеге жеткіз.' }
];
const PHRASES = [
  ['Сәлемдесу', ['Сәлем!', 'Қайырлы таң!', 'Қош келдің!', 'Сау бол!']],
  ['Мақтау', ['Жарайсың!', 'Үйің әдемі!', 'Кітаптарың көп екен!', 'Керемет оқисың!', 'Мықтысың!']],
  ['Шақыру', ['Қонаққа кел!', 'Бірге оқиық!', 'Асық ойнайық!', 'Бәйгеге қатысайық!']],
  ['Алғыс', ['Рахмет!', 'Рахмет, дәмді екен!']],
  ['Ертегі туралы', ['Маған «{t}» ұнады!', 'Сен «{t}» оқыдың ба?', '«{t}» оқып көр!']]
];
const GOAL = 300;

// ------------------------------------------------------------ Күй (браузерде сақталады)
const KEY = 'aul2-demo-v1';
const fresh = () => ({
  balance: 15, earned: 135, parts: ['kerege', 'uyq'], font: 21, grow: 20, seen: {},
  progress: {
    qarlygash: { page: 4, done: true, best: 75, last: { test: 45, rel: 0, ev: 0, read: 15, oral: 'ai' } },
    'tulki-tyrna': { page: 4, done: true, best: 60, last: { test: 30, rel: 0, ev: 0, read: 15, oral: 'ai' } },
    akbota: { page: 2, done: false, best: 0 }
  }
});
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { S = fresh(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* жеке режим */ } };

const ADJ = ['Батыл', 'Ақылды', 'Шапшаң', 'Мейірімді', 'Көңілді', 'Тапқыр', 'Зерек', 'Сергек', 'Алғыр', 'Қайратты'];
const ANI = ['Түлкі', 'Бүркіт', 'Құлын', 'Бота', 'Қоян', 'Аққу', 'Барыс', 'Тырна', 'Арқар', 'Құндыз', 'Торғай', 'Киік', 'Тиін', 'Үкі'];
const FELT = ['#F7F0E3', '#EADFCB', '#F2E6CF', '#E8D5B5'], DOOR = ['#C4473A', '#2F6DB0', '#4F8A5B', '#E9A93B'];
function kids(n) {
  const out = [];
  for (let i = 1; i < n; i++) {
    const k = (i * 7919) % 97;
    const parts = PARTS.slice(0, (k * 3) % 11).map((p) => p.id);
    out.push({ id: i, nickname: `${ADJ[k % ADJ.length]} ${ANI[(k * 5) % ANI.length]} ${10 + (k % 89)}`, parts, level: parts.length,
      earned: 80 + ((k * 131) % 1200), stories: 1 + (k % 14), felt: FELT[k % 4], door: DOOR[(k >> 1) % 4] });
  }
  return out;
}
let HOMES = [];
const me = () => ({ id: 0, me: true, nickname: 'Сен', parts: S.parts, level: S.parts.length, earned: S.earned, felt: '#F7F0E3', door: '#C4473A',
  stories: Object.values(S.progress).filter((p) => p.done).length });
const doneCount = () => Object.values(S.progress).filter((p) => p.done).length;
const nextFixed = () => PARTS.find((p) => !p.decor && !S.parts.includes(p.id) && (p.id !== 'tutin' || PARTS.filter((x) => x.decor).every((x) => S.parts.includes(x.id))));
function buildable() { // қазір орнатуға болатын бөліктер
  const fixed = PARTS.filter((p) => !p.decor && p.id !== 'tutin');
  const nf = fixed.find((p) => !S.parts.includes(p.id));
  if (nf) return [nf];
  const decor = PARTS.filter((p) => p.decor && !S.parts.includes(p.id));
  if (decor.length) return decor;
  return S.parts.includes('tutin') ? [] : [PARTS.find((p) => p.id === 'tutin')];
}
const canBuild = () => buildable().some((p) => p.cost <= S.balance);
const gameOpen = (g) => g.id === 'asyq' || S.parts.includes(PARTS.find((p) => p.game === g.id).id);

// ------------------------------------------------------------ Ою санағышы
let shown = S.balance;
function drawOrn(animate) {
  const target = S.balance;
  if (!animate || reduce) { shown = target; $('ornNum').textContent = target; return; }
  const from = shown, t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 700); shown = Math.round(from + (target - from) * k);
    $('ornNum').textContent = shown; if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  $('orn').classList.remove('bump'); void $('orn').offsetWidth; $('orn').classList.add('bump');
}
// «+15 ою» батырмадан санағышқа ұшады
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
function addOrn(n, fromEl) {
  if (n <= 0) return;
  S.balance += n; S.earned += n; save();
  fly(`+${n} ою`, fromEl);
  setTimeout(() => { drawOrn(true); refreshVillage(); }, reduce ? 0 : 750);
}

// ------------------------------------------------------------ Қарлығаш
let guideMuted = false;
function guide(text, force) {
  if (guideMuted && !force) return;
  $('guideText').textContent = text; $('guide').classList.remove('hide');
}
$('guideClose').onclick = () => { $('guide').classList.add('hide'); guideMuted = true; };
function guideDefault() {
  const nb = buildable().find((p) => p.cost <= S.balance);
  if (nb) guide(`${nb.name} орнатуға оюың жетті! «Менің үйім» батырмасын басып, өзің орнат.`, true);
  else if (!doneCount()) guide('Сәлем! Мен Қарлығашпын. Ертегі үйіне барып, бір ертегі таңда!');
  else {
    const nx = buildable()[0];
    guide(nx ? `${nx.name} орнату үшін тағы ${nx.cost - S.balance} ою керек. Ертегі үйіне барып оқы!` : 'Киіз үйің толық дайын! Енді досыңды қонаққа шақыр.');
  }
}

// ------------------------------------------------------------ Хабар
let tt = 0;
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); }

// ------------------------------------------------------------ Парақша
let lastFocus = null;
function openSheet(title, build) {
  lastFocus = document.activeElement;
  const box = $('sheetIn'); box.textContent = '';
  const head = el('div', 'sheet-head'); head.append(el('h2', null, title, { id: 'sheetTitle' }), el('button', 'close', '×', { 'aria-label': 'Жабу', on: closeSheet }));
  box.append(head); build(box);
  $('sheet').hidden = false; box.querySelector('.close').focus();
}
function closeSheet() { $('sheet').hidden = true; if (lastFocus) lastFocus.focus(); }
$('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

// ------------------------------------------------------------ Ертегі үйі
const coverArt = (s) => (s.cover ? `url(${s.cover})` : '');
const SCENE_BG = { steppe: 'linear-gradient(160deg,#F6D27A,#8DBF8F)', forest: 'linear-gradient(160deg,#A8D5AC,#4F8A5B)', mountain: 'linear-gradient(160deg,#CFE8F5,#A9A2B8)',
  lake: 'linear-gradient(160deg,#CFE8F5,#7FB4C9)', village: 'linear-gradient(160deg,#F7E3C4,#E9A93B)', night: 'linear-gradient(160deg,#2A2F5C,#4A5078)', desert: 'linear-gradient(160deg,#F6D27A,#C98A4B)' };
// Ертегі үйі: 3D ашылса — кітапхананың ішіне кіреміз, тізім төменгі тақтада
let inLibrary = false;
function libraryList(box, filter, again) {
    box.append(el('p', 'note', `${STORIES.length} ертегі. Бір ертегіден 100 оюға дейін жинайсың.`));
    const f = el('div', 'filters', null, { role: 'group', 'aria-label': 'Сүзгі' });
    [['all', 'Барлығы'], ['reading', 'Оқып жүрмін'], ['7–9 жас', '7–9 жас'], ['9–11 жас', '9–11 жас'], ['new', 'Жаңа']].forEach(([k, t]) => {
      f.append(el('button', null, t, { 'aria-pressed': String(filter === k), on: () => again(k) }));
    });
    box.append(f);
    const grid = el('div', 'covers');
    for (const s of STORIES) {
      const p = S.progress[s.id];
      if (filter === 'reading' && !(p && !p.done)) continue;
      if (filter === 'new' && p) continue;
      if (filter.includes('жас') && s.age !== filter) continue;
      const c = el('button', 'cover', null, { on: () => { leaveLibrary(); closeSheet(); openReader(s.id, p && !p.done ? p.page : 0); } });
      const art = el('div', 'art' + (s.cover ? '' : ' plain'), s.cover ? null : s.title.charAt(0), { 'aria-hidden': 'true' });
      art.style.backgroundImage = coverArt(s); if (!s.cover) art.style.background = SCENE_BG[s.scene] || SCENE_BG.steppe; c.append(art);
      c.append(el('b', null, s.title), el('small', null, `${s.age} · ${s.minutes} мин`));
      if (p && !p.done) c.append(el('span', 'cont', `Оқуды жалғастыру · ${p.page + 1}/${s.pages.length}`));
      else if (p && p.done) c.append(el('span', 'best', `${p.best} / 100 ою`));
      else c.append(el('small', null, 'Жаңа ертегі'));
      grid.append(c);
    }
    if (!grid.children.length) grid.append(el('p', 'note', 'Бұл жерде әзірге ертегі жоқ.'));
    box.append(grid);
}
function openLibrary(filter = 'all') {
  if (!view) { openSheet('Ертегі үйі', (box) => libraryList(box, filter, (k) => { closeSheet(); openLibrary(k); })); return; }
  closeCard();
  const vals = Object.values(S.progress);
  if (!inLibrary) view.enterLibrary({ total: STORIES.length, done: vals.filter((p) => p.done).length, reading: vals.filter((p) => !p.done).length });
  inLibrary = true;
  document.body.classList.add('busy');
  $('homeTop').hidden = false; $('homeBottom').hidden = false; $('homeBottom').classList.add('lib');
  $('hTitle').textContent = 'Ертегі үйі';
  $('hSub').textContent = 'Сөреден ертегі таңда';
  const b = $('homeBottomIn'); b.textContent = '';
  libraryList(b, filter, (k) => openLibrary(k));
}
function leaveLibrary() {
  if (!inLibrary) return;
  inLibrary = false; $('homeBottom').classList.remove('lib'); exitHome();
}
// ------------------------------------------------------------ Кітап
let R = null; // { s, page }
function openReader(id, page = 0) {
  const s = STORIES.find((x) => x.id === id);
  R = { s, page: Math.min(page, s.pages.length - 1) };
  if (!S.progress[id]) S.progress[id] = { page: 0, done: false, best: 0 };
  $('rTitle').textContent = s.title; $('rSub').textContent = `${s.age} · ${s.minutes} мин`;
  $('rArt').style.backgroundImage = coverArt(s); $('rArt').dataset.has = s.cover ? '1' : '';
  document.documentElement.style.setProperty('--fs', `${S.font}px`);
  document.body.classList.add('busy'); closeCard();
  $('reader').hidden = false; drawPage(); $('rNext').focus();
}
function drawPage() {
  const { s, page } = R, last = page === s.pages.length - 1;
  $('rText').textContent = s.pages[page];
  $('rArt').hidden = page !== 0 || !$('rArt').dataset.has;
  $('rNum').textContent = `${page + 1} / ${s.pages.length}`;
  $('rBar').style.width = `${((page + 1) / s.pages.length) * 100}%`;
  $('rPrev').disabled = page === 0;
  $('rNext').textContent = last ? 'Оқып болдым' : 'Келесі →';
  const p = S.progress[s.id]; if (!p.done) p.page = Math.max(p.page, page); save();
  $('rPage').scrollTop = 0;
}
$('rPrev').onclick = () => { if (R.page > 0) { R.page--; drawPage(); } };
$('rNext').onclick = () => {
  if (R.page < R.s.pages.length - 1) { R.page++; drawPage(); return; }
  const s = R.s; $('reader').hidden = true; startQuiz(s);
};
$('rClose').onclick = () => { $('reader').hidden = true; document.body.classList.remove('busy'); R = null; guideDefault(); };
$('fMinus').onclick = () => { S.font = Math.max(17, S.font - 2); save(); document.documentElement.style.setProperty('--fs', `${S.font}px`); };
$('fPlus').onclick = () => { S.font = Math.min(30, S.font + 2); save(); document.documentElement.style.setProperty('--fs', `${S.font}px`); };

// ------------------------------------------------------------ Қарлығаштың сұрақтары
let Q = null;
function quizBox() { const b = $('quizIn'); b.textContent = ''; return b; }
function who(text) {
  const w = el('div', 'q-who'); const img = el('img', null, null, { src: 'swallow.svg', alt: '', width: '56', height: '56' });
  w.append(img, el('p', null, text)); return w;
}
function startQuiz(s) {
  Q = { s, i: 0, right: 0, wrongPages: [], test: 0, read: 15, oral: '' };
  document.body.classList.add('quizing'); $('quiz').hidden = false; askQ();
}
function askQ() {
  const { s, i } = Q, q = s.quiz.questions[i];
  const b = quizBox();
  b.append(who(i === 0 ? 'Ертегіні есіңе түсіріп көр! Мен үш сұрақ қоямын.' : 'Жарайсың, келесі сұрақ!'));
  b.append(el('div', 'q-step', `${i + 1}-сұрақ / 3 · дұрыс жауапқа 15 ою`), el('h2', 'q-text', q.q, { id: 'qTitle' }));
  const opts = el('div', 'opts');
  q.options.forEach((o, k) => opts.append(el('button', null, o, { on: (e) => answer(k, e.currentTarget) })));
  b.append(opts); opts.firstChild.focus();
}
function answer(k, btn) {
  const { s, i } = Q, q = s.quiz.questions[i];
  const all = [...$('quizIn').querySelectorAll('.opts button')];
  all.forEach((x) => { x.disabled = true; });
  if (k === q.correct) { btn.classList.add('right'); Q.right++; Q.test += 15; fly('+15 ою', btn); }
  else { btn.classList.add('wrong'); all[q.correct].classList.add('right'); if (q.page) Q.wrongPages.push(q.page); }
  const note = el('p', 'q-note', k === q.correct ? 'Дұрыс! Тамаша есіңде сақтапсың.' : `Дұрыс жауап жасылмен белгіленді.${q.page ? ` Бұл туралы ${q.page}-бетте жазылған.` : ''}`);
  const next = el('button', 'btn-main', i < 2 ? 'Келесі сұрақ' : 'Ауызша сұраққа өту', { on: () => { Q.i++; if (Q.i < 3) askQ(); else askOral(); } });
  $('quizIn').append(note, next); next.focus();
}
function askOral() {
  const b = quizBox();
  b.append(who('Енді өз сөзіңмен айтып бер. Жауабыңды айтсаң да, жазсаң да болады.'));
  b.append(el('div', 'q-step', 'Ауызша сұрақ · 40 оюға дейін'), el('h2', 'q-text', Q.s.quiz.open, { id: 'qTitle' }));
  const mic = el('div', 'mic');
  mic.append(el('button', 'btn-line', '🎤 Жауапты жазу', { on: () => toast('Нақты сайтта микрофон қосылады. Нұсқада жауапты теріп жаз.') }));
  b.append(mic);
  const ta = el('textarea', null, null, { 'aria-label': 'Жауабың', placeholder: 'Мысалы: Ол досына көмектесті, себебі…' });
  b.append(ta);
  b.append(el('button', 'btn-main', 'Жауапты жіберу', { on: () => { Q.oral = ta.value.trim(); if (Q.oral.length < 3) { toast('Бір-екі сөйлем жазып көр.'); return; } finish(); } }));
  ta.focus();
}
function finish() {
  // Нұсқада ЖИ жоқ: ауызша жауапқа қарапайым ереже бойынша баға беріледі
  const len = Q.oral.length, rel = len > 60 ? 17 : len > 25 ? 13 : 7, ev = len > 60 ? 15 : len > 25 ? 10 : 4;
  const total = Q.test + rel + ev + Q.read;
  const p = S.progress[Q.s.id], before = p.best || 0, gain = Math.max(0, total - before);
  const firstDone = !p.done;
  p.done = true; p.best = Math.max(before, total); p.last = { test: Q.test, rel, ev, read: Q.read };
  const b = quizBox();
  b.append(who(Q.right === 3 ? 'Керемет! Барлық сұраққа дұрыс жауап бердің!' : 'Жарайсың! Әр оқыған сайын есіңде көбірек қалады.'));
  const big = el('div', 'res-big'); big.append(el('b', null, `${total}`), el('span', null, 'ою / 100'));
  b.append(big);
  const rows = el('div', 'rows');
  [['Тест (3 сұрақ)', `${Q.test} / 45`], ['Сұраққа сәйкес жауап', `${rel} / 20`], ['Ертегімен негіздеу', `${ev} / 20`], ['Соңына дейін оқу', `${Q.read} / 15`]]
    .forEach(([a, c]) => { const r = el('div'); r.append(el('span', null, a), el('span', null, c)); rows.append(r); });
  b.append(rows);
  b.append(el('p', 'note', 'Нұсқада ауызша жауапқа ЖИ емес, қарапайым ереже баға береді. Нақты сайтта ЖИ бағалайды.'));
  if (Q.wrongPages.length) {
    const pg = Q.wrongPages[0];
    b.append(el('p', 'q-note', `${pg}-бетті қайта оқып көр, сонда жауабы бар.`));
    b.append(el('button', 'btn-line', `${pg}-бетті оқу`, { on: () => { $('quiz').hidden = true; document.body.classList.remove('quizing'); openReader(Q.s.id, pg - 1); } }));
  }
  const gainNote = before ? (gain ? `Бұрынғы ең жақсы нәтижең ${before} еді. Айырмасы қосылады: +${gain} ою.` : `Бұрынғы нәтижең ${before}. Жаңа ою қосылмады, бірақ ертегіні тағы бір есіңе түсірдің!`) : `+${gain} ою санағышыңа құйылады!`;
  b.append(el('p', 'q-note', gainNote));
  const after = el('div', 'two');
  after.append(el('button', 'btn-line', 'Ауылға қайту', { on: () => endQuiz(false) }));
  const go = el('button', 'btn-main', 'Үйіме барып орнату', { on: () => endQuiz(true) });
  after.append(go); b.append(after);
  save();
  const big0 = big.querySelector('b');
  addOrn(gain, big0);
  if (firstDone) setTimeout(() => view && view.setLanterns(doneCount()), 800);
  setTimeout(() => { go.hidden = !canBuild(); }, reduce ? 10 : 800);
  go.hidden = true;
}
function endQuiz(toHome) {
  $('quiz').hidden = true; document.body.classList.remove('busy', 'quizing'); R = null;
  if (toHome) { goHome(); } else guideDefault();
}

// ------------------------------------------------------------ Үй карточкасы
let current = null;
function openCard(h) {
  current = h;
  const box = $('cardIn'); box.textContent = '';
  const head = el('div', 'card-head');
  const t = el('div'); t.append(el('h2', null, h.me ? 'Менің үйім' : h.nickname, { id: 'cName' }));
  t.append(el('div', 'sub', h.me ? `${doneCount()} ертегі · барлығы ${S.earned} ою жиналды` : `${h.stories} ертегі · ${h.earned} ою`));
  head.append(t, el('button', 'close', '×', { 'aria-label': 'Жабу', on: closeCard })); box.append(head);
  const parts = el('div', 'parts');
  PARTS.forEach((p) => parts.append(el('span', 'part' + ((h.me ? S.parts : h.parts).includes(p.id) ? ' on' : ''), p.name)));
  box.append(parts);
  if (h.me) {
    const opts = buildable();
    if (!opts.length) box.append(el('p', 'unlock', 'Киіз үйің толық дайын! Барлық ойын ашық.'));
    else if (opts.length === 1) {
      const p = opts[0], ok = p.cost <= S.balance;
      box.append(el('button', 'btn-main', ok ? `${p.name} орнату · ${p.cost} ою` : `${p.name}: ${p.cost} ою керек`, { on: (e) => build(p, e.currentTarget) }));
      if (!ok) box.lastChild.disabled = true;
      box.append(el('p', 'note', ok ? `Орнатсаң, «${GAMES.find((g) => g.id === p.game).name}» ойыны ашылады.` : `Тағы ${p.cost - S.balance} ою жина: ертегі оқы. Сосын «${GAMES.find((g) => g.id === p.game).name}» ойыны ашылады.`));
      if (!ok) box.append(el('button', 'btn-line', 'Ертегі үйіне бару →', { on: () => { closeCard(); goLibrary(); } }));
    } else {
      box.append(el('p', 'q-note', 'Үйіңді өзің безендір: қайсысын бірінші орнатасың?'));
      const d = el('div', 'decor');
      for (const p of opts) {
        const bt = el('button', null, null, { on: (e) => build(p, e.currentTarget) });
        bt.append(el('span', null, p.name), el('small', null, `${p.cost} ою · ${GAMES.find((g) => g.id === p.game).name}`));
        bt.disabled = p.cost > S.balance; d.append(bt);
      }
      box.append(d);
    }
    const two = el('div', 'two');
    two.append(el('button', 'btn-main alt', 'Үйге кіру', { on: () => enterHome(me()) }), el('button', 'btn-line', 'Ойындарым', { on: openGames }));
    box.append(two);
  } else {
    box.append(el('button', 'btn-line', 'Жылы сөз айту', { on: () => openPhrases(h) }));
    if (h.level >= 4) box.append(el('button', 'btn-main alt', 'Қонаққа бару', { on: () => enterHome(h) }));
    box.append(el('p', 'note', 'Балалар тек дайын сөздермен сөйлеседі: еркін чат жоқ.'));
  }
  $('card').classList.add('open'); $('card').setAttribute('aria-hidden', 'false');
}
function closeCard() { current = null; $('card').classList.remove('open'); $('card').setAttribute('aria-hidden', 'true'); }
function build(p, btn) {
  if (p.cost > S.balance) return;
  S.balance -= p.cost; S.parts.push(p.id); save(); drawOrn(true);
  const mine = HOMES.find((h) => h.me); Object.assign(mine, me());
  if (view) view.rebuildHome(mine);
  const g = GAMES.find((x) => x.id === p.game);
  toast(`${p.name} орнатылды! Жаңа ойын ашылды: «${g.name}»`);
  refreshVillage(); openCard(mine);
  guide(`${p.name} орнына түсті! «${g.name}» ойыны ашылды. Ойын алаңына барып көр.`, true);
}

// ------------------------------------------------------------ Жылы сөздер
function openPhrases(h) {
  const t = STORIES[(h.id * 3) % STORIES.length].title;
  openSheet(`${h.nickname}: не айтасың?`, (box) => {
    for (const [g, list] of PHRASES) {
      const grp = el('div', 'phr-group'); grp.append(el('h3', null, g));
      const r = el('div', 'reacts');
      for (const ph of list) { const text = ph.replace('{t}', t); r.append(el('button', null, text, { on: () => { closeSheet(); toast(`Жіберілді: «${text}»`); } })); }
      grp.append(r); box.append(grp);
    }
    box.append(el('p', 'note', 'Еркін чат жоқ: бөтен адам балаға жаза алмайды. Ұнамаған баланы бұғаттауға болады.'));
  });
}

// ------------------------------------------------------------ Ойын алаңы
function openGames() {
  closeCard();
  openSheet('Ойын алаңы', (box) => {
    const open = GAMES.filter(gameOpen).length;
    box.append(el('p', 'note', `${open} / ${GAMES.length} ойын ашық. Үйіңе жаңа бөлік орнатқан сайын бір ойын ашылады. Бүгінгі ойын уақыты: 20 минут.`));
    const tiles = el('div', 'tiles');
    for (const g of GAMES) {
      const ok = gameOpen(g), part = PARTS.find((p) => p.game === g.id);
      const t = el('button', 'tile' + (ok ? ' ready' : ' locked'), null, {
        on: () => {
          if (!ok) { toast(`${part.name} орнатсаң, «${g.name}» ашылады.`); return; }
          if (g.playable) { closeSheet(); playAsyq(); } else toast(`«${g.name}» келесі кезеңде жасалады. Нұсқада тек асық ату ойналады.`);
        }
      });
      t.append(el('b', null, g.name), el('small', null, ok ? g.about : `${part.name} орнатсаң ашылады`));
      tiles.append(t);
    }
    box.append(tiles);
  });
}
// Асық ату: жолақтағы белгі жасыл тұсқа келгенде «Ату!» бас
function playAsyq() {
  const box = $('gameIn'); box.textContent = '';
  document.body.classList.add('busy'); $('game').hidden = false;
  box.append(el('h2', null, 'Асық ату', { id: 'gTitle' }), el('p', 'note', 'Белгі жасыл тұсқа келгенде «Ату!» батырмасын бас. 5 рет атасың.'));
  const row = el('div', 'asyqs'); for (let i = 0; i < 5; i++) row.append(el('i')); box.append(row);
  const pw = el('div', 'power', null, { 'aria-hidden': 'true' }); const mk = el('span'); pw.append(mk); box.append(pw);
  const info = el('p', 'q-note', 'Атуға 5 сақа қалды'); box.append(info);
  const shoot = el('button', 'btn-main', 'Ату!'); box.append(shoot);
  const exit = el('button', 'btn-line', 'Ауылға қайту', { on: () => { cancelAnimationFrame(raf); $('game').hidden = true; document.body.classList.remove('busy'); } });
  box.append(exit);
  let x = 0, dir = 1, raf = 0, shots = 5, won = 0;
  const speed = reduce ? 0.006 : 0.012;
  const tick = () => { x += dir * speed; if (x > 1 || x < 0) { dir = -dir; x = Math.max(0, Math.min(1, x)); } mk.style.left = `calc(${x * 100}% - 4px)`; raf = requestAnimationFrame(tick); };
  tick();
  shoot.focus();
  shoot.onclick = () => {
    if (!shots) return;
    shots--;
    const hit = x > 0.38 && x < 0.62;
    if (hit) { const a = row.querySelector('i:not(.out)'); if (a) { a.classList.add('out'); won++; } }
    info.textContent = hit ? `Тиді! ${won} асық ұттың.` : 'Сәл ғана жетпеді. Тағы көр!';
    if (!shots) {
      cancelAnimationFrame(raf); shoot.disabled = true;
      info.textContent = won ? `Ойын бітті: ${won} асық ұттың! Асықтарың сандығыңда сақталады.` : 'Ойын бітті. Келесі жолы міндетті түрде тигізесің!';
    }
  };
}

// ------------------------------------------------------------ Шамдар жолы, құрмет төбесі, бәйтерек
function openLanterns() {
  openSheet('Шамдар жолы', (box) => {
    box.append(el('p', 'note', `Аяқталған әр ертегі үшін бір шам жанады. Жанған шам: ${doneCount()} / 100.`));
    const l = el('div', 'lamps', null, { 'aria-hidden': 'true' });
    for (let i = 0; i < 30; i++) l.append(el('i', i < doneCount() ? 'on' : null));
    box.append(l);
    const ul = el('ul', 'list');
    for (const s of STORIES) { const p = S.progress[s.id]; if (p && p.done) { const li = el('li'); li.append(el('b', null, s.title), el('span', null, `${p.best} ою`)); ul.append(li); } }
    if (!ul.children.length) ul.append(el('li', null, 'Әзірге шам жанған жоқ. Бірінші ертегіңді оқы!'));
    box.append(ul);
  });
}
function openHonor() {
  openSheet('Құрмет төбесі', (box) => {
    const all = [...HOMES].sort((a, b) => (b.me ? S.earned : b.earned) - (a.me ? S.earned : a.earned));
    const myPlace = all.findIndex((h) => h.me) + 1;
    box.append(el('p', 'note', `Рейтинг барлық жиналған ою бойынша. Үйге жұмсаған оюың рейтингтен азаймайды. Сенің орның: ${myPlace}.`));
    const ul = el('ul', 'list');
    all.slice(0, 10).forEach((h, i) => {
      const li = el('li', h.me ? 'me' : null);
      li.append(el('b', null, `${i + 1}. ${h.me ? 'Сен' : h.nickname}`), el('span', null, `${h.me ? S.earned : h.earned} ою`)); ul.append(li);
    });
    if (myPlace > 10) { const li = el('li', 'me'); li.append(el('b', null, `${myPlace}. Сен`), el('span', null, `${S.earned} ою`)); ul.append(li); }
    box.append(ul);
  });
}
function goalPages() { return 120 + doneCount() * 5 + Math.round(HOMES.length * 1.5); }
function openGoal() {
  openSheet('Ауылдың бәйтерегі', (box) => {
    const p = goalPages();
    box.append(el('p', 'q-note', `Осы аптада бүкіл ауыл ${p} бет оқыды. Мақсат: ${GOAL} бет.`));
    box.append(el('p', 'note', 'Мақсатқа жеткенде бәйтерек жарқырап, ауылда той болады. Сол күні кірмеген бала тойды кейін көреді.'));
    box.append(el('button', 'btn-main alt', 'Тойды көріп алу (нұсқа)', { on: () => { closeSheet(); view && view.replay(); } }));
  });
}

// ------------------------------------------------------------ Үйдің іші
function enterHome(h) {
  closeCard();
  const books = h.me ? STORIES.filter((s) => S.progress[s.id] && S.progress[s.id].done).map((s) => ({ title: s.title, points: S.progress[s.id].best }))
    : STORIES.slice(0, h.stories % 11).map((s) => ({ title: s.title, points: 60 }));
  const data = { ...h, books, guests: h.me ? [] : ['Сен'], reading: h.me && STORIES.some((s) => S.progress[s.id] && !S.progress[s.id].done) };
  document.body.classList.add('busy');
  $('homeTop').hidden = false; $('homeBottom').hidden = false;
  $('hTitle').textContent = h.me ? 'Менің үйім' : `${h.nickname.replace(/ \d+$/, '')} үйі`;
  $('hSub').textContent = `${books.length} кітап · ${h.level}/10 бөлік`;
  const b = $('homeBottomIn'); b.textContent = '';
  if (h.me) {
    const reading = STORIES.filter((s) => S.progress[s.id] && !S.progress[s.id].done);
    b.append(el('p', null, reading.length ? `Дастарқанда бетбелгі салынған кітап бар: «${reading[0].title}».` : 'Оқылған әр ертегі сөреге кітап болып қосылады.'));
    const two = el('div', 'two');
    if (reading.length) two.append(el('button', 'btn-main', 'Оқуды жалғастыру', { on: () => { exitHome(); openReader(reading[0].id, S.progress[reading[0].id].page); } }));
    two.append(el('button', 'btn-line', 'Сандық: жетістіктер', { on: openChest }));
    if (!reading.length) two.append(el('button', 'btn-line', 'Досымды шақыру', { on: () => toast('Нақты сайтта досыңды таңдап шақырасың.') }));
    b.append(two);
  } else {
    b.append(el('p', null, 'Сен қонақсың! Үй иесіне жылы сөз қалдыр.'));
    b.append(el('button', 'btn-line wide', 'Жылы сөз айту', { on: () => openPhrases(h) }));
  }
  if (view) view.enterHome(data);
}
function exitHome() { $('homeTop').hidden = true; $('homeBottom').hidden = true; document.body.classList.remove('busy'); if (view) view.exitHome(); }
$('hExit').onclick = () => { if (inLibrary) leaveLibrary(); else exitHome(); guideDefault(); };
function openChest() {
  openSheet('Сандық: жетістіктерім', (box) => {
    const rows = el('div', 'rows');
    const add = (a, c) => { const r = el('div'); r.append(el('span', null, a), el('span', null, c)); rows.append(r); };
    add('Жиналған ою (барлығы)', `${S.earned}`); add('Қолдағы ою', `${S.balance}`); add('Оқылған ертегі', `${doneCount()}`);
    add('Үй бөліктері', `${S.parts.length} / 10`); add('Ашық ойындар', `${GAMES.filter(gameOpen).length} / ${GAMES.length}`);
    box.append(rows, el('h3', null, 'Әр ертегінің ең жақсы нәтижесі'));
    const ul = el('ul', 'list');
    for (const s of STORIES) { const p = S.progress[s.id]; if (p && p.done) { const li = el('li'); li.append(el('b', null, s.title), el('span', null, `${p.best} / 100 ою`)); ul.append(li); } }
    box.append(ul);
  });
}

// ------------------------------------------------------------ Ауыл
let view = null;
function refreshVillage() {
  $('goalNum').textContent = `${goalPages()}/${GOAL}`;
  if (!view) return;
  view.setMarker(canBuild() ? 0 : null);
  view.setGoal(goalPages() / GOAL);
}
function setGrow(n) {
  S.grow = n; save();
  document.querySelectorAll('[data-grow]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.grow) === n)));
  HOMES = [me(), ...kids(n)];
  let fit = HOMES.length;
  if (view) fit = view.placeHomes(HOMES);
  const rest = HOMES.length - fit, nb = [];
  if (rest > 0) { nb.push({ name: 'Жайлау ауылы', count: Math.min(rest, 40) }); if (rest > 40) nb.push({ name: 'Көл жағасы', count: rest - 40 }); }
  if (view) { view.setNeighbours(nb); if (nb.length) setTimeout(() => view.focusNeighbour(0), 300); }
  refreshVillage();
  if (n > 20) toast(nb.length ? `Ауылға ${fit} үй сыйды. Қалғандары үшін жанынан ${nb.map((v) => `«${v.name}»`).join(' және ')} ашылды.` : `Ауыл өсті: ${fit} үй.`);
}
document.querySelectorAll('[data-grow]').forEach((b) => { b.onclick = () => { setGrow(Number(b.dataset.grow)); if (view) view.focusTree(); }; });

function goLibrary() { closeCard(); if (view) view.focusPlace('library'); setTimeout(openLibrary, view && !reduce ? 900 : 0); }
function goHome() { const h = HOMES.find((x) => x.me); if (view) view.focusHome(0); openCard(h); }
$('dLib').onclick = goLibrary;
$('dHome').onclick = goHome;
$('dGames').onclick = () => { if (view) view.focusPlace('games'); setTimeout(openGames, view && !reduce ? 900 : 0); };
$('dHonor').onclick = () => { closeCard(); if (view) view.focusPlace('honor'); setTimeout(openHonor, view && !reduce ? 900 : 0); };
$('orn').onclick = openChest;
$('goalChip').onclick = openGoal;
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('sheet').hidden) closeSheet(); else if (current) closeCard();
});

function onPlace(name) {
  closeCard();
  const later = (f) => setTimeout(f, reduce ? 0 : 800);
  if (name === 'library') later(openLibrary);
  else if (name === 'games') later(openGames);
  else if (name === 'honor') later(openHonor);
  else if (name === 'lanterns') later(openLanterns);
  else if (name.startsWith('neighbour')) toast('Көрші ауыл: жолмен барып, ондағы балалардың үйлерін көресің (нақты сайтта).');
}

(async function main() {
  try {
    const mod = await import('./aul3d.js');
    view = mod.view;
    await Promise.race([mod.start({ onHome: openCard, onEmpty: closeCard, onShelf: () => { if (inLibrary) { const g = document.querySelector('#homeBottomIn .covers'); if (g) g.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); } else openChest(); }, onPlace, onTouch: () => {} }), new Promise((r) => setTimeout(r, 4000))]);
  } catch (e) { console.warn('3D ашылмады', e); view = null; }
  if (!view) {
    // 3D ашылмаған құрылғы: бос экран емес, түсінікті хабар мен жерлердің батырмалары
    document.body.classList.add('no3d');
    const m = el('div', 'ui no3d-note');
    m.append(el('p', null, 'Бұл құрылғыда 3D ауыл ашылмады. Төмендегі батырмалар бәрібір жұмыс істейді: ертегі оқып, ою жинай бер!'));
    document.body.append(m);
  }
  setGrow(S.grow || 20);
  if (view) view.setLanterns(doneCount());
  drawOrn(false);
  $('loading').hidden = true;
  guideDefault();
})();

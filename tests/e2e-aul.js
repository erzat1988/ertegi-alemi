// Ертегі ауылы: ою жинау, үй тұрғызу, апталық мақсат пен той, шақыру, қонаққа бару,
// жылы сөз, бұғаттау және 3D / тізім түріндегі бет.
// Сервер іске қосулы болуы керек: ADMIN_TOKEN=... DB_FILE=... npm start
const { chromium } = require('playwright');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const BASE = process.env.BASE || 'http://localhost:3000';
const ADMIN = process.env.ADMIN_TOKEN || 'admin-test-token-123';
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'ertegi.db');
const db = new DatabaseSync(DB_FILE, { readOnly: true });
const ok = (...a) => console.log('✔', ...a);
function assert(c, m) { if (!c) throw new Error('FAIL: ' + m); }

function client() {
  let cookie = '';
  const call = async (method, p, body, admin) => {
    const headers = { 'Content-Type': 'application/json', 'X-Ertegi': '1', cookie };
    if (admin) headers['X-Admin-Token'] = ADMIN;
    const r = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, j: await r.json().catch(() => ({})) };
  };
  call.cookie = () => cookie;
  return call;
}
async function register(call) {
  for (let i = 0; i < 6; i++) {
    const n = (await call('GET', '/api/auth/nicknames')).j.options;
    const r = await call('POST', '/api/auth/register', { nickname: n[i % 3], password: 'secret123' });
    if (r.status === 201) return n[i % 3];
  }
  throw new Error('register failed');
}
// Ертегіні соңына дейін оқып, тестке дұрыс жауап беріп, ауызша жауапты теріп жібереді
async function readStory(call, sid) {
  const st = (await call('GET', '/api/stories/' + sid)).j;
  let pageOrn = 0;
  for (let p = 1; p < st.pages.length; p++) pageOrn += (await call('PUT', '/api/progress/' + sid, { page: p })).j.ornaments || 0;
  pageOrn += (await call('PUT', '/api/progress/' + sid, { page: st.pages.length - 1, readComplete: true })).j.ornaments || 0;
  const q = (await call('POST', '/api/quiz/start', { storyId: sid })).j;
  const quiz = JSON.parse(db.prepare('SELECT quiz_json FROM stories WHERE id = ?').get(sid).quiz_json);
  await call('POST', `/api/quiz/${q.quizId}/answers`, { answers: quiz.questions.map((x) => x.correct) });
  const f = (await call('POST', `/api/quiz/${q.quizId}/oral`, { answer: 'Ол досына көмектесті, себебі досы қиналды.', method: 'typed' })).j;
  return { pages: st.pages.length, pageOrn, resultOrn: f.ornaments, balance: f.ornamentBalance };
}

(async () => {
  const A = client(), Bk = client(), C = client();
  const nameA = await register(A); await register(Bk); await register(C);
  const ids = (await A('GET', '/api/stories?size=20')).j.items.map((x) => x.id).slice(0, 8);

  // --- Ою: беттер, нәтиже, қайта оқу
  const v0 = (await A('GET', '/api/village')).j;
  const goal = v0.goal.pages + 12;
  assert((await A('PUT', '/api/admin/village/goal', { goal }, true)).status === 200, 'admin sets weekly goal');
  assert((await A('PUT', '/api/admin/village/goal', { goal: 3 }, true)).status === 400, 'too small goal rejected');
  const r1 = await readStory(A, ids[0]);
  assert(r1.pageOrn === r1.pages, `page ою = pages (${r1.pageOrn}/${r1.pages})`);
  assert(r1.resultOrn >= 9, `result ою for 3 correct answers + finish (${r1.resultOrn})`);
  const again = await readStory(A, ids[0]);
  assert(again.pageOrn === 0 && again.resultOrn === 0, 're-reading gives no new ою');
  const pages1 = (await A('GET', '/api/stories/' + ids[1])).j.pages.length;
  const jump = await A('PUT', '/api/progress/' + ids[1], { page: 999 });
  const jump2 = await A('PUT', '/api/progress/' + ids[1], { page: 999 });
  assert(jump.j.ornaments < pages1 && jump2.j.ornaments === 0, `page beyond the story is capped (${jump.j.ornaments} < ${pages1}, then 0)`);
  assert((await A('PUT', '/api/progress/no-such-story', { page: 1 })).status === 404, 'unknown story gives no ою');
  ok('ою: беттер, нәтиже, қайта оқу');

  // --- Үй бөліктері
  let v = (await A('GET', '/api/village')).j;
  assert(v.me.level === 0 && v.me.next.name === 'кереге', 'starts with no parts');
  for (const sid of ids.slice(1)) await readStory(A, sid);
  let level = 0;
  for (;;) { const r = await A('POST', '/api/village/buy'); if (r.status !== 200) { assert(['not_enough', 'done'].includes(r.j.code), 'buy stops: ' + r.j.error); break; } level = r.j.level; }
  assert(level >= 4, `A has туырлық after 8 stories (level ${level})`);
  ok('үй бөліктері: деңгей', level);

  // --- Апталық мақсат пен той
  v = (await A('GET', '/api/village')).j;
  assert(v.goal.reached && v.goal.pages >= goal, `goal reached ${v.goal.pages}/${v.goal.goal}`);
  assert(v.celebration && v.celebration.myPages > 0 && v.celebration.top.some((t) => t.me), 'celebration memory with my pages');
  ok('бәйтерек: мақсат орындалды, той естелігі бар');

  // --- Шақыру, жылы сөз, бұғаттау
  const idB = (await Bk('GET', '/api/village')).j.me.id, idC = (await C('GET', '/api/village')).j.me.id;
  assert((await Bk('POST', '/api/village/invite', { to: [v.me.id] })).status === 400, 'B without туырлық cannot invite');
  assert((await A('POST', '/api/village/invite', { to: [idB] })).status === 200, 'A invites B');
  assert((await A('POST', '/api/village/react', { to: idB, phrase: 0 })).status === 200, 'A sends a phrase');
  assert((await A('POST', '/api/village/react', { to: idB, phrase: 0 })).status === 400, 'cooldown between phrases');
  assert((await A('POST', '/api/village/react', { to: idB, phrase: 99 })).status === 400, 'only preset phrases');
  assert((await C('POST', '/api/village/block', { id: v.me.id })).status === 200, 'C blocks A');
  assert((await A('POST', '/api/village/react', { to: idC, phrase: 1 })).status === 400, 'blocked: A cannot write to C');
  assert((await A('GET', '/api/village/homes/' + idC)).status === 404, 'blocked: A cannot open C home');
  assert((await client()('GET', '/api/village')).status === 401, 'village needs login');
  ok('шақыру, жылы сөз, бұғаттау');
  for (const sid of ids.slice(0, 2)) await readStory(Bk, sid); // B кереге алатындай ою жинайды

  // --- Бет: B шақыруды қабылдап, A үйіне барады
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (call, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
    const [n, val] = call.cookie().split('='); await ctx.addCookies([{ name: n, value: val, url: BASE }]);
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    return { page, errs };
  };
  const b = await open(Bk);
  await b.page.goto(BASE + '/aul.html');
  await b.page.waitForSelector('#loading', { state: 'hidden', timeout: 30000 });
  await b.page.waitForSelector('#askSheet:not([hidden])');
  assert((await b.page.textContent('#askTitle')).includes(nameA.replace(/ \d+$/, '')), 'B sees the invite');
  await b.page.click('#askYes');
  await b.page.waitForSelector('#homeTop:not([hidden])');
  assert((await b.page.textContent('#hSub')).startsWith('8 кітап'), 'inside A home: 8 books');
  await b.page.click('#hBooks2');
  assert((await b.page.locator('#infoList li').count()) === 8, 'A shelf lists 8 stories');
  await b.page.click('#infoClose');
  await b.page.click('#hReacts button >> nth=0');
  // хабарлар кезекпен шығады: алдымен A-ның сөзі, сосын «Жіберілді»
  await b.page.waitForFunction(() => document.getElementById('toast').textContent.includes('Жіберілді'), null, { timeout: 12000 });
  await b.page.click('#hExit');
  await b.page.click('#goMe'); await b.page.waitForSelector('#card.open');
  const before = await b.page.textContent('#balance');
  await b.page.click('#cBuy'); await b.page.waitForTimeout(500);
  assert((await b.page.textContent('#cParts')) === '1/10' && before !== await b.page.textContent('#balance'), 'B builds кереге from the card');
  assert(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll at 390px');
  assert(!b.errs.length, 'no console errors: ' + b.errs.join(' | '));
  ok('бет: шақыру → қонақ → сөре → жылы сөз → кереге');

  // --- WebGL жоқ құрылғы: үйлер тізімі
  const c = await open(C, { reducedMotion: 'reduce' });
  await c.page.addInitScript(() => {
    const g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/.test(t) ? null : g.call(this, t, ...r); };
  });
  await c.page.goto(BASE + '/aul.html');
  await c.page.waitForSelector('#loading', { state: 'hidden', timeout: 30000 });
  assert(await c.page.isVisible('#flat') && (await c.page.locator('#flatList li').count()) >= 2, 'list of homes without WebGL');
  assert(!(await c.page.textContent('#flatList')).includes(nameA), 'blocked child is hidden from C');
  assert(!c.errs.length, 'no console errors (flat): ' + c.errs.join(' | '));
  ok('3D жоқ құрылғыда тізім, бұғатталған бала көрінбейді');
  await browser.close();
  console.log('Ауыл тесттері өтті.');
})().catch((e) => { console.error(e.message || e); process.exit(1); });

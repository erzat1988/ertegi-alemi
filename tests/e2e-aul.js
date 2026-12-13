// Ертегі ауылы: ою (= ұпай) жинау, үй тұрғызу (әшекейді таңдау, ойындар ашылады), апталық мақсат пен той, шақыру, қонаққа бару,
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

  // --- Ою = ұпай: беттер ою бермейді (тек апталық мақсатқа), нәтиже ою береді, қайта оқу — тек айырмасы
  const v0 = (await A('GET', '/api/village')).j;
  const goal = v0.goal.pages + 12;
  assert((await A('PUT', '/api/admin/village/goal', { goal }, true)).status === 200, 'admin sets weekly goal');
  assert((await A('PUT', '/api/admin/village/goal', { goal: 3 }, true)).status === 400, 'too small goal rejected');
  const r1 = await readStory(A, ids[0]);
  assert(r1.pageOrn === 0, 'pages give no ою');
  assert(r1.resultOrn === 60 && r1.balance === 60, `demo result: 45 test + 15 reading = 60 ою (${r1.resultOrn})`);
  const again = await readStory(A, ids[0]);
  assert(again.resultOrn === 0 && again.balance === 60, 're-reading with the same result gives no new ою');
  const g0 = (await A('GET', '/api/village')).j.goal.pages;
  const pages1 = (await A('GET', '/api/stories/' + ids[1])).j.pages.length;
  await A('PUT', '/api/progress/' + ids[1], { page: 999 }); await A('PUT', '/api/progress/' + ids[1], { page: 999 });
  const g1 = (await A('GET', '/api/village')).j.goal.pages;
  assert(g1 - g0 < pages1, `page beyond the story is capped for the goal (${g1 - g0} < ${pages1})`);
  assert((await A('PUT', '/api/progress/no-such-story', { page: 1 })).status === 404, 'unknown story');
  ok('ою = ұпай: нәтиже 60, қайта оқу 0, беттер тек мақсатқа');

  // --- Үй бөліктері: ретпен, әшекейлерді бала таңдайды, әр бөлік бір ойын ашады
  let v = (await A('GET', '/api/village')).j;
  assert(v.me.level === 0 && v.me.buildable.join() === 'kerege' && v.me.games.join() === 'asyq', 'starts with no parts, 1 game');
  assert((await A('POST', '/api/village/buy', { part: 'tekemet' })).status === 400, 'decor before structure refused');
  for (const sid of ids.slice(1)) await readStory(A, sid);
  let level = 0;
  for (;;) { const r = await A('POST', '/api/village/buy'); if (r.status !== 200) { assert(['not_enough', 'done'].includes(r.j.code), 'buy stops: ' + r.j.error); break; } level = r.j.level; }
  v = (await A('GET', '/api/village')).j;
  assert(level === 5 && v.me.balance === 10, `8 stories = 480 ою → кереге…есік (level ${level}, left ${v.me.balance})`);
  assert(v.me.buildable.length === 4 && !v.me.buildable.includes('tutin'), 'decor choice: 4 options, түтін last');
  assert(v.me.games.length === 6, 'six games open');
  ok('үй бөліктері: 5 бөлік, 6 ойын, әшекейді таңдау');

  // --- Апталық мақсат пен той
  v = (await A('GET', '/api/village')).j;
  assert(v.goal.reached && v.goal.pages >= goal, `goal reached ${v.goal.pages}/${v.goal.goal}`);
  assert(v.celebration && v.celebration.myPages > 0 && v.celebration.top.some((t) => t.me), 'celebration memory with my pages');
  ok('бәйтерек: мақсат орындалды, той естелігі бар');

  // --- Шақыру, жылы сөз, бұғаттау
  const idB = (await Bk('GET', '/api/village')).j.me.id, idC = (await C('GET', '/api/village')).j.me.id;
  assert((await Bk('POST', '/api/village/invite', { to: [v.me.id] })).status === 400, 'B without туырлық cannot invite');
  assert((await A('POST', '/api/village/invite', { to: [idB] })).status === 200, 'A invites B');
  assert((await A('POST', '/api/village/react', { to: idB, phrase: 15 })).status === 400, 'story phrase needs a story');
  const sp = await A('POST', '/api/village/react', { to: idB, phrase: 15, story: ids[0] });
  assert(sp.status === 200 && sp.j.text.includes('«'), 'A sends a story phrase: ' + sp.j.text);
  assert((await A('POST', '/api/village/react', { to: idB, phrase: 0 })).status === 400, 'cooldown between phrases');
  assert((await A('POST', '/api/village/react', { to: idB, phrase: 99 })).status === 400, 'only preset phrases');
  assert((await C('POST', '/api/village/block', { id: v.me.id })).status === 200, 'C blocks A');
  assert((await A('POST', '/api/village/react', { to: idC, phrase: 1 })).status === 400, 'blocked: A cannot write to C');
  assert((await A('GET', '/api/village/homes/' + idC)).status === 404, 'blocked: A cannot open C home');
  assert((await client()('GET', '/api/village')).status === 401, 'village needs login');
  ok('шақыру, жылы сөз (ертегі туралы да), бұғаттау');

  // --- Бейне: тек рұқсат етілген мәндер сақталады, басқалар үйге кіргенде көреді
  const look = { type: 'girl', skin: '#C98E63', hair: '#5A3420', hat: 'uki', coat: '#7B4BA8' };
  assert((await A('PUT', '/api/village/avatar', { avatar: { ...look, hat: 'crown' } })).status === 400, 'unknown hat refused');
  assert((await A('PUT', '/api/village/avatar', { avatar: '<script>' })).status === 400, 'non-object refused');
  const sv = await A('PUT', '/api/village/avatar', { avatar: { ...look, extra: 'x' } });
  assert(sv.status === 200 && JSON.stringify(sv.j.avatar) === JSON.stringify(look), 'avatar saved without extra keys');
  assert(JSON.stringify((await A('GET', '/api/village')).j.me.avatar) === JSON.stringify(look), 'avatar in village');
  const seen = (await Bk('GET', '/api/village')).j.homes.find((h) => h.id === v.me.id);
  assert(seen && JSON.stringify(seen.avatar) === JSON.stringify(look), 'neighbour sees avatar');
  ok('бейне: таңдау, тексеру, көршіге көрінуі');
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
  await b.page.waitForSelector('#sheet:not([hidden]) #sheetTitle');
  assert((await b.page.textContent('#sheetTitle')).includes(nameA.replace(/ \d+$/, '')), 'B sees the invite');
  await b.page.click('#sheetIn button:has-text("Барамын!")');
  await b.page.waitForSelector('#homeTop:not([hidden])');
  assert((await b.page.textContent('#hSub')).startsWith('8 кітап'), 'inside A home: 8 books');
  await b.page.click('#homeBottomIn button:has-text("Кітап сөресі")');
  await b.page.waitForSelector('#sheetIn .list li');
  assert((await b.page.locator('#sheetIn .list li').count()) === 8, 'A shelf lists 8 stories');
  await b.page.click('#sheetIn button:has-text("Сөйлесу")');
  await b.page.waitForSelector('#sheetIn .phr-group');
  assert((await b.page.locator('#sheetIn .phr-group').count()) === 5, 'five phrase groups');
  await b.page.waitForSelector('#chatLog .msg', { timeout: 15000 }); // A-ның бұрынғы сөзі әңгімеде тұр
  await b.page.click('#sheetIn .reacts button >> nth=0');
  await b.page.waitForSelector('#chatLog .msg.mine', { timeout: 15000 });
  await b.page.click('#sheetIn .close');
  await b.page.click('#hExit');
  await b.page.click('#dHome'); await b.page.waitForSelector('#card.open');
  const before = await b.page.textContent('#ornNum');
  await b.page.click('#cardIn .btn-main:has-text("Кереге орнату")');
  await b.page.waitForFunction((x) => document.getElementById('ornNum').textContent !== x, before);
  // бөлік орнына түскенше карточка жасырылады, сосын қайта ашылады
  await b.page.waitForSelector('#card.open #cardIn .part.on', { timeout: 15000 });
  assert((await b.page.locator('#cardIn .part.on').count()) === 1, 'B builds кереге from the card');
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
  assert(await c.page.isVisible('.no3d-note'), 'message without WebGL');
  await c.page.click('.no3d-note button');
  await c.page.waitForSelector('#sheetIn .pick');
  assert((await c.page.locator('#sheetIn .pick').count()) >= 1, 'list of homes without WebGL');
  assert(!(await c.page.textContent('#sheetIn')).includes(nameA), 'blocked child is hidden from C');
  await c.page.click('#sheetIn .close');
  await c.page.click('#dLib'); await c.page.waitForSelector('#sheet:not([hidden]) .cover');
  assert(!c.errs.length, 'no console errors (flat): ' + c.errs.join(' | '));
  ok('3D жоқ құрылғыда тізім, бұғатталған бала көрінбейді');
  await browser.close();
  console.log('Ауыл тесттері өтті.');
})().catch((e) => { console.error(e.message || e); process.exit(1); });

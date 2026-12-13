// Сайттың толық сценарийі (демо режим): тіркелу → ауыл → ертегі үйі → оқу → тест → нәтиже → құрмет төбесі, екі бала, редактор.
// Сервер: ADMIN_TOKEN=admin-test-token-123 npm start
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const ADMIN = process.env.ADMIN_TOKEN || 'admin-test-token-123';
const SHOTS = process.env.SHOTS || path.resolve(__dirname, '../docs/screenshots');
const ok = (...a) => console.log('✔', ...a);
function assert(c, m) { if (!c) throw new Error('FAIL: ' + m); }

async function checkFit(page, label) {
  const r = await page.evaluate(() => {
    const vw = window.innerWidth;
    const over = [...document.querySelectorAll('body *')].filter((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && (b.right > vw + 1 || b.left < -1) && getComputedStyle(el).position !== 'fixed' && !el.closest('.visually-hidden,.skip-link,.filters');
    }).map((el) => el.tagName + '.' + el.className);
    const small = [...document.querySelectorAll('button, a.btn, .tabbar a, .icon-btn, .filter, input.input')].filter((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && el.offsetParent !== null && b.height < 44;
    }).map((el) => (el.textContent || el.id).trim().slice(0, 20) + ':' + Math.round(el.getBoundingClientRect().height));
    return { sw: document.documentElement.scrollWidth, vw, over: over.slice(0, 5), small: small.slice(0, 5) };
  });
  assert(r.sw <= r.vw && !r.over.length, `${label}: overflow ${r.sw}>${r.vw} ${r.over}`);
  assert(!r.small.length, `${label}: small targets ${r.small}`);
}

const LIB = '#sheet:not([hidden]) .cover';
const libRoot = async () => '#sheetIn';
// Ертегі үйі: 3D-де мұқабалар керегеде, тізім «Іздеу» батырмасымен ашылады; 3D жоқта бірден тізім
async function openLibList(page) {
  await page.click('#dLib');
  await page.waitForSelector('#libSearch, #sheet:not([hidden]) .cover', { timeout: 30000 });
  if (await page.$('#libSearch')) await page.click('#libSearch');
  await page.waitForSelector(LIB);
}

async function villageReady(page) {
  await page.waitForURL(/aul\.html/);
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 30000 });
}

async function register(page, password = 'ertegi123') {
  await page.goto(BASE + '/#/register');
  await page.waitForSelector('[data-nick]');
  const nick = (await page.textContent('[data-nick] span:last-child')).trim();
  await page.click('[data-nick]');
  await page.click('#nickNext');
  await page.fill('#pw1', password);
  await page.fill('#pw2', password);
  await page.click('#regSubmit');
  await page.waitForSelector('#recCode');
  const code = (await page.textContent('#recCode')).trim();
  await page.check('#savedCode');
  await page.click('#regDone');
  await villageReady(page);
  return { nick, code, password };
}

// Ертегіні сілтемемен ашып, соңына дейін оқу → 3 сұрақ → ауызша жауап → нәтиже (бәрі ауылдың ішінде)
async function readToQuiz(page, id) {
  await page.goto(BASE + `/aul.html?t=${Date.now()}#read/${id}`);
  await page.waitForSelector('#reader:not([hidden]) #rText', { timeout: 30000 });
  for (let i = 0; i < 20; i++) {
    const last = (await page.textContent('#rNext')).includes('Оқып болдым');
    await page.click('#rNext');
    if (last) break;
  }
  await page.waitForSelector('#quiz:not([hidden]) .opts button');
}
async function answerQuiz(page, answers) {
  for (const a of answers) {
    await page.waitForSelector('#quizIn .opts button');
    const q = await page.textContent('#quizIn .q-step');
    await page.locator('#quizIn .opts button').nth(a).click();
    await page.waitForFunction((t) => { const s = document.querySelector('#quizIn .q-step'); return !s || s.textContent !== t; }, q);
  }
  await page.waitForSelector('#quizIn .answers li');
  await page.click('#quizIn button:has-text("Ауызша сұраққа өту")');
  await page.waitForSelector('#answerText');
}
async function readAndQuiz(page, id, answers, oralText) {
  await readToQuiz(page, id);
  await answerQuiz(page, answers);
  await page.fill('#answerText', oralText);
  await page.click('#sendAnswer');
  await page.waitForSelector('#quizIn .res-big');
  return (await page.textContent('#quizIn')).replace(/\s+/g, ' ');
}
async function backToVillage(page) { await page.click('#quizIn button:has-text("Ауылға қайту")'); await page.waitForSelector('#quiz', { state: 'hidden' }); }

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const newPage = async (width, extra = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: width === 390 ? 2 : 1, ...extra });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/401|409|400/.test(m.text())) errors.push(m.text()); });
    return { ctx, page };
  };

  // ---------------- 1-бала: тіркелу және толық жол (390 px, скриншоттар)
  const { ctx: c1, page: p1 } = await newPage(390, { permissions: ['microphone'] });
  await p1.goto(BASE);
  await p1.waitForSelector('a[href="#/register"]');
  await checkFit(p1, 'welcome');
  await p1.screenshot({ path: `${SHOTS}/20-qosh-keldin.png` });
  // қате: құпия сөздер сәйкес емес
  await p1.goto(BASE + '/#/register');
  await p1.waitForSelector('#nickInput');
  await checkFit(p1, 'register-1');
  // Бала атын өзі жазады: лайықсыз, қысқа, бос емес аттар өтпейді
  assert(await p1.isDisabled('#nickNext'), 'next disabled while empty');
  const badNick = async (n, text) => {
    await p1.fill('#nickInput', n); await p1.click('#nickNext');
    await p1.waitForFunction((t) => { const m = document.getElementById('nickMsg'); return m && !m.hidden && m.textContent.includes(t); }, text);
    assert(await p1.$('#nickInput'), 'stays on name step for ' + n);
  };
  await badNick('ab', 'кемінде 3');
  await badNick('Admin', 'алуға болмайды');
  await badNick('87011234567 Ай', 'телефон');
  await badNick('Сука', 'лайық емес');
  await badNick('Ай гүл!', 'тек әріп');
  const myNick = `Айгүл-кітапқұмар ${Math.floor(Math.random() * 90 + 10)}`;
  await p1.fill('#nickInput', myNick);
  await p1.waitForFunction(() => document.getElementById('nickMsg').textContent.includes('алуға болады'));
  await p1.screenshot({ path: `${SHOTS}/21-tirkelu-at.png` });
  await p1.click('#nickNext');
  await p1.fill('#pw1', 'ertegi123'); await p1.fill('#pw2', 'ertegi124');
  await p1.click('#regSubmit');
  await p1.waitForSelector('.notice.error');
  assert((await p1.textContent('.notice.error')).includes('бірдей емес'), 'password mismatch message');
  await p1.fill('#pw1', 'ertegi123'); await p1.fill('#pw2', 'ertegi123');
  await p1.click('#regSubmit');
  await p1.waitForSelector('#recCode');
  const code1 = (await p1.textContent('#recCode')).trim();
  const nick1 = (await p1.textContent('.nick-big')).trim();
  assert(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code1), 'recovery code format ' + code1);
  assert(await p1.isDisabled('#regDone'), 'continue disabled until checkbox');
  await checkFit(p1, 'register-code');
  await p1.screenshot({ path: `${SHOTS}/22-qalpyna-kod.png` });
  await p1.check('#savedCode');
  await p1.click('#regDone');
  await villageReady(p1);
  assert((await p1.textContent('#ornNum')).trim() === '0', 'new child starts with 0 ою');
  await checkFit(p1, 'village');
  await p1.screenshot({ path: `${SHOTS}/23-auyl.png` });
  assert(nick1 === myNick, 'own typed nickname kept: ' + nick1);
  ok(`registered with own name: ${nick1} → village`);

  // Ертегі үйі: іздеу мен сүзгі
  const total = await p1.evaluate(async () => (await (await fetch('/api/stories?size=100')).json()).total);
  assert(total === 100, 'catalog total ' + total);
  // Керегедегі мұқабаны басу → қысқаша карточка → «Оқуды бастау»
  await p1.click('#dLib');
  await p1.waitForSelector('#libSearch', { timeout: 30000 });
  await p1.waitForTimeout(1500);
  await checkFit(p1, 'library-wall');
  await p1.screenshot({ path: `${SHOTS}/24a-kerege.png` });
  const pt = await p1.evaluate(() => window.__ertegiLib.point('tulki-tyrna'));
  assert(pt, 'cover on the kerege');
  await p1.waitForTimeout(300);
  await p1.mouse.click(pt.x, pt.y);
  await p1.waitForSelector('#libRead', { timeout: 10000 });
  assert((await p1.textContent('.lib-pick b')).includes('Түлкі'), 'picked cover card');
  await p1.click('.lib-nav button:has-text("Басқасы")');
  await p1.waitForSelector('#libSearch');
  ok('library: covers on the kerege, tap opens the story card');
  await p1.click('#libSearch');
  await p1.waitForSelector(LIB);
  let root = await libRoot(p1);
  assert((await p1.locator(`${root} .cover`).count()) === 24, 'library shows 24 first');
  await checkFit(p1, 'library');
  await p1.screenshot({ path: `${SHOTS}/24-ertegi-uii.png` });
  await p1.fill(`${root} .search`, 'айыр құйрығы');
  await p1.waitForFunction((r) => document.querySelectorAll(`${r} .cover`).length === 1, root);
  await p1.fill(`${root} .search`, '');
  await p1.waitForFunction((r) => document.querySelectorAll(`${r} .cover`).length === 24, root);
  await p1.click(`${root} .filters button:has-text("9–11 жас")`);
  const age = await p1.evaluate(async () => (await (await fetch('/api/stories?size=100')).json()).items.filter((s) => s.age === '9–11 жас').length);
  await p1.waitForFunction(([r, n]) => document.querySelectorAll(`${r} .cover`).length === n, [root, Math.min(24, age)]);
  await p1.click(`${root} .filters button:has-text("Барлығы")`);
  ok(`library: search, age filter (${age})`);

  // оқу, қайта жүктеу — прогресс серверде
  await p1.locator(`${root} .cover:has-text("айыр құйрығы")`).first().click().catch(async () => { await p1.fill(`${root} .search`, 'айыр құйрығы'); await p1.locator(`${root} .cover`).first().click(); });
  await p1.waitForSelector('#reader:not([hidden])');
  await p1.click('#rNext'); await p1.click('#rNext');
  await p1.waitForTimeout(400);
  await p1.reload();
  await p1.waitForSelector('#loading', { state: 'hidden', timeout: 30000 });
  await openLibList(p1); root = await libRoot(p1);
  assert((await p1.textContent(`${root} .covers`)).includes('Оқуды жалғастыру · 3/5'), 'page saved on server after reload');
  ok('reading progress saved on server');

  // басқа құрылғыдан кіру: прогресс сол жерде
  const { ctx: c1b, page: p1b } = await newPage(360);
  await p1b.goto(BASE + '/#/login');
  await p1b.waitForSelector('#nick');
  await p1b.fill('#nick', nick1); await p1b.fill('#pw', 'wrongpass');
  await p1b.click('#loginBtn');
  await p1b.waitForSelector('.notice.error');
  await p1b.fill('#nick', nick1.toLocaleUpperCase('kk')); await p1b.fill('#pw', 'ertegi123'); // кіргенде регистр маңызды емес
  await p1b.click('#loginBtn');
  await villageReady(p1b);
  await openLibList(p1b);
  assert((await p1b.textContent(await libRoot(p1b))).includes('Оқуды жалғастыру · 3/5'), 'continue on another device');
  await checkFit(p1b, 'library-360');
  await c1b.close();
  ok('progress synced across devices (login on second browser)');

  // аяқтау: 2 дұрыс (Q1, Q3) → 30 + 15 = 45/60, ою 45
  const t1 = await readAndQuiz(p1, 'qarlygash', [1, 0, 0], 'Қарлығаш адамдарды қорғады, Масаның тілін жұлып алды.');
  assert(/45\s*ою \/ 60/.test(t1) && t1.includes('30 / 45'), 'score 45/60: ' + t1);
  assert(t1.includes('Құрмет төбесіндегі орның: 1'), 'rank 1 shown: ' + t1);
  assert(t1.includes('3-бетті қайта оқу') || t1.includes('бетті қайта оқу'), 'reread hint');
  await p1.waitForFunction(() => document.getElementById('ornNum').textContent === '45');
  await checkFit(p1, 'result');
  await p1.screenshot({ path: `${SHOTS}/25-natije.png` });
  await backToVillage(p1);
  ok('user 1 completed qarlygash: 45 ою');

  // ---------------- 2-бала (360 px): жоғары ұпай → бірінші орын
  const { ctx: c2, page: p2 } = await newPage(360);
  // Басқа бала дәл сол атты (басқа регистрмен) ала алмайды
  await p2.goto(BASE + '/#/register'); await p2.waitForSelector('#nickInput');
  await p2.fill('#nickInput', nick1.toLocaleLowerCase('kk')); await p2.click('#nickNext');
  await p2.waitForFunction(() => document.getElementById('nickMsg').textContent.includes('басқа бала алып қойды'));
  ok('taken name refused (case-insensitive)');
  const u2 = await register(p2, 'qoian2024');
  const t2a = await readAndQuiz(p2, 'qarlygash', [1, 2, 0], 'Ол балаларды қорғағысы келді.');
  assert(/60\s*ою \/ 60/.test(t2a), 'u2 qarlygash 60');
  await backToVillage(p2);
  const t2b = await readAndQuiz(p2, 'tulki-tyrna', [0, 1, 2], 'Түлкі досын ренжіткенін түсінді.');
  assert(t2b.includes('Құрмет төбесіндегі орның: 1') && t2b.includes('барлығы 120 ою'), 'u2 rank 1 with 120: ' + t2b);
  await backToVillage(p2);
  ok(`user 2 (${u2.nick}) 120 ою, rank 1`);

  // 1-бала сол ертегіні қайта оқып, жақсартады: тек айырмасы қосылады (45 → 60: +15, барлығы 60)
  const t1b = await readAndQuiz(p1, 'qarlygash', [1, 2, 0], 'Қарлығаш батыл болды.');
  assert(t1b.includes('Айырмасы қосылды: +15 ою') && t1b.includes('орның: 2') && t1b.includes('барлығы 60 ою'), 'u1 best only (60), rank 2: ' + t1b);
  await p1.waitForFunction(() => document.getElementById('ornNum').textContent === '60');
  await backToVillage(p1);
  ok('re-reading adds only the difference');

  // Құрмет төбесі (рейтинг)
  await p1.click('#dHonor');
  // Алдымен төбедегі 10 жалау көрінеді, толық тізім батырмамен ашылады
  await p1.waitForSelector('#honorBar:not([hidden]) .btn-main');
  await p1.click('#honorBar .btn-main');
  await p1.waitForSelector('#sheetIn .list li');
  const rows = await p1.$$eval('#sheetIn .list li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()));
  assert(rows[0].includes(u2.nick) && rows[0].includes('120'), 'row 1 = user2: ' + rows[0]);
  assert(rows[1].includes('Сен') && rows[1].includes('60'), 'row 2 = me: ' + rows[1]);
  assert((await p1.textContent('#sheetIn .note')).includes('Сенің орның: 2'), 'my rank');
  await checkFit(p1, 'honor');
  await p1.screenshot({ path: `${SHOTS}/26-qurmet.png` });
  await p1.click('#sheetIn .close');
  ok('leaderboard order: ' + rows.join(' | '));

  // Сандық: жетістіктер
  await p1.click('#orn');
  await p1.waitForSelector('#sheetIn .rows');
  const chest = (await p1.textContent('#sheetIn')).replace(/\s+/g, ' ');
  assert(chest.includes('Оқылған ертегі 1') || chest.includes('Оқылған ертегі1'), 'one story done: ' + chest);
  assert(chest.includes('60 / 100 ою'), 'best result listed');
  await p1.click('#sheetIn .close');

  // Үй: кереге орнату (50 ою) → бесінші тас ашылады
  await p1.click('#dHome');
  await p1.waitForSelector('#card.open');
  await p1.click('#cardIn .btn-main:has-text("Кереге орнату")');
  await p1.waitForFunction(() => document.getElementById('ornNum').textContent === '10');
  assert((await p1.textContent('#cardIn')).includes('Уық'), 'next part offered');
  await p1.click('#cardIn .close');
  await p1.click('#dGames'); await p1.waitForSelector('#sheetIn .tile');
  assert((await p1.locator('#sheetIn .tile.ready').count()) === 2, 'two games open after кереге');
  await p1.click('#sheetIn .close');
  ok('built кереге for 50 ою, Бес тас unlocked');

  // микрофонсыз (360): рұқсат жоқ → теріп жазу; тест күйі мен жауап қайта жүктегенде сақталады
  await p2.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); });
  await readToQuiz(p2, 'akbota');
  await answerQuiz(p2, [1, 0, 2]);
  await checkFit(p2, 'oral-360');
  await p2.click('#recStart');
  await p2.waitForSelector('#quizIn .q-note.err');
  assert((await p2.textContent('#quizIn .q-note.err')).includes('Микрофонға рұқсат берілмеді'), 'mic denied message');
  assert(await p2.evaluate(() => document.activeElement.id === 'answerText'), 'focus to textarea');
  await p2.fill('#answerText', 'Ақбота досын жалғыз қалдырмады, тасты итеріп босатты.');
  await p2.reload();
  await p2.waitForSelector('#answerText', { timeout: 30000 });
  assert((await p2.inputValue('#answerText')).includes('тасты итеріп'), 'draft kept after reload');
  await p2.click('#sendAnswer');
  await p2.waitForSelector('#quizIn .res-big');
  assert(/60\s*ою \/ 60/.test(await p2.textContent('#quizIn')), 'typed answer path 60');
  ok('mic denied → typed answer (360px), quiz and draft survive reload');

  // шығу, құпия сөзді қалпына келтіру
  await p1.goto(BASE + '/#/my');
  await p1.waitForSelector('#logoutBtn');
  await checkFit(p1, 'my');
  await p1.click('#logoutBtn');
  await p1.waitForSelector('a[href="#/register"]');
  await p1.goto(BASE + '/#/recover');
  await p1.waitForSelector('#rcode');
  await p1.fill('#rnick', nick1); await p1.fill('#rcode', code1.toLowerCase().replace('-', ' ')); await p1.fill('#rpw', 'jana-soz-7');
  await p1.click('#recForm button[type=submit]');
  await p1.waitForSelector('.code-big');
  const code1b = (await p1.textContent('.code-big')).trim();
  assert(code1b !== code1, 'new recovery code issued');
  await p1.click('a[href="#/"]');
  await villageReady(p1);
  assert((await p1.textContent('#ornNum')).trim() === '10', 'logged in after recovery, ою kept');
  ok('logout + password recovery');

  // ---------------- редактор
  const { ctx: ca, page: pa } = await newPage(1100);
  await pa.goto(BASE + '/admin.html');
  // Бірінші рет: кілтпен логин мен құпия сөз орнату
  await pa.waitForSelector('#setupForm:not([hidden])');
  await pa.fill('#setupToken', 'wrong'); await pa.fill('#setupLogin', 'erzat');
  await pa.fill('#setupPass', 'ertegi-admin-pass'); await pa.fill('#setupPass2', 'ertegi-admin-pass');
  await pa.click('#setupForm button[type=submit], #setupForm .btn-green');
  await pa.waitForSelector('#setupErr:not([hidden])');
  await pa.fill('#setupToken', ADMIN);
  await pa.click('#setupForm .btn-green');
  await pa.waitForSelector('#goalForm'); // әкімші беті шолудан ашылады (ауыл бөлімімен)
  // Шығып, логин-парольмен қайта кіру
  await pa.click('#logout');
  await pa.waitForSelector('#loginForm:not([hidden])');
  await pa.fill('#login', 'erzat'); await pa.fill('#password', 'wrong-password-1');
  await pa.click('#loginForm .btn-green');
  await pa.waitForSelector('#loginErr:not([hidden])');
  await pa.fill('#password', 'ertegi-admin-pass');
  await pa.click('#loginForm .btn-green');
  await pa.waitForSelector('#goalForm');
  await pa.reload(); await pa.waitForSelector('#goalForm'); // сессия сақталады
  ok('admin: first-time setup with key, logout, login with password');
  await pa.click('[data-tab=stories]');
  await pa.waitForSelector('.admin-list');
  const counts = await pa.$$eval('.stats .stat b', (b) => b.map((x) => Number(x.textContent)));
  assert(counts[0] + counts[1] + counts[2] >= 100, 'catalog has 100: ' + counts);
  await pa.screenshot({ path: `${SHOTS}/27-redaktor.png` });
  await pa.click('[data-id="tulki-tyrna"]');
  await pa.waitForSelector('#unpub');
  await pa.click('#unpub');
  await pa.waitForSelector('#pub');
  let pub = await (await fetch(BASE + '/api/stories?q=Тырна')).json();
  assert(pub.total === 0, 'unpublished story hidden from children');
  await pa.fill('#title', 'Түлкі мен Тырна');
  await pa.click('#ed button[type=submit]');
  await pa.waitForSelector('.notice.ok[role=status]');
  await pa.click('#pub');
  await pa.waitForSelector('#unpub');
  pub = await (await fetch(BASE + '/api/stories?q=Тырна')).json();
  assert(pub.total === 1, 'published again');
  await pa.screenshot({ path: `${SHOTS}/28-redaktor-ertegi.png`, fullPage: true });
  ok(`admin: counts ${counts.join('/')}, unpublish/edit/publish works`);

  // Орынсыз атты әкімші өзгертеді
  await pa.click('[data-tab=users]');
  await pa.waitForSelector('[data-pick]');
  await pa.click(`[data-user]:text-is("${nick1}")`);
  await pa.waitForSelector('#renameForm');
  await pa.fill('#newNick', 'admin'); await pa.click('#renameForm button');
  await pa.waitForSelector('#renameMsg.error');
  await pa.fill('#newNick', 'Жаңа Айгүл'); await pa.click('#renameForm button');
  await pa.waitForSelector('#renameMsg.ok');
  const relog = await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Ertegi': '1' }, body: JSON.stringify({ nickname: 'жаңа айгүл', password: 'jana-soz-7' }) })).status;
  assert(relog === 200, 'child logs in with renamed nickname: ' + relog);
  ok('admin: rename refuses bad name, renamed child can log in');
  await pa.click('#back');
  // Балаларды таңдап өшіру және тазалау
  await pa.waitForSelector('[data-pick]');
  const before = Number((await pa.textContent('h1 small')).replace(/\D/g, ''));
  assert(before >= 2, 'at least two children: ' + before);
  assert(await pa.isDisabled('#delPicked'), 'delete disabled until something picked');
  await pa.locator('[data-pick]').first().check();
  await pa.click('#delPicked');
  assert((await pa.textContent('#delPicked')).includes('Растау'), 'two-step confirm');
  await pa.click('#delPicked');
  await pa.waitForSelector('#pickMsg:not([hidden])');
  assert((await pa.textContent('#pickMsg')).includes('1 бала өшірілді'), 'picked child deleted');
  assert(Number((await pa.textContent('h1 small')).replace(/\D/g, '')) === before - 1, 'count decreased');
  await pa.check('input[name=ck][value=empty]'); await pa.fill('#dEmpty', '0');
  await pa.click('#cleanPreview');
  await pa.waitForSelector('#cleanOut .notice');
  await pa.check('input[name=ck][value=all]');
  await pa.click('#cleanPreview');
  await pa.waitForSelector('#cleanGo');
  assert((await pa.textContent('#cleanOut')).includes(`${before - 1} бала`), 'preview count');
  await pa.screenshot({ path: `${SHOTS}/31-akimshi-tazalau.png`, fullPage: true });
  await pa.click('#cleanGo');
  await pa.waitForSelector('#cleanMsg:not([hidden])');
  assert((await pa.textContent('#cleanMsg')).includes('БАРЛЫҒЫН ӨШІРУ'), 'phrase required');
  await pa.fill('#cleanPhrase', 'БАРЛЫҒЫН ӨШІРУ');
  await pa.click('#cleanGo');
  await pa.waitForSelector('#cleanOut .notice.ok');
  assert((await pa.textContent('#cleanOut')).includes('Тазаланды'), 'cleanup done');
  assert(Number((await pa.textContent('h1 small')).replace(/\D/g, '')) === 0, 'no children left');
  const lb = await (await fetch(BASE + '/api/leaderboard')).json();
  assert(lb.total === 0, 'leaderboard empty after cleanup');
  ok(`admin: picked delete (1) and full cleanup (${before - 1}) work, leaderboard empty`);

  await Promise.all([c1.close(), c2.close(), ca.close()]);
  assert(!errors.length, 'console errors: ' + errors.join(' | '));
  ok('no console errors');
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

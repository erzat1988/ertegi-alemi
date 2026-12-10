// Сайттың толық сценарийі (демо режим): тіркелу → оқу → тест → нәтиже → рейтинг, екі бала, редактор.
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
  await page.waitForSelector('.story-card');
  return { nick, code, password };
}

async function readAndQuiz(page, id, answers, oralText) {
  await page.goto(BASE + `/#/read/${id}`);
  await page.waitForSelector('.page-text');
  while (await page.$('#nextBtn')) await page.click('#nextBtn');
  await page.click('#finishBtn');
  for (const a of answers) {
    await page.waitForSelector('.option');
    await page.click(`.option[data-i="${a}"]`);
    await page.click('#qNext');
  }
  await page.waitForSelector('#answerText');
  await page.fill('#answerText', oralText);
  await page.click('#sendAnswer');
  await page.waitForSelector('.score-hero');
  return (await page.textContent('.score-hero')).replace(/\s+/g, ' ');
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const errors = [];
  const newPage = async (width, extra = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: width === 390 ? 2 : 1, ...extra });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/401|409/.test(m.text())) errors.push(m.text()); });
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
  await p1.waitForSelector('[data-nick]');
  await checkFit(p1, 'register-1');
  await p1.click('[data-nick]');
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
  await p1.waitForSelector('.story-card');
  assert((await p1.textContent('h1')).includes(nick1), 'greeting with nickname');
  assert((await p1.textContent('#whoami')).includes(nick1), 'nickname in header');
  await checkFit(p1, 'home');
  await p1.screenshot({ path: `${SHOTS}/23-basty-bet-tirkelgen.png` });
  ok(`registered: ${nick1}`);

  // іздеу мен сүзгі (күтілетін санды сервердің өзінен сұраймыз, бір бетте ең көбі 12 ертегі)
  const expect = (qs) => p1.evaluate(async (q) => { const j = await (await fetch('/api/stories?size=12&' + q)).json(); return { shown: j.items.length, total: j.total }; }, qs);
  const cards = (n) => p1.waitForFunction((k) => document.querySelectorAll('.story-card').length === k, n);
  const all = await expect('');
  assert(all.total === 100, 'catalog total ' + all.total);
  await p1.fill('#q', 'айыр құйрығы');
  await cards(1);
  await p1.fill('#q', '');
  await cards(all.shown);
  await p1.click('#moreBtn');
  await cards(Math.min(24, all.total));
  const age = await expect('age=11');
  await p1.click('[data-age="11"]');
  await cards(age.shown);
  await p1.click('[data-age=""]');
  const folk = await expect('kind=folk');
  await p1.click('[data-kind="folk"]');
  await cards(folk.shown);
  assert(folk.total === 15, 'folk total ' + folk.total);
  await p1.click('[data-kind=""]');
  ok('search and filters');

  // оқу, қайта жүктеу — прогресс серверде
  await p1.click('[data-open="qarlygash"]');
  await p1.waitForSelector('.page-text');
  await p1.click('#nextBtn'); await p1.click('#nextBtn');
  await p1.waitForTimeout(300);
  await p1.reload();
  await p1.waitForSelector('.page-text');
  assert((await p1.textContent('.page-meta')).includes('3-бет / 5'), 'page saved on server after reload');

  // басқа құрылғыдан кіру: прогресс сол жерде
  const { ctx: c1b, page: p1b } = await newPage(360);
  await p1b.goto(BASE + '/#/login');
  await p1b.waitForSelector('#nick');
  await p1b.fill('#nick', nick1); await p1b.fill('#pw', 'wrongpass');
  await p1b.click('#loginBtn');
  await p1b.waitForSelector('.notice.error');
  await p1b.fill('#nick', nick1); await p1b.fill('#pw', 'ertegi123');
  await p1b.click('#loginBtn');
  await p1b.waitForSelector('.cont');
  assert((await p1b.textContent('.cont')).includes('3-бет / 5'), 'continue list on another device');
  await checkFit(p1b, 'home-360');
  await c1b.close();
  ok('progress synced across devices (login on second browser)');

  // аяқтау: 2 дұрыс (Q1, Q3) → 30 + 15 = 45/60
  const t1 = await readAndQuiz(p1, 'qarlygash', [1, 0, 0], 'Қарлығаш адамдарды қорғады, Масаның тілін жұлып алды.');
  assert(t1.includes('45 / 60') && t1.includes('30 / 45'), 'score 45/60: ' + t1);
  assert(t1.includes('Рейтингтегі орның: 1'), 'rank 1 shown: ' + t1);
  assert(await p1.$('.lamp.just-lit'), 'lamp lit on result');
  await checkFit(p1, 'result');
  await p1.screenshot({ path: `${SHOTS}/24-natije-reiting.png`, fullPage: true });
  ok('user 1 completed qarlygash: 45');

  // ---------------- 2-бала (360 px): жоғары ұпай → бірінші орын
  const { ctx: c2, page: p2 } = await newPage(360);
  const u2 = await register(p2, 'qoian2024');
  const t2a = await readAndQuiz(p2, 'qarlygash', [1, 2, 0], 'Ол балаларды қорғағысы келді.');
  assert(t2a.includes('60 / 60'), 'u2 qarlygash 60');
  const t2b = await readAndQuiz(p2, 'tulki-tyrna', [0, 1, 2], 'Түлкі досын ренжіткенін түсінді.');
  assert(t2b.includes('Рейтингтегі орның: 1') && t2b.includes('120 ұпай'), 'u2 rank 1 with 120: ' + t2b);
  ok(`user 2 (${u2.nick}) 120 points, rank 1`);

  // 1-бала сол ертегіні қайта оқып, жақсартады: тек ең жоғарысы есептеледі (45 → 60, 105 емес)
  await p1.goto(BASE + '/#/');
  await p1.waitForSelector('[data-open="qarlygash"]');
  assert((await p1.textContent('[data-open="qarlygash"]')).includes('Қайта оқу'), 'reread label');
  await p1.click('[data-open="qarlygash"]');
  await p1.waitForSelector('.page-text');
  assert((await p1.textContent('.page-meta')).includes('1-бет'), 'reread starts at page 1');
  const t1b = await readAndQuiz(p1, 'qarlygash', [1, 2, 0], 'Қарлығаш батыл болды.');
  assert(t1b.includes('Рейтингтегі орның: 2') && t1b.includes('60 ұпай'), 'u1 best only (60), rank 2: ' + t1b);
  assert(!(await p1.$('.lamp.just-lit')), 'no new lamp for the same story');
  ok('re-reading counts only the best result');

  // рейтинг беті
  await p1.click('a[href="#/rating"]');
  await p1.waitForSelector('.board li');
  const rows = await p1.$$eval('.board li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()));
  assert(rows[0].includes(u2.nick) && rows[0].includes('120'), 'row 1 = user2: ' + rows[0]);
  assert(rows[1].includes(nick1) && rows[1].includes('60') && rows[1].includes('(сен)'), 'row 2 = me: ' + rows[1]);
  assert((await p1.textContent('.my-rank')).includes('2'), 'my rank card');
  await checkFit(p1, 'rating');
  await p1.screenshot({ path: `${SHOTS}/25-reiting.png` });
  ok('leaderboard order: ' + rows.join(' | '));

  // жетістіктер
  await p1.click('a[href="#/achievements"]');
  await p1.waitForSelector('.lamp-grid');
  assert((await p1.$$('.lamp-grid .lamp.lit')).length === 1, 'one lit lamp');
  assert((await p1.textContent('.best')).includes('Оқыдың: 2 рет'), 'attempts 2');
  await checkFit(p1, 'achievements');
  await p1.screenshot({ path: `${SHOTS}/26-jetistik.png` });

  // микрофонсыз (360): рұқсат жоқ → теріп жазу
  await p2.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); });
  await p2.goto(BASE + '/#/read/akbota');
  await p2.reload(); // init script толық жүктелгенде ғана іске қосылады
  await p2.waitForSelector('.page-text');
  while (await p2.$('#nextBtn')) await p2.click('#nextBtn');
  await p2.click('#finishBtn');
  for (const a of [1, 0, 2]) { await p2.waitForSelector('.option'); await p2.click(`.option[data-i="${a}"]`); await p2.click('#qNext'); }
  await p2.waitForSelector('#recStart');
  await checkFit(p2, 'oral-360');
  await p2.click('#recStart');
  await p2.waitForSelector('.notice.error');
  assert((await p2.textContent('.notice.error')).includes('Микрофонға рұқсат берілмеді'), 'mic denied message');
  assert(await p2.evaluate(() => document.activeElement.id === 'answerText'), 'focus to textarea');
  await p2.fill('#answerText', 'Ақбота досын жалғыз қалдырмады, тасты итеріп босатты.');
  await p2.reload(); // жауап пен тест күйі жоғалмайды
  await p2.waitForSelector('#answerText');
  assert((await p2.inputValue('#answerText')).includes('тасты итеріп'), 'draft kept after reload');
  await p2.click('#sendAnswer');
  await p2.waitForSelector('.score-hero');
  assert((await p2.textContent('.score-hero')).includes('60 / 60'), 'typed answer path 60');
  ok('mic denied → typed answer (360px), draft survives reload');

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
  await p1.waitForSelector('.story-card');
  assert((await p1.textContent('#whoami')).includes(nick1), 'logged in after recovery');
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

  await Promise.all([c1.close(), c2.close(), ca.close()]);
  assert(!errors.length, 'console errors: ' + errors.join(' | '));
  ok('no console errors');
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

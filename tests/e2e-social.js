// Достармен: ойынға шақыру (тек екеуінде де ашық ойын, кезекпен ойнап ұпай салыстыру) және дайын сөздермен екі жақты әңгіме.
// Сервер іске қосулы болуы керек: ADMIN_TOKEN=... DB_FILE=... npm start
const { chromium } = require('playwright');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3000';
const ADMIN = process.env.ADMIN_TOKEN || 'admin-test-token-123';
const SHOTS = process.env.SHOTS || path.resolve(__dirname, '../docs/screenshots');
const ok = (...a) => console.log('✔', ...a);
function assert(c, m) { if (!c) throw new Error('FAIL: ' + m); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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
    if (r.status === 201) return { nick: n[i % 3], id: (await call('GET', '/api/village')).j.me.id };
  }
  throw new Error('register failed');
}

(async () => {
  const A = client(), B = client(), C = client();
  const a = await register(A), b = await register(B), c = await register(C);

  // --- Ойынға шақыру
  let r = await A('POST', '/api/village/duel', { to: b.id, game: 'bestas' });
  assert(r.status === 400 && /ашылмаған/.test(r.j.error), 'locked game refused: ' + JSON.stringify(r.j));
  r = await A('POST', '/api/village/duel', { to: a.id, game: 'asyq' });
  assert(r.status === 400, 'cannot challenge yourself');
  r = await A('POST', '/api/village/duel', { to: b.id, game: 'asyq' });
  assert(r.status === 200 && r.j.id, 'duel created: ' + JSON.stringify(r.j));
  const d1 = r.j.id;
  assert(!(await B('GET', '/api/village')).j.duels.length, 'friend does not see it before the first player finishes');
  r = await B('POST', `/api/village/duel/${d1}/score`, { score: 3 });
  assert(r.status === 400, 'friend cannot play before the challenger');
  r = await A('POST', `/api/village/duel/${d1}/score`, { score: 99 });
  assert(r.status === 200 && r.j.duel.my === 5 && r.j.duel.role === 'waiting', 'score capped at game max: ' + JSON.stringify(r.j));
  let bv = (await B('GET', '/api/village')).j;
  const turn = bv.duels.find((d) => d.id === d1);
  assert(turn && turn.role === 'turn' && turn.their === 5 && turn.with === a.nick, 'friend sees his turn: ' + JSON.stringify(bv.duels));
  r = await B('POST', `/api/village/duel/${d1}/score`, { score: 2 });
  assert(r.status === 200 && r.j.duel.result === 'lose' && r.j.duel.my === 2 && r.j.duel.their === 5, 'result for the friend');
  r = await B('POST', `/api/village/duel/${d1}/score`, { score: 5 });
  assert(r.status === 400, 'only one turn each');
  const av = (await A('GET', '/api/village')).j;
  assert(av.duels.find((d) => d.id === d1).result === 'win', 'challenger sees the win');
  ok('duel: only common open games, one turn each, scores compared (5 : 2), score capped');

  r = await A('POST', '/api/village/duel', { to: b.id, game: 'asyq' }); const d2 = r.j.id;
  await A('POST', `/api/village/duel/${d2}/score`, { score: 1 });
  r = await B('POST', `/api/village/duel/${d2}/decline`, {});
  assert(r.status === 200, 'friend can decline');
  assert((await A('GET', '/api/village')).j.duels.find((d) => d.id === d2).role === 'declined', 'challenger sees the decline');
  ok('duel: friend can decline');

  await C('POST', '/api/village/block', { id: a.id });
  r = await A('POST', '/api/village/duel', { to: c.id, game: 'asyq' });
  assert(r.status === 400, 'blocked child cannot be challenged');
  r = await A('POST', '/api/village/react', { to: c.id, phrase: 6 });
  assert(r.status === 400, 'blocked child cannot get messages');
  r = await A('GET', `/api/village/chat/${c.id}`);
  assert(r.status === 404, 'blocked chat hidden');
  ok('blocked child: no duels, no messages');

  // --- Әңгіме
  r = await A('POST', '/api/village/react', { to: b.id, phrase: 6 });
  assert(r.status === 200 && r.j.text === 'Сәлем!', 'A says hello');
  r = await A('POST', '/api/village/react', { to: b.id, phrase: 0 });
  assert(r.status === 400 && /күте/.test(r.j.error), 'too fast is refused');
  bv = (await B('GET', '/api/village')).j;
  const th = bv.chats.find((x) => x.id === a.id);
  assert(th && th.unread === 1 && th.last === 'Сәлем!', 'thread with unread: ' + JSON.stringify(bv.chats));
  let ch = (await B('GET', `/api/village/chat/${a.id}`)).j;
  assert(ch.messages.length === 1 && !ch.messages[0].mine && ch.with.nickname === a.nick, 'B sees the message');
  r = await B('POST', '/api/village/react', { to: a.id, phrase: 15, story: 'qarlygash' });
  assert(r.status === 200 && r.j.text.includes('Қарлығаш'), 'B replies about a story: ' + r.j.text);
  ch = (await A('GET', `/api/village/chat/${b.id}`)).j;
  assert(ch.messages.length === 2 && ch.messages[0].mine && !ch.messages[1].mine, 'A sees the conversation in order');
  bv = (await B('GET', '/api/village')).j;
  assert(bv.chats.find((x) => x.id === a.id).unread === 0, 'read after opening');
  ok('chat: two-way preset phrases, unread count, order, 5 s pause between messages');

  // --- Әкімші көреді
  const det = (await A('GET', `/api/admin/users/${a.id}`, null, true)).j;
  const dd = det.detail && det.detail.duels;
  assert(dd && dd.length === 2 && dd.some((x) => x.status === 'done' && x.my === 5 && x.their === 2 && x.who === b.nick), 'admin detail lists duels: ' + JSON.stringify(dd));
  ok('admin: duels in child detail');

  // --- Браузерде: Б-ның кезегі, ойнау, нәтиже; хаттар
  r = await A('POST', '/api/village/duel', { to: b.id, game: 'asyq' }); const d3 = r.j.id;
  await A('POST', `/api/village/duel/${d3}/score`, { score: 2 });
  await wait(5200);
  await A('POST', '/api/village/react', { to: b.id, phrase: 12 });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const [cn, cv] = B.cookie().split('='); await ctx.addCookies([{ name: cn, value: cv, url: BASE }]);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto(BASE + '/aul.html'); await page.waitForSelector('#loading', { state: 'hidden', timeout: 60000 });
  assert(await page.evaluate(() => document.getElementById('dGames').classList.contains('dot')), 'games button shows a dot');
  assert((await page.textContent('#guideText')).includes('ойынына шақырды'), 'swallow tells about the challenge');
  await page.click('#dGames'); await page.waitForSelector('#sheet:not([hidden]) .duel.turn', { timeout: 20000 });
  await page.screenshot({ path: `${SHOTS}/50-dostarmen-oiyn.png` });
  await page.click('.duel.turn .btn-main');
  await page.waitForSelector('#game:not([hidden]) .duel-banner');
  assert((await page.textContent('.duel-banner')).includes('2 ұпай'), 'banner shows friend score');
  const t0 = Date.now();
  while (!(await page.$('#gameIn .duel-res:not(:text("Жіберіліп"))'))) {
    assert(Date.now() - t0 < 240000, 'duel game did not finish');
    const btns = await page.$$('#gameIn .g-acts button:not([disabled])');
    if (btns.length) await btns[Math.floor(Math.random() * btns.length)].click({ timeout: 1000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
  await page.waitForFunction(() => !document.querySelector('#gameIn .duel-res').textContent.includes('Жіберіліп'), null, { timeout: 15000 });
  const res = await page.textContent('#gameIn .duel-res');
  assert(/Жеңдің|Тең|озды/.test(res), 'duel result shown: ' + res);
  assert(!(await page.$('#gameIn button:text("Тағы ойнау")')), 'no replay in a duel');
  await page.screenshot({ path: `${SHOTS}/51-dostarmen-natije.png` });
  ok('browser: friend plays his turn, result: ' + res.trim());
  await page.click('#gameIn button:text("Ауылға қайту")');

  // Б өзі Ә-ны ойынға шақырады: досының карточкасы → «Ойынға шақыру» → тек ортақ ашық ойындар → алдымен өзі ойнайды
  assert(await page.evaluate((id) => window.__ertegiLib.card(id), a.id), 'friend card opens');
  await page.waitForSelector('#duelBtn');
  await page.click('#duelBtn'); await page.waitForSelector('#sheet:not([hidden]) .tile.ready');
  assert((await page.locator('#sheet .tile.ready').count()) === 1, 'only common open games listed');
  await page.click('#sheet .tile.ready');
  await page.waitForSelector('#game:not([hidden]) .duel-banner');
  const t1 = Date.now();
  while (!(await page.$('#gameIn .duel-res'))) {
    assert(Date.now() - t1 < 240000, 'challenger game did not finish');
    const btns = await page.$$('#gameIn .g-acts button:not([disabled])');
    if (btns.length) await btns[Math.floor(Math.random() * btns.length)].click({ timeout: 1000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
  await page.waitForFunction(() => !document.querySelector('#gameIn .duel-res').textContent.includes('Жіберіліп'), null, { timeout: 15000 });
  assert((await page.textContent('#gameIn .duel-res')).includes('ойнағанда'), 'challenger told to wait');
  await page.click('#gameIn button:text("Ауылға қайту")');
  const av2 = (await A('GET', '/api/village')).j;
  assert(av2.duels.some((d) => d.role === 'turn' && d.with === b.nick), 'friend got the challenge from the browser');
  ok('browser: challenge a friend from his card, play first, friend gets his turn');

  await page.click('#dHome'); await page.waitForSelector('#chatsBtn');
  await page.click('#chatsBtn'); await page.waitForSelector('#sheet:not([hidden]) .chat-row');
  await page.click('.chat-row'); await page.waitForSelector('#chatLog .msg');
  const before = await page.locator('#chatLog .msg').count();
  await page.click('.phr-pad .reacts button:has-text("Рахмет!")');
  await page.waitForFunction((n) => document.querySelectorAll('#chatLog .msg').length === n + 1, before, { timeout: 10000 });
  assert((await page.textContent('#chatLog .msg.mine:last-child')) === 'Рахмет!', 'reply shown on the right');
  await page.screenshot({ path: `${SHOTS}/52-angime.png` });
  const fit = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert(fit, 'chat fits 360');
  ok('browser: letters list, conversation, reply');
  assert(!errs.length, 'console errors: ' + errs.join(' | '));
  await browser.close();
  console.log('Достармен тесттері өтті.');
})().catch((e) => { console.error(e.message || e); process.exit(1); });

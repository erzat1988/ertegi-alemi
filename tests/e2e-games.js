// Ұлттық ойындар: жабық ойын ашылмайды, ашылған 11 ойынның әрқайсысы соңына дейін ойналады, күнделікті шек жұмыс істейді.
// Сервер: DB_FILE=... FORCE_DEMO=1 AUL_DAILY_PLAYS=12 npm start; тест: DB_FILE=... node tests/e2e-games.js
const { chromium } = require('playwright');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || path.resolve(__dirname, '../docs/screenshots');
const DB = process.env.DB_FILE;
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); };
const NAMES = { asyq: 'Асық ату', bestas: 'Бес тас', saqina: 'Сақина салу', togyz: 'Тоғызқұмалақ', altybaqan: 'Алтыбақан', arqan: 'Арқан тартыс', zhamby: 'Жамбы ату', baige: 'Бәйге', tenge: 'Теңге алу', aitys: 'Жұмбақ айтыс', kokpar: 'Көкпар' };

(async () => {
  assert(DB, 'DB_FILE керек');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const width = Number(process.env.W || 360);
  const ctx = await browser.newContext({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true, reducedMotion: process.env.RM ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/401|409|400/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '/#/register');
  await page.waitForSelector('[data-nick]');
  await page.click('[data-nick]'); await page.click('#nickNext');
  await page.fill('#pw1', 'ertegi123'); await page.fill('#pw2', 'ertegi123');
  await page.click('#regSubmit'); await page.waitForSelector('#recCode');
  await page.check('#savedCode'); await page.click('#regDone');
  await page.waitForURL(/aul\.html/); await page.waitForSelector('#loading', { state: 'hidden', timeout: 30000 });

  const post = (game) => page.evaluate((g) => fetch('/api/village/play', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Ertegi': '1' }, body: JSON.stringify({ game: g }) }).then(async (r) => ({ status: r.status, ...(await r.json()) })), game);
  const locked = await post('kokpar');
  assert(locked.status === 400 && locked.code === 'locked', 'locked game refused: ' + JSON.stringify(locked));
  console.log('✔ жабық ойын ашылмайды:', locked.error);

  // Тест үшін үйдің бәрін салып қоямыз
  const db = new DatabaseSync(DB);
  const uid = db.prepare('SELECT MAX(id) id FROM users').get().id;
  db.prepare('INSERT OR REPLACE INTO homes (user_id, level, updated_at, parts) VALUES (?, 10, ?, ?)')
    .run(uid, Date.now(), JSON.stringify(['kerege', 'uyq', 'shanyraq', 'tuyrlyq', 'esik', 'baskur', 'tekemet', 'sandyq', 'dombyra', 'tutin']));
  await page.reload(); await page.waitForSelector('#loading', { state: 'hidden', timeout: 30000 });

  const ids = (process.env.ONLY || Object.keys(NAMES).join(',')).split(',');
  for (const id of ids) {
    await page.click('button:has-text("Ойындар")');
    await page.waitForSelector('#sheet:not([hidden]) .tile');
    await page.click(`#sheet .tile:has(b:text-is("${NAMES[id]}"))`);
    await page.waitForSelector('#game:not([hidden]) #gTitle');
    await page.waitForTimeout(400);
    const t0 = Date.now(); let shot = false;
    while (!(await page.$('#gameIn button:text("Тағы ойнау")'))) {
      assert(Date.now() - t0 < 240000, 'game did not finish ' + id); // видеокартасыз 3D баяу жүреді, бұл тек ілініп қалуды ұстайды
      if (!shot && Date.now() - t0 > 2500) {
        shot = true;
        await page.screenshot({ path: `${SHOTS}/40-oiyn-${id}.png` });
        const fit = await page.evaluate(() => { const vw = innerWidth; return [...document.querySelectorAll('#gameIn *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > vw + 1 || b.left < -1); }).map((e) => e.className).slice(0, 4); });
        assert(!fit.length, `${id} overflow ${fit}`);
        const small = await page.evaluate(() => [...document.querySelectorAll('#gameIn button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).map((b) => b.textContent + ':' + b.getBoundingClientRect().height).slice(0, 4));
        assert(!small.length, `${id} small ${small}`);
      }
      const btns = await page.$$('#gameIn .g-acts button:not([disabled]), #gameIn .g-opts button:not([disabled]), #gameIn .sq-hand:not([disabled]), #gameIn button.tg-pit:not([disabled]), #gameIn .bt-stone:not(.taken)');
      if (btns.length) await btns[Math.floor(Math.random() * btns.length)].click({ timeout: 1000 }).catch(() => {});
      await page.waitForTimeout(id === 'arqan' ? 40 : 120);
    }
    console.log('✔', NAMES[id], '→', (await page.textContent('#gameIn .q-note')).trim());
    await page.click('#gameIn button:text("Ауылға қайту")');
    await page.waitForSelector('#game', { state: 'hidden' });
  }

  // Күнделікті шек: қалғанын жұмсап, келесісі қабылданбайды
  let v = await page.evaluate(() => fetch('/api/village').then((r) => r.json()));
  console.log('✔ бүгін қалған ойын:', v.me.playsLeft, '/', v.me.dailyPlays);
  for (let i = 0; i < v.me.playsLeft; i++) assert((await post('asyq')).ok, 'play within limit');
  const over = await post('asyq');
  assert(over.status === 400 && over.code === 'limit', 'daily limit: ' + JSON.stringify(over));
  await page.reload(); await page.waitForSelector('#loading', { state: 'hidden', timeout: 30000 });
  await page.click('button:has-text("Ойындар")');
  await page.waitForSelector('#sheet:not([hidden]) .tile');
  assert((await page.textContent('#sheet')).includes('ойын уақыты бітті'), 'limit message in games sheet');
  console.log('✔ күнделікті шек:', over.error);

  assert(!errors.length, 'console errors: ' + errors.join(' | '));
  console.log('Ойын тесттері өтті.');
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

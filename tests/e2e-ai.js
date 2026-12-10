// ЖИ режимі + 100 ертегі: mock-openai.js іске қосулы, барлық ертегі жарияланған сервер (README қара).
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:3300';
const S = process.env.SHOTS || require('path').resolve(__dirname, '../docs/screenshots');
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, permissions: ['microphone'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(B + '/#/register'); await p.waitForSelector('[data-nick]');
  await p.click('[data-nick]'); await p.click('#nickNext');
  await p.fill('#pw1', 'ertegi123'); await p.fill('#pw2', 'ertegi123'); await p.click('#regSubmit');
  await p.waitForSelector('#savedCode'); await p.check('#savedCode'); await p.click('#regDone');
  await p.waitForSelector('.story-card');
  assert((await p.textContent('#totalCount')).trim() === '100', 'total 100');
  assert((await p.$$('.story-card')).length === 12, 'first page 12');
  await p.click('#moreBtn'); await p.waitForFunction(() => document.querySelectorAll('.story-card').length === 24);
  console.log('✔ 100 published, paging 12 → 24');
  assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 360, 'home fits 360');
  await p.goto(B + '/#/read/dombyra'); await p.waitForSelector('.page-art img');
  await p.screenshot({ path: `${S}/29-zhana-ertegi-mukaba.png` });
  while (await p.$('#nextBtn')) await p.click('#nextBtn');
  await p.click('#finishBtn');
  // Дұрыс жауаптарды сервердің деректер қорынан аламыз (ертегінің тесті дайын болса да, ЖИ құрастырса да жарайды)
  const { DatabaseSync } = require('node:sqlite');
  const quizRow = new DatabaseSync(process.env.DB_FILE || require('path').resolve(__dirname, '../data/ertegi.db'), { readOnly: true })
    .prepare("SELECT quiz_json FROM stories WHERE id = 'dombyra'").get();
  const answers = quizRow && quizRow.quiz_json ? JSON.parse(quizRow.quiz_json).questions.map((q) => q.correct ?? q.correct_index) : [1, 0, 2];
  for (const a of answers) { await p.waitForSelector('.option'); await p.click(`.option[data-i="${a}"]`); await p.click('#qNext'); }
  await p.waitForSelector('#recStart'); await p.click('#recStart'); await p.waitForSelector('#recStop');
  await p.waitForTimeout(1500); await p.click('#recStop'); await p.click('#recSend');
  await p.waitForFunction(() => document.getElementById('answerText')?.value.length > 10);
  await p.click('#sendAnswer'); await p.waitForSelector('.notice.error');
  assert((await p.textContent('#sendAnswer')).includes('Қайта жіберу'), 'retry after AI error');
  await p.click('#sendAnswer'); await p.waitForSelector('.score-hero');
  const t = (await p.textContent('.score-hero')).replace(/\s+/g, ' ');
  assert(/94\s*\/ 100/.test(t) && t.includes('18 / 20') && t.includes('16 / 20'), 'AI graded 45+34+15=94: ' + t);
  console.log('✔ AI mode: voice→text, grading retry, 94/100');
  await p.goto(B + '/#/achievements'); await p.waitForSelector('.lamp-grid');
  assert((await p.$$('.lamp-grid li')).length === 100, '100 lamps');
  assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 360, 'lamp grid fits');
  await p.screenshot({ path: `${S}/30-100-sham.png` });
  console.log('✔ lamp map with 100 lamps fits 360px');
  assert(!errs.length, errs.join('|'));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

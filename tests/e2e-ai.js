// ЖИ режимі + 100 ертегі, бәрі Ертегі ауылының ішінде. mock-openai.js іске қосулы болуы керек (README қара).
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:3300';
const S = process.env.SHOTS || require('path').resolve(__dirname, '../docs/screenshots');
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, permissions: ['microphone'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(B + '/#/register'); await p.waitForSelector('[data-nick]');
  await p.click('[data-nick]'); await p.click('#nickNext');
  await p.fill('#pw1', 'ertegi123'); await p.fill('#pw2', 'ertegi123'); await p.click('#regSubmit');
  await p.waitForSelector('#savedCode'); await p.check('#savedCode'); await p.click('#regDone');
  await p.waitForURL(/aul\.html/); await p.waitForSelector('#loading', { state: 'hidden', timeout: 30000 });

  // Ертегі үйі: 100 ертегі, алдымен 24, сосын бәрі
  await p.click('#dLib'); await p.waitForSelector('#libSearch, #sheet:not([hidden]) .cover', { timeout: 30000 });
  if (await p.$('#libSearch')) await p.click('#libSearch');
  await p.waitForSelector('#sheet:not([hidden]) .cover');
  const root = '#sheetIn';
  assert((await p.textContent(`${root} .note`)).includes('100 ертегі'), 'total 100');
  assert((await p.locator(`${root} .cover`).count()) === 24, 'first 24');
  await p.click(`${root} button:has-text("Тағы көрсету")`);
  assert((await p.locator(`${root} .cover`).count()) === 100, 'all 100 after "more"');
  assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 360, 'library fits 360');
  console.log('✔ 100 published, 24 → 100 in the story house');
  await p.click('#sheetIn .close'); await p.click('#hExit').catch(() => {});

  // Жаңа ертегі: оқу → тест → дауыс → мәтін → ЖИ бағасы (бірінші сұрау қате → қайта жіберу)
  await p.goto(B + `/aul.html?t=${Date.now()}#read/dombyra`); await p.waitForSelector('#reader:not([hidden]) #rText', { timeout: 30000 });
  await p.screenshot({ path: `${S}/29-zhana-ertegi-mukaba.png` });
  for (let i = 0; i < 20; i++) { const last = (await p.textContent('#rNext')).includes('Оқып болдым'); await p.click('#rNext'); if (last) break; }
  // Дұрыс жауаптарды сервердің деректер қорынан аламыз (ертегінің тесті дайын болса да, ЖИ құрастырса да жарайды)
  await p.waitForSelector('#quizIn .opts button', { timeout: 30000 });
  const { DatabaseSync } = require('node:sqlite');
  const quizRow = new DatabaseSync(process.env.DB_FILE || require('path').resolve(__dirname, '../data/ertegi.db'), { readOnly: true })
    .prepare("SELECT quiz_json FROM stories WHERE id = 'dombyra'").get();
  const answers = quizRow && quizRow.quiz_json ? JSON.parse(quizRow.quiz_json).questions.map((q) => q.correct ?? q.correct_index) : [1, 0, 2];
  for (const a of answers) {
    await p.waitForSelector('#quizIn .opts button');
    const step = await p.textContent('#quizIn .q-step');
    await p.locator('#quizIn .opts button').nth(a).click();
    await p.waitForFunction((t) => { const s = document.querySelector('#quizIn .q-step'); return !s || s.textContent !== t; }, step);
  }
  await p.waitForSelector('#quizIn .answers li.ok');
  assert((await p.locator('#quizIn .answers li.ok').count()) === 3, '3 correct');
  await p.click('#quizIn button:has-text("Ауызша сұраққа өту")');
  await p.waitForSelector('#recStart'); await p.click('#recStart'); await p.waitForSelector('#recStop');
  assert((await p.textContent('#quizIn .rec-status')).includes('Жазылып жатыр'), 'recording state visible');
  await p.waitForTimeout(1500); await p.click('#recStop');
  await p.waitForSelector('#recSend'); assert((await p.textContent('#quizIn .rec-status')).includes('Жазу тоқтады'), 'stopped state visible');
  await p.click('#recSend');
  await p.waitForFunction(() => document.getElementById('answerText')?.value.length > 10, null, { timeout: 15000 });
  await p.fill('#answerText', (await p.inputValue('#answerText')) + '.'); // бала мәтінді түзете алады
  await p.click('#sendAnswer'); await p.waitForSelector('#quizIn .q-note.err', { timeout: 15000 });
  assert((await p.textContent('#sendAnswer')).includes('Қайта жіберу'), 'retry after AI error');
  await p.click('#sendAnswer'); await p.waitForSelector('#quizIn .res-big', { timeout: 15000 });
  const t = (await p.textContent('#quizIn')).replace(/\s+/g, ' ');
  assert(/94\s*ою \/ 100/.test(t) && t.includes('18 / 20') && t.includes('16 / 20'), 'AI graded 45+34+15=94: ' + t);
  await p.waitForFunction(() => document.getElementById('ornNum').textContent === '94');
  assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 360, 'result fits 360');
  await p.screenshot({ path: `${S}/30-zhi-natije.png` });
  console.log('✔ AI mode: voice→text→edit, grading retry, 94 ою');
  assert(!errs.length, errs.join('|'));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

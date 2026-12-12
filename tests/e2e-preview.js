// Әкімшінің тексеру тіркелгісі (бәрі ашық, балаларға көрінбейді) және баланың толық мәліметі.
// Сервер іске қосулы болуы керек: ADMIN_TOKEN=... DB_FILE=... npm start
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
  return call;
}
async function register(call) {
  for (let i = 0; i < 6; i++) {
    const n = (await call('GET', '/api/auth/nicknames')).j.options;
    const r = await call('POST', '/api/auth/register', { nickname: n[i % 3], password: 'secret123' });
    if (r.status === 201) return { nick: n[i % 3], id: r.j.user ? r.j.user.id : null };
  }
  throw new Error('register failed');
}
async function readStory(call, sid, wrongFirst) {
  const st = (await call('GET', '/api/stories/' + sid)).j;
  await call('PUT', '/api/progress/' + sid, { page: st.pages.length - 1, readComplete: true });
  const q = (await call('POST', '/api/quiz/start', { storyId: sid })).j;
  const quiz = JSON.parse(db.prepare('SELECT quiz_json FROM stories WHERE id = ?').get(sid).quiz_json);
  const answers = quiz.questions.map((x) => x.correct);
  if (wrongFirst) answers[0] = (answers[0] + 1) % 3;
  await call('POST', `/api/quiz/${q.quizId}/answers`, { answers });
  return (await call('POST', `/api/quiz/${q.quizId}/oral`, { answer: 'Ол досына көмектесті, себебі досы қиналды.', method: 'typed' })).j;
}

(async () => {
  const A = client(), B = client(), P = client(), N = client();
  const a = await register(A); const b = await register(B);
  const ids = (await A('GET', '/api/stories?size=5')).j.items.map((x) => x.id);
  await readStory(A, ids[0], true);
  const bId = db.prepare('SELECT id FROM users WHERE nickname = ?').get(b.nick).id;
  const aId = db.prepare('SELECT id FROM users WHERE nickname = ?').get(a.nick).id;
  assert((await A('POST', '/api/village/react', { to: bId, phrase: 0 })).status === 200, 'child sends a phrase');
  // шақыру үшін үйде туырлық болуы керек: тест баласына бөліктерді тікелей береміз
  const w = new DatabaseSync(DB_FILE);
  w.prepare(`INSERT INTO homes (user_id, level, parts, updated_at) VALUES (?, 4, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET level = 4, parts = excluded.parts`).run(aId, JSON.stringify(['kerege', 'uyq', 'shanyraq', 'tuyrlyq']), Date.now());
  w.close();
  assert((await A('POST', '/api/village/invite', { to: [bId] })).status === 200, 'child invites');
  await B('GET', `/api/village/homes/${aId}`);   // қонақ үйге тек туырлығы бар үйге барады
  await A('POST', '/api/village/play', { game: 'asyq' });

  const lb0 = (await B('GET', '/api/leaderboard')).j.total;
  const users0 = (await A('GET', '/api/admin/overview', null, true)).j.users;

  // --- Тексеру тіркелгісі: кілтсіз ашылмайды
  assert((await N('POST', '/api/admin/preview', { mode: 'full' })).status === 401, 'preview needs admin');
  const pr = await P('POST', '/api/admin/preview', { mode: 'full' }, true);
  assert(pr.status === 200 && pr.j.ok, 'admin opens preview account');
  let v = (await P('GET', '/api/village')).j;
  assert(v.me.preview === true, 'village says preview');
  assert(v.me.level === 10 && v.me.games.length === 11, `full house and all 11 games (${v.me.level}, ${v.me.games.length})`);
  for (let i = 0; i < 25; i++) assert((await P('POST', '/api/village/play', { game: 'kokpar' })).status === 200, `no daily limit (play ${i + 1})`);
  assert((await P('POST', '/api/village/react', { to: bId, phrase: 0 })).status >= 400, 'preview cannot message children');
  assert((await P('POST', '/api/village/invite', { to: [bId] })).status >= 400, 'preview cannot invite children');
  await P('GET', `/api/village/homes/${aId}`);
  await readStory(P, ids[1]);
  ok('тексеру тіркелгісі: толық үй, 11 ойын, шек жоқ, балаларға хабар жоқ');

  // --- Балаларға көрінбейді, рейтингке және статистикаға кірмейді
  const vb = (await B('GET', '/api/village')).j;
  assert(!JSON.stringify(vb).includes('Әкімші (тексеру)'), 'children do not see the preview home');
  assert((await B('GET', '/api/leaderboard')).j.total === lb0, 'leaderboard unchanged');
  const ov = (await A('GET', '/api/admin/overview', null, true)).j;
  assert(ov.users === users0, 'overview child count unchanged');
  const ul = (await A('GET', '/api/admin/users?size=100', null, true)).j;
  assert(!ul.rows.some((r) => r.nickname === 'Әкімші (тексеру)'), 'not in admin child list');
  const cp = (await A('GET', '/api/admin/cleanup?kind=all', null, true)).j;
  if (cp && Array.isArray(cp.sample)) assert(!cp.sample.includes('Әкімші (тексеру)'), 'not in cleanup');
  const visits = db.prepare('SELECT COUNT(*) n FROM visits WHERE host_id = ? AND guest_id IN (SELECT id FROM users WHERE preview = 1)').get(aId).n;
  assert(visits === 0, 'preview visit not recorded');
  ok('балаларға, рейтингке, статистикаға және тазалауға көрінбейді');

  // --- Бос үймен бастау: үй тұрғызуды тексеру
  await P('POST', '/api/admin/preview', { mode: 'empty' }, true);
  v = (await P('GET', '/api/village')).j;
  assert(v.me.level === 0 && v.me.balance >= 3000, `empty house with 3000 ою (${v.me.level}, ${v.me.balance})`);
  assert((await P('POST', '/api/village/buy', { part: 'kerege' })).status === 200, 'preview can build');
  const pCount = db.prepare('SELECT COUNT(*) n FROM users WHERE preview = 1').get().n;
  assert(pCount === 1, 'only one preview account');
  ok('бос үй, 3000 ою, үй тұрғызуға болады');

  // --- Баланың толық мәліметі
  const d = (await A('GET', `/api/admin/users/${aId}`, null, true)).j;
  assert(d.detail, 'detail present');
  assert(d.detail.phrasesSent.length === 1 && d.detail.phrasesSent[0].text === 'Жарайсың!' && d.detail.phrasesSent[0].who === b.nick, 'phrase sent with text and receiver');
  assert(d.detail.invitesSent.length === 1 && d.detail.invitesSent[0].who === b.nick, 'invite listed');
  assert(d.detail.visitsGot.length === 1 && d.detail.visitsGot[0].who === b.nick, 'visit listed (preview visit not counted)');
  assert(d.detail.plays.length === 1 && d.detail.plays[0].name === 'Асық ату', 'plays listed');
  assert(d.detail.ledger.some((l) => l.label.startsWith('Ертегі нәтижесі:') && l.amount > 0), 'ledger shows story result');
  const at = d.attempts[0];
  assert(at.quiz && at.quiz.length === 3, 'quiz questions present');
  assert(at.quiz[0].chosen !== at.quiz[0].correct && at.quiz[1].chosen === at.quiz[1].correct, 'chosen vs correct answers shown');
  assert(at.openQuestion && at.answer, 'open question and oral answer shown');
  const db2 = (await A('GET', `/api/admin/users/${bId}`, null, true)).j.detail;
  assert(db2.phrasesGot.length === 1 && db2.phrasesGot[0].who === a.nick && db2.invitesGot.length === 1 && db2.visitsMade.length === 1, 'receiver side listed');
  ok('баланың толық мәліметі: тест жауаптары, ою тарихы, ойындар, сөздер, шақыру, қонақ');
  console.log('Тексеру тіркелгісі тесттері өтті');
})().catch((e) => { console.error(e); process.exit(1); });

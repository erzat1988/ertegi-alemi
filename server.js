'use strict';

// «Ертегі әлемі» — Express сервері.
// OpenAI API кілті тек серверде (.env → OPENAI_API_KEY) оқылады, браузерге жіберілмейді.

require('dotenv').config();
// node:sqlite модулінің «тәжірибелік» ескертуін жасырамыз
const origEmit = process.emitWarning;
process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : origEmit.call(process, w, ...a));

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');

const { db } = require('./lib/db');
const auth = require('./lib/auth');
const repo = require('./lib/repo');
const stats = require('./lib/admin-stats');
const village = require('./lib/village');
const adminAuth = require('./lib/admin-auth');
const { config: ai, transcribe } = require('./lib/openai');
const content = require('./lib/content');
const { coverSvg } = require('./lib/cover');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_TOKEN = (process.env.ADMIN_TOKEN || '').trim();
const MAX_ANSWER_CHARS = 1500;
const DEMO = ai.demo;

repo.seed();
village.backfill(); // бұрынғы нәтижелерге ою бір рет есептеледі

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'");
  next();
});
app.use(express.json({ limit: '64kb' }));

// CSRF қорғанысы: өзгеріс енгізетін API сұрауларында арнайы тақырып болуы керек.
// Бөгде сайт мұны алдын ала рұқсатсыз (CORS) жібере алмайды.
app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  if (req.get('X-Ertegi') !== '1') return res.status(403).json({ error: 'Сұрау қабылданбады.' });
  next();
});

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ------------------------------------------------------------------ Мұқабалар
app.get('/covers/:id.svg', (req, res) => {
  const s = db.prepare('SELECT id, scene, title FROM stories WHERE id = ?').get(req.params.id);
  const c = repo.catalogById.get(req.params.id);
  if (!s && !c) return res.status(404).end();
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(coverSvg(req.params.id, (s || c).scene, (s || c).title));
});

// ------------------------------------------------------------------ Баптау
app.get('/api/config', (req, res) => {
  const published = db.prepare("SELECT COUNT(*) n FROM stories WHERE status = 'published'").get().n;
  res.json({ demo: DEMO, points: content.POINTS, published });
});

// ------------------------------------------------------------------ Тіркелу және кіру
app.get('/api/auth/nicknames', auth.rateLimit('nick', 60, 600000), (req, res) => {
  res.json({ options: auth.nicknameOptions(3) });
});
// Бала жазған атты алдын ала тексеру (бос па, лайық па)
app.get('/api/auth/nick-check', auth.rateLimit('nickcheck', 120, 600000), (req, res) => {
  const problem = auth.nicknameProblem(String(req.query.n || ''));
  if (problem) return res.json({ ok: false, error: problem });
  if (!auth.nickFree(String(req.query.n))) return res.json({ ok: false, error: 'Бұл атты басқа бала алып қойды. Басқасын ойлап тап.', code: 'taken' });
  res.json({ ok: true, nickname: auth.cleanNickname(req.query.n) });
});

app.post('/api/auth/register', auth.rateLimit('register', 10, 3600000), wrap(async (req, res) => {
  const { password } = req.body || {};
  const problem = auth.nicknameProblem(req.body && req.body.nickname);
  if (problem) return res.status(400).json({ error: problem, code: 'nick' });
  const nickname = auth.cleanNickname(req.body.nickname);
  if (!auth.nickFree(nickname)) return res.status(409).json({ error: 'Бұл атты басқа бала алып қойды. Басқасын ойлап тап.', code: 'taken' });
  if (!auth.validPassword(password)) return res.status(400).json({ error: 'Құпия сөз кемінде 6 таңбадан тұрсын.' });
  const recoveryCode = auth.newRecoveryCode();
  const passHash = await auth.hashSecret(password);
  const recHash = await auth.hashSecret(auth.normRecovery(recoveryCode));
  let userId;
  try {
    userId = Number(db.prepare('INSERT INTO users (nickname, nick_key, pass_hash, recovery_hash, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(nickname, auth.nickKey(nickname), passHash, recHash, Date.now()).lastInsertRowid);
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Бұл атты басқа бала алып қойды. Басқасын таңда.', code: 'taken' });
    throw e;
  }
  auth.startSession(req, res, userId);
  res.status(201).json({ user: { nickname }, recoveryCode });
}));

app.post('/api/auth/login', auth.rateLimit('login', 20, 600000), wrap(async (req, res) => {
  const password = String((req.body && req.body.password) || '');
  const u = auth.findByNick.get(auth.nickKey((req.body && req.body.nickname) || ''));
  const ok = u ? await auth.verifySecret(password, u.pass_hash) : await auth.verifySecret(password, 'scrypt$AAAA$AAAA').catch(() => false);
  if (!u || !ok) return res.status(401).json({ error: 'Атың немесе құпия сөзің дұрыс емес. Қайта көр.' });
  auth.startSession(req, res, u.id);
  res.json({ user: { nickname: u.nickname } });
}));

app.post('/api/auth/logout', (req, res) => {
  auth.endSession(req, res);
  res.json({ ok: true });
});

app.post('/api/auth/recover', auth.rateLimit('recover', 10, 3600000), wrap(async (req, res) => {
  const { nickname, code, password } = req.body || {};
  if (!auth.validPassword(password)) return res.status(400).json({ error: 'Жаңа құпия сөз кемінде 6 таңбадан тұрсын.' });
  const u = auth.findByNick.get(auth.nickKey(nickname || ''));
  if (!u || !(await auth.verifySecret(auth.normRecovery(code), u.recovery_hash))) {
    return res.status(401).json({ error: 'Атың немесе қалпына келтіру коды дұрыс емес.' });
  }
  const newCode = auth.newRecoveryCode();
  db.prepare('UPDATE users SET pass_hash = ?, recovery_hash = ? WHERE id = ?')
    .run(await auth.hashSecret(password), await auth.hashSecret(auth.normRecovery(newCode)), u.id);
  auth.delUserSessions.run(u.id);
  auth.startSession(req, res, u.id);
  res.json({ ok: true, recoveryCode: newCode });
}));

app.get('/api/me', auth.requireUser, (req, res) => {
  const progress = repo.allProgress(req.user.id);
  const done = progress.filter((p) => p.completed);
  const lb = repo.leaderboard({ userId: req.user.id, size: 5 });
  res.json({
    user: { nickname: req.user.nickname, createdAt: req.user.createdAt },
    progress,
    stats: { completed: done.length, lamps: done.length, points: done.reduce((a, p) => a + p.bestPoints, 0), rank: lb.me ? lb.me.rank : null, ranked: lb.total }
  });
});

// Тіркелгіні және барлық деректі өшіру
app.delete('/api/me', auth.requireUser, wrap(async (req, res) => {
  const u = db.prepare('SELECT pass_hash FROM users WHERE id = ?').get(req.user.id);
  if (!(await auth.verifySecret(String((req.body && req.body.password) || ''), u.pass_hash))) {
    return res.status(401).json({ error: 'Құпия сөз дұрыс емес.' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  auth.endSession(req, res);
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ Ертегілер
app.get('/api/stories', (req, res) => {
  res.json(repo.listStories({ q: req.query.q, age: req.query.age, kind: req.query.kind, page: req.query.page, size: req.query.size }));
});

app.get('/api/stories/:id', auth.requireUser, (req, res) => {
  const s = repo.getStory(req.params.id);
  if (!s) return res.status(404).json({ error: 'Ертегі табылмады' });
  const { id, title, kind, age, minutes, cover, pages } = s;
  res.json({ id, title, kind, age, minutes, cover, pages, progress: repo.progressJson(repo.progressFor(req.user.id, id)) });
});

app.put('/api/progress/:storyId', auth.requireUser, (req, res) => {
  const s = repo.getStory(req.params.storyId);
  if (!s) return res.status(404).json({ error: 'Ертегі табылмады' });
  const { page, readComplete, restart } = req.body || {};
  const prog = repo.updateReading(req.user.id, s, { page, readComplete: readComplete === true, restart: restart === true });
  // Оқылған беттерге ою (әр бетке бір рет қана)
  const ornaments = restart ? 0 : village.awardPages(req.user.id, s.id, prog.page, s.pages.length, prog.readComplete);
  res.json({ ...prog, ornaments });
});

// ------------------------------------------------------------------ Тест
app.post('/api/quiz/start', auth.requireUser, wrap(async (req, res) => {
  const story = repo.getStory(req.body && req.body.storyId);
  if (!story) return res.status(400).json({ error: 'Ертегі табылмады' });
  const p = repo.progressFor(req.user.id, story.id);
  if (!p.read_complete) return res.status(409).json({ error: 'Алдымен ертегіні соңына дейін оқы.', code: 'not_read' });

  let quiz = story.quiz;
  let source = story.row.source === 'seed' ? 'seed' : 'reviewed';
  if (!quiz && !DEMO) {
    quiz = await content.generateQuizWithAI(story);
    if (quiz) {
      source = 'ai';
      db.prepare('UPDATE stories SET quiz_json = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(quiz), Date.now(), story.id);
    }
  }
  if (!quiz) return res.status(503).json({ error: 'Бұл ертегінің тесті әлі дайын емес. Басқа ертегіні оқып көр.' });

  const id = crypto.randomUUID();
  repo.createAttempt({ id, userId: req.user.id, storyId: story.id, source, quiz, readComplete: true });
  res.json({
    quizId: id, mode: DEMO ? 'demo' : 'ai', source,
    questions: quiz.questions.map((q) => ({ question: q.question, options: q.options })),
    openQuestion: quiz.openQuestion
  });
}));

function attemptOr404(req, res) {
  const a = repo.getAttempt(req.params.quizId, req.user.id);
  if (!a) { res.status(404).json({ error: 'Тест табылмады. Тестті қайта бастап көр.', code: 'quiz_not_found' }); return null; }
  return a;
}

app.post('/api/quiz/:quizId/answers', auth.requireUser, (req, res) => {
  const a = attemptOr404(req, res);
  if (!a) return;
  const answers = req.body && req.body.answers;
  if (!Array.isArray(answers) || answers.length !== 3 || !answers.every((x) => Number.isInteger(x) && x >= 0 && x <= 2)) {
    return res.status(400).json({ error: 'Үш сұрақтың әрқайсысына бір жауап таңда.' });
  }
  if (!a.results) {
    a.results = a.questions.map((q, i) => ({ chosen: answers[i], correctIndex: q.correct, correct: answers[i] === q.correct, page: q.page }));
    repo.saveAttemptField(a.id, 'results', a.results);
  }
  const correct = a.results.filter((r) => r.correct).length;
  res.json({ results: a.results, testScore: correct * content.POINTS.perQuestion, testMax: content.POINTS.test });
});

const upload = multer({
  storage: multer.memoryStorage(), // аудио дискке жазылмайды
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(null, /^audio\//.test(file.mimetype) || file.mimetype === 'video/webm')
});

app.post('/api/transcribe', auth.requireUser, auth.rateLimit('stt', 40, 3600000), (req, res) => {
  upload.single('audio')(req, res, async (err) => {
    const file = req.file;
    try {
      if (err) return res.status(400).json({ error: 'Аудио файл тым үлкен немесе қате.' });
      if (DEMO) return res.status(503).json({ code: 'demo', error: 'Демо режимде дыбысты мәтінге айналдыру жоқ. Жауабыңды теріп жаз.' });
      if (!file || !file.buffer || file.buffer.length < 200) return res.status(400).json({ error: 'Дыбыс жазылмады. Тағы бір рет көр.' });
      const text = content.cleanText(await transcribe(file.buffer, file.mimetype), MAX_ANSWER_CHARS);
      res.json({ text });
    } catch (e) {
      console.warn(`[transcribe] ${e.message}`);
      res.status(502).json({ error: 'Дыбысты мәтінге айналдыру сәтсіз болды. Қайта көр немесе жауабыңды теріп жаз.', retry: true });
    } finally {
      if (file) file.buffer = null; // аудио өңдеуден кейін сақталмайды
    }
  });
});

function finish(req, res, a, extra = {}) {
  const story = repo.getStory(a.storyId, { includeDrafts: true });
  const result = content.buildResult(a, story, DEMO);
  const out = repo.finalizeAttempt(req.user.id, a, result);
  const lb = repo.leaderboard({ userId: req.user.id, size: 5 });
  const ornaments = village.awardResult(req.user.id, a.storyId, out.result);
  res.json({ ...extra, result: out.result, firstTime: out.firstTime, rank: lb.me, ornaments, ornamentBalance: village.balance(req.user.id) });
}

app.post('/api/quiz/:quizId/oral', auth.requireUser, auth.rateLimit('oral', 60, 3600000), wrap(async (req, res) => {
  const a = attemptOr404(req, res);
  if (!a) return;
  if (!a.results) return res.status(409).json({ error: 'Алдымен тест сұрақтарына жауап бер.' });
  if (a.status === 'finished') return res.json({ graded: Boolean(a.result.complete), result: a.result, firstTime: false });
  const answer = typeof req.body.answer === 'string' ? req.body.answer.trim().slice(0, MAX_ANSWER_CHARS) : '';
  const method = req.body.method === 'voice' ? 'voice' : 'typed';
  if (answer.length < 2) return res.status(400).json({ error: 'Жауабыңды бірнеше сөзбен жаз немесе айт.' });

  a.oral = { graded: false, answer, method };
  repo.saveAttemptField(a.id, 'oral', a.oral); // қате болса да жауап сақталады
  if (DEMO) return finish(req, res, a, { graded: false, mode: 'demo' });

  try {
    const story = repo.getStory(a.storyId, { includeDrafts: true });
    const grade = await content.gradeOralWithAI(story, a.openQuestion, answer);
    a.oral = { graded: true, answer, method, ...grade };
    repo.saveAttemptField(a.id, 'oral', a.oral);
    finish(req, res, a, { graded: true, mode: 'ai' });
  } catch (e) {
    console.warn(`[grade] ${e.message}`);
    res.status(502).json({ error: 'Жауапты бағалау мүмкін болмады. Жауабың сақталды — қайта жіберіп көр.', retry: true });
  }
}));

// Ауызша жауапты бағалатпай аяқтау (бағаланбаған ауызша жауапқа 0 қойылмайды)
app.post('/api/quiz/:quizId/finish', auth.requireUser, (req, res) => {
  const a = attemptOr404(req, res);
  if (!a) return;
  if (!a.results) return res.status(409).json({ error: 'Тест әлі аяқталмады.' });
  if (a.status === 'finished') return res.json({ result: a.result, firstTime: false });
  finish(req, res, a);
});

// ------------------------------------------------------------------ Рейтинг
app.get('/api/leaderboard', (req, res) => {
  const u = auth.currentUser(req);
  res.json(repo.leaderboard({ page: req.query.page, size: req.query.size, userId: u ? u.id : null }));
});

// ------------------------------------------------------------------ Ертегі ауылы
app.use('/api/village', auth.requireUser, auth.rateLimit('village', 240, 600000));
app.get('/api/village', (req, res) => {
  const v = village.village(req.user.id);
  village.markNotesSeen(req.user.id); // жылы сөздер бір рет көрсетіледі
  res.json(v);
});
const vres = (res, r) => (r && r.error ? res.status(400).json(r) : res.json(r));
app.post('/api/village/buy', (req, res) => vres(res, village.buy(req.user.id, req.body && typeof req.body.part === 'string' ? req.body.part : null)));
app.get('/api/village/homes/:id', (req, res) => {
  const h = village.home(req.params.id, req.user.id);
  if (!h) return res.status(404).json({ error: 'Үй табылмады.' });
  if (!h.me && h.parts.includes('tuyrlyq')) village.visit(req.user.id, h.id);
  res.json(h);
});
app.post('/api/village/invite', (req, res) => vres(res, village.invite(req.user.id, req.body && req.body.to)));
app.post('/api/village/invites/:id', (req, res) => vres(res, village.answerInvite(req.user.id, req.params.id, Boolean(req.body && req.body.accept))));
app.get('/api/village/chat/:id', (req, res) => { const r = village.chat(req.user.id, req.params.id); r.error ? res.status(404).json(r) : res.json(r); });
app.post('/api/village/duel', (req, res) => vres(res, village.duelCreate(req.user.id, req.body && req.body.to, req.body && typeof req.body.game === 'string' ? req.body.game : null)));
app.post('/api/village/duel/:id/score', (req, res) => vres(res, village.duelScore(req.user.id, req.params.id, req.body && req.body.score)));
app.post('/api/village/duel/:id/decline', (req, res) => vres(res, village.duelDecline(req.user.id, req.params.id)));
app.post('/api/village/react', (req, res) => vres(res, village.react(req.user.id, req.body && req.body.to, req.body && req.body.phrase, req.body && req.body.story)));
app.post('/api/village/play', (req, res) => vres(res, village.startPlay(req.user.id, req.body && req.body.game)));
app.get('/api/village/baige', (req, res) => res.json(village.baige(req.user.id)));
app.put('/api/village/avatar', (req, res) => vres(res, village.setAvatar(req.user.id, req.body && req.body.avatar)));
app.post('/api/village/block', (req, res) => vres(res, village.block(req.user.id, req.body && req.body.id)));

// ------------------------------------------------------------------ Әкімші (редактор)
// Кіру: логин-пароль (cookie-сессия) немесе X-Admin-Token. Бірінші рет логин ADMIN_TOKEN арқылы орнатылады.
adminAuth.routes(app, ADMIN_TOKEN);
function requireAdmin(req, res, next) {
  if (!adminAuth.allowed(req, ADMIN_TOKEN)) return res.status(401).json({ error: 'Әкімші ретінде кіріңіз.', code: 'admin_auth' });
  next();
}
app.use('/api/admin', auth.rateLimit('admin', 300, 600000), requireAdmin);
app.post('/api/admin/account', adminAuth.changePassword);
app.get('/api/admin/me', (req, res) => res.json({ login: adminAuth.login() }));

app.get('/api/admin/overview', (req, res) => res.json({ ...stats.overview(), village: village.adminStats(), demo: DEMO }));
app.put('/api/admin/village/goal', (req, res) => {
  if (!village.setWeeklyGoal(req.body && req.body.goal)) return res.status(400).json({ error: 'Мақсат 10-нан үлкен бүтін сан болуы керек.' });
  res.json({ ok: true, goal: village.goalInfo() });
});
app.get('/api/admin/users', (req, res) => res.json(stats.users({ q: req.query.q, sort: req.query.sort, page: req.query.page })));
app.get('/api/admin/users/:id', (req, res) => {
  const u = stats.user(req.params.id);
  if (!u) return res.status(404).json({ error: 'Табылмады' });
  res.json({ ...u, village: village.userVillage(u.id), detail: village.adminUserDetail(u.id) });
});
// Әкімші сайтты бала ретінде көреді: бәрі ашық тексеру тіркелгісі (балаларға көрінбейді, рейтингке кірмейді)
app.post('/api/admin/preview', async (req, res) => {
  const mode = req.body && req.body.mode === 'empty' ? 'empty' : 'full';
  const h = await auth.hashSecret(crypto.randomBytes(24).toString('hex'));
  const id = village.ensurePreview(mode, () => h);
  auth.startSession(req, res, id);
  res.json({ ok: true, mode });
});
app.post('/api/admin/users/delete', (req, res) => {
  const ids = req.body && req.body.ids;
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ error: 'Ешкім таңдалмады.' });
  res.json({ ok: true, deleted: stats.deleteUsers(ids) });
});
app.get('/api/admin/cleanup', (req, res) => {
  const r = stats.cleanupPreview(String(req.query.kind || ''), req.query.days);
  if (!r) return res.status(400).json({ error: 'Тазалау түрі белгісіз.' });
  res.json(r);
});
app.post('/api/admin/cleanup', (req, res) => {
  const b = req.body || {};
  if (b.kind === 'all' && b.phrase !== 'БАРЛЫҒЫН ӨШІРУ') return res.status(400).json({ error: 'Растау үшін «БАРЛЫҒЫН ӨШІРУ» деп жазыңыз.' });
  const r = stats.cleanup(String(b.kind || ''), b.days, b.confirm, Boolean(b.resetVillage));
  res.status(r.error ? 409 : 200).json(r);
});
// Орынсыз атты әкімші өзгертеді (бала келесі жолы жаңа атпен кіреді)
app.put('/api/admin/users/:id/nickname', (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(id)) return res.status(404).json({ error: 'Табылмады' });
  const problem = auth.nicknameProblem(req.body && req.body.nickname);
  if (problem) return res.status(400).json({ error: problem });
  const nickname = auth.cleanNickname(req.body.nickname);
  const other = auth.findByNick.get(auth.nickKey(nickname));
  if (other && other.id !== id) return res.status(409).json({ error: 'Бұл атты басқа бала алып қойды.' });
  db.prepare('UPDATE users SET nickname = ?, nick_key = ? WHERE id = ?').run(nickname, auth.nickKey(nickname), id);
  res.json({ ok: true, nickname });
});
app.delete('/api/admin/users/:id', (req, res) => {
  if (!stats.deleteUser(req.params.id)) return res.status(404).json({ error: 'Табылмады' });
  res.json({ ok: true });
});

app.get('/api/admin/catalog', (req, res) => {
  const items = repo.adminCatalog();
  const count = (st) => items.filter((i) => i.status === st).length;
  res.json({ items, counts: { published: count('published'), draft: count('draft'), missing: count('missing') }, demo: DEMO });
});

app.get('/api/admin/stories/:id', (req, res) => {
  const s = repo.getStory(req.params.id, { includeDrafts: true });
  if (!s) return res.status(404).json({ error: 'Табылмады' });
  const { row, ...story } = s;
  res.json({ ...story, source: row.source, catalog: repo.catalogById.get(s.id) || null });
});

app.put('/api/admin/stories/:id', (req, res) => {
  const old = repo.getStory(req.params.id, { includeDrafts: true });
  const b = req.body || {};
  const draft = content.validateStoryDraft({
    title: b.title,
    pages: b.pages,
    quiz: b.quiz && { questions: (b.quiz.questions || []).map((q) => ({ ...q, correct_index: q.correct })), open_question: b.quiz.openQuestion }
  });
  if (!draft) return res.status(400).json({ error: 'Тексеруден өтпеді: 4–7 бет (әрқайсысы кемінде 60 таңба), 3 сұрақ (әрекет, рет, негізгі ой), әрқайсысында 3 түрлі нұсқа, бет нөмірі дұрыс, ашық сұрақ бар болуы керек.' });
  const c = repo.catalogById.get(req.params.id);
  repo.saveStory({
    id: req.params.id, title: draft.title, kind: b.kind || (old && old.kindCode) || (c && c.kind) || 'original',
    age: b.age || (old && old.age) || (c && c.age) || '7–11 жас', scene: b.scene || (old && old.scene) || (c && c.scene),
    cover: old && old.row.cover, pages: draft.pages, quiz: draft.quiz,
    status: ['draft', 'published'].includes(b.status) ? b.status : (old ? old.status : 'draft'),
    source: old ? (old.row.source === 'ai' ? 'ai-edited' : old.row.source) : 'manual', sort: c ? c.sort : (old ? old.row.sort : 1000)
  });
  res.json({ ok: true });
});

app.post('/api/admin/stories/:id/status', (req, res) => {
  const status = req.body && req.body.status;
  if (!['draft', 'published'].includes(status)) return res.status(400).json({ error: 'Күй қате' });
  const s = repo.getStory(req.params.id, { includeDrafts: true });
  if (!s) return res.status(404).json({ error: 'Табылмады' });
  if (status === 'published' && !s.quiz) return res.status(400).json({ error: 'Тесті жоқ ертегіні жариялауға болмайды.' });
  db.prepare('UPDATE stories SET status = ?, updated_at = ? WHERE id = ?').run(status, Date.now(), s.id);
  res.json({ ok: true });
});

app.post('/api/admin/generate/:id', wrap(async (req, res) => {
  if (DEMO) return res.status(503).json({ error: 'ЖИ арқылы жазу үшін OPENAI_API_KEY керек.' });
  const item = repo.catalogById.get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Тізімде жоқ' });
  const existing = repo.getStory(item.id, { includeDrafts: true });
  if (existing && existing.status === 'published') return res.status(409).json({ error: 'Жарияланған ертегіні қайта жазбаймыз. Алдымен жобаға қайтарыңыз.' });
  try {
    const s = await content.generateStoryWithAI(item);
    repo.saveStory({ id: item.id, title: s.title, kind: item.kind, age: item.age, scene: item.scene, pages: s.pages, quiz: s.quiz, status: 'draft', source: 'ai', sort: item.sort });
    res.json({ ok: true });
  } catch (e) {
    console.warn(`[generate] ${item.id}: ${e.message}`);
    res.status(502).json({ error: 'ЖИ ертегіні жаза алмады. Қайта көріңіз.' });
  }
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Табылмады' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Серверде қате болды. Қайта көр.' });
});

// ------------------------------------------------------------------ Іске қосу
const keyFile = process.env.HTTPS_KEY_FILE;
const certFile = process.env.HTTPS_CERT_FILE;
const server = keyFile && certFile
  ? https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, app)
  : http.createServer(app);

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    const proto = keyFile && certFile ? 'https' : 'http';
    console.log(`«Ертегі әлемі» іске қосылды: ${proto}://localhost:${PORT}`);
    console.log(DEMO
      ? 'Режим: ДЕМО (OPENAI_API_KEY жоқ) — ауызша жауапқа ЖИ бағасы берілмейді.'
      : `Режим: OpenAI (мәтін: ${ai.textModel}, транскрипция: ${ai.transcribeModel})`);
    console.log(ADMIN_TOKEN ? 'Әкімші беті: /admin.html' : 'Әкімші беті өшірулі (ADMIN_TOKEN жоқ).');
  });
}

module.exports = { app };

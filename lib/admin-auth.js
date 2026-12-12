'use strict';
// Әкімшінің логин-паролі. Бірінші рет (немесе құпия сөз ұмытылса) ADMIN_TOKEN
// арқылы логин мен құпия сөз орнатылады. Құпия сөз scrypt-пен шифрланып сақталады,
// кіргеннен кейін httpOnly cookie-сессия ашылады.
const crypto = require('crypto');
const { db } = require('./db');
const auth = require('./auth');

db.exec(`
  CREATE TABLE IF NOT EXISTS admin_account (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    login TEXT NOT NULL,
    pass_hash TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );
`);

const COOKIE = 'ertegi_admin';
const SESSION_MS = 7 * 86400000;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const account = () => db.prepare('SELECT login, pass_hash FROM admin_account WHERE id = 1').get();

const validLogin = (s) => typeof s === 'string' && /^[\p{L}\p{N}._@-]{3,40}$/u.test(s.trim());
const validPassword = (p) => typeof p === 'string' && p.length >= 10 && p.length <= 128;

function tokenMatches(t, adminToken) {
  t = String(t || '');
  return Boolean(adminToken) && t.length === adminToken.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(adminToken));
}

function readCookie(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}
function sessionValid(req) {
  const t = readCookie(req);
  if (!t) return false;
  const row = db.prepare('SELECT expires_at FROM admin_sessions WHERE token_hash = ?').get(sha(t));
  return Boolean(row && row.expires_at > Date.now());
}
function secure(req) {
  if (process.env.COOKIE_SECURE === '0') return false;
  return process.env.COOKIE_SECURE === '1' || req.secure || req.headers['x-forwarded-proto'] === 'https';
}
function startSession(req, res) {
  db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(Date.now());
  const t = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)').run(sha(t), Date.now() + SESSION_MS);
  res.cookie(COOKIE, t, { httpOnly: true, sameSite: 'strict', secure: secure(req), maxAge: SESSION_MS, path: '/api/' });
}
function endSession(req, res) {
  const t = readCookie(req);
  if (t) db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(sha(t));
  res.clearCookie(COOKIE, { path: '/api/' });
}

// Құпия сөз ауысқанда барлық ескі сессия жабылады
async function setAccount(login, password) {
  const hash = await auth.hashSecret(password);
  db.prepare(`INSERT INTO admin_account (id, login, pass_hash, updated_at) VALUES (1, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET login = excluded.login, pass_hash = excluded.pass_hash, updated_at = excluded.updated_at`)
    .run(login.trim(), hash, Date.now());
  db.exec('DELETE FROM admin_sessions');
}

// Сервердің баптауы арқылы құпия сөз орнату (Render → Environment):
//   ADMIN_PASSWORD_HASH — құпия сөздің scrypt хэші (ашық құпия сөз сақталмайды), ADMIN_LOGIN — логин.
// Бір хэш бір-ақ рет қолданылады: кейін әкімші бетінде құпия сөзді ауыстырсаңыз, сол күшінде қалады.
db.exec('CREATE TABLE IF NOT EXISTS admin_env (id INTEGER PRIMARY KEY CHECK (id = 1), applied TEXT NOT NULL)');
function applyEnvAccount() {
  const hash = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
  if (!/^scrypt\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/.test(hash)) return false;
  const done = db.prepare('SELECT applied FROM admin_env WHERE id = 1').get();
  if (done && done.applied === sha(hash)) return false;
  const a = account();
  const login = validLogin(process.env.ADMIN_LOGIN || '') ? process.env.ADMIN_LOGIN.trim() : (a ? a.login : 'admin');
  db.prepare(`INSERT INTO admin_account (id, login, pass_hash, updated_at) VALUES (1, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET login = excluded.login, pass_hash = excluded.pass_hash, updated_at = excluded.updated_at`).run(login, hash, Date.now());
  db.exec('DELETE FROM admin_sessions');
  db.prepare('INSERT INTO admin_env (id, applied) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET applied = excluded.applied').run(sha(hash));
  return true;
}
applyEnvAccount();

async function checkLogin(login, password) {
  const a = account();
  if (!a || typeof login !== 'string' || typeof password !== 'string') return false;
  const okPass = await auth.verifySecret(password, a.pass_hash);
  const okLogin = login.trim().toLowerCase() === a.login.toLowerCase();
  return okPass && okLogin;
}

function routes(app, adminToken) {
  const limit = auth.rateLimit('admin-login', 10, 15 * 60000);
  app.get('/api/admin-auth/status', (req, res) => {
    res.json({ configured: Boolean(account()), loggedIn: sessionValid(req), canSetup: Boolean(adminToken) });
  });
  app.post('/api/admin-auth/login', limit, async (req, res) => {
    const { login, password } = req.body || {};
    if (!(await checkLogin(login, password))) return res.status(401).json({ error: 'Логин немесе құпия сөз дұрыс емес.' });
    startSession(req, res);
    res.json({ ok: true });
  });
  app.post('/api/admin-auth/logout', (req, res) => { endSession(req, res); res.json({ ok: true }); });
  // Бірінші рет орнату немесе ұмытылған құпия сөзді ауыстыру: ADMIN_TOKEN керек
  app.post('/api/admin-auth/setup', limit, async (req, res) => {
    const { token, login, password } = req.body || {};
    if (!adminToken) return res.status(403).json({ error: 'Серверде ADMIN_TOKEN орнатылмаған.' });
    if (!tokenMatches(token, adminToken)) return res.status(401).json({ error: 'Әкімші кілті дұрыс емес.' });
    if (!validLogin(login)) return res.status(400).json({ error: 'Логин 3–40 таңба болсын: әріп, сан, нүкте, сызықша.' });
    if (!validPassword(password)) return res.status(400).json({ error: 'Құпия сөз кемінде 10 таңба болсын.' });
    await setAccount(login, password);
    startSession(req, res);
    res.json({ ok: true });
  });
}

// Әкімші API-іне рұқсат: ашық сессия немесе X-Admin-Token тақырыбы
function allowed(req, adminToken) {
  return sessionValid(req) || tokenMatches(req.get('X-Admin-Token'), adminToken);
}

// Кірген әкімші өз құпия сөзін ауыстыра алады
async function changePassword(req, res) {
  const { current, login, password } = req.body || {};
  const a = account();
  if (!a) return res.status(400).json({ error: 'Алдымен логин орнатыңыз.' });
  if (!(await auth.verifySecret(String(current || ''), a.pass_hash))) return res.status(401).json({ error: 'Қазіргі құпия сөз дұрыс емес.' });
  const newLogin = login === undefined || login === '' ? a.login : login;
  if (!validLogin(newLogin)) return res.status(400).json({ error: 'Логин 3–40 таңба болсын: әріп, сан, нүкте, сызықша.' });
  if (!validPassword(password)) return res.status(400).json({ error: 'Жаңа құпия сөз кемінде 10 таңба болсын.' });
  await setAccount(newLogin, password);
  startSession(req, res);
  res.json({ ok: true, login: newLogin.trim() });
}

module.exports = { routes, allowed, changePassword, login: () => (account() || {}).login || null };

'use strict';
// Тіркелу және кіру. Бала шын атын жазбайды: дайын бүркеншік аттардан таңдайды.
// Электрондық пошта жоқ, құпия сөз қалпына келтіру коды арқылы қалпына келеді.

const crypto = require('crypto');
const { promisify } = require('util');
const { db } = require('./db');

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 30;
const COOKIE = 'ertegi_sid';

// ---------- Бүркеншік ат ----------
const ADJECTIVES = ['Батыл', 'Ақылды', 'Шапшаң', 'Мейірімді', 'Көңілді', 'Тапқыр', 'Ержүрек', 'Зерек', 'Сергек', 'Алғыр', 'Қайратты', 'Ізденімпаз', 'Жайдарлы', 'Ұшқыр'];
const ANIMALS = ['Қарлығаш', 'Түлкі', 'Бүркіт', 'Құлын', 'Бота', 'Қоян', 'Аққу', 'Барыс', 'Тырна', 'Арқар', 'Құндыз', 'Торғай', 'Ешкі', 'Бұғы', 'Сұңқар', 'Киік', 'Тиін', 'Үкі'];
const NICK_RE = new RegExp(`^(${ADJECTIVES.join('|')}) (${ANIMALS.join('|')}) ([1-9][0-9])$`);

const pick = (arr) => arr[crypto.randomInt(arr.length)];
function randomNickname() {
  return `${pick(ADJECTIVES)} ${pick(ANIMALS)} ${crypto.randomInt(10, 100)}`;
}
const nickTaken = db.prepare('SELECT 1 FROM users WHERE nickname = ?');
function nicknameOptions(n = 3) {
  const out = new Set();
  for (let i = 0; out.size < n && i < 200; i++) {
    const nick = randomNickname();
    if (!nickTaken.get(nick)) out.add(nick);
  }
  return [...out];
}
const validNickname = (s) => typeof s === 'string' && NICK_RE.test(s);

// ---------- Құпия сөз ----------
async function hashSecret(secret) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(secret, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
async function verifySecret(secret, stored) {
  const [alg, saltB64, keyB64] = String(stored).split('$');
  if (alg !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scrypt(secret, Buffer.from(saltB64, 'base64'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(key, expected);
}
function validPassword(p) {
  return typeof p === 'string' && p.length >= 6 && p.length <= 64;
}
// Қалпына келтіру коды: шатастыратын таңбаларсыз (0/O, 1/I жоқ)
function newRecoveryCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += abc[crypto.randomInt(abc.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
const normRecovery = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------- Сессиялар ----------
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const insSession = db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)');
const getSession = db.prepare(`SELECT u.id, u.nickname, u.created_at, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`);
const delSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
const delUserSessions = db.prepare('DELETE FROM sessions WHERE user_id = ?');
const purgeSessions = db.prepare('DELETE FROM sessions WHERE expires_at < ?');

function cookieSecure(req) {
  if (process.env.COOKIE_SECURE === '0') return false;
  return process.env.COOKIE_SECURE === '1' || req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function startSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = Date.now() + SESSION_DAYS * 86400000;
  insSession.run(sha(token), userId, expires);
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSecure(req),
    maxAge: SESSION_DAYS * 86400000,
    path: '/'
  });
}

function readCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function currentUser(req) {
  const token = readCookie(req);
  if (!token) return null;
  const row = getSession.get(sha(token));
  if (!row || row.expires_at < Date.now()) return null;
  return { id: row.id, nickname: row.nickname, createdAt: row.created_at };
}

function endSession(req, res) {
  const token = readCookie(req);
  if (token) delSession.run(sha(token));
  res.clearCookie(COOKIE, { path: '/' });
}

function requireUser(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Алдымен кір немесе тіркел.', code: 'auth_required' });
  req.user = user;
  next();
}

setInterval(() => purgeSessions.run(Date.now()), 3600000).unref();

// ---------- Жиілікті шектеу (жадта) ----------
const buckets = new Map();
function rateLimit(name, max, windowMs) {
  return (req, res, next) => {
    const key = `${name}:${req.ip}`;
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || now - b.start > windowMs) b = { start: now, n: 0 };
    b.n++;
    buckets.set(key, b);
    if (b.n > max) {
      res.setHeader('Retry-After', Math.ceil((b.start + windowMs - now) / 1000));
      return res.status(429).json({ error: 'Тым көп әрекет болды. Біраз күтіп, қайта көр.' });
    }
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (now - b.start > 3600000) buckets.delete(k);
}, 600000).unref();

module.exports = {
  nicknameOptions, validNickname, randomNickname,
  hashSecret, verifySecret, validPassword, newRecoveryCode, normRecovery,
  startSession, endSession, currentUser, requireUser, delUserSessions, rateLimit
};

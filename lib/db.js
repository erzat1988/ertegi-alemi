'use strict';
// SQLite деректер қоры (Node.js-тің кіріктірілген node:sqlite модулі).
// Бір файл: data/ertegi.db (жолын DB_FILE арқылы өзгертуге болады).

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'ertegi.db');
if (DB_FILE !== ':memory:') fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

const db = new DatabaseSync(DB_FILE);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    nickname      TEXT NOT NULL UNIQUE,
    pass_hash     TEXT NOT NULL,
    recovery_hash TEXT NOT NULL,
    created_at    INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS stories (
    id         TEXT PRIMARY KEY,
    title      TEXT NOT NULL,
    kind       TEXT NOT NULL,
    age        TEXT NOT NULL,
    age_min    INTEGER NOT NULL,
    age_max    INTEGER NOT NULL,
    minutes    INTEGER NOT NULL,
    cover      TEXT,
    scene      TEXT,
    pages_json TEXT NOT NULL,
    quiz_json  TEXT,
    status     TEXT NOT NULL DEFAULT 'draft',
    source     TEXT,
    sort       INTEGER NOT NULL DEFAULT 1000,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS progress (
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    story_id         TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    page             INTEGER NOT NULL DEFAULT 0,
    read_complete    INTEGER NOT NULL DEFAULT 0,
    in_progress      INTEGER NOT NULL DEFAULT 1,
    completed        INTEGER NOT NULL DEFAULT 0,
    attempts         INTEGER NOT NULL DEFAULT 0,
    best_points      INTEGER NOT NULL DEFAULT 0,
    best_full_json   TEXT,
    best_partial_json TEXT,
    best_at          INTEGER,
    completed_at     INTEGER,
    updated_at       INTEGER NOT NULL,
    PRIMARY KEY (user_id, story_id)
  );

  CREATE TABLE IF NOT EXISTS attempts (
    id             TEXT PRIMARY KEY,
    user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    story_id       TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
    source         TEXT NOT NULL,
    questions_json TEXT NOT NULL,
    open_question  TEXT NOT NULL,
    read_complete  INTEGER NOT NULL,
    results_json   TEXT,
    oral_json      TEXT,
    result_json    TEXT,
    status         TEXT NOT NULL DEFAULT 'open',
    created_at     INTEGER NOT NULL,
    finished_at    INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_stories_status ON stories(status, sort);
  CREATE INDEX IF NOT EXISTS idx_progress_user ON progress(user_id);
  CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`);

// Бір транзакцияда орындау
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Бала атын өзі жазады: аттың бас-кіші әріпке қарамайтын кілті (бір ат екі рет алынбауы және кіргенде регистр маңызды болмауы үшін)
if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'nick_key'").get()) {
  db.exec('ALTER TABLE users ADD COLUMN nick_key TEXT');
}
{
  const key = (s) => String(s).normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('kk').replace(/ё/g, 'е');
  const upd = db.prepare('UPDATE users SET nick_key = ? WHERE id = ?');
  for (const u of db.prepare('SELECT id, nickname FROM users WHERE nick_key IS NULL').all()) upd.run(key(u.nickname), u.id);
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_nick_key ON users(nick_key)');
}

// Баланың бейнесі (ұл/қыз, киімі, бас киімі): JSON
if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'avatar'").get()) {
  db.exec('ALTER TABLE users ADD COLUMN avatar TEXT');
}

// Әкімшінің тексеру тіркелгісі: бәрі ашық, басқа балаларға көрінбейді, рейтингке кірмейді
if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'preview'").get()) {
  db.exec('ALTER TABLE users ADD COLUMN preview INTEGER NOT NULL DEFAULT 0');
}

module.exports = { db, tx, DB_FILE };

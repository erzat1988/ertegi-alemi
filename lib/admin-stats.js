'use strict';
// Әкімшіге арналған шолу: балалар, белсенділік, нәтижелер.
// Тек бүркеншік аттар мен оқу деректері: сайт балалардың жеке деректерін жинамайды.

const { db, tx } = require('./db');

const DAY = 24 * 60 * 60 * 1000;
const parse = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

// Баланың соңғы белсенділігі: оқу барысы немесе тест әрекеті
// Әкімшінің тексеру тіркелгісі статистикаға, тізімге және тазалауға кірмейді
const REAL = 'u.preview = 0';
const REAL_A = 'user_id NOT IN (SELECT id FROM users WHERE preview <> 0)';

const LAST_ACTIVE = `MAX(COALESCE((SELECT MAX(updated_at) FROM progress WHERE user_id = u.id), 0),
  COALESCE((SELECT MAX(created_at) FROM attempts WHERE user_id = u.id), 0), u.created_at)`;

function overview() {
  const t = Date.now();
  const n = (sql, ...a) => db.prepare(sql).get(...a).n;
  const users = n(`SELECT COUNT(*) n FROM users u WHERE ${REAL}`);
  const activeSince = (since) => n(`SELECT COUNT(*) n FROM users u WHERE ${REAL} AND ${LAST_ACTIVE} >= ?`, since);
  const finished = (since) => n(`SELECT COUNT(*) n FROM attempts WHERE status = 'finished' AND ${REAL_A} AND finished_at >= ?`, since);
  const avg = db.prepare(`SELECT AVG(json_extract(result_json, '$.points')) a FROM attempts WHERE status = 'finished' AND ${REAL_A}`).get().a;
  const oral = db.prepare("SELECT COUNT(*) n, SUM(CASE WHEN json_extract(oral_json, '$.method') = 'voice' THEN 1 ELSE 0 END) v FROM attempts WHERE oral_json IS NOT NULL AND " + REAL_A).get();

  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(t - i * DAY);
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    days.push({
      day: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`,
      registered: n(`SELECT COUNT(*) n FROM users u WHERE ${REAL} AND created_at >= ? AND created_at < ?`, start, start + DAY),
      finished: n(`SELECT COUNT(*) n FROM attempts WHERE status = 'finished' AND ${REAL_A} AND finished_at >= ? AND finished_at < ?`, start, start + DAY)
    });
  }

  const topStories = db.prepare(`
    SELECT s.id, s.title, COUNT(*) AS done, ROUND(AVG(p.best_points)) AS avg
    FROM progress p JOIN stories s ON s.id = p.story_id
    WHERE p.completed = 1 AND p.${REAL_A} GROUP BY s.id ORDER BY done DESC, avg DESC LIMIT 10`).all();

  const hardQuestions = db.prepare(`
    SELECT s.id, s.title, COUNT(*) AS tries,
      ROUND(AVG(json_extract(a.result_json, '$.test.score')) / 45.0 * 100) AS testPct
    FROM attempts a JOIN stories s ON s.id = a.story_id
    WHERE a.status = 'finished' AND a.${REAL_A} GROUP BY s.id HAVING tries >= 3 ORDER BY testPct ASC LIMIT 5`).all();

  return {
    users,
    newToday: n(`SELECT COUNT(*) n FROM users u WHERE ${REAL} AND created_at >= ?`, t - DAY),
    newWeek: n(`SELECT COUNT(*) n FROM users u WHERE ${REAL} AND created_at >= ?`, t - 7 * DAY),
    activeToday: activeSince(t - DAY),
    activeWeek: activeSince(t - 7 * DAY),
    finishedTotal: n(`SELECT COUNT(*) n FROM attempts WHERE status = 'finished' AND ${REAL_A}`),
    finishedWeek: finished(t - 7 * DAY),
    avgPoints: avg == null ? null : Math.round(avg),
    oralTotal: oral.n, oralVoice: oral.v || 0,
    days, topStories, hardQuestions,
    recent: recentAttempts(15)
  };
}

function recentAttempts(limit = 15) {
  return db.prepare(`
    SELECT a.id, a.user_id, u.nickname, s.title, a.finished_at, a.result_json, a.oral_json
    FROM attempts a JOIN users u ON u.id = a.user_id JOIN stories s ON s.id = a.story_id
    WHERE a.status = 'finished' AND u.preview = 0 ORDER BY a.finished_at DESC LIMIT ?`).all(limit).map(attemptRow);
}

// Тест сұрақтары: баланың таңдағаны және дұрыс жауап (тек әкімшіге)
function quizRows(qj, rj) {
  const qs = parse(qj); const rs = parse(rj) || [];
  if (!Array.isArray(qs)) return null;
  return qs.map((q, i) => {
    const r = rs[i] || {};
    return { question: q.question, options: q.options, correct: q.correct ?? r.correctIndex ?? null, chosen: r.chosen ?? null, page: q.page ?? null };
  });
}

function attemptRow(r) {
  const res = parse(r.result_json) || {};
  const oral = parse(r.oral_json);
  return {
    id: r.id, userId: r.user_id, nickname: r.nickname, title: r.title, at: r.finished_at || r.created_at,
    points: res.points ?? null, complete: Boolean(res.complete),
    test: res.test ? res.test.score : null, oral: oral && oral.graded ? (oral.relevance ?? 0) + (oral.evidence ?? 0) : null,
    reading: res.reading ? res.reading.score : null,
    answer: oral ? oral.answer : null, method: oral ? oral.method : null, feedback: oral ? oral.feedback || null : null,
    oralScores: oral && oral.graded ? { relevance: oral.relevance ?? 0, evidence: oral.evidence ?? 0 } : null,
    openQuestion: r.open_question || null,
    quiz: quizRows(r.questions_json, r.results_json)
  };
}

const SORTS = {
  recent: 'last_active DESC',
  new: 'u.created_at DESC',
  points: 'points DESC, done DESC',
  stories: 'done DESC, points DESC'
};

function users({ q = '', sort = 'recent', page = 1, size = 30 } = {}) {
  const pageSize = Math.min(Math.max(Number(size) || 30, 10), 100);
  const where = q ? `WHERE ${REAL} AND u.nickname LIKE ?` : `WHERE ${REAL}`;
  const args = q ? [`%${String(q).slice(0, 40)}%`] : [];
  const total = db.prepare(`SELECT COUNT(*) n FROM users u ${where}`).get(...args).n;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(Number(page) || 1, 1), pages);
  const rows = db.prepare(`
    SELECT u.id, u.nickname, u.created_at,
      ${LAST_ACTIVE} AS last_active,
      (SELECT COUNT(*) FROM progress p JOIN stories s ON s.id = p.story_id AND s.status = 'published' WHERE p.user_id = u.id AND p.completed = 1) AS done,
      (SELECT COALESCE(SUM(p.best_points), 0) FROM progress p JOIN stories s ON s.id = p.story_id AND s.status = 'published' WHERE p.user_id = u.id AND p.completed = 1) AS points,
      (SELECT COUNT(*) FROM progress p WHERE p.user_id = u.id AND p.in_progress = 1 AND p.completed = 0) AS reading
    FROM users u ${where} ORDER BY ${SORTS[sort] || SORTS.recent}, u.id LIMIT ${pageSize} OFFSET ${(p - 1) * pageSize}`).all(...args);
  return {
    total, page: p, pages,
    rows: rows.map((r) => ({ id: r.id, nickname: r.nickname, createdAt: r.created_at, lastActive: r.last_active, done: r.done, points: r.points, reading: r.reading }))
  };
}

function user(id) {
  const u = db.prepare('SELECT id, nickname, created_at FROM users WHERE id = ?').get(Number(id));
  if (!u) return null;
  const progress = db.prepare(`
    SELECT p.story_id, s.title, p.page, p.completed, p.in_progress, p.attempts, p.best_points, p.updated_at,
      json_array_length(s.pages_json) AS total_pages
    FROM progress p JOIN stories s ON s.id = p.story_id WHERE p.user_id = ? ORDER BY p.updated_at DESC`).all(u.id);
  const attempts = db.prepare(`
    SELECT a.id, a.user_id, u.nickname, s.title, a.finished_at, a.created_at, a.result_json, a.oral_json,
      a.questions_json, a.results_json, a.open_question
    FROM attempts a JOIN users u ON u.id = a.user_id JOIN stories s ON s.id = a.story_id
    WHERE a.user_id = ? AND a.status = 'finished' ORDER BY a.finished_at DESC LIMIT 100`).all(u.id).map(attemptRow);
  const rank = db.prepare(`
    WITH s AS (SELECT u.id, SUM(p.best_points) points, COUNT(*) done FROM users u
      JOIN progress p ON p.user_id = u.id AND p.completed = 1 JOIN stories st ON st.id = p.story_id AND st.status = 'published' WHERE ${REAL} GROUP BY u.id),
    r AS (SELECT id, RANK() OVER (ORDER BY points DESC, done DESC) rnk FROM s) SELECT rnk FROM r WHERE id = ?`).get(u.id);
  return {
    id: u.id, nickname: u.nickname, createdAt: u.created_at, rank: rank ? rank.rnk : null,
    progress: progress.map((p) => ({
      storyId: p.story_id, title: p.title, page: p.page, totalPages: p.total_pages, completed: Boolean(p.completed),
      inProgress: Boolean(p.in_progress) && !p.completed, attempts: p.attempts, bestPoints: p.best_points, updatedAt: p.updated_at
    })),
    attempts
  };
}

function deleteUser(id) {
  return db.prepare('DELETE FROM users WHERE id = ?').run(Number(id)).changes > 0;
}

// Бірнеше баланы бірден өшіру (әкімші таңдаған тізім)
function deleteUsers(ids) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500);
  if (!list.length) return 0;
  const del = db.prepare('DELETE FROM users WHERE id = ?');
  let n = 0;
  tx(() => { for (const id of list) n += del.run(id).changes; });
  return n;
}

// Тазалау: қай балалар өшетінін алдын ала көрсетеді, сосын тек сол санды растағанда өшіреді
const CLEAN_KINDS = {
  // ештеңе оқымаған (бет те ашпаған) және тіркелгеніне `days` күннен асқан
  empty: (days) => ({ sql: `NOT EXISTS (SELECT 1 FROM progress p WHERE p.user_id = u.id)
      AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.user_id = u.id) AND u.created_at < ?`, args: [Date.now() - days * DAY] }),
  // соңғы `days` күнде сайтқа кірмеген
  inactive: (days) => ({ sql: `${LAST_ACTIVE} < ?`, args: [Date.now() - days * DAY] }),
  // барлық балалар
  all: () => ({ sql: '1 = 1', args: [] })
};
function cleanDays(kind, days) {
  const d = Math.floor(Number(days));
  if (kind === 'all') return 0;
  if (kind === 'inactive') return Number.isFinite(d) ? Math.min(Math.max(d, 7), 3650) : 90;
  return Number.isFinite(d) ? Math.min(Math.max(d, 0), 3650) : 7;
}
function cleanupMatch(kind, days) {
  const f = CLEAN_KINDS[kind];
  if (!f) return null;
  const d = cleanDays(kind, days);
  const { sql, args } = f(d);
  const ids = db.prepare(`SELECT u.id FROM users u WHERE ${REAL} AND (${sql}) ORDER BY u.id`).all(...args).map((r) => r.id);
  const sample = ids.length ? db.prepare(`SELECT nickname FROM users WHERE id IN (${ids.slice(0, 15).map(() => '?').join(',')}) ORDER BY id`).all(...ids.slice(0, 15)).map((r) => r.nickname) : [];
  return { kind, days: d, ids, count: ids.length, sample };
}
function cleanupPreview(kind, days) {
  const m = cleanupMatch(kind, days);
  return m && { kind: m.kind, days: m.days, count: m.count, sample: m.sample };
}
function cleanup(kind, days, confirm, resetVillage) {
  const m = cleanupMatch(kind, days);
  if (!m) return { error: 'Тазалау түрі белгісіз.' };
  if (Number(confirm) !== m.count) return { error: `Сан өзгерді: қазір ${m.count} бала. Тізімді қайта қарап, қайта растаңыз.`, count: m.count, code: 'changed' };
  let deleted = 0;
  tx(() => {
    const del = db.prepare('DELETE FROM users WHERE id = ?');
    for (const id of m.ids) deleted += del.run(id).changes;
    if (kind === 'all' && resetVillage) db.prepare('DELETE FROM celebrations').run();
  });
  return { ok: true, deleted };
}

module.exports = { overview, users, user, deleteUser, deleteUsers, cleanupPreview, cleanup };

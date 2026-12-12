'use strict';
// Деректер қорымен жұмыс: ертегілер, оқу барысы, тест әрекеттері, рейтинг.

const { db, tx } = require('./db');
const { stories: seedStories } = require('../data/stories');
const { catalog } = require('../data/catalog');
const { readingMinutes } = require('./content');
const { loadDrafts, approvedIds } = require('./drafts');

const now = () => Date.now();
const parseAge = (age) => {
  const m = String(age).match(/(\d+)\D+(\d+)/);
  return m ? [Number(m[1]), Number(m[2])] : [7, 11];
};
const catalogById = new Map(catalog.map((c) => [c.id, c]));

// ---------------------------------------------------------------- Ертегілер
const upsertStory = db.prepare(`
  INSERT INTO stories (id, title, kind, age, age_min, age_max, minutes, cover, scene, pages_json, quiz_json, status, source, sort, created_at, updated_at)
  VALUES (@id, @title, @kind, @age, @age_min, @age_max, @minutes, @cover, @scene, @pages_json, @quiz_json, @status, @source, @sort, @t, @t)
  ON CONFLICT(id) DO UPDATE SET title=@title, kind=@kind, age=@age, age_min=@age_min, age_max=@age_max, minutes=@minutes,
    cover=@cover, scene=@scene, pages_json=@pages_json, quiz_json=@quiz_json, status=@status, source=@source, sort=@sort, updated_at=@t`);

function saveStory(s) {
  const [amin, amax] = parseAge(s.age);
  upsertStory.run({
    id: s.id, title: s.title, kind: s.kind, age: s.age, age_min: amin, age_max: amax,
    minutes: s.minutes || readingMinutes(s.pages), cover: s.cover || null, scene: s.scene || 'steppe',
    pages_json: JSON.stringify(s.pages), quiz_json: s.quiz ? JSON.stringify(s.quiz) : null,
    status: s.status || 'draft', source: s.source || 'manual', sort: s.sort ?? 1000, t: now()
  });
}

// Бастапқы үш ертегі (тексерілген, жарияланған)
function seed() {
  const exists = db.prepare('SELECT 1 FROM stories WHERE id = ?');
  const focuses = ['action', 'sequence', 'main_idea'];
  for (const s of seedStories) {
    if (exists.get(s.id)) continue;
    const c = catalogById.get(s.id);
    saveStory({
      id: s.id, title: s.title, kind: s.kind.startsWith('Халық') ? 'folk' : 'original', age: s.age, minutes: s.minutes,
      cover: s.cover, scene: c ? c.scene : 'steppe', pages: s.pages,
      quiz: { questions: s.demoQuiz.questions.map((q, i) => ({ ...q, focus: focuses[i] })), openQuestion: s.demoQuiz.openQuestion },
      status: 'published', source: 'seed', sort: c ? c.sort : 0
    });
  }
  // Бекітілген жобалар (data/drafts/approved.json): деректер қорында жоқ болса ғана, жарияланған күйде қосылады.
  const approved = approvedIds();
  if (!approved.size) return;
  for (const { draft, story } of loadDrafts()) {
    if (!story || !approved.has(draft.id) || exists.get(draft.id)) continue;
    const c = catalogById.get(draft.id);
    if (!c) continue;
    saveStory({ id: draft.id, title: story.title, kind: c.kind, age: c.age, scene: c.scene, pages: story.pages, quiz: story.quiz, status: 'published', source: 'claude', sort: c.sort });
  }
}

const KIND_LABEL = { folk: 'Халық ертегісінің қысқа нұсқасы', original: 'Төл ертегі' };

function rowToStory(r, { withText = false, withQuiz = false } = {}) {
  const pages = JSON.parse(r.pages_json);
  const out = {
    id: r.id, title: r.title, kind: KIND_LABEL[r.kind] || r.kind, kindCode: r.kind, age: r.age, minutes: r.minutes,
    cover: r.cover || `/covers/${encodeURIComponent(r.id)}.svg`, scene: r.scene, pageCount: pages.length, status: r.status
  };
  if (withText) out.pages = pages;
  if (withQuiz) out.quiz = r.quiz_json ? JSON.parse(r.quiz_json) : null;
  return out;
}

function getStory(id, { includeDrafts = false } = {}) {
  const r = db.prepare('SELECT * FROM stories WHERE id = ?').get(String(id));
  if (!r || (!includeDrafts && r.status !== 'published')) return null;
  return { ...rowToStory(r, { withText: true, withQuiz: true }), row: r };
}

function listStories({ q = '', age = '', kind = '', page = 1, size = 12 } = {}) {
  const where = ["status = 'published'"];
  const params = {};
  if (q) { where.push('title LIKE @q'); params.q = `%${String(q).slice(0, 60)}%`; }
  const a = Number(age);
  if (a >= 6 && a <= 12) { where.push('age_min <= @a AND age_max >= @a'); params.a = a; }
  if (kind === 'folk' || kind === 'original') { where.push('kind = @kind'); params.kind = kind; }
  const w = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) n FROM stories WHERE ${w}`).get(params).n;
  const pageSize = Math.min(Math.max(Number(size) || 12, 1), 100);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(Number(page) || 1, 1), pages);
  const rows = db.prepare(`SELECT * FROM stories WHERE ${w} ORDER BY sort, title LIMIT ${pageSize} OFFSET ${(p - 1) * pageSize}`).all(params);
  return { items: rows.map((r) => rowToStory(r)), total, page: p, pages, pageSize };
}

function storyTitles(ids) {
  if (!ids.length) return {};
  const rows = db.prepare(`SELECT id, title, cover, pages_json, age, minutes FROM stories WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  return Object.fromEntries(rows.map((r) => [r.id, { title: r.title, cover: r.cover || `/covers/${encodeURIComponent(r.id)}.svg`, pageCount: JSON.parse(r.pages_json).length, age: r.age, minutes: r.minutes }]));
}

function adminCatalog() {
  const rows = db.prepare('SELECT id, title, status, source, age, kind, scene, sort, updated_at, quiz_json IS NOT NULL AS has_quiz FROM stories').all();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const items = catalog.map((c) => {
    const r = byId.get(c.id);
    byId.delete(c.id);
    return { id: c.id, title: r ? r.title : c.title, plannedTitle: c.title, kind: c.kind, age: c.age, scene: c.scene, premise: c.premise, sort: c.sort, status: r ? r.status : 'missing', source: r ? r.source : null, hasQuiz: r ? Boolean(r.has_quiz) : false };
  });
  for (const r of byId.values()) items.push({ id: r.id, title: r.title, kind: r.kind, age: r.age, scene: r.scene, sort: r.sort, status: r.status, source: r.source, hasQuiz: Boolean(r.has_quiz) });
  return items;
}

// ---------------------------------------------------------------- Оқу барысы
const getProg = db.prepare('SELECT * FROM progress WHERE user_id = ? AND story_id = ?');
const insProg = db.prepare('INSERT OR IGNORE INTO progress (user_id, story_id, updated_at) VALUES (?, ?, ?)');

function progressFor(userId, storyId) {
  insProg.run(userId, storyId, now());
  return getProg.get(userId, storyId);
}

function progressJson(r) {
  return {
    page: r.page, readComplete: Boolean(r.read_complete), inProgress: Boolean(r.in_progress), completed: Boolean(r.completed),
    attempts: r.attempts, bestPoints: r.best_points,
    bestFull: r.best_full_json ? JSON.parse(r.best_full_json) : null,
    bestPartial: r.best_partial_json ? JSON.parse(r.best_partial_json) : null,
    completedAt: r.completed_at, updatedAt: r.updated_at
  };
}

function allProgress(userId) {
  const rows = db.prepare('SELECT * FROM progress WHERE user_id = ? ORDER BY updated_at DESC').all(userId);
  const info = storyTitles(rows.map((r) => r.story_id));
  return rows.filter((r) => info[r.story_id]).map((r) => ({ storyId: r.story_id, ...info[r.story_id], ...progressJson(r) }));
}

function updateReading(userId, story, { page, readComplete, restart }) {
  const p = progressFor(userId, story.id);
  const last = story.pages.length - 1;
  let newPage = Number.isInteger(page) ? Math.min(Math.max(page, 0), last) : p.page;
  let rc = p.read_complete;
  let inProg = p.in_progress;
  if (restart) { newPage = 0; rc = 0; inProg = 1; }
  // «Оқып болдым» тек соңғы бетте ғана есептеледі
  if (readComplete === true && newPage === last) { rc = 1; }
  if (!rc && !restart) inProg = 1;
  db.prepare('UPDATE progress SET page = ?, read_complete = ?, in_progress = ?, updated_at = ? WHERE user_id = ? AND story_id = ?')
    .run(newPage, rc, inProg, now(), userId, story.id);
  return progressJson(getProg.get(userId, story.id));
}

// ---------------------------------------------------------------- Тест әрекеттері
function createAttempt({ id, userId, storyId, source, quiz, readComplete }) {
  db.prepare(`INSERT INTO attempts (id, user_id, story_id, source, questions_json, open_question, read_complete, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, userId, storyId, source, JSON.stringify(quiz.questions), quiz.openQuestion, readComplete ? 1 : 0, now());
}

function getAttempt(id, userId) {
  const r = db.prepare('SELECT * FROM attempts WHERE id = ? AND user_id = ?').get(String(id), userId);
  if (!r) return null;
  return {
    id: r.id, storyId: r.story_id, source: r.source, status: r.status,
    questions: JSON.parse(r.questions_json), openQuestion: r.open_question, readComplete: Boolean(r.read_complete),
    results: r.results_json ? JSON.parse(r.results_json) : null,
    oral: r.oral_json ? JSON.parse(r.oral_json) : null,
    result: r.result_json ? JSON.parse(r.result_json) : null
  };
}

function saveAttemptField(id, field, value) {
  const allowed = { results: 'results_json', oral: 'oral_json' };
  db.prepare(`UPDATE attempts SET ${allowed[field]} = ? WHERE id = ?`).run(JSON.stringify(value), id);
}

// Нәтижені бекіту: бір әрекет бір рет қана есептеледі. Әр ертегіден ең жақсы нәтиже сақталады.
function finalizeAttempt(userId, attempt, result) {
  return tx(() => {
    const fresh = db.prepare('SELECT status, result_json FROM attempts WHERE id = ?').get(attempt.id);
    if (fresh.status === 'finished') return { result: JSON.parse(fresh.result_json), firstTime: false, improved: false };
    const p = progressFor(userId, attempt.storyId);
    const firstTime = !p.completed;
    let bestFull = p.best_full_json ? JSON.parse(p.best_full_json) : null;
    let bestPartial = p.best_partial_json ? JSON.parse(p.best_partial_json) : null;
    const t = now();
    if (result.complete && (!bestFull || result.total > bestFull.total)) {
      bestFull = { total: result.total, test: result.test.score, oral: result.oral.score, reading: result.reading.score, at: t };
    }
    if (!result.complete && (!bestPartial || result.available.score > bestPartial.score)) {
      bestPartial = { score: result.available.score, max: result.available.max, test: result.test.score, reading: result.reading.score, at: t };
    }
    const improved = result.points > p.best_points || firstTime;
    db.prepare(`UPDATE progress SET completed = 1, in_progress = 0, read_complete = 0, page = 0, attempts = attempts + 1,
        best_points = MAX(best_points, ?), best_full_json = ?, best_partial_json = ?,
        best_at = CASE WHEN ? > best_points OR best_at IS NULL THEN ? ELSE best_at END,
        completed_at = COALESCE(completed_at, ?), updated_at = ?
      WHERE user_id = ? AND story_id = ?`)
      .run(result.points, bestFull ? JSON.stringify(bestFull) : null, bestPartial ? JSON.stringify(bestPartial) : null,
        result.points, t, t, t, userId, attempt.storyId);
    db.prepare("UPDATE attempts SET status = 'finished', result_json = ?, finished_at = ? WHERE id = ?").run(JSON.stringify(result), t, attempt.id);
    return { result, firstTime, improved };
  });
}

// ---------------------------------------------------------------- Рейтинг
// Әр баланың әр ертегіден тек ең жоғары ұпайы ғана қосылады.
const RANK_CTE = `
  WITH s AS (
    SELECT u.id, u.nickname, SUM(p.best_points) AS points, COUNT(*) AS done, MAX(p.best_at) AS last_at
    FROM users u
    JOIN progress p ON p.user_id = u.id AND p.completed = 1
    JOIN stories st ON st.id = p.story_id AND st.status = 'published'
    WHERE u.preview = 0
    GROUP BY u.id
  ),
  r AS (SELECT s.*, RANK() OVER (ORDER BY points DESC, done DESC) AS rnk FROM s)`;

function leaderboard({ page = 1, size = 20, userId = null } = {}) {
  const pageSize = Math.min(Math.max(Number(size) || 20, 5), 50);
  const total = db.prepare(`${RANK_CTE} SELECT COUNT(*) n FROM r`).get().n;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(Number(page) || 1, 1), pages);
  const rows = db.prepare(`${RANK_CTE} SELECT id, nickname, points, done, rnk FROM r ORDER BY rnk, last_at, id LIMIT ${pageSize} OFFSET ${(p - 1) * pageSize}`).all();
  const me = userId ? db.prepare(`${RANK_CTE} SELECT nickname, points, done, rnk FROM r WHERE id = ?`).get(userId) : null;
  return {
    total, page: p, pages, pageSize,
    rows: rows.map((r) => ({ rank: r.rnk, nickname: r.nickname, points: r.points, stories: r.done, me: r.id === userId })),
    me: me ? { rank: me.rnk, nickname: me.nickname, points: me.points, stories: me.done } : null
  };
}

module.exports = {
  seed, saveStory, getStory, listStories, adminCatalog, rowToStory, catalogById,
  progressFor, allProgress, updateReading, progressJson,
  createAttempt, getAttempt, saveAttemptField, finalizeAttempt, leaderboard
};

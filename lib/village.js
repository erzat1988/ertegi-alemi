'use strict';
// «Ертегі ауылы»: ою (ойын ақшасы), киіз үй, ауылдың апталық мақсаты, той, қонаққа шақыру.
// Ою тек серверде есептеледі: бала оны өзі қоса алмайды.

const { db, tx } = require('./db');

db.exec(`
  -- Ою кітабы: әр жазба бір рет қана (user_id, kind, ref бірегей)
  CREATE TABLE IF NOT EXISTS ornaments (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL,
    ref        TEXT NOT NULL,
    amount     INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, kind, ref)
  );
  CREATE INDEX IF NOT EXISTS idx_orn_kind_time ON ornaments(kind, created_at);

  CREATE TABLE IF NOT EXISTS homes (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    level      INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invites (
    id         INTEGER PRIMARY KEY,
    from_user  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status     TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    answered_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_inv_to ON invites(to_user, status);
  CREATE INDEX IF NOT EXISTS idx_inv_from ON invites(from_user, created_at);

  CREATE TABLE IF NOT EXISTS visits (
    id         INTEGER PRIMARY KEY,
    host_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    guest_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_visits_host ON visits(host_id, created_at);

  CREATE TABLE IF NOT EXISTS reactions (
    id         INTEGER PRIMARY KEY,
    from_user  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    phrase     INTEGER NOT NULL,
    seen       INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_react_to ON reactions(to_user, seen, created_at);
  CREATE INDEX IF NOT EXISTS idx_react_from ON reactions(from_user, created_at);

  CREATE TABLE IF NOT EXISTS blocks (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, blocked_id)
  );

  CREATE TABLE IF NOT EXISTS celebrations (
    week_start INTEGER PRIMARY KEY,
    goal       INTEGER NOT NULL,
    pages      INTEGER NOT NULL,
    reached_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const DAY = 24 * 60 * 60 * 1000;
const now = () => Date.now();

// Ою беру ережесі
const AWARD = { page: 1, correct: 3, oral: 5, done: 5 };
const ORAL_GOOD = 24; // 40 ұпайдан кемінде 24 — «жақсы ауызша жауап»

// Киіз үйдің бөліктері: реті мен бағасы
const PARTS = [
  { id: 'kerege', name: 'кереге', cost: 10 }, { id: 'uyq', name: 'уық', cost: 15 },
  { id: 'shanyraq', name: 'шаңырақ', cost: 20 }, { id: 'tuyrlyq', name: 'туырлық', cost: 60 },
  { id: 'esik', name: 'есік', cost: 30 }, { id: 'baskur', name: 'баскұр', cost: 35 },
  { id: 'tekemet', name: 'текемет', cost: 40 }, { id: 'sandyq', name: 'сандық', cost: 45 },
  { id: 'dombyra', name: 'домбыра', cost: 50 }, { id: 'tutin', name: 'түтін', cost: 25 }
];

// Дайын сөздер: балалар тек осыларды жібере алады (еркін чат жоқ)
const PHRASES = ['Жарайсың!', 'Үйің әдемі!', 'Бірге оқиық!', 'Рахмет, дәмді екен!', 'Кітаптарың көп екен!', 'Қонаққа кел!'];

const LIMITS = { invitesPerDay: 5, reactionsPerDay: 30, maxPendingTo: 10 };

// ---------------------------------------------------------------- Баптаулар
function getSetting(key, def) {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return r ? r.value : def;
}
function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}
function weeklyGoal() {
  const v = Number(getSetting('weekly_goal', process.env.AUL_WEEKLY_GOAL || 300));
  return Number.isInteger(v) && v >= 10 ? v : 300;
}
function setWeeklyGoal(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 10 || n > 1000000) return false;
  setSetting('weekly_goal', n);
  return true;
}

// Апта дүйсенбі 00:00-де басталады (Қазақстан уақыты, UTC+5)
const TZ = 5 * 60 * 60 * 1000;
function weekStart(t = now()) {
  const local = new Date(t + TZ);
  const day = (local.getUTCDay() + 6) % 7; // дүйсенбі = 0
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - day) - TZ;
}

// ---------------------------------------------------------------- Ою
const insOrn = db.prepare('INSERT OR IGNORE INTO ornaments (user_id, kind, ref, amount, created_at) VALUES (?, ?, ?, ?, ?)');
function award(userId, kind, ref, amount, t = now()) {
  return insOrn.run(userId, kind, String(ref), amount, t).changes ? amount : 0;
}
function balance(userId) {
  return db.prepare('SELECT COALESCE(SUM(amount), 0) n FROM ornaments WHERE user_id = ?').get(userId).n;
}
function earnedTotal(userId) {
  return db.prepare("SELECT COALESCE(SUM(amount), 0) n FROM ornaments WHERE user_id = ? AND amount > 0").get(userId).n;
}

// Оқылған беттер: бетті ашып, келесіге өткенде (немесе соңғы бетте «Оқып болдым» басқанда) бір рет ою беріледі
function awardPages(userId, storyId, pageIndex, pageCount, readComplete) {
  let got = 0;
  const upto = readComplete ? pageCount : Math.min(pageIndex, pageCount);
  for (let i = 0; i < upto; i++) got += award(userId, 'page', `${storyId}:${i}`, AWARD.page);
  if (got) checkCelebration();
  return got;
}

// Тест біткенде: дұрыс жауаптар, жақсы ауызша жауап, ертегіні аяқтау. Әрқайсысы бір ертегіге бір рет.
function awardResult(userId, storyId, result) {
  let got = 0;
  (result.questions || []).forEach((q, i) => { if (q.correct) got += award(userId, 'correct', `${storyId}:${i}`, AWARD.correct); });
  if (result.oral && result.oral.status === 'graded' && result.oral.score >= ORAL_GOOD) got += award(userId, 'oral', storyId, AWARD.oral);
  if (result.reading && result.reading.score > 0) got += award(userId, 'done', storyId, AWARD.done);
  return got;
}

// Бұрын оқыған балаларға ою бір рет есептеледі (ауыл қосылғанға дейінгі нәтижелер)
function backfill() {
  if (getSetting('village_backfill') === '1') return;
  tx(() => {
    const done = db.prepare(`SELECT p.user_id, p.story_id, p.completed_at, json_array_length(s.pages_json) n
      FROM progress p JOIN stories s ON s.id = p.story_id WHERE p.completed = 1`).all();
    for (const r of done) {
      const t = r.completed_at || now();
      for (let i = 0; i < r.n; i++) award(r.user_id, 'page', `${r.story_id}:${i}`, AWARD.page, t - 7 * DAY * 52);
      award(r.user_id, 'done', r.story_id, AWARD.done, t);
    }
    const atts = db.prepare("SELECT user_id, story_id, result_json, finished_at FROM attempts WHERE status = 'finished'").all();
    for (const a of atts) {
      let res; try { res = JSON.parse(a.result_json); } catch { continue; }
      (res.questions || []).forEach((q, i) => { if (q.correct) award(a.user_id, 'correct', `${a.story_id}:${i}`, AWARD.correct, a.finished_at); });
      if (res.oral && res.oral.status === 'graded' && res.oral.score >= ORAL_GOOD) award(a.user_id, 'oral', a.story_id, AWARD.oral, a.finished_at);
    }
    setSetting('village_backfill', '1');
  });
}
// Ескерту: бұрынғы беттерге берілген ою өткен жылдың уақытымен жазылады, сондықтан ағымдағы аптаның мақсатына кірмейді.

// ---------------------------------------------------------------- Үй
function homeLevel(userId) {
  const r = db.prepare('SELECT level FROM homes WHERE user_id = ?').get(userId);
  return r ? r.level : 0;
}
function buyNext(userId) {
  return tx(() => {
    const level = homeLevel(userId);
    if (level >= PARTS.length) return { error: 'Киіз үйің толық дайын!', code: 'done' };
    const part = PARTS[level];
    const bal = balance(userId);
    if (bal < part.cost) return { error: `Тағы ${part.cost - bal} ою керек. Ертегі оқы!`, code: 'not_enough', need: part.cost - bal };
    db.prepare('INSERT INTO ornaments (user_id, kind, ref, amount, created_at) VALUES (?, ?, ?, ?, ?)').run(userId, 'buy', `part:${level}`, -part.cost, now());
    db.prepare('INSERT INTO homes (user_id, level, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET level = excluded.level, updated_at = excluded.updated_at')
      .run(userId, level + 1, now());
    return { ok: true, part: part.name, level: level + 1, balance: bal - part.cost };
  });
}

// Әр баланың үйіне тұрақты түстер (ID бойынша)
const FELTS = ['#F2E6CF', '#FFFFFF', '#EFE2C8', '#F6EBD8', '#EDE0C4'];
const DOORS = ['#C4473A', '#2F6DB0', '#4F8A5B', '#8E2E25', '#E9A93B', '#6B4E9B'];
const colorsFor = (id) => ({ felt: FELTS[id % FELTS.length], door: DOORS[(id * 7) % DOORS.length] });

// Баланың ертегі саны мен ұпайы (рейтингпен бірдей есеп)
const statsStmt = db.prepare(`SELECT COUNT(*) AS stories, COALESCE(SUM(p.best_points), 0) AS points
  FROM progress p JOIN stories s ON s.id = p.story_id AND s.status = 'published' WHERE p.user_id = ? AND p.completed = 1`);

function homeCard(u, meId) {
  const st = statsStmt.get(u.id);
  return { id: u.id, nickname: u.nickname, level: u.level ?? homeLevel(u.id), stories: st.stories, points: st.points, me: u.id === meId, ...colorsFor(u.id) };
}

function blockedIds(userId) {
  // Екі жақты: мен бұғаттағандар да, мені бұғаттағандар да ауылымда көрінбейді
  return new Set(db.prepare('SELECT blocked_id id FROM blocks WHERE user_id = ? UNION SELECT user_id id FROM blocks WHERE blocked_id = ?').all(userId, userId).map((r) => r.id));
}

// Ауылда кім тұрады: мен, достарым (шақыру мен қонақ арқылы), сосын белсенді балалар. Барлығы 20 үйге дейін.
function neighbours(userId, limit = 19) {
  const blocked = blockedIds(userId);
  const ids = [];
  const add = (id) => { if (id !== userId && !blocked.has(id) && !ids.includes(id) && ids.length < limit) ids.push(id); };
  db.prepare(`SELECT CASE WHEN from_user = ? THEN to_user ELSE from_user END id, MAX(created_at) t FROM invites
    WHERE from_user = ? OR to_user = ? GROUP BY id ORDER BY t DESC LIMIT 10`).all(userId, userId, userId).forEach((r) => add(r.id));
  db.prepare(`SELECT u.id FROM users u LEFT JOIN homes h ON h.user_id = u.id
    WHERE u.id != ? ORDER BY COALESCE(h.level, 0) > 0 DESC,
      (SELECT MAX(updated_at) FROM progress WHERE user_id = u.id) DESC, u.id DESC LIMIT 60`).all(userId).forEach((r) => add(r.id));
  if (!ids.length) return [];
  return db.prepare(`SELECT u.id, u.nickname, COALESCE(h.level, 0) level FROM users u LEFT JOIN homes h ON h.user_id = u.id
    WHERE u.id IN (${ids.map(() => '?').join(',')})`).all(...ids);
}

// ---------------------------------------------------------------- Апталық мақсат және той
function weekPages(start = weekStart()) {
  return db.prepare("SELECT COUNT(*) n FROM ornaments WHERE kind = 'page' AND created_at >= ? AND created_at < ?").get(start, start + 7 * DAY).n;
}
function checkCelebration() {
  const ws = weekStart();
  if (db.prepare('SELECT 1 FROM celebrations WHERE week_start = ?').get(ws)) return;
  const goal = weeklyGoal(), pages = weekPages(ws);
  if (pages >= goal) db.prepare('INSERT OR IGNORE INTO celebrations (week_start, goal, pages, reached_at) VALUES (?, ?, ?, ?)').run(ws, goal, pages, now());
}
function goalInfo() {
  const ws = weekStart(), goal = weeklyGoal();
  const c = db.prepare('SELECT reached_at FROM celebrations WHERE week_start = ?').get(ws);
  return { weekStart: ws, goal, pages: weekPages(ws), reached: Boolean(c), reachedAt: c ? c.reached_at : null };
}
// Соңғы той (7 күн ішінде): кім қанша бет оқып үлес қосты
function lastCelebration(userId) {
  const c = db.prepare('SELECT * FROM celebrations WHERE reached_at >= ? ORDER BY week_start DESC LIMIT 1').get(now() - 7 * DAY);
  if (!c) return null;
  const end = c.week_start + 7 * DAY;
  const rows = db.prepare(`SELECT o.user_id id, u.nickname, COUNT(*) pages FROM ornaments o JOIN users u ON u.id = o.user_id
    WHERE o.kind = 'page' AND o.created_at >= ? AND o.created_at < ? GROUP BY o.user_id ORDER BY pages DESC LIMIT 20`).all(c.week_start, end);
  const mine = db.prepare("SELECT COUNT(*) n FROM ornaments WHERE user_id = ? AND kind = 'page' AND created_at >= ? AND created_at < ?").get(userId, c.week_start, end).n;
  return { weekStart: c.week_start, reachedAt: c.reached_at, goal: c.goal, pages: weekPages(c.week_start), myPages: mine,
    top: rows.map((r) => ({ nickname: r.nickname, pages: r.pages, me: r.id === userId })) };
}

// ---------------------------------------------------------------- Ауылдың толық күйі
function village(userId) {
  const me = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(userId);
  const level = homeLevel(userId);
  const homes = [homeCard({ ...me, level }, userId), ...neighbours(userId).map((u) => homeCard(u, userId))];
  const bal = balance(userId);
  const next = PARTS[level] || null;
  const blocked = blockedIds(userId);
  const invites = db.prepare(`SELECT i.id, u.id fromId, u.nickname, i.created_at FROM invites i JOIN users u ON u.id = i.from_user
    WHERE i.to_user = ? AND i.status = 'pending' AND i.created_at >= ? ORDER BY i.created_at DESC LIMIT 5`).all(userId, now() - 3 * DAY)
    .filter((r) => !blocked.has(r.fromId));
  const notes = db.prepare(`SELECT r.id, u.id fromId, u.nickname, r.phrase, r.created_at FROM reactions r JOIN users u ON u.id = r.from_user
    WHERE r.to_user = ? AND r.seen = 0 ORDER BY r.created_at DESC LIMIT 10`).all(userId).filter((r) => !blocked.has(r.fromId));
  return {
    me: { id: userId, nickname: me.nickname, level, balance: bal, earned: earnedTotal(userId), next: next && { name: next.name, cost: next.cost } },
    parts: PARTS.map((p) => ({ name: p.name, cost: p.cost })),
    homes,
    goal: goalInfo(),
    celebration: lastCelebration(userId),
    invites: invites.map((r) => ({ id: r.id, from: r.nickname, fromId: r.fromId, at: r.created_at })),
    notes: notes.map((r) => ({ id: r.id, from: r.nickname, text: PHRASES[r.phrase] || '', at: r.created_at })),
    phrases: PHRASES,
    award: AWARD
  };
}
function markNotesSeen(userId) {
  db.prepare('UPDATE reactions SET seen = 1 WHERE to_user = ? AND seen = 0').run(userId);
}

// Бір үйдің іші: кітап сөресі (оқыған ертегілер) және соңғы тәуліктегі қонақтар
function home(hostId, viewerId) {
  if (blockedIds(viewerId).has(Number(hostId))) return null;
  const u = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(Number(hostId));
  if (!u) return null;
  const card = homeCard(u, viewerId);
  const books = db.prepare(`SELECT s.title, p.best_points points FROM progress p JOIN stories s ON s.id = p.story_id AND s.status = 'published'
    WHERE p.user_id = ? AND p.completed = 1 ORDER BY p.completed_at`).all(u.id);
  const guests = db.prepare(`SELECT DISTINCT u.nickname FROM visits v JOIN users u ON u.id = v.guest_id
    WHERE v.host_id = ? AND v.created_at >= ? ORDER BY v.created_at DESC LIMIT 6`).all(u.id, now() - DAY).map((r) => r.nickname);
  return { ...card, books, guests };
}

const countSince = (sql, ...a) => db.prepare(sql).get(...a).n;

function invite(fromId, toIds) {
  const ids = [...new Set((Array.isArray(toIds) ? toIds : []).map(Number))].filter((n) => Number.isInteger(n) && n !== fromId).slice(0, 3);
  if (!ids.length) return { error: 'Кемінде бір досыңды таңда.' };
  if (homeLevel(fromId) < 4) return { error: 'Қонақ шақыру үшін үйіңнің туырлығы болуы керек.' };
  const sent = countSince('SELECT COUNT(*) n FROM invites WHERE from_user = ? AND created_at >= ?', fromId, now() - DAY);
  if (sent + ids.length > LIMITS.invitesPerDay) return { error: 'Бүгінге шақыру жетті. Ертең тағы шақыр!' };
  const out = [];
  tx(() => {
    for (const to of ids) {
      const u = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(to);
      if (!u || blockedIds(fromId).has(to)) continue;
      if (countSince("SELECT COUNT(*) n FROM invites WHERE to_user = ? AND status = 'pending'", to) >= LIMITS.maxPendingTo) continue;
      db.prepare("UPDATE invites SET status = 'replaced' WHERE from_user = ? AND to_user = ? AND status = 'pending'").run(fromId, to);
      db.prepare('INSERT INTO invites (from_user, to_user, created_at) VALUES (?, ?, ?)').run(fromId, to, now());
      out.push(u.nickname);
    }
  });
  return out.length ? { ok: true, sent: out } : { error: 'Шақыру жіберілмеді.' };
}

function answerInvite(userId, inviteId, accept) {
  const inv = db.prepare("SELECT * FROM invites WHERE id = ? AND to_user = ? AND status = 'pending'").get(Number(inviteId), userId);
  if (!inv) return { error: 'Шақыру табылмады.' };
  db.prepare('UPDATE invites SET status = ?, answered_at = ? WHERE id = ?').run(accept ? 'accepted' : 'declined', now(), inv.id);
  if (accept) db.prepare('INSERT INTO visits (host_id, guest_id, created_at) VALUES (?, ?, ?)').run(inv.from_user, userId, now());
  return { ok: true, hostId: inv.from_user };
}

function visit(guestId, hostId) {
  hostId = Number(hostId);
  if (hostId === guestId || blockedIds(guestId).has(hostId)) return;
  const recent = db.prepare('SELECT 1 FROM visits WHERE host_id = ? AND guest_id = ? AND created_at >= ?').get(hostId, guestId, now() - DAY);
  if (!recent && db.prepare('SELECT 1 FROM users WHERE id = ?').get(hostId)) db.prepare('INSERT INTO visits (host_id, guest_id, created_at) VALUES (?, ?, ?)').run(hostId, guestId, now());
}

function react(fromId, toId, phrase) {
  toId = Number(toId); phrase = Number(phrase);
  if (!Number.isInteger(phrase) || phrase < 0 || phrase >= PHRASES.length) return { error: 'Сөз қате.' };
  if (toId === fromId) return { error: 'Өзіңе жіберуге болмайды.' };
  if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(toId)) return { error: 'Табылмады.' };
  if (blockedIds(fromId).has(toId)) return { error: 'Жіберу мүмкін емес.' };
  if (countSince('SELECT COUNT(*) n FROM reactions WHERE from_user = ? AND created_at >= ?', fromId, now() - DAY) >= LIMITS.reactionsPerDay) return { error: 'Бүгінге жетті. Ертең тағы жаз!' };
  // Бір балаға бір минутта бір сөз ғана
  if (db.prepare('SELECT 1 FROM reactions WHERE from_user = ? AND to_user = ? AND created_at >= ?').get(fromId, toId, now() - 60000)) return { error: 'Сәл күте тұр.' };
  db.prepare('INSERT INTO reactions (from_user, to_user, phrase, created_at) VALUES (?, ?, ?, ?)').run(fromId, toId, phrase, now());
  return { ok: true, text: PHRASES[phrase] };
}

function block(userId, otherId) {
  otherId = Number(otherId);
  if (otherId === userId || !db.prepare('SELECT 1 FROM users WHERE id = ?').get(otherId)) return { error: 'Табылмады.' };
  db.prepare('INSERT OR IGNORE INTO blocks (user_id, blocked_id, created_at) VALUES (?, ?, ?)').run(userId, otherId, now());
  db.prepare("UPDATE invites SET status = 'declined' WHERE from_user = ? AND to_user = ? AND status = 'pending'").run(otherId, userId);
  return { ok: true };
}

// ---------------------------------------------------------------- Әкімшіге
function adminStats() {
  const levels = db.prepare('SELECT level, COUNT(*) n FROM homes GROUP BY level ORDER BY level').all();
  const t = now();
  return {
    goal: goalInfo(),
    earned: db.prepare('SELECT COALESCE(SUM(amount), 0) n FROM ornaments WHERE amount > 0').get().n,
    spent: -db.prepare('SELECT COALESCE(SUM(amount), 0) n FROM ornaments WHERE amount < 0').get().n,
    homes: db.prepare('SELECT COUNT(*) n FROM homes WHERE level > 0').get().n,
    fullHomes: db.prepare('SELECT COUNT(*) n FROM homes WHERE level >= ?').get(PARTS.length).n,
    levels,
    invitesWeek: countSince('SELECT COUNT(*) n FROM invites WHERE created_at >= ?', t - 7 * DAY),
    visitsWeek: countSince('SELECT COUNT(*) n FROM visits WHERE created_at >= ?', t - 7 * DAY),
    reactionsWeek: countSince('SELECT COUNT(*) n FROM reactions WHERE created_at >= ?', t - 7 * DAY),
    blocks: countSince('SELECT COUNT(*) n FROM blocks'),
    celebrations: db.prepare('SELECT week_start, goal, pages, reached_at FROM celebrations ORDER BY week_start DESC LIMIT 8').all()
      .map((c) => ({ weekStart: c.week_start, goal: c.goal, pages: c.pages, reachedAt: c.reached_at }))
  };
}
function userVillage(userId) {
  return {
    level: homeLevel(userId), balance: balance(userId), earned: earnedTotal(userId),
    invitesSent: countSince('SELECT COUNT(*) n FROM invites WHERE from_user = ?', userId),
    blockedBy: countSince('SELECT COUNT(*) n FROM blocks WHERE blocked_id = ?', userId)
  };
}

module.exports = {
  AWARD, PARTS, PHRASES, weekStart, weeklyGoal, setWeeklyGoal,
  awardPages, awardResult, backfill, balance, buyNext, village, home, markNotesSeen,
  invite, answerInvite, visit, react, block, adminStats, userVillage, goalInfo
};

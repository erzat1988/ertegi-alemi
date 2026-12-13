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

  CREATE TABLE IF NOT EXISTS plays (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game       TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS plays_user ON plays(user_id, created_at);

  -- Досымен ойын: біреуі шақырады да ойнайды, досы кейін сол ойынды ойнап, ұпайларын салыстырады
  CREATE TABLE IF NOT EXISTS duels (
    id          INTEGER PRIMARY KEY,
    from_user   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game        TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'new',
    from_score  INTEGER,
    to_score    INTEGER,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    seen_from   INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_duels_to ON duels(to_user, status);
  CREATE INDEX IF NOT EXISTS idx_duels_from ON duels(from_user, created_at);

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Жаңа бағандар (бұрынғы деректер қорына да қосылады)
const hasCol = (t, c) => db.prepare(`PRAGMA table_info(${t})`).all().some((r) => r.name === c);
if (!hasCol('homes', 'parts')) db.exec("ALTER TABLE homes ADD COLUMN parts TEXT NOT NULL DEFAULT '[]'");
if (!hasCol('reactions', 'story_id')) db.exec('ALTER TABLE reactions ADD COLUMN story_id TEXT');

const DAY = 24 * 60 * 60 * 1000;
const now = () => Date.now();

// Ою = ұпай. Бір ертегіден ең көбі 100 ою (тест 45, ауызша жауап 20+20, оқып аяқтау 15).
// Ертегіні қайта оқығанда тек ең жақсы нәтиженің айырмасы қосылады.
// Беттер ою бермейді, бірақ апталық мақсат үшін есепке алынады (amount = 0).
const AWARD = { page: 0, story: 'best' };

// Киіз үйдің бөліктері. Алдымен негізгі бөліктер ретімен, сосын әшекейлер бала қалаған ретпен, ең соңында түтін.
// Әр бөлік бір ұлттық ойынды ашады.
const PARTS = [
  { id: 'kerege', name: 'Кереге', cost: 50, game: 'bestas' },
  { id: 'uyq', name: 'Уық', cost: 70, game: 'saqina' },
  { id: 'shanyraq', name: 'Шаңырақ', cost: 90, game: 'togyz' },
  { id: 'tuyrlyq', name: 'Туырлық', cost: 150, game: 'altybaqan' },
  { id: 'esik', name: 'Есік', cost: 110, game: 'arqan' },
  { id: 'baskur', name: 'Баскұр', cost: 120, game: 'zhamby', decor: true },
  { id: 'tekemet', name: 'Текемет', cost: 140, game: 'baige', decor: true },
  { id: 'sandyq', name: 'Сандық', cost: 160, game: 'tenge', decor: true },
  { id: 'dombyra', name: 'Домбыра', cost: 180, game: 'aitys', decor: true },
  { id: 'tutin', name: 'Түтін', cost: 250, game: 'kokpar' }
];
const PART_IDS = PARTS.map((p) => p.id);
const GAMES = [
  { id: 'asyq', name: 'Асық ату', about: 'Белгі жасыл тұсқа келгенде сақамен ат, асықты кенеден шығар.', playable: true },
  { id: 'bestas', name: 'Бес тас', about: 'Тасты жоғары лақтыр да, ол құлағанша жердегі тастарды жина.', playable: true },
  { id: 'saqina', name: 'Сақина салу', about: 'Сақина кімнің алақанында екенін бақылап, тауып ал.', playable: true },
  { id: 'togyz', name: 'Тоғызқұмалақ', about: 'Қарлығашпен кезектесіп құмалақ жүр, қазанға көбірек жина.', playable: true },
  { id: 'altybaqan', name: 'Алтыбақан', about: 'Алтыбақанда тербеліп, жұмбақ шеш.', playable: true },
  { id: 'arqan', name: 'Арқан тартыс', about: 'Батырманы жылдам басып, арқанды өз жағыңа тарт.', playable: true },
  { id: 'zhamby', name: 'Жамбы ату', about: 'Нысана қозғалып тұр: дәл ортасына тигіз.', playable: true },
  { id: 'baige', name: 'Бәйге', about: 'Аттың жылдамдығын осы аптада оқыған бетің шешеді.', playable: true },
  { id: 'tenge', name: 'Теңге алу', about: 'Шауып келе жатып, теңге астыңа келгенде іліп ал.', playable: true },
  { id: 'aitys', name: 'Жұмбақ айтыс', about: 'Қарлығашпен кезектесіп жұмбақ шешу жарысы.', playable: true },
  { id: 'kokpar', name: 'Көкпар', about: 'Серкені көтеріп, кедергілерден айналып, межеге жеткіз.', playable: true }
];

// Дайын сөздер: балалар тек осыларды жібере алады (еркін чат жоқ).
// Реті өзгермейді: алғашқы алтауы бұрынғы хабарлармен сәйкес. {t} — ертегінің атауы (бала тізімнен таңдайды).
const PHRASES = ['Жарайсың!', 'Үйің әдемі!', 'Бірге оқиық!', 'Рахмет, дәмді екен!', 'Кітаптарың көп екен!', 'Қонаққа кел!',
  'Сәлем!', 'Қайырлы таң!', 'Қош келдің!', 'Сау бол!', 'Керемет оқисың!', 'Мықтысың!', 'Асық ойнайық!', 'Бәйгеге қатысайық!', 'Рахмет!',
  'Маған «{t}» ұнады!', 'Сен «{t}» оқыдың ба?', '«{t}» оқып көр!'];
const PHRASE_GROUPS = [
  ['Сәлемдесу', [6, 7, 8, 9]], ['Мақтау', [0, 1, 4, 10, 11]], ['Шақыру', [5, 2, 12, 13]], ['Алғыс', [14, 3]], ['Ертегі туралы', [15, 16, 17]]
];
const needsStory = (i) => PHRASES[i].includes('{t}');

const LIMITS = { invitesPerDay: 5, reactionsPerDay: 60, maxPendingTo: 10, duelsPerDay: 8 };
// Әр ойынның ең жоғары ұпайы (браузер жіберген ұпай осы шектен аспайды)
const MAX_SCORE = { asyq: 5, bestas: 4, saqina: 5, togyz: 162, altybaqan: 5, arqan: 3, zhamby: 5, baige: 5, tenge: 8, aitys: 8, kokpar: 3 };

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

// Әкімшінің тексеру тіркелгісі
const previewStmt = db.prepare('SELECT preview FROM users WHERE id = ?');
const isPreview = (id) => { const r = previewStmt.get(id); return Boolean(r && r.preview); };
// Демо-дос (preview = 2): тек әкімшінің тексеру тіркелгісіне көрінеді, балалар оны көрмейді
const isBot = (id) => { const r = previewStmt.get(id); return Boolean(r && r.preview === 2); };
const hiddenBot = (viewerId, targetId) => isBot(targetId) && !isPreview(viewerId);
// Тексеру тіркелгісі тек демо-достармен араласады; нақты бала демо-досқа жаза алмайды
function socialGuard(fromId, toId) {
  if (isPreview(fromId)) return isBot(toId) ? null : PREVIEW_MSG;
  if (isBot(toId)) return 'Табылмады.';
  return null;
}
const later = (ms, f) => { const t = setTimeout(() => { try { f(); } catch { /* демо-дос үнсіз қалса да ештеңе бұзылмайды */ } }, ms); if (t.unref) t.unref(); };
const PREVIEW_MSG = 'Бұл — әкімшінің тексеру тіркелгісі: балаларға хабар жіберілмейді.';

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

// Оқылған беттер: ою бермейді, бірақ апталық мақсатқа (бәйтерекке) бір рет есептеледі
function awardPages(userId, storyId, pageIndex, pageCount, readComplete) {
  if (isPreview(userId)) return 0;   // тексеру тіркелгісі апталық мақсатқа есептелмейді
  let got = 0;
  const upto = readComplete ? pageCount : Math.min(pageIndex, pageCount);
  for (let i = 0; i < upto; i++) got += insOrn.run(userId, 'page', `${storyId}:${i}`, 0, now()).changes;
  if (got) checkCelebration();
  return 0;
}

// Ертегінің ең жақсы нәтижесі өскенде айырмасы ою болып қосылады. Бірнеше рет шақырылса да, бір-ақ рет қосылады.
const storyEarned = db.prepare("SELECT COALESCE(SUM(amount), 0) n FROM ornaments WHERE user_id = ? AND kind = 'story' AND ref LIKE ? ESCAPE '\\'");
const bestOf = db.prepare('SELECT best_points FROM progress WHERE user_id = ? AND story_id = ? AND completed = 1');
const likeRef = (id) => `${String(id).replace(/[\\%_]/g, (c) => `\\${c}`)}:%`;
function awardBest(userId, storyId, t = now()) {
  const r = bestOf.get(userId, storyId); if (!r) return 0;
  const had = storyEarned.get(userId, likeRef(storyId)).n;
  if (r.best_points <= had) return 0;
  return award(userId, 'story', `${storyId}:${r.best_points}`, r.best_points - had, t);
}
// Сервер ескі нұсқамен шақырса да жұмыс істейді
function awardResult(userId, storyId) { return awardBest(userId, storyId); }

// Ауыл 2-нұсқасына бір рет көшіру:
//  - бұрынғы ою (бет, дұрыс жауап, т.б.) және бұрынғы сатып алулар нөлге айналады (жазбалар апталық тарих үшін қалады);
//  - әр бала әр ертегінің ең жақсы нәтижесін ою болып алады;
//  - бұрын тұрғызылған үй бөліктері сақталады (бала ештеңе жоғалтпайды).
function backfill() {
  if (getSetting('village_v2') === '1') return;
  tx(() => {
    db.prepare("UPDATE ornaments SET amount = 0 WHERE kind IN ('page', 'correct', 'oral', 'done', 'buy')").run();
    for (const r of db.prepare('SELECT user_id, story_id, completed_at FROM progress WHERE completed = 1 AND best_points > 0').all()) {
      awardBest(r.user_id, r.story_id, r.completed_at || now());
    }
    for (const h of db.prepare("SELECT user_id, level FROM homes WHERE parts = '[]' AND level > 0").all()) {
      db.prepare('UPDATE homes SET parts = ? WHERE user_id = ?').run(JSON.stringify(PART_IDS.slice(0, Math.min(h.level, PARTS.length))), h.user_id);
    }
    setSetting('village_backfill', '1');
    setSetting('village_v2', '1');
  });
}

// ---------------------------------------------------------------- Үй
function homeParts(userId) {
  const r = db.prepare('SELECT parts FROM homes WHERE user_id = ?').get(userId);
  try { return r ? JSON.parse(r.parts).filter((id) => PART_IDS.includes(id)) : []; } catch { return []; }
}
const homeLevel = (userId) => homeParts(userId).length;
// Қазір орнатуға болатын бөліктер
function buildable(parts) {
  const fixed = PARTS.filter((p) => !p.decor && p.id !== 'tutin');
  const nf = fixed.find((p) => !parts.includes(p.id));
  if (nf) return [nf];
  const decor = PARTS.filter((p) => p.decor && !parts.includes(p.id));
  if (decor.length) return decor;
  return parts.includes('tutin') ? [] : [PARTS.find((p) => p.id === 'tutin')];
}
const gamesOpen = (parts) => GAMES.filter((g) => g.id === 'asyq' || parts.includes((PARTS.find((p) => p.game === g.id) || {}).id)).map((g) => g.id);

function buy(userId, partId) {
  return tx(() => {
    const parts = homeParts(userId);
    const options = buildable(parts);
    if (!options.length) return { error: 'Киіз үйің толық дайын!', code: 'done' };
    const part = partId ? options.find((p) => p.id === partId) : options[0];
    if (!part) return { error: 'Бұл бөлікті әзірге орнатуға болмайды.', code: 'order' };
    const bal = balance(userId);
    if (bal < part.cost) return { error: `Тағы ${part.cost - bal} ою керек. Ертегі оқы!`, code: 'not_enough', need: part.cost - bal };
    const next = [...parts, part.id];
    db.prepare('INSERT INTO ornaments (user_id, kind, ref, amount, created_at) VALUES (?, ?, ?, ?, ?)').run(userId, 'buy', `part:${part.id}`, -part.cost, now());
    db.prepare(`INSERT INTO homes (user_id, level, parts, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET level = excluded.level, parts = excluded.parts, updated_at = excluded.updated_at`)
      .run(userId, next.length, JSON.stringify(next), now());
    const game = GAMES.find((g) => g.id === part.game);
    return { ok: true, part: part.name, partId: part.id, parts: next, level: next.length, balance: bal - part.cost, game: game && game.name };
  });
}
// Ескі клиенттер үшін: келесі бөлікті алу
const buyNext = (userId) => buy(userId, null);

// Әр баланың үйіне тұрақты түстер (ID бойынша)
const FELTS = ['#F2E6CF', '#FFFFFF', '#EFE2C8', '#F6EBD8', '#EDE0C4'];
const DOORS = ['#C4473A', '#2F6DB0', '#4F8A5B', '#8E2E25', '#E9A93B', '#6B4E9B'];
const colorsFor = (id) => ({ felt: FELTS[id % FELTS.length], door: DOORS[(id * 7) % DOORS.length] });

// Баланың ертегі саны мен ұпайы (рейтингпен бірдей есеп)
const statsStmt = db.prepare(`SELECT COUNT(*) AS stories, COALESCE(SUM(p.best_points), 0) AS points
  FROM progress p JOIN stories s ON s.id = p.story_id AND s.status = 'published' WHERE p.user_id = ? AND p.completed = 1`);

// Бейне: тек рұқсат етілген мәндер (public/figures.js ішіндегі LOOK_OPTIONS-пен бірдей)
const LOOK = {
  type: ['boy', 'girl'],
  skin: ['#F6D3B3', '#E8B98F', '#C98E63'],
  hair: ['#2A1A12', '#5A3420', '#9A6A3A'],
  hat: ['taqiya', 'uki', 'borik', 'kalpak', 'none'],
  coat: ['#C4473A', '#2F6DB0', '#4F8A5B', '#E9A93B', '#7B4BA8', '#1E2547']
};
function parseLook(v) {
  let l = v;
  if (typeof l === 'string') { try { l = JSON.parse(l); } catch { return null; } }
  if (!l || typeof l !== 'object') return null;
  const out = {};
  for (const k of Object.keys(LOOK)) { if (!LOOK[k].includes(l[k])) return null; out[k] = l[k]; }
  return out;
}
const avatarStmt = db.prepare('SELECT avatar FROM users WHERE id = ?');
const lookOf = (id) => { const r = avatarStmt.get(id); return r ? parseLook(r.avatar) : null; };
function setAvatar(userId, look) {
  const l = parseLook(look);
  if (!l) return { error: 'Бейнені таңдау кезінде қате кетті. Қайта көр.' };
  db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(JSON.stringify(l), userId);
  return { ok: true, avatar: l };
}

function homeCard(u, meId) {
  const st = statsStmt.get(u.id);
  let parts = u.parts;
  if (typeof parts === 'string') { try { parts = JSON.parse(parts); } catch { parts = []; } }
  if (!Array.isArray(parts)) parts = homeParts(u.id);
  return { id: u.id, nickname: u.nickname, parts, level: parts.length, stories: st.stories, points: st.points, earned: st.points, me: u.id === meId, avatar: lookOf(u.id), ...colorsFor(u.id) };
}

function blockedIds(userId) {
  // Екі жақты: мен бұғаттағандар да, мені бұғаттағандар да ауылымда көрінбейді
  return new Set(db.prepare('SELECT blocked_id id FROM blocks WHERE user_id = ? UNION SELECT user_id id FROM blocks WHERE blocked_id = ?').all(userId, userId).map((r) => r.id));
}

// Ауылда кім тұрады: мен, достарым (шақыру мен қонақ арқылы), сосын белсенді балалар.
// Бір ауылға ~47 үй сыяды, қалғаны көрші ауылдарда тұрады. Барлығы 150 үйге дейін.
const MAX_HOMES = 150;
function neighbours(userId, limit = MAX_HOMES - 1) {
  const blocked = blockedIds(userId);
  const ids = [];
  const add = (id) => { if (id !== userId && !blocked.has(id) && !ids.includes(id) && ids.length < limit) ids.push(id); };
  db.prepare(`SELECT CASE WHEN from_user = ? THEN to_user ELSE from_user END id, MAX(created_at) t FROM invites
    WHERE from_user = ? OR to_user = ? GROUP BY id ORDER BY t DESC LIMIT 10`).all(userId, userId, userId).forEach((r) => add(r.id));
  if (isPreview(userId)) db.prepare('SELECT id FROM users WHERE preview = 2 ORDER BY id').all().forEach((r) => add(r.id));
  db.prepare(`SELECT u.id FROM users u LEFT JOIN homes h ON h.user_id = u.id
    WHERE u.id != ? AND u.preview = 0 ORDER BY COALESCE(h.level, 0) > 0 DESC,
      (SELECT MAX(updated_at) FROM progress WHERE user_id = u.id) DESC, u.id DESC LIMIT ${MAX_HOMES + 40}`).all(userId).forEach((r) => add(r.id));
  if (!ids.length) return [];
  const rows = db.prepare(`SELECT u.id, u.nickname, COALESCE(h.parts, '[]') parts FROM users u LEFT JOIN homes h ON h.user_id = u.id
    WHERE u.id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  const order = new Map(ids.map((id, i) => [id, i]));
  return rows.sort((a, b) => order.get(a.id) - order.get(b.id));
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

const storyTitle = (id) => { const r = id && db.prepare("SELECT title FROM stories WHERE id = ? AND status = 'published'").get(id); return r ? r.title : null; };
function phraseText(i, storyId) {
  const p = PHRASES[i]; if (!p) return '';
  if (!needsStory(i)) return p;
  const t = storyTitle(storyId); return t ? p.replace('{t}', t) : '';
}

// ---------------------------------------------------------------- Ауылдың толық күйі
// ------------------------------------------------------------------ Ойындар: күнделікті шек
// Ойын оқуды ығыстырмауы үшін бір күнде (Алматы уақыты) шектеулі рет ойналады. Ойыннан ою берілмейді.
const dailyPlays = () => Math.max(1, Number(process.env.AUL_DAILY_PLAYS) || 15);
function dayStart(t = now()) {
  const local = new Date(t + TZ);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - TZ;
}
function playsLeft(userId) {
  if (isPreview(userId)) return dailyPlays();   // тексеру тіркелгісіне шек жоқ
  const used = db.prepare('SELECT COUNT(*) n FROM plays WHERE user_id = ? AND created_at >= ?').get(userId, dayStart()).n;
  return Math.max(0, dailyPlays() - used);
}
function startPlay(userId, gameId) {
  const g = GAMES.find((x) => x.id === gameId);
  if (!g) return { error: 'Мұндай ойын жоқ.', code: 'unknown' };
  if (!gamesOpen(homeParts(userId)).includes(g.id)) {
    const p = PARTS.find((x) => x.game === g.id);
    return { error: `${p ? p.name : 'Жаңа бөлік'} орнатсаң, «${g.name}» ашылады.`, code: 'locked' };
  }
  if (playsLeft(userId) <= 0) return { error: 'Бүгінгі ойын уақыты бітті. Ертегі оқы, ертең тағы ойнайсың!', code: 'limit', left: 0 };
  if (!isPreview(userId)) db.prepare('INSERT INTO plays (user_id, game, created_at) VALUES (?, ?, ?)').run(userId, g.id, now());
  return { ok: true, game: g.id, left: playsLeft(userId) };
}
// Бәйге: аттың жылдамдығын осы аптада оқылған беттер шешеді
function baige(userId) {
  const ws = weekStart();
  const blocked = blockedIds(userId);
  const mine = db.prepare("SELECT COUNT(*) n FROM ornaments WHERE user_id = ? AND kind = 'page' AND created_at >= ?").get(userId, ws).n;
  const rows = db.prepare(`SELECT u.id, u.nickname, COUNT(*) pages FROM ornaments o JOIN users u ON u.id = o.user_id
    WHERE o.kind = 'page' AND o.created_at >= ? AND o.user_id <> ? AND u.preview = 0 GROUP BY u.id ORDER BY pages DESC LIMIT 12`).all(ws, userId)
    .filter((r) => !blocked.has(r.id)).slice(0, 4);
  return { weekStart: ws, me: { pages: mine }, riders: rows.map((r) => ({ nickname: r.nickname, pages: r.pages })) };
}

function village(userId) {
  const me = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(userId);
  const parts = homeParts(userId);
  const homes = [homeCard({ ...me, parts }, userId), ...neighbours(userId).map((u) => homeCard(u, userId))];
  const bal = balance(userId);
  const opts = buildable(parts);
  const blocked = blockedIds(userId);
  const invites = db.prepare(`SELECT i.id, u.id fromId, u.nickname, i.created_at FROM invites i JOIN users u ON u.id = i.from_user
    WHERE i.to_user = ? AND i.status = 'pending' AND i.created_at >= ? ORDER BY i.created_at DESC LIMIT 5`).all(userId, now() - 3 * DAY)
    .filter((r) => !blocked.has(r.fromId));
  const notes = db.prepare(`SELECT r.id, u.id fromId, u.nickname, r.phrase, r.story_id, r.created_at FROM reactions r JOIN users u ON u.id = r.from_user
    WHERE r.to_user = ? AND r.seen = 0 ORDER BY r.created_at DESC LIMIT 10`).all(userId).filter((r) => !blocked.has(r.fromId));
  return {
    me: { id: userId, nickname: me.nickname, avatar: lookOf(userId), preview: isPreview(userId), parts, level: parts.length, balance: bal, earned: earnedTotal(userId),
      buildable: opts.map((p) => p.id), games: gamesOpen(parts), playsLeft: playsLeft(userId), dailyPlays: dailyPlays() },
    parts: PARTS.map((p) => ({ id: p.id, name: p.name, cost: p.cost, game: p.game, decor: Boolean(p.decor) })),
    games: GAMES,
    homes,
    goal: goalInfo(),
    celebration: lastCelebration(userId),
    invites: invites.map((r) => ({ id: r.id, from: r.nickname, fromId: r.fromId, at: r.created_at })),
    notes: notes.map((r) => ({ id: r.id, from: r.nickname, text: phraseText(r.phrase, r.story_id), at: r.created_at })),
    phrases: PHRASES,
    phraseGroups: PHRASE_GROUPS,
    chats: chats(userId),
    duels: duels(userId),
    award: AWARD
  };
}
function markNotesSeen(userId) {
  db.prepare('UPDATE reactions SET seen = 1 WHERE to_user = ? AND seen = 0').run(userId);
}

// Бір үйдің іші: кітап сөресі (оқыған ертегілер) және соңғы тәуліктегі қонақтар
function home(hostId, viewerId) {
  if (blockedIds(viewerId).has(Number(hostId)) || hiddenBot(viewerId, Number(hostId))) return null;
  const u = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(Number(hostId));
  if (!u) return null;
  const card = homeCard(u, viewerId);
  const books = db.prepare(`SELECT s.id, s.title, p.best_points points FROM progress p JOIN stories s ON s.id = p.story_id AND s.status = 'published'
    WHERE p.user_id = ? AND p.completed = 1 ORDER BY p.completed_at`).all(u.id);
  const guestRows = db.prepare(`SELECT DISTINCT u.nickname, u.avatar FROM visits v JOIN users u ON u.id = v.guest_id
    WHERE v.host_id = ? AND v.created_at >= ? ORDER BY v.created_at DESC LIMIT 6`).all(u.id, now() - DAY);
  const guests = guestRows.map((r) => r.nickname);
  const looks = {};
  for (const r of guestRows) { const l = parseLook(r.avatar); if (l) looks[r.nickname] = l; }
  const viewer = db.prepare('SELECT nickname, avatar FROM users WHERE id = ?').get(viewerId);
  if (viewer) { const l = parseLook(viewer.avatar); if (l) looks[viewer.nickname] = l; }
  const reading = card.me ? db.prepare(`SELECT s.id, s.title, p.page FROM progress p JOIN stories s ON s.id = p.story_id AND s.status = 'published'
    WHERE p.user_id = ? AND p.in_progress = 1 AND p.completed = 0 ORDER BY p.updated_at DESC LIMIT 1`).get(u.id) || null : null;
  return { ...card, books, guests, looks, reading, achievements: achievements(u.id), common: card.me ? [] : commonGames(viewerId, u.id) };
}

// ---------------------------------------------------------------- Жетістіктер сандығы
// Әр жетістік: белгі, атауы, не үшін берілетіні және бала қаншасын орындағаны.
const ACHIEVEMENTS = [
  { id: 'book1', icon: '📖', title: 'Алғашқы ертегі', need: 1, what: 'books', desc: 'Бір ертегіні соңына дейін оқы' },
  { id: 'book5', icon: '📚', title: 'Кітап досы', need: 5, what: 'books', desc: '5 ертегі оқы' },
  { id: 'book10', icon: '🦉', title: 'Зерек оқырман', need: 10, what: 'books', desc: '10 ертегі оқы' },
  { id: 'book25', icon: '🏅', title: 'Ертегі білгірі', need: 25, what: 'books', desc: '25 ертегі оқы' },
  { id: 'book50', icon: '🥈', title: 'Ертегі шебері', need: 50, what: 'books', desc: '50 ертегі оқы' },
  { id: 'book100', icon: '👑', title: 'Ертегі ханы', need: 100, what: 'books', desc: '100 ертегінің бәрін оқы' },
  { id: 'perfect1', icon: '⭐', title: 'Мінсіз жауап', need: 1, what: 'perfect', desc: 'Бір ертегіден 100 ою жина' },
  { id: 'perfect5', icon: '🌟', title: 'Жұлдызды оқырман', need: 5, what: 'perfect', desc: '5 ертегіден 100 ою жина' },
  { id: 'part1', icon: '🪵', title: 'Алғашқы кереге', need: 1, what: 'parts', desc: 'Үйіңе алғашқы бөлікті орнат' },
  { id: 'part3', icon: '⛺', title: 'Шаңырақ көтердің', need: 3, what: 'parts', desc: 'Үйіңнің 3 бөлігін орнат' },
  { id: 'part10', icon: '🏡', title: 'Толық киіз үй', need: 10, what: 'parts', desc: 'Үйіңнің 10 бөлігін түгел орнат' },
  { id: 'play1', icon: '🎲', title: 'Ойыншы', need: 1, what: 'plays', desc: 'Бір ұлттық ойын ойна' },
  { id: 'games5', icon: '🎯', title: 'Ойын шебері', need: 5, what: 'games', desc: '5 түрлі ұлттық ойын ойна' },
  { id: 'duel1', icon: '🏆', title: 'Жеңімпаз', need: 1, what: 'duelWins', desc: 'Досыңмен ойында бір рет жең' },
  { id: 'host1', icon: '🫖', title: 'Қонақжай', need: 1, what: 'hosted', desc: 'Үйіңе қонақ шақыр' },
  { id: 'kind10', icon: '💬', title: 'Жылы сөзді', need: 10, what: 'phrases', desc: 'Достарыңа 10 жылы сөз жібер' },
  { id: 'top10', icon: '🚩', title: 'Құрмет төбесінде', need: 1, what: 'top10', desc: 'Құрмет төбесінің алғашқы ондығына кір' }
];
function achievementCounts(userId) {
  const n = (sql, ...a) => db.prepare(sql).get(...a).n;
  const id = Number(userId);
  let rank = null;
  try { const me = require('./repo').leaderboard({ size: 5, userId: id }).me; rank = me ? me.rank : null; } catch { /* */ }
  return {
    books: n("SELECT COUNT(*) n FROM progress p JOIN stories s ON s.id = p.story_id AND s.status = 'published' WHERE p.user_id = ? AND p.completed = 1", id),
    perfect: n("SELECT COUNT(*) n FROM progress WHERE user_id = ? AND completed = 1 AND best_points >= 100", id),
    parts: homeParts(id).length,
    plays: n('SELECT COUNT(*) n FROM plays WHERE user_id = ?', id) + n("SELECT COUNT(*) n FROM duels WHERE (from_user = ? AND from_score IS NOT NULL) OR (to_user = ? AND to_score IS NOT NULL)", id, id),
    games: n('SELECT COUNT(*) n FROM (SELECT game FROM plays WHERE user_id = ? UNION SELECT game FROM duels WHERE (from_user = ? AND from_score IS NOT NULL) OR (to_user = ? AND to_score IS NOT NULL))', id, id, id),
    duelWins: n(`SELECT COUNT(*) n FROM duels WHERE status = 'done' AND ((from_user = ? AND from_score > to_score) OR (to_user = ? AND to_score > from_score))`, id, id),
    hosted: n('SELECT COUNT(*) n FROM visits WHERE host_id = ?', id),
    phrases: n('SELECT COUNT(*) n FROM reactions WHERE from_user = ?', id),
    top10: rank && rank <= 10 ? 1 : 0
  };
}
function achievements(userId) {
  const c = achievementCounts(userId);
  return ACHIEVEMENTS.map((a) => ({ id: a.id, icon: a.icon, title: a.title, desc: a.desc, need: a.need, have: Math.min(a.need, c[a.what] || 0), got: (c[a.what] || 0) >= a.need }));
}

const countSince = (sql, ...a) => db.prepare(sql).get(...a).n;

function invite(fromId, toIds) {
  const ids = [...new Set((Array.isArray(toIds) ? toIds : []).map(Number))].filter((n) => Number.isInteger(n) && n !== fromId && !socialGuard(fromId, n)).slice(0, 3);
  if (!ids.length && isPreview(fromId)) return { error: PREVIEW_MSG };
  if (!ids.length) return { error: 'Кемінде бір досыңды таңда.' };
  if (!homeParts(fromId).includes('tuyrlyq')) return { error: 'Қонақ шақыру үшін үйіңнің туырлығы болуы керек.' };
  const sent = countSince('SELECT COUNT(*) n FROM invites WHERE from_user = ? AND created_at >= ?', fromId, now() - DAY);
  if (sent + ids.length > LIMITS.invitesPerDay) return { error: 'Бүгінге шақыру жетті. Ертең тағы шақыр!' };
  const out = [];
  tx(() => {
    for (const to of ids) {
      const u = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(to);
      if (!u || blockedIds(fromId).has(to)) continue;
      if (countSince("SELECT COUNT(*) n FROM invites WHERE to_user = ? AND status = 'pending'", to) >= LIMITS.maxPendingTo) continue;
      db.prepare("UPDATE invites SET status = 'replaced' WHERE from_user = ? AND to_user = ? AND status = 'pending'").run(fromId, to);
      const ir = db.prepare('INSERT INTO invites (from_user, to_user, created_at) VALUES (?, ?, ?)').run(fromId, to, now());
      out.push(u.nickname);
      if (isBot(to)) { const iid = Number(ir.lastInsertRowid); later(3000, () => answerInvite(to, iid, true)); } // демо-дос қонаққа келеді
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
  if (hostId === guestId || blockedIds(guestId).has(hostId) || isPreview(guestId)) return;
  const recent = db.prepare('SELECT 1 FROM visits WHERE host_id = ? AND guest_id = ? AND created_at >= ?').get(hostId, guestId, now() - DAY);
  if (!recent && db.prepare('SELECT 1 FROM users WHERE id = ?').get(hostId)) db.prepare('INSERT INTO visits (host_id, guest_id, created_at) VALUES (?, ?, ?)').run(hostId, guestId, now());
}

function react(fromId, toId, phrase, storyId) {
  toId = Number(toId); phrase = Number(phrase);
  const guard = socialGuard(fromId, toId); if (guard) return { error: guard };
  if (!Number.isInteger(phrase) || phrase < 0 || phrase >= PHRASES.length) return { error: 'Сөз қате.' };
  storyId = needsStory(phrase) ? String(storyId || '') : null;
  if (needsStory(phrase) && !storyTitle(storyId)) return { error: 'Ертегіні таңда.' };
  if (toId === fromId) return { error: 'Өзіңе жіберуге болмайды.' };
  if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(toId)) return { error: 'Табылмады.' };
  if (blockedIds(fromId).has(toId)) return { error: 'Жіберу мүмкін емес.' };
  if (countSince('SELECT COUNT(*) n FROM reactions WHERE from_user = ? AND created_at >= ?', fromId, now() - DAY) >= LIMITS.reactionsPerDay) return { error: 'Бүгінге жетті. Ертең тағы жаз!' };
  // Бір балаға 5 секундта бір сөз ғана: әңгіме жүреді, бірақ сөз жаудырылмайды
  if (db.prepare('SELECT 1 FROM reactions WHERE from_user = ? AND to_user = ? AND created_at >= ?').get(fromId, toId, now() - 5000)) return { error: 'Сәл күте тұр.' };
  db.prepare('INSERT INTO reactions (from_user, to_user, phrase, story_id, created_at) VALUES (?, ?, ?, ?, ?)').run(fromId, toId, phrase, storyId, now());
  if (isBot(toId)) later(2500, () => botReply(toId, fromId, phrase));
  return { ok: true, text: phraseText(phrase, storyId) };
}

function block(userId, otherId) {
  otherId = Number(otherId);
  if (otherId === userId || !db.prepare('SELECT 1 FROM users WHERE id = ?').get(otherId)) return { error: 'Табылмады.' };
  db.prepare('INSERT OR IGNORE INTO blocks (user_id, blocked_id, created_at) VALUES (?, ?, ?)').run(userId, otherId, now());
  db.prepare("UPDATE invites SET status = 'declined' WHERE from_user = ? AND to_user = ? AND status = 'pending'").run(otherId, userId);
  return { ok: true };
}

// ---------------------------------------------------------------- Әңгіме: екі баланың дайын сөздері
function chat(userId, otherId) {
  otherId = Number(otherId);
  if (!Number.isInteger(otherId) || otherId === userId || blockedIds(userId).has(otherId) || hiddenBot(userId, otherId)) return { error: 'Табылмады.' };
  const u = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(otherId);
  if (!u) return { error: 'Табылмады.' };
  const rows = db.prepare(`SELECT id, from_user, phrase, story_id, created_at FROM reactions
    WHERE (from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?) ORDER BY created_at DESC, id DESC LIMIT 40`).all(userId, otherId, otherId, userId).reverse();
  db.prepare('UPDATE reactions SET seen = 1 WHERE from_user = ? AND to_user = ? AND seen = 0').run(otherId, userId);
  return { with: { id: u.id, nickname: u.nickname, avatar: lookOf(u.id) },
    messages: rows.map((r) => ({ id: r.id, mine: r.from_user === userId, text: phraseText(r.phrase, r.story_id) || PHRASES[r.phrase], at: r.created_at })) };
}
// Соңғы әңгімелер тізімі (7 күн): кіммен, соңғы сөз, оқылмағаны
function chats(userId) {
  const blocked = blockedIds(userId);
  const rows = db.prepare(`SELECT CASE WHEN from_user = ? THEN to_user ELSE from_user END other, MAX(created_at) t,
      SUM(CASE WHEN to_user = ? AND seen = 0 THEN 1 ELSE 0 END) unread
    FROM reactions WHERE (from_user = ? OR to_user = ?) AND created_at >= ? GROUP BY other ORDER BY t DESC LIMIT 12`).all(userId, userId, userId, userId, now() - 7 * DAY);
  return rows.filter((r) => !blocked.has(r.other)).map((r) => {
    const u = db.prepare('SELECT nickname FROM users WHERE id = ?').get(r.other);
    const last = db.prepare(`SELECT from_user, phrase, story_id FROM reactions WHERE (from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?) ORDER BY created_at DESC, id DESC LIMIT 1`).get(userId, r.other, r.other, userId);
    return u ? { id: r.other, nickname: u.nickname, unread: r.unread, at: r.t, last: last ? (last.from_user === userId ? 'Сен: ' : '') + (phraseText(last.phrase, last.story_id) || PHRASES[last.phrase]) : '' } : null;
  }).filter(Boolean);
}

// ---------------------------------------------------------------- Досымен ойын (кезекпен, ұпай салыстыру)
// Тек екеуінде де ашық ойынға шақыруға болады
function commonGames(a, b) { const mine = gamesOpen(homeParts(a)); const theirs = new Set(gamesOpen(homeParts(b))); return mine.filter((g) => theirs.has(g)); }
const gameName = (g) => (GAMES.find((x) => x.id === g) || { name: g }).name;
function duelCreate(fromId, toId, gameId) {
  toId = Number(toId);
  const guard = socialGuard(fromId, toId); if (guard) return { error: guard };
  const g = GAMES.find((x) => x.id === gameId);
  if (!g) return { error: 'Мұндай ойын жоқ.' };
  if (!Number.isInteger(toId) || toId === fromId) return { error: 'Досыңды таңда.' };
  const u = db.prepare('SELECT id, nickname, preview FROM users WHERE id = ?').get(toId);
  if (!u || (u.preview && !isBot(toId)) || blockedIds(fromId).has(toId)) return { error: 'Бұл балаға шақыру жіберу мүмкін емес.' };
  if (!gamesOpen(homeParts(fromId)).includes(g.id)) return { error: `«${g.name}» саған әлі ашылмаған.` };
  if (!gamesOpen(homeParts(toId)).includes(g.id)) return { error: `«${g.name}» досыңа әлі ашылмаған. Екеуіңде де ашық ойынды таңда.` };
  if (countSince("SELECT COUNT(*) n FROM duels WHERE from_user = ? AND status <> 'new' AND created_at >= ?", fromId, now() - DAY) >= LIMITS.duelsPerDay) return { error: 'Бүгінге шақыру жетті. Ертең тағы шақыр!' };
  if (countSince("SELECT COUNT(*) n FROM duels WHERE to_user = ? AND status IN ('new', 'open')", toId) >= LIMITS.maxPendingTo) return { error: 'Досыңда шақыру көп жиналып қалды. Кейін көр.' };
  if (db.prepare("SELECT 1 FROM duels WHERE from_user = ? AND to_user = ? AND game = ? AND status = 'open'").get(fromId, toId, g.id)) return { error: 'Бұл ойынға досыңды шақырып қойғансың. Ол ойнағанша күт.' };
  // Бұрын басталып, аяқталмай қалған шақыру (ойнамай шығып кеткен) жойылады
  db.prepare("DELETE FROM duels WHERE from_user = ? AND to_user = ? AND game = ? AND status = 'new'").run(fromId, toId, g.id);
  const t = now();
  const r = db.prepare('INSERT INTO duels (from_user, to_user, game, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(fromId, toId, g.id, t, t);
  return { ok: true, id: Number(r.lastInsertRowid), game: g.id, to: u.nickname };
}
// Ойын біткенде ұпай жазылады: шақырушы алдымен ойнайды (new → open), досы ойнағанда нәтиже шығады (open → done)
function duelScore(userId, duelId, score) {
  const d = db.prepare('SELECT * FROM duels WHERE id = ?').get(Number(duelId));
  if (!d || (d.from_user !== userId && d.to_user !== userId)) return { error: 'Ойын табылмады.' };
  score = Math.round(Number(score));
  if (!Number.isFinite(score) || score < 0) return { error: 'Ұпай қате.' };
  score = Math.min(score, MAX_SCORE[d.game] || 10);
  const t = now();
  if (d.from_user === userId && d.status === 'new') {
    db.prepare("UPDATE duels SET from_score = ?, status = 'open', updated_at = ? WHERE id = ?").run(score, t, d.id);
    if (isBot(d.to_user)) later(4000, () => duelScore(d.to_user, d.id, botScore(d.game, score))); // демо-дос өз кезегін ойнайды
  }
  else if (d.to_user === userId && d.status === 'open') db.prepare("UPDATE duels SET to_score = ?, status = 'done', updated_at = ? WHERE id = ?").run(score, t, d.id);
  else return { error: 'Бұл ойынның сенің кезегің өтіп кеткен.' };
  return { ok: true, duel: duelView(db.prepare('SELECT * FROM duels WHERE id = ?').get(d.id), userId) };
}
function duelDecline(userId, duelId) {
  const d = db.prepare("SELECT * FROM duels WHERE id = ? AND to_user = ? AND status = 'open'").get(Number(duelId), userId);
  if (!d) return { error: 'Шақыру табылмады.' };
  db.prepare("UPDATE duels SET status = 'declined', updated_at = ? WHERE id = ?").run(now(), d.id);
  return { ok: true };
}
function duelView(d, userId) {
  const mineFrom = d.from_user === userId;
  const other = db.prepare('SELECT nickname FROM users WHERE id = ?').get(mineFrom ? d.to_user : d.from_user);
  const my = mineFrom ? d.from_score : d.to_score, their = mineFrom ? d.to_score : d.from_score;
  const role = d.status === 'open' && !mineFrom ? 'turn' : d.status === 'new' && mineFrom ? 'start' : d.status === 'open' ? 'waiting' : d.status;
  return { id: d.id, game: d.game, gameName: gameName(d.game), with: other ? other.nickname : '—', withId: mineFrom ? d.to_user : d.from_user,
    role, my, their, result: d.status === 'done' ? (my > their ? 'win' : my < their ? 'lose' : 'tie') : null, at: d.updated_at };
}
// Ауылға кіргенде: менің кезегім келген ойындар, досым ойнауын күтіп тұрғандар, соңғы нәтижелер (7 күн)
function duels(userId) {
  const blocked = blockedIds(userId);
  const rows = db.prepare(`SELECT * FROM duels WHERE (to_user = ? AND status IN ('open', 'done', 'declined')) OR (from_user = ? AND status <> 'new')
    ORDER BY updated_at DESC LIMIT 30`).all(userId, userId).filter((d) => d.updated_at >= now() - 7 * DAY || d.status === 'open');
  return rows.filter((d) => !blocked.has(d.from_user === userId ? d.to_user : d.from_user)).map((d) => duelView(d, userId));
}

// ---------------------------------------------------------------- Әкімшіге
function adminStats() {
  const NP = 'user_id NOT IN (SELECT id FROM users WHERE preview <> 0)';
  const levels = db.prepare(`SELECT level, COUNT(*) n FROM homes WHERE ${NP} GROUP BY level ORDER BY level`).all();
  const t = now();
  return {
    goal: goalInfo(),
    earned: db.prepare('SELECT COALESCE(SUM(amount), 0) n FROM ornaments WHERE amount > 0 AND user_id NOT IN (SELECT id FROM users WHERE preview <> 0)').get().n,
    spent: -db.prepare('SELECT COALESCE(SUM(amount), 0) n FROM ornaments WHERE amount < 0 AND kind <> \'grant\' AND user_id NOT IN (SELECT id FROM users WHERE preview <> 0)').get().n,
    homes: db.prepare(`SELECT COUNT(*) n FROM homes WHERE level > 0 AND ${NP}`).get().n,
    fullHomes: db.prepare(`SELECT COUNT(*) n FROM homes WHERE level >= ? AND ${NP}`).get(PARTS.length).n,
    levels,
    invitesWeek: countSince('SELECT COUNT(*) n FROM invites WHERE created_at >= ? AND from_user NOT IN (SELECT id FROM users WHERE preview <> 0) AND to_user NOT IN (SELECT id FROM users WHERE preview <> 0)', t - 7 * DAY),
    visitsWeek: countSince('SELECT COUNT(*) n FROM visits WHERE created_at >= ? AND host_id NOT IN (SELECT id FROM users WHERE preview <> 0) AND guest_id NOT IN (SELECT id FROM users WHERE preview <> 0)', t - 7 * DAY),
    reactionsWeek: countSince('SELECT COUNT(*) n FROM reactions WHERE created_at >= ? AND from_user NOT IN (SELECT id FROM users WHERE preview <> 0) AND to_user NOT IN (SELECT id FROM users WHERE preview <> 0)', t - 7 * DAY),
    blocks: countSince('SELECT COUNT(*) n FROM blocks'),
    playsToday: countSince('SELECT COUNT(*) n FROM plays WHERE created_at >= ?', dayStart()),
    playsWeek: countSince('SELECT COUNT(*) n FROM plays WHERE created_at >= ?', t - 7 * DAY),
    dailyPlays: dailyPlays(),
    gamesWeek: db.prepare('SELECT game, COUNT(*) n FROM plays WHERE created_at >= ? GROUP BY game ORDER BY n DESC').all(t - 7 * DAY)
      .map((r) => ({ name: (GAMES.find((g) => g.id === r.game) || { name: r.game }).name, n: r.n })),
    celebrations: db.prepare('SELECT week_start, goal, pages, reached_at FROM celebrations ORDER BY week_start DESC LIMIT 8').all()
      .map((c) => ({ weekStart: c.week_start, goal: c.goal, pages: c.pages, reachedAt: c.reached_at }))
  };
}
// ---------------------------------------------------------------- Демо-достар (әкімшіге таныстыру үшін)
const BOT_REPLY = { 6: [6, 8], 7: [7, 6], 8: [14], 9: [9], 0: [14, 11], 1: [14, 5], 4: [14, 2], 10: [14, 0], 11: [14, 0], 2: [2, 12], 5: [14, 3], 12: [12, 0], 13: [13, 11], 14: [8, 0], 3: [5, 14] };
function botReply(botId, toId, phrase) {
  if (!isPreview(toId)) return;
  const opts = BOT_REPLY[phrase] || [0, 11, 14, 2];
  const pick = opts[Math.floor(Math.random() * opts.length)];
  db.prepare('INSERT INTO reactions (from_user, to_user, phrase, story_id, created_at) VALUES (?, ?, ?, ?, ?)').run(botId, toId, pick, null, now());
}
// Демо-дос әр жолы әртүрлі ойнайды: кейде ұтады, кейде ұтылады
function botScore(game, theirs) {
  const max = MAX_SCORE[game] || 5;
  const r = Math.random();
  return Math.max(0, Math.min(max, r < 0.4 ? theirs - 1 - Math.floor(Math.random() * 2) : r < 0.7 ? theirs : theirs + 1));
}
const BOTS = [
  { key: 'demo:1', nick: 'Айгөлек (демо)', look: { type: 'girl', skin: '#F6D3B3', hair: '#2A1A12', hat: 'uki', coat: '#7B4BA8' }, parts: PART_IDS, books: 14, perfect: 4 },
  { key: 'demo:2', nick: 'Ерлан (демо)', look: { type: 'boy', skin: '#E8B98F', hair: '#2A1A12', hat: 'kalpak', coat: '#2F6DB0' }, parts: PART_IDS.slice(0, 6), books: 7, perfect: 1 },
  { key: 'demo:3', nick: 'Дана (демо)', look: { type: 'girl', skin: '#C98E63', hair: '#5A3420', hat: 'taqiya', coat: '#4F8A5B' }, parts: PART_IDS.slice(0, 3), books: 3, perfect: 0 }
];
function giveBooks(userId, n, perfect, offset) {
  const ids = db.prepare("SELECT id FROM stories WHERE status = 'published' ORDER BY sort, id LIMIT ? OFFSET ?").all(n, offset).map((r) => r.id);
  const t = now();
  ids.forEach((sid, i) => {
    const pts = i < perfect ? 100 : 60 + ((i * 13) % 35);
    db.prepare(`INSERT INTO progress (user_id, story_id, page, read_complete, in_progress, completed, attempts, best_points, best_at, completed_at, updated_at)
      VALUES (?, ?, 0, 1, 0, 1, 1, ?, ?, ?, ?) ON CONFLICT(user_id, story_id) DO NOTHING`).run(userId, sid, pts, t - (n - i) * 3600000, t - (n - i) * 3600000, t - (n - i) * 3600000);
  });
}
function seedDemo(previewId, mode, hash) {
  const ids = BOTS.map((b, bi) => {
    let r = db.prepare('SELECT id FROM users WHERE nick_key = ?').get(b.key);
    if (!r) {
      const ins = db.prepare('INSERT INTO users (nickname, nick_key, pass_hash, recovery_hash, created_at, preview) VALUES (?, ?, ?, ?, ?, 2)').run(b.nick, b.key, hash(), hash(), now());
      r = { id: Number(ins.lastInsertRowid) };
    }
    db.prepare('UPDATE users SET preview = 2, nickname = ?, avatar = ? WHERE id = ?').run(b.nick, JSON.stringify(b.look), r.id);
    db.prepare(`INSERT INTO homes (user_id, level, parts, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET level = excluded.level, parts = excluded.parts, updated_at = excluded.updated_at`).run(r.id, b.parts.length, JSON.stringify(b.parts), now());
    giveBooks(r.id, b.books, b.perfect, bi * 5);
    db.prepare("DELETE FROM ornaments WHERE user_id = ? AND kind = 'grant'").run(r.id);
    award(r.id, 'grant', 'demo', 60 * b.books);
    return r.id;
  });
  // Әкімші мен демо-достар арасындағы бұрынғы әрекет тазаланады, таныстыру әр жолы басынан басталады
  const all = [previewId, ...ids], inList = all.map(() => '?').join(',');
  for (const [tbl, a, b2] of [['invites', 'from_user', 'to_user'], ['reactions', 'from_user', 'to_user'], ['duels', 'from_user', 'to_user'], ['visits', 'host_id', 'guest_id']]) {
    db.prepare(`DELETE FROM ${tbl} WHERE ${a} IN (${inList}) AND ${b2} IN (${inList})`).run(...all, ...all);
  }
  db.prepare(`DELETE FROM blocks WHERE user_id IN (${inList}) AND blocked_id IN (${inList})`).run(...all, ...all);
  const t = now();
  db.prepare('INSERT INTO reactions (from_user, to_user, phrase, story_id, created_at) VALUES (?, ?, ?, ?, ?)').run(ids[0], previewId, 6, null, t - 60000);
  db.prepare('INSERT INTO reactions (from_user, to_user, phrase, story_id, created_at) VALUES (?, ?, ?, ?, ?)').run(ids[0], previewId, 12, null, t - 50000);
  db.prepare('INSERT INTO invites (from_user, to_user, created_at) VALUES (?, ?, ?)').run(ids[0], previewId, t - 40000);
  db.prepare("INSERT INTO duels (from_user, to_user, game, status, from_score, created_at, updated_at) VALUES (?, ?, 'asyq', 'open', 3, ?, ?)").run(ids[1], previewId, t - 30000, t - 30000);
  db.prepare('INSERT INTO visits (host_id, guest_id, created_at) VALUES (?, ?, ?)').run(previewId, ids[0], t - 20000); // Айгөлек әкімшінің үйінде қонақта
  // Әкімшінің өз сөресі: толық режимде 12 кітап, бос режимде жаңа бала сияқты таза
  if (mode === 'empty') { db.prepare('DELETE FROM progress WHERE user_id = ?').run(previewId); db.prepare('DELETE FROM attempts WHERE user_id = ?').run(previewId); }
  else giveBooks(previewId, 12, 3, 20);
  return ids;
}

// ---------------------------------------------------------------- Әкімшінің тексеру тіркелгісі
// mode 'full': үй толық, 11 ойын ашық. mode 'empty': үй бос, 3000 ою — үй тұрғызуды тексеру үшін.
const PREVIEW_NICK = 'Әкімші (тексеру)';
function ensurePreview(mode, hash) {
  return tx(() => {
    let u = db.prepare('SELECT id FROM users WHERE preview = 1 ORDER BY id LIMIT 1').get();
    if (!u) {
      const key = 'preview:admin';
      db.prepare('DELETE FROM users WHERE nick_key = ?').run(key);
      const r = db.prepare('INSERT INTO users (nickname, nick_key, pass_hash, recovery_hash, created_at, preview) VALUES (?, ?, ?, ?, ?, 1)')
        .run(PREVIEW_NICK, key, hash(), hash(), now());
      u = { id: Number(r.lastInsertRowid) };
    }
    const parts = mode === 'empty' ? [] : PART_IDS;
    db.prepare(`INSERT INTO homes (user_id, level, parts, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET level = excluded.level, parts = excluded.parts, updated_at = excluded.updated_at`)
      .run(u.id, parts.length, JSON.stringify(parts), now());
    db.prepare("DELETE FROM ornaments WHERE user_id = ? AND kind IN ('buy', 'grant')").run(u.id);
    award(u.id, 'grant', 'preview', Math.max(0, 3000 - balance(u.id)));
    seedDemo(u.id, mode, hash);
    return u.id;
  });
}

// ---------------------------------------------------------------- Әкімшіге баланың толық мәліметі
function ornLabel(o) {
  if (o.kind === 'buy') { const p = PARTS.find((x) => `part:${x.id}` === o.ref); return `Үйге орнатты: ${p ? p.name : o.ref.replace('part:', '')}`; }
  if (o.kind === 'story') { const t = storyTitle(o.ref.split(':')[0]); return `Ертегі нәтижесі: ${t || o.ref.split(':')[0]}`; }
  if (o.kind === 'grant') return 'Әкімші берді';
  return o.kind;
}
function adminUserDetail(userId) {
  const id = Number(userId);
  const nick = (uid) => { const r = db.prepare('SELECT nickname FROM users WHERE id = ?').get(uid); return r ? r.nickname : '—'; };
  const parts = homeParts(id);
  const ws = weekStart();
  const pagesSince = (t) => countSince("SELECT COUNT(*) n FROM ornaments WHERE user_id = ? AND kind = 'page' AND created_at >= ?", id, t);
  const phrase = (r) => phraseText(r.phrase, r.story_id) || PHRASES[r.phrase] || '';
  return {
    avatar: lookOf(id),
    parts: parts.map((p) => (PARTS.find((x) => x.id === p) || { name: p }).name),
    partsTotal: PARTS.length,
    games: gamesOpen(parts).map(gameName),
    balance: balance(id), earned: earnedTotal(id),
    pagesWeek: pagesSince(ws), pagesTotal: pagesSince(0),
    ledger: db.prepare("SELECT kind, ref, amount, created_at FROM ornaments WHERE user_id = ? AND amount <> 0 ORDER BY created_at DESC, id DESC LIMIT 40").all(id)
      .map((o) => ({ label: ornLabel(o), amount: o.amount, at: o.created_at })),
    plays: db.prepare('SELECT game, COUNT(*) n, MAX(created_at) last FROM plays WHERE user_id = ? GROUP BY game ORDER BY n DESC').all(id)
      .map((r) => ({ name: gameName(r.game), n: r.n, last: r.last })),
    playsToday: countSince('SELECT COUNT(*) n FROM plays WHERE user_id = ? AND created_at >= ?', id, dayStart()),
    phrasesSent: db.prepare('SELECT to_user, phrase, story_id, created_at FROM reactions WHERE from_user = ? ORDER BY created_at DESC LIMIT 40').all(id)
      .map((r) => ({ who: nick(r.to_user), text: phrase(r), at: r.created_at })),
    phrasesGot: db.prepare('SELECT from_user, phrase, story_id, created_at FROM reactions WHERE to_user = ? ORDER BY created_at DESC LIMIT 40').all(id)
      .map((r) => ({ who: nick(r.from_user), text: phrase(r), at: r.created_at })),
    invitesSent: db.prepare('SELECT to_user, status, created_at FROM invites WHERE from_user = ? ORDER BY created_at DESC LIMIT 30').all(id)
      .map((r) => ({ who: nick(r.to_user), status: r.status, at: r.created_at })),
    invitesGot: db.prepare('SELECT from_user, status, created_at FROM invites WHERE to_user = ? ORDER BY created_at DESC LIMIT 30').all(id)
      .map((r) => ({ who: nick(r.from_user), status: r.status, at: r.created_at })),
    visitsMade: db.prepare('SELECT host_id, created_at FROM visits WHERE guest_id = ? ORDER BY created_at DESC LIMIT 30').all(id)
      .map((r) => ({ who: nick(r.host_id), at: r.created_at })),
    visitsGot: db.prepare('SELECT guest_id, created_at FROM visits WHERE host_id = ? ORDER BY created_at DESC LIMIT 30').all(id)
      .map((r) => ({ who: nick(r.guest_id), at: r.created_at })),
    duels: db.prepare('SELECT * FROM duels WHERE from_user = ? OR to_user = ? ORDER BY updated_at DESC LIMIT 30').all(id, id).map((d) => {
      const mine = d.from_user === id;
      return { who: nick(mine ? d.to_user : d.from_user), game: gameName(d.game), started: mine, status: d.status, my: mine ? d.from_score : d.to_score, their: mine ? d.to_score : d.from_score, at: d.updated_at };
    }),
    blocked: db.prepare('SELECT blocked_id, created_at FROM blocks WHERE user_id = ? ORDER BY created_at DESC').all(id).map((r) => ({ who: nick(r.blocked_id), at: r.created_at })),
    blockedBy: db.prepare('SELECT user_id, created_at FROM blocks WHERE blocked_id = ? ORDER BY created_at DESC').all(id).map((r) => ({ who: nick(r.user_id), at: r.created_at }))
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
  AWARD, PARTS, GAMES, PHRASES, weekStart, weeklyGoal, setWeeklyGoal,
  awardPages, awardResult, awardBest, backfill, balance, buy, buyNext, village, home, markNotesSeen,
  invite, answerInvite, visit, react, block, chat, chats, duelCreate, duelScore, duelDecline, duels, commonGames, MAX_SCORE, adminStats, userVillage, adminUserDetail, ensurePreview, isPreview, goalInfo, startPlay, playsLeft, baige, setAvatar, LOOK
};

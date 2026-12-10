// Ертегі ауылы: деректер, батырмалар, парақшалар. 3D көрініс aul3d.js-те,
// ол тек WebGL бар құрылғыда жүктеледі. Жоқ болса, үйлер тізім болып шығады.
const $ = (id) => document.getElementById(id);
const short = (n) => String(n).replace(/ \d+$/, '');

async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (init.method !== 'GET') init.headers['X-Ertegi'] = '1';
  if (opts.json) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.json); }
  const r = await fetch(path, init);
  if (r.status === 401) { location.href = '/#/welcome'; throw new Error('auth'); }
  let data = {};
  try { data = await r.json(); } catch { /* бос жауап */ }
  if (!r.ok) { const e = new Error(data.error || 'Байланыс үзілді. Қайта көр.'); e.data = data; throw e; }
  return data;
}

// ------------------------------------------------------------ Хабар
let toastTimer = 0;
const toastQueue = [];
function toast(text, ms = 2600) { toastQueue.push([text, ms]); if (toastQueue.length === 1) nextToast(); }
function nextToast() {
  const item = toastQueue[0]; if (!item) return;
  const el = $('toast'); el.textContent = item[0]; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); setTimeout(() => { toastQueue.shift(); nextToast(); }, 250); }, item[1]);
}

// ------------------------------------------------------------ Күй
let V = null;          // /api/village жауабы
let view = null;       // 3D (болмаса null)
let current = null;    // ашық карточкадағы үй
let inside = null;     // ішіне кірген үй

function homeById(id) { return V.homes.find((h) => h.id === id); }

// ------------------------------------------------------------ Жоғарғы бөлік
function drawTop() {
  $('balance').textContent = `${V.me.balance} ою`;
  const g = V.goal, frac = Math.min(1, g.pages / g.goal);
  $('goalNum').textContent = `${g.pages} / ${g.goal} бет`;
  $('goalBar').setAttribute('aria-valuemax', String(g.goal));
  $('goalBar').setAttribute('aria-valuenow', String(Math.min(g.pages, g.goal)));
  $('goalFill').style.width = `${Math.round(frac * 100)}%`;
  $('goalText').textContent = g.reached
    ? 'Осы аптаның мақсаты орындалды! Ауылда той болды.'
    : `Бүкіл ауыл бірге оқиды. Тағы ${g.goal - g.pages} бет оқысақ, ауылда той болады!`;
  const c = V.celebration;
  if (c) {
    $('memory').hidden = false;
    const when = c.weekStart === g.weekStart ? 'Осы аптада' : 'Өткен аптада';
    $('memoryText').textContent = c.myPages
      ? `${when} ауылда той болды. Сен де ${c.myPages} бет оқып, үлес қостың!`
      : `${when} ауылда той болды. Келесі тойға сен де үлес қос!`;
  } else $('memory').hidden = true;
  if (view) { view.setGoal(frac); view.party(Boolean(g.reached)); }
}

// ------------------------------------------------------------ Үй карточкасы
function partsChips(level) {
  const box = $('cPartsList'); box.textContent = '';
  V.parts.forEach((p, i) => {
    const s = document.createElement('span'); s.className = 'part' + (i < level ? ' on' : ''); s.textContent = p.name; box.append(s);
  });
}
function reactButtons(box, ids, toId) {
  box.textContent = '';
  for (const i of ids) {
    const b = document.createElement('button'); b.className = 'react'; b.textContent = V.phrases[i];
    b.onclick = async () => {
      b.disabled = true;
      try { await api('/api/village/react', { method: 'POST', json: { to: toId, phrase: i } }); toast(`Жіберілді: «${V.phrases[i]}»`); if (view) view.floatText(toId, V.phrases[i]); }
      catch (e) { toast(e.message); }
      setTimeout(() => { b.disabled = false; }, 1500);
    };
    box.append(b);
  }
}
function openCard(h) {
  current = h;
  $('cName').textContent = h.me ? 'Менің үйім' : h.nickname;
  $('cSub').textContent = h.me ? h.nickname : (h.level >= 10 ? 'Үйі толық дайын!' : `${h.level} бөлігі салынған`);
  $('cStories').textContent = h.stories; $('cPoints').textContent = h.points; $('cParts').textContent = `${h.level}/10`;
  partsChips(h.level);
  $('cMine').hidden = !h.me; $('reacts').hidden = h.me; $('cBlock').hidden = h.me;
  $('cBlock').textContent = 'Бұғаттау'; $('cBlock').dataset.sure = '';
  if (h.me) drawBuy(); else reactButtons($('reacts'), [0, 1, 2], h.id);
  const canEnter = h.level >= 4 && (h.me || V.me.level >= 4);
  $('cEnter').hidden = !canEnter;
  $('cEnter').textContent = h.me ? 'Үйіме кіру' : 'Қонаққа бару';
  $('cNote').textContent = h.me
    ? 'Ою жинау: оқылған бет — 1, дұрыс жауап — 3, жақсы ауызша жауап — 5, ертегіні аяқтау — 5.'
    : (h.level >= 4 && V.me.level < 4 ? 'Қонаққа бару үшін өз үйіңе туырлық орнат.' : 'Балалар тек дайын сөздермен сөйлеседі: еркін чат жоқ.');
  const card = $('card'); card.classList.add('open'); card.setAttribute('aria-hidden', 'false');
  $('hint').classList.add('gone');
}
function closeCard() { current = null; const c = $('card'); c.classList.remove('open'); c.setAttribute('aria-hidden', 'true'); }
function drawBuy() {
  const next = V.me.next, buy = $('cBuy'), read = $('cRead');
  if (!next) { buy.hidden = true; read.hidden = true; return; }
  buy.hidden = false;
  if (V.me.balance >= next.cost) {
    buy.disabled = false; buy.textContent = `${cap(next.name)} орнату · ${next.cost} ою`; read.hidden = true;
  } else {
    buy.disabled = true; buy.textContent = `${cap(next.name)}: ${next.cost} ою керек`;
    read.hidden = false; read.textContent = `Тағы ${next.cost - V.me.balance} ою жина: ертегі оқы →`;
  }
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

$('cBuy').onclick = async () => {
  $('cBuy').disabled = true;
  try {
    const r = await api('/api/village/buy', { method: 'POST' });
    V.me.level = r.level; V.me.balance = r.balance; V.me.next = V.parts[r.level] || null;
    const mine = homeById(V.me.id); mine.level = r.level;
    if (view) view.rebuildHome(mine);
    drawTop(); openCard(mine); drawFlat();
    toast(r.level >= 10 ? 'Киіз үйің толық дайын! Түтіні шығып тұр.' : `${cap(r.part)} орнатылды!`);
  } catch (e) { toast(e.message); drawBuy(); }
};
$('cClose').onclick = closeCard;
$('cBlock').onclick = async () => {
  const b = $('cBlock');
  if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Растау: бұғаттау'; return; }
  try {
    await api('/api/village/block', { method: 'POST', json: { id: current.id } });
    toast('Бұғатталды. Бұл бала саған енді жаза алмайды.');
    closeCard(); await load();
  } catch (e) { toast(e.message); }
};
$('cEnter').onclick = () => { if (current) enterHome(current.id); };

// ------------------------------------------------------------ Үйдің іші
async function enterHome(id) {
  let h;
  try { h = await api(`/api/village/homes/${id}`); } catch (e) { toast(e.message); return; }
  inside = h; closeCard();
  document.body.classList.add('in-home');
  for (const el of ['top', 'dock', 'hint', 'flat']) $(el).hidden = true;
  $('homeTop').hidden = false; $('homeBottom').hidden = false;
  $('hTitle').textContent = h.me ? 'Менің үйім' : `${short(h.nickname)} үйі`;
  $('hSub').textContent = `${h.books.length} кітап · ${h.level}/10 бөлік`;
  $('hInfo').textContent = h.guests.length
    ? `Қонақтар: ${h.guests.map(short).join(', ')}`
    : (h.me ? 'Достарыңды шақыр: дастарқан жайылады.' : 'Сен қонақсың! Үй иесіне жылы сөз қалдыр.');
  $('hOwn').hidden = !h.me; $('hGuest').hidden = h.me;
  if (!h.me) reactButtons($('hReacts'), [3, 1, 4], h.id);
  if (view) view.enterHome(h); else showBooks();
}
function exitHome() {
  inside = null; document.body.classList.remove('in-home');
  $('homeTop').hidden = true; $('homeBottom').hidden = true; $('top').hidden = false;
  if (view) { $('dock').hidden = false; view.exitHome(); } else { $('flat').hidden = false; $('dock').hidden = false; }
}
$('hExit').onclick = exitHome;

function showBooks() {
  const h = inside; if (!h) return;
  $('infoTitle').textContent = h.me ? 'Менің кітап сөрем' : `${short(h.nickname)} оқыған ертегілер`;
  $('infoNote').textContent = h.books.length ? 'Әр оқылған ертегі сөреге бір кітап болып қосылады.' : 'Сөре әлі бос. Ертегі оқысаң, кітап қосылады!';
  const ul = $('infoList'); ul.textContent = '';
  for (const b of h.books) {
    const li = document.createElement('li'); const t = document.createElement('span'); t.textContent = b.title;
    const p = document.createElement('b'); p.textContent = `${b.points} ұпай`; li.append(t, p); ul.append(li);
  }
  openSheet('infoSheet');
}
$('hBooks').onclick = showBooks; $('hBooks2').onclick = showBooks;
$('infoClose').onclick = () => closeSheet('infoSheet');

// ------------------------------------------------------------ Шақыру
let picks = new Set();
$('hInvite').onclick = () => {
  picks = new Set(); $('invErr').hidden = true; $('invSend').disabled = true;
  const box = $('invList'); box.textContent = '';
  const others = V.homes.filter((h) => !h.me);
  if (!others.length) {
    const p = document.createElement('p'); p.className = 'note'; p.textContent = 'Ауылда әзірге басқа бала жоқ.'; box.append(p);
  }
  for (const h of others) {
    const b = document.createElement('button'); b.className = 'pick'; b.type = 'button'; b.setAttribute('aria-pressed', 'false');
    b.textContent = h.nickname;
    b.onclick = () => {
      if (picks.has(h.id)) picks.delete(h.id); else if (picks.size < 3) picks.add(h.id); else { toast('Үш дос таңдауға болады.'); return; }
      b.setAttribute('aria-pressed', String(picks.has(h.id))); $('invSend').disabled = !picks.size;
    };
    box.append(b);
  }
  openSheet('inviteSheet');
};
$('invCancel').onclick = () => closeSheet('inviteSheet');
$('invSend').onclick = async () => {
  $('invSend').disabled = true;
  try {
    const r = await api('/api/village/invite', { method: 'POST', json: { to: [...picks] } });
    closeSheet('inviteSheet');
    toast(`${r.sent.length} досыңа шақыру кетті! Олар ауылға кіргенде көреді.`);
  } catch (e) { $('invErr').textContent = e.message; $('invErr').hidden = false; $('invSend').disabled = false; }
};

// ------------------------------------------------------------ Парақшалар
function openSheet(id) { $(id).hidden = false; const f = $(id).querySelector('button:not([disabled])'); if (f) f.focus(); }
function closeSheet(id) { $(id).hidden = true; }
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const id of ['inviteSheet', 'infoSheet', 'askSheet']) if (!$(id).hidden) { closeSheet(id); return; }
  if (current) closeCard();
});

// Келген шақырулар: бірінен соң бірі сұралады
function askInvites(list) {
  const inv = list[0]; if (!inv) return;
  $('askTitle').textContent = `${short(inv.from)} сені қонаққа шақырды!`;
  $('askNote').textContent = 'Барсаң, оның дастарқанына отырасың.';
  const answer = async (accept) => {
    closeSheet('askSheet');
    try {
      const r = await api(`/api/village/invites/${inv.id}`, { method: 'POST', json: { accept } });
      if (accept && r.hostId) await enterHome(r.hostId);
    } catch (e) { toast(e.message); }
    if (!accept) askInvites(list.slice(1));
  };
  $('askYes').onclick = () => answer(true); $('askNo').onclick = () => answer(false);
  openSheet('askSheet');
}

// ------------------------------------------------------------ 3D жоқ кездегі тізім
function drawFlat() {
  if (view) return;
  const ul = $('flatList'); ul.textContent = '';
  for (const h of V.homes) {
    const li = document.createElement('li');
    const t = document.createElement('span'); t.textContent = h.me ? `Сен (${h.nickname})` : h.nickname;
    const b = document.createElement('button'); b.className = 'btn-line'; b.textContent = `${h.level}/10 · ашу`;
    b.onclick = () => openCard(h);
    li.append(t, b); ul.append(li);
  }
}

// ------------------------------------------------------------ Жүктеу
function hasWebGL() {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
async function load() {
  V = await api('/api/village');
  if (view) view.placeHomes(V.homes);
  drawTop(); drawFlat();
}
$('goMe').onclick = () => { const me = homeById(V.me.id); if (view) view.focusHome(me.id); openCard(me); };
$('goTree').onclick = () => { closeCard(); if (view) view.focusTree(); };
$('replay').onclick = () => { closeCard(); if (view) { view.replay(); showMemory(6000); } else showMemory(); };
function showMemory(delay = 0) {
  const c = V.celebration; if (!c) return;
  // Той көрсетіліп болған соң ашылады; бала басқа іспен айналысып жатса, ашылмайды
  if (delay) { setTimeout(() => { if (!inside && ['inviteSheet', 'infoSheet', 'askSheet'].every((id) => $(id).hidden)) showMemory(); }, delay); return; }
  $('infoTitle').textContent = 'Той естелігі';
  $('infoNote').textContent = `Ауыл бірге ${c.pages} бет оқыды (мақсат: ${c.goal}). Ең көп оқығандар:`;
  const ul = $('infoList'); ul.textContent = '';
  c.top.slice(0, 10).forEach((r, i) => {
    const li = document.createElement('li'); if (r.me) li.className = 'me';
    const t = document.createElement('span'); t.textContent = `${i + 1}. ${r.me ? 'Сен' : r.nickname}`;
    const p = document.createElement('b'); p.textContent = `${r.pages} бет`; li.append(t, p); ul.append(li);
  });
  openSheet('infoSheet');
}

(async function main() {
  try {
    if (hasWebGL()) {
      try {
        const mod = await import('./aul3d.js');
        view = mod.view;
        await Promise.race([
          mod.start({ onHome: openCard, onEmpty: closeCard, onShelf: showBooks, onTouch: () => $('hint').classList.add('gone') }),
          new Promise((r) => setTimeout(r, 4000))
        ]);
      } catch (e) { console.warn('3D ашылмады', e); view = null; }
    }
    if (!view) { $('flat').hidden = false; $('hint').hidden = true; $('scene').hidden = true; }
    await load();
    $('loading').hidden = true;
    // Той болған аптада бала бірінші кіргенде той өзі көрсетіледі
    const c = V.celebration;
    if (c && view) {
      const key = `aul-party-${c.weekStart}`;
      try { if (!localStorage.getItem(key)) { localStorage.setItem(key, '1'); view.replay(); if (!V.invites.length) showMemory(6000); } } catch { /* жеке режим */ }
    }
    for (const n of V.notes) toast(`${short(n.from)}: «${n.text}»`, 3200);
    if (V.invites.length) askInvites(V.invites);
  } catch (e) {
    if (e.message !== 'auth') { $('loading').textContent = 'Ауыл ашылмады. Бетті қайта жүктеп көр.'; }
  }
})();

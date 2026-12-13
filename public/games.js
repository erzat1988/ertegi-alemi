// Ертегі ауылының ұлттық ойындары. Әр ойын ауылдың үстіндегі терезеде ашылады.
// Ойын бастарда сервер күнделікті шекті тексереді (/api/village/play). Ойыннан ою берілмейді: ою тек оқудан жиналады.

let api, el, reduce, onLeft, look, nick, use3d, g3d = null, raf = 0, timers = [], gen = 0, duel = null;
const $ = (id) => document.getElementById(id);
const rnd = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function later(fn, ms) { const g = gen; timers.push(setTimeout(() => { if (g === gen) fn(); }, ms)); }
function stop() { gen++; cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers = []; }
function loop(fn) {
  const g = gen; let last = performance.now();
  const t = (now) => { if (g !== gen) return; const dt = Math.min(50, now - last); last = now; if (fn(dt, now) !== false) raf = requestAnimationFrame(t); };
  raf = requestAnimationFrame(t);
}

// ------------------------------------------------------------ Жұмбақтар (өз жұмбақтарымыз: сипаттама → жауап)
const RIDDLES = [
  ['Қыста жауады, аппақ әрі суық. Күн жылыса, ериді.', 'Қар', 'Жаңбыр', 'Тұман'],
  ['Түнде аспанда жарқырайды. Кейде домалақ, кейде орақ сияқты.', 'Ай', 'Күн', 'Бұлт'],
  ['Жапырағы бар, бірақ ағаш емес. Тілі жоқ, бірақ ертегі айтып береді.', 'Кітап', 'Қағаз', 'Қалам'],
  ['Екі ішегі бар, шертсең, ән салады.', 'Домбыра', 'Қобыз', 'Сыбызғы'],
  ['Шөлде жүреді, екі өркеші бар, шөлге шыдамды.', 'Түйе', 'Жылқы', 'Сиыр'],
  ['Құйрығы ұзын, түсі қызыл, айлакер. Ертегілерде жиі алдайды.', 'Түлкі', 'Қасқыр', 'Қоян'],
  ['Құлағы ұзын, секіріп жүреді, сәбізді жақсы көреді.', 'Қоян', 'Тиін', 'Кірпі'],
  ['Арқасы тікенді, қорықса, доп сияқты бүрісіп қалады.', 'Кірпі', 'Тасбақа', 'Тышқан'],
  ['Үйін арқасына көтеріп, асықпай жүреді.', 'Тасбақа', 'Қоян', 'Түлкі'],
  ['Жаңбырдан кейін аспанда түрлі-түсті доға болып шығады.', 'Кемпірқосақ', 'Жұлдыз', 'Найзағай'],
  ['Киіз үйдің төбесіндегі дөңгелек. Ол арқылы аспан көрінеді.', 'Шаңырақ', 'Уық', 'Кереге'],
  ['Киіз үйдің торға ұқсаған қабырғасы. Жиылады да, жайылады.', 'Кереге', 'Шаңырақ', 'Есік'],
  ['Таңертең шығып, кешке батады. Жылу мен жарық береді.', 'Күн', 'Ай', 'Жұлдыз'],
  ['Суда тұрады, денесі қабыршақты, аяғы жоқ.', 'Балық', 'Үйрек', 'Бақа'],
  ['Күндіз ұйықтайды, түнде аң аулайды. Көзі үлкен, «үһү» дейді.', 'Үкі', 'Бүркіт', 'Қарға'],
  ['Жеті күн бірге жүреді. Бұл не?', 'Апта', 'Ай', 'Жыл'],
  ['Ыстық шайды осыған құйып ішеміз.', 'Кесе', 'Табақ', 'Қасық'],
  ['Қамырдан жасайды, майға қуырады, дастарқанға қояды.', 'Бауырсақ', 'Сүт', 'Ірімшік'],
  ['Ағаштан ағашқа секіріп жүреді, жаңғақ жинайды.', 'Тиін', 'Тышқан', 'Кірпі'],
  ['Аспанда мамықтай жүзеді, кейде жаңбыр жаудырады.', 'Бұлт', 'Қар', 'Тұман'],
  ['Шөлдегенде ішеміз, қолымызды да онымен жуамыз.', 'Су', 'Сүт', 'Шай'],
  ['Жапырағы ине сияқты, қыста да жасыл болып тұрады.', 'Шырша', 'Терек', 'Қайың'],
  ['Әріптерді осыдан үйренеміз, оқуды одан бастаймыз.', 'Әліппе', 'Дәптер', 'Сөздік'],
  ['Жылқының баласы кім?', 'Құлын', 'Бота', 'Қозы'],
  ['Түйенің баласы кім?', 'Бота', 'Құлын', 'Лақ'],
  ['Қойдың баласы кім?', 'Қозы', 'Лақ', 'Бұзау'],
  ['Сиырдың баласы кім?', 'Бұзау', 'Құлын', 'Қозы'],
  ['Көкте қалықтайды, көзі өткір, аңшыға серік болады.', 'Бүркіт', 'Торғай', 'Қарлығаш'],
  ['Түнде аспанда жымыңдайды, саны көп, санап бітіре алмайсың.', 'Жұлдыз', 'Ай', 'Бұлт'],
  ['Ащы да емес, тәтті де емес. Таудан ағып, теңізге құяды.', 'Өзен', 'Көл', 'Құдық']
];
const riddleDeck = () => shuffle(RIDDLES).map(([q, a, b, c]) => ({ q, right: a, opts: shuffle([a, b, c]) }));

// ------------------------------------------------------------ Ортақ терезе
function frame(game, rules) {
  const box = $('gameIn'); box.textContent = '';
  box.append(el('h2', null, game.name, { id: 'gTitle' }));
  if (duel) box.append(el('p', 'duel-banner', duel.label));
  box.append(el('p', 'note', rules));
  const stage = el('div', 'g-stage'); const status = el('p', 'q-note', '', { 'aria-live': 'polite' });
  const acts = el('div', 'g-acts'); const foot = el('div', 'two');
  box.append(stage, status, acts, foot);
  foot.append(el('button', 'btn-line', 'Ауылға қайту', { on: close }));
  return { stage, status: (t) => { status.textContent = t; }, acts, foot };
}
function close() { stop(); if (g3d) g3d.disposeAll(); $('game').hidden = true; document.body.classList.remove('busy'); }
function finish(f, game, text, score = 0) {
  f.status(duel ? `Сенің ұпайың: ${score}.` : text); // досымен ойында Қарлығашпен есеп емес, өз ұпайың маңызды
  f.acts.textContent = '';
  if (duel) {
    // Досымен ойын: бір-ақ рет ойналады, ұпай серверге кетеді де, нәтиже көрсетіледі
    const d = duel; duel = null;
    const res = el('p', 'duel-res', 'Жіберіліп жатыр…', { 'aria-live': 'polite' });
    f.stage.after(res);
    Promise.resolve(d.onScore(score)).then((msg) => { res.textContent = msg; }).catch((e) => { res.textContent = e.message || 'Байланыс үзілді.'; });
    f.foot.querySelector('button').focus();
    return;
  }
  const again = el('button', 'btn-main', 'Тағы ойнау', { on: () => start(game) });
  f.foot.prepend(again);
  again.focus();
}

// 3D нұсқа (WebGL бар құрылғыда): нағыз ереже мен қозғалыс. Болмаса, жеңіл 2D нұсқа.
async function load3d() {
  if (!use3d) return null;
  if (g3d) return g3d;
  try {
    g3d = await import('./games3d.js');
    g3d.init({ el, reduce, frame, finish, loop, later, stop, riddleDeck, shuffle, rnd, api, get look() { return look; }, get nick() { return nick; } });
  } catch (e) { console.warn('3D ойындар ашылмады', e); g3d = null; use3d = false; }
  return g3d;
}

async function start(game) {
  stop(); if (g3d) g3d.disposeAll();
  $('game').hidden = false; document.body.classList.add('busy');
  const box = $('gameIn'); box.textContent = '';
  box.append(el('h2', null, game.name, { id: 'gTitle' }), el('p', 'note', 'Ойын ашылып жатыр…'));
  let r;
  try { r = await api('/api/village/play', { json: { game: game.id } }); }
  catch (e) {
    box.textContent = '';
    box.append(el('h2', null, game.name, { id: 'gTitle' }), el('p', 'q-note', e.message));
    if (e.data && e.data.code === 'limit' && onLeft) onLeft(0);
    box.append(el('button', 'btn-line', 'Ауылға қайту', { on: close }));
    return;
  }
  if (onLeft) onLeft(r.left);
  const m = await load3d();
  if (m && m.GAMES3D[game.id]) { try { await m.GAMES3D[game.id](game, r.left); return; } catch (e) { console.warn('3D ойын қатесі, 2D нұсқа ашылады', e); stop(); m.disposeAll(); } }
  (GAMES[game.id] || GAMES.asyq)(game, r.left);
}

export function playGame(game, ctx) {
  ({ api, el, reduce, onLeft, look, nick } = ctx); use3d = ctx.use3d !== false && use3d !== false;
  duel = ctx.duel || null; // { label, onScore(score) → нәтиже мәтіні }
  return start(game);
}

// ------------------------------------------------------------ Ойындар
const GAMES = {
  // Асық ату: белгі жасыл тұсқа келгенде «Ату!»
  asyq(game) {
    const f = frame(game, 'Белгі жасыл тұсқа келгенде «Ату!» батырмасын бас. 5 рет атасың.');
    const row = el('div', 'asyqs'); for (let i = 0; i < 5; i++) row.append(el('i'));
    const pw = el('div', 'power', null, { 'aria-hidden': 'true' }); const mk = el('span'); pw.append(mk);
    f.stage.append(row, pw);
    const shoot = el('button', 'btn-main', 'Ату!'); f.acts.append(shoot);
    let x = 0, dir = 1, shots = 5, won = 0;
    const speed = reduce ? 0.00035 : 0.0007;
    f.status('Атуға 5 сақа қалды');
    loop((dt) => { x += dir * speed * dt; if (x > 1 || x < 0) { dir = -dir; x = Math.max(0, Math.min(1, x)); } mk.style.left = `calc(${x * 100}% - 4px)`; });
    shoot.focus();
    shoot.onclick = () => {
      if (!shots) return;
      shots--;
      const hit = x > 0.38 && x < 0.62;
      if (hit) { const a = row.querySelector('i:not(.out)'); if (a) { a.classList.add('out'); won++; } }
      f.status(hit ? `Тиді! ${won} асық ұттың.` : 'Сәл ғана жетпеді. Тағы көр!');
      if (!shots) { stop(); finish(f, game, won ? `Ойын бітті: ${won} асық ұттың!` : 'Ойын бітті. Келесі жолы міндетті түрде тигізесің!', won); }
    };
  },

  // Бес тас: тас ауада тұрғанда жердегі тастарды жина
  bestas(game) {
    const f = frame(game, 'Тасты жоғары лақтыр. Ол жерге түскенше жердегі тастарды керек санын бас. 4 айналым: 1, 2, 3, 4 тас.');
    const sky = el('div', 'bt-sky'); const air = el('i', 'bt-air'); sky.append(air);
    const ground = el('div', 'bt-ground'); const bar = el('div', 'bar g-time'); const barIn = el('span'); bar.append(barIn);
    f.stage.append(sky, bar, ground);
    let round = 1, wins = 0, need = 0, got = 0, flying = false;
    const toss = el('button', 'btn-main', 'Тасты лақтыр'); f.acts.append(toss);
    const setGround = () => {
      ground.textContent = '';
      for (let i = 0; i < 4; i++) {
        const s = el('button', 'bt-stone', null, { 'aria-label': `${i + 1}-тас` });
        s.onclick = () => {
          if (!flying || s.classList.contains('taken') || got >= need) return;
          s.classList.add('taken'); got++;
          f.status(`Жинадың: ${got} / ${need}`);
        };
        ground.append(s);
      }
    };
    const next = () => {
      if (round > 4) { finish(f, game, wins === 4 ? 'Керемет! Төрт айналымның бәрін ұттың!' : `Ойын бітті: 4 айналымның ${wins}-ін ұттың.`, wins); return; }
      need = round; got = 0; setGround(); toss.disabled = false; air.className = 'bt-air';
      f.status(`${round}-айналым: тас ауада тұрғанда ${need} тас жина.`); toss.focus();
    };
    toss.onclick = () => {
      if (flying) return;
      flying = true; toss.disabled = true;
      const T = (reduce ? 3600 : 2600) + round * 250; let t = 0;
      air.classList.add('up');
      loop((dt) => {
        t += dt; const k = Math.min(1, t / T);
        barIn.style.width = `${(1 - k) * 100}%`;
        if (!reduce) air.style.transform = `translateY(${-90 * Math.sin(Math.PI * k)}px)`;
        if (got >= need || k >= 1) {
          flying = false; air.style.transform = '';
          const ok = got >= need; if (ok) wins++;
          f.status(ok ? `${round}-айналым: тасты ұстап алдың!` : `${round}-айналым: тас жерге түсіп кетті. Келесіде үлгересің!`);
          round++; later(next, 1300); return false;
        }
      });
    };
    next();
  },

  // Сақина салу: сақина қай алақанда екенін бақыла
  saqina(game) {
    const f = frame(game, 'Сақина бір алақанға жасырылады. Алақандар орын ауыстырады. Сақина қайсысында? 5 айналым.');
    const row = el('div', 'sq-row'); f.stage.append(row);
    const N = 3; let round = 1, score = 0, ring = 0, pos = [0, 1, 2], hands = [];
    const place = () => hands.forEach((h, i) => { h.style.left = `${pos[i] * 33.33}%`; });
    const build = () => {
      row.textContent = ''; hands = [];
      for (let i = 0; i < N; i++) {
        const h = el('button', 'sq-hand', '✋', { 'aria-label': 'Алақан' });
        h.disabled = true; row.append(h); hands.push(h);
      }
      pos = [0, 1, 2]; place();
    };
    const play = () => {
      if (round > 5) { finish(f, game, `Ойын бітті: 5 айналымның ${score}-інде таптың!`, score); return; }
      build(); ring = rnd(N);
      hands[ring].textContent = '💍'; hands[ring].classList.add('glow');
      f.status(`${round}-айналым: сақина осында. Бақылап тұр!`);
      const swaps = 2 + round; const step = reduce ? 1100 : 750;
      later(() => {
        hands[ring].textContent = '✋'; hands[ring].classList.remove('glow');
        let k = 0;
        const swap = () => {
          if (k >= swaps) {
            hands.forEach((h) => h.classList.remove('moving'));
            f.status('Сақина қай алақанда? Басып көр.');
            hands.forEach((h, i) => { h.disabled = false; h.onclick = () => pick(i); });
            hands[0].focus();
            return;
          }
          const a = rnd(N); let b = rnd(N - 1); if (b >= a) b++;
          const ia = pos.indexOf(a), ib = pos.indexOf(b);
          hands.forEach((h) => h.classList.remove('moving'));
          hands[ia].classList.add('moving'); hands[ib].classList.add('moving');
          [pos[ia], pos[ib]] = [pos[ib], pos[ia]]; place();
          k++; later(swap, step);
        };
        swap();
      }, 1300);
    };
    const pick = (i) => {
      hands.forEach((h) => { h.disabled = true; });
      hands[ring].textContent = '💍'; hands[ring].classList.add('glow');
      const ok = i === ring; if (ok) score++;
      f.status(ok ? 'Таптың! Көзің өткір екен.' : 'Сақина басқа алақанда екен.');
      round++; later(play, 1400);
    };
    play();
  },

  // Тоғызқұмалақ (жеңіл түрі): 9 отау, әрқайсысында 5 құмалақ, тұздық жоқ
  togyz(game) {
    const f = frame(game, 'Жеңіл түрі: әр отауда 5 құмалақ. Өз отауыңды басып жүр. Соңғы құмалақ Қарлығаштың отауына түсіп, ондағы сан жұп болса, бәрін қазаныңа аласың. Қазанға 45-тен көп жинаған жеңеді.');
    const P = 9, START = 5, WIN = P * START; // барлығы 90, жеңіс > 45
    const b = { me: Array(P).fill(START), op: Array(P).fill(START), kMe: 0, kOp: 0 };
    let turn = 'me', over = false;
    const board = el('div', 'tg-board'); const colOp = el('div', 'tg-col op'); const colMe = el('div', 'tg-col me');
    const kz = el('div', 'tg-kazan');
    colOp.append(el('small', 'tg-head', 'Қарлығаш ↑')); colMe.append(el('small', 'tg-head', 'Сен ↓'));
    board.append(colOp, colMe); f.stage.append(kz, board);
    const meBtns = [], opCells = [];
    for (let i = 0; i < P; i++) {
      const c = el('div', 'tg-pit'); opCells.push(c);
      const m = el('button', 'tg-pit mine'); m.onclick = () => move('me', i); meBtns.push(m);
    }
    // Құмалақ жүрісі: менің 1→9 отауым (жоғарыдан төмен), сосын Қарлығаштың 1→9 отауы (төменнен жоғары)
    for (let i = 0; i < P; i++) colMe.append(meBtns[i]);
    for (let i = P - 1; i >= 0; i--) colOp.append(opCells[i]);
    const draw = (last) => {
      kz.innerHTML = '';
      kz.append(el('span', null, `Қарлығаш: ${b.kOp}`), el('b', null, `Сенің қазаның: ${b.kMe}`));
      for (let i = 0; i < P; i++) {
        meBtns[i].textContent = b.me[i]; meBtns[i].setAttribute('aria-label', `Сенің ${i + 1}-отауың: ${b.me[i]} құмалақ`);
        meBtns[i].disabled = over || turn !== 'me' || !b.me[i];
        meBtns[i].classList.toggle('last', last === `me${i}`);
        opCells[i].textContent = b.op[i]; opCells[i].setAttribute('aria-label', `Қарлығаштың ${i + 1}-отауы: ${b.op[i]}`);
        opCells[i].classList.toggle('last', last === `op${i}`);
      }
    };
    const sow = (side, i) => {
      const arr = (x) => (x === 'me' ? b.me : b.op);
      const own = arr(side);
      let n = own[i]; own[i] = 0;
      if (n > 1) { own[i] = 1; n--; } // бірінші құмалақ өз отауында қалады
      let s = side, j = i;
      while (n > 0) { j++; if (j >= P) { j = 0; s = s === 'me' ? 'op' : 'me'; } arr(s)[j]++; n--; }
      let captured = 0;
      if (s !== side && arr(s)[j] % 2 === 0) { captured = arr(s)[j]; arr(s)[j] = 0; }
      if (side === 'me') b.kMe += captured; else b.kOp += captured;
      return { last: `${s}${j}`, captured };
    };
    const end = () => {
      over = true; draw();
      const rest = (a) => a.reduce((x, y) => x + y, 0);
      b.kMe += rest(b.me); b.kOp += rest(b.op); b.me.fill(0); b.op.fill(0); draw();
      const text = b.kMe > b.kOp ? `Жеңдің! Сенің қазаның: ${b.kMe}, Қарлығашта: ${b.kOp}.` : b.kMe === b.kOp ? `Тең түстіңдер: ${b.kMe} : ${b.kOp}.` : `Бұл жолы Қарлығаш жеңді: ${b.kOp} : ${b.kMe}. Тағы көр!`;
      finish(f, game, text, b.kMe);
    };
    const check = () => {
      if (b.kMe > WIN / 2 || b.kOp > WIN / 2) { end(); return true; }
      const side = turn === 'me' ? b.me : b.op;
      if (!side.some((x) => x)) { end(); return true; }
      return false;
    };
    const aiMove = () => {
      // Қарлығаш: көп құмалақ алатын жүрісті таңдайды, болмаса кездейсоқ
      let best = -1, bestI = [];
      for (let i = 0; i < P; i++) {
        if (!b.op[i]) continue;
        const save = JSON.stringify(b); const r = sow('op', i); Object.assign(b, JSON.parse(save));
        if (r.captured > best) { best = r.captured; bestI = [i]; } else if (r.captured === best) bestI.push(i);
      }
      return bestI[rnd(bestI.length)];
    };
    function move(side, i) {
      if (over || turn !== side) return;
      const r = sow(side, i);
      turn = side === 'me' ? 'op' : 'me';
      draw(r.last);
      if (side === 'me') f.status(r.captured ? `Жарайсың! ${r.captured} құмалақ қазаныңа түсті.` : 'Қарлығаш ойланып жатыр…');
      else f.status(r.captured ? `Қарлығаш ${r.captured} құмалақ алды. Сенің кезегің.` : 'Сенің кезегің.');
      if (check()) return;
      if (turn === 'op') later(() => move('op', aiMove()), reduce ? 500 : 900);
    }
    draw(); f.status('Сенің кезегің: өз отауыңды бас (оң жақ баған).');
  },

  // Алтыбақан: тербеліп, жұмбақ шеш
  altybaqan(game) {
    const f = frame(game, 'Алтыбақанда тербеліп отырып, 5 жұмбақ шеш. Дұрыс шешкен сайын алтыбақан биіктей түседі.');
    const sw = el('div', 'ab-wrap', null, { 'aria-hidden': 'true' }); const seat = el('div', 'ab-swing'); seat.append(el('i')); sw.append(seat);
    const q = el('p', 'g-q'); const opts = el('div', 'g-opts');
    f.stage.append(sw, q, opts);
    const deck = riddleDeck().slice(0, 5); let k = 0, score = 0, amp = 8, t = 0;
    if (!reduce) loop((dt) => { t += dt; seat.style.transform = `rotate(${amp * Math.sin(t / 520)}deg)`; });
    const ask = () => {
      if (k >= deck.length) { finish(f, game, score === 5 ? 'Бес жұмбақтың бәрін шештің! Нағыз шешен екенсің.' : `Ойын бітті: 5 жұмбақтың ${score}-ін шештің.`, score); q.textContent = ''; opts.textContent = ''; return; }
      const r = deck[k];
      q.textContent = `${k + 1}-жұмбақ: ${r.q}`; opts.textContent = '';
      f.status(`Шешкен жұмбақ: ${score}`);
      r.opts.forEach((o) => opts.append(el('button', 'g-opt', o, { on: (e) => {
        opts.querySelectorAll('button').forEach((x) => { x.disabled = true; if (x.textContent === r.right) x.classList.add('ok'); });
        const ok = o === r.right; if (ok) { score++; amp = Math.min(34, amp + 6); } else e.target.classList.add('no');
        f.status(ok ? 'Дұрыс! Алтыбақан биіктеді.' : `Жауабы: ${r.right}.`);
        k++; later(ask, 1300);
      } })));
      opts.querySelector('button').focus();
    };
    ask();
  },

  // Арқан тартыс: батырманы жылдам бас
  arqan(game) {
    const f = frame(game, 'Батырманы жылдам басып, арқанды өз жағыңа (оңға) тарт. Белгі оң жақ сызыққа жетсе, жеңесің. 20 секунд.');
    const rope = el('div', 'aq-rope', null, { 'aria-hidden': 'true' }); const mk = el('i'); rope.append(el('span', 'l', 'Қарлығаш'), mk, el('span', 'r', 'Сен'));
    f.stage.append(rope);
    const pull = el('button', 'btn-main big', 'Тарт!'); f.acts.append(pull);
    let p = 0, t = 0, started = false, done = false;
    const T = 20000;
    const draw = () => { mk.style.left = `calc(${50 + p * 45}% - 10px)`; };
    const end = (text) => { done = true; stop(); pull.disabled = true; finish(f, game, text, p >= 1 ? 3 : p > 0 ? 2 : p > -1 ? 1 : 0); };
    pull.onclick = () => {
      if (done) return;
      p = Math.min(1, p + 0.06); draw();
      if (!started) {
        started = true; f.status('Тарт! Тарт!');
        loop((dt) => {
          t += dt; p -= dt * (0.00009 + t * 0.000000002); draw();
          if (p >= 1) { end('Жеңдің! Арқанды өз жағыңа тартып алдың!'); return false; }
          if (p <= -1) { end('Бұл жолы Қарлығаш күштірек болды. Тағы көр!'); return false; }
          if (t >= T) { end(p > 0 ? 'Уақыт бітті: сен озып тұрсың, жеңдің!' : 'Уақыт бітті: Қарлығаш сәл озып кетті.'); return false; }
          f.status(`Қалған уақыт: ${Math.ceil((T - t) / 1000)} с`);
        });
      }
      if (p >= 1) end('Жеңдің! Арқанды өз жағыңа тартып алдың!');
    };
    draw(); f.status('Батырманы басқанда ойын басталады.'); pull.focus();
  },

  // Жамбы ату: қозғалып тұрған нысанаға тигіз
  zhamby(game) {
    const f = frame(game, 'Жамбы ағашта ілулі, жел оны тербетіп тұр. Ол ортадағы сызыққа келгенде «Ат!» бас. 5 жебе.');
    const field = el('div', 'zh-field', null, { 'aria-hidden': 'true' }); const tg = el('div', 'zh-target'); tg.append(el('i'));
    field.append(el('b', 'zh-aim'), tg); f.stage.append(field);
    const shoot = el('button', 'btn-main', 'Ат!'); f.acts.append(shoot);
    let t = 0, x = 0, arrows = 5, pts = 0;
    const sp = reduce ? 0.0011 : 0.0019;
    loop((dt) => { t += dt; x = Math.sin(t * sp) * 0.9 + Math.sin(t * sp * 2.3) * 0.1; tg.style.left = `calc(${50 + x * 42}% - 26px)`; });
    f.status('Жебе: 5 · ұпай: 0');
    shoot.onclick = () => {
      if (!arrows) return;
      arrows--;
      const d = Math.abs(x);
      const got = d < 0.06 ? 10 : d < 0.16 ? 5 : d < 0.3 ? 2 : 0;
      pts += got;
      field.classList.remove('hit'); void field.offsetWidth; if (got) field.classList.add('hit');
      f.status(`${got === 10 ? 'Дәл ортасына тиді! +10' : got ? `Тиді! +${got}` : 'Жебе жанынан өтіп кетті.'} · Жебе: ${arrows} · ұпай: ${pts}`);
      if (!arrows) { stop(); finish(f, game, pts >= 30 ? `Мерген екенсің! ${pts} ұпай.` : `Ойын бітті: ${pts} ұпай. Тағы көр!`, Math.round(pts / 10)); }
    };
    shoot.focus();
  },

  // Бәйге: жылдамдықты осы аптада оқылған беттер шешеді
  async baige(game) {
    const f = frame(game, 'Бәйге аттарының жылдамдығын осы аптада (дүйсенбіден бастап) оқылған беттер шешеді. Көп оқысаң, атың озады!');
    f.status('Аттар сапқа тұрып жатыр…');
    let d;
    try { d = await api('/api/village/baige'); } catch (e) { f.status(e.message); return; }
    const riders = [{ name: 'Сенің атың', pages: d.me.pages, me: true }, ...d.riders.map((r) => ({ name: r.nickname.replace(/^(\p{L}+ \p{L}+) [1-9]\d$/u, '$1'), pages: r.pages }))];
    const bots = [['Қарлығаштың тайы', 6], ['Ауылдың құла аты', 14], ['Жүйрік торы', 24]];
    for (const [n, p] of bots) if (riders.length < 4) riders.push({ name: n, pages: p });
    const max = Math.max(1, ...riders.map((r) => r.pages));
    riders.forEach((r) => { r.speed = 0.55 + 0.45 * (r.pages / max) + Math.random() * 0.04; });
    const track = el('div', 'bg-track');
    const lanes = riders.map((r) => {
      const lane = el('div', 'bg-lane' + (r.me ? ' me' : '')); const h = el('i', 'bg-horse', '🐎'); const lab = el('span', null, `${r.name} · ${r.pages} бет`);
      lane.append(lab, h); track.append(lane); return { r, h, x: 0 };
    });
    f.stage.append(track);
    const go = el('button', 'btn-main', 'Бәйгені бастау'); f.acts.append(go); go.focus();
    const result = () => {
      const order = lanes.slice().sort((a, b) => b.r.speed - a.r.speed);
      const place = order.findIndex((l) => l.r.me) + 1;
      const ahead = order[place - 2];
      const hint = place === 1 ? 'Бірінші келдің! Оқыған беттерің атыңа қанат бітірді.' : `${place}-орын. ${ahead ? `Тағы ${Math.max(1, ahead.r.pages - d.me.pages + 1)} бет оқысаң, озуың мүмкін!` : ''}`;
      finish(f, game, hint, 6 - place);
    };
    go.onclick = () => {
      go.disabled = true; f.status('Аттар шапты!');
      if (reduce) { lanes.forEach((l) => { l.h.style.left = `calc(${l.r.speed / Math.max(...riders.map((r) => r.speed)) * 88}%)`; }); result(); return; }
      loop((dt) => {
        let won = false;
        lanes.forEach((l) => { l.x = Math.min(1, l.x + dt * l.r.speed * 0.00016 * (0.9 + Math.random() * 0.2)); l.h.style.left = `${l.x * 88}%`; if (l.x >= 1) won = true; });
        if (won) { result(); return false; }
      });
    };
  },

  // Теңге алу: шауып келе жатып, теңге астыңа келгенде «Ил!»
  tenge(game) {
    const f = frame(game, 'Атың шауып келеді. Теңге аттың астына (сары белгіге) келгенде «Ил!» бас. 8 теңге.');
    const road = el('div', 'tn-road', null, { 'aria-hidden': 'true' }); road.append(el('b', 'tn-zone'), el('i', 'tn-rider', '🏇'));
    f.stage.append(road);
    const grab = el('button', 'btn-main', 'Ил!'); f.acts.append(grab);
    const coins = []; let spawned = 0, got = 0, passed = 0, t = 0, next = 400;
    const sp = reduce ? 0.00018 : 0.00028;
    const end = () => { stop(); grab.disabled = true; finish(f, game, got >= 6 ? `Шебер шабандоз! 8 теңгенің ${got}-ін ілдің.` : `Ойын бітті: 8 теңгенің ${got}-ін ілдің.`, got); };
    loop((dt) => {
      t += dt;
      if (spawned < 8 && t >= next) { const c = el('i', 'tn-coin'); road.append(c); coins.push({ c, x: 1.05 }); spawned++; next = t + (reduce ? 2200 : 1500) + rnd(700); }
      for (const o of coins) {
        if (o.done) continue;
        o.x -= dt * sp; o.c.style.left = `${o.x * 100}%`;
        if (o.x < 0.08) { o.done = true; o.c.remove(); passed++; f.status(`Ілгенің: ${got} · өтіп кетті: ${passed - got}`); }
      }
      if (spawned === 8 && coins.every((o) => o.done)) { end(); return false; }
    });
    grab.onclick = () => {
      const o = coins.find((c) => !c.done && c.x > 0.15 && c.x < 0.29);
      if (o) { o.done = true; got++; passed++; o.c.classList.add('got'); later(() => o.c.remove(), 400); f.status(`Ілдің! Ілгенің: ${got}`); }
      else f.status('Ерте немесе кеш болды. Теңге сары белгіге келгенде бас!');
    };
    f.status('Дайын бол!'); grab.focus();
  },

  // Жұмбақ айтыс: Қарлығашпен кезектесіп
  aitys(game) {
    const f = frame(game, 'Айтыс: сен бір жұмбақ шешесің, сосын Қарлығаш шешеді. 4 айналым. Кім көп шешсе, сол жеңеді.');
    const sc = el('div', 'tg-kazan'); const who = el('p', 'g-who'); const q = el('p', 'g-q'); const opts = el('div', 'g-opts');
    f.stage.append(sc, who, q, opts);
    const deck = riddleDeck(); let k = 0, me = 0, bird = 0, round = 1;
    const score = () => { sc.innerHTML = ''; sc.append(el('span', null, `Қарлығаш: ${bird}`), el('b', null, `Сен: ${me}`)); };
    const mine = () => {
      if (round > 4) {
        q.textContent = ''; opts.textContent = ''; who.textContent = '';
        finish(f, game, me > bird ? `Айтыста жеңдің! ${me} : ${bird}.` : me === bird ? `Тең түстіңдер: ${me} : ${bird}. Екеуің де шешен екенсіңдер!` : `Бұл жолы Қарлығаш жеңді: ${bird} : ${me}. Тағы айтысайық!`, me);
        return;
      }
      const r = deck[k++]; who.textContent = `${round}-айналым. Сенің кезегің:`; q.textContent = r.q; opts.textContent = '';
      r.opts.forEach((o) => opts.append(el('button', 'g-opt', o, { on: (e) => {
        opts.querySelectorAll('button').forEach((x) => { x.disabled = true; if (x.textContent === r.right) x.classList.add('ok'); });
        if (o === r.right) { me++; f.status('Дұрыс!'); } else { e.target.classList.add('no'); f.status(`Жауабы: ${r.right}.`); }
        score(); later(birdTurn, 1300);
      } })));
      opts.querySelector('button').focus();
    };
    const birdTurn = () => {
      const r = deck[k++]; who.textContent = 'Қарлығаштың кезегі:'; q.textContent = r.q; opts.textContent = '';
      r.opts.forEach((o) => opts.append(el('button', 'g-opt', o, { disabled: 'true' })));
      f.status('Қарлығаш ойланып жатыр…');
      later(() => {
        const ok = Math.random() < 0.65; const ans = ok ? r.right : r.opts.find((o) => o !== r.right);
        opts.querySelectorAll('button').forEach((x) => { if (x.textContent === r.right) x.classList.add('ok'); if (!ok && x.textContent === ans) x.classList.add('no'); });
        if (ok) bird++;
        f.status(ok ? `Қарлығаш: «${ans}!» Дұрыс тапты.` : `Қарлығаш: «${ans}?» Қателесті. Жауабы: ${r.right}.`);
        score(); round++; later(mine, 1600);
      }, reduce ? 900 : 1400);
    };
    score(); mine();
  },

  // Көкпар (балаларға лайық): серкені межеге жеткіз
  kokpar(game) {
    const f = frame(game, 'Серке сенде! Қарсы келе жатқан шабандоздардан айналып өт: ← және → батырмалары. 3 рет соқтығысса, серке түсіп қалады.');
    const field = el('div', 'kp-field', null, { 'aria-hidden': 'true' }); const me = el('i', 'kp-me', '🏇'); field.append(me);
    const bar = el('div', 'bar g-time'); const barIn = el('span'); bar.append(barIn);
    f.stage.append(bar, field);
    const L = el('button', 'btn-line', '←', { 'aria-label': 'Солға' }); const R = el('button', 'btn-line', '→', { 'aria-label': 'Оңға' });
    const row = el('div', 'two'); row.append(L, R); f.acts.append(row);
    let lane = 1, t = 0, hits = 0, next = 600; const T = 22000; const foes = [];
    const sp = reduce ? 0.00022 : 0.00034;
    const drawMe = () => { me.style.left = `calc(${lane * 33.33 + 16.66}% - 18px)`; };
    L.onclick = () => { lane = Math.max(0, lane - 1); drawMe(); };
    R.onclick = () => { lane = Math.min(2, lane + 1); drawMe(); };
    const key = (e) => { if (e.key === 'ArrowLeft') L.onclick(); if (e.key === 'ArrowRight') R.onclick(); };
    document.addEventListener('keydown', key);
    const end = (text) => { document.removeEventListener('keydown', key); stop(); L.disabled = R.disabled = true; finish(f, game, text, hits >= 3 ? 0 : 3 - hits); };
    drawMe(); f.status('Шап! Межеге дейін 22 секунд.');
    loop((dt) => {
      t += dt; barIn.style.width = `${Math.min(100, t / T * 100)}%`;
      if (t < T - 1500 && t >= next) { const fl = rnd(3); const e = el('i', 'kp-foe', '🐎'); field.append(e); foes.push({ e, lane: fl, y: -0.1 }); next = t + (reduce ? 1500 : 1000) + rnd(600); }
      for (const o of foes) {
        if (o.done) continue;
        o.y += dt * sp; o.e.style.top = `${o.y * 100}%`; o.e.style.left = `calc(${o.lane * 33.33 + 16.66}% - 18px)`;
        if (!o.hit && o.y > 0.72 && o.y < 0.9 && o.lane === lane) { o.hit = true; hits++; field.classList.remove('bump'); void field.offsetWidth; field.classList.add('bump'); f.status(hits >= 3 ? '' : `Соқтығыстың! Тағы ${3 - hits} рет қателессең, серке түседі.`); }
        if (o.y > 1.05) { o.done = true; o.e.remove(); }
      }
      if (hits >= 3) { end('Серке түсіп қалды. Тағы бір рет шауып көр!'); return false; }
      if (t >= T) { end(hits ? `Межеге жеттің! ${hits} рет соқтығыссаң да, серкені жеткіздің.` : 'Керемет! Серкені бір де рет соқтығыспай межеге жеткіздің!'); return false; }
    });
  }
};

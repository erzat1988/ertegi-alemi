/* «Ертегі әлемі» — браузер жағы (қарапайым JavaScript).
   API кілті мұнда ЖОҚ: барлық ЖИ сұраулары тек сервер арқылы өтеді.
   Оқу барысы мен нәтижелер серверде, баланың тіркелгісінде сақталады.
   Тіркелуде шын аты-жөн сұралмайды: бала өзіне ат ойлап табады (сервер оны тексереді). */
(() => {
  'use strict';

  const LOCAL_KEY = 'ertegi-alemi:local';
  const FONT_SIZES = [18, 20, 22, 25, 28, 32];
  const MAX_REC_SECONDS = 90;
  const PAGE_SIZE = 12;
  const PUBLIC_ROUTES = ['welcome', 'register', 'login', 'recover', 'rating'];
  const $app = document.getElementById('app');

  // ------------------------------------------------------------------ Күй
  const state = {
    config: { demo: true, published: 0 },
    me: null, // { user, progress[], stats }
    progress: {}, // storyId -> прогресс
    storyCache: new Map(),
    list: { q: '', age: '', kind: '', items: [], page: 0, pages: 1, total: 0 },
    quiz: null,
    reg: null
  };

  // Құрылғыда тек ыңғайлылық үшін: қаріп өлшемі, соңғы бүркеншік ат, жауап жобалары, ашық тест
  function loadLocal() {
    try { return { fontIndex: 2, drafts: {}, ...JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') }; } catch (e) { return { fontIndex: 2, drafts: {} }; }
  }
  const local = loadLocal();
  const saveLocal = () => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(local)); } catch (e) { /* жоқ болса да жұмыс істейді */ } };
  const quizKey = () => `quiz:${state.me ? state.me.user.nickname : ''}`;

  // ------------------------------------------------------------------ Көмекшілер
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const num = (n) => Number(n || 0).toLocaleString('kk-KZ');

  async function api(path, opts = {}) {
    const init = { credentials: 'same-origin', ...opts, headers: { ...(opts.headers || {}) } };
    delete init.noRedirect;
    if (opts.json !== undefined) {
      init.method = init.method || 'POST';
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.json);
      delete init.json;
    }
    if (init.method && init.method !== 'GET') init.headers['X-Ertegi'] = '1';
    let res;
    try { res = await fetch(path, init); } catch (e) {
      const err = new Error('Интернет байланысы жоқ сияқты. Қайта көр.');
      err.network = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* бос жауап */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'Бірдеңе дұрыс болмады. Қайта көр.');
      err.status = res.status;
      err.data = data || {};
      if (res.status === 401 && err.data.code === 'auth_required' && !opts.noRedirect) {
        state.me = null;
        location.hash = '#/welcome';
      }
      throw err;
    }
    return data;
  }

  let toastTimer;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  const guide = (text) => `<div class="guide"><img src="/images/swallow.svg" alt="Қарлығаш" width="64" height="53"><p class="bubble">${esc(text)}</p></div>`;

  function mount(html, { tabs = true, tab = null } = {}) {
    document.body.classList.toggle('no-tabbar', !tabs || !state.me);
    document.body.classList.toggle('authed', Boolean(state.me));
    document.querySelectorAll('.tabbar a').forEach((a) => {
      if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const who = document.getElementById('whoami');
    if (who) { who.hidden = !state.me; who.textContent = state.me ? state.me.user.nickname : ''; }
    $app.innerHTML = html;
    window.scrollTo(0, 0);
    const h = $app.querySelector('h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }

  const applyFont = () => document.documentElement.style.setProperty('--read-size', `${FONT_SIZES[local.fontIndex] || 22}px`);

  async function refreshMe() {
    try {
      state.me = await api('/api/me', { noRedirect: true });
      state.progress = Object.fromEntries(state.me.progress.map((p) => [p.storyId, p]));
    } catch (e) {
      if (e.status === 401) { state.me = null; state.progress = {}; } else throw e;
    }
    return state.me;
  }

  async function loadStory(id) {
    const s = await api(`/api/stories/${encodeURIComponent(id)}`);
    state.storyCache.set(id, s);
    state.progress[id] = { ...(state.progress[id] || {}), ...s.progress, storyId: id, title: s.title, cover: s.cover, pageCount: s.pages.length };
    return s;
  }

  function saveReading(id, body) {
    return api(`/api/progress/${encodeURIComponent(id)}`, { method: 'PUT', json: body })
      .then((p) => { state.progress[id] = { ...(state.progress[id] || {}), ...p }; return p; });
  }

  // ------------------------------------------------------------------ Шамдар
  function lampSvg(lit, justLit) {
    return `<svg class="lamp ${lit ? 'lit' : ''} ${justLit ? 'just-lit' : ''}" viewBox="-20 -38 40 52" aria-hidden="true">
      <circle class="glow" cx="0" cy="-8" r="19" fill="url(#lampGlow)"/>
      <path d="M-8 -22 h16 l-3 -6 h-10z" fill="#1f3a5f"/>
      <path class="glass" d="M-9 -22 h18 l-3 24 h-12z" stroke="#1f3a5f" stroke-width="2.4"/>
      <path d="M-7 2 h14 v5 h-14z" fill="#1f3a5f"/>
      <circle cx="0" cy="-31" r="3" fill="none" stroke="#1f3a5f" stroke-width="2"/>
    </svg>`;
  }

  // Оқу картасы: әр аяқталған ертегі — бір жанған шам
  function lampMap(justLitId) {
    const done = Object.values(state.progress).filter((p) => p.completed).sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));
    const total = Math.max(state.config.published || 0, done.length);
    const cells = [];
    done.forEach((p) => cells.push(`<li title="${esc(p.title)}">${lampSvg(true, p.storyId === justLitId)}</li>`));
    for (let i = done.length; i < total; i++) cells.push(`<li>${lampSvg(false, false)}</li>`);
    return `
      <div class="map-card" role="img" aria-label="Оқу картасы: ${done.length} шам жанды, барлығы ${total}">
        <svg class="svg-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><radialGradient id="lampGlow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs></svg>
        <div class="map-head"><b>${done.length}</b> / ${total} шам жанды</div>
        <ol class="lamp-grid">${cells.join('')}</ol>
      </div>`;
  }

  // ------------------------------------------------------------------ Кіру беттері
  function renderWelcome() {
    mount(`
      <section class="home-top">
        <div class="hero">
          <h1>Ертегі әлеміне қош келдің!</h1>
          <p>${num(state.config.published)} ертегі сені күтіп тұр. Оқы, сұрақтарға жауап бер, шам жақ!</p>
          <img class="hero-art" src="/images/hero.svg" alt="Ашық кітаптан тау, орман және киіз үйлі ауыл көтеріліп шығып тұр" width="400" height="300">
        </div>
        <div>
          ${guide('Сәлем! Мен — Қарлығаш. Алдымен тіркеліп ал, сонда оқыған ертегілерің сақталады.')}
          <div class="auth-actions">
            <a class="btn btn-green btn-block" href="#/register">Тіркелу</a>
            <a class="btn btn-ghost btn-block" href="#/login">Менде тіркелгі бар — кіру</a>
            <a class="btn btn-ghost btn-block" href="#/rating">Рейтингті көру</a>
          </div>
          <p class="muted small">Тіркелу үшін аты-жөн де, электрондық пошта да керек емес.</p>
          <p class="admin-link"><a href="/admin.html">Әкімші</a></p>
        </div>
      </section>`, { tabs: false });
  }

  async function renderRegister() {
    const r = state.reg || (state.reg = { step: 1, options: [], nickname: null, typed: '', error: null });
    if (r.step === 1 && !r.options.length) {
      try { r.options = (await api('/api/auth/nicknames')).options; } catch (e) { /* ұсыныстарсыз да жазуға болады */ }
    }
    if (r.step === 1) {
      mount(`
        <section class="auth">
          <h1>Тіркелу</h1>
          ${guide('Өзіңе ат ойлап тап! Бұл атты ауылдағы балалар көреді, сондықтан шын аты-жөніңді, мекенжайыңды, телефоныңды жазба.')}
          <form class="q-card" id="nickForm" novalidate>
            <div class="q-num">1-қадам / 2</div>
            <label class="q-text" for="nickInput">Атың қандай болады?</label>
            <input class="input" id="nickInput" type="text" maxlength="20" autocomplete="off" autocapitalize="words" spellcheck="false"
              placeholder="Мысалы: Жұлдыз, Батыр_7, Кітапқұмар" value="${esc(r.typed)}" aria-describedby="nickHelp nickMsg">
            <p class="muted small" id="nickHelp">3–20 таңба: әріп, сан, бос орын, «-» немесе «_».</p>
            <p class="notice ${r.error ? 'error' : ''}" id="nickMsg" role="status" ${r.error ? '' : 'hidden'}>${esc(r.error || '')}</p>
            ${r.options.length ? `<p class="muted small">Ойлап таба алмадың ба? Мына аттардың бірін ал:</p>
            <div class="options nick-ideas">
              ${r.options.map((n) => `<button type="button" class="option" data-nick="${esc(n)}"><span class="mark">★</span><span>${esc(n)}</span></button>`).join('')}
            </div>
            <button type="button" class="btn btn-ghost btn-block" id="moreNicks">🔁 Басқа ұсыныстар</button>` : ''}
            <div class="reader-nav">
              <a class="btn btn-ghost" href="#/welcome">← Артқа</a>
              <button type="submit" class="btn btn-green" id="nickNext" ${r.typed.trim() ? '' : 'disabled'}>Келесі →</button>
            </div>
          </form>
          <p class="center"><a href="#/login">Менде тіркелгі бар</a></p>
        </section>`, { tabs: false });
      const input = document.getElementById('nickInput'), msg = document.getElementById('nickMsg'), next = document.getElementById('nickNext');
      const show = (text, ok) => { msg.textContent = text; msg.hidden = !text; msg.className = 'notice ' + (ok ? 'ok' : 'error'); };
      let timer, seq = 0;
      const check = async () => {
        const n = input.value; const my = ++seq;
        if (!n.trim()) { show('', true); return null; }
        try {
          const out = await api('/api/auth/nick-check?n=' + encodeURIComponent(n));
          if (my !== seq) return null;
          show(out.ok ? `«${out.nickname}» бос, алуға болады!` : out.error, out.ok);
          return out;
        } catch (e) { if (my === seq) show(e.message, false); return null; }
      };
      input.oninput = () => { r.typed = input.value; r.error = null; seq++; show('', true); next.disabled = !input.value.trim(); clearTimeout(timer); timer = setTimeout(check, 400); };
      $app.querySelectorAll('[data-nick]').forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.nick; input.oninput(); input.focus(); }));
      const more = document.getElementById('moreNicks');
      if (more) more.onclick = () => { r.options = []; renderRegister(); };
      document.getElementById('nickForm').onsubmit = async (e) => {
        e.preventDefault();
        clearTimeout(timer); next.disabled = true;
        const out = await check();
        next.disabled = !input.value.trim();
        if (!out || !out.ok) { input.focus(); return; }
        r.nickname = out.nickname; r.typed = out.nickname; r.step = 2; r.error = null; renderRegister();
      };
      if (!r.typed) input.focus();
      return;
    }
    if (r.step === 2) {
      mount(`
        <section class="auth">
          <h1>Құпия сөз</h1>
          ${guide(`Сенің атың — «${r.nickname}». Енді құпия сөз ойлап тап. Оны ешкімге айтпа!`)}
          <form class="q-card" id="regForm" novalidate>
            <div class="q-num">2-қадам / 2</div>
            <label class="field-label" for="pw1">Құпия сөз (кемінде 6 таңба)</label>
            <input class="input" id="pw1" type="password" autocomplete="new-password" minlength="6" maxlength="64" required>
            <label class="field-label" for="pw2">Құпия сөзді қайтала</label>
            <input class="input" id="pw2" type="password" autocomplete="new-password" minlength="6" maxlength="64" required>
            <label class="check"><input type="checkbox" id="showPw"> Құпия сөзді көрсету</label>
            ${r.error ? `<p class="notice error" role="alert">${esc(r.error)}</p>` : ''}
            <div class="reader-nav">
              <button type="button" class="btn btn-ghost" id="regBack">← Артқа</button>
              <button type="submit" class="btn btn-green" id="regSubmit">Тіркелу ✓</button>
            </div>
          </form>
        </section>`, { tabs: false });
      document.getElementById('showPw').onchange = (e) => ['pw1', 'pw2'].forEach((id) => { document.getElementById(id).type = e.target.checked ? 'text' : 'password'; });
      document.getElementById('regBack').onclick = () => { r.step = 1; renderRegister(); };
      document.getElementById('regForm').onsubmit = async (e) => {
        e.preventDefault();
        const p1 = document.getElementById('pw1').value;
        const p2 = document.getElementById('pw2').value;
        if (p1.length < 6) { r.error = 'Құпия сөз кемінде 6 таңбадан тұрсын.'; return renderRegister(); }
        if (p1 !== p2) { r.error = 'Екі құпия сөз бірдей емес. Қайта жаз.'; return renderRegister(); }
        const btn = document.getElementById('regSubmit');
        btn.disabled = true;
        try {
          const out = await api('/api/auth/register', { json: { nickname: r.nickname, password: p1 } });
          r.code = out.recoveryCode;
          r.step = 3;
          local.lastNick = r.nickname;
          saveLocal();
          await refreshMe();
          renderRegister();
        } catch (err) {
          if (err.data && (err.data.code === 'taken' || err.data.code === 'nick')) { r.step = 1; r.options = []; r.nickname = null; }
          r.error = err.message;
          renderRegister();
        }
      };
      return;
    }
    // 3-қадам: қалпына келтіру коды
    mount(`
      <section class="auth">
        <h1>Құттықтаймын!</h1>
        ${guide('Сен тіркелдің! Төмендегі кодты ата-анаңа көрсетіп, жазып қой. Құпия сөзді ұмытсаң, осы код көмектеседі.')}
        <div class="q-card">
          <p class="muted">Сенің атың:</p>
          <p class="nick-big">${esc(r.nickname)}</p>
          <p class="muted">Қалпына келтіру коды:</p>
          <p class="code-big" id="recCode">${esc(r.code)}</p>
          <button class="btn btn-ghost btn-block" id="copyCode">📋 Кодты көшіру</button>
          <label class="check"><input type="checkbox" id="savedCode"> Кодты жазып алдым</label>
          <button class="btn btn-green btn-block" id="regDone" disabled>Ертегілерге өту →</button>
        </div>
      </section>`, { tabs: false });
    document.getElementById('copyCode').onclick = async () => {
      try { await navigator.clipboard.writeText(`${r.nickname} — ${r.code}`); toast('Көшірілді'); } catch (e) { toast('Көшіру мүмкін болмады — қолмен жазып ал'); }
    };
    document.getElementById('savedCode').onchange = (e) => { document.getElementById('regDone').disabled = !e.target.checked; };
    document.getElementById('regDone').onclick = () => { state.reg = null; location.hash = '#/'; };
  }

  function renderLogin(error) {
    mount(`
      <section class="auth">
        <h1>Кіру</h1>
        ${guide('Қайта келгеніңе қуаныштымын! Атың мен құпия сөзіңді жаз.')}
        <form class="q-card" id="loginForm" novalidate>
          <label class="field-label" for="nick">Атың (мысалы: Батыл Түлкі 27)</label>
          <input class="input" id="nick" autocomplete="username" value="${esc(local.lastNick || '')}" required>
          <label class="field-label" for="pw">Құпия сөз</label>
          <input class="input" id="pw" type="password" autocomplete="current-password" required>
          ${error ? `<p class="notice error" role="alert">${esc(error)}</p>` : ''}
          <button type="submit" class="btn btn-green btn-block" id="loginBtn" style="margin-top:14px">Кіру</button>
        </form>
        <p class="center"><a href="#/recover">Құпия сөзді ұмыттым</a> · <a href="#/register">Тіркелу</a></p>
      </section>`, { tabs: false });
    document.getElementById(local.lastNick ? 'pw' : 'nick').focus();
    document.getElementById('loginForm').onsubmit = async (e) => {
      e.preventDefault();
      const nickname = document.getElementById('nick').value.trim();
      const password = document.getElementById('pw').value;
      document.getElementById('loginBtn').disabled = true;
      try {
        await api('/api/auth/login', { json: { nickname, password } });
        local.lastNick = nickname;
        saveLocal();
        await refreshMe();
        location.hash = '#/';
      } catch (err) { renderLogin(err.message); }
    };
  }

  function renderRecover(error, newCode) {
    if (newCode) {
      mount(`
        <section class="auth"><h1>Құпия сөз жаңартылды</h1>
          ${guide('Жаңа қалпына келтіру кодыңды жазып ал. Ескі код енді жарамайды.')}
          <div class="q-card"><p class="code-big">${esc(newCode)}</p>
          <a class="btn btn-green btn-block" href="#/">Ертегілерге өту →</a></div></section>`, { tabs: false });
      return;
    }
    mount(`
      <section class="auth">
        <h1>Құпия сөзді қалпына келтіру</h1>
        ${guide('Тіркелгенде берілген кодты ата-анаңнан сұра.')}
        <form class="q-card" id="recForm" novalidate>
          <label class="field-label" for="rnick">Атың</label>
          <input class="input" id="rnick" autocomplete="username" value="${esc(local.lastNick || '')}">
          <label class="field-label" for="rcode">Қалпына келтіру коды</label>
          <input class="input" id="rcode" autocomplete="one-time-code" placeholder="ABCD-2345" autocapitalize="characters">
          <label class="field-label" for="rpw">Жаңа құпия сөз (кемінде 6 таңба)</label>
          <input class="input" id="rpw" type="password" autocomplete="new-password">
          ${error ? `<p class="notice error" role="alert">${esc(error)}</p>` : ''}
          <button type="submit" class="btn btn-green btn-block" style="margin-top:14px">Жаңарту</button>
        </form>
        <p class="center"><a href="#/login">Кіру бетіне оралу</a></p>
      </section>`, { tabs: false });
    document.getElementById('recForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const out = await api('/api/auth/recover', { json: { nickname: document.getElementById('rnick').value.trim(), code: document.getElementById('rcode').value, password: document.getElementById('rpw').value } });
        local.lastNick = document.getElementById('rnick').value.trim();
        saveLocal();
        await refreshMe();
        renderRecover(null, out.recoveryCode);
      } catch (err) { renderRecover(err.message); }
    };
  }

  // ------------------------------------------------------------------ Басты бет — Ертегілер
  function storyAction(id) {
    const p = state.progress[id];
    if (!p) return { label: 'Оқуды бастау', cls: 'btn-green', ribbon: null };
    if (p.completed && !p.inProgress && !p.readComplete) return { label: 'Қайта оқу', cls: 'btn-ghost', ribbon: { text: '✓ Оқылды', done: true }, restart: true };
    if (p.readComplete) return { label: 'Тестке өту', cls: 'btn-peach', ribbon: { text: 'Тест күтіп тұр' }, quiz: true };
    if (p.page > 0 || p.inProgress) return { label: 'Оқуды жалғастыру', cls: 'btn-peach', ribbon: { text: `${p.page + 1}-бетте тоқтадың` } };
    return { label: 'Оқуды бастау', cls: 'btn-green', ribbon: null };
  }

  function storyCard(s) {
    const a = storyAction(s.id);
    const p = state.progress[s.id];
    const pct = p && !p.completed && !p.readComplete ? Math.round(((p.page + 1) / s.pageCount) * 100) : 0;
    const best = p && (p.bestFull || p.bestPartial);
    return `
      <article class="story-card">
        <div class="story-cover">
          <img src="${esc(s.cover)}" alt="«${esc(s.title)}» ертегісінің мұқабасы" loading="lazy" width="320" height="200">
          ${a.ribbon ? `<span class="ribbon ${a.ribbon.done ? 'done' : ''}">${esc(a.ribbon.text)}</span>` : ''}
        </div>
        <div class="story-body">
          <h3>${esc(s.title)}</h3>
          <div class="kind">${esc(s.kind)}</div>
          <div class="chips">
            <span class="chip">👧 ${esc(s.age)}</span>
            <span class="chip sky">⏱ ${s.minutes} минут</span>
            <span class="chip peach">📖 ${s.pageCount} бет</span>
          </div>
          ${pct > 0 && p.inProgress ? `<div class="progress-label"><span>Оқу барысы</span><span>${pct}%</span></div><div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>` : ''}
          ${best ? `<div class="progress-label"><span>Ең жақсы нәтиже</span><span>${p.bestFull ? `${p.bestFull.total} / 100` : `${p.bestPartial.score} / ${p.bestPartial.max}`}</span></div>` : ''}
          <button class="btn ${a.cls} btn-block" data-open="${esc(s.id)}" data-mode="${a.restart ? 'restart' : a.quiz ? 'quiz' : 'read'}">${esc(a.label)}</button>
        </div>
      </article>`;
  }

  function bindOpen(root) {
    root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.open;
      if (b.dataset.mode === 'quiz') { location.hash = `#/quiz/${id}`; return; }
      if (b.dataset.mode === 'restart') {
        b.disabled = true;
        try { await saveReading(id, { restart: true }); } catch (e) { toast(e.message); b.disabled = false; return; }
      }
      location.hash = `#/read/${id}`;
    }));
  }

  async function fetchList(reset) {
    const L = state.list;
    const page = reset ? 1 : L.page + 1;
    const qs = new URLSearchParams({ page, size: PAGE_SIZE });
    if (L.q) qs.set('q', L.q);
    if (L.age) qs.set('age', L.age);
    if (L.kind) qs.set('kind', L.kind);
    const data = await api(`/api/stories?${qs}`);
    L.items = reset ? data.items : L.items.concat(data.items);
    L.page = data.page;
    L.pages = data.pages;
    L.total = data.total;
  }

  async function renderHome() {
    const L = state.list;
    try { await fetchList(true); } catch (e) { return renderError(e.message); }
    const continuing = Object.values(state.progress)
      .filter((p) => (p.inProgress && (p.page > 0 || !p.completed)) || p.readComplete)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 4);
    const stats = state.me.stats;

    const chip = (group, value, label, current) => `<button class="filter ${current === value ? 'on' : ''}" data-${group}="${value}" aria-pressed="${current === value}">${label}</button>`;
    mount(`
      <section class="home-top compact">
        <div>
          <h1>Сәлем, ${esc(state.me.user.nickname)}!</h1>
          ${guide(continuing.length ? 'Бастаған ертегіңді жалғастырайық па?' : 'Бүгін қай ертегіні оқимыз?')}
        </div>
        <div class="mini-stats">
          <a class="stat" href="#/achievements"><b>${stats.lamps}</b><span>шам</span></a>
          <a class="stat" href="#/rating"><b>${num(stats.points)}</b><span>ұпай</span></a>
          <a class="stat" href="#/rating"><b>${stats.rank ? `${stats.rank}` : '—'}</b><span>орның</span></a>
        </div>
      </section>
      ${state.config.demo ? '<p class="notice">Демо режим: ауызша жауапқа ЖИ бағасы берілмейді.</p>' : ''}
      ${continuing.length ? `<h2 class="section-title">Жалғастыр</h2><div class="cont-list">${continuing.map((p) => `
        <a class="cont" href="#/${p.readComplete ? 'quiz' : 'read'}/${esc(p.storyId)}">
          <img src="${esc(p.cover)}" alt="" width="76" height="52">
          <span><b>${esc(p.title)}</b><small>${p.readComplete ? 'Тест күтіп тұр' : `${p.page + 1}-бет / ${p.pageCount}`}</small></span>
        </a>`).join('')}</div>` : ''}
      <h2 class="section-title">Ертегілер <small class="muted" id="totalCount">${num(L.total)}</small></h2>
      <form class="search" id="searchForm" role="search">
        <label class="visually-hidden" for="q">Ертегі іздеу</label>
        <input class="input" id="q" type="search" placeholder="🔍 Ертегі атауы…" value="${esc(L.q)}" autocomplete="off">
      </form>
      <div class="filters" aria-label="Жас бойынша сүзгі">
        ${chip('age', '', 'Барлығы', L.age)}${[7, 8, 9, 10, 11].map((a) => chip('age', String(a), `${a} жас`, L.age)).join('')}
      </div>
      <div class="filters" aria-label="Түрі бойынша сүзгі">
        ${chip('kind', '', 'Барлық түрі', L.kind)}${chip('kind', 'folk', 'Халық ертегісі', L.kind)}${chip('kind', 'original', 'Төл ертегі', L.kind)}
      </div>
      <div class="cards" id="cards">${L.items.length ? L.items.map(storyCard).join('') : '<p class="empty">Ештеңе табылмады. Басқа сөзбен іздеп көр.</p>'}</div>
      <div class="center" id="moreWrap">${L.page < L.pages ? '<button class="btn btn-ghost" id="moreBtn">Тағы көрсету</button>' : ''}</div>
    `, { tabs: true, tab: 'home' });
    bindOpen($app);

    const refreshCards = () => {
      document.getElementById('cards').innerHTML = L.items.length ? L.items.map(storyCard).join('') : '<p class="empty">Ештеңе табылмады. Басқа сөзбен іздеп көр.</p>';
      document.getElementById('totalCount').textContent = num(L.total);
      document.getElementById('moreWrap').innerHTML = L.page < L.pages ? '<button class="btn btn-ghost" id="moreBtn">Тағы көрсету</button>' : '';
      bindOpen(document.getElementById('cards'));
      bindMore();
    };
    function bindMore() {
      const more = document.getElementById('moreBtn');
      if (more) more.onclick = async () => { more.disabled = true; try { await fetchList(false); refreshCards(); } catch (e) { toast(e.message); more.disabled = false; } };
    }
    bindMore();
    let t;
    document.getElementById('q').addEventListener('input', (e) => {
      clearTimeout(t);
      t = setTimeout(async () => { L.q = e.target.value.trim(); try { await fetchList(true); refreshCards(); } catch (err) { toast(err.message); } }, 300);
    });
    document.getElementById('searchForm').onsubmit = (e) => e.preventDefault();
    $app.querySelectorAll('[data-age],[data-kind]').forEach((b) => b.addEventListener('click', async () => {
      const group = b.dataset.age !== undefined ? 'age' : 'kind';
      L[group] = b.dataset[group];
      $app.querySelectorAll(`[data-${group}]`).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
      try { await fetchList(true); refreshCards(); } catch (e) { toast(e.message); }
    }));
  }

  // ------------------------------------------------------------------ Оқу экраны
  let readerKeys = null;
  document.addEventListener('keydown', (e) => {
    if (readerKeys && location.hash.startsWith('#/read/') && !/input|textarea/i.test(document.activeElement.tagName)) readerKeys(e);
  });

  async function renderReader(id, pageParam) {
    let story;
    try { story = await loadStory(id); } catch (e) { return renderError(e.message); }
    const p = state.progress[id];
    let page = Number.isInteger(pageParam) ? Math.min(Math.max(pageParam - 1, 0), story.pages.length - 1) : Math.min(p.page || 0, story.pages.length - 1);
    if (p.completed && !p.inProgress && !p.readComplete && !Number.isInteger(pageParam)) page = 0;
    saveReading(id, { page }).catch(() => {});
    applyFont();

    const draw = (animate) => {
      const i = page;
      const last = i === story.pages.length - 1;
      const pct = Math.round(((i + 1) / story.pages.length) * 100);
      let tip = '';
      if (i === 0) tip = guide('Асықпай оқы. Соңғы бетте «Оқып болдым» батырмасын бас.');
      else if (last) tip = guide('Жарайсың! Соңғы бетке жеттің.');
      mount(`
        <section class="reader">
          <div class="reader-head">
            <a class="icon-btn" href="#/" aria-label="Ертегілерге оралу">←</a>
            <h1>${esc(story.title)}</h1>
          </div>
          <div class="page-meta">
            <span>${i + 1}-бет / ${story.pages.length}</span>
            <div class="font-tools" role="group" aria-label="Қаріп өлшемі">
              <button class="icon-btn small" id="fontDown" aria-label="Қаріпті кішірейту" ${local.fontIndex <= 0 ? 'disabled' : ''}>A−</button>
              <button class="icon-btn big" id="fontUp" aria-label="Қаріпті үлкейту" ${local.fontIndex >= FONT_SIZES.length - 1 ? 'disabled' : ''}>A+</button>
            </div>
          </div>
          <div class="progress" role="progressbar" aria-label="Оқу барысы" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
          ${tip}
          <article class="page-card ${animate && !reducedMotion() ? 'page-enter' : ''}" id="pageCard">
            ${i === 0 ? `<div class="page-art"><img src="${esc(story.cover)}" alt="" width="320" height="200"></div>` : ''}
            <p class="page-text">${esc(story.pages[i])}</p>
          </article>
          <div class="reader-nav">
            <button class="btn btn-ghost" id="prevBtn" ${i === 0 ? 'disabled' : ''}>← Алдыңғы</button>
            ${last
              ? '<button class="btn btn-ghost" id="toStart">Басына</button><button class="btn btn-green finish" id="finishBtn">Оқып болдым ✓</button>'
              : '<button class="btn" id="nextBtn">Келесі →</button>'}
          </div>
        </section>`, { tabs: false });

      const go = (d) => {
        const ni = page + d;
        if (ni < 0 || ni >= story.pages.length) return;
        page = ni;
        state.progress[id].page = ni;
        saveReading(id, { page }).catch(() => toast('Байланыс үзілді: оқу барысы кейін сақталады'));
        draw(true);
      };
      document.getElementById('prevBtn').onclick = () => go(-1);
      const next = document.getElementById('nextBtn');
      if (next) next.onclick = () => go(1);
      const toStart = document.getElementById('toStart');
      if (toStart) toStart.onclick = () => { page = 0; saveReading(id, { page: 0 }).catch(() => {}); draw(true); };
      const finish = document.getElementById('finishBtn');
      if (finish) finish.onclick = async () => {
        finish.disabled = true;
        try {
          await saveReading(id, { page, readComplete: true });
          state.quiz = null;
          try { delete local[quizKey()]; saveLocal(); } catch (e) { /* */ }
          location.hash = `#/quiz/${id}`;
        } catch (e) { toast(e.message); finish.disabled = false; }
      };
      document.getElementById('fontDown').onclick = () => { local.fontIndex = Math.max(0, local.fontIndex - 1); saveLocal(); applyFont(); draw(false); };
      document.getElementById('fontUp').onclick = () => { local.fontIndex = Math.min(FONT_SIZES.length - 1, local.fontIndex + 1); saveLocal(); applyFont(); draw(false); };

      const card = document.getElementById('pageCard');
      let sx = null, sy = null;
      card.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
      card.addEventListener('touchend', (e) => {
        if (sx === null) return;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        sx = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
      });
      readerKeys = (e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    };
    draw(false);
  }

  // ------------------------------------------------------------------ Тест
  function saveQuiz() {
    const q = state.quiz;
    if (!q || !q.quizId || q.phase === 'result') { delete local[quizKey()]; saveLocal(); return; }
    const { storyId, quizId, mode, questions, openQuestion, answers, idx, phase, testResults, testScore, title } = q;
    local[quizKey()] = { storyId, quizId, mode, questions, openQuestion, answers, idx, phase, testResults, testScore, title };
    saveLocal();
  }
  const newOral = (storyId) => ({ text: local.drafts[storyId] || '', method: 'typed', audioBlob: null, audioUrl: null, recState: 'idle', error: null, info: null, busy: false });

  async function renderQuiz(id) {
    if (state.quiz && state.quiz.storyId === id && state.quiz.phase !== 'loading') return drawQuizStep();
    const saved = local[quizKey()];
    if (saved && saved.storyId === id) { state.quiz = { ...saved, oral: newOral(id) }; return drawQuizStep(); }

    state.quiz = { storyId: id, phase: 'loading' };
    mount(`<section class="quiz">${guide('Ертегіні есіңе түсіріп көр!')}
      <div class="q-card loading-card"><span class="spinner dark" aria-hidden="true"></span><h1 class="visually-hidden">Тест</h1>Сұрақтар дайындалып жатыр…</div></section>`, { tabs: false });
    try {
      const data = await api('/api/quiz/start', { json: { storyId: id } });
      const title = (state.progress[id] && state.progress[id].title) || '';
      state.quiz = { storyId: id, title, quizId: data.quizId, mode: data.mode, questions: data.questions, openQuestion: data.openQuestion, answers: [null, null, null], idx: 0, phase: 'question', oral: newOral(id) };
      drawQuizStep();
    } catch (e) {
      state.quiz = null;
      if (e.data && e.data.code === 'not_read') { location.replace(`#/read/${id}`); return; }
      mount(`<section class="quiz">${guide('Кішкене кідіріс болды. Қайта көрейік!')}
        <div class="q-card"><h1>Тест ашылмады</h1><p class="notice error">${esc(e.message)}</p>
        <button class="btn btn-block" id="retryQuiz">Қайта көру</button></div></section>`, { tabs: false });
      document.getElementById('retryQuiz').onclick = () => renderQuiz(id);
    }
  }

  function drawQuizStep() {
    saveQuiz();
    const q = state.quiz;
    if (q.phase === 'question') return drawQuestion();
    if (q.phase === 'oral') return drawOral();
    if (q.phase === 'result') return drawResult();
  }

  const stepDots = (active) => `<div class="step-dots" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<span class="${i < active ? 'done' : i === active ? 'on' : ''}"></span>`).join('')}</div>`;

  function drawQuestion() {
    const q = state.quiz;
    const item = q.questions[q.idx];
    const chosen = q.answers[q.idx];
    const lastQ = q.idx === q.questions.length - 1;
    mount(`
      <section class="quiz">
        <div class="reader-head">
          <a class="icon-btn" href="#/read/${esc(q.storyId)}" aria-label="Ертегіге оралу">←</a>
          <h1>${esc(q.title || 'Тест')}: тест</h1>
        </div>
        ${stepDots(q.idx)}
        ${guide(q.idx === 0 ? 'Ертегіні есіңе түсіріп көр!' : lastQ ? 'Соңғы сұрақ. Сен мұны білесің!' : 'Жарайсың, келесі сұрақ!')}
        <div class="q-card">
          <div class="q-num">${q.idx + 1}-сұрақ / ${q.questions.length}</div>
          <p class="q-text" id="qText">${esc(item.question)}</p>
          <div class="options" role="radiogroup" aria-labelledby="qText">
            ${item.options.map((o, i) => `<button class="option" role="radio" aria-checked="${chosen === i}" data-i="${i}"><span class="mark">${'АӘБ'[i]}</span><span>${esc(o)}</span></button>`).join('')}
          </div>
          <div class="reader-nav">
            <button class="btn btn-ghost" id="qPrev" ${q.idx === 0 ? 'disabled' : ''}>← Артқа</button>
            <button class="btn ${lastQ ? 'btn-green' : ''}" id="qNext" ${chosen === null ? 'disabled' : ''}>${lastQ ? 'Жауаптарды тексеру' : 'Келесі →'}</button>
          </div>
          <p class="notice error" id="qErr" hidden></p>
        </div>
      </section>`, { tabs: false });

    $app.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      q.answers[q.idx] = Number(b.dataset.i);
      saveQuiz();
      $app.querySelectorAll('.option').forEach((o) => o.setAttribute('aria-checked', String(o === b)));
      document.getElementById('qNext').disabled = false;
    }));
    document.getElementById('qPrev').onclick = () => { q.idx--; drawQuizStep(); };
    document.getElementById('qNext').onclick = async (ev) => {
      if (!lastQ) { q.idx++; return drawQuizStep(); }
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Тексеріп жатырмын…';
      try {
        const r = await api(`/api/quiz/${q.quizId}/answers`, { json: { answers: q.answers } });
        q.testResults = r.results;
        q.testScore = r.testScore;
        q.phase = 'oral';
        drawQuizStep();
      } catch (e) {
        if (e.data && e.data.code === 'quiz_not_found') { state.quiz = null; delete local[quizKey()]; saveLocal(); return renderQuiz(q.storyId); }
        const err = document.getElementById('qErr');
        err.textContent = e.message;
        err.hidden = false;
        btn.disabled = false;
        btn.textContent = 'Қайта жіберу';
      }
    };
  }

  // ------------------------------------------------------------------ Ауызша сұрақ
  let recorder = null, recStream = null, recTimer = null, recSeconds = 0;
  const stopTracks = () => { if (recStream) { recStream.getTracks().forEach((t) => t.stop()); recStream = null; } };
  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function drawOral() {
    const q = state.quiz;
    const o = q.oral;
    const correct = q.testResults.filter((r) => r.correct).length;
    let recPanel = '';
    if (o.recState === 'recording') {
      recPanel = `<div class="rec-panel" aria-live="assertive">
          <div class="rec-status"><span class="rec-dot" aria-hidden="true"></span> Жазылып жатыр… Сөйле!<span class="rec-time" id="recTime">${fmtTime(recSeconds)}</span></div>
          <button class="btn btn-rec btn-block" id="recStop">⏹ Жазуды тоқтату</button></div>`;
    } else if (o.recState === 'recorded' || o.recState === 'transcribing') {
      const busy = o.recState === 'transcribing';
      recPanel = `<div class="rec-panel" aria-live="polite">
          <div class="rec-status"><span class="rec-dot off" aria-hidden="true"></span> Жазу тоқтады<span class="rec-time">${fmtTime(recSeconds)}</span></div>
          ${o.audioUrl ? `<audio controls src="${o.audioUrl}" aria-label="Жазылған жауапты тыңдау"></audio>` : ''}
          <div class="row">
            <button class="btn btn-ghost" id="recAgain" ${busy ? 'disabled' : ''}>🔁 Қайта жазу</button>
            <button class="btn" id="recSend" ${busy ? 'disabled' : ''}>${busy ? '<span class="spinner" aria-hidden="true"></span> Мәтінге айналуда…' : '📝 Мәтінге айналдыру'}</button>
          </div></div>`;
    }
    mount(`
      <section class="quiz">
        <div class="reader-head"><span class="icon-btn" aria-hidden="true">🎤</span><h1>${esc(q.title || '')}: ауызша сұрақ</h1></div>
        ${stepDots(3)}
        ${guide(`Тестте ${correct} дұрыс жауап! Енді өз сөзіңмен айтып бер. Асықпа!`)}
        <div class="q-card">
          <div class="q-num">Ауызша сұрақ</div>
          <p class="q-text" id="oralQ">${esc(q.openQuestion)}</p>
          ${q.mode === 'demo' ? '<p class="notice">Демо режим: ауызша жауапқа ЖИ бағасы берілмейді. Жауабың сақталады, бірақ ұпай қойылмайды.</p>' : ''}
          ${o.error ? `<p class="notice error" role="alert">${esc(o.error)}</p>` : ''}
          ${o.info ? `<p class="notice ok">${esc(o.info)}</p>` : ''}
          ${o.recState === 'idle' ? '<button class="btn btn-rec btn-block" id="recStart">🎤 Жауапты жазу</button><p class="or-sep">немесе төменге теріп жаз</p>' : ''}
          ${recPanel}
          <label class="field-label" for="answerText">${o.method === 'voice' ? 'Мәтінді тексер. Қажет болса, түзет:' : 'Жауабың:'}</label>
          <textarea id="answerText" maxlength="1500" placeholder="Мысалы: Ол досына көмектесті, себебі…">${esc(o.text)}</textarea>
          <div class="char-count"><span id="charCount">${o.text.length}</span> / 1500</div>
          <div class="reader-nav">
            <button class="btn btn-green finish" id="sendAnswer" ${o.busy ? 'disabled' : ''}>${o.busy ? '<span class="spinner" aria-hidden="true"></span> Жіберіліп жатыр…' : o.retry ? '🔁 Қайта жіберу' : 'Жауапты жіберу ✓'}</button>
          </div>
          ${o.retry ? '<button class="danger-link" id="skipGrade">Бағасыз нәтижені көру (жауап сақталады)</button>' : ''}
        </div>
      </section>`, { tabs: false });

    const ta = document.getElementById('answerText');
    ta.addEventListener('input', () => {
      o.text = ta.value;
      local.drafts[q.storyId] = o.text;
      saveLocal();
      document.getElementById('charCount').textContent = o.text.length;
    });
    const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
    bind('recStart', startRecording);
    bind('recStop', stopRecording);
    bind('recAgain', () => { resetAudio(); startRecording(); });
    bind('recSend', transcribeAudio);
    bind('sendAnswer', submitOral);
    bind('skipGrade', async () => {
      try { finishWithResult(await api(`/api/quiz/${q.quizId}/finish`, { method: 'POST', json: {} })); } catch (e) { o.error = e.message; drawOral(); }
    });
  }

  function resetAudio() {
    const o = state.quiz.oral;
    if (o.audioUrl) URL.revokeObjectURL(o.audioUrl);
    o.audioUrl = null; o.audioBlob = null; o.recState = 'idle';
  }
  function focusAnswer() {
    const ta = document.getElementById('answerText');
    if (ta) { ta.focus(); ta.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); }
  }

  async function startRecording() {
    const o = state.quiz.oral;
    o.error = null; o.info = null;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      o.error = 'Бұл құрылғыда дыбыс жазу мүмкін емес. Жауабыңды теріп жаз — ол да дәл солай бағаланады.';
      drawOral(); return focusAnswer();
    }
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      o.error = e && e.name === 'NotAllowedError'
        ? 'Микрофонға рұқсат берілмеді. Жауабыңды теріп жаза аласың — ол да дәл солай бағаланады.'
        : 'Микрофон табылмады. Жауабыңды теріп жаз — ол да дәл солай бағаланады.';
      drawOral(); return focusAnswer();
    }
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    const chunks = [];
    try { recorder = new MediaRecorder(recStream, mimeType ? { mimeType } : undefined); } catch (e) {
      stopTracks(); o.error = 'Дыбыс жазу іске қосылмады. Жауабыңды теріп жаз.'; drawOral(); return focusAnswer();
    }
    recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    recorder.onstop = () => {
      clearInterval(recTimer); stopTracks();
      if (!state.quiz) return;
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
      o.audioBlob = blob; o.audioUrl = URL.createObjectURL(blob); o.recState = 'recorded';
      o.info = 'Жазу тоқтады. Тыңдап көр де, «Мәтінге айналдыру» батырмасын бас.';
      drawOral();
    };
    recorder.onerror = () => { clearInterval(recTimer); stopTracks(); o.recState = 'idle'; o.error = 'Дыбыс жазу кезінде қате болды. Қайта көр немесе теріп жаз.'; drawOral(); };
    recSeconds = 0;
    recorder.start(250);
    o.recState = 'recording';
    drawOral();
    recTimer = setInterval(() => {
      recSeconds++;
      const t = document.getElementById('recTime');
      if (t) t.textContent = fmtTime(recSeconds);
      if (recSeconds >= MAX_REC_SECONDS) stopRecording();
    }, 1000);
  }
  function stopRecording() { if (recorder && recorder.state !== 'inactive') recorder.stop(); }

  async function transcribeAudio() {
    const q = state.quiz;
    const o = q.oral;
    if (!o.audioBlob) return;
    if (state.config.demo) {
      resetAudio();
      o.error = 'Демо режимде дыбыс мәтінге айналмайды. Жауабыңды теріп жаз — ол да дәл солай есептеледі.';
      drawOral(); return focusAnswer();
    }
    o.recState = 'transcribing'; o.error = null; o.info = null;
    drawOral();
    const fd = new FormData();
    const type = o.audioBlob.type || '';
    fd.append('audio', o.audioBlob, `answer.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`);
    try {
      // Аудио тек бала өзі батырманы басқанда серверге жіберіледі
      const r = await api('/api/transcribe', { method: 'POST', body: fd });
      o.text = (o.text && o.text.trim() ? `${o.text.trim()} ` : '') + (r.text || '');
      o.method = 'voice';
      local.drafts[q.storyId] = o.text; saveLocal();
      resetAudio();
      o.info = r.text ? 'Дайын! Мәтінді оқып шық, қажет болса түзет те, жібер.' : 'Сөз естілмеді. Қайта жазып көр немесе теріп жаз.';
      drawOral(); focusAnswer();
    } catch (e) {
      o.recState = 'recorded';
      o.error = `${e.message} Жазбаң сақталды — «Мәтінге айналдыру» батырмасын қайта бас.`;
      drawOral();
    }
  }

  async function submitOral() {
    const q = state.quiz;
    const o = q.oral;
    o.text = document.getElementById('answerText').value;
    if (o.text.trim().length < 2) { o.error = 'Жауабыңды бірнеше сөзбен жаз немесе айт.'; drawOral(); return focusAnswer(); }
    if (o.recState === 'recording') stopRecording();
    o.busy = true; o.error = null; o.info = null;
    drawOral();
    try {
      const r = await api(`/api/quiz/${q.quizId}/oral`, { json: { answer: o.text, method: o.method } });
      o.busy = false; o.retry = false;
      delete local.drafts[q.storyId]; saveLocal();
      finishWithResult(r);
    } catch (e) {
      o.busy = false;
      if (e.data && e.data.code === 'quiz_not_found') {
        delete local[quizKey()]; saveLocal();
        o.error = 'Тест табылмады. Жауабың сақталды — бетті жаңартып, тестті қайта тапсырған соң оны жібере аласың.';
      } else {
        o.error = e.message || 'Жауапты жіберу мүмкін болмады. Жауабың сақталды — қайта жіберіп көр.';
        o.retry = true;
      }
      drawOral();
    }
  }

  // ------------------------------------------------------------------ Нәтиже
  async function finishWithResult(r) {
    const q = state.quiz;
    q.result = r.result;
    q.rank = r.rank;
    q.ornaments = r.ornaments || 0;
    q.ornamentBalance = r.ornamentBalance ?? null;
    q.justLit = Boolean(r.firstTime);
    q.phase = 'result';
    delete local[quizKey()];
    saveLocal();
    try { await refreshMe(); } catch (e) { /* нәтиже бәрібір көрсетіледі */ }
    drawResult();
  }

  function drawResult() {
    const q = state.quiz;
    const r = q.result;
    const L = ['А', 'Ә', 'Б'];
    const oralRow = r.oral.status === 'graded'
      ? `<li><span>Ауызша жауап: сұраққа сәйкестік</span><b>${r.oral.relevance} / 20</b></li><li><span>Ауызша жауап: ертегімен негіздеу</span><b>${r.oral.evidence} / 20</b></li>`
      : `<li><span>Ауызша жауап</span><span class="na">${r.oral.status === 'demo' ? 'Демо режимде ЖИ бағасы берілмейді' : 'Әлі бағаланбады'}</span></li>`;
    mount(`
      <section class="result">
        ${guide(r.message)}
        <div class="score-hero">
          <h1>${esc(r.storyTitle)}</h1>
          ${r.complete
            ? `<div class="score-big">${r.total}<small> / 100</small></div><div class="score-sub">жиналған ұпай</div>`
            : `<div class="score-big">${r.available.score}<small> / ${r.available.max}</small></div>
               <div class="score-sub">тест пен оқу ұпайы (ауызша жауап ${r.oral.status === 'demo' ? 'демо режимде бағаланбайды' : 'бағаланбады'})</div>`}
          <ul class="score-rows">
            <li><span>Тест: ${r.test.correct} / 3 дұрыс</span><b>${r.test.score} / 45</b></li>
            ${oralRow}
            <li><span>Ертегіні соңына дейін оқыдың</span><b>${r.reading.score} / 15</b></li>
          </ul>
          ${r.oral.status === 'graded' && r.oral.feedback ? `<p class="notice ok" style="margin-top:12px">🐦 ${esc(r.oral.feedback)}</p>` : ''}
          ${q.rank ? `<a class="rank-line" href="#/rating">🏆 Рейтингтегі орның: <b>${q.rank.rank}</b> · ${num(q.rank.points)} ұпай</a>` : ''}
          ${q.ornamentBalance != null ? `<a class="orn-line" href="/aul.html"><b>${q.ornaments ? `+${q.ornaments} ою` : 'Ою'}</b> · сенде барлығы ${num(q.ornamentBalance)} ою. Ауылға барып, киіз үйіңе бөлік қос →</a>` : ''}
        </div>
        ${q.justLit ? `<h2 class="section-title">Оқу картасында жаңа шам жанды!</h2>${lampMap(q.storyId)}` : ''}
        <h2 class="section-title">Тест жауаптары</h2>
        <ul class="answers">
          ${r.questions.map((x) => `
            <li class="${x.correct ? 'ok' : 'miss'}">
              <div class="q">${x.correct ? '<span class="tag ok">✓ Дұрыс</span>' : '<span class="tag miss">Тағы ойлан</span>'} ${esc(x.question)}</div>
              <div class="a">${x.correct ? `Сенің жауабың: ${L[x.chosen]}) ${esc(x.options[x.chosen])}` : `Дұрыс жауап: ${L[x.correctIndex]}) ${esc(x.options[x.correctIndex])}. Бұл туралы ${x.page}-бетте жазылған.`}</div>
            </li>`).join('')}
        </ul>
        ${r.rereadPages.length ? `<h2 class="section-title">Қайта оқып көр</h2><div class="reread">${r.rereadPages.map((pg) => `<a class="btn btn-ghost btn-block" href="#/read/${esc(q.storyId)}?page=${pg}">📖 ${pg}-бетті қайта оқу</a>`).join('')}</div>` : ''}
        <div class="row" style="margin-top:18px">
          <a class="btn btn-green" href="#/">Ертегілерге оралу</a>
          <a class="btn btn-ghost" href="#/rating">Рейтинг</a>
        </div>
      </section>`, { tabs: true, tab: null });
    if (q.justLit) toast('Жарайсың! Бір шам жанды 🏮');
    q.justLit = false;
  }

  // ------------------------------------------------------------------ Рейтинг
  async function renderRating(page = 1) {
    let lb;
    try { lb = await api(`/api/leaderboard?page=${page}&size=20`); } catch (e) { return renderError(e.message); }
    const medal = (n) => (n === 1 ? '🥇' : n === 2 ? '🥈' : n === 3 ? '🥉' : n);
    mount(`
      <h1>Оқу рейтингі</h1>
      ${guide('Әр ертегіден ең жақсы нәтижең ғана есептеледі. Көп оқыған сайын жоғарылайсың!')}
      ${lb.me ? `<div class="rating my-rank"><div>Сенің орның: <b>${lb.me.rank}</b></div><p>${esc(lb.me.nickname)} · ${lb.me.stories} ертегі · ${num(lb.me.points)} ұпай</p></div>`
        : state.me ? '<p class="notice">Бір ертегіні оқып, тесттен өткенде рейтингке қосыласың!</p>'
        : '<p class="notice">Рейтингке қосылу үшін <a href="#/register">тіркел</a>.</p>'}
      <p class="muted small">Рейтинг ұпайы = тест + оқу + ауызша жауап (бағаланған болса). Барлығы ${num(lb.total)} бала.</p>
      ${lb.rows.length ? `<ol class="board">${lb.rows.map((r) => `
        <li class="${r.me ? 'me' : ''}">
          <span class="rk">${medal(r.rank)}</span>
          <span class="nm">${esc(r.nickname)}${r.me ? ' <small>(сен)</small>' : ''}</span>
          <span class="st">${r.stories} ертегі</span>
          <span class="pt">${num(r.points)}</span>
        </li>`).join('')}</ol>` : '<p class="empty">Рейтинг әзірге бос. Бірінші болып оқы!</p>'}
      ${lb.pages > 1 ? `<div class="pager">
        <button class="btn btn-ghost btn-sm" id="lbPrev" ${lb.page <= 1 ? 'disabled' : ''}>← Алдыңғы</button>
        <span>${lb.page} / ${lb.pages}</span>
        <button class="btn btn-ghost btn-sm" id="lbNext" ${lb.page >= lb.pages ? 'disabled' : ''}>Келесі →</button></div>` : ''}
      ${state.me ? '' : '<p class="center"><a class="btn btn-green" href="#/register">Тіркелу</a></p>'}
    `, { tabs: true, tab: 'rating' });
    const prev = document.getElementById('lbPrev');
    const next = document.getElementById('lbNext');
    if (prev) prev.onclick = () => renderRating(lb.page - 1);
    if (next) next.onclick = () => renderRating(lb.page + 1);
  }

  // ------------------------------------------------------------------ Жетістіктерім
  function renderAchievements() {
    const s = state.me.stats;
    const done = Object.values(state.progress).filter((p) => p.completed).sort((a, b) => b.bestPoints - a.bestPoints);
    const partial = done.filter((p) => !p.bestFull && p.bestPartial);
    mount(`
      <h1>Жетістіктерім</h1>
      ${guide(done.length ? `Сен ${done.length} шам жақтың! Келесі ертегі тағы бір шам жағады.` : 'Әр оқылған ертегі картада бір шам жағады.')}
      ${lampMap(null)}
      <div class="stats" style="margin-top:14px">
        <div class="stat"><b>${s.completed}</b><span>Оқыған ертегі</span></div>
        <div class="stat"><b>${s.lamps}</b><span>Жанған шам</span></div>
        <a class="stat" href="#/rating"><b>${s.rank || '—'}</b><span>Рейтингтегі орның</span></a>
      </div>
      <h2 class="section-title">Оқу рейтингі</h2>
      <div class="rating">
        <div><b>${num(s.points)}</b> ұпай</div>
        <p>Әр ертегіден тек ең жақсы нәтиже ғана кіреді.</p>
        ${partial.length ? `<p class="demo-line">${partial.length} ертегіде ауызша жауап бағаланбады: ол ертегілерде тест пен оқу ұпайы ғана есептелді.</p>` : ''}
      </div>
      <h2 class="section-title">Әр ертегідегі ең жақсы нәтиже</h2>
      <div class="best-list">${done.length ? done.map((p) => `
        <div class="best">
          <img src="${esc(p.cover)}" alt="" width="76" height="52">
          <div class="info"><h3>${esc(p.title)}</h3><p>Оқыдың: ${p.attempts} рет${p.bestFull && p.bestPartial ? ` · бағасыз: ${p.bestPartial.score}/${p.bestPartial.max}` : ''}</p></div>
          <div class="pts">${p.bestFull ? `${p.bestFull.total}<small>/ 100 ұпай</small>` : `${p.bestPartial.score}<small>/ ${p.bestPartial.max} тест+оқу</small>`}</div>
        </div>`).join('') : '<p class="empty">Әзірге аяқталған ертегі жоқ. Бірінші ертегіңді таңда!</p>'}</div>
    `, { tabs: true, tab: 'achievements' });
  }

  // ------------------------------------------------------------------ Менің оқуым
  function renderMy() {
    const all = Object.values(state.progress);
    const unfinished = all.filter((p) => p.readComplete || (p.inProgress && !(p.completed && p.page === 0))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const finished = all.filter((p) => p.completed).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    const row = (p) => {
      const page = p.readComplete ? p.pageCount : p.page + 1;
      const pct = Math.round((page / p.pageCount) * 100);
      return `
        <div class="best" style="flex-wrap:wrap">
          <img src="${esc(p.cover)}" alt="" width="76" height="52">
          <div class="info"><h3>${esc(p.title)}</h3><p>${p.readComplete ? 'Оқылды · тест күтіп тұр' : `${page}-бет / ${p.pageCount}`}</p>
            <div class="progress" style="margin-top:6px" role="progressbar" aria-label="Оқу барысы" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div></div>
          <a class="btn btn-peach btn-sm btn-block" href="#/${p.readComplete ? 'quiz' : 'read'}/${esc(p.storyId)}">${p.readComplete ? 'Тестке өту' : 'Оқуды жалғастыру'}</a>
        </div>`;
    };
    mount(`
      <h1>Менің оқуым</h1>
      ${guide(unfinished.length ? 'Тоқтаған жеріңнен жалғастыр!' : 'Қай ертегіні оқығың келеді?')}
      <h2 class="section-title">Жалғастыруға болады</h2>
      <div class="best-list">${unfinished.length ? unfinished.map(row).join('') : '<p class="empty">Аяқталмаған ертегі жоқ. <a href="#/">Жаңа ертегі таңда!</a></p>'}</div>
      <h2 class="section-title">Аяқталған ертегілер</h2>
      <div class="best-list">${finished.length ? finished.map((p) => {
        const d = p.completedAt ? new Date(p.completedAt).toLocaleDateString('kk-KZ', { day: 'numeric', month: 'long' }) : '';
        return `<div class="best"><img src="${esc(p.cover)}" alt="" width="76" height="52"><div class="info"><h3>${esc(p.title)}</h3><p>✓ Аяқталды${d ? ` · ${esc(d)}` : ''}</p></div><div class="pts">🏮</div></div>`;
      }).join('') : '<p class="empty">Әзірге аяқталған ертегі жоқ.</p>'}</div>

      <h2 class="section-title">Менің тіркелгім</h2>
      <div class="q-card account">
        <p>Атың: <b>${esc(state.me.user.nickname)}</b></p>
        <button class="btn btn-ghost btn-block" id="logoutBtn">Шығу</button>
        <details class="danger">
          <summary>Тіркелгіні өшіру</summary>
          <p class="muted small">Барлық оқу барысы, нәтижелер мен шамдар біржола өшеді. Растау үшін құпия сөзіңді жаз.</p>
          <label class="visually-hidden" for="delPw">Құпия сөз</label>
          <input class="input" id="delPw" type="password" autocomplete="current-password" placeholder="Құпия сөз">
          <p class="notice error" id="delErr" hidden></p>
          <button class="btn btn-rec btn-block" id="delBtn">Біржола өшіру</button>
        </details>
      </div>
    `, { tabs: true, tab: 'my' });
    document.getElementById('logoutBtn').onclick = async () => {
      try { await api('/api/auth/logout', { method: 'POST', json: {} }); } catch (e) { /* */ }
      state.me = null; state.progress = {}; state.quiz = null;
      location.hash = '#/welcome';
    };
    document.getElementById('delBtn').onclick = async () => {
      try {
        await api('/api/me', { method: 'DELETE', json: { password: document.getElementById('delPw').value } });
        state.me = null; state.progress = {}; local.lastNick = ''; saveLocal();
        toast('Тіркелгі өшірілді');
        location.hash = '#/welcome';
      } catch (e) { const el = document.getElementById('delErr'); el.textContent = e.message; el.hidden = false; }
    };
  }

  function renderError(msg) {
    mount(`${guide('Ой, бір нәрсе дұрыс болмады.')}<div class="q-card"><h1>Қате</h1><p class="notice error">${esc(msg)}</p><a class="btn btn-block" href="#/">Басты бетке</a></div>`, { tabs: true });
  }

  // ------------------------------------------------------------------ Маршрутизатор
  function route() {
    readerKeys = null;
    const hash = location.hash || '#/';
    const [pathPart, queryPart] = hash.slice(1).split('?');
    const parts = pathPart.split('/').filter(Boolean);
    const params = new URLSearchParams(queryPart || '');
    const name = parts[0] || '';

    if (name !== 'quiz') {
      stopRecording(); stopTracks();
      if (state.quiz && state.quiz.phase === 'result') state.quiz = null;
    }
    if (!state.me && !PUBLIC_ROUTES.includes(name)) { location.replace('#/welcome'); return; }
    if (state.me && (name === 'welcome' || name === 'login' || (name === 'register' && !state.reg))) { location.replace('#/'); return; }
    // Тіркелген бала үшін бәрі Ертегі ауылының ішінде: ертегілер, оқу, тест, жетістіктер, рейтинг
    if (state.me && !(name === 'register' && state.reg) && !['my', 'recover'].includes(name)) {
      const target = (name === 'read' || name === 'quiz') && parts[1] ? `/aul.html#read/${encodeURIComponent(parts[1])}` : '/aul.html';
      location.replace(target); return;
    }
    if (name !== 'register') { if (!state.me || (state.reg && state.reg.step !== 3)) state.reg = null; }

    if (name === 'welcome') return renderWelcome();
    if (name === 'register') return renderRegister();
    if (name === 'login') return renderLogin();
    if (name === 'recover') return renderRecover();
    if (name === 'rating') return renderRating();
    if (name === 'read' && parts[1]) {
      const pg = parseInt(params.get('page'), 10);
      return renderReader(parts[1], Number.isInteger(pg) ? pg : undefined);
    }
    if (name === 'quiz' && parts[1]) return renderQuiz(parts[1]);
    if (name === 'achievements') return renderAchievements();
    if (name === 'my') return renderMy();
    return renderHome();
  }

  async function init() {
    applyFont();
    try {
      state.config = await api('/api/config');
      await refreshMe();
      document.getElementById('demoBadge').hidden = !state.config.demo;
    } catch (e) {
      $app.innerHTML = guide('Кітап ашылмады. Интернетті тексеріп, бетті жаңартып көр.');
      return;
    }
    window.addEventListener('hashchange', route);
    route();
  }
  init();
})();

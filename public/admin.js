/* Әкімші беті: шолу, балалар, ертегілерді түзету және жариялау. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const root = $('admin');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let catalog = null;
  let filter = 'all';
  let query = '';

  const STATUS = { published: 'Жарияланған', draft: 'Жоба', missing: 'Жазылмаған' };
  const FOCUS = { action: 'Кейіпкер әрекеті', sequence: 'Оқиға реті', main_idea: 'Негізгі ой' };
  const SCENES = ['steppe', 'forest', 'mountain', 'lake', 'village', 'night', 'desert'];

  async function api(path, opts = {}) {
    const init = { ...opts, credentials: 'same-origin', headers: { ...(opts.headers || {}) } };
    if (init.method && init.method !== 'GET') init.headers['X-Ertegi'] = '1';
    if (opts.json !== undefined) {
      init.method = init.method || 'POST';
      init.headers['Content-Type'] = 'application/json';
      init.headers['X-Ertegi'] = '1';
      init.body = JSON.stringify(opts.json);
    }
    const res = await fetch(path, init);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.code === 'admin_auth') { showLogin(); throw new Error(data.error); }
    if (!res.ok) { const e = new Error(data.error || 'Қате'); e.status = res.status; throw e; }
    return data;
  }

  // ---------- Кіру ----------
  const forms = { login: $('loginForm'), setup: $('setupForm') };
  function showLogin() {
    $('tabs').hidden = true; $('logout').hidden = true;
    root.replaceChildren(forms.login); forms.login.hidden = false; $('login').focus();
  }
  function showSetup(first) {
    $('tabs').hidden = true; $('logout').hidden = true;
    root.replaceChildren(forms.setup); forms.setup.hidden = false;
    $('setupTitle').textContent = first ? 'Логин мен құпия сөз ойлап табыңыз' : 'Жаңа құпия сөз қою';
    $('setupNote').textContent = (first ? 'Бұл бір рет қана керек. ' : 'Құпия сөзді ұмытсаңыз, кілт арқылы жаңасын қоясыз. ')
      + 'Әкімші кілтін Render-дегі Environment → ADMIN_TOKEN жолынан көшіріп алыңыз.';
    $('toLogin').hidden = first;
    $('setupToken').focus();
  }
  const showErr = (id, msg) => { $(id).textContent = msg; $(id).hidden = false; };
  forms.login.onsubmit = async (e) => {
    e.preventDefault(); $('loginErr').hidden = true;
    try {
      await api('/api/admin-auth/login', { method: 'POST', json: { login: $('login').value, password: $('password').value } });
      $('password').value = ''; await load();
    } catch (err) { showErr('loginErr', err.message); }
  };
  forms.setup.onsubmit = async (e) => {
    e.preventDefault(); $('setupErr').hidden = true;
    if ($('setupPass').value !== $('setupPass2').value) return showErr('setupErr', 'Екі құпия сөз бірдей емес.');
    try {
      await api('/api/admin-auth/setup', { method: 'POST', json: { token: $('setupToken').value.trim(), login: $('setupLogin').value, password: $('setupPass').value } });
      for (const id of ['setupToken', 'setupPass', 'setupPass2']) $(id).value = '';
      await load();
    } catch (err) { showErr('setupErr', err.message); }
  };
  $('toSetup').onclick = () => showSetup(false);
  $('toLogin').onclick = showLogin;
  $('logout').onclick = async () => { await api('/api/admin-auth/logout', { method: 'POST', json: {} }).catch(() => {}); showLogin(); };

  let tab = 'overview';
  const fmtDate = (t) => t ? new Date(t).toLocaleString('kk-KZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const ago = (t) => {
    if (!t) return '—';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 2) return 'қазір';
    if (m < 60) return `${m} мин бұрын`;
    if (m < 1440) return `${Math.round(m / 60)} сағ бұрын`;
    return `${Math.round(m / 1440)} күн бұрын`;
  };

  async function load() {
    catalog = await api('/api/admin/catalog');
    $('logout').hidden = false;
    $('tabs').hidden = false;
    showTab(tab);
  }

  function showTab(t) {
    tab = t;
    document.querySelectorAll('#tabs [data-tab]').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === t ? 'page' : 'false'));
    if (t === 'overview') return renderOverview().catch(fail);
    if (t === 'users') return renderUsers().catch(fail);
    if (t === 'account') return renderAccount().catch(fail);
    renderList();
  }
  function fail(e) { root.innerHTML = `<p class="notice error">${esc(e.message)}</p>`; }
  document.querySelectorAll('#tabs [data-tab]').forEach((b) => b.onclick = () => showTab(b.dataset.tab));

  function attemptsTable(list, withName) {
    if (!list.length) return '<p class="muted">Әзірге нәтиже жоқ.</p>';
    return `<div class="att-list">${list.map((a) => `
      <article class="att">
        <div class="att-head">
          ${withName ? `<button class="link-btn" data-user="${a.userId}">${esc(a.nickname)}</button> · ` : ''}<b>${esc(a.title)}</b>
          <span class="att-pts">${a.points ?? '—'}${a.complete ? ' / 100' : ' ұпай'}</span>
        </div>
        <small class="muted">${fmtDate(a.at)} · тест ${a.test ?? '—'}/45 · ауызша ${a.oral == null ? 'бағаланбаған' : `${a.oral}/40`} · оқу ${a.reading ?? '—'}/15</small>
        ${a.answer ? `<p class="att-ans"><span class="badge ${a.method === 'voice' ? 'published' : 'draft'}">${a.method === 'voice' ? 'дауыспен' : 'жазып'}</span> «${esc(a.answer)}»</p>` : ''}
        ${a.feedback ? `<p class="att-fb">ЖИ пікірі: ${esc(a.feedback)}${a.oralScores ? ` <small>(сәйкестік ${a.oralScores.relevance}/20, негіздеу ${a.oralScores.evidence}/20)</small>` : ''}</p>` : ''}
        ${a.quiz && a.quiz.length ? `<details class="att-quiz"><summary>Тест сұрақтары мен жауаптары</summary>
          <ol>${a.quiz.map((q) => `<li><b>${esc(q.question)}</b>${q.page ? ` <small class="muted">(${q.page}-бет)</small>` : ''}
            <ul>${(q.options || []).map((o, i) => `<li class="${i === q.correct ? 'q-right' : ''} ${i === q.chosen && i !== q.correct ? 'q-wrong' : ''}">${i === q.chosen ? '👉 ' : ''}${esc(o)}${i === q.correct ? ' ✓' : ''}</li>`).join('')}</ul></li>`).join('')}</ol>
          ${a.openQuestion ? `<p><b>Ауызша сұрақ:</b> ${esc(a.openQuestion)}</p>` : ''}
        </details>` : ''}
      </article>`).join('')}</div>`;
  }
  const INV = { pending: 'күтіп тұр', accepted: 'қабылдады', declined: 'бас тартты', replaced: 'қайта шақырылды', done: 'келді' };
  const DUEL = { new: 'басталмады', open: 'досы әлі ойнамады', done: 'ойнап болды', declined: 'бас тартты' };
  const miniList = (title, rows, fn) => `<details class="det"><summary>${title} <span class="muted">(${rows.length})</span></summary>
    ${rows.length ? `<ol class="mini">${rows.map(fn).join('')}</ol>` : '<p class="muted small">Әзірге жоқ.</p>'}</details>`;
  function detailHtml(d) {
    const LOOKN = { boy: 'ұл', girl: 'қыз' };
    return `
      <h2 class="section-title">Ауылдағы үйі мен ойындары</h2>
      <div class="stats stats-4">
        <div class="stat"><b>${d.parts.length}/${d.partsTotal}</b><span>Үй бөлігі</span></div>
        <div class="stat"><b>${d.balance}</b><span>Қазіргі ою</span></div>
        <div class="stat"><b>${d.pagesWeek}</b><span>Осы аптада бет</span></div>
        <div class="stat"><b>${d.playsToday}</b><span>Бүгін ойнады</span></div>
      </div>
      <p class="muted small">Үйінде: ${d.parts.length ? esc(d.parts.join(', ')) : 'әлі ештеңе жоқ'}.<br>
        Ашық ойындар (${d.games.length}): ${esc(d.games.join(', '))}.<br>
        Барлық жинаған ою: ${d.earned} · барлық оқыған беті: ${d.pagesTotal}${d.avatar ? ` · бейнесі: ${LOOKN[d.avatar.type] || ''}` : ''}</p>
      ${miniList('Ойындары', d.plays, (r) => `<li><b>${esc(r.name)}</b><span>${r.n} рет · соңғысы ${ago(r.last)}</span></li>`)}
      ${miniList('Ою тарихы', d.ledger, (r) => `<li><b>${esc(r.label)}</b><span>${r.amount > 0 ? '+' : ''}${r.amount} · ${fmtDate(r.at)}</span></li>`)}
      ${miniList('Достарымен ойындары', d.duels || [], (r) => `<li><b>${esc(r.game)} · ${r.started ? 'шақырды' : 'шақырылды'}: ${esc(r.who)}</b><span>${DUEL[r.status] || esc(r.status)}${r.my != null ? ` · ${r.my}${r.their != null ? ' : ' + r.their : ''}` : ''} · ${fmtDate(r.at)}</span></li>`)}
      ${miniList('Жіберген жылы сөздері', d.phrasesSent, (r) => `<li><b>«${esc(r.text)}» → ${esc(r.who)}</b><span>${fmtDate(r.at)}</span></li>`)}
      ${miniList('Алған жылы сөздері', d.phrasesGot, (r) => `<li><b>${esc(r.who)}: «${esc(r.text)}»</b><span>${fmtDate(r.at)}</span></li>`)}
      ${miniList('Қонаққа шақырғандары', d.invitesSent, (r) => `<li><b>${esc(r.who)}</b><span>${INV[r.status] || esc(r.status)} · ${fmtDate(r.at)}</span></li>`)}
      ${miniList('Оны шақырғандар', d.invitesGot, (r) => `<li><b>${esc(r.who)}</b><span>${INV[r.status] || esc(r.status)} · ${fmtDate(r.at)}</span></li>`)}
      ${miniList('Қонаққа барған үйлері', d.visitsMade, (r) => `<li><b>${esc(r.who)}</b><span>${fmtDate(r.at)}</span></li>`)}
      ${miniList('Үйіне келгендер', d.visitsGot, (r) => `<li><b>${esc(r.who)}</b><span>${fmtDate(r.at)}</span></li>`)}
      ${miniList('Бұғаттағандары', d.blocked, (r) => `<li><b>${esc(r.who)}</b><span>${fmtDate(r.at)}</span></li>`)}
      ${miniList('Оны бұғаттағандар', d.blockedBy, (r) => `<li><b>${esc(r.who)}</b><span>${fmtDate(r.at)}</span></li>`)}`;
  }
  function bindUserLinks() { root.querySelectorAll('[data-user]').forEach((b) => b.onclick = () => openUser(b.dataset.user)); }

  async function renderOverview() {
    const o = await api('/api/admin/overview');
    const max = Math.max(1, ...o.days.map((d) => Math.max(d.finished, d.registered)));
    root.innerHTML = `
      <h1>Шолу</h1>
      ${o.demo ? '<p class="notice">OPENAI_API_KEY орнатылмаған: сайт демо режимде.</p>' : ''}
      <section class="preview-card">
        <h2 class="section-title">Сайтты бала ретінде көру</h2>
        <p class="muted small">Тексеру тіркелгісі ашылады: оны балалар көрмейді, ол рейтингке де, статистикаға да кірмейді, балаларға хабар жібермейді. Ойын шегі жоқ.</p>
        <p class="muted small">Ауылда үш <b>демо-дос</b> тұрады (Айгөлек, Ерлан, Дана). Оларды тек сіз көресіз. Олар сізге жазады, ойынға шақырады, сіздің сөзіңізге жауап береді, шақыруыңызға қонаққа келеді, ойын кезегін ойнайды. Батырманы қайта басқанда таныстыру басынан басталады.</p>
        <div class="row">
          <button class="btn" id="pvFull">Бәрі ашық: толық үй, 11 ойын, 12 кітап</button>
          <button class="btn btn-ghost" id="pvEmpty">Басынан: бос үй, 3000 ою, сөре бос</button>
        </div>
        <p class="notice error" id="pvMsg" hidden></p>
      </section>
      <div class="stats stats-4">
        <div class="stat"><b>${o.users}</b><span>Барлық бала</span></div>
        <div class="stat"><b>${o.newWeek}</b><span>Осы аптада тіркелді</span></div>
        <div class="stat"><b>${o.activeToday}</b><span>Бүгін кірді</span></div>
        <div class="stat"><b>${o.activeWeek}</b><span>Аптада белсенді</span></div>
        <div class="stat"><b>${o.finishedTotal}</b><span>Аяқталған ертегі</span></div>
        <div class="stat"><b>${o.finishedWeek}</b><span>Осы аптада</span></div>
        <div class="stat"><b>${o.avgPoints ?? '—'}</b><span>Орташа ұпай</span></div>
        <div class="stat"><b>${o.oralVoice}/${o.oralTotal}</b><span>Дауыспен жауап</span></div>
      </div>
      <h2 class="section-title">Соңғы 14 күн</h2>
      <div class="chart" role="img" aria-label="Күн сайынғы аяқталған ертегілер мен тіркелулер">
        ${o.days.map((d) => `<div class="bar-col" title="${d.day}: ${d.finished} ертегі, ${d.registered} тіркелу">
          <div class="bars"><span class="bar fin" style="height:${(d.finished / max) * 100}%"></span><span class="bar reg" style="height:${(d.registered / max) * 100}%"></span></div>
          <small>${d.day.slice(0, 2)}</small></div>`).join('')}
      </div>
      <p class="legend"><span class="dot fin"></span> аяқталған ертегі <span class="dot reg"></span> жаңа бала</p>
      <div class="two-col">
        <section><h2 class="section-title">Ең көп оқылған</h2>
          ${o.topStories.length ? `<ol class="mini">${o.topStories.map((s) => `<li><b>${esc(s.title)}</b><span>${s.done} бала · орт. ${s.avg}</span></li>`).join('')}</ol>` : '<p class="muted">Әзірге жоқ.</p>'}
        </section>
        <section><h2 class="section-title">Тесті қиын ертегілер</h2>
          ${o.hardQuestions.length ? `<ol class="mini">${o.hardQuestions.map((s) => `<li><button class="link-btn" data-story="${esc(s.id)}">${esc(s.title)}</button><span>тест ${s.testPct}% · ${s.tries} рет</span></li>`).join('')}</ol>` : '<p class="muted">Кемінде 3 рет тапсырылған ертегі әлі жоқ.</p>'}
        </section>
      </div>
      ${villageBlock(o.village)}
      <h2 class="section-title">Соңғы нәтижелер</h2>
      ${attemptsTable(o.recent, true)}`;
    bindUserLinks();
    const preview = async (mode) => {
      const w = window.open('about:blank', '_blank');
      try {
        await api('/api/admin/preview', { json: { mode } });
        if (w) w.location.href = '/'; else location.href = '/';
      } catch (e) { if (w) w.close(); $('pvMsg').textContent = e.message; $('pvMsg').hidden = false; }
    };
    $('pvFull').onclick = () => preview('full');
    $('pvEmpty').onclick = () => preview('empty');
    bindGoal();
    root.querySelectorAll('[data-story]').forEach((b) => b.onclick = () => { tab = 'stories'; openStory(b.dataset.story); });
  }

  // Ертегі ауылы: ою, үйлер, апталық мақсат
  function villageBlock(v) {
    if (!v) return '';
    const g = v.goal, pct = Math.min(100, Math.round((g.pages / g.goal) * 100));
    return `
      <h2 class="section-title">Ертегі ауылы</h2>
      <div class="village-goal">
        <div><b>Осы аптаның мақсаты: ${g.pages} / ${g.goal} бет</b> ${g.reached ? '<span class="tag ok">Той болды</span>' : ''}</div>
        <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="${g.goal}" aria-valuenow="${Math.min(g.pages, g.goal)}" aria-label="Апталық мақсат"><span style="width:${pct}%"></span></div>
        <form id="goalForm" class="goal-form">
          <label for="goalInput">Апталық мақсат (бет)</label>
          <input id="goalInput" type="number" inputmode="numeric" min="10" max="1000000" step="1" value="${g.goal}" required>
          <button class="btn btn-sm" type="submit">Сақтау</button>
          <span class="muted" id="goalMsg" role="status"></span>
        </form>
        <p class="muted">Бүкіл ауыл бір аптада (дүйсенбіден бастап) осынша бет оқыса, бәйтерек жарқырап, ауылда той болады.</p>
      </div>
      <div class="stats stats-4">
        <div class="stat"><b>${v.homes}</b><span>Үй тігілген</span></div>
        <div class="stat"><b>${v.fullHomes}</b><span>Толық үй</span></div>
        <div class="stat"><b>${v.earned}</b><span>Жиналған ою</span></div>
        <div class="stat"><b>${v.spent}</b><span>Жұмсалған ою</span></div>
        <div class="stat"><b>${v.invitesWeek}</b><span>Шақыру (апта)</span></div>
        <div class="stat"><b>${v.visitsWeek}</b><span>Қонаққа бару (апта)</span></div>
        <div class="stat"><b>${v.reactionsWeek}</b><span>Жылы сөз (апта)</span></div>
        <div class="stat"><b>${v.blocks}</b><span>Бұғаттау</span></div>
        <div class="stat"><b>${v.playsToday ?? 0}</b><span>Ойын (бүгін)</span></div>
        <div class="stat"><b>${v.playsWeek ?? 0}</b><span>Ойын (апта)</span></div>
      </div>
      ${v.gamesWeek && v.gamesWeek.length ? `<h3 class="sub-title">Аптаның ойындары <small class="muted">(бір балаға күніне ${v.dailyPlays} ойын)</small></h3><ol class="mini">${v.gamesWeek.map((g) => `<li><b>${esc(g.name)}</b><span>${g.n} рет</span></li>`).join('')}</ol>` : ''}
      ${v.celebrations.length ? `<h3 class="sub-title">Соңғы тойлар</h3><ol class="mini">${v.celebrations.map((c) => `<li><b>${fmtDate(c.weekStart).slice(0, 10)} аптасы</b><span>${c.pages} / ${c.goal} бет · той: ${fmtDate(c.reachedAt)}</span></li>`).join('')}</ol>` : ''}`;
  }
  function bindGoal() {
    const f = $('goalForm'); if (!f) return;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const goal = Number($('goalInput').value);
      try { await api('/api/admin/village/goal', { method: 'PUT', json: { goal } }); $('goalMsg').textContent = 'Сақталды'; setTimeout(renderOverview, 700); }
      catch (err) { $('goalMsg').textContent = err.message; }
    };
  }

  let uq = '', usort = 'recent', upage = 1;
  const picked = new Set();
  async function renderUsers() {
    const d = await api(`/api/admin/users?q=${encodeURIComponent(uq)}&sort=${usort}&page=${upage}`);
    const SORT = { recent: 'Соңғы кірген', new: 'Жаңа тіркелген', points: 'Ою', stories: 'Ертегі саны' };
    root.innerHTML = `
      <h1>Балалар <small class="muted">(${d.total})</small></h1>
      <div class="filters">${Object.entries(SORT).map(([k, v]) => `<button class="filter ${usort === k ? 'on' : ''}" data-s="${k}">${v}</button>`).join('')}</div>
      <input class="input" id="uq" type="search" placeholder="Баланың аты бойынша іздеу…" value="${esc(uq)}">
      <div class="row pick-bar">
        <label class="check"><input type="checkbox" id="pickAll"> Осы беттегінің бәрі</label>
        <button class="btn btn-ghost btn-sm" id="delPicked" ${picked.size ? '' : 'disabled'}>Таңдалғандарды өшіру (${picked.size})</button>
      </div>
      <p class="notice error" id="pickMsg" hidden></p>
      <div class="table-wrap"><table class="utable">
        <thead><tr><th><span class="visually-hidden">Таңдау</span></th><th>Бала</th><th>Ою</th><th>Ертегі</th><th>Оқып жүр</th><th>Соңғы кіруі</th><th>Тіркелді</th></tr></thead>
        <tbody>${d.rows.map((u) => `<tr>
          <td><input type="checkbox" class="pick" data-pick="${u.id}" aria-label="${esc(u.nickname)} таңдау" ${picked.has(u.id) ? 'checked' : ''}></td>
          <td><button class="link-btn" data-user="${u.id}">${esc(u.nickname)}</button></td>
          <td>${u.points}</td><td>${u.done}</td><td>${u.reading}</td><td>${ago(u.lastActive)}</td><td>${fmtDate(u.createdAt).split(',')[0]}</td>
        </tr>`).join('') || '<tr><td colspan="7" class="muted">Ешкім табылмады.</td></tr>'}</tbody>
      </table></div>
      ${d.pages > 1 ? `<div class="row pager"><button class="btn btn-ghost btn-sm" id="prev" ${d.page <= 1 ? 'disabled' : ''}>← Алдыңғы</button><span>${d.page} / ${d.pages}</span><button class="btn btn-ghost btn-sm" id="next" ${d.page >= d.pages ? 'disabled' : ''}>Келесі →</button></div>` : ''}
      <section class="danger" id="cleanBox">
        <h2 class="section-title">Тазалау</h2>
        <p class="muted">Қатысушыларды бірден көп өшіру. Алдымен кімдер өшетінін көресіз, сосын растайсыз. Өшірілген баланың тіркелгісі, ою, үйі және рейтингтегі орны біржола жойылады.</p>
        <div class="clean-kinds">
          <label class="check"><input type="radio" name="ck" value="empty" checked> Ештеңе оқымағандар, тіркелгеніне <input class="input days" id="dEmpty" type="number" min="0" max="3650" value="7"> күннен асқан</label>
          <label class="check"><input type="radio" name="ck" value="inactive"> Соңғы <input class="input days" id="dInactive" type="number" min="7" max="3650" value="90"> күнде кірмегендер</label>
          <label class="check"><input type="radio" name="ck" value="all"> Барлық балалар (сайтты толық тазалау)</label>
        </div>
        <button class="btn btn-ghost" id="cleanPreview">Кімдер өшетінін көру</button>
        <div id="cleanOut"></div>
      </section>`;
    root.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { usort = b.dataset.s; upage = 1; renderUsers().catch(fail); });
    let timer;
    $('uq').oninput = (e) => { clearTimeout(timer); timer = setTimeout(async () => { uq = e.target.value.trim(); upage = 1; await renderUsers().catch(fail); const i = $('uq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
    if ($('prev')) $('prev').onclick = () => { upage--; renderUsers().catch(fail); };
    if ($('next')) $('next').onclick = () => { upage++; renderUsers().catch(fail); };
    bindUserLinks();

    // Таңдап өшіру
    const boxes = [...root.querySelectorAll('[data-pick]')];
    const sync = () => {
      const b = $('delPicked'); b.disabled = !picked.size; b.classList.remove('btn-danger'); armed = false;
      b.textContent = `Таңдалғандарды өшіру (${picked.size})`;
      $('pickAll').checked = boxes.length > 0 && boxes.every((x) => x.checked);
    };
    let armed = false;
    boxes.forEach((x) => x.onchange = () => { const id = Number(x.dataset.pick); x.checked ? picked.add(id) : picked.delete(id); sync(); });
    $('pickAll').onchange = (e) => { boxes.forEach((x) => { x.checked = e.target.checked; const id = Number(x.dataset.pick); x.checked ? picked.add(id) : picked.delete(id); }); sync(); };
    sync();
    $('delPicked').onclick = async () => {
      if (!picked.size) return;
      const b = $('delPicked');
      if (!armed) { armed = true; b.textContent = `Растау: ${picked.size} баланы біржола өшіру`; b.classList.add('btn-danger'); return; }
      try {
        const r = await api('/api/admin/users/delete', { json: { ids: [...picked] } });
        picked.clear(); upage = 1;
        await renderUsers();
        $('pickMsg').textContent = `${r.deleted} бала өшірілді.`; $('pickMsg').className = 'notice ok'; $('pickMsg').hidden = false;
      } catch (e) { $('pickMsg').textContent = e.message; $('pickMsg').hidden = false; }
    };

    // Тазалау: алдын ала қарау → растау
    $('cleanPreview').onclick = async () => {
      const kind = root.querySelector('input[name="ck"]:checked').value;
      const days = kind === 'empty' ? $('dEmpty').value : kind === 'inactive' ? $('dInactive').value : 0;
      const out = $('cleanOut');
      try {
        const r = await api(`/api/admin/cleanup?kind=${kind}&days=${encodeURIComponent(days)}`);
        if (!r.count) { out.innerHTML = '<p class="notice ok">Бұл шартқа сай бала жоқ. Өшіретін ешкім жоқ.</p>'; return; }
        out.innerHTML = `
          <p class="notice error"><b>${r.count} бала</b> біржола өшеді${r.sample.length ? `: ${r.sample.map(esc).join(', ')}${r.count > r.sample.length ? ' және тағы басқалары' : ''}` : ''}.</p>
          ${kind === 'all' ? `<label class="check"><input type="checkbox" id="resetVillage" checked> Ауылдың той тарихын да тазалау</label>
            <label class="label" for="cleanPhrase">Растау үшін <b>БАРЛЫҒЫН ӨШІРУ</b> деп жазыңыз</label>
            <input class="input" id="cleanPhrase" autocomplete="off">` : ''}
          <div class="row"><button class="btn btn-danger" id="cleanGo">${r.count} баланы өшіру</button><button class="btn btn-ghost" id="cleanCancel">Бас тарту</button></div>
          <p class="notice error" id="cleanMsg" hidden></p>`;
        $('cleanCancel').onclick = () => { out.innerHTML = ''; };
        $('cleanGo').onclick = async () => {
          try {
            const res = await api('/api/admin/cleanup', { json: { kind, days: r.days, confirm: r.count, phrase: $('cleanPhrase') ? $('cleanPhrase').value.trim() : undefined, resetVillage: $('resetVillage') ? $('resetVillage').checked : false } });
            picked.clear(); upage = 1;
            await renderUsers();
            $('cleanOut').innerHTML = `<p class="notice ok">Тазаланды: ${res.deleted} бала өшірілді.</p>`;
            $('cleanBox').scrollIntoView({ block: 'nearest' });
          } catch (e) { $('cleanMsg').textContent = e.message; $('cleanMsg').hidden = false; }
        };
      } catch (e) { out.innerHTML = `<p class="notice error">${esc(e.message)}</p>`; }
    };
  }

  async function openUser(id) {
    const u = await api(`/api/admin/users/${encodeURIComponent(id)}`).catch(fail);
    if (!u) return;
    const done = u.progress.filter((p) => p.completed);
    const reading = u.progress.filter((p) => p.inProgress);
    root.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="back">← Балалар</button>
      <h1>${esc(u.nickname)}</h1>
      <p class="muted">Тіркелді: ${fmtDate(u.createdAt)} · рейтингте ${u.rank ? `${u.rank}-орын` : 'әлі жоқ'}</p>
      <div class="stats">
        <div class="stat"><b>${done.reduce((a, p) => a + p.bestPoints, 0)}</b><span>Ою (рейтинг)</span></div>
        <div class="stat"><b>${done.length}</b><span>Аяқталған ертегі</span></div>
        <div class="stat"><b>${reading.length}</b><span>Оқып жүр</span></div>
      </div>
      ${u.village && !u.detail ? `<p class="muted">Ауылда: үйі ${u.village.level}/10 бөлік · ою ${u.village.balance} (барлығы ${u.village.earned}) · шақыру ${u.village.invitesSent} · бұғаттағандар ${u.village.blockedBy}</p>` : ''}
      ${u.detail ? detailHtml(u.detail) : ''}
      ${reading.length ? `<h2 class="section-title">Оқып жүрген ертегілері</h2><ol class="mini">${reading.map((p) => `<li><b>${esc(p.title)}</b><span>${p.page}/${p.totalPages} бет · ${ago(p.updatedAt)}</span></li>`).join('')}</ol>` : ''}
      ${done.length ? `<h2 class="section-title">Ең жақсы нәтижелері</h2><ol class="mini">${done.map((p) => `<li><b>${esc(p.title)}</b><span>${p.bestPoints} ою · ${p.attempts} рет</span></li>`).join('')}</ol>` : ''}
      <h2 class="section-title">Барлық әрекеттері мен ауызша жауаптары</h2>
      ${attemptsTable(u.attempts, false)}
      <form class="row rename" id="renameForm">
        <label class="label" for="newNick">Атын өзгерту (ат орынсыз болса)</label>
        <input class="input" id="newNick" maxlength="20" value="${esc(u.nickname)}" autocomplete="off">
        <button class="btn btn-ghost" type="submit">Сақтау</button>
        <p class="notice" id="renameMsg" hidden></p>
      </form>
      <div class="danger">
        <h2 class="section-title">Тіркелгіні өшіру</h2>
        <p class="muted">Баланың барлық деректері мен рейтингтегі орны біржола өшеді. Атын ғана өзгерту керек болса, жоғарыдағы «Атын өзгерту» жолын қолданыңыз.</p>
        <button class="btn btn-ghost" id="del">Өшіру</button>
        <p class="notice error" id="delMsg" hidden></p>
      </div>`;
    window.scrollTo(0, 0);
    $('back').onclick = () => showTab('users');
    $('renameForm').onsubmit = async (e) => {
      e.preventDefault();
      const m = $('renameMsg');
      try {
        const r = await api(`/api/admin/users/${encodeURIComponent(u.id)}/nickname`, { method: 'PUT', json: { nickname: $('newNick').value } });
        root.querySelector('h1').textContent = r.nickname;
        m.textContent = `Сақталды. Бала енді «${r.nickname}» деген атпен кіреді.`; m.className = 'notice ok';
      } catch (err) { m.textContent = err.message; m.className = 'notice error'; }
      m.hidden = false;
    };
    let armed = false;
    $('del').onclick = async () => {
      if (!armed) { armed = true; $('del').textContent = 'Растау: біржола өшіру'; $('del').classList.add('btn-danger'); return; }
      try { await api(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: 'DELETE', json: {} }); showTab('users'); }
      catch (e) { $('delMsg').textContent = e.message; $('delMsg').hidden = false; }
    };
  }

  function renderList() {
    const c = catalog.counts;
    const items = catalog.items.filter((i) => (filter === 'all' || i.status === filter) && (!query || i.title.toLowerCase().includes(query) || i.id.includes(query)));
    tab = 'stories';
    document.querySelectorAll('#tabs [data-tab]').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === 'stories' ? 'page' : 'false'));
    root.innerHTML = `
      <h1>Ертегілер</h1>
      ${catalog.demo ? '<p class="notice">OPENAI_API_KEY орнатылмаған: ЖИ арқылы жазу өшірулі. Ертегілерді қолмен қосуға немесе түзетуге болады.</p>' : ''}
      <div class="stats">
        <div class="stat"><b>${c.published}</b><span>Жарияланған</span></div>
        <div class="stat"><b>${c.draft}</b><span>Тексеруді күтеді</span></div>
        <div class="stat"><b>${c.missing}</b><span>Жазылмаған</span></div>
      </div>
      <p class="muted small">Барлық жазылмағанды бірден жазу үшін серверде: <code>npm run generate</code></p>
      <div class="filters">
        ${['all', 'draft', 'published', 'missing'].map((f) => `<button class="filter ${filter === f ? 'on' : ''}" data-f="${f}">${f === 'all' ? 'Барлығы' : STATUS[f]}</button>`).join('')}
      </div>
      <input class="input" id="aq" type="search" placeholder="Іздеу…" value="${esc(query)}">
      <ol class="admin-list">${items.map((i) => `
        <li>
          <button class="admin-item" data-id="${esc(i.id)}">
            <span class="badge ${i.status}">${STATUS[i.status] || i.status}</span>
            <b>${i.sort ? `${i.sort}. ` : ''}${esc(i.title)}</b>
            <small>${esc(i.id)} · ${esc(i.age || '')} · ${i.kind === 'folk' ? 'халық' : 'төл'}${i.source ? ` · ${esc(i.source)}` : ''}</small>
          </button>
        </li>`).join('')}</ol>`;
    root.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filter = b.dataset.f; renderList(); });
    $('aq').oninput = (e) => { query = e.target.value.trim().toLowerCase(); const pos = e.target.selectionStart; renderList(); $('aq').focus(); $('aq').setSelectionRange(pos, pos); };
    root.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => openStory(b.dataset.id));
    window.scrollTo(0, 0);
  }

  async function openStory(id, msg) {
    const item = catalog.items.find((i) => i.id === id);
    let s = null;
    if (item.status !== 'missing') s = await api(`/api/admin/stories/${encodeURIComponent(id)}`);
    const quiz = (s && s.quiz) || { questions: ['action', 'sequence', 'main_idea'].map((f) => ({ focus: f, question: '', options: ['', '', ''], correct: 0, page: 1 })), openQuestion: '' };
    root.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="back">← Тізімге</button>
      <h1>${esc(s ? s.title : item.plannedTitle || item.title)}</h1>
      <p><span class="badge ${item.status}">${STATUS[item.status]}</span> <small class="muted">${esc(id)}${s ? ` · ${esc(s.source || '')}` : ''}</small></p>
      ${item.premise ? `<p class="notice ok"><b>Идея:</b> ${esc(item.premise)}</p>` : ''}
      ${msg ? `<p class="notice ${msg.error ? 'error' : 'ok'}" role="status">${esc(msg.text)}</p>` : ''}
      <div class="row">
        ${item.status !== 'published' && !catalog.demo ? `<button class="btn btn-peach" id="gen">${s ? '🔁 ЖИ-мен қайта жазу' : '✨ ЖИ-мен жазу'}</button>` : ''}
        ${s && item.status === 'draft' ? '<button class="btn btn-green" id="pub">✓ Жариялау</button>' : ''}
        ${s && item.status === 'published' ? '<button class="btn btn-ghost" id="unpub">Жобаға қайтару</button>' : ''}
      </div>
      <form id="ed" class="q-card editor" novalidate>
        <div class="ed-top">
          <img src="/covers/${encodeURIComponent(id)}.svg" alt="" width="160" height="100">
          <div>
            <label class="field-label" for="title">Атауы</label>
            <input class="input" id="title" value="${esc(s ? s.title : item.plannedTitle || item.title)}">
            <div class="row">
              <label>Жас тобы<select class="input" id="age">${['7–9 жас', '8–10 жас', '9–11 жас', '7–11 жас'].map((a) => `<option ${((s && s.age) || item.age) === a ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
              <label>Көрініс<select class="input" id="scene">${SCENES.map((x) => `<option ${((s && s.scene) || item.scene) === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
            </div>
          </div>
        </div>
        <label class="field-label" for="pages">Беттер (беттердің арасын бос жолмен бөліңіз, 4–7 бет)</label>
        <textarea id="pages" rows="14">${esc(s ? s.pages.join('\n\n') : '')}</textarea>
        <h2 class="section-title">Тест</h2>
        ${quiz.questions.map((q, i) => `
          <fieldset class="qq">
            <legend>${i + 1}-сұрақ · ${FOCUS[q.focus] || q.focus}</legend>
            <input type="hidden" id="f${i}" value="${esc(q.focus)}">
            <input class="input" id="q${i}" value="${esc(q.question)}" aria-label="Сұрақ">
            ${q.options.map((o, j) => `<label class="opt"><input type="radio" name="c${i}" value="${j}" ${q.correct === j ? 'checked' : ''} aria-label="Дұрыс жауап"><input class="input" id="o${i}_${j}" value="${esc(o)}" aria-label="${j + 1}-нұсқа"></label>`).join('')}
            <label>Жауап табылатын бет <input class="input page-n" id="p${i}" type="number" min="1" max="7" value="${q.page}"></label>
          </fieldset>`).join('')}
        <label class="field-label" for="open">Ашық (ауызша) сұрақ</label>
        <input class="input" id="open" value="${esc(quiz.openQuestion)}">
        <p class="notice error" id="edErr" hidden></p>
        <div class="row" style="margin-top:14px">
          <button class="btn" type="submit">Сақтау</button>
        </div>
      </form>`;
    window.scrollTo(0, 0);
    $('back').onclick = async () => { await load(); };
    const act = async (fn, okText) => {
      try { await fn(); await reloadCatalog(); openStory(id, { text: okText }); } catch (e) { openStory(id, { text: e.message, error: true }); }
    };
    if ($('gen')) $('gen').onclick = (e) => { e.target.disabled = true; e.target.textContent = 'Жазылып жатыр… (20–40 с)'; act(() => api(`/api/admin/generate/${id}`, { json: {} }), 'ЖИ ертегіні жазды. Оқып, тексеріңіз.'); };
    if ($('pub')) $('pub').onclick = () => act(() => api(`/api/admin/stories/${id}/status`, { json: { status: 'published' } }), 'Жарияланды: балалар енді көреді.');
    if ($('unpub')) $('unpub').onclick = () => act(() => api(`/api/admin/stories/${id}/status`, { json: { status: 'draft' } }), 'Жобаға қайтарылды.');
    $('ed').onsubmit = (e) => {
      e.preventDefault();
      const body = {
        title: $('title').value, age: $('age').value, scene: $('scene').value, kind: item.kind,
        pages: $('pages').value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
        quiz: {
          questions: [0, 1, 2].map((i) => ({
            focus: $(`f${i}`).value, question: $(`q${i}`).value,
            options: [0, 1, 2].map((j) => $(`o${i}_${j}`).value),
            correct: Number((root.querySelector(`input[name="c${i}"]:checked`) || {}).value || 0),
            page: Number($(`p${i}`).value)
          })),
          openQuestion: $('open').value
        }
      };
      act(() => api(`/api/admin/stories/${id}`, { method: 'PUT', json: body }), 'Сақталды.');
    };
  }

  async function reloadCatalog() { catalog = await api('/api/admin/catalog'); }

  async function renderAccount() {
    const me = await api('/api/admin/me');
    root.innerHTML = `
      <h1>Баптау</h1>
      <form class="q-card login" id="pwForm">
        <h2 class="section-title">Логин мен құпия сөзді ауыстыру</h2>
        <label class="field-label" for="pwLogin">Логин</label>
        <input class="input" id="pwLogin" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(me.login || '')}" minlength="3" maxlength="40" required>
        <label class="field-label" for="pwCur">Қазіргі құпия сөз</label>
        <input class="input" id="pwCur" type="password" autocomplete="current-password" required>
        <label class="field-label" for="pwNew">Жаңа құпия сөз (кемінде 10 таңба)</label>
        <input class="input" id="pwNew" type="password" autocomplete="new-password" minlength="10" maxlength="128" required>
        <label class="field-label" for="pwNew2">Жаңа құпия сөзді қайталаңыз</label>
        <input class="input" id="pwNew2" type="password" autocomplete="new-password" minlength="10" maxlength="128" required>
        <p class="notice" id="pwMsg" role="status" hidden></p>
        <button class="btn btn-green btn-block" style="margin-top:12px">Сақтау</button>
      </form>`;
    $('pwForm').onsubmit = async (e) => {
      e.preventDefault();
      const msg = (t, bad) => { $('pwMsg').textContent = t; $('pwMsg').classList.toggle('error', Boolean(bad)); $('pwMsg').hidden = false; };
      if ($('pwNew').value !== $('pwNew2').value) return msg('Екі құпия сөз бірдей емес.', true);
      try {
        await api('/api/admin/account', { method: 'POST', json: { current: $('pwCur').value, login: $('pwLogin').value, password: $('pwNew').value } });
        for (const id of ['pwCur', 'pwNew', 'pwNew2']) $(id).value = '';
        msg('Сақталды. Басқа құрылғылардағы кіру жабылды.');
      } catch (err) { msg(err.message, true); }
    };
  }

  (async () => {
    try {
      const st = await (await fetch('/api/admin-auth/status', { credentials: 'same-origin' })).json();
      if (st.loggedIn) await load();
      else if (!st.configured) showSetup(true);
      else showLogin();
    } catch (e) { fail(e); }
  })();
})();

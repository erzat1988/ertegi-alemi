/* Редактор беті: ЖИ жазған ертегілерді оқып, түзетіп, жариялау. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const root = $('admin');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let token = sessionStorage.getItem('ertegi-admin') || '';
  let catalog = null;
  let filter = 'all';
  let query = '';

  const STATUS = { published: 'Жарияланған', draft: 'Жоба', missing: 'Жазылмаған' };
  const FOCUS = { action: 'Кейіпкер әрекеті', sequence: 'Оқиға реті', main_idea: 'Негізгі ой' };
  const SCENES = ['steppe', 'forest', 'mountain', 'lake', 'village', 'night', 'desert'];

  async function api(path, opts = {}) {
    const init = { ...opts, headers: { 'X-Admin-Token': token, ...(opts.headers || {}) } };
    if (opts.json !== undefined) {
      init.method = init.method || 'POST';
      init.headers['Content-Type'] = 'application/json';
      init.headers['X-Ertegi'] = '1';
      init.body = JSON.stringify(opts.json);
    }
    const res = await fetch(path, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || 'Қате'); e.status = res.status; throw e; }
    return data;
  }

  $('tokenForm').onsubmit = async (e) => {
    e.preventDefault();
    token = $('token').value.trim();
    try { await load(); sessionStorage.setItem('ertegi-admin', token); } catch (err) { $('tokenErr').textContent = err.message; $('tokenErr').hidden = false; }
  };
  $('logout').onclick = () => { sessionStorage.removeItem('ertegi-admin'); location.reload(); };

  async function load() {
    catalog = await api('/api/admin/catalog');
    $('logout').hidden = false;
    renderList();
  }

  function renderList() {
    const c = catalog.counts;
    const items = catalog.items.filter((i) => (filter === 'all' || i.status === filter) && (!query || i.title.toLowerCase().includes(query) || i.id.includes(query)));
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

  if (token) load().catch(() => { sessionStorage.removeItem('ertegi-admin'); token = ''; });
})();

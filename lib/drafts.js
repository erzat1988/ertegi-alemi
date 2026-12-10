'use strict';
// data/drafts/*.js ішіндегі ертегілерді оқып, тексеріп, сайттың пішіміне келтіреді.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { validateStoryDraft } = require('./content');

const DIR = path.join(__dirname, '..', 'data', 'drafts');
const FOCUS = { a: 'action', s: 'sequence', m: 'main_idea' };

// Дұрыс жауап әрдайым бір орында тұрмауы үшін нұсқаларды тұрақты (әр іске қосқанда бірдей) ретпен араластырамыз.
function shuffle(options, correct, seed) {
  const h = [...crypto.createHash('sha256').update(seed).digest()];
  const order = [0, 1, 2].sort((x, y) => h[x] - h[y] || x - y);
  return { options: order.map((i) => options[i]), correct_index: order.indexOf(correct) };
}

// [{ file, draft, story|null }] — story === null болса, тексеруден өтпеген.
function loadDrafts() {
  if (!fs.existsSync(DIR)) return [];
  const out = [];
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.js')).sort()) {
    for (const d of require(path.join(DIR, f))) {
      const story = validateStoryDraft({
        title: d.title,
        pages: d.pages,
        quiz: { questions: d.q.map(([f2, question, options, correct, page], qi) => ({ focus: FOCUS[f2], question, page, ...shuffle(options, correct, `${d.id}:${qi}`) })), open_question: d.open }
      });
      out.push({ file: f, draft: d, story });
    }
  }
  return out;
}

// Редактор оқып, бекіткен ертегілердің тізімі (data/drafts/approved.json).
function approvedIds() {
  try { return new Set(JSON.parse(fs.readFileSync(path.join(DIR, 'approved.json'), 'utf8')).ids || []); } catch (e) { return new Set(); }
}

module.exports = { loadDrafts, approvedIds };

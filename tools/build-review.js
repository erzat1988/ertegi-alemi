'use strict';
// Деректер қорындағы 100 ертегіні тексеруге арналған review/stories.json файлына шығарады.
//   node tools/build-review.js
const origEmit = process.emitWarning;
process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : origEmit.call(process, w, ...a));
const fs = require('fs');
const path = require('path');
const repo = require('../lib/repo');
const { catalog } = require('../data/catalog');
repo.seed();
const rows = catalog.map((c) => {
  const s = repo.getStory(c.id, { includeDrafts: true });
  if (!s) return { id: c.id, n: c.sort, title: c.title, missing: true };
  const q = s.quiz;
  return {
    id: s.id, n: c.sort, title: s.title, kind: c.kind, age: s.age, minutes: s.minutes, status: s.status,
    pages: s.pages,
    questions: q.questions.map((x) => ({ f: x.focus, q: x.question, o: x.options, c: x.correct ?? x.correct_index, p: x.page })),
    open: q.open_question || q.openQuestion
  };
});
const out = path.join(__dirname, '..', 'review', 'stories.json');
fs.writeFileSync(out, '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n');
console.log(`${rows.length} ертегі → ${out} (${Math.round(fs.statSync(out).size / 1024)} KB), жоқ: ${rows.filter((r) => r.missing).length}`);

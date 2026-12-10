'use strict';
// data/drafts/*.js ішіндегі ертегілерді тексеріп, деректер қорына қосады.
//   node tools/import-drafts.js            — жаңаларын «жоба» ретінде қосады (жарияланғандарға тимейді)
//   node tools/import-drafts.js --publish  — қосып, бірден жариялайды (тек тексерілгеннен кейін!)
// data/drafts/approved.json тізіміндегі ертегілерді сервер іске қосылғанда өзі жариялайды.
const origEmit = process.emitWarning;
process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : origEmit.call(process, w, ...a));
const repo = require('../lib/repo');
const { loadDrafts } = require('../lib/drafts');

const publish = process.argv.includes('--publish');
repo.seed();

let ok = 0, bad = 0, skipped = 0;
for (const { file, draft: d, story } of loadDrafts()) {
  const item = repo.catalogById.get(d.id);
  if (!item) { console.log(`✘ ${file}: ${d.id} — тізімде жоқ`); bad++; continue; }
  if (!story) { console.log(`✘ ${file}: ${d.id} — тексеруден өтпеді`); bad++; continue; }
  const existing = repo.getStory(d.id, { includeDrafts: true });
  if (existing && existing.status === 'published' && !publish) { skipped++; continue; }
  repo.saveStory({ id: d.id, title: story.title, kind: item.kind, age: item.age, scene: item.scene, pages: story.pages, quiz: story.quiz, status: publish ? 'published' : 'draft', source: 'claude', sort: item.sort });
  ok++;
}
console.log(`Қосылды: ${ok}, қате: ${bad}, өткізілді: ${skipped}`);
if (bad) process.exitCode = 1;

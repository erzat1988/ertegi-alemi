'use strict';
// data/catalog.js тізімі бойынша ертегілерді OpenAI арқылы жазады.
// Әр ертегі тестімен бірге «жоба» (draft) болып сақталады; редактор /admin.html бетінде тексеріп жариялайды.
//
//   node tools/generate-stories.js                 — әлі жазылмағанның бәрі
//   node tools/generate-stories.js --limit 10      — алғашқы 10-ы
//   node tools/generate-stories.js --only dombyra,kiik
//   node tools/generate-stories.js --concurrency 3
//   node tools/generate-stories.js --overwrite-drafts   — жобаларды қайта жазу (жарияланғандарға тимейді)

require('dotenv').config();
const origEmit = process.emitWarning;
process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : origEmit.call(process, w, ...a));

const { config } = require('../lib/openai');
const { generateStoryWithAI } = require('../lib/content');
const repo = require('../lib/repo');
const { catalog } = require('../data/catalog');

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const limit = Number(opt('limit', 1000));
const concurrency = Math.min(Math.max(Number(opt('concurrency', 3)), 1), 8);
const only = opt('only', '') ? new Set(opt('only').split(',').map((s) => s.trim())) : null;
const overwrite = args.includes('--overwrite-drafts');

if (config.demo) {
  console.error('OPENAI_API_KEY жоқ. .env файлына кілтті жазып, қайта іске қосыңыз.');
  process.exit(1);
}

repo.seed();
const todo = catalog.filter((c) => {
  if (only && !only.has(c.id)) return false;
  const s = repo.getStory(c.id, { includeDrafts: true });
  if (!s) return true;
  return overwrite && s.status === 'draft';
}).slice(0, limit);

console.log(`Жазылатын ертегі: ${todo.length} (модель: ${config.storyModel}, қатар: ${concurrency})`);
let done = 0, failed = 0;
const failures = [];

async function worker() {
  while (todo.length) {
    const item = todo.shift();
    const t0 = Date.now();
    try {
      const s = await generateStoryWithAI(item);
      repo.saveStory({ id: item.id, title: s.title, kind: item.kind, age: item.age, scene: item.scene, pages: s.pages, quiz: s.quiz, status: 'draft', source: 'ai', sort: item.sort });
      done++;
      console.log(`✔ ${item.id} — «${s.title}» (${s.pages.length} бет, ${((Date.now() - t0) / 1000).toFixed(1)} с)`);
    } catch (e) {
      failed++;
      failures.push(item.id);
      console.log(`✘ ${item.id} — ${e.message}`);
    }
  }
}

Promise.all(Array.from({ length: concurrency }, worker)).then(() => {
  console.log(`\nДайын: ${done}, сәтсіз: ${failed}${failures.length ? ` (${failures.join(', ')})` : ''}`);
  console.log('Келесі қадам: /admin.html бетінде жобаларды оқып, түзетіп, жариялаңыз.');
});

'use strict';
// Ертегі мұқабасын SVG түрінде салады (қағаздан қиылған қабаттар стилі).
// Көрініс түрі (scene) мен ертегі id-інен алынған хэш әр мұқабаны әртүрлі етеді.

const crypto = require('crypto');

function rng(seed) {
  let h = crypto.createHash('sha256').update(seed).digest();
  let i = 0;
  return () => {
    if (i >= h.length - 1) { h = crypto.createHash('sha256').update(h).digest(); i = 0; }
    const v = h.readUInt16BE(i) / 65536;
    i += 2;
    return v;
  };
}

const SKIES = {
  steppe: ['#cfeaf2', '#f6efdc'],
  forest: ['#d7efe6', '#f2f7ea'],
  mountain: ['#bfe0ee', '#eef6f6'],
  lake: ['#c6e7f1', '#eaf6f8'],
  village: ['#fde3cf', '#fbf3e6'],
  night: ['#253f66', '#7fa3c4'],
  desert: ['#fbe0c2', '#fcf1df']
};
const GROUNDS = {
  steppe: ['#d9cf8f', '#b9d79a', '#9fcf98'],
  forest: ['#8fcca0', '#6cb58f', '#4f9474'],
  mountain: ['#a9d2e2', '#7fbfd3', '#a8d9b0'],
  lake: ['#a8d9b0', '#8fcca0', '#9fd6e8'],
  village: ['#b9e0c1', '#a8d9b0', '#8fcca0'],
  night: ['#4d6f93', '#3f6386', '#5f9e7d'],
  desert: ['#f2cf9a', '#e9b97c', '#f6dcb0']
};

function hill(y, amp, r, w = 320) {
  const a = y - amp * (0.4 + r());
  const b = y - amp * (0.4 + r());
  return `M0 ${y} Q${80 + r() * 40} ${a} ${160} ${y - amp * 0.5} T${w} ${b} V200 H0Z`;
}
const yurt = (x, y, s, band) => `<g filter="url(#c)"><path d="M${x} ${y} v${-12 * s} q${18 * s} ${-22 * s} ${36 * s} 0 v${12 * s}z" fill="#fffaf0"/><rect x="${x}" y="${y - 13 * s}" width="${36 * s}" height="${4 * s}" fill="${band}"/><path d="M${x + 12 * s} ${y} v${-9 * s} h${12 * s} v${9 * s}z" fill="#e07a5f"/></g>`;
const fir = (x, y, h, c) => `<path d="M${x - h * 0.32} ${y} L${x} ${y - h} L${x + h * 0.32} ${y}Z" fill="${c}"/>`;
const bird = (x, y, s) => `<path d="M${x} ${y} q${6 * s} ${-6 * s} ${12 * s} 0 q${6 * s} ${-6 * s} ${12 * s} 0" fill="none" stroke="#1f3a5f" stroke-width="${2 * s}" stroke-linecap="round"/>`;

function coverSvg(id, scene = 'steppe', title = '') {
  const r = rng(`${id}:${scene}`);
  const sc = SKIES[scene] ? scene : 'steppe';
  const [sky1, sky2] = SKIES[sc];
  const g = GROUNDS[sc];
  const accents = ['#f4a582', '#7cc4d8', '#9fd3a8', '#f2b84b'];
  const accent = accents[Math.floor(r() * accents.length)];
  const parts = [];

  // күн немесе ай
  const sx = 40 + r() * 240;
  if (sc === 'night') {
    parts.push(`<circle cx="${sx}" cy="44" r="18" fill="#fff3c4" filter="url(#c)"/><circle cx="${sx + 8}" cy="38" r="15" fill="${sky1}"/>`);
    for (let i = 0; i < 14; i++) parts.push(`<circle cx="${(r() * 320).toFixed(1)}" cy="${(r() * 90).toFixed(1)}" r="${(0.8 + r() * 1.6).toFixed(1)}" fill="#fff8dc"/>`);
  } else {
    parts.push(`<circle cx="${sx}" cy="${40 + r() * 16}" r="${16 + r() * 8}" fill="${sc === 'desert' ? '#f7b267' : '#f7c29b'}" filter="url(#c)"/>`);
    const cx = (sx + 140) % 300;
    parts.push(`<path d="M${cx} 54 q6 -12 18 -7 q6 -10 18 -3 q12 0 11 11 h-47z" fill="#fff" filter="url(#c)"/>`);
    if (r() > 0.4) parts.push(bird(40 + r() * 220, 70 + r() * 20, 0.8 + r() * 0.4));
  }

  if (sc === 'mountain' || (sc === 'lake' && r() > 0.3) || (sc === 'night' && r() > 0.5)) {
    const p = 60 + r() * 60, q = 180 + r() * 80;
    parts.push(`<g filter="url(#c)"><path d="M-10 140 L${p} ${50 + r() * 20} L${p + 50} 110 L${q} ${40 + r() * 20} L330 140Z" fill="${sc === 'night' ? '#3a5a80' : '#a9d2e2'}"/></g>`);
  }

  parts.push(`<path d="${hill(150, 40, r)}" fill="${g[0]}" filter="url(#c)"/>`);

  if (sc === 'lake') {
    parts.push(`<ellipse cx="${120 + r() * 80}" cy="168" rx="${70 + r() * 30}" ry="16" fill="#cdeef7" filter="url(#c)"/>`);
    parts.push(`<path d="M150 166 q10 -4 20 0 M190 172 q10 -4 20 0" stroke="#8fcfe3" stroke-width="2" fill="none" stroke-linecap="round"/>`);
  }
  if (sc === 'forest' || sc === 'mountain' || (sc === 'night' && r() > 0.4)) {
    const n = sc === 'forest' ? 9 : 4;
    let trees = '';
    for (let i = 0; i < n; i++) {
      const x = 10 + r() * 300;
      trees += fir(x, 150 + r() * 25, 26 + r() * 30, g[1 + (i % 2)]);
    }
    parts.push(`<g filter="url(#c)">${trees}</g>`);
  }
  if (sc === 'desert') {
    parts.push(`<g filter="url(#c)"><path d="M${60 + r() * 160} 160 v-34 q0 -8 6 -8 q6 0 6 8 v34z" fill="#6cb58f"/></g>`);
  }

  parts.push(`<path d="${hill(176, 22, r)}" fill="${g[2]}" filter="url(#c)"/>`);

  if (sc === 'village' || sc === 'steppe' || r() > 0.6) {
    const yx = 30 + r() * 220;
    parts.push(yurt(yx, 182, 1, accent));
    if (sc === 'village') parts.push(yurt((yx + 70) % 270, 188, 0.8, '#7cc4d8'));
  }
  // қошқар мүйіз өрнегі
  parts.push(`<g fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round" opacity=".9"><path d="M150 194 q-10 0 -10 -6 q0 -5 5 -5 q4 0 4 4"/><path d="M170 194 q10 0 10 -6 q0 -5 -5 -5 q-4 0 -4 4"/><path d="M150 194 h20"/></g>`);

  const label = String(title).replace(/[<>&"]/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" role="img" aria-label="${label}">
<defs><filter id="c" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2.2" flood-color="#1f3a5f" flood-opacity=".2"/></filter>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${sky2}"/></linearGradient></defs>
<rect width="320" height="200" fill="url(#g)"/>
${parts.join('\n')}
</svg>`;
}

module.exports = { coverSvg };

// Ертегі ауылы: 3D көрініс (Three.js). Деректер мен батырмалар aul.js-те.
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { makeKid, makeHorse, makeSheep, makeCamel, makeEagle, makeDog, cleanLook, lookFromName, toon, toonMap, bake, ornamentBand, ram, outlineMat } from './figures.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Үйлер екі шеңберде тұрады; гүлдер мен төбешіктер үйлердің орнына түспейді
const RINGS = [9.5, 14.5, 19.2];
const LANTERN_R = 7.4;
const nearRing = (r) => [...RINGS, LANTERN_R].some((R) => Math.abs(r - R) < 1.9);
const PART_IDS = ['kerege', 'uyq', 'shanyraq', 'tuyrlyq', 'esik', 'baskur', 'tekemet', 'sandyq', 'dombyra', 'tutin'];
const hasPart = (p, id) => (p.parts ? p.parts.includes(id) : PART_IDS.indexOf(id) < p.level);
// Бұрынғы автоматты аттардың («Батыл Бота 43») санын ғана қысқартамыз; бала өзі жазған атқа тимейміз
const short = (n) => String(n).replace(/^(\p{L}+ \p{L}+) [1-9]\d$/u, '$1');
const BOOK_COLORS = ['#C4473A', '#2F6DB0', '#4F8A5B', '#E9A93B', '#8E2E25', '#1E2547'];

// ------------------------------------------------------------ Сахна
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const DAY_SKY = new THREE.Color('#BFDCE8'), EVE_SKY = new THREE.Color('#2A2F5C');
scene.background = DAY_SKY.clone();
scene.fog = new THREE.Fog(DAY_SKY.clone(), 45, 95);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
const controls = new OrbitControls(camera, canvas);
// Ауылды еркін қарау: жақындату, алыстап сырттан шолу, үстінен қарау, екі саусақпен жылжыту
controls.enablePan = true; controls.screenSpacePanning = false;
controls.enableDamping = !reduce;
controls.minDistance = 6; controls.maxDistance = 95;
controls.minPolarAngle = 0.05; controls.maxPolarAngle = 1.45;
controls.addEventListener('change', () => {
  if (inside) return;
  const t = controls.target, r = Math.hypot(t.x, t.z);
  if (r > 26) { camera.position.x -= t.x * (1 - 26 / r); camera.position.z -= t.z * (1 - 26 / r); t.x *= 26 / r; t.z *= 26 / r; }
  if (t.y < 0) t.y = 0; if (t.y > 8) t.y = 8;
});
controls.target.set(0, 1.6, 0);
camera.position.set(0, 17, 30);
controls.autoRotateSpeed = 0.6;

const hemi = new THREE.HemisphereLight('#FFF6E5', '#6F8F6A', 1.6);
const sun = new THREE.DirectionalLight('#FFFFFF', 1.5);
sun.position.set(12, 20, 8);
scene.add(hemi, sun);

// Бүкіл ауыл балалар мен жануарлар сияқты мультфильм көлеңкесімен (toon) сызылады
const mat = (c, extra = {}) => { const { flatShading, ...rest } = extra; return new THREE.MeshToonMaterial({ color: c, gradientMap: toon('#FFFFFF').gradientMap, ...rest }); };
const ol = (m, t = 0.03) => { m.add(new THREE.Mesh(m.geometry, outlineMat(t))); return m; };
const M = {
  grass: mat('#8DBF8F'), grassDark: mat('#4F8A5B'), river: mat('#7FB4C9'), wood: mat('#8A5A3B'), woodDark: mat('#6E4329'),
  red: mat('#C4473A'), gold: mat('#E9A93B'), rock: mat('#A9A2B8'), snow: mat('#FFFFFF'), leaf: mat('#4F8A5B'), leaf2: mat('#6FA56F'),
  white: mat('#F7F0E3'), dark: mat('#1E2547'), shadow: new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.14, depthWrite: false })
};

// Жер: дөңгелек жайлау
const ground = new THREE.Mesh(new THREE.CylinderGeometry(24, 25.5, 2, 48, 1), M.grass);
ground.position.y = -1; scene.add(ground);
const rim = new THREE.Mesh(new THREE.CylinderGeometry(25.5, 22, 3, 48, 1), mat('#C9A27A'));
rim.position.y = -3.5; scene.add(rim);
// Көл
const lake = new THREE.Mesh(new THREE.CircleGeometry(3.6, 28), M.river);
lake.rotation.x = -Math.PI / 2; lake.scale.set(0.7, 0.7, 1); lake.position.set(-16.4, 0.03, 12.3); scene.add(lake);
// Тау етегі: аралдың бір жағындағы таулар
for (let i = 0; i < 9; i++) {
  if (i === 4) continue; // ортасында — құрмет төбесі
  const a = Math.PI * 1.12 + (i / 8) * Math.PI * 0.76, r = 21.2 + (i % 2) * 1.0;
  const h = 4.2 + ((i * 5) % 4) * 1.1, rad = 2.6 + (i % 3) * 0.5;
  const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 6), M.rock);
  m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); m.rotation.y = i; scene.add(m);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.38 * 1.1, h * 0.38, 6), M.snow);
  cap.position.set(m.position.x, h * 0.81 + 0.03, m.position.z); cap.rotation.y = i; scene.add(cap);
}
// Төбешіктер мен гүлдер
for (let i = 0; i < 26; i++) {
  const a = i * 2.4, r = 5 + (i * 37 % 17);
  if (nearRing(r)) continue;
  const b = ol(new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + (i % 3) * 0.25, 2), M.grassDark), 0.04);
  b.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r); b.scale.y = 0.6; scene.add(b);
}
const tulipGeo = new THREE.ConeGeometry(0.16, 0.34, 5);
for (let i = 0; i < 60; i++) {
  const a = i * 1.7, r = 4 + (i * 53 % 190) / 10;
  if (nearRing(r)) continue;
  const t = new THREE.Mesh(tulipGeo, i % 3 ? M.red : M.gold);
  t.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r); t.rotation.x = Math.PI; scene.add(t);
}
function blob(x, z, r) {
  const s = new THREE.Mesh(new THREE.CircleGeometry(r, 20), M.shadow);
  s.rotation.x = -Math.PI / 2; s.position.set(x, 0.03, z); scene.add(s); return s;
}

// ------------------------------------------------------------ Бәйтерек
const tree = new THREE.Group(); scene.add(tree);
const trunk = ol(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.75, 5, 12), M.wood), 0.04);
trunk.position.y = 2.5; tree.add(trunk);
const crown = new THREE.Group(); crown.position.y = 5; tree.add(crown);
const leafSpots = [[0, 0.6, 0, 1.9], [1.5, 0.1, 0.4, 1.3], [-1.4, 0.2, -0.3, 1.35], [0.3, 0.2, 1.4, 1.2], [-0.4, 0.3, -1.4, 1.2], [1.0, 1.4, -0.6, 1.0], [-1.0, 1.3, 0.7, 1.0]];
const leaves = leafSpots.map(([x, y, z, r], i) => {
  const l = ol(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 3), i % 2 ? M.leaf : M.leaf2), 0.05);
  l.position.set(x, y, z); crown.add(l); return l;
});
// Алтын жұмыртқа ұясы
const nest = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.16, 6, 14), M.wood);
nest.rotation.x = Math.PI / 2; nest.position.y = 2.75; crown.add(nest);
const eggMat = new THREE.MeshLambertMaterial({ color: '#E9A93B', emissive: '#E9A93B', emissiveIntensity: 0.1, flatShading: true });
const egg = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), eggMat);
egg.scale.set(1, 1.3, 1); egg.position.y = 3.15; crown.add(egg);
const glow = new THREE.PointLight('#FFD27A', 0, 18);
glow.position.y = 3.3; crown.add(glow);
blob(0, 0, 2.6);

// Алтыбақан
const swing = new THREE.Group(); swing.position.set(5.2, 0, -2.6); swing.rotation.y = 0.9; scene.add(swing);
for (const s of [-1.3, 1.3]) for (const t of [-0.7, 0.7]) {
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.3, 5), M.wood);
  leg.position.set(s, 1.55, t * 0.55); leg.rotation.x = t * 0.42; swing.add(leg);
}
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 5), M.wood);
beam.rotation.z = Math.PI / 2; beam.position.y = 3.1; swing.add(beam);
const seat = new THREE.Group(); seat.position.y = 3.1; swing.add(seat);
for (const s of [-0.5, 0.5]) { const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.4, 4), M.dark); rope.position.set(s, -1.2, 0); seat.add(rope); }
const plank = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.35), M.red); plank.position.y = -2.4; seat.add(plank);

// ------------------------------------------------------------ Киіз үй
const latticeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.strokeStyle = '#8A5A3B'; g.lineWidth = 7;
  for (let i = -128; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 1); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const latticeMat = new THREE.MeshLambertMaterial({ map: latticeTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
const smokeGeo = new THREE.IcosahedronGeometry(0.22, 0);
const smokeMat = new THREE.MeshLambertMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8, flatShading: true });
const smokes = [];

// Киіз үйдің ою-өрнекті текстуралары (canvas, бір рет салынып, қайта қолданылады)
const yTex = new Map();
function ytex(key, w, h, draw) {
  if (!yTex.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; yTex.set(key, t);
  }
  return yTex.get(key);
}
const tint = (hex, k) => { const c = new THREE.Color(hex), o = {}; c.getHSL(o); c.setHSL(o.h, o.s, Math.max(0, Math.min(1, o.l + k))); return '#' + c.getHexString(); };
function feltTex(felt, band) {
  return ytex('wall' + felt + band, 1024, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, tint(felt, 0.03)); g.addColorStop(1, tint(felt, -0.05)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = tint(felt, -0.08); x.lineWidth = 2; x.setLineDash([10, 8]);
    for (const y of [0.42, 0.78]) { x.beginPath(); x.moveTo(0, h * y); x.lineTo(w, h * y); x.stroke(); }
    x.setLineDash([]);
    if (band) ornamentBand(x, 0, h * 0.26, w, 12, '#B83A32', '#F2C14E');
  });
}
function roofTex(felt) {
  return ytex('roof' + felt, 1024, 256, (x, w, h) => {
    x.fillStyle = tint(felt, 0.02); x.fillRect(0, 0, w, h);
    x.strokeStyle = tint(felt, -0.07); x.lineWidth = 3;
    for (let i = 0; i < 28; i++) { const X = (i + 0.5) * w / 28; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, h); x.stroke(); }  // уықтардың ізі
    x.fillStyle = '#B83A32'; x.fillRect(0, h * 0.9, w, h * 0.1); x.fillStyle = '#F2C14E'; x.fillRect(0, h * 0.88, w, h * 0.025);
  });
}
function doorTex(color) {
  return ytex('door' + color, 128, 192, (x, w, h) => {
    x.fillStyle = color; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#F2C14E'; x.lineWidth = 7; x.strokeRect(8, 8, w - 16, h - 16); x.lineWidth = 3; x.strokeRect(20, 20, w - 40, h - 40);
    ram(x, w / 2, h * 0.36, 26, '#F2C14E', 5); ram(x, w / 2, h * 0.7, 20, '#F2C14E', 4);
  });
}
const rugTex = ytex('rug', 256, 256, (x, w) => {
  x.fillStyle = '#E9A93B'; x.beginPath(); x.arc(w / 2, w / 2, w / 2, 0, 7); x.fill();
  x.fillStyle = '#B83A32'; x.beginPath(); x.arc(w / 2, w / 2, w * 0.4, 0, 7); x.fill();
  x.fillStyle = '#F7E3B0'; x.beginPath(); x.arc(w / 2, w / 2, w * 0.18, 0, 7); x.fill();
  for (let i = 0; i < 4; i++) { x.save(); x.translate(w / 2, w / 2); x.rotate(i * Math.PI / 2); ram(x, 0, -w * 0.29, 22, '#F2C14E', 6); x.restore(); }
  ram(x, w / 2, w / 2 + 4, 18, '#B83A32', 5);
});
const bandTex = ytex('band', 1024, 64, (x, w, h) => ornamentBand(x, 0, h, w, 14, '#B83A32', '#F2C14E'));
const Y = { red: toon('#C4473A'), gold: toon('#E9A93B'), wood: toon('#8A5A3B'), woodDark: toon('#6E4329'), rope: toon('#5B3A28'), white: toon('#F7F0E3') };
function makeYurt(p) {
  const g = new THREE.Group();
  const has = (id) => hasPart(p, id), R = 1.25, H = 0.95, felt = p.felt || '#F7F0E3';
  if (has('kerege') && !has('tuyrlyq')) { const w = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 24, 1, true), latticeMat); w.position.y = H / 2; g.add(w); }
  if (has('uyq') && !has('tuyrlyq')) {
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const from = new THREE.Vector3(Math.cos(a) * R, H, Math.sin(a) * R), mid = new THREE.Vector3(Math.cos(a) * R * 0.7, H + 0.5, Math.sin(a) * R * 0.7);
      const to = new THREE.Vector3(Math.cos(a) * 0.3, H + 0.78, Math.sin(a) * 0.3);
      for (const [A, B] of [[from, mid], [mid, to]]) {
        const dir = B.clone().sub(A);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, dir.length(), 6), Y.red);
        pole.position.copy(A).add(B).multiplyScalar(0.5); pole.quaternion.setFromUnitVectors(up, dir.normalize()); g.add(pole);
      }
    }
  }
  if (has('tuyrlyq')) {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.01, H, 40, 1, true), toonMap(feltTex(felt, has('baskur')))); wall.position.y = H / 2; g.add(wall);
    const prof = [[R + 0.1, H - 0.03], [R * 0.97, H + 0.16], [R * 0.74, H + 0.46], [0.48, H + 0.68], [0.33, H + 0.78]].map(([r, y]) => new THREE.Vector2(r, y));
    const roof = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), toonMap(roofTex(felt))); g.add(roof);
    for (const y of [H * 0.4, H * 0.72]) { const r = new THREE.Mesh(new THREE.TorusGeometry(R + 0.012, 0.014, 6, 48), Y.rope); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
  }
  if (has('shanyraq')) {
    const sh = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 8, 24), Y.gold); sh.rotation.x = Math.PI / 2; sh.position.y = H + 0.79; g.add(sh);
    for (const r of [0, Math.PI / 2]) { const k = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.022, 6, 16, Math.PI), Y.red); k.scale.y = 0.45; k.rotation.y = r; k.position.y = H + 0.79; g.add(k); }  // күлдіреуіш
  }
  if (has('esik')) {
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.84, 0.1), Y.woodDark); fr.position.set(0, 0.42, R - 0.01); g.add(fr);
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.74, 0.12), [Y.woodDark, Y.woodDark, Y.woodDark, Y.woodDark, toonMap(doorTex(p.door || '#C4473A')), Y.woodDark]);
    d.position.set(0, 0.38, R + 0.01); d.userData.keep = true; g.add(d);
  }
  if (has('baskur') && !has('tuyrlyq')) { const band = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.14, 40, 1, true), toonMap(bandTex)); band.position.y = H - 0.1; g.add(band); }
  if (has('tekemet')) { const rug = new THREE.Mesh(new THREE.CircleGeometry(0.48, 32), toonMap(rugTex)); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.04, R + 0.78); g.add(rug); }
  if (has('sandyq')) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.36, 0.38), Y.red); ch.position.set(R + 0.55, 0.2, 0.5); g.add(ch);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.42), Y.gold); lid.position.set(R + 0.55, 0.41, 0.5); g.add(lid);
    for (const dx of [-0.26, 0.26]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.4), Y.gold); s.position.set(R + 0.55 + dx, 0.2, 0.5); g.add(s); }
    for (const dx of [-0.31, 0.31]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.07), Y.woodDark); f.position.set(R + 0.55 + dx, 0.02, 0.5); g.add(f); }
  }
  if (has('dombyra')) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), toon('#C27F45')); body.scale.set(0.75, 1, 0.38); body.position.set(-R - 0.3, 0.25, 0.7); g.add(body);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), toon('#3A2418')); hole.position.set(-R - 0.3, 0.3, 0.7 + 0.085); g.add(hole);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.9, 8), Y.woodDark); neck.position.set(-R - 0.2, 0.75, 0.7); neck.rotation.z = -0.2; g.add(neck);
  }
  bake(g, { outline: 0.02 });
  if (has('tutin')) for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(smokeGeo, smokeMat); s.userData.phase = i / 3; s.userData.base = H + 0.9; g.add(s); smokes.push(s); }
  return g;
}

function makeLabel(text, me, max = 14) {
  if (text.length > max) text = text.slice(0, max - 1) + '…'; // ұзын ат ауылдағы белгіні тым кеңейтпесін
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  const font = '800 44px Nunito, system-ui, sans-serif';
  g.font = font; const w = Math.ceil(g.measureText(text).width) + 48;
  c.width = w; c.height = 76; g.font = font;
  // me: баланың өз үйі (қызыл), 'place': ауылдың жерлері (алтын), басқалар — ақ
  g.fillStyle = me === 'place' ? '#E9A93B' : me ? '#C4473A' : 'rgba(255,255,255,0.95)';
  g.beginPath(); g.roundRect(2, 2, w - 4, 72, 36); g.fill();
  g.fillStyle = me && me !== 'place' ? '#FFFFFF' : '#1E2547'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, w / 2, 40);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.renderOrder = 10; s.scale.set((w / 76) * 0.55, 0.55, 1); return s;
}

// ------------------------------------------------------------ Жануарлар
// Жұмсақ, домалақ пішіндер: ертегі кітабындағыдай сүйкімді болсын
const soft = (c) => new THREE.MeshLambertMaterial({ color: c });
const UP = new THREE.Vector3(0, 1, 0);
// Екі нүктенің арасына капсула қою (аяқ, мойын, бас үшін)
function bone(parent, a, b, r, m) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, d.length() - r * 2 + r), 4, 10), m);
  c.position.copy(A).add(B).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(UP, d.normalize()); parent.add(c); return c;
}
function ball(parent, [x, y, z], r, m, sx = 1, sy = 1, sz = 1) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); b.position.set(x, y, z); b.scale.set(sx, sy, sz); parent.add(b); return b;
}
const EYE = soft('#1E2547'), SHINE = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
function eyes(parent, x, y, z, r = 0.035) {
  for (const s of [-1, 1]) { ball(parent, [x, y, z * s], r, EYE); ball(parent, [x + r * 0.5, y + r * 0.4, z * s + 0.012 * s], r * 0.35, SHINE); }
}
// Аяқ: жамбастан айналатын топ (жүргенде тербеледі)
function leg(parent, x, z, hipY, len, r, m, hoofM) {
  const pivot = new THREE.Group(); pivot.position.set(x, hipY, z); parent.add(pivot);
  bone(pivot, [0, 0, 0], [0, -len + r, 0], r, m);
  if (hoofM) ball(pivot, [0.02, -len + 0.03, 0], r * 1.15, hoofM, 1.1, 0.6, 1.1);
  return pivot;
}

const animals = [];
// Жайылып жүрген жылқылар: біреуі ерттелген, ақбоз биенің соңынан құлыны ереді
[[{ coat: '#8A5A3B', mane: '#3B2A22', saddle: true, blaze: true, socks: true }, 12, 0],
 [{ coat: '#3B2A22', mane: '#1E1612' }, 12, 0.3],
 [{ coat: '#F2E6CF', mane: '#B9A27E' }, 12, 2.6],
 [{ coat: '#F2E6CF', mane: '#B9A27E', foal: true }, 12.8, 2.587]].forEach(([o, r, off]) => {
  const h = makeHorse(o); scene.add(h.g); animals.push({ ...h, r, off, speed: 0.05, kind: 'walk' });
});
const camel = makeCamel(); scene.add(camel.g); animals.push({ ...camel, r: 22.2, off: 4.1, speed: -0.03, kind: 'walk' });
for (let i = 0; i < 11; i++) {
  const sh = makeSheep({ lamb: i >= 9 });
  const a = -2.2 + (i % 5) * 0.14 + (i >= 9 ? 0.07 : 0), r = 5.2 + Math.floor(i / 5) * 0.9 + (i % 2) * 0.3;
  sh.g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); sh.g.rotation.y = i * 1.3; if (i < 9) sh.g.scale.setScalar(0.95 + (i % 3) * 0.08);
  scene.add(sh.g); animals.push({ ...sh, kind: 'graze', phase: i * 0.9 });
}
// Төбет қой қорасының жанында отырып, құйрығын бұлғайды
const dog = makeDog(); dog.g.position.set(Math.cos(-2.6) * 6.6, 0, Math.sin(-2.6) * 6.6); dog.g.rotation.y = 2.2; scene.add(dog.g);
const eagle = makeEagle(); scene.add(eagle.g);

// ------------------------------------------------------------ Тойдағы отшашу
const bursts = [];
const dotTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
})();
function firework() {
  const n = 70, pos = new Float32Array(n * 3), vel = [];
  const cx = (Math.random() - 0.5) * 16, cy = 11 + Math.random() * 5, cz = (Math.random() - 0.5) * 16;
  for (let i = 0; i < n; i++) {
    pos.set([cx, cy, cz], i * 3);
    const v = new THREE.Vector3().randomDirection().multiplyScalar(4 + Math.random() * 2.5); vel.push(v);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const colors = ['#E9A93B', '#F6D27A', '#FF7A6B', '#9FD3FF', '#B6F0A8'];
  const m = new THREE.PointsMaterial({ color: colors[Math.floor(Math.random() * colors.length)], size: 0.45, map: dotTex, transparent: true, depthWrite: false, alphaTest: 0.05 });
  const pts = new THREE.Points(geo, m); scene.add(pts);
  bursts.push({ pts, vel, age: 0 });
}

const homeScene = new THREE.Scene();
homeScene.background = new THREE.Color('#2A2420');
const homeHemi = new THREE.HemisphereLight('#FFF1D6', '#5A4030', 1.5); homeScene.add(homeHemi);
const homeLight = new THREE.PointLight('#FFD9A0', 12, 14); homeLight.position.set(0, 3.2, 0); homeScene.add(homeLight);
let room = null, inside = null, guests = [], savedView = null;
const homeClickables = [];

function ornamentTex(base, a, b, rings) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  g.lineWidth = 18; g.lineCap = 'round';
  for (let i = 0; i < rings; i++) { g.strokeStyle = i % 2 ? a : b; g.beginPath(); g.arc(256, 256, 236 - i * 46, 0, Math.PI * 2); g.stroke(); }
  // Қошқар мүйіз тәрізді өрнек: төрт жаққа иілген сызықтар
  g.strokeStyle = a; g.lineWidth = 14;
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate(256, 256); g.rotate(k * Math.PI / 2);
    g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(40, -70, 80, -40, 60, -10); g.bezierCurveTo(48, 6, 30, -6, 40, -22); g.stroke();
    g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(-40, -70, -80, -40, -60, -10); g.bezierCurveTo(-48, 6, -30, -6, -40, -22); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function rectOrnamentTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d');
  g.fillStyle = '#8E2E25'; g.fillRect(0, 0, 512, 320);
  g.strokeStyle = '#E9A93B'; g.lineWidth = 14; g.strokeRect(20, 20, 472, 280);
  g.fillStyle = '#1E2547'; g.fillRect(48, 48, 416, 224);
  g.strokeStyle = '#E9A93B'; g.lineWidth = 10;
  for (const cx of [150, 256, 362]) { g.beginPath(); g.moveTo(cx, 90); g.bezierCurveTo(cx + 50, 60, cx + 60, 140, cx + 20, 140); g.moveTo(cx, 90); g.bezierCurveTo(cx - 50, 60, cx - 60, 140, cx - 20, 140); g.moveTo(cx, 90); g.lineTo(cx, 230); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bookLabel(text) { return makeLabel(text, false); }

function newRoom() {
  if (room) { homeScene.remove(room); room.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  room = new THREE.Group(); homeScene.add(room); homeClickables.length = 0; guests = [];
}
// Үйдің іші тек тұрғызылған бөліктерден тұрады: туырлық жабылмаса, ішінен аспан мен дала көрінеді
function roomShell(doorColor, has = () => true) {
  const R = 5, H = 1.9, TOP = 3.7;
  const closed = has('tuyrlyq');
  homeScene.background = new THREE.Color(closed ? '#2A2420' : '#BFDCE8');
  homeHemi.intensity = closed ? 1.5 : 2.3; homeLight.intensity = closed ? 12 : 4;
  if (!closed) {
    // Ашық дала: шөп пен алыстағы таулар
    const grass = new THREE.Mesh(new THREE.CircleGeometry(60, 48), soft('#8DBB6A')); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.01; room.add(grass);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 34 + (i % 3) * 5, hgt = 7 + (i % 4) * 2.5;
      const m = new THREE.Mesh(new THREE.ConeGeometry(6 + (i % 2) * 2, hgt, 6), soft(i % 2 ? '#8E9AAF' : '#A3AEC2'));
      m.position.set(Math.cos(a) * d, hgt / 2 - 0.5, Math.sin(a) * d); room.add(m);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.4, 6), soft('#F7F7F7')); cap.position.set(m.position.x, hgt - 1.6, m.position.z); room.add(cap);
    }
  }
  const feltIn = soft('#E8D9BC'); feltIn.side = THREE.BackSide;
  if (closed) { const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 40, 1, true), feltIn); wall.position.y = H / 2; room.add(wall); }
  if (has('kerege')) {
    const lt = latticeTex.clone(); lt.needsUpdate = true; lt.repeat.set(16, 1);
    const lat = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.05, R - 0.05, H, 40, 1, true), new THREE.MeshLambertMaterial({ map: lt, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
    lat.position.y = H / 2; room.add(lat);
  }
  if (closed && has('uyq')) { const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.85, R, TOP - H, 40, 1, true), feltIn); roof.position.y = H + (TOP - H) / 2; room.add(roof); }
  if (has('uyq')) for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    bone(room, [Math.cos(a) * (R - 0.1), H, Math.sin(a) * (R - 0.1)], [Math.cos(a) * 0.85, TOP, Math.sin(a) * 0.85], 0.035, soft('#C4473A'));
  }
  if (has('shanyraq')) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.09, 8, 32), soft('#8A5A3B')); ring.rotation.x = Math.PI / 2; ring.position.y = TOP; room.add(ring);
    for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.76, 6), soft('#8A5A3B')); bar.rotation.z = Math.PI / 2; bar.rotation.y = a; bar.position.y = TOP + 0.08; room.add(bar);
    }
  }
  if (closed) { const sky = new THREE.Mesh(new THREE.CircleGeometry(0.86, 32), new THREE.MeshBasicMaterial({ color: '#CFE8F5' })); sky.rotation.x = Math.PI / 2; sky.position.y = TOP + 0.15; room.add(sky); }
  // Еден: кереге тұрса — ағаш еден, әйтпесе үйдің орны ғана белгіленген
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 48), soft(has('kerege') ? '#A47C55' : '#C9B48E')); floor.rotation.x = -Math.PI / 2; room.add(floor);
  // Есік (оңтүстік жақта), оған қарама-қарсы — төр
  if (has('esik')) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 0.12), soft(doorColor)); door.position.set(0, 0.8, R - 0.1); room.add(door);
    const dOrn = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), soft('#E9A93B')); dOrn.position.set(0, 1.0, R - 0.18); room.add(dOrn);
  }
}
// ------------------------------------------------------------ Кітап сөресі
const SHELF_COLS = 13, SHELF_ROWS = 3, SPINE_W = 64, SPINE_H = 256;
let shelfGroup = null, shelfBooks = [], pulled = null;
function spineAtlas(books) {
  const cols = 16, c = document.createElement('canvas'); c.width = cols * SPINE_W; c.height = Math.ceil(Math.max(1, books.length) / cols) * SPINE_H;
  const g = c.getContext('2d');
  books.forEach((b, i) => {
    const x = (i % cols) * SPINE_W, y = Math.floor(i / cols) * SPINE_H, col = BOOK_COLORS[i % BOOK_COLORS.length];
    g.fillStyle = col; g.fillRect(x, y, SPINE_W, SPINE_H);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 6, y, 5, SPINE_H);
    g.fillStyle = '#E9A93B'; g.fillRect(x, y + 14, SPINE_W, 6); g.fillRect(x, y + SPINE_H - 20, SPINE_W, 6);
    // Атауы түбірдің бойымен, төменнен жоғары жазылады
    g.save(); g.translate(x + SPINE_W / 2 + 2, y + SPINE_H - 30); g.rotate(-Math.PI / 2);
    g.fillStyle = '#FFFDF8'; g.textBaseline = 'middle';
    let size = 30; const t = b.title;
    do { g.font = `800 ${size}px Nunito, system-ui, sans-serif`; size -= 2; } while (g.measureText(t).width > SPINE_H - 64 && size > 15);
    let text = t; while (g.measureText(text).width > SPINE_H - 64 && text.length > 3) text = text.slice(0, -2) + '…';
    g.fillText(text, 0, 0); g.restore();
    if (b.points >= 100) { g.fillStyle = '#FFE08A'; g.font = '700 26px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('★', x + SPINE_W / 2, y + 36); g.textAlign = 'start'; }
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return { tex, cols, rows: c.height / SPINE_H };
}
function buildShelf(books) {
  const shelf = new THREE.Group(); shelf.position.set(-1.85, 0, -4.35); shelf.lookAt(0, 0, 0); room.add(shelf); shelfGroup = shelf; shelfBooks = []; pulled = null;
  const wood = soft('#8A5A3B'), W = 2.1;
  for (const y of [0.05, 0.62, 1.19, 1.76]) { const b = new THREE.Mesh(new THREE.BoxGeometry(W, 0.06, 0.4), wood); b.position.y = y; shelf.add(b); }
  for (const x of [-W / 2, W / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.4), wood); b.position.set(x, 0.9, 0); shelf.add(b); }
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, 1.8, 0.03), soft('#6E4329')); back.position.set(0, 0.9, -0.19); shelf.add(back);
  const fit = SHELF_COLS * SHELF_ROWS, shown = books.slice(-fit).reverse(); // ең соңғы оқылғандары
  if (shown.length) {
    const atlas = spineAtlas(shown);
    shown.forEach((b, i) => {
      const row = Math.floor(i / SHELF_COLS), col = i % SHELF_COLS;
      const h = 0.4 + ((i * 7) % 4) * 0.03, w = 0.13;
      const bk = new THREE.Group(); bk.position.set(-W / 2 + 0.12 + col * 0.143, 0.08 + (SHELF_ROWS - 1 - row) * 0.57, 0.02); shelf.add(bk);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.28), soft(BOOK_COLORS[i % BOOK_COLORS.length])); body.position.y = h / 2; bk.add(body);
      const geo = new THREE.PlaneGeometry(w * 0.98, h * 0.98), uv = geo.attributes.uv;
      const cx = i % atlas.cols, cy = Math.floor(i / atlas.cols), u0 = cx / atlas.cols, u1 = (cx + 1) / atlas.cols, v1 = 1 - cy / atlas.rows, v0 = 1 - (cy + 1) / atlas.rows;
      uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
      const face = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: atlas.tex })); face.position.set(0, h / 2, 0.141); bk.add(face);
      bk.traverse((o) => { o.userData.click = 'book'; o.userData.book = b.id; });
      bk.userData.home = bk.position.z; shelfBooks.push(bk);
    });
  } else {
    const note = makeLabel('Сөре бос: ертегі оқы!', false); note.scale.multiplyScalar(0.4); note.position.set(0, 0.9, 0.1); shelf.add(note);
  }
  const more = books.length > fit ? ` (+${books.length - fit})` : '';
  const sl = makeLabel(`Кітап сөресі · ${books.length}${more}`, 'place', 26); sl.scale.multiplyScalar(0.45); sl.position.set(0, 2.12, 0); shelf.add(sl);
  shelf.traverse((o) => { if (!o.userData.click) o.userData.click = 'books'; }); homeClickables.push(shelf);
}
function pullBook(id) {
  pulled = shelfBooks.find((b) => b.children[0].userData.book === id) || null;
}

// ------------------------------------------------------------ Жетістіктер сандығы
let chest = null;
function medalTex(icon, got) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = got ? '#C4473A' : '#8C8C8C'; g.beginPath(); g.moveTo(40, 0); g.lineTo(64, 40); g.lineTo(88, 0); g.closePath(); g.fill();
  const grd = g.createRadialGradient(56, 66, 6, 64, 76, 50); grd.addColorStop(0, got ? '#FFE9A3' : '#E4E4E4'); grd.addColorStop(1, got ? '#D9973B' : '#9A9A9A');
  g.fillStyle = grd; g.beginPath(); g.arc(64, 78, 46, 0, Math.PI * 2); g.fill();
  g.lineWidth = 5; g.strokeStyle = got ? '#A86A1E' : '#777'; g.stroke();
  g.font = '52px "Noto Color Emoji", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(icon, 64, 80);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildChest(list) {
  const grp = new THREE.Group(); grp.position.set(1.75, 0, -4.3); grp.lookAt(0, 0, 0); room.add(grp);
  const wood = soft('#7A4A2C'), gold = soft('#E9A93B');
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.62), wood); body.position.y = 0.3; grp.add(body);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.42), new THREE.MeshLambertMaterial({ map: rectOrnamentTex() })); front.position.set(0, 0.3, 0.311); grp.add(front);
  for (const x of [-0.53, 0.53]) for (const z of [-0.29, 0.29]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.57, 0.07), gold); c.position.set(x, 0.3, z); grp.add(c); }
  const inner = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.52), soft('#3A2A22')); inner.position.y = 0.55; grp.add(inner);
  // Қақпақ артқы жиегінен ашылады
  const hinge = new THREE.Group(); hinge.position.set(0, 0.575, -0.31); grp.add(hinge);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 1.1, 20, 1, false, 0, Math.PI), wood);
  lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2; lid.position.set(0, 0, 0.31); hinge.add(lid);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.08, 20, 1, false, 0, Math.PI), gold);
  band.rotation.copy(lid.rotation); band.position.copy(lid.position); hinge.add(band);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.03), gold); lock.position.set(0, -0.02, 0.63); hinge.add(lock);
  const label = makeLabel('Жетістіктер сандығы', 'place', 26); label.scale.multiplyScalar(0.3); label.position.set(0, 0.95, 0); grp.add(label);
  const got = list.filter((a) => a.got).slice(-9);
  const medals = got.map((a, i) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: medalTex(a.icon, true), transparent: true, depthWrite: false }));
    m.renderOrder = 5; m.scale.setScalar(0.001); m.position.set(0, 0.45, 0); m.visible = false; grp.add(m);
    // Медальдар сандықтың үстінде екі қатар доға болып тұрады
    const row = Math.floor(i / 3), inRow = Math.min(3, got.length - row * 3), j = i % 3;
    m.userData.to = new THREE.Vector3((j - (inRow - 1) / 2) * 0.3, 1.22 + row * 0.3, 0.2);
    m.userData.delay = i * 0.12; return m;
  });
  grp.traverse((o) => { o.userData.click = 'chest'; }); homeClickables.push(grp);
  chest = { grp, hinge, medals, open: 0, target: 0, t: 0, count: got.length, total: list.length };
}
function chestStep(dt) {
  if (!chest) return;
  const c = chest, k = reduce ? 1 : Math.min(1, dt * 4);
  c.open += (c.target - c.open) * k; if (Math.abs(c.target - c.open) < 0.002) c.open = c.target;
  c.hinge.rotation.x = -1.9 * c.open;
  c.t = c.target ? c.t + dt : 0;
  c.medals.forEach((m) => {
    const p = c.target ? (reduce ? 1 : Math.max(0, Math.min(1, (c.t - 0.35 - m.userData.delay) / 0.6))) : 0;
    const e = 1 - Math.pow(1 - p, 3);
    m.visible = p > 0;
    m.position.set(m.userData.to.x * e, 0.45 + (m.userData.to.y - 0.45) * e + (reduce || p < 1 ? 0 : Math.sin(clock.elapsedTime * 2 + m.userData.delay * 9) * 0.03), m.userData.to.z * e);
    m.scale.setScalar(Math.max(0.001, 0.27 * e));
  });
}
// Камераны затқа жақындату (сөре немесе сандық)
function lookAtThing(kind) {
  const obj = kind === 'chest' ? chest && chest.grp : shelfGroup; if (!obj) return;
  const face = new THREE.Vector3(); obj.getWorldDirection(face); face.y = 0; face.normalize(); // заттың алды үйдің ортасына қарайды
  // Камера дастарқан басындағы балалардың алдында тұрады (2.6-дан алыс емес)
  const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
  const need = kind === 'chest' ? 0.75 : 1.15;
  const dist = Math.min(2.6, Math.max(kind === 'chest' ? 2.2 : 2.0, need / Math.tan(half)));
  const local = new THREE.Vector3(0, kind === 'chest' ? 1.05 : 0.95, 0);
  // Тар экранда сөре толық сыймаса, ең соңғы оқылған кітаптар тұрған шеті көрсетіледі
  if (kind !== 'chest') { const over = need - Math.tan(half) * dist; if (over > 0) local.x = -over; }
  const at = obj.localToWorld(local);
  const toP = at.clone().add(face.multiplyScalar(dist)); toP.y = kind === 'chest' ? 1.45 : 1.3;
  if (reduce) { controls.target.copy(at); camera.position.copy(toP); return; }
  fly = { t: 0, fromT: controls.target.clone(), toT: at, fromP: camera.position.clone(), toP };
}
function openChest3d() { if (!chest) return 0; lookAtThing('chest'); chest.target = 1; chest.t = 0; return chest.count; }
function closeChest3d() { if (chest) chest.target = 0; }
function roomReset() {
  pulled = null; closeChest3d();
  if (reduce) { controls.target.set(0, 0.75, -0.9); camera.position.set(0, 2.3, 4.1); return; }
  fly = { t: 0, fromT: controls.target.clone(), toT: new THREE.Vector3(0, 0.75, -0.9), fromP: camera.position.clone(), toP: new THREE.Vector3(0, 2.3, 4.1) };
}

function buildRoom(p) {
  newRoom();
  const has = (id) => hasPart(p, id), R = 5, H = 1.9;
  roomShell(p.door, has);
  // Кітап сөресі: әр оқылған ертегі сөреде өз атауымен тұрады
  buildShelf(p.books || []);
  // Жетістіктер сандығы: әр үйде бар, басқанда қақпағы ашылып, медальдар шығады
  buildChest(p.achievements || []);
  // Бөліктерге байланысты заттар
  if (has('baskur')) { const band = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.12, R - 0.12, 0.22, 40, 1, true), new THREE.MeshLambertMaterial({ color: '#C4473A', side: THREE.BackSide })); band.position.y = H - 0.15; room.add(band); }
  if (has('tekemet')) { const rug = new THREE.Mesh(new THREE.CircleGeometry(3.3, 48), new THREE.MeshLambertMaterial({ map: ornamentTex('#C4473A', '#E9A93B', '#F7F0E3', 4) })); rug.rotation.x = -Math.PI / 2; rug.position.y = 0.02; room.add(rug); }
  if (has('sandyq')) {
    const chest = new THREE.Group(); chest.position.set(3.5, 0, -2.7); chest.lookAt(0, 0, 0); room.add(chest);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.75, 0.75), soft('#6E4329')); box.position.y = 0.375; chest.add(box);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.1, 0.79), soft('#E9A93B')); trim.position.y = 0.72; chest.add(trim);
    ['#C4473A', '#2F6DB0', '#4F8A5B', '#E9A93B', '#F7F0E3'].forEach((c, i) => { const q = new THREE.Mesh(new THREE.BoxGeometry(1.6 - i * 0.05, 0.16, 0.62), soft(c)); q.position.y = 0.86 + i * 0.165; chest.add(q); });
  }
  if (has('dombyra')) {
    const d = new THREE.Group(); d.position.set(-4.25, 1.3, -2.2); d.lookAt(0, 1.3, 0); room.add(d);
    ball(d, [0, -0.25, 0.05], 0.26, soft('#B5763F'), 0.8, 1.15, 0.35);
    bone(d, [0, -0.05, 0.06], [0, 0.95, 0.06], 0.04, soft('#6E4329'));
    ball(d, [0, -0.25, 0.13], 0.05, soft('#3A2A22'));
  }
  if (has('tutin')) {
    const tus = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), new THREE.MeshLambertMaterial({ map: rectOrnamentTex() }));
    tus.position.set(-4.55, 1.05, 0.6); tus.lookAt(0, 1.05, 0.6); room.add(tus);
  }
  // Дастарқан
  const table = new THREE.Group(); room.add(table);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.08, 28), soft('#8A5A3B')); top.position.y = 0.32; table.add(top);
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.1, 0.02, 28), soft('#EADFCB')); cloth.position.y = 0.37; table.add(cloth);
  for (const a of [0, 2.1, 4.2]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 6), soft('#6E4329')); l.position.set(Math.cos(a) * 0.7, 0.15, Math.sin(a) * 0.7); table.add(l); }
  const treats = new THREE.Group(); treats.visible = false; table.add(treats);
  // Аяқталмаған кітап: дастарқанда ашық жатыр, ішінде қызыл бетбелгі
  if (p.reading) {
    const bk = new THREE.Group(); bk.position.set(0.35, 0.39, 0.35); bk.rotation.y = -0.5; table.add(bk);
    for (const sx of [-1, 1]) { const pg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.46), soft('#FFFDF8')); pg.position.x = sx * 0.17; pg.rotation.z = -sx * 0.08; bk.add(pg); }
    const cov = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.02, 0.5), soft('#2F6DB0')); cov.position.y = -0.03; bk.add(cov);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, 0.34), soft('#C4473A')); mark.position.set(0, 0.03, 0.3); bk.add(mark);
  }
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.16, 16), soft('#2F6DB0')); bowl.position.y = 0.46; treats.add(bowl);
  for (let i = 0; i < 9; i++) ball(treats, [Math.cos(i * 0.7) * 0.15 * (i % 3), 0.56 + (i % 2) * 0.05, Math.sin(i * 0.7) * 0.15 * (i % 3)], 0.08, soft('#D9973B'), 1, 0.8, 1);
  for (const a of [1.2, 3.3, 5.2]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.12, 12), soft('#F7F0E3')); cup.position.set(Math.cos(a) * 0.65, 0.44, Math.sin(a) * 0.65); treats.add(cup); }
  room.userData = { treats };
  return room;
}

function seatGuests(host, names) {
  const { treats } = room.userData; treats.visible = true;
  const all = [host, ...names];
  all.forEach((gst, i) => {
    // Барлығы дастарқанның арғы жағында отырады, камераға беті көрінеді
    const step = all.length === 1 ? 0 : Math.min(0.76 / (all.length - 1), 0.2), a = Math.PI * (1.5 + (i - (all.length - 1) / 2) * step);
    const k = makeKid(gst.look, 'sit'); k.position.set(Math.cos(a) * 1.55, 0, Math.sin(a) * 1.55); k.lookAt(0, 0, 0); k.rotateY(-Math.PI / 2);
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.1, 16), soft('#C4473A')); cushion.position.copy(k.position); cushion.position.y = 0.05; room.add(cushion);
    k.position.y = 0.08; room.add(k);
    const lb = makeLabel(gst.name, Boolean(gst.mine)); lb.scale.multiplyScalar(0.38); lb.position.set(k.position.x, 1.9, k.position.z); room.add(lb);
    guests.push({ k, phase: i });
  });
}


// ------------------------------------------------------------ Ауылдың жерлері
const places = {}; // name → { g, focus, dist }
function addPlace(name, g, label, focusY = 1.5, dist = 12) {
  const hit = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 1.4; g.add(hit);
  g.traverse((o) => { o.userData.place = name; });
  scene.add(g);
  const lb = makeLabel(label, 'place'); lb.scale.multiplyScalar(name === 'honor' ? 1.5 : 1.3); lb.position.set(g.position.x, g.userData.labelY || 4.2, g.position.z + (g.userData.labelZ || 0)); scene.add(lb);
  lb.userData.place = name;
  places[name] = { g, label: lb, focusY, dist };
}
// Ертегі үйі: ою-өрнекті үлкен көк киіз үй, жанында кітаптар
{
  const g = makeYurt({ level: 10, felt: '#2F6DB0', door: '#E9A93B', parts: ['kerege', 'uyq', 'shanyraq', 'tuyrlyq', 'esik', 'baskur'] });
  g.scale.setScalar(1.7); g.position.set(-4.4, 0, -2.0); g.lookAt(-4.4, 0, 10);
  const wrap = new THREE.Group(); wrap.position.copy(g.position); g.position.set(0, 0, 0); wrap.add(g);
  ['#C4473A', '#E9A93B', '#4F8A5B'].forEach((c, i) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.65), mat(c)); b.position.set(2.5, 0.11 + i * 0.22, 1.4); b.rotation.y = i * 0.3; wrap.add(b);
  });
  const open = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.7), M.white); open.position.set(2.5, 0.72, 1.4); open.rotation.z = 0.05; wrap.add(open);
  blob(wrap.position.x, wrap.position.z, 2.6);
  wrap.userData.labelY = 4.6;
  addPlace('library', wrap, 'Ертегі үйі', 1.6, 12);
}
// Ойын алаңы: алтыбақанның жанында асықтар мен киіз төсеніш
{
  const g = new THREE.Group(); g.position.set(4.6, 0, 2.6);
  const mat0 = new THREE.Mesh(new THREE.CircleGeometry(1.35, 24), mat('#E8D9BC')); mat0.rotation.x = -Math.PI / 2; mat0.position.y = 0.03; g.add(mat0);
  const rim = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.35, 24), M.red); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.04; g.add(rim);
  for (let i = 0; i < 5; i++) { const a = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), mat('#F2E6CF')); a.scale.set(1.4, 0.8, 1); a.position.set(-0.6 + i * 0.3, 0.12, 0); g.add(a); }
  const saqa = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), M.gold); saqa.scale.set(1.4, 0.8, 1); saqa.position.set(0.2, 0.14, 0.8); g.add(saqa);
  g.userData.labelY = 2.2;
  addPlace('games', g, 'Ойын алаңы', 0.8, 10);
}
// Құрмет төбесі: таулардың ортасындағы жасыл төбе. Үздік 10 оқырманның жалауы: аты мен оюы жазылған
const honor = new THREE.Group(); honor.position.set(0, 0, -21.2);
// Төрт қатар: 1-орын ең биікте, 2–3, 4–7, 8–10 төмендеп, камераға жақындай береді. Ту оң жаққа желбірейді
const HONOR_SLOTS = [[0, -1.2, 6.4], [-1.5, -0.6, 5.2], [1.5, -0.6, 5.2], [-2.7, 0.2, 4.0], [-0.9, 0.2, 4.0], [0.9, 0.2, 4.0], [2.7, 0.2, 4.0],
  [-1.8, 1.0, 2.8], [0, 1.0, 2.8], [1.8, 1.0, 2.8]].map(([x, z, h]) => [x - 0.8, z, h]);
const HONOR_COLORS = ['#E9A93B', '#C9CED8', '#C98A4B', '#2F6DB0', '#4F8A5B', '#7B4BA8', '#C4473A', '#2F6DB0', '#4F8A5B', '#7B4BA8'];
function honorTex(rank, name, points, me, empty) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const x = c.getContext('2d');
  const col = empty ? '#D9D2C2' : HONOR_COLORS[rank - 1];
  x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.lineTo(512, 0); x.lineTo(470, 160); x.lineTo(512, 320); x.lineTo(0, 320); x.closePath(); x.fill();
  if (!empty) { ornamentBand(x, 0, 40, 512, 6, 'rgba(0,0,0,0.12)', '#FBF6EC'); ornamentBand(x, 280, 40, 512, 6, 'rgba(0,0,0,0.12)', '#FBF6EC'); }
  if (me) { x.strokeStyle = '#C4473A'; x.lineWidth = 18; x.strokeRect(9, 9, 440, 302); }
  const dark = rank <= 3 || empty ? '#1E2547' : '#FFFFFF';
  x.fillStyle = '#FBF6EC'; x.beginPath(); x.arc(70, 160, 52, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#1E2547'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 60px system-ui, sans-serif'; x.fillText(String(rank), 70, 164);
  x.textAlign = 'left'; x.fillStyle = dark;
  let fs = 62; const label = empty ? 'Бос орын' : me ? 'Сен' : name;
  do { x.font = `800 ${fs}px system-ui, sans-serif`; fs -= 2; } while (x.measureText(label).width > 320 && fs > 26);
  x.fillText(label, 140, 135);
  x.font = '700 44px system-ui, sans-serif'; x.globalAlpha = 0.9; x.fillText(empty ? 'Сен бол!' : `${points} ою`, 140, 205);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
{
  const hill = new THREE.Mesh(new THREE.SphereGeometry(4.8, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), M.grassDark); hill.scale.y = 0.62; honor.add(hill);
  honor.userData.flags = [];
  HONOR_SLOTS.forEach(([x, z, h], i) => {
    const r = Math.hypot(x / 4.8, z / 4.8), y0 = Math.max(0, 4.8 * 0.62 * Math.sqrt(Math.max(0, 1 - r * r))) - 0.1;
    const pole = ol(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, h, 8), M.wood), 0.025); pole.position.set(x, y0 + h / 2, z); honor.add(pole);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), M.gold); top.position.set(x, y0 + h + 0.05, z); honor.add(top);
    const w = i === 0 ? 2.0 : 1.62;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.625), new THREE.MeshBasicMaterial({ map: honorTex(i + 1, '', 0, false, true), side: THREE.DoubleSide, alphaTest: 0.5 }));
    flag.geometry.translate(w / 2, 0, 0); flag.position.set(x + 0.04, y0 + h - w * 0.36, z); honor.add(flag);
    flag.userData.wave = i * 0.7; honor.userData.flags.push(flag);
  });
  honor.userData.labelY = 1.2; honor.userData.labelZ = 5.4; // жазу төбенің етегінде: жалауларды да, тақырыпты да жаппайды
  addPlace('honor', honor, 'Құрмет төбесі', 6.9, 12.5);
}
// Үздік 10 оқырманды жалауларға жазады (rows: /api/leaderboard жолдары)
function setHonor(rows) {
  honor.userData.flags.forEach((f, i) => {
    const r = rows[i];
    const old = f.material.map; f.material.map = r ? honorTex(r.rank, r.nickname, r.points, r.me, false) : honorTex(i + 1, '', 0, false, true);
    f.material.needsUpdate = true; if (old) old.dispose();
  });
}
// Шамдар жолы: бәйтеректі айнала шырақтар. Аяқталған әр ертегіге бір шам жанады
const lanterns = [];
{
  const N = 24, offMat = mat('#7A6A58'), onMat = new THREE.MeshLambertMaterial({ color: '#FFD27A', emissive: '#FFB838', emissiveIntensity: 0.9, flatShading: true });
  const path = new THREE.Mesh(new THREE.RingGeometry(LANTERN_R - 0.35, LANTERN_R + 0.35, 64), mat('#D9C39B')); path.rotation.x = -Math.PI / 2; path.position.y = 0.025; scene.add(path);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.PI / 2;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * (LANTERN_R + 0.55), 0, Math.sin(a) * (LANTERN_R + 0.55));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.9, 5), M.woodDark); pole.position.y = 0.45; g.add(pole);
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), offMat); lamp.position.y = 1.0; g.add(lamp);
    g.userData = { lamp, offMat, onMat }; scene.add(g); lanterns.push(g);
    g.traverse((o) => { o.userData.place = 'lanterns'; });
  }
  const sign = new THREE.Group(); sign.position.set(0, 0, LANTERN_R + 0.55); places.lanterns = { g: sign, focusY: 1, dist: 11 };
}
function focusNeighbour(i) {
  const g = neighbourGroup.children.filter((c) => c.type === 'Group')[i]; if (!g) return;
  // екі ауыл да көрінетіндей: ортасы — екі ауылдың арасы
  const mid = g.position.clone().multiplyScalar(0.55);
  const phone = innerWidth < innerHeight;
  // Тік экранда камера екі ауылдың бойымен қарайды: біздің ауыл төменде, көршісі жоғарыда
  const along = g.position.clone().setY(0).normalize().multiplyScalar(-1);
  const dir = phone ? along.add(new THREE.Vector3(0, 1.15, 0)).normalize() : new THREE.Vector3(0, 0.9, 1).normalize();
  focus(new THREE.Vector3(mid.x, 0, mid.z), phone ? 50 : 40, dir);
}
function setLanterns(lit) {
  lanterns.forEach((g, i) => { g.userData.lamp.material = i < lit ? g.userData.onMat : g.userData.offMat; g.userData.lit = i < lit; });
}
// Көрші ауылдар: ауыл толғанда жанынан жаңа ауыл ашылады
const neighbourGroup = new THREE.Group(); scene.add(neighbourGroup);
function setNeighbours(list) {
  while (neighbourGroup.children.length) { const c = neighbourGroup.children.pop(); c.traverse((o) => { if (o.material && o.material.map) o.material.map.dispose(); }); }
  list.forEach((v, i) => {
    const a = [0.15, Math.PI - 0.15, -0.45][i % 3], r = 33;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); neighbourGroup.add(g);
    const isl = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 7.2, 2, 32), M.grass); isl.position.y = -1; g.add(isl);
    const n = Math.min(v.count, 14);
    for (let k = 0; k < n; k++) {
      const ka = (k / n) * Math.PI * 2, kr = k % 2 ? 4.6 : 2.8;
      const y = makeYurt({ level: 4 + (k % 6), felt: ['#F7F0E3', '#EADFCB', '#F2E6CF'][k % 3], door: ['#C4473A', '#2F6DB0', '#4F8A5B'][k % 3] });
      y.scale.setScalar(0.8); y.position.set(Math.cos(ka) * kr, 0, Math.sin(ka) * kr); g.add(y);
    }
    const t = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3.2, 7), M.leaf); t.position.y = 1.8; g.add(t);
    // Екі ауылды жалғайтын жол
    const road = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 6), mat('#D9C39B'));
    road.rotation.x = -Math.PI / 2; road.rotation.z = -a + Math.PI / 2; road.position.set(Math.cos(a) * (r - 8.3), 0.02, Math.sin(a) * (r - 8.3)); neighbourGroup.add(road);
    const lb = makeLabel(`${v.name} · ${v.count} бала`, 'place'); lb.scale.multiplyScalar(2.2); lb.position.set(0, 5, 0); g.add(lb);
    g.traverse((o) => { o.userData.place = 'neighbour:' + i; });
  });
}
// Баланың үйінің үстіндегі жарқыраған белгі: «ою жетті, орнат!»
const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshLambertMaterial({ color: '#E9A93B', emissive: '#E9A93B', emissiveIntensity: 0.8, flatShading: true }));
marker.scale.y = 1.5; marker.visible = false; scene.add(marker);
let markerHome = null;
function setMarker(homeId) { markerHome = homeId; marker.visible = homeId != null; }

// ------------------------------------------------------------ Үйлерді орналастыру
let yurts = [], labels = [], hooks = {};
function clearHomes() {
  for (const y of yurts) { scene.remove(y); y.userData.blob && scene.remove(y.userData.blob); }
  for (const l of labels) { scene.remove(l); l.material.map.dispose(); l.material.dispose(); }
  smokes.length = 0; yurts = []; labels = [];
}
const CAP = [10, 16];
// Үшінші шеңбер тек алдыңғы жақта (артта таулар), көлдің тұсы бос қалады
function ring3Angles(n) {
  const from = -Math.PI * 0.12, to = Math.PI * 1.12, lake = Math.atan2(12.3, -16.4);
  const out = [], step = (to - from) / 24;
  for (let a = from + step / 2; a < to && out.length < n; a += step) if (Math.abs(a - lake) > 0.26) out.push(a);
  return out;
}
const RING3_MAX = ring3Angles(99).length;
function placeHomes(homes) {
  clearHomes();
  const n0 = Math.min(homes.length, CAP[0]), n1 = Math.min(Math.max(homes.length - n0, 0), CAP[1]), n2 = Math.min(homes.length - n0 - n1, RING3_MAX);
  const r3 = ring3Angles(n2);
  homes.slice(0, n0 + n1 + n2).forEach((h, i) => {
    let a, r;
    if (i < n0) { a = (i / n0) * Math.PI * 2 + Math.PI / 2 + 0.55; r = RINGS[0]; }
    else if (i < n0 + n1) { const k = i - n0; a = (k / n1) * Math.PI * 2 + Math.PI / 2 + 0.55 + Math.PI / n1; r = RINGS[1]; }
    else { a = r3[i - n0 - n1]; r = RINGS[2]; }
    const y = makeYurt(h);
    y.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); y.lookAt(0, 0, 0);
    y.userData.home = h; addOwner(y, h);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.6, 10), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.3; y.add(hit);
    y.traverse((o) => { o.userData.yurt = y; });
    if (!h.level) { const peg = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.03, 4, 32), M.wood); peg.rotation.x = Math.PI / 2; peg.position.y = 0.04; y.add(peg); }
    scene.add(y); y.userData.blob = blob(y.position.x, y.position.z, 1.7);
    // Алыстағы үйлердің аты көрсетілмейді: экран толып кетпесін
    if (h.me || i < n0) { const label = makeLabel(h.me ? 'Сен' : short(h.nickname), h.me); label.position.set(y.position.x, 2.75, y.position.z); scene.add(label); labels.push(label); }
    yurts.push(y);
  });
  return n0 + n1 + n2; // ауылға сыйған үй саны
}
// Баланың өзі үйінің есігінің жанында тұрады (бейнесін өзі таңдайды)
const _v = new THREE.Vector3();
function addOwner(y, h) {
  if (!h.me) return;
  const k = makeKid(h.avatar ? cleanLook(h.avatar) : lookFromName(h.nickname), 'stand');
  // бала үйдің бүйірінде тұрады: тұрғызылып жатқан үйді жаппайды
  k.position.set(2.35, 0, 0.9); k.rotation.y = -Math.PI / 2 + 0.35; k.scale.setScalar(0.85);
  y.add(k); y.userData.owner = k;
}
export function setMyLook(look) {
  const y = yurts.find((v) => v.userData.home.me); if (!y) return;
  y.userData.home = { ...y.userData.home, avatar: look };
  if (y.userData.owner) { y.remove(y.userData.owner); }
  addOwner(y, y.userData.home); y.traverse((o) => { o.userData.yurt = y; });
}
// Бейне таңдайтын терезедегі кішкентай 3D көрініс
let pv = null;
export function previewLook(canvas, look) {
  if (!pv || pv.canvas !== canvas) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#FFFFFF', '#8DBB6A', 1.7)); const l = new THREE.DirectionalLight('#FFF4DD', 1.5); l.position.set(3, 5, 4); sc.add(l);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, 1.12, 3.9); cam.lookAt(0, 0.86, 0);
    pv = { canvas, r, sc, cam, kid: null };
  }
  const w = canvas.clientWidth || 160, h = canvas.clientHeight || 180;
  pv.r.setSize(w, h, false); pv.cam.aspect = w / h; pv.cam.updateProjectionMatrix();
  if (pv.kid) pv.sc.remove(pv.kid);
  pv.kid = makeKid(cleanLook(look), 'stand'); pv.kid.rotation.y = -Math.PI / 2 + 0.3; pv.sc.add(pv.kid);
  pv.r.render(pv.sc, pv.cam);
}

function rebuildHome(h) {
  const old = yurts.find((y) => y.userData.home.id === h.id); if (!old) return;
  const y = makeYurt(h); y.position.copy(old.position); y.rotation.copy(old.rotation); y.userData.home = h; addOwner(y, h);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.6, 10), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 1.3; y.add(hit);
  y.traverse((o) => { o.userData.yurt = y; }); y.userData.blob = old.userData.blob;
  scene.remove(old); scene.add(y); yurts[yurts.indexOf(old)] = y;
  if (!reduce) { y.scale.setScalar(0.7); pops.push({ o: y, t: 0 }); }
}
const pops = [];

// ------------------------------------------------------------ Бәйтерек пен той
let treeTarget = 1, partyOn = false, replayUntil = 0, eve = 0;
function setGoal(frac) {
  const g = Math.max(0, Math.min(1, frac));
  treeTarget = 0.55 + 0.45 * g;
  leaves.forEach((l, i) => { l.visible = i < 3 + Math.round(g * (leaves.length - 3)); });
}
const replaying = () => performance.now() < replayUntil;
function party(on) { partyOn = on; if (on && !reduce) for (let i = 0; i < 8; i++) setTimeout(firework, i * 450); }
function replay(ms = 9000) {
  replayUntil = performance.now() + ms; treeTarget = 1; leaves.forEach((l) => { l.visible = true; });
  focus(new THREE.Vector3(0, 5, 0), 24);
  if (!reduce) for (let i = 0; i < 10; i++) setTimeout(firework, 600 + i * 500);
}

// ------------------------------------------------------------ Камера
let fly = null;
function focus(target, dist, dir) {
  const d = dir || camera.position.clone().sub(controls.target).normalize();
  const toPos = target.clone().add(d.multiplyScalar(dist));
  toPos.y = Math.max(toPos.y, target.y + dist * 0.45, 3);
  if (reduce) { controls.target.copy(target); camera.position.copy(toPos); return; }
  fly = { fromT: controls.target.clone(), toT: target.clone(), fromP: camera.position.clone(), toP: toPos, t: 0 };
}
// Бүкіл ауылды сырттан көру: камера алыстап, аралдың бәрі кадрға сыяды
function overview() {
  const phone = innerWidth < innerHeight;
  const d = camera.position.clone().sub(controls.target).setY(0);
  if (d.lengthSq() < 0.01) d.set(0, 0, 1);
  d.normalize().multiplyScalar(0.78).setY(0.62).normalize();
  focus(new THREE.Vector3(0, 0.5, 0), phone ? 82 : 58, d);
}
function focusYurt(y) {
  const out = y.position.clone().setY(0).normalize();
  const phone = innerWidth < innerHeight;
  focus(new THREE.Vector3(y.position.x, 1.1, y.position.z), phone ? 12 : 10, out.add(new THREE.Vector3(0, 0.6, 0)).normalize());
}
const focusHome = (id) => { const y = yurts.find((v) => v.userData.home.id === id); if (y) focusYurt(y); };
const focusTree = () => focus(new THREE.Vector3(0, 4, 0), 18);
function focusPlace(name) {
  const p = places[name]; if (!p) return;
  const pos = p.g.position;
  const phone = innerWidth < innerHeight;
  const dir = pos.lengthSq() > 1 ? pos.clone().setY(0).normalize().add(new THREE.Vector3(0, 0.8, 0)).normalize() : new THREE.Vector3(0, 0.6, 1).normalize();
  if (name === 'honor') { dir.set(0, 0.12, 1).normalize(); focus(new THREE.Vector3(pos.x, p.focusY, pos.z), p.dist * (phone ? 1.12 : 1), dir); return; } // жалаулар экранның ортасында, тізім жаппайды
  focus(new THREE.Vector3(pos.x, phone ? p.focusY - 1.4 : p.focusY, pos.z), p.dist * (phone ? 1.15 : 1), dir);
}


// Ертегі үйі (кітапхана): барлық ертегінің мұқабасы керегеге ілулі, ортада ашық кітап
const LIB_R = 4.72, LIB_EYE = 1.08, LIB_ROWS = [1.72, 1.06, 0.4], LIB_DOOR = Math.PI / 2, LIB_GAP = 0.55;
const CELL = 204, ATLAS = 2048, PER_ROW = Math.floor(ATLAS / CELL);
const coverImgs = new Map(); // url → Image (бір рет жүктеледі)
let libCovers = [], libSel = null, libFrame = null, libStep = 0.148, libSize = 0.62, spin = null;
const STATE_COLOR = { new: '#2F6DB0', reading: '#C4473A', rereading: '#C4473A', quiz: '#E9A93B', done: '#4F8A5B' };

function wrapLines(g, text, w, max) {
  const words = text.split(' '), lines = []; let line = '';
  for (const wd of words) {
    const t = line ? line + ' ' + wd : wd;
    if (g.measureText(t).width <= w || !line) line = t; else { lines.push(line); line = wd; }
  }
  if (line) lines.push(line);
  if (lines.length > max) { lines.length = max; let l = lines[max - 1]; while (l.length > 1 && g.measureText(l + '…').width > w) l = l.slice(0, -1); lines[max - 1] = l + '…'; }
  return lines;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// Бір ұяшық: сурет, атауы, жағдайы (жаңа / оқып жатырсың / оқылды)
function drawCell(g, i, it, img) {
  const x = (i % PER_ROW) * CELL, y = Math.floor(i / PER_ROW) * CELL;
  g.clearRect(x, y, CELL, CELL);
  g.fillStyle = '#FFF8EC'; rr(g, x + 3, y + 3, CELL - 6, CELL - 6, 14); g.fill();
  g.lineWidth = 5; g.strokeStyle = STATE_COLOR[it.state] || '#2F6DB0'; g.stroke();
  g.save(); rr(g, x + 10, y + 10, CELL - 20, 106, 9); g.clip();
  g.fillStyle = '#CFE3EA'; g.fillRect(x + 10, y + 10, CELL - 20, 106);
  if (img) { const k = Math.max((CELL - 20) / img.width, 106 / img.height); const w = img.width * k, h = img.height * k; g.drawImage(img, x + 10 + (CELL - 20 - w) / 2, y + 10 + (106 - h) / 2, w, h); }
  g.restore();
  g.fillStyle = '#1E2547'; g.font = '800 21px system-ui, "Segoe UI", Roboto, sans-serif'; g.textBaseline = 'top'; g.textAlign = 'left';
  wrapLines(g, it.title, CELL - 24, 2).forEach((l, k) => g.fillText(l, x + 12, y + 122 + k * 24));
  g.font = '700 15px system-ui, "Segoe UI", Roboto, sans-serif'; g.fillStyle = STATE_COLOR[it.state] || '#2F6DB0';
  g.fillText(wrapLines(g, it.label, CELL - 24, 1)[0], x + 12, y + 174);
  if (it.state === 'done') { g.fillStyle = '#E9A93B'; g.beginPath(); g.arc(x + CELL - 24, y + 24, 15, 0, 7); g.fill(); g.fillStyle = '#FFF'; g.font = '900 18px system-ui'; g.textAlign = 'center'; g.fillText('★', x + CELL - 24, y + 15); }
  if (it.state === 'reading' || it.state === 'rereading' || it.state === 'quiz') { g.fillStyle = '#C4473A'; g.beginPath(); g.moveTo(x + CELL - 34, y + 3); g.lineTo(x + CELL - 14, y + 3); g.lineTo(x + CELL - 14, y + 44); g.lineTo(x + CELL - 24, y + 36); g.lineTo(x + CELL - 34, y + 44); g.closePath(); g.fill(); }
}
function coverAtlas(items) {
  const c = document.createElement('canvas'); c.width = c.height = ATLAS; const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  let dirty = 0;
  items.forEach((it, i) => {
    let img = coverImgs.get(it.cover);
    drawCell(g, i, it, img && img.complete && img.naturalWidth ? img : null);
    if (img && img.complete) return;
    if (!img) { img = new Image(); img.decoding = 'async'; img.src = it.cover; coverImgs.set(it.cover, img); }
    img.addEventListener('load', () => { drawCell(g, i, it, img); if (!dirty) dirty = requestAnimationFrame(() => { dirty = 0; tex.needsUpdate = true; }); }, { once: true });
  });
  return tex;
}
// Ұяшықтың бұрышы: алдыңғы жақтан бастап оңға қарай айналып, есікті айналып өтеді
function slotAngle(k) {
  const col = Math.floor(k / LIB_ROWS.length);
  let a = -Math.PI / 2 - libStep, n = -1;
  for (let guard = 0; guard < 400; guard++) {
    a += libStep;
    const d = Math.abs(Math.atan2(Math.sin(a - LIB_DOOR), Math.cos(a - LIB_DOOR)));
    if (d < LIB_GAP) continue;
    if (++n === col) return a;
  }
  return a;
}
function placeCover(m, k) {
  const a = slotAngle(k), y = LIB_ROWS[k % LIB_ROWS.length];
  m.position.set(Math.cos(a) * LIB_R, y, Math.sin(a) * LIB_R); m.lookAt(0, y, 0);
  m.userData.angle = a; m.userData.home = m.position.clone(); m.visible = true;
}
// Сүзгі: сәйкес ертегілер алдыңғы жақтан ретімен ілінеді, қалғандары жасырылады
function libLayout(ids) {
  const order = new Map(ids.map((id, i) => [id, i]));
  libSelect(null);
  for (const m of libCovers) { const k = order.get(m.userData.cover); if (k == null) m.visible = false; else placeCover(m, k); }
  libFace(-Math.PI / 2 + (ids.length > LIB_ROWS.length ? libStep / 2 : 0));
}
function libSelect(id) {
  libSel = null;
  for (const m of libCovers) { if (m.userData.home) { m.position.copy(m.userData.home); m.scale.setScalar(1); } }
  if (libFrame) libFrame.visible = false;
  const m = libCovers.find((c) => c.userData.cover === id && c.visible); if (!m) return;
  libSel = m;
  const h = m.userData.home;
  m.position.set(h.x * 0.965, h.y, h.z * 0.965); m.scale.setScalar(1.18);
  libFrame.position.set(h.x * 0.969, h.y, h.z * 0.969); libFrame.quaternion.copy(m.quaternion); libFrame.scale.setScalar(1.18); libFrame.visible = true;
  libFace(m.userData.angle, m.position.y);
}
// Камераны керегенің берілген тұсына бұру (ортада тұрып айналу)
function libFace(angle, lookY) {
  const t = controls.target, cp = camera.position;
  const from = Math.atan2(t.z - cp.z, t.x - cp.x);
  let to = angle; while (to - from > Math.PI) to -= Math.PI * 2; while (to - from < -Math.PI) to += Math.PI * 2;
  const ty = lookY != null ? Math.min(Math.max(lookY - 0.15, 0.7), 1.5) : t.y;
  if (reduce) { spin = { from: to, to, fromY: ty, toY: ty, t: 1 }; spinStep(0); return; }
  spin = { from, to, fromY: t.y, toY: ty, t: 0 };
}
function spinStep(dt) {
  if (!spin) return;
  spin.t = Math.min(1, spin.t + dt / 0.7); const k = 1 - Math.pow(1 - spin.t, 3);
  const a = spin.from + (spin.to - spin.from) * k, t = controls.target, cp = camera.position;
  const d = Math.max(0.2, Math.hypot(cp.x - t.x, cp.z - t.z)), dy = cp.y - t.y;
  t.y = spin.fromY + (spin.toY - spin.fromY) * k;
  cp.set(t.x - Math.cos(a) * d, t.y + dy, t.z - Math.sin(a) * d);
  if (spin.t >= 1) spin = null;
}
function libTurn(dir) {
  const t = controls.target, cp = camera.position;
  libFace(Math.atan2(t.z - cp.z, t.x - cp.x) + dir * libStep * 3);
}
// Тест үшін және көмекші: мұқабаның экрандағы орны
function coverPoint(id) {
  const m = libCovers.find((c) => c.userData.cover === id && c.visible); if (!m) return null;
  libFace(m.userData.angle, m.position.y); spinStep(10); controls.update(); camera.updateMatrixWorld();
  const v = m.getWorldPosition(new THREE.Vector3()).project(camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
}
// Тесттер үшін: бөлмедегі заттың (сөре, кітап, сандық) экрандағы орны
function roomPoint(kind, id) {
  let obj = kind === 'chest' ? chest && chest.grp : kind === 'book' ? shelfBooks.find((b) => b.children[0].userData.book === id) : shelfGroup;
  if (!obj) return null;
  camera.updateMatrixWorld();
  const v = obj.getWorldPosition(new THREE.Vector3()); v.y += kind === 'chest' ? 0.3 : kind === 'book' ? 0.2 : 1.3;
  v.project(camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
}
function buildLibrary(info) {
  newRoom(); roomShell('#2F6DB0');
  const items = info.items || [];
  const cols = Math.ceil(Math.max(items.length, 1) / LIB_ROWS.length);
  libStep = Math.min(0.7 / LIB_R, (Math.PI * 2 - LIB_GAP * 2) / cols);
  libSize = Math.min(0.62, libStep * LIB_R - 0.07);
  const tex = coverAtlas(items);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.1 });
  const back = new THREE.MeshLambertMaterial({ color: '#8A5A3B' });
  libCovers = [];
  items.forEach((it, i) => {
    const geo = new THREE.PlaneGeometry(libSize, libSize);
    const u0 = (i % PER_ROW) * CELL / ATLAS, u1 = u0 + CELL / ATLAS;
    const v1 = 1 - Math.floor(i / PER_ROW) * CELL / ATLAS, v0 = v1 - CELL / ATLAS;
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
    const m = new THREE.Mesh(geo, mat); m.userData.cover = it.id;
    // Артындағы ағаш тақтайша: кереге көзіне ілінген сияқты
    const b = new THREE.Mesh(new THREE.PlaneGeometry(libSize + 0.05, libSize + 0.05), back); b.position.z = -0.012; m.add(b);
    room.add(m); libCovers.push(m); placeCover(m, i);
  });
  // Әр қатардың астындағы ағаш сөре-белдеу
  for (const y of LIB_ROWS) {
    const ledge = new THREE.Mesh(new THREE.TorusGeometry(LIB_R - 0.04, 0.035, 6, 72), soft('#6E4329'));
    ledge.rotation.x = Math.PI / 2; ledge.position.y = y - libSize / 2 - 0.04; room.add(ledge);
  }
  libFrame = new THREE.Mesh(new THREE.PlaneGeometry(libSize + 0.1, libSize + 0.1), new THREE.MeshBasicMaterial({ color: '#E9A93B' }));
  libFrame.renderOrder = -1; libFrame.visible = false; room.add(libFrame);
  libSel = null;
  // Ортадағы тұғыр мен үлкен ашық кітап
  const stand = new THREE.Group(); room.add(stand);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.5, 8), soft('#6E4329')); base.position.y = 0.25; stand.add(base);
  const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 8), soft('#E9A93B')); trim.position.y = 0.5; stand.add(trim);
  const bk = new THREE.Group(); bk.position.y = 0.58; stand.add(bk);
  for (const sx of [-1, 1]) { const pg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.52), soft('#FFFDF8')); pg.position.x = sx * 0.2; pg.rotation.z = -sx * 0.1; bk.add(pg); }
  const cov = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.58), soft('#C4473A')); cov.position.y = -0.04; bk.add(cov);
  // Текемет
  const rug = new THREE.Mesh(new THREE.CircleGeometry(3.0, 48), new THREE.MeshLambertMaterial({ map: ornamentTex('#2F6DB0', '#E9A93B', '#F7F0E3', 4) })); rug.rotation.x = -Math.PI / 2; rug.position.y = 0.02; room.add(rug);
  room.userData = { treats: new THREE.Group() };
}
function libItems(items) { // кітаптың жағдайы өзгергенде (оқылды, бетбелгі) мұқабаларды жаңарту
  if (!inside || !inside.library) return;
  const mat = libCovers[0] && libCovers[0].material; if (!mat) return;
  const old = mat.map; mat.map = coverAtlas(items); mat.needsUpdate = true; old.dispose();
}
function enterLibrary(info) {
  inside = { library: true };
  savedView = { pos: camera.position.clone(), target: controls.target.clone(), min: controls.minDistance, max: controls.maxDistance, minP: controls.minPolarAngle, maxP: controls.maxPolarAngle };
  controls.enablePan = false;
  buildLibrary(info);
  fly = null; spin = null; controls.autoRotate = false;
  // Бала үйдің ортасында тұрып, керегені айнала қарайды
  controls.minDistance = 0.25; controls.maxDistance = 2.2; controls.minPolarAngle = 1.2; controls.maxPolarAngle = 1.85;
  controls.target.set(0, LIB_EYE, 0); camera.position.set(0, LIB_EYE + 0.03, 0.55);
  libFace(-Math.PI / 2 + libStep / 2); if (spin) { spin.t = 1; spinStep(0); }
  resize();
}

// ------------------------------------------------------------ Үйдің ішіне кіру
function enterHome(h) {
  inside = h;
  savedView = { pos: camera.position.clone(), target: controls.target.clone(), min: controls.minDistance, max: controls.maxDistance, minP: controls.minPolarAngle, maxP: controls.maxPolarAngle };
  controls.enablePan = false;
  buildRoom(h);
  const lookFor = (nick) => cleanLook((h.looks && h.looks[nick]) || lookFromName(nick));
  seatGuests({ name: h.me ? 'Сен' : short(h.nickname), mine: h.me, look: h.avatar ? cleanLook(h.avatar) : lookFromName(h.nickname) },
    h.guests.slice(0, 5).map((g) => (g === 'Сен' ? { name: 'Сен', mine: true, look: cleanLook(h.myLook) } : { name: short(g), look: lookFor(g) })));
  if (!h.guests.length) room.userData.treats.visible = false;
  fly = null; controls.autoRotate = false;
  controls.minDistance = 1.5; controls.maxDistance = 6; controls.minPolarAngle = 0.15; controls.maxPolarAngle = 1.45;
  controls.target.set(0, 0.75, -0.9); camera.position.set(0, 2.3, 4.1);
  resize();
}
function exitHome() {
  inside = null; chest = null; shelfBooks = []; shelfGroup = null; pulled = null;
  const v = savedView; camera.position.copy(v.pos); controls.target.copy(v.target);
  Object.assign(controls, { minDistance: v.min, maxDistance: v.max, minPolarAngle: v.minP, maxPolarAngle: v.maxP, enablePan: true });
  libCovers = []; libSel = null; spin = null;
  resize();
}

// ------------------------------------------------------------ Басу
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; hooks.onTouch && hooks.onTouch(); });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (inside && inside.library) { const c = ray.intersectObjects(libCovers, false).find((x) => x.object.visible); if (c) { libSelect(c.object.userData.cover); hooks.onCover && hooks.onCover(c.object.userData.cover); } return; }
  if (inside) {
    const h = ray.intersectObjects(homeClickables, true)[0]; if (!h) return;
    const d = h.object.userData;
    if (d.click === 'book') { lookAtThing('books'); pullBook(d.book); hooks.onBook ? hooks.onBook(d.book) : hooks.onShelf && hooks.onShelf(); }
    else if (d.click === 'chest') { hooks.onChest ? hooks.onChest() : hooks.onShelf && hooks.onShelf(); }
    else { lookAtThing('books'); hooks.onShelf && hooks.onShelf(); }
    return;
  }
  const pl = ray.intersectObjects([...Object.values(places).map((p) => p.g), ...lanterns, neighbourGroup], true).find((x) => x.object.userData.place);
  const hy = ray.intersectObjects(yurts, true).find((x) => x.object.userData.yurt);
  if (pl && (!hy || pl.distance < hy.distance)) { const name = pl.object.userData.place; if (!name.startsWith('neighbour')) focusPlace(name); hooks.onPlace && hooks.onPlace(name); return; }
  const hit = hy;
  if (hit) { const y = hit.object.userData.yurt; focusYurt(y); hooks.onHome && hooks.onHome(y.userData.home); } else hooks.onEmpty && hooks.onEmpty();
});
const floaters = [];
function floatText(homeId, text) {
  const y = yurts.find((v) => v.userData.home.id === homeId); if (!y) return;
  const s = makeLabel(text, false); s.position.set(y.position.x, 3.4, y.position.z); scene.add(s); floaters.push({ s, t: 0 });
}

// ------------------------------------------------------------ Өлшем және цикл
// Төменгі карточка ашық тұрғанда көріністің ортасын карточканың үстіндегі бос жерге жылжытамыз
let inset = 0;
function setInset(px) { inset = Math.max(0, Math.min(px || 0, innerHeight * 0.7)); resize(); }
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  if (inset > 0 && !inside) camera.setViewOffset(w, h, 0, inset / 2, w, h); else camera.clearViewOffset();
  // Үйдің ішінде тар телефон экранына дастарқан мен балалар сыйсын
  camera.fov = inside ? (inside.library ? (w < h ? 46 : 44) : (w < h ? 72 : 55)) : (w < h ? 55 : 45); camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const clock = new THREE.Clock();
let onFirstFrame = null;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 1.1); const k = 1 - Math.pow(1 - fly.t, 3);
    controls.target.lerpVectors(fly.fromT, fly.toT, k); camera.position.lerpVectors(fly.fromP, fly.toP, k);
    if (fly.t >= 1) fly = null;
  }
  spinStep(dt);
  controls.update();
  if (inside) {
    const r = Math.hypot(camera.position.x, camera.position.z);
    if (r > 4.3) { camera.position.x *= 4.3 / r; camera.position.z *= 4.3 / r; }
    const rr = Math.min(r, 4.3), roofY = 1.9 + Math.max(0, (5 - rr) / 4.15) * 1.8 - 0.35;
    if (camera.position.y > roofY) camera.position.y = roofY;
    if (camera.position.y < 0.5) camera.position.y = 0.5;
    if (!reduce) guests.forEach((g) => { g.k.position.y = 0.08 + Math.abs(Math.sin(t * 2.2 + g.phase)) * 0.03; });
    chestStep(dt);
    for (const b of shelfBooks) { const to = b === pulled ? b.userData.home + 0.16 : b.userData.home; b.position.z += (to - b.position.z) * (reduce ? 1 : Math.min(1, dt * 8)); }
    renderer.render(homeScene, camera);
  } else {
    const rep = replaying(), festive = partyOn || rep;
    const target = rep ? 1 : treeTarget;
    tree.scale.setScalar(tree.scale.x + (target - tree.scale.x) * (reduce ? 1 : Math.min(1, dt * 3)));
    eggMat.emissiveIntensity += ((festive ? 1.1 : 0.1) - eggMat.emissiveIntensity) * Math.min(1, dt * 2);
    glow.intensity = festive ? 30 + (reduce ? 0 : Math.sin(t * 3) * 6) : 0;
    eve += ((festive ? 0.75 : 0) - eve) * Math.min(1, dt * (reduce ? 50 : 1));
    scene.background.copy(DAY_SKY).lerp(EVE_SKY, eve); scene.fog.color.copy(scene.background);
    const camD = camera.position.distanceTo(controls.target);
    scene.fog.near = Math.max(45, camD + 8); scene.fog.far = Math.max(95, camD + 60);
    hemi.intensity = 1.6 - eve * 0.7; sun.intensity = 1.5 - eve * 0.9;
    if (!rep && replayUntil) { replayUntil = 0; leaves.forEach((l, i) => { l.visible = i < leafCount; }); }
    if (!reduce) {
      seat.rotation.x = Math.sin(t * 1.6) * 0.35;
      for (const a of animals) {
        if (a.kind === 'graze') { const k = (Math.sin(t * 0.7 + a.phase) + 1) / 2; a.head.rotation.z = -0.7 * k; a.body.position.y = Math.abs(Math.sin(t * 2 + a.phase)) * 0.015; continue; }
        const ang = t * a.speed + a.off * 6;
        a.g.position.set(Math.cos(ang) * a.r, 0, Math.sin(ang) * a.r);
        a.g.rotation.y = a.speed > 0 ? -ang - Math.PI / 2 : -ang + Math.PI / 2;
        const ph = t * a.gait + a.off;
        a.legs.forEach((l, i) => { l.rotation.z = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * a.swing; });
        a.body.position.y = Math.abs(Math.sin(ph)) * 0.04;
        if (a.tail) a.tail.rotation.x = Math.sin(t * 2.2 + a.off) * 0.35;
        if (a.head) a.head.rotation.z = Math.sin(ph * 0.5) * 0.08;
      }
      dog.tail.rotation.x = Math.sin(t * 9) * 0.5; dog.head.rotation.z = Math.sin(t * 0.8) * 0.12;
      const ea = t * 0.18;
      eagle.g.position.set(Math.cos(ea) * 11, 12 + Math.sin(t * 0.6) * 0.6, Math.sin(ea) * 11);
      eagle.g.rotation.set(0.25, -ea - Math.PI / 2, 0);
      const f = Math.sin(t * 2.4) * 0.35; eagle.wings[0].rotation.x = f; eagle.wings[1].rotation.x = -f;
      for (const sm of smokes) { const k = (t * 0.25 + sm.userData.phase) % 1; sm.position.set(Math.sin(k * 6) * 0.15, sm.userData.base + k * 1.6, 0); sm.scale.setScalar(0.6 + k * 1.4); }
    } else {
      eagle.g.position.set(9, 12, -6);
      for (const sm of smokes) sm.position.set(0, sm.userData.base + sm.userData.phase * 1.2, 0);
    }
    // Үйінің жанындағы бала әрдайым камераға бұрылып тұрады
    const me = yurts.find((v) => v.userData.owner);
    if (me) { const o = me.userData.owner, wp = o.getWorldPosition(_v); o.lookAt(camera.position.x, wp.y, camera.position.z); o.rotateY(-Math.PI / 2); }
    if (markerHome != null) {
      const y = yurts.find((v) => v.userData.home.id === markerHome);
      if (y) { marker.position.set(y.position.x, 3.5 + (reduce ? 0 : Math.sin(t * 3) * 0.2), y.position.z); marker.rotation.y = t; }
    }
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt; const k = Math.min(1, p.t / 0.5); p.o.scale.setScalar(0.7 + 0.3 * (1 + Math.sin(k * Math.PI) * 0.25)); if (k >= 1) { p.o.scale.setScalar(1); pops.splice(i, 1); } }
    if (!reduce) for (const f of honor.userData.flags) f.rotation.y = Math.sin(t * 2 + f.userData.wave) * 0.25;
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.age += dt;
      const arr = b.pts.geometry.attributes.position.array;
      b.vel.forEach((v, j) => { v.y -= 4 * dt; v.multiplyScalar(0.985); arr[j * 3] += v.x * dt; arr[j * 3 + 1] += v.y * dt; arr[j * 3 + 2] += v.z * dt; });
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, 1 - b.age / 1.8);
      if (b.age > 1.8) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
    }
    if (festive && !reduce && bursts.length < 2 && Math.random() < dt * 0.8) firework();
    for (let i = floaters.length - 1; i >= 0; i--) {
      const fl = floaters[i]; fl.t += dt;
      fl.s.position.y = 3.4 + fl.t * (reduce ? 0 : 0.8); fl.s.material.opacity = Math.max(0, 1 - fl.t / 2.2);
      if (fl.t > 2.2) { scene.remove(fl.s); fl.s.material.map.dispose(); fl.s.material.dispose(); floaters.splice(i, 1); }
    }
    renderer.render(scene, camera);
  }
  if (onFirstFrame) { const f = onFirstFrame; onFirstFrame = null; f(); }
});
let leafCount = leaves.length;
const _setGoal = setGoal;

export function start(h) {
  hooks = h;
  return new Promise((resolve) => {
    onFirstFrame = resolve;
  });
}
export const view = {
  setInset, setHonor, placeHomes, setLanterns, setNeighbours, setMarker, focusPlace, focusNeighbour, rebuildHome, focusHome, focusTree, enterHome, enterLibrary, exitHome, overview, openChest: openChest3d, closeChest: closeChest3d, roomReset, roomPoint, lookAtThing, pullBook, libLayout, libSelect, libTurn, libItems, coverPoint, floatText, party, replay,
  setGoal: (frac) => { _setGoal(frac); leafCount = leaves.filter((l) => l.visible).length; }
};
if (location.hash === '#debug' || new URLSearchParams(location.search).has('debug3d')) window.__aul = { camera, controls, animals, eagle };

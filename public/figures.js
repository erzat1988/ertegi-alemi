// Ертегі ауылының кейіпкерлері: балалар мен жануарлар. Мультфильмдегідей жұмсақ көлеңке (toon), домалақ пішіндер.
import * as THREE from './vendor/three.module.min.js';

// ------------------------------------------------------------ Материалдар мен көмекші пішіндер
const gradient = (() => {
  const t = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
const mats = new Map();
export function toon(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshToonMaterial({ color, gradientMap: gradient }));
  return mats.get(color);
}
const UP = new THREE.Vector3(0, 1, 0);
function bone(parent, a, b, r, m, seg = 10) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, d.length()), 4, seg), m);
  c.position.copy(A).add(B).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(UP, d.normalize()); parent.add(c); return c;
}
// Конус тәрізді аяқ-қол: басы мен аяғының жуандығы әртүрлі
function limb(parent, a, b, r1, r2, m) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, d.length(), 10), m);
  c.position.copy(A).add(B).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(UP, d.normalize()); parent.add(c);
  ball(parent, a, r1, m); ball(parent, b, r2, m);
  return c;
}
function ball(parent, [x, y, z], r, m, sx = 1, sy = 1, sz = 1, seg = 16) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.75)), m); b.position.set(x, y, z); b.scale.set(sx, sy, sz); parent.add(b); return b;
}
const DARK = toon('#1E2547'), WHITE = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
// Көз: қара алма + жылтыр нүкте; side = ±1, бет +X жаққа қарайды
function eye(parent, x, y, z, r) {
  const d = new THREE.Vector3(x * 0.6, y * 0.2, z).normalize();
  const W = EYE_WHITE(), P = EYE_DARK();
  ball(parent, [x, y, z], r * 1.05, W, 1, 1.15, 1);
  ball(parent, [x + d.x * r * 0.5, y + d.y * r * 0.5, z + d.z * r * 0.5], r * 0.68, P, 1, 1.1, 1);
  ball(parent, [x + d.x * r * 0.95 + r * 0.12, y + r * 0.32, z + d.z * r * 0.95], r * 0.24, W);
}
let _ew, _ed;
const EYE_WHITE = () => _ew || (_ew = Object.assign(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }), { userData: { noOutline: true } }));
const EYE_DARK = () => _ed || (_ed = Object.assign(new THREE.MeshBasicMaterial({ color: '#1A1218' }), { userData: { noOutline: true } }));

// ------------------------------------------------------------ Балалар
export const LOOK_OPTIONS = {
  type: [['boy', 'Ұл'], ['girl', 'Қыз']],
  skin: [['#F6D3B3', 'Ақ сары'], ['#E8B98F', 'Бидай'], ['#C98E63', 'Қараторы']],
  hair: [['#2A1A12', 'Қара'], ['#5A3420', 'Қоңыр'], ['#9A6A3A', 'Ашық қоңыр']],
  hat: [['taqiya', 'Тақия'], ['uki', 'Үкілі тақия'], ['borik', 'Бөрік'], ['kalpak', 'Ақ қалпақ'], ['none', 'Бас киімсіз']],
  coat: [['#C4473A', 'Қызыл'], ['#2F6DB0', 'Көк'], ['#4F8A5B', 'Жасыл'], ['#E9A93B', 'Сары'], ['#7B4BA8', 'Күлгін'], ['#1E2547', 'Қою көк']]
};
export const DEFAULT_LOOK = { type: 'boy', skin: '#E8B98F', hair: '#2A1A12', hat: 'taqiya', coat: '#C4473A' };
export function cleanLook(l) {
  const out = { ...DEFAULT_LOOK };
  if (l && typeof l === 'object') for (const k of Object.keys(LOOK_OPTIONS)) if (LOOK_OPTIONS[k].some(([v]) => v === l[k])) out[k] = l[k];
  return out;
}
// Аты жоқ (бейнесін таңдамаған) балаларға атына қарай тұрақты бейне
export function lookFromName(name) {
  let h = 0; for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const pick = (k, n) => LOOK_OPTIONS[k][(h >>> n) % LOOK_OPTIONS[k].length][0];
  return { type: pick('type', 1), skin: pick('skin', 3), hair: pick('hair', 6), hat: pick('hat', 9), coat: pick('coat', 12) };
}

// ------------------------------------------------------------ Ою-өрнек текстуралары, контур және біріктіру
const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (!texCache.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(key, t);
  }
  return texCache.get(key);
}
// Қошқар мүйіз: ортасынан екі жаққа ширатылған мүйіз
export function ram(x, cx, cy, s, color, lw) {
  x.strokeStyle = color; x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round';
  for (const d of [-1, 1]) {
    x.beginPath(); x.moveTo(cx, cy + s * 0.85);
    x.bezierCurveTo(cx, cy + s * 0.1, cx + d * s * 0.15, cy - s * 0.55, cx + d * s * 0.7, cy - s * 0.55);
    x.bezierCurveTo(cx + d * s * 1.12, cy - s * 0.55, cx + d * s * 1.12, cy + s * 0.08, cx + d * s * 0.74, cy + s * 0.08);
    x.bezierCurveTo(cx + d * s * 0.5, cy + s * 0.08, cx + d * s * 0.48, cy - s * 0.26, cx + d * s * 0.7, cy - s * 0.28);
    x.stroke();
  }
}
// Ою жолағы: түсті жолақ, екі жиегінде алтын сызық, ортасында қатар қошқар мүйіз
export function ornamentBand(x, y0, h, w, n, base, line) {
  x.fillStyle = base; x.fillRect(0, y0, w, h);
  x.fillStyle = line; x.fillRect(0, y0, w, h * 0.09); x.fillRect(0, y0 + h * 0.91, w, h * 0.09);
  for (let i = 0; i < n; i++) ram(x, (i + 0.5) * w / n, y0 + h * 0.52, h * 0.3, line, Math.max(2, h * 0.07));
}
function coatTex(color) {
  return canvasTex('coat' + color, 512, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, shade(color, 0.05)); g.addColorStop(1, color);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    ornamentBand(x, h * 0.8, h * 0.2, w, 8, shade(color, -0.12), '#F2C14E');
    x.fillStyle = '#F2C14E'; x.fillRect(0, 0, 9, h); x.fillRect(w - 9, 0, 9, h);           // алдыңғы жиек
    x.fillStyle = shade(color, -0.2); x.fillRect(9, 0, 3, h); x.fillRect(w - 12, 0, 3, h);
  });
}
function hatTex(color) {
  return canvasTex('hat' + color, 512, 128, (x, w, h) => ornamentBand(x, 0, h, w, 6, color, '#F2C14E'));
}
const mapMats = new Map();
export function toonMap(tex) {
  if (!mapMats.has(tex)) mapMats.set(tex, new THREE.MeshToonMaterial({ color: '#FFFFFF', map: tex, gradientMap: gradient }));
  return mapMats.get(tex);
}
// Мультфильмдегідей қою контур: кері бет, нормаль бойымен сәл үлкейтілген
const outlines = new Map();
// Әлсіз құрылғыда контур өшіріледі (aul.js кадр жиілігін өлшейді)
let OUTLINES = true;
export function setOutlines(on) { OUTLINES = !!on; for (const m of outlines.values()) m.visible = OUTLINES; if (typeof kidLine !== 'undefined') kidLine.visible = OUTLINES; }
export function outlineMat(t, color = '#2E2440') {
  const key = t + color;
  if (!outlines.has(key)) {
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }); m.visible = OUTLINES;
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${t.toFixed(4)};`); };
    m.customProgramCacheKey = () => 'outline' + key;
    outlines.set(key, m);
  }
  return outlines.get(key);
}
function mergeGeos(list) {
  const parts = list.map(([geo, mat]) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(mat); return g; });
  const n = parts.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
  for (const g of parts) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += c; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere(); return out;
}
// Бір топтағы бір материалды бөлшектерді бір торға біріктіреді (телефонда жеңіл жүреді) және контур қосады.
// Қозғалатын топтар (қол, бас, аяқ, құйрық) бөлек қалады.
export function bake(root, { outline = 0, color = '#2E2440' } = {}) {
  const visit = (node) => {
    const buckets = new Map();
    for (const c of [...node.children]) {
      if (c.isMesh && !c.children.length && !c.userData.keep && c.geometry.attributes.normal) {
        c.updateMatrix(); if (!buckets.has(c.material)) buckets.set(c.material, []); buckets.get(c.material).push(c);
      } else visit(c);
    }
    for (const [mat, ms] of buckets) {
      const geo = mergeGeos(ms.map((m) => [m.geometry, m.matrix]));
      ms.forEach((m) => { node.remove(m); m.geometry.dispose(); });
      const mesh = new THREE.Mesh(geo, mat); node.add(mesh);
      if (outline && !mat.userData.noOutline && mat.side !== THREE.DoubleSide) mesh.add(new THREE.Mesh(geo, outlineMat(outline, color)));
    }
  };
  visit(root); return root;
}
const flat = (color) => { const m = new THREE.MeshBasicMaterial({ color }); m.userData.noOutline = true; return m; };
const EYE_W = flat('#FFFFFF'), IRIS = flat('#4A2C1A'), PUPIL = flat('#140C12'), MOUTH = flat('#7A2632'), TONGUE = flat('#E86F72');
const BLUSH = new THREE.MeshToonMaterial({ color: '#F39A8A', gradientMap: gradient }); BLUSH.userData.noOutline = true;
WHITE.userData.noOutline = true;
const REDUCE = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// pose: 'sit' (дастарқан басында малдас құрып отырады), 'stand', 'ride' (атта отырады, қолы тізгінде) немесе 'pull' (қолы алға созылған).
// Бет +X жаққа қарайды. g.userData.arms: иықтан айналатын екі қол (ойындарда сермейді).
export function makeKid(look, pose = 'sit') {
  if (KID) return makeKidModel(look, pose);
  return makeKidSimple(look, pose);
}
// Модель жүктелмесе қолданылатын қарапайым бала
function makeKidSimple(look, pose = 'sit') {
  const L = cleanLook(look);
  const g = new THREE.Group(), k = new THREE.Group(); g.add(k);
  k.rotation.y = Math.PI / 2; // ішкі топ +Z жаққа салынады, сыртқы топта бет +X жаққа қарайды
  const skin = toon(L.skin), hair = toon(L.hair), hairDark = toon(shade(L.hair, -0.06)), coat = toon(L.coat), trim = toon('#F2C14E'),
    boot = toon('#4A2E22'), bootTop = toon('#6B3E2A'), pants = toon('#2E3558'), red = toon('#C4473A');
  const sit = pose === 'sit', ride = pose === 'ride';
  const hip = sit ? 0.18 : ride ? 0.4 : 0.62;
  // Етік: ұшы сәл қайқы, қонышында алтын жиек
  const etik = (p, dir = [0, 0, 1], up = 0.26) => {
    const [x, y, z] = p;
    ball(k, [x + dir[0] * 0.04, y, z + dir[2] * 0.04], 0.085, boot, 1 + Math.abs(dir[0]) * 0.5, 0.72, 1 + Math.abs(dir[2]) * 0.5);
    const toe = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 10), boot);
    toe.position.set(x + dir[0] * 0.15, y + 0.035, z + dir[2] * 0.15); toe.rotation.set(dir[2] * 1.0, 0, -dir[0] * 1.0); k.add(toe);
    if (up) { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.078, up, 14), bootTop); sh.position.set(x, y + up / 2, z); k.add(sh);
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 6, 16), trim); b.rotation.x = Math.PI / 2; b.position.set(x, y + up, z); k.add(b); }
  };
  if (sit) {
    for (const s of [-1, 1]) { limb(k, [0.13 * s, 0.12, 0.05], [-0.1 * s, 0.1, 0.32], 0.09, 0.08, pants); etik([-0.14 * s, 0.09, 0.36], [-s, 0, 0.3], 0); }
  } else if (ride) {
    for (const s of [-1, 1]) {
      limb(k, [0.12 * s, hip, 0.02], [0.3 * s, hip - 0.12, 0.16], 0.085, 0.08, pants);
      limb(k, [0.3 * s, hip - 0.12, 0.16], [0.3 * s, hip - 0.3, 0.1], 0.08, 0.075, pants);
      etik([0.3 * s, hip - 0.5, 0.1], [0, 0, 1], 0.2);
    }
  } else {
    for (const s of [-1, 1]) { limb(k, [0.1 * s, hip, 0], [0.1 * s, 0.3, 0], 0.088, 0.08, pants); etik([0.1 * s, 0.06, 0.0], [0, 0, 1], 0.26); }
  }
  // Шапан: етегі кең, белі сәл қысыңқы; етегінде ою, алдында алтын жиек
  const rb = sit ? 0.34 : ride ? 0.3 : 0.28;
  const lo = sit ? -0.03 : -0.12;
  const prof = [[rb + (sit ? 0 : 0.02), lo], [rb * 0.95, 0.08], [0.225, 0.22], [0.205, 0.3], [0.21, 0.4], [0.19, 0.47], [0.12, 0.52], [0.06, 0.53]]
    .map(([r, y]) => new THREE.Vector2(r, hip + y));
  const robe = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), toonMap(coatTex(L.coat))); k.add(robe);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(rb, 0.018, 6, 32), trim); hem.rotation.x = Math.PI / 2; hem.position.y = hip + lo; hem.scale.setScalar((rb + (sit ? 0 : 0.02)) / rb); k.add(hem);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.032, 8, 28), toon('#8E2E25')); belt.rotation.x = Math.PI / 2; belt.position.y = hip + 0.25; k.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.03), trim); buckle.position.set(0, hip + 0.25, 0.235); k.add(buckle);
  const shoulderY = hip + 0.46;
  ball(k, [0, shoulderY, 0], 0.19, coat, 1.2, 0.55, 0.95);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.08, 18), trim); collar.position.y = shoulderY + 0.08; k.add(collar);
  ball(k, [0, shoulderY + 0.13, 0], 0.085, skin);                                                        // мойын
  // Қол: иықтан айналатын топ. Жеңі білекке қарай кеңейеді, қолғап тәрізді домалақ алақан
  const arms = [];
  for (const s of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(0.21 * s, shoulderY, 0); k.add(pv);
    const el = sit ? [0.07 * s, -0.24, 0.1] : ride ? [0.05 * s, -0.22, 0.16] : pose === 'pull' ? [0.02 * s, -0.12, 0.22] : [0.07 * s, -0.24, 0.02];
    const hand = sit ? [0.02 * s, hip + 0.06 - shoulderY, 0.25] : ride ? [-0.1 * s, -0.3, 0.34] : pose === 'pull' ? [-0.1 * s, -0.16, 0.44] : [0.08 * s, -0.44, 0.05];
    limb(pv, [0, 0, 0], el, 0.078, 0.07, coat); limb(pv, el, hand, 0.07, 0.082, coat);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 6, 16), trim); cuff.position.set(...hand); cuff.lookAt(el[0], el[1], el[2]); pv.add(cuff);
    const dx = hand[0] - el[0], dy = hand[1] - el[1], dz = hand[2] - el[2], dl = Math.hypot(dx, dy, dz);
    const hp = [hand[0] + dx / dl * 0.06, hand[1] + dy / dl * 0.06, hand[2] + dz / dl * 0.06];
    ball(pv, hp, 0.062, skin, 1, 1.1, 0.85);
    ball(pv, [hp[0] - 0.045 * s, hp[1] + 0.015, hp[2] + 0.02], 0.026, skin);                           // бас бармақ
    arms.push(pv);
  }
  // Бас: үлкен, домалақ, ұрты толық
  const headY = shoulderY + 0.38, R = 0.32;
  const head = new THREE.Group(); head.position.y = headY; k.add(head);
  // Жұмыртқа тәрізді бас: ұрты толық, біртұтас тегіс бет (тігісі көрінбейді)
  const hp = []; for (let i = 0; i <= 24; i++) { const t = (i / 24) * Math.PI; hp.push(new THREE.Vector2(Math.max(0.0001, R * Math.sin(t) * (1 + 0.07 * Math.sin(2 * t))), -R * 0.96 * Math.cos(t))); }
  const skull = new THREE.Mesh(new THREE.LatheGeometry(hp, 36), skin); skull.scale.x = 1.04; head.add(skull);
  for (const s of [-1, 1]) {
    ball(head, [R * 1.01 * s, -0.03, 0], 0.066, skin, 0.45, 1, 0.75);                                     // құлақ
    ball(head, [R * 1.04 * s, -0.03, 0.005], 0.035, toon(shade(L.skin, -0.08)), 0.3, 0.8, 0.6);
  }
  { const nm = new THREE.MeshToonMaterial({ color: shade(L.skin, -0.06), gradientMap: gradient }); nm.userData.noOutline = true; ball(head, [0, -0.035, 0.322], 0.03, nm, 1.25, 0.9, 0.8); }                      // мұрын
  // Көз: ақ, қоңыр қарашық, қара көз, екі жылтыр нүкте. eyes тобы жыпылықтайды
  const eyes = new THREE.Group(); eyes.position.y = 0.012; head.add(eyes);
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(0.118 * s, 0, 0.272); e.rotation.y = 0.22 * s; eyes.add(e);
    ball(e, [0, 0, 0], 0.07, EYE_W, 0.85, 1.05, 0.45);
    ball(e, [0, -0.006, 0.017], 0.052, IRIS, 0.75, 0.95, 0.4);
    ball(e, [0, -0.006, 0.03], 0.029, PUPIL, 0.8, 1, 0.4);
    ball(e, [0.018 * s, 0.022, 0.042], 0.016, WHITE);
    ball(e, [-0.012 * s, -0.024, 0.04], 0.008, WHITE);
    if (L.type === 'girl') for (const j of [0, 1]) {
      const lash = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 6), PUPIL);
      lash.position.set((0.052 + j * 0.012) * s, 0.05 - j * 0.02, 0.012); lash.rotation.z = -s * (0.7 + j * 0.45); e.add(lash);
    }
    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 14, Math.PI * 0.7), hairDark);
    brow.position.set(0.118 * s, 0.12, 0.29); brow.rotation.set(-0.15, 0.22 * s, Math.PI * 0.15 - 0.12 * s); head.add(brow);
    const blush = ball(head, [0.185 * s, -0.075, 0.262], 0.046, BLUSH, 1.3, 0.7, 0.3); blush.rotation.y = 0.62 * s;
  }
  // Күлімдеген ашық ауыз
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.052, 20, Math.PI, Math.PI), MOUTH); mouth.position.set(0, -0.105, 0.317); mouth.rotation.x = 0.3; head.add(mouth);
  const tongue = new THREE.Mesh(new THREE.CircleGeometry(0.026, 14), TONGUE); tongue.scale.set(1, 0.55, 1); tongue.position.set(0, -0.14, 0.308); tongue.rotation.x = 0.3; head.add(tongue);
  // Шаш
  const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.07, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), hair); cap.position.y = 0.02; cap.rotation.x = -0.36; head.add(cap);
  ball(head, [0, -0.02, -R * 0.3], R * 0.96, hair, 1.03, 0.98, 0.82, 24);
  if (L.type === 'girl') {
    for (const s of [-1, 1]) {
      const bang = ball(head, [0.1 * s, 0.18, 0.21], 0.12, hair, 1.25, 0.55, 0.6); bang.rotation.z = 0.38 * s;
      ball(head, [0.275 * s, -0.06, 0.1], 0.07, hair, 0.55, 1.6, 0.75);                                     // бет жақтағы шаш
      // Өрілген бұрым: кезектесіп ығысқан бунақтар, ұшында қызыл бантик пен шолпы
      let q = [0.25 * s, -0.1, -0.15];
      for (let i = 0; i < 6; i++) {
        q = [(0.27 + (i % 2) * 0.018) * s, -0.13 - i * 0.075, -0.13 + i * 0.03];
        const seg = ball(head, q, 0.058 - i * 0.004, i % 2 ? hairDark : hair, 1, 1.25, 1); seg.rotation.z = (i % 2 ? 0.45 : -0.45) * s;
      }
      const tie = [q[0], q[1] - 0.065, q[2]];
      for (const d of [-1, 1]) { const bw = ball(head, [tie[0] + d * 0.04, tie[1], tie[2]], 0.04, red, 1.2, 0.7, 0.5); bw.rotation.z = d * 0.4; }
      ball(head, tie, 0.02, red);
      ball(head, [tie[0], tie[1] - 0.06, tie[2]], 0.024, trim, 1, 1, 0.35);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const x = -0.17 + i * 0.085, y = 0.19 - Math.abs(x) * 0.35, z = Math.sqrt(Math.max(0.01, (R * 1.04) ** 2 - x * x - y * y)) * 0.97;
      const t = ball(head, [x, y, z], 0.075, hair, 0.7, 1.15, 0.5); t.rotation.set(-0.5, 0, 0.55);
    }
    for (const s of [-1, 1]) ball(head, [0.275 * s, -0.03, 0.06], 0.06, hair, 0.5, 1.15, 0.8);
  }
  // Бас киім (сәл артқа шалқайған)
  const hat = new THREE.Group(); hat.position.y = R * 0.8; hat.rotation.x = -0.16; head.add(hat);
  if (L.hat === 'taqiya' || L.hat === 'uki') {
    const col = L.hat === 'uki' || L.type === 'girl' ? '#B83A32' : '#1E2547';
    const side = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.238, 0.15, 32, 1, true), toonMap(hatTex(col))); side.position.y = 0.07; hat.add(side);
    ball(hat, [0, 0.145, 0], 0.205, toon(col), 1, 0.22, 1, 28);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const p = ball(hat, [Math.sin(a) * 0.1, 0.183, Math.cos(a) * 0.1], 0.05, trim, 1, 0.25, 0.45); p.rotation.y = a; }
    ball(hat, [0, 0.19, 0], 0.03, trim);
    if (L.hat === 'uki') {
      // Үкі: ақ қауырсын шоғыры, түбінде алтын түйме
      for (let i = 0; i < 7; i++) { const f = ball(hat, [(i - 3) * 0.022, 0.31, -0.02 - Math.abs(i - 3) * 0.008], 0.13, toon(i % 2 ? '#FFFFFF' : '#F1EEE8'), 0.2, 1, 0.12, 10); f.rotation.z = (i - 3) * 0.2; }
      ball(hat, [0, 0.2, -0.01], 0.04, trim);
    }
  } else if (L.hat === 'borik') {
    const furM = toon('#7A5536'), furL = toon('#94704C');
    const fur = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.078, 10, 30), furM); fur.rotation.x = Math.PI / 2; fur.position.y = 0.0; hat.add(fur);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ball(hat, [Math.sin(a) * 0.25, 0.04 + (i % 2) * 0.02, Math.cos(a) * 0.25], 0.055, i % 2 ? furL : furM, 1, 1, 1, 10); }
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.205, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), toonMap(hatTex('#B83A32'))); crown.position.y = 0.04; crown.scale.y = 1.15; hat.add(crown);
    for (const r of [0, Math.PI / 2]) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.206, 0.011, 6, 24, Math.PI), trim); st.position.y = 0.04; st.scale.y = 1.15; st.rotation.y = r; hat.add(st); }
    ball(hat, [0, 0.29, 0], 0.035, trim); const ts = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 8), trim); ts.position.y = 0.33; hat.add(ts);
  } else if (L.hat === 'kalpak') {
    const felt = toon('#F7F0E3'), black = new THREE.MeshToonMaterial({ color: '#1E2236', gradientMap: gradient, side: THREE.DoubleSide });
    const crown = new THREE.Mesh(new THREE.LatheGeometry([[0.235, -0.02], [0.24, 0.06], [0.205, 0.26], [0.13, 0.42], [0.05, 0.49], [0.0, 0.5]].map(([r, y]) => new THREE.Vector2(r, y)), 28), felt); hat.add(crown);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.245, 0.12, 30, 1, true, 0.4, Math.PI * 2 - 0.8), black); brim.position.y = 0.04; hat.add(brim);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.01, 6, 30, Math.PI * 2 - 0.8), trim); edge.rotation.set(Math.PI / 2, 0, -Math.PI / 2 + 0.4); edge.position.y = 0.1; hat.add(edge);
    ball(hat, [0, 0.5, 0], 0.035, toon('#1E2236'));
  }
  bake(g, { outline: 0.011 });
  g.userData.head = head; g.userData.arms = arms; g.userData.body = k; g.userData.eyes = eyes;
  // Тірі көрінсін: анда-санда жыпылықтайды, ақырын тыныс алады
  if (!REDUCE) {
    const seed = Math.random() * 10; let next = performance.now() / 1000 + 1 + Math.random() * 3;
    const anchor = k.children.find((c) => c.isMesh);
    if (anchor) anchor.onBeforeRender = () => {
      const t = performance.now() / 1000; let sy = 1;
      if (t > next) { const d = t - next; if (d < 0.16) sy = Math.max(0.1, Math.abs(1 - d / 0.08)); else next = t + 2.5 + Math.random() * 3.5; }
      eyes.scale.y = sy; head.position.y = headY + Math.sin(t * 2.2 + seed) * 0.006;
    };
  }
  return g;
}

function shade(hex, k) {
  const c = new THREE.Color(hex); const h = {}; c.getHSL(h); c.setHSL(h.h, h.s, Math.max(0, Math.min(1, h.l + k))); return '#' + c.getHexString();
}

// ------------------------------------------------------------ Жануарлар (бет +X жаққа қарайды)
// Аяқ: жамбастан айналатын топ, екі буынды (жүргенде тербеледі)
function leg(parent, x, z, hipY, len, r, m, hoofM, sock) {
  const pivot = new THREE.Group(); pivot.position.set(x, hipY, z); parent.add(pivot);
  limb(pivot, [0, 0, 0], [0.02, -len * 0.5, 0], r * 1.35, r, m);
  limb(pivot, [0.02, -len * 0.5, 0], [0, -len + r * 0.8, 0], r, r * 0.85, sock || m);
  if (hoofM) ball(pivot, [0.015, -len + r * 0.5, 0], r * 1.1, hoofM, 1.15, 0.7, 1.1);
  return pivot;
}

export function makeHorse({ coat = '#8A5A3B', mane = '#3B2A22', saddle = false, blaze = false, socks = false, foal = false } = {}) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const m = toon(coat), dm = toon(mane), hoof = toon('#3A2A22'), muzzle = toon(shade(coat, coat === '#F2E6CF' ? -0.1 : -0.12));
  // Тұлға: кеуде жуан, бөксе домалақ
  bone(body, [-0.36, 0.98, 0], [0.32, 1.0, 0], 0.28, m, 14);
  ball(body, [0.36, 1.02, 0], 0.31, m, 1, 1.02, 0.95);
  ball(body, [-0.4, 1.02, 0], 0.3, m, 1, 1, 0.98);
  // Мойын мен бас
  limb(body, [0.46, 1.12, 0], [0.74, 1.6, 0], 0.2, 0.13, m);
  const head = new THREE.Group(); head.position.set(0.8, 1.66, 0); body.add(head);
  limb(head, [-0.02, 0, 0], [0.34, -0.2, 0], 0.15, 0.11, m);
  ball(head, [0.38, -0.23, 0], 0.12, muzzle, 1.1, 0.9, 1);
  for (const s of [-1, 1]) {
    ball(head, [0.46, -0.24, 0.05 * s], 0.025, DARK);                                        // танау
    eye(head, 0.07, 0.04, 0.115 * s, 0.04);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.17, 8), m); ear.position.set(-0.06, 0.16, 0.07 * s); ear.rotation.set(0.25 * s, 0, 0.15); head.add(ear);
  }
  if (blaze) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.035, 0.06), toon('#FBF7EE')); b.position.set(0.17, -0.03, 0); b.rotation.z = -0.52; b.position.y = -0.04; head.add(b); b.translateY(0.13); }
  // Жал мен кекіл
  for (let i = 0; i < 8; i++) { const t = i / 7; ball(body, [0.43 + t * 0.32, 1.28 + t * 0.4, 0], 0.08 - t * 0.012, dm, 1.5, 0.9, 0.55); }
  ball(head, [0.0, 0.12, 0], 0.075, dm, 1.2, 0.9, 0.8);
  // Құйрық: бірнеше шашақ
  const tail = new THREE.Group(); tail.position.set(-0.68, 1.12, 0); body.add(tail);
  for (const dz of [-0.04, 0, 0.04]) { bone(tail, [0, 0, dz], [-0.12, -0.3, dz * 1.5], 0.06, dm); bone(tail, [-0.12, -0.3, dz * 1.5], [-0.14, -0.65, dz * 2], 0.05, dm); }
  if (saddle) {
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.44, 18, 1, true, -Math.PI / 2 - 1.15, 2.3), toon('#C4473A'));
    cloth.material.side = THREE.DoubleSide; cloth.rotation.set(Math.PI / 2, 0, Math.PI / 2); cloth.position.set(-0.02, 1.0, 0); body.add(cloth);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.02, 6, 24, 2.3), toon('#E9A93B')); rim.rotation.set(0, Math.PI / 2, -Math.PI / 2 - 1.15 + Math.PI); rim.position.set(-0.24, 1.0, 0); body.add(rim);
    ball(body, [-0.02, 1.31, 0], 0.14, toon('#8A5A3B'), 1.4, 0.45, 1.15);
    ball(body, [0.12, 1.36, 0], 0.05, toon('#E9A93B'));
  }
  const sock = socks ? toon('#FBF7EE') : null;
  const legs = [[0.34, 0.13], [0.34, -0.13], [-0.4, 0.13], [-0.4, -0.13]].map(([x, z], i) => leg(body, x, z, 0.86, 0.84, 0.06, m, hoof, i < 2 ? sock : null));
  if (foal) { g.scale.setScalar(0.55); body.scale.set(0.95, 1.05, 1); }
  bake(g, { outline: 0.022 });
  return { g, body, legs, tail, head, gait: foal ? 9 : 7, swing: 0.45 };
}

export function makeSheep({ lamb = false } = {}) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const wool = toon('#FBF5E6'), woolShade = toon('#EDE3CC'), face = toon('#3B2A22');
  // Бұйра жүн: көп кішкентай доп
  const puffs = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 * 3.1, t = (i % 7) / 6;
    puffs.push([-0.25 + t * 0.5, 0.52 + Math.sin(a) * 0.17, Math.cos(a) * 0.19, 0.13 + (i % 3) * 0.02]);
  }
  puffs.push([0, 0.74, 0, 0.18], [0.12, 0.7, 0, 0.16], [-0.14, 0.7, 0, 0.16]);
  puffs.forEach(([x, y, z, r], i) => ball(body, [x, y, z], r, i % 4 ? wool : woolShade, 1, 1, 1, 10));
  ball(body, [-0.36, 0.5, 0], 0.17, wool, 0.9, 1, 1.3, 12);                                  // құйрық (құйрықты қой)
  const head = new THREE.Group(); head.position.set(0.32, 0.66, 0); body.add(head);
  limb(head, [0, 0, 0], [0.17, -0.12, 0], 0.095, 0.07, face);
  ball(head, [-0.02, 0.07, 0], 0.11, wool, 1, 0.8, 1, 12);                                     // маңдайдағы жүн
  for (const s of [-1, 1]) {
    const ear = ball(head, [0.01, -0.01, 0.12 * s], 0.06, face, 0.55, 0.35, 1.5, 10); ear.rotation.x = 0.55 * s;
    eye(head, 0.09, 0.02, 0.07 * s, 0.026);
  }
  const legs = [[0.15, 0.1], [0.15, -0.1], [-0.16, 0.1], [-0.16, -0.1]].map(([x, z]) => leg(body, x, z, 0.4, 0.4, 0.035, face, face));
  if (lamb) g.scale.setScalar(0.6);
  bake(g, { outline: 0.016 });
  return { g, body, legs, head, gait: 0, swing: 0 };
}

export function makeCamel() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const m = toon('#D8B27A'), shag = toon('#A9784A'), hoof = toon('#8A6A44');
  bone(body, [-0.45, 1.36, 0], [0.4, 1.38, 0], 0.32, m, 14);
  for (const x of [-0.24, 0.22]) { ball(body, [x, 1.72, 0], 0.25, m, 1, 1.15, 0.9); ball(body, [x - 0.02, 1.95, 0], 0.15, shag, 1.3, 0.75, 0.95); } // екі өркеш, басында қою жүн
  limb(body, [0.58, 1.36, 0], [0.88, 1.12, 0], 0.17, 0.13, m);                               // мойынның иілісі
  limb(body, [0.88, 1.12, 0], [1.0, 1.78, 0], 0.13, 0.11, m);
  for (let i = 0; i < 5; i++) ball(body, [0.66 + i * 0.07, 1.22 - i * 0.05, 0], 0.11 - i * 0.008, shag, 1, 1.2, 0.9);   // мойын астындағы жүн
  const head = new THREE.Group(); head.position.set(1.02, 1.86, 0); body.add(head);
  limb(head, [-0.04, 0, 0], [0.3, -0.06, 0], 0.13, 0.1, m);
  ball(head, [0.34, -0.08, 0], 0.1, toon('#C9A06A'), 1.1, 0.85, 1);
  ball(head, [0.02, 0.1, 0], 0.09, shag, 1.2, 0.7, 1);                                         // төбесіндегі жүн
  for (const s of [-1, 1]) { eye(head, 0.1, 0.05, 0.1 * s, 0.035); ball(head, [-0.06, 0.1, 0.08 * s], 0.04, m, 0.8, 1.4, 0.8); ball(head, [0.42, -0.07, 0.04 * s], 0.02, DARK); }
  const tail = new THREE.Group(); tail.position.set(-0.78, 1.42, 0); body.add(tail); bone(tail, [0, 0, 0], [-0.06, -0.38, 0], 0.035, shag); ball(tail, [-0.07, -0.42, 0], 0.06, shag);
  const legs = [[0.3, 0.15], [0.3, -0.15], [-0.36, 0.15], [-0.36, -0.15]].map(([x, z]) => leg(body, x, z, 1.18, 1.18, 0.07, m, hoof));
  bake(g, { outline: 0.024 });
  return { g, body, legs, tail, head, gait: 4, swing: 0.35 };
}

export function makeEagle() {
  const g = new THREE.Group();
  const brown = toon('#5B3A24'), gold = toon('#C98A3B'), beak = toon('#E9C23B'), dark = '#3E2716';
  bone(g, [-0.28, 0, 0], [0.2, 0.02, 0], 0.15, brown, 12);
  ball(g, [0.33, 0.07, 0], 0.13, gold);
  const b = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.15, 8), beak); b.rotation.z = -Math.PI / 2 - 0.5; b.position.set(0.48, 0.02, 0); g.add(b);
  for (const s of [-1, 1]) eye(g, 0.4, 0.11, 0.08 * s, 0.022);
  // Қанат: бірнеше қауырсын «саусақ»
  const feather = (len, w) => { const sh = new THREE.Shape(); sh.moveTo(0, -w); sh.quadraticCurveTo(len * 0.6, -w * 1.2, len, 0); sh.quadraticCurveTo(len * 0.6, w * 1.2, 0, w); sh.closePath(); return new THREE.ShapeGeometry(sh, 6); };
  const fm = new THREE.MeshToonMaterial({ color: dark, gradientMap: gradient, side: THREE.DoubleSide });
  const wings = [-1, 1].map((s) => {
    const w = new THREE.Group(); w.position.set(0.02, 0.05, 0.1 * s); g.add(w);
    const inner = new THREE.Group(); inner.rotation.x = s * Math.PI / 2; w.add(inner);
    const base = new THREE.Mesh(feather(0.75, 0.22), fm); base.rotation.z = Math.PI / 2 + 0.15; inner.add(base);
    for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(feather(0.45, 0.06), fm); f.position.set(-0.05 - i * 0.07, 0.62 + i * 0.02, 0); f.rotation.z = Math.PI / 2 + 0.35 + i * 0.12; inner.add(f); }
    return w;
  });
  const tl = new THREE.Group(); tl.position.set(-0.36, 0, 0); g.add(tl);
  for (let i = -2; i <= 2; i++) { const f = new THREE.Mesh(feather(0.35, 0.06), fm); f.rotation.set(Math.PI / 2, 0, Math.PI + i * 0.18); tl.add(f); }
  for (const s of [-1, 1]) ball(g, [0.05, -0.15, 0.06 * s], 0.035, beak);
  g.scale.setScalar(1.4);
  bake(g, { outline: 0.014 });
  return { g, wings };
}

// Төбет: ауылдың күзетшісі, отырып құйрығын бұлғайды
export function makeDog() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const m = toon('#E8DCC4'), dark = toon('#B89A72');
  bone(body, [-0.2, 0.42, 0], [0.12, 0.5, 0], 0.17, m, 12);
  ball(body, [0.14, 0.58, 0], 0.19, m);
  const head = new THREE.Group(); head.position.set(0.24, 0.86, 0); body.add(head);
  ball(head, [0, 0, 0], 0.17, m);
  limb(head, [0.1, -0.04, 0], [0.26, -0.07, 0], 0.09, 0.07, m);
  ball(head, [0.32, -0.06, 0], 0.04, DARK);
  for (const s of [-1, 1]) { eye(head, 0.13, 0.05, 0.08 * s, 0.028); ball(head, [-0.03, 0.06, 0.14 * s], 0.07, dark, 0.5, 1.3, 0.9); }
  for (const s of [-1, 1]) { limb(body, [0.18, 0.5, 0.09 * s], [0.22, 0.05, 0.09 * s], 0.05, 0.045, m); ball(body, [0.25, 0.04, 0.09 * s], 0.05, m, 1.4, 0.7, 1); ball(body, [-0.18, 0.2, 0.13 * s], 0.12, m, 1.3, 0.9, 0.7); }
  const tail = new THREE.Group(); tail.position.set(-0.32, 0.4, 0); body.add(tail);
  bone(tail, [0, 0, 0], [-0.12, 0.25, 0], 0.05, m); ball(tail, [-0.14, 0.3, 0], 0.07, m);
  bake(g, { outline: 0.016 });
  return { g, body, head, tail };
}

// ------------------------------------------------------------ Blender-де жасалған бала (public/models/kid.glb)
// Модель бір рет жүктеледі. Әр бала үшін бейнесіне қарай бір тұтас геометрия жасалады (түстері төбелерде),
// сондықтан бір бала экранға 2 рет қана сызылады: денесі және қою контуры. Жүктелмесе, ескі қарапайым бала қолданылады.
const KID_SCALE = 1.38;           // ескі баланың бойымен теңестіру
const KID_HIP = 0.5;              // модельдегі жамбас биіктігі
const FLAT_PARTS = new Set(['eye_white', 'eye_iris', 'eye_dark', 'mouth', 'tongue']);
const NO_OUTLINE = new Set(['eye_white', 'eye_iris', 'eye_dark', 'mouth', 'tongue', 'blush', 'feather', 'lashes', 'brows']);
let KID = null;
export function kidModelReady() { return !!KID; }
export async function loadKidModel(url = '/models/kid.glb') {
  if (KID) return true;
  try {
    const { GLTFLoader } = await import('./vendor/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(url);
    const parts = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isSkinnedMesh) parts.push(o); });
    if (!parts.length) return false;
    // Әр қимылдың бірінші кадры: сүйек → айналым мен орын
    const poses = {};
    for (const clip of gltf.animations) {
      const p = {};
      for (const tr of clip.tracks) {
        const [bone, prop] = tr.name.split('.').length > 2 ? [tr.name.slice(0, tr.name.lastIndexOf('.')), tr.name.slice(tr.name.lastIndexOf('.') + 1)] : tr.name.split('.');
        const v = tr.createInterpolant().evaluate(0);
        (p[bone] ||= {})[prop] = Array.from(v);
      }
      poses[clip.name] = p;
    }
    KID = { scene: gltf.scene, rootBone: gltf.scene.getObjectByName('root'), parts, poses, geo: new Map(), skeletonSrc: parts[0].skeleton };
    return true;
  } catch (e) { console.warn('kid model', e); return false; }
}

function partColor(name, L) {
  if (name === 'coat' || name === 'sleeve') return L.coat;
  if (name === 'skin') return L.skin;
  if (name === 'hair') return L.hair;
  if (name === 'hat_main') return L.type === 'boy' && L.hat === 'taqiya' ? '#1E2547' : '#B83A32';
  return null;
}
// Бейнеге сай біріктірілген геометрия: денесі (түсі төбелерде) және контуры
function kidGeometry(L) {
  const key = [L.type, L.hat, L.skin, L.hair, L.coat].join('|');
  if (KID.geo.has(key)) return KID.geo.get(key);
  const body = [], line = [];
  const c = new THREE.Color();
  for (const o of KID.parts) {
    const grp = o.userData.ertegi_group || '';
    if (grp && !(grp === 'boy' || grp === 'girl' ? grp === L.type : grp === L.hat)) continue;
    const name = o.material.name || '';
    const base = o.geometry, n = base.attributes.position.count;
    const g = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(a, base.attributes[a]);
    if (base.index) g.setIndex(base.index);
    const col = partColor(name, L);
    c.set(col || ('#' + o.material.color.getHexString(THREE.SRGBColorSpace)));
    if (FLAT_PARTS.has(name)) c.multiplyScalar(1.12); // toon көлеңкесінде көз ағы сұр тартпасын
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    body.push(g);
    if (!NO_OUTLINE.has(name)) { const l = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) l.setAttribute(a, base.attributes[a]); if (base.index) l.setIndex(base.index); line.push(l); }
  }
  const out = { body: mergeIndexed(body, true), line: mergeIndexed(line, false) };
  KID.geo.set(key, out);
  return out;
}
function mergeIndexed(geos, withColor) {
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const names = ['position', 'normal', 'skinIndex', 'skinWeight'].concat(withColor ? ['color'] : []);
  const outA = {};
  for (const a of names) { const s = geos[0].attributes[a]; outA[a] = new (s.array.constructor)(nv * s.itemSize); }
  const idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of geos) {
    for (const a of names) {
      const s = g.attributes[a], d = outA[a], k = s.itemSize;
      for (let i = 0; i < s.count; i++) for (let j = 0; j < k; j++) d[(vo + i) * k + j] = s.getComponent ? s.getComponent(i, j) : s.array[i * k + j];
    }
    const n = g.attributes.position.count;
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo; else for (let i = 0; i < n; i++) idx[io++] = i + vo;
    vo += n;
  }
  const m = new THREE.BufferGeometry();
  for (const a of names) { const s = geos[0].attributes[a]; m.setAttribute(a, new THREE.BufferAttribute(outA[a], s.itemSize, a === 'skinWeight' ? false : s.normalized)); }
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  m.computeBoundingSphere();
  return m;
}
const kidMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient });
const kidLine = new THREE.MeshBasicMaterial({ color: '#2E2440', side: THREE.BackSide }); kidLine.visible = OUTLINES;
kidLine.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.0085;'); };
const POSE_CLIP = { stand: 'idle', sit: 'sit', ride: 'ride', pull: 'pull', walk: 'walk', wave: 'wave', throw: 'throw', cheer: 'cheer' };
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

function makeKidModel(look, pose) {
  const L = cleanLook(look);
  const g = new THREE.Group(), k = new THREE.Group(); g.add(k);
  k.rotation.y = Math.PI / 2; // модель +Z жаққа қарайды, сыртқы топта бет +X жаққа
  // Сүйектерді ғана көшіреміз (меш жоқ): жаңа қаңқа
  const rig = KID.rootBone.clone(true); // тек сүйектер
  const model = new THREE.Group(); model.add(rig); model.scale.setScalar(KID_SCALE); k.add(model);
  const bones = {}; rig.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  // Қимылдың бірінші кадры
  const p = KID.poses[POSE_CLIP[pose] || 'idle'] || {};
  for (const [name, v] of Object.entries(p)) { const b = bones[name]; if (!b) continue; if (v.quaternion) b.quaternion.fromArray(v.quaternion); if (v.translation) b.position.fromArray(v.translation); if (v.scale) b.scale.fromArray(v.scale); }
  if (pose === 'ride') model.position.y = 0.4 - KID_HIP * KID_SCALE;
  const src = KID.skeletonSrc;
  const skel = new THREE.Skeleton(src.bones.map((b) => bones[b.name]), src.boneInverses);
  const geo = kidGeometry(L);
  // Қозғалмайтын бала: пішін алдын ала есептеледі (сүйек анимациясы жоқ, телефонға жеңіл).
  // Ойын қолын не басын қозғалтса (userData.arms / head), бала сол сәтте сүйекті түріне ауысады.
  g.updateMatrixWorld(true);
  const baked = bakedKid(geo, skel, model, [L.type, L.hat, L.skin, L.hair, L.coat, pose].join('|'));
  const still = [new THREE.Mesh(baked.body, kidMat), new THREE.Mesh(baked.line, kidLine)];
  still.forEach((m) => model.add(m));
  let skinned = false;
  const toSkinned = () => {
    if (skinned) return; skinned = true;
    still.forEach((m) => model.remove(m));
    const bodyMesh = new THREE.SkinnedMesh(geo.body, kidMat), lineMesh = new THREE.SkinnedMesh(geo.line, kidLine);
    for (const m of [bodyMesh, lineMesh]) { model.add(m); m.bind(skel, KID.parts[0].bindMatrix); m.frustumCulled = false; }
  };
  // Ойындар үшін ескі тәсіл: userData.arms[i].rotation және userData.head.rotation (бала кеңістігінде, бет +Z)
  rig.updateMatrixWorld(true);
  const ctl = [];
  const proxy = (bone) => {
    const o = new THREE.Object3D();
    const par = new THREE.Quaternion(), self = new THREE.Quaternion();
    let x = bone.parent; const chain = [];
    while (x && x !== model) { chain.unshift(x); x = x.parent; }
    for (const n of chain) par.multiply(n.quaternion);
    self.copy(par).multiply(bone.quaternion);
    ctl.push({ o, bone, parInv: par.clone().invert(), self });
    return o;
  };
  const arms = [proxy(bones.upperarmR), proxy(bones.upperarmL)]; // жүктеуші атаулардағы нүктені алып тастайды
  const head = proxy(bones.head);
  const sync = () => {
    for (const c of ctl) {
      const r = c.o.rotation;
      if (!r.x && !r.y && !r.z) { if (c.dirty) { c.bone.quaternion.copy(c.parInv).multiply(c.self); c.dirty = false; } continue; }
      _q.setFromEuler(_e.set(r.x, r.y, r.z, r.order));
      c.bone.quaternion.copy(c.parInv).multiply(_q).multiply(c.self); c.dirty = true;
    }
  };
  const base = THREE.Object3D.prototype.updateMatrixWorld;
  g.updateMatrixWorld = function (force) { sync(); base.call(this, force); };
  Object.defineProperty(g.userData, 'arms', { get() { toSkinned(); return arms; } });
  Object.defineProperty(g.userData, 'head', { get() { toSkinned(); return head; } });
  g.userData.body = k; g.userData.model = true;
  return g;
}
// Сүйектердің қазіргі қалпы бойынша геометрияны бір рет есептеп, кэште сақтайды (бейне + қимыл бойынша)
const _bm = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _v3 = new THREE.Vector3(), _n3 = new THREE.Vector3(), _a3 = new THREE.Vector3(), _b3 = new THREE.Vector3();
function bakedKid(geo, skel, model, key) {
  KID.baked ||= new Map();
  if (KID.baked.has(key)) return KID.baked.get(key);
  _inv.copy(model.matrixWorld).invert();
  const mats = skel.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(_inv, b.matrixWorld).multiply(skel.boneInverses[i]).multiply(KID.parts[0].bindMatrix));
  const nmats = mats.map((m) => new THREE.Matrix3().getNormalMatrix(m));
  const bake = (src) => {
    const pos = src.attributes.position, nor = src.attributes.normal, si = src.attributes.skinIndex, sw = src.attributes.skinWeight, n = pos.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      _a3.set(0, 0, 0); _b3.set(0, 0, 0);
      for (let j = 0; j < 4; j++) {
        const w = sw.getComponent(i, j); if (!w) continue;
        const b = si.getComponent(i, j);
        _a3.addScaledVector(_v3.fromBufferAttribute(pos, i).applyMatrix4(mats[b]), w);
        _b3.addScaledVector(_n3.fromBufferAttribute(nor, i).applyMatrix3(nmats[b]), w);
      }
      _b3.normalize(); P.set([_a3.x, _a3.y, _a3.z], i * 3); N.set([_b3.x, _b3.y, _b3.z], i * 3);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    if (src.attributes.color) out.setAttribute('color', src.attributes.color);
    out.setIndex(src.index); out.computeBoundingSphere();
    return out;
  };
  const r = { body: bake(geo.body), line: bake(geo.line) };
  KID.baked.set(key, r);
  return r;
}

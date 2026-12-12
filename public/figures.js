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
  ball(parent, [x, y, z], r, DARK, 0.6, 1.15, 1);
  ball(parent, [x + r * 0.45, y + r * 0.45, z + r * 0.25], r * 0.38, WHITE);
}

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

// pose: 'sit' (дастарқан басында малдас құрып отырады), 'stand', 'ride' (атта отырады, қолы тізгінде) немесе 'pull' (қолы алға созылған).
// Бет +X жаққа қарайды. g.userData.arms: иықтан айналатын екі қол (ойындарда сермейді).
export function makeKid(look, pose = 'sit') {
  const L = cleanLook(look);
  const g = new THREE.Group(), k = new THREE.Group(); g.add(k);
  k.rotation.y = Math.PI / 2; // ішкі топ +Z жаққа салынады, сыртқы топта бет +X жаққа қарайды
  const skin = toon(L.skin), hair = toon(L.hair), coat = toon(L.coat), trim = toon('#E9A93B'), boot = toon('#3A2A22'), pants = toon('#2E3558');
  const sit = pose === 'sit', ride = pose === 'ride';
  const hip = sit ? 0.18 : ride ? 0.4 : 0.62;
  // Аяқ
  if (sit) {
    for (const s of [-1, 1]) { limb(k, [0.13 * s, 0.12, 0.05], [-0.1 * s, 0.1, 0.32], 0.09, 0.08, pants); ball(k, [-0.14 * s, 0.1, 0.36], 0.085, boot, 1.3, 0.8, 1); }
  } else if (ride) {
    // Аттың екі жағына салбырап тұрған аяқ, етік үзеңгіде
    for (const s of [-1, 1]) { limb(k, [0.12 * s, hip, 0.02], [0.3 * s, hip - 0.12, 0.16], 0.085, 0.08, pants); limb(k, [0.3 * s, hip - 0.12, 0.16], [0.3 * s, hip - 0.42, 0.08], 0.08, 0.07, pants); ball(k, [0.3 * s, hip - 0.46, 0.13], 0.085, boot, 1, 0.75, 1.4); }
  } else {
    for (const s of [-1, 1]) { limb(k, [0.1 * s, hip, 0], [0.1 * s, 0.12, 0], 0.085, 0.075, pants); ball(k, [0.1 * s, 0.07, 0.04], 0.09, boot, 1, 0.75, 1.4); }
  }
  // Шапан: етегі кең, иығы тар; алдында алтын жиек, белбеу
  const coatH = 0.5;
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, sit ? 0.33 : ride ? 0.3 : 0.27, coatH, 18), coat); robe.position.y = hip + coatH / 2 - 0.02; k.add(robe);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(sit ? 0.325 : ride ? 0.295 : 0.265, 0.025, 6, 22), trim); hem.rotation.x = Math.PI / 2; hem.position.y = hip - 0.01; k.add(hem);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.03, 6, 22), toon('#8E2E25')); belt.rotation.x = Math.PI / 2; belt.position.y = hip + 0.2; k.add(belt);
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.035, coatH * 0.92, 0.02), trim); front.position.set(0, hip + coatH / 2, sit ? 0.255 : 0.215); front.rotation.x = -0.27; k.add(front);
  const shoulderY = hip + coatH - 0.04;
  ball(k, [0, shoulderY, 0], 0.18, coat, 1.25, 0.6, 1);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 18), trim); collar.rotation.x = Math.PI / 2; collar.position.y = shoulderY + 0.07; k.add(collar);
  // Қол: иықтан айналатын топ. Отырғанда тізеде, тұрғанда төмен, атта тізгінде, тартқанда алға созылған
  const arms = [];
  for (const s of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(0.2 * s, shoulderY, 0); k.add(pv);
    const el = sit ? [0.07 * s, -0.24, 0.1] : ride ? [0.05 * s, -0.22, 0.16] : pose === 'pull' ? [0.02 * s, -0.12, 0.22] : [0.06 * s, -0.24, 0.02];
    const hand = sit ? [0.02 * s, hip + 0.06 - shoulderY, 0.25] : ride ? [-0.1 * s, -0.3, 0.34] : pose === 'pull' ? [-0.1 * s, -0.16, 0.44] : [0.07 * s, -0.45, 0.05];
    limb(pv, [0, 0, 0], el, 0.07, 0.065, coat); limb(pv, el, hand, 0.065, 0.055, coat);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.057, 0.018, 6, 14), trim); cuff.position.set(...hand); cuff.lookAt(el[0], el[1], el[2]); pv.add(cuff);
    ball(pv, [hand[0] + 0.01 * s, hand[1] - 0.03, hand[2] + 0.02], 0.055, skin);
    arms.push(pv);
  }
  // Бас
  const headY = shoulderY + 0.33, R = 0.29;
  const head = new THREE.Group(); head.position.y = headY; k.add(head);
  ball(head, [0, 0, 0], R, skin, 1, 0.97, 0.96, 24);
  ball(head, [0, -0.02, R * 0.93], 0.035, toon(shade(L.skin, -0.12)));          // мұрын
  for (const s of [-1, 1]) {
    eye(head, 0.1 * s, 0.02, R * 0.86, 0.05);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.016, 0.02), hair); brow.position.set(0.1 * s, 0.12, R * 0.9); brow.rotation.z = -0.15 * s; head.add(brow);
    ball(head, [0.17 * s, -0.07, R * 0.8], 0.045, toon('#F09A8A'), 1.2, 0.7, 0.4);   // ұялшақ ұрт
    ball(head, [R * 0.98 * s, -0.01, 0], 0.06, skin, 0.5, 1, 0.8);                    // құлақ
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.013, 6, 14, Math.PI * 0.8), toon('#8E2E25'));
  smile.position.set(0, -0.09, R * 0.9); smile.rotation.z = Math.PI + Math.PI * 0.1; head.add(smile);
  // Шаш
  const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hair); cap.position.y = 0.01; cap.rotation.x = -0.32; head.add(cap);
  ball(head, [0, 0.0, -R * 0.35], R * 0.9, hair, 1, 0.95, 0.8);                      // желке
  if (L.type === 'girl') {
    // Екі бұрым, ұшында қызыл лента
    for (const s of [-1, 1]) {
      let p = [0.22 * s, -0.08, -0.12];
      for (let i = 0; i < 4; i++) { const q = [0.24 * s, -0.08 - (i + 1) * 0.1, -0.1 + i * 0.015]; ball(head, q, 0.06 - i * 0.006, hair); p = q; }
      ball(head, [p[0], p[1] - 0.05, p[2]], 0.045, toon('#C4473A'), 1.4, 0.8, 1);
    }
    ball(head, [0, 0.17, 0.2], 0.09, hair, 1.8, 0.6, 0.8);                           // маңдайдағы шаш
  } else {
    ball(head, [0.06, 0.18, 0.18], 0.08, hair, 1.8, 0.55, 0.9);                       // кекіл
  }
  // Бас киім
  const hatTop = R * 0.82;
  if (L.hat === 'taqiya' || L.hat === 'uki') {
    const col = L.type === 'girl' ? '#C4473A' : '#1E2547';
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.13, 20), toon(col)); t.position.y = hatTop; t.rotation.x = -0.12; head.add(t);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.02, 6, 22), trim); band.rotation.x = Math.PI / 2 - 0.12; band.position.y = hatTop - 0.05; head.add(band);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; ball(head, [Math.sin(a) * 0.13, hatTop + 0.07, Math.cos(a) * 0.13 - 0.01], 0.022, trim, 1, 0.4, 1); }
    if (L.hat === 'uki') {
      // Үкі: ақ қауырсын шоғыры
      for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 6), toon('#FFFFFF')); f.position.set(-0.02 + (i - 2) * 0.025, hatTop + 0.17, -0.02); f.rotation.z = (i - 2) * 0.22; head.add(f); }
      ball(head, [0, hatTop + 0.08, 0], 0.035, trim);
    }
  } else if (L.hat === 'borik') {
    const fur = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.075, 8, 22), toon('#6B4A30')); fur.rotation.x = Math.PI / 2 - 0.1; fur.position.y = hatTop - 0.02; head.add(fur);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#C4473A')); crown.position.y = hatTop + 0.02; crown.scale.y = 1.1; head.add(crown);
    ball(head, [0, hatTop + 0.24, 0], 0.03, trim);
  } else if (L.hat === 'kalpak') {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.42, 4), toon('#F7F0E3')); c.position.y = hatTop + 0.17; c.rotation.y = Math.PI / 4; head.add(c);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 4, 1, true), toon('#1E2547')); brim.material.side = THREE.DoubleSide; brim.position.y = hatTop - 0.01; brim.rotation.y = Math.PI / 4; head.add(brim);
    ball(head, [0, hatTop + 0.39, 0], 0.03, toon('#1E2547'));
  }
  g.userData.head = head; g.userData.arms = arms; g.userData.body = k;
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
  return { g, body, head, tail };
}

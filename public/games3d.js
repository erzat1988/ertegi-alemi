// Ұлттық ойындардың 3D нұсқасы: нағыз ережелер, қозғалыс заңдары (лақтыру, соқтығысу, тербелу), балалар мен аттар.
// games.js осы модульді WebGL бар құрылғыда жүктейді; WebGL болмаса, жеңіл 2D нұсқасы ойналады.
import * as THREE from './vendor/three.module.min.js';
import { makeKid, makeHorse, toon, cleanLook, lookFromName } from './figures.js';

let T;                      // games.js берген құралдар: el, reduce, frame, finish, loop, later, stop, riddleDeck, shuffle, rnd, look
const SP = () => (window.__gameSpeed || 1);
const live = new Set();
export function disposeAll() { for (const s of live) s.dispose(); live.clear(); }

// ------------------------------------------------------------ Ортақ сахна
function stage(f, { aspect = 1.3, sky = '#BFDCE8', ground = '#9CC57A', fogNear = 18, fogFar = 55, scenery = true } = {}) {
  const wrap = T.el('div', 'g3d'); f.stage.prepend(wrap);
  const canvas = T.el('canvas', null, null, { role: 'img', 'aria-label': 'Ойын алаңы' }); wrap.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(sky); scene.fog = new THREE.Fog(sky, fogNear, fogFar);
  const hemi = new THREE.HemisphereLight('#FFFFFF', '#7FA85E', 1.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#FFF1D6', 1.6); sun.position.set(6, 10, 7); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 200);
  if (ground) { const g = new THREE.Mesh(new THREE.CircleGeometry(90, 48), new THREE.MeshLambertMaterial({ color: ground })); g.rotation.x = -Math.PI / 2; scene.add(g); }
  if (scenery) backdrop(scene);
  const size = () => { const w = wrap.clientWidth || 320, h = Math.round(w / aspect); renderer.setSize(w, h, false); canvas.style.height = h + 'px'; camera.aspect = w / h; camera.updateProjectionMatrix(); };
  size(); const ro = new ResizeObserver(size); ro.observe(wrap);
  const st = {
    scene, camera, renderer, canvas, hemi, sun,
    render: () => renderer.render(scene, camera),
    // Экрандағы нүктеден сахнадағы затты табу
    pick(ev, objs) {
      const r = canvas.getBoundingClientRect(), v = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(v, camera); const hit = ray.intersectObjects(objs, true)[0];
      return hit ? hit.object : null;
    },
    dispose() {
      ro.disconnect();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); } });
      renderer.dispose(); renderer.forceContextLoss(); live.delete(st);
    }
  };
  live.add(st);
  return st;
}
// Алыстағы таулар мен киіз үйлер
function backdrop(scene) {
  const rock = toon('#8E93A8'), snow = toon('#F5F2EA');
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.9 + i * 0.24, r = 48 + (i % 3) * 5, h = 9 + (i * 7) % 6;
    const m = new THREE.Mesh(new THREE.ConeGeometry(7 + (i % 2) * 2, h, 6), rock); m.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r); scene.add(m);
    const c = new THREE.Mesh(new THREE.ConeGeometry(2.6, h * 0.3, 6), snow); c.position.set(m.position.x, h - h * 0.15 - 0.4, m.position.z); scene.add(c);
  }
  for (let i = 0; i < 4; i++) { const y = yurt(); y.position.set(-16 + i * 9, 0, -26 - (i % 2) * 4); y.scale.setScalar(1.6); scene.add(y); }
}
function yurt() {
  const g = new THREE.Group();
  const w = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1.3, 18), toon('#F2E8D5')); w.position.y = 0.65; g.add(w);
  const r = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.0, 18), toon('#F7F0E3')); r.position.y = 1.8; g.add(r);
  const b = new THREE.Mesh(new THREE.TorusGeometry(1.61, 0.06, 6, 24), toon('#C4473A')); b.rotation.x = Math.PI / 2; b.position.y = 1.2; g.add(b);
  const d = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.05), toon('#C4473A')); d.position.set(0, 0.45, 1.6); g.add(d);
  return g;
}
const mesh = (geo, color, parent, [x, y, z] = [0, 0, 0]) => { const m = new THREE.Mesh(geo, typeof color === 'string' ? toon(color) : color); m.position.set(x, y, z); if (parent) parent.add(m); return m; };
// Ат үстіндегі түрлі-түсті жазу (бәйгеде аттың үстінде)
function label(text, color = '#1E2547') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = '800 30px system-ui, sans-serif'; const w = Math.min(244, g.measureText(text).width + 28);
  g.fillStyle = color; g.beginPath(); g.roundRect((256 - w) / 2, 8, w, 48, 22); g.fill();
  g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); s.scale.set(2, 0.5, 1); s.renderOrder = 10; return s;
}
// Атқа мінген бала. Ат +X жаққа қарайды
function rider(look, horseOpts = {}) {
  const h = makeHorse({ saddle: true, ...horseOpts });
  const kid = makeKid(look, 'ride'); kid.scale.setScalar(0.62); kid.position.set(-0.06, 1.04, 0); h.body.add(kid);
  return { ...h, kid };
}
function gallop(h, t, speed = 1) {
  const ph = t * h.gait * speed;
  h.legs.forEach((l, i) => { l.rotation.z = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * h.swing * Math.min(1, speed); });
  h.body.position.y = Math.abs(Math.sin(ph)) * 0.06 * Math.min(1, speed);
  if (h.tail) h.tail.rotation.x = Math.sin(t * 6) * 0.3;
}
const OPP = { type: 'girl', skin: '#F6D3B3', hair: '#2A1A12', hat: 'uki', coat: '#2F6DB0' };   // Қарлығаш атты қыз
const FRIENDS = [
  ['Айсұлу', { type: 'girl', skin: '#E8B98F', hair: '#5A3420', hat: 'taqiya', coat: '#7B4BA8' }],
  ['Ерлан', { type: 'boy', skin: '#C98E63', hair: '#2A1A12', hat: 'borik', coat: '#4F8A5B' }],
  ['Дана', { type: 'girl', skin: '#F6D3B3', hair: '#9A6A3A', hat: 'none', coat: '#E9A93B' }],
  ['Нұрлан', { type: 'boy', skin: '#E8B98F', hair: '#5A3420', hat: 'kalpak', coat: '#1E2547' }]
];
const my = () => (T.look ? cleanLook(T.look) : lookFromName(T.nick || 'Сен'));
const facing = (o, dirX, dirZ) => { o.rotation.y = Math.atan2(-dirZ, dirX); };   // фигура +X жаққа қарайды → берілген бағытқа бұру
const ease = (k) => k * k * (3 - 2 * k);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function btn(text, cls, aria) { return T.el('button', cls || 'btn-main', text, aria ? { 'aria-label': aria } : {}); }

// ------------------------------------------------------------ Асық: сүйек пішіні
function asyqMesh(color = '#EBDDBF') {
  const g = new THREE.Group(), m = toon(color);
  for (const s of [-1, 1]) { const b = mesh(new THREE.SphereGeometry(0.1, 14, 10), m, g, [0.08 * s, 0, 0]); b.scale.set(1.2, 0.85, 1); }
  const mid = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 12), m, g); mid.rotation.z = Math.PI / 2;
  const dent = mesh(new THREE.SphereGeometry(0.05, 10, 8), shade(color), g, [0, 0.07, 0]); dent.scale.set(1.4, 0.4, 1);
  g.position.y = 0.085;
  return g;
}
function shade(c) { const x = new THREE.Color(c); x.offsetHSL(0, 0, -0.18); return '#' + x.getHexString(); }
// Жазықтықтағы дөңгелек денелер: үйкеліс және серпімді соқтығысу
function physics(bodies, dt, friction = 2.4) {
  const n = 4, h = dt / n;
  for (let s = 0; s < n; s++) {
    for (const b of bodies) {
      const v = Math.hypot(b.vx, b.vz); if (!v) continue;
      const nv = Math.max(0, v - friction * h); b.vx *= nv / v; b.vz *= nv / v;
      b.x += b.vx * h; b.z += b.vz * h; b.roll += nv * h / b.r;
    }
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r;
      if (d >= m || d === 0) continue;
      const nx = dx / d, nz = dz / d, over = (m - d) / 2; a.x -= nx * over; a.z -= nz * over; b.x += nx * over; b.z += nz * over;
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv > 0) continue;
      const j2 = -(1 + 0.82) * rv / (1 / a.m + 1 / b.m);
      a.vx -= j2 * nx / a.m; a.vz -= j2 * nz / a.m; b.vx += j2 * nx / b.m; b.vz += j2 * nz / b.m;
      b.hit = a.hit = true;
    }
  }
}
const moving = (bodies) => bodies.some((b) => Math.hypot(b.vx, b.vz) > 0.02);

export const GAMES3D = {
  // ------------------------------------------------------------ Асық ату: кондағы асықтарды сақамен атып шығару
  asyq(game) {
    const f = T.frame(game, 'Сызықтағы (кондағы) асықтарды сақамен атып, сызықтан шығар. Бағытты ◀ ▶ батырмасымен, күшті белгімен таңда. Алаңды саусақпен жоғары сызсаң да атылады. Қарлығашпен кезектесіп атасыңдар.');
    const st = stage(f, { aspect: 1.15 });
    const { scene, camera } = st;
    camera.position.set(1.1, 2.1, 5.7); camera.lookAt(0, 0, 0.9);
    // Кон: арқанмен белгіленген тіктөртбұрыш
    const ZX = 1.35, ZZ = 0.5;
    const rope = toon('#8A5A3B');
    for (const [x, z, w, d] of [[0, ZZ, ZX * 2, 0.04], [0, -ZZ, ZX * 2, 0.04], [ZX, 0, 0.04, ZZ * 2], [-ZX, 0, 0.04, ZZ * 2]]) mesh(new THREE.BoxGeometry(w, 0.03, d), rope, scene, [x, 0.015, z]);
    mesh(new THREE.BoxGeometry(2.4, 0.02, 0.05), '#FBF7EE', scene, [0, 0.01, 3.05]);   // ату сызығы
    const bodies = [];
    for (let i = 0; i < 5; i++) { const o = asyqMesh(); scene.add(o); bodies.push({ o, x: -0.9 + i * 0.45, z: 0, vx: 0, vz: 0, r: 0.14, m: 1, roll: 0, rot: Math.random() * 0.4 - 0.2, out: false, kind: 'asyq' }); }
    const saqa = { o: asyqMesh('#C4473A'), x: 0, z: 3.0, vx: 0, vz: 0, r: 0.15, m: 1.5, roll: 0, rot: 0, kind: 'saqa' };
    scene.add(saqa.o);
    const me = makeKid(my(), 'stand'), opp = makeKid(OPP, 'stand');
    facing(me, 0, -1); facing(opp, 0, -1); scene.add(me, opp);
    const arrow = new THREE.Group(); scene.add(arrow);
    mesh(new THREE.BoxGeometry(0.06, 0.02, 1), new THREE.MeshBasicMaterial({ color: '#E9A93B' }), arrow, [0, 0.03, -0.5]);
    const tip = mesh(new THREE.ConeGeometry(0.12, 0.25, 4), new THREE.MeshBasicMaterial({ color: '#E9A93B' }), arrow, [0, 0.03, -1.1]); tip.rotation.x = -Math.PI / 2;
    const pw = T.el('div', 'power free', null, { 'aria-hidden': 'true' }); const mk = T.el('span'); pw.append(mk); f.stage.append(pw);
    const row = T.el('div', 'g-row3'); const L = btn('◀', 'btn-line', 'Солға бұру'), S = btn('Ату!'), R = btn('▶', 'btn-line', 'Оңға бұру'); row.append(L, S, R); f.acts.append(row);
    let aim = 0, pow = 0, dir = 1, turn = 'me', shots = { me: 4, opp: 4 }, won = { me: 0, opp: 0 }, busy = false, t = 0, swing = 0, rolling = false;
    const place = () => {
      const thrower = turn === 'me' ? me : opp, other = turn === 'me' ? opp : me;
      thrower.position.set(-0.45, 0, 3.25); other.position.set(-1.9, 0, 3.7);
      saqa.x = 0; saqa.z = 3.0; saqa.vx = saqa.vz = 0; saqa.o.visible = true;
      arrow.visible = turn === 'me'; S.disabled = L.disabled = R.disabled = turn !== 'me';
    };
    const left = () => bodies.filter((b) => !b.out).length;
    const say = () => f.status(turn === 'me' ? `Сенің кезегің: ${shots.me} сақа қалды. Ұтқаның: ${won.me}, Қарлығашта: ${won.opp}.` : 'Қарлығаш атып жатыр…');
    const fire = (a, p) => {
      if (busy) return; busy = true; arrow.visible = false; S.disabled = L.disabled = R.disabled = true;
      shots[turn]--; swing = 1;
      const wob = (Math.random() - 0.5) * 0.05, sp = 3.3 + p * 3.6;
      T.later(() => { saqa.vx = Math.sin(a + wob) * sp; saqa.vz = -Math.cos(a + wob) * sp; rolling = true; }, T.reduce ? 0 : 250 / SP());
    };
    const settle = () => {
      let got = 0;
      for (const b of bodies) if (!b.out && (Math.abs(b.x) > ZX || Math.abs(b.z) > ZZ)) { b.out = true; got++; b.o.visible = false; }
      won[turn] += got;
      const side = ['алшы', 'тәйке', 'бүк', 'шік'][T.rnd(4)];
      const who = turn === 'me' ? 'Сен' : 'Қарлығаш';
      let msg = got ? `${who} ${got} асық шығарды! ` : `${who} асық шығара алмады. `;
      if (side === 'алшы' && left()) { shots[turn]++; msg += 'Сақа алшы түсті: тағы бір рет атады!'; } else msg += `Сақа ${side} түсті.`;
      f.status(msg);
      busy = false;
      if (!left() || (!shots.me && !shots.opp)) {
        const res = won.me > won.opp ? `Жеңдің! Сен ${won.me} асық ұттың, Қарлығаш ${won.opp}.` : won.me === won.opp ? `Тең түстіңдер: ${won.me} : ${won.opp}.` : `Бұл жолы Қарлығаш озды: ${won.opp} : ${won.me}. Тағы көр!`;
        T.later(() => { T.stop(); T.finish(f, game, res, won.me); }, 1400); return;
      }
      T.later(() => {
        if (!(side === 'алшы' && shots[turn])) turn = turn === 'me' ? (shots.opp ? 'opp' : 'me') : (shots.me ? 'me' : 'opp');
        place(); say();
        if (turn === 'opp') {
          const tg = bodies.filter((b) => !b.out)[T.rnd(left())];
          T.later(() => fire(Math.atan2(tg.x, 3.0 - tg.z) + (Math.random() - 0.5) * 0.12, 0.45 + Math.random() * 0.5), 900 / SP());
        }
      }, 1300 / SP());
    };
    place(); say();
    L.onclick = () => { aim = clamp(aim - 0.06, -0.45, 0.45); };
    R.onclick = () => { aim = clamp(aim + 0.06, -0.45, 0.45); };
    S.onclick = () => fire(aim, pow);
    let down = null;
    st.canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    st.canvas.addEventListener('pointerup', (e) => {
      if (!down || turn !== 'me' || busy) return; const dx = e.clientX - down[0], dy = down[1] - e.clientY; down = null;
      if (dy < 30) return; aim = clamp(Math.atan2(dx, dy) * 0.8, -0.45, 0.45); fire(aim, clamp(Math.hypot(dx, dy) / 220, 0, 1));
    });
    T.loop((dt) => {
      const s = dt / 1000 * SP(); t += s;
      if (!busy) { pow += dir * s * (T.reduce ? 0.5 : 0.9); if (pow > 1 || pow < 0) { dir = -dir; pow = clamp(pow, 0, 1); } mk.style.left = `calc(${pow * 100}% - 4px)`; }
      arrow.position.set(saqa.x, 0, saqa.z); arrow.rotation.y = -aim; arrow.scale.z = 0.5 + pow * 0.9;
      if (rolling) {
        physics([saqa, ...bodies.filter((b) => !b.out)], s);
        if (!moving([saqa, ...bodies.filter((b) => !b.out)])) { rolling = false; settle(); }
      }
      for (const b of [saqa, ...bodies]) {
        if (Math.hypot(b.vx, b.vz) < 0.02) { b.vx = b.vz = 0; } else b.head = Math.atan2(b.vx, b.vz);
        b.o.position.x = b.x; b.o.position.z = b.z; b.o.rotation.set(0, b.rot + (b.head || 0), b.roll);
      }
      const thrower = turn === 'me' ? me : opp;
      if (swing > 0) { swing = Math.max(0, swing - s * 3); thrower.userData.arms[1].rotation.x = -Math.sin((1 - swing) * Math.PI) * 1.6; }
      st.render();
    });
  },

  // ------------------------------------------------------------ Бес тас: тасты лақтырып, жердегіні жинап, қайта ұстау
  bestas(game) {
    // Нағыз бес тас: бір тасты (сақаны) жоғары лақтырып, ол ауада тұрғанда жердегі тастарды аласың да, құлап келе жатқан тасты қағып аласың.
    // 1-айналым: бірлеп (4 лақтыру), 2: екілеп (2), 3: үштеп, сосын біреуін (2), 4: төртеуін бірден (1). 3 рет қателесуге болады.
    const f = T.frame(game, 'Бір ғана батырма: 1) «Лақтыр» — тас жоғары ұшады. 2) «Тастарды ал» — жердегі тастарды жина. 3) Тас түсіп, қолыңның тұсындағы жасыл белдеуге келгенде «Ұста!». Бірлеп, екілеп, үштеп, төртеп. 3 рет қателесуге болады.');
    const st = stage(f, { aspect: 1.2, scenery: false, ground: '#C9A46A' });
    const { scene, camera } = st;
    camera.position.set(3.1, 1.55, -1.3); camera.lookAt(0, 0.85, 0.2);   // бүйірден: тастың ұшуы мен жердегі тастар бірге көрінеді
    mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.03, 32), '#C4473A', scene, [0, 0.015, 0]);       // текемет
    mesh(new THREE.TorusGeometry(1.45, 0.03, 6, 40), '#E9A93B', scene, [0, 0.03, 0]).rotation.x = Math.PI / 2;
    const kid = makeKid(my(), 'sit'); kid.position.set(0, 0.03, 0.95); facing(kid, 0, -1); scene.add(kid);
    const handHome = new THREE.Vector3(0.22, 0.42, 0.45);
    const hand = mesh(new THREE.SphereGeometry(0.07, 14, 10), toon(my().skin), scene); hand.position.copy(handHome);
    // Ұстау белдеуі: тас осы биіктікке түскенде ұстау керек
    const zoneLo = handHome.y - 0.02, zoneHi = handHome.y + 0.8;
    const zone = mesh(new THREE.CylinderGeometry(0.16, 0.16, zoneHi - zoneLo, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: '#4CAF6A', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }), scene,
      [handHome.x, (zoneLo + zoneHi) / 2, handHome.z - 0.05]);
    zone.visible = false;
    const stoneGeo = new THREE.DodecahedronGeometry(0.07, 1);
    const colors = ['#8E93A8', '#B88A52', '#6E7C5A', '#A9784A', '#7B6F8F'];
    const air = mesh(stoneGeo, colors[0], scene);
    const PLAN = [[1, 1, 1, 1], [2, 2], [3, 1], [4]];       // әр айналымда әр лақтыруда неше тас алынады
    let round = 0, tossI = 0, lives = 3, phase = 'ready', fly = null, ground = [], held = [], reach = null, done = 0;
    const main = btn('Лақтыр');
    const info = T.el('div', 'g-lane', '');
    const row = T.el('div', 'g-row2'); row.append(info, main); f.acts.append(row);
    const hearts = () => '❤'.repeat(lives) + '♡'.repeat(3 - lives);
    const showInfo = () => { info.textContent = `${round + 1}-айналым\n${hearts()}`; };
    const layout = () => {
      ground.forEach((g) => scene.remove(g)); held.forEach((g) => scene.remove(g)); held = [];
      ground = [0, 1, 2, 3].map((i) => {
        const g = mesh(stoneGeo, colors[i + 1], scene, [-0.45 + i * 0.3 + (Math.random() - 0.5) * 0.08, 0.065, -0.1 + (Math.random() - 0.5) * 0.2]);
        g.rotation.set(Math.random() * 3, Math.random() * 3, 0); return g;
      });
    };
    const need = () => PLAN[round][tossI];
    const ready = (msg) => {
      phase = 'ready'; fly = null; zone.visible = false; air.position.copy(handHome).add(new THREE.Vector3(0, 0.07, 0));
      held.forEach((g) => scene.remove(g)); held = [];
      main.textContent = 'Лақтыр'; main.disabled = false; showInfo();
      f.status(msg || `${round + 1}-айналым: ${need() === 1 ? 'бір тас' : `${need()} тасты бірден`} ал.`);
    };
    const startRound = () => {
      if (round >= PLAN.length) { T.stop(); T.finish(f, game, lives === 3 ? 'Керемет! Бес тастың төрт айналымын бір қатесіз өттің!' : `Жарайсың! Төрт айналымды да өттің (${3 - lives} қатемен).`, 4); return; }
      tossI = 0; layout(); ready();
    };
    const fail = (why) => {
      phase = 'wait'; main.disabled = true; zone.visible = false; lives--;
      // жиналған тастар жерге қайта шашылады: осы лақтыруды қайталайсың
      held.forEach((g, i) => { g.position.set(-0.2 + i * 0.22, 0.065, 0.05); ground.unshift(g); }); held = []; reach = null;
      if (lives <= 0) { T.later(() => { T.stop(); T.finish(f, game, round ? `Ойын бітті: ${round} айналымды өттің, ${round + 1}-айналымда тоқтадың. Тағы көр!` : 'Ойын бітті: 1-айналымда тоқтадың. Асықпа: тас жасыл белдеуге түскенде ұста. Тағы көр!', round); }, 1200 / SP()); f.status(why); return; }
      f.status(`${why} Осы лақтыруды қайтала.`); T.later(() => ready(`${why} Қайта лақтыр.`), 1400 / SP());
    };
    const caught = () => {
      phase = 'wait'; main.disabled = true; zone.visible = false; air.position.copy(handHome);
      held.forEach((g) => scene.remove(g)); held = [];
      tossI++; done++;
      if (tossI >= PLAN[round].length) { f.status(`${round + 1}-айналым өтті! Жарайсың!`); round++; T.later(startRound, 1300 / SP()); }
      else { f.status('Ұстап алдың! Тағы лақтыр.'); T.later(() => ready(), 700 / SP()); }
    };
    main.onclick = () => {
      if (phase === 'ready') {
        fly = { y: handHome.y + 0.07, v: 3.3, g: 3.1 }; phase = 'up'; zone.visible = true;
        main.textContent = need() === 1 ? 'Тасты ал' : `${need()} тасты ал`;
        f.status('Тас ұшып барады! Енді жердегі тасты ал.');
      } else if (phase === 'up') {
        // керек тастарды бір қимылмен аламыз (саны дәл болуы керек)
        const n = need(); const pick = ground.splice(0, n); reach = { list: pick, t: 0 }; phase = 'pick';
        main.textContent = 'Ұста!'; f.status('Енді тас жасыл белдеуге түскенде «Ұста!»');
      } else if (phase === 'pick' || phase === 'catch') {
        if (reach) { fail('Тастарды әлі алып үлгермедің, асықпа.'); return; }
        if (fly.v > 0 || fly.y > zoneHi) { fail('Ерте бастың: тас әлі жоғарыда еді.'); return; }
        if (fly.y < zoneLo - 0.05) { fail('Кеш қалдың.'); return; }
        caught();
      }
    };
    startRound();
    if (window.__g3d) window.__g3d.bestas = () => ({ phase, y: fly ? fly.y - handHome.y : null, v: fly ? fly.v : null, round, lives });
    T.loop((dt) => {
      const s = dt / 1000 * SP();
      if (fly && (phase === 'up' || phase === 'pick' || phase === 'catch')) {
        // тас ұстау белдеуіне жақындағанда баяулайды: балаға ұстап алуға уақыт жетеді
        const slow = fly.v < 0 && fly.y < zoneHi + 0.15 ? 0.45 : 1;
        const s = dt / 1000 * SP() * slow;
        fly.v -= fly.g * s; fly.y += fly.v * s; air.position.set(handHome.x, fly.y, handHome.z - 0.05); air.rotation.x += s * 6;
        const inZone = fly.v < 0 && fly.y <= zoneHi && fly.y >= zoneLo;
        zone.material.opacity = inZone ? 0.45 : 0.16;
        if (fly.y <= 0.07) { air.position.y = 0.07; fly = null; fail(phase === 'up' ? 'Тас жерге түсті: жердегі тасты алып үлгермедің.' : 'Тас жерге түсіп кетті: ерте немесе кеш бастың.'); }
      }
      if (reach) {
        reach.t += s * 2.6; const k = Math.min(1, reach.t);
        const target = reach.list[0] ? reach.list[0].position : handHome;
        const go = k < 0.5 ? ease(k * 2) : ease((1 - k) * 2);
        hand.position.lerpVectors(handHome, target, go);
        if (k >= 0.5 && !held.length) held = reach.list;
        if (k >= 1) { reach = null; if (phase === 'pick') phase = 'catch'; }
      } else hand.position.lerp(handHome, Math.min(1, s * 8));
      held.forEach((h, i) => h.position.copy(hand.position).add(new THREE.Vector3(-0.05 + 0.035 * i, -0.02, 0.03)));
      st.render();
    });
  },

  // ------------------------------------------------------------ Сақина салу: жүргізуші сақинаны біреудің алақанына жасырады
  saqina(game) {
    const f = T.frame(game, 'Балалар алақандарын жұмып отыр. Жүргізуші бәрінің алақанынан өтіп, сақинаны біреуіне жасырын салады. Мұқият қара: сақина салынған бала сәл қозғалып қалады. Сақина кімде? 5 айналым.');
    const st = stage(f, { aspect: 1.25 });
    const { scene, camera } = st;
    camera.position.set(0, 3.3, 4.3); camera.lookAt(0, 0.4, 0);
    mesh(new THREE.BoxGeometry(5, 0.03, 1.3), '#C4473A', scene, [0, 0.015, 0]);
    const kids = FRIENDS.map(([name, look], i) => { const k = makeKid(look, 'sit'); k.position.set(-1.8 + i * 1.2, 0.03, 0); facing(k, 0, 1); scene.add(k); return { k, name }; });
    const leader = makeKid(my(), 'stand'); scene.add(leader); leader.scale.setScalar(0.95);
    const ring = mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 18), new THREE.MeshStandardMaterial({ color: '#F2C14E', metalness: 0.8, roughness: 0.25, emissive: '#5A3F00' }), scene);
    const opts = T.el('div', 'g-opts'); f.acts.append(opts);
    let round = 1, score = 0, holder = 0, path = [], pi = 0, tt = 0, phase = 'walk', twitch = -1, twT = 0;
    const play = () => {
      if (round > 5) { T.stop(); T.finish(f, game, `Ойын бітті: 5 айналымның ${score}-інде таптың!`, score); return; }
      holder = T.rnd(4); opts.textContent = '';
      // Жүргізушінің жолы: екі рет бәрінің алдынан өтеді, сақинаны бірінші айналымда салады
      path = []; for (let i = 0; i < 4; i++) path.push(i); for (let i = 3; i >= 0; i--) path.push(i);
      pi = 0; tt = -0.8; phase = 'walk'; twitch = -1;
      f.status(`${round}-айналым: жүргізушіні бақыла!`);
    };
    const ask = () => {
      phase = 'ask'; f.status('Сақина кімде? Таңда.');
      kids.forEach((c, i) => {
        const b = T.el('button', 'g-opt', c.name);
        b.onclick = () => {
          if (phase !== 'ask') return; phase = 'show';
          opts.querySelectorAll('button').forEach((x) => { x.disabled = true; });
          const ok = i === holder; if (ok) score++;
          b.classList.add(ok ? 'ok' : 'no'); if (!ok) opts.children[holder].classList.add('ok');
          ring.visible = true; ring.position.set(kids[holder].k.position.x, 0.55, 0.45);
          f.status(ok ? `Таптың! Сақина ${kids[holder].name}да екен.` : `Сақина ${kids[holder].name}да екен: ол орнынан ұшып тұрып қашты!`);
          if (!ok) twitch = 100 + holder;
          round++; T.later(play, 1900 / SP());
        };
        opts.append(b);
      });
    };
    play();
    T.loop((dt) => {
      const s = dt / 1000 * SP(); tt += s * (T.reduce ? 1.2 : 1.6);
      if (phase === 'walk') {
        const cur = kids[path[pi]].k.position.x, prev = pi ? kids[path[pi - 1]].k.position.x : -3;
        leader.position.set(prev + (cur - prev) * ease(clamp(tt, 0, 1)), 0, 0.85); facing(leader, 0, -1);
        leader.userData.arms.forEach((a) => { a.rotation.x = -0.9 - Math.sin(tt * 6) * 0.15; });
        // Басында сақина жүргізушінің алақанында көрінеді, сосын жұмылған алақанда жасырын болады
        ring.visible = pi === 0 && tt < 0; ring.position.set(leader.position.x - 0.05, 0.62, 0.55);
        if (tt >= 1.25) {
          if (pi < 4 && path[pi] === holder) { twitch = holder; twT = 0; }
          pi++; tt = 0;
          if (pi >= path.length) { leader.userData.arms.forEach((a) => { a.rotation.x = 0; }); ring.visible = false; leader.position.set(2.9, 0, 0.6); ask(); }
        }
      }
      // Сақина салынған бала сәл қозғалады (ішкі әзіл: оны байқау керек)
      if (twitch >= 0 && twitch < 4) { twT += s; kids[twitch].k.userData.head.rotation.z = Math.sin(twT * 18) * 0.12 * Math.max(0, 1 - twT); if (twT > 1) twitch = -1; }
      if (twitch >= 100) { const k = kids[twitch - 100].k; k.position.y = 0.03 + Math.abs(Math.sin(performance.now() / 120)) * 0.15; }
      else kids.forEach((c) => { c.k.position.y = 0.03; });
      st.render();
    });
  },

  // ------------------------------------------------------------ Тоғызқұмалақ: толық ереже (тұздық, жұп сан, атсыз қалу)
  togyz(game) {
    const f = T.frame(game, 'Әр отауда 9 құмалақ. Өз отауыңды таңда: құмалақтар біреуден сағат тіліне қарсы таралады. Соңғы құмалақ қарсыластың отауындағыны жұп етсе, бәрін аласың. Дәл 3 болса, ол отау тұздығың болады. 82 құмалақ жинаған жеңеді. Әрқайсың 20 жүріс жасайсыңдар.');
    const st = stage(f, { aspect: 1.25, scenery: false, ground: '#B88A52' });
    const { scene, camera } = st;
    camera.position.set(0, 4.3, 3.4); camera.lookAt(0, 0, 0.25);
    mesh(new THREE.BoxGeometry(5.2, 0.25, 2.6), '#8A5A3B', scene, [0, 0.125, 0]);
    mesh(new THREE.BoxGeometry(5.0, 0.02, 2.4), '#A9744A', scene, [0, 0.255, 0]);
    const PX = (i) => { const k = i % 9; return i < 9 ? -2.2 + k * 0.55 : 2.2 - k * 0.55; }, PZ = (i) => (i < 9 ? 0.85 : -0.85);
    const pits = [];
    for (let i = 0; i < 18; i++) {
      const p = mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.04, 20), '#5A3A26', scene, [PX(i), 0.26, PZ(i)]); p.userData.pit = i; pits.push(p);
    }
    const kz = [mesh(new THREE.BoxGeometry(4.6, 0.04, 0.32), '#5A3A26', scene, [0, 0.26, 0.28]), mesh(new THREE.BoxGeometry(4.6, 0.04, 0.32), '#5A3A26', scene, [0, 0.26, -0.28])];
    const tuzMark = [null, null];
    const ballGeo = new THREE.SphereGeometry(0.045, 8, 6), ballM = toon('#F2E6CF');
    const board = Array(18).fill(9), store = [0, 0], tuz = [-1, -1]; // tuz[0]: менің тұздығым (қарсылас жағындағы отау), tuz[1]: Қарлығаштікі
    const balls = Array.from({ length: 18 }, () => []), kazBalls = [[], []];
    for (let i = 0; i < 18; i++) for (let j = 0; j < 9; j++) { const b = mesh(ballGeo, ballM, scene); balls[i].push(b); }
    const slot = (i, n) => { const a = n * 2.4, r = 0.035 + 0.025 * Math.sqrt(n); return [PX(i) + Math.cos(a) * r * (n ? 1 : 0), 0.3 + Math.floor(n / 9) * 0.06, PZ(i) + Math.sin(a) * r * (n ? 1 : 0)]; };
    const kslot = (side, n) => [-2.15 + (n % 46) * 0.095, 0.3 + Math.floor(n / 46) * 0.07, (side ? -0.28 : 0.28) + ((n % 3) - 1) * 0.07];
    const relayout = () => { balls.forEach((l, i) => l.forEach((b, n) => b.position.set(...slot(i, n)))); kazBalls.forEach((l, s) => l.forEach((b, n) => b.position.set(...kslot(s, n)))); };
    relayout();
    const opRow = T.el('div', 'tg-row op'); const myRow = T.el('div', 'tg-row');
    const info = T.el('p', 'g-who'); f.stage.append(info, opRow, myRow);
    const pitBtns = [];
    for (let i = 0; i < 9; i++) { const b = T.el('button', 'tg-pit', '9', { 'aria-label': `${i + 1}-отау` }); b.onclick = () => human(i); myRow.append(b); pitBtns.push(b); }
    const opCells = []; for (let k = 8; k >= 0; k--) { const c = T.el('span', 'tg-cell', '9'); opRow.append(c); opCells[k] = c; }
    let busy = false, moves = [0, 0], anim = [];
    const show = () => {
      pitBtns.forEach((b, i) => { b.textContent = board[i]; b.disabled = busy || !board[i] || tuz[1] === i; b.classList.toggle('tuz', tuz[1] === i); });
      opCells.forEach((c, k) => { c.textContent = board[9 + k]; c.classList.toggle('tuz', tuz[0] === 9 + k); });
      info.textContent = `Сенің қазаның: ${store[0]} · Қарлығашта: ${store[1]} · жүріс: ${moves[0]}/20`;
    };
    // Жүрісті есептеу (анимациясыз): қайда түсетінін, нені алатынын қайтарады
    function sim(b, sto, tz, side, from) {
      b = b.slice(); sto = sto.slice(); tz = tz.slice();
      let n = b[from], path = []; b[from] = 0; let i = from;
      if (n === 1) { i = (i + 1) % 18; path.push(i); } else { path.push(from); n--; while (n-- > 0) { i = (i + 1) % 18; path.push(i); } }
      for (const p of path) { if (tz[0] === p) sto[0]++; else if (tz[1] === p) sto[1]++; else b[p]++; }
      const last = path[path.length - 1], oppSide = side === 0 ? last >= 9 : last < 9;
      let took = 0, made = -1;
      if (oppSide && tz[0] !== last && tz[1] !== last) {
        if (b[last] % 2 === 0 && b[last] > 0) { took = b[last]; sto[side] += took; b[last] = 0; }
        else if (b[last] === 3 && tz[side] === -1 && last % 9 !== 8 && (tz[1 - side] === -1 || tz[1 - side] % 9 !== last % 9)) { tz[side] = last; took = 3; sto[side] += 3; b[last] = 0; made = last; }
      }
      return { b, sto, tz, path, last, took, made };
    }
    const legal = (side) => { const r = []; for (let k = 0; k < 9; k++) { const i = side ? 9 + k : k; if (board[i] && tz1(side, i)) r.push(i); } return r; };
    const tz1 = (side, i) => tuz[1 - side] !== i;
    function apply(side, from) {
      const r = sim(board, store, tuz, side, from); busy = true; show();
      // Анимация: құмалақтар бір-бірден келесі отауларға ұшады
      const fromList = balls[from].splice(0); const steps = [];
      r.path.forEach((p, k) => { const b = fromList[k]; steps.push({ b, to: p }); });
      let k = 0; const per = T.reduce ? 0 : 55 / SP();
      const stepOne = () => {
        if (k >= steps.length) { finishMove(); return; }
        const { b, to } = steps[k++];
        const toKaz = tuz[0] === to ? 0 : tuz[1] === to ? 1 : -1;
        const dest = toKaz >= 0 ? kslot(toKaz, kazBalls[toKaz].length) : slot(to, balls[to].length);
        if (toKaz >= 0) kazBalls[toKaz].push(b); else balls[to].push(b);
        anim.push({ b, a: b.position.clone(), z: new THREE.Vector3(...dest), t: 0 });
        if (per) T.later(stepOne, per); else stepOne();
      };
      const finishMove = () => {
        const take = () => {
          if (r.took) { const list = balls[r.last].splice(0); list.forEach((b) => { kazBalls[side].push(b); anim.push({ b, a: b.position.clone(), z: new THREE.Vector3(...kslot(side, kazBalls[side].length - 1)), t: 0 }); }); }
          board.splice(0, 18, ...r.b); store.splice(0, 2, ...r.sto); tuz.splice(0, 2, ...r.tz);
          if (r.made >= 0) { const m = mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 24), '#C4473A', scene, [PX(r.made), 0.29, PZ(r.made)]); m.rotation.x = Math.PI / 2; tuzMark[side] = m; }
          const who = side ? 'Қарлығаш' : 'Сен';
          f.status(r.made >= 0 ? `${who} тұздық алды! Енді ол отауға түскен құмалақтар соныкі.` : r.took ? `${who} ${r.took} құмалақ алды.` : side ? 'Қарлығаш жүрді. Сенің кезегің.' : 'Жүрдің. Қарлығаштың кезегі.');
          moves[side]++; T.later(() => { busy = false; relayout(); show(); after(side); }, (T.reduce ? 100 : 450) / SP());
        };
        T.later(take, (T.reduce ? 0 : 250) / SP());
      };
      stepOne();
    }
    function over() {
      if (store[0] >= 82 || store[1] >= 82) return true;
      if (moves[0] >= 20 && moves[1] >= 20) return true;
      return false;
    }
    function endGame() {
      T.stop();
      const a = store[0], b = store[1];
      T.finish(f, game, a > b ? `Жеңдің! Сенің қазаның: ${a}, Қарлығашта: ${b}.` : a === b ? `Тең түстіңдер: ${a} : ${b}.` : `Бұл жолы Қарлығаш жеңді: ${b} : ${a}. Тағы ойнайық!`, a);
    }
    function after(side) {
      if (over()) { endGame(); return; }
      const nextSide = 1 - side;
      if (!legal(nextSide).length) {
        // Атсыз қалу: жүре алмаған ойыншыға қарсыластың отауындағы құмалақтар қарсыласқа беріледі
        for (let k = 0; k < 9; k++) { const i = side ? 9 + k : k; store[side] += board[i]; board[i] = 0; }
        f.status(nextSide ? 'Қарлығаштың жүрісі қалмады.' : 'Сенің жүрісің қалмады.'); show(); endGame(); return;
      }
      if (nextSide === 1) T.later(ai, 500 / SP());
    }
    function ai() {
      let best = null, bv = -1e9;
      for (const i of legal(1)) {
        const r = sim(board, store, tuz, 1, i); let v = r.took * 1.0 + (r.made >= 0 ? 6 : 0) + Math.random() * 0.8;
        // қарсыластың ең жақсы жауабын азайту
        let worst = 0; for (let k = 0; k < 9; k++) { if (!r.b[k] || r.tz[1] === k) continue; const q = sim(r.b, r.sto, r.tz, 0, k); worst = Math.max(worst, q.took + (q.made >= 0 ? 6 : 0)); }
        v -= worst * 0.7; if (v > bv) { bv = v; best = i; }
      }
      apply(1, best);
    }
    function human(i) { if (busy || !board[i] || tuz[1] === i) return; apply(0, i); }
    st.canvas.addEventListener('click', (e) => { const o = st.pick(e, pits); if (o && o.userData.pit < 9) human(o.userData.pit); });
    show(); f.status('Сенің кезегің: бір отауды таңда.');
    T.loop((dt) => {
      const s = dt / 1000 * SP();
      for (let i = anim.length - 1; i >= 0; i--) {
        const a = anim[i]; a.t += s * 5; const k = Math.min(1, a.t);
        a.b.position.lerpVectors(a.a, a.z, k); a.b.position.y += Math.sin(k * Math.PI) * 0.35;
        if (k >= 1) anim.splice(i, 1);
      }
      st.render();
    });
  },

  // ------------------------------------------------------------ Алтыбақан: дұрыс сәтте тербеліп, биікке шық, сосын жұмбақ шеш
  altybaqan(game) {
    const f = T.frame(game, 'Алтыбақанды тербет: ол артқа жеткенде «Тербел!» бас, сонда биікке көтеріледі. Биікке жеткенде достарың жұмбақ айтады. 5 жұмбақ.');
    const st = stage(f, { aspect: 1.2, sky: '#F3C98B' });
    const { scene, camera } = st;
    scene.fog.color.set('#F3C98B');
    camera.position.set(3.4, 2.0, 3.4); camera.lookAt(0, 1.4, 0);
    const wood = toon('#8A5A3B');
    for (const s of [-1, 1]) for (const d of [-1, 1]) { const p = mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.8, 8), wood, scene, [s * 1.0, 1.8, d * 0.55]); p.rotation.x = -d * 0.28; }
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 8), wood, scene, [0, 3.62, 0]).rotation.z = Math.PI / 2;
    const swing = new THREE.Group(); swing.position.set(0, 3.6, 0); scene.add(swing);
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.9, 4), '#E9DCC0', swing, [s * 0.6, -1.45, 0]);
    mesh(new THREE.BoxGeometry(1.4, 0.06, 0.32), '#C4473A', swing, [0, -2.9, 0]);
    const a = makeKid(my(), 'stand'), b = makeKid(OPP, 'stand'); a.scale.setScalar(0.7); b.scale.setScalar(0.7);
    a.position.set(-0.35, -2.87, 0); b.position.set(0.35, -2.87, 0); facing(a, 1, 0); facing(b, -1, 0); swing.add(a, b);
    // От және айнала отырған достар
    const fire = mesh(new THREE.ConeGeometry(0.25, 0.6, 7), new THREE.MeshBasicMaterial({ color: '#F28C28' }), scene, [2.6, 0.3, -1.2]);
    const glow = new THREE.PointLight('#FFB45A', 8, 6); glow.position.set(2.6, 0.8, -1.2); scene.add(glow);
    FRIENDS.slice(0, 3).forEach(([, look], i) => { const k = makeKid(look, 'sit'); const ang = 2.2 + i * 0.9; k.position.set(2.6 + Math.cos(ang) * 1.1, 0, -1.2 + Math.sin(ang) * 1.1); facing(k, -Math.cos(ang), -Math.sin(ang)); scene.add(k); });
    const deck = T.riddleDeck().slice(0, 5);
    const bar = T.el('div', 'bar g-time'); const barIn = T.el('span'); bar.append(barIn); f.stage.append(bar);
    const pump = btn('Тербел!'); f.acts.append(pump);
    const q = T.el('p', 'g-q'); const opts = T.el('div', 'g-opts'); f.stage.append(q, opts);
    let th = 0.15, om = 0, i = 0, solved = 0, phase = 'swing', t = 0;
    const GOAL = 0.7;   // ~40°
    const ask = () => {
      phase = 'ask'; pump.disabled = true; const r = deck[i]; q.textContent = r.q; opts.textContent = '';
      f.status(`${i + 1}-жұмбақ: достарың сұрап тұр.`);
      r.opts.forEach((o) => { const bt = T.el('button', 'g-opt', o); bt.onclick = () => {
        if (phase !== 'ask') return; phase = 'show'; opts.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        const ok = o === r.right; if (ok) solved++; bt.classList.add(ok ? 'ok' : 'no');
        if (!ok) [...opts.children].find((x) => x.textContent === r.right).classList.add('ok');
        f.status(ok ? 'Дұрыс! Достарың қол соқты.' : `Жауабы: ${r.right}.`);
        i++; T.later(() => { q.textContent = ''; opts.textContent = ''; if (i >= deck.length) { T.stop(); T.finish(f, game, `Ойын бітті: 5 жұмбақтың ${solved}-ін шештің.`, solved); return; } th *= 0.4; om *= 0.4; phase = 'swing'; pump.disabled = false; f.status('Тағы тербел!'); }, 1500 / SP());
      }; opts.append(bt); });
    };
    pump.onclick = () => {
      if (phase !== 'swing') return;
      // Тербелістің шетінде (жылдамдық аз) итерсе күш көп қосылады
      // Қозғалыс бағытымен итеру; шетінде (жылдамдық аз кезде) итерсе күш көбірек қосылады
      const amp = Math.max(Math.abs(th), 0.08), k = 1 - Math.min(1, Math.abs(om) / (amp * 2.2));
      const dirn = Math.abs(om) > 0.05 ? Math.sign(om) : (th >= 0 ? -1 : 1);
      om += dirn * (0.3 + 0.7 * k) * 0.5;
    };
    f.status('Тербел! Алтыбақан артқа жеткенде бас.');
    T.loop((dt) => {
      const s = Math.min(0.09, dt / 1000 * SP()); t += s;   // баяу телефонда да тербеліс баяуламасын
      om += -(9.8 / 2.9) * Math.sin(th) * s; om *= (1 - 0.12 * s); th += om * s;
      th = clamp(th, -1.1, 1.1);
      swing.rotation.z = th;
      barIn.style.width = `${Math.min(100, Math.abs(th) / GOAL * 100)}%`;
      if (phase === 'swing' && Math.abs(th) >= GOAL) ask();
      fire.scale.y = 1 + Math.sin(t * 12) * 0.12; glow.intensity = 7 + Math.sin(t * 9) * 1.5;
      st.render();
    });
  },

  // ------------------------------------------------------------ Арқан тартыс: екі топ, ортадағы белгі
  arqan(game) {
    const f = T.frame(game, '«Тарт!» батырмасын жиі-жиі бас. Арқанның ортасындағы қызыл белгі сенің сызығыңнан өтсе, жеңесің. 20 секунд.');
    const st = stage(f, { aspect: 1.35 });
    const { scene, camera } = st;
    camera.position.set(0, 2.6, 6.2); camera.lookAt(0, 0.8, 0);
    for (const x of [-1.2, 0, 1.2]) mesh(new THREE.BoxGeometry(0.05, 0.02, 2), x ? '#FBF7EE' : '#E9A93B', scene, [x, 0.01, 0]);
    const rope = new THREE.Group(); scene.add(rope);
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 7, 8), '#C9A46A', rope, [0, 0.95, 0]).rotation.z = Math.PI / 2;
    const flag = mesh(new THREE.BoxGeometry(0.12, 0.3, 0.02), '#C4473A', rope, [0, 0.8, 0]);
    const team = (looks, side) => looks.map((lk, i) => { const k = makeKid(lk, 'pull'); facing(k, -side, 0); k.userData.x0 = side * (1.7 + i * 0.9); k.position.set(k.userData.x0, 0, 0); scene.add(k); return k; });
    const mine = team([my(), FRIENDS[1][1]], 1), theirs = team([OPP, FRIENDS[0][1]], -1);
    const bar = T.el('div', 'bar g-time'); const barIn = T.el('span'); bar.append(barIn); f.stage.append(bar);
    const pull = btn('Тарт!'); f.acts.append(pull);
    let pos = 0, v = 0, t = 0, done = false; const DUR = 20;
    pull.onclick = () => { if (!done) v += 0.06; };
    f.status('Тарт! Тарт!');
    T.loop((dt) => {
      const s = dt / 1000 * SP(); if (done) return false; t += s;
      const oppForce = 0.09 + t * 0.002;              // қарсыластың күші бірте-бірте артады
      pos += (v - oppForce * s) ; v *= Math.pow(0.02, s); pos = clamp(pos, -1.4, 1.4);
      const x = pos * 0.9;
      rope.position.x = x;
      const lean = clamp(v * 3, 0, 0.35);
      mine.forEach((k) => { k.position.x = k.userData.x0 + x; k.rotation.z = lean + 0.15; k.position.y = Math.abs(Math.sin(t * 9)) * 0.03; });
      theirs.forEach((k) => { k.position.x = k.userData.x0 + x; k.rotation.z = 0.25; });
      barIn.style.width = `${Math.max(0, 1 - t / DUR) * 100}%`;
      if (x >= 1.2 || x <= -1.2 || t >= DUR) {
        done = true; st.render();
        T.stop(); T.finish(f, game, x >= 1.2 ? 'Жеңдің! Белгі сенің сызығыңнан өтті!' : x <= -1.2 ? 'Қарлығаштың тобы тартып алды. Тағы көр!' : x > 0 ? 'Уақыт бітті: сенің тобың сәл озып тұр. Жеңдің!' : 'Уақыт бітті: Қарлығаш сәл озып кетті.', x >= 1.2 ? 3 : x <= -1.2 ? 0 : x > 0 ? 2 : 1);
        return false;
      }
      st.render();
    });
  },

  // ------------------------------------------------------------ Жамбы ату: шауып келе жатып, жіпке ілінген жамбыны садақпен ату
  zhamby(game) {
    const f = T.frame(game, 'Ат шауып келе жатыр. Жіпке ілінген жамбыны садақпен ат. Жебе аттың жылдамдығымен бірге ұшады, сондықтан сәл ертерек ат. Садақтың бұрышын ▲ ▼ батырмасымен өзгерт. 5 жебе.');
    const st = stage(f, { aspect: 1.25 });
    const { scene, camera } = st;
    // Ағаш: жоғарыда көлденең арқалық, жіпте жамбы
    const wood = toon('#8A5A3B');
    mesh(new THREE.CylinderGeometry(0.08, 0.1, 5, 8), wood, scene, [0, 2.5, -0.6]);
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), wood, scene, [0, 4.9, -0.2]).rotation.x = Math.PI / 2;
    const hang = new THREE.Group(); hang.position.set(0, 4.9, 0.4); scene.add(hang);
    const thread = mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4), '#FBF7EE', hang, [0, -0.5, 0]);
    const silver = new THREE.MeshStandardMaterial({ color: '#D9DDE6', metalness: 0.9, roughness: 0.25 });
    const zh = new THREE.Group(); zh.position.y = -1.05; hang.add(zh);
    mesh(new THREE.BoxGeometry(0.34, 0.1, 0.16), silver, zh); for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.08, 0.16, 0.18), silver, zh, [0.15 * s, 0.05, 0]);
    // Жол
    mesh(new THREE.BoxGeometry(60, 0.01, 1.4), '#C9A46A', scene, [0, 0.005, 6]);
    const R = rider(my(), { coat: '#8A5A3B', blaze: true }); scene.add(R.g);
    const bow = mesh(new THREE.TorusGeometry(0.28, 0.02, 4, 14, Math.PI), '#5A3A26', R.kid, [0.25, 1.0, 0.25]); bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
    const arrowM = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 5), '#5A3A26', arrowM).rotation.x = Math.PI / 2;
    mesh(new THREE.ConeGeometry(0.03, 0.08, 5), '#8E93A8', arrowM, [0, 0, -0.38]).rotation.x = -Math.PI / 2; scene.add(arrowM); arrowM.visible = false;
    const hud = T.el('p', 'g-who'); f.stage.append(hud);
    const row = T.el('div', 'g-row3'); const up = btn('▲', 'btn-line', 'Жоғарырақ көзде'), shoot = btn('Ату!'), dn = btn('▼', 'btn-line', 'Төменірек көзде'); row.append(up, shoot, dn); f.acts.append(row);
    const SPEED = 5, AS = 15, G = 9.8;
    let elev = 0.5, pass = 0, hits = 0, x = -11, arrow = null, fallen = false, fallV = 0, t = 0, shotThis = false;
    const showHud = () => { hud.textContent = `Бұрыш: ${Math.round(elev * 57.3)}° · жебе: ${5 - pass} · тиді: ${hits}`; };
    up.onclick = () => { elev = clamp(elev + 0.05, 0.25, 1.0); showHud(); };
    dn.onclick = () => { elev = clamp(elev - 0.05, 0.25, 1.0); showHud(); };
    shoot.onclick = () => {
      if (arrow || shotThis || fallen) return; shotThis = true; shoot.disabled = true;
      const p = new THREE.Vector3(x + 0.1, 1.95, 5.6);
      arrow = { p, v: new THREE.Vector3(SPEED, Math.sin(elev) * AS, -Math.cos(elev) * AS), best: 99, dx: 0, dy: 0 };
      arrowM.visible = true;
    };
    const nextPass = () => {
      pass++; showHud();
      if (pass >= 5) { T.stop(); T.finish(f, game, hits ? `Ойын бітті: ${hits} жамбыны түсірдің!` : 'Ойын бітті. Бұрышты өзгертіп, ертерек атып көр!', hits); return; }
      x = -11; shotThis = false; shoot.disabled = false; fallen = false; zh.position.set(0, -1.05, 0); zh.rotation.set(0, 0, 0); thread.visible = true;
    };
    showHud(); f.status('Ат шаба жөнелді! Жамбыға жақындағанда ат.');
    T.loop((dt) => {
      const s = Math.min(0.05, dt / 1000 * SP()); t += s;
      x += SPEED * s; R.g.position.set(x, 0, 6); gallop(R, t, 1.4);
      const cx = clamp(x * 0.35, -3, 3); camera.position.set(cx - 1.5, 3.4, 16); camera.lookAt(cx, 2.4, 2);
      hang.rotation.x = Math.sin(t * 1.3) * 0.08;
      if (arrow) {
        arrow.v.y -= G * s; arrow.p.addScaledVector(arrow.v, s);
        arrowM.position.copy(arrow.p); arrowM.lookAt(arrow.p.clone().sub(arrow.v));
        const zp = zh.getWorldPosition(new THREE.Vector3()), d = arrow.p.distanceTo(zp);
        if (d < arrow.best) { arrow.best = d; arrow.dx = arrow.p.x - zp.x; arrow.dy = arrow.p.y - zp.y; }
        if (d < 0.5 && !fallen) { fallen = true; hits++; fallV = 0; thread.visible = false; f.status('Тиді! Жамбы жерге түсті!'); showHud(); }
        if (arrow.p.y < 0 || arrow.p.z < -3) {
          if (!fallen) f.status(Math.abs(arrow.dx) > Math.abs(arrow.dy) ? (arrow.dx > 0 ? 'Сәл кеш аттың: ертерек ат.' : 'Сәл ерте аттың: кешірек ат.') : (arrow.dy > 0 ? 'Жоғарылап кетті: бұрышты азайт ▼.' : 'Төмендеп кетті: бұрышты көбейт ▲.'));
          arrow = null; arrowM.visible = false;
        }
      }
      if (fallen && zh.position.y > -4.85) { fallV += G * s; zh.position.y -= fallV * s; zh.rotation.z += s * 4; }
      if (x > 11 && !arrow) { if (!shotThis) f.status('Атпай өтіп кеттің. Келесі жолы жамбыға жақындағанда ат!'); nextPass(); }
      st.render();
    });
  },

  // ------------------------------------------------------------ Бәйге: аттың жылдамдығы оқылған беттерден, қамшы мен тынысқа байланысты
  async baige(game) {
    const f = T.frame(game, 'Сенің атыңның жылдамдығын осы аптада оқыған беттерің шешеді. «Қамшы» атты үдетеді, бірақ ат шаршайды: тыныс белгісі бітсе, ат баяулайды. Ақылмен қамшыла!');
    let data = { me: { pages: 0 }, riders: [] };
    try { data = await T.api('/api/village/baige'); } catch { /* бәйге бәрібір өтеді */ }
    const st = stage(f, { aspect: 1.3 });
    const { scene, camera } = st;
    const LEN = 140;
    mesh(new THREE.BoxGeometry(LEN + 30, 0.01, 7), '#C9A46A', scene, [LEN / 2, 0.005, 0]);
    for (let x = 0; x <= LEN; x += 10) for (const z of [-3.6, 3.6]) mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5), '#FBF7EE', scene, [x, 0.45, z]);
    mesh(new THREE.BoxGeometry(0.15, 0.02, 7), '#C4473A', scene, [LEN, 0.02, 0]);
    for (const z of [-3.7, 3.7]) mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), '#C4473A', scene, [LEN, 1.3, z]);
    mesh(new THREE.BoxGeometry(0.1, 0.5, 7.4), '#E9A93B', scene, [LEN, 2.6, 0]);
    const others = data.riders.slice(0, 4).map((r) => ({ name: r.nickname.length > 12 ? r.nickname.slice(0, 11) + '…' : r.nickname, pages: r.pages }));
    const bots = [['Жүйрік', 8], ['Құла ат', 5], ['Тарлан', 12], ['Ақбоз', 3]];
    while (others.length < 4) { const [n, p] = bots[others.length]; others.push({ name: n, pages: p }); }
    const coats = ['#3B2A22', '#F2E6CF', '#B5651D', '#6E6E6E'];
    const base = (p) => 8.4 + Math.min(1.6, p * 0.05);
    const field = [{ name: 'Сен', pages: data.me.pages, me: true, look: my() }, ...others.map((o, i) => ({ ...o, look: FRIENDS[i][1] }))];
    field.forEach((h, i) => {
      h.r = rider(h.look, { coat: h.me ? '#8A5A3B' : coats[i - 1], blaze: h.me }); h.z = -2.6 + i * 1.3; h.x = 0; h.v = 0; h.top = base(h.pages); h.stam = 1; h.fin = 0;
      scene.add(h.r.g); const lb = label(h.me ? 'Сен' : h.name, h.me ? '#C4473A' : '#1E2547'); lb.position.y = 2.6; h.r.g.add(lb);
    });
    const meH = field[0];
    const hud = T.el('div', 'bar g-time'); const hudIn = T.el('span'); hud.append(hudIn); f.stage.append(T.el('p', 'note', 'Тыныс:'), hud);
    const whip = btn('Қамшы!'); f.acts.append(whip);
    let t = 0, boost = 0, order = 0, done = false, countdown = 2.2;
    whip.onclick = () => { if (countdown > 0 || meH.fin) return; if (meH.stam > 0.12) { boost = 1; meH.stam -= 0.16; } };
    f.status('Дайындал… 3, 2, 1!');
    T.loop((dt) => {
      const s = Math.min(0.05, dt / 1000 * SP()); t += s;
      if (countdown > 0) { countdown -= s; if (countdown <= 0) f.status('Бәйге басталды! Қамшыны ақылмен қолдан.'); }
      for (const h of field) {
        if (countdown > 0) { gallop(h.r, t, 0); h.r.g.position.set(h.x, 0, h.z); continue; }
        let target = h.top * (0.93 + 0.07 * Math.sin(t * 0.7 + h.z));
        if (h.me) { target += boost * 3.2; if (meH.stam < 0.12) target *= 0.8; boost = Math.max(0, boost - s * 1.4); h.stam = Math.min(1, h.stam + s * 0.06); }
        else { if (Math.random() < s * 0.5 && h.stam > 0.4) { h.bb = 1; h.stam -= 0.25; } target += (h.bb || 0) * 2.4; h.bb = Math.max(0, (h.bb || 0) - s * 1.4); h.stam = Math.min(1, h.stam + s * 0.06); }
        if (h.fin) target = 3;
        h.v += (target - h.v) * Math.min(1, s * 1.6); h.x += h.v * s;
        if (!h.fin && h.x >= LEN) h.fin = ++order;
        h.r.g.position.set(h.x, 0, h.z); gallop(h.r, t, 0.5 + h.v / 9);
      }
      hudIn.style.width = `${meH.stam * 100}%`;
      camera.position.set(meH.x - 7, 3.6, 8.5); camera.lookAt(meH.x + 4, 1, 0);
      if (!done && meH.fin) {
        done = true; whip.disabled = true;
        const place = meH.fin;
        T.later(() => { T.stop(); T.finish(f, game, place === 1 ? 'Бәйгеден бірінші келдің! Жүйрік атың бар екен!' : `${place}-орын. Көбірек оқысаң, атың жүйрік болады!`, 6 - place); }, 1200 / SP());
      }
      st.render();
    });
  },

  // ------------------------------------------------------------ Теңге алу: шауып келе жатып еңкейіп жерден теңге алу
  tenge(game) {
    const f = T.frame(game, 'Ат шауып келе жатыр. Теңге аттың дәл астына келгенде «Еңкей!» бас: бала еңкейіп, теңгені жерден іліп алады. 8 теңге.');
    const st = stage(f, { aspect: 1.3 });
    const { scene, camera } = st;
    mesh(new THREE.BoxGeometry(200, 0.01, 2), '#C9A46A', scene, [80, 0.005, 0]);
    const R = rider(my(), { coat: '#3B2A22' }); scene.add(R.g);
    const coins = [];
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Group(); c.position.set(12 + i * 13 + (i % 3) * 2, 0, 0.55); scene.add(c);
      mesh(new THREE.SphereGeometry(0.16, 10, 8), '#C4473A', c, [0, 0.1, 0]).scale.set(1, 0.6, 1);   // орамал
      const g = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 16), new THREE.MeshStandardMaterial({ color: '#F2C14E', metalness: 0.8, roughness: 0.3 }), c, [0, 0.22, 0]); g.rotation.x = Math.PI / 2;
      coins.push({ c, got: false, passed: false });
    }
    const lean = btn('Еңкей!'); f.acts.append(lean);
    let x = 0, v = 7, t = 0, leanT = 0, got = 0, seen = 0;
    lean.onclick = () => { if (leanT <= 0) leanT = 0.55; };
    f.status('Теңгеге жақындағанда еңкей!');
    T.loop((dt) => {
      const s = Math.min(0.05, dt / 1000 * SP()); t += s;
      v = Math.min(11, v + s * 0.12); x += v * s;
      R.g.position.set(x, 0, 0); gallop(R, t, 1.3);
      leanT = Math.max(0, leanT - s);
      const k = leanT > 0 ? Math.sin((1 - leanT / 0.55) * Math.PI) : 0;
      R.kid.rotation.x = k * 0.9; R.kid.userData.arms[0].rotation.z = -k * 0.9;
      camera.position.set(x - 2.5, 2.4, 6.5); camera.lookAt(x + 2, 0.8, 0);
      for (const c of coins) {
        if (c.got || c.passed) continue;
        const d = c.c.position.x - (x + 0.25);
        if (k > 0.6 && Math.abs(d) < 0.55) { c.got = true; got++; c.c.visible = false; f.status(`Ілдің! ${got} теңге.`); }
        else if (d < -0.6) { c.passed = true; f.status('Өтіп кетті. Келесісін ал!'); }
        if (c.got || c.passed) seen++;
      }
      if (seen >= 8) { T.stop(); T.finish(f, game, got >= 6 ? `Шебер шабандоз! 8 теңгенің ${got}-ін ілдің.` : `Ойын бітті: 8 теңгенің ${got}-ін ілдің.`, got); return false; }
      st.render();
    });
  },

  // ------------------------------------------------------------ Жұмбақ айтыс: көрермен алдында домбырамен жұмбақ айтысу
  aitys(game) {
    const f = T.frame(game, 'Қарлығашпен айтысасың! Кезекпен жұмбақ шешесіңдер. Көрермендер дұрыс жауапқа қол соғады. 4 айналым.');
    const st = stage(f, { aspect: 1.35 });
    const { scene, camera } = st;
    camera.position.set(0, 2.2, 5.2); camera.lookAt(0, 0.8, 0);
    mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.05, 32), '#C4473A', scene, [0, 0.025, 0]);
    mesh(new THREE.TorusGeometry(2.15, 0.04, 6, 40), '#E9A93B', scene, [0, 0.05, 0]).rotation.x = Math.PI / 2;
    const dombyra = (k) => {
      const d = new THREE.Group(); const body = mesh(new THREE.SphereGeometry(0.18, 12, 10), '#B5651D', d); body.scale.set(1, 1.3, 0.45);
      mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.7, 6), '#8A5A3B', d, [0, 0.5, 0]); d.position.set(0.28, 0.5, 0.25); d.rotation.set(0, 0, -1.0); k.add(d); return d;
    };
    const me = makeKid(my(), 'sit'), op = makeKid(OPP, 'sit'); me.position.set(-0.9, 0.05, 0); op.position.set(0.9, 0.05, 0);
    facing(me, 0.35, 1); facing(op, -0.35, 1); scene.add(me, op); dombyra(me.userData.body); dombyra(op.userData.body);
    const crowd = [];
    for (let i = 0; i < 6; i++) { const [, look] = FRIENDS[i % 4]; const k = makeKid(look, 'sit'); k.scale.setScalar(0.8); const a = Math.PI * (0.12 + i * 0.152); k.position.set(Math.cos(a) * 3.2 - 0, 0, -Math.sin(a) * 1.4 - 1.8); facing(k, -k.position.x, -k.position.z); scene.add(k); crowd.push(k); }
    const deck = T.riddleDeck().slice(0, 8);
    const who = T.el('p', 'g-who'), q = T.el('p', 'g-q'), opts = T.el('div', 'g-opts'); f.stage.append(who, q, opts);
    let round = 0, me1 = 0, op1 = 0, cheer = 0, talk = null, t = 0;
    const turn = () => {
      if (round >= 4) { T.stop(); T.finish(f, game, me1 > op1 ? `Айтыста жеңдің! ${me1} : ${op1}` : me1 === op1 ? `Тең түстіңдер: ${me1} : ${op1}. Керемет айтыс!` : `Бұл жолы Қарлығаш жеңді: ${op1} : ${me1}. Тағы айтысайық!`, me1); return; }
      const r = deck[round * 2]; who.textContent = 'Сенің кезегің'; q.textContent = r.q; opts.textContent = ''; talk = op;
      r.opts.forEach((o) => { const b = T.el('button', 'g-opt', o); b.onclick = () => {
        opts.querySelectorAll('button').forEach((x) => { x.disabled = true; }); const ok = o === r.right; if (ok) { me1++; cheer = 1.2; }
        b.classList.add(ok ? 'ok' : 'no'); if (!ok) [...opts.children].find((x) => x.textContent === r.right).classList.add('ok');
        talk = me; f.status(ok ? 'Дұрыс! Көрермендер қол соқты.' : `Жауабы: ${r.right}.`); T.later(oppTurn, 1500 / SP());
      }; opts.append(b); });
    };
    const oppTurn = () => {
      const r = deck[round * 2 + 1]; who.textContent = 'Қарлығаштың кезегі'; q.textContent = r.q; opts.textContent = ''; talk = me;
      r.opts.forEach((o) => { const b = T.el('button', 'g-opt', o); b.disabled = true; opts.append(b); });
      T.later(() => {
        talk = op; const ok = Math.random() < 0.65, ans = ok ? r.right : r.opts.find((o) => o !== r.right);
        [...opts.children].forEach((b) => { if (b.textContent === ans) b.classList.add(ok ? 'ok' : 'no'); if (!ok && b.textContent === r.right) b.classList.add('ok'); });
        if (ok) { op1++; cheer = 1.2; }
        f.status(ok ? `Қарлығаш дұрыс тапты: ${r.right}.` : `Қарлығаш қателесті. Жауабы: ${r.right}.`);
        round++; T.later(turn, 1700 / SP());
      }, 1300 / SP());
    };
    turn();
    T.loop((dt) => {
      const s = dt / 1000 * SP(); t += s; cheer = Math.max(0, cheer - s);
      crowd.forEach((k, i) => { k.position.y = cheer ? Math.abs(Math.sin(t * 12 + i)) * 0.12 : 0; });
      for (const k of [me, op]) { const a = k.userData.arms[1]; a.rotation.x = k === talk ? Math.sin(t * 14) * 0.25 : 0; k.userData.head.rotation.z = k === talk ? Math.sin(t * 5) * 0.08 : 0; }
      st.render();
    });
  },

  // ------------------------------------------------------------ Көкпар: серкені қазанға жеткізу, қарсыластардан жалтару
  kokpar(game) {
    // Көкпар: серке сенің қолыңда, оны қазанға жеткіз. Алдыңнан қарсыластар шығады: олар жолын ауыстырардан бұрын «!» белгісі шығады.
    // Біреуі жетіп келсе, серкені тартып алмақ болады: «Тарт!» батырмасын жиі басып, серкені өзіңде қалдыр.
    const f = T.frame(game, 'Серкені қазанға жеткіз! ◀ ▶ батырмаларын басып тұрып жалтар. Қарсылас бұрыларда басында «!» шығады. Біреуі жетіп келсе, «Тарт!» батырмасын жиі бас: шкала толса, серке сенде қалады. 3 шабыс.');
    const st = stage(f, { aspect: 1.25 });
    const { scene, camera } = st;
    const LEN = 80, W = 2.4;
    mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.8, 20), '#B88A52', scene, [LEN + 3, 0.4, 0]);                  // қазан
    mesh(new THREE.TorusGeometry(2.25, 0.08, 6, 30), '#C4473A', scene, [LEN + 3, 0.82, 0]).rotation.x = Math.PI / 2;
    for (const zz of [-W - 0.8, W + 0.8]) for (let xx = 0; xx <= LEN; xx += 6) mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), '#8A5A3B', scene, [xx, 0.35, zz]);   // алаң шегі
    const R = rider(my(), { coat: '#8A5A3B', blaze: true }); scene.add(R.g);
    const serke = mesh(new THREE.CapsuleGeometry(0.16, 0.45, 4, 8), '#8E7F6A', R.body, [0.05, 1.12, 0.32]); serke.rotation.z = Math.PI / 2;
    const COATS = ['#3B2A22', '#F2E6CF', '#6E6E6E', '#A0522D'];
    const foes = [0, 1, 2, 3].map((i) => { const r = rider(FRIENDS[i % FRIENDS.length][1], { coat: COATS[i] }); const w = label('!', '#C4473A'); w.scale.set(0.9, 0.45, 1); w.visible = false; scene.add(r.g, w); return { r, w }; });
    // Басқару: ◀ [Тарт!] ▶ — бағыт батырмаларын басып тұру керек
    const row = T.el('div', 'g-row3'); const L = btn('◀', 'btn-line', 'Солға'), tug = btn('Тарт!'), Rb = btn('▶', 'btn-line', 'Оңға'); row.append(L, tug, Rb); f.acts.append(row);
    const meter = T.el('div', 'power free'); const bar = T.el('span'); meter.append(bar); meter.hidden = true; f.acts.append(meter);
    let steer = 0;
    const hold = (b, d) => {
      const on = (e) => { e.preventDefault(); steer = d; }, off = () => { if (steer === d) steer = 0; };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
      b.onclick = () => { if (phase === 'run') z = clamp(z + d * 0.9, -W, W); };   // бір рет басса да жылжиды (пернетақта, экран оқитын құрал)
    };
    hold(L, -1); hold(Rb, 1);
    const onKey = (e) => { if (e.key === 'ArrowLeft') steer = e.type === 'keydown' ? -1 : 0; if (e.key === 'ArrowRight') steer = e.type === 'keydown' ? 1 : 0; if (e.key === ' ' && e.type === 'keydown') tug.click(); };
    addEventListener('keydown', onKey); addEventListener('keyup', onKey);
    const unbind = () => { removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); };
    let run = 0, scored = 0, x = 0, z = 0, t = 0, phase = 'run', fs = [], fight = null;
    tug.disabled = true;
    tug.onclick = () => { if (phase === 'tug' && fight) fight.p = Math.min(1, fight.p + 0.15); };
    const start = () => {
      x = 0; z = 0; phase = 'run'; serke.visible = true; tug.disabled = true; meter.hidden = true; fight = null;
      // қарсыластар алдыңнан шабады; жылдамдығы шабыс сайын сәл артады
      fs = foes.map((fo, i) => ({ fo, x: 22 + i * 15 + Math.random() * 5, z: (Math.random() * 2 - 1) * W, tz: 0, v: -(3 + run * 0.6 + Math.random()), warn: 0, turned: false, out: false }));
      fs.forEach((q) => { q.tz = q.z; });
      f.status(`${run + 1}-шабыс: серкені қазанға жеткіз!`);
    };
    const endRun = (ok, why) => {
      phase = 'pause'; run++; if (ok) scored++; tug.disabled = true; meter.hidden = true; fight = null;
      f.status(ok ? 'Серкені қазанға салдың! Жарайсың!' : why);
      if (!ok) serke.visible = false;
      T.later(() => { if (run >= 3) { unbind(); T.stop(); T.finish(f, game, scored === 3 ? 'Керемет! Үш шабыста да серкені қазанға салдың!' : `Ойын бітті: 3 шабыстың ${scored}-інде серкені қазанға салдың!`, scored); } else start(); }, 1600 / SP());
    };
    start();
    if (window.__g3d) window.__g3d.kokpar = () => ({ phase, x, z, run, scored, foes: fs.filter((q) => !q.out).map((q) => ({ x: q.x, z: q.z, tz: q.warn > 0 ? q.next : q.tz })) });
    T.loop((dt) => {
      const s = Math.min(0.05, dt / 1000 * SP()); t += s;
      if (phase === 'run') {
        x += 8 * s; z = clamp(z + steer * 3.4 * s, -W, W);
        for (const q of fs) {
          if (q.out) continue;
          q.x += q.v * s;
          const ahead = q.x - x;
          // 10–16 метр қалғанда біреуі бұрылуы мүмкін: алдымен 1 секунд «!» белгісі шығады
          if (!q.turned && ahead < 16 && ahead > 10 && Math.random() < s * 0.8) { q.turned = true; q.warn = 1.0; q.next = clamp(z + (Math.random() - 0.5) * 1.2, -W, W); }
          if (q.warn > 0) { q.warn -= s; if (q.warn <= 0) q.tz = q.next; }
          q.z += (q.tz - q.z) * Math.min(1, s * 1.6);
          if (Math.abs(ahead) < 1.2 && Math.abs(q.z - z) < 0.85) {
            // соқтығыс → серке үшін тартыс
            phase = 'tug'; q.out = true; fight = { q, p: 0.4, left: 4 }; tug.disabled = false; meter.hidden = false;
            f.status('Серкені тартып жатыр! «Тарт!» батырмасын жиі бас!');
            break;
          }
          if (ahead < -3) q.out = true;
        }
        if (phase === 'run' && x >= LEN) endRun(true);
      } else if (phase === 'tug' && fight) {
        fight.left -= s; fight.p -= s * (0.2 + run * 0.03);
        bar.style.left = `calc(${(clamp(fight.p, 0, 1) * 100).toFixed(1)}% - 4px)`;
        fight.q.x = x + 0.3; fight.q.z = z + (fight.q.z > z ? 0.9 : -0.9);
        if (fight.p >= 1) { phase = 'run'; tug.disabled = true; meter.hidden = true; fight.q.v = -6; fight.q.x = x + 0.3; fight.q.z = clamp(fight.q.z * 1.6, -W - 1, W + 1); fight = null; f.status('Серке сенде қалды! Қазанға шап!'); }
        else if (fight.p <= 0 || fight.left <= 0) endRun(false, 'Серкені тартып алды. Келесі жолы жалтар немесе күштірек тарт!');
      }
      R.g.position.set(x, 0, z); R.g.rotation.y = -steer * 0.18; gallop(R, t, phase === 'run' ? 1.4 : 0.5);
      for (const q of fs) {
        q.fo.r.g.position.set(q.x, 0, q.z); q.fo.r.g.rotation.y = Math.PI; gallop(q.fo.r, t + q.x, 1.2);
        q.fo.w.visible = q.warn > 0 && !q.out; q.fo.w.position.set(q.x, 2.3, q.z);
      }
      camera.position.set(x - 6.5, 4, z * 0.35 + 0.01); camera.lookAt(x + 7, 0.8, z * 0.25);
      st.render();
    });
  }
};

export function init(toolkit) { T = toolkit; }

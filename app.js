import * as THREE from './libs/three.module.js';

/* ---------- أدوات صغيرة ---------- */
const $ = (id) => document.getElementById(id);
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const num = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);
const params = new URLSearchParams(location.search);
const TEST = params.has('test'); // للاختبار الآلي فقط

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* عبارات العدد بحسب كتاب المدرسة: وجه واحد، وجهان، ٦ أوجه، ١٢ حرفاً، ٨ رؤوس */
function phrase(attr, n) {
  const f = { face: ['وجه', 'وجهان', 'أوجه', 'وجهاً'], edge: ['حرف', 'حرفان', 'أحرف', 'حرفاً'], vertex: ['رأس', 'رأسان', 'رؤوس', 'رأساً'] }[attr];
  if (n === 0) return '٠ ' + f[0];
  if (n === 1) return f[0] + ' واحد';
  if (n === 2) return f[1];
  return num(n) + ' ' + (n <= 10 ? f[2] : f[3]);
}
const ATTR_NAME = { face: 'الأوجه', edge: 'الأحرف', vertex: 'الرؤوس' };
const lam = (name) => (name.startsWith('ال') ? 'لل' + name.slice(2) : 'ل' + name);
const describe = (s) => phrase('face', s.F) + '، ' + phrase('edge', s.E) + '، ' + phrase('vertex', s.V);

/* ---------- المجسمات والقيم المعتمدة (مكعب 6/12/8، هرم 5/8/5، مخروط 1/0/1، أسطوانة 2/0/0، كرة 0/0/0) ---------- */
function boxData(w, h, d) {
  const x = w / 2, y = h / 2, z = d / 2;
  return {
    verts: [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]],
    faces: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]],
  };
}
function pyramidData(s, h0, h1) {
  return {
    verts: [[-s, h0, -s], [s, h0, -s], [s, h0, s], [-s, h0, s], [0, h1, 0]],
    faces: [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
  };
}
const SOLIDS = {
  cube:     { name: 'المكعب',           color: 0x3d8bff, F: 6, E: 12, V: 8, poly: boxData(1.3, 1.3, 1.3), hint: 'المكعب مثل علبة الهدية.' },
  prism:    { name: 'متوازي المستطيلات', color: 0x8e5cf0, F: 6, E: 12, V: 8, poly: boxData(1.8, 1.0, 1.2), hint: 'متوازي المستطيلات مثل علبة المناديل.' },
  pyramid:  { name: 'الهرم',            color: 0xf2a33a, F: 5, E: 8,  V: 5, poly: pyramidData(0.85, -0.7, 0.9), hint: 'الهرم له قاعدة مربعة وقمة مدببة.' },
  cylinder: { fem: true, name: 'الأسطوانة', color: 0x2fbf71, F: 2, E: 0, V: 0, hint: 'الأسطوانة مثل العلبة المعدنية.' },
  cone:     { name: 'المخروط',          color: 0xe94b7d, F: 1, E: 0,  V: 1, verts: [[0, 0.8, 0]], hint: 'المخروط مثل قبعة الحفلة، وله رأس مدبب.' },
  sphere:   { fem: true, name: 'الكرة', color: 0xff8a3d, F: 0, E: 0, V: 0, hint: 'الكرة مستديرة من كل الجهات، مثل البرتقالة.' },
};
const hz = (s) => (s.fem ? 'هذه' : 'هذا');

/* هندسة متعددة الأوجه: كل وجه مجموعة مستقلة بمادة مستقلة، والأحرف تُشتق من الأوجه */
function polyInfo(P) {
  const v = P.verts.map((a) => new THREE.Vector3(...a));
  const c = v.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(v.length);
  const faces = P.faces.map((f) => {
    const a = v[f[0]], b = v[f[1]], d = v[f[2]];
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
    const fc = f.reduce((s, i) => s.add(v[i]), new THREE.Vector3()).divideScalar(f.length);
    return n.dot(fc.sub(c)) < 0 ? f.slice().reverse() : f; // اتجاه الوجه إلى الخارج
  });
  const seen = new Set(), edges = [];
  for (const f of faces) for (let i = 0; i < f.length; i++) {
    const p = f[i], q = f[(i + 1) % f.length], key = Math.min(p, q) + '-' + Math.max(p, q);
    if (!seen.has(key)) { seen.add(key); edges.push([p, q]); }
  }
  return { v, faces, edges };
}
function polyGeometry(info) {
  const pos = [], geo = new THREE.BufferGeometry();
  info.faces.forEach((f, fi) => {
    const start = pos.length / 3;
    for (let i = 1; i < f.length - 1; i++) for (const k of [f[0], f[i], f[i + 1]]) pos.push(info.v[k].x, info.v[k].y, info.v[k].z);
    geo.addGroup(start, pos.length / 3 - start, fi);
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
// المجموعات المستوية في هندسة جاهزة (الأسطوانة والمخروط): عموديّة على المحور
function flatGroups(geo) {
  const nrm = geo.attributes.normal, idx = geo.index, out = [];
  for (const g of geo.groups) {
    const i = idx ? idx.getX(g.start) : g.start;
    if (Math.abs(nrm.getX(i)) < 1e-3 && Math.abs(Math.abs(nrm.getY(i)) - 1) < 1e-3 && Math.abs(nrm.getZ(i)) < 1e-3) out.push(g.materialIndex);
  }
  return out;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
function makeRig(key) {
  const s = SOLIDS[key];
  const rig = new THREE.Group();
  let geo, edgePairs = [], verts = [], flat = [];
  if (s.poly) {
    const info = polyInfo(s.poly);
    geo = polyGeometry(info);
    verts = info.v; edgePairs = info.edges.map(([p, q]) => [info.v[p], info.v[q]]);
    flat = info.faces.map((_, i) => i);
  } else {
    if (key === 'cylinder') geo = new THREE.CylinderGeometry(0.75, 0.75, 1.5, 48);
    else if (key === 'cone') geo = new THREE.ConeGeometry(0.85, 1.6, 48);
    else geo = new THREE.SphereGeometry(0.85, 48, 32);
    flat = flatGroups(geo);
    if (s.verts) verts = s.verts.map((a) => new THREE.Vector3(...a));
  }
  const mk = () => new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.45, metalness: 0.05 });
  // مصفوفة المواد تحتاج رقم المجموعة الأكبر، والكرة بلا مجموعات فتأخذ مادة واحدة
  const nMat = geo.groups.reduce((a, g) => Math.max(a, g.materialIndex + 1), 0);
  const mats = nMat ? Array.from({ length: nMat }, mk) : mk();
  const mesh = new THREE.Mesh(geo, mats);
  rig.add(mesh);

  const items = { face: [], edge: [], vertex: [] };
  const proxies = { edge: [], vertex: [] };
  flat.forEach((idx) => items.face.push({ idx, mat: Array.isArray(mats) ? mats[idx] : mats, base: s.color, caught: false }));

  const eGroup = new THREE.Group(), vGroup = new THREE.Group();
  eGroup.visible = vGroup.visible = false;
  rig.add(eGroup, vGroup);
  const hiddenMat = new THREE.MeshBasicMaterial({ visible: false });
  edgePairs.forEach(([a, b]) => {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: 0x000000 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 10), mat);
    const proxy = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, len, 8), hiddenMat);
    for (const o of [tube, proxy]) { o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(Y_AXIS, dir.clone().normalize()); }
    eGroup.add(tube, proxy);
    const it = { mat, obj: tube, base: 0xffffff, caught: false };
    proxy.userData.item = it; items.edge.push(it); proxies.edge.push(proxy);
  });
  verts.forEach((p) => {
    if (!s.verts && !s.poly) return;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0x000000 });
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), mat);
    const proxy = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), hiddenMat);
    dot.position.copy(p); proxy.position.copy(p);
    vGroup.add(dot, proxy);
    const it = { mat, obj: dot, base: 0xffffff, caught: false };
    proxy.userData.item = it; items.vertex.push(it); proxies.vertex.push(proxy);
  });
  // خطوط داكنة رفيعة تفصل الأوجه في المجسمات متعددة الأوجه
  if (edgePairs.length) {
    const pts = [];
    edgePairs.forEach(([a, b]) => pts.push(a.x, a.y, a.z, b.x, b.y, b.z));
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    rig.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x16324f })));
  }
  rig.userData = { key, mesh, items, proxies, eGroup, vGroup, spin: true, home: new THREE.Vector3() };
  return rig;
}
function showAttr(rig, attr) {
  rig.userData.eGroup.visible = attr === 'edge';
  rig.userData.vGroup.visible = attr === 'vertex';
}
function markItem(attr, it) {
  it.caught = true;
  it.mat.color.setHex(0xffd23f); it.mat.emissive.setHex(0xffb300); it.mat.emissiveIntensity = 0.7;
  if (attr === 'edge') it.obj.scale.set(1.9, 1, 1.9);
  if (attr === 'vertex') it.obj.scale.setScalar(1.7);
  it.pulse = 1;
}
function resetItems(rig) {
  for (const a of ['face', 'edge', 'vertex']) for (const it of rig.userData.items[a]) {
    it.caught = false; it.hintUntil = 0;
    it.mat.color.setHex(it.base); it.mat.emissive.setHex(0x000000); it.mat.emissiveIntensity = 1;
    if (it.obj) it.obj.scale.set(1, 1, 1);
  }
}

/* ---------- المشهد ---------- */
const canvas = $('gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: TEST });
} catch (e) {
  window.__showErr && window.__showErr('جهازك لا يشغّل الرسوم ثلاثية الأبعاد. جرّب متصفحاً آخر أو جهازاً آخر.');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(2, 4, 5);
scene.add(sun);
const world = new THREE.Group();
scene.add(world);

// نجوم صغيرة تطفو خلف المجسم لتعطي إحساس المكان
const starGeo = new THREE.BufferGeometry();
{
  const p = [];
  for (let i = 0; i < 90; i++) p.push((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 18, -2 - Math.random() * 4);
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.7 }));
scene.add(stars);

let fitW = 1.9, fitH = 2.4;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, -0.12 * fitH, Math.max(fitH / t, fitW / (t * camera.aspect))); // نرفع المجسم قليلاً فوق البطاقة
  camera.updateProjectionMatrix();
  if (state.phase === 'match') layoutMatch();
}
window.addEventListener('resize', resize);

/* ---------- الصوت ---------- */
let actx = null;
function beep(freqs, dur = 0.12) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    for (const f of freqs) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(actx.destination);
      o.start(t); o.stop(t + dur + 0.02);
      t += dur * 0.8;
    }
  } catch (e) { /* لا شيء */ }
}
const sfx = { good: () => beep([660, 880]), bad: () => beep([220, 180], 0.15), win: () => beep([523, 659, 784, 1046]), tick: () => beep([740], 0.07) };

/* ---------- الحالة والواجهة ---------- */
const state = { phase: 'start', mode: 'idle', mistakes: 0, hints: 0, wrongInRound: 0 };
let rig = null;      // المجسم الحالي (التعلم والعد)
let matchRigs = [];  // المجسمات الثلاثة في مرحلة المطابقة
let btnAction = null, btn2Action = null;
const msg = $('msg'), btn = $('btn'), btn2 = $('btn2'), card = $('card');

function say(text, kind) {
  msg.textContent = text;
  card.classList.remove('good', 'bad');
  if (kind) card.classList.add(kind);
}
function setBtn(label, fn) {
  if (!label) { btn.classList.add('hidden'); btnAction = null; return; }
  btn.textContent = label; btn.classList.remove('hidden'); btnAction = fn;
}
function setBtn2(label, fn) {
  if (!label) { btn2.classList.add('hidden'); btn2Action = null; return; }
  btn2.textContent = label; btn2.classList.remove('hidden'); btn2Action = fn;
}
btn.addEventListener('click', () => { if (btnAction) btnAction(); });
btn2.addEventListener('click', () => { if (btn2Action) btn2Action(); });

function clearScene() {
  for (const m of [...world.children]) world.remove(m);
  $('labels').innerHTML = '';
  rig = null; matchRigs = [];
}
function pop(text, x, y, bad) {
  const d = document.createElement('div');
  d.className = 'pop' + (bad ? ' bad' : '');
  d.textContent = text; d.style.left = x + 'px'; d.style.top = y + 'px';
  $('pops').appendChild(d);
  setTimeout(() => d.remove(), 1000);
}
function wrong() { state.mistakes++; state.wrongInRound++; sfx.bad(); }

/* ---------- المرحلة ١: تعلّم الكلمات الثلاث على مكعب ---------- */
const LEARN = [
  { attr: 'face', label: 'الوجه',
    ask: 'الوجه سطح مستوٍ، مثل سطح الطاولة. المس أي وجه من أوجه المكعب.',
    ok: 'أحسنت! هذا وجه. للمكعب أوجه كثيرة، وستعدّها بعد قليل.' },
  { attr: 'edge', label: 'الحرف',
    ask: 'الحرف هو المكان الذي يلتقي فيه وجهان. ظهرت أحرف المكعب بيضاء، فالمس أي حرف منها.',
    ok: 'أحسنت! هذا حرف: هنا يلتقي وجهان.' },
  { attr: 'vertex', label: 'الرأس',
    ask: 'الرأس نقطة تلتقي عندها ٣ أوجه أو أكثر، مثل زاوية الغرفة. المس أي نقطة بيضاء.',
    ok: 'أحسنت! هذا رأس: عنده تلتقي ثلاثة أوجه.' },
];
function startLearn() {
  state.phase = 'learn'; state.learnIdx = 0;
  $('stage').textContent = 'المرحلة ' + num(1) + ': كلمات';
  $('counter').textContent = '';
  clearScene();
  fitW = 1.6; fitH = 2.2; resize();
  rig = makeRig('cube');
  rig.rotation.set(0.5, 0.6, 0);
  world.add(rig);
  state.mode = 'learn-intro';
  say('هذا مكعب. سنتعلم عنه ثلاث كلمات: الوجه والحرف والرأس. اسحب المجسم بإصبعك لتدويره وانظر إليه من كل الجهات.');
  setBtn('ابدأ بكلمة الوجه', () => learnStep(0));
  setBtn2(null);
}
function learnStep(i) {
  state.learnIdx = i; state.mode = 'learn-tap'; state.wrongInRound = 0;
  const L = LEARN[i];
  resetItems(rig); showAttr(rig, L.attr);
  $('counter').textContent = 'كلمة ' + num(i + 1) + ' من ' + num(3) + ': ' + L.label;
  say(L.ask);
  setBtn(null);
}
function onLearnTap(res, x, y) {
  const L = LEARN[state.learnIdx];
  if (res.type === L.attr && res.item) {
    sfx.good(); markItem(L.attr, res.item); pop(L.label + '!', x, y);
    state.mode = 'learn-done';
    say(L.ok, 'good');
    const last = state.learnIdx === 2;
    setBtn(last ? 'هيا نعدّ' : 'التالي: ' + LEARN[state.learnIdx + 1].label, () => (last ? startCount() : learnStep(state.learnIdx + 1)));
    return;
  }
  sfx.bad(); state.wrongInRound++;
  pop('جرّب مرة أخرى', x, y, true);
  if (res.type === 'face' && L.attr !== 'face') say('هذا وجه وليس ' + (L.attr === 'edge' ? 'حرفاً' : 'رأساً') + '. ' + L.ask, 'bad');
  else if (res.type === 'face') say('هذا سطح منحنٍ وليس وجهاً. ابحث عن سطح مستوٍ. ' + L.ask, 'bad');
  else say(L.ask, 'bad');
}

/* ---------- المرحلة ٢: عدّ بلمسك ---------- */
const ROUNDS = [
  { key: 'cube', attr: 'face' }, { key: 'cube', attr: 'edge' }, { key: 'cube', attr: 'vertex' },
  { key: 'pyramid', attr: 'face' }, { key: 'pyramid', attr: 'edge' }, { key: 'pyramid', attr: 'vertex' },
  { key: 'cylinder', attr: 'face' }, { key: 'cone', attr: 'vertex' }, { key: 'sphere', attr: 'face' },
];
function countAsk(r) {
  const s = SOLIDS[r.key];
  const how = {
    face: 'عدّ أوجه ' + s.name + '. المس كل وجه مستوٍ مرة واحدة.',
    edge: 'عدّ أحرف ' + s.name + '. الحرف هو مكان التقاء وجهين. المس كل حرف أبيض مرة واحدة.',
    vertex: 'عدّ رؤوس ' + s.name + '. الرأس هو نقطة التقاء ٣ أوجه أو أكثر. المس كل نقطة بيضاء مرة واحدة.',
  }[r.attr];
  const zero = r.key === 'sphere' ? ' إن لم تجد شيئاً فاضغط انتهيت.' : '';
  return how + ' اسحب المجسم لتدويره. وعندما تنتهي اضغط انتهيت.' + zero;
}
function startCount() {
  state.phase = 'count'; state.roundIdx = 0;
  $('stage').textContent = 'المرحلة ' + num(2) + ': عدّ بلمسك';
  startRound();
}
function startRound() {
  const r = ROUNDS[state.roundIdx];
  clearScene();
  fitW = 1.7; fitH = 2.2; resize();
  rig = makeRig(r.key);
  rig.rotation.set(0.5, 0.6, 0);
  showAttr(rig, r.attr);
  world.add(rig);
  state.mode = 'count'; state.wrongInRound = 0;
  $('stage').textContent = 'المرحلة ' + num(2) + ' · الجولة ' + num(state.roundIdx + 1) + ' من ' + num(ROUNDS.length);
  updateCounter();
  say(countAsk(r));
  setBtn('انتهيت', finishRound);
  setBtn2(null);
}
function caughtCount() { return rig.userData.items[ROUNDS[state.roundIdx].attr].filter((i) => i.caught).length; }
function updateCounter() { $('counter').textContent = 'عددت: ' + num(caughtCount()); }
function hintMissing() {
  const r = ROUNDS[state.roundIdx];
  const miss = rig.userData.items[r.attr].find((i) => !i.caught);
  if (miss) { miss.hintUntil = performance.now() + 3500; state.hints++; }
}
function onCountTap(res, x, y) {
  const r = ROUNDS[state.roundIdx], s = SOLIDS[r.key];
  if (res.type === r.attr && res.item) {
    if (res.item.caught) { pop('عددته من قبل', x, y, true); return; }
    markItem(r.attr, res.item);
    sfx.tick(); pop(num(caughtCount()), x, y);
    updateCounter();
    say('عددت ' + phrase(r.attr, caughtCount()) + '. تابع البحث، واسحب المجسم لترى الجهات الأخرى.');
    return;
  }
  wrong();
  pop('ليس هذا', x, y, true);
  let t;
  if (res.type === 'face' && r.attr === 'face') t = 'هذا سطح منحنٍ وليس وجهاً. الوجه سطح مستوٍ فقط.';
  else if (res.type === 'face' && r.attr === 'edge') t = 'هذا وجه وليس حرفاً. الحرف هو المكان الذي يلتقي فيه وجهان.';
  else if (res.type === 'face') t = 'هذا ليس رأساً. الرأس نقطة تلتقي عندها ٣ أوجه أو أكثر.';
  else t = 'اللمسة لم تصب. جرّب مرة أخرى.';
  if (state.wrongInRound >= 2) { t += ' تلميح: انظر إلى العنصر الذي يومض.'; hintMissing(); }
  say(t, 'bad');
}
function finishRound() {
  if (state.mode !== 'count') return;
  const r = ROUNDS[state.roundIdx], s = SOLIDS[r.key];
  const total = s[{ face: 'F', edge: 'E', vertex: 'V' }[r.attr]];
  const got = caughtCount();
  if (got < total) {
    wrong();
    say('ما زال هناك شيء لم تعدّه. اسحب المجسم لتراه من كل الجهات.' + (state.wrongInRound >= 2 ? ' تلميح: انظر إلى العنصر الذي يومض.' : ''), 'bad');
    if (state.wrongInRound >= 2) hintMissing();
    return;
  }
  sfx.win();
  state.mode = 'count-done';
  const extra = {
    'cylinder-face': ' سطحها الجانبي منحنٍ وليس وجهاً.',
    'cone-vertex': ' وللمخروط وجه واحد هو القاعدة، ولا حرف له.',
    'sphere-face': ' سطح الكرة كله منحنٍ، ولا حرف لها ولا رأس.',
  }[r.key + '-' + r.attr] || '';
  const sentence = total === 0 ? 'أحسنت! ' + lam(s.name) + ' ' + phrase(r.attr, 0) + '.' : 'أحسنت! ' + lam(s.name) + ' ' + phrase(r.attr, total) + '.';
  say(sentence + extra, 'good');
  const last = state.roundIdx === ROUNDS.length - 1;
  setBtn(last ? 'هيا نطابق الأوصاف' : 'الجولة التالية', () => (last ? startMatch() : (state.roundIdx++, startRound())));
}

/* ---------- المرحلة ٣: طابق الوصف بالمجسم ---------- */
const MATCH = [
  { answer: 'cylinder', options: ['cone', 'cylinder', 'cube'] },
  { answer: 'pyramid', options: ['cube', 'cone', 'pyramid'] },
  { answer: 'sphere', options: ['cylinder', 'sphere', 'cone'] },
  { answer: 'cone', options: ['pyramid', 'cone', 'cylinder'] },
  { answer: 'prism', options: ['pyramid', 'sphere', 'prism'] },
];
function startMatch() {
  state.phase = 'match'; state.matchIdx = 0;
  $('stage').textContent = 'المرحلة ' + num(3) + ': طابق الوصف';
  startMatchRound();
}
function startMatchRound() {
  const m = MATCH[state.matchIdx];
  clearScene();
  state.mode = 'match'; state.wrongInRound = 0;
  matchRigs = shuffle(m.options).map((k) => {
    const r = makeRig(k);
    r.rotation.set(0.45, 0.5, 0);
    world.add(r);
    const el = document.createElement('div');
    el.className = 'label'; el.textContent = SOLIDS[k].name;
    $('labels').appendChild(el);
    r.userData.labelEl = el; r.userData.locked = false;
    return r;
  });
  layoutMatch();
  $('stage').textContent = 'المرحلة ' + num(3) + ' · الجولة ' + num(state.matchIdx + 1) + ' من ' + num(MATCH.length);
  $('counter').textContent = '';
  say('أنا مجسم له ' + describe(SOLIDS[m.answer]) + '. من أنا؟ المس المجسم الصحيح.');
  setBtn(null); setBtn2(null);
}
function layoutMatch() {
  const wide = camera.aspect > 1.15;
  if (wide) { fitW = 4.4; fitH = 2.1; } else { fitW = 1.7; fitH = 3.6; }
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, wide ? -0.05 * fitH : -0.12 * fitH, Math.max(fitH / t, fitW / (t * camera.aspect)));
  camera.updateProjectionMatrix();
  const xs = wide ? [-2.8, 0, 2.8] : [0, 0, 0], ys = wide ? [0, 0, 0] : [1.95, 0, -1.95];
  matchRigs.forEach((r, i) => {
    r.userData.home.set(xs[i], ys[i], 0);
    r.position.copy(r.userData.home);
    r.userData.baseScale = wide ? 1.15 : 0.8;
    r.scale.setScalar(r.userData.baseScale);
  });
}
function onMatchTap(rg, x, y) {
  if (state.mode !== 'match' || rg.userData.locked) return;
  const m = MATCH[state.matchIdx], key = rg.userData.key, s = SOLIDS[key];
  if (key === m.answer) {
    sfx.win(); state.mode = 'match-done'; rg.userData.pulse = 1;
    pop('أحسنت!', x, y);
    const extra = key === 'prism' ? ' ويشبهه المكعب في هذه الأعداد نفسها.' : '';
    say('أحسنت! ' + hz(s) + ' ' + s.name + ': ' + describe(s) + '.' + extra, 'good');
    const last = state.matchIdx === MATCH.length - 1;
    setBtn(last ? 'أنهِ اللعبة' : 'الجولة التالية', () => (last ? startDone() : (state.matchIdx++, startMatchRound())));
  } else {
    wrong(); rg.userData.shake = 1;
    pop('جرّب مرة أخرى', x, y, true);
    let t = hz(s) + ' ' + s.name + '، ' + (s.fem ? 'ولها ' : 'وله ') + describe(s) + '. وصفنا مختلف، جرّب مجسماً آخر.';
    if (state.wrongInRound >= 2) {
      t += ' تلميح: انظر إلى المجسم الذي يومض.'; state.hints++;
      const right = matchRigs.find((q) => q.userData.key === m.answer);
      right.userData.pulse = 1.6;
    }
    say(t, 'bad');
  }
}

/* ---------- النهاية ---------- */
function backUrl() {
  const b = params.get('back');
  return b && /^(https?:\/\/|\.{0,2}\/?[\w\-./]+$)/i.test(b) ? b : null; // رابط https أو مسار نسبي فقط
}
function startDone() {
  state.phase = 'done'; state.mode = 'done';
  const w = state.mistakes;
  const nStars = w <= 5 ? 3 : w <= 12 ? 2 : 1;
  $('stars').textContent = '★'.repeat(nStars) + '☆'.repeat(3 - nStars);
  $('doneText').textContent = 'أنت الآن مهندس عدّاد حقيقي! تعلمت الوجه والحرف والرأس، وعددتها في المجسمات، وطابقت الوصف بالمجسم.';
  $('doneRows').innerHTML = '';
  for (const k of ['cube', 'prism', 'pyramid', 'cylinder', 'cone', 'sphere']) {
    const s = SOLIDS[k], tr = document.createElement('tr');
    for (const v of [s.name, num(s.F), num(s.E), num(s.V)]) { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); }
    $('doneRows').appendChild(tr);
  }
  const b = backUrl();
  if (b) { $('backLink').href = b; $('backLink').classList.remove('hidden'); $('backNote').classList.add('hidden'); }
  $('done').classList.remove('hidden');
  $('card').classList.add('hidden');
  $('hud').classList.add('hidden');
  try { window.parent.postMessage({ type: 'game-path2-done', stars: nStars, mistakes: w, hints: state.hints }, '*'); } catch (e) { /* لا شيء */ }
}
$('again').addEventListener('click', () => {
  $('done').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('card').classList.remove('hidden');
  state.mistakes = 0; state.hints = 0;
  startLearn();
});

/* ---------- الملصقات تتبع المجسمات ---------- */
const tmp = new THREE.Vector3();
function updateLabels() {
  const r = canvas.getBoundingClientRect();
  for (const m of matchRigs) {
    const el = m.userData.labelEl;
    if (!el) continue;
    tmp.copy(m.userData.home); tmp.y -= 1.0 * m.userData.baseScale; tmp.project(camera);
    el.style.left = (r.left + (tmp.x + 1) / 2 * r.width) + 'px';
    el.style.top = (r.top + (1 - tmp.y) / 2 * r.height) + 'px';
  }
}

/* ---------- اللمس: نقرة للاختيار، سحب للتدوير ---------- */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = { lx: e.clientX, ly: e.clientY, moved: 0 };
  if (rig) rig.userData.spin = false;
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
  drag.lx = e.clientX; drag.ly = e.clientY;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  if (rig && drag.moved > 8 && ['learn-intro', 'learn-tap', 'learn-done', 'count', 'count-done'].includes(state.mode)) {
    rig.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(dy * 0.012, dx * 0.012, 0, 'XYZ')));
  }
});
canvas.addEventListener('pointerup', (e) => {
  const d = drag; drag = null;
  if (!d || d.moved > 10) return;
  handleTap(e.clientX, e.clientY);
});
canvas.addEventListener('pointercancel', () => { drag = null; });

// يحدد ما لُمس في المجسم: وجه أو حرف أو رأس، مع تفضيل الأقرب إلى الكاميرا
function pickRig(r, attr) {
  const meshHit = ray.intersectObject(r.userData.mesh, false)[0];
  let pHit = null;
  if (attr === 'edge' || attr === 'vertex') pHit = ray.intersectObjects(r.userData.proxies[attr], false)[0] || null;
  if (pHit && (!meshHit || pHit.distance <= meshHit.distance + 0.25)) return { type: attr, item: pHit.object.userData.item };
  if (meshHit) {
    const idx = meshHit.face.materialIndex || 0;
    return { type: 'face', item: r.userData.items.face.find((f) => f.idx === idx) };
  }
  return null;
}
function handleTap(x, y) {
  const rc = canvas.getBoundingClientRect();
  ndc.set(((x - rc.left) / rc.width) * 2 - 1, -((y - rc.top) / rc.height) * 2 + 1);
  camera.updateMatrixWorld();
  ray.setFromCamera(ndc, camera);
  if (state.mode === 'learn-tap' && rig) {
    const res = pickRig(rig, LEARN[state.learnIdx].attr);
    if (res) onLearnTap(res, x, y);
  } else if (state.mode === 'count' && rig) {
    const res = pickRig(rig, ROUNDS[state.roundIdx].attr);
    if (res) onCountTap(res, x, y);
  } else if (state.mode === 'match') {
    const hits = ray.intersectObjects(matchRigs.map((r) => r.userData.mesh), false);
    if (hits.length) onMatchTap(hits[0].object.parent, x, y);
  }
}

/* ---------- حلقة الرسم ---------- */
const clock = new THREE.Clock();
function animateItems(r, now) {
  for (const a of ['face', 'edge', 'vertex']) for (const it of r.userData.items[a]) {
    if (it.caught) {
      if (it.pulse > 0) { it.pulse = Math.max(0, it.pulse - 0.03); it.mat.emissiveIntensity = 0.7 + Math.sin(it.pulse * 12) * 0.3; }
    } else if (it.hintUntil && now < it.hintUntil) {
      it.mat.emissive.setHex(0x2a7fff); it.mat.emissiveIntensity = 0.5 + 0.5 * Math.sin(now / 120);
    } else if (it.hintUntil) {
      it.hintUntil = 0; it.mat.emissive.setHex(0x000000); it.mat.emissiveIntensity = 1;
    }
  }
}
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, now = performance.now();
  stars.rotation.z += dt * 0.02;
  if (rig) {
    if (rig.userData.spin) rig.rotation.y += dt * 0.5;
    animateItems(rig, now);
    rig.position.y = Math.sin(t * 1.2) * 0.04;
  }
  for (const r of matchRigs) {
    r.rotation.y += dt * 0.5;
    const u = r.userData;
    r.position.y = u.home.y + Math.sin(t * 1.4 + u.home.y) * 0.06;
    let s = u.baseScale;
    if (u.pulse > 0) { s += Math.sin(u.pulse * Math.PI * 4) * 0.08 * Math.min(u.pulse, 1); u.pulse = Math.max(0, u.pulse - dt * 0.6); }
    r.scale.setScalar(s);
    r.position.x = u.home.x;
    if (u.shake > 0) { r.position.x += Math.sin(t * 60) * 0.07 * u.shake; u.shake = Math.max(0, u.shake - dt * 3); }
  }
  updateLabels();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ---------- الانطلاق ---------- */
$('startBtn').addEventListener('click', () => {
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('card').classList.remove('hidden');
  try { beep([440], 0.05); } catch (e) { /* لا شيء */ }
  startLearn();
});
window.addEventListener('error', () => {
  try { say('حدثت مشكلة صغيرة. حدّث الصفحة بالضغط على Ctrl وF5 معاً.', 'bad'); } catch (e) { /* لا شيء */ }
});

resize();
requestAnimationFrame(frame);
window.__gameReady = true;

// واجهة للاختبار الآلي فقط (?test)
if (TEST) {
  window.__THREE = THREE;
  window.__t = {
    state, SOLIDS, ROUNDS, MATCH, makeRig,
    get rig() { return rig; }, get matchRigs() { return matchRigs; }, camera,
    project(obj, local) {
      const v = (local || new THREE.Vector3()).clone();
      obj.localToWorld(v); v.project(camera);
      const r = canvas.getBoundingClientRect();
      return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    },
  };
}

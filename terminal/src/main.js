import * as THREE from 'three';
import { Pipeline } from './post.js';
import { studio } from './env.js';
import { Mats, U, glassMat } from './mats.js';
import { buildInstrument, S, REEL, ROLL, PORT_X, screenTexture } from './model.js';
import { atomMaterial, tone } from './atoms.js';
import { makeCell, updateCell } from './cell.js';
import { CELL_R, PAL_GLSL } from './prism/core.js';
import { buildFigures, updateFigures } from './figures.js';
import * as TL from './timeline.js';
import { TXT } from './text.js';

const qs = new URLSearchParams(location.search);
const num = (k, d) => (qs.has(k) && qs.get(k) !== '' ? parseFloat(qs.get(k)) : d);
const $ = (s) => document.querySelector(s);
const FIG_W = 1028, FIG_H = 700;
const DEG = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = TL.sm, jr = TL.jr;

// ---------- page fit ----------
function fit() {
  const f = Math.max(0.2, Math.min(innerWidth / 1028, innerHeight / 1440));
  document.documentElement.style.setProperty('--fit', f.toFixed(4));
  return f;
}
let FIT = fit();

// ---------- callouts from the copy block ----------
const coRoot = $('.callouts');
TXT.parts.forEach((p, i) => {
  const el = document.createElement('i');
  el.className = 'co';
  el.innerHTML = `<b>${i + 1}</b><span>${p.name}</span>`;
  coRoot.appendChild(el);
});
const CO = [...document.querySelectorAll('.co')];
const STATUS = $('.foot .status');

// ---------- renderer ----------
const canvas = $('.fig canvas');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const lights = studio(renderer, scene, { env: num('env', 0.66), key: num('key', 2.15), rim: num('rim', 0.75) });

// the paper takes the shadows; a soft contact blob under the plinth
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.ShadowMaterial({ opacity: 0.15, depthWrite: false }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.renderOrder = -2; scene.add(ground);
const blobTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.shadowColor = '#000'; x.shadowBlur = 34; x.shadowOffsetX = 512; x.fillStyle = '#000';
  x.beginPath(); x.roundRect(-458, 54, 148, 148, 30); x.fill();
  return new THREE.CanvasTexture(c);
})();
const blob = new THREE.Mesh(new THREE.PlaneGeometry(4.4 * 1.28, 2.6 * 1.5), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: blobTex, transparent: true, opacity: 0.28, depthWrite: false }));
blob.rotation.x = -Math.PI / 2; blob.position.set(-0.08, 0.003, -0.08); blob.renderOrder = -1; scene.add(blob);

// ---------- the instrument ----------
const mats = new Mats();
const { parts, live } = buildInstrument(mats);
const G = {};
for (const p of parts) { scene.add(p.node); G[p.name] = p; }
// only the parts that can stand between the camera and the cell go into the cell pass's depth (layer 3)
for (const k of ['cradle', 'coil', 'head', 'portR', 'portL', 'lines', 'hoses', 'outlet', 'cables', 'deck', 'reels', 'gauge']) G[k].node.traverse((o) => { if (o.isMesh && !o.material.transparent) o.layers.enable(3); });
// glass twice: once for the instrument pass (layer 1), once over the cell, held to it by the stencil (layer 2)
const glass = (geo, part, o) => {
  const a = new THREE.Mesh(geo, glassMat(part.fade, o)); a.renderOrder = 4; a.layers.set(1); part.node.add(a);
  const b = new THREE.Mesh(geo, glassMat(part.fade, { ...o, cell: true })); b.renderOrder = 4; b.layers.set(2); part.node.add(b);
};
glass(live.glass, G.glass, { base: 0.035, edge: 0.6 });
glass(live.armR, G.portR, { base: 0.05, edge: 0.6 });
glass(live.armL, G.portL, { base: 0.05, edge: 0.6 });
live.bottleGlass.forEach((g) => glass(g, G.bottles, { base: 0.07, edge: 0.6, tint: '#ebe2f0' }));
glass(live.vialGlass, G.vial, { base: 0.06, edge: 0.6 });
// little screens
const lcd = (mesh, unit, init) => {
  const tx = screenTexture(unit, init);
  const m = mesh.material; m.map = tx; m.emissiveMap = tx; m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 1.4; m.needsUpdate = true;
  return { tx, last: '' };
};
const LCD = { chill: lcd(live.chillScreen, '°C', '37.0'), deck: lcd(live.deckScreen, 'nt', '00'), pump: lcd(live.pumpScreen, 'µL', '0') };
if (document.fonts) document.fonts.ready.then(() => { for (const k in LCD) LCD[k].last = ''; });

// ---------- the cell, from prism-cell, inside the glass ----------
const CELL_SCALE = 1.04;
const CELL = makeCell(S, CELL_SCALE);
const ANCH = {
  nucleus: CELL.anchor(CELL.story.anchors.nucleus), polysome: CELL.anchor(CELL.story.anchors.polysome),
  ribo3: CELL.anchor(CELL.parts.atoms.polys[2].rc), er: CELL.anchor(CELL.story.anchors.er),
  golgi: CELL.anchor(CELL.story.anchors.golgi), mito: CELL.anchor(CELL.story.anchors.mito), fuse: CELL.anchor(CELL.story.anchors.fuse)
};
document.querySelectorAll('[data-fix="atoms"]').forEach((e) => { e.textContent = (CELL.parts.atoms.atoms.length / 1000).toFixed(1) + 'k atoms'; });

// ---------- the mRNA tape: reel to reel, dipping into the neck ----------
const strandMat = atomMaterial(false);
const sphereGeo = new THREE.IcosahedronGeometry(1, 2);
const strand = (() => {
  const n = 90, gg = sphereGeo.clone();
  const sc = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) sc.set([(Math.sin(i * 1.7)) * 0.4, 0.5 + 0.3 * Math.cos(i), Math.cos(i * 2.3) * 0.4], i * 3);
  gg.setAttribute('aScat', new THREE.InstancedBufferAttribute(sc, 3));
  const ag = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); gg.setAttribute('aGlow', ag);
  const im = new THREE.InstancedMesh(gg, strandMat, n);
  for (let i = 0; i < n; i++) im.setColorAt(i, new THREE.Color(1, 1, 1));
  im.frustumCulled = false;
  im.layers.enable(3);
  scene.add(im);
  return { im, ag, n };
})();
const SP = 0.033;
const BASE_TONE = [0.02, 0.3, 0.66, 0.98];
const baseCol = BASE_TONE.map((t) => new THREE.Color(...tone(t)));
const baseOf = (g) => { let h = Math.imul((g + 1000) | 0, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h >>> 13) % 4; };
const RT0R = 0.215, RT0L = 0.15, KT = 0.0006;
const packR = (nt) => [Math.sqrt(RT0R * RT0R - KT * nt), Math.sqrt(RT0L * RT0L + KT * nt)];
let curve = null, curveKey = '', curveLen = 0;
function strandCurve(nt) {
  const [a, b] = packR(nt), key = a.toFixed(3) + b.toFixed(3);
  if (key === curveKey) return;
  curveKey = key;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  curve = new THREE.CatmullRomCurve3([
    V(REEL.R[0] - a, REEL.R[1], 0), V(ROLL.R[0] - ROLL.r - 0.004, ROLL.R[1], 0), V(PORT_X, 3.555, 0), V(PORT_X, 3.33, 0),
    V(0.06, 3.255, 0.01), V(0, 3.235, 0.015), V(-0.06, 3.255, 0.01),
    V(-PORT_X, 3.33, 0), V(-PORT_X, 3.555, 0), V(ROLL.L[0] + ROLL.r + 0.004, ROLL.L[1], 0), V(REEL.L[0] + b, REEL.L[1], 0)
  ], false, 'centripetal', 0.5);
  curve.arcLengthDivisions = 400; curve.updateArcLengths();
  curveLen = curve.getLength();
}
const v1 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sc3 = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function updateStrand(nt) {
  strandCurve(nt);
  const im = strand.im, ag = strand.ag.array;
  const g0 = Math.ceil(-nt), g1 = Math.floor(curveLen / SP - nt);
  let k = 0;
  for (let g = g0; g <= g1 && k < strand.n; g++, k++) {
    const s = (g + nt) * SP;
    curve.getPointAt(clamp(s / curveLen), v1);
    const r = 0.0175 * clamp(Math.min(s / 0.05, (curveLen - s) / 0.05));
    m4.compose(v1, q4.identity(), sc3.set(r, r, r));
    im.setMatrixAt(k, m4);
    im.setColorAt(k, baseCol[baseOf(g)]);
    ag[k * 2] = 0.15; ag[k * 2 + 1] = 3;
  }
  for (; k < strand.n; k++) im.setMatrixAt(k, ZERO);
  im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; strand.ag.needsUpdate = true;
}

// ---------- camera ----------
const camera = new THREE.PerspectiveCamera(18, FIG_W / FIG_H, 0.4, 80);
const pipe = new Pipeline(renderer, PAL_GLSL);
const P8 = TL.P8;
const at = (v) => [v.x, v.y, v.z];
const camAt = TL.makeCamera([
  P8(at(ANCH.nucleus), 72, 11, 3.0),
  P8(at(ANCH.polysome), 84, 15, 2.7),
  P8(at(ANCH.ribo3), 64, 9, 2.3),
  P8(at(ANCH.er), 98, 10, 2.8),
  P8(at(ANCH.golgi), 58, 7, 2.7),
  P8(at(ANCH.mito), 106, 13, 2.8)
]);

// ---------- adaptive size: a tier ladder like Drift's ----------
const TIERS = [[1, 4, true], [1, 2, true], [0.86, 2, true], [0.86, 2, false], [0.72, 2, false], [0.6, 2, false]];
let tier = Math.min(TIERS.length - 1, num('tier', 0));
const DPR_CAP = num('dpr', 2);
let PW = 0, PH = 0;
function resize() {
  FIT = fit();
  const T = TIERS[tier];
  const pr = Math.min(window.devicePixelRatio || 1, DPR_CAP) * FIT * T[0] * num('scale', 1);
  PW = Math.round(FIG_W * pr); PH = Math.round(FIG_H * pr);
  renderer.setSize(PW, PH, false);
  pipe.msaa = Math.min(num('msaa', 4), T[1]);
  pipe.aoOn = num('ao', 1) > 0 && T[2];
  pipe.setSize(PW, PH);
}
resize();

// ---------- assembly: throws, fades, shadows ----------
function applyAssembly(t) {
  for (const p of parts) {
    const a = TL.asm(p.at, t);
    p.fade.value = a.fade;
    p.node.visible = a.fade > 0.002;
    if (a.e > 1e-5) p.node.position.set(p.from[0] * a.e, p.from[1] * a.e, p.from[2] * a.e); else p.node.position.set(0, 0, 0);
    for (const m of p.meshes) if (!m.material.transparent) m.castShadow = a.fade > 0.55;
  }
  const s = TL.asm(1.9, t);
  strandMat.uniforms.uE0.value = s.e; strandMat.uniforms.uF0.value = s.fade;
  strand.im.visible = s.fade > 0.002;
  return TL.asm(0.05, t);
}

// ---------- live parts of the instrument ----------
const put = (k, v) => { const L = LCD[k]; if (L.last !== v) { L.last = v; L.tx.userData.draw(v); } };
function updateLive(t, nt, rate, temp) {
  const [rtR, rtL] = packR(nt);
  live.reelR.tape.scale.set(rtR, rtR, 1); live.reelL.tape.scale.set(rtL, rtL, 1);
  const len = nt * SP;
  live.reelR.g.rotation.z = len / rtR; live.reelL.g.rotation.z = len / rtL;
  live.rollR.rotation.z = -len / ROLL.r; live.rollL.rotation.z = len / ROLL.r;
  live.rotor.rotation.z = -(t / 25) * Math.PI * 2 * 9;
  const pr = 0.5 + 0.1 * rate + 0.02 * Math.sin(t / 25 * Math.PI * 2 * 7);
  live.needle.rotation.z = -(135 + 270 * pr) * DEG + Math.PI / 2;
  live.wheel.rotation.x = sm(jr(t, 17.2, 17.9)) * (1 - sm(jr(t, 22.4, 23.2))) * Math.PI / 2;
  live.vialFill.scale.y = 0.16 + 0.1 * sm(jr(t, 17.5, 22.5)) * (1 - sm(jr(t, 0.6, 0.85)));
  G.base.pulse.value = 0.5 + 0.5 * Math.sin(t / 25 * Math.PI * 2 * 25);
  G.pump.pulse.value = 0.5 + 0.5 * Math.cos(t / 25 * Math.PI * 2 * 18);
  put('chill', temp.toFixed(1));
  put('deck', String(Math.round(nt)).padStart(2, '0'));
  put('pump', String(Math.round(rate * 16)));
}

// ---------- callouts, status ----------
const ANCHORS = [ANCH.nucleus, ANCH.polysome, ANCH.ribo3, ANCH.er, ANCH.golgi, ANCH.mito, ANCH.fuse, new THREE.Vector3(1.62, 0.7, 1.03)];
const proj = new THREE.Vector3();
function updateCallouts(t, win) {
  const act = TL.stationAt(t);
  for (let i = 0; i < CO.length; i++) {
    const el = CO[i];
    proj.copy(ANCHORS[i]).project(camera);
    let v = TL.calloutVis(t, i);
    const on = act === i;
    if (el._on !== on) { el.classList.toggle('on', on); el._on = on; }
    if (win > 0.02 && !on) v *= 1 - Math.min(1, win * 1.6);
    const edge = Math.min(1 - Math.abs(proj.x), 1 - Math.abs(proj.y));
    v *= clamp(edge / 0.06) * (proj.z < 1 ? 1 : 0);
    if (v < 0.01) { if (el._o !== 0) { el.style.opacity = '0'; el._o = 0; } continue; }
    const flip = proj.x > 0.45;
    if (el._f !== flip) { el.classList.toggle('flip', flip); el._f = flip; }
    el.style.transform = `translate3d(${((proj.x * 0.5 + 0.5) * FIG_W).toFixed(2)}px,${((0.5 - proj.y * 0.5) * FIG_H).toFixed(2)}px,0) scale(${(0.6 + 0.4 * v).toFixed(3)})`;
    el.style.opacity = v.toFixed(3); el._o = v;
  }
}
let lastStatus = '';
function updateStatus(t, C, temp) {
  let s;
  if (t < 0.5 || t >= 22.5) s = TXT.status.rest(temp);
  else if (t < 2.5) { const seated = parts.filter((p) => TL.asm(p.at, t).e < 0.02 && t > 0.85).length + CELL.asm.filter((a) => TL.asm(a.at, t).e < 0.02 && t > 0.85).length; s = TXT.status.asm(seated, parts.length + CELL.asm.length, temp); }
  else { let e = TXT.events[0]; for (const x of TXT.events) if (C >= x[0]) e = x; s = e[1]; }
  if (s !== lastStatus) { STATUS.textContent = s; lastStatus = s; }
}

// ---------- the scan line, as prism-cell runs it: one pass every five seconds ----------
function scanU(tm) {
  const p = (((tm - 0.6) % 5) + 5) % 5;
  return p < 3.4 ? -0.06 + 1.4 * p / 3.4 : 9;
}

// ---------- figures ----------
const FIGS = buildFigures(document);

// ---------- the three text plates: read, fold, ship, each with its own live value and bar ----------
const PLROOT = $('.plates');
const PL = [...document.querySelectorAll('.pl')].map((el) => ({ el, v: el.querySelector('.v'), u: el.querySelector('s u'), txt: '', w: '', on: false }));
const PLATE_OF = [0, 0, 0, 1, 2, 2];
function updatePlates(t, C) {
  const st = TL.stationAt(t);
  let act = st >= 0 ? PLATE_OF[st] : (C > 27 && C < 29.5 ? 2 : -1);
  const back = 1 - sm(jr(C, 30.5, 32.8));          // everything winds back to zero before the loop closes
  const read = Math.round(214 * sm(jr(C, 7, 12.35)) * back);
  const fold = Math.round(85 * sm(jr(C, 15.5, 18.3)) * back);
  const pack = Math.round(7 * sm(jr(C, 21.2, 23.6)) * back);
  const vals = [`${read} aa`, `${fold}%`, C >= 28.2 && back > 0.5 ? 'out' : `${pack}/7`];
  const bars = [jr(C, 1.5, 14) * back, jr(C, 14, 20.5) * back, jr(C, 20.5, 29) * back];
  PL.forEach((P, i) => {
    if (P.txt !== vals[i]) { P.v.textContent = vals[i]; P.txt = vals[i]; }
    const w = (bars[i] * 100).toFixed(1) + '%';
    if (P.w !== w) { P.u.style.width = w; P.w = w; }
    const on = act === i;
    if (P.on !== on) { P.el.classList.toggle('on', on); P.on = on; }
  });
  const touring = act >= 0;
  if (PLROOT._t !== touring) { PLROOT.classList.toggle('touring', touring); PLROOT._t = touring; }
}

// ---------- one frame ----------
const camV = { t: new THREE.Vector3(), d: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3() };
const paintP = new THREE.Vector3();
function frame(t) {
  renderer.info.reset();
  U.uTime.value = t;
  const front = TL.paintFront(t);
  U.uPaint.value = front;
  const base = applyAssembly(t);
  const C = TL.storyAt(t);
  const tc = t * 33 / 25;
  // the tape advances with the ribosome work, and is wound back while the instrument is apart
  const nt = t < 0.85 ? 42 * (1 - sm(jr(t, 0.5, 0.85))) : 42 * sm(jr(C, 1.5, 31.5));
  const rate = sm(jr(t, 2.3, 2.8)) * (1 - sm(jr(t, 22.3, 22.8))) * (1 + 1.5 * sm(jr(t, 17.3, 17.9)) * (1 - sm(jr(t, 22.3, 22.8))));
  const temp = t < 0.85 ? 37 - 13 * sm(jr(t, 0.5, 0.85)) : t < 2.5 ? 24 + 13 * sm(jr(t, 0.9, 2.45)) : 37 + 0.12 * Math.sin(t / 25 * Math.PI * 2 * 3) * sm(jr(t, 2.5, 3.5)) * (1 - sm(jr(t, 22, 23)));
  updateLive(t, nt, rate, temp);
  updateStrand(nt);
  blob.material.opacity = 0.28 * base.fade * Math.max(0, 1 - base.e);
  blob.visible = blob.material.opacity > 0.003;
  ground.visible = base.fade > 0.002;
  // camera
  const z = qs.has('cam') ? qs.get('cam').split(',').map(Number) : camAt(t);
  camV.t.set(z[0], z[1], z[2]);
  const az = z[3] * DEG, el = z[4] * DEG;
  camV.d.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  camera.position.copy(camV.t).addScaledVector(camV.d, z[5]);
  camera.lookAt(camV.t);
  camera.updateMatrix();
  camV.r.setFromMatrixColumn(camera.matrix, 0); camV.u.setFromMatrixColumn(camera.matrix, 1);
  camera.position.addScaledVector(camV.r, -(z[6] || 0)).addScaledVector(camV.u, -(z[7] || 0));
  camera.near = Math.max(0.3, z[5] - 6); camera.far = z[5] + 14;
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  // the cell
  const story = updateCell(C, tc, camera, CELL, (a) => TL.asm(a, t), PH / (2 * Math.tan(9 * DEG)));
  const cellOn = CELL.asm.some((a) => a.fade.value > 0.002);
  // where the paint front crosses the cell, in screen height
  let paintV = -1, paintOn = 0;
  if (front > 50) { paintV = 2; paintOn = 1; }
  else if (front > -50) { paintP.set(S.x, front, S.z).project(camera); paintV = paintP.y * 0.5 + 0.5; paintOn = 1; }
  const win = sm(clamp((11 - z[5]) / 6));
  updateCallouts(t, win);
  updateStatus(t, C, temp);
  const sU = scanU(Math.max(0, t - 0.5));
  updateFigures(FIGS, t, C, TL.stationAt(t), sU);
  updatePlates(t, C);
  pipe.render(scene, CELL.scene, camera, {
    exposure: num('exp', 0.86), ao: base.fade * (1 - Math.min(1, base.e * 3)) * num('aos', 0.9),
    aoRadius: Math.min(0.32, Math.max(0.05, z[5] * 0.012)), window: win, cellOn,
    cellBloom: 0.4 * (1 + 0.45 * Math.min(1, story.flash || 0)), scan: sU < 8 ? sU : -9, time: tc,
    flash: story.flash || 0, flashC: story.flashC, paintV, paintOn
  });
}

// ---------- the clock: a 25 s loop, pause on click or space ----------
const FIXED = qs.has('t') ? num('t', 8) : null;
let t0 = performance.now(), paused = false, pausedAt = 0, raf = 0, last = performance.now();
const hint = $('.hint');
const fpsEl = $('.fps');
let showFps = qs.has('fps');
if (showFps) fpsEl.classList.add('on');
const ft = new Float32Array(120); let fi = 0, fn = 0, slow = 0, guard = performance.now() + 2500, lastTier = 0, lastFps = 0;
function watch(now, dt) {
  if (dt > 250 || now < guard) return;
  ft[fi] = dt; fi = (fi + 1) % ft.length; fn = Math.min(fn + 1, ft.length);
  slow = slow * 0.985 + (dt > 21 ? 1 : 0) * 0.015;
  if (!qs.has('lock') && slow > 0.34 && tier < TIERS.length - 1 && now - lastTier > 2200) { tier++; lastTier = now; slow = 0; resize(); }
  if (showFps && now - lastFps > 400) {
    lastFps = now; let s = 0, w = 0; for (let i = 0; i < fn; i++) { s += ft[i]; w = Math.max(w, ft[i]); }
    const a = s / Math.max(1, fn);
    fpsEl.textContent = `${(1000 / a).toFixed(0)} fps · ${a.toFixed(1)} ms avg · ${w.toFixed(1)} ms worst · ${PW}×${PH} · tier ${tier} · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris`;
  }
}
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = now - last; last = now;
  frame(((((now - t0) / 1000) % TL.LOOP) + TL.LOOP) % TL.LOOP);
  watch(now, dt);
}
function pause(p) {
  if (FIXED !== null || p === paused) return;
  paused = p;
  if (p) { pausedAt = performance.now(); cancelAnimationFrame(raf); hint.classList.add('show'); }
  else { t0 += performance.now() - pausedAt; last = performance.now(); guard = last + 600; raf = requestAnimationFrame(loop); hint.classList.remove('show'); }
}
addEventListener('resize', () => { resize(); if (FIXED !== null || paused) frame(FIXED ?? ((pausedAt - t0) / 1000) % TL.LOOP); });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space') { e.preventDefault(); pause(!paused); }
  if (e.key === 'f' || e.key === 'F') { showFps = !showFps; fpsEl.classList.toggle('on', showFps); }
});
document.addEventListener('click', () => pause(!paused));
window.__seek = (t) => { frame(t); return { t, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, px: [PW, PH] }; };
document.body.classList.add('live');
if (FIXED !== null) frame(FIXED); else { t0 = performance.now(); raf = requestAnimationFrame(loop); }
window.__ready = true;

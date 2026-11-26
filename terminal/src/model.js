// the instrument: a flanged glass sphere on a three-strut cradle, an mRNA tape deck on the headplate,
// a four-channel feed pump and bottle rack on the right, a chiller and vent on the left, a copper coil
// under the glass and an outlet valve that drains the finished chain into a vial
import * as THREE from 'three';
import { Part, lathe, latheAlong, cyl, cylAlong, rbox, torus, sphere, tube, route, polyTube, boltGeo, screwGeo, circleMats, matAt, V3 } from './geo.js';

export const S = new THREE.Vector3(0, 2.2, 0);      // centre of the glass
export const R = 1.0;                                // glass radius
export const PLINTH_TOP = 0.44;
export const FEED_DIR = new THREE.Vector3(0.82, 0.36, 0.44).normalize();
export const VENT_DIR = new THREE.Vector3(-0.84, 0.38, -0.36).normalize();
export const REEL = { R: [0.36, 3.93, 0.0], L: [-0.36, 3.93, 0.0], r: 0.27, hub: 0.065 };
export const ROLL = { R: [0.14, 3.7, 0.0], L: [-0.14, 3.7, 0.0], r: 0.03 };
export const PORT_X = 0.075;
export const PUMP = { c: [1.62, 0.7, 0.9], r: 0.17 };
export const VIAL = { c: [-1.32, PLINTH_TOP, 0.86], r: 0.11, h: 0.38 };
export const COIL = { y0: -0.975, y1: -0.74, turns: 4, a0: THREE.MathUtils.degToRad(225) };
export const BAND = { y0: -0.67, y1: -0.53 };

const deg = THREE.MathUtils.degToRad;
const dirAz = (a) => [Math.cos(a), 0, Math.sin(a)];

// chamfered ring round +y: inner r0, outer r1, from y0 to y1
function ringLathe(r0, r1, y0, y1, c = 0.006) {
  return lathe([[r0, y0 + c], [r0 + c, y0], [r1 - c, y0], [r1, y0 + c], [r1, y1 - c], [r1 - c, y1], [r0 + c, y1], [r0, y1 - c], [r0, y0 + c]], 96);
}
// a knurled knob: many fine ridges round a short cylinder
function knurl(r, h, n = 36) {
  const g = new THREE.CylinderGeometry(r, r, h, n * 2, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    const a = Math.atan2(z, x), rr = Math.hypot(x, z);
    if (rr > r * 0.5 && Math.abs(Math.abs(y) - h / 2) > 1e-6) {
      const k = 1 + 0.045 * Math.cos(a * n);
      p.setX(i, x * k); p.setZ(i, z * k);
    }
  }
  g.computeVertexNormals();
  g.translate(0, h / 2, 0);
  const cap = new THREE.CylinderGeometry(r * 0.86, r * 0.98, h * 0.18, 40, 1); cap.translate(0, h + h * 0.09, 0);
  return [g, cap];
}
// a box bar between two points, w across (in the `side` direction), d deep
function bar(a, b, w, d, side = [0, 1, 0]) {
  const A = V3(...a), B = V3(...b), L = A.distanceTo(B);
  const g = new THREE.BoxGeometry(w, L, d); g.translate(0, L / 2, 0);
  const y = B.clone().sub(A).normalize();
  let x = V3(...side).cross(y); if (x.lengthSq() < 1e-6) x = V3(1, 0, 0).cross(y); x.normalize();
  const z = x.clone().cross(y).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(A);
  g.applyMatrix4(m);
  return g;
}
// the inner and outer skin of the glass as one closed turned profile (thickness t)
function glassShell(outer, t) {
  const inner = outer.map(([r, y]) => [Math.max(0.0005, r - t), y]).reverse();
  return lathe([...outer, ...inner, outer[0]], 128);
}
function arc(a0, a1, n, f) { const o = []; for (let i = 0; i <= n; i++) o.push(f(a0 + (a1 - a0) * i / n)); return o; }

// a gauge dial: ticks on a white face, a green band
function dialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#f4f3ef'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill();
  x.strokeStyle = '#18181a';
  const a0 = deg(135), a1 = deg(405);
  x.lineWidth = 10; x.strokeStyle = '#5fd07a'; x.beginPath(); x.arc(128, 128, 96, a0 + (a1 - a0) * 0.42, a0 + (a1 - a0) * 0.62); x.stroke();
  x.strokeStyle = '#e5484d'; x.beginPath(); x.arc(128, 128, 96, a0 + (a1 - a0) * 0.86, a1); x.stroke();
  for (let i = 0; i <= 40; i++) {
    const a = a0 + (a1 - a0) * i / 40, L = i % 5 === 0 ? 20 : 10;
    x.strokeStyle = '#18181a'; x.lineWidth = i % 5 === 0 ? 3.2 : 1.6;
    x.beginPath(); x.moveTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); x.lineTo(128 + Math.cos(a) * (108 - L), 128 + Math.sin(a) * (108 - L)); x.stroke();
  }
  x.fillStyle = '#18181a'; x.beginPath(); x.arc(128, 128, 7, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// the chiller display: red digits on dark glass, redrawn when the number changes
export function screenTexture(unit = '°C', init = '37.0') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.userData.draw = (v) => {
    const x = c.getContext('2d');
    x.fillStyle = '#120b0d'; x.fillRect(0, 0, 256, 96);
    x.fillStyle = 'rgba(166,255,46,.07)'; for (let i = 0; i < 96; i += 4) x.fillRect(0, i, 256, 1);
    x.fillStyle = '#ff4552'; x.font = '500 56px "JetBrains Mono", monospace'; x.textBaseline = 'middle'; x.textAlign = 'right';
    x.fillText(v, 196, 52);
    x.font = '500 19px "JetBrains Mono", monospace'; x.fillStyle = '#d0303f'; x.textAlign = 'left'; x.fillText(unit, 204, 30);
    t.needsUpdate = true;
  };
  t.userData.draw(init);
  return t;
}

export function buildInstrument(mats) {
  const parts = [];
  const P = (name, at, from) => { const p = new Part(name, mats, { at, from }); parts.push(p); return p; };
  const live = {};

  // ---------- base: plinth on four levelling feet, label plate, control strip, top groove ----------
  {
    const p = P('base', 0.05, [0, -0.55, 0.1]);
    const W = 4.4, D = 2.6, H = 0.34, y0 = 0.1;
    p.add(rbox(W, H, D, 0.11, [0, y0, 0], 4), 'paint');
    // a darker skirt band low on the plinth
    p.add(rbox(W + 0.012, 0.045, D + 0.012, 0.1, [0, y0 + 0.02, 0], 3), 'paintDk');
    // groove round the top, inset from the edge
    const gi = 0.13, gy = y0 + H - 0.001;
    for (const [w, d, x, z] of [[W - 2 * gi, 0.012, 0, D / 2 - gi], [W - 2 * gi, 0.012, 0, -D / 2 + gi], [0.012, D - 2 * gi, W / 2 - gi, 0], [0.012, D - 2 * gi, -W / 2 + gi, 0]])
      p.add(rbox(w, 0.006, d, 0.003, [x, gy, z]), 'paintDk');
    // feet: a turned foot, a hex nut, a rubber pad
    for (const [x, z] of [[W / 2 - 0.26, D / 2 - 0.24], [-W / 2 + 0.26, D / 2 - 0.24], [W / 2 - 0.26, -D / 2 + 0.24], [-W / 2 + 0.26, -D / 2 + 0.24]]) {
      p.add(lathe([[0.001, 0], [0.12, 0], [0.125, 0.006], [0.125, 0.03], [0.1, 0.035], [0.001, 0.035]], 40).translate(x, 0, z), 'rubber');
      p.add(lathe([[0.001, 0.035], [0.085, 0.035], [0.09, 0.04], [0.07, 0.07], [0.05, 0.075], [0.05, 0.1], [0.001, 0.1]], 40).translate(x, 0, z), 'steel');
      p.add(cyl(0.062, 0.022, 6, [x, 0.074, z]), 'steelDk');
    }
    // label plate on the front face with four screws and three engraved rules
    const lz = D / 2 + 0.002, lx = -0.15, ly = 0.17;
    p.add(rbox(1.0, 0.17, 0.014, 0.012, [lx, ly, lz]), 'label');
    const sg = screwGeo(0.011);
    p.inst(sg, 'steelDk', [[lx - 0.46, ly + 0.03], [lx + 0.46, ly + 0.03], [lx - 0.46, ly + 0.14], [lx + 0.46, ly + 0.14]].map(([x, y]) => matAt([x, y, lz + 0.014], [0, 0, 1])));
    for (const [w, y] of [[0.62, ly + 0.12], [0.44, ly + 0.085], [0.7, ly + 0.05]]) p.add(rbox(w, 0.007, 0.004, 0.002, [lx - 0.38 + w / 2, y, lz + 0.014]), 'paintDk');
    // control strip: two knurled knobs on bezels, a toggle and an LED
    for (const x of [0.95, 1.28]) {
      p.add(cylAlong(0.075, [x, 0.27, lz], [x, 0.27, lz + 0.012], 40), 'steelDk');
      const [k, cap] = knurl(0.055, 0.06, 30);
      const m = matAt([x, 0.27, lz + 0.012], [0, 0, 1]);
      p.add(k, 'chrome', m); p.add(cap, 'paintDk', m);
      p.add(rbox(0.01, 0.012, 0.004, 0.002, [x, 0.27 + 0.03, lz + 0.084]), 'orange');
    }
    p.add(cylAlong(0.04, [1.58, 0.27, lz], [1.58, 0.27, lz + 0.01], 24), 'steel');
    p.add(cylAlong(0.012, [1.58, 0.27, lz + 0.01], [1.6, 0.31, lz + 0.07], 12), 'chrome');
    p.add(cylAlong(0.028, [1.8, 0.27, lz], [1.8, 0.27, lz + 0.008], 24), 'steelDk');
    live.led = p.live(sphere(0.021, [1.8, 0.27, lz + 0.008], 20, 10), 'led');
    // recessed hand grips on the two ends
    for (const s of [-1, 1]) p.add(rbox(0.01, 0.07, 0.7, 0.02, [s * (W / 2 + 0.001), 0.21, 0]), 'paintDk');
  }

  // ---------- cradle: base ring, three struts with gussets, a band that hugs the lower glass ----------
  const struts = [deg(270), deg(150), deg(30)];
  {
    const p = P('cradle', 0.3, [0, -0.45, 0.35]);
    p.add(ringLathe(0.8, 1.04, PLINTH_TOP, PLINTH_TOP + 0.1, 0.012), 'paint');
    p.add(ringLathe(0.84, 1.0, PLINTH_TOP + 0.1, PLINTH_TOP + 0.112, 0.004), 'steel');
    p.inst(boltGeo(0.022), 'steel', circleMats([0, PLINTH_TOP + 0.112, 0], [0, 1, 0], 0.92, 12, deg(15)));
    const yb = S.y + (BAND.y0 + BAND.y1) / 2, rb = Math.sqrt(1 - ((BAND.y0 + BAND.y1) / 2) ** 2) + 0.1;
    for (const a of struts) {
      const d = dirAz(a), B = [d[0] * 0.92, PLINTH_TOP + 0.11, d[2] * 0.92], T = [d[0] * rb, yb - 0.08, d[2] * rb];
      const tang = [-d[2], 0, d[0]];
      p.add(bar(B, T, 0.11, 0.07, tang), 'paint');
      const o = 0.04;
      p.add(bar([B[0] + d[0] * o, B[1] + 0.06, B[2] + d[2] * o], [T[0] + d[0] * o, T[1] - 0.05, T[2] + d[2] * o], 0.05, 0.012, tang), 'steelDk');
      p.add(rbox(0.2, 0.03, 0.16, 0.01, [d[0] * 0.92, PLINTH_TOP + 0.112, d[2] * 0.92]), 'paint');
      p.inst(boltGeo(0.016), 'steel', [-1, 1].map((s) => matAt([d[0] * 0.92 + tang[0] * 0.07 * s, PLINTH_TOP + 0.142, d[2] * 0.92 + tang[2] * 0.07 * s])));
      // a bracket at the top of each strut carries the band
      p.add(bar([d[0] * (rb - 0.02), yb - 0.1, d[2] * (rb - 0.02)], [d[0] * (rb - 0.02), yb + 0.02, d[2] * (rb - 0.02)], 0.17, 0.1, tang), 'paint');
      p.inst(boltGeo(0.016), 'chrome', [-1, 1].map((s) => matAt([d[0] * (rb + 0.03) + tang[0] * 0.05 * s, yb - 0.04, d[2] * (rb + 0.03) + tang[2] * 0.05 * s], d)));
    }
    // the band: a turned steel collar shaped to the glass, a rubber liner inside it, a bolt circle on top
    const prof = [], lin = [];
    for (let i = 0; i <= 12; i++) {
      const dy = BAND.y0 + (BAND.y1 - BAND.y0) * i / 12, rr = Math.sqrt(1 - dy * dy);
      prof.push([rr + 0.012, S.y + dy]); lin.push([rr + 0.002, S.y + dy]);
    }
    const out = prof.map(([r, y]) => [r + 0.05, y]).reverse();
    p.add(lathe([...prof, ...out, prof[0]], 96), 'steel');
    p.add(lathe([...lin, ...prof.slice().reverse(), lin[0]], 96), 'rubber');
    const ytop = S.y + BAND.y1, rtop = Math.sqrt(1 - BAND.y1 * BAND.y1) + 0.037;
    p.inst(boltGeo(0.016), 'chrome', circleMats([0, ytop, 0], [0, 1, 0], rtop, 18, deg(10)));
  }
  // ---------- glass: one blown sphere with a bottom neck and a top neck ----------
  const a0 = Math.asin(0.13), aN = Math.asin(0.26);
  {
    const p = P('glass', 0.7, [0, 0.6, 0.55]);
    const outer = [[0.15, -1.225], [0.155, -1.215], [0.155, -1.19], [0.13, -1.18], [0.13, -1.0],
      ...arc(a0 + 0.02, Math.PI - aN - 0.02, 120, (a) => [Math.sin(a) * R, -Math.cos(a) * R]),
      [0.26, 1.0], [0.26, 1.165], [0.29, 1.17], [0.295, 1.18], [0.295, 1.2], [0.285, 1.205]];
    const g = glassShell(outer, 0.016); g.translate(S.x, S.y, S.z);
    live.glass = g; p.glass = true;
  }
  // ---------- copper coil: four turns on the lower bowl, two leads with brass unions ----------
  {
    const p = P('coil', 0.8, [0.35, -0.35, 0.6]);
    const pts = [], n = 260;
    for (let i = 0; i <= n; i++) {
      const u = i / n, dy = COIL.y0 + (COIL.y1 - COIL.y0) * u, a = COIL.a0 + u * COIL.turns * Math.PI * 2;
      const rr = Math.sqrt(1 - dy * dy) + 0.034;
      pts.push(V3(Math.cos(a) * rr, S.y + dy, Math.sin(a) * rr));
    }
    const g = tube(pts, 0.022, 520, 14); p.add(g, 'copper');
    live.coilCurve = g.userData.curve;
    // leads run straight out from the coil ends
    const d = dirAz(COIL.a0);
    for (const dy of [COIL.y0, COIL.y1]) {
      const rr = Math.sqrt(1 - dy * dy) + 0.034, y = S.y + dy;
      const A = [d[0] * rr, y, d[2] * rr], B = [d[0] * 1.2, y, d[2] * 1.2];
      p.add(cylAlong(0.022, A, B, 14), 'copper');
      p.add(latheAlong([[0.001, 0], [0.034, 0], [0.034, 0.03], [0.03, 0.034], [0.03, 0.05], [0.036, 0.055], [0.036, 0.075], [0.001, 0.075]], B, [d[0] * 1.4, y, d[2] * 1.4], 6), 'brass');
      // a clip ties each lead to the coil turn below
      p.add(torus(0.03, 0.006, [0, 0, 0], 'x', 24, 8).applyMatrix4(matAt([d[0] * (rr + 0.08), y, d[2] * (rr + 0.08)], [d[0], 0, d[2]])), 'steel');
    }
  }
  // ---------- head: neck collar with thumb screws, headplate with bolt circle, ports and two probes ----------
  const HY = S.y + 1.205;
  {
    const p = P('head', 1.45, [0, 0.95, 0.2]);
    p.add(ringLathe(0.265, 0.335, S.y + 1.05, S.y + 1.16, 0.01), 'steel');
    for (const s of [-1, 1]) {
      const [k] = knurl(0.03, 0.05, 18);
      p.add(cylAlong(0.012, [s * 0.335, S.y + 1.105, 0], [s * 0.38, S.y + 1.105, 0], 12), 'chrome');
      p.add(k, 'steelDk', matAt([s * 0.38, S.y + 1.105, 0], [s, 0, 0]));
    }
    p.add(lathe([[0.001, HY], [0.43, HY], [0.445, HY + 0.012], [0.445, HY + 0.058], [0.43, HY + 0.07], [0.001, HY + 0.07]], 96), 'steel');
    p.add(ringLathe(0.3, 0.41, HY + 0.07, HY + 0.076, 0.002), 'steelDk');
    p.inst(boltGeo(0.02), 'chrome', circleMats([0, HY + 0.076, 0], [0, 1, 0], 0.385, 10, 0));
    // a sampling valve, front right: body, stem and an orange septum knob
    p.add(lathe([[0.001, 0], [0.036, 0], [0.036, 0.04], [0.026, 0.05], [0.026, 0.1], [0.001, 0.1]], 6).translate(0.22, HY + 0.07, 0.24), 'steel');
    p.add(cylAlong(0.015, [0.22, HY + 0.14, 0.24], [0.3, HY + 0.14, 0.3], 12), 'chrome');
    p.add(lathe([[0.001, 0], [0.03, 0], [0.032, 0.01], [0.032, 0.04], [0.026, 0.05], [0.001, 0.05]], 24).translate(0.22, HY + 0.17, 0.24), 'orange');
    // the two mRNA glands
    for (const s of [-1, 1]) {
      p.add(lathe([[0.001, 0], [0.04, 0], [0.04, 0.03], [0.032, 0.036], [0.032, 0.075], [0.024, 0.08], [0.001, 0.08]], 6).translate(s * PORT_X, HY + 0.07, 0), 'steelDk');
    }
    // probes: temperature (front left) and Mg2+ (back right)
    for (const [x, z, len, cap] of [[-0.2, 0.1, 0.2, 'orange'], [0.2, 0.1, 0.17, 'paintDk']]) {
      p.add(lathe([[0.001, 0], [0.042, 0], [0.042, 0.04], [0.034, 0.046], [0.034, 0.07], [0.001, 0.07]], 6).translate(x, HY + 0.07, z), 'steel');
      p.add(cyl(0.028, 0.15, 24, [x, HY + 0.14, z]), cap);
      p.add(cyl(0.02, 0.03, 20, [x, HY + 0.29, z]), 'steelDk');
      p.add(cyl(0.012, len, 16, [x, HY - len, z]), 'steel');
      p.add(sphere(0.016, [x, HY - len, z], 16, 10), 'chrome');
    }
    // the GTP line enters at the back through an elbow
    p.add(lathe([[0.001, 0], [0.04, 0], [0.04, 0.05], [0.001, 0.05]], 6).translate(0, HY + 0.07, -0.3), 'steel');
    p.add(sphere(0.03, [0, HY + 0.15, -0.3]), 'steel');
    p.add(cylAlong(0.022, [0, HY + 0.12, -0.3], [0, HY + 0.15, -0.3], 16), 'steel');
    p.add(cylAlong(0.022, [0, HY + 0.15, -0.3], [0, HY + 0.15, -0.42], 16), 'steel');
  }
  // ---------- tape deck: back plate on two posts, capstan motor, guide rollers ----------
  {
    const p = P('deck', 2.1, [0, 1.05, -0.35]);
    const pz = -0.13;
    for (const s of [-1, 1]) {
      p.add(cyl(0.03, 0.17, 24, [s * 0.3, HY + 0.07, pz]), 'chrome');
      p.add(cyl(0.045, 0.02, 24, [s * 0.3, HY + 0.07, pz]), 'steelDk');
      p.add(rbox(0.1, 0.02, 0.06, 0.008, [s * 0.3, HY + 0.225, pz - 0.01]), 'steelDk');
    }
    p.add(rbox(1.42, 0.66, 0.04, 0.04, [0, HY + 0.24, pz - 0.02]), 'paint');
    p.add(rbox(1.44, 0.03, 0.05, 0.012, [0, HY + 0.23, pz - 0.02]), 'paintDk');
    p.inst(screwGeo(0.012), 'steelDk', [[-0.66, 0.29], [0.66, 0.29], [-0.66, 0.84], [0.66, 0.84]].map(([x, y]) => matAt([x, HY + y, pz], [0, 0, 1])));
    // spindles for the reels
    for (const s of [-1, 1]) p.add(cylAlong(0.02, [s * 0.36, 3.93, pz], [s * 0.36, 3.93, 0.085], 16), 'chrome');
    // capstan motor behind, finned
    const mz0 = pz - 0.04;
    p.add(cylAlong(0.11, [0, 3.93, mz0], [0, 3.93, mz0 - 0.3], 40), 'paintDk');
    for (let i = 0; i < 7; i++) p.add(cylAlong(0.125, [0, 3.93, mz0 - 0.04 - i * 0.035], [0, 3.93, mz0 - 0.052 - i * 0.035], 40), 'steel');
    p.add(cylAlong(0.07, [0, 3.93, mz0 - 0.3], [0, 3.93, mz0 - 0.34], 32), 'steel');
    // guide rollers on short arms
    for (const s of [-1, 1]) {
      const c = s > 0 ? ROLL.R : ROLL.L;
      p.add(cylAlong(0.008, [c[0], c[1], pz], [c[0], c[1], 0.05], 10), 'chrome');
      const rg = p.pivot(c);
      const m = new THREE.Mesh(cylAlong(ROLL.r, [0, 0, -0.035], [0, 0, 0.035], 28), mats.get(p, 'white'));
      m.castShadow = true; m.receiveShadow = true; rg.add(m); p.meshes.push(m);
      for (const zz of [-0.038, 0.038]) { const f = new THREE.Mesh(cylAlong(ROLL.r + 0.012, [0, 0, zz - 0.003], [0, 0, zz + 0.003], 28), mats.get(p, 'steel')); rg.add(f); p.meshes.push(f); }
      live['roll' + (s > 0 ? 'R' : 'L')] = rg;
    }
    // a small window in the plate shows the motor tach disc
    p.add(rbox(0.19, 0.075, 0.006, 0.01, [0, HY + 0.3, pz]), 'paintDk');
    live.deckScreen = p.live(new THREE.PlaneGeometry(0.16, 0.055).translate(0, HY + 0.3375, pz + 0.0075), 'screen');
  }
  // ---------- cables: the capstan motor's lead runs down the back strut, the probes plug into the deck ----------
  {
    const p = P('cables', 2.2, [0.1, 0.9, -0.5]);
    const back = [0.1, 0, 0];
    const pts = route([[0.06, 3.93, -0.52], [0.06, 3.93, -0.6], [0.09, 3.45, -0.72], [0.09, 2.75, -1.12], [0.09, 2.2, -1.3], [0.09, 1.2, -1.15], [0.09, 0.62, -1.05], [0.09, PLINTH_TOP + 0.002, -1.05]], 0.16);
    p.add(polyTube(pts, 0.017, 12), 'rubber');
    p.add(cylAlong(0.026, [0.06, 3.93, -0.505], [0.06, 3.93, -0.56], 16), 'steelDk');
    p.add(lathe([[0.001, 0], [0.04, 0], [0.04, 0.03], [0.028, 0.04], [0.028, 0.06], [0.001, 0.06]], 20).translate(0.09, PLINTH_TOP, -1.05), 'steelDk');
    // clips hold it to the back strut
    for (const y of [1.35, 1.9]) {
      const t = (y - PLINTH_TOP - 0.11) / (2.1 - PLINTH_TOP - 0.11), r = 0.92 + (1.135 - 0.92) * t;
      p.add(rbox(0.16, 0.035, 0.07, 0.012, [0.04, y - 0.017, -(r + 0.05)]), 'steelDk');
    }
    for (const s2 of [-1, 1]) {
      const cap = [s2 * 0.2, HY + 0.32, 0.1], plug = [s2 * 0.52, HY + 0.27, -0.13];
      const q = route([cap, [s2 * 0.2, HY + 0.42, 0.1], [s2 * 0.42, HY + 0.4, -0.02], [s2 * 0.52, HY + 0.3, -0.1], plug], 0.06);
      p.add(polyTube(q, 0.009, 10), s2 < 0 ? 'orange' : 'rubber');
      p.add(cylAlong(0.018, [plug[0], plug[1], plug[2] - 0.01], [plug[0], plug[1], plug[2] + 0.03], 6), 'steelDk');
    }
  }
  // ---------- reels: two spoked reels, the wound tape on each (live) ----------
  {
    const p = P('reels', 2.3, [0, 1.15, 0.45]);
    const mk = (c) => {
      const g = p.pivot(c);
      const flange = (z) => {
        const gs = [];
        gs.push(ringLathe(REEL.r - 0.022, REEL.r, -0.004, 0.004, 0.002).rotateX(Math.PI / 2).translate(0, 0, z));
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2;
          gs.push(bar([Math.cos(a) * 0.05, Math.sin(a) * 0.05, z], [Math.cos(a) * (REEL.r - 0.012), Math.sin(a) * (REEL.r - 0.012), z], 0.05, 0.008, [0, 0, 1]));
        }
        return gs;
      };
      for (const z of [-0.05, 0.05]) for (const gg of flange(z)) { const m = new THREE.Mesh(gg, mats.get(p, 'steel')); m.castShadow = true; m.receiveShadow = true; g.add(m); p.meshes.push(m); }
      const hub = new THREE.Mesh(cylAlong(REEL.hub, [0, 0, -0.05], [0, 0, 0.05], 32), mats.get(p, 'paintDk')); g.add(hub); p.meshes.push(hub);
      const nut = new THREE.Mesh(cylAlong(0.032, [0, 0, 0.054], [0, 0, 0.085], 6), mats.get(p, 'chrome')); g.add(nut); p.meshes.push(nut);
      const tape = new THREE.Group(); g.add(tape);
      const side = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.088, 64, 1, true).rotateX(Math.PI / 2), mats.get(p, 'tape')); tape.add(side); p.meshes.push(side);
      for (const z of [-0.044, 0.044]) {
        const f = new THREE.Mesh(new THREE.CircleGeometry(1, 64).translate(0, 0, z), mats.get(p, 'tapeFace'));
        if (z < 0) f.rotation.y = Math.PI;
        tape.add(f); p.meshes.push(f);
      }
      side.castShadow = true;
      return { g, tape };
    };
    live.reelR = mk(REEL.R); live.reelL = mk(REEL.L);
  }
  // ---------- gauge: on a stem from the headplate, dial and needle ----------
  {
    const p = P('gauge', 2.45, [0.6, 0.65, 0.25]);
    const base = [-0.22, HY + 0.07, 0.24];
    p.add(lathe([[0.001, 0], [0.035, 0], [0.035, 0.035], [0.022, 0.04], [0.022, 0.13], [0.001, 0.13]], 6).translate(...base), 'brass');
    const gc = [-0.22, HY + 0.37, 0.25];
    const g = p.pivot(gc);
    g.rotation.y = deg(24); g.rotation.x = deg(-10);
    const add = (geo, kind) => { const m = new THREE.Mesh(geo, mats.get(p, kind)); m.castShadow = true; m.receiveShadow = true; g.add(m); p.meshes.push(m); return m; };
    add(cylAlong(0.13, [0, 0, -0.05], [0, 0, 0.02], 48), 'chrome');
    add(torus(0.128, 0.012, [0, 0, 0.022], 'z', 64, 10), 'chrome');
    add(cylAlong(0.022, [0, -0.13, -0.015], [0, -0.17, -0.015], 16), 'brass');
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.118, 48), new THREE.MeshStandardMaterial({ map: dialTexture(), roughness: 0.5 }));
    face.material.onBeforeCompile = (sh) => { sh.uniforms.uFade = p.fade; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(uFade < 0.5) discard;'); };
    face.position.z = 0.021; g.add(face); p.meshes.push(face);
    const nd = new THREE.Group(); nd.position.z = 0.026; g.add(nd);
    const needle = new THREE.Mesh(bar([0, -0.02, 0], [0, 0.1, 0], 0.008, 0.003, [0, 0, 1]), mats.get(p, 'red')); nd.add(needle); p.meshes.push(needle);
    const hubN = new THREE.Mesh(cylAlong(0.012, [0, 0, 0], [0, 0, 0.008], 16), mats.get(p, 'paintDk')); nd.add(hubN); p.meshes.push(hubN);
    live.needle = nd;
  }
  // ---------- feed port (right, front): glass sidearm, clamp, four way manifold ----------
  const sideArm = (p, d, len) => {
    const a = S.clone().addScaledVector(d, 0.93), b = S.clone().addScaledVector(d, 1.0 + len);
    const L = a.distanceTo(b);
    const outer = [[0.07, 0], [0.07, L - 0.03], [0.085, L - 0.025], [0.085, L], [0.075, L + 0.004]];
    const inner = outer.map(([r, y]) => [r - 0.012, y]).reverse();
    const g = latheAlong([...outer, ...inner, outer[0]], a.toArray(), b.toArray(), 48);
    return { g, a, b };
  };
  {
    const p = P('portR', 2.6, [0.7, 0.3, 0.3]);
    const { g, b } = sideArm(p, FEED_DIR, 0.22);
    live.armR = g;
    const c1 = S.clone().addScaledVector(FEED_DIR, 1.16), c2 = S.clone().addScaledVector(FEED_DIR, 1.24);
    p.add(latheAlong([[0.095, 0], [0.1, 0.006], [0.1, 0.05], [0.095, 0.056]], c1.toArray(), c2.toArray(), 48), 'steel');
    p.add(cylAlong(0.016, c1.clone().add(V3(0, 0.1, 0)).toArray(), c1.clone().add(V3(0, 0.15, 0)).toArray(), 12), 'chrome');
    // manifold block on the end
    const m0 = S.clone().addScaledVector(FEED_DIR, 1.3), m1 = S.clone().addScaledVector(FEED_DIR, 1.42);
    p.add(latheAlong([[0.001, 0], [0.065, 0], [0.072, 0.008], [0.072, 0.11], [0.065, 0.12], [0.001, 0.12]], m0.toArray(), m1.toArray(), 8), 'steel');
    live.manifold = m1.clone();
    for (let i = 0; i < 4; i++) {
      const o = V3(0, -0.045 + i * 0.03, 0);
      p.add(cylAlong(0.011, m1.clone().add(o).toArray(), m1.clone().add(o).addScaledVector(FEED_DIR, 0.05).toArray(), 10), 'brass');
    }
  }
  // ---------- vent port (left, back): sidearm with a ribbed filter capsule ----------
  {
    const p = P('portL', 2.75, [-0.7, 0.3, -0.25]);
    const { g } = sideArm(p, VENT_DIR, 0.2);
    live.armL = g;
    const c1 = S.clone().addScaledVector(VENT_DIR, 1.14), c2 = S.clone().addScaledVector(VENT_DIR, 1.22);
    p.add(latheAlong([[0.095, 0], [0.1, 0.006], [0.1, 0.05], [0.095, 0.056]], c1.toArray(), c2.toArray(), 48), 'steel');
    const f0 = S.clone().addScaledVector(VENT_DIR, 1.26), f1 = S.clone().addScaledVector(VENT_DIR, 1.52);
    const prof = [[0.001, 0], [0.04, 0], [0.05, 0.02], [0.09, 0.03]];
    for (let i = 0; i < 6; i++) prof.push([0.092, 0.05 + i * 0.03], [0.084, 0.062 + i * 0.03]);
    prof.push([0.09, 0.23], [0.05, 0.25], [0.02, 0.26], [0.001, 0.26]);
    p.add(latheAlong(prof, f0.toArray(), f1.toArray(), 48), 'white');
    p.add(latheAlong([[0.001, 0], [0.02, 0], [0.02, 0.04], [0.001, 0.04]], f1.toArray(), S.clone().addScaledVector(VENT_DIR, 1.56).toArray(), 16), 'orange');
  }
  // ---------- bottle rack (right, back): tray, rail, four bottles with liquid and caps ----------
  const BOT = [1.2, 1.46, 1.72, 1.98].map((x) => [x, -0.72]);
  {
    const p = P('bottles', 2.9, [0.55, 0.45, -0.5]);
    p.add(rbox(1.08, 0.05, 0.42, 0.02, [1.59, PLINTH_TOP, -0.72]), 'paintDk');
    p.add(rbox(1.08, 0.22, 0.03, 0.012, [1.59, PLINTH_TOP + 0.05, -0.92]), 'paint');
    p.add(cylAlong(0.012, [1.05, PLINTH_TOP + 0.2, -0.55], [2.13, PLINTH_TOP + 0.2, -0.55], 12), 'chrome');
    for (const s of [-1, 1]) p.add(cyl(0.015, 0.16, 12, [1.59 + s * 0.53, PLINTH_TOP + 0.05, -0.55]), 'chrome');
    const kinds = ['liqLime', 'liqMint', 'liqSky', 'liqBlue'];
    const bodies = [];
    BOT.forEach(([x, z], i) => {
      const y = PLINTH_TOP + 0.05;
      const prof = [[0.001, 0], [0.09, 0], [0.1, 0.012], [0.1, 0.27], [0.092, 0.31], [0.05, 0.35], [0.045, 0.36], [0.045, 0.4]];
      const g = lathe(prof.map(([r, yy]) => [r, yy]), 48).translate(x, y, z); bodies.push(g);
      p.add(lathe([[0.001, 0.008], [0.088, 0.008], [0.088, 0.2], [0.001, 0.2]], 40).translate(x, y, z), kinds[i]);
      p.add(lathe([[0.001, 0.36], [0.05, 0.36], [0.052, 0.37], [0.052, 0.44], [0.046, 0.445], [0.001, 0.445]], 32).translate(x, y, z), i === 3 ? 'orange' : 'white');
      p.add(cyl(0.012, 0.03, 12, [x, y + 0.445, z]), 'steelDk');
    });
    live.bottleGlass = bodies;
  }
  // ---------- pump (right, front): housing, four channel head with a turning rotor ----------
  {
    const p = P('pump', 3.05, [0.7, 0.25, 0.6]);
    const [cx, cy, cz] = PUMP.c;
    p.add(rbox(0.74, 0.5, 0.56, 0.05, [cx, PLINTH_TOP, cz - 0.31]), 'paintLt');
    p.add(rbox(0.75, 0.04, 0.57, 0.02, [cx, PLINTH_TOP + 0.02, cz - 0.31]), 'paintDk');
    // vents on the side
    for (let i = 0; i < 6; i++) p.add(rbox(0.006, 0.02, 0.3, 0.008, [cx + 0.372, PLINTH_TOP + 0.12 + i * 0.045, cz - 0.31]), 'paintDk');
    // the head: a back plate, an occlusion bed, a clear cover ring
    p.add(cylAlong(0.22, [cx, cy, cz - 0.04], [cx, cy, cz - 0.005], 64), 'steel');
    p.add(cylAlong(0.205, [cx, cy, cz - 0.005], [cx, cy, cz + 0.11], 64), 'paintDk');
    p.add(torus(0.205, 0.01, [cx, cy, cz + 0.11], 'z', 64, 10), 'chrome');
    // the rotor turns: hub, three arms, three rollers, four tube loops round it
    const rot = p.pivot([cx, cy, cz + 0.115]);
    const add = (geo, kind, par = rot) => { const m = new THREE.Mesh(geo, mats.get(p, kind)); m.castShadow = true; m.receiveShadow = true; par.add(m); p.meshes.push(m); return m; };
    add(cylAlong(0.05, [0, 0, 0], [0, 0, 0.09], 32), 'chrome');
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2, c = [Math.cos(a) * 0.12, Math.sin(a) * 0.12];
      add(bar([0, 0, 0.02], [c[0], c[1], 0.02], 0.05, 0.02, [0, 0, 1]), 'steel');
      add(bar([0, 0, 0.075], [c[0], c[1], 0.075], 0.05, 0.02, [0, 0, 1]), 'steel');
      add(cylAlong(0.034, [c[0], c[1], 0.0], [c[0], c[1], 0.095], 24), 'chrome');
    }
    add(cylAlong(0.026, [0, 0, 0.09], [0, 0, 0.12], 6), 'orange');
    live.rotor = rot;
    // the tubes in the bed (static, behind the rollers)
    for (let i = 0; i < 4; i++) {
      const z = cz + 0.13 + i * 0.022 - 0.035;
      p.add(torus(0.158, 0.009, [cx, cy, z], 'z', 64, 10, Math.PI * 1.25).rotateZ(0), 'hose', matAt([0, 0, 0]).makeRotationZ(0));
    }
    // clamp lever
    p.add(cylAlong(0.016, [cx - 0.21, cy + 0.12, cz + 0.06], [cx - 0.21, cy + 0.12, cz + 0.16], 12), 'chrome');
    p.add(bar([cx - 0.21, cy + 0.12, cz + 0.16], [cx - 0.33, cy - 0.02, cz + 0.16], 0.03, 0.02, [0, 0, 1]), 'orange');
    // a small display on the housing
    p.add(rbox(0.22, 0.085, 0.006, 0.01, [cx + 0.17, PLINTH_TOP + 0.37, cz - 0.03]), 'paintDk');
    live.pumpScreen = p.live(new THREE.PlaneGeometry(0.19, 0.065).translate(cx + 0.17, PLINTH_TOP + 0.4125, cz - 0.03 + 0.0075), 'screen');
    live.pumpLed = p.live(sphere(0.012, [cx + 0.32, PLINTH_TOP + 0.415, cz - 0.03], 14, 8), 'led');
  }
  // ---------- feed lines: bottles -> pump -> manifold, bundled on a clip post ----------
  {
    const p = P('lines', 3.2, [0.45, 0.6, 0.3]);
    const [cx, cy, cz] = PUMP.c;
    // a post with two clips holds the bundle on its way up
    const post = [1.98, PLINTH_TOP, 0.42];
    p.add(cyl(0.05, 0.03, 24, post), 'steelDk');
    p.add(cyl(0.018, 2.06, 16, [post[0], PLINTH_TOP + 0.03, post[2]]), 'chrome');
    p.add(sphere(0.024, [post[0], PLINTH_TOP + 2.1, post[2]]), 'chrome');
    const m = live.manifold;
    const lines = [];
    for (let i = 0; i < 4; i++) {
      const [bx, bz] = BOT[i];
      const dz = (i - 1.5) * 0.026;
      const up = route([[bx, PLINTH_TOP + 0.52, bz], [bx, PLINTH_TOP + 0.66, bz], [cx - 0.1 + i * 0.07, PLINTH_TOP + 0.66, cz - 0.42], [cx - 0.1 + i * 0.07, PLINTH_TOP + 0.5, cz - 0.42]], 0.07);
      p.add(polyTube(up, 0.009), 'hose');
      const out = route([[cx + 0.2, cy + 0.06 + i * 0.022 - 0.035, cz + 0.12 + dz * 0.4], [cx + 0.34, cy + 0.06 + i * 0.022 - 0.035, cz + 0.12 + dz * 0.4], [post[0] - 0.035, 1.0, post[2] + dz], [post[0] - 0.035, 2.2, post[2] + dz], [m.x + FEED_DIR.x * 0.05, m.y - 0.045 + i * 0.03, m.z + FEED_DIR.z * 0.05]], 0.12);
      const g = polyTube(out, 0.009); p.add(g, 'hose'); lines.push(g.userData.curve);
    }
    for (const y of [1.25, 2.05]) p.add(rbox(0.07, 0.04, 0.13, 0.012, [post[0] - 0.02, y, post[2]]), 'orange');
    live.feedCurves = lines;
  }
  // ---------- chiller (left, back): housing, vents, display, knobs, hose barbs ----------
  {
    const p = P('chiller', 3.35, [-0.7, 0.2, -0.5]);
    const cx = -1.62, cz = -0.66, w = 0.82, d = 0.7, h = 0.66;
    p.add(rbox(w, h, d, 0.05, [cx, PLINTH_TOP, cz]), 'paintLt');
    p.add(rbox(w + 0.01, 0.04, d + 0.01, 0.02, [cx, PLINTH_TOP + 0.02, cz]), 'paintDk');
    const fz = cz + d / 2 + 0.001;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.add(rbox(0.07, 0.016, 0.006, 0.006, [cx - 0.3 + c * 0.085, PLINTH_TOP + 0.08 + r * 0.04, fz]), 'paintDk');
    live.chillScreen = p.live(new THREE.PlaneGeometry(0.3, 0.112).translate(cx - 0.12, PLINTH_TOP + 0.47, fz + 0.0085), 'screen');
    p.add(rbox(0.33, 0.14, 0.012, 0.014, [cx - 0.12, PLINTH_TOP + 0.4, fz]), 'paintDk');
    for (const x of [cx + 0.16, cx + 0.3]) {
      const [k, cap] = knurl(0.04, 0.045, 24);
      const m = matAt([x, PLINTH_TOP + 0.47, fz], [0, 0, 1]);
      p.add(k, 'chrome', m); p.add(cap, 'paintDk', m);
    }
    for (const x of [cx - 0.2, cx + 0.1]) {
      p.add(cyl(0.035, 0.03, 20, [x, PLINTH_TOP + h, cz - 0.05]), 'steel');
      p.add(lathe([[0.001, 0], [0.022, 0], [0.026, 0.02], [0.018, 0.026], [0.024, 0.045], [0.016, 0.06], [0.001, 0.06]], 20).translate(x, PLINTH_TOP + h + 0.03, cz - 0.05), 'brass');
    }
    p.inst(screwGeo(0.01), 'steelDk', [[cx - w / 2 + 0.05, PLINTH_TOP + h - 0.05], [cx + w / 2 - 0.05, PLINTH_TOP + h - 0.05]].map(([x, y]) => matAt([x, y, fz], [0, 0, 1])));
    live.chillCenter = [cx, PLINTH_TOP + h, cz];
  }
  // ---------- hoses: chiller barbs up to the two coil leads ----------
  {
    const p = P('hoses', 3.5, [-0.5, 0.5, -0.3]);
    const d = dirAz(COIL.a0);
    const ends = [COIL.y0, COIL.y1].map((dy) => [d[0] * 1.4, S.y + dy, d[2] * 1.4]);
    const cx = -1.62, cz = -0.66, top = PLINTH_TOP + 0.66 + 0.09;
    const barbs = [[cx - 0.2, top, cz - 0.05], [cx + 0.1, top, cz - 0.05]];
    for (let i = 0; i < 2; i++) {
      const e = ends[i], b = barbs[i];
      const pts = route([b, [b[0], b[1] + 0.16 + i * 0.12, b[2]], [e[0] + d[0] * 0.25, e[1], e[2] + d[2] * 0.25], e], 0.14);
      p.add(polyTube(pts, 0.028, 14), 'rubber');
      // a hose clamp at each end
      p.add(torus(0.032, 0.006, [0, 0, 0], 'y', 24, 8).applyMatrix4(matAt([b[0], b[1] + 0.02, b[2]])), 'steel');
    }
  }
  // ---------- outlet: neck clamp, valve with an orange handwheel, hose to the vial ----------
  {
    const p = P('outlet', 3.62, [0, -0.55, 0.65]);
    const yN = S.y - 1.225;
    p.add(ringLathe(0.155, 0.2, yN - 0.05, yN + 0.04, 0.006), 'steel');
    p.add(lathe([[0.001, yN - 0.05], [0.07, yN - 0.05], [0.075, yN - 0.06], [0.075, yN - 0.15], [0.09, yN - 0.155], [0.09, yN - 0.215], [0.06, yN - 0.22], [0.04, yN - 0.26], [0.04, yN - 0.3], [0.001, yN - 0.3]], 32), 'steel');
    const vy = yN - 0.185;
    p.add(cylAlong(0.02, [0.09, vy, 0], [0.19, vy, 0], 16), 'chrome');
    const hw = p.pivot([0.2, vy, 0]);
    const add = (geo, kind) => { const m = new THREE.Mesh(geo, mats.get(p, kind)); m.castShadow = true; m.receiveShadow = true; hw.add(m); p.meshes.push(m); };
    add(torus(0.085, 0.013, [0, 0, 0], 'x', 48, 12), 'orange');
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; add(cylAlong(0.008, [0, 0, 0], [0, Math.cos(a) * 0.08, Math.sin(a) * 0.08], 8), 'orange'); }
    add(cylAlong(0.022, [-0.01, 0, 0], [0.025, 0, 0], 6), 'chrome');
    live.wheel = hw;
    // hose to the vial
    const v = VIAL.c;
    const pts = route([[0, yN - 0.3, 0], [0, 0.62, 0.0], [-0.55, 0.62, 0.55], [v[0] + 0.02, 0.98, v[2]], [v[0] + 0.02, v[1] + VIAL.h + 0.1, v[2]]], 0.12);
    const g = polyTube(pts, 0.017, 12); p.add(g, 'hose');
    live.outCurve = g.userData.curve;
  }
  // ---------- vial: a stand ring, a glass vial (live fill), a cap ----------
  {
    const p = P('vial', 3.75, [-0.55, 0.35, 0.55]);
    const [x, y, z] = VIAL.c;
    p.add(ringLathe(0.115, 0.16, y, y + 0.04, 0.008).translate(x, 0, z), 'steelDk');
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; p.add(cyl(0.01, 0.2, 10, [x + Math.cos(a) * 0.138, y + 0.04, z + Math.sin(a) * 0.138]), 'chrome'); }
    p.add(torus(0.138, 0.01, [x, y + 0.24, z], 'y', 48, 10), 'chrome');
    const g = lathe([[0.001, 0], [0.1, 0], [VIAL.r, 0.012], [VIAL.r, VIAL.h - 0.03], [0.09, VIAL.h - 0.01], [0.09, VIAL.h], [0.001, VIAL.h]], 48).translate(x, y + 0.04, z);
    live.vialGlass = g;
    p.add(lathe([[0.001, VIAL.h - 0.02], [0.098, VIAL.h - 0.02], [0.1, VIAL.h + 0.04], [0.09, VIAL.h + 0.05], [0.001, VIAL.h + 0.05]], 40).translate(x, y + 0.04, z), 'white');
    p.add(lathe([[VIAL.r + 0.002, 0.12], [VIAL.r + 0.004, 0.125], [VIAL.r + 0.004, 0.235], [VIAL.r + 0.002, 0.24]], 48).translate(x, y + 0.04, z), 'white');
    const fill = p.live(lathe([[0.001, 0], [VIAL.r - 0.012, 0], [VIAL.r - 0.012, 1], [0.001, 1]], 40), 'liqLime');
    fill.position.set(x, y + 0.055, z);
    live.vialFill = fill;
  }

  parts.forEach((p) => p.finish());
  return { parts, live };
}

// four textbook drawings under the model, sepia line art on old cream stock, each tied to the loop
const NS = 'http://www.w3.org/2000/svg';
// sepia ink on cream for the page; tools/plates.mjs swaps in a clean modern set for the repo pictures
export const SEPIA = { INK: '#2B2520', MUTED: '#6E6253', SUBTLE: '#9A8C76', LINE: '#D6C7A4', FILL: '#EADFC3', FILL2: '#E3D5B4', LIGHT: '#F8F0DD', HOT: '#D13A3F' };
let INK, MUTED, SUBTLE, LINE, FILL, FILL2, LIGHT, HOT;
export function useTheme(t) { ({ INK, MUTED, SUBTLE, LINE, FILL, FILL2, LIGHT, HOT } = t); }
useTheme(SEPIA);
const f1 = (v) => +v.toFixed(2);
const pathOf = (pts, close) => 'M' + pts.map((p) => f1(p[0]) + ' ' + f1(p[1])).join(' L') + (close ? ' Z' : '');
function smoothPath(pts, close) {
  // a Catmull Rom spline through the points, written as cubic beziers
  const n = pts.length, P = (i) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${f1(P(0)[0])} ${f1(P(0)[1])}`;
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d + (close ? ' Z' : '');
}
function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const blob = (cx, cy, r, k, seed, n = 40) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const rr = r * (1 + k * Math.sin(3 * a + seed) + k * 0.6 * Math.sin(5 * a + seed * 2)); out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } return out; };
const ellPts = (cx, cy, rx, ry, rot, n = 28) => { const c = Math.cos(rot), s = Math.sin(rot), o = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry; o.push([cx + x * c - y * s, cy + x * s + y * c]); } return o; };
// a numbered leader: the number, a hairline to the part, a dot where it lands
function leader(g, n, nx, ny, tx, ty, side) {
  const grp = el('g', { class: 'ld' }, g);
  const ex = side < 0 ? nx + 6 : nx - 6;
  el('line', { x1: ex, y1: ny, x2: tx, y2: ty, stroke: INK, 'stroke-width': 0.55 }, grp);
  el('circle', { cx: tx, cy: ty, r: 0.9, fill: INK }, grp);
  const t = el('text', { x: nx, y: ny + 2.6, 'text-anchor': 'middle', 'font-size': 7.4, 'font-family': 'Inter, sans-serif', 'font-weight': 600, fill: INK }, grp);
  t.textContent = n;
  return grp;
}

// ---------- Fig 1: a eukaryotic cell, numbered like a textbook plate ----------
function figCell(svg) {
  const g = el('g', {}, svg);
  const r = rng(11);
  const fibers = [], erDots = [], ves = [], poly = [];
  el('path', { d: smoothPath(blob(100, 76, 62, 0.018, 1.3), true), fill: FILL, stroke: INK, 'stroke-width': 1.1 }, g);
  // cytoskeleton: a few thin fibres along the inside of the membrane
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, L = 0.5 + r() * 0.6, pts = [];
    for (let k = 0; k <= 6; k++) { const aa = a + L * k / 6, rr = 52 + 5 * Math.sin(k * 1.7 + i); pts.push([100 + Math.cos(aa) * rr, 76 + Math.sin(aa) * rr]); }
    fibers.push(el('path', { d: smoothPath(pts), fill: 'none', stroke: SUBTLE, 'stroke-width': 0.5, 'stroke-dasharray': '3 2' }, g));
  }
  // rough ER: three bands round the nucleus, studded with ribosomes
  for (let b = 0; b < 3; b++) {
    const R = 27 + b * 5.2, pts = [], pts2 = [];
    for (let k = 0; k <= 16; k++) { const a = (118 + k * 8.2) * Math.PI / 180, w = 1 + 0.06 * Math.sin(k * 1.3 + b); pts.push([84 + Math.cos(a) * R * w, 74 + Math.sin(a) * R * w]); pts2.push([84 + Math.cos(a) * (R + 2.4) * w, 74 + Math.sin(a) * (R + 2.4) * w]); }
    el('path', { d: smoothPath(pts) + ' ' + smoothPath(pts2.slice().reverse()).replace('M', 'L') + ' Z', fill: FILL2, stroke: INK, 'stroke-width': 0.6 }, g);
    pts2.forEach((p, k) => { if (k % 2 === 0) erDots.push(el('circle', { cx: f1(p[0] + (p[0] - 84) * 0.06), cy: f1(p[1] + (p[1] - 74) * 0.06), r: 0.85, fill: INK }, g)); });
  }
  // nucleus: double envelope with pores, chromatin, nucleolus
  el('circle', { cx: 84, cy: 74, r: 21, fill: FILL2, stroke: INK, 'stroke-width': 1 }, g);
  el('circle', { cx: 84, cy: 74, r: 19.2, fill: 'none', stroke: INK, 'stroke-width': 0.5 }, g);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.2; el('line', { x1: f1(84 + Math.cos(a) * 18.8), y1: f1(74 + Math.sin(a) * 18.8), x2: f1(84 + Math.cos(a) * 21.4), y2: f1(74 + Math.sin(a) * 21.4), stroke: FILL2, 'stroke-width': 1.6 }, g); }
  for (let i = 0; i < 14; i++) {
    const pts = []; let x = 84 + (r() - 0.5) * 24, y = 74 + (r() - 0.5) * 24;
    for (let k = 0; k < 5; k++) { pts.push([x, y]); x += (r() - 0.5) * 7; y += (r() - 0.5) * 7; const d = Math.hypot(x - 84, y - 74); if (d > 16) { x = 84 + (x - 84) * 16 / d; y = 74 + (y - 74) * 16 / d; } }
    el('path', { d: smoothPath(pts), fill: 'none', stroke: MUTED, 'stroke-width': 0.45 }, g);
  }
  const nucleolus = el('circle', { cx: 89, cy: 71, r: 6.2, fill: SUBTLE, stroke: INK, 'stroke-width': 0.6 }, g);
  // Golgi stack: five crescents and the vesicles that leave its trans face
  for (let k = 0; k < 5; k++) {
    const R = 13 + k * 3.4, a0 = 198, a1 = 282, pts = [], pts2 = [];
    for (let s = 0; s <= 10; s++) { const a = (a0 + (a1 - a0) * s / 10) * Math.PI / 180; pts.push([150 + Math.cos(a) * R, 76 + Math.sin(a) * R]); pts2.push([150 + Math.cos(a) * (R + 1.8), 76 + Math.sin(a) * (R + 1.8)]); }
    el('path', { d: smoothPath(pts) + ' ' + smoothPath(pts2.slice().reverse()).replace('M', 'L') + ' Z', fill: k % 2 ? FILL2 : LIGHT, stroke: INK, 'stroke-width': 0.6 }, g);
  }
  [[128, 52, 2.2], [133, 47, 1.8], [124, 60, 1.6]].forEach(([x, y, rr], i) => ves.push({ e: el('circle', { cx: x, cy: y, r: rr, fill: LIGHT, stroke: INK, 'stroke-width': 0.6 }, g), x, y, k: 2 + i }));
  // mitochondria with cristae
  const mito = (cx, cy, rx, ry, rot) => {
    el('path', { d: smoothPath(ellPts(cx, cy, rx, ry, rot), true), fill: FILL2, stroke: INK, 'stroke-width': 0.9 }, g);
    const c = Math.cos(rot), s = Math.sin(rot), pts = [];
    for (let i = 0; i <= 10; i++) { const x = -rx * 0.75 + rx * 1.5 * i / 10, y = (i % 2 ? 1 : -1) * ry * 0.62; pts.push([cx + x * c - y * s, cy + x * s + y * c]); }
    el('path', { d: pathOf(pts), fill: 'none', stroke: INK, 'stroke-width': 0.5 }, g);
  };
  mito(126, 106, 12, 5.6, -0.35); mito(60, 40, 10, 5, 0.6); mito(72, 116, 9, 4.6, 0.15);
  // polysome: ribosomes on a spiral
  for (let i = 0; i < 11; i++) { const a = i * 0.62, rr = 2.2 + i * 0.85; poly.push(el('circle', { cx: f1(116 + Math.cos(a) * rr), cy: f1(34 + Math.sin(a) * rr * 0.8), r: 1.15, fill: INK }, g)); }
  // vesicles and free ribosomes
  [[106, 120, 3.4], [140, 98, 2.6], [50, 64, 2.8], [96, 30, 2.4]].forEach(([x, y, rr], i) => ves.push({ e: el('circle', { cx: x, cy: y, r: rr, fill: LIGHT, stroke: INK, 'stroke-width': 0.6 }, g), x, y, k: 3 + i }));
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, rr = 30 + r() * 26; const x = 100 + Math.cos(a) * rr, y = 76 + Math.sin(a) * rr * 0.92; el('circle', { cx: f1(x), cy: f1(y), r: 0.65, fill: INK }, g); }
  const L = {};
  L[1] = leader(g, 1, 8, 58, 64, 70, -1);
  L[2] = leader(g, 2, 8, 40, 87, 69, -1);
  L[3] = leader(g, 3, 8, 98, 58, 94, -1);
  L[4] = leader(g, 4, 192, 66, 141, 64, 1);
  L[5] = leader(g, 5, 192, 112, 136, 104, 1);
  L[6] = leader(g, 6, 192, 26, 122, 34, 1);
  L[7] = leader(g, 7, 8, 124, 103, 120, -1);
  // the scan of the 3D view crosses the plate too
  const scan = el('line', { x1: 0, y1: 8, x2: 0, y2: 144, stroke: HOT, 'stroke-width': 0.7, opacity: 0 }, g);
  return { L, fibers, erDots, ves, poly, nucleolus, scan };
}

// ---------- Fig 2: a paramecium splitting across its middle, five stages ----------
function slipper(cx, cy, h, w, waist, seed) {
  const pts = [];
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * Math.PI * 2, y = Math.sin(a), x = Math.cos(a);
    const pinch = 1 - waist * Math.exp(-y * y * 18);
    const tip = 1 - 0.18 * Math.max(0, y) ** 2;
    const groove = x > 0 ? 1 - 0.12 * Math.exp(-((y + 0.15) ** 2) * 14) : 1;
    pts.push([cx + x * w * pinch * tip * groove, cy + y * h]);
  }
  return pts;
}
function figSplit(svg) {
  const g = el('g', {}, svg);
  const stages = [];
  const X = [48, 84, 118, 151, 182];
  const H = [44, 49, 53, 57, 0], W = [11, 11.5, 11.5, 11, 0], WA = [0, 0.05, 0.22, 0.62, 0];
  const stars = [], cilia = [];
  const star = (x, y, s, par) => {
    const gg = el('g', { class: 'cv' }, par);
    stars.push({ g: gg, x, y });
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; el('line', { x1: f1(x + Math.cos(a) * s * 0.35), y1: f1(y + Math.sin(a) * s * 0.35), x2: f1(x + Math.cos(a) * s), y2: f1(y + Math.sin(a) * s), stroke: INK, 'stroke-width': 0.45 }, gg); }
    el('circle', { cx: x, cy: y, r: s * 0.32, fill: LIGHT, stroke: INK, 'stroke-width': 0.5 }, gg);
    return gg;
  };
  for (let i = 0; i < 5; i++) {
    const sg = el('g', { class: 'st' }, g);
    const x = X[i];
    if (i < 4) {
      const pts = slipper(x, 76, H[i], W[i], WA[i], i);
      el('path', { d: smoothPath(pts, true), fill: FILL, stroke: INK, 'stroke-width': 1.05 }, sg);
      // beating cilia: a dashed second outline whose dashes run round the cell
      cilia.push(el('path', { d: smoothPath(pts.map(([px, py]) => [x + (px - x) * 1.09, 76 + (py - 76) * 1.03]), true), fill: 'none', stroke: MUTED, 'stroke-width': 0.6, 'stroke-dasharray': '0.9 1.9' }, sg));
      // cilia: short ticks round the edge
      pts.forEach((p, k) => { if (k % 2) return; const q = pts[(k + 1) % pts.length]; const nx = -(q[1] - p[1]), ny = q[0] - p[0], L = Math.hypot(nx, ny) || 1; el('line', { x1: f1(p[0]), y1: f1(p[1]), x2: f1(p[0] + nx / L * 1.6), y2: f1(p[1] + ny / L * 1.6), stroke: SUBTLE, 'stroke-width': 0.4 }, sg); });
      // oral groove
      el('path', { d: `M${x + W[i] * 0.55} ${76 - 6} Q${x + W[i] * 0.2} ${76 + 2} ${x + W[i] * 0.45} ${76 + 10}`, fill: 'none', stroke: INK, 'stroke-width': 0.55 }, sg);
      // macronucleus: a bean that stretches and splits
      const mh = [7, 9, 15, 0][i];
      if (i < 3) el('path', { d: smoothPath(ellPts(x - 1.5, 76, 4.2, mh, 0.05), true), fill: MUTED, stroke: INK, 'stroke-width': 0.5 }, sg);
      else { el('path', { d: smoothPath(ellPts(x - 1.5, 76 - 17, 4, 7, 0), true), fill: MUTED, stroke: INK, 'stroke-width': 0.5 }, sg); el('path', { d: smoothPath(ellPts(x - 1.5, 76 + 17, 4, 7, 0), true), fill: MUTED, stroke: INK, 'stroke-width': 0.5 }, sg); }
      el('circle', { cx: x + 4, cy: 76 - mh * 0.4, r: 1.4, fill: INK }, sg);
      if (i === 3) el('circle', { cx: x + 4, cy: 76 + 13, r: 1.4, fill: INK }, sg);
      star(x - 2, 76 - H[i] * 0.62, 4.2, sg); star(x - 2, 76 + H[i] * 0.6, 4.2, sg);
      if (i >= 2) { star(x - 2, 76 - H[i] * 0.12, 3.2, sg); star(x - 2, 76 + H[i] * 0.16, 3.2, sg); }
    } else {
      // two daughters
      for (const dy of [-27, 27]) {
        const pts = slipper(x, 76 + dy, 24, 10, 0, dy);
        el('path', { d: smoothPath(pts, true), fill: FILL, stroke: INK, 'stroke-width': 1.05 }, sg);
        cilia.push(el('path', { d: smoothPath(pts.map(([px, py]) => [x + (px - x) * 1.12, 76 + dy + (py - 76 - dy) * 1.05]), true), fill: 'none', stroke: MUTED, 'stroke-width': 0.6, 'stroke-dasharray': '0.9 1.9' }, sg));
        el('path', { d: smoothPath(ellPts(x - 1.5, 76 + dy, 3.8, 6.2, 0), true), fill: MUTED, stroke: INK, 'stroke-width': 0.5 }, sg);
        el('circle', { cx: x + 3.6, cy: 76 + dy - 3, r: 1.3, fill: INK }, sg);
        star(x - 2, 76 + dy - 14, 3.6, sg); star(x - 2, 76 + dy + 14, 3.6, sg);
      }
    }
    stages.push(sg);
  }
  const L = {};
  L.cv = labelTxt(g, 'Cv', 6, 34, 44, 76 - 44 * 0.62);
  L.ma = labelTxt(g, 'Ma', 6, 72, 44, 74);
  L.mi = labelTxt(g, 'Mi', 6, 98, 50, 73.5, true);
  L.og = labelTxt(g, 'Og', 6, 120, 54, 82);
  const caret = el('path', { d: 'M-5 0 L5 0', stroke: HOT, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, g);
  return { stages, caret, X, stars, cilia };
}
function labelTxt(g, txt, x, y, tx, ty) {
  const gg = el('g', {}, g);
  el('line', { x1: x + 12, y1: y - 2.4, x2: tx, y2: ty, stroke: INK, 'stroke-width': 0.5 }, gg);
  el('circle', { cx: tx, cy: ty, r: 0.85, fill: INK }, gg);
  const t = el('text', { x, y, 'font-size': 7, 'font-family': 'Inter, sans-serif', 'font-weight': 600, fill: INK }, gg);
  t.textContent = txt;
  return gg;
}

// ---------- Fig 3: a polysome, five ribosomes on one mRNA, each chain as long as its ribosome has read ----------
function figPoly(svg) {
  const g = el('g', {}, svg);
  const Y = 104;
  const mrna = [];
  for (let i = 0; i <= 40; i++) mrna.push([12 + i * 4.45, Y + 1.6 * Math.sin(i * 0.9)]);
  el('path', { d: smoothPath(mrna), fill: 'none', stroke: INK, 'stroke-width': 1.1 }, g);
  // the bases run under the ribosomes (the strand moves, the ribosomes read it)
  const clip = el('clipPath', { id: 'rdPolyClip' }, svg); el('rect', { x: 12, y: Y - 2, width: 178, height: 10 }, clip);
  const ticksWrap = el('g', { 'clip-path': 'url(#rdPolyClip)' }, g);
  const ticks = el('g', {}, ticksWrap);
  for (let i = 0; i < 48; i++) el('line', { x1: 8 + i * 4.05, y1: Y + 1.4, x2: 8 + i * 4.05, y2: Y + 4.2, stroke: SUBTLE, 'stroke-width': 0.55 }, ticks);
  const t5 = el('text', { x: 6, y: Y + 3, 'font-size': 7, 'font-family': 'Inter, sans-serif', 'font-weight': 600, fill: INK, 'text-anchor': 'middle' }, g); t5.textContent = "5'";
  const t3 = el('text', { x: 195, y: Y + 3, 'font-size': 7, 'font-family': 'Inter, sans-serif', 'font-weight': 600, fill: INK, 'text-anchor': 'middle' }, g); t3.textContent = "3'";
  const ribo = [];
  const XS = [38, 70, 102, 134, 166];
  XS.forEach((x, i) => {
    const rg = el('g', { transform: `translate(${x} ${Y - 3})` }, g);
    const n = 3 + i * 3;
    const path = el('path', { d: '', fill: 'none', stroke: INK, 'stroke-width': 0.8, 'stroke-linecap': 'round' }, rg);
    const beads = [];
    for (let k = 1; k <= n; k++) beads.push(el('circle', { cx: 0, cy: 0, r: 1.15, fill: INK }, rg));
    el('ellipse', { cx: 0, cy: -10, rx: 11, ry: 8.6, fill: FILL2, stroke: INK, 'stroke-width': 0.9 }, rg);
    el('ellipse', { cx: 0.5, cy: 4.2, rx: 8.6, ry: 4.3, fill: LIGHT, stroke: INK, 'stroke-width': 0.9 }, rg);
    el('path', { d: 'M-5.5 -1 L-2.8 -5 L0 -1 L2.8 -5 L5.5 -1', fill: 'none', stroke: MUTED, 'stroke-width': 0.6 }, rg);
    ribo.push({ rg, beads, path, n, x, i });
  });
  leader(g, 1, 22, 130, 26, Y + 1.5, -1);
  leader(g, 2, 92, 136, 100, Y + 4.6, -1);
  leader(g, 3, 192, 98, 177, Y - 13, 1);
  leader(g, 4, 192, 14, 170, 40, 1);
  return { ribo, ticks, Y };
}

// ---------- Fig 4: the way out of the cell, ER to Golgi to membrane ----------
function figPath(svg) {
  const g = el('g', {}, svg);
  const erDots = [], cis = [], mems = [];
  // rough ER: three cisternae with ribosomes
  for (let b = 0; b < 3; b++) {
    const pts = [], pts2 = [];
    for (let k = 0; k <= 10; k++) { const y = 36 + k * 8.2, x = 18 + b * 9 + 5 * Math.sin(k * 0.55 + b) ; pts.push([x, y]); pts2.push([x + 4.2, y]); }
    el('path', { d: smoothPath(pts) + ' ' + smoothPath(pts2.slice().reverse()).replace('M', 'L') + ' Z', fill: FILL2, stroke: INK, 'stroke-width': 0.7 }, g);
    pts.forEach((p, k) => { erDots.push(el('circle', { cx: f1(p[0] - 1.6), cy: f1(p[1]), r: 0.9, fill: INK }, g)); });
  }
  // Golgi stack: cis face toward the ER, trans face toward the membrane
  for (let k = 0; k < 5; k++) {
    const x0 = 88 + k * 6.2, pts = [], pts2 = [];
    for (let s = 0; s <= 10; s++) { const y = 46 + s * 6, bow = 6 * Math.sin(s / 10 * Math.PI); pts.push([x0 + bow, y]); pts2.push([x0 + bow + 3, y]); }
    cis.push(el('path', { d: smoothPath(pts) + ' ' + smoothPath(pts2.slice().reverse()).replace('M', 'L') + ' Z', fill: k % 2 ? FILL2 : LIGHT, stroke: INK, 'stroke-width': 0.7 }, g));
  }
  // membrane: a bilayer down the right edge
  const mem = (dx) => { const pts = []; for (let k = 0; k <= 12; k++) pts.push([178 + dx + 2.2 * Math.sin(k * 0.7), 20 + k * 9.6]); return pts; };
  mems.push(el('path', { d: smoothPath(mem(0)), fill: 'none', stroke: INK, 'stroke-width': 1 }, g));
  mems.push(el('path', { d: smoothPath(mem(4)), fill: 'none', stroke: INK, 'stroke-width': 1 }, g));
  for (let k = 0; k < 26; k++) el('line', { x1: 179 + 2.2 * Math.sin(k * 0.35), y1: 22 + k * 4.4, x2: 181.5 + 2.2 * Math.sin(k * 0.35), y2: 22 + k * 4.4, stroke: SUBTLE, 'stroke-width': 0.45 }, g);
  // the route, dashed
  const route = [[34, 80], [58, 66], [84, 70], [114, 76], [138, 82], [160, 80], [178, 78]];
  const routeEl = el('path', { d: smoothPath(route), fill: 'none', stroke: SUBTLE, 'stroke-width': 0.7, 'stroke-dasharray': '2 2.4' }, g);
  // the vesicle that travels
  const ves = el('g', {}, g);
  el('circle', { cx: 0, cy: 0, r: 5.4, fill: LIGHT, stroke: INK, 'stroke-width': 0.9 }, ves);
  [[-1.8, -1.2], [1.6, -1.6], [0, 1.8], [-2, 1.6], [2, 1.4]].forEach(([x, y]) => el('circle', { cx: x, cy: y, r: 0.85, fill: HOT }, ves));
  const cargo = el('g', {}, g);
  for (let i = 0; i < 6; i++) el('circle', { cx: 0, cy: 0, r: 0.9, fill: HOT }, cargo);
  const L = {};
  L.er = leader(g, 1, 24, 18, 26, 34, -1);
  L.ves = leader(g, 2, 58, 136, 58, 70, -1);
  L.cis = leader(g, 3, 86, 18, 90, 44, -1);
  L.trans = leader(g, 4, 116, 136, 117, 108, 1);
  L.mem = leader(g, 5, 192, 136, 182, 120, 1);
  return { ves, cargo, route, L, routeEl, erDots, cis, mems };
}

export function buildFigures(root) {
  const cards = [...root.querySelectorAll('.figc svg')];
  const F = [figCell(cards[0]), figSplit(cards[1]), figPoly(cards[2]), figPath(cards[3])];
  return F;
}

const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const jr = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
function along(pts, u) {
  // a point a share u along a polyline
  const seg = []; let L = 0;
  for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(l); L += l; }
  let d = Math.min(1, Math.max(0, u)) * L;
  for (let i = 0; i < seg.length; i++) { if (d <= seg[i] || i === seg.length - 1) { const k = seg[i] ? d / seg[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; } d -= seg[i]; }
  return pts[pts.length - 1];
}
// one frame: t the loop clock, C the cell's story clock, st the camera station (-1 none), scan the 3D scan line
const FIG1_OF = [1, 6, 6, 3, 4, 5];
const W25 = Math.PI * 2 / 25;
// index that runs through n items about `rate` times a second and lands back on 0 when the 25 s loop closes
function step(t, n, rate) { const laps = Math.max(1, Math.round(25 * rate / n)); return Math.floor((t / 25) * n * laps) % n; }
function hotLabel(g, on) {
  if (g._on === on) return;
  g._on = on;
  g.querySelectorAll('line,circle').forEach((e) => { e.setAttribute('stroke', on ? HOT : INK); if (e.tagName === 'circle') e.setAttribute('fill', on ? HOT : INK); });
  g.querySelector('text').setAttribute('fill', on ? HOT : INK);
}
function setFill(e, c) { if (e._c !== c) { e._c = c; e.setAttribute('fill', c); } }
export function updateFigures(F, t, C, st, scan = 9) {
  // ---- Fig 1: red label on the part in view, cytoplasm streaming, drifting vesicles, a pulse down the polysome,
  //      the nucleolus breathing, a scan line in step with the 3D view
  const A = F[0];
  const hot = st >= 0 ? FIG1_OF[st] : -1;
  for (const k in A.L) hotLabel(A.L[k], +k === hot);
  A.fibers.forEach((p, i) => p.setAttribute('stroke-dashoffset', f1(t * 10 * (i % 2 ? 1 : -1))));
  A.ves.forEach((v, i) => { v.e.setAttribute('cx', f1(v.x + 1.6 * Math.sin(t * W25 * v.k + i))); v.e.setAttribute('cy', f1(v.y + 1.3 * Math.cos(t * W25 * (v.k + 1) + i * 2))); });
  const pk = step(t, A.poly.length, 4);
  A.poly.forEach((d, i) => setFill(d, i === pk ? HOT : INK));
  const ek = step(t, A.erDots.length, 6);
  A.erDots.forEach((d, i) => setFill(d, Math.abs(i - ek) < 2 ? HOT : INK));
  A.nucleolus.setAttribute('r', f1(6.2 * (1 + 0.1 * Math.sin(t * W25 * 25) * (st === 0 ? 1 : 0.35))));
  const sx = scan < 8 ? scan * 200 : -9;
  A.scan.setAttribute('x1', f1(sx)); A.scan.setAttribute('x2', f1(sx)); A.scan.setAttribute('opacity', sx > -5 && sx < 205 ? 0.8 : 0);

  // ---- Fig 2: a caret steps across the stages, the stage under it is drawn darker,
  //      every vacuole pumps and turns, cilia beat round every cell
  const B = F[1];
  const s2 = ((Math.floor(t / 5) % 5) + 5) % 5, x2 = B.X[s2];
  B.caret.setAttribute('transform', `translate(${x2 + 2 * Math.sin(t * W25 * 25)} ${140})`);
  B.stages.forEach((g, i) => { const on = i === s2; if (g._on !== on) { g._on = on; g.setAttribute('opacity', on ? 1 : 0.6); } });
  B.stars.forEach((s, i) => { const k = 1 + 0.22 * Math.sin(t * W25 * 25 + i * 1.3); s.g.setAttribute('transform', `translate(${s.x} ${s.y}) rotate(${f1((t * W25 * 2 + i) * 57.3)}) scale(${f1(k)}) translate(${-s.x} ${-s.y})`); });
  B.cilia.forEach((c, i) => c.setAttribute('stroke-dashoffset', f1(-t * 2.8 * 2 * (i % 2 ? 1 : -1))));

  // ---- Fig 3: the strand slides through, chains sway, subunits rock, every ribosome adds a residue in turn
  const P = F[2];
  P.ticks.setAttribute('transform', `translate(${f1(-((t * 4.05 * 2) % 4.05))} 0)`);
  P.ribo.forEach((R) => {
    const bob = 0.7 * Math.sin(t * W25 * 25 + R.i * 1.1);
    R.rg.setAttribute('transform', `translate(${R.x} ${f1(P.Y - 3 + bob)})`);
    const pts = [];
    for (let k = 0; k <= R.n; k++) {
      const sway = Math.sin(t * W25 * 5 + k * 0.45 + R.i) * k * 0.28;
      pts.push([Math.sin(k * 0.9 + R.i) * (1.5 + k * 0.42) + sway, -18 - k * 3.9 + Math.cos(k * 1.3 + t * W25 * 10) * 1.2]);
    }
    R.path.setAttribute('d', smoothPath(pts));
    const blink = Math.floor(t * 2 + R.i) % 2 === 0;
    R.beads.forEach((b, k) => {
      b.setAttribute('cx', f1(pts[k + 1][0])); b.setAttribute('cy', f1(pts[k + 1][1]));
      const on = k === R.beads.length - 1 && blink;
      if (b._on !== on) { b._on = on; b.setAttribute('fill', on ? HOT : INK); b.setAttribute('r', on ? 1.5 : 1.15); }
    });
  });

  // ---- Fig 4: dashes flow along the route, ribosomes on the ER blink in a wave, the Golgi fills face by face,
  //      the membrane ripples, the vesicle follows the cell's own story: bud, Golgi, membrane, fusion
  const W = F[3];
  W.routeEl.setAttribute('stroke-dashoffset', f1(-t * 4.4 * 2));
  const wave = step(t, W.erDots.length, 8);
  W.erDots.forEach((d, i) => setFill(d, Math.abs(i - wave) < 1.5 ? HOT : INK));
  const gk = Math.floor(t / 2.5) % 5;
  W.cis.forEach((c, i) => setFill(c, i === gk ? LINE : (i % 2 ? FILL2 : LIGHT)));
  W.mems.forEach((m, j) => { const pts = []; for (let k = 0; k <= 12; k++) pts.push([178 + j * 4 + 2.2 * Math.sin(k * 0.7 + t * W25 * 25 * 0.5), 20 + k * 9.6]); m.setAttribute('d', smoothPath(pts)); });
  let u = 0, show = 1, fuse = 0;
  if (C < 18.3) { u = 0; show = 0; }
  else if (C < 20) { u = 0; show = sm(jr(C, 18.3, 20)); }
  else if (C < 21.2) u = 0.3 * sm(jr(C, 20, 21.2));
  else if (C < 24.3) u = 0.3 + 0.3 * jr(C, 21.2, 24.3);
  else if (C < 27.2) u = 0.6 + 0.4 * sm(jr(C, 24.3, 27.2));
  else if (C < 29.5) { u = 1; fuse = sm(jr(C, 27.6, 29.2)); }
  else { u = 1; fuse = 1; show = 1 - sm(jr(C, 29.5, 31)); }
  const p = along(W.route, u);
  W.ves.setAttribute('transform', `translate(${f1(p[0] - fuse * 2)} ${f1(p[1])}) scale(${f1(Math.max(0.01, show * (1 - 0.7 * fuse)))})`);
  W.ves.setAttribute('opacity', f1(show * (1 - fuse * 0.8)));
  [...W.cargo.children].forEach((c, i) => {
    const a = (i / 6 - 0.5) * 2.2, d = 4 + fuse * 14 * (0.6 + 0.4 * ((i * 37) % 7) / 7);
    c.setAttribute('cx', f1(184 + Math.cos(a) * d)); c.setAttribute('cy', f1(78 + Math.sin(a) * d));
    c.setAttribute('opacity', f1(fuse * show));
  });
  const hot4 = st === 3 ? 'er' : st === 4 ? 'cis' : C > 27 && C < 30 ? 'mem' : '';
  for (const k in W.L) hotLabel(W.L[k], k === hot4);
}

// one 25 s loop, the same shape as Drift 1: rest, a burst, the parts fly home as clay, a paint sweep,
// six stations of 2.5 s with the camera in close, a wide run, the way back to rest
export const LOOP = 25;
const ZR = 0.5, UF = 0.35, KL = ZR + UF, LF = 0.27, H1 = 1.7, HF = 0.05, V1 = 3.95, K1 = 0.82 / 3.95, Z1 = 0.38;
export const UR = 2.5;
export const STATIONS = [[2.5, 5], [5, 7.5], [7.5, 10], [10, 12.5], [12.5, 15], [15, 17.5]];
export const RUN = [17.5, 22.5];
export const ASSEMBLY = { KL, ZR };

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const jr = (t, a, b) => clamp((t - a) / (b - a));
export const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const outCubic = (x) => 1 - Math.pow(1 - clamp(x), 3);

// where an assembly is: e = share of its throw (0 home), fade = 0..1
export function asm(at, t) {
  const n = KL + at * K1;
  if (t < n) {
    const r = ZR + (UF - LF) * (1 - (at - HF) / (V1 - HF)), o = jr(t, r, r + LF);
    return { e: (1 - (1 - o) * (1 - o)) * H1, fade: 1 - sm((o - 0.35) / 0.65) };
  }
  const s = jr(t, n, n + Z1);
  return { e: 1 - outCubic(s), fade: sm(s / 0.34) };
}
// the paint front, in world y: high = all clay, -99 = all painted
export function paintFront(t) {
  if (t < KL) return -99;
  const a = UR - 0.7, b = UR;
  if (t < a) return 99;
  if (t >= b) return -99;
  const n = jr(t, a, b);
  return 4.55 - 4.95 * (sm(n) * 0.6 + n * 0.4);
}
export function stationAt(t) {
  for (let i = 0; i < STATIONS.length; i++) if (t >= STATIONS[i][0] && t < STATIONS[i][1]) return i;
  return -1;
}
// callout visibility, as Drift: out with the burst, back one by one before the first station
export function calloutVis(t, i) {
  return t < KL ? 1 - sm(jr(t, ZR - 0.1, ZR + 0.05)) : sm(jr(t, UR - 0.42 + i * 0.022, UR - 0.17 + i * 0.022));
}

// ----- the elongation clock: whole cycles done, as a float. 14 cycles per loop: six slow, eight fast
export const CYC_END = 14;
export function cycles(t) {
  if (t < KL) return CYC_END;
  if (t < 2.5) return 0;
  if (t < 17.5) return (t - 2.5) / 2.5;
  if (t < 22.5) return 6 + (t - 17.5) * 1.6;
  return CYC_END;
}
export function rate(t) {
  // what the readout shows: the model's own pace, eased at every change
  const a = sm(jr(t, 2.3, 2.75)) * (1 - sm(jr(t, 22.3, 22.8)));
  const run = sm(jr(t, 17.35, 17.8)) * (1 - sm(jr(t, 22.3, 22.8)));
  return a * 0.4 + run * 1.2;
}
// inside one cycle (u = 0..1): arrival, accommodation, bond, translocation, E site exit
export const PH = { arrive: [0, 0.35], seat: [0.35, 0.5], bond: [0.5, 0.65], shift: [0.65, 0.85], leave: [0.85, 1] };

// ----- the camera: [target x, y, z, azimuth°, elevation°, distance, offset right, offset up]
const P = (t, az, el, d, ox = 0, oy = 0) => [t[0], t[1], t[2], az, el, d, ox, oy];
export const HERO = P([0, 1.9, 0.05], 62, 15, 17.4, 0, 0);
export const WIDE = P([0, 1.9, 0.05], 46, 20, 16.4, -0.12, 0);
export const POSE = [];   // filled by makeCamera once the cell has told us where its parts are
const push = (p, k) => p.map((v, i) => (i === 5 ? v * (1 - 0.035 * k) : i === 3 ? v - 1.6 * k : v));
const ST = [[2.95, 4.85], [5.35, 7.35], [7.85, 9.85], [10.35, 12.35], [12.85, 14.85], [15.35, 17.2]];
export function makeCamera(poses) {
  const KEYS = [[0, HERO], [UR - 0.15, HERO]];
  ST.forEach(([a, b], i) => { KEYS.push([a, poses[i]], [b, push(poses[i], 2)]); });
  KEYS.push([18.1, WIDE], [22.2, push(WIDE, 1.5)], [23.7, HERO], [25, HERO]);
  return monotone(KEYS);
}
export const P8 = P;
// monotone cubic through the keys, per channel (Fritsch and Carlson), so no channel overshoots
export function monotone(keys) {
  const n = keys.length, dim = keys[0][1].length, m = keys.map(() => new Float64Array(dim));
  for (let s = 0; s < dim; s++) {
    const d = [];
    for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1][s] - keys[i][1][s]) / (keys[i + 1][0] - keys[i][0]));
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) { m[i][s] = 0; continue; }
      const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      m[i][s] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (t) => {
    let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i][0], b = keys[i + 1][0], h = b - a, x = clamp((t - a) / h);
    const h00 = (1 + 2 * x) * (1 - x) * (1 - x), h10 = x * (1 - x) * (1 - x), h01 = x * x * (3 - 2 * x), h11 = x * x * (x - 1);
    const o = new Array(dim);
    for (let s = 0; s < dim; s++) o[s] = h00 * keys[i][1][s] + h10 * h * m[i][s] + h01 * keys[i + 1][1][s] + h11 * h * m[i + 1][s];
    return o;
  };
}

// the cell's own story runs 33 units a loop; these keys put its nucleus, ribosome, ER, Golgi and
// mitochondrion events inside the matching camera stations
const STORY_KEYS = [[0, [0]], [0.85, [0]], [2.5, [1.5]], [5, [6]], [7.5, [10.2]], [10, [14]], [12.5, [19]], [15, [24.6]], [17.5, [27.2]], [22.5, [31.5]], [25, [33]]];
const storyCurve = monotone(STORY_KEYS);
export const storyAt = (t) => Math.min(33, Math.max(0, storyCurve(t)[0]));

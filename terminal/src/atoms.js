// the atom material: instanced spheres lit by the same key and rim as the instrument, with the
// red to violet palette, a rim shimmer, glows for decoding and peptide bonds, and per-atom fades
import * as THREE from 'three';
import { U } from './mats.js';

export const PAL = [
  [0, '#FF4A3A'], [0.12, '#FF3A40'], [0.22, '#FF2E48'], [0.3, '#FF2652'], [0.38, '#FF2A66'], [0.47, '#F0308A'],
  [0.56, '#D838B0'], [0.64, '#BC3FD6'], [0.78, '#A044F2'], [0.88, '#8C48FA'], [1, '#7A4CFF']
];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const toLin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
// tone 0..1 on the palette, returned in linear light
export function tone(t) {
  t = Math.max(0, Math.min(1, t));
  for (let i = 1; i < PAL.length; i++) if (t <= PAL[i][0]) {
    const [a, ca] = PAL[i - 1], [b, cb] = PAL[i], k = (t - a) / (b - a), x = hex(ca), y = hex(cb);
    return toLin(x.map((v, j) => v + (y[j] - v) * k));
  }
  return toLin(hex(PAL[PAL.length - 1][1]));
}
function palGLSL() {
  const pts = PAL.map(([t, h]) => [t, toLin(hex(h))]);
  const f = (v) => v.toFixed(4);
  let s = `vec3 pal(float t){ t = clamp(t, 0., 1.); vec3 c = vec3(${pts[0][1].map(f).join(',')});\n`;
  for (let i = 1; i < pts.length; i++) s += ` c = mix(c, vec3(${pts[i][1].map(f).join(',')}), clamp((t - ${f(pts[i - 1][0])}) / ${f(pts[i][0] - pts[i - 1][0])}, 0., 1.));\n`;
  return s + ' return c; }\n';
}

export const AU = {
  uKey: { value: new THREE.Vector3(8.5, 15.2, 11.5).normalize() },
  uRim: { value: new THREE.Vector3(-13, 6.8, -9).normalize() },
  uDecode: { value: new THREE.Vector4(0, 0, 0, 0) },   // xyz world, w strength
  uBond: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWave: { value: new THREE.Vector4(0, 0, 0, 0) },     // a ring of light running over the small subunit: xyz centre, w radius
  uWaveK: { value: 0 }
};

const VERT = `
#define W 0.25132741
uniform float uTime; uniform float uPaint;
uniform vec3 uCenter; uniform float uE0; uniform float uE1; uniform float uF0; uniform float uF1;
uniform float uRatchet; uniform float uBreath; uniform float uFadeI;
#ifdef HOME
attribute vec3 aHome; attribute vec4 aInfo; attribute vec3 aScat; attribute vec3 aCol;
#else
attribute vec3 aScat; attribute vec2 aGlow;
#endif
varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vG; varying float vR; varying float vSub; varying float vCut;
void main(){
  #ifdef HOME
    float sub = aInfo.z;
    float e = mix(uE0, uE1, step(0.5, sub));
    float f = mix(uF0, uF1, step(0.5, sub));
    vec3 h = aHome;
    float ca = cos(uRatchet * step(0.5, sub)), sa = sin(uRatchet * step(0.5, sub));
    h = vec3(ca*h.x + sa*h.z, h.y, -sa*h.x + ca*h.z);
    h *= uBreath;
    h += vec3(sin(uTime*W*7. + aInfo.w*40.), cos(uTime*W*9. + aInfo.w*31.), sin(uTime*W*11. + aInfo.w*17.)) * 0.0022;
    // each atom leaves and arrives on its own beat: the cloud thins and gathers instead of moving as one block
    float ee = clamp(e * 1.25 - (aInfo.w - 0.5) * 0.35 * step(0.001, e), 0., 4.);
    vec3 p = uCenter + h + aScat * ee;
    float sc = aInfo.x;
    vCut = step(f, aInfo.w * 0.98 + 0.01);
    vC = aCol; vG = 0.; vR = aInfo.w; vSub = sub;
    vec3 wp = p + position * sc;
    vN = normal;
  #else
    vec4 ip = instanceMatrix * vec4(0., 0., 0., 1.);
    float sc = length(instanceMatrix[0].xyz);
    float r = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
    vec3 p = ip.xyz + aScat * uE0;
    vCut = step(uF0, r * 0.98 + 0.01);
    vC = instanceColor; vG = aGlow.x; vR = r; vSub = aGlow.y;
    vec3 wp = p + position * sc;
    vN = normal;
  #endif
  vW = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
}`;

const FRAG = `
#define W 0.25132741
uniform float uTime; uniform float uPaint; uniform vec3 uKey; uniform vec3 uRim;
uniform vec4 uDecode; uniform vec4 uBond; uniform vec4 uWave; uniform float uWaveK; uniform float uNeon;
varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vG; varying float vR; varying float vSub; varying float vCut;
PALGLSL
float spec(vec3 N, vec3 V, vec3 L, float p){ return pow(max(dot(N, normalize(L + V)), 0.), p); }
void main(){
  if(vCut > 0.5) discard;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = clamp(dot(N, V), 0., 1.);
  float paintK = smoothstep(uPaint - 0.16, uPaint + 0.16, vW.y);
  vec3 c = mix(vec3(0.82, 0.83, 0.82), vC, paintK);
  float dk = max(dot(N, uKey), 0.);
  float dr = max(dot(N, uRim), 0.);
  float hemi = 0.5 + 0.5 * N.y;
  vec3 col = c * (0.2 + 0.2 * hemi + 0.58 * dk) + c * dr * 0.2;
  col = mix(col, c * 1.05, pow(1. - ndv, 3.) * 0.45);
  col += mix(c, vec3(1.), 0.6) * spec(N, V, uKey, 70.) * 0.55;
  // the palette runs round the rim of every atom, slowly, so the surface never sits still
  col += pal(fract((1. - ndv) * 0.7 + uTime * 3. / 25. + vR)) * pow(1. - ndv, 3.) * 0.28 * uNeon * paintK;
  float g = vG;
  float dd = length(vW - uDecode.xyz); g += uDecode.w * exp(-dd * dd * 90.) * (0.6 + 0.4 * vSub);
  float db = length(vW - uBond.xyz); g += uBond.w * exp(-db * db * 120.);
  float dw = abs(length(vW - uWave.xyz) - uWave.w); g += uWaveK * exp(-dw * dw * 900.) * step(0.5, vSub) * step(vSub, 1.5);
  g += (0.04 + 0.1 * (0.5 + 0.5 * sin(uTime * W * 7. + vR * 6.283)) * (0.5 + 0.5 * sin(uTime * W * 11. + vR * 40.))) * uNeon * paintK;
  col += c * g * 0.9 + mix(c, vec3(1.), 0.35) * g * g * 0.3;
  gl_FragColor = vec4(col, 1.);
}`;

export function atomMaterial(home, extra = {}) {
  const uniforms = {
    uTime: U.uTime, uPaint: U.uPaint,
    uCenter: { value: new THREE.Vector3() }, uE0: { value: 0 }, uE1: { value: 0 }, uF0: { value: 1 }, uF1: { value: 1 },
    uRatchet: { value: 0 }, uBreath: { value: 1 }, uFadeI: { value: 1 }, uNeon: { value: 1 },
    ...AU, ...extra
  };
  const m = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG.replace('PALGLSL', palGLSL()),
    defines: home ? { HOME: 1 } : {}
  });
  return m;
}

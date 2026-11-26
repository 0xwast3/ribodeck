// every surface of the instrument: one factory, so each assembly group gets its own fade, and every
// material shares the paint front (parts arrive as white clay and the colour sweeps down over them)
import * as THREE from 'three';

export const U = {
  uPaint: { value: -99 },     // world y of the paint front; above it the colour is on
  uTime: { value: 0 },
  uRun: { value: 0 }
};

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function dataTex(n, fn, repeat = [1, 1]) {
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = fn(x, y), i = (y * n + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, Math.round(v * 255))); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// smooth value noise on a torus so the textures tile
function tileNoise(n, cells, seed) {
  const r = rng(seed), g = [];
  for (let i = 0; i < cells * cells; i++) g.push(r());
  const at = (x, y) => g[((y % cells + cells) % cells) * cells + ((x % cells + cells) % cells)];
  return (x, y) => {
    const fx = x / n * cells, fy = y / n * cells, ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}

const N = 256;
const n1 = tileNoise(N, 8, 3), n2 = tileNoise(N, 32, 7), n3 = tileNoise(N, 64, 11);
const br = rng(21), rows = Array.from({ length: N }, () => br());
export const TEX = {
  grunge: dataTex(N, (x, y) => 0.72 + 0.18 * n1(x, y) + 0.1 * n2(x, y)),
  brushed: dataTex(N, (x, y) => 0.55 + 0.3 * rows[y] * (0.6 + 0.4 * n3(x, y)) + 0.15 * n1(x, y), [1, 4]),
  speckle: dataTex(N, (x, y) => 0.5 + 0.5 * (n3(x, y) - 0.5) + 0.25 * (n2(x, y) - 0.5))
};

const BAYER = `
float bayer4(vec2 p){
  vec2 q = mod(floor(p), 4.);
  float i = q.x + q.y * 4.;
  // 4x4 ordered threshold, written out so it compiles everywhere
  float t = 0.;
  if(i < 0.5) t = 0.; else if(i < 1.5) t = 8.; else if(i < 2.5) t = 2.; else if(i < 3.5) t = 10.;
  else if(i < 4.5) t = 12.; else if(i < 5.5) t = 4.; else if(i < 6.5) t = 14.; else if(i < 7.5) t = 6.;
  else if(i < 8.5) t = 3.; else if(i < 9.5) t = 11.; else if(i < 10.5) t = 1.; else if(i < 11.5) t = 9.;
  else if(i < 12.5) t = 15.; else if(i < 13.5) t = 7.; else if(i < 14.5) t = 13.; else t = 5.;
  return (t + 0.5) / 16.;
}`;

// inject: world position, fade by ordered dither, clay before the paint front, a red seam on the front
function inject(mat, fade, o = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = fade;
    sh.uniforms.uPaint = U.uPaint;
    sh.uniforms.uTime = U.uTime;
    sh.uniforms.uGlowK = { value: o.glow ?? 0 };
    sh.uniforms.uGlowC = { value: new THREE.Color(o.glowColor ?? '#ff3b4a') };
    sh.uniforms.uPulse = o.pulse ?? { value: 0 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          #endif
          wp = modelMatrix * wp; vWP = wp.xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; uniform float uFade; uniform float uPaint; uniform float uTime;
        uniform float uGlowK; uniform vec3 uGlowC; uniform float uPulse;
        ${BAYER}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if(uFade < 0.999 && bayer4(gl_FragCoord.xy) >= uFade) discard;
        float paintK = smoothstep(uPaint - 0.16, uPaint + 0.16, vWP.y);
        float seam = exp(-pow((vWP.y - uPaint) * 9.0, 2.0));`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(vec3(0.66, 0.665, 0.67), diffuseColor.rgb, paintK);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(0.0, metalnessFactor, paintK);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.78, roughnessFactor, paintK);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= paintK;
        totalEmissiveRadiance += uGlowC * (uGlowK * paintK * (0.55 + 0.45 * uPulse));
        totalEmissiveRadiance += vec3(1.0, 0.24, 0.3) * seam * 1.6 * step(-50., uPaint) * step(uPaint, 50.);`);
  };
  mat.customProgramCacheKey = () => 'rd-inject';
  return mat;
}

// the palette of the instrument: pale steel-blue paint, bare steel, chrome, copper, brass, rubber, an orange signal
const DEF = {
  paint:     () => new THREE.MeshPhysicalMaterial({ color: '#aab8c8', roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.18, roughnessMap: TEX.grunge, bumpMap: TEX.speckle, bumpScale: 0.04 }),
  paintLt:   () => new THREE.MeshPhysicalMaterial({ color: '#dfe4ea', roughness: 0.46, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.22, roughnessMap: TEX.grunge }),
  paintDk:   () => new THREE.MeshPhysicalMaterial({ color: '#4a5563', roughness: 0.48, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.25, roughnessMap: TEX.grunge }),
  orange:    () => new THREE.MeshPhysicalMaterial({ color: '#f0962a', roughness: 0.38, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
  red:       () => new THREE.MeshPhysicalMaterial({ color: '#e5484d', roughness: 0.38, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
  steel:     () => new THREE.MeshStandardMaterial({ color: '#a9b2bc', roughness: 0.42, metalness: 0.9, roughnessMap: TEX.brushed }),
  steelDk:   () => new THREE.MeshStandardMaterial({ color: '#7d8690', roughness: 0.55, metalness: 0.8, roughnessMap: TEX.grunge }),
  chrome:    () => new THREE.MeshStandardMaterial({ color: '#d4d9de', roughness: 0.16, metalness: 1 }),
  copper:    () => new THREE.MeshStandardMaterial({ color: '#d98a5f', roughness: 0.3, metalness: 1, roughnessMap: TEX.brushed }),
  brass:     () => new THREE.MeshStandardMaterial({ color: '#d6b56a', roughness: 0.32, metalness: 1 }),
  rubber:    () => new THREE.MeshStandardMaterial({ color: '#2a2d31', roughness: 0.82, metalness: 0 }),
  hose:      () => new THREE.MeshPhysicalMaterial({ color: '#e9edf0', roughness: 0.3, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
  white:     () => new THREE.MeshPhysicalMaterial({ color: '#eceae3', roughness: 0.6, metalness: 0, clearcoat: 0.2 }),
  label:     () => new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: 0.3, metalness: 0.85, roughnessMap: TEX.brushed }),
  screen:    () => new THREE.MeshStandardMaterial({ color: '#141a1c', roughness: 0.15, metalness: 0.2, emissive: '#000000' }),
  led:       () => new THREE.MeshStandardMaterial({ color: '#3a1014', roughness: 0.3, metalness: 0 }),
  liqLime:   () => new THREE.MeshPhysicalMaterial({ color: '#f2383f', roughness: 0.15, metalness: 0, transmission: 0, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#6a0008', emissiveIntensity: 0.25 }),
  liqMint:   () => new THREE.MeshPhysicalMaterial({ color: '#ff4f86', roughness: 0.15, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#5a0028', emissiveIntensity: 0.25 }),
  liqSky:    () => new THREE.MeshPhysicalMaterial({ color: '#a64bff', roughness: 0.15, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#33006a', emissiveIntensity: 0.25 }),
  liqBlue:   () => new THREE.MeshPhysicalMaterial({ color: '#6c3dff', roughness: 0.15, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#1d0a7a', emissiveIntensity: 0.25 })
};
let TAPE = null;
function tapeTex() {
  if (TAPE) return TAPE;
  const c = document.createElement('canvas'); c.width = 512; c.height = 16;
  const x = c.getContext('2d');
  const cols = ['#ff3b4a', '#ff5a8a', '#a64bff', '#6c3dff'];
  let s = 7;
  for (let i = 0; i < 128; i++) { s = (s * 16807) % 2147483647; x.fillStyle = cols[s % 4]; x.fillRect(i * 4, 0, 4, 16); }
  TAPE = new THREE.CanvasTexture(c); TAPE.wrapS = THREE.RepeatWrapping; TAPE.repeat.set(8, 1); TAPE.colorSpace = THREE.SRGBColorSpace;
  return TAPE;
}
let RINGS = null;
function ringTex() {
  if (RINGS) return RINGS;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  const cols = ['#ff3b4a', '#ff5a8a', '#a64bff', '#6c3dff'];
  let s = 11;
  for (let r = 256; r > 0; r -= 3) { s = (s * 16807) % 2147483647; x.fillStyle = cols[s % 4]; x.beginPath(); x.arc(256, 256, r, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1;
  for (let r = 256; r > 0; r -= 12) { x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); }
  RINGS = new THREE.CanvasTexture(c); RINGS.colorSpace = THREE.SRGBColorSpace; RINGS.anisotropy = 8;
  return RINGS;
}
DEF.tapeFace = () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: ringTex(), roughness: 0.3, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.1 });
DEF.tape = () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: tapeTex(), roughness: 0.35, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.12 });
const GLOWS = { led: { glow: 2.6, glowColor: '#ff3b4a' } };

export class Mats {
  constructor() { this.cache = new Map(); }
  // one material per (group, kind): the group's fade uniform rides along
  get(group, kind) {
    const k = group.name + '|' + kind;
    let m = this.cache.get(k);
    if (!m) {
      m = DEF[kind]();
      inject(m, group.fade, { ...(GLOWS[kind] || {}), pulse: group.pulse });
      m.userData.kind = kind;
      this.cache.set(k, m);
    }
    return m;
  }
}

// glass: thin walled, reflective by facing, tinted at the rim; fades with its group
export function glassMat(fade, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: '#000000', roughness: 0.05, metalness: 0, transparent: true, opacity: 1,
    depthWrite: false, side: o.side ?? THREE.FrontSide, envMapIntensity: o.env ?? 0.7,
    clearcoat: 0.25, clearcoatRoughness: 0.05, specularIntensity: 0.55, ior: 1.5
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = fade;
    sh.uniforms.uPaint = U.uPaint;
    sh.uniforms.uBase = { value: o.base ?? 0.05 };
    sh.uniforms.uEdge = { value: o.edge ?? 0.55 };
    sh.uniforms.uTint = { value: new THREE.Color(o.tint || '#e2d8ec') };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP2;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP2 = (modelMatrix * vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFade; uniform float uPaint; uniform float uBase; uniform float uEdge; uniform vec3 uTint; varying vec3 vWP2;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        { float fr = pow(1. - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0., 1.), 2.6);
          float paintK = smoothstep(uPaint - 0.16, uPaint + 0.16, vWP2.y);
          // only light reflected off the skin is drawn; the body of the glass is a faint tint by facing
          vec3 c = gl_FragColor.rgb;
          float lum0 = max(c.r, max(c.g, c.b));
          c *= min(1., 1.4 / max(lum0, 1e-4));     // a sharp sun glint stays a glint, not a flare
          float lum = max(c.r, max(c.g, c.b));
          float a = clamp(uBase + uEdge * fr, 0., 0.85);
          vec3 body = uTint * 0.55;
          vec3 outc = body * a + c;
          float A = clamp(a + lum * 0.35, 0., 0.9);
          vec3 clay = vec3(0.7) * 0.42;
          outc = mix(clay, outc, paintK); A = mix(0.42, A, paintK);
          #ifdef CELL_PASS
          // drawn over the cell, in the cell's display values (curve applied to the unpremultiplied colour)
          { vec3 un = outc / max(A, 1e-3);
            un = clamp((un*(2.51*un+0.03))/(un*(2.43*un+0.59)+0.14), 0., 1.);
            un = mix(un*12.92, 1.055*pow(un, vec3(1./2.4)) - 0.055, step(0.0031308, un));
            outc = un * A; }
          #endif
          gl_FragColor = vec4(outc * uFade, A * uFade);
        }`);
  };
  m.premultipliedAlpha = true;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.customProgramCacheKey = () => 'rd-glass' + (o.cell ? '-cell' : '');
  if (o.cell) {
    m.defines = { CELL_PASS: 1 };
    m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.EqualStencilFunc; m.stencilWriteMask = 0;
    m.stencilFail = THREE.KeepStencilOp; m.stencilZFail = THREE.KeepStencilOp; m.stencilZPass = THREE.KeepStencilOp;
  }
  return m;
}

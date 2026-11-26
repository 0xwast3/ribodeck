// render pipeline: MSAA scene target (linear, premultiplied alpha) -> SSAO from depth -> bloom chain
// -> one composite that tone maps, feathers the window and writes premultiplied sRGB onto the paper
import * as THREE from 'three';

const FS_TRI = `
varying vec2 vUv;
void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy,0.,1.); }`;

function fsMat(frag, uniforms, defines = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: FS_TRI, fragmentShader: frag, uniforms, defines,
    depthTest: false, depthWrite: false, glslVersion: THREE.GLSL1
  });
}

const AO_FRAG = `
uniform sampler2D tDepth; uniform vec2 uRes; uniform mat4 uProj; uniform mat4 uProjInv;
uniform float uRadius; uniform float uNear; uniform float uFar;
varying vec2 vUv;
vec3 viewPos(vec2 uv){
  float d = texture2D(tDepth, uv).x;
  vec4 c = vec4(uv*2.-1., d*2.-1., 1.);
  vec4 v = uProjInv * c; return v.xyz / v.w;
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  float d0 = texture2D(tDepth, vUv).x;
  if(d0 >= 0.99999){ gl_FragColor = vec4(1.); return; }
  vec3 P = viewPos(vUv);
  vec2 px = 1./uRes;
  vec3 pr = viewPos(vUv + vec2(px.x,0.)) - P, pl = P - viewPos(vUv - vec2(px.x,0.));
  vec3 pu = viewPos(vUv + vec2(0.,px.y)) - P, pd = P - viewPos(vUv - vec2(0.,px.y));
  vec3 dx = abs(pr.z) < abs(pl.z) ? pr : pl;
  vec3 dy = abs(pu.z) < abs(pd.z) ? pu : pd;
  vec3 N = normalize(cross(dx, dy));
  float rnd = hash(gl_FragCoord.xy) * 6.2831;
  float occ = 0.;
  const int S = 12;
  for(int i = 0; i < S; i++){
    float fi = (float(i) + 0.5) / float(S);
    float a = rnd + fi * 6.2831 * 3.0;
    float r = uRadius * mix(0.12, 1.0, fi*fi);
    // a point on the hemisphere round N, in view space
    vec3 t = normalize(cross(N, abs(N.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.)));
    vec3 b = cross(N, t);
    vec3 dir = normalize(t*cos(a) + b*sin(a) + N*(0.35 + 0.6*fract(fi*7.31)));
    vec3 Q = P + dir * r;
    vec4 q = uProj * vec4(Q, 1.); vec2 quv = q.xy / q.w * 0.5 + 0.5;
    if(quv.x < 0. || quv.y < 0. || quv.x > 1. || quv.y > 1.) continue;
    float sz = viewPos(quv).z;
    float range = smoothstep(0., 1., uRadius / max(1e-4, abs(P.z - sz)));
    occ += step(Q.z + 0.012, sz) * range;
  }
  float ao = 1. - occ / float(S);
  gl_FragColor = vec4(vec3(ao), 1.);
}`;

const BLUR_AO = `
uniform sampler2D tAO; uniform sampler2D tDepth; uniform vec2 uDir; uniform vec2 uRes; uniform mat4 uProjInv;
varying vec2 vUv;
float vz(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 v = uProjInv * vec4(uv*2.-1., d*2.-1., 1.); return v.z/v.w; }
void main(){
  float z0 = vz(vUv); float s = 0., w = 0.;
  for(int i = -4; i <= 4; i++){
    vec2 uv = vUv + uDir * float(i) / uRes;
    float z = vz(uv);
    float k = exp(-float(i*i)/10.) * exp(-abs(z - z0) * 18.);
    s += texture2D(tAO, uv).x * k; w += k;
  }
  gl_FragColor = vec4(vec3(s / max(w, 1e-4)), 1.);
}`;

const BRIGHT = `
uniform sampler2D tSrc; uniform float uThr; varying vec2 vUv;
void main(){
  vec4 c = texture2D(tSrc, vUv);
  vec3 col = c.rgb / max(c.a, 1e-3);
  float l = max(col.r, max(col.g, col.b));
  float k = smoothstep(uThr, uThr + 0.6, l) * c.a;
  gl_FragColor = vec4(col * k, 1.);
}`;

const DOWN = `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 0.25;
  c += texture2D(tSrc, vUv + uTexel*vec2( 1., 1.)).rgb * 0.1875;
  c += texture2D(tSrc, vUv + uTexel*vec2(-1., 1.)).rgb * 0.1875;
  c += texture2D(tSrc, vUv + uTexel*vec2( 1.,-1.)).rgb * 0.1875;
  c += texture2D(tSrc, vUv + uTexel*vec2(-1.,-1.)).rgb * 0.1875;
  gl_FragColor = vec4(c, 1.);
}`;

const UP = `
uniform sampler2D tSrc; uniform sampler2D tPrev; uniform vec2 uTexel; uniform float uMix; varying vec2 vUv;
void main(){
  vec3 c = vec3(0.);
  c += texture2D(tSrc, vUv + uTexel*vec2(-1.,0.)).rgb;
  c += texture2D(tSrc, vUv + uTexel*vec2( 1.,0.)).rgb;
  c += texture2D(tSrc, vUv + uTexel*vec2(0.,-1.)).rgb;
  c += texture2D(tSrc, vUv + uTexel*vec2(0., 1.)).rgb;
  c *= 0.25;
  gl_FragColor = vec4(c + texture2D(tPrev, vUv).rgb * uMix, 1.);
}`;

const CELL_BRIGHT = `uniform sampler2D tSrc; uniform float uThr; varying vec2 vUv;
void main(){ vec4 s = texture2D(tSrc, vUv); float l = max(s.r, max(s.g, s.b)), lo = min(s.r, min(s.g, s.b));
  float sat = (l - lo) / max(l, 1e-3);
  float w = smoothstep(uThr, uThr + 0.34, l * (0.72 + 0.42 * sat));
  vec3 c = mix(vec3(dot(s.rgb, vec3(0.299, 0.587, 0.114))), s.rgb, 1.25);
  gl_FragColor = vec4(max(c, 0.) * w, 1.); }`;
const CELL_BLUR = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main(){ vec3 c = texture2D(tSrc, vUv).rgb * 0.2270;
  c += (texture2D(tSrc, vUv + uDir*1.3846).rgb + texture2D(tSrc, vUv - uDir*1.3846).rgb) * 0.3162;
  c += (texture2D(tSrc, vUv + uDir*3.2308).rgb + texture2D(tSrc, vUv - uDir*3.2308).rgb) * 0.0703;
  gl_FragColor = vec4(c, 1.); }`;
const CELL_DOWN = `uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
void main(){ vec3 c = texture2D(tSrc, vUv + uPx*vec2(-.5,-.5)).rgb + texture2D(tSrc, vUv + uPx*vec2(.5,-.5)).rgb
  + texture2D(tSrc, vUv + uPx*vec2(-.5,.5)).rgb + texture2D(tSrc, vUv + uPx*vec2(.5,.5)).rgb;
  gl_FragColor = vec4(c*.25, 1.); }`;

const COMPOSITE = `
uniform sampler2D tScene; uniform sampler2D tAO; uniform sampler2D tCell;
uniform sampler2D tB0; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3; uniform sampler2D tB4;
uniform float uAO; uniform float uExposure; uniform float uWindow; uniform vec2 uRes; uniform float uAspect;
uniform float uSat; uniform float uCon; uniform float uBloom; uniform float uScan; uniform float uScanW; uniform float uTime;
uniform float uFlash; uniform vec3 uFlashC; uniform float uPaintV; uniform float uPaintOn;
uniform float uHA; uniform float uHB; uniform float uLift;
varying vec2 vUv;
PALGLSL
vec3 rgb2hsv(vec3 c){
  vec4 K = vec4(0., -1./3., 2./3., -1.);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.*d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1., 2./3., 1./3.))*6. - 3.); return c.z * mix(vec3(1.), clamp(p - 1., 0., 1.), c.y); }
// the cell was drawn lime and blue: the lime side turns red (uHA), the blue side turns to the second hue (uHB),
// the hot cores keep their brightness by going a little white, the way a red neon tube does
vec3 recolor(vec3 c){
  vec3 h = rgb2hsv(max(c, 0.));
  float t = smoothstep(0.36, 0.48, h.x);
  float ha = uHA + (h.x - 0.25) * 0.22;
  float hb = uHB + (h.x - 0.56) * 0.3;
  vec3 n = hsv2rgb(vec3(fract(mix(ha, hb, t)), h.y, h.z));
  vec3 Y = vec3(0.2126, 0.7152, 0.0722);
  float lo = dot(c, Y), ln = dot(n, Y);
  return mix(n, vec3(h.z), clamp((lo - ln) / max(h.z - ln, 1e-4), 0., 1.) * uLift);
}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0., 1.); }
vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - 0.055, step(0.0031308, c)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  // the instrument: linear light, ambient occlusion, a filmic curve, sRGB
  vec4 s = texture2D(tScene, vUv);
  float ao = mix(1., texture2D(tAO, vUv).x, uAO);
  float a = clamp(s.a, 0., 1.);
  vec3 col = s.rgb / max(a, 1e-4);
  col *= mix(1., ao, smoothstep(0.2, 0.9, a));
  vec3 srgb = toSRGB(aces(col * uExposure));
  vec2 q = vUv - 0.5; q.x *= uAspect;
  vec2 e = vec2(0.5*uAspect, 0.5) - abs(q);
  float win = mix(1., smoothstep(0., 0.16, min(e.x, e.y)), uWindow);
  vec3 under = mix(vec3(1.), srgb, a * win);
  // the cell: its own pass, graded as prism-cell grades it (saturation, a soft contrast curve, a neon halo)
  vec4 c = texture2D(tCell, vUv);
  c.rgb = recolor(c.rgb);
  float am = clamp(c.a, 0., 1.) * win;
  float sl = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 sc = max(mix(vec3(sl), c.rgb, uSat), 0.);
  vec3 sk = clamp(sc, 0., 1.);
  sc = mix(sc, sk*sk*(3. - 2.*sk) + (sc - sk), uCon);
  // before the paint reaches it the cell is clay, like every other part
  float paintK = mix(1., smoothstep(uPaintV - 0.015, uPaintV + 0.015, vUv.y), uPaintOn);
  float L = dot(sc, vec3(0.299, 0.587, 0.114));
  sc = mix(vec3(0.62 + 0.3 * L) * c.a, sc, paintK);
  sc *= win;
  vec3 b = texture2D(tB0, vUv).rgb*0.35 + texture2D(tB1, vUv).rgb*0.45 + texture2D(tB2, vUv).rgb*0.55 + texture2D(tB3, vUv).rgb*0.6 + texture2D(tB4, vUv).rgb*0.6;
  b = recolor(b) * win * paintK;
  float bl = max(b.r, max(b.g, b.b));
  vec3 hue = b / max(bl, 1e-3);
  under = mix(under, mix(vec3(1.), hue, 0.7), clamp(bl * uBloom * 0.75, 0., 0.42));
  vec3 outc = sc + under * (1. - am);
  outc = 1. - (1. - outc) * (1. - clamp(b * uBloom, 0., 1.) * (0.34 - 0.2 * am));
  // the scan: a line crosses every five seconds, the cell behind it runs through the gradient
  float m = am;
  if(uScan > -1.){
    float dd = (uScan - vUv.x) * uRes.x / uRes.y;
    float wake = dd > 0. ? exp(-dd / uScanW) : 0.;
    vec3 pc = recolor(pal(fract(vUv.y * 0.9 + dd * 2.2 + uTime * 0.060606)));
    float Lc = dot(outc, vec3(0.299, 0.587, 0.114));
    outc = mix(outc, mix(outc, pc * (0.25 + 1.2 * Lc), 0.75), wake * m * 0.9 * paintK);
    float core = exp(-pow((vUv.x - uScan) * uRes.x / 2.2, 2.));
    float glowL = exp(-pow((vUv.x - uScan) * uRes.x / 18., 2.));
    vec3 lc = recolor(pal(fract(vUv.y * 1.3 - uTime * 0.242424)));
    outc = 1. - (1. - outc) * (1. - clamp(lc * (core * 0.95 + glowL * 0.35) * (0.12 + 0.88 * m), 0., 1.) * paintK);
    vec2 gg = floor(gl_FragCoord.xy / 3.);
    float hs = hash(gg + floor(uTime * 24.));
    outc += pc * step(0.985, hs) * exp(-abs(dd) * 40.) * m * 1.4 * paintK;
  }
  outc = 1. - (1. - outc) * (1. - clamp(recolor(uFlashC) * uFlash * 0.22, 0., 1.));
  outc += (hash(gl_FragCoord.xy) - 0.5) / 255.;
  gl_FragColor = vec4(outc, 1.);
}`;

export class Pipeline {
  constructor(renderer, palGLSL) {
    this.r = renderer;
    this.msaa = 4; this.aoOn = true; this.bloomOn = true;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.tri = new THREE.Mesh(g, null); this.tri.frustumCulled = false;
    this.mAO = fsMat(AO_FRAG, { tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uRadius: { value: 0.18 }, uNear: { value: 1 }, uFar: { value: 100 } });
    this.mBlur = fsMat(BLUR_AO, { tAO: { value: null }, tDepth: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2() }, uProjInv: { value: new THREE.Matrix4() } });
    this.mBright = fsMat(BRIGHT, { tSrc: { value: null }, uThr: { value: 1.05 } });
    this.mDown = fsMat(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.mUp = fsMat(UP, { tSrc: { value: null }, tPrev: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 1 } });
    this.mComp = fsMat(COMPOSITE.replace('PALGLSL', palGLSL), {
      tScene: { value: null }, tAO: { value: null }, tCell: { value: null },
      tB0: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, tB4: { value: null },
      uAO: { value: 1 }, uExposure: { value: 1 }, uWindow: { value: 0 }, uRes: { value: new THREE.Vector2() }, uAspect: { value: 1 },
      uHA: { value: 0.99 }, uHB: { value: 0.75 }, uLift: { value: 0.25 }, uSat: { value: 1.4 }, uCon: { value: 0.36 }, uBloom: { value: 0.4 }, uScan: { value: -9 }, uScanW: { value: 0.15 }, uTime: { value: 0 },
      uFlash: { value: 0 }, uFlashC: { value: new THREE.Color(1, 1, 1) }, uPaintV: { value: -1 }, uPaintOn: { value: 0 }
    });
    this.mComp.blending = THREE.NoBlending;
    this.cBright = fsMat(CELL_BRIGHT, { tSrc: { value: null }, uThr: { value: 0.66 } });
    this.cBlur = fsMat(CELL_BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.cDown = fsMat(CELL_DOWN, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.w = 0; this.h = 0;
  }
  setSize(w, h) {
    if (w === this.w && h === this.h && this.rtScene && this.rtScene.samples === this.msaa) return;
    this.w = w; this.h = h;
    const dispose = (rt) => rt && rt.dispose();
    dispose(this.rtScene); dispose(this.rtAO); dispose(this.rtAO2); dispose(this.rtCell);
    (this.lv || []).forEach(([x, y]) => { dispose(x); dispose(y); });
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    this.rtScene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.msaa, depthTexture: dt, depthBuffer: true });
    this.rtScene.resolveDepthBuffer = true;
    const hw = Math.max(1, Math.round(w / 2)), hh = Math.max(1, Math.round(h / 2));
    this.rtAO = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.rtAO2 = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.rtCell = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.msaa, depthBuffer: true, stencilBuffer: true });
    this.lv = [];
    let bw = w, bh = h;
    for (let i = 0; i < 5; i++) {
      bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1);
      const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      this.lv.push([new THREE.WebGLRenderTarget(bw, bh, o), new THREE.WebGLRenderTarget(bw, bh, o)]);
    }
  }
  pass(mat, target) {
    this.tri.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.tri, this.cam);
  }
  render(scene, cellScene, camera, o) {
    const r = this.r;
    r.autoClear = false;
    // 1 · the instrument, glass included
    r.shadowMap.needsUpdate = true;
    camera.layers.set(0); camera.layers.enable(1);
    r.setRenderTarget(this.rtScene);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    r.render(scene, camera);
    const aoK = this.aoOn ? (o.ao ?? 1) : 0;
    if (aoK > 0.01) {
      const u = this.mAO.uniforms;
      u.tDepth.value = this.rtScene.depthTexture;
      u.uRes.value.set(this.rtAO.width, this.rtAO.height);
      u.uProj.value.copy(camera.projectionMatrix);
      u.uProjInv.value.copy(camera.projectionMatrixInverse);
      u.uRadius.value = o.aoRadius ?? 0.2;
      this.pass(this.mAO, this.rtAO);
      const b = this.mBlur.uniforms;
      b.tDepth.value = this.rtScene.depthTexture; b.uProjInv.value.copy(camera.projectionMatrixInverse);
      b.uRes.value.set(this.rtAO.width, this.rtAO.height);
      b.tAO.value = this.rtAO.texture; b.uDir.value.set(1, 0); this.pass(this.mBlur, this.rtAO2);
      b.tAO.value = this.rtAO2.texture; b.uDir.value.set(0, 1); this.pass(this.mBlur, this.rtAO);
    }
    // 2 · the cell: the instrument's depth first so struts and probes still cover it, then the cell,
    //     then the glass again but only where the cell was drawn (stencil), so it sits behind the glass
    r.setRenderTarget(this.rtCell);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    if (o.cellOn) {
      camera.layers.set(3);
      scene.overrideMaterial = this.depthOnly;
      r.render(scene, camera);
      scene.overrideMaterial = null;
      camera.layers.set(0);
      r.render(cellScene, camera);
      camera.layers.set(2);
      r.render(scene, camera);
    }
    camera.layers.set(0); camera.layers.enable(1);
    // 3 · the cell's bloom, as prism-cell builds it
    this.cBright.uniforms.tSrc.value = this.rtCell.texture;
    this.pass(this.cBright, this.lv[0][0]);
    let prev = this.lv[0][0];
    this.lv.forEach(([A, B], i) => {
      if (i > 0) { this.cDown.uniforms.tSrc.value = prev.texture; this.cDown.uniforms.uPx.value.set(1 / prev.width, 1 / prev.height); this.pass(this.cDown, A); }
      this.cBlur.uniforms.tSrc.value = A.texture; this.cBlur.uniforms.uDir.value.set(1 / A.width, 0); this.pass(this.cBlur, B);
      this.cBlur.uniforms.tSrc.value = B.texture; this.cBlur.uniforms.uDir.value.set(0, 1 / A.height); this.pass(this.cBlur, A);
      prev = A;
    });
    // 4 · one composite onto the paper
    const c = this.mComp.uniforms;
    c.tScene.value = this.rtScene.texture;
    c.tAO.value = this.rtAO.texture;
    c.tCell.value = this.rtCell.texture;
    this.lv.forEach(([A], i) => { c['tB' + i].value = A.texture; });
    c.uAO.value = aoK > 0.01 ? aoK : 0;
    c.uExposure.value = o.exposure ?? 1;
    c.uWindow.value = o.window ?? 0;
    c.uRes.value.set(this.w, this.h);
    c.uAspect.value = this.w / this.h;
    c.uBloom.value = o.cellBloom ?? 0.4;
    c.uScan.value = o.scan ?? -9;
    c.uTime.value = o.time ?? 0;
    c.uFlash.value = o.flash ?? 0;
    if (o.flashC) c.uFlashC.value.setRGB(o.flashC[0], o.flashC[1], o.flashC[2]);
    c.uPaintV.value = o.paintV ?? -1;
    c.uPaintOn.value = o.paintOn ?? 0;
    r.setRenderTarget(null);
    r.setClearColor(0xffffff, 1);
    r.clear(true, true, true);
    this.tri.material = this.mComp;
    r.render(this.tri, this.cam);
  }
}

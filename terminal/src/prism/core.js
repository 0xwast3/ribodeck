// the cell from prism-cell, ported as it is: its geometry, its shaders, its story clock.
// the only change is the outline: one radius all round instead of a rounded triangle
import * as THREE from 'three';
const $t = THREE.Matrix4, Ae = THREE.ShaderMaterial, An = THREE.CatmullRomCurve3, As = THREE.QuadraticBezierCurve3,
  Ee = THREE.BufferGeometry, En = THREE.Group, Le = THREE.Quaternion, Mo = THREE.TorusGeometry, Nt = THREE.Color,
  On = THREE.SphereGeometry, Tn = THREE.InstancedBufferAttribute, Ts = THREE.LineSegments, U = THREE.Vector3,
  ar = THREE.OrthographicCamera, bo = THREE.InstancedBufferGeometry, cn = THREE.WebGLRenderTarget, cr = THREE.Points,
  ee = THREE.Mesh, ki = THREE.TubeGeometry, lr = THREE.LineBasicMaterial, lt = THREE.Vector2, oe = THREE.Float32BufferAttribute,
  ti = THREE.InstancedMesh, ur = THREE.CapsuleGeometry, ve = THREE.BufferAttribute, vi = THREE.IcosahedronGeometry,
  wn = THREE.PlaneGeometry, ws = THREE.Scene;
const Fn = 0, Xe = 1, We = 2, Jn = 1, Xl = 5, Un = 100, ql = 200, Eo = 201, ir = 204, _i = 1016, gn = 1009, on = 1006, yi = 35048;
export const CELL_R = 0.82, CELL_IN = 0.6;
var Gi = [
  [0, "#D8FF2E"],
  [.12, "#B8FF14"],
  [.22, "#94FF1C"],
  [.3, "#6CFF34"],
  [.38, "#46FF66"],
  [.47, "#2AF7A0"],
  [.56, "#1EEBD0"],
  [.64, "#20D6F4"],
  [.78, "#2CB8FF"],
  [.88, "#3A9CFF"],
  [1, "#4C88FF"]
 ],
 Gt = {
  gold: 0,
  orange: .12,
  coral: .22,
  red: .3,
  rose: .38,
  violet: .47,
  indigo: .56,
  blue: .64,
  steel: .78,
  teal: .88,
  green: 1
 },
 Co = i => [1, 3, 5].map(t => parseInt(i.slice(t, t + 2), 16) / 255);

function ag([i, t, e]) {
 let n = Math.max(i, t, e),
  s = Math.min(i, t, e),
  r = (n + s) / 2;
 if (n === s) return [0, 0, r];
 let o = n - s,
  a = r > .5 ? o / (2 - n - s) : o / (n + s);
 return [(n === i ? (t - e) / o + (t < e ? 6 : 0) : n === t ? (e - i) / o + 2 : (i - t) / o + 4) / 6, a, r]
}

function lg([i, t, e]) {
 let n = s => {
  let r = (s + i * 12) % 12,
   o = t * Math.min(e, 1 - e);
  return e - o * Math.max(-1, Math.min(r - 3, 9 - r, 1))
 };
 return [n(0), n(8), n(4)]
}

function sc(i, t = 1.32, e = .62) {
 let [n, s, r] = ag(Co(i));
 return lg([n, Math.min(.94, Math.max(s * t, e)), r])
}

function Re(i, t = 1) {
 i = Math.max(0, Math.min(1, i));
 for (let e = 1; e < Gi.length; e++)
  if (i <= Gi[e][0]) {
   let [n, s] = Gi[e - 1], [r, o] = Gi[e], a = (i - n) / (r - n), l = t === 1 ? Co(s) : sc(s, t), c = t === 1 ? Co(o) : sc(o, t);
   return l.map((h, u) => h + (c[u] - h) * a)
  } return Co(Gi[Gi.length - 1][1])
}

function Yh(i = 1.32) {
 let t = Gi.map(([s, r]) => [s, sc(r, i)]),
  e = s => s.toFixed(4),
  n = `vec3 pal(float t){ t=clamp(t,0.,1.); vec3 c=vec3(${t[0][1].map(e).join(",")});
`;
 for (let s = 1; s < t.length; s++) n += ` c=mix(c,vec3(${t[s][1].map(e).join(",")}),clamp((t-${e(t[s-1][0])})/${e(t[s][0]-t[s-1][0])},0.,1.));
`;
 return n + ` return c; }
`
}
var rc = `
float hash1(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash1(i),hash1(i+vec3(1,0,0)),f.x),mix(hash1(i+vec3(0,1,0)),hash1(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash1(i+vec3(0,0,1)),hash1(i+vec3(1,0,1)),f.x),mix(hash1(i+vec3(0,1,1)),hash1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
float ridge3(vec3 p){ float n=noise3(p)*2.-1.; return 1.-abs(n); }
`,
 Ps = Yh(1.32),
 Zh = `
uniform float uTime;
uniform vec4 uCut;
uniform vec3 uCenter;
uniform vec3 uCam;
uniform vec3 uL1;
uniform vec3 uL2;
uniform float uNeon;
// the opening faces the camera; it is shallower at the bottom, where the reference shows a wider lip
// the window faces the camera: one flat cut through the pillow of the triangle
float cutW(vec3 d){ return uCut.w; }
bool cutAway(vec3 w){ vec3 d = w - uCenter; return dot(d, uCut.xyz) > cutW(d); }
// a shimmer that closes on itself every loop for a whole-number k (the story clock runs 33 units in 25 s)
float shim(float k, float ph){ return 0.5 + 0.5*sin(uTime*0.19039955*k + ph); }
vec3 tint(vec3 c, float k){ return mix(c, vec3(1.), k); }
`,
 Jh = `
vec3 instNormal(mat4 m, vec3 n){
  vec3 s2 = vec3(dot(m[0].xyz,m[0].xyz), dot(m[1].xyz,m[1].xyz), dot(m[2].xyz,m[2].xyz));
  return normalize(mat3(m) * (n / s2));
}
`;

function ac(i) {
 return function() {
  i |= 0, i = i + 1831565813 | 0;
  let t = Math.imul(i ^ i >>> 15, 1 | i);
  return t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t, ((t ^ t >>> 14) >>> 0) / 4294967296
 }
}
var It = (i, t, e) => new U(i, t, e),
 Mi = Math.PI * 2;

function cg(i, t, e) {
 let n = Math.imul(i, 374761393) + Math.imul(t, 668265263) + Math.imul(e, 2147483647);
 return n = Math.imul(n ^ n >>> 13, 1274126177), ((n ^ n >>> 16) >>> 0) / 4294967296
}

function Wi(i, t, e) {
 let n = Math.floor(i),
  s = Math.floor(t),
  r = Math.floor(e),
  o = d => d * d * (3 - 2 * d),
  a = o(i - n),
  l = o(t - s),
  c = o(e - r),
  h = (d, f, g) => d + (f - d) * g,
  u = (d, f, g) => cg(n + d, s + f, r + g);
 return h(h(h(u(0, 0, 0), u(1, 0, 0), a), h(u(0, 1, 0), u(1, 1, 0), a), l), h(h(u(0, 0, 1), u(1, 0, 1), a), h(u(0, 1, 1), u(1, 1, 1), a), l), c)
}
var hg = (i, t, e) => Wi(i, t, e) * .55 + Wi(i * 2.1, t * 2.1, e * 2.1) * .3 + Wi(i * 4.3, t * 4.3, e * 4.3) * .15,
 zn = (i, t = 1.32) => new Nt(...Re(i, t)),
 Bn = i => new Nt(i[0], i[1], i[2]),
 lc = rc + Jh + `uniform float uTime;
// one slow displacement field, the same in every shader: neighbours drift together, distant parts against each other
vec3 wob(vec3 p){ float W = 0.19039955;
  return vec3(sin(uTime*W*3. + p.y*9. + p.z*5.), sin(uTime*W*4. + p.z*8. + p.x*6. + 1.3), sin(uTime*W*5. + p.x*7. + p.y*4. + 2.1))*0.010; }
`,
 ug = lc + `
varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec2 vUv; varying vec3 vC;
#ifdef EXTRA
attribute vec4 aP; varying vec4 vP;
#endif
#ifdef WOBBLE
uniform float uWobK;
#endif
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  vec3 pos = position;
  #ifdef WAVE
  pos += normal * (0.0045*sin(uv.x*22. - uTime*0.19039955*9. + uv.y*6.2832) + 0.0025*sin(uv.x*51. + uTime*0.19039955*14.));
  #endif
  #ifdef WOBBLE
  pos += wob(position)*uWobK;
  #endif
  vec4 w = m * vec4(pos,1.);
  #ifdef JIGGLE
  w.xyz += vec3(sin(uTime*0.19039955*7. + aP.y*40.), cos(uTime*0.19039955*9. + aP.y*31.), sin(uTime*0.19039955*11. + aP.y*17.))*0.0016;
  #endif
  vW = w.xyz; vL = position; vUv = uv; vN = instNormal(m, normal);
  vC = vec3(1.);
  #ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
  #endif
  #ifdef EXTRA
  vP = aP;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

function Xi(i) {
 return i.blending = Xl, i.blendEquation = Un, i.blendSrc = ir, i.blendDst = Eo, i.blendEquationAlpha = Un, i.blendSrcAlpha = ql, i.blendDstAlpha = Eo, i
}
var dg = `varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec2 vUv; varying vec3 vC;
`;

function Ie(i, t, e = {}, n = {}) {
 return new Ae({
  vertexShader: (n.extra ? `#define EXTRA
` : "") + (n.wave ? `#define WAVE
` : "") + (n.wobble ? `#define WOBBLE
` : "") + (n.jiggle ? `#define JIGGLE
` : "") + ug,
  fragmentShader: (n.extra ? `#define EXTRA
varying vec4 vP;
` : "") + gg + dg + t,
  uniforms: {
   ...i,
   ...e,
   ...n.wobble ? {
    uWobK: {
     value: n.wobble
    }
   } : {}
  },
  transparent: !!n.transparent,
  depthWrite: n.depthWrite !== void 0 ? n.depthWrite : !n.transparent,
  side: n.side || Fn,
  blending: n.blending || Jn
 })
}
var we = It(0, -.2, 0),
 fg = .64,
 $h = 7,
 cc = CELL_R,
 Qh = [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6];

function hc(i) {
 return CELL_R;
 let t = 0;
 for (let e of Qh) {
  let n = Math.cos(i - e);
  n > 0 && (t += Math.pow(n, $h))
 }
 return fg / Math.pow(t, 1 / $h)
}

function Io(i, t, e = 1, n = !1) {
 let s = hc(i) * t * e,
  r = cc * e * Math.sqrt(Math.max(0, 1 - t * t));
 return It(we.x + Math.cos(i) * s, we.y + Math.sin(i) * s, n ? -r : r)
}

function Kh(i, t, e, n = 0, s = 0) {
 let r = new On(1, i, t),
  o = r.attributes.position;
 for (let a = 0; a < o.count; a++) {
  let l = o.getX(a),
   c = o.getY(a),
   h = o.getZ(a),
   u = n ? 1 + (hg(l * 3 + s, c * 3, h * 3) - .5) * n : 1,
   d = hc(Math.atan2(c, l)) * e * u;
  o.setXYZ(a, we.x + l * d, we.y + c * d, h * cc * e * u)
 }
 return r.computeVertexNormals(), r
}
var pg = .44,
 mg = Qh.map(i => [Math.cos(i), Math.sin(i)]),
 Po = (i, t, e = 0) => Math.hypot(i - we.x, t - we.y) < CELL_IN - e,
 Wt = {
  lime: [.72, 1, .06],
  acid: [.56, 1, .1],
  leaf: [.36, .86, .1],
  mint: [.3, 1, .62],
  aqua: [.12, .92, .88],
  sky: [.4, .86, 1],
  blue: [.16, .66, 1],
  deep: [.1, .42, .96],
  ice: [.72, .95, 1]
 },
 gg = rc + Ps + Zh + `
// the triangle's radius by angle round its centre
float triR(float a){ return ${CELL_R.toFixed(4)};
  float s = pow(max(0., cos(a + 1.5708)), 7.) + pow(max(0., cos(a - 0.5236)), 7.) + pow(max(0., cos(a - 2.618)), 7.);
  return 0.64/pow(s, 1./7.);
}
const vec3 LIME = vec3(0.72, 1.0, 0.06);
const vec3 SKY = vec3(0.16, 0.74, 1.0);
// lime and blue flowing into each other: k is 0 for lime, 1 for blue
vec3 limeBlue(float k){ return mix(LIME, SKY, smoothstep(0.08, 0.92, k)); }
float spec(vec3 N, vec3 V, vec3 L, float p){ return pow(max(dot(N, normalize(L+V)),0.), p); }
float envBox(vec3 R){
  float a = smoothstep(0.80, 0.97, dot(R, normalize(vec3(-0.55,0.62,0.55))));
  float b = smoothstep(0.88, 0.99, dot(R, normalize(vec3(0.75,0.30,0.55))))*0.55;
  float c = smoothstep(0.45, 0.95, R.y)*0.22;
  float d = smoothstep(0.93, 0.995, dot(R, normalize(vec3(-0.9,-0.1,0.4))))*0.5;
  return a + b + c + d;
}
`,
 vg = `
uniform float uLayer; uniform vec3 uFuse; uniform float uFuseK;
void main(){
  if(cutAway(vW)) discard;
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN);
  float ndv = clamp(dot(N,V),0.,1.), e = 1. - ndv;
  vec3 q = vL - vec3(0., -0.2, 0.);
  float ang = atan(q.y, q.x), s = length(q.xy)/triR(ang);
  float fl = uTime*0.19039955;
  vec3 dr1 = vec3(sin(fl*2.), cos(fl*3.), sin(fl*4.))*0.45;
  float n1 = noise3(q*3.2 + dr1 + uLayer*5.);
  // three bands of each colour round the triangle, flowing one way, warped by slow noise
  float band = 0.5 + 0.5*sin(ang*3. - fl*(3. + uLayer*2.) + s*7. + n1*3.2 + uLayer*1.7);
  float band2 = 0.5 + 0.5*sin(ang*7. + fl*5. - s*11. + n1*2. + uLayer*3.);
  vec3 base = limeBlue(band*0.8 + band2*0.2);
  // glass depth: the rim body is deeper toward its inner lip, bright at the outer edge
  float depth = smoothstep(0.62, 1.0, s);
  vec3 col = base*(0.42 + 0.5*depth + 0.25*e);
  float streak = smoothstep(0.78, 1., sin(ang*22. + n1*8. + s*14. + uLayer*5. - fl*(8. + uLayer*4.)));
  col += tint(base,0.3)*streak*0.22;
  // fine white web over the glass, with dots strung on it
  float web = smoothstep(0.972, 0.996, ridge3(q*13. + uLayer*7. + dr1*0.4));
  col += mix(tint(base,0.5), vec3(1.), 0.4)*web*0.3;
  float h = hash1(floor(vW*190.));
  col += tint(base,0.6)*step(0.986,h)*(0.25 + 0.4*shim(7., h*40.));
  vec3 R = reflect(-V, N);
  float env = smoothstep(0.25, 1.0, envBox(R));
  col += tint(base,0.7)*env*(0.12 + 0.4*pow(e,1.5));
  float s1 = spec(N,V,uL1,160.), s2 = spec(N,V,uL2,50.);
  col += tint(base,0.9)*(s1*1.4 + s2*0.35);
  float na = fl*2.;
  float caus = pow(ridge3(q*5.5 + vec3(sin(na), cos(na), sin(na*2.))*0.7 + uLayer*9.), 9.);
  col += tint(base,0.25)*caus*0.25*uNeon;
  col += base*pow(e,1.6)*0.22*(0.55 + 0.45*shim(4., ang*2. + uLayer*2.))*uNeon;
  col += pal(fract(e*0.8 + uTime*3./33. + ang*0.16 + uLayer*0.2))*pow(e,2.6)*0.2*uNeon;
  col += tint(pal(0.0),0.35)*uFuseK*smoothstep(0.16,0.0,length(vW - uFuse));
  float aw = fl*2. + uLayer*1.2;
  float dA = abs(mod(ang - aw + 3.14159, 6.28318) - 3.14159);
  float wv = exp(-dA*dA*4.);
  col += tint(base,0.35)*wv*0.3;
  float sp = dot(vW.xy, vec2(0.8, 0.6)), sc = fract(uTime*3./33.)*5. - 2.5;
  float sheen = exp(-pow((sp - sc)*8., 2.));
  col += tint(base,0.55)*sheen*0.22;
  float ring = smoothstep(0.02, 0.0, abs(length(vW - uFuse) - 0.25*(1. - uFuseK) - 0.02))*uFuseK;
  col += tint(pal(0.05),0.5)*ring*1.5;
  float a = uLayer < 0.25 ? 1. : mix(0.05, 0.42, pow(e,1.6)) + streak*0.1 + web*0.15 + env*0.25 + s1*0.5 + sheen*0.12 + ring*0.4;
  gl_FragColor = vec4(col, clamp(a,0.,1.));
}`,
 _g = `
uniform vec3 uFuse; uniform float uFuseK;
void main(){
  if(cutAway(vW)) discard;
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  float ndv = clamp(dot(N,V),0.,1.), e = 1. - ndv;
  float fl = uTime*0.19039955;
  vec3 base = limeBlue(vP.z + 0.28*sin(fl*(2. + vP.w) + vUv.x*6.2832 + vP.x*9.));
  float edge = pow(0.5 + 0.5*cos(vUv.y*12.566), 3.);
  vec3 col = mix(base*0.55, tint(base,0.12)*1.1, smoothstep(0.1,0.85,e));
  col = mix(col, tint(base,0.4), edge*0.3);
  float fib = smoothstep(0.9, 1., sin(vUv.x*90.*vP.y + 5.*fbm3(vW*7.) + vUv.y*6.2832));
  col += tint(base,0.6)*fib*0.2;
  float run = exp(-pow((fract(vUv.x*1.3 - uTime*3./33. + vP.x) - .5)*9., 2.));
  col += tint(base,0.5)*run*0.35*uNeon;
  float s1 = spec(N,V,uL1,120.), s2 = spec(N,V,uL2,40.);
  col += tint(base,0.92)*(s1*1.3 + s2*0.35);
  col += tint(base,0.7)*smoothstep(0.3,1.,envBox(reflect(-V,N)))*0.35;
  float h = hash1(floor(vW*210.));
  col += vec3(1.)*step(0.987,h)*0.45;
  col += pal(fract(e*0.85 + uTime*2./33. + vP.x))*pow(e,2.6)*0.16*uNeon;
  col += base*(0.05 + 0.22*pow(e,2.))*(0.5 + 0.5*shim(5., vUv.x*9. + vP.x*20.))*uNeon;
  col += tint(pal(0.0),0.35)*uFuseK*smoothstep(0.16,0.0,length(vW - uFuse));
  float a = mix(0.5, 0.96, pow(e,1.2)) + s1*0.5 + edge*0.1 + fib*0.1;
  gl_FragColor = vec4(col, clamp(a,0.,1.));
}`,
 xg = `
uniform vec3 uFuse; uniform float uFuseK;
void main(){
  if(cutAway(vW)) discard;
  vec3 d = normalize(vL - vec3(0., -0.2, 0.));
  float fw = uTime*0.19039955;
  vec3 dr1 = vec3(sin(fw*2.), cos(fw*3.), sin(fw*4.))*0.35, dr2 = vec3(cos(fw*3.), sin(fw*2.), cos(fw*5.))*0.45;
  float g = noise3(d*3.2 + 1.);
  vec3 col = mix(vec3(0.008,0.02,0.07), vec3(0.01,0.07,0.08), g);
  col *= 0.65 + 1.0*noise3(d*8. + dr1*0.2);
  float f1 = pow(ridge3(d*7. + dr1), 12.), f2 = pow(ridge3(d*14. + 5. - dr2), 16.), f3 = pow(ridge3(d*26. + 11. + dr1*0.8), 20.);
  float bp = 0.55 + 0.9*shim(6., d.x*5. + d.y*3.), bq = 0.55 + 0.9*shim(4., d.y*6. - d.x*2.);
  col += vec3(0.10,0.55,1.0)*f1*0.6*mix(1., bp, uNeon);
  col += vec3(0.45,0.85,0.08)*f2*0.5*mix(1., bq, uNeon);
  col += vec3(0.15,0.85,0.8)*f3*0.3*mix(1., bq, uNeon);
  float ch = pow(ridge3(d*17. + 9. - dr2*0.6), 18.) + 0.8*pow(ridge3(d*29. + 4. + dr1*0.5), 20.);
  float bd = smoothstep(0.5, 0.85, noise3(d*150.));
  col += vec3(0.62,1.0,0.06)*ch*(0.35 + 1.8*bd)*mix(1., bp, uNeon*0.6);
  float net = pow(ridge3(d*48. + dr2*0.3), 26.);
  col += vec3(0.16,0.55,0.8)*net*0.5;
  float h = hash1(floor(d*240.));
  col += vec3(0.8,1.,0.4)*step(0.986,h)*0.6;
  float h2 = hash1(floor(d*90.)+7.);
  col += vec3(0.5,0.85,1.)*step(0.993,h2)*0.5;
  float fd = length(vW - uFuse);
  col += mix(pal(0.05), pal(0.22), smoothstep(0.02, 0.14, fd))*uFuseK*smoothstep(0.17, 0.0, fd)*1.3;
  col += tint(pal(0.05),0.4)*uFuseK*smoothstep(0.012,0.0,abs(fd - 0.05 - 0.08*(1.-uFuseK)))*0.8;
  gl_FragColor = vec4(col, 1.);
}`,
 ei = `
uniform vec3 uColor; uniform vec2 uA; uniform float uGlow; uniform float uFlash; uniform float uUseInst;
void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  float ndv = clamp(dot(N,V),0.,1.), e = 1. - ndv;
  vec3 c = mix(uColor, vC, uUseInst);
  vec3 col = mix(c*0.5, c*1.12, smoothstep(0.,1.,e));
  col = mix(col, tint(c,0.35), pow(e,5.));
  float s1 = spec(N,V,uL1,140.), s2 = spec(N,V,uL2,40.);
  col += tint(c,0.92)*(s1*1.6 + s2*0.5);
  col += tint(c,0.8)*smoothstep(0.3,1.,envBox(reflect(-V,N)))*0.7;
  col += c*uGlow + tint(c,0.8)*uFlash;
  float nk = 0.45 + 0.55*shim(6., dot(vW, vec3(9.,7.,5.)));
  col += pal(fract(e*0.85 + uTime*2./33. + dot(vW, vec3(2.,1.5,1.))))*pow(e,2.6)*0.24*uNeon;
  col += c*(0.06 + 0.34*pow(e,2.))*nk*uNeon;
  float a = mix(uA.x, uA.y, pow(e,2.2)) + s1*0.8 + uFlash*0.4 + 0.05*nk*uNeon;
  gl_FragColor = vec4(col, clamp(a,0.,1.));
}`,
 yg = `
uniform float uGlow; uniform float uPore;
void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  float ndv = clamp(dot(N,V),0.,1.), e = 1. - ndv;
  vec3 p = normalize(vL);
  float fl = uTime*0.19039955;
  vec3 dr = vec3(sin(fl), cos(fl), sin(fl*2.))*0.5;
  vec3 c = mix(vec3(0.08,0.48,1.0), vec3(0.30,0.86,1.0), smoothstep(0.25,0.8,noise3(p*3. + dr*0.3)));
  float net = pow(ridge3(p*9. + dr), 14.) + 0.8*pow(ridge3(p*18. + 3. - dr), 16.) + 0.6*pow(ridge3(p*34. + 7. + dr*2.), 18.);
  net *= 0.8 + 0.4*sin(fl*6. + p.x*4.);
  vec3 col = mix(c*0.4, c*0.95, e);
  col += mix(vec3(0.6,1.0,0.1), vec3(0.85,1.0,0.5), net)*net*0.9;
  col = mix(col, tint(c,0.4), pow(e,4.));
  col += tint(c,0.9)*spec(N,V,uL1,90.)*1.1;
  col += c*uGlow;
  col += vec3(0.7,1.0,0.2)*net*(0.2 + 0.4*shim(7., p.y*5. + p.x*3.))*uNeon;
  col += c*pow(e,2.)*0.3*(0.6 + 0.4*shim(3., 0.))*uNeon;
  float a = mix(0.32, 0.92, pow(e,1.5)) + net*0.45;
  gl_FragColor = vec4(col, clamp(a,0.,1.));
}`,
 Mg = `
uniform vec3 uHot; uniform float uGlow;
void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN);
  float ndv = clamp(dot(N,V),0.,1.);
  vec3 p = vL*11. + vec3(sin(uTime*0.19039955*2.), cos(uTime*0.19039955*3.), sin(uTime*0.19039955*5.))*0.7;
  float th = pow(ridge3(p), 10.) + 0.7*pow(ridge3(p*2.1+4.), 12.);
  float g = fbm3(p*1.5);
  vec3 c = mix(vec3(0.04,0.26,0.78), vec3(0.08,0.55,0.92), g);
  vec3 col = c*(0.3 + 0.42*g) + vec3(0.4,0.9,1.0)*th*0.7;
  float hot = smoothstep(0.24, 0.0, length(vW - uHot));
  col = mix(col, mix(vec3(0.35,0.85,0.08), vec3(0.6,1.0,0.15), g), hot*0.8);
  col += vec3(0.7,1.0,0.2)*hot*uGlow;
  col *= 0.7 + 0.3*ndv;
  col += vec3(0.5,1.,0.9)*th*0.3*shim(5., vL.x*20. + vL.y*14.)*uNeon;
  float h = hash1(floor(vL*300.));
  col += vec3(0.8,1.,0.9)*step(0.975,h)*0.45;
  gl_FragColor = vec4(col, 1.);
}`,
 Sg = `
uniform float uDark; uniform float uGlow;
void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN);
  float ndv = clamp(dot(N,V),0.,1.);
  float g = fbm3(vL*22.), k = fbm3(vL*7. + 3.);
  float crest = smoothstep(0.9, 1.12, length(vL));
  vec3 c = mix(vec3(0.30,0.80,0.04), vec3(0.72,1.0,0.08), smoothstep(0.35,0.72,k));
  c = mix(c, vec3(0.9,1.0,0.5), smoothstep(0.6,0.9,g)*0.4*crest);
  vec3 col = c*(0.35 + 0.6*crest)*(0.7 + 0.5*ndv) + tint(c,0.4)*pow(g,3.)*0.9;
  col += tint(c,0.8)*spec(N,V,uL1,50.)*0.8;
  col = mix(col, c*0.42 + vec3(0.1,0.4,0.9)*0.12, uDark);
  col += vec3(0.75,1.,0.3)*uGlow;
  col += mix(vec3(0.5,1.,0.1), vec3(0.3,1.,0.6), g)*(0.08 + 0.18*shim(8., g*6.))*uNeon;
  float h = hash1(floor(vL*90.));
  col += vec3(0.95,1.,0.8)*step(0.985,h)*0.5;
  gl_FragColor = vec4(col, 1.);
}`,
 bg = `
uniform float uFill; uniform float uFlash; uniform float uLen; uniform float uSeed;
void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN);
  float ndv = clamp(dot(N,V),0.,1.);
  float w = 2.6*sin(vL.x*60. + vL.z*48. + uTime*0.19039955*6.) + 4.0*fbm3(vL*28. + vec3(0., uTime*0.19039955*0.8, 0.)) + 2.*sin(vL.y*50. - uTime*0.19039955*9.)*sin(vL.x*70.);
  float s = sin(vL.y*230. + w*1.4 - uTime*0.19039955*12.);
  float line = smoothstep(0.35, 1., s);
  float rim = smoothstep(0.1, 0.45, s)*(1. - line);
  float line2 = smoothstep(0.88, 1., sin(vL.y*180. - w*2.2 + vL.x*70.));
  float along = clamp(vL.y/uLen + .5, 0., 1.);
  float lit = 1. - smoothstep(uFill - 0.08, uFill, along);
  float hd = 0.5 + 0.5*sin(uTime*0.19039955*4. + vL.y*20. + uSeed*9.);
  vec3 body = mix(vec3(0.52,0.95,0.05), vec3(0.74,1.0,0.10), hd*0.6);
  vec3 crest = vec3(0.10,0.40,0.06);
  vec3 col = mix(body, crest, line*0.88) + vec3(0.85,1.0,0.4)*(rim*0.16 + line2*0.14);
  col = mix(col, vec3(0.6,0.95,1.0), line*lit*0.6);
  float run = exp(-pow((along - fract(uTime*4./33. + uSeed))*7., 2.));
  col += vec3(0.4,0.9,1.0)*(rim + line*0.5)*run*0.6;
  col *= 0.72 + 0.4*ndv;
  col += vec3(0.9,1.,0.7)*spec(N,V,uL1,40.)*0.5;
  col += vec3(0.8,1.,0.8)*uFlash;
  col += body*rim*(0.12 + 0.28*shim(9., vL.y*30. + uSeed*20.))*uNeon;
  gl_FragColor = vec4(col, 1.);
}`,
 Eg = `
uniform vec3 uColor; uniform float uFill; uniform float uFlash;
void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  float ndv = clamp(dot(N,V),0.,1.), e = 1. - ndv;
  float lines = smoothstep(0.55, 1., sin(vUv.y*6.2832*7. + 2.*fbm3(vW*18.) + uTime*0.19039955*6.));
  float fine = smoothstep(0.8, 1., sin(vUv.x*260. + 3.*fbm3(vW*9.)));
  vec3 c = mix(uColor, vec3(0.25,0.8,1.0), uFill*0.6);
  c = mix(c, vec3(0.3,1.0,0.6), 0.1 + 0.1*sin(uTime*0.19039955*5. + vUv.x*5. + uColor.b*20.));
  vec3 col = c*(0.22 + 0.85*pow(ndv,1.4)) + c*(lines*0.08 + fine*0.08);
  col += c*0.2*max(dot(N,uL1),0.);
  col += tint(c,0.5)*envBox(reflect(-V,N))*0.25;
  col = mix(col, tint(c,0.2), pow(e,4.)*0.4);
  col += tint(c,0.85)*(spec(N,V,uL1,60.)*0.9 + spec(N,V,uL2,30.)*0.2);
  col += c*uFill*0.25 + tint(c,0.6)*uFlash;
  float sw = exp(-pow((fract(vUv.x - uTime*6./33. + uColor.g*3.) - 0.5)*12., 2.));
  col += tint(c,0.55)*sw*0.4;
  float hh = hash1(vec3(floor(vUv.x*160.), floor(vUv.y*10.), 5.));
  col += vec3(0.95,1.,0.9)*step(0.93,hh)*0.35;
  col += c*(0.08 + 0.3*pow(e,2.))*(0.5 + 0.5*shim(6., vUv.x*8. + uColor.r*20.))*uNeon;
  float a = mix(0.82, 0.98, pow(e,1.5)) + uFill*0.1;
  gl_FragColor = vec4(col, clamp(a,0.,1.));
}`,
 wg = `
uniform vec3 uC0; uniform vec3 uC1; uniform float uFill; uniform float uCa; uniform float uFlash; uniform float uDots;
void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  float ndv = clamp(dot(N,V),0.,1.), e = 1. - ndv;
  vec3 c = mix(uC0, uC1, vUv.x)*(0.92 + 0.12*sin(uTime*0.19039955*3. + vUv.x*6. + uC0.b*10.));
  float tide = smoothstep(uFill, uFill - 0.12, vUv.x) * step(0.001, uFill);
  vec3 body = mix(c, mix(c, vec3(0.62,1.0,0.1), 0.75), tide);
  float lines = smoothstep(0.7, 1., sin(vUv.y*6.2832*5. + 2.5*fbm3(vW*14.) - uTime*0.19039955*7.));
  vec3 col = body*(0.25 + 0.85*pow(ndv,1.3)) + tint(body,0.3)*lines*0.06;
  col += body*0.25*max(dot(N,uL1),0.);
  col += tint(body,0.7)*envBox(reflect(-V,N))*0.5;
  col = mix(col, tint(body,0.3), pow(e,3.5)*0.4);
  col += tint(body,0.9)*(spec(N,V,uL1,70.)*1.2 + spec(N,V,uL2,30.)*0.3);
  vec2 g = vec2(vUv.x*180., vUv.y*14.);
  vec2 gi = floor(g), gf = fract(g) - .5;
  float hh = hash1(vec3(gi, 3.));
  float dotm = step(0.8, hh) * smoothstep(0.26, 0.14, length(gf*vec2(1.,1.6))) * uDots;
  col = mix(col, tint(body,0.75), dotm*0.8);
  float h2 = hash1(vec3(floor(vUv.x*240.), floor(vUv.y*18.), 9.));
  float ca = step(1. - 0.25*uCa, h2) * uCa;
  col += vec3(0.7,1.0,0.3)*ca*0.9;
  col += tint(body,0.7)*uFlash;
  float pulse = exp(-pow((fract(vUv.x - uTime*5./33. + uC0.g*7.) - 0.5)*16., 2.));
  col += tint(body,0.45)*pulse*0.45;
  col += body*(0.06 + 0.3*pow(e,2.))*(0.5 + 0.5*shim(5., vUv.x*10. + uC0.r*9.))*uNeon;
  float front = exp(-pow((vUv.x - uFill)*28., 2.))*step(0.01, uFill);
  col += vec3(0.8,1.0,0.4)*front*1.1;
  float a = mix(0.8, 0.98, pow(e,1.4)) + tide*0.15 + dotm*0.3 + front*0.2;
  gl_FragColor = vec4(col, clamp(a,0.,1.));
}`,
 uc = `
void main(){
  vec3 V = normalize(uCam - vW); vec3 N = normalize(vN);
  float ndv = clamp(dot(N,V),0.,1.);
  float d1 = max(dot(N,uL1),0.)*0.7 + 0.3;
  vec3 c = vC;
  vec3 col = c*(0.42 + 0.72*d1);
  col = mix(col, tint(c,0.45), pow(1.-ndv,3.)*0.55);
  col += tint(c,0.88)*spec(N,V,uL1,55.)*0.95;
  float gl = min(vP.x, 1.0) + (0.03 + 0.16*shim(7., vP.y*6.283)*shim(11., vP.y*40.))*uNeon;
  col += c*pow(1.-ndv,2.)*0.2*uNeon;
  col += pal(fract((1.-ndv)*0.7 + uTime*3./33. + vP.y))*pow(1.-ndv,3.)*0.22*uNeon;
  if(vP.w > 0.5){
    float cy = fract(uTime*vP.w/33. + vP.z);
    float fill = smoothstep(0.30, 0.90, cy) * (1. - smoothstep(0.93, 0.99, cy));
    float pop = smoothstep(0.90, 0.93, cy) * (1. - smoothstep(0.93, 0.99, cy));
    c = mix(c, tint(c, 0.35)*1.1, fill*0.6);
    col = c*(0.42 + 0.72*d1) + tint(c,0.88)*spec(N,V,uL1,55.)*0.95;
    gl += fill*0.3 + pop*1.1;
  }
  col += c*gl*0.7 + tint(c,0.5)*gl*gl*0.25;
  gl_FragColor = vec4(col, 1.);
}`;

function oc(i, t) {
 let e = new An(i, !!t.closed, "catmullrom", .5),
  n = t.seg || 120,
  s = t.rs || 14,
  r = [],
  o = [],
  a = [],
  l = [],
  c = It(0, 0, 0),
  h = It(0, 0, 0),
  u = It(0, 0, 0);
 for (let f = 0; f <= n; f++) {
  let g = f / n,
   _ = e.getPointAt(g),
   m = e.getTangentAt(g).normalize(),
   p = t.wide(g, _, m);
  c.copy(p).addScaledVector(m, -p.dot(m)).normalize(), h.crossVectors(m, c).normalize();
  let y = t.closed ? 1 : Math.max(.03, Math.pow(Math.sin(Math.PI * g), t.tip || .35)),
   x = (typeof t.width == "function" ? t.width(g) : t.width) * .5 * y,
   v = (typeof t.thick == "function" ? t.thick(g) : t.thick) * .5 * Math.max(.2, y);
  for (let A = 0; A <= s; A++) {
   let T = A / s * Math.PI * 2,
    R = Math.cos(T),
    L = Math.sin(T);
   r.push(_.x + c.x * R * x + h.x * L * v, _.y + c.y * R * x + h.y * L * v, _.z + c.z * R * x + h.z * L * v), u.copy(c).multiplyScalar(R / x).addScaledVector(h, L / v).normalize(), o.push(u.x, u.y, u.z), a.push(g, A / s)
  }
 }
 for (let f = 0; f < n; f++)
  for (let g = 0; g < s; g++) {
   let _ = f * (s + 1) + g,
    m = _ + s + 1;
   l.push(_, _ + 1, m, m, _ + 1, m + 1)
  }
 let d = new Ee;
 return d.setAttribute("position", new oe(r, 3)), d.setAttribute("normal", new oe(o, 3)), d.setAttribute("uv", new oe(a, 2)), d.setIndex(l), d.userData.curve = e, d
}

function Tg(i) {
 let t = Object.keys(i[0].attributes),
  e = new Ee;
 t.forEach(r => {
  let o = i[0].attributes[r].itemSize,
   a = new Float32Array(i.reduce((c, h) => c + h.attributes[r].count * o, 0)),
   l = 0;
  i.forEach(c => {
   a.set(c.attributes[r].array, l), l += c.attributes[r].array.length
  }), e.setAttribute(r, new ve(a, o))
 });
 let n = [],
  s = 0;
 return i.forEach(r => {
  let o = r.index.array;
  for (let a = 0; a < o.length; a++) n.push(o[a] + s);
  s += r.attributes.position.count
 }), e.setIndex(n), e
}
var un = (i, t, e = 0) => It(we.x + i, we.y + t, e),
 Si = Math.PI / 180,
 ue = {
  nucleus: {
   c: un(0, .04, -.04),
   r: .19,
   hot: un(.02, .07, .07)
  },
  mito: [{
   c: un(0, .52, -.02),
   len: .27,
   w: .13,
   ang: 90,
   tilt: .25
  }, {
   c: un(-.42, -.245, .02),
   len: .27,
   w: .13,
   ang: 30,
   tilt: -.2
  }, {
   c: un(.42, -.245, .04),
   len: .27,
   w: .13,
   ang: -30,
   tilt: .3
  }],
  golgi: {
   c: un(.33, 0, .03),
   arc0: It(.22, -.05, 0)
  },
  polyA: un(-.27, .25, .2),
  polyB: un(-.07, .35, .22),
  polysome: un(-.17, .3, .21),
  fuse: Io(-40 * Si, .8, .96),
  clusters: [
   [un(0, -.36, .05), .065, Wt.lime],
   [un(.215, -.33, .04), .05, Wt.sky],
   [un(.17, .42, 0), .048, Wt.acid],
   [un(-.13, .47, 0), .045, Wt.blue]
  ]
 };

function jh(i) {
 let t = ac(11),
  e = () => t(),
  n = new En,
  s = {};
 s.shells = [.95, .975, 1].map((r, o) => {
  let a = Ie(i, vg, {
    uLayer: {
     value: o / 2
    },
    uFuse: {
     value: It(9, 9, 9)
    },
    uFuseK: {
     value: 0
    }
   }, {
    transparent: !0
   }),
   l = new ee(Kh(160, 110, r, .05 + o * .012, o * 7), a);
  return l.renderOrder = 10 + o, n.add(l), l
 });
 {
  let r = Ie(i, _g, {
    uFuse: {
     value: It(9, 9, 9)
    },
    uFuseK: {
     value: 0
    }
   }, {
    extra: !0,
    transparent: !0,
    side: We,
    wave: !0,
    wobble: .8
   }),
   o = (a, l) => {
    let c = [];
    for (let u = 0; u < a; u++) {
     let d = u / a * Mi + e() * .5,
      f = .9 + 1.4 * e(),
      g = l ? .3 + .6 * e() : .7 + .27 * (u * .618 % 1),
      _ = 2 + Math.floor(e() * 4),
      m = 5 + Math.floor(e() * 5),
      p = e() * Mi,
      y = e() * Mi,
      x = .04 + .06 * e(),
      v = .99 + .025 * e(),
      A = [];
     for (let W = 0; W <= 18; W++) {
      let et = d + f * W / 18,
       G = Math.max(.66, Math.min(.995, g + x * Math.sin(et * _ + p) + .02 * Math.sin(et * m + y)));
      A.push(Io(et, G, v + .012 * Math.sin(et * m + p), l))
     }
     let T = .035 + .035 * e(),
      R = .02 + .012 * e(),
      L = 3 + Math.floor(e() * 5),
      b = e() * Mi,
      M = oc(A, {
       seg: 120,
       rs: 10,
       tip: .3,
       thick: R,
       width: W => T * (1 + .38 * Math.sin(W * Math.PI * L + b)),
       wide: (W, et, G) => It(0, 0, 0).crossVectors(It(et.x - we.x, et.y - we.y, et.z * .6).normalize(), G)
      }),
      D = new Float32Array(M.attributes.position.count * 4),
      V = e(),
      k = .6 + .8 * e(),
      Z = u % 2 ? .85 + .15 * e() : .15 * e(),
      Q = Math.floor(e() * 4);
     for (let W = 0; W < D.length; W += 4) D[W] = V, D[W + 1] = k, D[W + 2] = Z, D[W + 3] = Q;
     M.setAttribute("aP", new ve(D, 4)), c.push(M)
    }
    let h = new ee(Tg(c), r);
    return h.renderOrder = 14, h.frustumCulled = !1, n.add(h), h
   };
  s.ribbons = o(36, !1), s.ribbonsBack = o(16, !0), s.ribbonsBack.visible = !1, s.lobes = s.ribbons
 } {
  let r = [];
  for (let a = 0; a < 320; a++) {
   let l = e() * Mi,
    c = e() * 2 - 1,
    h = Math.sqrt(1 - c * c),
    u = .97 + .05 * e(),
    d = hc(l) * h * u;
   r.push({
    p: It(we.x + Math.cos(l) * d, we.y + Math.sin(l) * d, c * cc * u),
    c: e() < .5 ? [.85, 1, .4] : [.6, .9, 1],
    s: .016 + .045 * Math.pow(e(), 2.5),
    rate: 1 + Math.floor(e() * 9),
    ph: e() * 6.283
   })
  }
  let o = new Lo(i, r);
  n.add(o.points), s.glints = {
   n: r.length,
   tw: o
  }
 } {
  let r = Ie(i, xg, {
    uFuse: {
     value: It(9, 9, 9)
    },
    uFuseK: {
     value: 0
    }
   }, {
    side: Xe
   }),
   o = new ee(Kh(110, 72, .93), r);
  n.add(o), s.bowl = o
 } {
  let o = Ie(i, ei + "", {
   uColor: {
    value: new Nt(1, 1, 1)
   },
   uA: {
    value: new lt(.6, 1)
   },
   uGlow: {
    value: .1
   },
   uFlash: {
    value: 0
   },
   uUseInst: {
    value: 1
   }
  }, {
   transparent: !0
  });
  o.fragmentShader = o.fragmentShader.replace("void main(){", "void main(){ if(cutAway(vW)) discard;");
  let a = new ti(new On(1, 20, 14), o, 46),
   l = new $t,
   c = [Wt.lime, Wt.sky, Wt.acid, Wt.blue, Wt.mint, Wt.aqua];
  for (let h = 0; h < 46; h++) {
   let u = h / 46 * Mi + (e() - .5) * .12,
    d = .01 + .026 * Math.pow(e(), 1.5),
    f = Io(u, .985 + .012 * e(), 1 + d * .5);
   f.z = Math.max(f.z, .03 + .12 * e()), l.compose(f, new Le, It(d, d, d)), a.setMatrixAt(h, l), a.setColorAt(h, Bn(c[h % c.length]))
  }
  a.renderOrder = 16, n.add(a), s.outerBubbles = a
 } {
  let r = ue.nucleus,
   o = new En;
  o.position.copy(r.c), n.add(o);
  let a = new ee(new vi(r.r * .9, 6), Ie(i, Mg, {
   uHot: {
    value: r.hot.clone()
   },
   uGlow: {
    value: 0
   }
  }));
  o.add(a);
  let l = new On(1, 150, 110),
   c = l.attributes.position;
  for (let x = 0; x < c.count; x++) {
   let v = It(c.getX(x), c.getY(x), c.getZ(x)),
    A = 1 + .2 * (Wi(v.x * 3 + 5, v.y * 3, v.z * 3) - .5) + .22 * (Wi(v.x * 8, v.y * 8 + 2, v.z * 8) - .5) + .16 * (Wi(v.x * 17 + 1, v.y * 17, v.z * 17) - .5) + .08 * (Wi(v.x * 34, v.y * 34 + 4, v.z * 34) - .5);
   c.setXYZ(x, v.x * A, v.y * A, v.z * A)
  }
  l.computeVertexNormals();
  let h = new ee(l, Ie(i, Sg, {
   uDark: {
    value: 0
   },
   uGlow: {
    value: 0
   }
  }));
  h.position.copy(r.hot).sub(r.c), h.scale.setScalar(.105), o.add(h);
  let u = new ee(new vi(r.r, 6), Ie(i, yg, {
   uGlow: {
    value: 0
   },
   uPore: {
    value: 0
   }
  }, {
   transparent: !0
  }));
  u.renderOrder = 2, o.add(u);
  let d = [],
   f = Ie(i, ei, {
    uColor: {
     value: Bn(Wt.sky)
    },
    uA: {
     value: new lt(.9, 1)
    },
    uGlow: {
     value: 0
    },
    uFlash: {
     value: 0
    },
    uUseInst: {
     value: 0
    }
   }),
   g = new ti(new Mo(.009, .003, 8, 20), f, 14),
   _ = new $t,
   m = new Le;
  for (let x = 0; x < 14; x++) {
   let v = (110 + x % 7 * 13 + e() * 6) * Si,
    A = (x < 7 ? .45 : .05) + e() * .25,
    T = It(Math.cos(v) * Math.cos(A), Math.sin(v) * Math.cos(A), Math.sin(A) + .35).normalize();
   d.push(T.clone()), m.setFromUnitVectors(It(0, 0, 1), T), _.compose(T.clone().multiplyScalar(r.r * 1.005), m, It(1, 1, 1)), g.setMatrixAt(x, _)
  }
  o.add(g);
  let p = Ie(i, ei, {
    uColor: {
     value: Bn([.25, .75, 1])
    },
    uA: {
     value: new lt(.85, 1)
    },
    uGlow: {
     value: .35
    },
    uFlash: {
     value: 0
    },
    uUseInst: {
     value: 0
    }
   }, {
    wobble: .6
   }),
   y = [];
  for (let x = 0; x < 4; x++) {
   let v = r.r * (1.08 + .06 * x),
    A = -2.6 + x * .5 + e() * .4,
    T = 4.2 + e() * 1.2,
    R = [];
   for (let b = 0; b <= 48; b++) {
    let M = A + T * b / 48;
    R.push(It(Math.cos(M) * v * (1 + .025 * Math.sin(M * 5 + x)), Math.sin(M) * v * (1 + .025 * Math.sin(M * 4 + x * 2)), .05 + .03 * Math.sin(M * 2 + x)))
   }
   let L = new ee(new ki(new An(R), 160, .0034 - x * 4e-4, 6, !1), p);
   o.add(L), y.push(L)
  }
  s.nucleus = {
   g: o,
   chrom: a,
   nucleolus: h,
   shell: u,
   pores: g,
   poreDirs: d,
   poreMat: f,
   rings: y
  }
 }
 s.mito = ue.mito.map((r, o) => {
  let a = new En;
  a.position.copy(r.c), a.rotation.set(r.tilt, .2 * (o - 1), (r.ang - 90) * Si);
  let l = r.w / 2,
   c = r.len - r.w,
   h = Ie(i, bg, {
    uFill: {
     value: 0
    },
    uFlash: {
     value: 0
    },
    uLen: {
     value: c + l * 2
    },
    uSeed: {
     value: o * .31
    }
   }),
   u = new ee(new ur(l * .82, c, 16, 32), h),
   d = Ie(i, ei, {
    uColor: {
     value: Bn([.6, 1, .1])
    },
    uA: {
     value: new lt(.1, .9)
    },
    uGlow: {
     value: .05
    },
    uFlash: {
     value: 0
    },
    uUseInst: {
     value: 0
    }
   }, {
    transparent: !0
   }),
   f = new ee(new ur(l, c, 16, 32), d);
  return f.renderOrder = 3, a.add(u, f), n.add(a), {
   g: a,
   inner: u,
   shell: f,
   innerMat: h,
   shellMat: d,
   o: r
  }
 });
 {
  let r = ue.golgi,
   o = new En;
  o.position.copy(r.c), n.add(o), o.rotation.set(.25, -.2, 0);
  let a = [],
   l = r.arc0;
  for (let c = 0; c < 7; c++) {
   let h = .29 - c * .025,
    u = (55 + c * 9) * Si,
    d = (168 + c) * Si,
    f = [];
   for (let y = 0; y <= 10; y++) {
    let x = d - u / 2 + u * y / 10,
     v = 1 + .012 * Math.sin(y * 1.1 + c * 1.3);
    f.push(It(l.x + Math.cos(x) * h * v, l.y + Math.sin(x) * h * v, .015 * Math.sin(y * .9 + c)))
   }
   let g = oc(f, {
     seg: 80,
     rs: 14,
     thick: .03,
     tip: .22,
     width: y => .034 + .008 * Math.sin(y * Math.PI) + .004 * Math.sin(y * 9 + c),
     wide: (y, x) => It(x.x - l.x, x.y - l.y, 0).normalize().multiplyScalar(Math.cos(.55)).add(It(0, 0, 1).multiplyScalar(Math.sin(.55)))
    }),
    _ = [.5 + c * .03, .96, .06 + c * .05],
    m = Ie(i, Eg, {
     uColor: {
      value: Bn(_)
     },
     uFill: {
      value: 0
     },
     uFlash: {
      value: 0
     }
    }, {
     transparent: !0,
     side: We,
     wave: !0,
     wobble: .8
    }),
    p = new ee(g, m);
   p.renderOrder = 4, o.add(p), a.push(p)
  }
  s.golgi = {
   g: o,
   plates: a
  }
 } {
  let r = [],
   o = (h, u) => {
    let d = u.twist || 0,
     f = oc(h, {
      seg: u.seg || 120,
      rs: 12,
      thick: u.thick || .03,
      width: u.width,
      tip: u.tip || .3,
      wide: (m, p, y) => {
       let x = It(0, 0, 1).cross(y).normalize(),
        v = d * Math.sin(m * Math.PI * 1.5 + (u.ph || 0));
       return x.multiplyScalar(Math.cos(v)).add(It(0, 0, 1).multiplyScalar(Math.sin(v)))
      }
     }),
     g = Ie(i, wg, {
      uC0: {
       value: Bn(u.c0)
      },
      uC1: {
       value: Bn(u.c1)
      },
      uFill: {
       value: 0
      },
      uCa: {
       value: 0
      },
      uFlash: {
       value: 0
      },
      uDots: {
       value: u.dots ?? 1
      }
     }, {
      transparent: !0,
      side: We,
      wave: !0,
      wobble: 1
     }),
     _ = new ee(f, g);
    return _.renderOrder = 4, n.add(_), r.push(_), _
   },
   a = ue.nucleus.c,
   l = (h, u, d, f, g, _, m) => {
    let p = [];
    for (let y = 0; y <= 9; y++) {
     let x = (u + (d - u) * y / 9) * Si,
      v = h * (1 + _ * .35 * Math.sin(y * .9 + m));
     p.push(It(a.x + Math.cos(x) * v, a.y + Math.sin(x) * v, f + g * Math.sin(y * .8 + m)))
    }
    return p
   },
   c = [];
  for (let h = 0; h < 6; h++) c.push(o(l(.228 + .022 * h, 138 + 2 * h, 246 - 2 * h, .12 - .014 * h, .012, .02, h * 1.3), {
   width: u => .026 * (1 + .12 * Math.sin(u * Math.PI * 3 + h)),
   thick: .024,
   c0: [.06, .4, .96],
   c1: [.14, .72, 1],
   twist: .35,
   ph: h * .7
  }));
  for (let h = 0; h < 3; h++) o(l(.225 + .024 * h, 30 + 3 * h, 78 - 2 * h, .04 - .015 * h, .012, .025, h * 2.1), {
   width: u => .028 * (1 + .12 * Math.sin(u * Math.PI * 3 + h * 2)),
   thick: .025,
   c0: [.12, .55, 1],
   c1: [.3, .82, 1],
   twist: .4,
   ph: h
  });
  o(l(.205, 255, 320, .1, .01, .03, 1.1), {
   width: .016,
   thick: .015,
   c0: [.08, .5, .95],
   c1: [.2, .75, 1],
   twist: .4,
   dots: .5
  }), s.er = {
   sheets: r,
   main: c,
   curve: c[0].geometry.userData.curve
  }
 } {
  let r = [],
   o = (x, v, A, T, R, L = 26, b = 14, M = 1) => {
    let D = [],
     V = (k, Z, Q, W, et, G, it, rt) => {
      for (let Mt = 0; Mt < it; Mt++) {
       let Lt, Yt, J;
       do Lt = e() * 2 - 1, Yt = e() * 2 - 1, J = e() * 2 - 1; while (Lt * Lt + Yt * Yt + J * J > 1);
       let st = It(W + Lt * k, et + Yt * Z, G + J * Q).multiplyScalar(v),
        xt = st.clone().applyQuaternion(A).add(x),
        at = T + (rt ? -.07 : 0) + (e() - .5) * .04;
       D.push({
        p: xt,
        lp: st,
        r: (.0088 + .004 * e()) * v * M,
        sub: rt,
        tone: at,
        c: Re(at, 1.32),
        tag: R
       })
      }
     };
    return V(.03, .022, .026, 0, 0, 0, L, 0), V(.025, .012, .018, .004, L > 30 ? .032 : .028, 0, b, 1), D
   },
   a = (x, v, A, T) => {
    let R = Math.round(10 + 300 * v);
    for (let L = 0; L < R; L++) {
     let b, M, D;
     do b = e() * 2 - 1, M = e() * 2 - 1, D = e() * 2 - 1; while (b * b + M * M + D * D > 1);
     let V = It(b, M, Math.abs(D) * .8 - .2).multiplyScalar(v * .8).add(x),
      k = v * (.28 + .12 * e()),
      Z = 11 + Math.floor(e() * 6),
      Q = .75 + .45 * e();
     for (let W = 0; W < Z; W++) {
      let et, G, it;
      do et = e() * 2 - 1, G = e() * 2 - 1, it = e() * 2 - 1; while (et * et + G * G + it * it > 1);
      let rt = It(et, G, it).multiplyScalar(k * .72).add(V),
       Mt = A.map(Lt => Math.min(1, Lt * Q * (.9 + .2 * e())));
      r.push({
       p: rt,
       lp: rt.clone(),
       r: k * (.25 + .13 * e()),
       sub: 0,
       tone: 0,
       c: Mt,
       tag: -1 - T
      })
     }
    }
   };
  ue.clusters.forEach(([x, v, A], T) => a(x, v, A, T));
  let l = ue.polyA,
   c = ue.polyB,
   h = [];
  for (let x = 0; x <= 40; x++) {
   let v = x / 40,
    A = v * Math.PI * 2.3;
   h.push(l.clone().lerp(c, v).add(It(.015 * Math.cos(A), .018 * Math.sin(A), .015 * Math.cos(A * .9))))
  }
  let u = new An(h),
   d = [],
   f = r.length;
  for (let x = 0; x < 6; x++) {
   let v = .08 + x * .168,
    A = u.getPointAt(v),
    T = u.getTangentAt(v).normalize(),
    R = It(.15 * Math.sin(x * 1.7), 1, .45).normalize(),
    L = R.clone().sub(T.clone().multiplyScalar(T.dot(R))).normalize(),
    b = T.clone().cross(L),
    M = new Le().setFromRotationMatrix(new $t().makeBasis(T, L, b)),
    D = x === 2 ? 1 : .72,
    V = A.clone().add(It(0, .014, x === 2 ? .01 : -.016).applyQuaternion(M)),
    k = x === 2 ? o(V, D, M, Gt.indigo, x, 70, 44, .6) : o(V, D, M, Gt.indigo, x, 40, 24, .78);
   d.push({
    c: A.clone(),
    rc: V,
    q: M,
    s: D,
    u: v,
    start: r.length - f,
    n: k.length,
    list: k,
    exit: It(0, -.032, .014).multiplyScalar(D).applyQuaternion(M).add(V),
    exitDir: It(.2, -1, .5).normalize().applyQuaternion(M),
    cleft: It(0, .017, .024).multiplyScalar(D).applyQuaternion(M).add(V)
   }), r.push(...k)
  }
  let g = Ie(i, uc, {}, {
    extra: !0,
    jiggle: !0
   }),
   _ = (x, v) => {
    let A = new vi(1, v),
     T = new Float32Array(x.length * 4),
     R = [3, 4, 5, 6, 4, 5, 3];
    for (let D = 0; D < x.length; D++)
     if (T[D * 4 + 1] = e(), x[D].tag < 0) {
      let V = -1 - x[D].tag;
      T[D * 4 + 2] = V * .37 % 1, T[D * 4 + 3] = R[V % R.length]
     } A.setAttribute("aP", new Tn(T, 4));
    let L = new ti(A, g, x.length),
     b = new $t,
     M = new Le;
    return x.forEach((D, V) => {
     b.compose(D.p, M, It(D.r, D.r, D.r)), L.setMatrixAt(V, b), L.setColorAt(V, Bn(D.c))
    }), L.frustumCulled = !1, n.add(L), {
     im: L,
     aP: T
    }
   };
  _(r.slice(0, f), 1);
  let {
   im: m,
   aP: p
  } = _(r.slice(f), 2), y = new ee(new ki(u, 160, .0028, 6, !1), Ie(i, ei, {
   uColor: {
    value: Bn(Wt.lime)
   },
   uA: {
    value: new lt(1, 1)
   },
   uGlow: {
    value: .25
   },
   uFlash: {
    value: 0
   },
   uUseInst: {
    value: 0
   }
  }, {
   wobble: .25
  }));
  n.add(y), s.atoms = {
   mesh: m,
   atoms: r,
   aP: p,
   polys: d,
   mrna: u,
   mrnaMesh: y
  }
 } {
  let r = [
   [ue.nucleus.c, ue.nucleus.r + .05],
   [ue.polysome, .13], ...ue.clusters.map(u => [u[0], u[1] + .02])
  ];
  ue.mito.forEach(u => {
   let d = u.ang * Si;
   for (let f = -1; f <= 1; f++) r.push([u.c.clone().add(It(Math.cos(d) * f * .1, Math.sin(d) * f * .1, 0)), u.w / 2 + .03])
  }), s.golgi.g.updateMatrix(), s.golgi.plates.forEach((u, d) => {
   if (d % 2 === 0)
    for (let f = 0; f <= 4; f++) r.push([u.geometry.userData.curve.getPointAt(f / 4).applyMatrix4(s.golgi.g.matrix), .035])
  }), s.er.sheets.forEach(u => {
   for (let d = 0; d <= 8; d++) r.push([u.geometry.userData.curve.getPointAt(d / 8), .022])
  });
  let o = [Wt.lime, Wt.sky, Wt.blue, Wt.acid, Wt.mint, Wt.ice, Wt.aqua, Wt.deep],
   a = [];
  for (let u = 0; u < 4e3 && a.length < 18; u++) {
   let d = .018 + .03 * Math.pow(e(), 1.6),
    f = we.x + (e() * 2 - 1) * .8,
    g = we.y + (e() * 2 - 1) * .8;
   if (!Po(f, g, d + .03)) continue;
   let _ = It(f, g, .06 + .12 * e());
   r.some(([m, p]) => Math.hypot(m.x - f, m.y - g) < p + d) || (r.push([_, d + .01]), a.push([_, d, o[a.length % o.length]]))
  }
  let l = Ie(i, ei, {
    uColor: {
     value: new Nt(1, 1, 1)
    },
    uA: {
     value: new lt(.72, 1)
    },
    uGlow: {
     value: .05
    },
    uFlash: {
     value: 0
    },
    uUseInst: {
     value: 1
    }
   }, {
    transparent: !0
   }),
   c = new ti(new On(1, 28, 20), l, a.length),
   h = new $t;
  a.forEach(([u, d, f], g) => {
   h.compose(u, new Le, It(d, d, d)), c.setMatrixAt(g, h), c.setColorAt(g, Bn(f))
  }), c.renderOrder = 5, n.add(c), s.vesicles = c
 } {
  let r = ue.nucleus.c,
   o = ue.nucleus.r,
   a = [],
   l = [],
   c = [],
   h = [],
   u = [.7, 1, .08],
   d = [.45, .95, .12],
   f = [.3, .8, 1],
   g = It(0, 0, 0),
   _ = It(0, 0, 0),
   m = (T, R, L) => {
    let b = T.clone();
    g.set(e() - .5, e() - .5, (e() - .5) * .4).normalize();
    let M = e() < .2 ? f : e() < .5 ? u : d;
    for (let D = 0; D < R; D++) {
     if (g.x += (e() - .5) * .9, g.y += (e() - .5) * .9, g.z += (e() - .5) * .3, g.normalize(), _.copy(b).addScaledVector(g, .016 + .006 * e()), !Po(_.x, _.y, .02)) {
      _.copy(b), g.x = -g.x, g.y = -g.y;
      continue
     }
     let V = _.distanceTo(r);
     (L || V < o * 1.04) && (_.sub(r).setLength(o * 1.05).add(r), L && _.z < r.z && (_.z = 2 * r.z - _.z)), c.push(b.x, b.y, b.z, _.x, _.y, _.z);
     let k = .7 + .3 * e();
     h.push(M[0] * k, M[1] * k, M[2] * k, M[0] * k, M[1] * k, M[2] * k), a.push(_.clone()), l.push(M), b.copy(_)
    }
   };
  for (let T = 0; T < 200; T++) {
   let R, L;
   do R = we.x + e() * 1.6 - .8, L = we.y + e() * 1.6 - .8; while (!Po(R, L, .03));
   m(It(R, L, e() * .36 - .24), 9 + Math.floor(e() * 9), !1)
  }
  for (let T = 0; T < 24; T++) {
   let R = e() * Mi,
    L = .1 + .9 * e(),
    b = Math.sqrt(1 - L * L);
   m(It(Math.cos(R) * b, Math.sin(R) * b, L).multiplyScalar(o * 1.05).add(r), 8 + Math.floor(e() * 7), !0)
  }
  let p = new Ee;
  p.setAttribute("position", new oe(c, 3)), p.setAttribute("color", new oe(h, 3));
  let y = new Ts(p, new Ae({
   uniforms: {
    uTime: i.uTime,
    uNeon: i.uNeon
   },
   vertexShader: lc + "attribute vec3 color; varying vec3 vCol; varying vec3 vPos; void main(){ vCol = color; vPos = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position + wob(position)*1.6,1.); }",
   fragmentShader: `uniform float uTime; uniform float uNeon; varying vec3 vCol; varying vec3 vPos;
        void main(){ float run = pow(0.5 + 0.5*sin(dot(vPos, vec3(31.,27.,23.)) - uTime*0.19039955*13.), 4.);
          float k = 0.16 + (0.08 + 0.6*run)*uNeon;
          float hs = 0.5 + 0.5*sin(uTime*0.19039955*4. + dot(vPos, vec3(7.,5.,3.)));
          vec3 c = mix(vCol, vec3(0.6,0.9,1.), 0.25*hs);
          gl_FragColor = vec4(c*k, 1.); }`,
   transparent: !0,
   depthWrite: !1
  }));
  Xi(y.material), y.renderOrder = 1, n.add(y);
  let x = new bi(i, a.length, !1, 1.6);
  x.begin(), a.forEach((T, R) => x.push(T, l[R], .008 + .004 * e(), 1)), x.end(), x.points.renderOrder = 6, n.add(x.points);
  let v = new bi(i, 700, !1, 2.4);
  v.begin();
  let A = [Wt.lime, Wt.sky, Wt.mint, Wt.blue, Wt.acid, Wt.aqua];
  for (let T = 0; T < 700; T++) {
   let R = It(we.x + e() * 1.6 - .8, we.y + e() * 1.6 - .8, e() * .5 - .25);
   Po(R.x, R.y, .01) && v.push(R, A[T % A.length], .0035 + .005 * e(), .9)
  }
  v.end(), n.add(v.points), s.web = {
   lines: y,
   nodes: a,
   beads: x,
   gran: v
  }
 } {
  let r = [],
   o = (A, T, R, L = 1) => r.push({
    p: A.clone(),
    s: T,
    c: R,
    k: L,
    rate: 2 + Math.floor(e() * 7),
    ph: e() * 6.283
   }),
   a = ue.nucleus;
  o(a.c, .4, Wt.blue, .9), o(a.hot, .18, Wt.lime, .6), ue.mito.forEach(A => {
   let T = A.ang * Si,
    R = It(Math.cos(T), Math.sin(T), 0);
   o(A.c, .24, Wt.lime, 1), o(A.c.clone().addScaledVector(R, A.len * .3), .15, Wt.acid, .7), o(A.c.clone().addScaledVector(R, -A.len * .3), .15, Wt.leaf, .7)
  }), s.golgi.plates.forEach((A, T) => {
   T % 2 === 0 && o(A.geometry.userData.curve.getPointAt(.5).applyMatrix4(s.golgi.g.matrix), .2, Wt.acid, .85)
  }), s.er.sheets.forEach((A, T) => {
   let R = A.geometry.userData.curve,
    L = A.material.uniforms.uC1.value;
   [.2, .5, .8].forEach((b, M) => {
    (T + M) % 2 === 0 && o(R.getPointAt(b), .15, [L.r, L.g, L.b], .7)
   })
  }), ue.clusters.forEach(([A, T, R]) => o(A, T * 3.4, R, .9)), o(ue.polysome, .3, Wt.sky, .9);
  for (let A = 0; A < 27; A++) {
   let T = (A + .5) / 27 * Mi;
   o(Io(T, .86, 1), .3, A % 2 ? Wt.sky : Wt.lime, .45)
  }
  let l = new $t,
   c = It(0, 0, 0),
   h = It(0, 0, 0),
   u = new Le,
   d = new Nt;
  for (let A = 0; A < s.vesicles.count; A++) s.vesicles.getMatrixAt(A, l), l.decompose(c, u, h), s.vesicles.getColorAt(A, d), r.push({
   p: c.clone(),
   s: h.x * 4.2,
   c: [d.r, d.g, d.b],
   k: .8,
   rate: 2 + Math.floor(e() * 7),
   ph: e() * 6.283
  });
  let f = new bo;
  f.setAttribute("position", new oe([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)), f.setIndex([0, 1, 2, 0, 2, 3]);
  let g = new Float32Array(r.length * 3),
   _ = new Float32Array(r.length * 3),
   m = new Float32Array(r.length * 3);
  r.forEach((A, T) => {
   g.set([A.p.x, A.p.y, A.p.z], T * 3), _.set(A.c.map(R => R * A.k), T * 3), m.set([A.s, A.rate, A.ph], T * 3)
  }), f.setAttribute("aCenter", new Tn(g, 3)), f.setAttribute("aColor", new Tn(_, 3)), f.setAttribute("aTw", new Tn(m, 3)), f.instanceCount = r.length;
  let p = new ee(f, new Ae({
   uniforms: {
    uTime: i.uTime,
    uNeon: i.uNeon,
    uK: {
     value: .13
    }
   },
   vertexShader: `attribute vec3 aCenter; attribute vec3 aColor; attribute vec3 aTw; uniform float uTime;
        varying vec2 vQ; varying vec3 vCol; varying float vP;
        void main(){ float pu = 0.5 + 0.5*sin(uTime*0.19039955*aTw.y + aTw.z);
          vec4 mv = modelViewMatrix*vec4(aCenter,1.); mv.xy += position.xy*aTw.x*(0.85 + 0.25*pu);
          vQ = position.xy; vCol = aColor; vP = 0.55 + 0.45*pu; gl_Position = projectionMatrix*mv; }`,
   fragmentShader: `uniform float uNeon; uniform float uK; varying vec2 vQ; varying vec3 vCol; varying float vP;
        void main(){ float d = length(vQ); float a = pow(max(0., 1. - d), 2.4);
          gl_FragColor = vec4(vCol*a*vP*uK*uNeon, 1.); }`,
   transparent: !0,
   depthWrite: !1
  }));
  Xi(p.material), p.frustumCulled = !1, p.renderOrder = 0, n.add(p), s.halos = p;
  let y = [],
   x = (A, T, R = .012, L = .026) => y.push({
    p: A.clone(),
    c: T,
    s: R + L * Math.pow(e(), 2.2),
    rate: 2 + Math.floor(e() * 11),
    ph: e() * 6.283
   });
  for (let A = 0; A < 110; A++) {
   let T = e() * 6.283,
    R = .15 + .85 * e(),
    L = Math.sqrt(1 - R * R);
   x(a.c.clone().add(It(Math.cos(T) * L, Math.sin(T) * L, R).multiplyScalar(a.r * 1.01)), e() < .5 ? Wt.ice : Wt.lime)
  }
  s.mito.forEach(A => {
   A.g.updateMatrix();
   let T = A.o.w / 2,
    R = A.o.len - A.o.w;
   for (let L = 0; L < 36; L++) {
    let b = e() * 6.283,
     M = (e() - .5) * (R + T);
    x(It(Math.cos(b) * T * 1.03, M, Math.sin(b) * T * 1.03).applyMatrix4(A.g.matrix), e() < .5 ? Wt.lime : Wt.ice)
   }
  }), s.golgi.plates.forEach(A => {
   let T = A.geometry.userData.curve;
   for (let R = 0; R < 10; R++) x(T.getPointAt(.06 + .88 * e()).add(It((e() - .5) * .03, (e() - .5) * .03, .02)).applyMatrix4(s.golgi.g.matrix), Wt.acid)
  }), s.er.sheets.forEach(A => {
   let T = A.geometry.userData.curve;
   for (let R = 0; R < 14; R++) {
    let L = .05 + .9 * e();
    x(T.getPointAt(L).add(It((e() - .5) * .03, (e() - .5) * .03, .02)), Wt.ice)
   }
  });
  for (let A = 0; A < s.vesicles.count; A++) {
   s.vesicles.getMatrixAt(A, l), l.decompose(c, u, h), s.vesicles.getColorAt(A, d);
   for (let T = 0; T < 3; T++) {
    let R = e() * 6.283,
     L = .3 + .7 * e(),
     b = Math.sqrt(1 - L * L);
    y.push({
     p: c.clone().add(It(Math.cos(R) * b, Math.sin(R) * b, L).multiplyScalar(h.x * 1.02)),
     c: [d.r, d.g, d.b],
     s: .01 + .025 * e(),
     rate: 2 + Math.floor(e() * 11),
     ph: e() * 6.283
    })
   }
  }
  s.atoms.atoms.forEach((A, T) => {
   T % 9 === 0 && x(A.p.clone().add(It(0, 0, A.r * 1.05)), A.c, .007, .016)
  }), s.web.nodes.forEach((A, T) => {
   T % 4 === 0 && x(A, Wt.lime, .008, .018)
  });
  let v = new Lo(i, y);
  n.add(v.points), s.sparkle = {
   n: y.length,
   tw: v
  }
 }
 return {
  group: n,
  parts: s,
  ready: Promise.resolve()
 }
}

function Ag(i, t = !1, e = 0) {
 let n = t === !0 || t === "star",
  s = t === "glow",
  r = new Ae({
   uniforms: {
    uPx: i.uPx,
    uStar: {
     value: n ? 1 : 0
    },
    uTime: i.uTime,
    uDrift: {
     value: e
    }
   },
   vertexShader: lc + `
      attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
      uniform float uPx; uniform float uDrift; varying vec3 vCol; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position + wob(position)*uDrift,1.); gl_Position = projectionMatrix*mv;
        gl_PointSize = max(1., aSize*uPx/(-mv.z)); vCol = aColor; vA = aAlpha; }`,
   fragmentShader: `
      uniform float uStar; varying vec3 vCol; varying float vA;
      void main(){ vec2 p = gl_PointCoord - .5; float d = length(p);
        float a = smoothstep(.5, .12, d); float core = smoothstep(.22, 0., d);
        vec3 col = mix(vCol, mix(vCol, vec3(1.), .7), core);
        if(uStar > .5){
          float st = max(smoothstep(.05,0.,abs(p.x))*smoothstep(.5,0.,abs(p.y)), smoothstep(.05,0.,abs(p.y))*smoothstep(.5,0.,abs(p.x)));
          a = max(core, st); col = mix(vCol, vec3(1.), .8);
        }
        if(a*vA < 0.01) discard;
        gl_FragColor = vec4(col, a*vA); }`,
   transparent: !0,
   depthWrite: !1,
   blending: Jn
  });
 return n || s ? Xi(r) : r
}
var Lo = class {
  constructor(t, e) {
   let n = e.length,
    s = new Ee,
    r = new Float32Array(n * 3),
    o = new Float32Array(n * 3),
    a = new Float32Array(n * 3);
   e.forEach((l, c) => {
    r.set([l.p.x, l.p.y, l.p.z], c * 3), o.set(l.c, c * 3), a.set([l.s, l.rate, l.ph], c * 3)
   }), s.setAttribute("position", new ve(r, 3)), s.setAttribute("aColor", new ve(o, 3)), s.setAttribute("aTw", new ve(a, 3)), this.points = new cr(s, new Ae({
    uniforms: {
     uPx: t.uPx,
     uTime: t.uTime,
     uCut: t.uCut,
     uCenter: t.uCenter,
     uBoost: {
      value: 0
     }
    },
    vertexShader: `
        attribute vec3 aColor; attribute vec3 aTw;
        uniform float uPx; uniform float uTime; uniform vec4 uCut; uniform vec3 uCenter; uniform float uBoost;
        varying vec3 vCol; varying float vA; varying float vR;
        float cutW(vec3 d){ return uCut.w; }
        void main(){
          vec4 w = modelMatrix*vec4(position,1.);
          vec4 mv = viewMatrix*w; gl_Position = projectionMatrix*mv;
          float ph = uTime*0.19039955*aTw.y + aTw.z;
          float tw = pow(max(0., sin(ph)), 12.);
          tw = max(tw, uBoost*pow(max(0., sin(ph*3.1 + 1.7)), 4.));
          vec3 d = w.xyz - uCenter;
          float cut = dot(d, uCut.xyz) > cutW(d) ? 0. : 1.;
          vA = tw*cut; vR = aTw.z;
          gl_PointSize = max(1., aTw.x*(0.35 + 0.65*tw)*uPx/(-mv.z));
          vCol = aColor; }`,
    fragmentShader: `
        varying vec3 vCol; varying float vA; varying float vR;
        void main(){ if(vA < 0.01) discard;
          vec2 p = gl_PointCoord - .5; float c = cos(vR), s = sin(vR); vec2 q = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
          float d = length(p);
          float st = max(smoothstep(.045,0.,abs(q.x))*smoothstep(.5,0.,abs(q.y)), smoothstep(.045,0.,abs(q.y))*smoothstep(.5,0.,abs(q.x)));
          float st2 = max(smoothstep(.03,0.,abs(q.x+q.y)*.7)*smoothstep(.32,0.,d), smoothstep(.03,0.,abs(q.x-q.y)*.7)*smoothstep(.32,0.,d))*.6;
          float core = smoothstep(.16, 0., d);
          float a = max(max(st, st2), core);
          gl_FragColor = vec4(mix(vCol, vec3(1.), .45 + .45*core)*a*vA, 1.); }`,
    transparent: !0,
    depthWrite: !1
   })), Xi(this.points.material), this.points.frustumCulled = !1, this.points.renderOrder = 22
  }
 },
 bi = class {
  constructor(t, e, n = !1, s = 0) {
   this.n = e;
   let r = new Ee;
   this.pos = new Float32Array(e * 3), this.col = new Float32Array(e * 3), this.size = new Float32Array(e), this.alpha = new Float32Array(e), r.setAttribute("position", new ve(this.pos, 3).setUsage(yi)), r.setAttribute("aColor", new ve(this.col, 3).setUsage(yi)), r.setAttribute("aSize", new ve(this.size, 1).setUsage(yi)), r.setAttribute("aAlpha", new ve(this.alpha, 1).setUsage(yi)), this.points = new cr(r, Ag(t, n, s)), this.points.frustumCulled = !1, this.k = 0
  }
  begin() {
   this.k = 0
  }
  push(t, e, n, s) {
   if (this.k >= this.n) return;
   let r = this.k++;
   this.pos[r * 3] = t.x, this.pos[r * 3 + 1] = t.y, this.pos[r * 3 + 2] = t.z, this.col[r * 3] = e[0], this.col[r * 3 + 1] = e[1], this.col[r * 3 + 2] = e[2], this.size[r] = n, this.alpha[r] = s
  }
  pushXYZ(t, e, n, s, r, o) {
   if (this.k >= this.n) return;
   let a = this.k++;
   this.pos[a * 3] = t, this.pos[a * 3 + 1] = e, this.pos[a * 3 + 2] = n, this.col[a * 3] = s[0], this.col[a * 3 + 1] = s[1], this.col[a * 3 + 2] = s[2], this.size[a] = r, this.alpha[a] = o
  }
  end() {
   let t = this.points.geometry;
   t.setDrawRange(0, this.k);
   for (let e of ["position", "aColor", "aSize", "aAlpha"]) t.attributes[e].needsUpdate = !0
  }
 };
var Rg = 60,
 Cg = 33,
 tv = Cg * Rg,
 Ei = (i, t = 0, e = 1) => Math.max(t, Math.min(e, i)),
 Et = (i, t, e) => Ei((i - t) / (e - t)),
 Ft = i => i * i * (3 - 2 * i),
 Cn = i => 1 - Math.pow(1 - i, 3),
 Ot = (i, t, e) => new U(i, t, e),
 Do = (i, t, e) => i + (t - i) * e,
 wi = [{
  a: 0,
  b: 1.5,
  key: "OVERVIEW",
  focus: -1,
  note: "the cell turns once"
 }, {
  a: 1.5,
  b: 5,
  key: "NUCLEUS",
  focus: 0,
  note: "mRNA leaves through the pores"
 }, {
  a: 5,
  b: 12.3,
  key: "RIBOSOMES",
  focus: 1,
  note: "six ribosomes load amino acids"
 }, {
  a: 12.3,
  b: 15.5,
  key: "EJECTION",
  focus: 1,
  note: "the chain leaves the exit tunnel"
 }, {
  a: 15.5,
  b: 20.5,
  key: "ROUGH ER",
  focus: 2,
  note: "the cisterna fills, calcium goes out"
 }, {
  a: 20.5,
  b: 25,
  key: "GOLGI",
  focus: 3,
  note: "the stack fills and ships"
 }, {
  a: 25,
  b: 29,
  key: "MEMBRANE",
  focus: 5,
  note: "ATP burst, exocytosis"
 }, {
  a: 29,
  b: 33,
  key: "OVERVIEW",
  focus: -1,
  note: "everything settles"
 }],
 Pg = i => wi.find(t => i >= t.a && i < t.b) || wi[wi.length - 1],
 Ig = [
  [2.5, 0, "nucleolus swells", "pre rRNA", "+18% VOLUME"],
  [4, 0, "mRNA through pore 07", "export", "1,286 NT"],
  [4.45, 0, "four strands out", "export", "NUCLEUS \u2192 RIBOSOME"],
  [6.2, 1, "polysome docks", "6 ribosomes", "6 / 6 BOUND"],
  [7, 1, "amino acids arrive", "tRNA", "6.2 AA/S"],
  [9, 1, "ribosome 03 filling", "A site", "14 STEPS"],
  [11.4, 1, "ribosome 03 at limit", "stall", "+10% SWELL"],
  [12.35, 1, "chain ejected", "214 aa", "+214 AA"],
  [13, 1, "polysome wave", "5 chains", "+5 CHAINS"],
  [15.5, 2, "cisterna filling", "lumen", "85% FULL"],
  [18.3, 2, "calcium release", "IP3R", "Ca\xB2\u207A 640 nM"],
  [20, 2, "vesicle buds off", "COPII", "ER \u2192 GOLGI"],
  [21.2, 3, "cis face fusion", "Golgi", "CIS 01 / 07"],
  [23.6, 3, "trans face swells", "cargo", "7 / 7 FILLED"],
  [24.3, 3, "carrier leaves", "TGN", "GOLGI \u2192 MEMBRANE"],
  [25, 4, "cristae charging", "\u0394\u03A8m", "-180 mV"],
  [26.8, 4, "ATP burst", "+3.1 mM", "+1.2 mM ATP"],
  [27.2, 5, "docked at membrane", "SNARE", "DOCKED"],
  [28.2, 5, "exocytosis", "release", "EXOCYTOSIS"],
  [29, -1, "cell settles", "rest", "REST"]
 ];

function tu(i, t, e) {
 let {
  group: n,
  parts: s
 } = i, r = ac(5), o = () => r(), a = s.atoms, l = a.polys, c = l[2], h = l.reduce((w, P) => w.add(P.rc), Ot(0, 0, 0)).multiplyScalar(1 / l.length), u = s.nucleus, d = ue.nucleus.c, f = s.er.curve;
 s.golgi.g.updateMatrix();
 let g = (w, P) => s.golgi.plates[w].geometry.userData.curve.getPointAt(P).applyMatrix4(s.golgi.g.matrix),
  _ = s.mito[2],
  m = ue.fuse.clone(),
  p = m.clone().lerp(Ot(we.x, we.y, m.z * .85), .1),
  y = u.poreDirs.map((w, P) => [w.x - w.z * .3, P]).sort((w, P) => w[0] - P[0]).slice(0, 4).map(w => w[1]),
  x = Ie(t, ei, {
   uColor: {
    value: zn(Gt.gold)
   },
   uA: {
    value: new lt(1, 1)
   },
   uGlow: {
    value: .3
   },
   uFlash: {
    value: 0
   },
   uUseInst: {
    value: 0
   }
  }, {
   transparent: !0,
   wobble: .5
  }),
  v = y.map((w, P) => {
   let C = u.poreDirs[w],
    Y = C.clone().multiplyScalar(ue.nucleus.r).add(d),
    ot;
   if (P === 0) {
    let ht = a.mrna.getPointAt(0);
    ot = [Y, Y.clone().add(C.clone().multiplyScalar(.08)), Y.clone().lerp(ht, .55).add(Ot(0, .05, .04)), ht]
   } else ot = [Y, Y.clone().add(C.clone().multiplyScalar(.08)), Y.clone().add(C.clone().multiplyScalar(.18)).add(Ot(o() * .1 - .05, o() * .1 - .05, .05)), Y.clone().add(C.clone().multiplyScalar(.27)).add(Ot(o() * .12 - .06, o() * .12 - .06, .06))];
   let gt = new An(ot),
    Pt = new ki(gt, 140, P === 0 ? .0042 : .0034, 6, !1),
    Ut = new ee(Pt, x);
   return Ut.renderOrder = 6, n.add(Ut), {
    mesh: Ut,
    curve: gt,
    start: 4 + P * .15,
    dur: P === 0 ? 1 : .65,
    total: Pt.index.count,
    pi: w
   }
  }),
  A = v[0].curve.getPointAt(.55),
  T = a.mrnaMesh.geometry.index.count;
 a.mrnaMesh.material.transparent = !0, l.forEach((w, P) => {
  w.loose = Ot(o() - .5, o() - .5, o() * .4).normalize().multiplyScalar(.06 + .03 * o())
 });
 let R = [],
  L = 22;
 for (let w = 0; w < L; w++) R.push({
  k: 2,
  t: 9 + 2.35 * Math.pow((w + 1) / L, .62),
  dir: Ot(o() - .5, o() - .2, o() * .6 + .2).normalize()
 });
 l.forEach((w, P) => {
  for (let C = 7 + o() * .3; C < 12.6 + .15 * P && !(P === 2 && C > 8.8); C += .32 + o() * .3) R.push({
   k: P,
   t: C + .6,
   dir: Ot(o() - .5, o() - .2, o() * .6 + .2).normalize()
  })
 });
 let b = R.filter(w => w.k === 2 && w.t >= 9).map(w => w.t),
  M = [1, 3, 0, 4, 5];
 l.forEach((w, P) => {
  w.E = P === 2 ? 12.35 : 13 + M.indexOf(P) * .15
 });
 let D = 30,
  V = Ie(t, uc, {}, {
   extra: !0
  }),
  k = new vi(1, 2),
  Z = new Float32Array(l.length * D * 4);
 k.setAttribute("aP", new Tn(Z, 4));
 let Q = new ti(k, V, l.length * D);
 Q.frustumCulled = !1;
 for (let w = 0; w < l.length * D; w++) Q.setColorAt(w, zn(Gt.rose + w % 3 * .02));
 n.add(Q);
 let W = [];
 for (let w = 0; w < D; w++) {
  let P = 1 - 2 * (w + .5) / D,
   C = Math.sqrt(1 - P * P),
   Y = w * 2.399963;
  W.push(Ot(Math.cos(Y) * C, P, Math.sin(Y) * C).multiplyScalar(.011 * (.55 + .45 * (w * 7 % 5) / 4)))
 }
 let et = () => new Ae({
   uniforms: {
    uR: {
     value: .1
    },
    uA: {
     value: 0
    },
    uC1: {
     value: zn(Gt.rose)
    },
    uC2: {
     value: zn(Gt.coral)
    }
   },
   vertexShader: "varying vec2 vUv; void main(){ vUv = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
   fragmentShader: `uniform float uR; uniform float uA; uniform vec3 uC1; uniform vec3 uC2; varying vec2 vUv;
      void main(){ float d = length(vUv); float w = 0.035 + 0.05*(1.-uA);
        float ring = smoothstep(uR - w, uR, d) * smoothstep(uR + w*0.6, uR, d);
        float halo = smoothstep(uR, 0., d) * 0.18;
        vec3 c = mix(uC1, uC2, smoothstep(0., 1., d));
        float a = (ring + halo) * uA; if(a < 0.003) discard;
        gl_FragColor = vec4(c, a); }`,
   transparent: !0,
   depthWrite: !1,
   side: We
  }),
  G = l.map(() => {
   let w = new ee(new wn(1, 1), et());
   return w.renderOrder = 30, w.visible = !1, n.add(w), w
  }),
  it = new ee(new wn(1, 1), et());
 it.material.uniforms.uC1.value = zn(Gt.gold), it.material.uniforms.uC2.value = zn(Gt.coral), it.renderOrder = 30, it.visible = !1, n.add(it);
 let rt = new ee(new wn(1, 1), et());
 rt.material.uniforms.uC1.value = zn(Gt.blue), rt.material.uniforms.uC2.value = zn(Gt.steel), rt.renderOrder = 30, rt.visible = !1, n.add(rt);
 let Mt = w => Ie(t, ei, {
   uColor: {
    value: zn(w)
   },
   uA: {
    value: new lt(.55, 1)
   },
   uGlow: {
    value: .25
   },
   uFlash: {
    value: 0
   },
   uUseInst: {
    value: 0
   }
  }, {
   transparent: !0
  }),
  Lt = new ee(new On(1, 32, 24), Mt(Gt.rose));
 Lt.renderOrder = 7, n.add(Lt);
 let Yt = new ee(new On(1, 40, 28), Mt(Gt.coral));
 Yt.renderOrder = 7, n.add(Yt);
 let J = f.getPointAt(.97).add(Ot(.01, -.01, .02)),
  st = g(0, .5),
  xt = new An([J, J.clone().lerp(st, .4).add(Ot(0, -.06, .06)), J.clone().lerp(st, .75).add(Ot(0, -.03, .05)), st]),
  at = g(6, .9),
  Dt = new An([at, at.clone().lerp(p, .35).add(Ot(.04, .02, .14)), at.clone().lerp(p, .7).add(Ot(.03, 0, .1)), p]),
  Ct = new bi(t, 1100);
 Ct.points.renderOrder = 25, n.add(Ct.points);
 let zt = new bi(t, 200, !0);
 zt.points.renderOrder = 26, n.add(zt.points);
 let _e = Array.from({
   length: 170
  }, () => ({
   d: Ot(o() - .5, o() - .5, (o() - .5) * .5).normalize(),
   sp: .5 + .5 * o(),
   c: Re(Gt.blue + (o() - .5) * .2, 1.32),
   s: .006 + .006 * o()
  })),
  Kt = f.getPointAt(.5),
  Se = Array.from({
   length: 40
  }, (w, P) => f.getPointAt(.15 + .7 * (P * .618 % 1)).add(Ot(0, .03 * Math.sin(P * 3.1), .012))),
  O = Array.from({
   length: 80
  }, () => {
   let w = Ot(o() - .5, o() - .5, o() - .5).normalize().multiplyScalar(.08).add(_.o.c),
    P = h.clone().add(Ot(o() - .5, o() - .5, o() - .5).multiplyScalar(.16)),
    C = w.clone().lerp(P, .4).add(Ot((o() - .5) * .25, (o() - .3) * .25, .12 + o() * .1));
   return {
    curve: new As(w, C, P),
    t0: 26.8 + o() * .6,
    dur: 2 + o() * .6,
    c: Re(o() < .5 ? Gt.orange : Gt.gold, 1.32),
    s: .01 + .01 * o()
   }
  }),
  Je = Array.from({
   length: 130
  }, () => ({
   d: Ot(.6, -.5, .75).add(Ot(o() - .5, o() - .5, o() - .5).multiplyScalar(.9)).normalize(),
   sp: .4 + .6 * o(),
   c: Re(o() < .5 ? Gt.coral : Gt.gold, 1.32),
   s: .007 + .01 * o(),
   t0: 28.25 + o() * .3
  })),
  kt = new bi(t, 1600, "glow");
 kt.points.renderOrder = 27, n.add(kt.points);
 let Jt = 2400,
  Rt = new Ee,
  se = new Float32Array(Jt * 6),
  wt = new Float32Array(Jt * 6);
 Rt.setAttribute("position", new ve(se, 3).setUsage(yi)), Rt.setAttribute("color", new ve(wt, 3).setUsage(yi));
 let I = new Ts(Rt, Xi(new lr({
  vertexColors: !0,
  transparent: !0,
  depthWrite: !1
 })));
 I.frustumCulled = !1, I.renderOrder = 28, n.add(I);
 let S = () => new Ae({
   uniforms: {
    uA: {
     value: 0
    },
    uW: {
     value: .06
    },
    uPh: {
     value: 0
    }
   },
   vertexShader: "varying vec2 vUv; void main(){ vUv = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
   fragmentShader: Ps + `uniform float uA; uniform float uW; uniform float uPh; varying vec2 vUv;
      void main(){ float d = length(vUv); float ang = atan(vUv.y, vUv.x)/6.2831853 + .5;
        float ring = smoothstep(0.86 - uW, 0.86, d) * smoothstep(0.86 + uW*0.5, 0.86, d);
        float halo = smoothstep(0.86, 0.2, d) * 0.10;
        vec3 c = pal(fract(ang + uPh));
        float a = (ring + halo) * uA; if(a < 0.003) discard;
        gl_FragColor = vec4(mix(c, vec3(1.), ring*0.25)*a, 1.); }`,
   transparent: !0,
   depthWrite: !1,
   side: We
  }),
  z = 24,
  $ = Array.from({
   length: z
  }, () => {
   let w = new ee(new wn(1, 1), Xi(S()));
   return w.renderOrder = 29, w.visible = !1, n.add(w), w
  }),
  tt = [],
  X = (w, P, C = {}) => tt.push({
   t: w,
   pos: P.clone(),
   s: C.s ?? .3,
   k: C.k ?? .3,
   tone: C.tone ?? o(),
   spread: C.spread ?? .25,
   rings: C.rings ?? 1,
   shake: C.shake ?? 0,
   n: C.n,
   seed: o() * 1e3
  });
 v.forEach((w, P) => X(w.start, w.curve.getPointAt(0), {
  s: .12,
  k: .3,
  tone: Gt.gold + P * .03,
  n: 26
 })), X(5.05, a.mrna.getPointAt(0), {
  s: .1,
  k: .25,
  tone: Gt.gold
 }), l.forEach((w, P) => X(6.75 + .12 * P, w.rc, {
  s: .06,
  k: .22,
  tone: Gt.violet,
  n: 14
 })), b.forEach((w, P) => X(w, c.cleft, {
  s: .035,
  k: .14,
  tone: .88 - .8 * P / b.length,
  n: 8
 })), X(12.35, c.rc, {
  s: .26,
  k: 1,
  tone: Gt.rose,
  spread: 1,
  rings: 3,
  shake: 1.4,
  n: 200
 }), l.forEach((w, P) => {
  P !== 2 && X(w.E, w.rc, {
   s: .13,
   k: .6,
   tone: Gt.rose - .1 + P * .04,
   spread: .6,
   rings: 2,
   shake: .35,
   n: 60
  })
 }), l.forEach((w, P) => X(15.3 + .05 * P, f.getPointAt(.06 + .05 * P), {
  s: .08,
  k: .22,
  tone: Gt.rose,
  n: 12
 })), X(18.3, f.getPointAt(.5), {
  s: .42,
  k: .85,
  tone: Gt.blue,
  spread: .5,
  rings: 2,
  shake: .7,
  n: 120
 }), X(20, f.getPointAt(.97), {
  s: .2,
  k: .45,
  tone: Gt.rose,
  rings: 1,
  shake: .25,
  n: 40
 }), X(21.2, g(0, .5), {
  s: .2,
  k: .45,
  tone: Gt.red,
  rings: 2,
  shake: .25,
  n: 40
 });
 for (let w = 0; w < 7; w++) X(21.9 + w * .3, g(w, .5), {
  s: .14,
  k: .32,
  tone: Gt.red - w * .03,
  n: 22
 });
 X(24.3, g(6, .9), {
  s: .3,
  k: .55,
  tone: Gt.orange,
  spread: .5,
  rings: 2,
  shake: .35,
  n: 60
 }), X(26.8, _.o.c, {
  s: .5,
  k: .85,
  tone: Gt.orange,
  spread: .4,
  rings: 2,
  shake: .7,
  n: 120
 }), X(28.2, p, {
  s: .7,
  k: 1.2,
  tone: Gt.gold,
  spread: 1,
  rings: 3,
  shake: 1.3,
  n: 220
 });
 let yt = [...s.mito.map(w => w.o.c), ue.nucleus.c.clone().add(Ot(.12, .1, .15)), ue.nucleus.c.clone().add(Ot(-.13, -.06, .14)), ...ue.clusters.map(w => w[0].clone()), f.getPointAt(.3), f.getPointAt(.7), g(3, .3), g(5, .7)];
 for (let w = 0; w < s.vesicles.count; w++) {
  let P = new $t;
  s.vesicles.getMatrixAt(w, P), yt.push(Ot(0, 0, 0).setFromMatrixPosition(P))
 }
 for (let w = 0; w < 64; w++) {
  let P = 1.7 + 29.4 * (w + o() * .8) / 64;
  X(P, yt[Math.floor(o() * yt.length)], {
   s: .07 + .09 * o(),
   k: .16 + .14 * o(),
   tone: o(),
   n: 10 + Math.floor(o() * 14)
  })
 }
 for (let w = 0; w < 12; w++) X(29.2 + w * .15, yt[w * 5 % yt.length], {
  s: .18,
  k: .3,
  tone: w / 12,
  n: 20
 });
 tt.sort((w, P) => w.t - P.t);
 let ct = (w, P) => {
  let C = Math.sin(w * 127.1 + P * 311.7) * 43758.5453;
  return C - Math.floor(C)
 };
 tt.forEach(w => {
  w.c = Re(w.tone, 1.32), w.c2 = Re(w.tone + .1, 1.32), w.c3 = Re(w.tone - .08, 1.32), w.c4 = Re(w.tone + .12, 1.32);
  let P = w.n ?? Math.round(10 + 70 * w.k);
  w.sp = new Float32Array(P * 8);
  for (let C = 0; C < P; C++) {
   let Y = ct(w.seed, C),
    ot = ct(w.seed + 1, C),
    gt = ct(w.seed + 2, C),
    Pt = ct(w.seed + 3, C),
    Ut = Y * 6.2832,
    ht = ot * 2 - 1,
    Xt = Ot(Math.cos(Ut) * Math.sqrt(1 - ht * ht), Math.sin(Ut) * Math.sqrt(1 - ht * ht), ht * .6 + .4).normalize(),
    jt = Re(w.tone + (Y - .5) * w.spread, 1.32);
   w.sp.set([Xt.x, Xt.y, Xt.z, .45 + .6 * gt, w.s * (.35 + .9 * Pt) * 1.3, jt[0], jt[1], jt[2]], C * 8)
  }
 });
 let vt = (w, P) => {
   let C = Math.sin(w * 127.1 + P * 311.7) * 43758.5453;
   return C - Math.floor(C)
  },
  ne = w => {
   let P = 0;
   for (let C of tt) {
    let Y = w - C.t;
    Y >= 0 && Y < .8 && C.shake && (P += C.shake * Math.exp(-Y * 7))
   }
   return P
  },
  nt = s.web.lines.geometry.attributes.position.array,
  mt = [];
 for (let w = 0; w < nt.length / 6 && mt.length < 180; w += 7) mt.push({
  a: Ot(nt[w * 6], nt[w * 6 + 1], nt[w * 6 + 2]),
  b: Ot(nt[w * 6 + 3], nt[w * 6 + 4], nt[w * 6 + 5]),
  n: 2 + Math.floor(o() * 7),
  ph: o(),
  c: Re(o(), 1.32)
 });
 let bt = Math.PI * 2 / 33,
  Bt = s.mito.map(w => ({
   p: w.g.position.clone(),
   q: w.g.quaternion.clone()
  })),
  _t = {
   q: s.golgi.g.quaternion.clone()
  },
  Qt = [];
 {
  let w = new $t,
   P = Ot(0, 0, 0),
   C = Ot(0, 0, 0),
   Y = new Le;
  for (let ot = 0; ot < s.vesicles.count; ot++) s.vesicles.getMatrixAt(ot, w), w.decompose(P, Y, C), Qt.push({
   p: P.clone(),
   r: C.x,
   ph: o() * 6.283,
   k: 2 + Math.floor(o() * 5)
  })
 }
 let Vt = new Le,
  de = Ot(0, 1, 0),
  N = Ot(0, 0, 1),
  dt = new Nt(.4, .85, 1),
  q = new Nt(...Re(Gt.gold, 1.32)),
  K = u.poreDirs.map((w, P) => v.find(C => C.pi === P) || null),
  ft = Re(Gt.gold, 1.32),
  pt = Re(Gt.rose, 1.32),
  Ht = Re(Gt.blue, 1.32),
  ge = Ot(0, 0, 0),
  Ne = Ot(0, 0, 0),
  le = Ot(0, 0, 0),
  en = Ot(0, 0, 0),
  Fe = new $t,
  qi = new Le,
  ze = Ot(0, 0, 0),
  _n = Ot(0, 0, 0),
  Yi = new Nt,
  ii = [0, 0, 0],
  pr = w => {
   let P = 0,
    C = 0;
   for (let ot of b) w >= ot && (P += Ft(Et(w, ot, ot + .12)), C += Math.exp(-(w - ot) * 8) * Math.sin((w - ot) * 34));
   let Y = P / b.length;
   return Y *= 1 - Ft(Et(w, 12.4, 12.9)), {
    L: Y,
    wob: C * .05 * (1 - Et(w, 12.3, 12.5))
   }
  },
  Zi = (w, P) => {
   if (w === 2) return pr(P);
   let C = l[w];
   return {
    L: .78 * Ft(Et(P, 7.2, C.E - .1)) * (1 - Ft(Et(P, C.E, C.E + .5))),
    wob: 0
   }
  },
  mr = w => .88 - .8 * w,
  Ji = w => w >= 12.3 && w < 12.35 ? 12.3 : w;

 function gr(w, P) {
  let C = w;
  t.uTime.value = C;
  let Y = {
    t: C,
    phase: Pg(C)
   },
   ot = Ft(Ft(Et(C, 0, 1.5))) * Math.PI * 2,
   gt = Ft(Et(C, 1.5, 3.5)) * (1 - Ft(Et(C, 30.6, 32.6))),
   Pt = E(C),
   Ut = 1 - .75 * Ei((Pt - 1.2) / 2.5);
  n.rotation.y = ot + .3 * Math.sin((C - 1.5) / 15 * Math.PI * 2) * gt * Ut, n.rotation.x = .04 * Math.sin((C - 1.5) / 11 * Math.PI * 2) * gt;
  let ht = ne(C);
  n.rotation.z = .035 * ht * Math.sin(C * 61), n.rotation.x += .025 * ht * Math.cos(C * 53), n.updateMatrixWorld(!0), Y.yaw = n.rotation.y, s.ribbonsBack && (s.ribbonsBack.visible = C > .12 && C < 1.42), t.uNeon.value = 1 + .12 * Math.sin(C * bt * 3) + .7 * Math.min(1.2, ht), s.glints && (s.glints.tw.points.material.uniforms.uBoost.value = Math.min(1, ht * 1.5)), s.sparkle && (s.sparkle.tw.points.material.uniforms.uBoost.value = Math.min(1, ht * 1.5)), s.halos && (s.halos.material.uniforms.uK.value = .13 * (1 - .45 * Ei((Pt - 2) / 6))), s.mito.forEach((B, j) => {
   let St = Bt[j];
   B.g.position.set(St.p.x + .006 * Math.sin(C * bt * (3 + j) + j), St.p.y + .006 * Math.cos(C * bt * (4 + j) + j * 2), St.p.z + .004 * Math.sin(C * bt * 5 + j)), B.g.quaternion.copy(St.q).multiply(Vt.setFromAxisAngle(de, .22 * Math.sin(C * bt * (2 + j) + j * 1.7)))
  }), s.golgi.g.quaternion.copy(_t.q).multiply(Vt.setFromAxisAngle(N, .05 * Math.sin(C * bt * 4))), s.golgi.g.scale.setScalar(1 + .02 * Math.sin(C * bt * 6)), u.g.scale.setScalar(1 + .012 * Math.sin(C * bt * 5)), u.nucleolus.rotation.y = C * bt, Qt.forEach((B, j) => {
   let St = C * bt * B.k + B.ph,
    ce = B.r * (1 + .05 * Math.sin(St * 2));
   Fe.compose(ze.set(B.p.x + .007 * Math.sin(St), B.p.y + .009 * Math.cos(St * 1 + B.ph), B.p.z + .005 * Math.sin(St + 1.3)), qi, _n.set(ce, ce, ce)), s.vesicles.setMatrixAt(j, Fe)
  }), s.vesicles.instanceMatrix.needsUpdate = !0;
  let Xt = Ft(Et(C, 2.5, 4)) * (1 - Ft(Et(C, 4.6, 6.5)));
  u.nucleolus.material.uniforms.uDark.value = .45 * Xt, u.nucleolus.material.uniforms.uGlow.value = .12 * Xt * (.6 + .4 * Math.sin(C * 9)), u.nucleolus.scale.setScalar(.15 * (1 + .12 * Xt)), u.chrom.material.uniforms.uGlow.value = .25 * Xt;
  for (let B = 0; B < u.poreDirs.length; B++) {
   let j = K[B],
    St = j ? Math.exp(-Math.max(0, C - j.start) * 4) * (C >= j.start ? 1 : 0) : 0,
    ce = j ? Ft(Et(C, 3.4, j.start)) * .35 * (C < j.start ? 1 : 0) : 0;
   Yi.copy(dt).lerp(q, Math.min(1, St + ce)), u.pores.setColorAt(B, Yi)
  }
  u.pores.instanceColor.needsUpdate = !0, u.poreMat.uniforms.uUseInst.value = 1;
  let jt = 1 - Ft(Et(C, 30, 31.6));
  v.forEach(B => {
   let j = Ft(Et(C, B.start, B.start + B.dur));
   B.mesh.geometry.setDrawRange(0, Math.floor(j * B.total / 6) * 6), B.mesh.visible = j > 0 && jt > 0
  }), x.uniforms.uA.value.set(jt, jt), x.uniforms.uFlash.value = .4 * Math.exp(-Math.max(0, C - 4) * 2) * (C > 4 ? 1 : 0);
  let fe = Ft(Et(C, 4.9, 6.2));
  a.mrnaMesh.geometry.setDrawRange(0, Math.floor(fe * T / 6) * 6), a.mrnaMesh.visible = fe > 0 && jt > 0, a.mrnaMesh.material.uniforms.uA.value.set(jt, jt);
  let Ce = Ji(C),
   ae = a.mesh.instanceColor.array,
   Tt = a.aP,
   xn = Ft(Et(C, 29.6, 32.4)),
   re = 0;
  l.forEach((B, j) => {
   let St = Ft(Et(C, 6.2 + .12 * j, 6.75 + .12 * j)),
    ce = en.copy(B.loose).multiplyScalar(1 - St + xn * St),
    {
     L: te,
     wob: Pn
    } = Zi(j, Ce);
   j === 2 && (re = te);
   let Ke = j === 2,
    In = 1 + .015 * Math.sin(C * 3 + j),
    ye = 0,
    Te = 0,
    fn = 0,
    Qe = 0;
   if (Ke) {
    let he = Ft(Et(Ce, 11.4, 12.2));
    In = 1 + .1 * he, In *= 1 - .04 * Ft(Et(Ce, 12.2, 12.3)), fn = he, Qe = .0014 * he * (Ce < 12.3 ? 1 : 0)
   } else In *= 1 + .05 * Ft(Et(C, B.E - .6, B.E - .05)) * (C < B.E ? 1 : 0), fn = .6 * Ft(Et(C, B.E - .5, B.E)) * (C < B.E + .2 ? 1 : 0);
   let xe = C - B.E;
   if (xe >= 0) {
    let he = Ke ? 1 : .5;
    xe < .067 ? (ye = .014 * he * Math.sin(xe / .067 * Math.PI / 2), Te = xe / .067) : (ye = .014 * he * Math.exp(-(xe - .067) * 6) * Math.cos((xe - .067) * 20), Te = Math.exp(-(xe - .067) * 7));
    let Ln = Ke ? .956 * 1.1 : 1.05,
     ji = xe < .067 ? Do(Ln, 1.06, xe / .067) : 1 + .06 * Math.exp(-(xe - .067) * 7) * Math.cos((xe - .067) * 24);
    Ke || (In *= 1), In = xe < .6 ? ji : 1, fn *= Math.exp(-xe * 6)
   }
   let Ds = (B.now || (B.now = Ot(0, 0, 0))).copy(B.rc).add(ce).addScaledVector(B.exitDir, -ye);
   Qe > 0 && Ds.add(ge.set(Math.sin(C * 97 + j), Math.sin(C * 113 + j * 2), Math.sin(C * 89)).multiplyScalar(Qe));
   let Ki = .016 * B.s,
    Us = .04 * B.s,
    Ns = mr(te) - (Ke ? .08 * Ft(Et(Ce, 11.4, 12.2)) * (xe < 0 ? 1 : 0) : 0),
    Fs = Re(Ns, 1.32);
   B.list.forEach((he, Ln) => {
    let ji = B.start + Ln;
    if (ze.copy(he.lp).multiplyScalar(In), he.sub === 1 && (ze.y += .006 * Te), he.sub === 1 && te > .05) {
     let kn = .0011 * te * (Ke ? 1.4 : .7);
     ze.x += Math.sin(C * 47 + Ln * 1.3) * kn, ze.y += Math.cos(C * 53 + Ln * .7) * kn, ze.z += Math.sin(C * 41 + Ln) * kn
    }
    ze.applyQuaternion(B.q).add(Ds), Fe.compose(ze, qi, _n.set(he.r, he.r, he.r).multiplyScalar(In)), a.mesh.setMatrixAt(ji, Fe);
    let xr = (he.lp.y - Ki) / (Us - Ki),
     Hs = te + Pn * Math.sin(he.lp.x * 400 + C * 20),
     Vs = he.sub === 1 ? Ei((Hs - xr) * 12 + .5) : .35 * te,
     ko = he.c,
     Gs = Math.abs(he.lp.y - .02 * B.s) < .006 * B.s ? fn : 0;
    for (let kn = 0; kn < 3; kn++) ae[ji * 3 + kn] = Do(ko[kn], Fs[kn], Vs);
    let su = he.sub === 1 ? Math.max(0, 1 - Math.abs(Hs - xr) * 9) * (te > .02 && te < .98 ? 1 : 0) : 0;
    Tt[ji * 4] = Vs * (.2 + .5 * te) + Gs * .55 + su * .45
   });
   let Os = Math.floor(Ei(te) * D * (Ke ? 1 : .7)) || 0,
    Bs = Ne.copy(B.exit).add(ce).addScaledVector(B.exitDir, -ye),
    zs = B.p1 || (B.p1 = B.exitDir.clone().cross(Ot(0, 0, 1)).normalize()),
    _r = B.p2 || (B.p2 = B.exitDir.clone().cross(zs).normalize()),
    qe = xe >= 0,
    ks = qe ? Ke ? D : Math.floor(D * .7 * .78) : Os,
    Ti = Math.max(0, xe),
    Qi = Ft(Et(Ti, 0, .5)),
    je = Ft(Et(C, 13.9 + .1 * j, 15.3 + .05 * j)),
    nu = B.erT || (B.erT = f.getPointAt(.06 + .05 * j).add(Ot(0, -.01, -.01))),
    mc = .09 * (1 - Math.exp(-Ti * 5)),
    iu = le.copy(Bs).addScaledVector(B.exitDir, mc).lerp(nu, je),
    gc = 1 - Ft(Et(C, 15 + .05 * j, 15.6 + .05 * j));
   for (let he = 0; he < D; he++) {
    let Ln = j * D + he;
    if (!(he < ks && (!qe || gc > 0))) {
     Fe.makeScale(0, 0, 0), Q.setMatrixAt(Ln, Fe);
     continue
    }
    let xr = he * .0062,
     Hs = .006 * Math.min(1, he / 4),
     Vs = ze.copy(Bs).addScaledVector(B.exitDir, xr + (qe ? mc : 0)).addScaledVector(zs, Math.cos(he * .55) * Hs).addScaledVector(_r, Math.sin(he * .55) * Hs);
    qe && Vs.lerp(ge.copy(iu).add(W[he]), Qi);
    let ko = Vs,
     Gs = .0042 * (qe ? (1 - .2 * Qi) * gc : 1);
    Fe.compose(ko, qi, _n.set(Gs, Gs, Gs)), Q.setMatrixAt(Ln, Fe), Z[Ln * 4] = .35 + .4 * (qe ? Math.exp(-Ti * 2) : te)
   }
   let Ai = G[j],
    zo = Ke ? .6 : .45;
   if (xe >= 0 && xe < zo) {
    Ai.visible = !0, Ai.position.copy(Ds), Ai.quaternion.copy(n.quaternion).invert().multiply(P.quaternion);
    let he = Ke ? .36 : .2;
    Ai.scale.setScalar(he), Ai.material.uniforms.uR.value = .08 + .88 * Cn(xe / zo), Ai.material.uniforms.uA.value = Math.pow(1 - xe / zo, 1.5) * (Ke ? 1 : .7)
   } else Ai.visible = !1
  }), a.mesh.instanceMatrix.needsUpdate = !0, a.mesh.instanceColor.needsUpdate = !0, a.mesh.geometry.attributes.aP.needsUpdate = !0, Q.instanceMatrix.needsUpdate = !0, Q.geometry.attributes.aP.needsUpdate = !0, Y.heroFill = re, Ct.begin(), zt.begin();
  for (let B of R) {
   let j = l[B.k],
    St = B.t - .7;
   if (C < St || C > B.t + .12) continue;
   let ce = ge.copy(j.cleft).add(j.now).sub(j.rc);
   if (C < B.t) {
    let te = Ft(Et(C, St, B.t)),
     Pn = ze.copy(ce).addScaledVector(B.dir, .075).lerp(ce, te);
    Pn.y += .012 * Math.sin(te * Math.PI), Ct.push(Pn, ft, .0065, Et(C, St, St + .15))
   } else {
    let te = Et(C, B.t, B.t + .12);
    zt.push(ce, ft, .012 * (1 - te) + .004, .7 * (1 - te))
   }
  }
  for (let B = 0; B < 10; B++) {
   let j = C - 12.35;
   if (j < 0 || j > 1.1) break;
   let St = Ot(Math.sin(B * 2.4), Math.cos(B * 1.7) * .6 + .4, .5 + .3 * Math.sin(B)).normalize(),
    ce = c.cleft.clone().add(St.multiplyScalar(.035 * Cn(Math.min(1, j / .4)))).add(Ot(0, -.02 * j * j, 0));
   Ct.push(ce, pt, .0045, 1 - Et(j, .4, 1.1))
  } {
   let B = C - 18.3;
   if (B >= 0 && B < 1.6) {
    for (let St of _e) {
     let ce = ze.copy(Kt).addScaledVector(St.d, .26 * St.sp * Cn(Math.min(1, B / 1.3)));
     Ct.push(ce, St.c, St.s, (1 - Et(B, .6, 1.6)) * .95)
    }
    zt.push(Kt, Ht, .18 * Math.exp(-B * 5), Math.exp(-B * 4)), rt.visible = B < .7, rt.position.copy(Kt), rt.quaternion.copy(n.quaternion).invert().multiply(P.quaternion), rt.scale.setScalar(.5), rt.material.uniforms.uR.value = .08 + .9 * Cn(B / .7), rt.material.uniforms.uA.value = Math.pow(1 - Math.min(1, B / .7), 1.5)
   } else rt.visible = !1;
   let j = Ft(Et(C, 15.5, 18.3)) * (C < 18.3 ? 1 : 0);
   for (let St = 0; St < 40 && j > 0; St++) Ct.push(Se[St], Ht, .005, j * (.5 + .5 * Math.sin(C * 6 + St)))
  }
  for (let B of O) {
   let j = (C - B.t0) / B.dur;
   if (j < 0 || j > 1) continue;
   let St = B.curve.getPoint(Ft(j), ze),
    ce = Et(j, 0, .08) * (1 - Et(j, .75, 1));
   Ct.push(St, B.c, B.s, ce), zt.push(St, B.c, B.s * 1.8, ce * (j < .3 ? .7 : .3))
  }
  for (let B of Je) {
   let j = C - B.t0;
   if (j < 0 || j > 1.8) continue;
   let St = ze.copy(p).addScaledVector(B.d, .3 * B.sp * Cn(Math.min(1, j / 1.5)));
   Ct.push(St, B.c, B.s * (1 + j * .8), (1 - Et(j, .7, 1.8)) * .9)
  }
  kt.begin();
  let He = 0,
   dn = 0,
   Oe = 0,
   si = [0, 0, 0];
  for (let B of tt) {
   let j = C - B.t;
   if (j < 0) break;
   if (j > 1.3) continue;
   let St = B.c,
    ce = Math.exp(-j * 9);
   if (kt.push(B.pos, St, B.s * (.06 + .17 * (1 - Math.exp(-j * 16))), ce * Math.min(1, .3 + .7 * B.k) * .8), B.k >= .3 && zt.push(B.pos, B.c2, B.s * .3 * Math.exp(-j * 5), Math.exp(-j * 5) * .8), B.k >= .55) {
    let ye = Ei(j / .55);
    kt.push(B.pos, B.c3, B.s * (.15 + .55 * Cn(ye)), .55 * Math.pow(1 - ye, 2) * B.k), kt.push(B.pos, B.c4, B.s * (.1 + .4 * Cn(Ei((j - .06) / .5))), .45 * Math.pow(1 - Ei((j - .06) / .5), 2) * B.k)
   }
   if (B.k >= .55) {
    Oe += B.k * Math.exp(-j * 11);
    for (let ye = 0; ye < 3; ye++) si[ye] += St[ye] * B.k * Math.exp(-j * 11)
   }
   let te = B.sp,
    Pn = te.length / 8,
    Ke = 4.5,
    In = Math.exp(-Ke * j);
   for (let ye = 0; ye < Pn && He < Jt; ye++) {
    let Te = ye * 8,
     fn = te[Te + 3];
    if (j > fn) continue;
    let Qe = te[Te + 4],
     xe = Qe / Ke * (1 - In),
     Ds = Qe * In,
     Ki = xe + B.s * .02,
     Us = Math.max(0, xe - Ds * .07 - .004) + B.s * .02,
     Ns = B.pos.x + te[Te] * Ki,
     Fs = B.pos.y + te[Te + 1] * Ki,
     Os = B.pos.z + te[Te + 2] * Ki,
     Bs = B.pos.x + te[Te] * Us,
     zs = B.pos.y + te[Te + 1] * Us,
     _r = B.pos.z + te[Te + 2] * Us,
     qe = Math.pow(1 - j / fn, 1.6) * (.5 + .5 * B.k),
     ks = te[Te + 5],
     Ti = te[Te + 6],
     Qi = te[Te + 7],
     je = He * 6;
    se[je] = Ns, se[je + 1] = Fs, se[je + 2] = Os, se[je + 3] = Bs, se[je + 4] = zs, se[je + 5] = _r, wt[je] = ks * qe * 1.6, wt[je + 1] = Ti * qe * 1.6, wt[je + 2] = Qi * qe * 1.6, wt[je + 3] = ks * qe * .2, wt[je + 4] = Ti * qe * .2, wt[je + 5] = Qi * qe * .2, He++, ii[0] = ks, ii[1] = Ti, ii[2] = Qi, kt.pushXYZ(Ns, Fs, Os, ii, .003 + B.s * .03, qe * .85), (ye & 1) === 0 && kt.pushXYZ((Ns + Bs) * .5, (Fs + zs) * .5, (Os + _r) * .5, ii, .002 + B.s * .018, qe * .45)
   }
   for (let ye = 0; ye < B.rings && dn < z; ye++) {
    let Te = j - ye * .07,
     fn = .5 + .18 * ye;
    if (Te < 0 || Te > fn) continue;
    let Qe = $[dn++],
     xe = B.s * (.22 + .12 * ye) * Cn(Te / fn) + .004;
    Qe.visible = !0, Qe.position.copy(B.pos), Qe.quaternion.copy(n.quaternion).invert().multiply(P.quaternion), Qe.scale.setScalar(xe * 2 / .86), Qe.material.uniforms.uA.value = Math.pow(1 - Te / fn, 1.3) * Math.min(1.6, .5 + 1.1 * B.k), Qe.material.uniforms.uW.value = .09 + .2 * (1 - Te / fn), Qe.material.uniforms.uPh.value = B.tone + ye * .33 + C * .4
   }
  }
  for (; dn < z; dn++) $[dn].visible = !1;
  Rt.setDrawRange(0, He * 2), Rt.attributes.position.needsUpdate = !0, Rt.attributes.color.needsUpdate = !0;
  for (let B of mt) {
   let j = (C * B.n / 33 + B.ph) % 1;
   kt.push(ze.copy(B.a).lerp(B.b, j), B.c, .009, Math.sin(Math.PI * j) * .9)
  }
  kt.end(), Ct.end(), zt.end(), Y.flash = Math.min(1.5, Oe), Y.flashC = Oe > 0 ? si.map(B => B / Oe) : [1, 1, 1], Y.shakeA = ht;
  let pe = .15 * Ft(Et(C, 13.9, 15.5)) + .7 * Ft(Et(C, 15.5, 18.3)),
   nn = Ft(Et(C, 20.2, 30)),
   ri = Ft(Et(C, 15.5, 18.3)) * (1 - .85 * Ft(Et(C, 18.3, 18.7))) * (1 - Ft(Et(C, 19, 23))),
   $e = .45 * Math.exp(-Math.max(0, C - 18.3) * 5) * (C > 18.3 ? 1 : 0) + .25 * Math.exp(-Math.max(0, C - 20) * 6) * (C > 20 ? 1 : 0);
  s.er.main.forEach((B, j) => {
   let St = B.material.uniforms;
   St.uFill.value = pe * (1 - nn) * (1 - j * .06), St.uCa.value = ri, St.uFlash.value = $e
  }), Y.erFill = pe * (1 - nn), Y.ca = ri;
  {
   let B = C >= 18.9 && C < 21.5;
   if (Lt.visible = B, B) {
    let St = .034 * Cn(Et(C, 18.9, 20)) * (1 + .08 * Math.sin(Et(C, 18.9, 20) * Math.PI * 3) * (1 - Et(C, 19.7, 20))),
     ce = Ft(Et(C, 20, 21.2)),
     te = xt.getPointAt(ce).add(Ot(0, .004 * Math.sin(C * 7), 0)),
     Pn = Ft(Et(C, 21.2, 21.5));
    Lt.position.copy(te), Lt.scale.setScalar(Math.max(1e-4, St * (1 - Pn))), Lt.material.uniforms.uFlash.value = .3 * Math.exp(-Math.max(0, C - 20) * 4) * (C > 20 ? 1 : 0)
   }
  }
  s.golgi.plates.forEach((B, j) => {
   let St = 21.4 + j * .3,
    ce = Ft(Et(C, St, St + .5)) * (1 - Ft(Et(C, 25.5, 30.5))),
    te = (j === 0 ? .5 * Math.exp(-Math.max(0, C - 21.2) * 5) * (C > 21.2 ? 1 : 0) : 0) + .35 * Math.exp(-Math.max(0, C - St) * 5) * (C > St ? 1 : 0);
   B.material.uniforms.uFill.value = ce, B.material.uniforms.uFlash.value = te * (1 - Ft(Et(C, 25.5, 30.5)))
  }), Y.golgiFill = s.golgi.plates.reduce((B, j) => B + j.material.uniforms.uFill.value, 0) / s.golgi.plates.length;
  {
   let B = C >= 23.6 && C < 29;
   if (Yt.visible = B, B) {
    let j = Cn(Et(C, 23.6, 24.3)),
     St = Ft(Et(C, 24.3, 27.2)),
     ce = Dt.getPointAt(St);
    C >= 27.2 && C < 28.2 && ce.add(Ot(Math.sin(C * 91), Math.sin(C * 77), Math.sin(C * 83)).multiplyScalar(.0022));
    let te = Ft(Et(C, 28.2, 29));
    Yt.position.copy(ce), Yt.scale.setScalar(Math.max(1e-4, .05 * j * (1 - te)));
    let Pn = Do(Gt.coral, Gt.gold, Ft(Et(C, 24.3, 27.2)));
    Yt.material.uniforms.uColor.value.setRGB(...Re(Pn, 1.32)), Yt.material.uniforms.uFlash.value = .25 * Ft(Et(C, 27.6, 28.2)) * (1 - te)
   }
   Y.carrier = B ? Ft(Et(C, 24.3, 27.2)) : 0
  } {
   let B = Ft(Et(C, 25, 26.8)) * (1 - Ft(Et(C, 27.4, 30)));
   _.innerMat.uniforms.uFill.value = B, _.innerMat.uniforms.uFlash.value = .35 * Math.exp(-Math.max(0, C - 26.8) * 4) * (C > 26.8 ? 1 : 0), _.shellMat.uniforms.uGlow.value = .05 + .25 * B, Y.mitoFill = B
  } {
   let B = Math.exp(-Math.max(0, C - 28.5) * 1.8) * Ft(Et(C, 28.1, 28.5)),
    j = n.localToWorld(m.clone());
   s.shells.forEach(ce => {
    ce.material.uniforms.uFuse.value.copy(j), ce.material.uniforms.uFuseK.value = B
   }), s.lobes.material.uniforms.uFuse.value.copy(j), s.lobes.material.uniforms.uFuseK.value = B, s.bowl.material.uniforms.uFuse.value.copy(j), s.bowl.material.uniforms.uFuseK.value = B;
   let St = C - 28.2;
   St >= 0 && St < .9 ? (it.visible = !0, it.position.copy(p), it.quaternion.copy(n.quaternion).invert().multiply(P.quaternion), it.scale.setScalar(.42), it.material.uniforms.uR.value = .08 + .9 * Cn(St / .9), it.material.uniforms.uA.value = Math.pow(1 - St / .9, 1.4)) : it.visible = !1, Y.fuse = B
  }
  return Y.shake = [Math.sin(C * 91.7) * ht * 4, Math.cos(C * 77.3) * ht * 4], Y.zoom = Pt, Y.events = Ig.filter(B => B[0] <= C), Y
 }
 let Ls = {
   C0: () => Ot(0, 0, 0),
   NUC: () => d.clone().add(Ot(-.09, .02, .09)),
   STRAND: () => A.clone(),
   POLY: () => h.clone(),
   RIBO: () => c.rc.clone().add(Ot(0, -.004, 0)),
   ERIN: () => f.getPointAt(.12),
   ERMID: () => f.getPointAt(.42),
   ERMID2: () => f.getPointAt(.62),
   BUD: w => xt.getPointAt(Ft(Et(w, 20, 21.2))),
   GOLGI: () => g(3, .5),
   TRANS: () => g(5, .75),
   BIGVES: w => Dt.getPointAt(Ft(Et(w, 24.3, 27.2))),
   MITOFUSE: () => _.o.c.clone().lerp(p, .45)
  },
  $i = [
   [0, "C0", 1],
   [1.5, "C0", 1],
   [2, "NUC", 2.6],
   [4, "NUC", 2.85],
   [4.4, "STRAND", 2.9],
   [5, "STRAND", 3],
   [5.45, "POLY", 4.5],
   [8, "POLY", 4.9],
   [8.45, "RIBO", 9],
   [12.3, "RIBO", 9.8],
   [12.9, "RIBO", 9.8],
   [13.3, "POLY", 5],
   [15.5, "ERIN", 5.3],
   [15.95, "ERMID", 3],
   [18.9, "ERMID2", 3.2],
   [19.3, "BUD", 3.6],
   [20, "BUD", 3.7],
   [21.2, "BUD", 3.5],
   [21.6, "GOLGI", 3.4],
   [24.3, "TRANS", 3.7],
   [24.6, "BIGVES", 3.6],
   [25, "BIGVES", 3.5],
   [25.45, "MITOFUSE", 2.2],
   [29, "MITOFUSE", 2.4],
   [29.6, "C0", 1],
   [33, "C0", 1]
  ],
  Bo = w => {
   let Y = w - 1;
   return .18 * (w < .5 ? 4 * w * w * w : 1 - Math.pow(-2 * w + 2, 3) / 2) + .82 * (1 + 2.05 * Y * Y * Y + 1.05 * Y * Y)
  };

 function vr(w) {
  let P = 0;
  for (; P < $i.length - 2 && w >= $i[P + 1][0];) P++;
  let C = $i[P],
   Y = $i[P + 1],
   ot = Et(w, C[0], Y[0]);
  return {
   a: C,
   b: Y,
   k: Y[0] - C[0] <= .7 ? Bo(ot) : ot
  }
 }

 function E(w) {
  let {
   a: P,
   b: C,
   k: Y
  } = vr(w);
  return Math.exp(Do(Math.log(P[2]), Math.log(C[2]), Y)) * (1 + .05 * Math.min(1.5, ne(w)))
 }

 function F(w) {
  let {
   a: P,
   b: C,
   k: Y
  } = vr(w);
  return Ls[P[1]](w).lerp(Ls[C[1]](w), Y)
 }
 let H = {
  nucleus: d.clone().add(Ot(-.04, .06, .19)),
  polysome: h.clone(),
  er: f.getPointAt(.45),
  golgi: g(3, .5),
  mito: _.o.c.clone(),
  mitoB: s.mito[1].o.c.clone(),
  fuse: m.clone()
 };
 return {
  update: gr,
  cameraZoom: E,
  cameraTarget: F,
  anchors: H
 }
}
export { jh as buildCell, tu as buildStory, we as CELL_CENTER, ue as CELL_LAYOUT, Re as palTone, Gt as PAL_T, Wt as PAL_W, Ps as PAL_GLSL, wi as STORY_PHASES, Ig as STORY_EVENTS };

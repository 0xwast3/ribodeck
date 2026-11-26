// the prism-cell model inside the glass: built by its own code, driven by its own story clock,
// split into assemblies so it can burst and gather with the rest of the instrument
import * as THREE from 'three';
import { buildCell, buildStory, CELL_CENTER, CELL_R } from './prism/core.js';

const FADE_GLSL = `uniform float uCF;
float cfB(vec2 p){ vec2 q = mod(floor(p), 4.); float i = q.x + q.y * 4.;
  float t = i < .5 ? 0. : i < 1.5 ? 8. : i < 2.5 ? 2. : i < 3.5 ? 10. : i < 4.5 ? 12. : i < 5.5 ? 4. : i < 6.5 ? 14. : i < 7.5 ? 6. :
            i < 8.5 ? 3. : i < 9.5 ? 11. : i < 10.5 ? 1. : i < 11.5 ? 9. : i < 12.5 ? 15. : i < 13.5 ? 7. : i < 14.5 ? 13. : 5.;
  return (t + .5) / 16.; }
`;

export function makeCell(center, scale) {
  const U = {
    uTime: { value: 0 }, uCut: { value: new THREE.Vector4() }, uCenter: { value: new THREE.Vector3() },
    uCam: { value: new THREE.Vector3() }, uL1: { value: new THREE.Vector3(-0.55, 0.65, 0.55).normalize() },
    uL2: { value: new THREE.Vector3(0.7, -0.3, 0.6).normalize() }, uPx: { value: 1 }, uNeon: { value: 1 }
  };
  const scene = new THREE.Scene();
  const cell = buildCell(U);
  const g = cell.group;
  g.scale.setScalar(scale);
  g.position.copy(center).addScaledVector(CELL_CENTER, -scale);
  scene.add(g);
  const story = buildStory(cell, U, scene);
  U.uCenter.value.copy(center);

  // every top level piece becomes an assembly: a wrapper the burst can throw, a fade every material reads
  const kids = [...g.children];
  const asm = [];
  const box = new THREE.Box3(), c = new THREE.Vector3();
  g.updateMatrixWorld(true);
  // measure every piece where it sits before wrapping it, so the throw points away from the centre
  const meas = kids.map((k, i) => {
    box.setFromObject(k, true);
    let d = new THREE.Vector3(0, 1, 0), r = 0;
    if (!box.isEmpty()) {
      box.getCenter(c);
      d = c.clone().sub(center);
      r = d.length();
      if (r < 0.05) d.set(Math.sin(i * 2.4), 0.55, Math.cos(i * 2.4) * 0.7);
      d.normalize();
    }
    return { d, r };
  });
  kids.forEach((k, i) => {
    const w = new THREE.Group();
    g.add(w); w.add(k);
    const { d, r } = meas[i];
    // inner parts land first, the membrane and its glints last
    const outer = r / (CELL_R * scale);
    asm.push({ w, from: d.clone().multiplyScalar(0.55 + 0.35 * Math.min(1, outer)).add(new THREE.Vector3(0, 0.2, 0)), at: 1.5 + 0.55 * Math.min(1, outer) + (i % 5) * 0.02, fade: { value: 1 }, mats: new Set() });
  });
  // fades by ordered dither, injected once per material; lines fade by opacity
  const seen = new Map();
  asm.forEach((a) => {
    a.w.traverse((o) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) {
        if (seen.has(m)) continue;
        seen.set(m, a);
        a.mats.add(m);
        // the cell writes stencil, so glass drawn over it in the same pass can be kept to the cell
        m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.AlwaysStencilFunc;
        m.stencilZPass = THREE.ReplaceStencilOp; m.stencilFail = THREE.KeepStencilOp; m.stencilZFail = THREE.KeepStencilOp;
        if (m.isShaderMaterial) {
          m.uniforms.uCF = a.fade;
          m.fragmentShader = FADE_GLSL + m.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (s) => s + ' if(uCF < 0.999 && cfB(gl_FragCoord.xy) >= uCF) discard;');
          m.needsUpdate = true;
        } else {
          m.userData.baseOpacity = m.opacity;
        }
      }
    });
  });
  // story anchors in world space, at rest
  const anchor = (p) => g.localToWorld(p.clone());
  return { U, scene, cell, story, g, asm, anchor, parts: cell.parts };
}

// one frame of the cell: story clock, cut window facing the camera, burst and fades
export function updateCell(C, tc, camera, cellObj, asmAt, pxPerUnit) {
  const { U, story, g } = cellObj;
  const out = story.update(C, camera);
  U.uTime.value = tc;                                     // shimmer runs on the loop clock, never holds
  U.uCam.value.copy(camera.position);
  const n = camera.position.clone().sub(U.uCenter.value).normalize();
  n.y += 0.04; n.normalize();
  U.uCut.value.set(n.x, n.y, n.z, 0.6 * CELL_R * g.scale.x);
  U.uPx.value = pxPerUnit;
  for (const a of cellObj.asm) {
    const s = asmAt(a.at);
    a.fade.value = s.fade;
    a.w.visible = s.fade > 0.002;
    a.w.position.set(a.from.x * s.e, a.from.y * s.e, a.from.z * s.e).divideScalar(g.scale.x);
    for (const m of a.mats) if (!m.isShaderMaterial) m.opacity = (m.userData.baseOpacity ?? 1) * s.fade;
  }
  g.updateMatrixWorld(true);
  return out;
}

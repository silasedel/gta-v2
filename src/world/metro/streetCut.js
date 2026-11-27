// Southline metro: the street opening over each entrance stairwell.
// The street (sidewalk, road, terrain) is drawn by the city's own meshes and runs straight over the kiosk's stairwell.
// The old "depth hole" plane could not open it (a fragment's written depth is also the depth it is tested with, so it
// never passed over the ground, and the renderer has no stencil buffer). Instead every street mesh around an entrance
// gets a small shader patch that discards its fragments inside the stair openings (oriented rectangles in world space,
// only in a thin height band around the street, so walls, cars and people are never cut). The stair, its walls and the
// station below are then simply seen through the opening, with correct depth for anything in front of it.
import * as THREE from 'three';

const MAX = 8; // two per entrance (the stair well, the top landing)
const A = Array.from({ length: MAX }, () => new THREE.Vector4()); // cx, cz, cos(yaw), sin(yaw)
const B = Array.from({ length: MAX }, () => new THREE.Vector4()); // half x, half z, street y, on
const U = { uMcA: { value: A }, uMcB: { value: B } };

const DECL = `
uniform vec4 uMcA[${MAX}];
uniform vec4 uMcB[${MAX}];
varying vec3 vMcW;
`;
// inside one of the openings (rect in the kiosk's local frame), and within the street's height band
const TEST = `
bool mcCut() {
  for (int i = 0; i < ${MAX}; i++) {
    if (uMcB[i].w < 0.5) continue;
    vec2 d = vMcW.xz - uMcA[i].xy;
    float lx = d.x * uMcA[i].z - d.y * uMcA[i].w;
    float lz = d.x * uMcA[i].w + d.y * uMcA[i].z;
    float dy = vMcW.y - uMcB[i].z;
    if (abs(lx) < uMcB[i].x && abs(lz) < uMcB[i].y && dy > -1.2 && dy < 0.25) return true;
  }
  return false;
}
`;
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;

// chain our injection after any patch the owner already installed (terrain / road shaders patch their materials too)
function patchMaterial(m) {
  if (!m || !m.isMaterial || m.userData.metroCut) return;
  m.userData.metroCut = true;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    if (!MAIN.test(sh.vertexShader) || !MAIN.test(sh.fragmentShader)) return;
    Object.assign(sh.uniforms, U);
    const vs = sh.vertexShader;
    if (vs.includes('#include <project_vertex>')) {
      sh.vertexShader = vs.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvMcW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    } else {
      sh.vertexShader = vs.replace(
        MAIN,
        (s) => s + '\nvMcW = (modelMatrix * vec4(position, 1.0)).xyz;',
      );
    }
    sh.vertexShader = sh.vertexShader.replace(MAIN, (s) => DECL + s);
    sh.fragmentShader = sh.fragmentShader.replace(
      MAIN,
      (s) => DECL + TEST + s + '\nif (mcCut()) discard;',
    );
  };
  m.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(this) : '') + '|metroCut';
  };
  m.needsUpdate = true;
}

// is this object part of the metro itself (kiosk, station, trains)? those are never cut
function isMetro(o) {
  for (let p = o; p; p = p.parent)
    if (p.name && p.name.startsWith('metro')) return true;
  return false;
}

export function createStreetCut(scene) {
  const rects = [];
  const _s = new THREE.Sphere();
  let scanT = 0;

  // stair opening of a kiosk: local rect center (lx, lz), half sizes, in the kiosk root's frame
  function add(root, lx, lz, hx, hz) {
    if (rects.length >= MAX) return;
    root.updateMatrixWorld(true);
    const c = new THREE.Vector3(lx, 0, lz).applyMatrix4(root.matrixWorld);
    const yaw = root.rotation.y;
    const k = rects.length;
    A[k].set(c.x, c.z, Math.cos(yaw), Math.sin(yaw));
    B[k].set(hx, hz, c.y, 1);
    rects.push({ x: c.x, z: c.z, r: Math.hypot(hx, hz) });
    scanT = 0;
  }

  // patch the materials of street meshes around the openings (re-scanned: the city streams its chunks in and out)
  function scan() {
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible)
        return;
      const g = o.geometry;
      if (!g) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      _s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      let near = false;
      for (const r of rects) {
        const dx = _s.center.x - r.x,
          dz = _s.center.z - r.z;
        if (Math.hypot(dx, dz) < _s.radius + r.r) near = true;
      }
      if (!near || isMetro(o)) return;
      if (Array.isArray(o.material)) o.material.forEach(patchMaterial);
      else patchMaterial(o.material);
    });
  }

  function update(dt, px, pz) {
    if (!rects.length) return;
    scanT -= dt;
    if (scanT > 0) return;
    scanT = 1.5;
    if (!rects.some((r) => Math.hypot(r.x - px, r.z - pz) < 260)) return;
    scan();
  }

  return { add, update };
}

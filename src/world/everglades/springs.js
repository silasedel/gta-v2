// Everglades nov20: the spring-run look (user target docs/v2/plan/everglades_airboat_TARGET.webp: a spring-fed river of
// clear turquoise water over sand, mirror reflections of the banks, lush ferns and roots at the waterline).
//  - the water color itself lives in the shared water passes (env/waves.js fresh mask, B = spring); this part turns the
//    ocean's screen-space reflections on while the camera is over / near the glades' open water (game.waterSSRZone),
//    so the banks, the trees and the sky mirror in the calm water (the setting game.waterSSR = false still wins)
//  - bank undergrowth: the user's fern clumps (Models/Plants/Fern 1 -> everglades/fern_clump.glb, 1.4k tris) packed
//    along the waterline within ~100 m of the camera, instanced (one draw call per material), rebuilt in time slices
// ?springs=0 = off (and the old tannin film comes back, everglades.v2.js).
import * as THREE from 'three';
import { hash2, vnoise } from './region.js';
import { loadModel, partsOf } from './models.js';

const R = 100,
  STEP = 2.1,
  MAXF = 2600,
  MOVE = 22;

export function createSprings(game, G) {
  const scene = game.scene,
    uT = { value: 0 };
  const stats = { ferns: 0, ssr: false, buildMs: 0 };
  let pools = null;
  loadModel('everglades/fern_clump.glb', { shadow: false }).then((sc) => {
    if (!sc) return;
    pools = partsOf(sc).map((p) => {
      const m = p.material.clone();
      m.transparent = false;
      m.depthWrite = true;
      m.alphaTest = 0.45;
      m.side = THREE.DoubleSide;
      m.roughness = 0.75;
      m.metalness = 0;
      m.color.setRGB(0.82, 0.95, 0.7);
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uGlT = uT;
        sh.vertexShader = sh.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float uGlT;',
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            { float ph = instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.23; float hy = max(position.y, 0.0);
              transformed.x += sin(uGlT * 1.3 + ph) * 0.05 * hy; transformed.z += cos(uGlT * 1.1 + ph) * 0.04 * hy; }`,
          );
      };
      m.customProgramCacheKey = () => 'gl7-fern';
      const g = p.geometry.clone();
      g.applyMatrix4(p.matrix);
      const im = new THREE.InstancedMesh(g, m, MAXF);
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = true;
      im.name = 'gl7Fern';
      im.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(MAXF * 3).fill(1),
        3,
      );
      scene.add(im);
      return im;
    });
    lastX = 1e9;
  });

  // ---------- fern layout around the camera: land within ~6 m of open glades water, in clumps (noise), never on roads
  const buf = new Float32Array(MAXF * 5); // x, y, z, scale, yaw
  let job = null,
    lastX = 1e9,
    lastZ = 1e9;
  function* layout(cx, cz) {
    let n = 0,
      t0 = performance.now();
    const x0 = Math.floor((cx - R) / STEP) * STEP,
      z0 = Math.floor((cz - R) / STEP) * STEP;
    for (let z = z0; z < cz + R; z += STEP) {
      for (let x = x0; x < cx + R && n < MAXF; x += STEP) {
        if ((x - cx) ** 2 + (z - cz) ** 2 > R * R) continue;
        const jx = x + (hash2(x, z, 41) - 0.5) * STEP,
          jz = z + (hash2(z, x, 42) - 0.5) * STEP;
        if (G.isWater(jx, jz)) continue;
        const clump = vnoise(jx / 9 + 1.3, jz / 9 - 4.1);
        if (clump < 0.36 || hash2(jx, jz, 43) > 0.8) continue;
        const near = G.waterRing(jx, jz, 2.6, 6) + G.waterRing(jx, jz, 5.5, 6);
        if (!near || !G.inGlades(jx, jz)) continue;
        const gy = G.ground(jx, jz);
        if (gy < G.SEA - 0.05) continue; // under the water line: no ferns standing in the river
        const k = n * 5;
        buf[k] = jx;
        buf[k + 1] = gy - 0.04;
        buf[k + 2] = jz;
        buf[k + 3] = (1.3 + hash2(jx, jz, 44) * 1.4) * (0.8 + clump * 0.5);
        buf[k + 4] = hash2(jz, jx, 45) * 6.283;
        n++;
      }
      if (performance.now() - t0 > 1.2) {
        stats.buildMs += performance.now() - t0;
        yield;
        t0 = performance.now();
      }
    }
    return n;
  }
  const _m = new THREE.Matrix4(),
    _q = new THREE.Quaternion(),
    _s = new THREE.Vector3(),
    _p = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0);
  // perf (Nov 21, Everglades frame time): the clumps (1.4k triangles each) stood all around the camera out to 100 m and
  // every one was drawn, behind the camera too (~0.48 M triangles on a river view). The laid-out set is kept; only the
  // clumps inside a frustum a little wider than the camera's (and everything within 8 m) are written to the pools, again
  // whenever the view turns past the margin. ?fernview=0 = old.
  const VIEW = !/[?&]fernview=0\b/.test(globalThis.location?.search || '');
  let laid = 0,
    upX = 0,
    upZ = 0;
  const _cull = new THREE.PerspectiveCamera(),
    _fr = new THREE.Frustum(),
    _pm = new THREE.Matrix4(),
    _sph = new THREE.Sphere(),
    _dir = new THREE.Vector3(),
    lastDir = new THREE.Vector3();
  function seen(k, cx, cz) {
    const dx = buf[k] - cx,
      dz = buf[k + 2] - cz;
    if (dx * dx + dz * dz < 64) return true;
    _sph.center.set(buf[k], buf[k + 1] + buf[k + 3] * 0.5, buf[k + 2]);
    _sph.radius = buf[k + 3] * 1.2 + 1;
    return _fr.intersectsSphere(_sph);
  }
  function upload(n) {
    laid = n;
    if (!pools) return;
    let useFr = false;
    const c = game.camera;
    if (VIEW && c?.isPerspectiveCamera) {
      _cull.fov = Math.min(170, c.fov + 28);
      _cull.aspect = c.aspect;
      _cull.near = c.near;
      _cull.far = c.far;
      _cull.updateProjectionMatrix();
      c.updateMatrixWorld();
      _pm.multiplyMatrices(_cull.projectionMatrix, c.matrixWorldInverse);
      _fr.setFromProjectionMatrix(_pm);
      c.getWorldDirection(lastDir);
      upX = c.position.x;
      upZ = c.position.z;
      useFr = true;
    }
    const cx = c?.position.x ?? 0,
      cz = c?.position.z ?? 0;
    let j = 0;
    for (let i = 0; i < n; i++) {
      const k = i * 5;
      if (useFr && !seen(k, cx, cz)) continue;
      const v = hash2(buf[k], buf[k + 2], 46);
      _q.setFromAxisAngle(UP, buf[k + 4]);
      _s.setScalar(buf[k + 3]);
      _p.set(buf[k], buf[k + 1], buf[k + 2]);
      _m.compose(_p, _q, _s);
      for (const im of pools) {
        _m.toArray(im.instanceMatrix.array, j * 16);
        im.instanceColor.array[j * 3] = 0.85 + v * 0.3;
        im.instanceColor.array[j * 3 + 1] = 0.92 + v * 0.16;
        im.instanceColor.array[j * 3 + 2] = 0.8 + v * 0.2;
      }
      j++;
    }
    for (const im of pools) {
      im.count = j;
      im.instanceMatrix.needsUpdate = true;
      im.instanceColor.needsUpdate = true;
    }
    stats.ferns = j;
    stats.laid = n;
  }
  function clear() {
    if (pools) for (const im of pools) im.count = 0;
    stats.ferns = 0;
  }

  // ---------- reflections: on while the camera is low over / near the glades water
  let ssrT = 0;
  function updateSSR(dt, cam, active) {
    if ((ssrT -= dt) > 0) return;
    ssrT = 0.5;
    let on = false;
    if (active && cam.y < G.SEA + 160) {
      on = G.isWater(cam.x, cam.z) || G.waterRing(cam.x, cam.z, 40, 8) > 0;
      on = on && G.nearGlades(cam.x, cam.z, 60);
    }
    if (on !== stats.ssr) {
      stats.ssr = on;
      game.waterSSRZone = on;
    }
  }

  function update(dt, cam, active) {
    uT.value += dt;
    updateSSR(dt, cam, active);
    if (!active) {
      if (stats.ferns) clear();
      job = null;
      lastX = 1e9;
      return;
    }
    if (job) {
      const r = job.next();
      if (r.done) {
        job = null;
        upload(r.value);
      }
      return;
    }
    if (Math.hypot(cam.x - lastX, cam.z - lastZ) > MOVE) {
      lastX = cam.x;
      lastZ = cam.z;
      job = layout(cam.x, cam.z);
      return;
    }
    // the view turned past the margin (or the camera moved a few meters): pick the clumps in view again
    if (VIEW && laid && game.camera) {
      game.camera.getWorldDirection(_dir);
      if (
        _dir.dot(lastDir) < 0.985 ||
        Math.hypot(cam.x - upX, cam.z - upZ) > 6
      )
        upload(laid);
    }
  }
  return { update, stats };
}

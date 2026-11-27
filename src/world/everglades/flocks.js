// Everglades nov20: egret flocks over the waterways (user target: white egrets flying low over the spring run).
// Loose groups of 4-9 great egrets cruise along the open water a few meters to ~20 m up, follow the river's bends
// (steering toward water ahead), glide and flap out of step, and are replaced when they leave the ~420 m bubble.
// Uses the glades' own flying-egret mesh (wildlife.js birdGeo) with the same wing-flap shader; one instanced draw.
// API: flushNear(x, z) lifts a flock off the water near a point (the airboat tour calls it when it passes).
import * as THREE from 'three';
import { birdGeo } from './wildlife.js';
import { PROCEDURAL_BIRDS } from '../wildlife/herons.js';

const MAXB = 64,
  FLOCKS = 4,
  R = 420;

export function createFlocks(game, G) {
  // Nov 25 (user: "remove all birds that are your models, only use mine"): these procedural egrets fly only with
  // ?seabirds=1; the user's bird models are standing herons, so nothing flies
  if (!PROCEDURAL_BIRDS)
    return { update() {}, flushNear() {}, stats: { off: true } };
  const uT = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlT = uT;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uGlT; attribute float aWing; attribute float aFlap;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        { float ph = instanceMatrix[3][0] * 0.71 + instanceMatrix[3][2] * 0.37;
          float fl = sin(uGlT * 4.6 + ph) * aFlap + 0.12 * (1.0 - aFlap); // gliding: wings held a little up
          transformed.y += fl * aWing * 0.36; transformed.x *= 1.0 - 0.12 * aWing * max(0.0, fl); }`,
      );
  };
  mat.customProgramCacheKey = () => 'gl7-flock';
  const geo = birdGeo('egret', true).clone();
  const flap = new THREE.InstancedBufferAttribute(
    new Float32Array(MAXB).fill(1),
    1,
  );
  geo.setAttribute('aFlap', flap);
  const mesh = new THREE.InstancedMesh(geo, mat, MAXB);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.name = 'gl7EgretFlocks';
  game.scene.add(mesh);

  // birds: flat arrays, fixed size (no per-frame allocation)
  const B = Array.from({ length: MAXB }, () => ({
    on: false,
    f: 0,
    ox: 0,
    oy: 0,
    oz: 0,
    ph: 0,
    flapT: 0,
    glide: 0,
  }));
  const F = Array.from({ length: FLOCKS }, () => ({
    on: false,
    x: 0,
    y: 0,
    z: 0,
    h: 0,
    sp: 9,
    alt: 10,
    n: 0,
    steerT: 0,
    climb: 0,
    turn: 0,
  }));
  const stats = { flocks: 0, birds: 0 };

  // a point over open glades water on a ring around the camera, heading roughly along the water
  function spawnFlock(fl, cam, near = false) {
    for (let tries = 0; tries < 14; tries++) {
      const a = Math.random() * Math.PI * 2,
        d = near ? 60 + Math.random() * 80 : 200 + Math.random() * 160;
      const x = cam.x + Math.cos(a) * d,
        z = cam.z + Math.sin(a) * d;
      if (!G.isWater(x, z) || !G.inGlades(x, z)) continue;
      // heading: along the longest run of water from here (8 directions, 60 m probes)
      let best = 0,
        bh = 0;
      for (let k = 0; k < 8; k++) {
        const h = (k / 8) * Math.PI * 2 + Math.random() * 0.3;
        let run = 0;
        for (let s = 15; s <= 75; s += 15)
          if (G.isWater(x + Math.sin(h) * s, z + Math.cos(h) * s)) run++;
        // prefer flying across the camera's view (seen side-on)
        run += Math.abs(Math.sin(h - Math.atan2(cam.x - x, cam.z - z))) * 0.8;
        if (run > best) {
          best = run;
          bh = h;
        }
      }
      fl.on = true;
      fl.x = x;
      fl.z = z;
      fl.h = bh;
      fl.sp = 8 + Math.random() * 3;
      fl.alt = 5 + Math.random() * 14;
      fl.y = G.SEA + fl.alt;
      fl.climb = 0;
      fl.n = 4 + Math.floor(Math.random() * 6);
      let n = 0;
      for (const b of B) {
        if (b.on) continue;
        b.on = true;
        b.f = F.indexOf(fl);
        // loose echelon: rows behind and to the side of the leader, a little up / down
        const row = Math.ceil(n / 2),
          side = n % 2 ? 1 : -1;
        b.ox =
          side * row * (1.6 + Math.random() * 0.9) +
          (Math.random() - 0.5) * 1.2;
        b.oz = -row * (1.8 + Math.random() * 1.2);
        b.oy = (Math.random() - 0.5) * 1.6;
        b.ph = Math.random() * 6.28;
        b.flapT = Math.random() * 3;
        b.glide = 0;
        if (++n >= fl.n) break;
      }
      return true;
    }
    return false;
  }
  function dropFlock(i) {
    F[i].on = false;
    for (const b of B) if (b.on && b.f === i) b.on = false;
  }
  // the river bends: look ahead, turn toward the side that still has water
  function steer(fl, dt) {
    if ((fl.steerT -= dt) > 0) return;
    fl.steerT = 0.4;
    const ah = 45;
    const ok = (h) =>
      G.isWater(fl.x + Math.sin(h) * ah, fl.z + Math.cos(h) * ah);
    if (ok(fl.h)) {
      fl.turn = 0;
      return;
    }
    for (const dh of [0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
      if (ok(fl.h + dh)) {
        fl.turn = Math.sign(dh) * Math.min(0.5, Math.abs(dh));
        return;
      }
    }
    fl.turn = 0; // over land: just keep going (it will leave the bubble)
  }

  const _m = new THREE.Matrix4(),
    _q = new THREE.Quaternion(),
    _e = new THREE.Euler(),
    _s = new THREE.Vector3(1, 1, 1),
    _p = new THREE.Vector3();
  let spawnT = 0;
  function update(dt, cam, active) {
    uT.value += dt;
    if (!active) {
      if (mesh.count) {
        for (let i = 0; i < FLOCKS; i++) dropFlock(i);
        mesh.count = 0;
      }
      return;
    }
    if ((spawnT -= dt) <= 0) {
      spawnT = 2;
      let n = 0;
      for (let i = 0; i < FLOCKS; i++) {
        const fl = F[i];
        if (fl.on && Math.hypot(fl.x - cam.x, fl.z - cam.z) > R) dropFlock(i);
        if (fl.on) n++;
        else if (n < FLOCKS - 1 && spawnFlock(fl, cam)) n++;
      }
      stats.flocks = n;
    }
    for (const fl of F) {
      if (!fl.on) continue;
      steer(fl, dt);
      fl.h += (fl.turn || 0) * dt;
      fl.x += Math.sin(fl.h) * fl.sp * dt;
      fl.z += Math.cos(fl.h) * fl.sp * dt;
      fl.climb = Math.max(0, fl.climb - dt * 2);
      const want = G.SEA + fl.alt + fl.climb * 4;
      fl.y += (want - fl.y) * Math.min(1, dt * 0.8);
    }
    let n = 0;
    const arr = mesh.instanceMatrix.array;
    for (const b of B) {
      if (!b.on) continue;
      const fl = F[b.f],
        c = Math.cos(fl.h),
        s = Math.sin(fl.h);
      // flap / glide cycles out of step: a few seconds of flapping, a short glide
      b.flapT -= dt;
      if (b.flapT <= 0) {
        b.glide = b.glide ? 0 : 1;
        b.flapT = b.glide ? 0.8 + Math.random() * 1.4 : 1.5 + Math.random() * 3;
      }
      const bob = Math.sin(uT.value * 1.3 + b.ph) * 0.35;
      _p.set(
        fl.x + b.ox * c + b.oz * s,
        fl.y + b.oy + bob,
        fl.z - b.ox * s + b.oz * c,
      );
      _e.set(-(fl.climb > 0 ? 0.25 : 0), fl.h, -(fl.turn || 0) * 0.6, 'YXZ');
      _q.setFromEuler(_e);
      _s.setScalar(1.05);
      _m.compose(_p, _q, _s);
      _m.toArray(arr, n * 16);
      flap.array[n] = b.glide ? 0 : 1;
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    flap.needsUpdate = true;
    stats.birds = n;
  }
  // lift a flock near (x, z): spawn one just ahead if none is close (tour: "egrets off the bank")
  function flushNear(x, z) {
    const cam = { x, z };
    for (const fl of F)
      if (fl.on && Math.hypot(fl.x - x, fl.z - z) < 120) {
        fl.climb = 3;
        return true;
      }
    const free = F.find((f) => !f.on);
    if (!free) return false;
    const ok = spawnFlock(free, cam, true);
    if (ok) {
      free.alt = 3;
      free.y = G.SEA + 1.5;
      free.climb = 3;
    }
    return ok;
  }
  return { update, stats, flushNear, mesh };
}

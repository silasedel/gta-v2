// Keys coast wildlife (Nov 20, BIG_UPDATE_PLAN §12 "animals"; replaces the old wildlife.v2.js, which stays switched off):
//  - brown pelicans and laughing gulls standing on the shore and seawalls and floating just off it; they take off away
//    from the player (on foot, in a car or a boat) and fly out low over the water; a few more always cruise the coast
//    (pelicans in a line just over the water, gulls wheeling higher)
//  - green iguanas (the user's download, public/assets/models/animals/iguana.glb, two LODs) basking on lawns, seawalls
//    and docks near the water; they scurry off when approached and drop into the water if it is close
// The glades' gators and wading birds live in src/world/everglades/wildlife.js.
// Deterministic per 60 m cell (the same iguana on the same seawall each visit), streamed within ~260 m of the camera,
// at most a few cells generated per half second; everything instanced (one draw per species, pose and LOD), animated in
// the vertex shader; iguanas cull past 90 m, LOD 1 past 24 m. No per-frame allocation.
// Nov 25 (user: "remove all birds that are your models, only use mine"): the shore birds are the user's herons
// (wildlife/herons.js), standing on the shore and seawalls; no rafts on the water, nothing flies. The procedural
// pelicans and gulls above come back with ?seabirds=1.
// API: game.keysWildlife = { stats, flushNear(x, z, r) }.  ?keyswild=0 = off.
import * as THREE from 'three';
import { seabirdGeo } from './seabirds.js';
import { createHeronPools, PROCEDURAL_BIRDS } from './herons.js';
import { groundAt } from '../../gameplay/util.js';

export const order = 161; // after the everglades module (160)

const CELL = 60;
const R = 260;
const IG_FAR = 90;
const IG_LOD1 = 24;
const MAX_STAND = { gull: 220, pelican: 80 };
const MAX_FLY = { gull: 60, pelican: 30 };
const MAX_IG = 140;
const MAX_HERON = 120;
// the Keys: from Key Largo down to Key West (world frame, see docs/v2/CONVENTIONS.md §1)
const KEYS_RECT = { x0: -5700, x1: -300, z0: 4400, z1: 7300 };
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

function hash(i, j, s = 0) {
  const h = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

const inKeys = (x, z) =>
  x > KEYS_RECT.x0 && x < KEYS_RECT.x1 && z > KEYS_RECT.z0 && z < KEYS_RECT.z1;

export async function initV2(game) {
  const q = globalThis.location?.search || '';
  if (/[?&]keyswild=0\b/.test(q)) return;
  const city = game.city;
  if (!city?.isWater || !city.groundHeightAt) return;
  const SEA = city.seaLevel ?? -0.12;
  const uT = { value: 0 };
  const group = new THREE.Group();
  group.name = 'keysWildlife';
  game.scene.add(group);
  const stats = { cells: 0, standing: 0, flying: 0, iguanas: 0, ms: 0 };

  // ---------------------------------------------------------------- birds
  // standing / floating birds (aAux = 1 rides a slow swell); flying ones flap (aAux 1) or glide (0)
  function birdMaterial(flying) {
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0,
      side: flying ? THREE.DoubleSide : THREE.FrontSide,
    });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uKwT = uT;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uKwT; attribute float aWing; attribute float aAux;',
        )
        .replace(
          '#include <begin_vertex>',
          flying
            ? `#include <begin_vertex>
              { float ph = instanceMatrix[3][0] * 0.71 + instanceMatrix[3][2] * 0.37;
                float fl = sin(uKwT * (5.0 + 2.0 * aAux) + ph) * aAux + 0.1 * (1.0 - aAux);
                transformed.y += fl * aWing * aWing * 0.5 + fl * aWing * 0.12;
                transformed.x *= 1.0 - 0.1 * aWing * max(0.0, fl); }`
            : `#include <begin_vertex>
              { float ph = instanceMatrix[3][0] * 0.53 + instanceMatrix[3][2] * 0.29;
                transformed.y += aAux * sin(uKwT * 1.3 + ph) * 0.035; }`,
        );
    };
    m.customProgramCacheKey = () => (flying ? 'kw-bird-fly' : 'kw-bird-stand');
    return m;
  }
  const standMat = birdMaterial(false);
  const flyMat = birdMaterial(true);
  function birdMesh(kind, pose) {
    const flying = pose === 'fly';
    const max = flying ? MAX_FLY[kind] : MAX_STAND[kind];
    const geo = seabirdGeo(kind, pose);
    const aux = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    aux.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAux', aux);
    const m = new THREE.InstancedMesh(geo, flying ? flyMat : standMat, max);
    m.count = 0;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.name = 'kw-' + kind + '-' + pose;
    group.add(m);
    return { mesh: m, aux, max };
  }
  const stand = {
    gull: birdMesh('gull', 'stand'),
    pelican: birdMesh('pelican', 'stand'),
  };
  const float = {
    gull: birdMesh('gull', 'float'),
    pelican: birdMesh('pelican', 'float'),
  };
  const fly = {
    gull: birdMesh('gull', 'fly'),
    pelican: birdMesh('pelican', 'fly'),
  };
  for (const pools of [stand, float, fly]) {
    for (const k in pools) pools[k].mesh.visible = PROCEDURAL_BIRDS;
  }
  const herons = PROCEDURAL_BIRDS ? null : createHeronPools(group, MAX_HERON);
  herons?.ready.then(() => {
    dirty = true;
  });

  // ---------------------------------------------------------------- iguanas
  // body wave when running (aAnim.y), tail sway and the iguana head-bob at rest (aAnim.x = phase)
  const IG_SHADER = `#include <begin_vertex>
    { float ph = aAnim.x; float run = aAnim.y;
      float tail = clamp((-0.05 - transformed.z) / 0.6, 0.0, 1.0);
      float head = clamp((transformed.z - 0.42) / 0.2, 0.0, 1.0);
      transformed.x += sin(uKwT * 1.1 + ph) * tail * tail * 0.07 * (1.0 - run);
      transformed.y += head * max(0.0, sin(uKwT * 2.2 + ph * 3.0)) * 0.012 * step(0.82, fract(uKwT * 0.07 + ph)) * (1.0 - run);
      transformed.x += sin(transformed.z * 9.0 - uKwT * 22.0 + ph) * 0.045 * run * (0.4 + tail); }`;
  const igLods = [[], []]; // per LOD: [{ mesh, anim }]
  function igMaterial(src, lod) {
    const m = src.clone();
    m.metalness = 0;
    m.roughness = Math.max(0.55, m.roughness ?? 0.6);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uKwT = uT;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uKwT; attribute vec2 aAnim;',
        )
        .replace('#include <begin_vertex>', IG_SHADER);
    };
    m.customProgramCacheKey = () => 'kw-iguana-' + lod;
    return m;
  }
  import('three/addons/loaders/GLTFLoader.js')
    .then(({ GLTFLoader }) =>
      new GLTFLoader().loadAsync(BASE + 'assets/models/animals/iguana.glb'),
    )
    .then((gl) => {
      gl.scene.updateMatrixWorld(true);
      for (const lod of [0, 1]) {
        const root = gl.scene.getObjectByName('lod' + lod);
        if (!root) continue;
        const meshes = [];
        root.traverse((o) => o.isMesh && meshes.push(o));
        for (const o of meshes) {
          const g = o.geometry.clone();
          g.applyMatrix4(o.matrixWorld);
          const anim = new THREE.InstancedBufferAttribute(
            new Float32Array(MAX_IG * 2),
            2,
          );
          anim.setUsage(THREE.DynamicDrawUsage);
          g.setAttribute('aAnim', anim);
          const im = new THREE.InstancedMesh(
            g,
            igMaterial(o.material, lod),
            MAX_IG,
          );
          im.count = 0;
          im.castShadow = lod === 0;
          im.receiveShadow = true;
          im.frustumCulled = false;
          im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          im.name = 'kw-iguana-lod' + lod;
          group.add(im);
          igLods[lod].push({ mesh: im, anim });
        }
      }
      dirty = true;
    })
    .catch((e) => console.warn('[keysWildlife] iguana model', e));

  // ---------------------------------------------------------------- probes
  const roadDist = (x, z) => {
    const ne = city.roadGraph?.nearestEdge?.(x, z, {}, 20);
    return ne ? ne.dist - (ne.edge?.width || 7) / 2 : 20;
  };
  const surface = (x, z) => {
    try {
      return city.surfaceAt?.(x, z) || 'grass_short';
    } catch (e) {
      return 'grass_short';
    }
  };
  // unit direction toward open water within r, or null
  function towardWater(x, z, r) {
    let sx = 0;
    let sz = 0;
    let n = 0;
    for (let a = 0; a < 10; a++) {
      const an = (a / 10) * Math.PI * 2;
      const c = Math.cos(an);
      const s = Math.sin(an);
      for (const d of [r * 0.35, r]) {
        if (city.isWater(x + c * d, z + s * d)) {
          sx += c;
          sz += s;
          n++;
        }
      }
    }
    if (!n) return null;
    const l = Math.hypot(sx, sz) || 1;
    return [sx / l, sz / l];
  }

  // ---------------------------------------------------------------- population (deterministic per cell)
  const cells = new Map();
  let dirty = false;
  function genCell(ci, cj) {
    const out = { birds: [], iguanas: [] };
    const x0 = ci * CELL;
    const z0 = cj * CELL;
    if (!inKeys(x0 + CELL / 2, z0 + CELL / 2)) return out;
    for (let k = 0; k < 9; k++) {
      const x = x0 + hash(ci, cj, k * 3 + 1) * CELL;
      const z = z0 + hash(ci, cj, k * 3 + 2) * CELL;
      const r = hash(ci, cj, k * 3 + 3);
      const water = city.isWater(x, z);
      const tw = towardWater(x, z, water ? 22 : 9);
      if (water) {
        // just off the shore: a raft of gulls or a pelican or two riding the swell
        if (!PROCEDURAL_BIRDS) continue;
        if (!tw || r > 0.3 || out.birds.length > 6) continue;
        const pel = r < 0.1;
        const n = pel
          ? (1 + hash(k, ci, cj) * 2) | 0
          : (2 + hash(cj, k, ci) * 4) | 0;
        for (let b = 0; b < n; b++) {
          const bx = x + (hash(k, b, ci) - 0.5) * 7;
          const bz = z + (hash(b, k, cj) - 0.5) * 7;
          if (!city.isWater(bx, bz)) continue;
          const kind = pel ? 'pelican' : 'gull';
          out.birds.push({
            kind,
            x: bx,
            z: bz,
            y: SEA,
            h: hash(ci, b, k) * 6.28,
            s: 0.9 + hash(b, ci, k) * 0.2,
            float: 1,
          });
        }
        continue;
      }
      if (!tw) {
        // inland: an iguana on a lawn now and then
        if (r < 0.07 && out.iguanas.length < 2)
          addIguana(out, x, z, ci, cj, k, null);
        continue;
      }
      const surf = surface(x, z);
      if (surf === 'building' || surf === 'asphalt' || roadDist(x, z) < 2.5)
        continue;
      if (!PROCEDURAL_BIRDS && r < 0.12 && out.birds.length < 2) {
        // the shore or a seawall: one of the user's herons, looking out over the water
        out.birds.push({
          kind: hash(ci, cj, k + 50) < 0.6 ? 'blue' : 'grey',
          x,
          z,
          y: city.groundHeightAt(x, z),
          h: Math.atan2(tw[0], tw[1]) + (hash(ci, k, 5) - 0.5) * 1.2,
          s: 0.9 + hash(k, ci, cj) * 0.2,
          float: 0,
          heron: true,
        });
      } else if (r < 0.32 && out.birds.length < 10) {
        // the shore, a seawall or a dock edge: gulls in a loose group, or a pelican
        const pel = r < 0.09;
        const n = pel ? 1 : (1 + hash(k, cj, ci) * 4) | 0;
        for (let b = 0; b < n; b++) {
          const bx = x + (hash(k, b, ci + 7) - 0.5) * 5;
          const bz = z + (hash(b, k, cj + 7) - 0.5) * 5;
          if (city.isWater(bx, bz)) continue;
          const kind = pel ? 'pelican' : 'gull';
          out.birds.push({
            kind,
            x: bx,
            z: bz,
            y: city.groundHeightAt(bx, bz),
            h: Math.atan2(tw[0], tw[1]) + (hash(ci, k, b) - 0.5) * 1.6,
            s: 0.9 + hash(b, ci, k) * 0.2,
            float: 0,
          });
        }
      } else if (r < 0.62 && out.iguanas.length < 3) {
        addIguana(out, x, z, ci, cj, k, tw);
      }
    }
    return out;
  }
  function addIguana(out, x, z, ci, cj, k, tw) {
    const surf = surface(x, z);
    if (surf === 'building' || surf === 'asphalt' || surf === 'water') return;
    if (roadDist(x, z) < 2) return;
    const h = tw
      ? Math.atan2(-tw[0], -tw[1]) + (hash(k, ci, cj) - 0.5) * 2.4
      : hash(ci, k, cj) * 6.28;
    out.iguanas.push({
      x,
      z,
      y: city.groundHeightAt(x, z),
      h,
      s: 0.7 + hash(cj, ci, k) * 0.45,
      ph: hash(k, cj, ci) * 6.28,
      run: 0,
      checked: false,
      gone: false,
    });
  }

  // ---------------------------------------------------------------- flight
  const flying = []; // { kind, x, y, z, vx, vy, vz, t, life, cruise, flap }
  function takeOff(b, px, pz) {
    if (flying.length >= MAX_FLY.gull + MAX_FLY.pelican) return;
    const tw = towardWater(b.x, b.z, 30);
    let a = Math.atan2(b.x - px, b.z - pz);
    if (tw) a = Math.atan2(tw[0] + Math.sin(a), tw[1] + Math.cos(a));
    a += (Math.random() - 0.5) * 0.7;
    const sp = b.kind === 'pelican' ? 7 : 8.5;
    flying.push({
      kind: b.kind,
      x: b.x,
      y: b.y + 0.15,
      z: b.z,
      vx: Math.sin(a) * sp,
      vz: Math.cos(a) * sp,
      vy: b.kind === 'pelican' ? 1.6 : 2.6,
      t: 0,
      life: 28,
      cruise:
        b.kind === 'pelican' ? 2 + Math.random() * 3 : 8 + Math.random() * 12,
      flap: 1,
      turn: (Math.random() - 0.5) * 0.25,
    });
  }
  // ambient: a line of pelicans skimming the water along the coast, or a gull wheeling over the shore
  function ambient(px, pz) {
    const pel = Math.random() < 0.45;
    const n = pel
      ? 3 + ((Math.random() * 3) | 0)
      : 1 + ((Math.random() * 3) | 0);
    const a = Math.random() * Math.PI * 2;
    const d = 170;
    const sx = px + Math.cos(a) * d;
    const sz = pz + Math.sin(a) * d;
    if (pel && !city.isWater(sx, sz)) return;
    const dir = a + Math.PI + (Math.random() - 0.5) * 0.9;
    for (let i = 0; i < n; i++) {
      if (flying.length >= MAX_FLY.gull + MAX_FLY.pelican) return;
      const kind = pel ? 'pelican' : 'gull';
      const sp = pel ? 9 : 8;
      flying.push({
        kind,
        x: sx - Math.sin(dir) * i * 4.5 + Math.cos(dir) * i * 1.2,
        y: pel ? 2.5 + Math.random() * 1.5 : 12 + Math.random() * 14,
        z: sz - Math.cos(dir) * i * 4.5 - Math.sin(dir) * i * 1.2,
        vx: Math.sin(dir) * sp,
        vz: Math.cos(dir) * sp,
        vy: 0,
        t: 4,
        life: 45,
        cruise: pel ? 2.2 + Math.random() * 1.2 : 10 + Math.random() * 16,
        flap: pel ? 0 : 1,
        turn: pel
          ? 0
          : (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.15),
        lead: i === 0,
      });
    }
  }

  // ---------------------------------------------------------------- instancing
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _e = new THREE.Euler();
  const _up = new THREE.Vector3(0, 1, 0);
  const camAt = { x: 0, z: 0 };
  function rebuild() {
    const n = { gull: 0, pelican: 0, fgull: 0, fpelican: 0, blue: 0, grey: 0 };
    const ni = [0, 0];
    let total = 0;
    for (const c of cells.values()) {
      for (const b of c.birds) {
        if (b.gone) continue;
        if (b.heron) {
          if (!herons || n[b.kind] >= MAX_HERON) continue;
          _q.setFromAxisAngle(_up, b.h);
          _s.setScalar(b.s);
          _p.set(b.x, b.y, b.z);
          _m.compose(_p, _q, _s);
          herons.set(b.kind, n[b.kind], _m);
          n[b.kind]++;
          continue;
        }
        const pool = b.float ? float[b.kind] : stand[b.kind];
        const nk = b.float ? 'f' + b.kind : b.kind;
        const i = n[nk];
        if (i >= pool.max) continue;
        _q.setFromAxisAngle(_up, b.h);
        _s.setScalar(b.s);
        _p.set(b.x, b.y, b.z);
        _m.compose(_p, _q, _s);
        _m.toArray(pool.mesh.instanceMatrix.array, i * 16);
        pool.aux.array[i] = b.float;
        n[nk]++;
      }
      for (const g of c.iguanas) {
        if (g.gone) continue;
        const d = Math.hypot(g.x - camAt.x, g.z - camAt.z);
        if (d > IG_FAR) continue;
        const lod = d > IG_LOD1 ? 1 : 0;
        const i = ni[lod];
        if (i >= MAX_IG) continue;
        _q.setFromEuler(_e.set(g.pitch || 0, g.h, 0));
        _s.setScalar(g.s);
        _p.set(g.x, g.y + (g.dy || 0), g.z);
        _m.compose(_p, _q, _s);
        for (const part of igLods[lod]) {
          _m.toArray(part.mesh.instanceMatrix.array, i * 16);
          part.anim.array[i * 2] = g.ph;
          part.anim.array[i * 2 + 1] = g.run;
        }
        ni[lod]++;
      }
    }
    for (const k of ['gull', 'pelican']) {
      for (const [pool, cnt] of [
        [stand[k], n[k]],
        [float[k], n['f' + k]],
      ]) {
        pool.mesh.count = cnt;
        pool.mesh.instanceMatrix.needsUpdate = true;
        pool.aux.needsUpdate = true;
        total += cnt;
      }
    }
    if (herons) {
      herons.commit(n);
      total += n.blue + n.grey;
    }
    for (const lod of [0, 1]) {
      for (const part of igLods[lod]) {
        part.mesh.count = ni[lod];
        part.mesh.instanceMatrix.needsUpdate = true;
        part.anim.needsUpdate = true;
      }
    }
    stats.standing = total;
    stats.iguanas = ni[0] + ni[1];
  }
  function drawFlying(dt) {
    const n = { gull: 0, pelican: 0 };
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt;
      f.life -= dt;
      if (f.life <= 0) {
        flying.splice(i, 1);
        continue;
      }
      if (f.turn) {
        // wheeling: rotate the velocity a little each frame
        const c = Math.cos(f.turn * dt);
        const s = Math.sin(f.turn * dt);
        const vx = f.vx * c - f.vz * s;
        f.vz = f.vx * s + f.vz * c;
        f.vx = vx;
      }
      // climb out after take-off, then hold the cruise height; pelicans flap in bouts and glide between
      f.vy = f.t < 2 ? Math.max(0.3, f.vy - dt * 0.8) : (f.cruise - f.y) * 0.35;
      if (f.kind === 'pelican' && f.t > 2)
        f.flap = Math.sin(f.t * 0.6 + f.x * 0.01) > 0.55 ? 1 : 0;
      else if (f.kind === 'gull' && f.t > 3)
        f.flap = Math.sin(f.t * 0.9 + f.z * 0.02) > -0.2 ? 1 : 0;
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      f.y += f.vy * dt;
      const pool = fly[f.kind];
      const j = n[f.kind];
      if (j >= pool.max) continue;
      const bank = f.turn ? -f.turn * 2.2 : 0;
      _q.setFromEuler(
        _e.set(-f.vy * 0.05, Math.atan2(f.vx, f.vz), bank, 'YXZ'),
      );
      _s.setScalar(1);
      _p.set(f.x, f.y, f.z);
      _m.compose(_p, _q, _s);
      _m.toArray(pool.mesh.instanceMatrix.array, j * 16);
      pool.aux.array[j] = f.flap;
      n[f.kind]++;
    }
    for (const k of ['gull', 'pelican']) {
      const pool = fly[k];
      pool.mesh.count = n[k];
      pool.mesh.instanceMatrix.needsUpdate = true;
      pool.aux.needsUpdate = true;
    }
    stats.flying = flying.length;
  }

  // ---------------------------------------------------------------- iguana behavior
  const running = new Set();
  function startRun(g, px, pz) {
    const tw = towardWater(g.x, g.z, 14);
    let a = Math.atan2(g.x - px, g.z - pz) + (Math.random() - 0.5) * 0.6;
    if (tw)
      a = Math.atan2(tw[0] * 1.5 + Math.sin(a), tw[1] * 1.5 + Math.cos(a));
    g.vx = Math.sin(a) * 4.2;
    g.vz = Math.cos(a) * 4.2;
    g.h = a;
    g.runT = 1.6 + Math.random() * 1.2;
    g.run = 1;
    running.add(g);
  }
  function stepRunners(dt) {
    for (const g of running) {
      if (g.diving) {
        g.diveT += dt;
        g.dy = -g.diveT * 1.4;
        g.pitch = 0.5;
        if (g.diveT > 1.2) {
          g.gone = true;
          running.delete(g);
        }
        continue;
      }
      g.runT -= dt;
      g.x += g.vx * dt;
      g.z += g.vz * dt;
      if (city.isWater(g.x, g.z)) {
        g.diving = true;
        g.diveT = 0;
        continue;
      }
      g.y = city.groundHeightAt(g.x, g.z);
      if (g.runT <= 0) {
        g.run = 0;
        g.rest = 4;
        running.delete(g);
      }
    }
  }
  // the first time an iguana or shore bird comes near, check the colliders above it: under a roof it goes, on a
  // dock or seawall top it stands on that (the map ground there is the water's edge below)
  function settle(o) {
    o.checked = true;
    const top = groundAt(game, o.x, o.z, o.y + 30);
    if (!top) return;
    if (top - o.y > 2.6) o.gone = true;
    else if (top > o.y) o.y = top;
  }

  // ---------------------------------------------------------------- update
  let active = false;
  let chkT = 0;
  let scanT = 0;
  let nearT = 0;
  let ambT = 3;
  let lodT = 0;
  game.updaters.push((dt) => {
    const t0 = performance.now();
    const cam = game.camera?.position;
    if (!cam) return;
    uT.value += dt;
    if ((chkT -= dt) <= 0) {
      chkT = 1;
      const was = active;
      active = inKeys(cam.x, cam.z) && !game.interiors?.current;
      group.visible = active;
      if (was && !active) {
        cells.clear();
        flying.length = 0;
        running.clear();
        dirty = true;
      }
    }
    if (!active) {
      if (dirty) {
        dirty = false;
        rebuild();
        drawFlying(0);
      }
      return;
    }
    const pp = game.player?.position || cam;
    if (flying.length || stats.flying) drawFlying(dt);
    if (running.size) {
      stepRunners(dt);
      dirty = true;
    }
    // reactions (5 Hz): birds lift off, iguanas run
    if ((nearT -= dt) <= 0) {
      nearT = 0.2;
      const fast = (game.player?.state?.vehicle?.speed ?? 0) > 6;
      const ci = Math.floor(pp.x / CELL);
      const cj = Math.floor(pp.z / CELL);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const c = cells.get(ci + di + ',' + (cj + dj));
          if (!c) continue;
          for (const b of c.birds) {
            if (b.gone) continue;
            const d2 = (b.x - pp.x) ** 2 + (b.z - pp.z) ** 2;
            const r = (b.kind === 'pelican' ? 13 : 11) + (fast ? 10 : 0);
            if (!b.checked && d2 < 60 * 60 && !b.float) {
              settle(b);
              dirty = true;
            }
            // the user's herons hold their ground (there is no flying model)
            if (d2 < r * r && !b.heron) {
              b.gone = true;
              takeOff(b, pp.x, pp.z);
              dirty = true;
            }
          }
          for (const g of c.iguanas) {
            if (g.gone || running.has(g)) continue;
            const d2 = (g.x - pp.x) ** 2 + (g.z - pp.z) ** 2;
            if (!g.checked && d2 < 60 * 60) {
              settle(g);
              dirty = true;
            }
            if (g.rest > 0) g.rest -= 0.2;
            else if (!g.gone && d2 < 7.5 * 7.5) startRun(g, pp.x, pp.z);
          }
        }
      }
      if ((ambT -= 0.2) <= 0) {
        ambT = 7 + Math.random() * 9;
        if (PROCEDURAL_BIRDS && flying.length < 14) ambient(pp.x, pp.z);
      }
    }
    // streaming: drop far cells, add a few near ones per half second
    if ((scanT -= dt) <= 0) {
      scanT = 0.5;
      const rc = Math.ceil(R / CELL);
      const ci0 = Math.floor(cam.x / CELL);
      const cj0 = Math.floor(cam.z / CELL);
      for (const [k, c] of cells) {
        if (Math.hypot(c.cx - cam.x, c.cz - cam.z) > R + 120) {
          cells.delete(k);
          dirty = true;
        }
      }
      let built = 0;
      for (let dj = -rc; dj <= rc && built < 4; dj++) {
        for (let di = -rc; di <= rc && built < 4; di++) {
          const k = ci0 + di + ',' + (cj0 + dj);
          if (cells.has(k)) continue;
          const cx = (ci0 + di + 0.5) * CELL;
          const cz = (cj0 + dj + 0.5) * CELL;
          if (Math.hypot(cx - cam.x, cz - cam.z) > R) continue;
          const c = genCell(ci0 + di, cj0 + dj);
          c.cx = cx;
          c.cz = cz;
          cells.set(k, c);
          built++;
          dirty = true;
        }
      }
      stats.cells = cells.size;
    }
    // iguana LODs follow the camera
    if ((lodT -= dt) <= 0 && Math.hypot(cam.x - camAt.x, cam.z - camAt.z) > 3) {
      lodT = 0.25;
      camAt.x = cam.x;
      camAt.z = cam.z;
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      rebuild();
    }
    stats.ms = stats.ms * 0.95 + (performance.now() - t0) * 0.05;
  });

  game.keysWildlife = {
    stats,
    group,
    get active() {
      return active;
    },
    // lift every bird within r of (x, z) (missions, gunshots)
    flushNear(x, z, r = 25) {
      for (const c of cells.values()) {
        for (const b of c.birds) {
          if (!b.gone && !b.heron && Math.hypot(b.x - x, b.z - z) < r) {
            b.gone = true;
            takeOff(b, x, z);
            dirty = true;
          }
        }
      }
    },
    // tests / missions: a basking iguana at (x, z), facing h
    spawnIguana(x, z, h = 0) {
      const c = cells.values().next().value;
      if (!c) return null;
      const g = {
        x,
        z,
        y: city.groundHeightAt(x, z),
        h,
        s: 1,
        ph: Math.random() * 6.28,
        run: 0,
        checked: true,
        gone: false,
      };
      c.iguanas.push(g);
      dirty = true;
      return g;
    },
    // debug: everything streamed near a point
    near(x, z, r = 40) {
      const out = [];
      for (const c of cells.values()) {
        for (const b of c.birds) {
          if (!b.gone && Math.hypot(b.x - x, b.z - z) < r)
            out.push({ t: b.kind, x: b.x, z: b.z });
        }
        for (const g of c.iguanas) {
          if (!g.gone && Math.hypot(g.x - x, g.z - z) < r)
            out.push({ t: 'iguana', x: g.x, z: g.z });
        }
      }
      return out;
    },
  };
}

// Seated people on real furniture (r2-people; user: "they look terrible and unrealistic when sitting"). Benches, chairs,
// armchairs, sofas, stools: the seat is probed on the actual meshes under the sitter (rays down along the seat's center
// line find the cushion and the backrest front; rays to the sides find armrests), then the shared seat solver
// (src/npc/seat.js) puts the hips ~9 cm above the cushion and ~13 cm in front of the backrest, feet on the floor, the
// torso against the backrest, and adds slow low-amplitude life (breathing-scale recline drift, weight shifts, looking
// around). Each sitter gets a natural variant: leaning back with hands on the thighs, leaning forward with the hands
// clasped by the knees, hands clasped in the lap, a phone held low, an arm over the armrest, turned a little toward a
// neighbor. Seats too small or not found keep the clip pose. Called by src/npc/peds.js for state 'bench'.
import * as THREE from 'three';
import { seatCharacter, solveSeat, unseatCharacter } from './seat.js';
import { createProbeStore } from './probeStore.js';

const _rc = new THREE.Raycaster();
const PROBES = createProbeStore('furniture.v1');
// soup: the triangle-soup ray path (below); noCache: always probe (A/B checks of the two paths)
export const DEBUG = { last: null, soup: true, noCache: false };
const DOWN = new THREE.Vector3(0, -1, 0);
const OLD_RECLINE =
  typeof location !== 'undefined' && /[?&]sitrecline=old/.test(location.search);
const _ro = new THREE.Vector3();
function isPerson(o) {
  for (let p = o; p; p = p.parent)
    if (p.name && /^(npc-|character-|npc-crowd|npc-people)/.test(p.name))
      return true;
  return false;
}
function nearMeshes(scene, c, r) {
  const out = [];
  const sph = new THREE.Sphere();
  scene.traverse((o) => {
    if (!o.visible) return;
    if (!(o.isMesh || o.isInstancedMesh) || o.isSkinnedMesh || isPerson(o))
      return;
    const g = o.geometry;
    if (!g) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingSphere) return;
    sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
    // perf: an instanced mesh is cast only when its instances' bounds reach the seat (every instanced mesh in the scene was
    // ray-tested per probe: 200-680 ms a second on the beach); bounds cached until the instance count changes
    if (o.isInstancedMesh) {
      if (o._fsN !== o.count || !o.boundingSphere) {
        o.computeBoundingSphere();
        o._fsN = o.count;
      }
      sph.copy(o.boundingSphere).applyMatrix4(o.matrixWorld);
    }
    // perf: merged city batches (whole-tile meshes over 12 m, up to 10^5+ triangles, no BVH) are never ray-tested: one probe against them took
    // 0.4-4.6 s downtown. Furniture is a separate small mesh or an instance; a seat merged into a tile batch keeps the clip pose.
    if (!o.isInstancedMesh && sph.radius > 12) return;
    if (sph.center.distanceTo(c) >= sph.radius + r) return;
    if (!o.isInstancedMesh || !INST_PICK) {
      out.push(o);
      return;
    }
    // 60 fps pass (Nov 21): three.js ray-tests EVERY instance of an instanced mesh (a pool of benches, chairs or props
    // spanning a tile: 30+ casts per probe x hundreds of instances, ~7 % of the main thread on a downtown drive). Only
    // the instances whose bounds reach the seat are cast, each as a plain mesh with that instance's world matrix.
    const gr = g.boundingSphere.radius;
    const a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) {
      const k = i * 16;
      const s2 = Math.max(
        a[k] * a[k] + a[k + 1] * a[k + 1] + a[k + 2] * a[k + 2],
        a[k + 4] * a[k + 4] + a[k + 5] * a[k + 5] + a[k + 6] * a[k + 6],
        a[k + 8] * a[k + 8] + a[k + 9] * a[k + 9] + a[k + 10] * a[k + 10],
      );
      _im.fromArray(a, k);
      _ip
        .copy(g.boundingSphere.center)
        .applyMatrix4(_im)
        .applyMatrix4(o.matrixWorld);
      if (_ip.distanceTo(c) >= gr * Math.sqrt(s2) + r) continue;
      const m = new THREE.Mesh(g, o.material);
      m.matrixAutoUpdate = false;
      m.matrixWorld.multiplyMatrices(o.matrixWorld, _im);
      out.push(m);
    }
  });
  return out;
}
const _im = new THREE.Matrix4(),
  _ip = new THREE.Vector3();
// ?fsinst=0 = old (whole instanced meshes ray-tested)
const INST_PICK = !(
  typeof location !== 'undefined' && /[?&]fsinst=0\b/.test(location.search)
);
// perf (Nov 22, ?fssoup=0 = old): a probe casts ~40 rays down through the same few meshes, and three.js tests every
// triangle of a mesh for every ray (no BVH): 10 % of the main thread in a downtown chase. The opaque triangles that reach
// the probe's box (r m around the seat, floor to head height) are now copied once into a small world-space soup and the
// rays test only those. Same hits: transparent materials, draw ranges, material groups and raycast layers are honored
// as in Mesh.raycast; skinned or morphed meshes fall back to the old path.
const SOUP = !(
  typeof location !== 'undefined' && /[?&]fssoup=0\b/.test(location.search)
);
const _sBox = new THREE.Box3(),
  _sLocal = new THREE.Box3(),
  _sInv = new THREE.Matrix4();
const _sa = new THREE.Vector3(),
  _sb = new THREE.Vector3(),
  _sc = new THREE.Vector3();
function triangleSoup(meshes, cx, cz, r, y0, y1) {
  const out = [];
  const x0 = cx - r,
    x1 = cx + r,
    z0 = cz - r,
    z1 = cz + r;
  _sBox.min.set(x0, y0, z0);
  _sBox.max.set(x1, y1, z1);
  for (const m of meshes) {
    if (!m.layers.test(_rc.layers)) continue;
    const g = m.geometry;
    const P = g?.attributes?.position;
    if (!P) continue;
    if (
      m.isSkinnedMesh ||
      (g.morphAttributes?.position && m.morphTargetInfluences)
    )
      return null;
    const idx = g.index;
    const total = idx ? idx.count : P.count;
    const dr = g.drawRange;
    const ranges = [];
    if (Array.isArray(m.material)) {
      for (const grp of g.groups) {
        const mt = m.material[grp.materialIndex];
        if (!mt || mt.transparent) continue;
        ranges.push([
          Math.max(grp.start, dr.start),
          Math.min(total, grp.start + grp.count, dr.start + dr.count),
        ]);
      }
    } else {
      if (!m.material || m.material.transparent) continue;
      ranges.push([
        Math.max(0, dr.start),
        Math.min(total, dr.start + dr.count),
      ]);
    }
    const mw = m.matrixWorld;
    // the probe box in the mesh's own space (conservative): most triangles are rejected without a matrix multiply
    _sLocal.copy(_sBox).applyMatrix4(_sInv.copy(mw).invert());
    const lx0 = _sLocal.min.x,
      ly0 = _sLocal.min.y,
      lz0 = _sLocal.min.z,
      lx1 = _sLocal.max.x,
      ly1 = _sLocal.max.y,
      lz1 = _sLocal.max.z;
    // plain float positions and index: read the arrays directly (the accessors cost more than the test itself)
    const A =
      !P.isInterleavedBufferAttribute && !P.normalized && P.itemSize === 3
        ? P.array
        : null;
    const I = idx && !idx.isInterleavedBufferAttribute ? idx.array : null;
    const vx = (v) => (A ? A[v * 3] : P.getX(v));
    const vy = (v) => (A ? A[v * 3 + 1] : P.getY(v));
    const vz = (v) => (A ? A[v * 3 + 2] : P.getZ(v));
    for (const [start, end] of ranges) {
      for (let i = start; i + 2 < end; i += 3) {
        const a = idx ? (I ? I[i] : idx.getX(i)) : i,
          b = idx ? (I ? I[i + 1] : idx.getX(i + 1)) : i + 1,
          c = idx ? (I ? I[i + 2] : idx.getX(i + 2)) : i + 2;
        const ax = vx(a),
          bx = vx(b),
          cx2 = vx(c);
        if (
          (ax < lx0 && bx < lx0 && cx2 < lx0) ||
          (ax > lx1 && bx > lx1 && cx2 > lx1)
        )
          continue;
        const az = vz(a),
          bz = vz(b),
          cz2 = vz(c);
        if (
          (az < lz0 && bz < lz0 && cz2 < lz0) ||
          (az > lz1 && bz > lz1 && cz2 > lz1)
        )
          continue;
        const ay = vy(a),
          by = vy(b),
          cy2 = vy(c);
        if (
          (ay < ly0 && by < ly0 && cy2 < ly0) ||
          (ay > ly1 && by > ly1 && cy2 > ly1)
        )
          continue;
        _sa.fromBufferAttribute(P, a).applyMatrix4(mw);
        _sb.fromBufferAttribute(P, b).applyMatrix4(mw);
        _sc.fromBufferAttribute(P, c).applyMatrix4(mw);
        if (
          Math.max(_sa.x, _sb.x, _sc.x) < x0 ||
          Math.min(_sa.x, _sb.x, _sc.x) > x1 ||
          Math.max(_sa.z, _sb.z, _sc.z) < z0 ||
          Math.min(_sa.z, _sb.z, _sc.z) > z1 ||
          Math.max(_sa.y, _sb.y, _sc.y) < y0 ||
          Math.min(_sa.y, _sb.y, _sc.y) > y1
        )
          continue;
        out.push(_sa.x, _sa.y, _sa.z, _sb.x, _sb.y, _sb.z, _sc.x, _sc.y, _sc.z);
      }
    }
  }
  // every probe ray points straight down: the triangles are binned by their x / z bounds in a coarse grid, and a ray
  // tests only its own cell's triangles
  const n = SOUP_CELLS;
  const cs = (2 * r) / n;
  const cells = new Array(n * n);
  const cell = (v, o) => Math.min(n - 1, Math.max(0, Math.floor((v - o) / cs)));
  for (let t = 0; t < out.length; t += 9) {
    const i0 = cell(Math.min(out[t], out[t + 3], out[t + 6]), x0),
      i1 = cell(Math.max(out[t], out[t + 3], out[t + 6]), x0),
      j0 = cell(Math.min(out[t + 2], out[t + 5], out[t + 8]), z0),
      j1 = cell(Math.max(out[t + 2], out[t + 5], out[t + 8]), z0);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) (cells[j * n + i] ||= []).push(t);
  }
  return { tris: out, cells, x0, z0, cs, n };
}
const SOUP_CELLS = 16;
// a vertical ray down from (x, top, z) against the soup: the highest hit within `far` (three.js's nearest hit), or null.
// A triangle seen edge-on from above has no area in x / z and is never hit, as in three.js (ray parallel to its plane).
function soupCastY(S, x, top, z, far) {
  const i = Math.floor((x - S.x0) / S.cs),
    j = Math.floor((z - S.z0) / S.cs);
  if (i < 0 || j < 0 || i >= S.n || j >= S.n) return null;
  const list = S.cells[j * S.n + i];
  if (!list) return null;
  const T = S.tris;
  let best = null;
  for (const t of list) {
    const ax = T[t],
      ay = T[t + 1],
      az = T[t + 2];
    const e0x = T[t + 3] - ax,
      e0z = T[t + 5] - az,
      e1x = T[t + 6] - ax,
      e1z = T[t + 8] - az,
      px = x - ax,
      pz = z - az;
    const den = e0x * e1z - e1x * e0z;
    if (Math.abs(den) < 1e-12) continue;
    const u = (px * e1z - e1x * pz) / den,
      v = (e0x * pz - px * e0z) / den;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const y = ay + u * (T[t + 4] - ay) + v * (T[t + 7] - ay);
    if (y > top || y < top - far) continue;
    if (best === null || y > best) best = y;
  }
  return best;
}
function castY(meshes, x, y, z, far) {
  if (meshes.soup) return soupCastY(meshes.soup, x, y, z, far);
  _rc.set(_ro.set(x, y, z), DOWN);
  _rc.far = far;
  const sides = [];
  for (const m of meshes)
    for (const mt of Array.isArray(m.material) ? m.material : [m.material])
      if (mt && mt.side !== THREE.DoubleSide) {
        sides.push([mt, mt.side]);
        mt.side = THREE.DoubleSide;
      }
  try {
    const h = _rc
      .intersectObjects(meshes, false)
      .find((i) => !i.object.material?.transparent);
    return h ? h.point.y : null;
  } finally {
    for (const [mt, sd] of sides) mt.side = sd;
  }
}
/** probe a seat at the sitter's spot (world): { cushion, backZ (local, from the spot), front, armL, armR } or null */
let probeFrame = -1;
const probeKey = (pos, heading) =>
  Math.round(pos.x * 4) +
  ',' +
  Math.round(pos.z * 4) +
  ',' +
  Math.round(heading * 10);
export function probeFurniture(scene, pos, heading, floorY) {
  const key = probeKey(pos, heading);
  if (PROBES.has(key) && !DEBUG.noCache) return PROBES.get(key);
  const fx = Math.sin(heading),
    fz = Math.cos(heading),
    lx = Math.cos(heading),
    lz = -Math.sin(heading);
  const tn = performance.now();
  const meshes = nearMeshes(scene, pos, 1.6);
  DEBUG.msNear = (DEBUG.msNear || 0) + performance.now() - tn;
  const top = floorY + 1.6;
  // every probe ray starts at `top` and reaches 1.75 m down, within 1.6 m of the spot (see triangleSoup)
  if (SOUP && DEBUG.soup && meshes.length) {
    const soup = triangleSoup(meshes, pos.x, pos.z, 1.6, top - 1.8, top + 0.05);
    if (soup) meshes.soup = soup;
    DEBUG.msSoup = (DEBUG.msSoup || 0) + performance.now() - tn;
  }
  // walk along the seat's center line both ways (0.75 m in front of and behind the spot)
  const prof = [];
  for (let t = 0.75; t >= -0.75; t -= 0.05) {
    const y = castY(meshes, pos.x + fx * t, top, pos.z + fz * t, 1.75);
    prof.push([t, y === null ? null : y - floorY]);
  }
  // cushion: the LOWEST flat run (>= 3 neighboring samples within 3 cm) between 0.28 and 0.8 m near the spot: armrests,
  // backs and table tops are higher, so the most common height is not the seat (lobby armchairs: people sat on the arm)
  let res = null,
    best = null;
  for (let i = 0; i + 2 < prof.length; i++) {
    const r = [prof[i][1], prof[i + 1][1], prof[i + 2][1]];
    if (
      Math.abs(prof[i + 1][0]) > 0.45 ||
      r.some((h) => h === null || h < 0.28 || h > 0.8)
    )
      continue;
    if (Math.max(...r) - Math.min(...r) > 0.03) continue;
    const h = (r[0] + r[1] + r[2]) / 3;
    if (best === null || h < best - 0.02) best = h;
  }
  if (best !== null) {
    // the cushion's extent around the spot, then the backrest on whichever side rises next to it
    const on = (k) =>
      prof[k] && prof[k][1] !== null && Math.abs(prof[k][1] - best) < 0.05;
    let c0 = prof.findIndex(([t]) => Math.abs(t) < 0.026);
    if (!on(c0)) {
      c0 = prof.findIndex((q, k) => on(k) && Math.abs(q[0]) <= 0.45);
    }
    let a0 = c0,
      a1 = c0;
    while (on(a0 - 1)) a0--;
    while (on(a1 + 1)) a1++;
    const tHi = prof[a0][0],
      tLo = prof[a1][0]; // prof runs from +t to -t
    const high = (k) =>
      prof[k] && prof[k][1] !== null && prof[k][1] > best + 0.15;
    const ahead = high(a0 - 1) || high(a0 - 2),
      behind = high(a1 + 1) || high(a1 + 2);
    // forward = away from the backrest: a chair spot whose heading points INTO the backrest is turned around
    const flip = ahead && !behind;
    const front = flip ? -tLo : tHi,
      backZ = flip ? -tHi : behind ? tLo : tLo - 0.05;
    const depth = front - backZ;
    if (depth > 0.28) {
      const fx2 = flip ? -fx : fx,
        fz2 = flip ? -fz : fz,
        lx2 = flip ? -lx : lx,
        lz2 = flip ? -lz : lz;
      // armrests: a raised surface 0.2-0.45 m to each side at mid-seat
      const mid = backZ + depth * 0.5;
      const arm = [];
      for (const sg of [1, -1]) {
        let found = null;
        for (let o = 0.22; o <= 0.46 && !found; o += 0.04) {
          const y = castY(
            meshes,
            pos.x + fx2 * mid + lx2 * o * sg,
            top,
            pos.z + fz2 * mid + lz2 * o * sg,
            1.75,
          );
          if (
            y !== null &&
            y - floorY > best + 0.12 &&
            y - floorY < best + 0.45
          )
            found = { o, h: y - floorY };
        }
        arm.push(found);
      }
      res = {
        cushion: best,
        front,
        backZ,
        depth,
        armL: arm[0],
        armR: arm[1],
        back: flip || behind,
        flip,
      };
    }
  }
  // a seat found is remembered across sessions; "no seat here" may only mean its tile was not built yet
  if (!DEBUG.noCache) PROBES.set(key, res, !!res);
  DEBUG.last = { key, res, prof, meshes: meshes.length };
  return res;
}

const VARIANTS = [
  'back',
  'back',
  'forward',
  'clasped',
  'back',
  'armrest',
  'turned',
]; // 'phone' held without a phone prop read as a hunch: off
/** after ped.char.update(): pose a bench / chair sitter on the probed seat (call every frame while seated) */
export function sitOnFurniture(game, ped, dt) {
  const ch = ped.char;
  if (!ch?.root) return;
  let F = ped._furn;
  if (!F) {
    // perf: at most one new seat probe per frame (a crowd spawning on benches probed dozens in one frame)
    const fk = game.clock?.elapsed ?? 0;
    if (
      probeFrame === fk &&
      !PROBES.has(probeKey(ped.spot?.pos || ped.pos, ped.heading))
    )
      return;
    probeFrame = fk;
    F = ped._furn = { ok: false };
    const floor = ped.groundY ?? ped.pos.y;
    const pr = probeFurniture(
      game.scene,
      ped.spot?.pos || ped.pos,
      ped.heading,
      floor,
    );
    F.pr = pr;
    F.floor = floor;
    F.prof = DEBUG.last?.prof;
    if (!pr) return;
    const hd = ped.heading + (pr.flip ? Math.PI : 0);
    F.hd = hd;
    const fx = Math.sin(hd),
      fz = Math.cos(hd),
      lx = Math.cos(hd),
      lz = -Math.sin(hd);
    const base = ped.spot?.pos || ped.pos;
    const hz = pr.backZ + 0.13 + (pr.back ? 0 : 0.1); // ~13 cm in front of the backrest
    const seed = (((ped.id || 1) * 2654435761) >>> 0) / 4294967296;
    let v = VARIANTS[Math.floor(seed * VARIANTS.length)];
    const kid = ch.personMeta?.age === 'kid';
    if (v === 'armrest' && !pr.armL && !pr.armR) v = 'back';
    const hip = new THREE.Vector3(
      base.x + fx * hz,
      floor + pr.cushion + 0.09,
      base.z + fz * hz,
    );
    const knee = 0.44 + seed * 0.12 + (v === 'forward' ? 0.06 : 0); // heels 0.44-0.62 m ahead of the hips (knees ~90-105 deg)
    // feet on the floor in front of the seat's front edge (deep sofas: never tucked under the cushion)
    const heelZ = Math.max(hz + knee, pr.front + 0.06 + seed * 0.16) - hz;
    const heel = new THREE.Vector3(
      hip.x + fx * heelZ,
      floor,
      hip.z + fz * heelZ,
    );
    const W = (x, y, z) =>
      new THREE.Vector3(
        hip.x + fx * z + lx * x,
        hip.y + y,
        hip.z + fz * z + lz * x,
      );
    const A = {
      id: 'front',
      i: 1,
      open: true,
      roofY: NaN,
      doorX: 3,
      wheel: null,
      hip,
      heel,
      yaw: hd + (v === 'turned' ? (seed < 0.5 ? 0.3 : -0.3) : 0),
      recline:
        v === 'forward'
          ? -14
          : v === 'phone'
            ? 8
            : v === 'clasped'
              ? 12
              : // QA Nov 22: 20-26 deg read as slumped / asleep on upright waiting chairs; '?sitrecline=old' = before
                OLD_RECLINE
                ? (pr.back ? 20 : 6) + seed * 6
                : (pr.back ? 12 : 5) + seed * 5,
    };
    if (v === 'forward')
      A.grips = [
        { side: 'Left', p: W(0.05, 0.12, heelZ * 0.78) },
        { side: 'Right', p: W(-0.05, 0.12, heelZ * 0.78) },
      ];
    else if (v === 'clasped')
      A.grips = [
        { side: 'Left', p: W(0.04, 0.14, 0.24) },
        { side: 'Right', p: W(-0.04, 0.14, 0.24) },
      ];
    else if (v === 'phone' && !kid)
      A.grips = [{ side: 'Right', p: W(-0.06, 0.36, 0.3) }];
    else if (v === 'armrest') {
      const a = pr.armL || pr.armR,
        sg = pr.armL ? 1 : -1;
      A.grips = [
        {
          side: sg > 0 ? 'Left' : 'Right',
          p: W(sg * (a.o - 0.02), a.h - pr.cushion - 0.09 + 0.05, 0.12),
        },
      ];
    }
    seatCharacter(ch, A, { role: 'passenger', manual: true, probe: false });
    if (v === 'phone' && ch._seat) ch._seat.chin = 14; // looking down at the phone
    F.ok = true;
    F.v = v;
  }
  if (F.ok) {
    solveSeat(ch, dt);
    // guard (first second): feet must end on the floor below the cushion and the knees must not fold under (< 60 deg)
    if ((F.chk = (F.chk || 0) + 1) < 40 && F.chk % 10 === 0) {
      const g = (n) => ch.getBone(n)?.getWorldPosition(new THREE.Vector3());
      const hp = g('LeftUpLeg'),
        kn = g('LeftLeg'),
        ft = g('LeftFoot');
      const floor = F.floor ?? ped.pos.y;
      if (hp && kn && ft) {
        const a = new THREE.Vector3().subVectors(hp, kn).normalize(),
          b = new THREE.Vector3().subVectors(ft, kn).normalize();
        const knee =
          (Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)) / Math.PI) * 180;
        if (knee < 60 || ft.y - floor > (F.pr?.cushion ?? 0.45) - 0.05) {
          F.ok = false;
          unseatCharacter(ch);
        }
      }
    }
  }
}
/** the sitter got up (or was released): drop the seat pose */
export function standUp(ped) {
  if (ped?._furn) {
    ped._furn = null;
    unseatCharacter(ped.char);
  }
}

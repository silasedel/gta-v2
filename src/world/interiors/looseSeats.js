// Loose seats (Nov 22, user: "I knocked the chair from under these ladies ... they never fell"): the dining chairs and
// bar / counter stools of the V2 interiors get a light Rapier DYNAMIC body instead of a box in the store's fixed body.
// Draw cost: none until one moves. The seat is still drawn as part of the store's merged meshes (no extra draw call);
// a hidden copy (ctx.dyn, not drawn while hidden) is built beside it. The first time its body wakes, the seat's
// vertices in the merged meshes are collapsed (found by exact position, inside the seat's box) and the copy is shown
// and follows the body. Bodies are created asleep; per frame only the awake ones are touched (sleep states are polled
// every 0.15 s). A light bump slides and turns it on the floor plane only. A hard hit (running or sprinting into it, a
// car, a shove) tips it over (Nov 23): the body gets gravity, all its rotations, a center of mass at the seat and a
// box collider from the floor up, rolls over and comes to rest on its side or back, then sleeps again.
// Anyone sitting on a seat shoved more than SLIP from under them falls (ped ragdoll via game.ragdoll, no breaks), gets
// up (peds.js: the captured get-up) and runs off (peds.js flees after a get-up).
//   fixtures: if (looseSeat(ctx, x, z, ry, (G) => { ...build at the origin... }, { hx, hy, hz, mass })) return;
//   engine:   const loose = createLooseSeats(game); loose.make(s) / loose.kill(s) / loose.update(s, dt)
// The seat-fall part (seatFall) is shared with the street cafe chairs (src/world/props/dynamicProps.v2.js).
// ?looseseats=0 = chairs and stools are part of the fixed store body again (no seat falls).
// ?seattip=0 = loose seats only slide on the floor again (the Nov 22 behavior).
import * as THREE from 'three';

export const LOOSE_SEATS = !(
  typeof location !== 'undefined' && /[?&]looseseats=0\b/.test(location.search)
);
const SEAT_TIP = !(
  typeof location !== 'undefined' && /[?&]seattip=0\b/.test(location.search)
);
const SLIP = 0.3;
// floor-plane speed (m/s) that tips a seat over, measured when the body is first seen awake (a walk shoves it at about
// 1 m/s, a run at 3 or more, a car much faster)
const TIP_SPEED = 2.0;
const _v = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _inv = new THREE.Matrix4(),
  _one = new THREE.Vector3(1, 1, 1);

// Build a seat as a loose part: returns false (build it the old way) when loose seats are off or the ctx cannot
export function looseSeat(ctx, x, z, ry, fn, o) {
  if (!LOOSE_SEATS || !ctx.dynHere || !ctx.loose) return false;
  const G = ctx.G;
  // the static seat, in the store's merged geometry; its new vertices (store-local, float32 exact) are remembered
  const n0 = new Map();
  for (const p of G.parts.values()) n0.set(p, p.n);
  G.at(x, z, ry, () => fn(G));
  const verts = [];
  for (const p of G.parts.values())
    for (let i = n0.get(p) ?? 0; i < p.n; i++)
      verts.push(
        Math.fround(p.pos[i * 3]),
        Math.fround(p.pos[i * 3 + 1]),
        Math.fround(p.pos[i * 3 + 2]),
      );
  // the copy that is shown once the seat moves
  const g = ctx.dynHere(x, 0, z, ry, (LG) => {
    ctx.G = LG;
    try {
      fn(LG);
    } finally {
      ctx.G = G;
    }
  });
  g.visible = false;
  ctx.loose.push({
    g,
    verts: new Float32Array(verts),
    hx: o.hx,
    hy: o.hy,
    hz: o.hz,
    mass: o.mass || 6,
    rest: g.matrix.clone(),
    body: null,
    detached: false,
  });
  return true;
}

// take the static seat out of the merged meshes: its vertices collapse to one point (zero-area triangles)
function detach(b, it) {
  const V = it.verts;
  if (!V.length) return;
  let x0 = Infinity,
    y0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    z1 = -Infinity;
  const keys = new Set();
  for (let i = 0; i < V.length; i += 3) {
    const x = V[i],
      y = V[i + 1],
      z = V[i + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
    keys.add(x + ',' + y + ',' + z);
  }
  for (const mesh of b.meshes || []) {
    const P = mesh.geometry?.attributes?.position;
    if (!P?.array) continue;
    const A = P.array;
    let hit = false;
    for (let i = 0; i < A.length; i += 3) {
      const x = A[i],
        y = A[i + 1],
        z = A[i + 2];
      if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) continue;
      if (!keys.has(x + ',' + y + ',' + z)) continue;
      A[i] = x0;
      A[i + 1] = -50;
      A[i + 2] = z0;
      hit = true;
    }
    if (hit) P.needsUpdate = true;
  }
  it.detached = true;
  it.g.visible = true;
}

// The people sitting on (or just getting off) a seat: anyone standing where it was. Seated guests are state 'bench'; the
// seat bumping their legs can already have them reacting (flee) by the frame it has moved far enough.
function sittersAt(game, p, r) {
  const out = [];
  for (const ped of game.peds?.list || []) {
    if (!ped.active || ped.dead || ped.rag || ped.state === 'down') continue;
    if (Math.abs(ped.pos.y - p.y) > 0.8) continue;
    if (Math.hypot(ped.pos.x - p.x, ped.pos.z - p.z) < r) out.push(ped);
  }
  return out;
}

// A seat went out from under whoever sat on it (at = where the seat stood, dx / dz = the way it went): they fall as a
// ragdoll (no breaks), cry out, and peds.js has them get up and run off. Returns how many fell.
export function seatFall(game, at, dx, dz, seat, r = 0.55) {
  const R = game.ragdoll;
  if (!R?.hit) return 0;
  // straight down where the seat was, tipping the way the seat went (not over it)
  const h = Math.hypot(dx, dz) || 1;
  const bx = -dx / h;
  const bz = -dz / h;
  let n = 0;
  for (const ped of sittersAt(game, at, r)) {
    const pt = new THREE.Vector3(ped.pos.x, ped.pos.y + 0.9, ped.pos.z);
    try {
      R.hit(ped, { x: bx * 25, y: -10, z: bz * 25 }, pt, {
        kind: 'seat',
        strength: 0.45,
        lethal: false,
        breaks: false,
        vel: { x: bx * 0.4, y: -1.2, z: bz * 0.4 },
        byPlayer: true,
      });
      ped.pinned = 0;
      n++;
      game.people?.voiceLine?.(ped, 'shoved');
      game.emit?.('seatFall', { ped, seat });
    } catch (e) {
      console.warn('[seats] seat fall', e);
    }
  }
  return n;
}

// The body of a loose seat. Upright: slides and turns on the floor plane (no gravity, no tipping; the building's street
// trimesh runs a few cm through some shop floors and caught a resting box by its base, so the collider rides above it).
// Tipped: a full rigid body with gravity, its center of mass at the seat (legs are light), a box from the floor up.
function seatBody(world, RAPIER, it, pos, q, tipped) {
  const desc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(pos.x, pos.y, pos.z)
    .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    .setCanSleep(true);
  if (tipped) {
    desc.setLinearDamping(1.2).setAngularDamping(1.0).setCcdEnabled(true);
  } else {
    desc
      .setLinearDamping(2.6)
      .setAngularDamping(3)
      .enabledTranslations(true, false, true)
      .enabledRotations(false, true, false)
      .setGravityScale(0);
  }
  const body = world.createRigidBody(desc);
  world.createCollider(seatCollider(RAPIER, it, tipped), body);
  return body;
}

function seatCollider(RAPIER, it, tipped) {
  if (!tipped) {
    return RAPIER.ColliderDesc.cuboid(it.hx, it.hy - 0.06, it.hz)
      .setTranslation(0, it.hy + 0.12, 0)
      .setFriction(0.1)
      .setRestitution(0.05)
      .setMass(it.mass);
  }
  // a solid box's inertia, the center of mass at seat height and a little toward the back
  const w = it.hx * 2;
  const h = it.hy * 2;
  const d = it.hz * 2;
  const m = it.mass;
  const inertia = {
    x: (m * (h * h + d * d)) / 12,
    y: (m * (w * w + d * d)) / 12,
    z: (m * (w * w + h * h)) / 12,
  };
  // in the collider's own frame (its center is it.hy + 0.02 above the body origin): seat height is it.hy * 1.35 up
  const com = { x: 0, y: it.hy * 0.35 - 0.02, z: -it.hz * 0.15 };
  return RAPIER.ColliderDesc.cuboid(it.hx, it.hy, it.hz)
    .setTranslation(0, it.hy + 0.02, 0)
    .setFriction(0.9)
    .setRestitution(0.05)
    .setMassProperties(m, com, inertia, { x: 0, y: 0, z: 0, w: 1 });
}

export function createLooseSeats(game) {
  const { world, RAPIER } = game;
  const stats = { bodies: 0, awake: 0, falls: 0, tips: 0 };
  // world matrix of a store-local matrix
  function make(s) {
    const L = s.built?.loose;
    if (!L?.length || !world || !RAPIER) return;
    const parent = s.built.group;
    parent.updateMatrixWorld(true);
    for (const it of L) {
      if (it.body) continue;
      _m.multiplyMatrices(parent.matrixWorld, it.g.matrix);
      _m.decompose(_v, _q, new THREE.Vector3());
      try {
        const body = seatBody(world, RAPIER, it, _v, _q, it.tipped);
        body.sleep();
        it.body = body;
        it.restW ||= _v.clone();
        stats.bodies++;
      } catch (e) {
        console.warn('[interiors] loose seat body', e);
      }
    }
  }
  function kill(s) {
    const L = s.built?.loose;
    if (!L) return;
    for (const it of L) {
      if (!it.body) continue;
      try {
        world.removeRigidBody(it.body);
      } catch (e) {
        /* already gone with the world */
      }
      it.body = null;
      stats.bodies--;
      // a moved seat stays where it ended up (its copy keeps the pose; the next body starts there)
    }
  }
  // a hard hit: the same body becomes a full rigid body (gravity, all rotations, the tipped collider) and starts to roll
  // over the way it was going
  function tip(it, lv) {
    const body = it.body;
    const sp = Math.hypot(lv.x, lv.z);
    try {
      while (body.numColliders() > 0) {
        world.removeCollider(body.collider(0), false);
      }
      const t = body.translation();
      body.setTranslation({ x: t.x, y: t.y + 0.01, z: t.z }, false);
      body.setEnabledTranslations(true, true, true, false);
      body.setEnabledRotations(true, true, true, false);
      body.setGravityScale(1, false);
      body.setLinearDamping(1.2);
      body.setAngularDamping(1.0);
      body.enableCcd(true);
      world.createCollider(seatCollider(RAPIER, it, true), body);
      // the top goes the way the seat was shoved (axis = up x direction), with a little spin. About 1.8 rad/s carries
      // a 5 kg chair (center of mass 0.45 m up, 0.21 m from its edge) over its legs; a little more lays it on its back
      // or side without flipping it on over (a run first flipped them upside down at 6 rad/s). Most of the shove goes
      // into the fall: the legs drag on the floor, so it slides a short way
      const ux = lv.x / sp;
      const uz = lv.z / sp;
      const w = Math.min(3.4, 2.2 + sp * 0.15);
      body.setLinvel({ x: lv.x * 0.35, y: 0, z: lv.z * 0.35 }, false);
      body.setAngvel(
        { x: uz * w, y: (Math.random() - 0.5) * 2, z: -ux * w },
        true,
      );
      it.tipped = true;
      stats.tips++;
    } catch (e) {
      console.warn('[interiors] loose seat tip', e);
    }
  }
  function update(s, dt) {
    const B = s.built,
      L = B?.loose;
    if (!L?.length || !B.visible) return;
    const parent = B.group;
    // every 0.15 s: which bodies are awake; every 1 s: a guest sitting on a loose seat has their capsule off (it would
    // pin the chair, which could then never slide out from under them; peds.js turns it back on after a fall)
    B.looseT = (B.looseT ?? 0) - dt;
    if (B.looseT <= 0) {
      B.looseT = 0.15;
      B.looseAwake = L.filter((it) => it.body && !it.body.isSleeping());
      B.looseScanT = (B.looseScanT ?? 0) - 0.15;
      if (B.looseScanT <= 0) {
        B.looseScanT = 1;
        for (const ped of game.peds?.list || []) {
          if (!ped.active || ped.state !== 'bench' || !ped.collider) continue;
          if (!ped.collider.isEnabled?.()) continue;
          for (const it of L) {
            if (
              it.restW &&
              Math.hypot(ped.pos.x - it.restW.x, ped.pos.z - it.restW.z) <
                0.5 &&
              Math.abs(ped.pos.y - it.restW.y) < 0.8
            ) {
              ped.collider.setEnabled(false);
              break;
            }
          }
        }
      }
    }
    const awake = B.looseAwake;
    stats.awake = awake?.length || 0;
    if (!awake?.length) return;
    _inv.copy(parent.matrixWorld).invert();
    for (const it of awake) {
      const body = it.body;
      if (!body) continue;
      const t = body.translation(),
        r = body.rotation();
      const dx = t.x - it.restW.x,
        dz = t.z - it.restW.z;
      const d = Math.hypot(dx, dz);
      if (SEAT_TIP && !it.tipped) {
        const lv = body.linvel();
        if (Math.hypot(lv.x, lv.z) > TIP_SPEED) {
          tip(it, lv);
          if (!it.moved) {
            it.moved = true;
            stats.falls += seatFall(game, it.restW, lv.x, lv.z, it);
          }
        }
      }
      if (!it.detached) {
        if (d < 0.02) continue; // woken but not moved (a brush): still drawn by the store
        detach(B, it);
      }
      // the copy follows the body (store-local)
      _m.compose(_v.set(t.x, t.y, t.z), _q.set(r.x, r.y, r.z, r.w), _one);
      it.g.matrix.multiplyMatrices(_inv, _m);
      it.g.matrixWorldNeedsUpdate = true;
      // out from under its sitter
      if (!it.moved && d > SLIP) {
        it.moved = true;
        stats.falls += seatFall(game, it.restW, dx, dz, it);
      }
    }
  }
  return { make, kill, update, stats };
}

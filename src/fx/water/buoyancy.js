// Generic buoyancy for dynamic Rapier bodies (Nov 20, user: "buoyancy for everything"): pushed crates, barrels, cones,
// thrown props, ragdolls. Each body gets a set of sample points built once from its colliders (box octants, ball / capsule /
// cylinder segments), each carrying a share of the displaced volume. Every physics step a point below the water surface
// lifts by the weight of the water it displaces (partial submersion over its own height), and pays linear + quadratic
// water drag at its own velocity, which also damps the spin. Light props float and bob on the swell, heavy ones sink
// slowly. Vehicles, boats and aircraft keep their own water models (carWater.js, boats/hydro.js, air/flight/sim.js).
//
//   const B = createBuoyancy(game, water)
//   B.add(body, { density?, drag?, angDrag?, points? })   register by hand (points: [{ x, y, z, vol, h }], body frame)
//   B.exclude(body)                                      never auto-track this body (it has its own water model)
//   B.fixed(dt)                                          one physics step (a game.fixedHooks entry)
//   B.scan()                                             finds awake dynamic bodies over water (a few times a second)
//   B.stats                                              { tracked, wet, splashes }
//
// Allocation-free in our code: points, scratch vectors and the Rapier impulse / point objects are reused.
import * as THREE from 'three';

const RHO_WATER = 1025;
const G = 9.81;
const MAX_TRACKED = 96;

const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _r = new THREE.Vector3();
const _o = new THREE.Vector3();
const _imp = { x: 0, y: 0, z: 0 };
const _pt = { x: 0, y: 0, z: 0 };
const _av = { x: 0, y: 0, z: 0 };

// sample points of one collider, in the body frame; vol = share of the displaced volume, h = half height of the slab
function colliderPoints(col, bodyPos, bodyRotInv, out) {
  const sh = col.shape;
  if (!sh) return 0;
  const t = col.translation();
  const r = col.rotation();
  _o.set(t.x - bodyPos.x, t.y - bodyPos.y, t.z - bodyPos.z).applyQuaternion(
    bodyRotInv,
  );
  _q.set(r.x, r.y, r.z, r.w).premultiply(bodyRotInv);
  const type = sh.type;
  const he = sh.halfExtents;
  let vol = 0;
  // cuboid (type 1 in Rapier's ShapeType), or anything with half extents
  if (he) {
    vol = 8 * he.x * he.y * he.z;
    for (let i = 0; i < 8; i++) {
      _r.set(
        i & 1 ? he.x * 0.5 : -he.x * 0.5,
        i & 2 ? he.y * 0.5 : -he.y * 0.5,
        i & 4 ? he.z * 0.5 : -he.z * 0.5,
      );
      _r.applyQuaternion(_q).add(_o);
      out.push({
        x: _r.x,
        y: _r.y,
        z: _r.z,
        vol: vol / 8,
        h: Math.max(0.03, he.y * 0.5),
      });
    }
    return vol;
  }
  const rad = sh.radius ?? 0;
  const hh = sh.halfHeight ?? 0;
  if (rad > 0 && hh > 0) {
    // capsule / cylinder / cone along local y: three slabs
    vol =
      Math.PI * rad * rad * 2 * hh +
      (type === 2 ? (4 / 3) * Math.PI * rad * rad * rad : 0);
    for (let i = -1; i <= 1; i++) {
      _r.set(0, i * hh * 0.7, 0)
        .applyQuaternion(_q)
        .add(_o);
      out.push({
        x: _r.x,
        y: _r.y,
        z: _r.z,
        vol: vol / 3,
        h: Math.max(0.03, rad * 0.8),
      });
    }
    return vol;
  }
  if (rad > 0) {
    vol = (4 / 3) * Math.PI * rad * rad * rad;
    out.push({ x: _o.x, y: _o.y, z: _o.z, vol, h: rad });
    return vol;
  }
  return 0;
}

export function createBuoyancy(game, water) {
  const world = game.world;
  const tracked = [];
  const byHandle = new Map();
  const excluded = new Set();
  const stats = { tracked: 0, wet: 0, splashes: 0, sinking: 0 };
  let ownWaterRefreshT = 0;

  // bodies with their own water model: vehicles (carWater), boats (hydro), the player's car seat etc.
  function refreshExclusions() {
    const vs = game.vehicles;
    const lists = [vs?.list, vs?.boats];
    for (const l of lists) {
      if (!l) continue;
      for (let i = 0; i < l.length; i++) {
        const b = l[i]?.body;
        if (b && b.handle !== undefined) excluded.add(b.handle);
      }
    }
  }

  function buildProfile(body, opts) {
    const pts = [];
    let vol = 0;
    if (opts?.points) {
      for (const p of opts.points) {
        pts.push({ x: p.x, y: p.y, z: p.z, vol: p.vol, h: p.h ?? 0.1 });
        vol += p.vol;
      }
    } else {
      const t = body.translation();
      const r = body.rotation();
      _qi.set(r.x, r.y, r.z, r.w).invert();
      const n = body.numColliders();
      for (let i = 0; i < n; i++) {
        const c = body.collider(i);
        if (!c || c.isSensor?.()) continue;
        vol += colliderPoints(c, t, _qi, pts);
      }
    }
    if (!pts.length || vol <= 1e-5) return null;
    const mass = Math.max(0.1, body.mass());
    // the props' colliders are their solid outline: hollow things (crates, bins, barrels, coolers) displace that whole
    // volume; a given density overrides (ragdolls ~985: they barely float, faces down)
    let rho = opts?.density ?? mass / vol;
    rho = Math.max(60, rho);
    const volScale = mass / rho / vol;
    for (const p of pts) p.vol *= volScale;
    return {
      body,
      handle: body.handle,
      pts,
      mass,
      vol: vol * volScale,
      drag: opts?.drag ?? 1.0,
      angDrag: opts?.angDrag ?? 1.0,
      wetFrac: 0,
      wasWet: false,
      rippleT: 0,
      bubbleT: 0,
      quietT: 0,
    };
  }

  function add(body, opts) {
    if (!body || byHandle.has(body.handle))
      return byHandle.get(body?.handle) || null;
    if (tracked.length >= MAX_TRACKED) return null;
    const rec = buildProfile(body, opts);
    if (!rec) return null;
    tracked.push(rec);
    byHandle.set(body.handle, rec);
    stats.tracked = tracked.length;
    return rec;
  }

  function remove(rec, i) {
    byHandle.delete(rec.handle);
    tracked[i] = tracked[tracked.length - 1];
    tracked.pop();
    stats.tracked = tracked.length;
  }

  // finds awake dynamic bodies that are low over water (cheap: Rapier walks only the active islands)
  function visitActive(body) {
    if (
      !body.isDynamic() ||
      byHandle.has(body.handle) ||
      excluded.has(body.handle)
    )
      return;
    if (body.userData?.noBuoyancy) return;
    const t = body.translation();
    if (t.y > water.sea + 4 || !water.isWater(t.x, t.z)) return;
    add(body, body.userData?.buoyancy);
  }
  function scan(dt) {
    ownWaterRefreshT -= dt || 0.25;
    if (ownWaterRefreshT <= 0) {
      ownWaterRefreshT = 2;
      refreshExclusions();
    }
    if (world?.forEachActiveRigidBody)
      world.forEachActiveRigidBody(visitActive);
  }

  // one physics step for one body; returns false when it should be dropped
  function stepBody(rec, dt) {
    const b = rec.body;
    if (!b || !world.bodies.contains?.(rec.handle) || !b.isDynamic())
      return false;
    const t = b.translation();
    if (t.y > water.sea + 8 || !water.isWater(t.x, t.z)) {
      rec.quietT += dt;
      rec.wasWet = false;
      return rec.quietT < 3;
    }
    rec.quietT = 0;
    const r = b.rotation();
    _q.set(r.x, r.y, r.z, r.w);
    const lv = b.linvel();
    const av = b.angvel();
    const pts = rec.pts;
    const share = rec.mass / pts.length;
    let wetVol = 0;
    let sinkSpeed = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      _r.set(p.x, p.y, p.z).applyQuaternion(_q);
      const px = t.x + _r.x;
      const py = t.y + _r.y;
      const pz = t.z + _r.z;
      const surf = water.surfaceAt(px, pz);
      const frac = Math.min(1, Math.max(0, (surf - py + p.h) / (2 * p.h)));
      if (frac <= 0) continue;
      wetVol += p.vol * frac;
      // velocity of the point (linear + angular x arm)
      const vx = lv.x + (av.y * _r.z - av.z * _r.y);
      const vy = lv.y + (av.z * _r.x - av.x * _r.z);
      const vz = lv.z + (av.x * _r.y - av.y * _r.x);
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
      // water drag: linear (laminar, keeps the bob calm) + quadratic (form drag), never more than stops the point
      const k = Math.min(
        share / dt,
        share * frac * rec.drag * (1.6 + 0.9 * sp),
      );
      _imp.x = -vx * k * dt;
      _imp.y = (RHO_WATER * G * p.vol * frac - vy * k * 1.3) * dt;
      _imp.z = -vz * k * dt;
      _pt.x = px;
      _pt.y = py;
      _pt.z = pz;
      b.applyImpulseAtPoint(_imp, _pt, true);
      sinkSpeed = Math.min(sinkSpeed, vy);
    }
    rec.wetFrac = wetVol / rec.vol;
    if (rec.wetFrac > 0.02) {
      // rotational water drag (a tumbling crate settles flat instead of spinning on the surface)
      const ad = Math.exp(-dt * 1.8 * rec.angDrag * rec.wetFrac);
      _av.x = av.x * ad;
      _av.y = av.y * ad;
      _av.z = av.z * ad;
      b.setAngvel(_av, true);
    }
    surfaceEffects(rec, t, lv, dt);
    return true;
  }

  // entry splash scaled by impact energy, rings while it bobs or drifts, bubbles while a heavy thing sinks
  function surfaceEffects(rec, t, lv, dt) {
    const wet = rec.wetFrac > 0.02;
    if (wet && !rec.wasWet && lv.y < -1.2) {
      const e = 0.5 * rec.mass * (lv.x * lv.x + lv.y * lv.y + lv.z * lv.z);
      water.splash(t.x, water.sea, t.z, e, Math.cbrt(rec.vol) * 0.8);
      stats.splashes++;
    }
    rec.wasWet = wet;
    if (!wet) return;
    const sp = Math.hypot(lv.x, lv.z) + Math.abs(lv.y) * 0.6;
    const size = Math.cbrt(rec.vol);
    rec.rippleT -= dt;
    if (rec.wetFrac < 0.98 && rec.rippleT <= 0) {
      // floating: the hull at the waterline keeps nudging the surface (a moving prop leaves a small wake)
      rec.rippleT = 0.1;
      water.disturb(
        t.x - lv.x * 0.1,
        t.z - lv.z * 0.1,
        t.x,
        t.z,
        size * 0.6,
        -(0.12 + sp * 0.5),
      );
    }
    if (rec.wetFrac >= 0.98 && lv.y < -0.15) {
      stats.sinking++;
      rec.bubbleT -= dt;
      if (rec.bubbleT <= 0) {
        rec.bubbleT = 0.2 + Math.random() * 0.35;
        water.bubbles(t.x, t.z, size * 0.5);
      }
    }
  }

  function fixed(dt) {
    let wet = 0;
    stats.sinking = 0;
    for (let i = tracked.length - 1; i >= 0; i--) {
      const rec = tracked[i];
      let keep = false;
      try {
        keep = stepBody(rec, dt);
      } catch (e) {
        keep = false;
      }
      if (!keep) remove(rec, i);
      else if (rec.wetFrac > 0.02) wet++;
    }
    stats.wet = wet;
  }

  return {
    add,
    exclude(body) {
      if (body?.handle !== undefined) excluded.add(body.handle);
      const rec = body && byHandle.get(body.handle);
      if (rec) remove(rec, tracked.indexOf(rec));
    },
    fixed,
    scan,
    stats,
    tracked,
  };
}

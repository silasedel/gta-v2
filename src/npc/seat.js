// Seated people in vehicles (r2-people, item 2): ONE solver for the AI drivers, passengers and the player.
// The car side (r2-cars, src/vehicles/vehicles.js) measures a seat anchor per model in SHELL space (ground y = 0, +Z forward,
// +X = the car's left): hip = H-point, heel = floor point under the heels, yaw, roofY (headliner), doorX (inner door |x|),
// wheel { c, r, tilt } for the driver. seatCharacter() puts a character (the user's people from src/npc/arch/character.js,
// or the player from src/player/characterModel.js) into that seat and keeps it there on every update:
//   - root moved so the hip joints sit exactly on the H-point, torso reclined against the backrest
//   - head kept under the roof (more recline, a little cushion sink, chin down)
//   - legs: two-bone IK to the footwell (driver's right foot on the pedal, toes up), knees up and apart
//   - driver: hands on the rim at ten-to-two (following the steering), fingers wrapped around it
//   - passenger: hands resting on the thighs, fingers relaxed
//   - elbows kept inside the door
// Works on any rig with the game's Mixamo-named joints: everything is solved in world space and the finger curl axes come
// from the bind pose (skeleton.boneInverses), so no per-rig axis tables.
import * as THREE from 'three';
import { createProbeStore } from './probeStore.js';

const V = () => new THREE.Vector3();
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _e = V(),
  _f = V(),
  _g = V(),
  _t = V(),
  _p = V();
const _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _q3 = new THREE.Quaternion();
const _m = new THREE.Matrix4(),
  _m2 = new THREE.Matrix4();
const D2R = Math.PI / 180;
const FING = ['Index', 'Middle', 'Ring', 'Pinky'];
const wp = (b, out) => b.getWorldPosition(out);

function bone(ch, n) {
  return ch.getBone?.(n) || null;
}
/** rotate a bone (world-space delta) so its world direction `from` turns into `to` */
function swing(b, from, to, k = 1) {
  if (from.lengthSq() < 1e-10 || to.lengthSq() < 1e-10) return;
  _q.setFromUnitVectors(_e.copy(from).normalize(), _f.copy(to).normalize());
  if (k < 1) _q.slerp(_q3.identity(), 1 - k);
  rotWorld(b, _q);
}
/** apply a world-space rotation delta q to bone b (keeps its world position) */
function rotWorld(b, q) {
  b.getWorldQuaternion(_q2);
  _q2.premultiply(q);
  b.parent.getWorldQuaternion(_q3).invert();
  b.quaternion.copy(_q3.multiply(_q2));
  b.updateMatrixWorld(true);
}
/** set bone b's world rotation to target (quaternion) */
function setWorldQ(b, target) {
  b.parent.getWorldQuaternion(_q3).invert();
  b.quaternion.copy(_q3.multiply(target));
  b.updateMatrixWorld(true);
}

/** two-bone IK: upper (a) -> lower (b) -> end (c); end to `target`, bend toward `pole` (world points) */
function twoBone(a, b, c, target, pole, w = 1) {
  const pa = wp(a, V()),
    pb = wp(b, V()),
    pc = wp(c, V());
  if (w < 1) target = V().copy(pc).lerp(target, w);
  const l1 = pa.distanceTo(pb),
    l2 = pb.distanceTo(pc);
  const t = _t.copy(target).sub(pa);
  let d = t.length();
  d = THREE.MathUtils.clamp(d, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9995);
  t.setLength(d);
  const dir = _d.copy(t).normalize();
  const pv = _p.copy(pole).sub(pa);
  pv.addScaledVector(dir, -pv.dot(dir));
  if (pv.lengthSq() < 1e-8) {
    pv.copy(pb).sub(pa);
    pv.addScaledVector(dir, -pv.dot(dir));
  }
  pv.normalize();
  const cosA = THREE.MathUtils.clamp(
      (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d),
      -1,
      1,
    ),
    sinA = Math.sqrt(1 - cosA * cosA);
  const elbow = _g
    .copy(pa)
    .addScaledVector(dir, l1 * cosA)
    .addScaledVector(pv, l1 * sinA);
  swing(a, _a.copy(pb).sub(pa), _b.copy(elbow).sub(pa));
  wp(b, pb);
  wp(c, pc);
  swing(b, _a.copy(pc).sub(pb), _b.copy(pa).add(t).sub(pb));
  return elbow;
}

// ---------------------------------------------------------------- hand frames from the bind pose
// Rest (bind) world rotations of the finger joints, so curling works on any rig: palm normal = model -Y in the T-pose.
function handRig(ch) {
  if (ch._seatHands !== undefined) return ch._seatHands;
  let sk = null;
  ch.root.traverse((o) => {
    if (!sk && o.isSkinnedMesh && o.visible !== undefined) sk = o.skeleton;
  });
  const out = {};
  if (sk) {
    const idx = new Map(sk.bones.map((b, i) => [b, i]));
    const restW = (b) => {
      const i = idx.get(b);
      return i === undefined
        ? null
        : new THREE.Matrix4().copy(sk.boneInverses[i]).invert();
    };
    for (const S of ['Left', 'Right']) {
      const H = bone(ch, S + 'Hand');
      if (!H) continue;
      const rec = { H, f: {} };
      const hw = restW(H);
      if (!hw) continue;
      const hp = V().setFromMatrixPosition(hw);
      const m1 = bone(ch, S + 'HandMiddle1'),
        i1 = bone(ch, S + 'HandIndex1'),
        k1 = bone(ch, S + 'HandPinky1');
      if (!m1 || !i1 || !k1) continue;
      const fr = V().setFromMatrixPosition(restW(m1)).sub(hp).normalize(),
        ar = V()
          .setFromMatrixPosition(restW(k1))
          .sub(V().setFromMatrixPosition(restW(i1)))
          .normalize();
      // which way the palm faces relative to f x a (rest palm faces -Y)
      rec.palmSign =
        Math.sign(
          V()
            .crossVectors(fr, ar)
            .dot(V(0, -1, 0)),
        ) || 1;
      for (const f of [...FING, 'Thumb'])
        for (let j = 1; j <= 3; j++) {
          const b = bone(ch, S + 'Hand' + f + j);
          if (!b) continue;
          const w = restW(b),
            pw = b.parent && idx.has(b.parent) ? restW(b.parent) : null;
          // rest local rotation (relative to the parent's rest frame)
          const lq = new THREE.Quaternion();
          if (w && pw) {
            _m.copy(pw).invert().multiply(w);
            _m.decompose(_a, lq, _b);
          }
          rec.f[f + j] = { b, lq };
        }
      out[S] = rec;
    }
  }
  ch._seatHands = Object.keys(out).length ? out : null;
  return ch._seatHands;
}
/** current hand basis: f = wrist -> middle knuckle, a = index -> pinky knuckle (orthonormalized) */
function handBasis(ch, S, f, a) {
  const H = bone(ch, S + 'Hand'),
    m1 = bone(ch, S + 'HandMiddle1'),
    i1 = bone(ch, S + 'HandIndex1'),
    k1 = bone(ch, S + 'HandPinky1');
  if (!H || !m1 || !i1 || !k1) return false;
  f.copy(wp(m1, _a)).sub(wp(H, _b)).normalize();
  a.copy(wp(k1, _a)).sub(wp(i1, _b));
  a.addScaledVector(f, -a.dot(f)).normalize();
  return true;
}
const basisQ = (f, a, out) => {
  _c.crossVectors(f, a);
  _m2.makeBasis(f, a, _c);
  return out.setFromRotationMatrix(_m2);
};
/** turn the hand so its basis becomes (fDes, aDes) */
function orientHand(ch, S, fDes, aDes, k = 1) {
  const H = bone(ch, S + 'Hand');
  const f = V(),
    a = V();
  if (!H || !handBasis(ch, S, f, a)) return;
  const ad = V().copy(aDes).addScaledVector(fDes, -aDes.dot(fDes)).normalize();
  const qc = basisQ(f, a, new THREE.Quaternion()),
    qd = basisQ(V().copy(fDes).normalize(), ad, new THREE.Quaternion());
  const dq = qd.multiply(qc.invert());
  if (k < 1) dq.slerp(new THREE.Quaternion(), 1 - k);
  rotWorld(H, dq);
}
/** curl the fingers: reset to the rest pose, then flex each joint toward the palm. c = [mcp, pip, dip] degrees,
 *  thumb = [cmc, mcp, ip] degrees, spread (deg, + = fan out) */
function curlHand(ch, S, c, thumb, spread = 0) {
  const R = handRig(ch)?.[S];
  if (!R) return;
  const H = R.H;
  const f = V(),
    a = V();
  if (!handBasis(ch, S, f, a)) return;
  const palm = V().crossVectors(f, a).multiplyScalar(R.palmSign).normalize();
  for (const k in R.f) R.f[k].b.quaternion.copy(R.f[k].lq);
  H.updateMatrixWorld(true);
  const ax = V(),
    dir = V(),
    q = new THREE.Quaternion();
  FING.forEach((fn, i) => {
    for (let j = 1; j <= 3; j++) {
      const e = R.f[fn + j];
      if (!e) continue;
      const child = R.f[fn + (j + 1)]?.b;
      if (child) dir.copy(wp(child, _a)).sub(wp(e.b, _b));
      else dir.copy(wp(e.b, _a)).sub(wp(R.f[fn + (j - 1)]?.b || H, _b));
      ax.crossVectors(dir, palm);
      if (ax.lengthSq() < 1e-10) continue;
      ax.normalize();
      // pinky and ring curl a touch more than the index (a real relaxed / gripping hand), all four stay together
      const ang = c[j - 1] * (1 + i * 0.05) * D2R;
      q.setFromAxisAngle(ax, ang);
      rotWorld(e.b, q);
      if (j === 1 && spread) {
        q.setFromAxisAngle(
          palm,
          (i - 1.5) * spread * D2R * (S === 'Left' ? 1 : -1),
        );
        rotWorld(e.b, q);
      }
    }
  });
  if (thumb)
    for (let j = 1; j <= 3; j++) {
      const e = R.f['Thumb' + j];
      if (!e) continue;
      const child = R.f['Thumb' + (j + 1)]?.b;
      if (child) dir.copy(wp(child, _a)).sub(wp(e.b, _b));
      else dir.copy(wp(e.b, _a)).sub(wp(R.f['Thumb' + (j - 1)]?.b || H, _b));
      ax.crossVectors(dir, palm);
      if (ax.lengthSq() < 1e-10) continue;
      ax.normalize();
      q.setFromAxisAngle(ax, thumb[j - 1] * D2R);
      rotWorld(e.b, q);
      // the thumb also swings in toward the index (opposition)
      if (j === 1) {
        q.setFromAxisAngle(
          palm,
          (S === 'Left' ? -1 : 1) * thumb[0] * 0.5 * D2R,
        );
        rotWorld(e.b, q);
      }
    }
}

// ---------------------------------------------------------------- seat probe (never trust a stale anchor)
// Rays against the vehicle's own meshes, once per model + seat, in the seat's frame (the anchor's yaw turns it):
//   cushionY  down from above the hip onto the cushion (the H-point sits ~10 cm above the compressed cushion)
//   roof      headliner profile [dz, y]: straight up at several points from ahead of the hip to behind the head
//             (the crown moves back as the torso reclines; coupes slope down behind the head)
//   back      backrest / headrest front [dy above the cushion, d]: d = distance along the seat's forward axis from
//             the hip to the first surface behind it (negative = behind the hip)
// These are the seat's "hitboxes" for the solver: the head stays under `roof` and in front of `back`.
// v2 (Nov 20, seat fit): roof profile and backrest added; the versioned key drops every v1 measurement (a cache made
// before a model or anchor change must never decide where people sit). ?probestore=0 = in-memory only.
export const PROBE_VERSION = 'carSeat.v2';
const PROBES = createProbeStore(PROBE_VERSION);
const ROOF_DZ = [-0.4, -0.3, -0.2, -0.1, 0, 0.1];
const BACK_DY = [0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9];
const _rc = new THREE.Raycaster();
function isPersonPart(o) {
  for (let p = o; p; p = p.parent) {
    if (p.name && /^(npc-|character-)/.test(p.name)) return true;
  }
  return false;
}
function isGlass(o) {
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  return !!(
    m &&
    (m.transparent ||
      m.transmission > 0 ||
      /glass|window/i.test((m.name || '') + (o.name || '')))
  );
}
function probeKeyOf(anchor, key) {
  const h0 = anchor.hip;
  // the anchor's numbers are always part of the key (the remembered probes outlive a change to a model's seats)
  return (
    (key ? key + '|' : '') +
    'a' +
    h0.x.toFixed(3) +
    ',' +
    h0.y.toFixed(3) +
    ',' +
    h0.z.toFixed(3) +
    ',' +
    (anchor.roofY ?? 0).toFixed?.(3) +
    ',' +
    (anchor.yaw || 0).toFixed(3) +
    ':' +
    (anchor.id || anchor.i)
  );
}
function probeMeshes(shell) {
  const meshes = [];
  shell.traverse((o) => {
    if (
      !o.isMesh ||
      o.visible === false ||
      o.isSkinnedMesh ||
      o.isInstancedMesh
    )
      return;
    if (!isPersonPart(o)) meshes.push(o);
  });
  return meshes;
}
/** run fn with every material of `meshes` double sided (a roof seen from below is a back face) */
function doubleSided(meshes, fn) {
  const sides = [];
  for (const o of meshes) {
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m && m.side !== THREE.DoubleSide) {
        sides.push([m, m.side]);
        m.side = THREE.DoubleSide;
      }
    }
  }
  try {
    return fn();
  } finally {
    for (const [m, sd] of sides) m.side = sd;
  }
}
export function probeSeat(shell, anchor, key = null) {
  const k = probeKeyOf(anchor, key);
  if (PROBES.has(k)) return PROBES.get(k);
  const out = { cushionY: null, roofY: null, roof: [], back: [] };
  try {
    shell.updateWorldMatrix(true, true);
    const meshes = probeMeshes(shell);
    doubleSided(meshes, () => measureSeat(shell, anchor, meshes, out));
  } catch (e) {
    /* keep the anchor */
  }
  // only a real measurement is remembered across sessions (a failed probe is tried again next time)
  PROBES.set(k, out, out.cushionY !== null || out.roofY !== null);
  return out;
}
function measureSeat(shell, anchor, meshes, out) {
  const h = anchor.hip;
  // seat frame in shell space: forward (+z turned by the yaw) and left
  const yaw = anchor.yaw || 0;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const lx = fz;
  const lz = -fx;
  // a point of the seat frame (s = left, y = shell height, f = forward of the hip) in world space
  const W = (s, y, f) =>
    shell.localToWorld(
      new THREE.Vector3(h.x + s * lx + f * fx, y, h.z + s * lz + f * fz),
    );
  const o0 = shell.localToWorld(new THREE.Vector3());
  const dirW = (x, y, z) =>
    shell
      .localToWorld(new THREE.Vector3(x, y, z))
      .sub(o0)
      .normalize();
  const dn = dirW(0, -1, 0);
  const upW = dirW(0, 1, 0);
  const backW = dirW(-fx, 0, -fz);
  const localY = (p) => shell.worldToLocal(p.clone()).y;
  // cushion: under the thighs (a little ahead of the hip joint), the highest plausible hit of three rays
  let best = null;
  for (const [ds, df] of [
    [0, 0.08],
    [0.06, 0.14],
    [-0.06, 0.14],
  ]) {
    _rc.set(W(ds, h.y + 0.32, df), dn);
    _rc.far = 0.95;
    for (const i of _rc.intersectObjects(meshes, false)) {
      if (isGlass(i.object)) continue;
      const y = localY(i.point);
      if (y > h.y + 0.05) continue; // dash, wheel, visor or roof above the anchor: keep looking down
      if (y > h.y - 0.25 && (best === null || y > best)) best = y; // a cushion is never far from the H-point
      break;
    }
  }
  out.cushionY = best;
  const cush = best ?? h.y - 0.1;
  // headliner profile: up from chest height; glass roofs count as roof (lowest of three rays across the head)
  for (const dz of ROOF_DZ) {
    let roof = null;
    for (const ds of [-0.07, 0, 0.07]) {
      _rc.set(W(ds, cush + 0.35, dz), upW);
      _rc.far = 1.4;
      const hit = _rc.intersectObjects(meshes, false)[0];
      if (!hit) continue;
      const y = localY(hit.point);
      if (roof === null || y < roof) roof = y;
    }
    if (roof !== null) out.roof.push([dz, +roof.toFixed(3)]);
  }
  // the old single value: the headliner over the head (a little behind the hip)
  const near = out.roof.filter(([dz]) => dz >= -0.2 && dz <= 0);
  out.roofY = near.length ? Math.min(...near.map((r) => r[1])) : null;
  // backrest / headrest front: from in front of the torso, back along the seat axis (glass = a rear window: skip)
  for (const dy of BACK_DY) {
    let d = null;
    for (const ds of [-0.05, 0.05]) {
      _rc.set(W(ds, cush + dy, 0.35), backW);
      _rc.far = 1.05;
      for (const i of _rc.intersectObjects(meshes, false)) {
        if (isGlass(i.object)) continue;
        const f = 0.35 - i.distance;
        if (d === null || f > d) d = f;
        break;
      }
    }
    // a hit in front of the hip at torso height is a steering wheel or a partition, not the seat back
    if (d !== null && d < 0.12) out.back.push([dy, +d.toFixed(3)]);
  }
}
/** linear lookup in a sorted [x, y] profile (clamped at the ends); null when empty */
function profileAt(prof, x) {
  if (!prof?.length) return null;
  if (x <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) {
    if (x <= prof[i][0]) {
      const [x0, y0] = prof[i - 1];
      const [x1, y1] = prof[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
    }
  }
  return prof[prof.length - 1][1];
}

// ---------------------------------------------------------------- head room and headrest (seat fit, Nov 20)
// User: "in some cars your head still goes through the roof or the back". Every solve checks the head against the
// probed seat (probeSeat: roof profile above, backrest / headrest profile behind) and makes ONE small correction, so
// the fit converges over the settle solves and the first frames:
//   back of the head or the shoulder blades in the seat back -> sit further forward on the cushion (up to 10 cm),
//     then take back any head-room recline, then sit more upright than the anchor's recline
//   crown above the headliner (4 cm margin) -> (a short driver's reach lean back off) -> sink 8 cm into the cushion ->
//     recline up to 10 deg more (only while the seat back allows it) -> chin down -> sink to 13 cm ->
//     draw the person up to 8 % smaller (the posture scaled to the cabin) -> more recline as a last resort
/** distance forward of the anchor's hip along the seat axis, for a point in shell space */
function seatF(A, l) {
  const y = A.yaw || 0;
  return (l.x - A.hip.x) * Math.sin(y) + (l.z - A.hip.z) * Math.cos(y);
}
function fitBack(ch, S, A, inv, up, fwd, scale, hd) {
  const pr = S.probe;
  if (!pr?.back?.length || A.standing || S.bfit >= 80) return;
  const cush = Number.isFinite(pr.cushionY) ? pr.cushionY : A.hip.y - 0.1;
  const lo = pr.back[0][0] - 0.06;
  const hi = pr.back[pr.back.length - 1][0] + 0.06;
  let pen = -1;
  const test = (pW) => {
    const l = V().copy(pW).applyMatrix4(inv);
    const dy = l.y - cush;
    if (dy < lo || dy > hi) return;
    pen = Math.max(pen, profileAt(pr.back, dy) - seatF(A, l));
  };
  // back of the skull ~10 cm behind the head joint; shoulder blades ~11 cm behind Spine2
  test(
    V()
      .copy(hd)
      .addScaledVector(up, 0.06 * scale)
      .addScaledVector(fwd, -0.1 * scale),
  );
  const Sp2 = bone(ch, 'Spine2') || bone(ch, 'Spine1');
  if (Sp2) test(wp(Sp2, V()).addScaledVector(fwd, -0.11 * scale));
  S.backPen = pen;
  if (pen <= 0.015) return;
  S.bfit++;
  const step = Math.max(1, pen * 70);
  if ((S.backSlide || 0) < 0.1) {
    S.backSlide = Math.min(
      0.1,
      (S.backSlide || 0) + Math.max(0.006, pen * 0.8),
    );
  } else if ((S.extraRecline || 0) > 0) {
    S.backFull = true;
    S.extraRecline = Math.max(0, S.extraRecline - step);
  } else {
    S.backFull = true;
    S.reclineCut = Math.min(14, (S.reclineCut || 0) + step);
  }
}
function fitRoof(ch, S, A, inv, scale, hd, nk) {
  if (S.open || S.fit >= 80) return;
  const crown = V()
    .copy(hd)
    .addScaledVector(V().copy(hd).sub(nk).normalize(), 0.2 * scale); // same crown as tools/v2/cars/headroom.mjs
  const cl = crown.applyMatrix4(inv);
  let roof = profileAt(S.probe?.roof, seatF(A, cl));
  if (!Number.isFinite(roof))
    roof = Number.isFinite(S.roofY) ? S.roofY : A.roofY;
  if (!Number.isFinite(roof)) return;
  const over = cl.y - (roof - 0.04);
  S.roofOver = over;
  if (over <= 0.004) return;
  S.fit++;
  const sink = S.sink || 0;
  const extra = S.extraRecline || 0;
  const maxExtra = S.maxExtra ?? 10;
  const shrink = S.shrink || 1;
  if ((S.reachLean || 0) > 0) {
    S.reachLean = Math.max(0, S.reachLean - Math.max(1, over * 60));
    S.headFirst = true;
  } else if (sink < 0.08) {
    S.sink = Math.min(0.08, sink + Math.max(0.006, over)); // upright first: sink into the cushion
  } else if (!S.backFull && extra < Math.min(10, maxExtra)) {
    S.extraRecline = Math.min(10, maxExtra, extra + Math.max(1, over * 60));
  } else if ((S.chin || 0) < 12) {
    S.chin = Math.min(12, (S.chin || 0) + Math.max(1, over * 80));
  } else if (sink < 0.13) {
    S.sink = Math.min(0.13, sink + Math.max(0.006, over));
  } else if (shrink > 0.92) {
    S.shrink = Math.max(0.92, shrink - Math.max(0.005, over * 0.6));
  } else if (!S.backFull) {
    S.extraRecline = Math.min(S.maxExtra ?? 20, extra + Math.max(1, over * 60));
  }
}
function fitHead(ch, S, A, inv, up, fwd, scale) {
  const hd = wp(bone(ch, 'Head'), V());
  const nk = wp(bone(ch, 'Neck'), V());
  fitBack(ch, S, A, inv, up, fwd, scale, hd);
  fitRoof(ch, S, A, inv, scale, hd, nk);
}

/** a grip (helm, stick, handlebar) out of reach: step / slide closer (14 cm seated, 25 standing), then lean toward it (up to 18 deg seated, 28 standing);
 *  converges over the settle solves. The head-room fit still wins (fitRoof takes the lean back in a low cockpit). */
function reachGrip(S, Ar, Fa, Hn, sh, wrist) {
  const armLen =
    wp(Ar, _a).distanceTo(wp(Fa, _b)) + wp(Fa, _a).distanceTo(wp(Hn, _b));
  const short = sh.distanceTo(wrist) - armLen * 0.95;
  if (short <= 0.004 || (S.gripFit || 0) >= 40 || S.headFirst) return;
  S.gripFit = (S.gripFit || 0) + 1;
  // standing: a short step toward the helm; seated: slide the seat on its track. (Nov 21, lead: a standing driver
  // that stepped a quarter meter and leaned 28 deg read as hunched over the console; the standing anchor sets its own
  // forward lean and knee bend, the arms reach the rest.)
  const maxSlide = S.anchor.standing ? 0.06 : 0.14;
  if ((S.slide || 0) < maxSlide) {
    S.slide = Math.min(maxSlide, (S.slide || 0) + Math.max(0.01, short * 0.5));
  } else {
    // standing at a low helm leans in further than a seated driver can
    const maxLean = S.anchor.standing ? 0 : 18;
    S.reachLean = Math.min(
      maxLean,
      (S.reachLean || 0) + Math.max(0.8, short * 40),
    );
  }
}
const WORLD_UP = new THREE.Vector3(0, 1, 0);
/** turn the seat frame (up, fwd, left; world) part of the way from the vehicle's up to the world's up */
function uprightFrame(up, fwd, left, k) {
  const target = V().copy(up).lerp(WORLD_UP, k).normalize();
  _q.setFromUnitVectors(up, target);
  up.copy(target);
  fwd.applyQuaternion(_q);
  left.applyQuaternion(_q);
}
// ---------------------------------------------------------------- the solver
const WATCH = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftUpLeg',
  'RightUpLeg',
  'LeftLeg',
  'RightLeg',
  'LeftArm',
  'RightArm',
  'LeftForeArm',
  'RightForeArm',
];
function changed(ch, S) {
  // three's mixer only rewrites a bone whose animated value changed, and far people animate on some frames only: solve
  // whenever ANY watched bone differs from what the last solve left (a static arm with a breathing spine must re-solve)
  if (!S.lastQs) return true;
  for (let i = 0; i < WATCH.length; i++) {
    const b = bone(ch, WATCH[i]);
    if (b && !S.lastQs[i].equals(b.quaternion)) return true;
  }
  return false;
}
function remember(ch, S) {
  S.lastQs ||= WATCH.map(() => new THREE.Quaternion());
  WATCH.forEach((n, i) => {
    const b = bone(ch, n);
    if (b) S.lastQs[i].copy(b.quaternion);
  });
}
function solve(ch, S, dt) {
  const A = S.anchor,
    root = ch.root,
    shell = root.parent;
  if (!shell) return;
  if (!changed(ch, S)) {
    if (S.manual && S.lastRoot) {
      root.position.copy(S.lastRoot);
      root.rotation.set(0, S.yawNow ?? A.yaw ?? 0, 0);
    }
    return;
  }
  S.t = (S.t || 0) + (dt || 0);
  if (S.manual) {
    S.yawNow =
      (A.yaw || 0) + (S.life ? Math.sin(S.t * 0.11 + S.life.p1) * 0.04 : 0);
    root.rotation.set(0, S.yawNow, 0);
  }
  shell.updateWorldMatrix(true, false);
  root.updateMatrixWorld(true);
  const sm = shell.matrixWorld;
  const up = V().setFromMatrixColumn(sm, 1).normalize(),
    fwd = V().setFromMatrixColumn(sm, 2).normalize(),
    left = V().setFromMatrixColumn(sm, 0).normalize();
  // the seat frame turns with the anchor's yaw
  if (A.yaw) {
    _q.setFromAxisAngle(up, A.yaw);
    fwd.applyQuaternion(_q);
    left.applyQuaternion(_q);
  }
  // boats (user, Nov 20: "in boats you sit crooked"): a person on a pitching, rolling hull keeps the torso and head
  // near vertical in the world, not glued to the deck's tilt. The upper-body frame leans this far (0..1) from the
  // hull's up toward the world's up; hips and feet stay on the seat / deck.
  if (S.worldUpright > 0) uprightFrame(up, fwd, left, S.worldUpright);
  const toW = (v, out = V()) => out.copy(v).applyMatrix4(sm);
  const Hips = bone(ch, 'Hips'),
    LU = bone(ch, 'LeftUpLeg'),
    RU = bone(ch, 'RightUpLeg'),
    Sp = bone(ch, 'Spine'),
    Neck = bone(ch, 'Neck'),
    Head = bone(ch, 'Head');
  if (!Hips || !LU || !RU) return;
  // last rung of the head-room ladder: a person a little too tall for this cabin is drawn a few percent smaller
  // (never below 92 %) rather than with the head through the roof
  const shrink = S.shrink || 1;
  if (root.scale.x !== shrink) {
    root.scale.setScalar(shrink);
    root.updateMatrixWorld(true);
  }
  const scale = (S.scale || 1) * shrink;
  const w = THREE.MathUtils.clamp(S.w ?? 1, 0, 1); // blend-in weight (entering the car)
  // ---- 1. torso recline against the backrest (absolute: measured, then corrected)
  // subtle life (furniture sitters): slow breathing-scale recline drift and weight shifts, desynchronized per person
  const lifeR = S.life
    ? Math.sin(S.t * 0.35 + S.life.p0) * 1.4 +
      Math.sin(S.t * 0.07 + S.life.p1) * 2.2
    : 0;
  const recline =
    (S.fixRecline ?? A.recline ?? S.recline ?? 16) +
    lifeR +
    (S.extraRecline || 0) -
    (S.reachLean || 0) -
    (S.reclineCut || 0);
  if (Sp && Neck) {
    const hipMid = V().addVectors(wp(LU, _a), wp(RU, _b)).multiplyScalar(0.5);
    const tor = V().copy(wp(Neck, _a)).sub(hipMid);
    const want = V()
      .copy(up)
      .multiplyScalar(Math.cos(recline * D2R))
      .addScaledVector(fwd, -Math.sin(recline * D2R));
    // only the pitch (keep the side lean / twist of the clip)
    const curP = Math.atan2(-tor.dot(fwd), tor.dot(up)),
      wantP = recline * D2R;
    _q.setFromAxisAngle(left, -(wantP - curP) * w);
    rotWorld(Sp, _q);
    void want;
    // on a boat the side lean goes too: the torso stays upright against the hull's roll
    if (S.worldUpright > 0) {
      const t2 = V().copy(wp(Neck, _a)).sub(hipMid);
      const curR = Math.atan2(t2.dot(left), t2.dot(up));
      _q.setFromAxisAngle(fwd, curR * w);
      rotWorld(Sp, _q);
    }
  }
  // ---- 2. hips on the H-point
  const mid = V().addVectors(wp(LU, _a), wp(RU, _b)).multiplyScalar(0.5);
  const hipW = toW(S.hip || A.hip); // probed: the cushion under a stale / high anchor
  if (A.standing) {
    const lu = bone(ch, 'LeftUpLeg'),
      ll = bone(ch, 'LeftLeg'),
      lf = bone(ch, 'LeftFoot');
    if (lu && ll && lf) {
      const legLen =
        wp(lu, _a).distanceTo(wp(ll, _b)) + wp(ll, _a).distanceTo(wp(lf, _b));
      // crouch: knees bent at a low standing helm (src/player/seat.js boatAnchor)
      const hy =
        A.heel.y + legLen * 0.985 + 0.075 * scale - (A.crouch || 0) * scale;
      hipW.copy(toW(_c.set((S.hip || A.hip).x, hy, (S.hip || A.hip).z)));
    }
  }
  // a short driver slides the seat forward on its track before leaning in
  if (S.slide) hipW.addScaledVector(fwd, S.slide);
  // head or shoulders against the headrest / backrest (seat probe): sit further forward on the cushion
  if (S.backSlide) hipW.addScaledVector(fwd, S.backSlide);
  const sink = S.sink || 0;
  hipW.addScaledVector(up, -sink);
  const delta = V().copy(hipW).sub(mid);
  // delta is in world space: express it in the root's parent (shell) space
  const inv = (S._inv ||= new THREE.Matrix4()).copy(sm).invert();
  const p0 = V().copy(root.position);
  const pw = V().copy(p0).applyMatrix4(sm).add(delta).applyMatrix4(inv);
  root.position.copy(pw);
  root.updateMatrixWorld(true);
  // eyes on the road: the head stays near upright whatever the recline (absolute), plus the head-room chin tuck
  if (Neck && Head) {
    const hv = V().copy(wp(Head, _a)).sub(wp(Neck, _b));
    const hp = Math.atan2(-hv.dot(fwd), hv.dot(up)) / D2R; // + = tipped back
    const want = (S.role === 'driver' ? -3 : 2) - (S.chin || 0);
    _q.setFromAxisAngle(left, (hp - want) * D2R * w);
    rotWorld(Neck, _q);
  }
  // ---- 3. head under the roof and in front of the headrest (the seat probe's roof and backrest profiles)
  if (Head && Neck) fitHead(ch, S, A, inv, up, fwd, scale);
  // ---- 4. legs to the footwell
  const heelW = toW(A.heel);
  const legs = [
    ['Left', 1],
    ['Right', -1],
  ];
  const driver = S.role === 'driver';
  for (const [s, sg] of legs) {
    const U = bone(ch, s + 'UpLeg'),
      L = bone(ch, s + 'Leg'),
      F = bone(ch, s + 'Foot'),
      T = bone(ch, s + 'ToeBase');
    if (!U || !L || !F) continue;
    const hipJ = wp(U, V());
    const sideOff = V().copy(hipJ).sub(hipW).dot(left);
    // feet a little wider than the hips; the driver's right foot sits on the gas pedal (further right and forward)
    // straddle seats (ATV, UTV-style saddles, handlebars): each foot out on its footboard, no pedal
    const ped = driver && s === 'Right' && !A.straddle;
    const side = A.straddle
      ? sg * A.straddle
      : sideOff * 1.25 + (ped ? -0.05 : sg * 0.02);
    const tgt = V()
      .copy(heelW)
      .addScaledVector(left, side)
      .addScaledVector(fwd, ped ? 0.04 : -0.01)
      .addScaledVector(up, 0.075 * scale);
    // knee pole: up, forward and a little out (knees apart)
    const pole = V()
      .copy(hipJ)
      .addScaledVector(up, 0.6)
      .addScaledVector(fwd, 0.5)
      .addScaledVector(left, sg * (A.straddle ? 0.45 : 0.18));
    // feet stay on the floor but within reach: knees always keep some bend (a car seat never has straight legs)
    const legLen =
      wp(U, _a).distanceTo(wp(L, _b)) + wp(L, _a).distanceTo(wp(F, _b));
    {
      const dv = V().copy(tgt).sub(hipJ);
      const dy = dv.dot(up);
      const hz = V().copy(dv).addScaledVector(up, -dy);
      const reach = legLen * (A.standing ? 0.985 : 0.9);
      if (dv.length() > reach && reach > Math.abs(dy)) {
        const hl = Math.sqrt(reach * reach - dy * dy);
        hz.setLength(hl);
        tgt.copy(hipJ).add(hz).addScaledVector(up, dy);
      }
    }
    twoBone(U, L, F, tgt, pole, w);
    // keep the knee out of the door / center console
    if (Number.isFinite(A.doorX)) {
      const kn = wp(L, V()).applyMatrix4(inv);
      const lim = A.doorX - 0.07;
      if (Math.abs(kn.x) > lim) {
        /* rare: very narrow cars; the IK pole already keeps knees forward */
      }
    }
    // foot: heel down, toes up (pedal foot more)
    if (T) {
      const fd = V().copy(wp(T, _a)).sub(wp(F, _b));
      const pitch = (A.standing ? 0 : ped ? 26 : 12) * D2R;
      const want = V()
        .copy(fwd)
        .multiplyScalar(Math.cos(pitch))
        .addScaledVector(up, Math.sin(pitch))
        .addScaledVector(left, sg * 0.12)
        .normalize();
      swing(F, fd, want, w);
      // the toe base flat with the foot
      const td = V().copy(wp(T, _a)).sub(wp(F, _b));
      void td;
    }
  }
  // ---- 5. arms and hands
  const doorX = Number.isFinite(A.doorX) ? A.doorX : 0.75;
  for (const [s, sg] of legs) {
    const Ar = bone(ch, s + 'Arm'),
      Fa = bone(ch, s + 'ForeArm'),
      Hn = bone(ch, s + 'Hand');
    if (!Ar || !Fa || !Hn) continue;
    const sh = wp(Ar, V());
    const grip = A.grips?.find((q) => q.side === s);
    if (grip) {
      // a stick / lever / helm grip given by the vehicle (boats): wrist just behind the grip, fist around it
      const gw = toW(grip.p);
      const fDes = V()
        .copy(fwd)
        .multiplyScalar(0.7)
        .addScaledVector(up, -0.35)
        .addScaledVector(left, -sg * 0.35)
        .normalize();
      const wrist = V()
        .copy(gw)
        .addScaledVector(fDes, -0.07 * scale);
      const pole = V()
        .copy(sh)
        .addScaledVector(up, -0.7)
        .addScaledVector(left, sg * 0.35)
        .addScaledVector(fwd, -0.15);
      twoBone(Ar, Fa, Hn, wrist, pole, w);
      reachGrip(S, Ar, Fa, Hn, sh, wrist);
      orientHand(
        ch,
        s,
        fDes,
        V()
          .copy(up)
          .multiplyScalar(-1)
          .addScaledVector(left, sg * 0.2)
          .normalize(),
        w,
      );
      curlHand(ch, s, [55 * w, 75 * w, 42 * w], [14 * w, 14 * w, 8 * w], 0);
    } else if (driver && A.wheel && !A.grips) {
      const W = A.wheel;
      const c = toW(W.c);
      const tilt = W.tilt ?? 0.38;
      const r = (W.r ?? 0.19) * 1.0;
      // wheel plane: U = in-plane up (top leans forward), X = car left, N = toward the driver (up and back)
      const U = V()
        .copy(up)
        .multiplyScalar(Math.cos(tilt))
        .addScaledVector(fwd, Math.sin(tilt));
      const N = V()
        .copy(up)
        .multiplyScalar(Math.sin(tilt))
        .addScaledVector(fwd, -Math.cos(tilt));
      // ten-to-two, turning with the wheel (hands follow it about 70 degrees, then hold)
      const steer = THREE.MathUtils.clamp(
        (S.vehicle?.steerCur || 0) * 3.2,
        -1.2,
        1.2,
      );
      S.steer = THREE.MathUtils.lerp(
        S.steer || 0,
        steer,
        1 - Math.exp(-(dt || 0.016) * 10),
      );
      // r7 (user: Nico's hands not on the wheel): a driver who still cannot reach ten-to-two (head-room fit won, or the
      // reach fit ran out) holds the rim lower down, nearer the lap (the wheel's top leans away): up to quarter-to-four
      // Nov 21 seat check: on a hard turn one hand followed the rim up toward the top of the wheel (the top leans away
      // from him), out of reach: palm 11-15 cm off the rim, arm locked straight. A hand now rides at most 20 degrees up
      // from where it holds the wheel at rest (lower is always within reach, up to 40 degrees); past that the rim
      // slides through the grip.
      const base = 62 + 50 * (S.gripDrop?.[s] || 0);
      const own = THREE.MathUtils.clamp(
        base * D2R - sg * S.steer,
        (base - 20) * D2R,
        Math.min(150, base + 40) * D2R,
      );
      const ang = sg * own;
      const R = V()
        .copy(left)
        .multiplyScalar(Math.sin(ang))
        .addScaledVector(U, Math.cos(ang))
        .normalize();
      const Tup = V().crossVectors(N, R).normalize();
      if (Tup.dot(U) < 0 && Math.abs(ang) < 1.4) Tup.negate();
      const g = V().copy(c).addScaledVector(R, r);
      // palm just behind the rim (the rim is ~3.5 cm thick), the wrist back along the fingers
      // a handshake grip: fingers forward around the front of the rim, thumb up on the inside, palm facing the hub
      const fDes = V()
        .copy(N)
        .multiplyScalar(-0.86)
        .addScaledVector(R, -0.4)
        .addScaledVector(Tup, 0.12)
        .normalize();
      const aDes = V().copy(Tup).negate();
      const palmC = V()
        .copy(g)
        .addScaledVector(R, 0.034 * scale)
        .addScaledVector(N, 0.012);
      const wrist = V()
        .copy(palmC)
        .addScaledVector(fDes, -0.072 * scale);
      // elbow: down, out and back; never through the door
      const pole = V()
        .copy(sh)
        .addScaledVector(up, -0.7)
        .addScaledVector(left, sg * (0.35 - 0.07 * (S.elbowIn?.[s] || 0)))
        .addScaledVector(fwd, -0.15);
      twoBone(Ar, Fa, Hn, wrist, pole, w);
      // out of reach: sit up / lean toward the wheel a little (next frames), never through the roof
      {
        const armLen =
          wp(Ar, _a).distanceTo(wp(Fa, _b)) + wp(Fa, _a).distanceTo(wp(Hn, _b));
        const short = sh.distanceTo(wrist) - armLen * 0.94; // elbows keep a bend
        if (short > 0.004 && (S.reachFit >= 24 || S.headFirst)) {
          (S.gripDrop ||= {})[s] = Math.min(1, (S.gripDrop[s] || 0) + 0.06);
        }
        if (short > 0.004 && S.reachFit < 24 && !S.headFirst) {
          // the head under the roof wins over arm reach
          S.reachFit = (S.reachFit || 0) + 1;
          if ((S.slide || 0) < 0.08)
            S.slide = Math.min(
              0.08,
              (S.slide || 0) + Math.max(0.01, short * 0.8),
            );
          else
            S.reachLean = Math.min(
              12,
              (S.reachLean || 0) + Math.max(0.8, short * 50),
            );
        }
      }
      orientHand(ch, s, fDes, aDes, w);
      curlHand(ch, s, [58 * w, 78 * w, 44 * w], [14 * w, 14 * w, 8 * w], 0);
    } else {
      // passenger (or a driver with no wheel): hands rest on the thighs, palms down, fingers relaxed
      const U = bone(ch, s + 'UpLeg'),
        L = bone(ch, s + 'Leg');
      if (!U || !L) continue;
      const hj = wp(U, V()),
        kn = wp(L, V());
      const thigh = V().copy(kn).sub(hj);
      const tgt = V()
        .copy(hj)
        .addScaledVector(thigh, 0.5)
        .addScaledVector(up, 0.085 * scale)
        .addScaledVector(left, -sg * 0.02);
      const fDes = V()
        .copy(thigh)
        .normalize()
        .addScaledVector(left, -sg * 0.25)
        .addScaledVector(up, -0.25)
        .normalize();
      const wrist = V()
        .copy(tgt)
        .addScaledVector(fDes, -0.07 * scale);
      const pole = V()
        .copy(sh)
        .addScaledVector(up, -0.6)
        .addScaledVector(left, sg * (0.3 - 0.07 * (S.elbowIn?.[s] || 0)))
        .addScaledVector(fwd, -0.3);
      twoBone(Ar, Fa, Hn, wrist, pole, w);
      orientHand(ch, s, fDes, V().copy(left).multiplyScalar(sg), w);
      curlHand(ch, s, [16, 24, 12], [8, 14, 10], -2);
    }
    // elbow inside the door panel
    const el = wp(Fa, V()).applyMatrix4(inv);
    const lim = doorX - 0.06;
    // an elbow through the door panel swings its pole inward on the next frames
    if (
      Math.sign(el.x) === Math.sign(A.hip.x || sg) &&
      Math.abs(el.x) > lim &&
      S.elbowFix < 12
    ) {
      S.elbowFix++;
      (S.elbowIn ||= {})[s] = Math.min(6, (S.elbowIn[s] || 0) + 1);
    }
  }
  // look around now and then (head yaw on the neck), low amplitude
  if (S.life && Neck) {
    const look =
      Math.sin(S.t * 0.13 + S.life.p2) * 0.6 +
      Math.sin(S.t * 0.031 + S.life.p0) * 0.4;
    _q.setFromAxisAngle(up, look * 0.32 * w);
    rotWorld(Neck, _q);
  }
  if (S.manual)
    S.lastRoot = (S.lastRoot || new THREE.Vector3()).copy(root.position);
  remember(ch, S);
}

/** put a character into a seat (anchor in the space of the character root's parent, normally the car shell) */
const _wp0 = new THREE.Vector3();
/** the camera the far-skip measures against (set by seatCharacter from opts.game / the vehicle's game) */
export const S_CAM = { cam: null };
// Per-model hand fixes, keyed by vehicle typeKey (cars), 'boat:<type>' or 'air:<type>', then seat id (or '*' for every
// seat). All numbers in the vehicle's frame (shell / boat mesh space):
//   hipDY / dz        move the H-point down / forward (m)
//   recline           the whole torso recline (deg); maxExtra caps the head-room ladder's extra recline on top of it
//   wheel: [dy, dz]   the steering wheel rim center relative to the hip (models whose measured wheel is the dash)
//   heelDY / heelDZ   move the heels (footwell floor) up / down, forward / back
//   straddle          astride a saddle: each foot this far out to the side (footboards / pegs), knees apart
//   open              true: no roof over this seat (head room unchecked)
//   noBack            true: skip the seat-back fit (its probe misreads the cabin), keep the hand-set recline
// Debug: globalThis.__seatFix overrides entries live (a re-seat picks them up).
export const SEAT_FIX = (typeof globalThis !== 'undefined' &&
  globalThis.__seatFix) || {
  coupe4: {
    driver: { hipDY: -0.2, recline: 17 },
    front: { hipDY: -0.2, recline: 17 },
  }, // Nico's crown ~6 cm under the headliner
  // Nov 21 (lead): the seat-back probe takes the low roof header / pillar in front of the head for the headrest, so the
  // fit sat him bolt upright with his head through the roof (super5 crown -14 cm) or in the "headrest" (suv15). A
  // lower hip and a set recline: crown 13 cm (super5) and 7 cm (suv15) under the headliner, back on the seat back.
  super5: {
    driver: { hipDY: -0.09, recline: 28, maxExtra: 4, noBack: true },
    front: { hipDY: -0.09, recline: 28, maxExtra: 4, noBack: true },
  },
  suv15: {
    driver: { hipDY: -0.06, recline: 18, maxExtra: 6, noBack: true },
    front: { hipDY: -0.06, recline: 18, maxExtra: 6, noBack: true },
  },
  // ATV: astride the saddle, feet out on the footboards (the anchor's heel was one point on the centerline: he stood
  // with straight legs), sitting upright over the handlebars
  atv1: {
    driver: {
      straddle: 0.3,
      heelDY: 0.14,
      heelDZ: -0.05,
      recline: 4,
      maxExtra: 0,
    },
  },
};
// the probe cache key of a model: its key plus a fingerprint of the exported model (a re-exported fleet with the same
// seat anchors but new meshes must be measured again)
function probeModelKey(v) {
  if (!v) return null;
  const k = v.typeKey || v.spec?.key || v.spec?.name || null;
  if (!k) return null;
  const sp = v.spec || {};
  return (
    k +
    '@' +
    [sp.wb, sp.r, sp.L, sp.W, sp.H]
      .map((x) => (Number.isFinite(x) ? x.toFixed(3) : ''))
      .join(',')
  );
}
function seatFixFor(vehicle, anchor) {
  const k = vehicle?.typeKey || vehicle?.seatKey || null;
  const e = k ? SEAT_FIX[k] : null;
  return e ? e[anchor.id] || e['*'] || null : null;
}
// a real steering wheel rim sits 0.18 .. 0.66 m ahead of the H-point (vans and trucks close, sedans far) and
// 0.12 .. 0.6 m above it; a "wheel" outside that is the dash or the windshield base of a model without a modeled
// cockpit (seats.py took the first surface ahead of the seat)
const WHEEL_DZ = [0.18, 0.66];
const WHEEL_DY = [0.12, 0.6];
/** the anchor this person actually uses: the model's anchor with the hand fixes and a sane steering wheel (a copy:
 *  the vehicle's cached anchor is shared by every person seated in that model) */
function fitAnchor(anchor, fx) {
  const w = anchor.wheel;
  // handlebars (ATV, UTV: tilt > 1 rad) are not a steering wheel and keep their measured grip
  const wheelBad =
    w &&
    !((w.tilt ?? 0.38) > 1) &&
    (w.c.z - anchor.hip.z < WHEEL_DZ[0] ||
      w.c.z - anchor.hip.z > WHEEL_DZ[1] ||
      w.c.y - anchor.hip.y < WHEEL_DY[0] ||
      w.c.y - anchor.hip.y > WHEEL_DY[1]);
  if (!fx && !wheelBad) return anchor;
  const A = { ...anchor, hip: anchor.hip.clone(), heel: anchor.heel.clone() };
  if (w) A.wheel = { ...w, c: w.c.clone() };
  if (wheelBad && !anchor.yaw) {
    A.wheel.c.set(anchor.hip.x, anchor.hip.y + 0.36, anchor.hip.z + 0.5);
    A.wheelEst = true;
  }
  if (fx) {
    if (fx.wheel && A.wheel) {
      A.wheel.c.set(
        anchor.hip.x,
        anchor.hip.y + fx.wheel[0],
        anchor.hip.z + fx.wheel[1],
      );
    }
    if (fx.heelDY) A.heel.y += fx.heelDY;
    if (fx.heelDZ) A.heel.z += fx.heelDZ;
    if (fx.straddle) A.straddle = fx.straddle;
    if (fx.open) A.open = true;
  }
  return A;
}
if (typeof globalThis !== 'undefined') globalThis.__seatFix = SEAT_FIX;
export function seatCharacter(ch, anchor, opts = {}) {
  if (opts.game?.camera) S_CAM.cam = opts.game.camera;
  else if (!S_CAM.cam && typeof window !== 'undefined' && window.game?.camera)
    S_CAM.cam = window.game.camera;
  if (!ch?.root || !anchor) return false;
  const fx = seatFixFor(opts.vehicle, anchor);
  anchor = fitAnchor(anchor, fx);
  const role =
    opts.role ||
    (anchor.id === 'driver' || anchor.i === 0 ? 'driver' : 'passenger');
  ch.root.rotation.set(0, anchor.yaw || 0, 0);
  ch.root.scale.setScalar(1);
  const vs = opts.vehicle?.spec || null;
  const S = {
    open: !!(
      opts.open ??
      anchor.open ??
      (vs &&
        (vs.convertible || vs.roadster || vs.cls === 'roadster' || vs.bike))
    ),
    anchor,
    role,
    vehicle: opts.vehicle || null,
    fit: 0,
    bfit: 0,
    reachFit: 0,
    reachLean: 0,
    slide: 0,
    elbowFix: 0,
    sink: 0,
    extraRecline: 0,
    chin: 0,
    steer: 0,
    scale: (ch.archetype?.height || ch.personMeta?.height || 1.78) / 1.78,
    isPlayer: !!(ch.isNico || opts.player),
  };
  ch._seat = S;
  // probe the real cushion and headliner of this car (cached per model + seat)
  if (opts.probe !== false && ch.root.parent) {
    const v = opts.vehicle;
    const pr = probeSeat(ch.root.parent, anchor, probeModelKey(v));
    S.probe = pr;
    if (Number.isFinite(pr.cushionY) && !anchor.fixed) {
      // hand-checked anchors (seats.py seatFix: fixed) keep their hip
      const want = pr.cushionY + 0.1; // H-point ~10 cm above the compressed cushion
      if (Math.abs(anchor.hip.y - want) > 0.04)
        S.hip = anchor.hip.clone().setY(want);
    }
    if (Number.isFinite(pr.roofY) && !S.open)
      S.roofY = Number.isFinite(anchor.roofY)
        ? Math.min(anchor.roofY, pr.roofY)
        : pr.roofY;
  }
  // hand-set seats for cars whose low roof the generic fit can't meet without folding the driver (user, coupe4: "his head
  // STILL pokes through"): a lower hip and a fixed, moderate recline, as old muscle cars are driven
  if (fx && (fx.hipDY || fx.dz || Number.isFinite(fx.recline))) {
    S.hip = (S.hip || anchor.hip).clone();
    S.hip.y = anchor.hip.y + (fx.hipDY || 0);
    if (fx.dz) S.hip.z += fx.dz;
    if (Number.isFinite(fx.recline)) {
      S.fixRecline = fx.recline;
      S.maxExtra = fx.maxExtra ?? 2;
    }
  }
  // the seat-back probe misread this cabin (it takes the roof header / pillar in front of the head for the headrest):
  // no back fit, the hand-set recline stands
  if (fx?.noBack) S.bfit = 999;
  if (opts.manual) {
    S.manual = true;
    S.life = opts.life || {
      p0: Math.random() * 6.28,
      p1: Math.random() * 6.28,
      p2: Math.random() * 6.28,
    };
    return true;
  }
  if (!ch._seatWrapped) {
    const orig = ch.update;
    ch.update = function (dt, anim = {}) {
      const s0 = ch._seat;
      // far from the camera a seated person holds the last solved pose (no mixer, no solve): a person seen through car
      // glass beyond ~45 m does not need breathing or steering hands, and it keeps traffic cheap
      if (s0 && s0.solved && anim.driving && !s0.isPlayer && S_CAM.cam) {
        ch.root.getWorldPosition(_wp0);
        if (_wp0.distanceToSquared(S_CAM.cam.position) > 45 * 45) return null;
      }
      const r = orig.call(this, dt, anim);
      const s = ch._seat;
      if (s && anim.driving && !anim.dead) {
        try {
          solve(ch, s, dt);
          s.solved = true;
        } catch (e) {
          if (!s.warned) {
            s.warned = true;
            console.warn('[seat] solve', e);
          }
        }
      }
      return r;
    };
    ch._seatWrapped = true;
  }
  // settle: a few solves so the head-room fit converges before the first frame is seen
  for (let i = 0; i < 10; i++) {
    S.lastQs = null;
    ch.update(i ? 0.016 : 0.5, { driving: true, speed: 0, grounded: true });
  }
  return true;
}
export function unseatCharacter(ch) {
  if (!ch) return;
  ch._seat = null;
  // the head-room fit may have drawn the person a little smaller in a low cabin
  if (ch.root && ch.root.scale.x !== 1) ch.root.scale.setScalar(1);
}
/** run the seat pose once (manual sitters: call right after the character's own update each frame) */
export function solveSeat(ch, dt) {
  const s = ch?._seat;
  if (!s) return;
  try {
    solve(ch, s, dt);
  } catch (e) {
    if (!s.warned) {
      s.warned = true;
      console.warn('[seat] solve', e);
    }
  }
}
/** tallest person (standing height incl. hair / hat, meters) whose seated crown clears this seat's real roof by >= 5 cm:
 *  seated crown above the cushion ~0.52 x stature (+ 2 cm sink allowance); open cars / boats: no limit */
export function seatMaxHeight(shell, anchor, opts = {}) {
  const vs = opts.vehicle?.spec;
  if (
    !shell ||
    !anchor ||
    anchor.open ||
    (vs && (vs.convertible || vs.roadster || vs.cls === 'roadster'))
  )
    return Infinity;
  const pr = probeSeat(
    shell,
    anchor,
    (opts.vehicle ? probeModelKey(opts.vehicle) : null) || opts.key || null,
  );
  const cushion =
    Number.isFinite(pr.cushionY) && !anchor.fixed
      ? pr.cushionY
      : anchor.hip.y - 0.1;
  const roof = Number.isFinite(pr.roofY)
    ? Number.isFinite(anchor.roofY)
      ? Math.min(anchor.roofY, pr.roofY)
      : pr.roofY
    : anchor.roofY;
  if (!Number.isFinite(roof)) return Infinity;
  return (roof - cushion - 0.08) / 0.56; // r2-cars' headroom run 4: 0.52 / 5 cm let 4-8 cm more head through
}
/** create one of the user's people, add it to the shell and seat it (null while none fits / is loaded yet) */
export function createSeatedPerson(game, shell, anchor, opts = {}) {
  const ch = game.npc?.createDriver?.({
    pos: opts.pos,
    role: opts.role || (anchor.i ? 'passenger' : 'driver'),
    seed: opts.seed,
    gender: opts.gender,
    anchor,
    shell,
    vehicle: opts.vehicle,
    maxHeight: opts.maxHeight,
  });
  if (!ch) return null;
  ch.root.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  shell.add(ch.root);
  seatCharacter(ch, anchor, opts);
  return ch;
}

// ---------------------------------------------------------------- generic seats (subway, trams, benches on boats...)
const v3of = (a) =>
  a?.isVector3 ? a.clone() : new THREE.Vector3().fromArray(a);
/**
 * Seat anyone on anything that has a seat, with the same fit as the cars (cushion, backrest and roof probed on the
 * parent's own meshes, head kept under the roof and in front of the seat back, level in the seat's frame).
 *   parent  the Object3D the seat moves with (a subway car body, a boat); the character's root is added to it
 *   seat    in parent space: { hip: [x, y, z] (H-point ~10 cm above the cushion), heel?: [x, y, z] (floor under the
 *           heels; default 0.45 m ahead of the hip, 0.42 m below it), yaw?: rad (0 = facing +Z; side benches
 *           +-PI/2), recline?: deg (default 14), roofY?: headliner (default: probed), open?: true = no roof check,
 *           grips?: [{ side: 'Left' | 'Right', p: [x, y, z] }] (a pole / handrail to hold), id?, role? }
 *   opts    { key: model key for the probe cache (one key per car / seat layout), manual: true = the caller runs
 *           solveSeat(ch, dt) after its own ch.update each frame; otherwise ch.update(dt, { driving: true }) solves }
 * Returns true when seated. unseatCharacter(ch) stands the person up again (the caller re-parents the root).
 */
export function seatOn(ch, parent, seat, opts = {}) {
  if (!ch?.root || !parent || !seat?.hip) return false;
  const yaw = seat.yaw || 0;
  const hip = v3of(seat.hip);
  const heel = seat.heel
    ? v3of(seat.heel)
    : new THREE.Vector3(
        hip.x + Math.sin(yaw) * 0.45,
        hip.y - 0.42,
        hip.z + Math.cos(yaw) * 0.45,
      );
  const anchor = {
    id: seat.id || 'seat',
    i: seat.i ?? 1,
    yaw,
    hip,
    heel,
    recline: seat.recline ?? 14,
    roofY: seat.roofY ?? NaN,
    doorX: seat.doorX ?? 9,
    open: !!seat.open,
    wheel: null,
    grips: seat.grips?.map((g) => ({ side: g.side, p: v3of(g.p) })) || null,
  };
  parent.add(ch.root);
  return seatCharacter(ch, anchor, {
    role: seat.role || 'passenger',
    vehicle: opts.key ? { typeKey: opts.key } : null,
    manual: !!opts.manual,
    probe: opts.probe ?? true,
  });
}

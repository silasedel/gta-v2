// How hands hold weapons (player, police, any Mixamo-rigged character).
// Weapon models have their origin at the grip (palm center on the handle), +Z barrel, +Y up, +X the gun's left side.
// The hand frame comes from the bones: F = wrist -> middle knuckle, S = pinky -> index knuckle (index side),
// N = palm normal (the side the thumb closes over). A right hand holds a gun with Z ~ F, Y ~ S, X ~ N.
//   holdWeapon(model, root, { aim, recoilPose, reload, dt, low })  recoilPose: combat/recoil.js springs
//     aim: world point -> aim pose (two-bone IK: long guns shouldered at the right shoulder pocket, handguns pushed out
//          in a two-handed grip); null -> handguns / melee follow the animated hand, long guns sit at low ready.
// Bone edits are applied after the animation mixer and before rendering; fingers curl around the grip.
import * as THREE from 'three';
import { fixWrists } from '../player/wristFix.js';

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _e = new THREE.Vector3();
const _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _m2 = new THREE.Matrix4();
const NAMES = {
  hand: 'RightHand',
  fore: 'RightForeArm',
  arm: 'RightArm',
  lhand: 'LeftHand',
  lfore: 'LeftForeArm',
  larm: 'LeftArm',
};
const FING = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'];
// Nov 21 polish (rifles in fast aim turns), A/B at run time through globalThis.__gunHoldOpts:
//   follow: the chest turns with a fast aim turn (?aimfollow=0 = old)
const _HQ = typeof location === 'undefined' ? '' : location.search;
const HOLD_OPTS = (globalThis.__gunHoldOpts = globalThis.__gunHoldOpts || {
  follow: !/[?&]aimfollow=0\b/.test(_HQ),
});
// wrist: roll split into the forearm + anatomical bend limits (?wrist=0 = old)
if (HOLD_OPTS.wrist === undefined) HOLD_OPTS.wrist = !/[?&]wrist=0\b/.test(_HQ);
// the bend limits (?wristclamp=1): off by default. The aim pose sets the hand to the gun, so a clamped trigger or
// support hand comes off its grip; on the people rigs most of the measured bend is their arm-roll rest offset, not a
// real wrist angle (Nov 21: an elbow swing about the shoulder-to-wrist line removed none of it)
if (HOLD_OPTS.wristClamp === undefined)
  HOLD_OPTS.wristClamp = /[?&]wristclamp=1\b/.test(_HQ);
function find(root, suffix) {
  let f = null;
  root.traverse((o) => {
    if (!f && (o.isBone || o.type === 'Bone') && o.name.endsWith(suffix)) f = o;
  });
  return f;
}
// bones of a character root (cached on the root)
export function rigOf(root) {
  if (!root) return null;
  let r = root.userData.__gunRig;
  if (r && r.hand && r.hand.parent) return r;
  // the Hand joints at the anatomical wrists first (Tripo rigs put them up the forearm: ../player/wristFix.js)
  fixWrists(root);
  r = {};
  for (const k in NAMES) r[k] = find(root, NAMES[k]);
  for (const side of ['Right', 'Left'])
    for (const f of FING)
      for (let i = 1; i <= 3; i++)
        r[side + 'Hand' + f + i] = find(root, side + 'Hand' + f + i);
  r.rest = new Map(); // finger rest rotations: curls are applied from rest every frame (clips may not key fingers)
  for (const side of ['Right', 'Left'])
    for (const f of FING)
      for (let i = 1; i <= 3; i++) {
        const b = r[side + 'Hand' + f + i];
        if (b) r.rest.set(b, b.quaternion.clone());
      }
  // finger joints must exist AND sit away from the wrist (some runtime rigs keep collapsed or unweighted finger joints)
  root.updateMatrixWorld(true);
  const spread = (h, side) => {
    const m = r[side + 'HandMiddle1'],
      i = r[side + 'HandIndex1'],
      p = r[side + 'HandPinky1'];
    if (!h || !m || !i || !p) return false;
    const hw = h.getWorldPosition(new THREE.Vector3());
    return (
      m.getWorldPosition(new THREE.Vector3()).distanceTo(hw) > 0.04 &&
      i
        .getWorldPosition(new THREE.Vector3())
        .distanceTo(p.getWorldPosition(new THREE.Vector3())) > 0.02
    );
  };
  r.fingersR = spread(r.hand, 'Right');
  r.fingersL = spread(r.lhand, 'Left');
  // rigs without finger bones (the game's runtime skeletons): hand axes in the hand bone's own frame, from the bind pose
  if (!r.fingersR || !r.fingersL) bindAxes(root, r);
  r.ok = !!(r.hand && r.fore && r.arm && (r.fingersR || r.axR));
  r.lok = !!(r.lhand && r.lfore && r.larm && (r.fingersL || r.axL));
  r.head = find(root, 'Head');
  r.neck = find(root, 'Neck');
  r.lfoot = find(root, 'LeftFoot');
  r.rfoot = find(root, 'RightFoot');
  r.ltoe = find(root, 'LeftToeBase');
  r.rtoe = find(root, 'RightToeBase');
  r.hips = find(root, 'Hips');
  r.spine0 = find(root, 'Spine');
  r.lclav = find(root, 'LeftShoulder');
  r.spine1 = find(root, 'Spine1');
  r.spine2 = find(root, 'Spine2');
  bindForward(root, r);
  wristRest(root, r);
  fingerBlend(root, r);
  Object.defineProperty(root.userData, '__gunRig', {
    value: r,
    enumerable: false,
    configurable: true,
    writable: true,
  });
  return r;
}
const wp = (o, v) => o.getWorldPosition(v);
// bind-pose body forward from the geometry: feet stick out in front of the ankle joints. Stored in the hips' and the
// head's own frames (so the animated head direction is known), plus whether the rig names its sides mirrored.
function bindForward(root, r) {
  let mesh = null;
  root.traverse((o) => {
    if (
      o.isSkinnedMesh &&
      o.skeleton &&
      r.hand &&
      o.skeleton.bones.includes(r.hand) &&
      (!mesh ||
        o.geometry.attributes.position.count >
          mesh.geometry.attributes.position.count)
    )
      mesh = o;
  });
  if (!mesh || !r.hips) return;
  const sk = mesh.skeleton,
    g = mesh.geometry,
    P = g.attributes.position,
    SI = g.attributes.skinIndex,
    SW = g.attributes.skinWeight;
  const bindM = (b) => {
    const i = sk.bones.indexOf(b);
    return i < 0 ? null : new THREE.Matrix4().copy(sk.boneInverses[i]).invert();
  };
  const bpos = (b) => {
    const m = b && bindM(b);
    return m ? new THREE.Vector3().setFromMatrixPosition(m) : null;
  };
  const feet = [r.lfoot, r.rfoot, r.ltoe, r.rtoe]
    .filter(Boolean)
    .map((b) => sk.bones.indexOf(b))
    .filter((i) => i >= 0);
  if (!feet.length) return;
  const anchor = [bpos(r.lfoot), bpos(r.rfoot)].filter(Boolean);
  if (!anchor.length) return;
  const ankle = anchor
    .reduce((a, v) => a.add(v), new THREE.Vector3())
    .multiplyScalar(1 / anchor.length);
  const acc = new THREE.Vector3(),
    v = new THREE.Vector3();
  let n = 0;
  for (let k = 0; k < P.count; k++) {
    let best = -1,
      bw = 0;
    for (let c = 0; c < 4; c++) {
      const w = SW.getComponent(k, c);
      if (w > bw) {
        bw = w;
        best = SI.getComponent(k, c);
      }
    }
    if (!feet.includes(best)) continue;
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
    acc.add(v);
    n++;
  }
  if (n < 20) return;
  acc.multiplyScalar(1 / n).sub(ankle);
  acc.y = 0;
  if (acc.lengthSq() < 1e-8) return;
  acc.normalize(); // bind-space forward
  const toLocal = (b) => {
    const m = bindM(b);
    if (!m) return null;
    const q = new THREE.Quaternion()
      .setFromRotationMatrix(new THREE.Matrix4().extractRotation(m))
      .invert();
    return acc.clone().applyQuaternion(q);
  };
  r.hipsFwd = toLocal(r.hips);
  if (r.head) r.headFwd = toLocal(r.head);
  const la = bpos(r.larm),
    ra = bpos(r.arm);
  if (la && ra)
    r.mirror = new THREE.Vector3().crossVectors(la.sub(ra), UP).dot(acc) < 0;
}
// bind-pose hand axes: F along the forearm -> hand line, S toward the character's front (thumb / index side in a
// T- or A-pose), N = palm normal; stored in the hand bone's local frame
function bindAxes(root, r) {
  // the skinned mesh with the most vertices on this skeleton (LOD0)
  let mesh = null;
  root.traverse((o) => {
    if (
      o.isSkinnedMesh &&
      o.skeleton &&
      o.skeleton.bones.includes(r.hand) &&
      (!mesh ||
        o.geometry.attributes.position.count >
          mesh.geometry.attributes.position.count)
    )
      mesh = o;
  });
  if (!mesh) return;
  const sk = mesh.skeleton,
    g = mesh.geometry,
    P = g.attributes.position,
    SI = g.attributes.skinIndex,
    SW = g.attributes.skinWeight;
  const bw = (b) => {
    const i = sk.bones.indexOf(b);
    return i < 0 ? null : new THREE.Matrix4().copy(sk.boneInverses[i]).invert();
  };
  const pos = (b) => {
    const m = b && bw(b);
    return m ? new THREE.Vector3().setFromMatrixPosition(m) : null;
  };
  const v = new THREE.Vector3();
  for (const side of ['R', 'L']) {
    const h = side === 'R' ? r.hand : r.lhand,
      fo = side === 'R' ? r.fore : r.lfore;
    if (!h || !fo) continue;
    const mh = bw(h),
      ph = pos(h),
      pf = pos(fo);
    if (!mh || !ph || !pf) continue;
    const F = ph.clone().sub(pf).normalize();
    // hand vertices (bind space): wrist-relative, projected across F
    const hi = sk.bones.indexOf(h),
      pts = [];
    for (let k = 0; k < P.count; k++) {
      let wsum = 0;
      for (let c = 0; c < 4; c++) {
        const bi = SI.getComponent(k, c);
        if (
          bi === hi ||
          (sk.bones[bi] &&
            sk.bones[bi].name.includes(side === 'R' ? 'RightHand' : 'LeftHand'))
        )
          wsum += SW.getComponent(k, c);
      }
      if (wsum < 0.5) continue;
      v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix).sub(ph);
      const a = v.dot(F);
      if (a < -0.01) continue;
      pts.push(a, v.x - F.x * a, v.y - F.y * a, v.z - F.z * a);
    }
    if (pts.length < 40) continue;
    // 2x2 covariance in the plane across F: widest axis = across the knuckles (S), thinnest = palm normal (N)
    const e1 = new THREE.Vector3(1, 0, 0);
    if (Math.abs(e1.dot(F)) > 0.9) e1.set(0, 1, 0);
    e1.addScaledVector(F, -e1.dot(F)).normalize();
    const e2 = new THREE.Vector3().crossVectors(F, e1);
    let c11 = 0,
      c12 = 0,
      c22 = 0,
      m1 = 0,
      m2 = 0,
      n = pts.length / 4,
      len = 0;
    for (let k = 0; k < pts.length; k += 4) {
      v.set(pts[k + 1], pts[k + 2], pts[k + 3]);
      const x = v.dot(e1),
        y = v.dot(e2);
      m1 += x;
      m2 += y;
      len = Math.max(len, pts[k]);
    }
    m1 /= n;
    m2 /= n;
    for (let k = 0; k < pts.length; k += 4) {
      v.set(pts[k + 1], pts[k + 2], pts[k + 3]);
      const x = v.dot(e1) - m1,
        y = v.dot(e2) - m2;
      c11 += x * x;
      c12 += x * y;
      c22 += y * y;
    }
    const th = 0.5 * Math.atan2(2 * c12, c11 - c22);
    const S = e1
      .clone()
      .multiplyScalar(Math.cos(th))
      .addScaledVector(e2, Math.sin(th))
      .normalize();
    const N = new THREE.Vector3().crossVectors(F, S).normalize();
    // signs: the thumb sticks out on one side near the wrist (that side is S); fingertips and thumb sit toward the palm (N)
    let sp = 0,
      sn = 0,
      tipN = 0,
      tipC = 0,
      thN = 0,
      thC = 0;
    for (let k = 0; k < pts.length; k += 4) {
      v.set(pts[k + 1], pts[k + 2], pts[k + 3]);
      const sv = v.dot(S);
      if (pts[k] < len * 0.55) {
        sp = Math.max(sp, sv);
        sn = Math.max(sn, -sv);
      }
    }
    if (sn > sp) S.negate();
    const smax = Math.max(sp, sn);
    for (let k = 0; k < pts.length; k += 4) {
      v.set(pts[k + 1], pts[k + 2], pts[k + 3]);
      const sv = v.dot(S),
        nv = v.dot(N);
      if (pts[k] > len * 0.8) {
        tipN += nv;
        tipC++;
      }
      if (pts[k] < len * 0.55 && sv > smax * 0.7) {
        thN += nv;
        thC++;
      }
    }
    const sideN =
      side === 'R'
        ? new THREE.Vector3().crossVectors(S, F)
        : new THREE.Vector3().crossVectors(F, S);
    // N (palm) must agree with the measured palm side; if the measurement says the other way, the thumb side was wrong
    const meas = (tipC ? tipN / tipC : 0) + (thC ? thN / thC : 0);
    const Nm = N.clone().multiplyScalar(Math.sign(meas || 1));
    if (Math.abs(meas) > 0.002 && Nm.dot(sideN) < 0) {
      S.negate();
    }
    // per-character correction (root.userData.handRoll = { R, L }, radians about F): on a scan whose fused fingers
    // curl into a mitten the hand is deeper (palm to curled tips) than it is wide, and the width read above picks
    // the palm-normal axis for the thumb side (Mari, Nov 21: the pistol rolled 90 degrees in her hand)
    const roll = root.userData.handRoll?.[side];
    if (roll) S.applyAxisAngle(F, roll);
    const Nf =
      side === 'R'
        ? new THREE.Vector3().crossVectors(S, F)
        : new THREE.Vector3().crossVectors(F, S);
    const qi = new THREE.Quaternion()
      .setFromRotationMatrix(new THREE.Matrix4().extractRotation(mh))
      .invert();
    r['ax' + side] = {
      F: F.applyQuaternion(qi),
      S: S.applyQuaternion(qi),
      N: Nf.normalize().applyQuaternion(qi),
      len: Math.max(0.07, len),
      dbg: { sp, sn, meas, n },
    };
  }
}
// hand frame in world space: { o: wrist, F, S, N }
function frame(r, side, out) {
  const P = side === 'R' ? 'RightHand' : 'LeftHand',
    h = side === 'R' ? r.hand : r.lhand;
  if (!(side === 'R' ? r.fingersR : r.fingersL)) {
    const ax = side === 'R' ? r.axR : r.axL;
    h.getWorldQuaternion(_q);
    wp(h, out.o);
    out.S.copy(ax.S).applyQuaternion(_q);
    out.len = ax.len;
    // F: the hand continues the forearm (robust on rigs whose bind frames differ from the runtime rest pose)
    wp(side === 'R' ? r.fore : r.lfore, _a);
    out.F.subVectors(out.o, _a).normalize();
    const Fb = _b.copy(ax.F).applyQuaternion(_q);
    if (Fb.dot(out.F) < 0.5) out.F.copy(Fb); // a sharply bent wrist: trust the bone
    out.S.addScaledVector(out.F, -out.S.dot(out.F)).normalize();
    if ((side === 'R') !== !!r.mirror) out.N.crossVectors(out.S, out.F);
    else out.N.crossVectors(out.F, out.S); // anatomical handedness (rigs may name sides mirrored)
    out.N.normalize();
    return out;
  }
  wp(h, out.o);
  wp(r[P + 'Middle1'], out.F).sub(out.o);
  out.len = out.F.length();
  out.F.normalize();
  wp(r[P + 'Index1'], out.S);
  wp(r[P + 'Pinky1'], _a);
  out.S.sub(_a);
  out.S.addScaledVector(out.F, -out.S.dot(out.F)).normalize();
  // palm normal from handedness: right hand N = S x F, left hand N = F x S (the thumb is unreliable on mitten-like scans)
  if ((side === 'R') !== !!r.mirror) out.N.crossVectors(out.S, out.F);
  else out.N.crossVectors(out.F, out.S); // anatomical handedness (rigs may name sides mirrored)
  out.N.normalize();
  return out;
}
const mkFrame = () => ({
  o: new THREE.Vector3(),
  F: new THREE.Vector3(),
  S: new THREE.Vector3(),
  N: new THREE.Vector3(),
  len: 0.09,
});
const FR = mkFrame(),
  FL = mkFrame();
// rotate a bone by a world-space quaternion
function rotW(bone, q) {
  bone.getWorldQuaternion(_q2);
  _q2.premultiply(q);
  bone.parent.getWorldQuaternion(_q).invert();
  bone.quaternion.copy(_q.multiply(_q2));
  bone.updateMatrixWorld(true);
}
// the support arm a little short of its target (a walk swings the collarbone back): swing the collarbone toward the
// target by the missing length, at most 0.35 rad, before the two-bone solve (Nov 21: the support hand drifted ~10 cm
// off the handguard while walking and aiming)
function reachWithClavicle(r, target) {
  if (!r.lclav) return;
  wp(r.larm, _A);
  wp(r.lfore, _B);
  wp(r.lhand, _C);
  const reach = (_A.distanceTo(_B) + _B.distanceTo(_C)) * 0.97;
  const short = _A.distanceTo(target) - reach;
  if (short <= 0) return;
  wp(r.lclav, _E);
  _a.subVectors(_A, _E);
  _b.subVectors(target, _E);
  const len = _a.length();
  _c.crossVectors(_a, _b);
  if (len < 1e-3 || _c.lengthSq() < 1e-10) return;
  _q.setFromAxisAngle(_c.normalize(), Math.min(0.35, short / len));
  rotW(r.lclav, _q.clone());
}
// two-bone IK: upper/lower/end bones, world target, pole hint (world point)
const _A = new THREE.Vector3(),
  _B = new THREE.Vector3(),
  _C = new THREE.Vector3(),
  _T = new THREE.Vector3(),
  _dir = new THREE.Vector3(),
  _bend = new THREE.Vector3(),
  _E = new THREE.Vector3();
function ik2(up, lo, end, target, pole) {
  wp(up, _A);
  wp(lo, _B);
  wp(end, _C);
  const la = _A.distanceTo(_B),
    lb = _B.distanceTo(_C);
  _T.copy(target);
  _dir.subVectors(_T, _A);
  let d = _dir.length();
  if (d < 1e-4) return;
  _dir.multiplyScalar(1 / d);
  d = Math.min(d, (la + lb) * 0.999);
  d = Math.max(d, Math.abs(la - lb) + 1e-3);
  _bend.subVectors(pole, _A);
  _bend.addScaledVector(_dir, -_bend.dot(_dir));
  if (_bend.lengthSq() < 1e-8) _bend.set(0, -1, 0);
  _bend.normalize();
  const ca = THREE.MathUtils.clamp(
      (la * la + d * d - lb * lb) / (2 * la * d),
      -1,
      1,
    ),
    sa = Math.sqrt(1 - ca * ca);
  _E.copy(_A)
    .addScaledVector(_dir, la * ca)
    .addScaledVector(_bend, la * sa);
  _a.subVectors(_B, _A).normalize();
  _b.subVectors(_E, _A).normalize();
  _q.setFromUnitVectors(_a, _b);
  rotW(up, _q.clone());
  wp(lo, _B);
  wp(end, _C);
  _T.copy(_A).addScaledVector(_dir, d);
  _a.subVectors(_C, _B).normalize();
  _b.subVectors(_T, _B).normalize();
  _q.setFromUnitVectors(_a, _b);
  rotW(lo, _q.clone());
}
// rotate the hand so its frame (F, S) matches the wanted (F, S)
const _M1 = new THREE.Matrix4(),
  _M2 = new THREE.Matrix4(),
  _x1 = new THREE.Vector3(),
  _x2 = new THREE.Vector3(),
  _f2 = new THREE.Vector3(),
  _s2 = new THREE.Vector3();
// Fingers that share skin (Nov 21; the police bodies tore into spikes around a gun): on some scanned people a quarter
// of the finger vertices are weighted to two fingers at once, so two neighbors curled by different amounts pull those
// vertices apart. Such hands (more than 10% shared) close all four fingers together, by the mean of their fitted
// angles, with the index wrapped too (as on Mari's fused scan).
function fingerBlend(root, r) {
  let mesh = null;
  root.traverse((o) => {
    if (
      o.isSkinnedMesh &&
      o.skeleton?.bones.includes(r.hand) &&
      (!mesh ||
        o.geometry.attributes.position.count >
          mesh.geometry.attributes.position.count)
    )
      mesh = o;
  });
  if (!mesh) return;
  const B = mesh.skeleton.bones,
    si = mesh.geometry.attributes.skinIndex,
    sw = mesh.geometry.attributes.skinWeight;
  for (const side of ['Right', 'Left']) {
    const chain = new Map();
    B.forEach((b, i) => {
      const m = new RegExp(side + 'Hand(Index|Middle|Ring|Pinky)\\d$').exec(
        b.name,
      );
      if (m) chain.set(i, m[1]);
    });
    if (!chain.size) continue;
    let n = 0,
      mixed = 0;
    const w = {};
    for (let k = 0; k < si.count; k++) {
      for (const f in w) delete w[f];
      let any = false;
      for (let j = 0; j < 4; j++) {
        const c = chain.get(si.getComponent(k, j));
        if (!c) continue;
        w[c] = (w[c] || 0) + sw.getComponent(k, j);
        any = true;
      }
      if (!any) continue;
      n++;
      const v = Object.values(w).sort((a, b) => b - a);
      if (v.length > 1 && v[1] > 0.2) mixed++;
    }
    r['blend' + side[0]] = n > 20 && mixed / n > 0.1;
  }
}
// Wrist anatomy (Nov 21; user: wrists bend "a little before the wrist ... it always looks like their wrists are
// broken"). The hand's turn on the forearm is split as a body does it: the roll (pronation / supination) goes half into
// the forearm, which twists along its length, and half into the wrist; with ?wristclamp=1 the bend is also held to
// anatomical limits (flexion / extension 70 degrees, radial / ulnar deviation 25 degrees). Rest frames from the bind pose, in the forearm's
// own frame: a = the forearm's long axis, s = across the palm, n = the palm normal.
const WRIST_FLEX = 1.22,
  WRIST_DEV = 0.44,
  WRIST_TWIST_FORE = 0.5;
function wristRest(root, r) {
  let mesh = null;
  root.traverse((o) => {
    if (
      o.isSkinnedMesh &&
      o.skeleton?.bones.includes(r.hand) &&
      (!mesh ||
        o.geometry.attributes.position.count >
          mesh.geometry.attributes.position.count)
    )
      mesh = o;
  });
  if (!mesh) return;
  const sk = mesh.skeleton,
    bw = (b) => {
      const i = b ? sk.bones.indexOf(b) : -1;
      return i < 0
        ? null
        : new THREE.Matrix4().copy(sk.boneInverses[i]).invert();
    };
  for (const side of ['R', 'L']) {
    const P = side === 'R' ? 'Right' : 'Left',
      fore = side === 'R' ? r.fore : r.lfore,
      hand = side === 'R' ? r.hand : r.lhand;
    const F = bw(fore),
      H = bw(hand),
      I = bw(r[P + 'HandIndex1']),
      K = bw(r[P + 'HandPinky1']);
    if (!F || !H) continue;
    const Fi = F.clone().invert(),
      q = new THREE.Quaternion();
    new THREE.Matrix4()
      .multiplyMatrices(Fi, H)
      .decompose(new THREE.Vector3(), q, new THREE.Vector3());
    const lin = new THREE.Matrix3().setFromMatrix4(Fi);
    const pos = (m) => new THREE.Vector3().setFromMatrixPosition(m);
    const a = pos(H).sub(pos(F)).applyMatrix3(lin).normalize();
    let sv;
    if (I && K) sv = pos(I).sub(pos(K)).applyMatrix3(lin);
    else {
      const ax = side === 'R' ? r.axR : r.axL;
      if (!ax) continue;
      sv = ax.S.clone().applyQuaternion(q);
    }
    sv.addScaledVector(a, -sv.dot(a)).normalize();
    r['wrist' + side] = {
      q,
      a,
      s: sv,
      n: new THREE.Vector3().crossVectors(a, sv).normalize(),
    };
  }
}
const _wq = new THREE.Quaternion(),
  _wt = new THREE.Quaternion(),
  _ws = new THREE.Quaternion(),
  _wh = new THREE.Quaternion(),
  _wv = new THREE.Vector3(),
  _wI = new THREE.Quaternion();
// counters for the wrist shots (tools/v2/weapons/wrists.mjs): bends measured, clamped, the largest seen (rad)
export const wristStats = { n: 0, clamped: 0, maxFlex: 0, maxDev: 0 };
function wristAnatomy(r, side) {
  const w = r['wrist' + side],
    hand = side === 'R' ? r.hand : r.lhand,
    fore = side === 'R' ? r.fore : r.lfore;
  if (!w || !hand || !fore) return;
  // the turn on top of the rest, in the forearm frame: rel = swing * twist (twist about a)
  _wq.copy(hand.quaternion).multiply(_wt.copy(w.q).invert());
  const d = _wq.x * w.a.x + _wq.y * w.a.y + _wq.z * w.a.z;
  _wt.set(w.a.x * d, w.a.y * d, w.a.z * d, _wq.w);
  if (_wt.lengthSq() < 1e-12) _wt.identity();
  else _wt.normalize();
  _ws.copy(_wq).multiply(_wh.copy(_wt).invert());
  // the bend: swing angle split over the across-palm (flexion) and palm-normal (deviation) axes
  if (_ws.w < 0) _ws.set(-_ws.x, -_ws.y, -_ws.z, -_ws.w);
  const ang = 2 * Math.acos(Math.min(1, _ws.w)),
    sn = Math.sqrt(Math.max(0, 1 - _ws.w * _ws.w));
  let swingChanged = false;
  if (ang > 1e-4 && sn > 1e-6) {
    _wv.set(_ws.x / sn, _ws.y / sn, _ws.z / sn);
    const flex = ang * _wv.dot(w.s),
      dev = ang * _wv.dot(w.n);
    wristStats.n++;
    wristStats.maxFlex = Math.max(wristStats.maxFlex, Math.abs(flex));
    wristStats.maxDev = Math.max(wristStats.maxDev, Math.abs(dev));
    const f2 = THREE.MathUtils.clamp(flex, -WRIST_FLEX, WRIST_FLEX),
      d2 = THREE.MathUtils.clamp(dev, -WRIST_DEV, WRIST_DEV);
    if ((f2 !== flex || d2 !== dev) && HOLD_OPTS.wristClamp) {
      wristStats.clamped++;
      _wv.copy(w.s).multiplyScalar(f2).addScaledVector(w.n, d2);
      const a2 = _wv.length();
      if (a2 > 1e-6) _ws.setFromAxisAngle(_wv.divideScalar(a2), a2);
      else _ws.identity();
      swingChanged = true;
    }
  }
  // half the roll into the forearm (about its own long axis: the hand joint stays where it is)
  _wh.copy(_wt).slerp(_wI.identity(), 1 - WRIST_TWIST_FORE);
  fore.quaternion.multiply(_wh);
  // hand: the same world turn (rel' = H^-1 * swing * twist), on the forearm turned by H
  if (swingChanged) _wq.copy(_ws).multiply(_wt);
  hand.quaternion.copy(_wh.invert()).multiply(_wq).multiply(w.q);
  fore.updateMatrixWorld(true);
}
function orientHand(r, side, Fw, Sw) {
  const fr = frame(r, side, side === 'R' ? FR : FL);
  _x1.crossVectors(fr.F, fr.S).normalize();
  _M1.makeBasis(fr.F, fr.S, _x1);
  _f2.copy(Fw).normalize();
  _s2.copy(Sw).addScaledVector(_f2, -Sw.dot(_f2)).normalize();
  _x2.crossVectors(_f2, _s2).normalize();
  _M2.makeBasis(_f2, _s2, _x2);
  _M2.multiply(_M1.transpose());
  _q.setFromRotationMatrix(_M2);
  rotW(side === 'R' ? r.hand : r.lhand, _q.clone());
  if (HOLD_OPTS.wrist) wristAnatomy(r, side);
}
// curl fingers toward the palm (angles per joint, radians)
const CURL = {
  pistolR: {
    Index: [0.35, 0.55, 0.3],
    Middle: [1.1, 1.35, 0.7],
    Ring: [1.15, 1.35, 0.7],
    Pinky: [1.2, 1.3, 0.7],
    Thumb: [0.25, 0.45, 0.3],
  },
  longR: {
    Index: [0.4, 0.6, 0.35],
    Middle: [1.1, 1.35, 0.7],
    Ring: [1.15, 1.35, 0.7],
    Pinky: [1.2, 1.3, 0.7],
    Thumb: [0.3, 0.5, 0.3],
  },
  meleeR: {
    Index: [1.0, 1.3, 0.7],
    Middle: [1.1, 1.35, 0.75],
    Ring: [1.15, 1.35, 0.75],
    Pinky: [1.2, 1.3, 0.75],
    Thumb: [0.45, 0.6, 0.35],
  },
  // support hand around a rifle handguard / shotgun pump: fingers wrap up over the far side, thumb along the near side
  supportLongL: {
    Index: [0.95, 1.15, 0.6],
    Middle: [1.05, 1.25, 0.65],
    Ring: [1.1, 1.25, 0.65],
    Pinky: [1.1, 1.2, 0.6],
    Thumb: [0.35, 0.45, 0.25],
  },
  supportL: {
    Index: [0.6, 0.8, 0.4],
    Middle: [0.75, 0.9, 0.5],
    Ring: [0.8, 0.95, 0.5],
    Pinky: [0.85, 0.95, 0.5],
    Thumb: [0.2, 0.3, 0.2],
  },
};
function relax(r, side) {
  const P = side === 'R' ? 'RightHand' : 'LeftHand';
  for (const f of FING)
    for (let i = 1; i <= 3; i++) {
      const b = r[P + f + i],
        q = b && r.rest.get(b);
      if (q) b.quaternion.copy(q);
    }
  (side === 'R' ? r.hand : r.lhand)?.updateMatrixWorld(true);
}
// fingers back to rest (call when the character puts the weapon away)
export function releaseHands(root) {
  const r = root?.userData?.__gunRig;
  if (!r || !r.ok) return;
  relax(r, 'R');
  if (r.lok) relax(r, 'L');
  r.curled = false;
}
function curl(r, side, set) {
  if (!(side === 'R' ? r.fingersR : r.fingersL)) return;
  relax(r, side);
  const fr = frame(r, side, side === 'R' ? FR : FL),
    P = side === 'R' ? 'RightHand' : 'LeftHand';
  for (const f of FING) {
    const ang = set[f];
    if (!ang) continue;
    for (let i = 1; i <= 3; i++) {
      const b = r[P + f + i],
        c = r[P + f + (i + 1)] || (b && b.children.find((x) => x.isBone));
      if (!b || !c) continue;
      wp(b, _a);
      wp(c, _b);
      _c.subVectors(_b, _a).normalize();
      const n =
        f === 'Thumb'
          ? _d.copy(fr.N).addScaledVector(fr.F, 0.5).normalize()
          : fr.N;
      _e.crossVectors(_c, n);
      if (_e.lengthSq() < 1e-6) continue;
      _e.normalize();
      _q.setFromAxisAngle(_e, ang[i - 1]);
      rotW(b, _q.clone());
    }
  }
}
// ---- fitted grips (Nov 21, user: "really perfectly put in your hand"). Each finger closes joint by joint around the
// part it holds until it touches it, so fingers wrap a thick handguard and a thin pistol grip alike without going into
// the gun. The held part is a cylinder in the gun's frame (GRIP_PARTS); the trigger finger rests on the trigger while
// aiming and lies along the frame otherwise. Fitted angles are cached per gun and hand and re-fitted twice a second
// (the support hand's IK can drift a little), so the per-frame cost is a plain curl.
const SKIN = 0.007; // finger flesh between the bone line and the gun's surface
// a fused finger block (Mari's scan) is about 4.5 cm thick with the chains laid through its middle: the bone line
// stays this far off the part, or the block's palm side sinks into the grip
const FUSED_SKIN = 0.02;
const STEP = 0.07;
const FIT_MAX = {
  Index: [1.6, 1.7, 1.2],
  Middle: [1.6, 1.7, 1.2],
  Ring: [1.6, 1.7, 1.2],
  Pinky: [1.6, 1.7, 1.2],
  Thumb: [0.9, 1.0, 0.8],
};
// held parts per hold, model frame (origin at the pistol grip, +Z barrel, +Y up): axis a -> b, radius
const GRIP_PARTS = {
  pistol: { a: [0, -0.08, -0.022], b: [0, 0.012, 0.006], r: 0.014 },
  long: { a: [0, -0.085, -0.03], b: [0, 0.012, 0.004], r: 0.015 },
  melee: { a: [0, 0, -0.07], b: [0, 0, 0.07], r: 0.016 },
};
// the user's library models (gunModels.js LIB) have their origin at the palm center on the handle, not at the top of
// the grip as the procedural ones do: their grip runs about 4 cm higher (the service pistol's grip spans y -0.049 ..
// +0.045, raked 18 degrees). Fitted against the procedural cylinder, the upper fingers closed on air under a grip that
// was not there and folded shut (Nov 25, Mari: "her hand fingers are like warped around things")
const LIB_GRIP_PARTS = {
  pistol: { a: [0, -0.045, -0.012], b: [0, 0.035, 0.006], r: 0.014 },
  long: { a: [0, -0.045, -0.02], b: [0, 0.045, 0.006], r: 0.015 },
};
function gripPart(model, kind) {
  if (model.userData.libReady && LIB_GRIP_PARTS[kind])
    return LIB_GRIP_PARTS[kind];
  return GRIP_PARTS[kind] || GRIP_PARTS.pistol;
}
const MIN_WRAP = [0.85, 1.0, 0.7];
const _ga = new THREE.Vector3(),
  _gb = new THREE.Vector3(),
  _gp = new THREE.Vector3(),
  _gq = new THREE.Vector3();
// distance from a point to a capsule surface (negative inside)
function capDist(p, a, b, rad) {
  _gq.subVectors(b, a);
  const L2 = _gq.lengthSq();
  const t =
    L2 > 1e-9
      ? Math.max(0, Math.min(1, _gp.subVectors(p, a).dot(_gq) / L2))
      : 0;
  return p.distanceTo(_gp.copy(a).addScaledVector(_gq, t)) - rad;
}
function fingerChain(r, side, f) {
  const P = side === 'R' ? 'RightHand' : 'LeftHand';
  const key = '__chain' + side + f;
  if (r[key] !== undefined) return r[key];
  const c = [r[P + f + 1], r[P + f + 2], r[P + f + 3]];
  if (c.some((b) => !b)) return (r[key] = null);
  const tip = c[2].children.find((x) => x.isBone) || null;
  // no end bone: the tip is one middle-phalanx length past the last joint
  return (r[key] = { c, tip });
}
function tipPos(ch, out) {
  if (ch.tip) return wp(ch.tip, out);
  wp(ch.c[2], out);
  wp(ch.c[1], _gb);
  return out.addScaledVector(_gb.subVectors(out, _gb), 0.8);
}
// the closing axis of one joint (curl's axis: toward the palm normal)
function jointAxis(bone, next, n, out) {
  wp(bone, _ga);
  wp(next, _gb);
  out.crossVectors(_gb.sub(_ga).normalize(), n);
  return out.lengthSq() > 1e-8 ? out.normalize() : null;
}
// the closing axis of joint j; the last joint of a chain without an end bone uses the middle phalanx's direction
function segAxis(ch, j, n, out) {
  if (j < 2) return jointAxis(ch.c[j], ch.c[j + 1], n, out);
  if (ch.tip) return jointAxis(ch.c[2], ch.tip, n, out);
  return jointAxis(ch.c[1], ch.c[2], n, out);
}
const _ax = new THREE.Vector3(),
  _tp = new THREE.Vector3(),
  _qq = new THREE.Quaternion();
function turn(bone, axis, ang) {
  _qq.setFromAxisAngle(axis, ang);
  rotW(bone, _qq);
}
// close one finger around the capsule (a, b, rad); returns the three joint angles (signed). o.skin: flesh between
// the bone line and the part; o.closeOnly: always close toward the palm (a fused block cannot bend backward: the
// probe below picked the backward side for Mari's support hand and thumb, Nov 25: "mangled" fingers)
function fitFinger(ch, n, a, b, rad, max, limitK, o = {}) {
  const skin = o.skin ?? SKIN;
  const pts = [ch.c[1], ch.c[2]];
  const ends = (j) => {
    // the points past joint j that can touch: the next joints and the tip
    let d = Infinity;
    for (let k = j; k < 2; k++)
      d = Math.min(d, capDist(wp(pts[k], _tp), a, b, rad));
    return Math.min(d, capDist(tipPos(ch, _tp), a, b, rad));
  };
  // which way closes: the side that brings the tip toward the part
  const ax0 = jointAxis(ch.c[0], ch.c[1], n, _ax.clone());
  if (!ax0) return [0, 0, 0];
  const d0 = capDist(tipPos(ch, _tp), a, b, rad);
  turn(ch.c[0], ax0, 0.3);
  const dp = capDist(tipPos(ch, _tp), a, b, rad);
  turn(ch.c[0], ax0, -0.6);
  const dm = capDist(tipPos(ch, _tp), a, b, rad);
  turn(ch.c[0], ax0, 0.3);
  const sign = o.closeOnly || dp <= dm || Math.min(dp, dm) > d0 + 0.02 ? 1 : -1;
  const out = [0, 0, 0];
  // a finger that already runs through the part (straight fingers past a thick handguard) first opens until it is
  // clear, then closes onto the surface from outside
  if (!o.closeOnly && ends(0) < skin) {
    let back = 0;
    while (back < 0.9 && ends(0) < skin) {
      turn(ch.c[0], ax0, -STEP * sign);
      back += STEP;
    }
    out[0] = -back * sign;
  }
  for (let j = 0; j < 3; j++) {
    const axis = segAxis(ch, j, n, new THREE.Vector3());
    if (!axis) continue;
    const lim = max[j] * (limitK ?? 1);
    let ang = 0;
    while (ang + STEP <= lim) {
      turn(ch.c[j], axis, STEP * sign);
      if (ends(j) < skin) {
        turn(ch.c[j], axis, -STEP * sign);
        break;
      }
      ang += STEP;
    }
    out[j] += ang * sign;
  }
  out.sign = sign;
  return out;
}
const _fitCache = new WeakMap();
// tests: the fitted finger angles per hand for a held model
export function gripDebug(model) {
  return _fitCache.get(model) || null;
}
// fitted grip for one hand: part = { a, b, r } in the model frame; index: 'trigger' | 'frame' | 'wrap'
function gripFit(r, side, model, part, index, time) {
  if (!(side === 'R' ? r.fingersR : r.fingersL)) return false;
  let byModel = _fitCache.get(model);
  if (!byModel) _fitCache.set(model, (byModel = {}));
  const key = side + index + part.r;
  let c = byModel[key];
  relax(r, side);
  const fr = frame(r, side, side === 'R' ? FR : FL);
  if (!c || time - c.t > 0.5 || time < c.t) {
    model.updateMatrixWorld(true);
    const a = model.localToWorld(new THREE.Vector3(...part.a));
    const b = model.localToWorld(new THREE.Vector3(...part.b));
    c = { t: time, ang: {} };
    for (const f of FING) {
      const ch = fingerChain(r, side, f);
      if (!ch) continue;
      const n =
        f === 'Thumb'
          ? _d.copy(fr.N).addScaledVector(fr.F, 0.5).normalize()
          : fr.N;
      let lim = 1;
      if (f === 'Index' && index === 'trigger') lim = 0.45;
      if (f === 'Index' && index === 'frame') lim = 0.12;
      // fused fingers (Mari: four chains laid across one block) close part way, or the block folds into a claw
      if (
        r.fused &&
        index === 'wrap' &&
        side === 'L' &&
        part.r > 0.03 &&
        f !== 'Thumb'
      )
        lim = 0.6;
      // a fused hand's thumb (as long as her fingers, lying along them) only tips in: it rarely meets the part, and
      // closed to its limit it swung 8 cm across the far side of the gun (Nov 25). It lies along the frame instead
      if (r.fused && f === 'Thumb') lim = 0.3;
      c.ang[f] = fitFinger(ch, n, a, b, part.r, FIT_MAX[f], lim, {
        skin: r.fused ? FUSED_SKIN : SKIN,
        closeOnly: r.fused,
      });
      // a wrapping hand always closes at least this far (Nov 21, in game): when the palm sits right against the part
      // the first touch comes early and the fit alone left the fingers lying straight along it (an open-looking hand)
      // (not on a fused block: its fit already allows for the block's thickness, a forced wrap pushed it into the gun)
      if (index === 'wrap' && f !== 'Thumb' && !r.fused) {
        const k = lim < 1 ? lim : 1;
        // the closing direction the fit found (a finger that first opened to clear the part sums negative)
        const sg = c.ang[f].sign || 1;
        for (let j = 0; j < 3; j++)
          if (Math.abs(c.ang[f][j]) < MIN_WRAP[j] * k)
            c.ang[f][j] = MIN_WRAP[j] * k * sg;
      }
    }
    // shared-skin fingers close together (fingerBlend)
    if (r['blend' + side]) {
      const four = ['Index', 'Middle', 'Ring', 'Pinky'].filter((f) => c.ang[f]);
      // the closing direction most fingers found; the size, their mean (a finger that first opened to clear the part
      // must not cancel the others out)
      let sg = 0;
      for (const f of four) sg += c.ang[f].sign || 1;
      sg = sg < 0 ? -1 : 1;
      for (let j = 0; j < 3 && four.length; j++) {
        let m = 0;
        for (const f of four) m += Math.abs(c.ang[f][j]);
        m = (m / four.length) * sg;
        for (const f of four) c.ang[f][j] = m;
      }
    }
    byModel[key] = c;
    relax(r, side);
  }
  // apply the cached angles (same axes as the fit)
  for (const f of FING) {
    const ch = fingerChain(r, side, f),
      ang = c.ang[f];
    if (!ch || !ang) continue;
    const n =
      f === 'Thumb'
        ? _d.copy(fr.N).addScaledVector(fr.F, 0.5).normalize()
        : fr.N;
    for (let j = 0; j < 3; j++) {
      if (!ang[j]) continue;
      const axis = segAxis(ch, j, n, _ax);
      if (axis) turn(ch.c[j], axis, ang[j]);
    }
  }
  return true;
}
// the part the support hand holds, model frame
function supportPart(model, kind, ud) {
  const lg = ud.leftGrip;
  if (ud.supportStyle === 'post' && lg)
    return {
      a: [lg.x, lg.y - 0.05, lg.z],
      b: [lg.x, lg.y + 0.03, lg.z],
      r: 0.014,
    };
  if ((ud.twoHand || kind === 'long') && lg)
    return {
      a: [lg.x, lg.y, lg.z - 0.07],
      b: [lg.x, lg.y, lg.z + 0.07],
      r: kind === 'long' ? 0.024 : 0.018,
    };
  // handgun cup: the support fingers wrap the shooting hand's fist around the grip
  const g = gripPart(model, kind);
  return { a: g.a, b: [g.b[0], g.b[1] - 0.012, g.b[2]], r: 0.042 };
}
// grip offsets in the hand frame (meters): palm center along F, out of the palm along N, along S
const GRIP = {
  pistol: { a: 0.062, b: 0.022, c: -0.018 },
  long: { a: 0.062, b: 0.022, c: 0.004 },
  melee: { a: 0.07, b: 0.022, c: 0.0 },
};
// gun pose from the right hand frame. adj: a per-character seat for the grip in the hand frame [along F, toward the
// palm N, toward the thumb S] (m), from the character root's userData.gripAdjust: a scanned hand without finger bones
// (Mari, Nov 21) cannot close around the grip, so the grip goes where her scanned fingers already curl
const gripFor = (kind, len, adj) => {
  const g = GRIP[kind] || GRIP.pistol,
    k = THREE.MathUtils.clamp((len || 0.17) / 0.17, 0.7, 1.25);
  // '<kind>Aim' (e.g. pistolAim): the seat while aiming, when it differs from the one at rest / low ready
  const d =
    (adj && ((adj.aiming && adj[kind + 'Aim']) || adj[kind] || adj.pistol)) ||
    null;
  return {
    a: g.a * k + (d ? d[0] : 0),
    b: g.b * k + (d ? d[1] : 0),
    c: g.c * k + (d ? d[2] : 0),
    // hand pitched down the grip from the barrel line (rad): a hand whose fingers cannot curl holds the grip with
    // the wrist-to-knuckle line running down the front strap, as a real grip does, not along the slide
    pitch: kind === 'melee' || !d ? 0 : d[3] || 0,
  };
};
// the hand's F / S axes for a gun basis (X, Y, Z): Z and Y turned about X by the grip pitch (F points down the grip)
const _HZ = new THREE.Vector3(),
  _HY = new THREE.Vector3(),
  _gpq = new THREE.Quaternion();
function handAxesFor(pitch) {
  _HZ.copy(_Z);
  _HY.copy(_Y);
  if (!pitch) return;
  _gpq.setFromAxisAngle(_X, pitch);
  _HZ.applyQuaternion(_gpq);
  _HY.applyQuaternion(_gpq);
}
function gunFromHand(model, kind, fr, out, adj) {
  const g = gripFor(kind, fr.len, adj),
    hp = model.userData.holdPoint;
  if (kind === 'melee') {
    _c.copy(fr.S).multiplyScalar(0.85).addScaledVector(fr.F, 0.53).normalize();
    _b.copy(fr.N);
  } // business end out of the index side of the fist, tipped down along the fingers
  else {
    _c.copy(fr.F);
    _b.copy(fr.S);
  }
  // basis X = Y x Z
  _a.crossVectors(_b, _c).normalize();
  _b.crossVectors(_c, _a).normalize();
  // the gun's barrel sits above the pitched hand line: turn the gun back up by the grip pitch
  if (g.pitch) {
    _gpq.setFromAxisAngle(_a, -g.pitch);
    _c.applyQuaternion(_gpq);
    _b.applyQuaternion(_gpq);
  }
  _m.makeBasis(_a, _b, _c);
  out.quaternion.setFromRotationMatrix(_m);
  out.position
    .copy(fr.o)
    .addScaledVector(fr.F, g.a)
    .addScaledVector(fr.N, g.b)
    .addScaledVector(fr.S, g.c);
  if (hp && hp.lengthSq() > 0)
    out.position.sub(_d.copy(hp).applyQuaternion(out.quaternion));
}
const _pose = {
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
};
const _lat = new THREE.Vector3();
const _rq = new THREE.Quaternion(),
  _rqi = new THREE.Quaternion(),
  _lo = new THREE.Vector3(),
  _lz = new THREE.Vector3(),
  _ly = new THREE.Vector3();
// look down the sights: turn neck + head toward the target, a few degrees nose-down (cheek on the gun)
const _hf = new THREE.Vector3(),
  _ht = new THREE.Vector3(),
  _hp = new THREE.Vector3(),
  _hq = new THREE.Quaternion(),
  _hi = new THREE.Quaternion();
function lookAlong(r, target, down, fw) {
  if (!r.head) return;
  wp(r.head, _hp);
  _ht.subVectors(target, _hp).normalize();
  _ht.y = THREE.MathUtils.clamp(_ht.y - down, -0.35, 0.3);
  _ht.normalize(); // keep the chin up: eyes down the sights, not a bow
  if (r.headFwd) {
    r.head.getWorldQuaternion(_hq);
    _hf.copy(r.headFwd).applyQuaternion(_hq).normalize();
  } else _hf.copy(fw);
  const ang = _hf.angleTo(_ht);
  if (ang < 1e-3) return;
  const k = Math.min(1, 1.2 / ang);
  for (const [bone, w] of [
    [r.neck, 0.3],
    [r.head, 0.5],
  ]) {
    if (!bone) continue;
    _hq.setFromUnitVectors(_hf, _ht);
    _hq.slerp(_hi.identity(), 1 - w * k);
    rotW(bone, _hq.clone());
  }
}
const _Z = new THREE.Vector3(),
  _Y = new THREE.Vector3(),
  _X = new THREE.Vector3(),
  _O = new THREE.Vector3(),
  _fw = new THREE.Vector3(),
  _lf = new THREE.Vector3(),
  _sh = new THREE.Vector3();
// wanted gun basis from a direction (roll keeps the slide up)
function basisFrom(dir, roll = 0) {
  _Z.copy(dir).normalize();
  _X.crossVectors(UP, _Z);
  if (_X.lengthSq() < 1e-6) _X.set(1, 0, 0);
  _X.normalize();
  _Y.crossVectors(_Z, _X).normalize();
  if (roll) {
    _q.setFromAxisAngle(_Z, roll);
    _X.applyQuaternion(_q);
    _Y.applyQuaternion(_q);
  }
}
// wrist target for a wanted gun origin + basis (inverse of gunFromHand for guns: F = Z, S = Y, N = X)
function wristFor(model, kind, origin, out, hs = 1, len = 0.17, adj = null) {
  const g = gripFor(kind, len, adj),
    hp = model.userData.holdPoint;
  out.copy(origin);
  if (hp && hp.lengthSq() > 0)
    out.add(
      _d
        .set(0, 0, 0)
        .addScaledVector(_X, hp.x)
        .addScaledVector(_Y, hp.y)
        .addScaledVector(_Z, hp.z),
    );
  handAxesFor(g.pitch);
  return out
    .addScaledVector(_HZ, -g.a)
    .addScaledVector(_X, -g.b * hs)
    .addScaledVector(_HY, -g.c);
}
const _FL = new THREE.Vector3(),
  _SL = new THREE.Vector3(),
  _W = new THREE.Vector3(),
  _pole = new THREE.Vector3(),
  _lg = new THREE.Vector3(),
  _sm = new WeakMap();
// The solve below rotates bones RELATIVE to their current pose (IK swing, hand orient, head look). It must start from the
// animation pose every call. Characters animated only on some frames (police LOD, far crowd) would otherwise solve on top
// of their own last result and the wrists / hands twist further each frame (REQUESTS.md, Nov 18). So: remember each touched
// bone before (pre) and after (post) the solve; next call, a bone still holding exactly `post` was not re-posed by the
// mixer, and goes back to `pre` first. A bone the mixer did write keeps the fresh animation value.
const SOLVED = [
  'lclav',
  'spine0',
  'spine1',
  'spine2',
  'arm',
  'fore',
  'hand',
  'larm',
  'lfore',
  'lhand',
  'neck',
  'head',
];
function solvedBones(r) {
  if (r.solved) return r.solved;
  const list = [];
  for (const k of SOLVED) if (r[k]) list.push(r[k]);
  for (const side of ['Right', 'Left'])
    for (const f of FING)
      for (let i = 1; i <= 3; i++) {
        const b = r[side + 'Hand' + f + i];
        if (b) list.push(b);
      }
  r.solved = list.map((b) => ({
    b,
    pre: new THREE.Quaternion(),
    post: new THREE.Quaternion(),
    has: false,
  }));
  return r.solved;
}
function restorePose(r) {
  for (const s of solvedBones(r))
    if (s.has && s.b.quaternion.equals(s.post)) s.b.quaternion.copy(s.pre);
}
function snapPre(r) {
  for (const s of solvedBones(r)) s.pre.copy(s.b.quaternion);
}
function snapPost(r) {
  for (const s of solvedBones(r)) {
    s.post.copy(s.b.quaternion);
    s.has = true;
  }
}
// Blade stance for long guns (Nov 20 grip audit): with the chest square to the target the support hand could not reach
// the foregrip of a shouldered rifle (it stopped at the magazine, 0.33 m short) and the stock sat in the chest. The chest
// turns about the vertical, split over Spine1 / Spine2, so the support shoulder comes forward; the sign is found from
// the rig (the support shoulder must move forward), so mirrored rigs turn the right way too.
// the chest's own frame: up (spine -> neck), forward (from the shoulders), inward (toward the body's center)
const _chU = new THREE.Vector3(),
  _chF = new THREE.Vector3(),
  _chL = new THREE.Vector3();
function chestFrame(r, hs) {
  _chU.copy(UP);
  if (r.spine2 && r.neck)
    _chU.subVectors(wp(r.neck, _chF), wp(r.spine2, _chL)).normalize();
  _chL.subVectors(wp(r.larm, _chF), wp(r.arm, _chL)).multiplyScalar(hs);
  _chF.crossVectors(_chL, _chU).normalize();
  if (_chF.dot(_fw) < 0.3)
    _chF.copy(_fw).addScaledVector(_chU, -_fw.dot(_chU)).normalize();
  _chL.crossVectors(_chU, _chF).normalize().multiplyScalar(hs);
}
function bladeStance(r, fw, ang, hs = 1, follow = 0) {
  if (!r.spine1 || !r.spine2 || !r.larm || (!ang && !follow)) return;
  // spread over the whole spine so no single joint folds (Spine 30 %, Spine1 35 %, Spine2 35 %)
  const turn = (a) => {
    if (r.spine0) {
      _q.setFromAxisAngle(UP, a * 0.3);
      rotW(r.spine0, _q.clone());
    }
    _q.setFromAxisAngle(UP, a * (r.spine0 ? 0.35 : 0.45));
    rotW(r.spine1, _q.clone());
    _q.setFromAxisAngle(UP, a * (r.spine0 ? 0.35 : 0.55));
    rotW(r.spine2, _q.clone());
  };
  // which way brings the support shoulder forward (found once per rig)
  if (!r.bladeSign) {
    const before = wp(r.larm, _a).dot(fw);
    turn(0.1);
    r.bladeSign = wp(r.larm, _b).dot(fw) >= before ? 1 : -1;
    turn(-0.1);
  }
  // absolute, not added on top of the animation: the chest is turned TO the stance angle relative to the hips, so a
  // walk's own chest swing (a few degrees each stride) no longer rocks the gun and the support hand (Nov 21)
  const cur = chestYaw(r, fw, hs);
  const want = r.bladeSign * ang + follow;
  const d = THREE.MathUtils.clamp(want - cur, -1.2, 1.2);
  if (Math.abs(d) > 1e-3) turn(d);
}
// limit the horizontal angle of a direction from the body forward, keeping its pitch
function clampYaw(dir, fw, max) {
  const h = Math.hypot(dir.x, dir.z);
  if (h < 1e-6) return dir;
  const f = Math.atan2(fw.x, fw.z),
    y = Math.atan2(dir.x, dir.z);
  const dy = Math.atan2(Math.sin(y - f), Math.cos(y - f));
  if (Math.abs(dy) <= max) return dir;
  const ny = f + Math.sign(dy) * max;
  dir.x = Math.sin(ny) * h;
  dir.z = Math.cos(ny) * h;
  return dir;
}
// Fast aim turn (Nov 21 polish): the camera swings faster than the body turns, so the aim runs up to 0.6 rad off the
// hips (the gun follows it that far, clampYaw). The chest used to keep its blade angle to the hips while the shouldered
// gun pivoted toward the aim: turned toward the gun hand, the stock swung across the chest (6 - 8 cm into the torso);
// turned the other way, the handguard swung out of the support hand's reach (17 cm off). The chest now turns with the
// gun's own yaw off the hips, so the gun keeps its stance angle to the chest; a steady aim straight ahead (yaw 0) keeps
// exactly the stance it had.
function aimFollow(r, o, aiming, fw) {
  if (!HOLD_OPTS.follow || !aiming || !o.aim || !r.hips) return 0;
  wp(r.hips, _a);
  const f = Math.atan2(fw.x, fw.z);
  const y = Math.atan2(o.aim.x - _a.x, o.aim.z - _a.z);
  const dy = Math.atan2(Math.sin(y - f), Math.cos(y - f));
  return THREE.MathUtils.clamp(dy, -0.6, 0.6);
}
// the chest's yaw about the vertical relative to the body forward (rad), from the shoulder line
function chestYaw(r, fw, hs) {
  _b.subVectors(wp(r.larm, _b), wp(r.arm, _a)).multiplyScalar(hs).setY(0);
  if (_b.lengthSq() < 1e-8) return 0;
  _a.crossVectors(_b.normalize(), UP);
  const f = _c.copy(fw).setY(0).normalize();
  return Math.atan2(_d.crossVectors(f, _a).y, f.dot(_a));
}
function applyRecoil(p) {
  if (p.pitch) {
    _q.setFromAxisAngle(_X, -p.pitch);
    _Z.applyQuaternion(_q);
    _Y.applyQuaternion(_q);
  }
  if (p.yaw) {
    _q.setFromAxisAngle(_Y, p.yaw * 0.25);
    _Z.applyQuaternion(_q);
  }
  if (p.roll) {
    _q.setFromAxisAngle(_Z, p.roll * 0.15);
    _Y.applyQuaternion(_q);
  }
  _X.crossVectors(_Y, _Z).normalize();
  _Y.crossVectors(_Z, _X).normalize();
  if (p.back) _O.addScaledVector(_Z, -p.back);
}
// Handgun stance: where the gun sits from the shoulder (inward toward the body's center, drop, reach along the aim) and
// how far down / out the elbows are pulled (IK poles). A character root can ease it (root.userData.aimStance, Nov 21:
// Mari's upper arm crossed the chest at 45 deg and nearly level, which folded the back of her armpit): the gun a bit
// further out and lower, the elbows pulled down instead of out, as in a real two-handed stance. Aim is unchanged: the
// gun's direction is still solved onto the aim point.
const PISTOL_STANCE = {
  inward: 0.16,
  drop: 0.07,
  reach: 0.44,
  poleDown: 0.6,
  poleOut: 0.35,
  supportDown: 0.7,
  longSupportDown: 0.7,
  longSupportIn: 0.3,
  longSupportBack: 0,
  longBlade: 0.85,
};
function pistolStance(root) {
  const ud = root.userData;
  const s = ud.aimStance;
  if (!s) return PISTOL_STANCE;
  // merged once per stance object (no allocation per frame)
  if (ud.__aimStanceSrc !== s) {
    ud.__aimStanceSrc = s;
    ud.__aimStance = { ...PISTOL_STANCE, ...s };
  }
  return ud.__aimStance;
}
// the character's grip seat (root.userData.gripAdjust) for this frame: flagged when aiming, so a separate aim seat
// (gripAdjust.pistolAim) is used then. Nov 21: Mari's two-handed stance sat the gun ~5 cm high in her fist
function gripSeat(root, aiming) {
  const g = root.userData.gripAdjust;
  if (!g) return null;
  const ud = root.userData;
  if (ud.__gripSeatSrc !== g) {
    ud.__gripSeatSrc = g;
    ud.__gripSeatAim = { ...g, aiming: true };
  }
  return aiming ? ud.__gripSeatAim : g;
}
// main entry. Returns true when the model was placed.
export function holdWeapon(model, root, o = {}) {
  const r = rigOf(root);
  if (!r || !r.ok || !model) return false;
  restorePose(r);
  snapPre(r);
  try {
    return solveHold(model, root, r, o);
  } finally {
    snapPost(r);
  }
}
function solveHold(model, root, r, o) {
  r.fused = !!root.userData.fusedFingers;
  const ud = model.userData,
    kind = ud.hold || 'pistol';
  root.updateMatrixWorld(true);
  // body forward: the feet point forward (toes); shoulders give a fallback and tell whether the rig names its sides
  // mirrored (then the 'Right' arm is the anatomical left one and every side-dependent offset flips)
  if (r.hipsFwd) {
    r.hips.getWorldQuaternion(_q);
    _fw.copy(r.hipsFwd).applyQuaternion(_q).setY(0);
  } else {
    wp(r.larm, _a);
    wp(r.arm, _b);
    _fw.crossVectors(_a.sub(_b), UP).setY(0);
    if (r.mirror) _fw.negate();
  }
  if (_fw.lengthSq() < 1e-6) {
    root.getWorldQuaternion(_q);
    _fw.set(0, 0, 1).applyQuaternion(_q).setY(0);
  }
  _fw.normalize();
  const hs = r.mirror ? -1 : 1;
  _lf.crossVectors(UP, _fw).normalize().multiplyScalar(hs); // from the gun arm toward the body's center
  const aiming = !!o.aim && kind !== 'melee',
    lowReady = !aiming && kind === 'long' && !o.free;
  const reload = !!o.reload && kind !== 'melee';
  if (aiming || lowReady || reload) {
    // Nov 21: 0.85 rad (49 deg) aiming, the stance that lets the support hand reach a rifle's handguard midpoint
    // with a bent elbow (0.45 left the hand at the magazine well, 0.17 m short)
    // eased in and out like the gun itself (a snapped stance turned the chest into the still-moving gun)
    // aimStance.longBlade: a deeper blade for a shorter reach (the support shoulder comes further forward)
    const bladeT =
      kind === 'long' && !reload
        ? aiming
          ? pistolStance(root).longBlade
          : 0.2
        : 0;
    r.blade =
      (r.blade ?? bladeT) +
      (bladeT - (r.blade ?? bladeT)) * Math.min(1, (o.dt ?? 0.016) * 10);
    if (kind === 'long' && !reload)
      bladeStance(r, _fw, r.blade, hs, aimFollow(r, o, aiming, _fw));
    wp(r.arm, _sh);
    let dir;
    if (reload) {
      dir = _e
        .copy(_fw)
        .multiplyScalar(0.85)
        .addScaledVector(_lf, kind === 'long' ? 0.5 : 0.25)
        .addScaledVector(UP, 0.25)
        .normalize();
      basisFrom(dir, kind === 'long' ? -0.6 : -0.35);
      _O.copy(_sh)
        .addScaledVector(_lf, kind === 'long' ? 0.12 : 0.16)
        .addScaledVector(_fw, 0.3)
        .addScaledVector(UP, -0.24);
    } else if (aiming) {
      // first guess from the shoulder, then aim from the muzzle area so the barrel converges on the crosshair point
      dir = _e.subVectors(o.aim, _sh).normalize();
      // a fast camera turn can run ahead of the body: the gun follows at most 0.6 rad off the body's facing (the
      // bullets still go where the crosshair is), so it never swings across the chest (Nov 21)
      clampYaw(dir, _fw, 0.6);
      for (let it = 0; it < 2; it++) {
        basisFrom(dir);
        if (kind === 'long') {
          const bt = ud.butt || _a.set(0, 0.03, -0.25);
          // the butt in the shoulder pocket: just inside and in front of the arm joint (Nov 20: 0.075 / 0.03 put
          // the receiver 10 cm into the chest)
          // ... measured from the chest itself, which a walk twists a few degrees each stride (Nov 21)
          chestFrame(r, hs);
          _O.copy(_sh)
            .addScaledVector(_chL, 0.04)
            .addScaledVector(_chF, 0.12)
            .addScaledVector(_chU, -0.035)
            .addScaledVector(_X, -bt.x)
            .addScaledVector(_Y, -bt.y)
            .addScaledVector(_Z, -bt.z);
          _O.addScaledVector(_Y, -(ud.sightLine ? ud.sightLine.y * 0.25 : 0));
        } else
          _O.copy(_sh)
            .addScaledVector(_lf, pistolStance(root).inward)
            .addScaledVector(UP, -pistolStance(root).drop)
            .addScaledVector(dir, pistolStance(root).reach);
        dir = _e
          .subVectors(
            o.aim,
            _a
              .copy(_O)
              .addScaledVector(_Y, ud.sightLine ? ud.sightLine.y : 0.05),
          )
          .normalize();
        clampYaw(dir, _fw, 0.6);
      }
      basisFrom(dir);
    } else {
      // low ready, the stock kept in the shoulder pocket and the muzzle pitched down 40 deg and a little inward (Nov 21:
      // with the stock off the shoulder it ran under the armpit or across the chest, 9 - 11 cm inside the body). Built
      // in the chest's own frame (spine -> neck), so a run's forward lean carries the gun with the body
      const cu = _c.copy(UP);
      if (r.spine2 && r.neck) {
        wp(r.neck, _a);
        wp(r.spine2, _b);
        cu.subVectors(_a, _b).normalize();
      }
      // forward and inward from the chest itself (the shoulders), not the hips: a walk twists the chest a few
      // degrees each stride and a hip-based frame turned the gun into it (11 cm walking)
      const lat = _b
        .copy(wp(r.larm, _lat))
        .sub(wp(r.arm, _a))
        .multiplyScalar(hs);
      const cf = _d.crossVectors(lat, cu).normalize();
      if (cf.dot(_fw) < 0.3)
        cf.copy(_fw).addScaledVector(cu, -_fw.dot(cu)).normalize();
      const cl = _lat.crossVectors(cu, cf).normalize().multiplyScalar(hs);
      dir = _e
        .copy(cf)
        .multiplyScalar(Math.cos(0.7))
        .addScaledVector(cl, 0.18)
        .addScaledVector(cu, -Math.sin(0.7))
        .normalize();
      basisFrom(dir);
      const bt = ud.butt || _a.set(0, 0.03, -0.25);
      _O.copy(_sh)
        .addScaledVector(cl, 0.04)
        .addScaledVector(cf, 0.08)
        .addScaledVector(cu, -0.035)
        .addScaledVector(_X, -bt.x)
        .addScaledVector(_Y, -bt.y)
        .addScaledVector(_Z, -bt.z);
    }
    // smooth pose changes (aim in / out, reload) in the character's own frame: smoothed in world space, the gun
    // trailed a moving body by speed / rate (0.35 m behind a running Nico, the stock through his back; Nov 20 audit)
    let s = _sm.get(model);
    const dt = o.dt ?? 0.016;
    root.getWorldQuaternion(_rq);
    _rqi.copy(_rq).invert();
    _lo.copy(_O);
    root.worldToLocal(_lo);
    _lz.copy(_Z).applyQuaternion(_rqi);
    _ly.copy(_Y).applyQuaternion(_rqi);
    if (!s) {
      s = { o: _lo.clone(), z: _lz.clone(), y: _ly.clone(), t: 0 };
      _sm.set(model, s);
    }
    const k =
      s.t < (o.time ?? 0) - 0.25 ? 1 : 1 - Math.exp(-dt * (aiming ? 22 : 12));
    s.t = o.time ?? 0;
    s.o.lerp(_lo, k);
    s.z.lerp(_lz, k).normalize();
    s.y.lerp(_ly, k);
    s.y.addScaledVector(s.z, -s.y.dot(s.z)).normalize();
    _O.copy(s.o);
    root.localToWorld(_O);
    _Z.copy(s.z).applyQuaternion(_rq);
    _Y.copy(s.y).applyQuaternion(_rq);
    _X.crossVectors(_Y, _Z).normalize();
    // visual recoil (combat/recoil.js springs) on top of the smoothed pose, so the snap is never filtered away: the
    // gun pivots about its grip (muzzle up, a little yaw and roll) and slides back toward the shoulder; the arms follow
    if (o.recoilPose && !reload) applyRecoil(o.recoilPose);
    // right arm to the grip, hand aligned with the gun
    wristFor(
      model,
      kind,
      _O,
      _W,
      hs,
      frame(r, 'R', FR).len,
      gripSeat(root, true),
    );
    wp(r.fore, _pole);
    const ps = kind === 'long' ? PISTOL_STANCE : pistolStance(root);
    _pole
      .copy(_sh)
      .addScaledVector(UP, -ps.poleDown)
      .addScaledVector(_lf, -ps.poleOut)
      .addScaledVector(_fw, -0.1);
    ik2(r.arm, r.fore, r.hand, _W, _pole);
    orientHand(r, 'R', _HZ, _HY);
  } else _sm.delete(model);
  // place the weapon from the (possibly IK'd) right hand
  frame(r, 'R', FR);
  gunFromHand(model, kind, FR, _pose, gripSeat(root, aiming));
  if (aiming || lowReady || reload) {
    _m.makeBasis(_X, _Y, _Z);
    _pose.quaternion.setFromRotationMatrix(_m);
  }
  model.position.copy(_pose.position);
  model.quaternion.copy(_pose.quaternion);
  model.updateMatrixWorld(true);
  // trigger hand: fingers closed around the grip, the index on the trigger when aiming, along the frame otherwise
  const gp = gripPart(model, kind);
  if (
    !gripFit(
      r,
      'R',
      model,
      gp,
      // fused fingers (root.userData.fusedFingers, Mari's scan): the index wraps with the others, since straightening
      // it alone along the frame or onto the trigger split the skin between it and the middle finger
      kind === 'melee' || root.userData.fusedFingers || r.blendR
        ? 'wrap'
        : aiming
          ? 'trigger'
          : 'frame',
      o.time ?? 0,
    )
  )
    curl(
      r,
      'R',
      kind === 'melee'
        ? CURL.meleeR
        : kind === 'long'
          ? CURL.longR
          : CURL.pistolR,
    );
  // support hand
  if (r.lok && (aiming || lowReady || reload) && o.support !== false) {
    const two = ud.twoHand || kind === 'long';
    if (reload) {
      const bb = ud.bbox;
      _lg.set(
        0.0,
        bb ? bb.min[1] + 0.02 : -0.1,
        kind === 'long' ? 0.13 : -0.01,
      );
      model.localToWorld(_lg);
      _W.copy(_lg)
        .addScaledVector(_Y, -0.05)
        .addScaledVector(_Z, -0.04)
        .addScaledVector(_X, 0.03 * hs);
      wp(r.larm, _a);
      _pole.copy(_a).addScaledVector(UP, -0.6).addScaledVector(_lf, 0.4);
      ik2(r.larm, r.lfore, r.lhand, _W, _pole);
      orientHand(r, 'L', _FL.copy(UP), _SL.copy(_Z));
    } else if (two && ud.leftGrip && ud.supportStyle === 'post') {
      // a vertical post (an SMG's forward magazine, a rifle's vertical foregrip): the support hand holds it the way
      // the shooting hand holds the pistol grip: knuckle line along the barrel, index on top, palm against the near
      // side, the wrist behind it (gripFor's pistol seat, mirrored); the fingers close around it (gripFit)
      _lg.copy(ud.leftGrip);
      model.localToWorld(_lg);
      const Fl = _FL.copy(_Z);
      const gs = gripFor('pistol', frame(r, 'L', FL).len);
      _W.copy(_lg)
        .addScaledVector(_Z, -gs.a)
        .addScaledVector(_X, gs.b * hs)
        .addScaledVector(_Y, -gs.c);
      wp(r.larm, _c);
      _pole.copy(_c).addScaledVector(UP, -0.7).addScaledVector(_lf, 0.3);
      ik2(r.larm, r.lfore, r.lhand, _W, _pole);
      orientHand(r, 'L', Fl, _SL.copy(_Y));
    } else if (two && ud.leftGrip) {
      // under the handguard: palm up against its underside, fingers across to the far side (they close up around
      // it, gripFit), thumb along the near side. The palm center sits one handguard radius plus the palm's thickness
      // below the bore line (Nov 21: the old target put the palm inside the handguard and the IK left it hanging below)
      _lg.copy(ud.leftGrip);
      // aimStance.longSupportBack (m): the support hand further back on the handguard, toward the receiver, for a
      // shorter reach (Mari's hand stopped short at the magazine)
      _lg.z -= pistolStance(root).longSupportBack;
      model.localToWorld(_lg);
      const part = supportPart(model, kind, ud);
      const Fl = _FL.copy(_X).multiplyScalar(-hs);
      // the knuckles under the far edge of the handguard, the wrist one hand-length back from them (measured on the
      // rig: wrist -> middle knuckle). A fixed 5 cm put a long hand's knuckles 9 cm past the far side, so the fingers
      // closed on air under the gun and the hand read as open (Nov 21 review)
      const handLen = frame(r, 'L', FL).len || 0.1;
      _W.copy(_lg)
        .addScaledVector(Fl, part.r * 0.8)
        .addScaledVector(_Y, -(part.r + 0.015))
        .addScaledVector(Fl, -handLen);
      // only for a long gun being aimed: at low ready or on any other gun the swing pulled the collarbone down and back
      // out of the relaxed shoulder line (Nov 21, Mari's shoulders)
      if (aiming && kind === 'long') reachWithClavicle(r, _W);
      wp(r.larm, _c);
      // the support elbow under the handguard (aimStance.longSupportDown / longSupportIn: Mari's sits lower and closer
      // in, as in a real rifle hold, so her raised arm folds the armpit less)
      const ls = pistolStance(root);
      _pole
        .copy(_c)
        .addScaledVector(UP, -ls.longSupportDown)
        .addScaledVector(_lf, ls.longSupportIn);
      ik2(r.larm, r.lfore, r.lhand, _W, _pole);
      orientHand(r, 'L', Fl, _SL.copy(_Z));
    } else {
      // two-handed handgun grip: the support palm cups the front / left of the shooting fist, thumb forward along the frame
      const Fl = _FL
        .copy(_X)
        .multiplyScalar(-0.85 * hs)
        .addScaledVector(_Z, 0.4)
        .normalize();
      const Nl =
        hs > 0
          ? _lg.crossVectors(Fl, _Y).normalize()
          : _lg.crossVectors(_Y, Fl).normalize();
      // fused fingers (Mari): the support palm 2 cm higher, up against the shooting fist instead of under it
      _W.set(0.022 * hs, r.fused ? -0.025 : -0.045, 0.03);
      model.localToWorld(_W);
      _W.addScaledVector(Fl, -0.06).addScaledVector(Nl, -0.02);
      wp(r.larm, _c);
      _pole
        .copy(_c)
        .addScaledVector(UP, -pistolStance(root).supportDown)
        .addScaledVector(_lf, 0.25);
      ik2(r.larm, r.lfore, r.lhand, _W, _pole);
      orientHand(r, 'L', Fl, _SL.copy(_Y));
    }
    const fitted =
      !reload &&
      gripFit(r, 'L', model, supportPart(model, kind, ud), 'wrap', o.time ?? 0);
    if (!fitted)
      curl(
        r,
        'L',
        two && ud.leftGrip && !reload ? CURL.supportLongL : CURL.supportL,
      );
  } else if (r.lok) relax(r, 'L');
  if (aiming && o.look !== false)
    lookAlong(r, o.aim, kind === 'long' ? 0.12 : 0.07, _fw);
  r.curled = true;
  return true;
}

// Something held that is not a gun (Nov 25: the robbery's cash bag): the fingers close around a capsule
// part = { a, b, r } in the object's own frame, fitted the way a gun grip is (gripFit). Call every frame after the
// animation; releaseHands(root) when the object is let go.
export function gripObject(root, obj, part, side = 'R', time = 0) {
  const r = rigOf(root);
  if (!r || !r.ok || (side === 'L' && !r.lok)) return false;
  r.fused = !!root.userData.fusedFingers;
  // not marked curled: the weapon code releases curled hands every frame it holds no gun, which would undo this
  return gripFit(r, side, obj, part, 'wrap', time);
}

// a point in a hand's frame (m: along the hand from the wrist, out of the palm, toward the index side) in world space,
// and the hand's index-side axis (for lining an object's bar up across the palm). null when the rig has no hand.
export function handPoint(root, side, f, n, s, out, sOut = null) {
  const r = rigOf(root);
  if (!r || !r.ok || (side === 'L' && !r.lok)) return null;
  const fr = frame(r, side, side === 'R' ? FR : FL);
  out
    .copy(fr.o)
    .addScaledVector(fr.F, f)
    .addScaledVector(fr.N, n)
    .addScaledVector(fr.S, s);
  if (sOut) sOut.copy(fr.S);
  return out;
}

// debugging aid (tests): right-hand frame vs. the held model's axes, and the grip offset in the model frame
export function holdDebug(root, model) {
  const r = rigOf(root);
  if (!r || !r.ok || !model) return null;
  frame(r, 'R', FR);
  model.updateMatrixWorld(true);
  const e = model.matrixWorld.elements,
    X = new THREE.Vector3(e[0], e[1], e[2]).normalize(),
    Y = new THREE.Vector3(e[4], e[5], e[6]).normalize(),
    Z = new THREE.Vector3(e[8], e[9], e[10]).normalize();
  const d = new THREE.Vector3()
    .setFromMatrixPosition(model.matrixWorld)
    .sub(FR.o);
  const f = (v) => +v.toFixed(3);
  return {
    fingers: r.fingersR,
    F_Z: f(FR.F.dot(Z)),
    S_Y: f(FR.S.dot(Y)),
    N_X: f(FR.N.dot(X)),
    off: [f(d.dot(X)), f(d.dot(Y)), f(d.dot(Z))],
    len: f(FR.len),
  };
}
// debugging aid (tests): the hand frame as world vectors { o, F, S, N } and how the rig was read
export function handFrame(root, side = 'R') {
  const r = rigOf(root);
  if (!r || !r.ok) return null;
  const f = frame(r, side, mkFrame());
  return {
    o: f.o.toArray(),
    F: f.F.toArray(),
    S: f.S.toArray(),
    N: f.N.toArray(),
    fingers: side === 'R' ? r.fingersR : r.fingersL,
    ax: (side === 'R' ? r.axR : r.axL)?.dbg || null,
  };
}

// Hands up (surrender, robbery victims): both wrists above the shoulders, elbows out, palms forward. k = 0..1 blend from
// the animated pose. Call after the animation update (the police code does, from gameplay.update).
const _rw = new THREE.Vector3(),
  _rt = new THREE.Vector3(),
  _rp = new THREE.Vector3(),
  _rs = new THREE.Vector3(),
  _rf = new THREE.Vector3(),
  _rl = new THREE.Vector3();
export function raiseHands(root, k = 1) {
  const r = rigOf(root);
  if (!r || !r.ok || !r.lok || k <= 0.001) return false;
  root.updateMatrixWorld(true);
  if (r.hipsFwd) {
    r.hips.getWorldQuaternion(_q);
    _rf.copy(r.hipsFwd).applyQuaternion(_q).setY(0);
  } else {
    root.getWorldQuaternion(_q);
    _rf.set(0, 0, 1).applyQuaternion(_q).setY(0);
  }
  if (_rf.lengthSq() < 1e-6) _rf.set(0, 0, 1);
  _rf.normalize();
  _rl.crossVectors(UP, _rf).normalize(); // toward the character's left
  const hs = r.mirror ? -1 : 1;
  for (const side of ['R', 'L']) {
    const arm = side === 'R' ? r.arm : r.larm,
      fore = side === 'R' ? r.fore : r.lfore,
      hand = side === 'R' ? r.hand : r.lhand;
    const out = (side === 'R' ? -1 : 1) * hs; // anatomical outward direction along _rl
    wp(arm, _rs);
    wp(hand, _rw);
    _rt
      .copy(_rs)
      .addScaledVector(UP, 0.4)
      .addScaledVector(_rl, out * 0.2)
      .addScaledVector(_rf, 0.06);
    _rt.lerp(_rw, 1 - k);
    _rp
      .copy(_rs)
      .addScaledVector(_rl, out * 0.7)
      .addScaledVector(UP, -0.05)
      .addScaledVector(_rf, -0.1);
    ik2(arm, fore, hand, _rt, _rp);
    if (k > 0.35) {
      // fingers up, palm toward the front: right N = S x F, left N = F x S
      if ((side === 'R') !== !!r.mirror) _rs.crossVectors(UP, _rf);
      else _rs.crossVectors(_rf, UP);
      orientHand(r, side, UP, _rs);
    }
    relax(r, side);
  }
  return true;
}

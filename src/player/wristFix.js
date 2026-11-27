// Southline: wrists that bend at the wrist (Nov 21; user: "their wrists bend a little before the wrist, so it always
// looks like their wrists are broken", seen on the player, people and police holding guns).
//
// The Tripo auto-rigs put the Hand joint up the forearm: on Nico it sits 6-7 cm short of the wrist crease (Hand to
// Middle1 is 17.6 cm, a real palm is about 10.5 cm), and their skin weights blend forearm into hand over a band as
// wide as 20 cm around that joint. Every hand turn (aiming, gripping a gun) then pivots in the middle of the forearm
// and smears along it. Mixamo rigs (the street peds) are correct and are left alone.
//
// fixWrists(root), once per character (idempotent, shared geometry / bind matrices are fixed once):
//  1. the Hand joint moves down the forearm line to the anatomical wrist (bind and rest pose alike: the joint's rest
//     offset, its children's offsets and its inverse bind matrix; clips key only rotations below the hips, so every
//     animation keeps working), with the palm sized from the forearm (a palm is about 0.40 of the elbow-to-wrist length);
//  2. the forearm-to-hand skin blend is narrowed to a 3 cm band just behind the new joint (the wrist crease).
// '?wristfix=0' = the old rigs.
import * as THREE from 'three';

const OFF =
  typeof location !== 'undefined' && /[?&]wristfix=0\b/.test(location.search);
const PALM_K = 0.4; // palm (wrist crease to middle knuckle) / forearm (elbow to wrist)
const done = new WeakSet(); // bones, inverse bind matrices, geometries already fixed
const arms = new WeakMap(); // fixed inverse bind of a hand -> its measure (clones share the bind matrices)
const _v = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _m3 = new THREE.Matrix3();

const smooth = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bindPos = (sk, i, out) =>
  out.setFromMatrixPosition(_m.copy(sk.boneInverses[i]).invert());

/** per arm: { hand bone, shift (bind world units, along the forearm), axis, new wrist (bind), palm } or null */
function measureArm(mesh, side) {
  const sk = mesh.skeleton,
    B = sk.bones;
  const idx = (s) => B.findIndex((b) => b.name.endsWith(side + s));
  const fa = idx('ForeArm'),
    h = idx('Hand'),
    m1 = idx('HandMiddle1');
  if (fa < 0 || h < 0 || m1 < 0) return null;
  // a clone of a fixed character (bone userData is copied, bind matrices may be copied too): already done
  if (B[h].userData.wristFixed && !arms.has(sk.boneInverses[h])) return null;
  const cached = arms.get(sk.boneInverses[h]);
  if (cached) return { ...cached, bone: B[h], fore: B[fa] };
  const E = bindPos(sk, fa, new THREE.Vector3()),
    H = bindPos(sk, h, new THREE.Vector3()),
    M = bindPos(sk, m1, new THREE.Vector3());
  const fl = E.distanceTo(H),
    hm = M.distanceTo(H);
  if (fl < 1e-4) return null;
  // the wrist where palm = PALM_K * forearm: hm - s = PALM_K * (fl + s)
  let shift = (hm - PALM_K * fl) / (1 + PALM_K);
  const palm = hm - shift;
  if (shift < 0.12 * palm) return null; // close enough (Mixamo rigs)
  shift = Math.min(shift, 0.5 * hm);
  const axis = H.clone().sub(E).normalize();
  return {
    bone: B[h],
    fore: B[fa],
    shift,
    axis,
    wrist: H.clone().addScaledVector(axis, shift),
    palm: hm - shift,
  };
}

function moveJoint(meshes, arm) {
  const { bone, fore, axis, shift } = arm;
  const dW = axis.clone().multiplyScalar(shift);
  // inverse bind of the hand in every skeleton that skins with it (LODs, clones may share or copy them)
  for (const m of meshes) {
    const i = m.skeleton.bones.indexOf(bone);
    if (i < 0) continue;
    const inv = m.skeleton.boneInverses[i];
    if (done.has(inv)) continue;
    done.add(inv);
    inv.multiply(_m.makeTranslation(-dW.x, -dW.y, -dW.z));
    arms.set(inv, arm);
  }
  if (done.has(bone)) return;
  done.add(bone);
  bone.userData.wristFixed = true;
  // the joint's rest offset in the forearm frame, for the old and the new wrist: a clone of an already fixed
  // character carries the new offset already
  const sk = meshes.find((m) => m.skeleton.bones.includes(bone)).skeleton;
  const fi = sk.bones.indexOf(fore);
  const finv = sk.boneInverses[fi];
  const pNew = arm.wrist.clone().applyMatrix4(finv),
    pOld = arm.wrist.clone().sub(dW).applyMatrix4(finv);
  if (bone.position.distanceTo(pNew) <= bone.position.distanceTo(pOld)) return;
  const dFore = pNew.sub(pOld);
  // the hand's children keep their places: the same offset in the hand's own (old) bind frame
  const hinv = _m
    .copy(sk.boneInverses[sk.bones.indexOf(bone)])
    .multiply(new THREE.Matrix4().makeTranslation(dW.x, dW.y, dW.z));
  const dHand = dW.clone().applyMatrix3(_m3.setFromMatrix4(hinv));
  bone.position.add(dFore);
  for (const c of bone.children) c.position.sub(dHand);
  bone.updateMatrixWorld(true);
}

// forearm-to-hand blend narrowed to [-0.2, +0.1] palm around the new joint; other bones' shares untouched
function reweight(mesh, arm) {
  const g = mesh.geometry,
    sk = mesh.skeleton;
  const key = g.attributes.skinWeight;
  if (!key || done.has(key)) return;
  done.add(key);
  const fa = sk.bones.indexOf(arm.fore),
    h = sk.bones.indexOf(arm.bone);
  if (fa < 0 || h < 0) return;
  const handSet = new Set();
  sk.bones.forEach((b, i) => {
    for (let p = b; p; p = p.parent)
      if (p === arm.bone) {
        handSet.add(i);
        break;
      }
  });
  const pos = g.attributes.position,
    si = g.attributes.skinIndex,
    sw = g.attributes.skinWeight;
  const lo = -0.2 * arm.palm,
    hi = 0.1 * arm.palm;
  const I = [0, 0, 0, 0],
    W = [0, 0, 0, 0];
  let changed = 0;
  for (let k = 0; k < pos.count; k++) {
    let wh = 0,
      wa = 0,
      tot = 0;
    for (let j = 0; j < 4; j++) {
      I[j] = si.getComponent(k, j);
      W[j] = sw.getComponent(k, j);
      tot += W[j];
      if (handSet.has(I[j])) wh += W[j];
      else if (I[j] === fa) wa += W[j];
    }
    const T = wh + wa;
    if (T < 0.999 * tot || T <= 0) continue; // the elbow / anything with other bones: as is
    _v.fromBufferAttribute(pos, k).applyMatrix4(mesh.bindMatrix).sub(arm.wrist);
    const s = smooth(lo, hi, _v.dot(arm.axis));
    if (Math.abs(s * T - wh) < 1e-3) continue;
    // new shares: hand set scaled to s*T (all to the hand joint if it had none), forearm (1-s)*T
    const map = new Map();
    for (let j = 0; j < 4; j++) {
      if (W[j] <= 0) continue;
      if (handSet.has(I[j]))
        map.set(
          I[j],
          (map.get(I[j]) || 0) + (wh > 1e-4 ? (W[j] * s * T) / wh : 0),
        );
    }
    if (wh <= 1e-4 && s > 0) map.set(h, s * T);
    if (s < 1) map.set(fa, (1 - s) * T);
    const list = [...map]
      .filter((e) => e[1] > 1e-4)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const sum = list.reduce((a, e) => a + e[1], 0) || 1;
    for (let j = 0; j < 4; j++) {
      si.setComponent(k, j, list[j] ? list[j][0] : 0);
      sw.setComponent(k, j, list[j] ? list[j][1] / sum : 0);
    }
    changed++;
  }
  if (changed) {
    si.needsUpdate = true;
    sw.needsUpdate = true;
  }
}

/** move the Hand joints of a character to its wrists and sharpen the wrist skin blend (see the header) */
export function fixWrists(root) {
  if (OFF || !root || root.userData.__wristFix)
    return root?.userData.__wristFix;
  const meshes = [];
  root.traverse((o) => o.isSkinnedMesh && o.skeleton && meshes.push(o));
  if (!meshes.length) return null;
  meshes.sort(
    (a, b) =>
      b.geometry.attributes.position.count -
      a.geometry.attributes.position.count,
  );
  const out = {};
  for (const side of ['Right', 'Left']) {
    const arm = measureArm(meshes[0], side);
    if (!arm) continue;
    moveJoint(meshes, arm);
    for (const m of meshes)
      if (m.skeleton.bones.includes(arm.bone)) reweight(m, arm);
    out[side] = { shift: +arm.shift.toFixed(4), palm: +arm.palm.toFixed(4) };
  }
  Object.defineProperty(root.userData, '__wristFix', {
    value: out,
    enumerable: false,
    configurable: true,
  });
  return out;
}

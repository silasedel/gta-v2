// Arm-to-body fit (Nov 20 overnight; lead: guards' crossed arms clip into the torso, a bouncer's hands float in front
// of his chest). The pose clips are authored as joint angles for an average build, so on a broad chest crossed
// forearms sink in, and on a slim one they hang in the air. Per body, the torso's front surface is measured once from
// the rest mesh (slices along the spine in the Spine2 and Hips bone frames: front depth and half width, clothes and
// belt kit included). Each frame, for people near the camera, the elbow, forearm, wrist and hand of each arm are
// checked against that surface: an arm that is inside swings forward from the shoulder until it clears, and in
// contact poses (arms crossed, hands clasped at the belt, radio check) an arm that floats swings back until the
// forearm rests on the body. Runs after the mixer, before the head look-at.
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _mi = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _ax = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _qw = new THREE.Quaternion();
const SLICE = 0.03; // slice height (m)
const MARGIN = 0.015; // gap kept between sleeve and shirt (m)
const profiles = new WeakMap(); // geometry -> torso profile

/** front depth / half width of the torso per slice, in the frame of `bone` (its rest pose); y along the bone */
function measure(mesh, bone, y0, y1) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const sk = mesh.skeleton;
  const bi = sk.bones.indexOf(bone);
  if (bi < 0) return null;
  // mesh space -> the bone's rest frame
  _m.copy(sk.boneInverses[bi]).multiply(mesh.bindMatrix);
  // the body's forward (+Z) and lateral (+X) axes of the mesh, seen in that frame
  _mi.copy(_m).setPosition(0, 0, 0);
  const fwd = new THREE.Vector3(0, 0, 1).applyMatrix4(_mi).normalize();
  const lat = new THREE.Vector3(1, 0, 0).applyMatrix4(_mi).normalize();
  const n = Math.ceil((y1 - y0) / SLICE);
  const D = new Float32Array(n).fill(-1);
  const W = new Float32Array(n).fill(0);
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i).applyMatrix4(_m);
    const k = Math.floor((_p.y - y0) / SLICE);
    if (k < 0 || k >= n) continue;
    const l = _p.dot(lat);
    const f = _p.dot(fwd);
    if (Math.abs(l) < 0.09 && f > D[k]) D[k] = f;
    // half width from the front half only (arms in the rest T-pose lie along the lateral axis at shoulder height)
    if (f > -0.02 && Math.abs(l) < 0.32 && Math.abs(l) > W[k])
      W[k] = Math.abs(l);
  }
  return { y0, n, D, W, fwd, lat };
}

/** the torso profile of a body (cached per geometry), or null when the rig lacks the bones */
export function torsoProfile(mesh, bones) {
  if (!mesh?.isSkinnedMesh || !bones.Spine2 || !bones.Hips) return null;
  let P = profiles.get(mesh.geometry);
  if (P === undefined) {
    try {
      P = {
        chest: measure(mesh, bones.Spine2, -0.26, 0.1),
        pelvis: measure(mesh, bones.Hips, -0.12, 0.24),
      };
      if (!P.chest || !P.pelvis) P = null;
    } catch (e) {
      P = null;
    }
    profiles.set(mesh.geometry, P);
  }
  return P;
}

/** signed clearance of world point w from the torso surface (negative = inside), or null when not in front */
function clearance(P, w, chestBone, hipBone, scale) {
  for (const [prof, bone] of [
    [P.chest, chestBone],
    [P.pelvis, hipBone],
  ]) {
    _mi.copy(bone.matrixWorld).invert();
    _p.copy(w).applyMatrix4(_mi); // (the bone's world matrix carries the body scale: this is rest units)
    const k = Math.floor((_p.y - prof.y0) / SLICE);
    if (k < 0 || k >= prof.n || prof.D[k] < 0) continue;
    const l = _p.dot(prof.lat);
    const f = _p.dot(prof.fwd);
    const hw = prof.W[k];
    if (Math.abs(l) > hw * 0.92 || f < -0.03) return null; // beside or behind the body: not this check
    const front = prof.D[k] * Math.sqrt(Math.max(0, 1 - (l / hw) ** 2));
    return (f - front) * scale;
  }
  return null;
}

const ARM_PTS = [
  ['ForeArm', 0],
  ['ForeArm', 0.5],
  ['Hand', 0],
  ['Hand', 0.6],
];
/** the smallest clearance of one arm (world points along elbow, forearm, wrist and hand) */
function armClearance(P, bones, side, scale) {
  let best = Infinity;
  for (const [n, t] of ARM_PTS) {
    const b = bones[side + n];
    if (!b) continue;
    b.getWorldPosition(_a);
    if (t > 0) {
      const c = b.children.find((x) => x.isBone);
      if (c) {
        c.getWorldPosition(_b);
        _a.lerp(_b, t);
      } else continue;
    }
    const c = clearance(P, _a, bones.Spine2, bones.Hips, scale);
    if (c !== null && c < best) best = c;
  }
  return best;
}

/** swing the upper arm about the body's lateral axis (world) by ang radians, children follow */
// mode 'swing': the upper arm about the body's left-right axis (elbow forward, and up with it);
// mode 'protract': the collarbone about the spine's axis (the whole arm comes forward level: folded forearms clear a
// chest or a bust without being lifted toward the chin)
let MODE = 'swing';
function swing(bones, side, ang) {
  const protract = MODE === 'protract' && bones[side + 'Shoulder'];
  const arm = protract ? bones[side + 'Shoulder'] : bones[side + 'Arm'];
  if (protract) _ax.set(0, 1, 0).transformDirection(bones.Spine2.matrixWorld);
  else _ax.set(1, 0, 0).transformDirection(bones.Spine2.matrixWorld);
  _qw.setFromAxisAngle(_ax, ang);
  arm.parent.getWorldQuaternion(_qp);
  arm.getWorldQuaternion(_q);
  _q.premultiply(_qw);
  arm.quaternion.copy(_qp.invert().multiply(_q));
  arm.updateMatrixWorld(true);
}

/**
 * Fit both arms to the torso. contact: also close a gap (arms resting on the body). Returns the largest swing (deg).
 * scale = the character's world scale (holder x root).
 */
export function fitArms(
  P,
  bones,
  scale,
  contact,
  maxSwing = 0.6,
  mode = 'swing',
) {
  MODE = mode;
  let most = 0;
  for (const side of ['Left', 'Right']) {
    if (!bones[side + 'Arm']) continue;
    let c = armClearance(P, bones, side, scale);
    if (c === Infinity) continue;
    const want = MARGIN * scale;
    if (c >= want && !(contact && c > want + 0.03 * scale)) continue;
    // a small swing probe tells which way moves the arm off the body; then a few secant steps to the target
    const sign = (() => {
      swing(bones, side, 0.05);
      const c1 = armClearance(P, bones, side, scale);
      swing(bones, side, -0.05);
      return c1 > c ? 1 : -1;
    })();
    let total = 0;
    for (let it = 0; it < 4; it++) {
      const err = want - c; // > 0: needs to move out, < 0: may move in
      if (Math.abs(err) < 0.004 * scale) break;
      const step = THREE.MathUtils.clamp(err * 2.2, -0.12, 0.25) * sign;
      if (Math.abs(total + step) > maxSwing) break; // at most ~35 degrees (less for captured takes)
      swing(bones, side, step);
      total += step;
      const c2 = armClearance(P, bones, side, scale);
      if (c2 === Infinity) break;
      c = c2;
    }
    most = Math.max(most, Math.abs(total) * THREE.MathUtils.RAD2DEG);
  }
  return most;
}

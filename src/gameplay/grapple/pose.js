// GRAPPLE poses: procedural layers on top of whatever clip a character plays, applied in the late pass (after every
// animation update, right before the frame renders). Hands are placed with two-bone IK on the other body's real
// bones (collar, shoulders, upper arms, forearms), so contact follows both skeletons and their sizes.
// When Mixamo grapple clips arrive (docs/v2/briefs/WANTED_FROM_USER.md) they become the base layer and these IK
// targets keep the hands on the other person.
import * as THREE from 'three';
import { boneOf, armsOf, torsoRadius, UP } from './actors.js';

const _A = new THREE.Vector3();
const _B = new THREE.Vector3();
const _C = new THREE.Vector3();
const _T = new THREE.Vector3();
const _P = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _E = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _x = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _pi = new THREE.Quaternion();
const _ikTarget = new THREE.Vector3();
const _ikPole = new THREE.Vector3();

const additive = (a) => a.kind === 'player' || a.kind === 'ped';

export const smooth = (t) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

// Rotate a bone by a world-space rotation, on top of its current pose.
function rotW(bone, q) {
  bone.parent.getWorldQuaternion(_pq);
  _pi.copy(_pq).invert();
  bone.quaternion.premultiply(_pq).premultiply(q).premultiply(_pi);
  bone.updateMatrixWorld(true);
}

// Rotate a bone about a world axis.
export function turnBone(bone, axis, angle) {
  if (!bone || !bone.parent || !angle) return;
  _q.setFromAxisAngle(axis, angle);
  rotW(bone, _q);
}

/**
 * Two-bone IK (shoulder, elbow, wrist) toward a world target, elbow bent toward the pole point.
 * w blends from the animated pose (0) to the full IK pose (1).
 */
export function ik2(chain, target, pole, w = 1) {
  if (!chain || w <= 0.001) return;
  const { arm, fore, hand } = chain;
  // callers may pass the module's scratch vectors: copy the inputs first
  _ikTarget.copy(target);
  _ikPole.copy(pole);
  arm.getWorldPosition(_A);
  fore.getWorldPosition(_B);
  hand.getWorldPosition(_C);
  const la = _A.distanceTo(_B);
  const lb = _B.distanceTo(_C);
  _T.copy(_C).lerp(_ikTarget, w);
  _dir.subVectors(_T, _A);
  let d = _dir.length();
  if (d < 1e-4) return;
  _dir.multiplyScalar(1 / d);
  d = Math.min(d, (la + lb) * 0.999);
  d = Math.max(d, Math.abs(la - lb) + 1e-3);
  _bend.subVectors(_ikPole, _A);
  _bend.addScaledVector(_dir, -_bend.dot(_dir));
  if (_bend.lengthSq() < 1e-8) _bend.set(0, -1, 0);
  _bend.normalize();
  const ca = THREE.MathUtils.clamp(
    (la * la + d * d - lb * lb) / (2 * la * d),
    -1,
    1,
  );
  const sa = Math.sqrt(1 - ca * ca);
  _E.copy(_A)
    .addScaledVector(_dir, la * ca)
    .addScaledVector(_bend, la * sa);
  _u.subVectors(_B, _A).normalize();
  _v.subVectors(_E, _A).normalize();
  rotW(arm, _q.setFromUnitVectors(_u, _v).clone());
  fore.getWorldPosition(_B);
  hand.getWorldPosition(_C);
  _T.copy(_A).addScaledVector(_dir, d);
  _u.subVectors(_C, _B).normalize();
  _v.subVectors(_T, _B).normalize();
  rotW(fore, _q.setFromUnitVectors(_u, _v).clone());
}

// world axes of a character facing `heading` (root +Z forward)
export function axes(heading) {
  const s = Math.sin(heading);
  const c = Math.cos(heading);
  return {
    fwd: new THREE.Vector3(s, 0, c),
    right: new THREE.Vector3(-c, 0, s),
  };
}

// Spine layer: pitch (+ = bend forward), twist (+ = turn left), roll. Spread over Spine1 and Spine2.
export function spineLayer(char, heading, pitch = 0, twist = 0, roll = 0) {
  const ax = axes(heading);
  for (const name of ['Spine1', 'Spine2']) {
    const b = boneOf(char, name);
    if (!b) continue;
    turnBone(b, ax.right, -pitch * 0.5);
    turnBone(b, UP, twist * 0.5);
    turnBone(b, ax.fwd, roll * 0.5);
  }
}

// Whole-body pitch about the hips (the dive of a tackle): + tips the body forward.
export function bodyPitch(char, heading, angle) {
  const hips = boneOf(char, 'Hips');
  if (!hips) return;
  turnBone(hips, axes(heading).right, -angle);
}

// elbow hint: below and outside the shoulder, a little behind it
function poleFor(chain, heading, side, out) {
  const ax = axes(heading);
  chain.arm.getWorldPosition(out);
  return out
    .addScaledVector(UP, -0.55)
    .addScaledVector(ax.right, side * 0.35)
    .addScaledVector(ax.fwd, -0.15);
}

// The point on the victim where a hand closes: collar / front of the shoulder (front grab) or the back of the upper
// arm (grab from behind). `side` is the grabber's hand side (+1 right, -1 left).
function gripPoint(grabber, victim, front, side, out) {
  const vc = victim.char;
  const va = armsOf(vc, victim.heading);
  const gp = grabber.pos(_x);
  const vr = torsoRadius(vc);
  // the victim's shoulder on the grabber's `side`
  const gax = axes(grabber.heading);
  const vl = va.left.arm.getWorldPosition(_u);
  const vrt = va.right.arm.getWorldPosition(_v);
  const sideOfL = (vl.x - gp.x) * gax.right.x + (vl.z - gp.z) * gax.right.z;
  const sideOfR = (vrt.x - gp.x) * gax.right.x + (vrt.z - gp.z) * gax.right.z;
  const chain = sideOfL > sideOfR === side > 0 ? va.left : va.right;
  const sh = chain.arm.getWorldPosition(out);
  _dir.set(gp.x - sh.x, 0, gp.z - sh.z).normalize();
  if (front) {
    const neck = boneOf(vc, 'Neck')?.getWorldPosition(_w);
    if (neck) out.lerp(neck, 0.22);
    out.addScaledVector(_dir, vr * 0.8).addScaledVector(UP, -0.05);
  } else {
    chain.fore.getWorldPosition(_w);
    out.lerp(_w, 0.3).addScaledVector(_dir, 0.06);
  }
  return out;
}

/**
 * Hold pose: the grabber's hands on the victim, the victim struggling against the grabber's forearms.
 * k = blend (0..1), struggle = 0..1 how hard the victim fights, t = time for the struggle rhythm.
 */
export function holdPose(grabber, victim, front, k, struggle, t) {
  const gc = grabber.char;
  const vc = victim.char;
  if (!gc || !vc || k <= 0.001) return;
  const sw = Math.sin(t * 7.3) * struggle;
  const sw2 = Math.sin(t * 4.1 + 1.3) * struggle;
  // victim first: lean away and twist (moves the shoulders the grabber's hands follow). Additive layers only on
  // characters animated every frame (the player, held peds); police units may skip animation frames.
  if (additive(victim)) {
    spineLayer(
      vc,
      victim.heading,
      (front ? -0.16 : 0.12) * k,
      sw * 0.28 * k,
      sw2 * 0.12 * k,
    );
    const head = boneOf(vc, 'Head');
    if (head) turnBone(head, UP, -sw * 0.35 * k);
    vc.root.updateMatrixWorld(true);
  }
  // grabber: lean in, brace against the pull
  if (additive(grabber))
    spineLayer(gc, grabber.heading, 0.14 * k, -sw * 0.08 * k, 0);
  const ga = armsOf(gc, grabber.heading);
  if (!ga) return;
  for (const side of [1, -1]) {
    const chain = side > 0 ? ga.right : ga.left;
    const target = gripPoint(grabber, victim, front, side, _P);
    // palm on the surface, the wrist joint a few centimeters short of it
    chain.arm.getWorldPosition(_A);
    _dir.subVectors(target, _A).normalize();
    target.addScaledVector(_dir, -0.07);
    ik2(chain, target, poleFor(chain, grabber.heading, side, _C), k);
  }
  // victim's hands grab the grabber's forearms and pry
  const va = armsOf(vc, victim.heading);
  if (!va) return;
  for (const side of [1, -1]) {
    const chain = side > 0 ? va.right : va.left;
    chain.arm.getWorldPosition(_A);
    // nearest of the grabber's forearms
    const f1 = ga.right.fore
      .getWorldPosition(_u)
      .lerp(ga.right.hand.getWorldPosition(_w), 0.45);
    const f2 = ga.left.fore
      .getWorldPosition(_v)
      .lerp(ga.left.hand.getWorldPosition(_w), 0.45);
    const tgt = _A.distanceToSquared(f1) < _A.distanceToSquared(f2) ? f1 : f2;
    tgt.addScaledVector(UP, 0.03 + side * sw * 0.04);
    const reach = front ? 0.85 : 0.45;
    ik2(chain, tgt, poleFor(chain, victim.heading, side, _C), k * reach);
  }
}

// Shove / whiff: both hands punch out toward a point (k rises to the contact and falls back).
export function pushPose(actor, point, k) {
  const c = actor.char;
  if (!c || k <= 0.001) return;
  const a = armsOf(c, actor.heading);
  if (!a) return;
  const ax = axes(actor.heading);
  spineLayer(c, actor.heading, 0.2 * k, 0, 0);
  for (const side of [1, -1]) {
    const chain = side > 0 ? a.right : a.left;
    _T.copy(point).addScaledVector(ax.right, side * 0.16);
    ik2(chain, _T, poleFor(chain, actor.heading, side, _C), k);
  }
}

// Throw follow-through: the body twists toward the throw, hands sweep down and across.
export function throwPose(actor, dir, k, side = 1) {
  const c = actor.char;
  if (!c || k <= 0.001) return;
  const ax = axes(actor.heading);
  const turn = Math.atan2(dir.x, dir.z) - actor.heading;
  const tw = Math.atan2(Math.sin(turn), Math.cos(turn));
  spineLayer(c, actor.heading, 0.42 * k, tw * 0.55 * k, -side * 0.12 * k);
  const a = armsOf(c, actor.heading);
  if (!a) return;
  const p = actor.pos(_P);
  for (const s of [1, -1]) {
    const chain = s > 0 ? a.right : a.left;
    _T.copy(p)
      .addScaledVector(UP, 0.85)
      .addScaledVector(dir, 0.55)
      .addScaledVector(ax.right, s * 0.14);
    ik2(chain, _T, poleFor(chain, actor.heading, s, _C), k);
  }
}

// Diving tackle: body tipped forward, arms out to wrap the legs / waist.
export function divePose(actor, k, target) {
  const c = actor.char;
  if (!c || k <= 0.001) return;
  bodyPitch(c, actor.heading, 1.05 * k);
  c.root.updateMatrixWorld(true);
  const a = armsOf(c, actor.heading);
  if (!a) return;
  const ax = axes(actor.heading);
  for (const side of [1, -1]) {
    const chain = side > 0 ? a.right : a.left;
    chain.arm.getWorldPosition(_T);
    if (target) _T.lerp(target, 0.75);
    else _T.addScaledVector(ax.fwd, 0.55).addScaledVector(UP, -0.1);
    _T.addScaledVector(ax.right, side * 0.17);
    ik2(chain, _T, poleFor(chain, actor.heading, side, _C), k);
  }
}

// ---------------------------------------------------------------- camera emphasis
// A short kick on the game camera at the moments that matter (grab, slam, tackle): a few frames of shake and a small
// FOV punch, applied around the render only (the camera rig's own state is never touched).
export function createEmphasis(game) {
  const E = { amt: 0, fov: 0, t: 0, saved: null };
  const scene = game.scene;
  const prevB = scene.onBeforeRender;
  const prevA = scene.onAfterRender;
  scene.onBeforeRender = function grappleBefore(r, sc, cam, ...rest) {
    prevB?.call(this, r, sc, cam, ...rest);
    if (cam !== game.camera || E.amt <= 0.001 || E.saved) return;
    E.saved = { p: cam.position.clone(), fov: cam.fov };
    const s = E.amt * E.amt;
    const f = game.clock?.elapsed || 0;
    cam.position.x += Math.sin(f * 61) * 0.05 * s;
    cam.position.y += Math.sin(f * 53 + 1.1) * 0.06 * s;
    cam.position.z += Math.sin(f * 47 + 2.3) * 0.05 * s;
    cam.fov = cam.fov - E.fov * E.amt;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  };
  scene.onAfterRender = function grappleAfter(r, sc, cam, ...rest) {
    prevA?.call(this, r, sc, cam, ...rest);
    if (cam !== game.camera || !E.saved) return;
    cam.position.copy(E.saved.p);
    cam.fov = E.saved.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    E.saved = null;
  };
  E.kick = (amount = 0.5, fov = 4) => {
    E.amt = Math.max(E.amt, amount);
    E.fov = Math.max(E.fov * (E.amt > 0.05 ? 1 : 0), fov);
  };
  E.tick = (dt) => {
    E.amt = Math.max(0, E.amt - dt * 2.6);
    if (E.amt <= 0) E.fov = 0;
  };
  return E;
}

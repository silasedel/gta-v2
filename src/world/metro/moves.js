// Southline metro: body poses for the scripted moves (the turnstile vault, jumping down onto the tracks, climbing back
// up). The character plays its idle clip during the move (the jump / fall clips hold the arms out wide, which read as a
// T-pose in a one-second move), and this bone layer is applied on top of it every frame from the metro's updater, the
// same way the airport fence climb does it (src/world/airport/climb.js: -x on an up-leg lifts the thigh, +x on a leg
// bends the knee; on the idle pose +x on an arm swings it out to the side, so the arms only move a little).
import * as THREE from 'three';

const E = new THREE.Euler(),
  Q = new THREE.Quaternion();
const NAMES = [
  'LeftArm',
  'RightArm',
  'LeftForeArm',
  'RightForeArm',
  'LeftUpLeg',
  'RightUpLeg',
  'LeftLeg',
  'RightLeg',
  'Spine1',
];
let cache = null;
function bones(ch) {
  if (cache && cache.root === ch.root) return cache.b;
  const b = {};
  for (const n of NAMES) b[n] = ch.getBone?.(n) || null;
  cache = { root: ch.root, b };
  return b;
}
function rot(bone, x) {
  if (!bone || !x) return;
  E.set(x, 0, 0);
  Q.setFromEuler(E);
  bone.quaternion.multiply(Q);
}
const lerp = (a, b, t) => a + (b - a) * t;
// keyframes per move: [k, arms, forearms, lead thigh, lead knee, trail thigh, trail knee, spine]
const KEYS = {
  // hands down on the cabinet, swing the legs over the arm, land
  vault: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.2, 0.25, 0.6, -0.6, 0.9, -0.3, 0.6, 0.25],
    [0.5, 0.2, 0.5, -1.5, 1.7, -1.3, 1.6, 0.35],
    [0.8, 0.15, 0.4, -0.6, 0.9, -0.5, 0.8, 0.15],
    [1, 0, 0, 0, 0, 0, 0, 0],
  ],
  // a hand on the gate rail, hop over it, drop and land bent-kneed on the ballast
  down: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.25, 0.3, 0.6, -1.0, 1.2, -0.4, 0.7, 0.3],
    [0.45, 0.25, 0.5, -1.3, 1.5, -1.2, 1.4, 0.25],
    [0.85, 0.15, 0.4, -0.7, 1.1, -0.7, 1.1, 0.3],
    [1, 0, 0, 0, 0, 0, 0, 0],
  ],
  // reach up to the platform edge, pull up, knee onto it, stand
  up: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.15, 0.6, 0.9, -0.3, 0.4, -0.2, 0.3, 0.2],
    [0.45, 0.5, 1.0, -0.8, 1.0, -0.3, 0.6, 0.45],
    [0.7, 0.35, 0.8, -1.6, 1.8, -0.5, 0.8, 0.5],
    [0.9, 0.15, 0.3, -0.5, 0.7, -0.3, 0.5, 0.15],
    [1, 0, 0, 0, 0, 0, 0, 0],
  ],
};
// apply move `kind` at progress k (0..1) to the player's character
export function poseMove(game, kind, k) {
  const ch = game.playerCharacter;
  const K = KEYS[kind];
  if (!ch || !K) return;
  let i = 0;
  while (i < K.length - 2 && K[i + 1][0] < k) i++;
  const a = K[i],
    b = K[i + 1];
  const t = Math.min(1, Math.max(0, (k - a[0]) / Math.max(1e-3, b[0] - a[0])));
  const s = t * t * (3 - 2 * t);
  const v = (j) => lerp(a[j], b[j], s);
  const B = bones(ch);
  rot(B.LeftArm, v(1));
  rot(B.RightArm, v(1));
  rot(B.LeftForeArm, v(2));
  rot(B.RightForeArm, v(2));
  rot(B.LeftUpLeg, v(3));
  rot(B.LeftLeg, v(4));
  rot(B.RightUpLeg, v(5));
  rot(B.RightLeg, v(6));
  rot(B.Spine1, v(7));
}
// the clip the character plays under the layer: idle, standing, no airborne blend
export const MOVE_ANIM = {
  speed: 0,
  grounded: true,
  jumping: false,
  sprint: false,
};

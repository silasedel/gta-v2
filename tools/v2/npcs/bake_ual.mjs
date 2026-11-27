#!/usr/bin/env node
// Bake Quaternius Universal Animation Library clips (UAL1 / UAL2 Standard, CC0, see CREDITS.md; the source GLBs stay in
// the git-ignored Models/_Incoming_nov21_anims/) into the canonical form of src/npc/arch/anim.js, exactly like
// bake_mocap.mjs does for the Mixamo takes: UE-mannequin bone names mapped onto the game's 52-bone rig, the A_TPose take
// as the rest, deltas per bone relative to the canonical T-pose frames, hips offset at the reference hip height.
// Loops are made in place (mean horizontal hips offset removed); one-shots keep their travel (sit onto a seat,
// climb up, get up).
// Canonical form: per key, per bone a model-space delta from the canonical T-pose, relative to the parent's delta
// (q_bone = delta_parent^-1 * delta_bone, delta = world_anim * T^-1, T = the bone's T-pose frame with the limb axis
// aligned like makeFrames does), the hips delta, and the hips offset in meters at the reference hip height (0.98 m).
// Fingers are left out on purpose: the scanned hands keep the game's soft relaxed hand poses.
// Output: src/npc/arch/mocap.data.js
//   node tools/v2/npcs/bake_mocap.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { makeFrames } from '../../../src/npc/arch/anim.js';

const OUT = 'src/npc/arch/mocap_ual.data.js';
const SRC = 'Models/_Incoming_nov21_anims/';
const U1 =
  SRC +
  'UAL_Standard/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb';
const U2 =
  SRC +
  'UAL2_Standard/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb';
const BODY = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'LeftToeBase',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'RightToeBase',
];
// [source file, source clip, output name, in place (loops)]
const JOBS = [
  [U1, 'Swim_Fwd_Loop', 'ual_swim', true],
  [U1, 'Swim_Idle_Loop', 'ual_swim_idle', true],
  [U1, 'Sitting_Enter', 'ual_sit_enter', false],
  [U1, 'Sitting_Idle_Loop', 'ual_sit_idle', true],
  [U1, 'Sitting_Talking_Loop', 'ual_sit_talk', true],
  [U1, 'Sitting_Exit', 'ual_sit_exit', false],
  [U1, 'Push_Loop', 'ual_push', true],
  [U1, 'Hit_Chest', 'ual_hit_chest', false],
  [U1, 'Hit_Head', 'ual_hit_head', false],
  [U1, 'Idle_Talking_Loop', 'ual_talk', true],
  [U1, 'Dance_Loop', 'ual_dance', true],
  [U1, 'Walk_Formal_Loop', 'ual_walk_formal', true],
  [U2, 'Hit_Knockback', 'ual_knockback', false],
  [U2, 'Idle_FoldArms_Loop', 'ual_fold_arms', true],
  [U2, 'Idle_TalkingPhone_Loop', 'ual_phone_talk', true],
  [U2, 'Idle_Rail_Loop', 'ual_rail', true],
  [U2, 'Idle_Rail_Call', 'ual_rail_call', true],
  [U2, 'ClimbUp_1m', 'ual_climb_up', false],
  [U2, 'LayToIdle', 'ual_lay_to_idle', false],
  // Nov 21 pm (animation sourcing round): crouch / sneak, jog, sprint, carrying, punches, driving, head shake / nod
  [U1, 'Crouch_Fwd_Loop', 'ual_crouch_walk', true],
  [U1, 'Crouch_Idle_Loop', 'ual_crouch_idle', true],
  [U1, 'Jog_Fwd_Loop', 'ual_jog', true],
  [U1, 'Sprint_Loop', 'ual_sprint', true],
  [U2, 'Walk_Carry_Loop', 'ual_walk_carry', true],
  [U1, 'Punch_Jab', 'ual_punch_jab', false],
  [U1, 'Punch_Cross', 'ual_punch_cross', false],
  [U2, 'Melee_Hook', 'ual_hook', false],
  [U1, 'Driving_Loop', 'ual_drive', true],
  [U2, 'Idle_No_Loop', 'ual_no', true],
  [U2, 'Yes', 'ual_yes', false],
  // Nov 22 (falls and landings): the hard landing and the forward roll
  [U1, 'Jump_Land', 'ual_land', false],
  [U1, 'Roll', 'ual_roll', false],
];
const MAP = {
  pelvis: 'Hips',
  spine_01: 'Spine',
  spine_02: 'Spine1',
  spine_03: 'Spine2',
  neck_01: 'Neck',
  Head: 'Head',
  clavicle_l: 'LeftShoulder',
  upperarm_l: 'LeftArm',
  lowerarm_l: 'LeftForeArm',
  hand_l: 'LeftHand',
  middle_01_l: 'LeftHandMiddle1',
  clavicle_r: 'RightShoulder',
  upperarm_r: 'RightArm',
  lowerarm_r: 'RightForeArm',
  hand_r: 'RightHand',
  middle_01_r: 'RightHandMiddle1',
  thigh_l: 'LeftUpLeg',
  calf_l: 'LeftLeg',
  foot_l: 'LeftFoot',
  ball_l: 'LeftToeBase',
  thigh_r: 'RightUpLeg',
  calf_r: 'RightLeg',
  foot_r: 'RightFoot',
  ball_r: 'RightToeBase',
};
const norm = (n) => MAP[n] || '';
const MAX_KEYS = 50; // per clip (enough for these takes; keeps the data file small)

function readGlb(file) {
  const buf = fs.readFileSync(file);
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString());
  const bin = 20 + len + 8;
  const acc = (i) => {
    const a = json.accessors[i];
    const bv = json.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    const off =
      buf.byteOffset + bin + (bv.byteOffset || 0) + (a.byteOffset || 0);
    return new Float32Array(buf.buffer.slice(off, off + a.count * n * 4));
  };
  return { json, acc };
}

function buildScene(json) {
  const objs = json.nodes.map((n) => {
    const o = n.mesh !== undefined ? new THREE.Object3D() : new THREE.Bone();
    o.name = n.name || '';
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  json.nodes.forEach((n, i) => {
    for (const c of n.children || []) objs[i].add(objs[c]);
  });
  const wrap = new THREE.Group();
  const fix = new THREE.Group();
  wrap.add(fix);
  for (const i of json.scenes[0].nodes) fix.add(objs[i]);
  return { wrap, fix, objs };
}

// sampled channels of one animation: node -> { path -> (t) => array }
function channels(json, acc, anim) {
  const out = [];
  for (const ch of anim.channels) {
    const s = anim.samplers[ch.sampler];
    const times = acc(s.input);
    const vals = acc(s.output);
    out.push({ node: ch.target.node, path: ch.target.path, times, vals });
  }
  return out;
}
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
function applyAt(objs, chans, t) {
  for (const c of chans) {
    const o = objs[c.node];
    const n = c.path === 'rotation' ? 4 : 3;
    const T = c.times;
    let i = 0;
    while (i < T.length - 1 && T[i + 1] <= t) i++;
    const j = Math.min(T.length - 1, i + 1);
    const k =
      j === i ? 0 : Math.min(1, Math.max(0, (t - T[i]) / (T[j] - T[i])));
    if (c.path === 'rotation') {
      _qa.fromArray(c.vals, i * 4);
      _qb.fromArray(c.vals, j * 4);
      o.quaternion.copy(_qa).slerp(_qb, k);
    } else {
      const a = c.vals.subarray(i * n, i * n + n);
      const b = c.vals.subarray(j * n, j * n + n);
      const v = c.path === 'translation' ? o.position : o.scale;
      v.set(
        a[0] + (b[0] - a[0]) * k,
        a[1] + (b[1] - a[1]) * k,
        a[2] + (b[2] - a[2]) * k,
      );
    }
  }
}

const r4 = (x) => Math.round(x * 1e3) / 1e3; // (3 decimals: plenty for these rotations, a smaller data file)
const result = {};
for (const [file, clipName, outName, inPlace] of JOBS) {
  const restName = 'A_TPose';
  const { json, acc } = readGlb(file);
  const { wrap, fix, objs } = buildScene(json);
  const anim = json.animations.find((a) => a.name === clipName);
  const chans = channels(json, acc, anim);
  const bones = {};
  objs.forEach((o) => {
    const n = norm(o.name);
    const want =
      BODY.includes(n) || n === 'LeftHandMiddle1' || n === 'RightHandMiddle1';
    if (o.isBone && want && !bones[n]) bones[n] = o;
  });
  // rest = the T-pose take (Soldier) or the bind pose (Xbot)
  if (restName) {
    const restAnim = json.animations.find((a) => a.name === restName);
    applyAt(objs, channels(json, acc, restAnim), 0);
  }
  // face +Z (character-left = +X): yaw the whole scene from the legs
  wrap.updateMatrixWorld(true);
  const l = bones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
  const r = bones.RightUpLeg.getWorldPosition(new THREE.Vector3());
  const left = l.sub(r);
  const yaw = Math.atan2(left.z, left.x);
  fix.rotation.y = yaw;
  wrap.updateMatrixWorld(true);
  const rig = { bones, root: wrap };
  const F = makeFrames(rig);
  const restHips = bones.Hips.getWorldPosition(new THREE.Vector3());
  const footY = Math.min(
    bones.LeftFoot.getWorldPosition(new THREE.Vector3()).y,
    bones.RightFoot.getWorldPosition(new THREE.Vector3()).y,
  );
  const hipH = restHips.y - footY + 0.08; // ankle height above the floor
  const restLocal = new Map(
    objs.map((o) => [o, [o.position.clone(), o.quaternion.clone()]]),
  );
  const dur = Math.max(...chans.map((c) => c.times[c.times.length - 1]));
  const nKeys = chans.reduce((m, c) => Math.max(m, c.times.length), 0);
  const N = Math.max(2, Math.min(MAX_KEYS, nKeys - 1));
  const keys = [];
  const Tinv = {};
  for (const n of BODY) Tinv[n] = F.T[n].clone().invert();
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * dur;
    for (const [o, [p, q]] of restLocal) {
      o.position.copy(p);
      o.quaternion.copy(q);
    }
    applyAt(objs, chans, t);
    wrap.updateMatrixWorld(true);
    const delta = {};
    for (const n of BODY) {
      const w = bones[n].getWorldQuaternion(new THREE.Quaternion());
      delta[n] = w.multiply(Tinv[n]);
    }
    const q = {};
    for (const n of BODY) {
      const p = bones[n].parent;
      const pn = BODY.find((m) => bones[m] === p);
      const d = pn
        ? delta[pn].clone().invert().multiply(delta[n])
        : delta[n].clone();
      q[n] = d.normalize();
    }
    const hp = bones.Hips.getWorldPosition(new THREE.Vector3()).sub(restHips);
    hp.multiplyScalar(0.98 / hipH);
    keys.push({ t, q, hips: [hp.x, hp.y, hp.z] });
  }
  // in place: remove the mean horizontal hips offset (the oscillation stays)
  const mx = inPlace
    ? keys.reduce((s, k) => s + k.hips[0], 0) / keys.length
    : 0;
  const mz = inPlace
    ? keys.reduce((s, k) => s + k.hips[2], 0) / keys.length
    : 0;
  // quaternion signs continuous
  for (const n of BODY)
    for (let i = 1; i < keys.length; i++)
      if (keys[i].q[n].dot(keys[i - 1].q[n]) < 0)
        keys[i].q[n].set(
          -keys[i].q[n].x,
          -keys[i].q[n].y,
          -keys[i].q[n].z,
          -keys[i].q[n].w,
        );
  result[outName] = {
    src: file.split('/').pop() + ' ' + clipName,
    loop: inPlace,
    dur: r4(dur),
    bones: BODY,
    t: keys.map((k) => r4(k.t)),
    hips: keys.flatMap((k) => [
      r4(k.hips[0] - mx),
      r4(k.hips[1]),
      r4(k.hips[2] - mz),
    ]),
    q: keys.flatMap((k) => BODY.flatMap((n) => k.q[n].toArray().map(r4))),
  };
  console.log(
    outName,
    'keys',
    keys.length,
    'dur',
    dur.toFixed(3),
    'hipH',
    hipH.toFixed(3),
    'yaw',
    ((yaw * 180) / Math.PI).toFixed(1),
  );
}

const head =
  '// GENERATED by tools/v2/npcs/bake_ual.mjs from the Quaternius Universal Animation Library 1 / 2 (CC0, see\n' +
  '// CREDITS.md). Canonical deltas for src/npc/arch/anim.js; do not edit by hand.\n' +
  '/* eslint-disable */\n// prettier-ignore\n';
fs.writeFileSync(
  OUT,
  head + 'export const MOCAP_UAL = ' + JSON.stringify(result) + ';\n',
);
console.log('wrote', OUT, (fs.statSync(OUT).size / 1024).toFixed(1), 'KB');

#!/usr/bin/env node
// Bake CMU Graphics Lab Motion Capture Database takes (BVH, Bruce Hahne's cgspeed conversion; free for research and
// commercial use, see CREDITS.md; the source BVHs stay in the git-ignored Models/_Incoming_nov21_anims/web/cmu_bvh/)
// into the canonical form of src/npc/arch/anim.js, the same way bake_ual.mjs / bake_mocap.mjs do: CMU joint names
// mapped onto the game's 52-bone rig, the take's own frame-0 T-pose as the rest, per bone a model-space delta from the
// canonical T-pose relative to the nearest mapped ancestor's delta, the hips offset in meters at the reference hip
// height (0.98 m).
// Each job cuts a window [a, b] (seconds) out of a long take:
//   loop: true  -> the cut is refined to the closest-matching start / end poses, the seam is cross-faded, travel is
//                  removed (linear detrend + mean) and the take is turned so its travel (or, standing, its facing)
//                  points down +Z;
//   loop: false -> one-shot: starts at the origin facing +Z, keeps its travel (falls, climbs, a stumble back).
// Fingers are left out (the scanned hands keep the game's relaxed hand poses).
//   node tools/v2/npcs/bake_cmu.mjs   ->  src/npc/arch/mocap_cmu.data.js
import fs from 'node:fs';
import * as THREE from 'three';
import { makeFrames } from '../../../src/npc/arch/anim.js';
import { readBvh } from './bvh.mjs';

const OUT = 'src/npc/arch/mocap_cmu.data.js';
const SRC = 'Models/_Incoming_nov21_anims/web/cmu_bvh/';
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
// CMU (cgspeed) joint -> game joint. LHipJoint / RHipJoint / Neck1 / thumbs carry no mapped bone: their rotation is
// folded into the next mapped joint (deltas are measured in model space).
const MAP = {
  Hips: 'Hips',
  LowerBack: 'Spine',
  Spine: 'Spine1',
  Spine1: 'Spine2',
  Neck: 'Neck',
  Head: 'Head',
  LeftShoulder: 'LeftShoulder',
  LeftArm: 'LeftArm',
  LeftForeArm: 'LeftForeArm',
  LeftHand: 'LeftHand',
  LeftFingerBase: 'LeftHandMiddle1',
  RightShoulder: 'RightShoulder',
  RightArm: 'RightArm',
  RightForeArm: 'RightForeArm',
  RightHand: 'RightHand',
  RightFingerBase: 'RightHandMiddle1',
  LeftUpLeg: 'LeftUpLeg',
  LeftLeg: 'LeftLeg',
  LeftFoot: 'LeftFoot',
  LeftToeBase: 'LeftToeBase',
  RightUpLeg: 'RightUpLeg',
  RightLeg: 'RightLeg',
  RightFoot: 'RightFoot',
  RightToeBase: 'RightToeBase',
};
// [take, output name, window start s, window end s, options]
//   loop: in-place cycle; face: 'travel' (walks) | 'body' (the hips' facing) | 'endHead' (falls: head ends at +Z) | 'none';
//   yaw: extra turn in degrees after facing; fps: key rate (20)
const JOBS = [
  // swimming (performer lying on a bench, strokes captured in the air)
  [
    '126_10',
    'cmu_swim_crawl',
    1.0,
    6.0,
    { loop: true, face: 'none', restRoot: true },
  ],
  [
    '126_04',
    'cmu_swim_breast',
    4.0,
    8.5,
    { loop: true, face: 'none', restRoot: true },
  ],
  ['13_33', 'cmu_ladder_climb', 2.4, 11.6, { loop: false }],
  ['77_28', 'cmu_wade', 15.4, 18.7, { loop: true, face: 'travel' }],
  // grapple
  ['18_03', 'cmu_grab_pull', 0.9, 4.3, { loop: true, face: 'body' }],
  ['19_03', 'cmu_struggle', 1.0, 4.6, { loop: true, face: 'body' }],
  ['19_05', 'cmu_break_free', 1.3, 3.6, { loop: false }],
  ['91_59', 'cmu_shoved', 0.25, 1.9, { loop: false }],
  ['90_18', 'cmu_thrown', 0.45, 2.3, { loop: false }],
  ['90_16', 'cmu_dive_tackle', 2.35, 4.4, { loop: false, face: 'endHead' }],
  ['77_09', 'cmu_duck', 1.6, 3.9, { loop: false }],
  // fighting
  ['13_17', 'cmu_box_stance', 3.0, 9.0, { loop: true, face: 'body' }],
  ['143_24', 'cmu_kicks', 0.6, 5.0, { loop: false }],
  ['135_04', 'cmu_kick_high', 5.8, 7.8, { loop: false }],
  // idle and social
  ['79_70', 'cmu_laugh', 0.8, 5.6, { loop: true, face: 'body' }],
  ['80_48', 'cmu_argue', 1.8, 9.2, { loop: true, face: 'body' }],
  ['141_16', 'cmu_wave', 0.05, 2.45, { loop: true, face: 'body' }],
  ['80_28', 'cmu_smoke', 1.2, 9.8, { loop: true, face: 'body' }],
  ['79_36', 'cmu_phone_answer', 0.9, 4.2, { loop: false }],
  ['141_21', 'cmu_shrug', 0.05, 2.2, { loop: false }],
  ['40_10', 'cmu_idle_wait', 8.0, 16.5, { loop: true, face: 'body' }],
  ['14_30', 'cmu_sit_cross', 2.8, 6.2, { loop: true, face: 'body' }],
  ['82_05', 'cmu_sit_ground', 1.0, 10.0, { loop: true, face: 'body' }],
  ['114_11', 'cmu_lie_back', 8.7, 10.5, { loop: true, face: 'none' }],
  // locomotion
  ['91_24', 'cmu_limp', 6.6, 13.2, { loop: true, face: 'travel' }],
  ['91_09', 'cmu_drunk', 12.8, 17.0, { loop: true, face: 'travel' }],
  ['136_09', 'cmu_sneak', 3.4, 8.6, { loop: true, face: 'travel' }],
];
const r4 = (x) => Math.round(x * 1e3) / 1e3;
const only = process.argv.slice(2);

const result = {};
const _v = new THREE.Vector3();
for (const [take, outName, A, B, o] of JOBS) {
  if (only.length && !only.includes(outName)) continue;
  const bv = readBvh(SRC + take + '.bvh');
  const wrap = new THREE.Group();
  const fix = new THREE.Group();
  wrap.add(fix);
  fix.add(bv.root);
  const bones = {};
  for (const [src, dst] of Object.entries(MAP))
    if (bv.bones[src]) bones[dst] = bv.bones[src];
  // rest = frame 0, the conversion's T-pose (faces +Z already; measured anyway)
  bv.pose(0);
  wrap.updateMatrixWorld(true);
  const l = bones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
  const r = bones.RightUpLeg.getWorldPosition(new THREE.Vector3());
  const left = l.sub(r);
  const restYaw = Math.atan2(left.z, left.x);
  fix.rotation.y = restYaw;
  wrap.updateMatrixWorld(true);
  const F = makeFrames({ bones, root: wrap });
  const restHips = bones.Hips.getWorldPosition(new THREE.Vector3());
  const footY = Math.min(
    bones.LeftFoot.getWorldPosition(_v).y,
    bones.RightFoot.getWorldPosition(_v).y,
  );
  const hipH = restHips.y - footY + 0.08 * (restHips.y - footY); // ankle height ~8 % of the hip height
  const k2m = 0.98 / hipH;
  const Tinv = {};
  for (const n of BODY) Tinv[n] = F.T[n].clone().invert();
  // mapped parent: nearest mapped ancestor
  const parentOf = {};
  for (const n of BODY) {
    let p = bones[n].parent;
    while (p && !BODY.some((m) => bones[m] === p)) p = p.parent;
    parentOf[n] = p ? BODY.find((m) => bones[m] === p) : null;
  }
  const ft = bv.frameTime;
  const fA = Math.max(1, Math.round(A / ft));
  const fB = Math.min(bv.nFrames - 1, Math.round(B / ft));
  // sample one frame: per bone parent-relative delta, hips world position, facing (hips' left vector) in the plane
  const sample = (f, yaw) => {
    bv.pose(f);
    fix.rotation.y = restYaw + yaw;
    wrap.updateMatrixWorld(true);
    const delta = {};
    for (const n of BODY)
      delta[n] = bones[n]
        .getWorldQuaternion(new THREE.Quaternion())
        .multiply(Tinv[n]);
    const q = {};
    for (const n of BODY) {
      const pn = parentOf[n];
      q[n] = (
        pn ? delta[pn].clone().invert().multiply(delta[n]) : delta[n].clone()
      ).normalize();
    }
    const hp = bones.Hips.getWorldPosition(new THREE.Vector3());
    const lu = bones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
    const ru = bones.RightUpLeg.getWorldPosition(new THREE.Vector3());
    return { q, hp, left: lu.sub(ru) };
  };
  // pose distance for loop matching: bone deltas (angle) + hips height
  const dist = (s1, s2) => {
    let d = 0;
    for (const n of BODY) {
      const dot = Math.abs(s1.q[n].dot(s2.q[n]));
      d += 2 * Math.acos(Math.min(1, dot));
    }
    return d + Math.abs(s1.hp.y - s2.hp.y) * k2m * 10;
  };
  let f0 = fA,
    f1 = fB;
  if (o.loop) {
    // refine: start within the first 0.4 s, end within +-0.5 s of B (or the window end), closest poses
    const step = Math.max(1, Math.round(0.025 / ft));
    const cand0 = [];
    for (let f = fA; f <= Math.min(fB, fA + Math.round(0.4 / ft)); f += step)
      cand0.push([f, sample(f, 0)]);
    let best = Infinity;
    const fEnd =
      o.face === 'travel'
        ? fB
        : Math.min(bv.nFrames - 1, fB + Math.round(0.5 / ft));
    for (
      let f = Math.max(fA + Math.round(1 / ft), fB - Math.round(0.8 / ft));
      f <= fEnd;
      f += step
    ) {
      const s = sample(f, 0);
      for (const [c, sc] of cand0) {
        const d = dist(s, sc);
        if (d < best) {
          best = d;
          f0 = c;
          f1 = f;
        }
      }
    }
    console.log(
      outName,
      'loop match',
      best.toFixed(3),
      'cut',
      (f0 * ft).toFixed(2),
      (f1 * ft).toFixed(2),
    );
  }
  // facing
  let yaw = 0;
  const s0 = sample(f0, 0),
    s1 = sample(f1, 0);
  if (o.face === 'endHead') {
    // falls: the body ends with its head down +Z (a dive forward onto the face)
    sample(f1, 0);
    const d = bones.Head.getWorldPosition(new THREE.Vector3()).sub(
      bones.Hips.getWorldPosition(new THREE.Vector3()),
    );
    yaw = -Math.atan2(d.x, d.z);
  } else if (o.face === 'travel') {
    const d = s1.hp.clone().sub(s0.hp);
    yaw = -Math.atan2(d.x, d.z); // travel -> +Z
  } else if (o.face !== 'none') {
    // standing / lying, and every one-shot: the hips' facing at the cut start (left vector -> +X)
    let lx = 0,
      lz = 0;
    const n = o.loop ? 8 : 1;
    for (let i = 0; i < n; i++) {
      const s = sample(Math.round(f0 + ((f1 - f0) * i) / n), 0);
      lx += s.left.x;
      lz += s.left.z;
    }
    yaw = Math.atan2(lz, lx);
  }
  yaw += ((o.yaw || 0) * Math.PI) / 180;
  // keys
  const fps = o.fps || (!o.loop ? 18 : B - A > 5 ? 10 : 14);
  const dur = (f1 - f0) * ft;
  const N = Math.max(2, Math.min(110, Math.round(dur * fps)));
  const keys = [];
  for (let i = 0; i <= N; i++) {
    const f = Math.round(f0 + ((f1 - f0) * i) / N);
    const s = sample(f, yaw);
    keys.push({
      t: (i / N) * dur,
      q: s.q,
      hp: s.hp,
      head: bones.Head.getWorldPosition(new THREE.Vector3()).sub(s.hp),
      toe: bones.LeftToeBase.getWorldPosition(new THREE.Vector3()).sub(
        bones.LeftFoot.getWorldPosition(new THREE.Vector3()),
      ),
    });
  }
  const hd = keys
    .reduce((a, k) => a.add(k.head), new THREE.Vector3())
    .normalize();
  const td = keys
    .reduce((a, k) => a.add(k.toe), new THREE.Vector3())
    .normalize();
  // the conversion's frame-0 T-pose keeps the take's first root position, so for a take that starts seated or lying
  // its hips are no standing height: the floor is found from the take (the lowest ankle over the whole take) and
  // the standing hip height is the T-pose leg length over it. Swims keep the T-pose root (they ride the surface).
  let baseY = restHips.y;
  if (!o.restRoot) {
    let lo = Infinity;
    for (let f = 1; f < bv.nFrames; f += Math.max(1, Math.round(0.1 / ft))) {
      bv.pose(f);
      wrap.updateMatrixWorld(true);
      lo = Math.min(
        lo,
        bones.LeftFoot.getWorldPosition(_v).y,
        bones.RightFoot.getWorldPosition(_v).y,
      );
    }
    baseY = lo + (restHips.y - footY);
  }
  // hips offset in meters: y from the standing hips; x / z from the first key (one-shots) or detrended (loops)
  const hp0 = keys[0].hp.clone();
  const hpN = keys[N].hp.clone();
  for (const [i, k] of keys.entries()) {
    const u = i / N;
    const bx = o.loop ? hp0.x + (hpN.x - hp0.x) * u : hp0.x;
    const bz = o.loop ? hp0.z + (hpN.z - hp0.z) * u : hp0.z;
    k.hips = [(k.hp.x - bx) * k2m, (k.hp.y - baseY) * k2m, (k.hp.z - bz) * k2m];
  }
  if (o.loop) {
    const mx = keys.reduce((a, k) => a + k.hips[0], 0) / keys.length;
    const mz = keys.reduce((a, k) => a + k.hips[2], 0) / keys.length;
    for (const k of keys) {
      k.hips[0] -= mx;
      k.hips[2] -= mz;
    }
  }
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
  // loops: cross-fade the last 0.3 s into the first key (the seam), then the last key = the first
  if (o.loop) {
    const nb = Math.max(1, Math.round(0.3 * fps));
    for (let j = 0; j < nb; j++) {
      const i = N - nb + 1 + j;
      if (i <= 0) continue;
      const w = (j + 1) / nb;
      const k = keys[i];
      for (const n of BODY) {
        const a = keys[0].q[n].clone();
        if (a.dot(k.q[n]) < 0) a.set(-a.x, -a.y, -a.z, -a.w);
        k.q[n].slerp(a, w);
      }
      for (let c = 0; c < 3; c++)
        k.hips[c] += (keys[0].hips[c] - k.hips[c]) * w;
    }
  }
  result[outName] = {
    src:
      'CMU ' +
      take +
      ' ' +
      (f0 * ft).toFixed(2) +
      '-' +
      (f1 * ft).toFixed(2) +
      ' s',
    loop: !!o.loop,
    dur: r4(dur),
    bones: BODY,
    t: keys.map((k) => r4(k.t)),
    hips: keys.flatMap((k) => k.hips.map(r4)),
    q: keys.flatMap((k) => BODY.flatMap((n) => k.q[n].toArray().map(r4))),
  };
  console.log(
    outName,
    'keys',
    keys.length,
    'dur',
    dur.toFixed(2),
    'yaw',
    ((yaw * 180) / Math.PI).toFixed(0),
    'head dir',
    hd
      .toArray()
      .map((x) => x.toFixed(2))
      .join(' '),
    'toe dir',
    td
      .toArray()
      .map((x) => x.toFixed(2))
      .join(' '),
  );
}
// keep takes baked earlier when only some jobs were re-run
let prev = {};
if (only.length && fs.existsSync(OUT)) {
  const m = /export const MOCAP_CMU = (\{.*\});/s.exec(
    fs.readFileSync(OUT, 'utf8'),
  );
  if (m) prev = JSON.parse(m[1]);
}
const head =
  '// GENERATED by tools/v2/npcs/bake_cmu.mjs from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu,\n' +
  '// BVH conversion by Bruce Hahne; see CREDITS.md). Canonical deltas for src/npc/arch/anim.js; do not edit by hand.\n' +
  '/* eslint-disable */\n// prettier-ignore\n';
fs.writeFileSync(
  OUT,
  head +
    'export const MOCAP_CMU = ' +
    JSON.stringify({ ...prev, ...result }) +
    ';\n',
);
console.log('wrote', OUT, (fs.statSync(OUT).size / 1024).toFixed(1), 'KB');

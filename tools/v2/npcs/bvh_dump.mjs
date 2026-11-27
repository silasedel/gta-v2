#!/usr/bin/env node
// Dump sampled joint positions of BVH takes (for stick-figure contact sheets that pick the cut ranges of bake_cmu.mjs).
//   node tools/v2/npcs/bvh_dump.mjs out.json file.bvh [file.bvh ...] [--n 16]
import fs from 'node:fs';
import * as THREE from 'three';
import { readBvh } from './bvh.mjs';
const args = process.argv.slice(2);
const out = args.shift();
let N = 16;
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--n') N = +args[++i];
  else files.push(args[i]);
}
const KEEP = [
  'Hips',
  'Spine1',
  'Neck',
  'Head',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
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
const res = {};
const v = new THREE.Vector3();
for (const f of files) {
  const b = readBvh(f);
  const frames = [];
  for (let k = 0; k < N; k++) {
    const fi = 1 + Math.round((k / (N - 1)) * (b.nFrames - 2));
    b.pose(fi);
    b.root.updateMatrixWorld(true);
    const p = {};
    for (const n of KEEP)
      if (b.bones[n])
        p[n] = b.bones[n]
          .getWorldPosition(v)
          .toArray()
          .map((x) => +x.toFixed(2));
    frames.push({ t: +(fi * b.frameTime).toFixed(2), p });
  }
  res[f.split('/').pop().replace('.bvh', '')] = {
    dur: +(b.nFrames * b.frameTime).toFixed(2),
    frames,
  };
}
fs.writeFileSync(out, JSON.stringify(res));

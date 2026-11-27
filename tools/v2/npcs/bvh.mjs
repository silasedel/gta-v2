// Minimal BVH reader (CMU / cgspeed conversion): hierarchy -> THREE.Bone tree, per-frame channel values, and a
// pose(frame) that sets the bones' local transforms. Read-only on the file; no code from the file runs.
//   import { readBvh } from './bvh.mjs'; const b = readBvh(path); b.pose(i); b.root.updateMatrixWorld(true);
import fs from 'node:fs';
import * as THREE from 'three';

export function readBvh(file) {
  const txt = fs.readFileSync(file, 'utf8');
  const tok = txt.split(/\s+/).filter(Boolean);
  let i = 0;
  const joints = [];
  const root = new THREE.Group();
  const parse = (parent) => {
    // at 'ROOT name' / 'JOINT name' / 'End Site'
    const kind = tok[i++];
    let name = tok[i++];
    if (kind === 'End') name = parent.name + '_end';
    if (tok[i++] !== '{') throw new Error('bvh: { expected near ' + name);
    const b = new THREE.Bone();
    b.name = name;
    parent.add(b);
    const j = { bone: b, ch: [], off: 0 };
    if (kind !== 'End') joints.push(j);
    while (tok[i] !== '}') {
      const t = tok[i++];
      if (t === 'OFFSET') {
        b.position.set(+tok[i], +tok[i + 1], +tok[i + 2]);
        i += 3;
      } else if (t === 'CHANNELS') {
        const n = +tok[i++];
        for (let k = 0; k < n; k++) j.ch.push(tok[i++]);
      } else if (t === 'JOINT' || t === 'End') {
        i--;
        parse(b);
      } else throw new Error('bvh: unexpected ' + t);
    }
    i++;
    j.rest = b.position.clone();
  };
  if (tok[i++] !== 'HIERARCHY') throw new Error('bvh: no HIERARCHY');
  parse(root);
  if (tok[i++] !== 'MOTION') throw new Error('bvh: no MOTION');
  i++; // Frames:
  const nFrames = +tok[i++];
  i += 2; // Frame Time:
  const ft = +tok[i++];
  let nch = 0;
  for (const j of joints) {
    j.off = nch;
    nch += j.ch.length;
  }
  const data = new Float32Array(nFrames * nch);
  for (let f = 0; f < nFrames * nch; f++) data[f] = +tok[i++];
  const D2R = Math.PI / 180;
  const _q = new THREE.Quaternion();
  const _e = new THREE.Vector3();
  const AX = {
    X: new THREE.Vector3(1, 0, 0),
    Y: new THREE.Vector3(0, 1, 0),
    Z: new THREE.Vector3(0, 0, 1),
  };
  const pose = (f) => {
    const base = f * nch;
    for (const j of joints) {
      const b = j.bone;
      b.position.copy(j.rest);
      b.quaternion.identity();
      for (let c = 0; c < j.ch.length; c++) {
        const v = data[base + j.off + c];
        const name = j.ch[c];
        const ax = name[0];
        if (name.endsWith('position')) {
          _e.set(0, 0, 0);
          _e[ax.toLowerCase()] = v;
          b.position.add(_e);
        } else {
          // channels listed outermost first: q = q * R(axis)
          b.quaternion.multiply(_q.setFromAxisAngle(AX[ax], v * D2R));
        }
      }
    }
  };
  const bones = {};
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
  });
  return { root, bones, joints, nFrames, frameTime: ft, pose };
}

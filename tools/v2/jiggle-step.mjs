#!/usr/bin/env node
// Jiggle step test (Nov 22): drives the shared soft-tissue springs (src/player/softTissue.js) with a scripted body
// motion (stand, jump and land, run, sudden stop) at 60 fps and at 15 fps, and prints per event the peak chest offset,
// the overshoot and the settle time (offset back under 10 % of its peak for good).
//   node tools/v2/jiggle-step.mjs
import * as THREE from 'three';
import { createSoftSprings } from '../../src/player/softTissue.js';

function body() {
  const root = new THREE.Object3D();
  const hips = new THREE.Object3D();
  hips.name = 'mixamorigHips';
  hips.position.y = 1;
  const spine = new THREE.Object3D();
  spine.name = 'mixamorigSpine2';
  spine.position.y = 0.35;
  const head = new THREE.Object3D();
  head.name = 'mixamorigHead';
  head.position.y = 0.3;
  root.add(hips);
  hips.add(spine);
  spine.add(head);
  return root;
}

// root position at time t: stand 0.5 s, jump (v0 4 m/s up) at 0.5 s, run from 2.0 s at 6 m/s, hard stop at 3.0 s
function pose(t) {
  let y = 0;
  const tj = t - 0.5;
  const air = (2 * 4) / 9.8;
  if (tj > 0 && tj < air) {
    y = 4 * tj - 0.5 * 9.8 * tj * tj;
  }
  let z = 0;
  if (t > 2) {
    const tr = Math.min(t, 3) - 2;
    z = -6 * tr;
    if (t > 3) {
      // stop within 0.12 s
      const ts = Math.min(t - 3, 0.12);
      z += -(6 * ts - (6 / 0.24) * ts * ts);
    }
  }
  return { y, z };
}

function run(fps) {
  const root = body();
  const S = createSoftSprings(root, ['chest', 'glutes'], 1);
  const dt = 1 / fps;
  const trace = [];
  for (let t = 0; t < 4.5; t += dt) {
    const p = pose(t);
    root.position.set(0, p.y, p.z);
    root.updateMatrixWorld(true);
    S.step(dt);
    trace.push({
      t,
      x: S.regions[0].x.length() * 100,
      y: S.regions[0].x.y * 100,
    });
  }
  const landAt = 0.5 + (2 * 4) / 9.8;
  function event(name, t0, t1) {
    const seg = trace.filter((s) => s.t >= t0 && s.t < t1);
    let peak = 0;
    let peakT = t0;
    for (const s of seg) {
      if (s.x > peak) {
        peak = s.x;
        peakT = s.t;
      }
    }
    // overshoot: largest swing to the other side after the peak (vertical for the landing, any for the stop)
    let settle = t1;
    for (let i = seg.length - 1; i >= 0; i--) {
      if (seg[i].x > 0.1 * peak) {
        settle = seg[i].t;
        break;
      }
    }
    // zero crossings of the vertical offset after the event: number of visible bounces
    let cross = 0;
    for (let i = 1; i < seg.length; i++) {
      if (
        Math.sign(seg[i].y) !== Math.sign(seg[i - 1].y) &&
        Math.abs(seg[i].y) > 0.1 * peak
      )
        cross++;
    }
    return {
      event: name,
      peakCm: +peak.toFixed(2),
      peakAfterS: +(peakT - t0).toFixed(3),
      settleS: +(settle - t0).toFixed(3),
      bounces: cross,
    };
  }
  return [
    event('jump', 0.5, landAt),
    event('land', landAt, 2),
    event('stop', 3, 4.5),
  ];
}

for (const fps of [60, 15]) {
  for (const e of run(fps)) {
    console.log(JSON.stringify({ fps, ...e }));
  }
}

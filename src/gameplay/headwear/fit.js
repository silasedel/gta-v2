// Head fitting for worn masks and hats (headwear.v2.js). Everything is measured from the hero's own skinned mesh, so a
// mask fits Nico and Mari (and any later hero) without hand-tuning and never clips:
//   1. every vertex skinned (mostly) to the Head bone, hair included, is taken into the head bone's own space at bind
//      pose (bindMatrix, then the bone inverse);
//   2. a radial hull around a point inside the skull: for every direction (azimuth x elevation bin) the farthest vertex,
//      dilated and smoothed. Built from maxima, so anything wrapped on it sits OUTSIDE the skin and the hair;
//   3. landmarks from the hull's center line: nose tip, then eyes and mouth at fixed anatomical distances from it.
// Meshes built on the hull are children of the Head bone, so they follow every animation, ragdoll included.
import * as THREE from 'three';

const NAZ = 72; // azimuth bins (5 degrees)
const NEL = 48; // elevation bins (3.75 degrees)

function headBones(character) {
  const head = character.getBone?.('Head');
  if (!head) return null;
  const set = new Set();
  head.traverse((o) => set.add(o));
  return { head, set };
}

// LOD0 (or un-tagged) skinned meshes of the character
function bodyMeshes(root) {
  const out = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry?.attributes?.skinWeight) return;
    const tag = `${o.name} ${o.parent?.name || ''}`;
    if (/LOD[12]/.test(tag)) return;
    out.push(o);
  });
  return out;
}

// head vertices in the head bone's space at bind pose
function collectHead(character) {
  const hb = headBones(character);
  if (!hb) return null;
  const pts = [];
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  let inv = null;
  for (const mesh of bodyMeshes(character.root)) {
    const bones = mesh.skeleton?.bones || [];
    const hi = bones.indexOf(hb.head);
    if (hi < 0) continue;
    const inHead = bones.map((b) => hb.set.has(b));
    m.multiplyMatrices(mesh.skeleton.boneInverses[hi], mesh.bindMatrix);
    inv ||= mesh.skeleton.boneInverses[hi].clone();
    const g = mesh.geometry;
    const pos = g.attributes.position;
    const si = g.attributes.skinIndex;
    const sw = g.attributes.skinWeight;
    for (let i = 0; i < pos.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) {
        const b = si.getComponent(i, k);
        if (inHead[b]) w += sw.getComponent(i, k);
      }
      if (w < 0.6) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      pts.push(v.x, v.y, v.z);
    }
  }
  if (pts.length < 300) return null;
  return { pts: new Float32Array(pts), inv, bone: hb.head };
}

// the head frame: right / up / forward axes of the character expressed in head-bone space (bind world: +Y up, +Z ahead)
function frameOf(inv) {
  const n = new THREE.Matrix3().setFromMatrix4(inv);
  const U = new THREE.Vector3(0, 1, 0).applyMatrix3(n).normalize();
  const F = new THREE.Vector3(0, 0, 1).applyMatrix3(n);
  F.addScaledVector(U, -F.dot(U)).normalize();
  const R = new THREE.Vector3().crossVectors(U, F).normalize();
  return { R, U, F };
}

export function fitHead(character) {
  const H = collectHead(character);
  if (!H) return null;
  const { R, U, F } = frameOf(H.inv);
  const pts = H.pts;
  const n = pts.length / 3;
  // extents in the frame
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const p = new THREE.Vector3();
  const loc = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    p.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
    const a = [p.dot(R), p.dot(U), p.dot(F)];
    for (let k = 0; k < 3; k++) {
      loc[i * 3 + k] = a[k];
      lo[k] = Math.min(lo[k], a[k]);
      hi[k] = Math.max(hi[k], a[k]);
    }
  }
  const height = hi[1] - lo[1];
  // center: mid width, 58 % up the head, slightly behind mid depth (the face is the shallow side)
  const C = [
    (lo[0] + hi[0]) / 2,
    lo[1] + height * 0.58,
    lo[2] + (hi[2] - lo[2]) * 0.46,
  ];
  const r = new Float32Array(NAZ * NEL);
  for (let i = 0; i < n; i++) {
    const x = loc[i * 3] - C[0];
    const y = loc[i * 3 + 1] - C[1];
    const z = loc[i * 3 + 2] - C[2];
    const d = Math.hypot(x, y, z);
    if (d < 1e-6) continue;
    const az = Math.atan2(x, z); // 0 = straight ahead
    const el = Math.asin(y / d);
    const ia = Math.min(
      NAZ - 1,
      Math.floor(((az + Math.PI) / (2 * Math.PI)) * NAZ),
    );
    const ie = Math.min(
      NEL - 1,
      Math.floor(((el + Math.PI / 2) / Math.PI) * NEL),
    );
    const k = ie * NAZ + ia;
    if (d > r[k]) r[k] = d;
  }
  fillHoles(r);
  const dil = dilate(r);
  const sm = blur(dil);
  // never under the dilated maximum: smoothing must not pull the surface into the skin
  for (let k = 0; k < sm.length; k++) sm[k] = Math.max(sm[k], r[k]);
  const fit = {
    bone: H.bone,
    R,
    U,
    F,
    C: new THREE.Vector3(C[0], C[1], C[2]),
    height,
    unit: height / 0.25, // bone-space units per "average head meter" (heads are ~25 cm with hair)
    r: sm,
    lo,
    hi,
  };
  fit.radius = (az, el) => sample(sm, az, el);
  fit.point = (az, el, extra = 0, out = new THREE.Vector3()) =>
    pointOf(fit, az, el, extra, out);
  findLandmarks(fit);
  fit.skull = skullOf(fit);
  return fit;
}

// The skull without a bun or a ponytail: an ellipsoid from directions hair piled up at the back-top never reaches
// (sides, forehead, the top seen from the front). Hats wrap this, not the hull, so a bun pushes out of the cap's back
// opening (as it does in life) instead of blowing the whole cap up.
function skullOf(fit) {
  const side = Math.max(
    fit.radius(Math.PI / 2, 0.25) * Math.cos(0.25),
    fit.radius(-Math.PI / 2, 0.25) * Math.cos(0.25),
  );
  const front =
    fit.radius(0, fit.marks.browEl + 0.15) * Math.cos(fit.marks.browEl + 0.15);
  const back = front * 1.08;
  const top =
    Math.min(
      fit.radius(Math.PI / 2, 1.25) * Math.sin(1.25),
      fit.radius(0, 1.15) * Math.sin(1.15),
    ) * 1.06;
  return (az, el) => {
    const x = Math.sin(az) * Math.cos(el);
    const y = Math.sin(el);
    const z = Math.cos(az) * Math.cos(el);
    const c = z > 0 ? front : back;
    return 1 / Math.sqrt((x / side) ** 2 + (y / top) ** 2 + (z / c) ** 2);
  };
}

// a view of the fit whose surface never goes past k x the skull (hats); everything else is unchanged
export function cappedFit(fit, k = 1.1) {
  const f = Object.create(fit);
  f.radius = (az, el) =>
    Math.min(fit.radius(az, el), Math.max(fit.skull(az, el) * k, 0));
  f.point = (az, el, extra = 0, out = new THREE.Vector3()) =>
    pointOf(f, az, el, extra, out);
  return f;
}

function idx(ia, ie) {
  const a = ((ia % NAZ) + NAZ) % NAZ;
  const e = Math.max(0, Math.min(NEL - 1, ie));
  return e * NAZ + a;
}
function fillHoles(r) {
  for (let pass = 0; pass < 60; pass++) {
    let left = 0;
    const copy = r.slice();
    for (let ie = 0; ie < NEL; ie++)
      for (let ia = 0; ia < NAZ; ia++) {
        const k = ie * NAZ + ia;
        if (copy[k] > 0) continue;
        let s = 0;
        let c = 0;
        for (const [da, de] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const v = copy[idx(ia + da, ie + de)];
          if (v > 0) {
            s += v;
            c++;
          }
        }
        if (c) r[k] = s / c;
        else left++;
      }
    if (!left) break;
  }
}
function dilate(r) {
  const out = new Float32Array(r.length);
  for (let ie = 0; ie < NEL; ie++)
    for (let ia = 0; ia < NAZ; ia++) {
      let m = 0;
      for (let de = -1; de <= 1; de++)
        for (let da = -1; da <= 1; da++)
          m = Math.max(m, r[idx(ia + da, ie + de)]);
      out[ie * NAZ + ia] = m;
    }
  return out;
}
function blur(r) {
  const out = new Float32Array(r.length);
  const W = [1, 2, 1];
  for (let ie = 0; ie < NEL; ie++)
    for (let ia = 0; ia < NAZ; ia++) {
      let s = 0;
      let ws = 0;
      for (let de = -1; de <= 1; de++)
        for (let da = -1; da <= 1; da++) {
          const w = W[da + 1] * W[de + 1];
          s += w * r[idx(ia + da, ie + de)];
          ws += w;
        }
      out[ie * NAZ + ia] = s / ws;
    }
  return out;
}
// bilinear sample of the hull radius at (azimuth, elevation) in radians
function sample(r, az, el) {
  const fa = ((az + Math.PI) / (2 * Math.PI)) * NAZ - 0.5;
  const fe = ((el + Math.PI / 2) / Math.PI) * NEL - 0.5;
  const a0 = Math.floor(fa);
  const e0 = Math.floor(fe);
  const ta = fa - a0;
  const te = fe - e0;
  const v00 = r[idx(a0, e0)];
  const v10 = r[idx(a0 + 1, e0)];
  const v01 = r[idx(a0, e0 + 1)];
  const v11 = r[idx(a0 + 1, e0 + 1)];
  return (
    (v00 * (1 - ta) + v10 * ta) * (1 - te) + (v01 * (1 - ta) + v11 * ta) * te
  );
}
// a point on the hull (plus `extra` bone-space units outward), in head-bone space
export function pointOf(fit, az, el, extra, out) {
  const d = fit.radius(az, el) + extra;
  const ce = Math.cos(el);
  const x = Math.sin(az) * ce * d;
  const y = Math.sin(el) * d;
  const z = Math.cos(az) * ce * d;
  // C is stored in frame coordinates (right, up, forward): convert frame -> bone space
  const cx = fit.C.x + x;
  const cy = fit.C.y + y;
  const cz = fit.C.z + z;
  return out
    .set(0, 0, 0)
    .addScaledVector(fit.R, cx)
    .addScaledVector(fit.U, cy)
    .addScaledVector(fit.F, cz);
}

// nose tip = farthest point of the center line in front; eyes and mouth from average adult proportions around it
function findLandmarks(fit) {
  let best = -1;
  let noseEl = 0;
  for (let el = -0.6; el <= 0.35; el += 0.02) {
    const d = fit.radius(0, el) * Math.cos(el); // depth ahead of the center
    if (d > best) {
      best = d;
      noseEl = el;
    }
  }
  const depth = best; // center -> nose tip (bone units)
  const u = fit.unit;
  const faceR = depth - 0.012 * u; // the eye / mouth surface sits ~1.2 cm behind the nose tip plane
  const ang = (cm) => Math.atan2(cm * 0.01 * u, faceR);
  fit.marks = {
    noseEl,
    eyeEl: noseEl + ang(2.7),
    eyeAz: ang(3.2),
    mouthEl: noseEl - ang(2.5),
    chinEl: noseEl - ang(6.2),
    browEl: noseEl + ang(5.6),
    depth,
  };
}

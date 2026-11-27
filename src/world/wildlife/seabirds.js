// Keys coast birds: brown pelicans and laughing gulls as small vertex-colored meshes (one merged geometry per pose),
// drawn instanced by keysWildlife.v2.js. Local frame: +Z forward, y = 0 at the feet (standing) or the body (flying).
// Flying poses carry an `aWing` attribute (0 at the shoulder .. 1 at the tip) for the wing-flap vertex shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const COLORS = {
  pelican: {
    body: [0.36, 0.33, 0.29],
    back: [0.27, 0.25, 0.22],
    neck: [0.42, 0.3, 0.22],
    head: [0.93, 0.9, 0.78],
    bill: [0.62, 0.55, 0.42],
    pouch: [0.24, 0.22, 0.2],
    leg: [0.12, 0.12, 0.11],
    wing: [0.33, 0.31, 0.28],
    tip: [0.12, 0.11, 0.1],
  },
  gull: {
    body: [0.94, 0.94, 0.93],
    back: [0.55, 0.57, 0.61],
    neck: [0.95, 0.95, 0.94],
    head: [0.15, 0.15, 0.16],
    bill: [0.62, 0.12, 0.1],
    pouch: [0.62, 0.12, 0.1],
    leg: [0.35, 0.16, 0.14],
    wing: [0.56, 0.58, 0.62],
    tip: [0.07, 0.07, 0.08],
  },
};

// size of each species relative to the gull-sized template below
const SCALE = { pelican: 2.3, gull: 1 };

function paint(g, c, wing = 0) {
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.aWing) {
    g.setAttribute(
      'aWing',
      new THREE.BufferAttribute(new Float32Array(n).fill(wing), 1),
    );
  }
  g.deleteAttribute('uv');
  return g;
}

function ellipsoid(rx, ry, rz, x, y, z, rotX = 0) {
  const g = new THREE.SphereGeometry(1, 12, 8);
  g.scale(rx, ry, rz);
  g.rotateX(rotX);
  g.translate(x, y, z);
  return g;
}

// one wing as a tapered strip, sweeping back and drooping at the tip; the outer third is the tip color
function wing(side, span, chord, C) {
  const parts = [];
  const segs = [
    [0, 0.62, C.wing],
    [0.62, 1, C.tip],
  ];
  for (const [a, b, c] of segs) {
    const w = new THREE.PlaneGeometry(span * (b - a), chord, 3, 1);
    w.rotateX(-Math.PI / 2);
    w.translate(side * span * ((a + b) / 2), 0, 0);
    const p = w.attributes.position;
    const k = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const t = Math.abs(p.getX(i)) / span;
      k[i] = t;
      p.setZ(i, p.getZ(i) * (1 - 0.45 * t) - t * t * chord * 0.9);
      p.setY(i, p.getY(i) - t * t * 0.05);
    }
    w.setAttribute('aWing', new THREE.BufferAttribute(k, 1));
    w.computeVertexNormals();
    parts.push(paint(w, c));
  }
  return parts;
}

// kind: 'pelican' | 'gull'; pose: 'stand' | 'float' (sitting on the water, no legs, y = 0 at the waterline) | 'fly'
// (wings spread, aWing)
export function seabirdGeo(kind, pose) {
  const C = COLORS[kind];
  const pel = kind === 'pelican';
  const flying = pose === 'fly';
  const floating = pose === 'float';
  const P = [];
  const legH = flying ? 0 : floating ? -0.05 : 0.11;
  // body and folded wings (a darker mantle over the back)
  const bw = pel ? 0.075 : 0.058;
  const bl = pel ? 0.17 : 0.16;
  const pitch = flying || floating ? 0 : -0.12;
  P.push(paint(ellipsoid(bw, bw * 0.95, bl, 0, legH + 0.09, 0, pitch), C.body));
  if (!flying) {
    // folded wings: the mantle over the back, the long primaries crossing past the tail
    P.push(
      paint(
        ellipsoid(bw * 0.95, 0.04, bl * 0.95, 0, legH + 0.125, -0.02, pitch),
        C.back,
      ),
    );
    const tip = ellipsoid(
      bw * 0.45,
      0.016,
      pel ? 0.07 : 0.09,
      0,
      legH + 0.12,
      -bl - 0.02,
      -0.25,
    );
    P.push(paint(tip, C.tip));
  }
  const tail = new THREE.ConeGeometry(0.04, 0.1, 6);
  tail.rotateX(-Math.PI / 2 - (flying ? 0 : 0.25));
  tail.translate(0, legH + (flying ? 0.09 : 0.08), -0.19);
  P.push(paint(tail, flying ? C.body : C.back));
  // neck and head: a pelican's long neck folds back onto the shoulders, a gull's is short
  const neckPts = flying
    ? pel
      ? [
          [0, 0.1, 0.12],
          [0, 0.15, 0.13],
          [0, 0.14, 0.18],
        ]
      : [
          [0, 0.1, 0.13],
          [0, 0.12, 0.18],
        ]
    : pel
      ? [
          [0, legH + 0.13, 0.12],
          [0, legH + 0.2, 0.11],
          [0, legH + 0.25, 0.14],
        ]
      : [
          [0, legH + 0.13, 0.12],
          [0, legH + 0.18, 0.14],
        ];
  const curve = new THREE.CatmullRomCurve3(
    neckPts.map((p) => new THREE.Vector3(...p)),
  );
  P.push(
    paint(
      new THREE.TubeGeometry(curve, 6, pel ? 0.03 : 0.035, 6, false),
      C.neck,
    ),
  );
  const hp = neckPts[neckPts.length - 1];
  const hr = pel ? 0.04 : 0.032;
  const head = ellipsoid(hr, hr, hr * 1.25, hp[0], hp[1] + 0.02, hp[2] + 0.01);
  P.push(paint(head, pel ? C.head : flying ? C.body : C.head));
  // bill: a pelican's is long, pointing down onto the chest when standing, with the pouch under it
  const billLen = pel ? 0.15 : 0.045;
  const bill = new THREE.ConeGeometry(pel ? 0.014 : 0.009, billLen, 5);
  bill.rotateX(Math.PI / 2);
  const tilt = flying ? 0.05 : pel ? 0.75 : 0.1;
  bill.rotateX(tilt);
  bill.translate(
    hp[0],
    hp[1] + 0.015 - Math.sin(tilt) * billLen * 0.5,
    hp[2] + 0.04 + Math.cos(tilt) * billLen * 0.5,
  );
  P.push(paint(bill, C.bill));
  if (pel) {
    const pouch = ellipsoid(0.012, 0.022, billLen * 0.38, 0, 0, 0);
    pouch.rotateX(tilt);
    pouch.translate(
      hp[0],
      hp[1] - 0.01 - Math.sin(tilt) * billLen * 0.45,
      hp[2] + 0.03 + Math.cos(tilt) * billLen * 0.42,
    );
    P.push(paint(pouch, C.pouch));
  }
  if (flying) {
    for (const s of [-1, 1])
      P.push(...wing(s, pel ? 0.44 : 0.5, pel ? 0.12 : 0.1, C));
    const legs = new THREE.CylinderGeometry(0.006, 0.005, 0.12, 4);
    legs.rotateX(Math.PI / 2);
    legs.translate(0, 0.07, -0.2);
    P.push(paint(legs, C.leg));
  } else if (!floating) {
    for (const sx of [-0.025, 0.025]) {
      const l = new THREE.CylinderGeometry(0.006, 0.005, legH + 0.03, 4);
      l.translate(sx, (legH + 0.03) / 2, 0.01);
      P.push(paint(l, C.leg));
      const foot = new THREE.BoxGeometry(0.03, 0.004, 0.04);
      foot.translate(sx, 0.002, 0.03);
      P.push(paint(foot, C.leg));
    }
  }
  const g = mergeGeometries(P);
  g.scale(SCALE[kind], SCALE[kind], SCALE[kind]);
  g.computeBoundingSphere();
  return g;
}

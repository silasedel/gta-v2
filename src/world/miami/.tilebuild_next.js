// Miami city — per-tile builders: near (full detail), mid (single merged mesh), far (per chunk), colliders.
import * as THREE from 'three';
import {
  Batch,
  orient,
  wallStrip,
  parapet,
  palmGeometry,
  capPoly,
} from '../city/geo.js';
import { rng } from '../city/tex.js';
import {
  polyFrame,
  ribbon,
  sideWall,
  fillPoly,
  polyArea,
  quadUp,
  wallGaps,
  fillPolyDown,
} from './geom.js';

const PASTELS = [
  0xff9eb8, 0x7fe3d0, 0xffe08a, 0xbfa6ff, 0xffbf80, 0xa8eba0, 0x80d4ff,
  0xff8fa8, 0xf6efe4, 0xfff3d6, 0xffb3e6, 0x9ff0e8,
];
const OFFICE_TINTS = [
  0xf2ece2, 0xe8d2b4, 0xf5c9a8, 0xcfdce6, 0xefe0c8, 0xd9c4b4, 0xfaf3e8,
  0xe6b8a0, 0xc8d8c8, 0xf0d8a0, 0xd8c8e0,
];
const GLASS_TINTS = [
  0xb4d6f4, 0xa0eee4, 0xf0d0a4, 0xf0f6fa, 0xbce8cc, 0x9cc0ec, 0xdce8f4,
  0xc8f0ff,
];
const MED = [0xf4e4c8, 0xf2d6b0, 0xfbefe0, 0xe8c9a0, 0xfff3d6];
const NEONS = [0xff2bd6, 0x23f0ff, 0xff7a1a, 0x9d4dff, 0x3dff8f, 0xff3366];
const SIDEWALK_W = 3.0,
  CURB = 0.15;
import { VARIANTS, pickFacade } from './facades.js';
import { boatVariants, BOAT_LEN } from './boats.js';
const FAC = {
  ...VARIANTS,
  office: [8, 8, 24, 28],
  deco: [4, 4, 16, 13.6],
  glass: [16, 16, 32, 64],
  band: [16, 8, 24, 30.4],
  warehouse: [6, 1, 24, 12],
};

export function createTileBuilder(ctx) {
  const {
    M,
    provider,
    root,
    world,
    RAPIER,
    zoneAt,
    nodeAt,
    models = {},
    onProps = null,
    onSidewalk = null,
    groundAt = null,
    roadDirAt = null,
    isWater = null,
    roadDist = null,
  } = ctx;
  // ELEVATED agent's module (src/world/miami/elevated.js) owns decks, ramps, barriers and piers when present; otherwise our own deck code runs
  const elevated = ctx.elevated || null;
  const owned = (r) =>
    !!(
      elevated &&
      elevated.ownsEdge &&
      (() => {
        try {
          return elevated.ownsEdge(r.edgeId ?? r.id);
        } catch (e) {
          return false;
        }
      })()
    );
  const okFoot = onSidewalk || (() => true);
  const gY = groundAt || (() => 0);
  const gY0 = (x, z) => {
    const y = gY(x, z);
    return y > 0.5 ? 0 : y;
  }; // ground under any bridge deck (groundAt returns the deck top over bridges)
  // tiles may load asynchronously (data.js): builders wait by yielding
  const getTileG = provider.waitTile
    ? (i, j) => provider.waitTile(i, j)
    : function* (i, j) {
        return provider.getTile(i, j);
      };
  const BOXG = new THREE.BoxGeometry(1, 1, 1),
    CYLG = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const tm = new THREE.Matrix4(),
    tq = new THREE.Quaternion(),
    tp = new THREE.Vector3(),
    ts = new THREE.Vector3(),
    te = new THREE.Euler();
  const mat4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) =>
    tm.compose(
      tp.set(x, y, z),
      tq.setFromEuler(te.set(0, ry, 0)),
      ts.set(sx, sy, sz),
    );
  const dummy = new THREE.Object3D();

  // ---- shared prop geometry ----
  const pr = rng(4242);
  const palmVariants = [];
  for (let v = 0; v < 6; v++) {
    const H = 6 + v * 2 + pr();
    palmVariants.push(
      palmGeometry(v * 2.3 + 1, H, 0.03 + pr() * 0.25, pr, {
        bow: (pr() - 0.5) * 2,
        fronds: 9 + ((pr() * 8) | 0),
        frondLen: 0.8 + pr() * 0.45 + H * 0.015,
        droop: 0.75 + pr() * 0.7,
      }),
    );
  }
  const mergeParts = (parts) => {
    const b = new Batch();
    for (const [g, m, c] of parts)
      b.addGeometry(g, m.clone ? m.clone() : m, c ?? 0xffffff);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    return g;
  };
  const m4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(sx, sy, sz),
    );
  const lampPoleG = mergeParts([
    [new THREE.CylinderGeometry(0.07, 0.11, 7.5, 8), m4(0, 3.75, 0)],
    [new THREE.CylinderGeometry(0.2, 0.24, 0.6, 8), m4(0, 0.3, 0)],
    [BOXG, m4(0, 7.35, 1.1, 0, 0.09, 0.09, 2.3)],
  ]);
  const lampHeadG = mergeParts([[BOXG, m4(0, 7.22, 2.25, 0, 0.42, 0.14, 0.9)]]);
  const mastG = mergeParts([
    [new THREE.CylinderGeometry(0.11, 0.15, 6.4, 8), m4(0, 3.2, 0)],
    [BOXG, m4(3.6, 6.25, 0, 0, 7.2, 0.14, 0.14)],
  ]);
  const sigHeadG = mergeParts([
    [BOXG, m4(0, 0, 0, 0, 0.42, 1.15, 0.32), 0x2a2d24],
    [BOXG, m4(0, 0.36, 0.17, 0, 0.3, 0.3, 0.02), 0xff3020],
    [BOXG, m4(0, 0, 0.17, 0, 0.3, 0.3, 0.02), 0x332200],
    [BOXG, m4(0, -0.36, 0.17, 0, 0.3, 0.3, 0.02), 0x103018],
  ]);
  const sigMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    emissive: 0x000000,
  });
  const acG = mergeParts([[BOXG, m4(0, 0.55, 0, 0, 1.8, 1.1, 1.3)]]);
  const poolG = new THREE.PlaneGeometry(11, 11);
  poolG.rotateX(-Math.PI / 2);
  const beaconG = new THREE.SphereGeometry(0.35, 6, 4);
  const boatG = (() => {
    const hull = new THREE.BoxGeometry(2.6, 1.1, 8, 1, 1, 4);
    const HP = hull.attributes.position;
    for (let i = 0; i < HP.count; i++) {
      const z = HP.getZ(i),
        y = HP.getY(i),
        k = Math.max(0, z / 4);
      HP.setX(i, HP.getX(i) * (1 - 0.92 * k * k) * (y < 0 ? 0.75 : 1));
      if (y > 0) HP.setY(i, y + k * 0.35);
    }
    hull.computeVertexNormals();
    return mergeParts([
      [hull, m4(0, 0.25, 0), 0xffffff],
      [BOXG, m4(0, 1.15, -1.0, 0, 1.9, 0.9, 2.6), 0xf2f2f2],
      [BOXG, m4(0, 1.3, 0.35, 0, 1.7, 0.6, 0.08), 0x2a4a5a],
      [BOXG, m4(0, 0.55, 0, 0, 2.62, 0.18, 7.0), 0x1f6f9f],
    ]);
  })();
  const boatGs = boatVariants();
  const containerMat = new THREE.MeshStandardMaterial({
    roughness: 0.6,
    metalness: 0.35,
  });
  const blobG = (() => {
    const g = new THREE.IcosahedronGeometry(0.9, 1);
    const P = g.attributes.position;
    const br = rng(17);
    for (let i = 0; i < P.count; i++) {
      const k = 0.82 + br() * 0.36;
      P.setXYZ(i, P.getX(i) * k * 1.1, P.getY(i) * k * 0.8, P.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  })();
  const blobMat = new THREE.MeshStandardMaterial({
    roughness: 0.9,
    flatShading: true,
  });
  // leaf-card bush: 7 intersecting alpha-tested cards around a dome; u in [u0,u0+0.5] selects leaves (0) or flowers (0.5) in the atlas
  function cardBush(u0) {
    const b = new Batch(),
      card = new THREE.PlaneGeometry(1.8, 1.3),
      w = new THREE.Color(1, 1, 1);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI,
        tilt = k % 2 ? 0.35 : -0.25,
        y = k < 4 ? 0.62 : 0.85;
      b.addGeometry(
        card,
        new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a * 2) * 0.12, y, Math.sin(a * 2) * 0.12),
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(tilt, a, 0, 'YXZ'),
          ),
          new THREE.Vector3(1, 1, 1),
        ),
        w,
        [0.5, 1],
        [u0, 0],
      );
    }
    const top = new THREE.PlaneGeometry(1.5, 1.5);
    top.rotateX(-Math.PI / 2);
    b.addGeometry(top, m4(0, 1.15, 0), w, [0.5, 1], [u0, 0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    // normals point up/out for soft foliage lighting
    const N = g.attributes.normal,
      P = g.attributes.position;
    for (let i = 0; i < N.count; i++) {
      const x = P.getX(i),
        y = P.getY(i) - 0.3,
        z = P.getZ(i),
        l = Math.hypot(x, y, z) || 1;
      N.setXYZ(i, x / l, Math.abs(y / l) + 0.4, z / l);
    }
    g.normalizeNormals();
    return g;
  }
  const leafG = cardBush(0),
    flowerG = cardBush(0.5);
  const oatsG = (() => {
    const b = new Batch(),
      c = new THREE.PlaneGeometry(0.9, 1.1),
      w = new THREE.Color(1, 1, 1);
    for (let k = 0; k < 3; k++)
      b.addGeometry(c, m4(0, 0.55, 0, (k / 3) * Math.PI), w, [0.5, 1], [0, 0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    return g;
  })();
  const duneG = (() => {
    const g = new THREE.SphereGeometry(
      1,
      14,
      6,
      0,
      Math.PI * 2,
      0,
      Math.PI / 2,
    );
    const uv = g.attributes.uv,
      P = g.attributes.position;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, P.getX(i) * 0.8, P.getZ(i) * 0.8);
    return g;
  })();
  const bikeG = (() => {
    const parts = [];
    for (let k = -2; k <= 2; k++)
      parts.push(
        [BOXG, m4(k * 0.7, 0.45, -0.3, 0, 0.05, 0.9, 0.05), 0x9aa3a8],
        [BOXG, m4(k * 0.7, 0.45, 0.3, 0, 0.05, 0.9, 0.05), 0x9aa3a8],
        [BOXG, m4(k * 0.7, 0.9, 0, 0, 0.05, 0.05, 0.65), 0x9aa3a8],
      );
    return mergeParts(parts);
  })();
  const kioskG = mergeParts([
    [BOXG, m4(0, 0.6, 0, 0, 2.4, 1.0, 1.4), 0xffffff],
    [BOXG, m4(0, 1.15, 0, 0, 2.5, 0.08, 1.5), 0xd9d4cc],
    [
      new THREE.CylinderGeometry(0.33, 0.33, 0.12, 12).rotateX(Math.PI / 2),
      m4(-0.8, 0.33, 0.72),
      0x222222,
    ],
    [
      new THREE.CylinderGeometry(0.33, 0.33, 0.12, 12).rotateX(Math.PI / 2),
      m4(0.8, 0.33, 0.72),
      0x222222,
    ],
    [BOXG, m4(-1.05, 1.85, 0, 0, 0.06, 1.4, 0.06), 0xdddddd],
    [BOXG, m4(1.05, 1.85, 0, 0, 0.06, 1.4, 0.06), 0xdddddd],
    [BOXG, m4(0, 2.6, 0, 0, 2.8, 0.12, 1.9), 0xffffff],
    [BOXG, m4(0, 2.48, 0.96, 0, 2.8, 0.3, 0.04), 0xffffff],
  ]);
  const hutG = mergeParts([
    [BOXG, m4(-1.1, 1.1, -1.1, 0, 0.18, 2.2, 0.18), 0xf2f2f2],
    [BOXG, m4(1.1, 1.1, -1.1, 0, 0.18, 2.2, 0.18), 0xf2f2f2],
    [BOXG, m4(-1.1, 1.1, 1.1, 0, 0.18, 2.2, 0.18), 0xf2f2f2],
    [BOXG, m4(1.1, 1.1, 1.1, 0, 0.18, 2.2, 0.18), 0xf2f2f2],
    [BOXG, m4(0, 2.35, 0, 0, 3.0, 0.15, 3.0), 0xf2f2f2],
    [BOXG, m4(0, 3.5, 0, 0, 2.6, 2.1, 2.6), 0xffffff],
    [BOXG, m4(0, 3.7, 1.32, 0, 2.1, 0.9, 0.04), 0x2a4a5a],
    [BOXG, m4(0, 4.75, 0, 0, 3.4, 0.18, 3.4), 0xffffff],
    [BOXG, m4(0, 1.2, -3.2, 0, 1.1, 0.12, 4.6), 0xe8dcc8],
    [BOXG, m4(0.4, 5.6, 0, 0, 0.06, 1.8, 0.06), 0xdddddd],
  ]);
  const hutMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const cafeG = mergeParts([
    [
      new THREE.CylinderGeometry(0.45, 0.45, 0.04, 14),
      m4(0, 0.75, 0),
      0xf4f4f4,
    ],
    [new THREE.CylinderGeometry(0.04, 0.04, 0.75, 6), m4(0, 0.37, 0), 0x333333],
    [BOXG, m4(-0.8, 0.45, 0, 0, 0.42, 0.05, 0.42), 0x2e6e8e],
    [BOXG, m4(-1.0, 0.7, 0, 0, 0.05, 0.5, 0.42), 0x2e6e8e],
    [BOXG, m4(0.8, 0.45, 0, 0, 0.42, 0.05, 0.42), 0x2e6e8e],
    [BOXG, m4(1.0, 0.7, 0, 0, 0.05, 0.5, 0.42), 0x2e6e8e],
  ]);
  const umbG = mergeParts([
    [new THREE.ConeGeometry(1.5, 0.55, 10, 1, true), m4(0, 2.35, 0)],
    [new THREE.CylinderGeometry(0.03, 0.03, 2.4, 5), m4(0, 1.2, 0)],
  ]);
  const umbMat = new THREE.MeshStandardMaterial({
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const bulbG = new THREE.SphereGeometry(0.07, 6, 4);
  const grateG = mergeParts([
    [BOXG, m4(0, 0.01, 0, 0, 1.6, 0.02, 1.6), 0x3a3633],
    [BOXG, m4(0, 0.016, 0, 0, 1.0, 0.02, 1.0), 0x5a4a38],
  ]);
  const boatMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.35,
    metalness: 0.1,
  });
  if (M.timeU)
    boatMat.onBeforeCompile = (sh) => {
      sh.uniforms.uBoatTime = M.timeU;
      sh.vertexShader =
        'uniform float uBoatTime;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float bph = fract(sin(dot(vec2(instanceMatrix[3][0], instanceMatrix[3][2]), vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
        transformed.y += sin(uBoatTime * 1.1 + bph) * 0.12 + transformed.x * sin(uBoatTime * 0.9 + bph * 2.0) * 0.035 + transformed.z * sin(uBoatTime * 0.7 + bph) * 0.012;
      #endif`,
        );
    };
  const signPostG = mergeParts([
    [new THREE.CylinderGeometry(0.05, 0.06, 3.5, 6), m4(0, 1.75, 0), 0x8a9096],
    [BOXG, m4(0, 2.35, 0.07, 0, 0.46, 0.6, 0.02), 0xf2f2ee],
    [BOXG, m4(0, 2.55, 0.082, 0, 0.36, 0.12, 0.004), 0xc0262b],
    [BOXG, m4(0, 2.22, 0.082, 0, 0.3, 0.05, 0.004), 0x1d1d1d],
    [BOXG, m4(0, 2.12, 0.082, 0, 0.26, 0.05, 0.004), 0x1d1d1d],
  ]); // pole + parking-regulation plate
  const acMat = new THREE.MeshStandardMaterial({
    color: 0xc9cdd0,
    roughness: 0.5,
    metalness: 0.4,
  });
  const pierMat = new THREE.MeshStandardMaterial({
    color: 0xc8c6c0,
    roughness: 0.8,
  });

  // ---- global instance pools: ONE InstancedMesh per (geometry, material) shared by all near tiles ----
  // tiles add instances on build and remove them on dispose (swap-remove keeps the pool dense).
  const pools = new Map(),
    _col = new THREE.Color();
  function getPool(geom, mat, colors, cast, depth) {
    const key = geom.uuid + '|' + mat.uuid + (colors ? '|c' : '');
    let p = pools.get(key);
    if (!p) {
      p = {
        cap: 0,
        count: 0,
        owner: [],
        mesh: null,
        colors,
        cast,
        depth,
        geom,
        mat,
      };
      growPool(p, 256);
      pools.set(key, p);
    }
    return p;
  }
  // Instances live in CPU source arrays (p.src / p.srcC, swap-remove dense); the InstancedMesh only receives the subset that can
  // matter this frame (cullPools: view frustum + shadow margin + a per-size draw distance), so a pool spanning every near tile
  // no longer draws (and shadow-casts) every palm / bin in a 700 m square each frame.
  function growPool(p, cap) {
    const im = new THREE.InstancedMesh(p.geom, p.mat, cap);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (p.colors) {
      im.setColorAt(0, _col.set(0xffffff));
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    const src = new Float32Array(cap * 16),
      srcC = p.colors ? new Float32Array(cap * 3) : null;
    if (p.src) {
      src.set(p.src.subarray(0, p.count * 16));
      if (srcC) srcC.set(p.srcC.subarray(0, p.count * 3));
    }
    if (p.mesh) {
      im.renderOrder = p.mesh.renderOrder;
      root.remove(p.mesh);
      p.mesh.dispose();
    }
    p.src = src;
    p.srcC = srcC;
    if (!p.geom.boundingSphere) p.geom.computeBoundingSphere();
    const bs = p.geom.boundingSphere;
    p.rad = bs.radius + bs.center.length();
    p.cy = bs.center.y;
    p.maxD = Math.max(140, Math.min(480, p.rad * 70));
    im.count = 0;
    im.frustumCulled = false;
    im.castShadow = p.cast;
    im.receiveShadow = true;
    if (p.depth) im.customDepthMaterial = p.depth;
    p.mesh = im;
    p.cap = cap;
    p.dirty = true;
    root.add(im);
  }
  const _frus = new THREE.Frustum(),
    _pm = new THREE.Matrix4(),
    _cullPos = new THREE.Vector3(1e9, 0, 0),
    _cullDir = new THREE.Vector3(),
    _cd = new THREE.Vector3();
  const cullStats = { pools: 0, src: 0, drawn: 0, ms: 0 };
  function cullPools(cam, force = false) {
    if (!cam) return cullStats;
    cam.getWorldDirection(_cd);
    let anyDirty = force;
    for (const p of pools.values())
      if (p.dirty) {
        anyDirty = true;
        break;
      }
    if (
      !anyDirty &&
      cam.position.distanceToSquared(_cullPos) < 2.25 &&
      _cd.dot(_cullDir) > 0.9985
    )
      return cullStats;
    const t0 = performance.now();
    _cullPos.copy(cam.position);
    _cullDir.copy(_cd);
    cam.updateMatrixWorld();
    _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _frus.setFromProjectionMatrix(_pm);
    const PL = _frus.planes,
      cx = cam.position.x,
      cz = cam.position.z;
    let srcN = 0,
      drawn = 0;
    for (const p of pools.values()) {
      const im = p.mesh,
        S = p.src,
        D = im.instanceMatrix.array,
        SC = p.srcC,
        DC = SC ? im.instanceColor.array : null,
        md2 = p.maxD * p.maxD;
      let n = 0;
      for (let i = 0; i < p.count; i++) {
        const o = i * 16,
          sc =
            Math.sqrt(
              S[o] * S[o] + S[o + 1] * S[o + 1] + S[o + 2] * S[o + 2],
            ) || 1,
          x = S[o + 12],
          y = S[o + 13] + p.cy * sc,
          z = S[o + 14];
        const dx = x - cx,
          dz = z - cz;
        if (dx * dx + dz * dz > md2) continue;
        const r = p.rad * sc + 18;
        let vis = true; // 18 m margin: off-screen casters still throw their shadows into view
        for (let k = 0; k < 6; k++) {
          const pl = PL[k];
          if (
            pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant <
            -r
          ) {
            vis = false;
            break;
          }
        }
        if (!vis) continue;
        {
          for (let k = 0; k < 16; k++) D[n * 16 + k] = S[o + k];
          if (SC) {
            DC[n * 3] = SC[i * 3];
            DC[n * 3 + 1] = SC[i * 3 + 1];
            DC[n * 3 + 2] = SC[i * 3 + 2];
          }
        }
        n++;
      }
      im.count = n;
      im.instanceMatrix.clearUpdateRanges();
      im.instanceMatrix.addUpdateRange(0, Math.max(16, n * 16));
      im.instanceMatrix.needsUpdate = true;
      if (SC) {
        im.instanceColor.clearUpdateRanges();
        im.instanceColor.addUpdateRange(0, Math.max(3, n * 3));
        im.instanceColor.needsUpdate = true;
      }
      p.dirty = false;
      srcN += p.count;
      drawn += n;
    }
    cullStats.pools = pools.size;
    cullStats.src = srcN;
    cullStats.drawn = drawn;
    cullStats.ms = +(performance.now() - t0).toFixed(2);
    return cullStats;
  }
  const _m16 = new THREE.Matrix4();
  function poolAdd(p, items) {
    const h = { p, idx: [] };
    if (p.count + items.length > p.cap)
      growPool(p, Math.max(p.cap * 2, p.count + items.length + 64));
    for (const it of items) {
      const i = p.count++;
      dummy.position.set(it.x, it.y || 0, it.z);
      dummy.rotation.set(0, it.ry || 0, 0);
      if (it.sx || it.sy) dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      else dummy.scale.setScalar(it.s || 1);
      dummy.updateMatrix();
      p.src.set(dummy.matrix.elements, i * 16);
      if (p.colors) {
        _col.set(it.color ?? 0xffffff);
        p.srcC[i * 3] = _col.r;
        p.srcC[i * 3 + 1] = _col.g;
        p.srcC[i * 3 + 2] = _col.b;
      }
      p.owner[i] = [h, h.idx.length];
      h.idx.push(i);
    }
    p.dirty = true;
    return h;
  }
  function poolRemove(h) {
    const p = h.p,
      M4 = p.src,
      C3 = p.colors ? p.srcC : null;
    const idx = h.idx.slice().sort((a, b) => b - a);
    for (const i of idx) {
      const last = --p.count;
      if (i !== last) {
        M4.copyWithin(i * 16, last * 16, last * 16 + 16);
        if (C3) C3.copyWithin(i * 3, last * 3, last * 3 + 3);
        const o = p.owner[last];
        p.owner[i] = o;
        o[0].idx[o[1]] = i;
      }
      p.owner[last] = undefined;
    }
    h.idx.length = 0;
    p.dirty = true;
  }
  function poolSetMatrix(p, i, m) {
    p.src.set(m.elements, i * 16);
    p.dirty = true;
  }
  function inst(
    group,
    geom,
    mat,
    items,
    { cast = false, colors = false, depth = null } = {},
  ) {
    if (!items.length) return null;
    const p = getPool(geom, mat, colors, cast, depth);
    (group.userData.handles ||= []).push(poolAdd(p, items));
    return p.mesh;
  }
  const meshOf = (batch, mat, { cast = true, receive = true } = {}) => {
    if (batch.empty) return null;
    const m = batch.build(mat, { cast, receive });
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    return m;
  };

  // ---- style selection ----
  function styleFor(b, zone, seed) {
    if (b._forceStyle) return b._forceStyle;
    const r = rng(seed)();
    if (b.style) {
      // DATA agent's archetype
      switch (b.style) {
        case 'tower':
          return r < 0.6 ? 'glass' : r < 0.85 ? 'band' : 'office';
        case 'deco':
          return 'deco';
        case 'house':
          return 'house';
        case 'industrial':
          return 'warehouse';
        case 'garage':
          return 'band';
        case 'canopy':
          return 'canopy';
        case 'midrise':
          return r < 0.2 ? 'glass' : r < 0.55 ? 'band' : 'office';
        case 'lowrise':
          return zone === 'beach' || zone === 'nightlife'
            ? 'deco'
            : zone === 'residential'
              ? 'house'
              : r < 0.5
                ? 'deco'
                : 'office';
      }
    }
    if (
      zone === 'port' ||
      zone === 'industrial' ||
      /warehouse|industrial|hangar|shed|storage/.test(b.kind)
    )
      return 'warehouse';
    if (b.h > 45) return r < 0.6 ? 'glass' : r < 0.85 ? 'band' : 'office';
    if (zone === 'beach' || zone === 'nightlife') return 'deco';
    if (b.h > 16) return r < 0.25 ? 'glass' : r < 0.55 ? 'band' : 'office';
    if (
      zone === 'residential' ||
      b.kind === 'house' ||
      b.kind === 'residential' ||
      b.kind === 'detached'
    )
      return 'house';
    return r < 0.5 ? 'deco' : 'office';
  }
  const hash = (n) => {
    let x = Math.imul(n | 0, 2654435761) ^ (n >>> 13);
    x = Math.imul(x ^ (x >>> 16), 2246822507);
    return (x >>> 0) / 4294967296;
  };

  // polygon grown/shrunk by ~d metres (centroid scaling; fine for the mostly convex tower/podium footprints)
  function scalePoly(pts, cx, cz, d) {
    let r = 0;
    for (const [x, z] of pts) r += Math.hypot(x - cx, z - cz);
    r = r / pts.length || 1;
    const k = Math.max(0.45, 1 + d / r);
    return pts.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
  }
  // box hanging off an oriented polygon edge (balcony slabs): top, bottom, front and two sides, written directly
  function edgeSlab(batch, ax, az, bx, bz, nx, nz, y, depth, thick, col) {
    const P = (x, z, yy) => [x, yy, z],
      o = [nx * depth, nz * depth];
    const a0 = P(ax, az, y),
      b0 = P(bx, bz, y),
      a1 = P(ax + o[0], az + o[1], y),
      b1 = P(bx + o[0], bz + o[1], y);
    const up = (p, t) => [p[0], p[1] + t, p[2]];
    const tri = (A, Bq, C, n) => {
      for (const v of [A, Bq, C])
        batch.vert(v[0], v[1], v[2], n[0], n[1], n[2], 0, 0, col);
    };
    const quad = (A, Bq, C, D, n) => {
      tri(A, Bq, C, n);
      tri(A, C, D, n);
    };
    quad(up(a0, thick), up(a1, thick), up(b1, thick), up(b0, thick), [0, 1, 0]);
    quad(a0, b0, b1, a1, [0, -1, 0]);
    quad(a1, up(a1, thick), up(b1, thick), b1, [nx, 0, nz]);
    quad(a0, up(a0, thick), up(a1, thick), a1, [-(bz - az), 0, bx - ax]);
    quad(b1, up(b1, thick), up(b0, thick), b0, [bz - az, 0, -(bx - ax)]);
  }
  function towerShape(b, outer, seed, h) {
    const r1 = hash(seed + 51),
      r3 = hash(seed + 53);
    const podH = Math.min(h * 0.35, 4.2 + (2 + ((r1 * 6) | 0)) * 3.6);
    const d = Math.min(8, Math.max(3, Math.sqrt(b.area) * 0.12)),
      body = scalePoly(outer, b.cx, b.cz, -d);
    const tall = h > 120,
      hA = tall ? h * (0.72 + r3 * 0.1) : h,
      top = tall ? scalePoly(body, b.cx, b.cz, -3) : body;
    return { podH, body, tall, hA, top, kind: hash(seed + 56) };
  }
  const isTower = (b, style) =>
    !b.part &&
    (b.minH || 0) < 0.5 &&
    b.h > 45 &&
    b.area > 450 &&
    (style === 'glass' || style === 'band' || style === 'office');
  function buildTower(B, b, outer, opts, style, color, seed, h) {
    const r1 = hash(seed + 51),
      r2 = hash(seed + 52),
      r3 = hash(seed + 53);
    // podium: 3-8 floors on the full footprint, built through the normal path (storefronts, roof, AC, colliders)
    const podH = Math.min(h * 0.35, 4.2 + (2 + ((r1 * 6) | 0)) * 3.6);
    const podStyle = r2 < 0.5 ? 'band' : 'office';
    buildBuilding(
      B,
      { ...b, h: podH, _forceStyle: podStyle, _noTower: true, colour: null },
      opts,
    );
    // body: inset glass (or concrete for condo/office towers), second setback on the tallest
    const d = Math.min(8, Math.max(3, Math.sqrt(b.area) * 0.12));
    const body = scalePoly(outer, b.cx, b.cz, -d);
    const tall = h > 120,
      hA = tall ? h * (0.72 + r3 * 0.1) : h;
    const top = tall ? scalePoly(body, b.cx, b.cz, -3) : body;
    const bstyle = pickFacade(
      style,
      b.zone || zoneAt(b.cx, b.cz),
      hash(seed + 91),
    );
    const [bays, fl, tw, th] = FAC[bstyle],
      uOff = ((hash(seed + 1) * bays) | 0) / bays,
      vOff = ((hash(seed + 2) * fl) | 0) / fl;
    const tint =
      style === 'glass'
        ? color
        : new THREE.Color(OFFICE_TINTS[(hash(seed + 54) * 11) | 0]);
    wallStrip(B[bstyle], body, podH, hA, tw, th, tint, uOff, vOff - podH / th);
    if (tall) {
      fillPoly(B.roof, [body], hA, new THREE.Color(0x8a8f94), 1 / 6);
      wallStrip(B[bstyle], top, hA, h, tw, th, tint, uOff, vOff - hA / th);
    }
    fillPoly(B.roof, [top], h, new THREE.Color(0x80868c), 1 / 6);
    if (opts.coll) {
      wallStrip(opts.coll, body, podH, hA, 10, 10, new THREE.Color(0xffffff));
      fillPoly(opts.coll, [body], hA, 0xffffff, 1);
      if (tall) {
        wallStrip(opts.coll, top, hA, h, 10, 10, new THREE.Color(0xffffff));
        fillPoly(opts.coll, [top], h, 0xffffff, 1);
      }
    }
    // condo balcony stacks (Brickell / Edgewater): slabs + glass rails on the two longest body faces
    const zone = b.zone || zoneAt(b.cx, b.cz);
    if (
      style !== 'glass' &&
      (zone === 'residential' || zone === 'business') &&
      hash(seed + 55) < 0.6 &&
      B.shopGlass
    ) {
      const edges = body
        .map((p, i) => [p, body[(i + 1) % body.length]])
        .map(([p, q]) => ({ p, q, L: Math.hypot(q[0] - p[0], q[1] - p[1]) }))
        .sort((a, c) => c.L - a.L)
        .slice(0, 2);
      const slabC = new THREE.Color(0xf2efe8),
        white = new THREE.Color(0xffffff);
      for (const { p, q, L } of edges) {
        if (L < 10) continue;
        const tx = (q[0] - p[0]) / L,
          tz = (q[1] - p[1]) / L,
          nx = -tz,
          nz = tx,
          m = 1.5;
        const ax = p[0] + tx * m,
          az = p[1] + tz * m,
          bx = q[0] - tx * m,
          bz = q[1] - tz * m;
        for (let y = podH + 3.2; y < hA - 2.5; y += 3.2) {
          edgeSlab(B.trim, ax, az, bx, bz, nx, nz, y, 1.7, 0.2, slabC);
          const fx = nx * 1.68,
            fz = nz * 1.68,
            y1 = y + 0.2,
            y2 = y + 1.25;
          for (const v of [
            [ax + fx, y1, az + fz],
            [bx + fx, y1, bz + fz],
            [bx + fx, y2, bz + fz],
            [ax + fx, y1, az + fz],
            [bx + fx, y2, bz + fz],
            [ax + fx, y2, az + fz],
          ])
            B.shopGlass.vert(v[0], v[1], v[2], nx, 0, nz, 0, 0, white);
        }
      }
    }
    // crown
    const kind = hash(seed + 56);
    let crownTop = h;
    if (kind < 0.3) {
      // rooftop mechanical screen
      const scr = scalePoly(top, b.cx, b.cz, -2.5);
      wallStrip(B.trim, scr, h, h + 4.5, 10, 10, new THREE.Color(0x5d6266));
      crownTop = h + 4.5;
    } else if (kind < 0.55) {
      // lit glass crown with neon bands
      wallStrip(B[bstyle], top, h, h + 6, tw, th, tint, uOff, vOff - h / th);
      const nc = new THREE.Color(NEONS[(hash(seed + 57) * 6) | 0]),
        ring = scalePoly(top, b.cx, b.cz, 0.12);
      wallStrip(B.neon, ring, h - 2.4, h - 2.0, 10, 10, nc);
      wallStrip(B.neon, ring, h + 5.6, h + 6.0, 10, 10, nc);
      crownTop = h + 6;
    } else if (kind < 0.75) {
      // spire
      const sh = 18 + hash(seed + 58) * 30;
      B.trim.addGeometry(
        new THREE.CylinderGeometry(0.35, 1.6, sh, 8),
        mat4(b.cx, h + sh / 2, b.cz),
        new THREE.Color(0xdfe6ec),
      );
      crownTop = h + sh;
    } else if (top.length <= 8) {
      // angled metal roof
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (const [x, z] of top) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        z0 = Math.min(z0, z);
        z1 = Math.max(z1, z);
      }
      const rh = 6 + hash(seed + 59) * 8,
        rg = new THREE.ConeGeometry(1, 1, 4, 1);
      rg.rotateY(Math.PI / 4);
      B.trim.addGeometry(
        rg,
        mat4(
          (x0 + x1) / 2,
          h + rh / 2,
          (z0 + z1) / 2,
          0,
          (x1 - x0) * 0.7072,
          rh,
          (z1 - z0) * 0.7072,
        ),
        new THREE.Color(0x9aa4ac),
      );
      crownTop = h + rh;
    } else parapet(B.trim, top, h, 1.6, 0.4, new THREE.Color(0x3c434a));
    if (opts.props) {
      opts.props.beacon.push({ x: b.cx, y: crownTop + 0.6, z: b.cz, s: 2.5 });
      for (let k = 0; k < 3; k++) {
        const p = top[(hash(seed + 60 + k) * top.length) | 0];
        opts.props.ac.push({
          x: b.cx + (p[0] - b.cx) * 0.4,
          y: h,
          z: b.cz + (p[1] - b.cz) * 0.4,
          ry: 0,
          s: 1.3,
        });
      }
    }
  }
  // ---- building geometry (shared by near + colliders) ----
  function buildBuilding(B, b, opts) {
    const outer = orient(b.rings[0]);
    if (outer.length < 3) return;
    const zone = zoneAt(b.cx, b.cz),
      seed = (b.id % 2147483647) | 0,
      rr = hash(seed);
    let style = styleFor(b, b.zone || zone, seed);
    const y0 = b.minH || 0,
      h = Math.max(b.h, y0 + 2.5);
    if (style === 'canopy') {
      // roof on posts (fuel stations, carports)
      fillPoly(B.roof, b.rings, h, new THREE.Color(0xe8e8e4), 1 / 6);
      fillPolyDown(B.trim, b.rings, h - 0.05, new THREE.Color(0xd0d0cc));
      wallStrip(B.trim, outer, h - 0.6, h, 10, 10, new THREE.Color(0xf2f2f2));
      if (opts.coll) {
        fillPoly(opts.coll, b.rings, h, 0xffffff, 1);
      }
      return;
    }
    let color = new THREE.Color(
      style === 'glass'
        ? GLASS_TINTS[(rr * 8) | 0]
        : style === 'deco'
          ? PASTELS[(rr * 12) | 0]
          : style === 'house'
            ? MED[(rr * 5) | 0]
            : style === 'warehouse'
              ? 0xffffff
              : OFFICE_TINTS[(rr * 11) | 0],
    );
    if (b.colour && style !== 'glass') {
      try {
        color = new THREE.Color(b.colour).lerp(new THREE.Color(0xffffff), 0.25);
      } catch (e) {
        /* unparsable OSM colour */
      }
    }
    // ---- towers: podium base + inset glass/concrete body with setbacks and a crown ----
    if (
      !b._noTower &&
      !b.part &&
      y0 < 0.5 &&
      h > 45 &&
      b.area > 450 &&
      (style === 'glass' || style === 'band' || style === 'office')
    ) {
      buildTower(B, b, outer, opts, style, color, seed, h);
      return;
    }
    const fstyle = pickFacade(
      style === 'house' ? 'deco' : style,
      zone,
      hash(seed + 91),
    );
    const [bays, fl, tw, th] = FAC[fstyle];
    const uOff = ((hash(seed + 1) * bays) | 0) / bays,
      vOff = ((hash(seed + 2) * fl) | 0) / fl;
    const sfl = b.storefronts || (b.storefront ? [b.storefront] : null);
    const sf =
      sfl && sfl.length && y0 < 0.5 && !b.part && !b._overlap ? sfl : null;
    // storefront shells also work on single-storey buildings: ground-floor height clamps to the building
    const GF = sf ? Math.max(2.9, Math.min(4.2, h - 0.6)) : 4.2;
    const shops =
      sf ||
      (opts.shops &&
        y0 < 0.5 &&
        h > 7 &&
        (style === 'deco' || style === 'office' || style === 'band') &&
        b.area > 150 &&
        !b.part &&
        h > GF + 0.5);
    if (shops) {
      // storefront SHELL: ground floor walls with real door openings (interiors are filled on demand by the INTERIORS agent)
      const gaps = sf
        ? sf.map((f) => ({
            x: f.fx ?? f.x,
            z: f.fz ?? f.z,
            w: DOOR_W,
            h: DOOR_H,
          }))
        : null;
      if (sf) annotateStorefronts(sf, GF);
      // painted shop art stays on plain facades; storefront lots get a real glass front (opened full-height in the painted wall)
      const openings = sf
        ? sf.map((f) => ({
            x: f.fx ?? f.x,
            z: f.fz ?? f.z,
            w: Math.max(DOOR_W + 1, f.w || 6),
            h: GF + 1,
          }))
        : null;
      wallGaps(
        B.shop,
        outer,
        y0,
        GF,
        64,
        GF - y0,
        new THREE.Color(0xffffff),
        ((hash(seed + 3) * 8) | 0) / 8,
        -y0 / (GF - y0),
        openings,
      );
      if (sf && B.shopGlass)
        for (const f of sf) glassFront(B, outer, f, y0, GF, color);
      wallStrip(B[fstyle], outer, GF, h, tw, th, color, uOff, vOff - GF / th);
      if (sf)
        fillPolyDown(B.trim, b.rings, GF - 0.02, new THREE.Color(0xe6e2da));
      if (h <= GF + 0.01) {
        /* single storey: roof sits right above the shop */
      }
      if (opts.coll) {
        wallGaps(opts.coll, outer, y0, GF, 64, 4, 0xffffff, 0, 0, gaps);
        wallStrip(opts.coll, outer, GF, h, 10, 10, new THREE.Color(0xffffff));
        if (sf) fillPoly(opts.coll, b.rings, GF, 0xffffff, 1);
      }
    } else {
      wallStrip(B[fstyle], outer, y0, h, tw, th, color, uOff, vOff - y0 / th);
      if (opts.coll)
        wallStrip(opts.coll, outer, y0, h, 10, 10, new THREE.Color(0xffffff));
    }
    if (opts.coll) fillPoly(opts.coll, b.rings, h, 0xffffff, 1);
    if (y0 > 0.5 && !b.part) {
      fillPolyDown(B.trim, b.rings, y0, new THREE.Color(0xcfcac2));
      if (opts.coll) fillPolyDown(opts.coll, b.rings, y0, 0xffffff);
    } // passage / overhang soffit
    if (b._passage)
      for (const [x, z] of outer) {
        if (roadDist && roadDist(x, z) < 0.8) continue; // columns at the corners that stand clear of the lanes
        B.trim.addGeometry(
          CYLG,
          m4(x, y0 / 2, z, 0, 0.7, y0, 0.7),
          new THREE.Color(0xd9d4ca),
        );
        if (opts.coll)
          opts.coll.addGeometry(
            BOXG,
            m4(x, y0 / 2, z, 0, 0.7, y0, 0.7),
            0xffffff,
          );
      }
    if (
      style === 'office' &&
      h > 10 &&
      h < 70 &&
      hash(seed + 41) < 0.6 &&
      outer.length < 40
    ) {
      // concrete floor ledges (older offices)
      const led = scalePoly(outer, b.cx, b.cz, 0.28),
        lc = color.clone().multiplyScalar(0.92);
      for (let y = 4.2 + 3.5; y < h - 0.8; y += 3.5) {
        wallStrip(B.trim, led, y - 0.32, y, 10, 10, lc);
        capPoly(B.trim, led, y, lc);
      }
    }
    for (let i = 1; i < b.rings.length; i++) {
      const hole = orient(b.rings[i]).slice().reverse();
      wallStrip(B[fstyle], hole, y0, h, tw, th, color, uOff, vOff);
    }
    // roof
    const roofC = new THREE.Color(
      style === 'glass'
        ? 0x80868c
        : style === 'warehouse'
          ? 0xb8bcc0
          : 0xd8d2c8,
    );
    fillPoly(B.roof, b.rings, h, roofC, 1 / 6);
    if (
      style !== 'house' &&
      style !== 'warehouse' &&
      h > 6 &&
      outer.length < 60
    )
      parapet(
        style === 'glass' ? B.trim : B.roof,
        outer,
        h,
        style === 'glass' ? 1.6 : 0.9,
        0.3,
        style === 'glass' ? new THREE.Color(0x3c434a) : roofC,
      );
    if (
      opts.props &&
      style === 'house' &&
      !sf &&
      y0 < 0.5 &&
      !b.part &&
      h < 14 &&
      outer.length <= 24
    ) {
      // villa garden: clipped hedge ring + a pair of palms
      const ring = scalePoly(outer, b.cx, b.cz, 1.6),
        seedH = hash(seed + 301);
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i],
          q = ring[(i + 1) % ring.length],
          L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        for (let s2 = 1; s2 < L - 0.5; s2 += 2.6) {
          const x = p[0] + ((q[0] - p[0]) * s2) / L,
            z = p[1] + ((q[1] - p[1]) * s2) / L,
            hb = hash(((x * 7) | 0) * 31 + ((z * 5) | 0));
          if (hb < 0.45) continue;
          (hb > 0.93 ? opts.props.flower : opts.props.blob).push({
            x,
            y: 0,
            z,
            ry: hb * 20,
            s: 0.7 + hb * 0.4,
            color: new THREE.Color().setHSL(0.22 + hb * 0.08, 0.4, 0.62),
          });
        }
      }
      if (seedH < 0.8)
        for (const k of [0, 2]) {
          const p = ring[(((k * ring.length) / 4) | 0) % ring.length],
            dx = p[0] - b.cx,
            dz = p[1] - b.cz,
            l = Math.hypot(dx, dz) || 1;
          opts.props.palm.push({
            x: p[0] + (dx / l) * 1.8,
            y: 0,
            z: p[1] + (dz / l) * 1.8,
            ry: seedH * 9 + k,
            s: 0.8 + seedH * 0.4,
          });
        }
    }
    if (style === 'house' && outer.length <= 6 && b.area < 600) {
      // hip roof over the footprint's bounding box (Mediterranean terracotta)
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (const [x, z] of outer) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        z0 = Math.min(z0, z);
        z1 = Math.max(z1, z);
      }
      const rg = new THREE.ConeGeometry(1, 1, 4, 1);
      rg.rotateY(Math.PI / 4);
      B.trim.addGeometry(
        rg,
        mat4(
          (x0 + x1) / 2,
          h + 1.2,
          (z0 + z1) / 2,
          0,
          (x1 - x0 + 1) * 0.7072,
          2.4,
          (z1 - z0 + 1) * 0.7072,
        ),
        new THREE.Color([0xc8643c, 0xb85a38, 0xd2774a][(rr * 3) | 0]),
      );
    }
    if (style === 'deco' && h > 9 && rr < 0.5) {
      const c = new THREE.Color(NEONS[(hash(seed + 5) * 6) | 0]);
      wallStrip(
        B.neon,
        outer.map(([x, z]) => [x + (x - b.cx) * 0.004, z + (z - b.cz) * 0.004]),
        h - 0.35,
        h - 0.12,
        10,
        10,
        c,
      );
    }
    if (opts.props && style !== 'house' && b.area > 120 && h < 120) {
      const n = Math.min(5, 1 + ((b.area / 300) | 0));
      for (let k = 0; k < n; k++) {
        const p = outer[(hash(seed + 10 + k) * outer.length) | 0];
        opts.props.ac.push({
          x: b.cx + (p[0] - b.cx) * 0.45,
          y: h,
          z: b.cz + (p[1] - b.cz) * 0.45,
          ry: hash(seed + 20 + k) < 0.5 ? 0 : 1.57,
          s: 0.9 + hash(seed + 30 + k) * 0.4,
        });
      }
    }
    if (opts.props && h > 90)
      opts.props.beacon.push({ x: b.cx, y: h + 2, z: b.cz, s: 2.5 });
    if (
      opts.props &&
      (style === 'warehouse' ||
        zone === 'industrial' ||
        zone === 'port' ||
        zone === 'commercial' ||
        zone === 'residential') &&
      hash(seed + 77) < 0.14 &&
      h > 3.5
    ) {
      let bi = 0,
        bl = 0;
      for (let i = 0; i < outer.length; i++) {
        const p = outer[i],
          q = outer[(i + 1) % outer.length],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l > bl) {
          bl = l;
          bi = i;
        }
      }
      if (bl > 5) {
        const p = outer[bi],
          q = outer[(bi + 1) % outer.length],
          dx = (q[0] - p[0]) / bl,
          dz = (q[1] - p[1]) / bl,
          nx = -dz,
          nz = dx,
          u = 0.3 + hash(seed + 78) * 0.4,
          sz = 2.2 + hash(seed + 79) * 1.6;
        opts.props.graffiti.push({
          x: p[0] + dx * bl * u + nx * 0.04,
          y: y0 + 0.9 + sz / 4,
          z: p[1] + dz * bl * u + nz * 0.04,
          ry: Math.atan2(nx, nz),
          s: sz,
          k: (hash(seed + 80) * 8) | 0,
        });
      }
    }
  }

  // ---- synthetic storefront lots: ground-floor shops on commercial / mixed-use frontages in the downtown-type districts ----
  // same lot format as DATA's storefronts (x/z inside, fx/fz on the facade, facing, w, d, kind, buildingId); shells get door gaps + h/doorX/doorW stamps
  const synthLots = new Map(),
    SHOP_ZONES =
      /downtown|business|brickell|commercial|midtown|arts|edgewater|overtown|nightlife/;
  const SHOP_KINDS = {
    downtown: [
      'cafe',
      'restaurant',
      'convenience',
      'pharmacy',
      'bank',
      'clothing',
      'electronics',
      'bar',
    ],
    nightlife: ['bar', 'restaurant', 'cafe', 'clothing', 'convenience'],
    default: [
      'cafe',
      'restaurant',
      'convenience',
      'pharmacy',
      'clothing',
      'electronics',
      'bar',
      'bank',
    ],
  };
  // Lots are only cut where the shell can sit exactly in the drawn ground-floor wall: real (near) footprints only (never the far-LOD
  // map polygons), rendered style with real walls, edge on the outer wall with its outward normal facing a street that no other
  // building blocks, every lot fully on one edge, the whole shell box inside the footprint and clear of the building's other lots.
  const NO_SHOP_STYLE = /warehouse|industrial|garage|house|canopy/;
  function synthShops(b, others) {
    if (b._synth !== undefined) return;
    b._synth = 0;
    if (
      b.part ||
      (b.minH || 0) > 0.5 ||
      b._overlap ||
      (b.storefronts && b.storefronts.length) ||
      b.h < 3.5 ||
      (b.area || 0) < 90 ||
      !roadDist ||
      !b.rings ||
      b.rings[0].length < 3
    )
      return;
    const zone = b.zone || zoneAt(b.cx, b.cz),
      dist = ctx.districtAt ? ctx.districtAt(b.cx, b.cz) || '' : '',
      mainOnly = !SHOP_ZONES.test(zone);
    if (
      (mainOnly &&
        !/Downtown|Brickell|Edgewater|Overtown|Arts|Collins Park|Wynwood|Midtown|Design District/.test(
          dist,
        )) ||
      NO_SHOP_STYLE.test(b.style || b.kind || '')
    )
      return;
    const rstyle = styleFor(b, zone, (b.id % 2147483647) | 0);
    if (rstyle === 'canopy' || rstyle === 'warehouse') return; // what buildBuilding will actually draw (a 'house' render still gets a full shop shell)
    const ring = orient(b.rings[0]),
      r0 = b.rings[0],
      inR = (r, x, z) => {
        let c = false;
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const xi = r[i][0],
            zi = r[i][1],
            xj = r[j][0],
            zj = r[j][1];
          if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)
            c = !c;
        }
        return c;
      };
    const inP = (x, z) => {
      if (!inR(r0, x, z)) return false;
      for (let k = 1; k < b.rings.length; k++)
        if (inR(b.rings[k], x, z)) return false;
      return true;
    };
    const pool = (others || []).slice(); // + footprints of the neighbouring tiles (a building across the seam can block / overlap the frontage)
    if (provider.getTile && provider.tileSize) {
      const T = provider.tileSize,
        i0 = Math.floor(b._bb[0] / T - 0.1),
        i1 = Math.floor(b._bb[1] / T + 0.1),
        j0 = Math.floor(b._bb[2] / T - 0.1),
        j1 = Math.floor(b._bb[3] / T + 0.1);
      for (let i = i0 - 1; i <= i1 + 1; i++)
        for (let j = j0 - 1; j <= j1 + 1; j++) {
          let t2 = null;
          try {
            t2 = provider.getTile(i, j);
          } catch (e) {
            /* not loaded */
          }
          if (!t2 || typeof t2.then === 'function' || !t2.buildings) continue;
          for (const o of t2.buildings) {
            if (pool.includes(o) || o.part || o._dropped) continue;
            if (!o._bb) {
              let a = Infinity,
                c = -Infinity,
                d = Infinity,
                e = -Infinity;
              for (const [x, z] of o.rings[0]) {
                a = Math.min(a, x);
                c = Math.max(c, x);
                d = Math.min(d, z);
                e = Math.max(e, z);
              }
              o._bb = [a, c, d, e];
            }
            pool.push(o);
          }
        }
    }
    const nb = pool.filter(
      (o) =>
        o !== b &&
        o.rings &&
        o._bb &&
        o._bb[0] < b._bb[1] + 14 &&
        o._bb[1] > b._bb[0] - 14 &&
        o._bb[2] < b._bb[3] + 14 &&
        o._bb[3] > b._bb[2] - 14,
    );
    const inOther = (x, z) =>
      nb.some(
        (o) =>
          x >= o._bb[0] &&
          x <= o._bb[1] &&
          z >= o._bb[2] &&
          z <= o._bb[3] &&
          inR(o.rings[0], x, z),
      );
    const kinds = SHOP_KINDS[zone] || SHOP_KINDS.default,
      lots = [],
      W = 5.5,
      rects = [];
    const inLot = (x, z) =>
      rects.some((r) => {
        const dx = x - r.cx,
          dz = z - r.cz,
          u = dx * r.tx + dz * r.tz,
          v = dx * r.nx + dz * r.nz;
        return Math.abs(u) < r.hw && Math.abs(v) < r.hd;
      });
    const D = Math.min(8, Math.max(5, Math.sqrt(b.area || 100) * 0.6));
    let lenN = 0; // lots on side streets (district rule)
    let perim = 0;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i],
        q = ring[(i + 1) % ring.length];
      perim += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    const maxLots = Math.max(10, Math.min(18, Math.floor(perim / 14))); // long downtown blocks: a shop every ~14 m of perimeter
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i],
        q = ring[(i + 1) % ring.length],
        L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < W + 1.5) continue; // edge shorter than a lot (+ margins): none
      const tx = (q[0] - p[0]) / L,
        tz = (q[1] - p[1]) / L;
      let nx = -tz,
        nz = tx;
      const mx = (p[0] + q[0]) / 2,
        mz = (p[1] + q[1]) / 2;
      if (inP(mx + nx * 0.4, mz + nz * 0.4)) {
        nx = -nx;
        nz = -nz;
      } // outward
      if (
        inP(mx + nx * 0.4, mz + nz * 0.4) ||
        !inP(mx - nx * 0.4, mz - nz * 0.4)
      )
        continue; // not a clean outer-wall edge (sliver / self-touching ring)
      if (roadDist(mx + nx * 6, mz + nz * 6) > 6) continue; // frontage must face a street
      const mainSt =
        !mainOnly ||
        !ctx.roadKindAt ||
        /trunk|primary|secondary|tertiary/.test(
          ctx.roadKindAt(mx + nx * 6, mz + nz * 6) || '',
        );
      if (
        !mainSt &&
        !(
          /Collins Park|Overtown/.test(dist) &&
          b.h >= 10 &&
          b.h < 70 &&
          (b.area || 0) < 2500
        )
      )
        continue;
      const edgeCap = mainSt
        ? maxLots
        : Math.min(
            maxLots,
            lots.length + Math.max(0, (/Overtown/.test(dist) ? 1 : 6) - lenN),
          ); // residential districts: shops only on main streets (Collins Park hotel blocks: any street)
      for (let s2 = 0.75; s2 + W <= L - 0.75; s2 += W + 1) {
        if (lots.length >= edgeCap) break;
        const sm = s2 + W / 2,
          fx = p[0] + tx * sm,
          fz = p[1] + tz * sm,
          d = D,
          x = fx - (nx * d) / 2,
          z = fz - (nz * d) / 2;
        // street side: open sidewalk in front (no neighbouring building / party wall), a road within reach
        let blocked = false;
        for (const u of [-W / 2 + 0.3, 0, W / 2 - 0.3])
          for (const v of [0.4, 2, 4])
            if (inOther(fx + tx * u + nx * v, fz + tz * u + nz * v))
              blocked = true;
        if (blocked || roadDist(fx + nx * 5, fz + nz * 5) > 8) continue;
        // the whole shell box (W x d behind the facade) inside this footprint, clear of the other lots of this building
        let ok = true;
        for (const u of [-W / 2 + 0.25, 0, W / 2 - 0.25])
          for (const v of [0.3, d / 2, d - 0.3]) {
            const px = fx + tx * u - nx * v,
              pz = fz + tz * u - nz * v;
            if (!inP(px, pz) || inLot(px, pz) || inOther(px, pz)) {
              ok = false;
              break;
            }
          }
        if (!ok) continue;
        rects.push({
          cx: x,
          cz: z,
          tx,
          tz,
          nx,
          nz,
          hw: W / 2 + 0.2,
          hd: d / 2 + 0.2,
        });
        const id =
            (1e6 +
              (((Math.round(fx * 4) * 73856093) ^
                (Math.round(fz * 4) * 19349663)) %
                1e7)) |
            0,
          kh = hash(id);
        const lot = {
          id,
          x: +x.toFixed(2),
          z: +z.toFixed(2),
          y: 0,
          w: W,
          d: +d.toFixed(2),
          facing: +Math.atan2(nx, nz).toFixed(4),
          fx: +fx.toFixed(2),
          fz: +fz.toFixed(2),
          kind: kinds[(kh * kinds.length) | 0],
          poi: false,
          buildingId: b.id,
          street: null,
          zone,
          sx: W,
          sz: +d.toFixed(2),
          synthetic: true,
        };
        if (!mainSt) lenN++;
        lots.push(lot);
        if (!synthLots.has(id)) {
          synthLots.set(id, lot);
          if (ctx.storefrontList) ctx.storefrontList.push(lot);
        }
      }
    }
    if (lots.length) {
      b.storefronts = lots;
      b._synth = lots.length;
    }
  }
  function synthShopsNear(x, z, r, out = []) {
    for (const l of synthLots.values())
      if ((l.x - x) ** 2 + (l.z - z) ** 2 < r * r) out.push(l);
    return out;
  }
  const bldCache = new WeakMap();
  function runSynth(tile, out) {
    out._synthDone = true;
    for (const b of out) synthShops(b, out);
  }
  function buildingsOf(tile, synth = true) {
    let out = bldCache.get(tile);
    if (out) {
      if (synth && !tile._far && !out._synthDone) runSynth(tile, out);
      return out;
    }
    const all = tile.buildings || [],
      bbs = all.map((b) => {
        let a = Infinity,
          c = -Infinity,
          d = Infinity,
          e = -Infinity;
        for (const [x, z] of b.rings[0]) {
          a = Math.min(a, x);
          c = Math.max(c, x);
          d = Math.min(d, z);
          e = Math.max(e, z);
        }
        return [a, c, d, e];
      });
    const inP = (r, x, z) => {
      let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const xi = r[i][0],
          zi = r[i][1],
          xj = r[j][0],
          zj = r[j][1];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)
          c = !c;
      }
      return c;
    };
    const cen = (b) => {
      if (b.cx !== undefined) return [b.cx, b.cz];
      let x = 0,
        z = 0;
      for (const p of b.rings[0]) {
        x += p[0];
        z += p[1];
      }
      return [x / b.rings[0].length, z / b.rings[0].length];
    };
    const drop = new Set(),
      overlap = new Set();
    for (let i = 0; i < all.length; i++)
      for (let j = 0; j < all.length; j++) {
        if (i === j || drop.has(i) || drop.has(j)) continue;
        const A = bbs[i],
          Bb = bbs[j];
        if (A[1] < Bb[0] || A[0] > Bb[1] || A[3] < Bb[2] || A[2] > Bb[3])
          continue;
        const bi = all[i],
          bj = all[j],
          [cx, cz] = cen(bi),
          ai = bi.area || 0,
          aj = bj.area || 0;
        if (inP(bj.rings[0], cx, cz) && (bi.part || (!bj.part && ai <= aj))) {
          drop.add(i);
          placeStats.bldDropped = (placeStats.bldDropped || 0) + 1;
          continue;
        } // part / duplicate inside another footprint
        if (bi.rings[0].some(([x, z]) => inP(bj.rings[0], x, z))) {
          overlap.add(i);
          overlap.add(j);
        }
      }
    out = all.filter((b, i) => !drop.has(i));
    for (const i of drop) all[i]._dropped = true;
    for (let i = 0; i < all.length; i++)
      if (overlap.has(i)) all[i]._overlap = true;
    for (let i = 0; i < all.length; i++) all[i]._bb = bbs[i];
    {
      // a drivable street running through a footprint (porte-cochere, terminal drive-through or OSM misalignment): lift the
      // building over a 5 m passage when it is tall enough, otherwise drop it; never a wall across a traffic lane
      const G = 10,
        grid = new Map(),
        T = provider.tileSize;
      let any = false;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          let t2 = null;
          if (!i && !j) t2 = tile;
          else if (provider.getTile && tile.tx !== undefined) {
            try {
              t2 = provider.getTile(tile.tx + i, tile.tz + j);
            } catch (e) {
              /* */
            }
          }
          if (!t2 || t2.then || !t2.roads) continue;
          for (const r of t2.roads) {
            if (
              /service|footway|path|track|pedestrian|steps/.test(r.kind) ||
              owned(r) ||
              r.pts.length < 2
            )
              continue;
            const hw = r.width / 2;
            for (let k = 0; k < r.pts.length - 1; k++) {
              const a0 = r.pts[k],
                a1 = r.pts[k + 1],
                L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
              if (L < 0.01) continue;
              const dx = (a1[0] - a0[0]) / L,
                dz = (a1[1] - a0[1]) / L;
              for (let u = 0; u < L; u += 2)
                for (const o of [0, -(hw - 1.2), hw - 1.2]) {
                  const x = a0[0] + dx * u - dz * o,
                    z = a0[1] + dz * u + dx * o,
                    key = Math.floor(x / G) * 100003 + Math.floor(z / G);
                  let c = grid.get(key);
                  if (!c) grid.set(key, (c = []));
                  c.push(x, z);
                  any = true;
                }
            }
          }
        }
      if (any)
        out = out.filter((b) => {
          if (b._laneHit === undefined) {
            const bb = b._bb;
            let n = 0;
            if (bb)
              for (
                let gx = Math.floor(bb[0] / G);
                gx <= Math.floor(bb[1] / G);
                gx++
              )
                for (
                  let gz = Math.floor(bb[2] / G);
                  gz <= Math.floor(bb[3] / G);
                  gz++
                ) {
                  const c = grid.get(gx * 100003 + gz);
                  if (!c) continue;
                  for (let q = 0; q < c.length; q += 2)
                    if (
                      c[q] >= bb[0] &&
                      c[q] <= bb[1] &&
                      c[q + 1] >= bb[2] &&
                      c[q + 1] <= bb[3] &&
                      pipR(b.rings[0], c[q], c[q + 1])
                    )
                      n++;
                }
            b._laneHit = n;
          }
          if (b._laneHit < 3 || (b.minH || 0) >= 4.8) return true;
          if (b.h >= 9) {
            b.minH = 5;
            b._overlap = true;
            b._passage = true;
            placeStats.bldPassage = (placeStats.bldPassage || 0) + 1;
            return true;
          } // over the lanes: no shop shell on a lifted floor
          placeStats.bldOnLane = (placeStats.bldOnLane || 0) + 1;
          return false;
        });
    }
    if (elevated)
      out = out.filter((b) => {
        // no building through a deck: cap below the soffit (deck top - slab - 0.3 m), drop if that leaves < 3 m
        if (b._deckCap === undefined) {
          let lo = Infinity;
          const r0 = b.rings[0],
            pts = r0.slice();
          pts.push([b.cx ?? r0[0][0], b.cz ?? r0[0][1]]);
          for (let i = 0; i < r0.length; i++) {
            const q = r0[(i + 1) % r0.length];
            pts.push([(r0[i][0] + q[0]) / 2, (r0[i][1] + q[1]) / 2]);
          }
          let hits = 0;
          for (const [x, z] of pts) {
            const f = safeCall(() => elevated.footprintAt(x, z), null);
            if (f) {
              hits++;
              if (f.y < lo) lo = f.y;
            }
          }
          b._deckCap =
            lo === Infinity || hits < Math.max(2, pts.length * 0.25)
              ? null
              : lo - 1.3 - 0.3;
        } // a corner grazing the deck edge (OSM misalignment) is hidden by the barrier: only real overlaps count
        if (b._deckCap === null || b.h <= b._deckCap) return true;
        if (b._deckCap - (b.minH || 0) < 3) {
          placeStats.bldUnderDeck = (placeStats.bldUnderDeck || 0) + 1;
          return false;
        }
        b.h = b._deckCap;
        placeStats.bldCapped = (placeStats.bldCapped || 0) + 1;
        return true;
      });
    if (synth && !tile._far) runSynth(tile, out); // far-LOD map polygons never get shop lots; mid LOD does not need them
    bldCache.set(tile, out);
    return out;
  }
  // ---- elevated roads: smoothed profiles, node levels, deck cross-section ----
  const ELEV_MIN = 0.4,
    OPEN_Y = 4.5,
    DECK_T = 0.9,
    BAR_W = 0.45,
    BAR_H = 0.85;
  const endKey = (p) => Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2);
  const tileEnds = new WeakMap();
  function endsOf(tile) {
    // endpoint key -> [{y, dx, dz}] for every road piece in the tile (ground roads y = 0)
    let m = tileEnds.get(tile);
    if (m) return m;
    m = new Map();
    for (const r of tile.roads) {
      if (r.pts.length < 2) continue;
      const n = r.pts.length;
      for (const [i, j] of [
        [0, 1],
        [n - 1, n - 2],
      ]) {
        const a = r.pts[i],
          b = r.pts[j],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          k = endKey(a);
        const y = r.y ? r.y[i] : 0;
        if (!m.has(k)) m.set(k, []);
        m.get(k).push({ y, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, r });
      }
    }
    tileEnds.set(tile, m);
    return m;
  }
  const profCache = new WeakMap();
  // an endpoint that lies outside its own tile (pieces run a few metres past the border to the next node) counts as a seam end too
  const outsideTile = (tile, p) => {
    const T = provider.tileSize || 200,
      tx = tile.tx ?? Math.floor(p[0] / T),
      tz = tile.tz ?? Math.floor(p[1] / T);
    return Math.floor(p[0] / T) !== tx || Math.floor(p[1] / T) !== tz;
  };
  const onSeam = (p) => {
    const T = provider.tileSize || 200,
      fx = p[0] / T - Math.round(p[0] / T),
      fz = p[1] / T - Math.round(p[1] / T);
    return Math.abs(fx) * T < 8 || Math.abs(fz) * T < 8;
  };
  // dense (3 m) resample + vertical-curve smoothing (endpoints pinned so pieces stay continuous at nodes); null ys = at grade
  function profileBase(r, tile) {
    let pr = baseCache.get(r);
    if (pr) return pr;
    let ymax = 0;
    if (r.y) for (const v of r.y) if (v > ymax) ymax = v;
    if (r.y && ymax >= ELEV_MIN && ymax < 2.0) {
      // low hump: only a real ramp if it continues into a higher deck at one of its ends
      const ends0 = endsOf(tile),
        n0 = r.pts.length;
      let chain = false;
      for (const [pi, yi] of [
        [0, r.y[0]],
        [n0 - 1, r.y[n0 - 1]],
      ])
        if (yi >= 0.3) {
          if (onSeam(r.pts[pi]) || outsideTile(tile, r.pts[pi])) chain = true;
          for (const e of ends0.get(endKey(r.pts[pi])) || [])
            if (e.r !== r && e.r.y && Math.max(...e.r.y) >= ymax + 0.3)
              chain = true;
        } // a deck cut by a tile seam continues next door
      if (!chain) ymax = 0;
    }
    if (!r.y || ymax < ELEV_MIN) {
      pr = { pts: r.pts, ys: null };
      baseCache.set(r, pr);
      return pr;
    }
    const pts = [],
      ys = [];
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i],
        b = r.pts[i + 1],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.max(1, Math.ceil(L / 3));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        ys.push(r.y[i] + (r.y[i + 1] - r.y[i]) * t);
      }
    }
    pts.push(r.pts[r.pts.length - 1]);
    ys.push(r.y[r.y.length - 1]);
    // ramp feet: an end that only meets at-grade roads is pinned to the ground (no 1 m step onto the street)
    const ends = endsOf(tile);
    for (const [ei, pi] of [
      [0, 0],
      [ys.length - 1, r.pts.length - 1],
    ]) {
      const others = (ends.get(endKey(r.pts[pi])) || []).filter(
        (e) => e.r !== r,
      );
      if (ys[ei] < 2.5 && others.length && others.every((e) => e.y < 0.3))
        ys[ei] = 0;
      else {
        const el = others.filter((e) => e.y >= 0.3);
        if (el.length && ys[ei] >= 0.3)
          ys[ei] = (ys[ei] + el.reduce((a, e) => a + e.y, 0)) / (el.length + 1);
      } // split / merge: every branch meets at one node height
    }
    const n = ys.length,
      tmp = ys.slice();
    const raw = ys.slice();
    for (
      let it = 0, NIT = /motorway|trunk|primary/.test(r.kind) ? 90 : 28;
      it < NIT;
      it++
    ) {
      for (let i = 1; i < n - 1; i++)
        tmp[i] = ys[i - 1] * 0.25 + ys[i] * 0.5 + ys[i + 1] * 0.25;
      for (let i = 1; i < n - 1; i++) ys[i] = Math.max(0, tmp[i]);
    }
    for (let i = 0; i < n; i++) {
      const w = Math.min(1, (Math.min(i, n - 1 - i) * 3) / 15);
      ys[i] = raw[i] + (ys[i] - raw[i]) * w;
    }
    // a low ramp section lying on top of an at-grade road is that road: bring it down to grade, then ease the transition
    {
      const gi = groundIndex(tile);
      let any = false;
      const hwR = r.width / 2;
      for (let i = 0; i < n; i++) {
        if (ys[i] >= 2.6) continue;
        const a = pts[Math.max(0, i - 1)],
          c = pts[Math.min(n - 1, i + 1)],
          dx = c[0] - a[0],
          dz = c[1] - a[1],
          l = Math.hypot(dx, dz) || 1,
          nx = -dz / l,
          nz = dx / l;
        if (
          !gi(pts[i][0], pts[i][1], -0.3) ||
          !gi(pts[i][0] + nx * hwR, pts[i][1] + nz * hwR, -0.6) ||
          !gi(pts[i][0] - nx * hwR, pts[i][1] - nz * hwR, -0.6)
        ) {
          ys[i] = 0;
          any = true;
        }
      }
      // ramp feet at a junction stay at grade across the whole junction fill, then climb
      for (const [ei, pi, dir] of [
        [0, 0, 1],
        [n - 1, r.pts.length - 1, -1],
      ]) {
        if (ys[ei] > 0.05) continue;
        const nd = nodeAt(r.pts[pi]);
        if (!nd || nd.degree < 3) continue;
        const Rn = nd.width / 2 + JUNC_PAD + 1.5;
        for (let i = ei, acc = 0; i >= 0 && i < n; i += dir) {
          if (i !== ei)
            acc += Math.hypot(
              pts[i][0] - pts[i - dir][0],
              pts[i][1] - pts[i - dir][1],
            );
          if (acc > Rn) break;
          ys[i] = 0;
          any = true;
        }
      }
      if (any) {
        const fixed = ys.map((v) => v === 0);
        for (let it = 0; it < 24; it++) {
          for (let i = 1; i < n - 1; i++)
            tmp[i] = ys[i - 1] * 0.25 + ys[i] * 0.5 + ys[i + 1] * 0.25;
          for (let i = 1; i < n - 1; i++)
            if (!fixed[i]) ys[i] = Math.max(0, tmp[i]);
        }
      }
    }
    pr = { pts, ys };
    baseCache.set(r, pr);
    return pr;
  }
  const baseCache = new WeakMap();
  // final profile = per-tile base profile, made continuous with the neighbouring tile's piece at every tile seam
  function roadProfile(r, tile) {
    let pr = profCache.get(r);
    if (pr) return pr;
    const b0 = profileBase(r, tile);
    pr = b0.ys ? { pts: b0.pts, ys: b0.ys.slice() } : { pts: b0.pts, ys: null };
    const T = provider.tileSize || 200;
    for (const atEnd of [false, true]) {
      const P = r.pts,
        n = P.length,
        p = atEnd ? P[n - 1] : P[0],
        q = atEnd ? P[n - 2] : P[1];
      const outside = outsideTile(tile, p);
      if (!onSeam(p) && !outside) continue;
      const dx = p[0] - q[0],
        dz = p[1] - q[1],
        l = Math.hypot(dx, dz) || 1,
        tx0 = tile.tx ?? Math.floor(p[0] / T),
        tz0 = tile.tz ?? Math.floor(p[1] / T);
      let nt = null;
      if (outside) {
        const c = provider.getTile
          ? provider.getTile(Math.floor(p[0] / T), Math.floor(p[1] / T))
          : null;
        if (c && !c.then) nt = c;
      }
      if (!nt)
        for (const st of [0.5, 3, 6, 9]) {
          const c = provider.getTile
            ? provider.getTile(
                Math.floor((p[0] + (dx / l) * st) / T),
                Math.floor((p[1] + (dz / l) * st) / T),
              )
            : null;
          if (c && !c.then && c !== tile && !(c.tx === tx0 && c.tz === tz0)) {
            nt = c;
            break;
          }
        }
      if (!nt || nt.then || nt === tile) continue;
      const k = endKey(p);
      let yN = null;
      for (const r2 of nt.roads) {
        if (r2.pts.length < 2) continue;
        const e0 = endKey(r2.pts[0]) === k,
          e1 = endKey(r2.pts[r2.pts.length - 1]) === k;
        if (!e0 && !e1) continue;
        const b2 = profileBase(r2, nt);
        yN = b2.ys ? (e0 ? b2.ys[0] : b2.ys[b2.ys.length - 1]) : 0;
        break;
      }
      if (yN === null) continue;
      const yS = pr.ys ? (atEnd ? pr.ys[pr.ys.length - 1] : pr.ys[0]) : 0,
        target = (yS + yN) / 2,
        d = target - yS;
      if (Math.abs(d) < 0.005) continue;
      if (!pr.ys) pr = { pts: P, ys: new Array(n).fill(0) };
      const Q = pr.pts,
        m = Q.length;
      let acc = 0;
      for (let s2 = 0; s2 < m; s2++) {
        const i2 = atEnd ? m - 1 - s2 : s2;
        if (s2) {
          const pPrev = Q[atEnd ? i2 + 1 : i2 - 1];
          acc += Math.hypot(Q[i2][0] - pPrev[0], Q[i2][1] - pPrev[1]);
        }
        if (acc > 20) break;
        pr.ys[i2] = Math.max(0, pr.ys[i2] + d * (1 - acc / 20));
      }
    }
    profCache.set(r, pr);
    return pr;
  }

  const nodeLvCache = new WeakMap();
  // per node: which level gets a junction fill ('ground' at 0, 'deck' at the shared deck height) or none (overpass crossing)
  function nodeLevel(tile, n) {
    let m = nodeLvCache.get(tile);
    if (!m) nodeLvCache.set(tile, (m = new Map()));
    const k = endKey([n.x, n.z]);
    if (m.has(k)) return m.get(k);
    const es = (endsOf(tile).get(k) || []).map((e) => {
      const pr = roadProfile(e.r, tile);
      const atStart = endKey(e.r.pts[0]) === k;
      return pr.ys ? (atStart ? pr.ys[0] : pr.ys[pr.ys.length - 1]) : 0;
    });
    const g = es.filter((y) => y < 0.3).length,
      el = es.filter((y) => y >= 0.3);
    const res =
      g >= 2 || (g >= 1 && !el.length) || !es.length
        ? { kind: 'ground', y: 0 }
        : el.length >= 2 && !g
          ? { kind: 'deck', y: el.reduce((a, b) => a + b, 0) / el.length }
          : { kind: null, y: 0 };
    m.set(k, res);
    return res;
  }
  const eIdxCache = new WeakMap();
  function elevIndex(tile) {
    // (x, z, y, self, dy) -> true when (x,z) lies on ANOTHER deck whose surface is within dy of y (dy<0: any deck lower than y)
    let f = eIdxCache.get(tile);
    if (f) return f;
    const CELL = 10,
      segs = [],
      grid = new Map();
    for (const g of tile.roads) {
      if (g.pts.length < 2) continue;
      const pr = roadProfile(g, tile);
      if (!pr.ys) continue;
      const hw = g.width / 2,
        P = pr.pts;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i],
          b = P[i + 1];
        segs.push([a[0], a[1], b[0], b[1], hw, pr.ys[i], pr.ys[i + 1], g]);
        const k0 = segs.length - 1;
        for (
          let gx = Math.floor((Math.min(a[0], b[0]) - hw - 1) / CELL);
          gx <= Math.floor((Math.max(a[0], b[0]) + hw + 1) / CELL);
          gx++
        )
          for (
            let gz = Math.floor((Math.min(a[1], b[1]) - hw - 1) / CELL);
            gz <= Math.floor((Math.max(a[1], b[1]) + hw + 1) / CELL);
            gz++
          ) {
            const k = gx * 100003 + gz;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(k0);
          }
      }
    }
    f = (x, z, y, self, dy) => {
      const c = grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
      if (!c) return false;
      for (const i of c) {
        const [ax, az, bx, bz, hw, y0, y1, g] = segs[i];
        if (g === self) continue;
        const dx = bx - ax,
          dz = bz - az,
          L2 = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + dx * t - x,
          ez = az + dz * t - z;
        if (ex * ex + ez * ez < (hw + 0.3) * (hw + 0.3)) {
          const yy = y0 + (y1 - y0) * t;
          if (dy >= 0 ? Math.abs(yy - y) < dy : yy < y - 1) return true;
        }
      }
      return false;
    };
    f.nearestY = (x, z, y, tol) => {
      const c = grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
      let best = null,
        bd = tol;
      if (!c) return null;
      for (const i of c) {
        const [ax, az, bx, bz, hw, y0, y1] = segs[i],
          dx = bx - ax,
          dz = bz - az,
          L2 = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + dx * t - x,
          ez = az + dz * t - z;
        if (ex * ex + ez * ez < hw * hw) {
          const yy = y0 + (y1 - y0) * t,
            d = Math.abs(yy - y);
          if (d < bd) {
            bd = d;
            best = yy;
          }
        }
      }
      return best;
    };
    f.otherY = (x, z, y, self, tol, ux = 0, uz = 0) => {
      const c = grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
      let best = null;
      if (!c) return best;
      for (const i of c) {
        const [ax, az, bx, bz, hw, y0, y1, g] = segs[i];
        if (g === self) continue;
        const dx = bx - ax,
          dz = bz - az,
          L2 = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + dx * t - x,
          ez = az + dz * t - z;
        if (ex * ex + ez * ez < hw * hw) {
          if ((ux || uz) && Math.abs(dx * ux + dz * uz) / Math.sqrt(L2) < 0.85)
            continue;
          const yy = y0 + (y1 - y0) * t;
          if (Math.abs(yy - y) < tol && (best === null || yy > best)) best = yy;
        }
      }
      return best;
    };
    f.dyAt = (x, z, y, self) => {
      const c = grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
      let best = Infinity;
      if (!c) return best;
      for (const i of c) {
        const [ax, az, bx, bz, hw, y0, y1, g] = segs[i];
        if (g === self) continue;
        const dx = bx - ax,
          dz = bz - az,
          L2 = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + dx * t - x,
          ez = az + dz * t - z;
        if (ex * ex + ez * ez < hw * hw)
          best = Math.min(best, Math.abs(y0 + (y1 - y0) * t - y));
      }
      return best;
    };
    eIdxCache.set(tile, f);
    return f;
  }
  const gIdxCache = new WeakMap();
  function groundIndex(tile) {
    // 10 m grid of at-grade road segments: (x, z, pad) -> true when clear of every ground ribbon
    let f = gIdxCache.get(tile);
    if (f) return f;
    const CELL = 10,
      segs = [],
      grid = new Map();
    for (const g of tile.roads) {
      if (g.pts.length < 2 || (g.y && Math.max(...g.y) >= ELEV_MIN)) continue;
      const hw = g.width / 2;
      for (let i = 0; i < g.pts.length - 1; i++) {
        const a = g.pts[i],
          b = g.pts[i + 1];
        segs.push([a[0], a[1], b[0], b[1], hw]);
        const k0 = segs.length - 1;
        for (
          let gx = Math.floor((Math.min(a[0], b[0]) - hw - 2) / CELL);
          gx <= Math.floor((Math.max(a[0], b[0]) + hw + 2) / CELL);
          gx++
        )
          for (
            let gz = Math.floor((Math.min(a[1], b[1]) - hw - 2) / CELL);
            gz <= Math.floor((Math.max(a[1], b[1]) + hw + 2) / CELL);
            gz++
          ) {
            const k = gx * 100003 + gz;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(k0);
          }
      }
    }
    f = (x, z, pad) => {
      const c = grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
      if (!c) return true;
      for (const i of c) {
        const [ax, az, bx, bz, hw] = segs[i],
          dx = bx - ax,
          dz = bz - az,
          L2 = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + dx * t - x,
          ez = az + dz * t - z,
          gw = hw + pad;
        if (gw > 0 && ex * ex + ez * ez < gw * gw) return false;
      }
      return true;
    };
    gIdxCache.set(tile, f);
    return f;
  }
  // a vertical quad between two frame points at lateral offset o, bottom/top heights per end; faces `facing` (+1 = right of travel)
  function wallSeg(batch, A, Bf, o, ya0, ya1, yb0, yb1, col, facing) {
    const ax = A.x + A.nx * o,
      az = A.z + A.nz * o,
      bx = Bf.x + Bf.nx * o,
      bz = Bf.z + Bf.nz * o;
    let nx = -(bz - az),
      nz = bx - ax;
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    if (facing < 0) {
      nx = -nx;
      nz = -nz;
    }
    const q = [
        [ax, ya0, az],
        [bx, yb0, bz],
        [bx, yb1, bz],
        [ax, ya1, az],
      ],
      L = Math.hypot(bx - ax, bz - az);
    const cr = (q[1][0] - q[0][0]) * nz - (q[1][2] - q[0][2]) * nx,
      order = cr > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of order)
      batch.vert(
        q[k][0],
        q[k][1],
        q[k][2],
        nx,
        0,
        nz,
        (k === 1 || k === 2 ? L : 0) * 0.25,
        q[k][1] * 0.25,
        col,
      );
  }
  function quadDown(batch, a, b, c, d, col) {
    // soffit: face normal -Y
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      P = ny <= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of P)
      batch.vert(p[0], p[1], p[2], 0, -1, 0, p[0] * 0.15, p[2] * 0.15, col);
  }
  const WHITE = new THREE.Color(0xffffff),
    C_BAR = new THREE.Color(0xd9d6cf),
    C_FASCIA = new THREE.Color(0xcfccc4),
    C_RETAIN = new THREE.Color(0xbdb8ae),
    C_SOFFIT = new THREE.Color(0x6e6c68),
    C_RAIL = new THREE.Color(0x8d939a),
    C_PIER = new THREE.Color(0xc4c0b8);
  // deck cross-section for an elevated road: jersey barriers + rail, edge fascia + soffit when open, retaining walls on embankment ramps,
  // pier bents (column(s) + cap) every ~30 m where the deck is high, expansion joints; colliders get the exact deck + barrier faces
  function deckDress(B, coll, fr, ys, r, hw, yTop, tile, cutA, cutB) {
    const n = fr.length,
      gIdx = groundIndex(tile),
      eIdx = elevIndex(tile);
    const clearOfGround = (x, z, pad) => gIdx(x, z, pad);
    for (let i = 0; i < n - 1; i++) {
      const A = fr[i],
        Bf = fr[i + 1];
      if (Bf.s <= cutA || A.s >= cutB) continue;
      const y0 = ys[i],
        y1 = ys[i + 1],
        lo = Math.min(y0, y1),
        hi = Math.max(y0, y1);
      if (hi < 1.0) continue; // ramp foot: open like a street
      if (
        lo < OPEN_Y &&
        !clearOfGround((A.x + Bf.x) / 2, (A.z + Bf.z) / 2, -0.5)
      )
        continue; // merge zone over a ground road: no walls across its lanes
      const t0 = y0 + yTop,
        t1 = y1 + yTop; // deck surface
      for (const side of [-1, 1]) {
        const oE = side * hw,
          oB = side * (hw - BAR_W);
        {
          const mx =
              (A.x + Bf.x) / 2 + ((A.nx + Bf.nx) / 2) * (oE + side * 0.6),
            mz = (A.z + Bf.z) / 2 + ((A.nz + Bf.nz) / 2) * (oE + side * 0.6);
          if (eIdx(mx, mz, (y0 + y1) / 2, r, 4.0)) continue;
          const bx = (A.x + Bf.x) / 2 + ((A.nx + Bf.nx) / 2) * oB,
            bz = (A.z + Bf.z) / 2 + ((A.nz + Bf.nz) / 2) * oB;
          if (eIdx(bx, bz, (y0 + y1) / 2, r, 4.0)) continue;
        } // split / merge: the neighbour deck continues here, no wall across it
        // jersey barrier: inner face, sloped cap, steel rail
        wallSeg(
          B.trim,
          A,
          Bf,
          oB,
          t0,
          t0 + BAR_H,
          t1,
          t1 + BAR_H,
          C_BAR,
          -side,
        );
        quadUp(
          B.trim,
          [A.x + A.nx * oB, t0 + BAR_H, A.z + A.nz * oB],
          [A.x + A.nx * oE, t0 + BAR_H, A.z + A.nz * oE],
          [Bf.x + Bf.nx * oE, t1 + BAR_H, Bf.z + Bf.nz * oE],
          [Bf.x + Bf.nx * oB, t1 + BAR_H, Bf.z + Bf.nz * oB],
          C_BAR,
          0.25,
        );
        const oR = side * (hw - BAR_W * 0.5);
        wallSeg(
          B.guard,
          A,
          Bf,
          oR,
          t0 + BAR_H + 0.18,
          t0 + BAR_H + 0.3,
          t1 + BAR_H + 0.18,
          t1 + BAR_H + 0.3,
          C_RAIL,
          side,
        );
        wallSeg(
          B.guard,
          A,
          Bf,
          oR,
          t0 + BAR_H + 0.18,
          t0 + BAR_H + 0.3,
          t1 + BAR_H + 0.18,
          t1 + BAR_H + 0.3,
          C_RAIL,
          -side,
        );
        if (coll) coll.tag = 'deckBarrier';
        if (coll)
          wallSeg(
            coll,
            A,
            Bf,
            oB,
            t0 - 0.05,
            t0 + BAR_H + 0.3,
            t1 - 0.05,
            t1 + BAR_H + 0.3,
            C_BAR,
            -side,
          );
        // outer face: retaining wall down to the ground on embankments, slab fascia when the deck is open underneath
        if (hi < OPEN_Y)
          wallSeg(
            B.trim,
            A,
            Bf,
            oE,
            -0.3,
            t0 + BAR_H,
            -0.3,
            t1 + BAR_H,
            C_RETAIN,
            side,
          );
        else
          wallSeg(
            B.trim,
            A,
            Bf,
            oE,
            t0 - DECK_T,
            t0 + BAR_H,
            t1 - DECK_T,
            t1 + BAR_H,
            C_FASCIA,
            side,
          );
      }
      if (lo >= OPEN_Y - 0.01)
        quadDown(
          B.trim,
          [A.x - A.nx * hw, t0 - DECK_T, A.z - A.nz * hw],
          [A.x + A.nx * hw, t0 - DECK_T, A.z + A.nz * hw],
          [Bf.x + Bf.nx * hw, t1 - DECK_T, Bf.z + Bf.nz * hw],
          [Bf.x - Bf.nx * hw, t1 - DECK_T, Bf.z - Bf.nz * hw],
          C_SOFFIT,
        );
    }
    // piers + expansion joints
    const L = fr[n - 1].s;
    for (let s = Math.max(cutA, 0) + 15; s < Math.min(L, cutB) - 8; s += 30) {
      let q = sampleAt(fr, s, ys);
      if (q.y < OPEN_Y) continue;
      ribbon(
        B.marks,
        fr,
        ys,
        -hw + BAR_W,
        hw - BAR_W,
        yTop + 0.015,
        0x2c2c2e,
        1,
        s - 0.06,
        s + 0.06,
      ); // expansion joint
      let ok = false;
      for (const ds of [0, 5, -5, 10, -10]) {
        const qq = sampleAt(fr, s + ds, ys);
        if (
          qq.y >= OPEN_Y &&
          clearOfGround(qq.x, qq.z, 1.5) &&
          !eIdx(qq.x, qq.z, qq.y, r, -1)
        ) {
          q = qq;
          ok = true;
          break;
        }
      }
      if (!ok) continue;
      const ry = Math.atan2(q.dx, q.dz),
        bot = q.y + yTop - DECK_T,
        capH = 1.1,
        colTop = bot - capH;
      B.trim.addGeometry(
        BOXG,
        mat4(q.x, bot - capH / 2, q.z, ry, r.width * 0.86, capH, 1.6),
        C_PIER,
      ); // pier cap
      const cols = r.width > 9 ? [-hw * 0.55, hw * 0.55] : [0];
      for (const o of cols) {
        const cx = q.x + q.nx * o,
          cz = q.z + q.nz * o,
          h = colTop + 3;
        B.trim.addGeometry(
          CYLG,
          mat4(cx, colTop - h / 2, cz, 0, 1.25, h, 1.25),
          C_PIER,
        );
        if (coll) coll.tag = 'pier';
        if (coll)
          Batch.prototype.addGeometry.call(
            coll,
            BOXG,
            mat4(cx, colTop - h / 2, cz, 0, 1.2, h, 1.2),
            C_PIER,
          );
      }
    }
  }
  // ground sidewalk slabs that would cut through a low deck / ramp are dropped (render, mid LOD and colliders alike)
  const swCache = new WeakMap(),
    JUNC_PAD = 3.0;
  function sidewalksOf(tile) {
    let out = swCache.get(tile);
    if (out) return out;
    const all = tile.sidewalkPolys || [],
      hits = [];
    if (elevated) {
      out = all.filter(
        (rings) =>
          !rings[0].some(([x, z]) => {
            const f = safeCall(() => elevated.footprintAt(x, z), null);
            return f && (f.type === 1 || f.y < 4.5);
          }),
      );
      swCache.set(tile, out);
      return out;
    }
    for (const r of tile.roads) {
      const pr = r.pts.length > 1 ? roadProfile(r, tile) : null;
      if (!pr || !pr.ys) continue;
      const rad = r.width / 2 + 0.6;
      for (let i = 0; i < pr.pts.length; i++)
        if (pr.ys[i] > 0.25 && pr.ys[i] < OPEN_Y + 1.5)
          hits.push([pr.pts[i][0], pr.pts[i][1], rad]);
    }
    const inPoly = (r, x, z) => {
      let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const xi = r[i][0],
          zi = r[i][1],
          xj = r[j][0],
          zj = r[j][1];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)
          c = !c;
      }
      return c;
    };
    out = all.filter((rings) => {
      const r0 = rings[0];
      for (const [hx, hz, rad] of hits) {
        if (inPoly(r0, hx, hz)) return false;
        for (const [x, z] of r0)
          if ((x - hx) ** 2 + (z - hz) ** 2 < rad * rad) return false;
      }
      return true;
    });
    swCache.set(tile, out);
    return out;
  }
  // ribbon with per-vertex left/right offsets (decks narrowed where a parallel deck at another height overlaps)
  function vribbon(
    batch,
    fr,
    ys,
    oL,
    oR,
    yOff,
    color,
    uvS,
    sA = 0,
    sB = Infinity,
  ) {
    const col = new THREE.Color(color);
    for (let i = 0; i < fr.length - 1; i++) {
      const A = fr[i],
        Bf = fr[i + 1],
        L = Bf.s - A.s;
      if (L <= 1e-6 || Bf.s <= sA || A.s >= sB) continue;
      const t0 = A.s < sA ? (sA - A.s) / L : 0,
        t1 = Bf.s > sB ? (sB - A.s) / L : 1;
      const P = (t, side) => {
        const x = A.x + (Bf.x - A.x) * t,
          z = A.z + (Bf.z - A.z) * t,
          nx = A.nx + (Bf.nx - A.nx) * t,
          nz = A.nz + (Bf.nz - A.nz) * t,
          o =
            side < 0
              ? oL[i] + (oL[i + 1] - oL[i]) * t
              : oR[i] + (oR[i + 1] - oR[i]) * t,
          y = ys[i] + (ys[i + 1] - ys[i]) * t + yOff;
        return [x + nx * o, y, z + nz * o];
      };
      quadUp(batch, P(t0, -1), P(t0, 1), P(t1, 1), P(t1, -1), col, uvS);
    }
  }
  const resolved = new WeakSet();
  function resolveDecks(tile) {
    if (resolved.has(tile)) return;
    resolved.add(tile);
    const el = tile.roads.filter(
      (g) => g.pts.length > 1 && roadProfile(g, tile).ys,
    );
    if (el.length < 2) return;
    for (let pass = 0; pass < 2; pass++) {
      const e = elevIndex(tile);
      eIdxCache.delete(tile);
      for (const g of el) {
        const pr = roadProfile(g, tile),
          P = pr.pts,
          n = P.length;
        let ch = false;
        for (let i = 0; i < n; i++) {
          const a = P[Math.max(0, i - 1)],
            c = P[Math.min(n - 1, i + 1)],
            l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
          const oy = e.otherY(
            P[i][0],
            P[i][1],
            pr.ys[i],
            g,
            pass === 0 ? 3.0 : 0.6,
          );
          if (
            oy !== null &&
            oy > pr.ys[i] + 0.01 &&
            pr.ys[i] > 0 &&
            !((i === 0 || i === n - 1) && onSeam(P[i]))
          ) {
            pr.ys[i] = oy;
            ch = true;
          }
        }
        if (ch && pass === 0) {
          const fx = pr.ys.map((v) => v === 0),
            tmp = pr.ys.slice();
          for (let it = 0; it < 20; it++) {
            for (let i = 1; i < n - 1; i++)
              tmp[i] = Math.max(
                pr.ys[i] * 0.5 + (pr.ys[i - 1] + pr.ys[i + 1]) * 0.25,
                0,
              );
            for (let i = 1; i < n - 1; i++) if (!fx[i]) pr.ys[i] = tmp[i];
          }
        }
      }
    }
  }
  function deckWidths(fr, ys, r, hw, tile) {
    const e = elevIndex(tile),
      oL = [],
      oR = [];
    let shrunk = false;
    for (let i = 0; i < fr.length; i++) {
      const A = fr[i],
        nl = Math.hypot(A.nx, A.nz) || 1,
        ux = A.nx / nl,
        uz = A.nz / nl;
      for (const side of [-1, 1]) {
        let o = hw;
        while (o > 1.0) {
          const oy = null,
            dy = 0;
          if (dy >= 0.6 && oy !== null) {
            o -= 0.2;
            /* only the lower deck gives way */ shrunk = true;
          } else break;
        }
        (side < 0 ? oL : oR).push(side * o);
      }
    }
    return { oL, oR, shrunk };
  }
  // ---- roads ----
  function* buildRoads(B, tile, props, coll, flush) {
    resolveDecks(tile);
    let rc = 0;
    for (const r of tile.roads) {
      if (r.pts.length < 2) continue;
      if (++rc % 10 === 0) {
        if (flush) flush();
        yield;
      }
      if (owned(r)) continue; // decks / ramps come from elevated.js
      const prof = roadProfile(r, tile);
      const fr = polyFrame(prof.pts),
        L = fr[fr.length - 1].s,
        hw = r.width / 2,
        ys = prof.ys;
      // trim ends at intersections so markings/sidewalks stop at the junction
      const na = nodeAt(r.pts[0]),
        nb = nodeAt(r.pts[r.pts.length - 1]);
      const trimA = na && na.degree >= 3 ? na.width / 2 + 2.5 : 0,
        trimB = nb && nb.degree >= 3 ? nb.width / 2 + 2.5 : 0;
      const yRoad = 0.05;
      // stop the ribbon just inside a junction fill drawn at this end's level (no road-over-road duplicates)
      const lvA = trimA ? nodeLevel(tile, na) : null,
        lvB = trimB ? nodeLevel(tile, nb) : null;
      const yA = ys ? ys[0] : 0,
        yB = ys ? ys[ys.length - 1] : 0;
      const rA =
          lvA && lvA.kind && Math.abs(lvA.y - yA) < 0.3
            ? na.width / 2 + 0.5
            : 0,
        rB =
          lvB && lvB.kind && Math.abs(lvB.y - yB) < 0.3
            ? L - (nb.width / 2 + 0.5)
            : Infinity;
      const dw = ys ? deckWidths(fr, ys, r, hw, tile) : null;
      if (dw && dw.shrunk) {
        if (rB > rA + 0.2)
          vribbon(
            B.asphalt,
            fr,
            ys,
            dw.oL,
            dw.oR,
            yRoad,
            0xffffff,
            1 / 7,
            rA,
            rB,
          );
        if (coll) {
          coll.tag = 'deck';
          vribbon(coll, fr, ys, dw.oL, dw.oR, yRoad, 0xffffff, 1);
        }
      } else {
        if (rB > rA + 0.2)
          ribbon(B.asphalt, fr, ys, -hw, hw, yRoad, 0xffffff, 1 / 7, rA, rB);
        if (coll) {
          coll.tag = ys ? 'deck' : 'road';
          ribbon(coll, fr, ys, -hw, hw, yRoad, 0xffffff, 1);
        }
      }
      // markings
      const total = r.lanesFwd + r.lanesBack,
        lw = r.width / Math.max(1, total);
      const mY = yRoad + 0.015,
        s0 = trimA + 1,
        s1 = L - trimB - 1;
      if (s1 > s0 + 2 && total >= 2 && r.kind !== 'service') {
        const dash = (off, w, len, gap, col) => {
          for (let s = s0; s < s1; s += len + gap)
            ribbon(
              B.marks,
              fr,
              ys,
              off - w,
              off + w,
              mY,
              col,
              1,
              s,
              Math.min(s1, s + len),
            );
        };
        if (!r.oneway) {
          // yellow double centre line at the forward/back split
          const c = -hw + r.lanesBack * lw;
          ribbon(B.marks, fr, ys, c - 0.26, c - 0.14, mY, 0xf2c230, 1, s0, s1);
          ribbon(B.marks, fr, ys, c + 0.14, c + 0.26, mY, 0xf2c230, 1, s0, s1);
        }
        for (let k = 1; k < total; k++) {
          if (!r.oneway && k === r.lanesBack) continue;
          dash(-hw + k * lw, 0.07, 3, 6, 0xf4f4f0);
        }
        if (r.width > 8 && !(dw && dw.shrunk)) {
          ribbon(
            B.marks,
            fr,
            ys,
            -hw + 0.35,
            -hw + 0.5,
            mY,
            0xf4f4f0,
            1,
            s0,
            s1,
          );
          ribbon(B.marks, fr, ys, hw - 0.5, hw - 0.35, mY, 0xf4f4f0, 1, s0, s1);
        }
        // stop bars (right-hand traffic: forward lanes are on the right half, o > 0)
        if (trimB && r.lanesFwd)
          ribbon(
            B.marks,
            fr,
            ys,
            r.oneway ? -hw + 0.3 : -hw + r.lanesBack * lw + 0.3,
            hw - 0.3,
            mY,
            0xf4f4f0,
            1,
            s1 - 0.5,
            s1,
          );
        if (trimA && r.lanesBack)
          ribbon(
            B.marks,
            fr,
            ys,
            -hw + 0.3,
            -hw + r.lanesBack * lw - 0.3,
            mY,
            0xf4f4f0,
            1,
            s0,
            s0 + 0.5,
          );
      }
      // sidewalks + curbs (raised, with colliders)
      if ((r.sidewalks || r.furniture) && !ys) {
        const a = trimA + 0.5,
          b2 = L - trimB - 0.5;
        if (b2 > a + 1)
          for (const side of [-1, 1]) {
            const oIn = side * hw,
              oOut = side * (hw + SIDEWALK_W);
            if (r.sidewalks) {
              ribbon(
                B.sidewalk,
                fr,
                0,
                Math.min(oIn, oOut),
                Math.max(oIn, oOut),
                CURB,
                0xffffff,
                1 / 2.5,
                a,
                b2,
              );
              sideWall(B.sidewalk, fr, 0, oIn, CURB, 0, 0xd8d4cc, -side, a, b2);
              if (coll) {
                coll.tag = 'roadSidewalk';
                ribbon(
                  coll,
                  fr,
                  0,
                  Math.min(oIn, oOut),
                  Math.max(oIn, oOut),
                  CURB,
                  0xffffff,
                  1,
                  a,
                  b2,
                );
                sideWall(coll, fr, 0, oIn, CURB, 0, 0xffffff, -side, a, b2);
              }
            }
            if (props) {
              // street lamps every ~32m, alternating sides
              const zR = zoneAt(r.pts[0][0], r.pts[0][1]),
                dense = !/beach|nightlife|port|industrial/.test(zR),
                lampSp = /beach|nightlife/.test(zR) || dense ? 24 : 32;
              for (
                let s = a + 6 + (side > 0 ? 0 : lampSp / 2);
                s < b2 - 4;
                s += lampSp
              ) {
                const i = Math.max(0, fr.findIndex((f) => f.s >= s) - 1),
                  A = fr[i],
                  Bf = fr[Math.min(fr.length - 1, i + 1)],
                  t = Bf.s > A.s ? (s - A.s) / (Bf.s - A.s) : 0;
                const x = A.x + (Bf.x - A.x) * t,
                  z = A.z + (Bf.z - A.z) * t,
                  nx = A.nx,
                  nz = A.nz,
                  o = side * (hw + 0.6);
                if (
                  (!props.realLamps ||
                    (!/beach|nightlife/.test(zR) &&
                      !(tile.lamps || []).some(
                        (l) => Math.abs(l.x - x) < 20 && Math.abs(l.z - z) < 20,
                      ))) &&
                  okFoot(x + nx * o, z + nz * o)
                ) {
                  /* mapped lamps cover their own stretch; fill the unmapped gaps */ props.lamp.push(
                    {
                      x: x + nx * o,
                      y: CURB,
                      z: z + nz * o,
                      ry: Math.atan2(-nx * side, -nz * side),
                    },
                  );
                  props.pool.push({
                    x: x + nx * side * (hw - 1.2),
                    y: 0.05,
                    z: z + nz * side * (hw - 1.2),
                    s: 1.35,
                  });
                }
                if (
                  dense &&
                  props.palmZone(x, z) &&
                  okFoot(x + nx * side * (hw + 1.4), z + nz * side * (hw + 1.4))
                )
                  props.palm.push({
                    x:
                      x +
                      nx * side * (hw + 1.4) -
                      ((Bf.x - A.x) / (Bf.s - A.s || 1)) * 6,
                    y: CURB,
                    z:
                      z +
                      nz * side * (hw + 1.4) -
                      ((Bf.z - A.z) / (Bf.s - A.s || 1)) * 6,
                    ry: hash(i * 13 + s) * 6,
                    s: 0.9,
                  });
                if (
                  dense &&
                  !/beach|nightlife/.test(zR) &&
                  props.palmZone(x, z) &&
                  /primary|secondary|tertiary|residential/.test(r.kind)
                ) {
                  // curbside tree pit halfway between lamps (shade tree / palm in a grate), unless a mapped tree stands there
                  const q3 = sampleAt(fr, s + lampSp / 2),
                    o3 = side * (hw + 0.95),
                    x3 = q3.x + q3.nx * o3,
                    z3 = q3.z + q3.nz * o3;
                  if (
                    s + lampSp / 2 < b2 - 5 &&
                    okFoot(x3, z3) &&
                    !(tile.trees || []).some(
                      ([tx2, tz2]) =>
                        Math.abs(tx2 - x3) < 8 && Math.abs(tz2 - z3) < 8,
                    )
                  )
                    props.palm.push({
                      x: x3,
                      y: CURB,
                      z: z3,
                      ry: hash(((x3 * 13) | 0) + ((z3 * 7) | 0)) * 6,
                      s: 0.8 + hash(((x3 * 3) | 0) + 11) * 0.3,
                    });
                }
                if (
                  props.palmZone(x, z) &&
                  !(
                    props.realTrees &&
                    tile.trees.some(
                      ([tx2, tz2]) =>
                        Math.abs(tx2 - x) < 14 && Math.abs(tz2 - z) < 14,
                    )
                  ) &&
                  okFoot(x + nx * side * (hw + 1.4), z + nz * side * (hw + 1.4))
                )
                  props.palm.push({
                    x:
                      x +
                      nx * side * (hw + 1.4) +
                      ((Bf.x - A.x) / (Bf.s - A.s || 1)) * 12,
                    y: CURB,
                    z:
                      z +
                      nz * side * (hw + 1.4) +
                      ((Bf.z - A.z) / (Bf.s - A.s || 1)) * 12,
                    ry: hash(i * 7 + s) * 6,
                    s: 0.85 + hash(i + s) * 0.35,
                  });
              }
              // wooden utility poles + sagging overhead lines on residential / local streets (one side), outside the beach strip
              if (
                side > 0 &&
                dense &&
                /residential|tertiary|unclassified|living/.test(r.kind) &&
                b2 - a > 50
              ) {
                let prev = null;
                for (let s2 = a + 8; s2 < b2 - 6; s2 += 38) {
                  const q = sampleAt(fr, s2),
                    o = side * (hw + 0.45),
                    x = q.x + q.nx * o,
                    z = q.z + q.nz * o;
                  if (!okFoot(x, z)) {
                    prev = null;
                    continue;
                  }
                  const ry = Math.atan2(q.nx, q.nz),
                    pole = { x, y: CURB, z, ry, top: CURB + 9.6 };
                  props.upole.push(pole);
                  if (prev && B && B.guard)
                    for (const off of [-0.95, 0, 0.95]) {
                      const ax = prev.x + Math.sin(prev.ry + Math.PI / 2) * off,
                        az = prev.z + Math.cos(prev.ry + Math.PI / 2) * off,
                        bx = x + Math.sin(ry + Math.PI / 2) * off,
                        bz = z + Math.cos(ry + Math.PI / 2) * off,
                        L2 = Math.hypot(bx - ax, bz - az),
                        sag = 0.35 + L2 * 0.012;
                      let pp = null;
                      for (let k = 0; k <= 6; k++) {
                        const tt = k / 6,
                          P3 = new THREE.Vector3(
                            ax + (bx - ax) * tt,
                            pole.top - 0.05 - sag * 4 * tt * (1 - tt),
                            az + (bz - az) * tt,
                          );
                        if (pp) {
                          const d = P3.clone().sub(pp),
                            L3 = d.length();
                          B.guard.addGeometry(
                            BOXG,
                            new THREE.Matrix4().compose(
                              pp.clone().addScaledVector(d, 0.5),
                              new THREE.Quaternion().setFromUnitVectors(
                                new THREE.Vector3(0, 0, 1),
                                d.normalize(),
                              ),
                              new THREE.Vector3(0.025, 0.025, L3),
                            ),
                            0x1c1c1c,
                          );
                        }
                        pp = P3;
                      }
                    }
                  prev = pole;
                }
              }
              // street furniture (deterministic per road piece + side): bins near the ends, hydrants ~1/110m, benches + bus shelters on busier streets
              const eh = hash((r.edgeId ?? r.id) * 31 + (side > 0 ? 7 : 3));
              const toRoad = (q) => Math.atan2(-q.nx * side, -q.nz * side);
              const zone = zoneAt(r.pts[0][0], r.pts[0][1]);
              const busy =
                /primary|secondary|tertiary/.test(r.kind) ||
                /nightlife|beach|downtown|business|brickell|commercial|residential/.test(
                  zone,
                );
              const fpush = (list, it) => {
                if (okFoot(it.x, it.z)) list.push(it);
              };
              if (b2 - a > 25 && eh < 0.7) {
                const q = sampleAt(fr, a + 3 + eh * 3);
                fpush(props.bin, {
                  x: q.x + q.nx * side * (hw + 0.7),
                  y: CURB,
                  z: q.z + q.nz * side * (hw + 0.7),
                  ry: toRoad(q) + eh,
                  k: (eh * 3) | 0,
                });
              }
              for (let s = a + 20 + eh * 60; s < b2 - 10; s += 110) {
                const q = sampleAt(fr, s);
                fpush(props.hydrant, {
                  x: q.x + q.nx * side * (hw + 0.45),
                  y: CURB,
                  z: q.z + q.nz * side * (hw + 0.45),
                  ry: eh * 6,
                });
              }
              if (busy && b2 - a > 40)
                for (
                  let s = a + 15 + eh * 30;
                  s < b2 - 15;
                  s += dense ? 32 : 85
                ) {
                  const q = sampleAt(fr, s),
                    sh = hash(((r.edgeId ?? r.id) * 131 + s) | 0);
                  if (
                    /primary|secondary/.test(r.kind) &&
                    sh < 0.12 &&
                    side > 0 &&
                    !props.realBus
                  ) {
                    fpush(props.shelter, {
                      x: q.x + q.nx * side * (hw + 1.9),
                      y: CURB,
                      z: q.z + q.nz * side * (hw + 1.9),
                      ry: toRoad(q),
                    });
                    continue;
                  }
                  if (
                    sh < 0.55 &&
                    (!props.realBenches ||
                      (!/beach|nightlife/.test(zone) &&
                        !(tile.benches || []).some(
                          (bb) =>
                            Math.abs(bb.pos.x - q.x) < 30 &&
                            Math.abs(bb.pos.z - q.z) < 30,
                        )))
                  )
                    fpush(props.bench, {
                      x: q.x + q.nx * side * (hw + SIDEWALK_W - 0.55),
                      y: CURB,
                      z: q.z + q.nz * side * (hw + SIDEWALK_W - 0.55),
                      ry: toRoad(q),
                    });
                  if (
                    sh >= 0.55 &&
                    sh < 0.85 &&
                    dense &&
                    !/beach|nightlife/.test(zone) &&
                    (!roadDist ||
                      roadDist(
                        q.x + q.nx * side * (hw + 1.0),
                        q.z + q.nz * side * (hw + 1.0),
                      ) > 0.9)
                  ) {
                    // mainland / island streets: bike racks and litter bins between the benches
                    if (sh < 0.7)
                      fpush(props.bike, {
                        x: q.x + q.nx * side * (hw + 1.0),
                        y: CURB,
                        z: q.z + q.nz * side * (hw + 1.0),
                        ry: toRoad(q) + Math.PI / 2,
                      });
                    else
                      fpush(props.bin, {
                        x: q.x + q.nx * side * (hw + 0.7),
                        y: CURB,
                        z: q.z + q.nz * side * (hw + 0.7),
                        ry: toRoad(q),
                        k: ((sh * 13) | 0) % 3,
                      });
                  }
                  if (
                    dense &&
                    !/beach|nightlife/.test(zone) &&
                    /primary|secondary|tertiary|residential/.test(r.kind) &&
                    hash(((s * 7) | 0) + (r.edgeId ?? 0) * 3 + side) < 0.7
                  ) {
                    const q2 = sampleAt(fr, s + 11),
                      x2 = q2.x + q2.nx * side * (hw + 0.55),
                      z2 = q2.z + q2.nz * side * (hw + 0.55);
                    if (
                      s + 11 < b2 - 6 &&
                      (!roadDist || roadDist(x2, z2) > 0.4)
                    )
                      fpush(props.signPost, {
                        x: x2,
                        y: CURB,
                        z: z2,
                        ry: toRoad(q2) + (Math.PI / 2) * side,
                      });
                  } // parking regulation signs at the kerb
                  if (sh > 0.85)
                    fpush(props.litter, {
                      x: q.x + q.nx * side * (hw + 1.2),
                      y: CURB + 0.02,
                      z: q.z + q.nz * side * (hw + 1.2),
                      ry: sh * 40,
                      color: [0xffffff, 0xd8261c, 0x2a6fdb, 0xe8d8b0][
                        (sh * 40) & 3
                      ],
                    });
                }
            }
          }
      }
      // residential islands (Star / Palm / Hibiscus / Venetians / Belle Isle / Sunset): palm-lined verges, lanterns at the drive gates
      if (
        !ys &&
        props &&
        /residential|tertiary|unclassified|living/.test(r.kind) &&
        L > 30 &&
        /Star Island|Palm Island|Hibiscus|Island$|Isle|Sunset/.test(
          distAt(r.pts[r.pts.length >> 1][0], r.pts[r.pts.length >> 1][1]),
        ) &&
        !/Fisher|Watson|Brickell Key/.test(
          distAt(r.pts[r.pts.length >> 1][0], r.pts[r.pts.length >> 1][1]),
        )
      ) {
        for (const side of [-1, 1])
          for (
            let s2 = Math.max(6, trimA + 3) + (side > 0 ? 0 : 7);
            s2 < L - Math.max(6, trimB + 3);
            s2 += 14
          ) {
            const q = sampleAt(fr, s2),
              o = side * (hw + 2.2),
              x = q.x + q.nx * o,
              z = q.z + q.nz * o;
            if (
              (isWater && isWater(x, z)) ||
              insideBuilding(tile, x, z) ||
              (onSidewalk && onSidewalk(x, z)) ||
              (tile.trees || []).some(
                ([tx2, tz2]) => Math.abs(tx2 - x) < 6 && Math.abs(tz2 - z) < 6,
              )
            )
              continue;
            const hp = hash(((x * 5) | 0) * 131 + ((z * 3) | 0));
            props.palm.push({ x, y: 0, z, ry: hp * 6, s: 0.95 + hp * 0.3 });
            if (hp < 0.22)
              props.lamp.push({
                x: x - q.dx * 3,
                y: 0,
                z: z - q.dz * 3,
                ry: Math.atan2(-q.nx * side, -q.nz * side),
                s: 0.8,
              });
          }
      }
      // divided boulevards: a landscaped median between a one-way carriageway and its twin gets a royal-palm row + low shrubs
      if (
        !ys &&
        props &&
        r.oneway &&
        /trunk|primary|secondary/.test(r.kind) &&
        L > 40 &&
        roadDist
      ) {
        const ri = roadIndex(tile, true);
        for (
          let s2 = Math.max(8, trimA + 4);
          s2 < L - Math.max(8, trimB + 4);
          s2 += 13
        ) {
          const q = sampleAt(fr, s2);
          let w = 0;
          for (let o = hw + 1.0; o <= hw + 16; o += 0.5) {
            const x = q.x - q.nx * o,
              z = q.z - q.nz * o;
            if (ri(x, z).gap < 0 || (isWater && isWater(x, z))) {
              w = o - hw;
              break;
            }
            if (onSidewalk && onSidewalk(x, z)) {
              w = -1;
              break;
            }
          }
          if (w < 3.2 || w > 16) continue;
          const o = hw + w / 2,
            x = q.x - q.nx * o,
            z = q.z - q.nz * o;
          if (insideBuilding(tile, x, z)) continue;
          props.palm.push({
            x,
            y: 0.02,
            z,
            ry: hash(((x * 5) | 0) + ((z * 3) | 0)) * 6,
            s: 1.0 + hash((x | 0) * 3) * 0.25,
          });
          if (w > 4.5)
            for (const d of [-4, 4]) {
              const bx = x + q.dx * d,
                bz = z + q.dz * d,
                hb = hash(((bx * 7) | 0) + ((bz * 11) | 0));
              props.blob.push({
                x: bx,
                y: 0.02,
                z: bz,
                ry: hb * 6,
                s: 0.8 + hb * 0.3,
                color: new THREE.Color().setHSL(
                  0.25 + hb * 0.06,
                  0.4,
                  0.45 + hb * 0.12,
                ),
              });
            }
        }
      }
      // port roads: tall yard lamps + bollards; causeway fill: royal palm rows on the verges
      if (!ys && props) {
        const zn0 = zoneAt(r.pts[0][0], r.pts[0][1]);
        if (zn0 === 'port' && L > 40)
          for (const side of [-1, 1])
            for (let s2 = 25 + (side > 0 ? 0 : 35); s2 < L - 10; s2 += 100) {
              const q = sampleAt(fr, s2),
                o = side * (hw + 1.2),
                x = q.x + q.nx * o,
                z = q.z + q.nz * o;
              if (!(isWater && isWater(x, z)))
                props.signPost.push({
                  x,
                  y: 0,
                  z,
                  ry: Math.atan2(-q.nx * side, -q.nz * side) + Math.PI / 2,
                });
            } // yard speed / regulation signs
        if (zn0 === 'port')
          for (const side of [-1, 1])
            for (let s2 = 10 + (side > 0 ? 0 : 15); s2 < L - 5; s2 += 30) {
              const q = sampleAt(fr, s2),
                o = side * (hw + 0.8),
                x = q.x + q.nx * o,
                z = q.z + q.nz * o;
              if (isWater && isWater(x, z)) continue;
              props.lamp.push({
                x,
                y: 0,
                z,
                ry: Math.atan2(-q.nx * side, -q.nz * side),
                s: 1.35,
              });
              props.hydrant.push({
                x: q.x + q.dx * 4 + q.nx * o,
                y: 0,
                z: q.z + q.dz * 4 + q.nz * o,
                ry: 0,
              });
            }
        const cw =
          !/service|footway|path/.test(r.kind) &&
          (zn0 === 'causeway' ||
            /Causeway|Venetian Way/.test(r.name || '') ||
            ISLAND_D.test(
              distAt(r.pts[r.pts.length >> 1][0], r.pts[r.pts.length >> 1][1]),
            ));
        if (cw)
          for (const side of [-1, 1])
            for (let s2 = 8 + (side > 0 ? 0 : 9); s2 < L - 4; s2 += 18) {
              const q = sampleAt(fr, s2),
                o = side * (hw + 2.4),
                x = q.x + q.nx * o,
                z = q.z + q.nz * o;
              if (
                isWater &&
                (isWater(x, z) ||
                  isWater(x + q.nx * side * 1.5, z + q.nz * side * 1.5))
              )
                continue;
              props.palm.push({
                x,
                y: 0,
                z,
                ry: hash(((x * 3) | 0) + ((z * 7) | 0)) * 6,
                s: 1.05,
              });
            }
        if (cw && L > 20) {
          const walk = pathIndex(tile),
            eh = hash((r.edgeId ?? r.id ?? 0) * 977 + 5);
          for (const side of [-1, 1]) {
            // guardrail only where the carriageway edge runs right along the water (no verge to stop in)
            let gA = -1;
            const flush = (sEnd) => {
              if (gA >= 0 && sEnd - gA > 8 && coll) {
                coll.tag = 'guardrail';
                sideWall(
                  coll,
                  fr,
                  0,
                  side * (hw + 0.5),
                  0.8,
                  0,
                  0xffffff,
                  -side,
                  gA,
                  sEnd,
                );
              }
              if (gA >= 0 && sEnd - gA > 8 && B && B.guard) {
                const o = side * (hw + 0.5);
                sideWall(
                  B.guard,
                  fr,
                  0,
                  o,
                  0.32,
                  0.42,
                  0xc8ccd0,
                  -side,
                  gA,
                  sEnd,
                );
                sideWall(
                  B.guard,
                  fr,
                  0,
                  o,
                  0.32,
                  0.42,
                  0xb8bcc0,
                  side,
                  gA,
                  sEnd,
                );
                sideWall(
                  B.guard,
                  fr,
                  0,
                  o + side * 0.08,
                  0.74,
                  0.0,
                  0x8a8f94,
                  -side,
                  gA,
                  sEnd,
                );
                for (let s3 = gA; s3 <= sEnd; s3 += 2) {
                  const q = sampleAt(fr, s3);
                  B.guard.addGeometry(
                    BOXG,
                    m4(
                      q.x + q.nx * (o + side * 0.12),
                      0.38,
                      q.z + q.nz * (o + side * 0.12),
                      Math.atan2(q.nx, q.nz),
                      0.1,
                      0.76,
                      0.1,
                    ),
                    0x7d8287,
                  );
                }
              }
              gA = -1;
            };
            for (
              let s2 = Math.max(2, trimA);
              s2 < L - Math.max(2, trimB);
              s2 += 3
            ) {
              const q = sampleAt(fr, s2),
                x = q.x + q.nx * side * (hw + 3.5),
                z = q.z + q.nz * side * (hw + 3.5);
              const wet = isWater && isWater(x, z);
              if (wet && gA < 0) gA = s2;
              else if (!wet && gA >= 0) flush(s2);
            }
            flush(L - Math.max(2, trimB));
            // bus stop where a sidewalk runs along the verge (one per long piece, right-hand side of travel per direction)
            if (L > 140 && eh < 0.6 && !props.realBus) {
              const s2 = L * (0.35 + eh * 0.3),
                q = sampleAt(fr, s2),
                o = side * (hw + 2.2),
                x = q.x + q.nx * o,
                z = q.z + q.nz * o;
              if (walk(x, z).d < 5 && !(isWater && isWater(x, z))) {
                props.shelter.push({
                  x,
                  y: gY0(x, z),
                  z,
                  ry: Math.atan2(-q.nx * side, -q.nz * side),
                });
                props.bin.push({
                  x: x + q.dx * 3,
                  y: gY0(x, z),
                  z: z + q.dz * 3,
                  ry: 0,
                  k: 1,
                });
                props.signPost.push({
                  x: x - q.dx * 3,
                  y: gY0(x, z),
                  z: z - q.dz * 3,
                });
              }
            }
          }
          // lamps along the at-grade causeway verges (trunk roads already get deck-edge lamps below)
          if (!/trunk|motorway/.test(r.kind))
            for (const side of [-1, 1])
              for (let s2 = 10 + (side > 0 ? 0 : 17); s2 < L - 6; s2 += 34) {
                const q = sampleAt(fr, s2),
                  o = side * (hw + 0.8),
                  x = q.x + q.nx * o,
                  z = q.z + q.nz * o;
                if (!(isWater && isWater(x, z)))
                  props.lamp.push({
                    x,
                    y: gY0(x, z),
                    z,
                    ry: Math.atan2(-q.nx * side, -q.nz * side),
                  });
              }
        }
      }
      // causeways / highways / bridges: lamp posts on the deck edge both sides; steel guardrails on at-grade trunk/motorway roads
      if ((ys || /trunk|motorway/.test(r.kind)) && !r.sidewalks) {
        const gA = trimA + 1,
          gB = L - trimB - 1;
        if (false && gB > gA + 2)
          for (const side of [-1, 1]) {
            // at-grade guardrails removed (blocked crossings / frontage roads)
            sideWall(
              B.guard,
              fr,
              0,
              side * (hw + 0.25),
              0.35,
              0.45,
              0xc8ccd0,
              -side,
              gA,
              gB,
            );
            sideWall(
              B.guard,
              fr,
              0,
              side * (hw + 0.25),
              0.75,
              0.0,
              0x8a8f94,
              -side,
              gA,
              gB,
            );
            if (coll) {
              coll.tag = 'guardrail';
              sideWall(
                coll,
                fr,
                0,
                side * (hw + 0.25),
                0.8,
                0,
                0xffffff,
                -side,
                gA,
                gB,
              );
            }
          }
        if (props)
          for (const side of [-1, 1])
            for (let s = 12 + (side > 0 ? 0 : 20); s < L - 6; s += 40) {
              const q = sampleAt(fr, s, ys),
                onDeck = ys && q.y >= 1.0 && groundIndex(tile)(q.x, q.z, -0.5),
                o = side * (hw + (onDeck ? -BAR_W * 0.5 : 0.6));
              if (ys && !onDeck) continue;
              if (
                onDeck &&
                elevIndex(tile)(q.x + q.nx * o, q.z + q.nz * o, q.y, r, 2.5)
              )
                continue; // lamp would stand on the neighbouring branch
              props.lamp.push({
                x: q.x + q.nx * o,
                y: q.y + (onDeck ? 0.05 + BAR_H : 0),
                z: q.z + q.nz * o,
                ry: Math.atan2(-q.nx * side, -q.nz * side),
              });
              if (!ys)
                props.pool.push({
                  x: q.x + q.nx * side * (hw - 1.2),
                  y: 0.05,
                  z: q.z + q.nz * side * (hw - 1.2),
                  s: 1.35,
                });
            }
      }
      // elevated deck: barriers, rails, fascia / retaining walls, soffit, piers (lamps sit on the barrier line)
      if (ys) deckDress(B, coll, fr, ys, r, hw, yRoad, tile, rA, rB);
    }
    // intersections: filled discs + crosswalks; traffic signals at signalised nodes
    let nc = 0;
    for (const n of tile.nodes) {
      if (n.degree < 3) continue;
      if (++nc % 15 === 0) {
        if (flush) flush();
        yield;
      }
      const lv = nodeLevel(tile, n);
      if (!lv.kind) continue; // overpass crossing: the levels do not connect
      if (elevated) {
        const es = endsOf(tile).get(endKey([n.x, n.z])) || [],
          ow = es.filter((e) => owned(e.r)).length;
        if (
          ow &&
          (ow === es.length ||
            safeCall(() => elevated.isGroundJunctionBlocked(n.id), false))
        )
          continue;
        lv.kind = 'ground';
        lv.y = 0;
      }
      const R = n.width / 2 + (lv.kind === 'deck' ? 0 : JUNC_PAD),
        seg = 24,
        ring = [];
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        ring.push([n.x + Math.cos(a) * R, n.z + Math.sin(a) * R]);
      }
      fillPoly(B.junction || B.asphalt, [ring], lv.y + 0.055, 0xffffff, 1 / 7);
      if (coll) {
        coll.tag = 'junction';
        fillPoly(coll, [ring], lv.y + 0.05, 0xffffff, 1);
      }
      if (lv.kind === 'deck') continue; // ramp split / merge on the deck: no crossings, signals or street signs
      const highwayNode = n.dirs.some((d) => /motorway|trunk/.test(d[3]));
      for (const [dx, dz, w, kind] of n.dirs) {
        if (/service|footway/.test(kind) || highwayNode) continue; // no zebra crossings on causeway / highway merges
        {
          const e = (endsOf(tile).get(endKey([n.x, n.z])) || []).find(
            (q) => q.dx * dx + q.dz * dz > 0.95,
          );
          if (e && roadProfile(e.r, tile).ys) continue;
        } // ramp approach
        const rx = -dz,
          rz = dx,
          d0 = n.width / 2 + 0.6;
        for (let o = -w / 2 + 0.4; o < w / 2 - 0.3; o += 1.1) {
          const a = [n.x + dx * d0 + rx * o, 0.065, n.z + dz * d0 + rz * o],
            b = [a[0] + rx * 0.55, 0.065, a[2] + rz * 0.55];
          const c = [b[0] + dx * 3, 0.065, b[2] + dz * 3],
            d = [a[0] + dx * 3, 0.065, a[2] + dz * 3];
          quadUp(B.marks, a, b, c, d, new THREE.Color(0xf4f4f0), 1);
        }
        if (props && !props._signedNode) props._signedNode = new Set();
        if (props && !props._signedNode.has(n.id)) {
          // corner post with blade signs naming the two crossing streets
          const named = [];
          for (const d of n.dirs)
            if (d[4] && !named.some((m) => m[4] === d[4])) named.push(d);
          if (named.length >= 2) {
            props._signedNode.add(n.id);
            const d1 = named[0],
              d2 = named[1];
            let cx2 = d1[0] + d2[0],
              cz2 = d1[1] + d2[1];
            const cl = Math.hypot(cx2, cz2) || 1;
            cx2 /= cl;
            cz2 /= cl;
            const R2 = n.width / 2 + 2.2,
              px = n.x + cx2 * R2 * 1.25,
              pz = n.z + cz2 * R2 * 1.25;
            props.signPost.push({ x: px, y: CURB, z: pz });
            props.signs.push(
              {
                x: px,
                y: CURB + 3.05,
                z: pz,
                dx: d1[0],
                dz: d1[1],
                name: d1[4],
              },
              {
                x: px,
                y: CURB + 3.35,
                z: pz,
                dx: d2[0],
                dz: d2[1],
                name: d2[4],
              },
            );
          }
        }
        if (n.signal && props) {
          // mast at the near-right corner of each approach, arm over the lanes
          const px = n.x + dx * (d0 + 4) - rx * (w / 2 + 1.2) * -1,
            pz = n.z + dz * (d0 + 4) - rz * (w / 2 + 1.2) * -1;
          props.mast.push({ x: px, y: CURB, z: pz, ry: Math.atan2(-rz, rx) });
          const fr2 = Math.atan2(dx, dz);
          for (const k of [2.8, 5.6])
            props.sig.push({
              x: px - rx * k,
              y: CURB + 5.6,
              z: pz - rz * k,
              ry: fr2,
            });
        }
      }
    }
  }

  const PALM_ZONES = new Set([
    'beach',
    'nightlife',
    'park',
    'residential',
    'downtown',
    'business',
    'causeway',
    'commercial',
    'brickell',
    'midtown',
    'arts',
    'edgewater',
    'overtown',
  ]);
  const DOOR_W = 1.9,
    DOOR_H = 2.75,
    GLASS_TOP = 3.25;
  // contract fields for INTERIORS: interior clear height, door offset along the facade (to the right when looking OUT of the shop), door width
  function annotateStorefronts(list, GF) {
    for (const f of list) {
      if (f.doorW !== undefined && f._gf === GF) continue;
      const fx = f.fx ?? f.x,
        fz = f.fz ?? f.z,
        fc = f.facing || 0,
        rx = -Math.cos(fc),
        rz = Math.sin(fc);
      f.h = +(GF - 0.02 - (f.y || 0)).toFixed(2);
      f.doorW = DOOR_W;
      f.doorH = DOOR_H;
      f.doorX = +((fx - f.x) * rx + (fz - f.z) * rz).toFixed(2);
      f._gf = GF;
    }
  }
  // transparent shopfront: kick plate, glass panes + transom, header band; door opening left clear
  function glassFront(B, outer, f, y0, GF, bColor) {
    const fx = f.fx ?? f.x,
      fz = f.fz ?? f.z;
    let best = null;
    for (let i = 0; i < outer.length; i++) {
      const p = outer[i],
        q = outer[(i + 1) % outer.length],
        dx = q[0] - p[0],
        dz = q[1] - p[1],
        L = Math.hypot(dx, dz);
      if (L < 1) continue;
      const tx = dx / L,
        tz = dz / L,
        sP = (fx - p[0]) * tx + (fz - p[1]) * tz,
        d = Math.abs((fx - p[0]) * -tz + (fz - p[1]) * tx);
      if (sP > -0.5 && sP < L + 0.5 && (!best || d < best.d))
        best = { p, tx, tz, L, s: sP, d };
    }
    if (!best || best.d > 1.5) return;
    const { p, tx, tz, L, s } = best,
      nx = -tz,
      nz = tx,
      half = Math.min(Math.max(DOOR_W + 1, f.w || 6), L - 0.2) / 2;
    const s0 = Math.max(0.1, s - half),
      s1 = Math.min(L - 0.1, s + half),
      d0 = s - DOOR_W / 2,
      d1 = s + DOOR_W / 2;
    const q = (batch, sa, sb, ya, yb, col, off = 0) => {
      if (sb - sa < 0.01 || yb - ya < 0.01) return;
      const ax = p[0] + tx * sa + nx * off,
        az = p[1] + tz * sa + nz * off,
        bx = p[0] + tx * sb + nx * off,
        bz = p[1] + tz * sb + nz * off;
      batch.vert(ax, ya, az, nx, 0, nz, 0, 0, col);
      batch.vert(bx, ya, bz, nx, 0, nz, 0, 0, col);
      batch.vert(bx, yb, bz, nx, 0, nz, 0, 0, col);
      batch.vert(ax, ya, az, nx, 0, nz, 0, 0, col);
      batch.vert(bx, yb, bz, nx, 0, nz, 0, 0, col);
      batch.vert(ax, yb, az, nx, 0, nz, 0, 0, col);
    };
    const kick = new THREE.Color(0x2e2e30),
      frame = new THREE.Color(0x1f2124),
      header = bColor.clone().lerp(new THREE.Color(0xffffff), 0.35),
      gl = new THREE.Color(0xffffff);
    const top = Math.min(GLASS_TOP, GF - 0.35);
    for (const [a, b] of [
      [s0, d0],
      [d1, s1],
    ]) {
      q(B.trim, a, b, y0, y0 + 0.45, kick);
      q(B.shopGlass, a, b, y0 + 0.45, top, gl);
    }
    q(B.shopGlass, d0, d1, Math.min(DOOR_H, top), top, gl);
    q(B.trim, s0, s1, top, GF, header);
    // slim frames (slightly proud of the glass)
    for (const sv of [s0, d0, d1, s1])
      q(B.trim, sv - 0.05, sv + 0.05, y0, top, frame, 0.03);
    q(B.trim, s0, s1, top - 0.06, top, frame, 0.03);
    q(B.trim, d0, d1, DOOR_H - 0.06, DOOR_H, frame, 0.03);
  }
  const NULL_BATCH = { vert() {}, addGeometry() {}, hquad() {}, empty: true };
  const NULLB = new Proxy({}, { get: () => NULL_BATCH });
  // fixed ground stack (m): water -0.12 < land base -0.05 < land 0 < sand/dirt 0.01 < grass 0.02 < plazas/parking/wood 0.03 < road 0.05 < junction 0.055 < markings 0.065 < decals 0.07; sidewalks raised 0.15.
  // Each near layer also has its own material polygonOffset (materials.js); mid/far get a y-driven depth bias (city.js).
  const AREA_Y = {
    land: 0,
    grass: 0.02,
    park: 0.02,
    beach: 0.01,
    sand: 0.01,
    paved: 0.03,
    parking: 0.03,
    dirt: 0.01,
    wood: 0.03,
    pool: 0.06,
  };
  function areaFill(B, a) {
    const k = a.kind,
      y = AREA_Y[k] ?? 0.004;
    if (k === 'land') {
      // seawall / bank face down to the water (edges on tile seams stay hidden under the ground)
      wallStrip(
        B.trim,
        orient(a.rings[0]),
        -1.6,
        0,
        6,
        6,
        new THREE.Color(0xa8a49a),
      );
      for (let i = 1; i < a.rings.length; i++)
        wallStrip(
          B.trim,
          orient(a.rings[i]).slice().reverse(),
          -1.6,
          0,
          6,
          6,
          new THREE.Color(0xa8a49a),
        );
    }
    const tgt =
      k === 'beach' || k === 'sand'
        ? B.sand
        : k === 'park' || k === 'grass'
          ? B.grass
          : k === 'paved'
            ? B.sidewalk
            : k === 'parking'
              ? B.parking || B.asphalt
              : k === 'pool'
                ? B.pool
                : k === 'wood'
                  ? B.wood
                  : B.land;
    if (
      k === 'paved' &&
      B.promenade &&
      M.promenade &&
      /beach|nightlife/.test(zoneAt(a.rings[0][0][0], a.rings[0][0][1]))
    ) {
      fillPoly(B.promenade, a.rings, y, 0xffffff, 1 / 8);
      return;
    } // beachfront plazas / walks: terrazzo
    if (
      k === 'land' &&
      B.grass &&
      ISLAND_D.test(distAt(a.rings[0][0][0], a.rings[0][0][1]))
    ) {
      fillPoly(B.grass, a.rings, y, 0xd8e0c0, 1 / 6);
      return;
    } // causeway islands: open fill is lawn, not bare ground
    fillPoly(
      tgt,
      a.rings,
      y,
      k === 'dirt' ? 0xb89a78 : k === 'paved' ? 0xe8e2d8 : 0xffffff,
      k === 'land' ? 1 / 8 : k === 'paved' ? 1 / 2.5 : 1 / 6,
    );
    if (k === 'pool')
      wallStrip(
        B.trim,
        orient(a.rings[0]),
        0,
        0.3,
        4,
        4,
        new THREE.Color(0xf4f1ea),
      );
  }
  // sidewalk slab clipped against every at-grade road ribbon, junction turning circle and driveway (1 m triangle subdivision);
  // curbs follow the clipped outline, so there is never a slab or curb in a lane or a turn path
  const swClip = new WeakMap();
  function clipSidewalk(rings, tile) {
    const c = swClip.get(rings);
    if (c) return c;
    const g = clipGen(rings, tile);
    let r = g.next();
    while (!r.done) r = g.next();
    return r.value;
  }
  function* clipGen(rings, tile) {
    let c = swClip.get(rings);
    if (c) return c;
    let tc0 = performance.now();
    const near = roadIndex(tile, true),
      outer = orient(rings[0]),
      holes = rings.slice(1).map((h) => orient(h).slice().reverse());
    let tris = [];
    try {
      const ct = outer.map(([x, z]) => new THREE.Vector2(x, z)),
        hs = holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))),
        all = ct.concat(...hs);
      for (const [a, b2, d] of THREE.ShapeUtils.triangulateShape(ct, hs))
        tris.push([
          [all[a].x, all[a].y],
          [all[b2].x, all[b2].y],
          [all[d].x, all[d].y],
        ]);
    } catch (e) {
      tris = [];
    }
    const keep = [],
      stack = tris.slice(),
      gc_ = new Map(),
      gapAt = (p) => {
        const k = p[0] * 7919.13 + p[1];
        let v = gc_.get(k);
        if (v === undefined) {
          v = near(p[0], p[1]).gap;
          gc_.set(k, v);
        }
        return v;
      };
    let guard = 0;
    while (stack.length && guard++ < 200000) {
      if ((guard & 511) === 0 && performance.now() - tc0 > 2) {
        colStats.clipMax = Math.max(
          colStats.clipMax || 0,
          performance.now() - tc0,
        );
        yield;
        tc0 = performance.now();
      }
      const t = stack.pop(),
        [a, b2, d] = t,
        cx = (a[0] + b2[0] + d[0]) / 3,
        cz = (a[1] + b2[1] + d[1]) / 3;
      const gc = gapAt([cx, cz]),
        ga = gapAt(a),
        gb = gapAt(b2),
        gd = gapAt(d);
      if (gc > 0.05 && ga > -0.02 && gb > -0.02 && gd > -0.02) {
        keep.push(t);
        continue;
      }
      const l0 = Math.hypot(b2[0] - a[0], b2[1] - a[1]),
        l1 = Math.hypot(d[0] - b2[0], d[1] - b2[1]),
        l2 = Math.hypot(a[0] - d[0], a[1] - d[1]),
        mx = Math.max(l0, l1, l2);
      if (mx < 1.2) {
        if (gc > 0.05) keep.push(t);
        continue;
      } // small enough: keep only if mostly outside
      if (gc < -2 && ga < -2 && gb < -2 && gd < -2 && mx < 3) continue; // deep inside the road
      if (mx === l0) {
        const m = [(a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2];
        stack.push([a, m, d], [m, b2, d]);
      } else if (mx === l1) {
        const m = [(b2[0] + d[0]) / 2, (b2[1] + d[1]) / 2];
        stack.push([a, b2, m], [a, m, d]);
      } else {
        const m = [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2];
        stack.push([a, b2, m], [m, b2, d]);
      }
    }
    // boundary edges (used once) -> curbs
    const k = (p) => Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100),
      cnt = new Map();
    for (const t of keep)
      for (let i = 0; i < 3; i++) {
        const p = t[i],
          q = t[(i + 1) % 3],
          key = k(p) < k(q) ? k(p) + '|' + k(q) : k(q) + '|' + k(p);
        const e = cnt.get(key);
        if (e) e.n++;
        else cnt.set(key, { n: 1, p, q });
      }
    const edges = [];
    for (const e of cnt.values()) if (e.n === 1) edges.push([e.p, e.q]);
    c = { tris: keep, edges };
    swClip.set(rings, c);
    colStats.clipMax = Math.max(colStats.clipMax || 0, performance.now() - tc0);
    return c;
  }
  function slabInto(batch, clip, y, uvS, col) {
    for (const [a, b2, d] of clip.tris)
      quadUp(
        batch,
        [a[0], y, a[1]],
        [b2[0], y, b2[1]],
        [d[0], y, d[1]],
        [d[0], y, d[1]],
        col,
        uvS,
      );
  }
  function curbsInto(batch, clip, h, col) {
    // double-sided low curb faces along the clipped outline
    for (const [p, q] of clip.edges) {
      const dx = q[0] - p[0],
        dz = q[1] - p[1],
        L = Math.hypot(dx, dz) || 1,
        nx = -dz / L,
        nz = dx / L;
      for (const s2 of [1, -1]) {
        const v = [
            [p[0], 0, p[1]],
            [q[0], 0, q[1]],
            [q[0], h, q[1]],
            [p[0], h, p[1]],
          ],
          o = s2 > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const i of o)
          batch.vert(
            v[i][0],
            v[i][1],
            v[i][2],
            nx * s2,
            0,
            nz * s2,
            (i === 1 || i === 2 ? L : 0) * 0.4,
            v[i][1] * 0.4,
            col,
          );
      }
    }
  }
  function sidewalkPoly(
    tgt,
    rings,
    coll,
    curbTgt = tgt,
    uvS = 1 / 2.5,
    tile = null,
  ) {
    if (tile) {
      const clip = clipSidewalk(rings, tile),
        white = new THREE.Color(0xffffff),
        cc = new THREE.Color(0xd8d4cc);
      if (tgt) {
        slabInto(tgt, clip, CURB, uvS, white);
        curbsInto(curbTgt, clip, CURB, cc);
      }
      if (coll) {
        slabInto(coll, clip, CURB, 1, white);
        curbsInto(coll, clip, CURB, white);
      }
      return;
    }
    const outer = orient(rings[0]);
    fillPoly(tgt, rings, CURB, 0xffffff, uvS);
    wallStrip(curbTgt, outer, 0, CURB, 2.5, 2.5, new THREE.Color(0xd8d4cc));
    for (let i = 1; i < rings.length; i++)
      wallStrip(
        curbTgt,
        orient(rings[i]).slice().reverse(),
        0,
        CURB,
        2.5,
        2.5,
        new THREE.Color(0xd8d4cc),
      );
    if (coll) {
      fillPoly(coll, rings, CURB, 0xffffff, 1);
      wallStrip(coll, outer, 0, CURB, 10, 10, new THREE.Color(0xffffff));
      for (let i = 1; i < rings.length; i++)
        wallStrip(
          coll,
          orient(rings[i]).slice().reverse(),
          0,
          CURB,
          10,
          10,
          new THREE.Color(0xffffff),
        );
    }
  }
  function pierDeck(B, p, coll, props) {
    const y = p.y ?? 1.2,
      outer = orient(p.rings[0]);
    if (B) {
      fillPoly(B.wood, p.rings, y, 0xffffff, 1 / 3);
      wallStrip(B.trim, outer, y - 0.35, y, 4, 4, new THREE.Color(0x8b6a4a));
    }
    if (coll) {
      fillPoly(coll, p.rings, y, 0xffffff, 1);
      wallStrip(coll, outer, y - 0.35, y, 10, 10, new THREE.Color(0xffffff));
    }
    if (props && B)
      for (let i = 0; i < outer.length; i += 1) {
        const q = outer[i],
          n2 = outer[(i + 1) % outer.length],
          L = Math.hypot(n2[0] - q[0], n2[1] - q[1]);
        for (let s2 = 0; s2 < L; s2 += 6)
          props.pier.push({
            x: q[0] + (n2[0] - q[0]) * (s2 / L),
            y: (y - 0.35 - 4) / 2,
            z: q[1] + (n2[1] - q[1]) * (s2 / L),
            ry: 0,
            sx: 0.3,
            sy: y - 0.35 + 4,
          });
      }
  }
  function newProps() {
    return {
      lamp: [],
      pool: [],
      palm: [],
      ac: [],
      beacon: [],
      mast: [],
      sig: [],
      pier: [],
      bench: [],
      bin: [],
      hydrant: [],
      shelter: [],
      litter: [],
      signPost: [],
      signs: [],
      graffiti: [],
      container: [],
      stack: [],
      boat: [],
      blob: [],
      flower: [],
      bike: [],
      kiosk: [],
      dune: [],
      oats: [],
      upole: [],
      hut: [],
      cafe: [],
      umbrella: [],
      bulb: [],
      grate: [],
      palmZone: (x, z) => PALM_ZONES.has(zoneAt(x, z)),
    };
  }
  function sampleAt(fr, s, ys = null) {
    let i = 0;
    while (i < fr.length - 2 && fr[i + 1].s < s) i++;
    const A = fr[i],
      Bf = fr[i + 1] || A,
      L = Bf.s - A.s || 1,
      t = Math.max(0, Math.min(1, (s - A.s) / L));
    const y = ys ? ys[i] + ((ys[i + 1] ?? ys[i]) - ys[i]) * t : 0;
    return {
      x: A.x + (Bf.x - A.x) * t,
      z: A.z + (Bf.z - A.z) * t,
      nx: A.nx + (Bf.nx - A.nx) * t,
      nz: A.nz + (Bf.nz - A.nz) * t,
      y,
      dx: (Bf.x - A.x) / L,
      dz: (Bf.z - A.z) / L,
    };
  }
  // props-only pass (used by the collider job when the near build has not run for this tile)
  // ---- placement guard: nothing stands on a road ribbon, junction fill, crosswalk, driveway or deck/ramp footprint ----
  const placeStats = { checked: 0, rejected: 0, snapped: 0, byKind: {} };
  const PROP_R = {
    palm: 0.35,
    blob: 0.7,
    flower: 0.7,
    lamp: 0.15,
    mast: 0.18,
    hydrant: 0.18,
    bin: 0.35,
    bench: 0.3,
    bike: 0.4,
    kiosk: 0.8,
    shelter: 0.9,
    cafe: 0.6,
    umbrella: 0.3,
    signPost: 0.08,
    upole: 0.15,
    hut: 1.6,
    grate: 0.8,
    bulb: 0,
    litter: 0.1,
  };
  const TREE_CLR = 0.6,
    FURN_CLR = 0.1;
  const rIdxCache = new WeakMap();
  function roadIndex(tile, groundOnly = false) {
    let cc = rIdxCache.get(tile);
    if (!cc) rIdxCache.set(tile, (cc = {}));
    if (cc[groundOnly]) return cc[groundOnly];
    return (cc[groundOnly] = roadIndex0(tile, groundOnly));
  }
  function roadIndex0(tile, groundOnly) {
    // 10 m grid of road / junction footprints for this tile
    const CELL = 10,
      segs = [],
      grid = new Map(),
      put = (i, x0, z0, x1, z1) => {
        for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++)
          for (
            let gz = Math.floor(z0 / CELL);
            gz <= Math.floor(z1 / CELL);
            gz++
          ) {
            const k = gx * 100003 + gz;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(i);
          }
      };
    const nb = [tile];
    if (provider.getTile && tile.tx !== undefined)
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          if (!i && !j) continue;
          const o = provider.getTile(tile.tx + i, tile.tz + j);
          if (o && !o.then && o.roads) nb.push(o);
        }
    for (const tt of nb)
      for (const r of tt.roads) {
        if (r.pts.length < 2) continue;
        if (groundOnly && roadProfile(r, tt).ys) continue;
        const hw = r.width / 2;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i],
            b = r.pts[i + 1];
          segs.push([a[0], a[1], b[0], b[1], hw]);
          put(
            segs.length - 1,
            Math.min(a[0], b[0]) - hw - 3,
            Math.min(a[1], b[1]) - hw - 3,
            Math.max(a[0], b[0]) + hw + 3,
            Math.max(a[1], b[1]) + hw + 3,
          );
        }
      }
    for (const tt of nb)
      for (const n of tt.nodes || [])
        if (
          n.degree >= 3 &&
          (!groundOnly || nodeLevel(tt, n).kind === 'ground')
        ) {
          const R = n.width / 2 + JUNC_PAD;
          segs.push([n.x, n.z, n.x, n.z, R]);
          put(
            segs.length - 1,
            n.x - R - 3,
            n.z - R - 3,
            n.x + R + 3,
            n.z + R + 3,
          );
        } // junction fill (crosswalks lie on the approach ribbons)
    // nearest road edge: returns {gap: distance outside the footprint (negative = inside), nx, nz: outward unit vector}
    const out = { gap: 1e9, nx: 0, nz: 0 };
    return (x, z) => {
      out.gap = 1e9;
      const c = grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
      if (!c) return out;
      for (const i of c) {
        const [ax, az, bx, bz, hw] = segs[i],
          dx = bx - ax,
          dz = bz - az,
          L2 = dx * dx + dz * dz;
        let t = L2 > 0 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - (ax + dx * t),
          ez = z - (az + dz * t),
          d = Math.hypot(ex, ez),
          gap = d - hw;
        if (gap < out.gap) {
          out.gap = gap;
          out.nx = d > 1e-6 ? ex / d : 1;
          out.nz = d > 1e-6 ? ez / d : 0;
        }
      }
      return out;
    };
  }
  function pathIndex(tile) {
    // walking lines (OSM sidewalks / footways / pedestrian paths): nearest distance + unit normal toward the point
    const CELL = 10,
      segs = [],
      grid = new Map();
    for (const p of tile.paths || []) {
      if (
        p.bridge ||
        !/sidewalk|footway|pedestrian|path|crossing/.test(p.kind || '')
      )
        continue;
      const P = p.pts;
      if (!P || P.length < 2) continue;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i],
          b = P[i + 1];
        segs.push([a[0], a[1], b[0], b[1]]);
        const k0 = segs.length - 1;
        for (
          let gx = Math.floor((Math.min(a[0], b[0]) - 3) / CELL);
          gx <= Math.floor((Math.max(a[0], b[0]) + 3) / CELL);
          gx++
        )
          for (
            let gz = Math.floor((Math.min(a[1], b[1]) - 3) / CELL);
            gz <= Math.floor((Math.max(a[1], b[1]) + 3) / CELL);
            gz++
          ) {
            const k = gx * 100003 + gz;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(k0);
          }
      }
    }
    const out = { d: 1e9, nx: 0, nz: 0 };
    return (x, z) => {
      out.d = 1e9;
      const c = grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL));
      if (!c) return out;
      for (const i of c) {
        const [ax, az, bx, bz] = segs[i],
          dx = bx - ax,
          dz = bz - az,
          L2 = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - (ax + dx * t),
          ez = z - (az + dz * t),
          d = Math.hypot(ex, ez);
        if (d < out.d) {
          out.d = d;
          if (d > 1e-3) {
            out.nx = ex / d;
            out.nz = ez / d;
          } else {
            const l = Math.sqrt(L2);
            out.nx = -dz / l;
            out.nz = dx / l;
          }
        }
      }
      return out;
    };
  }
  const PROP_H = {
    palm: 9.5,
    lamp: 7.6,
    mast: 6.5,
    upole: 10,
    signPost: 3.6,
    shelter: 2.8,
    kiosk: 3,
    hut: 4.8,
    umbrella: 2.6,
    blob: 1.4,
    flower: 1.3,
    bin: 1.1,
    bench: 1,
    hydrant: 0.8,
    bike: 1,
    cafe: 1,
    grate: 0.1,
    litter: 0.1,
    bulb: 0.5,
  }; // heights for the deck-clearance test
  const WALK_HALF = 0.75,
    WALK_KINDS = new Set([
      'palm',
      'blob',
      'flower',
      'lamp',
      'mast',
      'hydrant',
      'bin',
      'bench',
      'bike',
      'kiosk',
      'shelter',
      'cafe',
      'umbrella',
      'signPost',
      'hut',
      'upole',
    ]);
  function cleanProps(tile, props) {
    if (props._clean) return;
    props._clean = true;
    const near = roadIndex(tile),
      walk = pathIndex(tile);
    if (elevated)
      for (const kind of ['sig', 'signs']) {
        const list = props[kind];
        if (!Array.isArray(list) || !list.length) continue;
        const keep = [];
        for (const p of list) {
          const f = safeCall(() => elevated.footprintAt(p.x, p.z), null);
          if (f && (f.type === 1 || f.y - 1.3 < (p.y || 0) + 1)) {
            placeStats.deckDropped = (placeStats.deckDropped || 0) + 1;
            continue;
          }
          keep.push(p);
        }
        list.length = 0;
        for (const p of keep) list.push(p);
      }
    for (const kind of Object.keys(PROP_R)) {
      const list = props[kind];
      if (!Array.isArray(list) || !list.length) continue;
      const tree = kind === 'palm' || kind === 'blob' || kind === 'flower',
        rad = PROP_R[kind] + (tree ? TREE_CLR : FURN_CLR),
        keep = [];
      for (const p of list) {
        placeStats.checked++;
        if (p.elev) {
          keep.push(p);
          continue;
        } // ELEVATED's deck lamps: already on the barrier tops
        // never a city / OSM prop on or over a deck: below a low deck / embankment, or anywhere at deck height (raw OSM bridge heights)
        if (elevated) {
          const f = safeCall(() => elevated.footprintAt(p.x, p.z), null);
          if (
            f &&
            (f.type === 1 ||
              f.y < 4.5 ||
              (p.y || 0) > 0.3 ||
              f.y - 1.3 < (p.y || 0) + (PROP_H[kind] || 1.2) * (p.s || 1))
          ) {
            placeStats.rejected++;
            placeStats.deckDropped = (placeStats.deckDropped || 0) + 1;
            placeStats.byKind[kind] = (placeStats.byKind[kind] || 0) + 1;
            continue;
          }
        }
        if ((p.y || 0) > 1.5 && kind !== 'bulb') {
          placeStats.rejected++;
          placeStats.deckDropped = (placeStats.deckDropped || 0) + 1;
          continue;
        } // above pier height = a bridge deck height from the OSM data
        let q = near(p.x, p.z);
        if (q.gap >= rad) {
          // keep a 1.5 m walking corridor on every sidewalk / footway line: shift into the furniture zone (or building side), else drop
          if (WALK_KINDS.has(kind) && !(p.y > 1.0)) {
            const w = walk(p.x, p.z),
              need = WALK_HALF + PROP_R[kind] + 0.05;
            if (w.d < need) {
              let moved = false;
              for (const [sx, amt] of [
                [1, need - w.d],
                [-1, need + w.d],
              ]) {
                const x2 = p.x + w.nx * sx * amt,
                  z2 = p.z + w.nz * sx * amt,
                  q2 = near(x2, z2),
                  w2 = walk(x2, z2);
                if (
                  q2.gap >=
                    (kind === 'shelter'
                      ? 2.3
                      : kind === 'bench' || kind === 'bike' || kind === 'kiosk'
                        ? rad + 0.7
                        : rad) &&
                  w2.d >= need - 0.01 &&
                  !insideBuilding(tile, x2, z2) &&
                  !(isWater && isWater(x2, z2))
                ) {
                  p.x = x2;
                  p.z = z2;
                  if (p.y !== undefined && p.y < 0.5) p.y = gY(x2, z2);
                  moved = true;
                  placeStats.walkMoved = (placeStats.walkMoved || 0) + 1;
                  break;
                }
              }
              if (!moved) {
                placeStats.walkDropped = (placeStats.walkDropped || 0) + 1;
                placeStats.rejected++;
                placeStats.byKind[kind] = (placeStats.byKind[kind] || 0) + 1;
                continue;
              }
            }
          }
          keep.push(p);
          continue;
        }
        // mapped street trees close to the kerb: snap out onto the sidewalk / planting strip (trunk >= 0.8 m from the curb face)
        if (kind === 'palm' && p.real && q.gap > -3) {
          const push = rad + 0.2 - q.gap,
            x2 = p.x + q.nx * push,
            z2 = p.z + q.nz * push,
            q2 = near(x2, z2);
          if (q2.gap >= rad && !(isWater && isWater(x2, z2))) {
            p.x = x2;
            p.z = z2;
            p.y = gY(x2, z2);
            keep.push(p);
            placeStats.snapped++;
            continue;
          }
        }
        placeStats.rejected++;
        placeStats.byKind[kind] = (placeStats.byKind[kind] || 0) + 1;
      }
      list.length = 0;
      for (const p of keep) list.push(p);
    }
  }
  function* ensureProps(t, tile) {
    if (t.props) return t.props;
    const props = newProps();
    seedRealProps(props, tile);
    const dummy = {
      guard: new Batch(),
      asphalt: new Batch(),
      marks: new Batch(),
      sidewalk: new Batch(),
      trim: new Batch(),
    };
    const it = buildRoads(dummy, tile, props, null);
    for (let r = it.next(); !r.done; r = it.next()) {
      dummy.guard = new Batch();
      dummy.asphalt = new Batch();
      dummy.marks = new Batch();
      dummy.sidewalk = new Batch();
      dummy.trim = new Batch();
      yield;
    }
    cleanProps(tile, props);
    t.props = props;
    return props;
  }
  // procedural fallbacks + bus shelter / bin variants
  const shelterG = mergeParts([
    [BOXG, m4(0, 2.55, 0, 0, 4.2, 0.12, 1.9), 0xf4f4f4],
    [BOXG, m4(0, 1.3, -0.75, 0, 4.0, 2.2, 0.05), 0x9fc6d4],
    [BOXG, m4(-2.0, 1.3, 0, 0, 0.08, 2.5, 1.7), 0x606a70],
    [BOXG, m4(2.0, 1.3, 0, 0, 0.08, 2.5, 1.7), 0x606a70],
    [BOXG, m4(0, 0.48, -0.45, 0, 3.0, 0.08, 0.4), 0xb07a4a],
    [BOXG, m4(0, 2.66, 0.9, 0, 4.2, 0.18, 0.08), 0x2ec4b6],
  ]);
  const vcMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.3,
  });
  const upoleMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.05,
  });
  const upoleG = mergeParts([
    [new THREE.CylinderGeometry(0.11, 0.15, 10, 10), m4(0, 5, 0), 0x6b5543],
    [BOXG, m4(0, 9.55, 0, 0, 2.3, 0.12, 0.12), 0x5e4a3a],
    [BOXG, m4(0, 9.2, 0, 0, 1.4, 0.08, 0.08), 0x5e4a3a],
    ...[-0.95, 0, 0.95].map((o) => [
      new THREE.CylinderGeometry(0.05, 0.06, 0.2, 8),
      m4(o, 9.72, 0),
      0xdfe6e8,
    ]),
    [
      new THREE.CylinderGeometry(0.28, 0.28, 0.85, 12),
      m4(0, 8.2, 0.32),
      0x8a9094,
    ],
  ]);
  if (typeof M.detail === 'function') {
    M.detail(upoleMat, 'wood', 2.2, 0.9);
    M.detail(vcMat, 'paint', 1.6, 0.7);
    M.detail(hutMat, 'wood', 1.4, 0.8);
    M.detail(pierMat, 'concrete', 0.7, 0.8);
    M.detail(containerMat, 'ribs', 0.45, 0.8);
    M.detail(acMat, 'metal', 1.0, 0.7);
  }
  const binG = [
    mergeParts([
      [
        new THREE.CylinderGeometry(0.3, 0.27, 0.95, 12),
        m4(0, 0.48, 0),
        0x2f5d50,
      ],
      [
        new THREE.CylinderGeometry(0.33, 0.33, 0.08, 12),
        m4(0, 0.98, 0),
        0x223f37,
      ],
    ]),
    mergeParts([
      [BOXG, m4(0, 0.5, 0, 0, 0.62, 1.0, 0.55), 0x2a6fdb],
      [BOXG, m4(0, 1.03, -0.02, 0, 0.66, 0.06, 0.6), 0x1d4fa0],
    ]),
  ];
  const benchG = mergeParts([
    [BOXG, m4(0, 0.45, 0, 0, 1.8, 0.07, 0.5), 0xb07a4a],
    [BOXG, m4(0, 0.75, -0.24, 0, 1.8, 0.45, 0.06), 0xb07a4a],
    [BOXG, m4(-0.75, 0.22, 0, 0, 0.08, 0.45, 0.5), 0x333333],
    [BOXG, m4(0.75, 0.22, 0, 0, 0.08, 0.45, 0.5), 0x333333],
  ]);
  const hydrantG = mergeParts([
    [new THREE.CylinderGeometry(0.14, 0.17, 0.6, 10), m4(0, 0.3, 0), 0xd8261c],
    [
      new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      m4(0, 0.6, 0),
      0xd8261c,
    ],
  ]);
  const litterG = new THREE.BoxGeometry(0.16, 0.01, 0.22),
    litterMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const modelOrProc = (group, key, procG, items, opts = {}) => {
    if (!items.length) return;
    const parts = models[key];
    if (parts && parts.length)
      for (const p of parts)
        inst(group, p.geometry, p.material, items, { cast: false });
    else inst(group, procG, vcMat, items, opts);
  };

  // ---------------- NEAR ----------------
  // ---- Port of Miami container yards (port-zone land away from roads, buildings and the quay edge) ----
  const BOX_COLS = [
    0xc0392b, 0x2471a3, 0xd4ac0d, 0x1e8449, 0x7f8c8d, 0xe67e22, 0x8e44ad,
    0xecf0f1, 0x2c3e50, 0xa04000,
  ];
  function insideBuilding(tile, x, z) {
    if (!tile._bb)
      tile._bb = tile.buildings.map((b) => {
        let a = Infinity,
          c = -Infinity,
          d = Infinity,
          e = -Infinity;
        for (const [px, pz] of b.rings[0]) {
          if (px < a) a = px;
          if (px > c) c = px;
          if (pz < d) d = pz;
          if (pz > e) e = pz;
        }
        return [a, c, d, e];
      });
    for (let bi = 0; bi < tile.buildings.length; bi++) {
      const bb = tile._bb[bi];
      if (x < bb[0] || x > bb[1] || z < bb[2] || z > bb[3]) continue;
      const b = tile.buildings[bi],
        o = b.rings[0];
      let inside = false;
      for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
        const [xi, zi] = o[i],
          [xj, zj] = o[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)
          inside = !inside;
      }
      if (inside) return true;
    }
    return false;
  }
  // axis-aligned box (5 faces, no bottom) written straight into a Batch: no geometry allocation per box
  const _fc = new THREE.Color();
  function fastBox(b, cx, cy, cz, hx, hy, hz, color) {
    const c = _fc.set(color),
      x0 = cx - hx,
      x1 = cx + hx,
      y0 = cy - hy,
      y1 = cy + hy,
      z0 = cz - hz,
      z1 = cz + hz;
    const F = [
      [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], 0, 1, 0],
      [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], 1, 0, 0],
      [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], -1, 0, 0],
      [[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1], 0, 0, 1],
      [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], 0, 0, -1],
    ];
    for (const [a, bq, cq, d, nx, ny, nz] of F)
      for (const v of [a, bq, cq, a, cq, d])
        b.vert(v[0], v[1], v[2], nx, ny, nz, 0, 0, c);
  }
  const yardCache = new WeakMap();
  function portYard(tile, props) {
    if (!isWater || !roadDist) return;
    let cached = yardCache.get(tile);
    if (!cached) {
      const g = portYardGen(tile);
      for (let r = g.next(); !r.done; r = g.next());
      cached = yardCache.get(tile);
    }
    if (cached) {
      props.container.push(...cached.container);
      props.stack.push(...cached.stack);
    }
  }
  function* portYardGen(tile) {
    if (!isWater || !roadDist || yardCache.has(tile)) return;
    const props = { container: [], stack: [] };
    let slots = 0;
    const x0 = tile.x0,
      z0 = tile.z0,
      S = tile.size || provider.tileSize;
    let anyPort = false;
    for (const [u, v] of [
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
      [0.5, 0.5],
    ])
      if (zoneAt(x0 + S * u, z0 + S * v) === 'port') anyPort = true;
    if (!anyPort) {
      yardCache.set(tile, { container: [], stack: [] });
      return;
    }
    const PX = 5 * 13 + 8,
      PZ = 8 * 2.8 + 10;
    for (let gx = Math.floor(x0 / PX) * PX; gx < x0 + S; gx += PX)
      for (let gz = Math.floor(z0 / PZ) * PZ; gz < z0 + S; gz += PZ)
        for (let ix = 0; ix < 5; ix++)
          for (let iz = 0; iz < 8; iz++) {
            const x = gx + 6.5 + ix * 13,
              z = gz + 1.4 + iz * 2.8;
            if (x < x0 || x >= x0 + S || z < z0 || z >= z0 + S) continue;
            if (++slots % 60 === 0) yield;
            if (
              zoneAt(x, z) !== 'port' ||
              isWater(x, z) ||
              isWater(x + 30, z) ||
              isWater(x - 30, z) ||
              isWater(x, z + 30) ||
              isWater(x, z - 30)
            )
              continue;
            if (roadDist(x, z) < 6 || insideBuilding(tile, x, z)) continue;
            const h0 = hash(((x * 7.13) | 0) * 9176 + ((z * 3.71) | 0));
            if (h0 < 0.12) continue;
            const n = 1 + (((h0 * 4.7) | 0) % 4);
            for (let k = 0; k < n; k++)
              props.container.push({
                x,
                y: k * 2.6 + 1.3,
                z,
                ry: 0,
                sx: 12.2,
                sy: 2.55,
                sz: 2.44,
                color:
                  BOX_COLS[
                    (hash(((x * 13) | 0) + k * 31 + ((z * 5) | 0)) *
                      BOX_COLS.length) |
                      0
                  ],
              });
            props.stack.push({ x, z, n, col: gx + ',' + gz + ',' + ix });
          }
    yardCache.set(tile, props);
  }
  // ---- moored boats along marina piers / pontoons ----
  function marinaBoats(tile, props) {
    if (!isWater) return;
    for (const pr of tile.piers || []) {
      if (pr.kind === 'breakwater') continue;
      const o = orient(pr.rings[0]);
      for (let i = 0; i < o.length; i++) {
        const p = o[i],
          q = o[(i + 1) % o.length],
          L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 6) continue;
        const tx = (q[0] - p[0]) / L,
          tz = (q[1] - p[1]) / L,
          nx = -tz,
          nz = tx;
        for (let sA = 4; sA < L - 3; sA += 7) {
          const bx = p[0] + tx * sA + nx * 5.2,
            bz = p[1] + tz * sA + nz * 5.2;
          if (
            !isWater(bx, bz) ||
            !isWater(bx + nx * 9, bz + nz * 9) ||
            !isWater(bx + tx * 3, bz + tz * 3)
          )
            continue;
          const hb = hash(((bx * 11) | 0) * 7919 + ((bz * 13) | 0));
          if (hb < 0.4) continue;
          const v = (hash(((bx * 3) | 0) + ((bz * 5) | 0) * 131) * 4) | 0,
            sc = 0.92 + hb * 0.16,
            off = 1.2 + (BOAT_LEN[v] * sc) / 2 - 5.2;
          if (v === 3 && !isWater(bx + nx * 15, bz + nz * 15)) continue;
          const tint = 0.9 + hash(((bx * 17) | 0) + 3) * 0.1;
          props.boat.push({
            x: bx + nx * off,
            y: -0.35,
            z: bz + nz * off,
            ry: Math.atan2(-nx, -nz) + (hb > 0.75 ? Math.PI : 0),
            s: sc,
            v,
            color: new THREE.Color(tint, tint, tint * 0.99),
          });
        }
      }
    }
  }
  // ---- Ocean Drive / Lummus Park / beach dressing (beach + nightlife zones) ----
  function beachDress(tile, props, B = null) {
    const S = tile.size || provider.tileSize;
    let beachy = false;
    for (const [u, v] of [
      [0.2, 0.2],
      [0.8, 0.2],
      [0.2, 0.8],
      [0.8, 0.8],
      [0.5, 0.5],
    ])
      if (/beach|nightlife/.test(zoneAt(tile.x0 + S * u, tile.z0 + S * v)))
        beachy = true;
    if (!beachy) return;
    const nearStreet = (x, z) =>
      (roadDist ? roadDist(x, z) < 9 : false) ||
      (onSidewalk ? onSidewalk(x, z) : false);
    // park edges along the street: double palm row + sea-grape hedge
    for (const a of tile.areas || []) {
      if (a.kind !== 'park' && a.kind !== 'grass') continue;
      const o = orient(a.rings[0]);
      for (let i = 0; i < o.length; i++) {
        const p = o[i],
          q = o[(i + 1) % o.length],
          L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 12) continue;
        const tx = (q[0] - p[0]) / L,
          tz = (q[1] - p[1]) / L,
          nx = -tz,
          nz = tx; // outward
        const mx = (p[0] + q[0]) / 2,
          mz = (p[1] + q[1]) / 2;
        if (!nearStreet(mx + nx * 4, mz + nz * 4)) continue;
        for (let sA = 4; sA < L - 3; sA += 1.5) {
          const hx = p[0] + tx * sA - nx * 1.3,
            hz = p[1] + tz * sA - nz * 1.3,
            hb = hash(((hx * 7) | 0) * 7919 + ((hz * 3) | 0));
          if (hb < 0.22)
            props.flower.push({
              x: hx,
              y: 0.0,
              z: hz,
              ry: hb * 29,
              s: 0.9 + hb * 1.5,
              color: new THREE.Color().setHSL(0.1, 0.15, 0.82 + hb * 0.6),
            });
          else
            props.blob.push({
              x: hx,
              y: 0.0,
              z: hz,
              ry: hb * 29,
              s: 0.85 + hb * 0.4,
              color: new THREE.Color().setHSL(
                0.2 + hb * 0.12,
                0.3 + hb * 0.35,
                0.62 + hb * 0.25,
              ),
            });
        }
        // promenade paving: terrazzo band from the park edge out to the curb (measured at the segment midpoint)
        let W = 0;
        for (let k = 1; k <= 24; k++) {
          const x = mx + nx * k,
            z = mz + nz * k;
          if (
            (roadDist && roadDist(x, z) < 5.5) ||
            (onSidewalk && onSidewalk(x, z)) ||
            (isWater && isWater(x, z))
          )
            break;
          W = k - 0.3;
        }
        if (B && B.promenade && W > 1.5) {
          const y = AREA_Y.paved,
            white = new THREE.Color(0xffffff),
            P4 = [
              [p[0], p[1]],
              [q[0], q[1]],
              [q[0] + nx * W, q[1] + nz * W],
              [p[0] + nx * W, p[1] + nz * W],
            ];
          const tri = (a, b, c) => {
            if (
              (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) <
              0
            )
              [b, c] = [c, b];
            for (const v of [a, b, c])
              B.promenade.vert(
                v[0],
                y,
                v[1],
                0,
                1,
                0,
                v[0] / 8,
                v[1] / 8,
                white,
              );
          };
          tri(P4[0], P4[1], P4[2]);
          tri(P4[0], P4[2], P4[3]);
        }
        // promenade on the street side of the hedge: benches facing the park, bins, bike racks, lamps, food kiosks
        const okWalk = (x, z) =>
          !(roadDist && roadDist(x, z) < 5.2) && !(isWater && isWater(x, z));
        for (let sA = 8; sA < L - 6; sA += 30) {
          const bx = p[0] + tx * sA + nx * 1.9,
            bz = p[1] + tz * sA + nz * 1.9,
            ry = Math.atan2(-nx, -nz),
            kh = hash(((bx * 5) | 0) * 31 + ((bz * 3) | 0));
          if (!okWalk(bx, bz)) continue;
          props.bench.push({ x: bx, y: gY(bx, bz), z: bz, ry: ry + Math.PI });
          const lx = bx + tx * 12.5,
            lz = bz + tz * 12.5;
          if (!props.realLamps && okWalk(lx, lz))
            props.lamp.push({
              x: lx,
              y: gY(lx, lz),
              z: lz,
              ry: Math.atan2(nx, nz),
            });
          if (kh < 0.35)
            props.bin.push({
              x: bx + tx * 2.4,
              y: gY(bx, bz),
              z: bz + tz * 2.4,
              ry,
              k: 0,
            });
          else if (kh < 0.5)
            props.bike.push({
              x: bx + tx * 4 + nx * 0.6,
              y: gY(bx, bz),
              z: bz + tz * 4 + nz * 0.6,
              ry: ry + Math.PI / 2,
            });
          else if (kh > 0.86) {
            const kx = bx + nx * 2.2,
              kz = bz + nz * 2.2;
            if (okWalk(kx, kz) && W > 4.5)
              props.kiosk.push({
                x: kx,
                y: gY(kx, kz),
                z: kz,
                ry: Math.atan2(nx, nz),
                color: [0xff5d8f, 0x2ec4b6, 0xffb703, 0x7b61ff][
                  ((kh * 40) | 0) % 4
                ],
              });
          }
        }
        for (let sA = 5; sA < L - 4; sA += 9)
          for (const [inset, off] of [
            [4.5, 0],
            [10, 4.5],
          ]) {
            if (sA + off > L - 3) continue;
            const px = p[0] + tx * (sA + off) - nx * inset,
              pz = p[1] + tz * (sA + off) - nz * inset;
            props.palm.push({
              x: px,
              y: 0.02,
              z: pz,
              ry: hash((px * 13) | 0) * 6,
              s: 1.1 + hash((pz * 7) | 0) * 0.35,
            });
          }
      }
    }
    // dunes + sea oats on the landward edge of the sand (never on lawns / paths drawn over the beach polygon)
    const pip = (r, x, z) => {
      let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, zi] = r[i],
          [xj, zj] = r[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)
          c = !c;
      }
      return c;
    };
    const lawns = (tile.areas || [])
      .filter(
        (a) =>
          a.kind === 'grass' ||
          a.kind === 'park' ||
          a.kind === 'paved' ||
          a.kind === 'land',
      )
      .map((a) => a.rings[0]);
    const onSand = (x, z) =>
      !lawns.some((r) => pip(r, x, z)) &&
      !(roadDist && roadDist(x, z) < 8) &&
      !(onSidewalk && onSidewalk(x, z));
    if (isWater)
      for (const a of tile.areas || []) {
        if (a.kind !== 'beach') continue;
        const o = orient(a.rings[0]);
        for (let i = 0; i < o.length; i++) {
          const p = o[i],
            q = o[(i + 1) % o.length],
            L = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (L < 8) continue;
          const tx = (q[0] - p[0]) / L,
            tz = (q[1] - p[1]) / L,
            nx = -tz,
            nz = tx;
          const mx = (p[0] + q[0]) / 2,
            mz = (p[1] + q[1]) / 2;
          if (
            isWater(mx + nx * 6, mz + nz * 6) ||
            isWater(mx - nx * 14, mz - nz * 14)
          )
            continue; // landward edges only
          for (let sA = 3; sA < L - 2; sA += 5.5) {
            const dx = p[0] + tx * sA - nx * 7,
              dz = p[1] + tz * sA - nz * 7,
              hd = hash(((dx * 3) | 0) * 7919 + ((dz * 11) | 0));
            if (
              !onSand(dx, dz) ||
              !onSand(dx + tx * 4, dz + tz * 4) ||
              !onSand(dx - tx * 4, dz - tz * 4)
            )
              continue;
            props.dune.push({
              x: dx,
              y: -0.25,
              z: dz,
              ry: Math.atan2(tx, tz),
              sx: 4 + hd * 3,
              sy: 0.6 + hd * 0.6,
              sz: 2.5 + hd * 2,
            });
            for (let k = 0; k < 3; k++) {
              const hk = hash(((dx * 13) | 0) + k * 977);
              props.oats.push({
                x: dx + (hk - 0.5) * 5,
                y: 0.2 + hd * 0.3,
                z: dz + (hash(k * 31 + ((dz * 7) | 0)) - 0.5) * 3,
                ry: hk * 6,
                s: 0.8 + hk * 0.6,
              });
            }
          }
        }
      }
    // lifeguard huts on the sand (~every 170 m), facing the water
    if (isWater)
      for (const a of tile.areas || []) {
        if (a.kind !== 'beach') continue;
        const o = a.rings[0];
        for (let i = 0; i < o.length; i++) {
          const p = o[i],
            q = o[(i + 1) % o.length],
            L = Math.hypot(q[0] - p[0], q[1] - p[1]);
          for (let sA = 0; sA < L; sA += 20) {
            const x = p[0] + (q[0] - p[0]) * (sA / L),
              z = p[1] + (q[1] - p[1]) * (sA / L);
            if (Math.abs(Math.floor(z / 170) * 170 + 85 - z) > 12) continue;
            for (const [dx, dz] of [
              [1, 0],
              [0, 1],
              [-1, 0],
              [0, -1],
            ]) {
              const hx = x - dx * 28,
                hz = z - dz * 28;
              if (
                isWater(x + dx * 6, z + dz * 6) &&
                !isWater(hx, hz) &&
                !props.hut.some((h) => Math.hypot(h.x - hx, h.z - hz) < 140)
              ) {
                props.hut.push({
                  x: hx,
                  y: 0.02,
                  z: hz,
                  ry: Math.atan2(dx, dz),
                  color: [0xff6b9a, 0x4ad8d0, 0xffc93c, 0xa47cff, 0xff8a3d][
                    (hash((hx * 3) | 0) * 5) | 0
                  ],
                });
                break;
              }
            }
          }
        }
      }
    // cafe seating in front of restaurants / cafes / bars (on the sidewalk)
    for (const f of tile.storefronts || []) {
      if (!/restaurant|cafe|bar|pub|fast_food|ice_cream/.test(String(f.kind)))
        continue;
      const fx = f.fx ?? f.x,
        fz = f.fz ?? f.z,
        ox = Math.sin(f.facing || 0),
        oz = Math.cos(f.facing || 0),
        rx = -oz,
        rz = ox;
      for (const [u, d] of [
        [-2.6, 2.8],
        [2.6, 2.8],
        [0, 5.2],
      ]) {
        const x = fx + ox * d + rx * u,
          z = fz + oz * d + rz * u;
        if (onSidewalk && !onSidewalk(x, z)) continue;
        props.cafe.push({
          x,
          y: gY(x, z),
          z,
          ry: (f.facing || 0) + hash((x * 9) | 0),
        });
        props.umbrella.push({
          x,
          y: gY(x, z),
          z,
          ry: 0,
          color: [
            0xff5d8f, 0x2ec4b6, 0xffb703, 0xffffff, 0x7b61ff, 0xe63946,
            0x06d6a0,
          ][(hash(((x * 3) | 0) + (z | 0)) * 7) | 0],
        });
      }
    }
  }
  // string lights between consecutive street palms (lit from dusk) + tree grates under sidewalk palms
  function palmDress(props) {
    const rows = props.palm.filter((p) => p.y > 0.1);
    for (const p of rows) props.grate.push({ x: p.x, y: p.y + 0.004, z: p.z });
    const linked = new Set();
    for (let i = 0; i < rows.length; i++) {
      if (!/beach|nightlife/.test(zoneAt(rows[i].x, rows[i].z))) continue;
      let best = -1,
        bd = 1e9;
      for (let j = 0; j < rows.length; j++) {
        if (j === i || linked.has(j * 100003 + i)) continue;
        const d = Math.hypot(rows[j].x - rows[i].x, rows[j].z - rows[i].z);
        if (d > 6 && d < 26 && d < bd) {
          bd = d;
          best = j;
        }
      }
      if (best < 0) continue;
      linked.add(i * 100003 + best);
      const A = rows[i],
        Bp = rows[best],
        n = Math.max(5, Math.round(bd / 0.7));
      for (let k = 1; k < n; k++) {
        const t = k / n;
        props.bulb.push({
          x: A.x + (Bp.x - A.x) * t,
          y: 4.6 - 1.1 * 4 * t * (1 - t) + A.y,
          z: A.z + (Bp.z - A.z) * t,
        });
      }
    }
  }
  // real props from data.js (OSM): trees/palms, lamps, signals, bus stops, hydrants, bins, benches
  // ---- waterfront + causeway islands (Watson Island, MacArthur / Venetian causeways): seawall caps everywhere; promenades with
  // rails, lamps and benches; palm groves + shrubs on open fill; a public boat ramp by the waterfront parking. Deterministic per tile. ----
  const ISLAND_D = /Watson Island|MacArthur Causeway|Venetian Causeway/;
  const distAt = (x, z) => (ctx.districtAt ? ctx.districtAt(x, z) || '' : '');
  const islandCache = new WeakMap();
  function seawallRuns(tile) {
    // [{p, tx, tz, ox, oz, sA, sB}] straight seawall pieces (land edge with open water outside)
    let c = islandCache.get(tile);
    if (c) return c;
    c = [];
    if (!isWater) {
      islandCache.set(tile, c);
      return c;
    }
    for (const a of tile.areas || []) {
      if (a.kind !== 'land') continue;
      for (const ring of a.rings) {
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i],
            q = ring[(i + 1) % ring.length],
            L = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (L < 3) continue;
          const tx = (q[0] - p[0]) / L,
            tz = (q[1] - p[1]) / L;
          let run = null;
          for (let s2 = 1; s2 <= L - 1; s2 += 2) {
            const x = p[0] + tx * s2,
              z = p[1] + tz * s2;
            let side = 0;
            if (
              isWater(x - tz * 2.5, z + tx * 2.5) &&
              !isWater(x + tz * 2.5, z - tx * 2.5)
            )
              side = 1;
            else if (
              isWater(x + tz * 2.5, z - tx * 2.5) &&
              !isWater(x - tz * 2.5, z + tx * 2.5)
            )
              side = -1;
            const sea =
              side !== 0 &&
              !/beach|sand/.test(
                String(surfAt(x - tz * side * 3, z + tx * side * 3)),
              );
            if (sea && run && run.side === side) run.sB = s2 + 1;
            else {
              if (run && run.sB - run.sA >= 4) c.push(run);
              run = sea
                ? {
                    p,
                    tx,
                    tz,
                    side,
                    ox: -tz * side,
                    oz: tx * side,
                    sA: Math.max(0, s2 - 1),
                    sB: s2 + 1,
                  }
                : null;
            }
          }
          if (run && run.sB - run.sA >= 4) c.push(run);
        }
      }
    }
    islandCache.set(tile, c);
    return c;
  }
  const surfAt = (x, z) => {
    try {
      return ctx.surfaceAt
        ? ctx.surfaceAt(x, z)
        : isBeachAt(x, z)
          ? 'sand'
          : '';
    } catch (e) {
      return '';
    }
  };
  const isBeachAt = (x, z) => /beach/.test(zoneAt(x, z));
  function inAreaKinds(tile, x, z, re) {
    for (const a of tile.areas || []) {
      if (!re.test(a.kind)) continue;
      if (
        pipR(a.rings[0], x, z) &&
        !a.rings.slice(1).some((h) => pipR(h, x, z))
      )
        return true;
    }
    return false;
  }
  function islandDress(tile, props, B) {
    const S = tile.size || provider.tileSize,
      x0 = tile.x0 ?? tile.tx * S,
      z0 = tile.z0 ?? tile.tz * S;
    let island = false;
    for (const [u, v] of [
      [0.15, 0.15],
      [0.85, 0.15],
      [0.15, 0.85],
      [0.85, 0.85],
      [0.5, 0.5],
    ])
      if (ISLAND_D.test(distAt(x0 + S * u, z0 + S * v))) island = true;
    const runs = seawallRuns(tile),
      walk = pathIndex(tile),
      elevLow = (x, z) => {
        if (!elevated) return false;
        const f = safeCall(() => elevated.footprintAt(x, z), null);
        return !!(f && (f.type === 1 || f.y < 4.5));
      };
    const cap = new THREE.Color(0xd6d1c4),
      capTop = new THREE.Color(0xe4e0d6),
      rail = new THREE.Color(0xe8ecee),
      postC = new THREE.Color(0x9aa2a8);
    for (const r of runs) {
      const { p, tx, tz, ox, oz } = r,
        at = (s2, o) => [p[0] + tx * s2 + ox * o, p[1] + tz * s2 + oz * o];
      // seawall cap: 0.6 m concrete coping, 0.12 m proud, face continues down the wall (all waterfronts)
      if (B && B.trim) {
        const fr = polyFrame([at(r.sA, 0), at(r.sB, 0)]),
          sgn = fr[0].nx * ox + fr[0].nz * oz > 0 ? 1 : -1;
        ribbon(
          B.trim,
          fr,
          0,
          Math.min(-0.55 * sgn, 0.06 * sgn),
          Math.max(-0.55 * sgn, 0.06 * sgn),
          0.12,
          capTop,
          1 / 3,
          r.sA - r.sA,
          r.sB - r.sA,
        );
        sideWall(
          B.trim,
          fr,
          0,
          0.06 * sgn,
          0.42,
          -0.3,
          cap,
          sgn,
          0,
          r.sB - r.sA,
        );
        sideWall(
          B.trim,
          fr,
          0,
          -0.55 * sgn,
          0.12,
          0,
          cap,
          -sgn,
          0,
          r.sB - r.sA,
        );
      }
      // promenade: islands / causeways, or any park waterfront with a walking path along it
      const mid = at((r.sA + r.sB) / 2, -3),
        promZone = island || /park/.test(zoneAt(mid[0], mid[1]));
      if (!promZone || r.sB - r.sA < 10) continue;
      const pw = walk(mid[0], mid[1]),
        prom = pw.d < 9 || island;
      if (!prom) continue;
      const len = r.sB - r.sA,
        ph = hash(((p[0] * 3) | 0) * 7 + ((p[1] * 5) | 0));
      if (B && B.guard && !elevLow(mid[0], mid[1])) {
        // railing: posts every 2.4 m + top / mid rails (two-faced strips)
        const fr = polyFrame([at(r.sA + 0.5, -0.25), at(r.sB - 0.5, -0.25)]);
        for (const [y0, h] of [
          [1.0, 0.06],
          [0.52, 0.04],
        ]) {
          sideWall(B.guard, fr, 0, 0, h, y0, rail, 1);
          sideWall(B.guard, fr, 0, 0, h, y0, rail, -1);
        }
        for (let s2 = r.sA + 0.5; s2 <= r.sB - 0.4; s2 += 2.4) {
          const [x, z] = at(s2, -0.25);
          B.guard.addGeometry(
            BOXG,
            m4(x, 0.12 + 0.47, z, Math.atan2(tx, tz), 0.06, 0.94, 0.06),
            postC,
          );
        }
      }
      for (let s2 = r.sA + 6 + ph * 10; s2 < r.sB - 4; s2 += 24) {
        const [x, z] = at(s2, -1.3);
        if (!elevLow(x, z))
          props.lamp.push({ x, y: gY0(x, z), z, ry: Math.atan2(ox, oz) });
      }
      for (let s2 = r.sA + 14 + ph * 8; s2 < r.sB - 4; s2 += 30) {
        const [x, z] = at(s2, -2.4);
        if (!insideBuilding(tile, x, z) && !elevLow(x, z))
          props.bench.push({
            x,
            y: gY0(x, z),
            z,
            ry: Math.atan2(ox, oz) + Math.PI,
          });
      }
      for (let s2 = r.sA + 20 + ph * 30; s2 < r.sB - 4; s2 += 75) {
        const [x, z] = at(s2, -2.0);
        props.bin.push({ x, y: gY0(x, z), z, ry: ph * 6, k: 0 });
      }
      if (len > 40)
        for (let s2 = r.sA + 9 + ph * 7; s2 < r.sB - 6; s2 += 16) {
          const [x, z] = at(s2, -4.6);
          if (
            !insideBuilding(tile, x, z) &&
            !isWater(x, z) &&
            walk(x, z).d > 1.6
          )
            props.palm.push({
              x,
              y: gY0(x, z),
              z,
              ry: hash(((x * 3) | 0) + ((z * 7) | 0)) * 6,
              s: 0.95 + hash((x | 0) + 7) * 0.3,
            });
        }
    }
    if (!island) return;
    // boat ramp: one per tile, the seawall run closest to a parking lot (trailer parking)
    if (B && B.trim) {
      let best = null;
      for (const r of runs) {
        const L = r.sB - r.sA;
        if (L < 14) continue;
        const sm = (r.sA + r.sB) / 2,
          x = r.p[0] + r.tx * sm,
          z = r.p[1] + r.tz * sm;
        let dPark = 1e9;
        for (const a of tile.areas || [])
          if (a.kind === 'parking')
            for (const [px, pz] of a.rings[0])
              dPark = Math.min(dPark, Math.hypot(px - x, pz - z));
        if (dPark < 45 && !elevLow(x, z) && (!best || dPark < best.d))
          best = { r, sm, d: dPark };
      }
      if (best) {
        const { r, sm } = best,
          W = 4.5,
          ramp = new THREE.Color(0xb9b4a8),
          y0 = 0.05,
          y1 = -1.5,
          Lr = 11;
        const c = (u, v) => [
          r.p[0] + r.tx * (sm + u) + r.ox * v,
          r.p[1] + r.tz * (sm + u) + r.oz * v,
        ];
        const P = [
          [c(-W / 2, -1), y0],
          [c(W / 2, -1), y0],
          [c(W / 2, Lr), y1],
          [c(-W / 2, Lr), y1],
        ];
        const v3 = ([[x, z], y]) => [x, y, z];
        quadUp(B.trim, v3(P[0]), v3(P[1]), v3(P[2]), v3(P[3]), ramp, 1 / 2);
        for (const u of [-W / 2 - 0.4, W / 2 + 0.4]) {
          const [x, z] = c(u, -0.6);
          B.trim.addGeometry(
            CYLG,
            m4(x, 0.45, z, 0, 0.32, 0.7, 0.32),
            new THREE.Color(0x3a3f44),
          );
        }
        const [sx, sz] = c(W / 2 + 2, -3);
        props.signPost.push({ x: sx, y: gY0(sx, sz), z: sz });
        props.bin.push({
          x: sx + r.tx * 1.5,
          y: gY0(sx, sz),
          z: sz + r.tz * 1.5,
          ry: 0,
          k: 1,
        });
      }
    }
    // open fill / lawns: royal-palm groves, sea-grape shrubs and flower beds away from roads, paths, parking and buildings
    const CELL = 9;
    for (let gx = Math.floor(x0 / CELL) * CELL; gx < x0 + S; gx += CELL)
      for (let gz = Math.floor(z0 / CELL) * CELL; gz < z0 + S; gz += CELL) {
        const h0 = hash(((gx * 7.31) | 0) * 7919 + ((gz * 3.17) | 0)),
          h1 = hash(((gx * 3.7) | 0) * 131 + ((gz * 9.1) | 0) + 17);
        const x = gx + 1.5 + h1 * 6,
          z = gz + 1.5 + hash(((gz * 5.3) | 0) + ((gx * 2.9) | 0) * 31) * 6;
        if (x < x0 || x >= x0 + S || z < z0 || z >= z0 + S || h0 < 0.45)
          continue;
        if (
          !ISLAND_D.test(distAt(x, z)) ||
          isWater(x, z) ||
          isWater(x + 4, z) ||
          isWater(x - 4, z) ||
          isWater(x, z + 4) ||
          isWater(x, z - 4)
        )
          continue;
        if (
          (roadDist && roadDist(x, z) < 6) ||
          (onSidewalk && onSidewalk(x, z)) ||
          insideBuilding(tile, x, z) ||
          walk(x, z).d < 2.2 ||
          elevLow(x, z)
        )
          continue;
        if (
          inAreaKinds(tile, x, z, /parking|paved|pool|wood|beach|sand/) ||
          (tile.piers || []).some((pp) => pipR(pp.rings[0], x, z))
        )
          continue;
        if (h0 > 0.8) {
          const n = 1 + ((h1 * 3) | 0);
          for (let k = 0; k < n; k++) {
            const a = h1 * 40 + k * 2.1,
              rr = k ? 2.2 + h0 * 1.5 : 0;
            props.palm.push({
              x: x + Math.cos(a) * rr,
              y: 0,
              z: z + Math.sin(a) * rr,
              ry: (h0 + k) * 9,
              s: 0.85 + hash(k * 7 + (x | 0)) * 0.45,
            });
          }
        } else if (h0 > 0.6) {
          for (let k = 0; k < 3; k++) {
            const a = h0 * 50 + k * 2.09,
              hk = hash(((x * 11) | 0) + k * 37);
            props.blob.push({
              x: x + Math.cos(a) * 1.3,
              y: 0,
              z: z + Math.sin(a) * 1.3,
              ry: hk * 6,
              s: 0.9 + hk * 0.6,
              color: new THREE.Color().setHSL(
                0.24 + hk * 0.07,
                0.42,
                0.42 + hk * 0.14,
              ),
            });
          }
        } else if (h0 > 0.52)
          props.flower.push({
            x,
            y: 0,
            z,
            ry: h1 * 6,
            s: 1.1 + h1 * 0.6,
            color: new THREE.Color().setHSL(
              [0.95, 0.08, 0.15, 0.83][(h1 * 4) | 0],
              0.6,
              0.62,
            ),
          });
        else if (inAreaKinds(tile, x, z, /park|grass/) && walk(x, z).d < 7) {
          props.bench.push({ x, y: 0, z, ry: h1 * 6.28 });
          if (h1 > 0.6) props.bin.push({ x: x + 1.4, y: 0, z, ry: 0, k: 0 });
        }
      }
  }
  // ground-floor shop frontage (synthetic lots): sidewalk cafe sets at food & drink, planters / bike racks / A-frame menus elsewhere
  function shopDress(tile, props) {
    {
      // mapped food & drink places outside the beach strip (beachDress seats the beach tiles): two-top tables on the sidewalk
      const S = tile.size || provider.tileSize,
        x0 = tile.x0 ?? tile.tx * S,
        z0 = tile.z0 ?? tile.tz * S;
      let beachy = false;
      for (const [u, v] of [
        [0.2, 0.2],
        [0.8, 0.2],
        [0.2, 0.8],
        [0.8, 0.8],
        [0.5, 0.5],
      ])
        if (/beach|nightlife/.test(zoneAt(x0 + S * u, z0 + S * v)))
          beachy = true;
      if (!beachy)
        for (const f of tile.storefronts || []) {
          if (
            !/restaurant|cafe|bar|pub|fast_food|ice_cream/.test(String(f.kind))
          )
            continue;
          const fx = f.fx ?? f.x,
            fz = f.fz ?? f.z,
            ox = Math.sin(f.facing || 0),
            oz = Math.cos(f.facing || 0),
            rx = -oz,
            rz = ox,
            kh = hash(((fx * 7) | 0) * 31 + ((fz * 3) | 0));
          for (const [u, d] of [
            [-2.2, 2.2],
            [2.2, 2.2],
          ]) {
            const x = fx + ox * d + rx * u,
              z = fz + oz * d + rz * u;
            if (
              onSidewalk &&
              !(
                onSidewalk(x, z) &&
                onSidewalk(
                  fx + ox * (d + 1.6) + rx * u,
                  fz + oz * (d + 1.6) + rz * u,
                )
              )
            )
              continue;
            props.cafe.push({
              x,
              y: gY0(x, z),
              z,
              ry: (f.facing || 0) + kh * 3,
            });
            if (kh < 0.65)
              props.umbrella.push({
                x,
                y: gY0(x, z),
                z,
                ry: 0,
                color: [
                  0xff5d8f, 0x2ec4b6, 0xffb703, 0xffffff, 0x7b61ff, 0xe63946,
                  0x06d6a0,
                ][(kh * 7) | 0],
              });
          }
        }
    }
    for (const b of buildingsOf(tile))
      for (const f of b.storefronts || []) {
        if (!f.synthetic) continue;
        const fx = f.fx,
          fz = f.fz,
          ox = Math.sin(f.facing),
          oz = Math.cos(f.facing),
          rx = -oz,
          rz = ox,
          kh = hash(f.id);
        const ok = (x, z) => (onSidewalk ? onSidewalk(x, z) : true);
        if (/restaurant|cafe|bar/.test(f.kind)) {
          for (const [u, d] of [
            [-1.9, 1.9],
            [1.9, 1.9],
          ]) {
            const x = fx + ox * d + rx * u,
              z = fz + oz * d + rz * u;
            if (
              !ok(x, z) ||
              !ok(fx + ox * (d + 1.6) + rx * u, fz + oz * (d + 1.6) + rz * u)
            )
              continue;
            props.cafe.push({ x, y: gY0(x, z), z, ry: f.facing + kh * 3 });
            if (kh < 0.6)
              props.umbrella.push({
                x,
                y: gY0(x, z),
                z,
                ry: 0,
                color: [
                  0xff5d8f, 0x2ec4b6, 0xffb703, 0xffffff, 0x7b61ff, 0xe63946,
                  0x06d6a0,
                ][(kh * 7) | 0],
              });
          }
        } else {
          const u = kh < 0.5 ? -2.2 : 2.2,
            x = fx + ox * 0.9 + rx * u,
            z = fz + oz * 0.9 + rz * u;
          if (!ok(x, z)) continue;
          if (kh < 0.35)
            props.flower.push({
              x,
              y: gY0(x, z),
              z,
              ry: kh * 9,
              s: 0.75,
              color: new THREE.Color().setHSL(0.9 + kh * 0.2, 0.55, 0.6),
            });
          else if (kh < 0.6) {
            const bx = fx + ox * 1.6 + rx * u,
              bz = fz + oz * 1.6 + rz * u;
            if (ok(bx, bz) && (!roadDist || roadDist(bx, bz) > 1.2))
              props.bike.push({
                x: bx,
                y: gY0(bx, bz),
                z: bz,
                ry: f.facing + Math.PI / 2,
              });
          } else props.bin.push({ x, y: gY0(x, z), z, ry: f.facing, k: 1 });
        }
      }
  }
  // mainland plazas (paved OSM areas outside the beach strip): palms in tree grates, benches facing the palms, bins
  function plazaDress(tile, props) {
    for (const a of tile.areas || []) {
      if (a.kind !== 'paved') continue;
      const r0 = a.rings[0];
      if (r0.length < 3 || Math.abs(polyArea(r0)) < 250) continue;
      if (/beach|nightlife|port|industrial/.test(zoneAt(r0[0][0], r0[0][1])))
        continue;
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (const [x, z] of r0) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        z0 = Math.min(z0, z);
        z1 = Math.max(z1, z);
      }
      const G = 10;
      for (let gx = Math.floor(x0 / G) * G + G / 2; gx < x1; gx += G)
        for (let gz = Math.floor(z0 / G) * G + G / 2; gz < z1; gz += G) {
          if (
            !pipR(r0, gx, gz) ||
            a.rings.slice(1).some((h) => pipR(h, gx, gz))
          )
            continue;
          if (
            !pipR(r0, gx + 2.5, gz) ||
            !pipR(r0, gx - 2.5, gz) ||
            !pipR(r0, gx, gz + 2.5) ||
            !pipR(r0, gx, gz - 2.5)
          )
            continue; // keep off the plaza edge
          if (
            insideBuilding(tile, gx, gz) ||
            (isWater && isWater(gx, gz)) ||
            (roadDist && roadDist(gx, gz) < 3)
          )
            continue;
          const h0 = hash(((gx * 3.3) | 0) * 7907 + ((gz * 1.7) | 0)),
            y = gY0(gx, gz);
          if (h0 < 0.55) {
            props.palm.push({
              x: gx,
              y,
              z: gz,
              ry: h0 * 40,
              s: 0.85 + h0 * 0.5,
            });
            props.grate.push({ x: gx, y: y + 0.004, z: gz });
          } else if (h0 < 0.72)
            props.bench.push({
              x: gx,
              y,
              z: gz,
              ry: (((h0 * 4) | 0) * Math.PI) / 2,
            });
          else if (h0 < 0.78) props.bin.push({ x: gx, y, z: gz, ry: 0, k: 0 });
          else if (h0 < 0.86)
            props.flower.push({
              x: gx,
              y,
              z: gz,
              ry: h0 * 9,
              s: 1.2,
              color: new THREE.Color().setHSL(0.92 + h0 * 0.1, 0.55, 0.6),
            });
        }
    }
  }
  function seedRealProps(props, tile, B = null) {
    portYard(tile, props);
    marinaBoats(tile, props);
    beachDress(tile, props, B);
    islandDress(tile, props, B);
    shopDress(tile, props);
    plazaDress(tile, props);
    const toRoad = (x, z) => (roadDirAt ? roadDirAt(x, z) : 0);
    if (tile.trees && tile.trees.length) {
      props.realTrees = tile.trees.length > 40;
      /* sparse mapped trees: keep generated street trees too */ for (const [
        x,
        z,
      ] of tile.trees) {
        const y = gY(x, z);
        props.palm.push({
          x,
          y,
          z,
          ry: hash(x * 13 + z) * 6,
          s: 0.8 + hash(x + z * 7) * 0.5,
          real: 1,
        });
        if (y < 0.05)
          for (let k = 0; k < 3; k++) {
            const hk = hash(((x * 17) | 0) + k * 131 + ((z * 5) | 0));
            if (hk < 0.35) continue;
            const a = hk * 6.28,
              rr2 = 1.6 + hk * 1.8;
            (hk > 0.9 ? props.flower : props.blob).push({
              x: x + Math.cos(a) * rr2,
              y: 0,
              z: z + Math.sin(a) * rr2,
              ry: hk * 6,
              s: 0.7 + hk * 0.5,
              color: new THREE.Color().setHSL(
                0.24 + hk * 0.08,
                0.4,
                0.6 + hk * 0.2,
              ),
            });
          }
      }
    }
    if (tile.lamps && tile.lamps.length > 4) {
      props.realLamps = true;
      for (const l of tile.lamps)
        props.lamp.push({
          x: l.x,
          y: gY(l.x, l.z),
          z: l.z,
          ry: toRoad(l.x, l.z),
        });
    }
    if (tile.busStops)
      for (const b of tile.busStops) {
        props.realBus = true;
        props.shelter.push({
          x: b.x,
          y: gY(b.x, b.z),
          z: b.z,
          ry: toRoad(b.x, b.z),
        });
      }
    if (tile.hydrants)
      for (const h of tile.hydrants)
        props.hydrant.push({
          x: h.x,
          y: gY(h.x, h.z),
          z: h.z,
          ry: hash(h.x) * 6,
        });
    if (tile.bins)
      for (const w of tile.bins)
        props.bin.push({
          x: w.x,
          y: gY(w.x, w.z),
          z: w.z,
          ry: hash(w.z) * 6,
          k: (hash(w.x + w.z) * 3) | 0,
        });
    if (tile.benches && tile.benches.length) {
      props.realBenches = true;
      for (const b of tile.benches)
        props.bench.push({
          x: b.pos.x,
          y: b.pos.y ?? gY(b.pos.x, b.pos.z),
          z: b.pos.z,
          ry: b.heading,
        });
    }
  }
  const lawnIndex = new Map();
  const pipR = (r, x, z) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const xi = r[i][0],
        zi = r[i][1],
        xj = r[j][0],
        zj = r[j][1];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)
        c = !c;
    }
    return c;
  };
  const inRings = (e, x, z) =>
    x >= e.bb[0] &&
    x <= e.bb[2] &&
    z >= e.bb[1] &&
    z <= e.bb[3] &&
    pipR(e.rings[0], x, z) &&
    !e.rings.slice(1).some((h) => pipR(h, x, z));
  // true/false where a near tile is built, null where nothing is loaded yet (caller retries later)
  function lawnAt(x, z) {
    for (const e of lawnIndex.values()) {
      if (x < e.minX || x >= e.maxX || z < e.minZ || z >= e.maxZ) continue;
      if (!e.lawns.some((l) => inRings(l, x, z))) return false;
      return (
        !e.walks.some((w) => inRings(w, x, z)) &&
        !(roadDist && roadDist(x, z) < 7)
      );
    }
    return null;
  }
  // per-area tester (grass cells): prefilters lawn / sidewalk rings by bbox once; null if the tile is not built
  function lawnTester(x0, z0, x1, z1) {
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    for (const e of lawnIndex.values()) {
      if (cx < e.minX || cx >= e.maxX || cz < e.minZ || cz >= e.maxZ) continue;
      const hit = (l) =>
        !(l.bb[2] < x0 || l.bb[0] > x1 || l.bb[3] < z0 || l.bb[1] > z1);
      const L = e.lawns.filter(hit),
        W = e.walks.filter(hit);
      if (!L.length) return () => false;
      return (x, z) =>
        L.some((l) => inRings(l, x, z)) &&
        !W.some((w) => inRings(w, x, z)) &&
        !(roadDist && roadDist(x, z) < 7);
    }
    return null;
  }
  function* buildNear(t) {
    const tile = yield* getTileG(t.tx, t.tz);
    const group = new THREE.Group();
    group.name = `tile-near-${t.tx},${t.tz}`;
    if (!tile) {
      root.add(group);
      return group;
    }
    const B = {
      junction: new Batch(),
      parking: new Batch(),
      promenade: new Batch(),
      panels: new Batch(),
      shopGlass: new Batch(),
      wood: new Batch(),
      pool: new Batch(),
      guard: new Batch(),
      asphalt: new Batch(),
      marks: new Batch(),
      sidewalk: new Batch(),
      trim: new Batch(),
      roof: new Batch(),
      neon: new Batch(),
      shop: new Batch(),
      office: new Batch(),
      deco: new Batch(),
      glass: new Batch(),
      band: new Batch(),
      warehouse: new Batch(),
      punched: new Batch(),
      ribbon: new Batch(),
      curtain: new Batch(),
      condo: new Batch(),
      grid: new Batch(),
      land: new Batch(),
      sand: new Batch(),
      grass: new Batch(),
    };
    const props = newProps();
    buildingsOf(tile);
    yield;
    seedRealProps(props, tile, B);
    yield;
    for (const a of tile.areas || []) areaFill(B, a);
    exitVisuals(B, tile);
    if (t.x0 !== undefined) {
      // visual lawn index (3D grass follows what is drawn: lawn rings minus raised sidewalks)
      const bb = (r) => {
        let a = Infinity,
          b = Infinity,
          c = -Infinity,
          d = -Infinity;
        for (const [x, z] of r) {
          a = Math.min(a, x);
          b = Math.min(b, z);
          c = Math.max(c, x);
          d = Math.max(d, z);
        }
        return [a, b, c, d];
      };
      const lawns = (tile.areas || [])
        .filter((a) => a.kind === 'grass' || a.kind === 'park')
        .map((a) => ({ rings: a.rings, bb: bb(a.rings[0]) }));
      const walks = sidewalksOf(tile).map((rings) => ({
        rings,
        bb: bb(rings[0]),
      }));
      const TS = (t.cx - t.x0) * 2;
      lawnIndex.set(group, {
        minX: t.x0,
        minZ: t.z0,
        maxX: t.x0 + TS,
        maxZ: t.z0 + TS,
        lawns,
        walks,
      });
    }
    yield;
    sidewalksOf(tile);
    yield;
    roadIndex(tile, true);
    yield;
    for (const rings of sidewalksOf(tile)) {
      yield* clipGen(rings, tile);
      const r0 = rings[0];
      let cx = 0,
        cz = 0;
      for (const [x, z] of r0) {
        cx += x;
        cz += z;
      }
      cx /= r0.length;
      cz /= r0.length;
      const zn = zoneAt(cx, cz);
      if (M.promenade && /beach|nightlife/.test(zn))
        sidewalkPoly(B.promenade, rings, null, B.sidewalk, 1 / 8, tile);
      else if (M.panels && /downtown|business|brickell|commercial/.test(zn))
        sidewalkPoly(B.panels, rings, null, B.sidewalk, 1 / 6, tile);
      else sidewalkPoly(B.sidewalk, rings, null, B.sidewalk, 1 / 2.5, tile);
      yield;
    }
    for (const p of tile.piers || []) pierDeck(B, p, null, props);
    yield;
    yield* buildRoads(B, tile, props, null);
    yield;
    let k = 0;
    for (const b of buildingsOf(tile)) {
      buildBuilding(B, b, { shops: true, props });
      if (++k % 25 === 0) yield;
    }
    yield;
    cleanProps(tile, props);
    yield;
    for (const [name, mat, cast] of [
      ['junction', M.junction || M.asphalt, false],
      ['parking', M.parking || M.asphalt, false],
      ['promenade', M.promenade || M.sidewalk, false],
      ['panels', M.panels || M.sidewalk, false],
      ['shopGlass', M.shopGlass, false],
      ['wood', M.wood, false],
      ['pool', M.poolWater, false],
      ['guard', M.guardrail, true],
      ['land', M.land, false],
      ['sand', M.sand, false],
      ['grass', M.grass, false],
      ['asphalt', M.asphalt, false],
      ['marks', M.markings, false],
      ['sidewalk', M.sidewalk, false],
      ['trim', M.trim, true],
      ['roof', M.roof, false],
      ['neon', M.neon, false],
      ['shop', M.shop, true],
      ['office', M.office, true],
      ['deco', M.deco, true],
      ['glass', M.glass, true],
      ['band', M.band, true],
      ['warehouse', M.warehouse, true],
      ...['punched', 'ribbon', 'curtain', 'condo', 'grid'].map((k) => [
        k,
        M[k] || M.office,
        true,
      ]),
    ]) {
      const m = meshOf(B[name], mat, { cast });
      if (m) {
        if (name === 'shopGlass') m.renderOrder = 10;
        group.add(m);
        yield;
      }
    }
    yield;
    modelOrProc(group, 'bench', benchG, props.bench);
    modelOrProc(group, 'hydrant', hydrantG, props.hydrant, { cast: false });
    modelOrProc(
      group,
      'trash',
      binG[0],
      props.bin.filter((b) => b.k !== 1),
      { cast: false },
    );
    inst(
      group,
      binG[1],
      vcMat,
      props.bin.filter((b) => b.k === 1),
      { cast: false },
    );
    inst(group, shelterG, vcMat, props.shelter);
    inst(group, litterG, litterMat, props.litter, {
      cast: false,
      colors: true,
    });
    // street-name blades: per-tile name atlas (2 columns x up to 16 rows)
    if (props.signs.length) {
      const names = [...new Set(props.signs.map((s2) => s2.name))].slice(0, 32),
        rows = Math.ceil(names.length / 2);
      const cv = document.createElement('canvas');
      cv.width = 1024;
      cv.height = 64 * rows;
      const cx = cv.getContext('2d');
      names.forEach((nm, i) => {
        const X = (i % 2) * 512,
          Y = Math.floor(i / 2) * 64;
        cx.fillStyle = '#0f6b3a';
        cx.fillRect(X, Y, 512, 64);
        cx.strokeStyle = '#fff';
        cx.lineWidth = 4;
        cx.strokeRect(X + 5, Y + 5, 502, 54);
        cx.fillStyle = '#fff';
        cx.font = 'bold 38px Arial, sans-serif';
        cx.textAlign = 'center';
        cx.textBaseline = 'middle';
        cx.fillText(nm, X + 256, Y + 34, 480);
      });
      const tx = new THREE.CanvasTexture(cv);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = 4;
      const sm = new THREE.MeshStandardMaterial({
        map: tx,
        roughness: 0.5,
        side: THREE.DoubleSide,
      });
      sm.userData.ownedTexture = tx;
      const sb = new Batch(),
        pg = new THREE.PlaneGeometry(2.0, 0.25);
      for (const s2 of props.signs) {
        const i = names.indexOf(s2.name);
        if (i < 0) continue;
        sb.addGeometry(
          pg,
          mat4(
            s2.x + s2.dx * 1.0,
            s2.y,
            s2.z + s2.dz * 1.0,
            Math.atan2(-s2.dz, s2.dx),
          ),
          0xffffff,
          [0.5, 1 / rows],
          [(i % 2) * 0.5, 1 - (Math.floor(i / 2) + 1) / rows],
        );
      }
      const m = meshOf(sb, sm, { cast: false });
      if (m) {
        m.userData.ownedMaterial = sm;
        group.add(m);
      }
      inst(group, signPostG, vcMat, props.signPost);
    }
    if (props.graffiti.length) {
      const gb = new Batch();
      for (const g of props.graffiti)
        gb.addGeometry(
          new THREE.PlaneGeometry(g.s, g.s / 2),
          mat4(g.x, g.y, g.z, g.ry),
          0xffffff,
          [0.25, 0.5],
          [(g.k % 4) * 0.25, (1 - Math.floor(g.k / 4)) * 0.5],
        );
      const m = meshOf(gb, M.graffiti, { cast: false });
      if (m) group.add(m);
    }
    inst(group, BOXG, containerMat, props.container, {
      cast: true,
      colors: true,
    });
    for (let v = 0; v < 4; v++) {
      const it = props.boat.filter((b) => b.v === v);
      if (!it.length) continue;
      inst(group, boatGs[v], boatMat, it, { colors: true, cast: true });
      const h = group.userData.handles[group.userData.handles.length - 1];
      it.forEach((b, k) => moorVisual(b, h, k));
    }
    palmDress(props);
    if (models.bush) {
      for (const pp of models.bush)
        inst(group, pp.geometry, pp.material, props.blob, {
          colors: true,
          cast: true,
        });
      for (const pp of models.flowerBush || models.bush)
        inst(group, pp.geometry, pp.material, props.flower, {
          colors: true,
          cast: true,
        });
      if (M.leaf)
        inst(group, oatsG, M.oats || M.leaf, props.oats, { colors: false });
    } else if (M.leaf) {
      inst(group, leafG, M.leaf, props.blob, {
        colors: true,
        cast: true,
        depth: M.leafDepth,
      });
      inst(group, flowerG, M.leaf, props.flower, {
        colors: true,
        cast: true,
        depth: M.leafDepth,
      });
      inst(group, oatsG, M.oats || M.leaf, props.oats, { colors: false });
    } else
      inst(group, blobG, blobMat, props.blob.concat(props.flower), {
        colors: true,
      });
    inst(group, duneG, M.dune || M.sand, props.dune, { cast: false });
    inst(group, bikeG, vcMat, props.bike);
    inst(group, kioskG, hutMat, props.kiosk, { colors: true, cast: true });
    inst(group, hutG, hutMat, props.hut, { colors: true, cast: true });
    inst(group, cafeG, vcMat, props.cafe);
    inst(group, umbG, umbMat, props.umbrella, { colors: true });
    inst(group, grateG, vcMat, props.grate);
    if (M.bulb) inst(group, bulbG, M.bulb, props.bulb);
    if (elevated) {
      const er = yield* elevTileG(t, { colliders: false });
      if (er && er.group) {
        group.add(er.group);
        for (const l of er.lamps || []) props.lamp.push({ ...l, elev: true });
      }
    } // deck lamps (ELEVATED) before the lamp instances are built
    inst(group, lampPoleG, M.metal, props.lamp, { cast: true });
    inst(group, lampHeadG, M.lampHead, props.lamp, { cast: false });
    {
      const im = inst(group, poolG, M.pool, props.pool, { cast: false });
      if (im) im.renderOrder = 2;
    }
    inst(group, acG, acMat, props.ac);
    inst(group, beaconG, M.beacon, props.beacon, { cast: false });
    inst(group, mastG, M.metal, props.mast);
    inst(group, upoleG, upoleMat, props.upole, { cast: true });
    inst(group, sigHeadG, sigMat, props.sig);
    inst(
      group,
      BOXG,
      pierMat,
      props.pier.map((p) => ({ ...p, sz: 2.2 })),
    );
    // palms: split over the shared variants
    const per = palmVariants.map(() => []);
    props.palm.forEach((p, i) => per[i % per.length].push(p));
    per.forEach((items, v) => {
      if (!items.length) return;
      const pg = palmVariants[v];
      inst(group, pg.trunk, M.trunk, items, {
        cast: true,
        depth: M.trunkDepth,
      });
      inst(group, pg.fronds, M.frond, items, {
        cast: true,
        depth: M.frondDepth,
      });
    });
    t.props = props;
    group.userData.tile = t;
    if (onProps) onProps(t, props, true);
    // real lamp light: the GRAPHICS clustered-lamp system discovers per-tile lamp lists (removed when the tile group leaves the scene)
    group.userData.psLamps = props.lamp.map((l) => {
      const sc = l.s || 1,
        ry = l.ry || 0;
      return {
        x: l.x + Math.sin(ry) * 2.25 * sc,
        y: (l.y || 0) + 7.0 * sc,
        z: l.z + Math.cos(ry) * 2.25 * sc,
        gy: l.y || 0,
      };
    });
    root.add(group);
    return group;
  }

  // ---------------- MID / FAR: one merged mesh per 800 m chunk ----------------
  // Every vertex carries its owner tile (aTile) so the shader can cut out tiles that currently have a near build.
  const MID_COL = {
    land: 0x8c8a84,
    grass: 0x6f8f4a,
    park: 0x6f8f4a,
    beach: 0xe8dcb8,
    sand: 0xe8dcb8,
    paved: 0xb8b4ac,
    parking: 0x4a4a4c,
    dirt: 0x9a8468,
    pool: 0x3aa8c0,
    wood: 0x8b6a4a,
  };
  // finalise a chunk mesh one attribute per step (typed-array conversion of ~1M floats is the expensive part)
  function* chunkMesh(parts, name) {
    const group = new THREE.Group();
    group.name = name;
    for (const [b, ranges, mat] of parts) {
      if (b.empty) continue;
      const g = new THREE.BufferGeometry();
      // copy the big JS arrays into typed arrays in slices (one-shot Float32BufferAttribute(array) took ~10 ms per attribute in the browser)
      for (const [name, src, k] of [
        ['position', b.p, 3],
        ['normal', b.n, 3],
        ['uv', b.uv, 2],
        ['color', b.c, 3],
      ]) {
        const out = new Float32Array(src.length);
        for (let i0 = 0; i0 < src.length; i0 += 60000) {
          const i1 = Math.min(src.length, i0 + 60000);
          for (let i = i0; i < i1; i++) out[i] = src[i];
          yield;
        }
        g.setAttribute(name, new THREE.BufferAttribute(out, k));
      }
      const n = g.attributes.position.count,
        at = new Float32Array(n * 2);
      for (const [v0, v1, tx, tz] of ranges)
        for (let v = v0; v < v1; v++) {
          at[v * 2] = tx;
          at[v * 2 + 1] = tz;
        }
      g.setAttribute('aTile', new THREE.BufferAttribute(at, 2));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      yield;
      const m = new THREE.Mesh(g, mat);
      m.castShadow = false;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      group.add(m);
    }
    root.add(group);
    return group;
  }
  const FARGLASS = () => M.farGlass || M.far;
  // ELEVATED's LOD decks (vertex-coloured, clipped to the tile) appended straight into a mid/far chunk batch
  function elevLodInto(b, tx, tz) {
    const T = provider.tileSize || 200,
      g = safeCall(
        () =>
          elevated.buildTileLod(tx, tz, {
            minX: tx * T,
            minZ: tz * T,
            maxX: (tx + 1) * T,
            maxZ: (tz + 1) * T,
          }),
        null,
      );
    if (!g) return 0;
    const P = g.attributes.position.array,
      N = g.attributes.normal.array,
      C = g.attributes.color.array,
      I = g.index ? g.index.array : null,
      n = I ? I.length : P.length / 3;
    for (let k = 0; k < n; k++) {
      const i = I ? I[k] : k;
      b.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      b.n.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
      b.uv.push(0, 0);
      b.c.push(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]);
    }
    g.dispose();
    return n;
  }
  function* buildMid(ca, cb, CS) {
    const b = new Batch(),
      ranges = [],
      gb = new Batch(),
      granges = [],
      T = provider.tileSize,
      n = CS / T;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const tx = ca * n + i,
          tz = cb * n + j,
          tile = yield* getTileG(tx, tz);
        if (!tile) continue;
        const v0 = b.p.length / 3,
          g0 = gb.p.length / 3;
        yield* portYardGen(tile);
        {
          const pp = newProps();
          portYard(tile, pp);
          let ns = 0;
          for (const st of pp.stack) {
            fastBox(
              b,
              st.x,
              st.n * 1.3,
              st.z,
              6.1,
              st.n * 1.3,
              1.22,
              BOX_COLS[
                (hash(((st.x * 13) | 0) + ((st.z * 5) | 0)) * BOX_COLS.length) |
                  0
              ],
            );
            if (++ns % 300 === 0) yield;
          }
        }
        for (const a of tile.areas || [])
          if (a.kind !== 'land')
            fillPoly(
              b,
              a.rings,
              AREA_Y[a.kind] ?? 0.01,
              MID_COL[a.kind] ?? 0x8c8a84,
              0,
            );
        yield;
        for (const rings of sidewalksOf(tile))
          fillPoly(b, rings, CURB, 0xc8c4bc, 0);
        yield;
        for (const pq of tile.piers || [])
          fillPoly(b, pq.rings, pq.y ?? 1.2, 0x8b6a4a, 0);
        const lodE = !!(elevated && elevated.buildTileLod);
        for (const r of tile.roads) {
          if (r.pts.length < 2 || (lodE && owned(r))) continue;
          const pr = roadProfile(r, tile);
          ribbon(
            b,
            polyFrame(pr.pts),
            pr.ys,
            -r.width / 2,
            r.width / 2,
            0.05,
            0x3a3a3c,
            0,
          );
          if (pr.ys)
            for (const side of [-1, 1])
              sideWall(
                b,
                polyFrame(pr.pts),
                pr.ys,
                (side * r.width) / 2,
                1.8,
                -0.9,
                0xb8b4ac,
                side,
              );
        }
        if (lodE) {
          elevLodInto(b, tx, tz);
          yield;
        }
        let k = 0;
        for (const bd of buildingsOf(tile, false)) {
          const outer = orient(bd.rings[0]);
          if (outer.length < 3) continue;
          const zone = zoneAt(bd.cx, bd.cz),
            style = styleFor(bd, zone, bd.id | 0),
            rr = hash(bd.id | 0);
          if (isTower(bd, style)) {
            // same silhouette as the near build: podium, inset body, setback, crown
            const ts = towerShape(bd, outer, bd.id | 0, bd.h),
              pc = new THREE.Color(
                OFFICE_TINTS[(hash((bd.id | 0) + 54) * 11) | 0],
              ).multiplyScalar(0.9);
            wallStrip(b, outer, 0, ts.podH, 24, 28, pc, 0, 0);
            fillPoly(b, bd.rings, ts.podH, new THREE.Color(0x9a968e), 0);
            const tgt = style === 'glass' ? gb : b,
              tc =
                style === 'glass'
                  ? new THREE.Color(GLASS_TINTS[(rr * 8) | 0])
                  : pc,
              tw2 = style === 'glass' ? 32 : 24,
              th2 = style === 'glass' ? 64 : 28;
            wallStrip(
              tgt,
              ts.body,
              ts.podH,
              ts.hA,
              tw2,
              th2,
              tc,
              ((rr * 16) | 0) / 16,
              0,
            );
            if (ts.tall) {
              fillPoly(b, [ts.body], ts.hA, new THREE.Color(0x8a8f94), 0);
              wallStrip(
                tgt,
                ts.top,
                ts.hA,
                bd.h,
                tw2,
                th2,
                tc,
                ((rr * 16) | 0) / 16,
                0,
              );
            }
            fillPoly(b, [ts.top], bd.h, new THREE.Color(0x80868c), 0);
            if (ts.kind < 0.3)
              wallStrip(
                b,
                scalePoly(ts.top, bd.cx, bd.cz, -2.5),
                bd.h,
                bd.h + 4.5,
                10,
                10,
                new THREE.Color(0x5d6266),
              );
            else if (ts.kind < 0.55)
              wallStrip(tgt, ts.top, bd.h, bd.h + 6, tw2, th2, tc, 0, 0);
            else if (ts.kind < 0.75)
              fastBox(b, bd.cx, bd.h + 15, bd.cz, 0.8, 15, 0.8, 0xdfe6ec);
          } else if (style === 'glass') {
            // glass keeps its material character at distance (reflective curtain wall)
            wallStrip(
              gb,
              outer,
              bd.minH || 0,
              bd.h,
              32,
              64,
              new THREE.Color(GLASS_TINTS[(rr * 8) | 0]),
              ((rr * 16) | 0) / 16,
              0,
            );
            fillPoly(b, bd.rings, bd.h, new THREE.Color(0x80868c), 0);
          } else {
            const c = new THREE.Color(
              style === 'deco'
                ? PASTELS[(rr * 12) | 0]
                : style === 'house'
                  ? MED[(rr * 5) | 0]
                  : OFFICE_TINTS[(rr * 11) | 0],
            ).multiplyScalar(0.9);
            wallStrip(
              b,
              outer,
              bd.minH || 0,
              bd.h,
              24,
              28,
              c,
              ((rr * 8) | 0) / 8,
              0,
            );
            fillPoly(b, bd.rings, bd.h, new THREE.Color(0x9a968e), 0);
          }
          if (++k % 25 === 0) yield;
        }
        ranges.push([v0, b.p.length / 3, tx, tz]);
        granges.push([g0, gb.p.length / 3, tx, tz]);
        yield;
      }
    yield;
    return yield* chunkMesh(
      [
        [b, ranges, M.far],
        [gb, granges, FARGLASS()],
      ],
      `chunk-mid-${ca},${cb}`,
    );
  }
  // one global low-detail land base (y = -0.05, under every LOD) so distant islands never float on the ocean
  function* buildLandBase() {
    if (!provider.landPolys) return null;
    const b = new Batch();
    let k = 0;
    for (const rings of provider.landPolys) {
      fillPoly(b, rings, -0.05, 0x7e7c76, 0);
      if (++k % 20 === 0) yield;
    }
    const group = new THREE.Group();
    group.name = 'miami-land-base';
    const m = meshOf(b, M.far, { cast: false });
    if (m) {
      m.geometry.setAttribute(
        'aTile',
        new THREE.BufferAttribute(
          new Float32Array(m.geometry.attributes.position.count * 2).fill(-1e6),
          2,
        ),
      );
      group.add(m);
    }
    root.add(group);
    return group;
  }
  function* buildFar(ca, cb, CS) {
    const b = new Batch(),
      ranges = [],
      gb = new Batch(),
      granges = [],
      T = provider.tileSize,
      n = CS / T;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const tx = ca * n + i,
          tz = cb * n + j,
          tile = provider.farTile
            ? provider.farTile(tx, tz)
            : yield* getTileG(tx, tz);
        if (!tile) continue;
        if (provider.farTile) tile._far = true;
        const v0 = b.p.length / 3,
          g0 = gb.p.length / 3;
        if (elevated && elevated.buildTileLod) {
          elevLodInto(b, tx, tz);
          yield;
        } else
          for (const r of tile.roads)
            if (r.y && r.pts.length > 1) {
              const pr = roadProfile(r, tile);
              if (pr.ys)
                ribbon(
                  b,
                  polyFrame(pr.pts),
                  pr.ys,
                  -r.width / 2,
                  r.width / 2,
                  0.05,
                  0x707070,
                  0,
                );
            }
        for (const bd of buildingsOf(tile, false)) {
          if (bd.h < 12 && bd.area < 1500) continue;
          const outer = orient(bd.rings[0]);
          if (outer.length < 3) continue;
          const rr = hash(bd.id | 0);
          if (bd.h > 45)
            wallStrip(
              gb,
              outer,
              bd.minH || 0,
              bd.h,
              32,
              64,
              new THREE.Color(GLASS_TINTS[(rr * 8) | 0]),
              ((rr * 16) | 0) / 16,
              0,
            );
          else
            wallStrip(
              b,
              outer,
              bd.minH || 0,
              bd.h,
              24,
              28,
              new THREE.Color(OFFICE_TINTS[(rr * 11) | 0]).multiplyScalar(0.85),
              ((rr * 8) | 0) / 8,
              0,
            );
          fillPoly(b, [outer], bd.h, new THREE.Color(0x8a867e), 0);
        }
        ranges.push([v0, b.p.length / 3, tx, tz]);
        granges.push([g0, gb.p.length / 3, tx, tz]);
        yield;
      }
    yield;
    return yield* chunkMesh(
      [
        [b, ranges, M.far],
        [gb, granges, FARGLASS()],
      ],
      `chunk-far-${ca},${cb}`,
    );
  }

  // ---------------- COLLIDERS: trimesh per tile (roads/sidewalks/curbs/intersections + building shells) ----------------
  const colStats = { n: 0, max: 0 },
    colTags = new Map();
  // debugging aid for other agents: which CITY generator owns the static geometry at a point (props of collider-built tiles + buildings)
  const colTileReg = new Map();
  function colliderSourceAt(x, z, r = 2) {
    const out = [],
      T = provider.tileSize || 200,
      t = colTileReg.get(Math.floor(x / T) + ',' + Math.floor(z / T));
    if (!t) return out;
    for (const [kind, list] of Object.entries(t.props || {})) {
      if (!Array.isArray(list)) continue;
      for (const p of list)
        if (p && Number.isFinite(p.x) && Math.hypot(p.x - x, p.z - z) < r)
          out.push({
            kind,
            x: +p.x.toFixed(2),
            y: +(p.y || 0).toFixed(2),
            z: +p.z.toFixed(2),
          });
    }
    const tile = provider.getTile
      ? provider.getTile(Math.floor(x / T), Math.floor(z / T))
      : null;
    if (tile && !tile.then)
      for (const b of buildingsOf(tile))
        if (b.rings && pipR(b.rings[0], x, z))
          out.push({
            kind: 'building',
            id: b.id,
            h: b.h,
            minH: b.minH || 0,
            passage: !!b._passage,
          });
    return out;
  }
  function* buildColliders(t) {
    const handles = [];
    t._colPartial = handles;
    colTileReg.set(
      Math.floor(
        (t.cx ?? (t.tx + 0.5) * provider.tileSize) / provider.tileSize,
      ) +
        ',' +
        Math.floor(
          (t.cz ?? (t.tz + 0.5) * provider.tileSize) / provider.tileSize,
        ),
      t,
    ); // lets the streamer release partially built colliders if the job is cancelled
    const tile = yield* getTileG(t.tx, t.tz);
    if (!tile) {
      t._colPartial = null;
      return handles;
    }
    // trimesh from a triangle soup; drops degenerate / non-finite triangles (they can make parry panic in ray/shape casts)
    const ground = [],
      solid = [];
    // audit mode (ctx.auditTags): every collider source gets its own trimesh, tagged in colTags (handle -> source)
    const audit = !!ctx.auditTags,
      soups = new Map(),
      soupOf = (tag) => {
        if (!soups.has(tag)) soups.set(tag, []);
        return soups.get(tag);
      };
    const add = (batch, out = ground) => {
      if (batch.empty) return;
      const P = batch.p;
      for (let i = 0; i + 8 < P.length; i += 9) {
        const ax = P[i],
          ay = P[i + 1],
          az = P[i + 2],
          bx = P[i + 3] - ax,
          by = P[i + 4] - ay,
          bz = P[i + 5] - az,
          cx = P[i + 6] - ax,
          cy = P[i + 7] - ay,
          cz = P[i + 8] - az;
        const nx = by * cz - bz * cy,
          ny = bz * cx - bx * cz,
          nz = bx * cy - by * cx,
          a2 = nx * nx + ny * ny + nz * nz;
        if (!(a2 > 1e-8) || !Number.isFinite(a2 + ax + ay + az)) continue;
        for (let k = 0; k < 9; k++) out.push(P[i + k]);
      }
    };
    // one trimesh per soup, split only above MAX_TRI so each createCollider (BVH build) stays ~1-3 ms
    const MAX_TRI = 6000;
    function* commit(out) {
      for (let t0 = 0; t0 < out.length; t0 += MAX_TRI * 9) {
        const v = new Float32Array(
          out.slice(t0, Math.min(out.length, t0 + MAX_TRI * 9)),
        );
        if (v.length < 9) continue;
        const idx = new Uint32Array(v.length / 3);
        for (let i = 0; i < idx.length; i++) idx[i] = i;
        yield;
        const tc = performance.now();
        handles.push(world.createCollider(RAPIER.ColliderDesc.trimesh(v, idx)));
        if (audit)
          colTags.set(handles[handles.length - 1].handle, out._tag || '?');
        colStats.n++;
        colStats.max = Math.max(colStats.max, performance.now() - tc);
        yield;
      }
      out.length = 0;
    }
    let g = new Batch(),
      curTag = 'road';
    const tagB = new Map();
    const flush = () => {
      if (audit) {
        for (const [tg, bt] of tagB) add(bt, soupOf(tg));
        tagB.clear();
      }
      add(g);
      g = new Batch();
    };
    const collObj = {
      get tag() {
        return curTag;
      },
      set tag(v) {
        curTag = v;
      },
      vert: (...a) => {
        if (audit) {
          if (!tagB.has(curTag)) tagB.set(curTag, new Batch());
          tagB.get(curTag).vert(...a);
        } else g.vert(...a);
      },
      get empty() {
        return g.empty;
      },
    };
    // the dummy render batches are discarded; only the collision batch `g` is kept (flushed into a trimesh every few roads)
    const dummyB = {
      guard: new Batch(),
      asphalt: new Batch(),
      marks: new Batch(),
      sidewalk: new Batch(),
      trim: new Batch(),
    };
    const it = buildRoads(dummyB, tile, null, collObj, flush);
    for (let r = it.next(); !r.done; r = it.next()) {
      dummyB.guard = new Batch();
      dummyB.asphalt = new Batch();
      dummyB.marks = new Batch();
      dummyB.sidewalk = new Batch();
      dummyB.trim = new Batch();
      yield;
    }
    flush();
    yield;
    for (const a of tile.areas || [])
      if (a.kind !== 'pool') fillPoly(g, a.rings, 0, 0xffffff, 1);
    // ground cover: every 2 m cell of this tile that is land (not water) gets a floor at y = 0, so no land is ever without a collider
    // (OSM land polygons miss slivers along the coast, tile borders and whole map-edge tiles; the visual land base covers them)
    if (isWater) {
      const T = tile.size || provider.tileSize || 200,
        x0 = tile.x0 ?? t.x0,
        z0 = tile.z0 ?? t.z0,
        C = 2,
        N = Math.round(T / C);
      for (let j = 0; j < N; j++) {
        let run = -1;
        for (let i = 0; i <= N; i++) {
          const land =
            i < N && !isWater(x0 + (i + 0.5) * C, z0 + (j + 0.5) * C);
          if (land && run < 0) run = i;
          if (!land && run >= 0) {
            const xa = x0 + run * C,
              xb = x0 + i * C,
              za = z0 + j * C,
              zb = za + C;
            quadUp(
              g,
              [xa, 0, za],
              [xb, 0, za],
              [xb, 0, zb],
              [xa, 0, zb],
              WHITE,
              1,
            );
            run = -1;
          }
        }
        if ((j & 3) === 3) yield;
      }
    }
    if (audit) (add(g, soupOf('area')), (g = new Batch()));
    flush();
    yield;
    sidewalksOf(tile);
    yield;
    roadIndex(tile, true);
    yield;
    for (const rings of sidewalksOf(tile)) {
      yield* clipGen(rings, tile);
      sidewalkPoly(null, rings, g, null, 1, tile);
      yield;
    }
    if (audit) (add(g, soupOf('sidewalkPoly')), (g = new Batch()));
    for (const p of tile.piers || []) pierDeck(null, p, g, null);
    if (audit) (add(g, soupOf('pierDeck')), (g = new Batch()));
    flush();
    yield;
    let bb = new Batch(),
      k = 0;
    for (const b of buildingsOf(tile)) {
      if (b.part) continue;
      buildBuilding(NULLB, b, { coll: bb, shops: false });
      if (++k % 40 === 0) {
        add(bb, audit ? soupOf('building') : solid);
        bb = new Batch();
        yield;
      }
    }
    add(bb, audit ? soupOf('building') : solid);
    yield;
    yield* commit(ground);
    // primitive colliders for street furniture and trees
    const P = yield* ensureProps(t, tile);
    let cur = solid;
    const sol = (k) => (cur = audit ? soupOf('prop:' + k) : solid);
    const tri = (a, b, c) =>
      cur.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    const prism = (ring, y0, y1) => {
      const n = ring.length,
        tp = ring.map(([x, z]) => [x, y1, z]),
        bt = ring.map(([x, z]) => [x, y0, z]);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        tri(bt[i], bt[j], tp[j]);
        tri(bt[i], tp[j], tp[i]);
      }
      for (let i = 1; i < n - 1; i++) {
        tri(tp[0], tp[i + 1], tp[i]);
        tri(bt[0], bt[i], bt[i + 1]);
      }
    };
    const cyl = (x, y, z, hh, r) => {
      const ring = [];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ring.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
      }
      prism(ring, y, y + hh * 2);
    };
    const box = (x, y, z, hx, hy, hz, ry) => {
      const s = Math.sin(ry),
        co = Math.cos(ry),
        P4 = [
          [-hx, -hz],
          [hx, -hz],
          [hx, hz],
          [-hx, hz],
        ].map(([a, b]) => [x + a * co + b * s, z - a * s + b * co]);
      prism(P4, y, y + hy * 2);
    };
    // large / few objects keep real cuboids (solid volumes, cheap)
    const cuboid = (x, y, z, hx, hy, hz, ry) =>
      handles.push(
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(hx, hy, hz)
            .setTranslation(x, y + hy, z)
            .setRotation({
              x: 0,
              y: Math.sin(ry / 2),
              z: 0,
              w: Math.cos(ry / 2),
            }),
        ),
      );
    let c = 0;
    sol('lamp');
    for (const p of P.lamp) {
      cyl(p.x, p.y, p.z, 3.6, 0.14);
      if (++c % 60 === 0) yield;
    }
    sol('palm');
    for (const p of P.palm) {
      cyl(p.x, p.y, p.z, 2, 0.28);
      if (++c % 60 === 0) yield;
    }
    sol('hydrant');
    for (const p of P.hydrant) cyl(p.x, p.y, p.z, 0.4, 0.17);
    sol('bin');
    for (const p of P.bin) cyl(p.x, p.y, p.z, 0.5, 0.34);
    sol('upole');
    for (const p of P.upole) cyl(p.x, p.y, p.z, 5, 0.15);
    sol('mast');
    for (const p of P.mast) cyl(p.x, p.y, p.z, 3.2, 0.16);
    sol('signPost');
    for (const p of P.signPost) cyl(p.x, p.y, p.z, 1.6, 0.08);
    {
      // container stacks: one cuboid per block column (stacks 0.36 m apart = solid wall), never across an aisle
      const cols = new Map();
      for (const p of P.stack) {
        let c = cols.get(p.col);
        if (!c) cols.set(p.col, (c = { x: p.x, z0: p.z, z1: p.z, n: 0 }));
        c.z0 = Math.min(c.z0, p.z);
        c.z1 = Math.max(c.z1, p.z);
        c.n = Math.max(c.n, p.n);
      }
      for (const c of cols.values())
        cuboid(
          c.x,
          0,
          (c.z0 + c.z1) / 2,
          6.1,
          c.n * 1.3,
          (c.z1 - c.z0) / 2 + 1.22,
          0,
        );
    }
    sol('exit');
    exitColliders(tile, tri, box);
    if (elevated) {
      const er = yield* elevTileG(t, { visual: false });
      if (er) {
        let nc = 0;
        const tc0 = performance.now();
        for (const c of er.colliderDescs || []) {
          if ((++nc & 7) === 0 && performance.now() - tc0 > 2) {
            yield;
          }
          try {
            const h = world.createCollider(c.desc || c);
            handles.push(h);
            if (audit) colTags.set(h.handle, 'elev:' + (c.kind || '?'));
          } catch (e) {
            /* bad desc */
          }
        }
      }
    }
    for (const p of P.boat) {
      cuboid(
        p.x,
        -1.2,
        p.z,
        [1.3, 1.6, 1.45, 2.1][p.v ?? 0] * p.s,
        1.1 * p.s,
        (BOAT_LEN[p.v ?? 0] / 2) * p.s,
        p.ry,
      );
      moorCollider(p, handles[handles.length - 1]);
    }
    sol('hut');
    for (const p of P.hut) {
      box(p.x, p.y, p.z, 1.25, 1.2, 1.25, p.ry);
      box(p.x, p.y + 2.4, p.z, 1.5, 1.2, 1.5, p.ry);
    }
    sol('cafe');
    for (const p of P.cafe) box(p.x, p.y, p.z, 1.2, 0.45, 0.3, p.ry);
    sol('blob');
    for (let i = 0; i < P.blob.length; i += 2) {
      const p = P.blob[i];
      cyl(p.x, 0, p.z, 0.55, 0.85);
    }
    sol('flower');
    for (let i = 0; i < P.flower.length; i += 2) {
      const p = P.flower[i];
      cyl(p.x, 0, p.z, 0.55, 0.85);
    }
    sol('kiosk');
    for (const p of P.kiosk) box(p.x, p.y, p.z, 1.3, 1.3, 0.8, p.ry);
    sol('bike');
    for (const p of P.bike) box(p.x, p.y, p.z, 1.6, 0.45, 0.35, p.ry);
    sol('bench');
    for (const p of P.bench) box(p.x, p.y, p.z, 0.9, 0.45, 0.32, p.ry);
    sol('shelter');
    for (const p of P.shelter) {
      const s = Math.sin(p.ry),
        co = Math.cos(p.ry),
        L = (lx, lz) => [p.x + lx * co + lz * s, p.z - lx * s + lz * co];
      const [bx, bz] = L(0, -0.75);
      box(bx, p.y, bz, 2.0, 1.2, 0.05, p.ry);
      for (const sx of [-2, 2]) {
        const [qx, qz] = L(sx, 0);
        box(qx, p.y, qz, 0.05, 1.25, 0.85, p.ry);
      }
    }
    yield;
    yield* commit(solid);
    if (audit)
      for (const [tg, arr] of soups) {
        arr._tag = tg;
        yield* commit(arr);
      }
    t._colPartial = null;
    return handles;
  }
  // ---- water exits: stair flights down seawalls / pier ends every ~200 m, sloped sand skirts on beaches ----
  const exitCache = new WeakMap();
  function exitsOf(tile) {
    const c0 = exitCache.get(tile);
    if (c0) return c0;
    const t0 = performance.now(),
      r = exitsOf0(tile);
    colStats.exitMax = Math.max(colStats.exitMax || 0, performance.now() - t0);
    return r;
  }
  function exitsOf0(tile) {
    let ex = exitCache.get(tile);
    if (ex) return ex;
    ex = { steps: [], skirts: [] };
    if (!isWater) {
      exitCache.set(tile, ex);
      return ex;
    }
    const T = tile.size || provider.tileSize || 200,
      x0 = tile.x0 ?? tile.tx * T,
      z0 = tile.z0 ?? tile.tz * T,
      inT = (x, z) => x >= x0 && x < x0 + T && z >= z0 && z < z0 + T;
    const walk = (ring, cb) => {
      const o = orient(ring);
      for (let i = 0; i < o.length; i++) {
        const p = o[i],
          q = o[(i + 1) % o.length],
          L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 2) continue;
        if (
          Math.max(p[0], q[0]) < x0 - 5 ||
          Math.min(p[0], q[0]) > x0 + T + 5 ||
          Math.max(p[1], q[1]) < z0 - 5 ||
          Math.min(p[1], q[1]) > z0 + T + 5
        )
          continue;
        const tx = (q[0] - p[0]) / L,
          tz = (q[1] - p[1]) / L;
        let nx = -tz,
          nz = tx;
        const mx = (p[0] + q[0]) / 2,
          mz = (p[1] + q[1]) / 2;
        if (
          isWater(mx - nx * 3, mz - nz * 3) &&
          !isWater(mx + nx * 3, mz + nz * 3)
        ) {
          nx = -nx;
          nz = -nz;
        }
        if (
          !isWater(mx + nx * 3, mz + nz * 3) ||
          isWater(mx - nx * 2, mz - nz * 2)
        )
          continue;
        cb(p, q, L, tx, tz, nx, nz);
      }
    };
    // seawalls (land edges on water): a stair flight every ~200 m of waterfront (deterministic phase from world position, so seams agree)
    for (const a of tile.areas || []) {
      if (a.kind !== 'land') continue;
      walk(a.rings[0], (p, q, L, tx, tz, nx, nz) => {
        for (let s2 = 6; s2 < L - 6; s2 += 4) {
          const x = p[0] + tx * s2,
            z = p[1] + tz * s2;
          if (!inT(x, z)) continue;
          const cell = Math.floor(x / 200) + ',' + Math.floor(z / 200);
          if (ex.steps.some((e) => e.cell === cell)) continue;
          if (roadDist && roadDist(x, z) < 6) continue;
          ex.steps.push({ cell, x, z, nx, nz, tx, tz, top: 0, w: 2.4 });
          s2 += 150;
        }
      });
    }
    // piers / marina docks: one flight at each pier's seaward end
    for (const pq of tile.piers || []) {
      let best = null;
      walk(pq.rings[0], (p, q, L, tx, tz, nx, nz) => {
        const x = (p[0] + q[0]) / 2,
          z = (p[1] + q[1]) / 2;
        if (!inT(x, z)) return;
        const d = roadDist ? roadDist(x, z) : 0;
        if (!best || d > best.d) best = { d, x, z, nx, nz, tx, tz };
      });
      if (best) ex.steps.push({ ...best, top: pq.y ?? 1.2, w: 1.6 });
    }
    // beaches: the sand keeps sloping into the water (no lip)
    for (const a of tile.areas || []) {
      if (a.kind !== 'beach' && a.kind !== 'sand') continue;
      walk(a.rings[0], (p, q, L, tx, tz, nx, nz) =>
        ex.skirts.push({ p, q, nx, nz }),
      );
    }
    exitCache.set(tile, ex);
    return ex;
  }
  const STEP_H = 0.28,
    STEP_D = 0.55,
    C_STEP = new THREE.Color(0xc9c4b8),
    C_RAILX = new THREE.Color(0x9aa0a6);
  function stairBoxes(e) {
    // [cx, top, cz, along-normal offset] for every tread down to -1.4
    const out = [];
    let k = 0;
    for (let y = e.top - STEP_H; y > -1.5; y -= STEP_H, k++)
      out.push({
        cx: e.x + e.nx * (STEP_D * (k + 0.5)),
        cz: e.z + e.nz * (STEP_D * (k + 0.5)),
        top: y,
      });
    return out;
  }
  function exitVisuals(B, tile) {
    const ex = exitsOf(tile);
    for (const e of ex.steps) {
      const ry = Math.atan2(e.tx, e.tz);
      for (const st of stairBoxes(e))
        B.trim.addGeometry(
          BOXG,
          mat4(st.cx, (st.top - 2.2) / 2, st.cz, ry, e.w, st.top + 2.2, STEP_D),
          C_STEP,
        );
      const n = stairBoxes(e).length,
        len = STEP_D * n;
      for (const side of [-1, 1]) {
        const ox = e.tx * side * (e.w / 2 - 0.05),
          oz = e.tz * side * (e.w / 2 - 0.05);
        B.guard.addGeometry(
          CYLG,
          new THREE.Matrix4().compose(
            new THREE.Vector3(
              e.x + (e.nx * len) / 2 + ox,
              e.top + 0.9 - (n * STEP_H) / 2,
              e.z + (e.nz * len) / 2 + oz,
            ),
            new THREE.Quaternion().setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3(
                e.nx * len,
                -n * STEP_H,
                e.nz * len,
              ).normalize(),
            ),
            new THREE.Vector3(0.06, Math.hypot(len, n * STEP_H), 0.06),
          ),
          C_RAILX,
        );
      }
    }
    for (const k of ex.skirts) {
      const a = k.p,
        b2 = k.q,
        D = 9,
        y1 = -1.6;
      quadUp(
        B.sand,
        [a[0], 0.008, a[1]],
        [b2[0], 0.008, b2[1]],
        [b2[0] + k.nx * D, y1, b2[1] + k.nz * D],
        [a[0] + k.nx * D, y1, a[1] + k.nz * D],
        new THREE.Color(0xffffff),
        1 / 6,
      );
    }
  }
  function exitColliders(tile, tri, box) {
    const ex = exitsOf(tile);
    for (const e of ex.steps) {
      const ry = Math.atan2(e.tx, e.tz);
      for (const st of stairBoxes(e))
        box(st.cx, -2.2, st.cz, e.w / 2, (st.top + 2.2) / 2, STEP_D / 2, ry);
    }
    for (const k of ex.skirts) {
      const a = k.p,
        b2 = k.q,
        D = 9,
        y1 = -1.6;
      tri(
        [a[0], 0.0, a[1]],
        [b2[0] + k.nx * D, y1, b2[1] + k.nz * D],
        [b2[0], 0.0, b2[1]],
      );
      tri(
        [a[0], 0.0, a[1]],
        [a[0] + k.nx * D, y1, a[1] + k.nz * D],
        [b2[0] + k.nx * D, y1, b2[1] + k.nz * D],
      );
    }
  }
  // ---- moorings: static marina boats the VEHICLES agent can swap for a drivable one ----
  const moorings = new Map(),
    claimed = new Set(),
    _mz = new THREE.Matrix4().makeScale(0, 0, 0);
  const moorId = (b) => 'm' + Math.round(b.x * 4) + '_' + Math.round(b.z * 4);
  function moorEntry(b) {
    const id = moorId(b);
    let e = moorings.get(id);
    if (!e)
      moorings.set(
        id,
        (e = {
          id,
          x: b.x,
          z: b.z,
          heading: b.ry,
          length: +(BOAT_LEN[b.v ?? 0] * (b.s || 1)).toFixed(2),
          type: ['console', 'cruiser', 'sloop', 'yacht'][b.v ?? 0],
          item: b,
          h: null,
          k: 0,
          col: null,
        }),
      );
    return e;
  }
  function showBoat(e, on) {
    if (e.h && e.h.p.src) {
      const i = e.h.idx[e.k];
      if (i !== undefined) {
        if (on) {
          dummy.position.set(e.item.x, e.item.y || 0, e.item.z);
          dummy.rotation.set(0, e.item.ry || 0, 0);
          dummy.scale.setScalar(e.item.s || 1);
          dummy.updateMatrix();
          poolSetMatrix(e.h.p, i, dummy.matrix);
        } else poolSetMatrix(e.h.p, i, _mz);
      }
    }
    if (e.col) {
      const c = world.getCollider(e.col.handle);
      if (c && c === e.col && (typeof c.isValid !== 'function' || c.isValid()))
        c.setEnabled(on);
      else e.col = null;
    } // stale collider (tile unloaded): never touch it (a wasm panic poisons the whole world)
  }
  function moorVisual(b, h, k) {
    const e = moorEntry(b);
    e.h = h;
    e.k = k;
    e.item = b;
    if (claimed.has(e.id)) showBoat(e, false);
  }
  function moorCollider(b, col) {
    const e = moorEntry(b);
    e.col = col;
    if (claimed.has(e.id)) showBoat(e, false);
  }
  function mooringsNear(x, z, r = 400) {
    const out = [];
    for (const e of moorings.values())
      if ((e.h || e.col) && Math.hypot(e.x - x, e.z - z) < r)
        out.push({
          id: e.id,
          x: e.x,
          z: e.z,
          heading: e.heading,
          length: e.length,
          type: e.type,
          claimed: claimed.has(e.id),
        });
    return out;
  }
  function claimMooring(id) {
    const e = moorings.get(id);
    if (!e) return null;
    claimed.add(id);
    showBoat(e, false);
    return {
      id,
      x: e.x,
      z: e.z,
      heading: e.heading,
      length: e.length,
      type: e.type,
    };
  }
  function releaseMooring(id) {
    const e = moorings.get(id);
    claimed.delete(id);
    if (e) showBoat(e, true);
    return !!e;
  }
  const safeCall = (f, dflt) => {
    try {
      const v = f();
      return v === undefined ? dflt : v;
    } catch (e) {
      return dflt;
    }
  };
  function* elevTileG(t, opts) {
    const T = provider.tileSize || 200,
      x0 = t.x0 ?? t.tx * T,
      z0 = t.z0 ?? t.tz * T,
      b0 = { minX: x0, minZ: z0, maxX: x0 + T, maxZ: z0 + T };
    try {
      if (elevated.buildTileSteps)
        return yield* elevated.buildTileSteps(t.tx, t.tz, b0, opts);
      return elevated.buildTile(t.tx, t.tz, b0, opts);
    } catch (e) {
      return null;
    }
  }
  function elevTile(t, forColliders) {
    // one elevated.buildTile per use; the collider path frees its (never rendered) visuals right away
    const T = provider.tileSize || 200,
      x0 = t.x0 ?? t.tx * T,
      z0 = t.z0 ?? t.tz * T;
    const r = safeCall(
      () =>
        elevated.buildTile(t.tx, t.tz, {
          minX: x0,
          minZ: z0,
          maxX: x0 + T,
          maxZ: z0 + T,
        }),
      null,
    );
    if (!r) return null;
    if (forColliders && r.group)
      r.group.traverse((o) => {
        if (o.isMesh && !o.isInstancedMesh) o.geometry?.dispose?.();
      });
    return r;
  }
  function removeColliders(handles) {
    for (const h of handles)
      if (
        h &&
        world.getCollider(h.handle) === h &&
        (typeof h.isValid !== 'function' || h.isValid())
      )
        world.removeCollider(h, false);
    handles.length = 0;
  }
  function dispose(group) {
    if (!group) return;
    lawnIndex.delete(group);
    for (const e of moorings.values())
      if (e.h && (group.userData.handles || []).includes(e.h)) e.h = null;
    if (group.userData.tile && onProps && group.userData.tile.props)
      onProps(group.userData.tile, group.userData.tile.props, false);
    for (const h of group.userData.handles || []) poolRemove(h);
    group.userData.handles = null;
    group.traverse((o) => {
      if (o.isMesh && !o.isInstancedMesh) {
        o.geometry.dispose();
        if (o.userData.ownedMaterial) {
          o.userData.ownedMaterial.userData.ownedTexture?.dispose();
          o.userData.ownedMaterial.dispose();
        }
      }
    });
    root.remove(group);
  }
  const deckSurfaceAt = (x, z, yHint) => {
    if (elevated) {
      const h = safeCall(() => elevated.heightAt(x, z, yHint), null);
      return Number.isFinite(h) ? h : null;
    }
    const T = provider.tileSize,
      tile = provider.getTile
        ? provider.getTile(Math.floor(x / T), Math.floor(z / T))
        : null;
    if (!tile || tile.then) return null;
    resolveDecks(tile);
    const y = elevIndex(tile).nearestY(x, z, yHint, 3.5);
    return y === null ? null : y + 0.05;
  };
  return {
    colliderSourceAt,
    cullPools,
    cullStats,
    synthLots,
    synthShopsNear,
    mooringsNear,
    claimMooring,
    releaseMooring,
    deckSurfaceAt,
    resolveDecks,
    roadProfile,
    sidewalksOf,
    nodeLevel,
    colTags,
    colStats,
    placeStats,
    lawnAt,
    lawnTester,
    buildLandBase,
    buildNear,
    buildMid,
    buildFar,
    buildColliders,
    removeColliders,
    dispose,
    extraMaterials: [
      acMat,
      sigMat,
      pierMat,
      vcMat,
      litterMat,
      containerMat,
      boatMat,
      blobMat,
      hutMat,
      umbMat,
    ],
  };
}

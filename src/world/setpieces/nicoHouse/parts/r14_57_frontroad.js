// Nico's house, part 57 (Nov 19, front-door view: docs/v2/plan/nico_house/front_door_south_view_TARGET.webp): the paved road
// across the front of the lot and the boats on trailers. Yard frame G (yard.data.js FRONT_ROAD, BOATS).
//
// The road links the dead ends of the world road graph around the lot (the turning circle at the canal end, Pelican Point Ln and
// the street to the west), so from the front door a normal paved road runs straight left to right across the view: sun-bleached
// asphalt (the city's road scans), faded double yellow center lines (open at the Pelican Point Ln mouth) and a shallow puddle.
// It lies 5 cm over the terrain (as the city roads do) with a skirt down into it; the yard sheet sinks under it like under any
// asphalt (nicoHouse.v2.js roadDist), so people and cars stand on the terrain collider. Three meshes, no per-frame work.
import {
  FRONT_ROAD,
  BOATS,
  FENCE,
  FRONT_YARD,
  DRIVE,
  PRIVACY_FENCE,
} from '../yard.data.js';
import { toS, StoH, HtoB, P4, inCanalH } from '../r4/plan4.js';
import { loadKeysModels } from '../models.js';

export const order = 57;

const BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
const OFF =
  typeof location !== 'undefined' && /[?&]frontroad=0\b/.test(location.search);
const LIFT = 0.05;

export function build(ctx) {
  if (OFF || !FRONT_ROAD) {
    return;
  }
  buildRoad(ctx);
  buildYardSurface(ctx);
  buildFence(ctx);
  buildBoats(ctx);
  buildPrivacyFence(ctx);
}

function groundY(ctx, x, z) {
  const gT = ctx.opts.groundAt || (() => 0);
  const yG = ctx.yardY || (() => -99);
  return Math.max(gT(x, z), yG(x, z));
}

function roadTexture(THREE, file, srgb, dir = 'roads') {
  const t = new THREE.TextureLoader().load(
    BASE + 'assets/textures/' + dir + '/' + file,
  );
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) {
    t.colorSpace = THREE.SRGBColorSpace;
  }
  return t;
}

// a polyline rounded at its corners (two Chaikin passes, ends kept), then sampled every ~1 m: [{ x, z, s, tx, tz }]
function samplePath(pts) {
  let p = pts.map((q) => [q[0], q[1]]);
  for (let k = 0; k < 2; k++) {
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i];
      const [bx, bz] = p[i + 1];
      if (i > 0) {
        out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25]);
      }
      if (i < p.length - 2) {
        out.push([ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
      }
    }
    out.push(p[p.length - 1]);
    p = out;
  }
  const res = [];
  let s = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, az] = p[i];
    const [bx, bz] = p[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 1.0));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      res.push({
        x: ax + (bx - ax) * t,
        z: az + (bz - az) * t,
        s: s + len * t,
      });
    }
    s += len;
  }
  for (let i = 0; i < res.length; i++) {
    const a = res[Math.max(0, i - 1)];
    const b = res[Math.min(res.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    res[i].tx = (b.x - a.x) / l;
    res[i].tz = (b.z - a.z) / l;
  }
  return res;
}

function buildRoad(ctx) {
  const { THREE } = ctx;
  const R = FRONT_ROAD;
  const gT = ctx.opts.groundAt || (() => 0);
  const hw = R.halfWidth;
  // across the road: a skirt down into the ground at both edges, then the surface
  const across = [
    -hw - 0.05,
    -hw,
    -hw * 0.72,
    -hw * 0.3,
    0,
    hw * 0.3,
    hw * 0.72,
    hw,
    hw + 0.05,
  ];
  const drop = (j) => (j === 0 || j === across.length - 1 ? -0.3 : 0);
  const noise = (x, z) =>
    Math.sin(x * 0.37 + Math.sin(z * 0.23) * 2) *
    Math.cos(z * 0.31 + Math.sin(x * 0.19) * 2);
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const lp = [];
  const li = [];
  const W = across.length;
  R.paths.forEach((path, pi) => {
    const S = samplePath(path.pts);
    // the spur sits a hair under the main road where they overlap
    const lift = LIFT - pi * 0.006;
    const base = pos.length / 3;
    for (const q of S) {
      const nx = -q.tz;
      const nz = q.tx;
      for (let j = 0; j < W; j++) {
        const o = across[j];
        const x = q.x + nx * o;
        const z = q.z + nz * o;
        pos.push(x, gT(x, z) + lift + drop(j), z);
        uv.push(o / 3.2, q.s / 3.2);
        // sun-bleached gray, dusty toward the edges, a darker oil band in each lane, soft patches
        const edge = Math.min(1, Math.abs(o) / hw);
        const n = noise(x * 0.6, z * 0.6) * 0.5 + 0.5;
        const lane = Math.exp(-((Math.abs(o) - hw * 0.5) ** 2) / 0.6);
        const k = 1.22 + 0.1 * n - 0.08 * lane;
        const dust = edge > 0.9 ? 0.22 : 0;
        col.push(k + dust * 0.32, k + dust * 0.26, k + dust * 0.14);
      }
    }
    for (let i = 0; i < S.length - 1; i++) {
      for (let j = 0; j < W - 1; j++) {
        const a = base + i * W + j;
        const b = a + 1;
        const c = a + W;
        const d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    // faded double yellow center lines, open at the gap (the mouth of a side road) and short of the ends
    if (!path.lines) {
      return;
    }
    const total = S[S.length - 1].s;
    const open = (q) =>
      q.s < 1.0 ||
      q.s > total - 1.0 ||
      (path.gap &&
        Math.hypot(q.x - path.gap[0], q.z - path.gap[1]) < path.gapR);
    for (const off of [-0.11, 0.11]) {
      for (let i = 0; i < S.length - 1; i++) {
        const q0 = S[i];
        const q1 = S[i + 1];
        if (open(q0) || open(q1)) {
          continue;
        }
        const b0 = lp.length / 3;
        for (const q of [q0, q1]) {
          for (const w of [-0.05, 0.05]) {
            const x = q.x - q.tz * (off + w);
            const z = q.z + q.tx * (off + w);
            lp.push(x, gT(x, z) + lift + 0.012, z);
          }
        }
        li.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const asphalt = new THREE.MeshStandardMaterial({
    map: roadTexture(THREE, 'asphalt_col.jpg', true),
    normalMap: roadTexture(THREE, 'asphalt_nrm.jpg', false),
    roughnessMap: roadTexture(THREE, 'asphalt_arm.jpg', false),
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  asphalt.name = 'asphalt:nicoFrontRoad';
  addStatic(ctx, new THREE.Mesh(geo, asphalt), 'nh_frontroad', true);

  const lgeo = new THREE.BufferGeometry();
  lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  lgeo.setIndex(li);
  lgeo.computeVertexNormals();
  const paint = new THREE.MeshStandardMaterial({
    color: 0xc9a542,
    roughness: 0.85,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  paint.name = 'paint:nicoFrontRoad';
  addStatic(ctx, new THREE.Mesh(lgeo, paint), 'nh_frontroad_lines', false);

  // ---- a shallow puddle on the asphalt (reflects the sky) ----
  if (R.puddle) {
    buildPuddle(
      ctx,
      R.puddle,
      (x, z) => gT(x, z) + LIFT,
      'nh_frontroad_puddle',
    );
  }
}

// ---- standing water after the afternoon rain (user: "puddles"): a wobbly mirror-flat sheet of muddy water with a soft edge
// and a damp dark rim round it, laid on the given surface height. Two small meshes, no per-frame work. ----
function buildPuddle(ctx, P, surfY, name) {
  const { THREE } = ctx;
  const c = Math.cos(P.rot || 0);
  const sn = Math.sin(P.rot || 0);
  const N = 28;
  const ring = (k, lift) => {
    // k = radius factor of the ring (1 = the water line)
    const out = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const wob =
        1 + 0.18 * Math.sin(a * 3 + 1.3) + 0.08 * Math.sin(a * 7 + (P.x || 0));
      const qx = Math.cos(a) * P.a * wob * k;
      const qz = Math.sin(a) * P.b * wob * k;
      const x = P.x + qx * c + qz * sn;
      const z = P.z - qx * sn + qz * c;
      out.push([x, surfY(x, z) + lift, z]);
    }
    return out;
  };
  const disc = (rings, rgba, mat, nm) => {
    // rings: [[k, lift, alpha]] from the center out; the first ring is the center point
    const pos = [];
    const col = [];
    const idx = [];
    const cy = surfY(P.x, P.z) + rings[0][1];
    pos.push(P.x, cy, P.z);
    col.push(rgba[0], rgba[1], rgba[2], rings[0][2]);
    for (let r = 1; r < rings.length; r++) {
      for (const [x, y, z] of ring(rings[r][0], rings[r][1])) {
        pos.push(x, y, z);
        col.push(rgba[0], rgba[1], rgba[2], rings[r][2]);
      }
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      idx.push(0, 1 + j, 1 + i);
      for (let r = 1; r < rings.length - 1; r++) {
        const a0 = 1 + (r - 1) * N;
        const b0 = 1 + r * N;
        idx.push(a0 + i, a0 + j, b0 + i, a0 + j, b0 + j, b0 + i);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    // the rim under the water
    m.renderOrder = mat === rimMat ? 1 : 2;
    addStatic(ctx, m, nm, true);
  };
  const rimMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.75,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
  });
  rimMat.name = 'damp:' + name;
  // the damp rim: dark wet dirt fading out over a third of the puddle's size
  disc(
    [
      [0, 0.012, 0.0],
      [0.8, 0.012, 0.0],
      [0.95, 0.012, 0.5],
      [1.35, 0.012, 0.0],
    ],
    [0.12, 0.1, 0.08],
    rimMat,
    name + '_rim',
  );
  // shallow water: a mid sky-tinted muddy gray that mirrors the sky (a near-black base read as a hole from the deck)
  const water = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.02,
    metalness: 0,
    envMapIntensity: 1.6,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
  water.name = 'water:' + name;
  disc(
    [
      [0, 0.018, 0.92],
      [0.82, 0.018, 0.92],
      [1.0, 0.018, 0.0],
    ],
    [0.1, 0.11, 0.12],
    water,
    name,
  );
}

function addStatic(ctx, mesh, name, receive) {
  mesh.name = name;
  mesh.receiveShadow = receive;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  ctx.groups.site.add(mesh);
}

// ---- the front yard surface: packed gravel and dirt on the drive with tire ruts, a patchy lawn round it ----
// One grid mesh over FRONT_YARD.region on the yard sheet (or the terrain where the sheet dips under it at the road). The city's
// ground scans: 'grass' (matted lawn), 'sandgrass' (dry dirt patches in it), 'stony' (packed gravel and dirt, tinted pale).
function segDist(x, z, pts) {
  let best = 1e9;
  let lat = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) {
      best = d;
      lat = d;
    }
  }
  return lat;
}

function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// where the front yard sheet lies: inside its region, off the asphalt, and not on the concrete pad under the house or the annex
// (the shooting lane in front of the hoop is yard, so it gets no hole)
function keepAt(x, z, poly, rd) {
  const back = FRONT_YARD.back;
  if (
    !(inPoly(x, z, poly) || (back && inPoly(x, z, back))) ||
    rd(x, z) <= 0.35
  ) {
    return false;
  }
  const [hx, hz] = StoH(...toS(x, z));
  if (inCanalH(hx, hz, 0.35) || hz < P4.wallZ + 0.4) {
    return false;
  }
  const [bx, bz] = HtoB(hx, hz);
  const inRect = (r, p) =>
    bx > r.x0 - p && bx < r.x1 + p && bz > r.z0 - p && bz < r.z1 + p;
  return !inRect(P4.pad, 0.15) && !(P4.annex && inRect(P4.annex, 0.2));
}

function buildYardSurface(ctx) {
  if (!FRONT_YARD) {
    return;
  }
  const { THREE } = ctx;
  const poly = FRONT_YARD.region;
  const rd = ctx.opts.roadDist || (() => 25);
  let x0 = 1e9;
  let x1 = -1e9;
  let z0 = 1e9;
  let z1 = -1e9;
  for (const [x, z] of [...poly, ...(FRONT_YARD.back || [])]) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  const step = 0.5;
  const nx = Math.ceil((x1 - x0) / step);
  const nz = Math.ceil((z1 - z0) / step);
  const hw = DRIVE.halfWidth;
  const noise = (x, z) =>
    Math.sin(x * 0.37 + Math.sin(z * 0.23) * 2) *
    Math.cos(z * 0.31 + Math.sin(x * 0.19) * 2);
  const pos = [];
  const uv = [];
  const col = [];
  const mix = [];
  const keep = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step;
      const z = z0 + j * step;
      keep.push(keepAt(x, z, poly, rd));
      pos.push(x, groundY(ctx, x, z) + 0.012, z);
      uv.push(x / 3.0, z / 3.0);
      // drive weight from the distance to the drive's center lines (the main track, the spur under the house, the ute's pad)
      const dm = segDist(x, z, DRIVE.main);
      const dd = Math.min(
        dm,
        segDist(x, z, DRIVE.branch) + 0.4,
        segDist(x, z, DRIVE.loop) + 0.9,
      );
      const n = noise(x * 0.9, z * 0.9) * 0.5 + 0.5;
      // a ragged, organic drive edge (two noise octaves), grass creeping in
      const edge =
        hw +
        0.8 * (noise(x * 1.3, z * 1.1) - 0.1) +
        0.35 * noise(x * 3.7, z * 3.1);
      let w = Math.max(0, Math.min(1, (edge + 0.4 - dd) / 1.1));
      // the grassy hump between the ruts, patchy along the track
      const hump =
        Math.exp(-(dm * dm) / 0.09) *
        Math.max(0, noise(x * 1.9 + 3, z * 1.7) * 0.9 + 0.1);
      w *= 1 - 0.9 * hump;
      // grass islands growing through the packed gravel (the target's drive is half overgrown at its edges)
      // (f24, lead review: grass covers ~40% of the target's drive: mats between and beside the ruts, sparse in them)
      const isl = Math.max(
        0,
        Math.min(1, (noise(x * 0.85 + 7.3, z * 0.8 - 2.1) + 0.15) / 0.5),
      );
      const mat = Math.max(
        0,
        Math.min(1, (noise(x * 2.3 - 4.1, z * 2.1 + 1.7) + 0.2) / 0.6),
      );
      w *= 1 - 0.85 * isl * mat * Math.min(1, dm / 0.5);
      // bare dry patches in the lawn, more of them toward the drive
      const patch = Math.max(
        0,
        Math.min(1, (n - 0.5) * 2.6 + (1 - Math.min(1, dd / (hw + 3))) * 0.5),
      );
      // worn dirt along the foot paths (hoop lane, to the dock), ragged
      let worn = 0;
      for (const P of FRONT_YARD.paths || []) {
        const dp = segDist(x, z, P);
        worn = Math.max(
          worn,
          Math.min(1, (0.75 + 0.35 * noise(x * 2.3, z * 2.1) - dp) / 0.5),
        );
      }
      mix.push(w, Math.max(patch, worn) * (1 - w));
      // tire ruts on the main track, a lighter hump between them, shade variation
      // soft tire ruts: compacted, a little darker and damp, fading in and out along the track
      const rutN = 0.55 + 0.45 * noise(x * 0.7 + 1.7, z * 0.6);
      const rut0 =
        Math.exp(-((dm - 0.85) ** 2) / 0.06) *
        Math.min(1, (hw + 0.6 - dm) / 0.8);
      // the wheel tracks stay bare gravel: compacted and darker
      w = Math.max(w, rut0 * 0.95);
      const rut = rut0 * w * rutN;
      const k = (0.9 + 0.18 * n) * (1 - 0.55 * rut);
      // sun-bleached straw patches in the lawn (large, soft)
      const bl =
        Math.max(0, noise(x * 0.23 + 2.1, z * 0.21 - 1.3) * 1.6 - 0.5) *
        (1 - w);
      col.push(
        k * (1 + 0.16 * bl),
        k * (0.99 + 0.08 * bl),
        k * (0.97 - 0.12 * bl),
        1,
      );
    }
  }
  // soft, organic outer edge (lead review: the cell-stepped edge read as a staircase): the keep mask blurred over ~1.5 m with
  // a noisy threshold becomes the vertex alpha, so the sheet fades into the yard under it instead of ending on grid steps
  const W = nx + 1;
  const R = 3;
  const alpha = new Float32Array(keep.length);
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      let sum = 0;
      let cnt = 0;
      for (let dj = -R; dj <= R; dj++) {
        for (let di = -R; di <= R; di++) {
          const ii = i + di;
          const jj = j + dj;
          if (
            ii >= 0 &&
            ii <= nx &&
            jj >= 0 &&
            jj <= nz &&
            di * di + dj * dj <= R * R
          ) {
            sum += keep[jj * W + ii] ? 1 : 0;
            cnt++;
          }
        }
      }
      const k = j * W + i;
      const x = x0 + i * step;
      const z = z0 + j * step;
      const f = sum / cnt + 0.25 * noise(x * 1.7 + 5, z * 1.9);
      alpha[k] = keep[k] ? Math.max(0, Math.min(1, (f - 0.45) / 0.4)) : 0;
      col[k * 4 + 3] = alpha[k];
    }
  }
  const idx = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * W + i;
      const b = a + 1;
      const c = a + W;
      const d = c + 1;
      if (alpha[a] + alpha[b] + alpha[c] + alpha[d] > 0.01) {
        idx.push(a, c, b, b, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const T = (f, srgb) => roadTexture(THREE, f, srgb, 'ground');
  // Nov 20: the drive is the library's pale gravelly dirt scan (Models/Textures/Dirt 1) with its own normal map; the lawn a
  // matted olive grass, with sandy bare patches and a little coarse stone where the tires have dug in
  const nrm = T('drivedirt_nrm.jpg', false);
  nrm.repeat.set(2.4, 2.4);
  const arm = T('gravel_arm.jpg', false);
  arm.repeat.set(2.4, 2.4);
  const m = new THREE.MeshStandardMaterial({
    map: T('grass_col.jpg', true),
    normalMap: nrm,
    roughnessMap: arm,
    vertexColors: true,
    transparent: true,
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  m.normalScale.set(1.4, 1.4);
  const uGravel = { value: T('stony_col.jpg', true) };
  const uDirt = { value: T('sandgrass_col.jpg', true) };
  const uDrive = { value: T('drivedirt_col.jpg', true) };
  m.name = 'ground:nicoFrontYard';
  m.customProgramCacheKey = () => 'nicoFrontYard3';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tGravel = uGravel;
    sh.uniforms.tDirt = uDirt;
    sh.uniforms.tDrive = uDrive;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aMix;\nvarying vec2 vMix;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMix = aMix;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D tGravel;\nuniform sampler2D tDirt;\nuniform sampler2D tDrive;\nvarying vec2 vMix;',
      )
      .replace(
        '#include <map_fragment>',
        `vec3 nfGrass = texture2D( map, vMapUv ).rgb;
  float nfG = dot( nfGrass, vec3( 0.333 ) );
  nfGrass = mix( vec3( nfG ), nfGrass, 0.8 ) * vec3( 0.92, 0.98, 0.7 );
  vec3 nfDirt = texture2D( tDirt, vMapUv * 0.8 ).rgb * vec3( 1.05, 1.0, 0.95 );
  // packed pale gray-white gravel and dirt: the gravel scan at ~1.25 m, broken up by its own large-scale tone
  vec3 nfDrive = texture2D( tDrive, vMapUv * 2.4 ).rgb;
  // cooler pale gray-white crushed limestone (f24): mostly desaturated, a hint of blue-gray
  nfDrive = mix( vec3( dot( nfDrive, vec3( 0.333 ) ) ), nfDrive, 0.3 ) * vec3( 1.0, 1.02, 1.05 );
  float nfMac = dot( texture2D( tDrive, vMapUv * 0.31 + 0.37 ).rgb, vec3( 0.333 ) );
  nfDrive *= vec3( 1.13, 1.13, 1.11 ) * ( 0.84 + 0.32 * nfMac );
  vec3 nfStone = texture2D( tGravel, vMapUv * 1.6 ).rgb;
  float nfL = dot( nfStone, vec3( 0.333 ) );
  nfStone = mix( vec3( nfL ), nfStone, 0.4 ) * 1.05;
  float nfS = smoothstep( 0.55, 0.85, texture2D( tDirt, vMapUv * 0.23 ).g );
  vec3 nfDrv = mix( nfDrive, nfStone, 0.3 * nfS );
  vec3 nfLawn = mix( nfGrass, nfDirt, vMix.y );
  diffuseColor.rgb *= mix( nfLawn, nfDrv, vMix.x );`,
      );
  };
  addStatic(ctx, new THREE.Mesh(geo, m), 'nh_frontyard', true);
  (FRONT_YARD.puddles || []).forEach((P, i) => {
    buildPuddle(
      ctx,
      P,
      (x, z) => groundY(ctx, x, z) + 0.012,
      'nh_frontyard_puddle' + i,
    );
  });
}

// ---- the short white picket fence (yard.data.js FENCE): posts with caps, two rails, pointed pickets, following the ground;
// one thin box collider per run (the planting behind it is decoration) ----
function buildFence(ctx) {
  if (!FENCE?.runs?.length) {
    return;
  }
  const { THREE, kit, mat, col } = ctx;
  const B = ctx.site;
  const M = kit.M;
  const r = kit.rng(5719);
  const PAINT = mat.paint({ peel: 'b', fade: 0.25 });
  const white = () => ({
    color: kit.vary(0xeeeae0, r, 0.035),
    wear: 0.3 + r() * 0.3,
    bevel: 0.006,
    rand: r,
  });
  const H = FENCE.h;
  const tip = new THREE.CylinderGeometry(0, 0.054, 0.07, 4, 1);
  tip.rotateY(Math.PI / 4);
  const cap = new THREE.CylinderGeometry(0.01, 0.075, 0.06, 4, 1);
  cap.rotateY(Math.PI / 4);
  for (const [ax, az, bx, bz] of FENCE.runs) {
    const len = Math.hypot(bx - ax, bz - az);
    const ry = Math.atan2(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const nPost = Math.max(1, Math.round(len / 1.9));
    const at = (t) => [ax + ux * t, az + uz * t];
    // posts
    for (let k = 0; k <= nPost; k++) {
      const [x, z] = at((len * k) / nPost);
      const y = groundY(ctx, x, z) - 0.08;
      B.box(
        PAINT,
        0.09,
        H + 0.18,
        0.09,
        M(x, y + (H + 0.18) / 2, z, 0, ry, 0),
        white(),
      );
      B.geo(PAINT, cap, M(x, y + H + 0.21, z, 0, ry, 0), white());
    }
    // rails and pickets, bay by bay so they follow the ground
    for (let k = 0; k < nPost; k++) {
      const t0 = (len * k) / nPost;
      const t1 = (len * (k + 1)) / nPost;
      const [x0, z0] = at(t0);
      const [x1, z1] = at(t1);
      const y0 = groundY(ctx, x0, z0);
      const y1 = groundY(ctx, x1, z1);
      const bl = t1 - t0;
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      const my = (y0 + y1) / 2;
      const tilt = Math.atan2(y1 - y0, bl);
      for (const hy of [0.22, H - 0.2]) {
        // rails on the back of the pickets (street side faces the yard)
        B.box(
          PAINT,
          0.07,
          0.035,
          bl - 0.09,
          M(mx - uz * 0.05, my + hy, mz + ux * 0.05, -tilt, ry, 0),
          white(),
        );
      }
      const n = Math.max(2, Math.round((bl - 0.09) / 0.135));
      for (let p = 0; p < n; p++) {
        const t = t0 + 0.045 + ((p + 0.5) * (bl - 0.09)) / n;
        const [px, pz] = at(t);
        const py = groundY(ctx, px, pz) + 0.05;
        const h = H - 0.1 - (r() < 0.08 ? r() * 0.06 : 0);
        B.box(
          PAINT,
          0.075,
          h,
          0.02,
          M(px, py + h / 2, pz, 0, ry + Math.PI / 2, (r() - 0.5) * 0.02),
          white(),
        );
        B.geo(
          PAINT,
          tip,
          M(px, py + h + 0.035, pz, 0, ry, 0, 0.7, 1, 0.26),
          white(),
        );
      }
    }
    const ymid = groundY(ctx, (ax + bx) / 2, (az + bz) / 2);
    col.box((ax + bx) / 2, ymid + H / 2, (az + bz) / 2, 0.12, H + 0.1, len, {
      ry,
      tag: 'fence',
    });
  }
}

// ---- boats on trailers (yard.data.js BOATS): the user's boat trailer model with a library hull on it, one box collider each ----
function buildBoats(ctx) {
  const { THREE, col } = ctx;
  if (!BOATS?.length) {
    return;
  }
  for (const bt of BOATS) {
    const y0 = groundY(ctx, bt.x, bt.z);
    col.box(bt.x, y0 + 0.9, bt.z, 2.0, 1.8, bt.len + 0.8, {
      ry: bt.heading,
      tag: 'vehicle',
    });
  }
  const lib = loadKeysModels(THREE, ['skiff_cc', 'boat_trailer']);
  const place = (k, scale, y, bt, parent) => {
    const names = lib.names(k);
    const p = names.length ? lib.piece(k, names[0]) : null;
    if (!p) {
      return null;
    }
    const inner = new THREE.Group();
    const ext = new THREE.Vector3();
    p.box.getSize(ext);
    if (ext.x > ext.z) {
      inner.rotation.y = Math.PI / 2;
    }
    for (const q of p.parts) {
      const m = new THREE.Mesh(q.geometry, q.material);
      m.castShadow = true;
      m.raycast = () => {};
      inner.add(m);
    }
    inner.updateMatrixWorld(true);
    const wb = new THREE.Box3().setFromObject(inner);
    const k2 = scale(wb.max.z - wb.min.z);
    inner.scale.setScalar(k2);
    inner.position.set(
      -((wb.min.x + wb.max.x) / 2) * k2,
      y - wb.min.y * k2,
      -((wb.min.z + wb.max.z) / 2) * k2,
    );
    parent.add(inner);
    return inner;
  };
  ctx.async.push(
    lib.ready
      .then(() => {
        for (const bt of BOATS) {
          const g = new THREE.Group();
          g.position.set(bt.x, groundY(ctx, bt.x, bt.z), bt.z);
          g.rotation.y = bt.heading;
          // the trailer a little longer than the hull, the hull on its bunks
          place('boat_trailer', (L) => (bt.len + 0.9) / L, 0, bt, g);
          place('skiff_cc', (L) => bt.len / L, 0.62, bt, g);
          ctx.groups.detail.add(g);
        }
      })
      .catch(() => {}),
  );
}

// ---- the weathered board privacy fence across the road (yard.data.js PRIVACY_FENCE), like the target's: flat-topped vertical
// boards on two rails and square posts (rails and posts on the far side), every board cut from the library's weathered fence
// boards (Models/Fences/Fence 4 color + normal maps -> keys/tex/fence_boards_*.jpg), each its own slice of the texture, tone,
// height and a hair of lean, sunk into the ground so nothing floats. Four instanced meshes; one box collider per run. ----
function buildPrivacyFence(ctx) {
  const { THREE, col } = ctx;
  if (!PRIVACY_FENCE?.runs?.length) {
    return;
  }
  const H = PRIVACY_FENCE.h || 1.5;
  const BW = 0.135;
  const PITCH = 0.143;
  const r = ctx.kit.rng(8821);
  const tex = (f, srgb) => {
    const t = new THREE.TextureLoader().load(
      BASE + 'assets/models/keys/tex/' + f,
    );
    t.anisotropy = 8;
    if (srgb) {
      t.colorSpace = THREE.SRGBColorSpace;
    }
    return t;
  };
  const m = new THREE.MeshStandardMaterial({
    map: tex('fence_boards_col.jpg', true),
    normalMap: tex('fence_boards_nrm.jpg', false),
    roughness: 0.92,
    metalness: 0,
  });
  m.normalScale.set(0.7, 0.7);
  m.name = 'wood:nicoPrivacyFence';
  // four board variants, each mapped to a different slice of the texture across its face
  const NV = 4;
  const boards = [];
  for (let v = 0; v < NV; v++) {
    const g = new THREE.BoxGeometry(BW, 1, 0.022);
    g.translate(0, 0.5, 0);
    const uv = g.attributes.uv;
    const u0 = 0.05 + v * 0.22;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, u0 + uv.getX(i) * 0.13, uv.getY(i));
    }
    boards.push({ g, list: [] });
  }
  const rails = [];
  for (const [ax, az, bx, bz] of PRIVACY_FENCE.runs) {
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const ry = Math.atan2(ux, uz) + Math.PI / 2;
    // far side normal (away from Nico's yard): rails and posts stand there
    const nx = -uz;
    const nz = ux;
    const n = Math.floor(len / PITCH);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * PITCH;
      const x = ax + ux * t;
      const z = az + uz * t;
      const h = H + (r() - 0.5) * 0.05;
      const y = groundY(ctx, x, z) - 0.06;
      const tone = 0.62 + r() * 0.22;
      boards[Math.floor(r() * NV)].list.push({
        x,
        y,
        z,
        ry: ry + (r() - 0.5) * 0.03,
        lean: (r() - 0.5) * 0.012,
        h: h + 0.06,
        c: [tone * 1.02, tone * 0.97, tone * 0.9],
      });
    }
    // posts every ~2.4 m and two rails, behind the boards
    const nPost = Math.max(1, Math.round(len / 2.4));
    for (let k = 0; k <= nPost; k++) {
      const t = (len * k) / nPost;
      const x = ax + ux * t + nx * 0.06;
      const z = az + uz * t + nz * 0.06;
      rails.push({
        x,
        z,
        y: groundY(ctx, x, z) - 0.1,
        sx: 0.09,
        sy: H + 0.05,
        sz: 0.09,
        ry,
      });
    }
    for (const hy of [0.3, H - 0.25]) {
      const x = (ax + bx) / 2 + nx * 0.035;
      const z = (az + bz) / 2 + nz * 0.035;
      const y = groundY(ctx, x, z) + hy;
      rails.push({ x, z, y, sx: len, sy: 0.09, sz: 0.04, ry, mid: true });
    }
    const ymid = groundY(ctx, (ax + bx) / 2, (az + bz) / 2);
    // Nov 22 collider audit: cover the end posts (they stand on the run's ends, half outside a run-length box) and the
    // posts / rails on the far side (0.06 m + half a post off the board line)
    col.box(
      (ax + bx) / 2 + nx * 0.05,
      ymid + H / 2,
      (az + bz) / 2 + nz * 0.05,
      0.24,
      H + 0.1,
      len + 0.2,
      {
        ry: Math.atan2(bx - ax, bz - az),
        tag: 'fence',
      },
    );
  }
  const M4 = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const E = new THREE.Euler();
  const C = new THREE.Color();
  const put = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    ctx.groups.detail.add(mesh);
  };
  for (const b of boards) {
    if (!b.list.length) {
      continue;
    }
    const im = new THREE.InstancedMesh(b.g, m, b.list.length);
    b.list.forEach((q, i) => {
      E.set(0, q.ry, q.lean, 'YXZ');
      Q.setFromEuler(E);
      M4.compose(
        new THREE.Vector3(q.x, q.y, q.z),
        Q,
        new THREE.Vector3(1, q.h, 1),
      );
      im.setMatrixAt(i, M4);
      im.setColorAt(i, C.setRGB(...q.c));
    });
    im.name = 'nh_privacy_boards';
    put(im);
  }
  const rg = new THREE.BoxGeometry(1, 1, 1);
  rg.translate(0, 0.5, 0);
  const rm = m.clone();
  rm.color.setRGB(0.6, 0.57, 0.52);
  const im = new THREE.InstancedMesh(rg, rm, rails.length);
  rails.forEach((q, i) => {
    Q.setFromEuler(E.set(0, q.ry, 0));
    M4.compose(
      new THREE.Vector3(q.x, q.y - (q.mid ? 0.045 : 0), q.z),
      Q,
      new THREE.Vector3(q.sx, q.sy, q.sz),
    );
    im.setMatrixAt(i, M4);
  });
  im.name = 'nh_privacy_frame';
  put(im);
}

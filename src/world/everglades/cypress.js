// Everglades r7: cypress domes and strands. The signature Everglades silhouette: pond / bald cypress growing in round
// "domes" in the wet prairie (tallest in the middle, low at the rim) and in long strands along the sloughs; tall, straight
// pale trunks with a buttressed foot, cypress knees, open layered crowns of flat feathery sprays, Spanish moss
// (moss.js hangs extra curtains from game.everglades.parts.cypress.treesNear). r7b: the user's bald cypress download
// (Models/_Inbox/bald-cypress.zip -> public/assets/models/everglades/bald_cypress.glb, needles regraded, its own moss clumps)
// near < 240 m, its decimated copy (bald_cypress_lod1.glb) to 560 m, a procedural card tree beyond (4 shapes).
// Instanced; dome / strand layout deterministic per 240 m cell, streamed within ~1.1 km. Trunk colliders (a small pool of
// cylinders) follow the player within ~60 m.
// nov20 (user target: a spring run lined with tall moss-draped cypress and oaks): a gallery forest along the banks of the
// glades' waterways, two to three rows deep, cypress at the waterline (some standing in the shallows) and live oaks behind
// them (the user's Oak Tree 3, Models/Trees -> everglades/live_oak.glb, leaf alpha wired; a 2.6k-tri copy for the mid LOD).
// ?gallery=0 = no gallery.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snagTexture } from './textures.js';
import { hash2, vnoise } from './region.js';
import { loadModel, partsOf } from './models.js';

const CELL = 240,
  R = 1100,
  NEAR = 80, // nov20 perf: full detail to ~80 m (was 150), a 12 m dithered crossfade into the mid LOD
  FADE = 12,
  SLACK = 14, // instances stay in both pools this far past the band: the shader fade covers camera moves between rebuilds
  SHADOW_R = 60, // trees cast shadows (through a light proxy) only this close; the far static shadow map does the rest
  // perf (Nov 21, Everglades frame time): the decimated model ran to 500 m; past ~380 m a 20 m cypress is under ~45 px
  // tall and the card tree reads the same. The 380-500 m ring was ~40 % of the mid-LOD instances in view (bark +
  // needles ~1.1 M triangles on a river view). ?glmid=500 = old.
  MID =
    +((typeof location !== 'undefined' &&
      /[?&]glmid=(\d+)/.exec(location.search)) ||
      [])[1] || 380,
  MAX = 6000,
  OAK_NEAR = NEAR,
  OAK_MID = 320, // beyond: the cheap card trees
  GALLERY = !(
    typeof location !== 'undefined' && /[?&]gallery=0\b/.test(location.search)
  ),
  COLS = 48,
  MODEL_H = 7.34;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Where a model's trunk stands and how thick it is near the ground, in the model's own frame (Nov 25, user: "I can
// literally just walk through the tree"): the trunk colliders were 0.35 m cylinders on the tree's origin, but the
// bald cypress model's trunk stands ~0.4 m off its origin and is ~0.5 m thick at the foot (1.2 m+ on a big tree).
// The bark vertices between 3 % and 15 % of the model's height give the trunk's center and median radius.
export function trunkFoot(parts, barkRe) {
  const P = new THREE.Vector3();
  let ymin = Infinity;
  let ymax = -Infinity;
  const bark = parts.filter((p) => barkRe.test(p.material?.name || ''));
  for (const p of bark) {
    const pos = p.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      P.fromBufferAttribute(pos, i).applyMatrix4(p.matrix);
      ymin = Math.min(ymin, P.y);
      ymax = Math.max(ymax, P.y);
    }
  }
  if (!bark.length || !(ymax > ymin)) return null;
  const lo = ymin + (ymax - ymin) * 0.03;
  const hi = ymin + (ymax - ymin) * 0.15;
  const xs = [];
  const zs = [];
  for (const p of bark) {
    const pos = p.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      P.fromBufferAttribute(pos, i).applyMatrix4(p.matrix);
      if (P.y < lo || P.y > hi) continue;
      xs.push(P.x);
      zs.push(P.z);
    }
  }
  if (xs.length < 8) return null;
  const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const cz = zs.reduce((a, b) => a + b, 0) / zs.length;
  const d = xs
    .map((x, i) => Math.hypot(x - cx, zs[i] - cz))
    .sort((a, b) => a - b);
  return { x: cx, z: cz, r: d[d.length >> 1], y0: ymin };
}

// flat feathery bald-cypress sprays on a card: a twig with alternate rows of fine needles, several twigs per card
function sprayTexture() {
  const W = 256,
    H = 256,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    r = rng(57);
  g.clearRect(0, 0, W, H);
  g.lineCap = 'round';
  // a loose oval cluster of sprays: denser and darker inside, light feathery tips at the rim
  for (let t = 0; t < 70; t++) {
    const rr = Math.sqrt(r()) * 0.42,
      an = r() * 6.283,
      x0 = W * (0.5 + Math.cos(an) * rr),
      y0 = H * (0.5 + Math.sin(an) * rr * 0.8);
    const a = an + (r() - 0.5) * 1.4,
      L = 26 + r() * 46,
      ca = Math.cos(a),
      sa = Math.sin(a),
      inner = 1 - rr / 0.42;
    const v = r(),
      k = 0.55 + 0.45 * (1 - inner * 0.6),
      col = [(70 + v * 45) * k, (104 + v * 40) * k, (40 + v * 22) * k];
    g.strokeStyle = `rgb(${(col[0] * 0.65) | 0},${(col[1] * 0.65) | 0},${(col[2] * 0.6) | 0})`;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x0 + ca * L, y0 + sa * L);
    g.stroke();
    g.strokeStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
    g.lineWidth = 1.3;
    for (let s = 3; s < L; s += 2.4) {
      const px = x0 + ca * s,
        py = y0 + sa * s,
        nl = 4 + 5 * Math.sin((s / L) * Math.PI);
      for (const sd of [-1, 1]) {
        const na = a + sd * (1.1 + r() * 0.25);
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl);
        g.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  /* W4: crisp at grazing angles */ return t;
}

function treeGeo(seed, far) {
  const r = rng(seed * 977 + 13),
    H = 1,
    parts = [],
    cards = [];
  // trunk (unit height; scaled per instance): flare at the foot, straight taper; uv v in meters / 4 at H = 18 m
  const prof = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    let rad =
      0.016 * (1 - t * 0.75) + 0.045 * Math.pow(Math.max(0, 1 - t / 0.1), 2.4);
    prof.push(new THREE.Vector2(rad, t * H));
  }
  const trunk = new THREE.LatheGeometry(prof, far ? 5 : 8);
  {
    const p = trunk.attributes.position,
      uv = trunk.attributes.uv;
    const lobes = 4 + ((seed * 3) % 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        a = Math.atan2(z, x),
        k =
          1 +
          0.45 *
            Math.max(0, Math.cos(a * lobes + seed)) *
            Math.max(0, 1 - y / 0.08);
      p.setX(i, x * k);
      p.setZ(i, z * k);
      uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 4.5);
    }
  }
  trunk.setAttribute(
    'aFol',
    new THREE.BufferAttribute(
      new Float32Array(trunk.attributes.position.count),
      1,
    ),
  );
  parts.push(trunk);
  // branches: in the upper ~half, near horizontal, ending in spray clusters
  const nb = far ? 9 : 18 + ((r() * 7) | 0);
  for (let k = 0; k < nb; k++) {
    const t = 0.42 + (k / nb) * 0.55 + r() * 0.04,
      y = t * H,
      L = (0.09 + r() * 0.12) * (1.15 - t * 0.7),
      a = k * 2.4 + r() * 0.8,
      up = 0.12 + r() * 0.35;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    if (!far) {
      const c = new THREE.CylinderGeometry(0.0025, 0.007, L, 4, 1);
      c.translate(0, L / 2, 0);
      c.rotateZ(-(Math.PI / 2 - up));
      c.rotateY(-a);
      c.translate(0, y, 0);
      c.setAttribute(
        'aFol',
        new THREE.BufferAttribute(
          new Float32Array(c.attributes.position.count),
          1,
        ),
      );
      parts.push(c);
    }
    // spray cards along the branch: flat-ish (horizontal sprays) + one tilted, sizes in tree heights
    const nc = far ? 2 : 6;
    for (let q = 0; q < nc; q++) {
      const s = (0.25 + (q / nc) * 0.85) * L,
        cx = dx * s * Math.cos(up),
        cy = y + s * Math.sin(up) + (r() - 0.3) * 0.02,
        cz = dz * s * Math.cos(up),
        w = (far ? 0.13 : 0.075) * (1.15 - t * 0.45) * (0.8 + r() * 0.4);
      const pl = new THREE.PlaneGeometry(w * 1.5, w, 1, 1);
      pl.rotateX(-Math.PI / 2 + (r() - 0.5) * 2.2);
      pl.rotateZ((r() - 0.5) * 1.2);
      pl.rotateY(-a + (r() - 0.5) * 2.5);
      pl.translate(cx + (r() - 0.5) * w * 0.5, cy, cz + (r() - 0.5) * w * 0.5);
      pl.setAttribute(
        'aFol',
        new THREE.BufferAttribute(new Float32Array(4).fill(1), 1),
      );
      cards.push(pl);
    }
  }
  // a top tuft
  for (const tilt of [0.3, -1.1, 1.0]) {
    const pl = new THREE.PlaneGeometry(0.12, 0.08);
    pl.rotateX(-Math.PI / 2 + tilt);
    pl.rotateY(seed + tilt);
    pl.translate(0, H * 0.99, 0);
    pl.setAttribute(
      'aFol',
      new THREE.BufferAttribute(new Float32Array(4).fill(1), 1),
    );
    cards.push(pl);
  }
  const ni = (g) => (g.index ? g.toNonIndexed() : g);
  const wood = mergeGeometries(parts.map(ni));
  wood.computeVertexNormals();
  const fol = mergeGeometries(cards.map(ni));
  {
    const n = fol.attributes.normal;
    for (let i = 0; i < n.count; i++)
      n.setXYZ(i, n.getX(i) * 0.3, 0.9, n.getZ(i) * 0.3);
  } // canopy-ish normals (soft, lit from above)
  return { wood, fol };
}

// (Nov 26, user: "remove all the trees that are sticking out in that area") the floatplane's water around the swamp
// camp's far dock (intro2.seaplane: PLACES.farDock) is kept free of trees out to 400 m, so the takeoff run and the
// first turns have open sky; the camp's own hammock (45 m round its centre) keeps its stand. ?planeclear=0 = old.
const PLANE_CLEAR = !/[?&]planeclear=0\b/.test(
  globalThis.location?.search || '',
);
export function planeClear(t) {
  if (!PLANE_CLEAR) return false;
  const dd = (t.x + 2068) ** 2 + (t.z + 656) ** 2;
  if (dd > 400 * 400) return false;
  return (t.x + 2068) ** 2 + (t.z + 708) ** 2 > 45 * 45;
}

export function createCypress(game, G) {
  const scene = game.scene,
    uT = { value: 0 };
  const barkMat = new THREE.MeshStandardMaterial({
    name: 'gl7CypBark',
    map: snagTexture(),
    color: 0xa59a8a,
    roughness: 0.93,
    metalness: 0,
  });
  const folMat = new THREE.MeshStandardMaterial({
    name: 'gl7CypSpray',
    map: sprayTexture(),
    color: 0xffffff,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0,
  });
  folMat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlT = uT;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uGlT; attribute float aFol;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        { float ph = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.17; float hy = position.y; transformed.x += sin(uGlT * 0.9 + ph + hy * 4.0) * 0.004 * hy; transformed.z += cos(uGlT * 0.7 + ph) * 0.003 * hy; }`,
      );
    // per-instance tint: summer green / yellowing / a few winter-rust trees (instanceColor)
  };
  folMat.customProgramCacheKey = () => 'gl7-cyp-spray';
  const SH = 4,
    lods = [false, true].map((far) =>
      Array.from({ length: SH }, (_, i) => treeGeo(i + 1, far)),
    );
  const meshes = lods.map((L, li) =>
    L.map((g, i) => {
      const w = new THREE.InstancedMesh(g.wood, barkMat, MAX),
        f = new THREE.InstancedMesh(g.fol, folMat, MAX);
      for (const m of [w, f]) {
        m.count = 0;
        m.frustumCulled = false;
        m.castShadow = true;
        m.receiveShadow = true;
        m.name = `gl7Cyp${li ? 'Far' : ''}${i}`;
        scene.add(m);
      }
      f.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(MAX * 3).fill(1),
        3,
      );
      if (li) {
        w.castShadow = false;
        f.castShadow = false;
      } // far LOD: the far static shadow map is enough
      return { w, f };
    }),
  );
  // ---------- the user's model: LOD0 / LOD1 pools (one InstancedMesh per material)
  const mlods = [null, null];
  const sway = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGlT = uT;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uGlT;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
      { float ph = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.17; float hy = max(0.0, position.y - 1.5); transformed.x += sin(uGlT * 0.9 + ph + position.y) * 0.012 * hy; transformed.z += cos(uGlT * 0.7 + ph) * 0.009 * hy; }`,
        );
    };
    m.customProgramCacheKey = () => 'gl7-cyp-model-' + m.name;
  };
  // nov20 perf: screen-door crossfade between the LODs over the band NEAR - FADE .. NEAR (horizontal distance from the
  // camera to the instance origin): side 0 = the full model fades out, side 1 = the mid LOD fades in
  const uLod = { value: new THREE.Vector2(NEAR - FADE, NEAR) };
  function lodFade(m, side) {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r);
      sh.uniforms.uGlLod = uLod;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying float vGlLodD;',
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vGlLodD = length((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz - cameraPosition.xz);`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec2 uGlLod; varying float vGlLodD;',
        )
        .replace(
          'void main() {',
          `void main() {
          { float f = clamp((vGlLodD - uGlLod.x) / (uGlLod.y - uGlLod.x), 0.0, 1.0);
            float h = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
            if (${side ? 'h >= f' : 'h < f'}) discard; }`,
        );
    };
    const key = m.customProgramCacheKey?.() || m.name;
    m.customProgramCacheKey = () => key + '-lod' + side;
  }
  // a shadow-only copy of a pool: draws nothing in the main pass (no color, no depth), casts with the material's cutout
  function shadowProxy(g, m, name) {
    const pm = m.clone();
    pm.colorWrite = false;
    pm.depthWrite = false;
    pm.onBeforeCompile = m.onBeforeCompile;
    pm.customProgramCacheKey = () => 'gl7-shadowproxy-' + m.name;
    const im = new THREE.InstancedMesh(g, pm, MAX);
    im.count = 0;
    im.frustumCulled = false;
    im.castShadow = true;
    im.receiveShadow = false;
    im.name = name;
    scene.add(im);
    return im;
  }
  const mshadow = [],
    oshadow = [];
  let cypFoot = null; // trunkFoot() of the cypress and live oak models (null until loaded: origin, 0.35 m)
  let oakFoot = null;
  const matCache = new Map();
  ['everglades/bald_cypress.glb', 'everglades/bald_cypress_lod1.glb'].forEach(
    (f, li) =>
      loadModel(f).then((sc) => {
        if (!sc) return;
        if (!li) cypFoot = trunkFoot(partsOf(sc), /bark/i);
        mlods[li] = partsOf(sc).map((p) => {
          let m = matCache.get(p.material.name + li);
          if (!m) {
            m = p.material.clone();
            const bark = /bark/i.test(m.name);
            m.transparent = false;
            m.depthWrite = true;
            m.alphaTest = bark ? 0 : 0.5;
            m.side = bark ? THREE.FrontSide : THREE.DoubleSide;
            m.roughness = bark ? 0.95 : 0.8;
            m.metalness = 0;
            if (m.map) m.map.anisotropy = 16;
            if (/needle/i.test(m.name)) {
              m.color.setRGB(1.05, 1.08, 0.95);
              sway(m);
              if (m.map) {
                folMat.map = m.map;
                folMat.needsUpdate = true;
              }
            } else if (/mousse/i.test(m.name)) {
              m.color.setRGB(1.1, 1.1, 1.05);
              sway(m);
            }
            lodFade(m, li);
            matCache.set(p.material.name + li, m);
          }
          const g = p.geometry.clone();
          g.applyMatrix4(p.matrix);
          const im = new THREE.InstancedMesh(g, m, MAX);
          im.count = 0;
          im.frustumCulled = false;
          im.castShadow = false;
          im.receiveShadow = true;
          im.name = 'gl7CypModel' + li + '_' + m.name;
          scene.add(im);
          if (li === 1)
            mshadow.push(shadowProxy(g, m, 'gl7CypShadow_' + m.name));
          if (/needle/i.test(m.name))
            im.instanceColor = new THREE.InstancedBufferAttribute(
              new Float32Array(MAX * 3).fill(1),
              3,
            );
          return im;
        });
        dirty = true;
      }),
  );
  // ---------- the user's live oak (gallery forest): LOD0 / LOD1 pools, scaled from the model's own height
  const olods = [null, null];
  let oakH = 1;
  ['everglades/live_oak.glb', 'everglades/live_oak_lod1.glb'].forEach((f, li) =>
    loadModel(f).then((sc) => {
      if (!sc) return;
      if (!li) oakH = sc.userData.box.max.y - sc.userData.box.min.y || 1;
      if (!li) oakFoot = trunkFoot(partsOf(sc), /bark/i);
      olods[li] = partsOf(sc).map((p) => {
        const m = p.material.clone();
        const leaf = /leaf/i.test(m.name);
        m.transparent = false;
        m.depthWrite = true;
        m.alphaTest = leaf ? 0.5 : 0;
        m.side = leaf ? THREE.DoubleSide : THREE.FrontSide;
        m.roughness = leaf ? 0.78 : 0.95;
        m.metalness = 0;
        if (m.map) m.map.anisotropy = 16;
        if (leaf) {
          // live oak: small dark glossy leaves, a little deeper green than the library's spring oak
          m.color.setRGB(0.78, 0.9, 0.62);
          sway(m);
        }
        lodFade(m, li);
        const g = p.geometry.clone();
        g.applyMatrix4(p.matrix);
        const im = new THREE.InstancedMesh(g, m, MAX);
        im.count = 0;
        im.frustumCulled = false;
        im.castShadow = false;
        im.receiveShadow = true;
        im.name = 'gl7Oak' + li + '_' + m.name;
        if (li === 1) oshadow.push(shadowProxy(g, m, 'gl7OakShadow_' + m.name));
        if (leaf)
          im.instanceColor = new THREE.InstancedBufferAttribute(
            new Float32Array(MAX * 3).fill(1),
            3,
          );
        scene.add(im);
        return im;
      });
      dirty = true;
    }),
  );
  // ---------- layout: domes (round, tallest in the middle) and strands (along sloughs)
  const cells = new Map(),
    all = [];
  function gen(ci, cj) {
    const out = [],
      x0 = ci * CELL,
      z0 = cj * CELL;
    if (!G.inGlades(x0 + CELL / 2, z0 + CELL / 2)) return out;
    const nd =
      hash2(ci, cj, 1) < 0.55 ? 1 + (hash2(ci, cj, 2) < 0.3 ? 1 : 0) : 0;
    for (let d = 0; d < nd; d++) {
      const cx = x0 + 40 + hash2(ci, cj, 3 + d) * (CELL - 80),
        cz = z0 + 40 + hash2(cj, ci, 5 + d) * (CELL - 80);
      if (
        G.isWater(cx, cz) ||
        !G.wetLayer(cx, cz) ||
        G.roadDist(cx, cz, 120) < 45
      )
        continue;
      const Rd = 22 + hash2(ci, d, cj) * 38,
        Hm = 17 + hash2(d, ci, cj) * 9,
        sp = 5.2;
      for (let gx = -Rd; gx <= Rd; gx += sp)
        for (let gz = -Rd; gz <= Rd; gz += sp) {
          const jx = gx + (hash2(gx * 7 + ci, gz * 5 + cj, 9) - 0.5) * sp * 0.9,
            jz = gz + (hash2(gz * 3 + cj, gx * 11 + ci, 10) - 0.5) * sp * 0.9;
          const rr =
            Math.hypot(jx, jz) /
            (Rd * (0.85 + 0.3 * vnoise((cx + jx) / 18, (cz + jz) / 18)));
          if (rr > 1) continue;
          const x = cx + jx,
            z = cz + jz;
          if (G.isWater(x, z) || G.roadDist(x, z, 20) < 9) continue;
          out.push(
            tree(
              x,
              z,
              Hm * (1 - rr * rr * 0.62) * (0.85 + hash2(x, z, 4) * 0.3),
            ),
          );
        }
    }
    if (GALLERY) gallery(ci, cj, out);
    // strands: single trees and pairs along the banks of the sloughs (land next to water)
    for (let k = 0; k < 14; k++) {
      const x = x0 + hash2(ci, cj, 40 + k) * CELL,
        z = z0 + hash2(cj, ci, 60 + k) * CELL;
      if (G.isWater(x, z) || hash2(ci, k, cj) > 0.55) continue;
      if (G.waterRing(x, z, 10) < 2 || G.roadDist(x, z, 20) < 9) continue;
      out.push(tree(x, z, 12 + hash2(k, cj, ci) * 10));
      if (hash2(k, ci, cj) < 0.4) {
        const a = hash2(cj, k, 3) * 6.28;
        out.push(
          tree(
            x + Math.cos(a) * 4.5,
            z + Math.sin(a) * 4.5,
            10 + hash2(ci, cj, k) * 8,
          ),
        );
      }
    }
    return out;
  }
  // gallery forest: every land point of a 5 m lattice within ~13 m of open glades water gets a tree (minus gaps from
  // noise); the first row is cypress, the rows behind mix in live oaks. A few cypress stand in the shallows.
  // The water test runs once per cell on a 2.5 m bitmap (with a 16 m margin), the rings read the bitmap.
  const GB = 2.5,
    GM = 16,
    GN = Math.ceil((CELL + GM * 2) / GB),
    gWet = new Uint8Array(GN * GN);
  function wetAt(x0, z0, x, z) {
    const i = Math.round((x - x0 + GM) / GB),
      j = Math.round((z - z0 + GM) / GB);
    if (i < 0 || j < 0 || i >= GN || j >= GN) return G.isWater(x, z) ? 1 : 0;
    return gWet[j * GN + i];
  }
  function ringWet(x0, z0, x, z, r, n) {
    let w = 0;
    for (let a = 0; a < n; a++) {
      const an = (a / n) * Math.PI * 2;
      w += wetAt(x0, z0, x + Math.cos(an) * r, z + Math.sin(an) * r);
    }
    return w;
  }
  function gallery(ci, cj, out) {
    const x0 = ci * CELL,
      z0 = cj * CELL,
      SP = 5.2;
    let any = 0;
    for (let j = 0; j < GN; j++)
      for (let i = 0; i < GN; i++) {
        const v = G.isWater(x0 - GM + i * GB, z0 - GM + j * GB) ? 1 : 0;
        gWet[j * GN + i] = v;
        any += v;
      }
    if (!any) return;
    for (let gz = 0; gz < CELL; gz += SP)
      for (let gx = 0; gx < CELL; gx += SP) {
        const x =
            x0 + gx + (hash2(gx + ci * 31, gz + cj * 17, 21) - 0.5) * SP * 0.8,
          z =
            z0 + gz + (hash2(gz + cj * 13, gx + ci * 29, 22) - 0.5) * SP * 0.8;
        const wet = wetAt(x0, z0, x, z);
        const near = ringWet(x0, z0, x, z, 4.5, 8);
        if (wet) {
          // cypress in the shallows: only right at the bank (land within 5 m), sparse
          if (near > 5 || hash2(x, z, 23) > 0.14 || !G.inGlades(x, z)) continue;
          out.push(tree(x, z, 15 + hash2(z, x, 24) * 8));
          continue;
        }
        const mid = near ? 0 : ringWet(x0, z0, x, z, 9, 10),
          far = near || mid ? 0 : ringWet(x0, z0, x, z, 14, 12);
        if (!near && !mid && !far) continue;
        const gap = vnoise(x / 23 + 5.3, z / 23 - 1.7);
        if (gap < 0.22 || !G.inGlades(x, z)) continue;
        const row = near ? 0 : mid ? 1 : 2;
        if (hash2(x, z, 25) > [0.75, 0.6, 0.35][row]) continue;
        if (G.roadDist(x, z, 20) < 10) continue;
        const oak = hash2(z, x, 26) < [0.35, 0.7, 0.75][row]; // broad live oaks behind a cypress fringe
        const H = oak ? 14 + hash2(x, z, 27) * 8 : 16 + hash2(x, z, 28) * 10;
        const t = tree(x, z, H);
        if (oak) t.kind = 'oak';
        out.push(t);
      }
  }
  function tree(x, z, H) {
    const v = hash2(x * 3.1, z * 1.7, 2),
      sh = (hash2(x, z, 7) * SH) | 0,
      rust = hash2(z, x, 8) < 0.07;
    const tint = rust
      ? [1.25, 0.72, 0.42]
      : [1.08 + v * 0.25, 1.18 + v * 0.12, 0.9 + v * 0.12];
    const tint2 = rust
      ? [1.2, 0.8, 0.5]
      : [0.92 + v * 0.16, 0.96 + v * 0.08, 0.9 + v * 0.1];
    return {
      x,
      z,
      y: G.ground(x, z) - 0.25,
      H,
      sh,
      h: hash2(x, z, 11) * 6.28,
      w: 0.8 + hash2(z, x, 12) * 0.35,
      tint,
      tint2,
      kind: 'cypress',
    };
  }
  const _m = new THREE.Matrix4(),
    _q = new THREE.Quaternion(),
    _s = new THREE.Vector3(),
    _p = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0);
  const stats = { trees: 0, near: 0, cells: 0 };
  let lastX = 1e9,
    lastZ = 1e9,
    dirty = false;
  // view test for the instance rebuild: a frustum a little wider than the camera's (the rebuild also runs when the
  // view turns), trees close by are always kept
  const _cull = new THREE.PerspectiveCamera(),
    _fr = new THREE.Frustum(),
    _pm = new THREE.Matrix4(),
    _sph = new THREE.Sphere(),
    _dir = new THREE.Vector3(),
    lastDir = new THREE.Vector3(0, 0, 0);
  function setFrustum() {
    const c = game.camera;
    if (!c?.isPerspectiveCamera) return false;
    _cull.fov = Math.min(170, c.fov + 28);
    _cull.aspect = c.aspect;
    _cull.near = c.near;
    _cull.far = c.far;
    _cull.updateProjectionMatrix();
    _pm.multiplyMatrices(_cull.projectionMatrix, c.matrixWorldInverse);
    _fr.setFromProjectionMatrix(_pm);
    c.getWorldDirection(lastDir);
    return true;
  }
  function seen(t, d, useFr) {
    if (!useFr || d < 25) return true;
    _sph.center.set(t.x, t.y + t.H * 0.5, t.z);
    _sph.radius = t.H * 0.6 + 4;
    return _fr.intersectsSphere(_sph);
  }
  function putModel(pools, i, t, k, yOff) {
    _q.setFromAxisAngle(UP, t.h);
    _s.set(k * t.w, k, k * t.w);
    _p.set(t.x, t.y + yOff, t.z);
    _m.compose(_p, _q, _s);
    for (const im of pools) {
      _m.toArray(im.instanceMatrix.array, i * 16);
      if (im.instanceColor) im.instanceColor.array.set(t.tint2, i * 3);
    }
  }
  function finish(pools, n) {
    if (!pools) return;
    for (const im of pools) {
      im.count = n;
      im.instanceMatrix.clearUpdateRanges();
      im.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16);
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) {
        im.instanceColor.clearUpdateRanges();
        im.instanceColor.addUpdateRange(0, Math.max(1, n) * 3);
        im.instanceColor.needsUpdate = true;
      }
    }
  }
  // (Nov 21) the observation tower (tower.js, its spot found a few seconds in): no cypress within 8 m (oak 11 m) of its
  // footprint (they grew through the lookout) and none in a 60 degree wedge out to 40 m toward the open water it faces,
  // so the lookout has its view. ?towerclear=0 = old.
  const TOWER_CLEAR = !/[?&]towerclear=0\b/.test(
    globalThis.location?.search || '',
  );
  let towerSeen = false;
  function towerKeep(t, S) {
    const dx = t.x - S.x,
      dz = t.z - S.z,
      d = Math.hypot(dx, dz);
    if (d < (t.kind === 'oak' ? 11 : 8)) return true; // (a live oak's crown reaches ~3 m farther out than a cypress's)
    if (d > 40) return false;
    const da = Math.atan2(
      Math.sin(Math.atan2(dx, dz) - S.heading),
      Math.cos(Math.atan2(dx, dz) - S.heading),
    );
    return Math.abs(da) < Math.PI / 6 + Math.atan(3 / d); // (a crown's half width past the wedge edge)
  }
  function rebuild(cam) {
    const TS = TOWER_CLEAR ? game.everglades?.parts?.tower?.spot : null,
      keepOn = !!TS?.found;
    const cnt = lods.map(() => new Array(SH).fill(0)),
      mc = [0, 0],
      oc = [0, 0],
      sc = [0, 0];
    const useFr = setFrustum();
    all.length = 0;
    let nn = 0;
    for (const c of cells.values())
      for (const t of c) {
        if (keepOn && towerKeep(t, TS)) continue;
        if (planeClear(t)) continue;
        all.push(t);
        const d = Math.hypot(t.x - cam.x, t.z - cam.z);
        const oak = t.kind === 'oak' && olods[0] && olods[1] && d < OAK_MID;
        const model = !oak && mlods[0] && mlods[1] && d < MID;
        // shadow proxies: every tree close by, in view or not (its shadow can fall into view)
        if (d < SHADOW_R && (oak || model)) {
          const pools = oak ? oshadow : mshadow,
            k = oak ? 1 : 0;
          if (pools.length && sc[k] < MAX) {
            putModel(
              pools,
              sc[k],
              t,
              t.H / (oak ? oakH : MODEL_H),
              oak ? 0.15 : 0.2,
            );
            sc[k]++;
          }
        }
        if (!seen(t, d, useFr)) continue;
        if (oak || model) {
          const pools = oak ? olods : mlods,
            cnts = oak ? oc : mc,
            k = t.H / (oak ? oakH : MODEL_H),
            yOff = oak ? 0.15 : 0.2;
          // near pool to NEAR (+ slack), mid pool from the fade band (- slack): the shader picks per pixel
          if (d < NEAR + SLACK && cnts[0] < MAX) {
            putModel(pools[0], cnts[0], t, k, yOff);
            cnts[0]++;
            if (!oak) nn++;
          }
          if (d >= NEAR - FADE - SLACK && cnts[1] < MAX) {
            putModel(pools[1], cnts[1], t, k, yOff);
            cnts[1]++;
          }
          continue;
        }
        const M = meshes[1][t.sh],
          i = cnt[1][t.sh];
        if (i >= MAX) continue;
        _q.setFromAxisAngle(UP, t.h);
        _s.set(t.H * t.w, t.H, t.H * t.w);
        _p.set(t.x, t.y, t.z);
        _m.compose(_p, _q, _s);
        _m.toArray(M.w.instanceMatrix.array, i * 16);
        _m.toArray(M.f.instanceMatrix.array, i * 16);
        M.f.instanceColor.array.set(t.tint, i * 3);
        cnt[1][t.sh]++;
      }
    meshes.forEach((L, li) =>
      L.forEach((M, i) => {
        finish([M.w, M.f], cnt[li][i]);
      }),
    );
    olods.forEach((L, li) => finish(L, oc[li]));
    mlods.forEach((L, li) => finish(L, mc[li]));
    finish(mshadow, sc[0]);
    finish(oshadow, sc[1]);
    stats.oaks = oc[0] + oc[1];
    stats.trees = all.length;
    stats.near = nn;
    stats.mid = mc[1];
    stats.shadow = sc[0] + sc[1];
    lastX = cam.x;
    lastZ = cam.z;
  }
  // ---------- trunk colliders near the player (a fixed pool moved around)
  const pool = [];
  const poolCols = [];
  let colT = 0;
  function colliders(p) {
    const W = game.world,
      RP = game.RAPIER;
    if (!W || !RP) return;
    if (!pool.length)
      for (let i = 0; i < COLS; i++) {
        try {
          const b = W.createRigidBody(
            RP.RigidBodyDesc.fixed().setTranslation(0, -500 - i, 0),
          );
          const c = W.createCollider(RP.ColliderDesc.cylinder(2.5, 0.35), b);
          pool.push(b);
          poolCols.push(c);
        } catch (e) {
          return;
        }
      }
    const near = all
      .filter((t) => Math.abs(t.x - p.x) < 60 && Math.abs(t.z - p.z) < 60)
      .sort(
        (a, b) =>
          (a.x - p.x) ** 2 +
          (a.z - p.z) ** 2 -
          (b.x - p.x) ** 2 -
          (b.z - p.z) ** 2,
      );
    for (let i = 0; i < COLS; i++) {
      const t = near[i];
      try {
        if (!t) {
          pool[i].setTranslation({ x: 0, y: -500 - i, z: 0 }, true);
          continue;
        }
        const at = trunkAt(t);
        poolCols[i].setRadius(at.r);
        pool[i].setTranslation({ x: at.x, y: t.y + 2.5, z: at.z }, true);
      } catch (e) {
        /* */
      }
    }
  }
  // the drawn model trunk of tree t (putModel's transform: scale k * w across, yaw h): its center and radius
  const _tr = { x: 0, z: 0, r: 0.35 };
  function trunkAt(t) {
    const oak = t.kind === 'oak';
    const foot = oak ? oakFoot : cypFoot;
    _tr.x = t.x;
    _tr.z = t.z;
    _tr.r = 0.35;
    if (!foot) return _tr;
    const k = t.H / (oak ? oakH : MODEL_H);
    const sx = k * t.w;
    const c = Math.cos(t.h);
    const sn = Math.sin(t.h);
    _tr.x = t.x + (foot.x * c + foot.z * sn) * sx;
    _tr.z = t.z + (-foot.x * sn + foot.z * c) * sx;
    _tr.r = Math.min(1.6, Math.max(0.2, foot.r * sx));
    return _tr;
  }
  let scanT = 0;
  function update(dt, cam, active, player) {
    uT.value += dt;
    if (
      !towerSeen &&
      TOWER_CLEAR &&
      game.everglades?.parts?.tower?.spot?.found
    ) {
      towerSeen = true;
      dirty = true; // the tower's keep-out takes effect
    }
    if ((colT -= dt) <= 0 && active && player) {
      colT = 0.7;
      colliders(player);
    }
    // the view turned past the culling margin: rebuild now (cheap: a loop over the streamed trees)
    if (active && game.camera && all.length) {
      game.camera.getWorldDirection(_dir);
      if (_dir.dot(lastDir) < 0.985) rebuild(cam);
    }
    if ((scanT -= dt) > 0) return;
    scanT = 0.5;
    if (!active) {
      if (cells.size) {
        cells.clear();
        dirty = true;
      }
    } else {
      const ci0 = Math.floor(cam.x / CELL),
        cj0 = Math.floor(cam.z / CELL),
        rc = Math.ceil(R / CELL);
      let built = 0;
      for (const k of cells.keys()) {
        const [i, j] = k.split(',').map(Number);
        if (
          Math.hypot((i + 0.5) * CELL - cam.x, (j + 0.5) * CELL - cam.z) >
          R + 200
        ) {
          cells.delete(k);
          dirty = true;
        }
      }
      for (let dj = -rc; dj <= rc && built < 3; dj++)
        for (let di = -rc; di <= rc && built < 3; di++) {
          const ci = ci0 + di,
            cj = cj0 + dj,
            k = ci + ',' + cj;
          if (
            cells.has(k) ||
            Math.hypot((ci + 0.5) * CELL - cam.x, (cj + 0.5) * CELL - cam.z) > R
          )
            continue;
          cells.set(k, gen(ci, cj));
          built++;
          dirty = true;
        }
      stats.cells = cells.size;
    }
    if (dirty || Math.hypot(cam.x - lastX, cam.z - lastZ) > SLACK * 0.8) {
      dirty = false;
      rebuild(cam);
    }
  }
  function treesNear(x, z, r) {
    const out = [];
    for (const t of all)
      if ((t.x - x) ** 2 + (t.z - z) ** 2 < r * r) out.push(t);
    return out;
  }
  return { update, stats, treesNear, meshes };
}

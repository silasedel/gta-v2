// Instanced vegetation fields with three LODs and dithered cross-fades (no visible pop):
//   LOD0 full geometry (near), LOD1 simplified geometry (mid), LOD2 baked impostor (2 crossed cards with a rendered image of the plant, far).
// createVegField(renderer, kind, items, opts) -> { group, update(camera), stats(), dispose() }
//   items: [{ x, y, z, ry, s }] ; opts: { variants: 4, dist: [d0, d1, d2], seed, shadows: true }
// Instances are re-bucketed by camera distance (with overlapping fade bands) when the camera moves; draw calls per field are
// variants x (2 + 2 + 1) at most, and only buckets with instances are drawn.
import * as THREE from 'three';
import { buildGeometry, KIND_TYPE } from './index.js';
import { makeVegMaterial, vegUniforms } from './materials.js';

const DEF_DIST = {
  palm: [45, 160, 900],
  tree: [55, 190, 1100],
  shrub: [28, 90, 260],
};

// bake an impostor: V orthographic views around the plant's own vertical axis (azimuth k * 360 / V), side by side in one RGBA
// texture, framed on the trunk base so every view shares one pivot. The impostor is a single camera-facing quad that shows the
// view nearest to the true viewing azimuth (dithered blend of the two nearest), so a leaning palm or a lopsided crown projects
// where the real mesh projects: no doubled crown or flat slab from crossed cards, no shape jump at the mesh <-> impostor swap.
const _bakeCache = new Map();
let _bakeMats = null;
export function bakeImpostor(
  renderer,
  kind,
  seed,
  geo,
  bark,
  leaf,
  S = 256,
  V = 8,
) {
  const key = kind + ':' + seed + ':' + S + ':' + V;
  if (_bakeCache.has(key)) return _bakeCache.get(key);
  const bb = new THREE.Box3();
  if (geo.parts) {
    bb.makeEmpty();
    for (const pt of geo.parts) {
      pt.geometry.computeBoundingBox();
      bb.union(pt.geometry.boundingBox);
    }
  } // library models (models.js): own geometry + bake material per part
  else {
    geo.leaf.computeBoundingBox();
    geo.bark.computeBoundingBox();
    bb.copy(geo.leaf.boundingBox);
    if (geo.bark.index && geo.bark.index.count) bb.union(geo.bark.boundingBox);
  }
  const R =
    Math.max(
      0.5,
      Math.hypot(
        Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)),
        Math.max(Math.abs(bb.min.z), Math.abs(bb.max.z)),
      ),
    ) * 1.02;
  const y0 = Math.min(0, bb.min.y),
    hgt = (bb.max.y - y0) * 1.02;
  const rh = Math.min(1024, Math.max(32, Math.round((S * hgt) / (2 * R))));
  const rt = new THREE.WebGLRenderTarget(S * V, rh, {
    samples: 4,
    colorSpace: THREE.NoColorSpace,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI * 0.95));
  // bake with neutral materials: no lean, no wind sway, no per-instance tint / wear (the impostor material applies those per instance,
  // exactly like the near mesh), so the far card is the same plant in the same pose and colour
  _bakeMats ||= {
    bark: makeVegMaterial('bark', { lean: 0, sway: 0, tint: 0, wear: 0 }).mat,
    leaf: makeVegMaterial('leaf', { lean: 0, sway: 0, tint: 0, wear: 0 }).mat,
  };
  const g = new THREE.Group();
  if (geo.parts)
    for (const pt of geo.parts) g.add(new THREE.Mesh(pt.geometry, pt.material));
  else {
    if (geo.bark.index && geo.bark.index.count)
      g.add(new THREE.Mesh(geo.bark, _bakeMats.bark));
    g.add(new THREE.Mesh(geo.leaf, _bakeMats.leaf));
  }
  scene.add(g);
  const cam = new THREE.OrthographicCamera(-R, R, y0 + hgt, y0, 0.1, 400);
  const prev = {
    rt: renderer.getRenderTarget(),
    cc: renderer.getClearColor(new THREE.Color()),
    ca: renderer.getClearAlpha(),
    sun: vegUniforms.uSunCol.value.clone(),
    as: renderer.autoClear,
  };
  vegUniforms.uSunCol.value.setRGB(0, 0, 0);
  renderer.setClearColor(0x3e5a2c, 0);
  renderer.autoClear = false;
  renderer.setRenderTarget(rt);
  renderer.clear();
  for (let v = 0; v < V; v++) {
    const a = (v / V) * Math.PI * 2;
    cam.position.set(Math.sin(a) * 100, 0, Math.cos(a) * 100);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    rt.viewport.set(v * S, 0, S, rh);
    rt.scissor.set(v * S, 0, S, rh);
    rt.scissorTest = true;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
  }
  rt.viewport.set(0, 0, rt.width, rt.height);
  rt.scissorTest = false;
  renderer.setRenderTarget(prev.rt);
  renderer.setClearColor(prev.cc, prev.ca);
  renderer.autoClear = prev.as;
  vegUniforms.uSunCol.value.copy(prev.sun);
  rt.texture.generateMipmaps = true;
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  rt.texture.userData.impostor = { views: V, R, y0, hgt };
  // geometry: one quad; position.xy = corner (-1..1, 0..1), the vertex shader turns it to face the camera around the plant's axis
  const ig = new THREE.BufferGeometry();
  ig.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  ig.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  ig.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2),
  );
  ig.setAttribute(
    'aWind',
    new THREE.Float32BufferAttribute(
      [
        Math.max(0, y0),
        0,
        0,
        Math.max(0, y0),
        0,
        0,
        y0 + hgt,
        0,
        0,
        y0 + hgt,
        0,
        0,
      ],
      3,
    ),
  ); // same bend-by-height as the mesh
  ig.setIndex([0, 1, 2, 0, 2, 3]);
  ig.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, y0 + hgt / 2, 0),
    Math.hypot(R, hgt / 2),
  );
  const out = { geometry: ig, texture: rt.texture, rt };
  _bakeCache.set(key, out);
  g.clear();
  return out;
}

// Merged library-plant fields (30 fps floor, Nov 24; ?fieldmerge=0 = old). Every set piece used to make its own instanced
// meshes for every plant model it used: at the Keys each house yard, town block and lot drew its hibiscus, coconut palm
// and live oak as separate draws holding one or two plants each (about 120 vegetation draws on the Keys drive). Fields
// of the same library model with the same LOD distances and shadow flag now share one set of instanced meshes (one draw
// per model part and LOD band for all of them), rebuilt from every member's plants when the camera moves or turns. The
// plants, their LOD bands, fades, materials and shadows are the same; only the number of draws changes.
const VEG_MERGE =
  typeof location === 'undefined' ||
  !/[?&]fieldmerge=0\b/.test(location.search);
const mergedFields = new Map(); // model key + bands + shadows -> shared entry
const _mm = new THREE.Matrix4();

function mergedEntry(root, kind, opts, fades, cast) {
  const key = opts.model.key + '|' + fades.flat().join(',') + '|' + cast;
  let E = mergedFields.get(key);
  if (E) return E;
  const L = opts.model.materials(fades[0], fades[1], fades[2]);
  const group = new THREE.Group();
  group.name = 'vegField_' + kind;
  root.add(group);
  const parts = [];
  const mk = (q, lod, castThis) => {
    const part = {
      im: null,
      lod,
      cap: 0,
      geo: q.geo,
      mat: q.mat,
      depth: q.depth,
      cast: castThis && cast,
      tris:
        (q.geo.index ? q.geo.index.count : q.geo.attributes.position.count) / 3,
    };
    growPart(group, part, 16);
    parts.push(part);
  };
  for (const q of L.near) mk(q, 0, true);
  const mid = L.mid.length
    ? L.mid
    : opts.model.materials(fades[1], null, null).near;
  for (const q of mid) mk(q, 1, true);
  if (L.imp) mk(L.imp, 2, false);
  E = {
    key,
    group,
    parts,
    members: new Set(),
    dirty: true,
    lastPos: new THREE.Vector3(1e9, 0, 0),
    lastDir: new THREE.Vector3(),
    tris: [opts.model.tris[0], opts.model.tris[1], 4],
    fades,
  };
  mergedFields.set(key, E);
  if (fieldK !== 1) applyFieldK(E);
  return E;
}

// Mid -> impostor hand-over scale for the merged fields (30 fps floor, Nov 26; src/render/floor30.v2.js): k > 1 hands the
// simplified mesh over to the impostor k times sooner (the near mesh and the far end stay). k = 1 is the normal look.
let fieldK = 1;
const vegFade = (m) => m?.userData?.veg?.u?.uFade;
function applyFieldK(E) {
  const [, f1, f2] = E.fades;
  for (const p of E.parts) {
    const u = vegFade(p.mat);
    if (!u) continue;
    if (p.lod === 1) {
      u.value.z = f1[2] / fieldK;
      u.value.w = f1[3] / fieldK;
    } else if (p.lod === 2) {
      u.value.x = f2[0] / fieldK;
      u.value.y = f2[1] / fieldK;
    }
  }
  E.dirty = true;
}
export function setFieldLodScale(k) {
  if (FIELD_LOD_OFF) k = 1;
  k = Math.max(1, Math.min(2, +k || 1));
  if (Math.abs(k - fieldK) < 0.01) return;
  fieldK = k;
  for (const E of mergedFields.values()) applyFieldK(E);
}
const FIELD_LOD_OFF =
  typeof location !== 'undefined' && /[?&]fieldlod=0\b/.test(location.search);

function growPart(group, part, cap) {
  const im = new THREE.InstancedMesh(part.geo, part.mat, cap);
  im.count = 0;
  im.visible = false;
  im.frustumCulled = false;
  im.castShadow = part.cast;
  im.receiveShadow = true;
  im.customDepthMaterial = part.depth;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (part.im) {
    group.remove(part.im);
    part.im.dispose();
  }
  group.add(im);
  part.im = im;
  part.cap = cap;
}

// a member's plants are drawn only while its own group is in the scene and every ancestor is visible
function memberShown(g) {
  let o = g;
  while (o) {
    if (!o.visible) return false;
    if (!o.parent) return o.isScene === true;
    o = o.parent;
  }
  return false;
}

const _frM = new THREE.Frustum();
const _pmM = new THREE.Matrix4();
const _sphM = new THREE.Sphere();
const _dirM = new THREE.Vector3();

function rebuildMerged(E, camera, force) {
  camera.getWorldDirection(_dirM);
  if (
    !force &&
    !E.dirty &&
    camera.position.distanceToSquared(E.lastPos) < 1 &&
    _dirM.dot(E.lastDir) > 0.9995
  )
    return;
  E.dirty = false;
  E.lastPos.copy(camera.position);
  E.lastDir.copy(_dirM);
  camera.updateMatrixWorld();
  _pmM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frM.setFromProjectionMatrix(_pmM);
  // pass 1: which plants go to which LOD band (same rules as an own field)
  const picks = [[], [], []];
  const d1k = 1 / fieldK;
  const cx = camera.position.x;
  const cz = camera.position.z;
  for (const M of E.members) {
    M.counts = [0, 0, 0];
    // a whole member out of range or out of view: skip its plants without testing each one
    const mdx = M.cx - cx;
    const mdz = M.cz - cz;
    const md = Math.sqrt(mdx * mdx + mdz * mdz);
    const local = isIdentity(M.group.matrixWorld);
    if (local && md - M.r > M.d2) continue;
    if (local && md - M.r > 15) {
      _sphM.center.set(M.cx, M.cy, M.cz);
      _sphM.radius = M.r + M.radius * 2;
      if (!_frM.intersectsSphere(_sphM)) continue;
    }
    if (!memberShown(M.group)) continue;
    M.group.updateWorldMatrix(true, false);
    const W = M.group.matrixWorld;
    const moved = !isIdentity(W);
    const { items, mats4 } = M;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const dx = it.x - camera.position.x;
      const dz = it.z - camera.position.z;
      const dy = (it.y ?? 0) - camera.position.y;
      const d = Math.sqrt(dx * dx + dz * dz + dy * dy);
      if (d > M.d2) continue;
      _sphM.center.set(it.x, (it.y ?? 0) + M.radius * 0.6, it.z);
      _sphM.radius = M.radius * (it.s ?? 1) * 1.4;
      if (d > 15 && !_frM.intersectsSphere(_sphM)) continue;
      let m = mats4[i];
      if (moved) m = _mm.multiplyMatrices(W, m).clone();
      if (d < M.d0) {
        picks[0].push(m);
        M.counts[0]++;
      }
      if (d > M.d0 - M.b0 && d < M.d1 * d1k) {
        picks[1].push(m);
        M.counts[1]++;
      }
      if (d > (M.d1 - M.b1) * d1k) {
        picks[2].push(m);
        M.counts[2]++;
      }
    }
  }
  // pass 2: fill the shared meshes
  for (const p of E.parts) {
    const list = picks[p.lod];
    if (list.length > p.cap) {
      let c = p.cap;
      while (c < list.length) c *= 2;
      growPart(E.group, p, c);
    }
    const A = p.im.instanceMatrix.array;
    for (let i = 0; i < list.length; i++) A.set(list[i].elements, i * 16);
    p.im.count = list.length;
    p.im.visible = list.length > 0;
    p.im.instanceMatrix.clearUpdateRanges();
    p.im.instanceMatrix.addUpdateRange(0, Math.max(16, list.length * 16));
    p.im.instanceMatrix.needsUpdate = true;
  }
}

function isIdentity(m) {
  const e = m.elements;
  return (
    e[0] === 1 &&
    e[5] === 1 &&
    e[10] === 1 &&
    e[15] === 1 &&
    e[1] === 0 &&
    e[2] === 0 &&
    e[4] === 0 &&
    e[6] === 0 &&
    e[8] === 0 &&
    e[9] === 0 &&
    e[12] === 0 &&
    e[13] === 0 &&
    e[14] === 0
  );
}

// the vegetation updater counts frames for the merged fields (once per frame, before the fields update)
let fieldFrame = 0;
export function beginFieldFrame() {
  fieldFrame++;
}

export function vegMergeStats() {
  let members = 0;
  let draws = 0;
  for (const E of mergedFields.values()) {
    members += E.members.size;
    for (const p of E.parts) if (p.im.count) draws++;
  }
  return { on: VEG_MERGE, shared: mergedFields.size, members, draws };
}

export function createVegField(renderer, kind, items, opts = {}) {
  const type = KIND_TYPE[kind] || 'shrub',
    [d0, d1, d2] = opts.dist || DEF_DIST[type],
    b0 = Math.max(4, d0 * 0.18),
    b1 = Math.max(8, d1 * 0.15),
    b2 = d2 * 0.1;
  if (VEG_MERGE && opts.model && opts.mergeRoot) {
    return createMergedMember(kind, items, opts, type, [d0, d1, d2]);
  }
  const nV = opts.model ? 1 : (opts.variants ?? 4),
    seed = opts.seed ?? 1,
    group = new THREE.Group();
  group.name = 'vegField_' + kind;
  const fades = [
    [0, 0, d0 - b0, d0],
    [d0 - b0, d0, d1 - b1, d1],
    [d1 - b1, d1, d2 - b2, d2],
  ];
  const mats = fades.map((f, l) =>
    l < 2
      ? {
          bark: makeVegMaterial('bark', { fade: f, lean: 0.006, sway: 0.0035 }),
          leaf: makeVegMaterial('leaf', { fade: f, lean: 0.006, sway: 0.0035 }),
        }
      : null,
  );
  const variants = [],
    bakeM = { bark: makeVegMaterial('bark'), leaf: makeVegMaterial('leaf') };
  if (opts.model) {
    // library model (models.js): its own near / mid meshes and baked impostor, same bands and update loop
    const L = opts.model.materials(fades[0], fades[1], fades[2]),
      parts = [];
    const mk = (q, lod, cast) => {
      const im = new THREE.InstancedMesh(
        q.geo,
        q.mat,
        Math.max(16, items.length),
      );
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = cast && opts.shadows !== false;
      im.receiveShadow = true;
      im.customDepthMaterial = q.depth;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(im);
      parts.push({
        im,
        lod,
        tris:
          (q.geo.index ? q.geo.index.count : q.geo.attributes.position.count) /
          3,
      });
    };
    for (const q of L.near) mk(q, 0, true);
    for (const q of L.mid.length
      ? L.mid
      : opts.model.materials(fades[1], null, null).near)
      mk(q, 1, true); // no lod1 file: the near mesh in the mid band
    if (L.imp) mk(L.imp, 2, false);
    variants.push({ parts, tris: [opts.model.tris[0], opts.model.tris[1], 4] });
  }
  for (let v = 0; v < (opts.model ? 0 : nV); v++) {
    const vs = seed * 31 + v * 7 + 1,
      g0 = buildGeometry(kind, { seed: vs, lod: 0, ...opts.build }),
      g1 =
        type === 'palm'
          ? buildGeometry(kind, { seed: vs, lod: 1, ...opts.build })
          : g0; // trees / shrubs: lod 1 is a different branch layout, so the mid band keeps the full mesh (no shape pop); palms share the crown across LODs
    const imp = bakeImpostor(
        renderer,
        kind,
        vs,
        g0,
        bakeM.bark.mat,
        bakeM.leaf.mat,
      ),
      impMat = makeVegMaterial('imp', {
        map: imp.texture,
        fade: fades[2],
        lean: 0.006,
        sway: 0.0035,
        alphaTest: 0.5,
        transl: 0.5,
      });
    const parts = [];
    const mk = (geo, m, lod, cast) => {
      if (!geo.index || !geo.index.count) return;
      const im = new THREE.InstancedMesh(
        geo,
        m.mat,
        Math.max(16, items.length),
      );
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = cast && opts.shadows !== false;
      im.receiveShadow = true;
      im.customDepthMaterial = m.depth;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(im);
      parts.push({ im, lod, tris: geo.index.count / 3 });
    };
    mk(g0.bark, mats[0].bark, 0, true);
    mk(g0.leaf, mats[0].leaf, 0, true);
    mk(g1.bark, mats[1].bark, 1, true);
    mk(g1.leaf, mats[1].leaf, 1, true);
    mk(imp.geometry, impMat, 2, false);
    variants.push({ parts, tris: [g0.tris, g1.tris, 4] });
  }
  // per-item matrices (scale and yaw), variant from a position hash
  const mats4 = items.map((it) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(it.x, it.y ?? 0, it.z),
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        it.ry ?? 0,
      ),
      new THREE.Vector3().setScalar(it.s ?? 1),
    ),
  );
  const varOf = items.map(
    (it) => Math.abs(Math.floor(it.x * 12.9898 + it.z * 78.233)) % nV,
  );
  const last = new THREE.Vector3(1e9, 0, 0),
    frustum = new THREE.Frustum(),
    pm = new THREE.Matrix4(),
    sph = new THREE.Sphere();
  const radius = type === 'palm' ? 7 : type === 'tree' ? 10 : 2.5;
  let counts = [0, 0, 0];
  function update(camera, force = false) {
    camera.updateMatrixWorld();
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm);
    if (
      !force &&
      camera.position.distanceToSquared(last) < 1 &&
      !update.dirtyView
    )
      return;
    last.copy(camera.position);
    for (const V of variants) for (const p of V.parts) p.im.count = 0;
    counts = [0, 0, 0];
    for (let i = 0; i < items.length; i++) {
      const it = items[i],
        dx = it.x - camera.position.x,
        dz = it.z - camera.position.z,
        dy = (it.y ?? 0) - camera.position.y,
        d = Math.sqrt(dx * dx + dz * dz + dy * dy);
      if (d > d2) continue;
      sph.center.set(it.x, (it.y ?? 0) + radius * 0.6, it.z);
      sph.radius = radius * (it.s ?? 1) * 1.4;
      if (d > 15 && !frustum.intersectsSphere(sph)) continue;
      const V = variants[varOf[i]];
      const inL = [d < d0, d > d0 - b0 && d < d1, d > d1 - b1];
      for (const p of V.parts)
        if (inL[p.lod]) {
          p.im.setMatrixAt(p.im.count++, mats4[i]);
        }
      for (let l = 0; l < 3; l++) if (inL[l]) counts[l]++;
    }
    for (const V of variants)
      for (const p of V.parts) {
        p.im.instanceMatrix.needsUpdate = true;
        p.im.visible = p.im.count > 0;
      }
  }
  update.dirtyView = true;
  function stats() {
    let draws = 0,
      tris = 0;
    const lodTris = [0, 0, 0];
    for (const V of variants)
      for (const p of V.parts)
        if (p.im.count) {
          draws++;
          tris += p.im.count * p.tris;
          lodTris[p.lod] += p.im.count * p.tris;
        }
    return {
      kind,
      items: items.length,
      instancesPerLOD: counts.slice(),
      drawCalls: draws,
      tris,
      lodTris,
      trisPerPlant: variants.map((v) => v.tris),
      dist: [d0, d1, d2],
    };
  }
  function dispose() {
    for (const V of variants)
      for (const p of V.parts) {
        p.im.dispose();
      }
    group.clear();
  }
  return { group, update, stats, dispose, variants, items, mats4 }; // items / mats4: vegGround.v2.js grounds or drops items in place (then update.dirtyView)
}

// a field whose plants are drawn by a shared merged entry (see VEG_MERGE above). Same API as an own field.
function createMergedMember(kind, items, opts, type, [d0, d1, d2]) {
  const b0 = Math.max(4, d0 * 0.18);
  const b1 = Math.max(8, d1 * 0.15);
  const b2 = d2 * 0.1;
  const fades = [
    [0, 0, d0 - b0, d0],
    [d0 - b0, d0, d1 - b1, d1],
    [d1 - b1, d1, d2 - b2, d2],
  ];
  const cast = opts.shadows !== false;
  const E = mergedEntry(opts.mergeRoot, kind, opts, fades, cast);
  const group = new THREE.Group();
  group.name = 'vegField_' + kind;
  const mats4 = items.map((it) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(it.x, it.y ?? 0, it.z),
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        it.ry ?? 0,
      ),
      new THREE.Vector3().setScalar(it.s ?? 1),
    ),
  );
  const M = {
    group,
    items,
    mats4,
    d0,
    d1,
    d2,
    b0,
    b1,
    radius: type === 'palm' ? 7 : type === 'tree' ? 10 : 2.5,
    counts: [0, 0, 0],
    phase: (Math.random() * 8) | 0,
    ...memberBounds(items),
  };
  E.members.add(M);
  E.dirty = true;
  function update(camera, force = false) {
    // vegGround.v2.js grounds, moves or drops plants in mats4 and raises dirtyView
    if (update.dirtyView) {
      update.dirtyView = false;
      E.dirty = true;
    }
    // a member that was hidden or shown (its set piece toggled) changes what the entry draws (checked every 8th frame)
    if (force || ((fieldFrame + M.phase) & 7) === 0) {
      const shown = memberShown(group);
      if (shown !== M.shown) {
        M.shown = shown;
        E.dirty = true;
      }
    }
    // every member of an entry calls this each frame: the entry decides once per frame
    if (!force && !E.dirty && E.frame === fieldFrame) return;
    E.frame = fieldFrame;
    rebuildMerged(E, camera, force);
  }
  update.dirtyView = true;
  function stats() {
    let tris = 0;
    const lodTris = [0, 0, 0];
    for (let l = 0; l < 3; l++) {
      lodTris[l] = M.counts[l] * E.tris[l];
      tris += lodTris[l];
    }
    return {
      kind,
      items: items.length,
      instancesPerLOD: M.counts.slice(),
      drawCalls: 0,
      merged: E.key,
      tris,
      lodTris,
      trisPerPlant: [E.tris],
      dist: [d0, d1, d2],
    };
  }
  function dispose() {
    E.members.delete(M);
    E.dirty = true;
    if (!E.members.size) {
      for (const p of E.parts) {
        p.im.count = 0;
        p.im.visible = false;
      }
    }
    group.clear();
  }
  const variants = [{ parts: E.parts, tris: E.tris }];
  return { group, update, stats, dispose, variants, items, mats4 };
}

// a circle around a member's plants (plus a margin: the ground pass may move a plant a little)
function memberBounds(items) {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  let y = 0;
  for (const it of items) {
    if (it.x < x0) x0 = it.x;
    if (it.x > x1) x1 = it.x;
    if (it.z < z0) z0 = it.z;
    if (it.z > z1) z1 = it.z;
    y += it.y ?? 0;
  }
  if (!items.length) return { cx: 0, cy: 0, cz: 0, r: 0 };
  return {
    cx: (x0 + x1) / 2,
    cy: y / items.length,
    cz: (z0 + z1) / 2,
    r: Math.hypot(x1 - x0, z1 - z0) / 2 + 10,
  };
}

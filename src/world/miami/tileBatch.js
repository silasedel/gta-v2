// Cross-tile batching of the streamed city's plain meshes (perf, Nov 19).
// Every near tile and every mid / far chunk builds one mesh per material (sidewalk, lanes, lines, decals, panels, glass,
// neon, shop signs, terrain ...). The materials are shared, so downtown drew the same ~12 materials once per tile: about
// 150 draws in the main view. Here those meshes are copied into shared BatchedMeshes per material (plus shadow flags,
// render order and attribute layout), so each material is one multi-draw per batch (a batch holds ~24 tiles' worth).
// BatchedMesh keeps per-tile frustum culling (one instance per tile mesh, tested against the camera every render).
//
// What is batched: opaque, non-shadow-casting plain meshes with identity world transforms (tile geometry is written in
// world space). Casters stay as they are, so the static sun maps see exactly the same objects; transparent meshes stay
// as they are, so their sort against other transparent objects does not change.
//
// The original meshes stay in their tile groups (raycasts, audits and dispose keep working) but are not drawn: their
// `visible` reads false while the scene renders. Code that sets `visible` on them (or on a parent group) still decides:
// the batch instance follows the original's visibility, checked once per frame before the render.
//
// Slots: each tile mesh gets a geometry range with ~25 % headroom; a freed range is reused by a later mesh that fits.
// A batch never grows or compacts (both re-upload the whole buffer: a hitch while driving); when no batch of the family
// has room, a sibling batch is made. An emptied batch restarts at the top of its buffers (or is freed if the family
// already has an empty one). New batch programs compile in the background (compileAsync); until they are ready the originals keep drawing.
// ?tilebatch=0 turns it off (before load).
//
// Memory (Nov 19): for mid / far LOD chunks (adoptG(group, { dropOriginals: true })) nothing ever reads the originals'
// vertex arrays (no raycasts, colliders or merges use LOD chunks), so once the batch draws them the originals free their
// GPU buffers and CPU arrays and are never drawn again: the batch holds the only copy. ?lodcpu=1 keeps them (A/B).
import * as THREE from 'three';

const ON = !(
  typeof location !== 'undefined' && /[?&]tilebatch=0\b/.test(location.search)
);
const MAX_VERTS_PER_MESH = 120000; // the big far facade chunks stay single meshes (no duplicate copy of 100+ MB)
const BATCH_MIN_VERTS = 1 << 14;
const BATCH_MAX_VERTS = 1 << 17; // a new batch allocates and uploads its whole buffer once: keep that step small
const MIN_BATCH_INSTANCES = 64;
const SLACK = 1.25;
const KEEP_LOD_CPU =
  typeof location !== 'undefined' && /[?&]lodcpu=1\b/.test(location.search);

// empty stand-ins keep the attribute's array type (count, itemSize and the bounds stay as they were)
const emptyLike = (arr) => new arr.constructor(0);

// frees a render-only geometry's GPU buffers and CPU arrays; the geometry must never be drawn or read again
export function dropGeometryData(g) {
  if (!g || g.userData.cpuDropped) return;
  g.dispose();
  const drop = (a) => {
    if (!a) return;
    const owner = a.isInterleavedBufferAttribute ? a.data : a;
    if (owner.array && owner.array.length) owner.array = emptyLike(owner.array);
  };
  for (const k in g.attributes) drop(g.attributes[k]);
  drop(g.index);
  g.userData.cpuDropped = true;
}

// after its first upload, a render-only static geometry needs no CPU copy (three.js uploads once; nothing reads them)
export function dropArraysAfterUpload(g) {
  // bounds first, while the arrays exist: computed later from the emptied arrays they came out NaN (tileCull's box
  // refresh; three.js "Computed min/max have NaN values")
  if (g.attributes?.position?.array?.length) {
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingSphere) g.computeBoundingSphere();
  }
  const hook = (owner) => {
    owner.onUploadCallback = function () {
      if (this.array && this.array.length) this.array = emptyLike(this.array);
    };
  };
  for (const k in g.attributes) {
    const a = g.attributes[k];
    hook(a.isInterleavedBufferAttribute ? a.data : a);
  }
  if (g.index) hook(g.index);
  g.userData.cpuAfterUpload = true;
}

const _identity = new THREE.Matrix4();
const meshBeforeRender = THREE.Mesh.prototype.onBeforeRender;
const meshAfterRender = THREE.Mesh.prototype.onAfterRender;

function noRaycast() {}

// Near tiles (Nov 20): only merged meshes over NEAR_R m in radius lose their CPU copy. Nothing reads their vertices after
// the build: colliders come from the tile data, furniture / seat probes skip meshes this big, the camera only tests set
// pieces. Small meshes (benches, props) keep theirs. ?nearcpu=1 keeps every copy (A/B).
const NEAR_DROP = !(
  typeof location !== 'undefined' && /[?&]nearcpu=1\b/.test(location.search)
);
const NEAR_R = 12;
// off until same-camera shots are taken (?preup=1 = on)
const PRE_UP =
  typeof location !== 'undefined' && /[?&]preup=1\b/.test(location.search);
function bigMesh(o) {
  const g = o.geometry;
  if (!g?.attributes?.position) return false;
  if (!g.boundingSphere) {
    if (!g.boundingBox) g.computeBoundingBox();
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  }
  return g.boundingSphere.radius > NEAR_R;
}
// an adopted near mesh whose original may be freed whole once its batch draws it (the ground mask draws its own proxy
// of some meshes with their geometry: those keep their GPU copy)
function nearDroppable(o) {
  return !o.userData.keepCpu && !o.userData.gmProxy && bigMesh(o);
}
// the geometry may already be on the GPU (the group is in the scene while its job still runs), and three.js calls the
// upload callback only when it creates a buffer, not when it updates one: dispose() drops the GPU buffers so the next
// draw creates them again (one re-upload) and the callback frees the CPU copy
function reupload(g) {
  g.dispose();
}

function attrKey(g) {
  const parts = [];
  for (const k of Object.keys(g.attributes).sort()) {
    const a = g.attributes[k];
    parts.push(
      k + a.itemSize + (a.normalized ? 'n' : '') + a.array.constructor.name,
    );
  }
  return parts.join(',') + (g.index ? '|I' : '|N');
}

function isIdentity(m) {
  const e = m.elements,
    I = _identity.elements;
  for (let i = 0; i < 16; i++) if (Math.abs(e[i] - I[i]) > 1e-6) return false;
  return true;
}

// a mesh that can be drawn from a shared batch without any visible difference
function eligible(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh)
    return false;
  if (o.type !== 'Mesh' || o.castShadow || o.children.length) return false;
  if (!(o.layers.mask & 1)) return false; // only the default layer (the shadow tagging adds its own bits later)
  if (o.userData.noBatch || o.userData.noTileBatch) return false;
  if (
    o.onBeforeRender !== meshBeforeRender ||
    o.onAfterRender !== meshAfterRender
  )
    return false;
  const m = o.material;
  if (!m || Array.isArray(m) || m.transparent || m.userData.noTileBatch)
    return false;
  if (o.userData.ownedMaterial) return false;
  const g = o.geometry;
  const pos = g?.attributes?.position;
  if (!pos || pos.count === 0 || pos.count > MAX_VERTS_PER_MESH) return false;
  if (g.groups && g.groups.length > 1) return false;
  if (g.morphAttributes && Object.keys(g.morphAttributes).length) return false;
  for (const k in g.attributes)
    if (g.attributes[k].isInterleavedBufferAttribute) return false;
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  o.updateWorldMatrix(true, false);
  return isIdentity(o.matrixWorld);
}

export function createTileBatcher(root) {
  const families = new Map(); // material + flags + attribute layout -> { key, batches }
  const allBatches = []; // every batch of every family (the per-frame loop)
  const entries = []; // every adopted mesh (dense; swap-remove)
  const byGroup = new WeakMap(); // tile group -> its entries
  const pendingDrop = []; // entries whose original frees its data once its batch draws
  let inRender = false;
  let renderer = null,
    camera = null,
    scene = null;
  const cfg = { bypass: false }; // A/B at run time: true = the originals draw, the batches do not
  const stats = {
    on: ON,
    families: 0,
    batches: 0,
    meshes: 0,
    verts: 0,
    adoptMs: 0,
    maxStepMs: 0,
    dropped: 0,
  };

  function familyKey(o) {
    return [
      o.material.uuid,
      o.receiveShadow ? 1 : 0,
      o.renderOrder,
      o.frustumCulled ? 1 : 0,
      attrKey(o.geometry),
    ].join('|');
  }

  // one BatchedMesh of a family; sized for ~24 tile meshes like the first one, never grown (no full re-upload while
  // driving): a full batch simply gets a sibling, and batches fill in streaming order, so each one holds a
  // neighbourhood (its bounds cull as one) and empties out as the player moves away
  function newBatch(fam, o, rv, ri) {
    const capV = Math.max(
      rv,
      Math.min(BATCH_MAX_VERTS, Math.max(BATCH_MIN_VERTS, rv * 24)),
    );
    const capI = ri > 0 ? Math.max(ri, Math.ceil((capV * ri) / rv)) : undefined;
    const bm = new THREE.BatchedMesh(
      MIN_BATCH_INSTANCES,
      capV,
      capI,
      o.material,
    );
    bm.name = 'tile-batch:' + (o.material.name || o.name || 'mesh');
    bm.receiveShadow = o.receiveShadow;
    bm.castShadow = false;
    bm.renderOrder = o.renderOrder;
    bm.frustumCulled = o.frustumCulled;
    bm.matrixAutoUpdate = false;
    bm.userData.noDetailCull = true;
    bm.userData.tileCullSkip = true; // its bounds change as tiles stream (render/tileCull.v2.js)
    bm.raycast = () => {}; // the originals answer raycasts
    const b = { fam, bm, free: [], live: 0, ready: false, compiling: false };
    root.add(bm);
    fam.batches.push(b);
    allBatches.push(b);
    stats.batches = allBatches.length;
    compile(b);
    return b;
  }

  // the batch's own shader variant (USE_BATCHING) links in the background; the originals draw until it is ready
  function compile(b) {
    if (b.ready || b.compiling || !renderer || !camera || !scene) return;
    b.compiling = true;
    const done = () => {
      b.ready = true;
      b.compiling = false;
    };
    try {
      const p = renderer.compileAsync(b.bm, camera, scene);
      // QA Nov 21: three's compileAsync polls in its own setTimeout and throws there (reading 'isReady') when one of the
      // materials is disposed mid-compile; the promise then never settles and this batch would stay 'compiling' forever
      // (its originals drawing for good). Give up waiting after 4 s; the first draw compiles whatever is left.
      const timer = setTimeout(done, 4000);
      const settle = () => {
        clearTimeout(timer);
        done();
      };
      p.then(settle, settle);
    } catch (e) {
      done();
    }
  }

  // an empty batch starts over from the beginning of its buffers (nothing to copy)
  function resetBatch(b) {
    const bm = b.bm;
    const infos = bm._geometryInfo;
    for (let id = 0; id < infos.length; id++)
      if (infos[id].active) bm.deleteGeometry(id);
    bm._nextVertexStart = 0;
    bm._nextIndexStart = 0;
    b.free.length = 0;
  }

  function disposeBatch(b) {
    const list = b.fam.batches;
    list.splice(list.indexOf(b), 1);
    allBatches.splice(allBatches.indexOf(b), 1);
    root.remove(b.bm);
    b.bm.dispose();
    stats.batches = allBatches.length;
  }

  // best fit among the freed ranges (at most twice the size needed, so big ranges are not wasted on small meshes)
  function takeFree(b, v, i) {
    let best = -1;
    for (let k = 0; k < b.free.length; k++) {
      const s = b.free[k];
      if (s.v < v || s.i < i || s.v > v * 2 + 256) continue;
      if (best < 0 || s.v < b.free[best].v) best = k;
    }
    if (best < 0) return null;
    const s = b.free[best];
    b.free[best] = b.free[b.free.length - 1];
    b.free.pop();
    return s;
  }

  function fitsAtEnd(b, rv, ri) {
    const bm = b.bm;
    if (bm._nextVertexStart + rv > bm._maxVertexCount) return false;
    return ri <= 0 || bm._nextIndexStart + ri <= bm._maxIndexCount;
  }

  function addToFamily(fam, o) {
    const g = o.geometry;
    const v = g.attributes.position.count,
      i = g.index ? g.index.count : 0;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingSphere) g.computeBoundingSphere();
    const rv = Math.ceil((v * SLACK) / 64) * 64,
      ri = i ? Math.ceil((i * SLACK) / 192) * 192 : -1;
    let b = null,
      slot = null;
    for (const c of fam.batches) {
      slot = takeFree(c, v, i);
      if (slot) {
        b = c;
        c.bm.setGeometryAt(slot.id, g);
        break;
      }
    }
    if (!b) {
      for (const c of fam.batches) {
        if (c.live === 0) resetBatch(c);
        if (fitsAtEnd(c, rv, ri)) {
          b = c;
          break;
        }
      }
      if (!b) b = newBatch(fam, o, rv, ri);
      const id = b.bm.addGeometry(g, rv, ri);
      slot = { id, v: rv, i: Math.max(0, ri) };
    }
    const bm = b.bm;
    if (
      bm._instanceInfo.length >= bm.maxInstanceCount &&
      !bm._availableInstanceIds.length
    )
      bm.setInstanceCount(bm.maxInstanceCount * 2);
    const inst = bm.addInstance(slot.id);
    b.live++;
    bm.boundingBox = null;
    bm.boundingSphere = null;
    return { b, slot, inst };
  }

  // the original mesh: drawn only when its batch is not ready yet; `visible` writes still reach the batch
  function hideOriginal(e) {
    const o = e.mesh;
    e.want = o.visible;
    Object.defineProperty(o, 'visible', {
      configurable: true,
      enumerable: true,
      get() {
        if (inRender && (e.dropped || (e.batch.ready && !cfg.bypass)))
          return false;
        return e.want;
      },
      set(v) {
        e.want = v;
      },
    });
  }

  function restoreOriginal(e) {
    const o = e.mesh;
    delete o.visible;
    o.visible = e.want;
  }

  function adoptMesh(group, o, dropOriginal) {
    const key = familyKey(o);
    let fam = families.get(key);
    if (!fam) {
      fam = { key, batches: [] };
      families.set(key, fam);
      stats.families = families.size;
    }
    const { b, slot, inst } = addToFamily(fam, o);
    const e = {
      mesh: o,
      group,
      batch: b,
      slot,
      inst,
      want: true,
      shown: true,
      idx: entries.length,
      dropped: false,
    };
    entries.push(e);
    hideOriginal(e);
    if (dropOriginal) pendingDrop.push(e);
    let list = byGroup.get(group);
    if (!list) byGroup.set(group, (list = []));
    list.push(e);
    stats.meshes = entries.length;
    stats.verts += o.geometry.attributes.position.count;
  }

  // adopt every eligible mesh of a finished tile / chunk group (a generator: yields between meshes so a big tile
  // never takes one long step)
  function* adoptG(group, opts = null) {
    if (!group) return;
    const lod = !!(opts && opts.dropOriginals) && !KEEP_LOD_CPU;
    const list = [];
    group.traverse((o) => {
      if (ON && eligible(o)) list.push(o);
      else if (lod && o.isMesh && !o.isInstancedMesh && !o.userData.keepCpu) {
        // drawn on its own (big facade chunk, transparent glass, shadow caster): free the CPU copy after upload
        dropArraysAfterUpload(o.geometry);
        reupload(o.geometry);
        queueUpload(o.geometry);
        o.raycast = noRaycast;
      }
    });
    // Nov 22 (agent S): big near-tile meshes drawn on their own (facades, glass, casters) were uploaded inside the frame
    // that first drew them, then disposed and uploaded a second time to free their CPU copy (below): two big uploads,
    // the second in a frame too. They now stay hidden while the upload queue sends them once between frames (it frees
    // the CPU copy), and the tile's job waits for that before it completes, so the mid LOD keeps drawing the tile until
    // then (no hole). Off by default for now: ?preup=1.
    const pre = [];
    if (!lod && NEAR_DROP && PRE_UP) {
      group.traverse((o) => {
        if (
          !o.isMesh ||
          o.isInstancedMesh ||
          !o.visible ||
          o.userData.keepCpu ||
          o.raycast === noRaycast ||
          list.includes(o)
        ) {
          return;
        }
        const g = o.geometry;
        if (g.userData.cpuAfterUpload || g.userData.cpuDropped || !bigMesh(o)) {
          return;
        }
        dropArraysAfterUpload(g);
        o.raycast = noRaycast;
        o.visible = false;
        queueUpload(g, true);
        pre.push(o);
      });
    }
    // the whole tile stays hidden until it is complete (the mid LOD draws it meanwhile), instead of half of it drawing
    // over the mid LOD
    const wasVisible = group.visible;
    if (pre.length) {
      group.visible = false;
    }
    let work = 0;
    let t0 = performance.now();
    for (let k = 0; k < list.length; k++) {
      adoptMesh(group, list[k], lod || (NEAR_DROP && nearDroppable(list[k])));
      // about 16 k copied vertices per streaming step (a step cannot be split, and it runs inside a frame)
      work += list[k].geometry.attributes.position.count;
      if (work > 16000 || k === list.length - 1) {
        const ms = performance.now() - t0;
        stats.adoptMs += ms;
        if (ms > stats.maxStepMs) stats.maxStepMs = ms;
        work = 0;
        yield;
        t0 = performance.now();
      }
    }
    // memory (Nov 20): big near-tile meshes drawn on their own (shadow casters, glass, facades) or kept for the ground
    // mask free their CPU copy at their next upload (after adoption, so the batches copied the data first)
    if (!lod && NEAR_DROP)
      group.traverse((o) => {
        if (
          !o.isMesh ||
          o.isInstancedMesh ||
          o.userData.keepCpu ||
          o.raycast === noRaycast
        )
          return;
        if (
          o.geometry.userData.cpuAfterUpload ||
          o.geometry.userData.cpuDropped
        )
          return;
        if (!bigMesh(o)) return;
        const adopted = list.includes(o);
        if (adopted && !o.userData.gmProxy) return; // freed as a whole once its batch draws it (dropReady)
        dropArraysAfterUpload(o.geometry);
        reupload(o.geometry);
        queueUpload(o.geometry);
        o.raycast = noRaycast;
      });
    if (pre.length) {
      const tw = performance.now();
      while (
        performance.now() - tw < 2500 &&
        pre.some((o) => uploadQ.includes(o.geometry))
      ) {
        yield 'psWait';
      }
      stats.preUp = (stats.preUp || 0) + pre.length;
      stats.preWaitMs = Math.max(stats.preWaitMs || 0, performance.now() - tw);
      for (const o of pre) {
        o.visible = true;
      }
      group.visible = wasVisible;
    }
  }

  function release(group) {
    const list = group && byGroup.get(group);
    if (!list) return;
    byGroup.delete(group);
    for (const e of list) {
      const b = e.batch;
      e.released = true;
      b.bm.deleteInstance(e.inst);
      b.free.push(e.slot);
      b.live--;
      b.bm.boundingBox = null;
      b.bm.boundingSphere = null;
      restoreOriginal(e);
      stats.verts -= e.mesh.geometry.attributes.position.count;
      const last = entries.pop();
      if (last !== e) {
        entries[e.idx] = last;
        last.idx = e.idx;
      }
    }
    stats.meshes = entries.length;
    for (const e of list)
      if (e.batch.live === 0 && e.batch.fam.batches.includes(e.batch))
        emptied(e.batch);
  }

  // an emptied batch is kept for reuse when it is the only empty one of its family, otherwise freed
  function emptied(b) {
    for (const c of b.fam.batches)
      if (c !== b && c.live === 0) {
        disposeBatch(b);
        return;
      }
    resetBatch(b);
  }

  // the original's visibility, its parents included (read before tileCull hides groups for the main view)
  function effectiveVisible(e) {
    if (!e.want) return false;
    let p = e.mesh.parent;
    while (p && p !== root) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return !!p;
  }

  // once per frame, before the main render: follow the originals' visibility, start pending compiles
  function sync(r, cam, sc) {
    renderer = r;
    camera = cam;
    scene = sc;
    for (let k = 0; k < entries.length; k++) {
      const e = entries[k];
      const v = effectiveVisible(e);
      if (v !== e.shown) {
        e.shown = v;
        e.batch.bm.setVisibleAt(e.inst, v);
      }
    }
    if (pendingDrop.length) dropReady();
    for (let k = 0; k < allBatches.length; k++) {
      const b = allBatches[k];
      if (!b.ready) compile(b);
      b.bm.visible = b.ready && b.live > 0 && !cfg.bypass;
    }
  }

  // Meshes waiting for the upload that frees their CPU copy. A hidden one (a far chunk under its mid chunk, a mid chunk
  // under near tiles) would hold it until it is shown, so two a frame are drawn once, with a plain material, into a 1 x 1
  // target: three.js uploads every attribute of a geometry it draws, and the upload callback frees the arrays.
  const uploadQ = [];
  const UP_BYTES =
    typeof location !== 'undefined' && /[?&]upbytes=0\b/.test(location.search)
      ? 0
      : 6 << 20;
  function geoBytes(g) {
    let n = g.index?.array?.byteLength || 0;
    for (const k in g.attributes) {
      const a = g.attributes[k];
      n +=
        (a.isInterleavedBufferAttribute ? a.data.array : a.array)?.byteLength ||
        0;
    }
    return n;
  }
  // a geometry disposed while it waits (its tile left) must not be uploaded again: that would leave GPU buffers for a
  // mesh nobody draws (the queue holds it after the reupload() dispose above, so later disposes mean "gone")
  function markGone(ev) {
    ev.target.userData.psGone = true;
  }
  function queueUpload(g, first = false) {
    g.addEventListener('dispose', markGone);
    if (first) {
      uploadQ.unshift(g);
    } else {
      uploadQ.push(g);
    }
  }
  let upScene = null,
    upMesh = null,
    upRT = null;
  function uploadSome() {
    if (!renderer || !camera) return;
    if (!upScene) {
      upScene = new THREE.Scene();
      upMesh = new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial(),
      );
      upMesh.frustumCulled = false;
      upMesh.matrixAutoUpdate = false;
      upScene.add(upMesh);
      upRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    }
    const empty = upMesh.geometry;
    const prev = renderer.getRenderTarget();
    const sh = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    try {
      renderer.setRenderTarget(upRT);
      let bytes = 0;
      // Nov 22 (agent S): up to 6 geometries and ~6 MB a call (one big facade chunk is several MB on its own); between
      // frames when the GPU has caught up (see upTick), so more fit than the 2 a frame before
      const maxN = UP_IDLE_LIVE() ? 6 : 2;
      for (let n = 0; n < maxN && uploadQ.length; n++) {
        if (UP_BYTES && n > 0 && bytes + geoBytes(uploadQ[0]) > UP_BYTES) break;
        const g = uploadQ.shift();
        bytes += geoBytes(g);
        g.removeEventListener('dispose', markGone);
        // already uploaded (drawn meanwhile) or freed with its tile: nothing to do
        if (
          g.userData.psGone ||
          !g.attributes.position ||
          !g.attributes.position.array.length
        ) {
          continue;
        }
        upMesh.geometry = g;
        renderer.render(upScene, camera);
      }
    } finally {
      upMesh.geometry = empty;
      renderer.setRenderTarget(prev);
      renderer.shadowMap.autoUpdate = sh;
    }
  }
  stats.uploadQ = () => uploadQ.length;

  // originals of LOD chunks whose batch now draws them: free their data (a few per frame, it is cheap)
  function dropReady() {
    let w = 0;
    for (let k = 0; k < pendingDrop.length; k++) {
      const e = pendingDrop[k];
      if (e.released) continue;
      if (!e.batch.ready) {
        pendingDrop[w++] = e;
        continue;
      }
      e.dropped = true;
      e.mesh.raycast = noRaycast;
      dropGeometryData(e.mesh.geometry);
      stats.dropped++;
    }
    pendingDrop.length = w;
  }

  function setRendering(v) {
    inRender = v;
  }

  // uploadPending(): called once a frame outside any render (city.update), see uploadSome()
  // Nov 22 (agent S): between frames, once the GPU has caught up (perf/gpuFence.v2.js), or after 500 ms: inside the
  // frame each big buffer upload waited on the GPU process. ?upidle=0 = old (every frame from city.update).
  const UP_IDLE =
    typeof location !== 'undefined' && !/[?&]upidle=0\b/.test(location.search);
  let upTimer = 0;
  let upSince = 0;
  let upFrame = -2;
  const upTick = () => {
    upTimer = 0;
    if (!uploadQ.length) {
      upSince = 0;
      return;
    }
    const fence = globalThis.game?.gpuFence;
    const now = performance.now();
    upSince ||= now;
    // at most one batch of uploads per rendered frame
    const frame = fence?.stats?.frames ?? -1;
    if (frame !== upFrame && (!fence || fence.ready() || now - upSince > 500)) {
      upSince = 0;
      upFrame = frame;
      try {
        uploadSome();
      } catch (e) {
        /* the next frame's render uploads them instead */
      }
    }
    if (uploadQ.length) {
      upTimer = setTimeout(upTick, 8);
    }
  };
  const UP_IDLE_LIVE = () =>
    UP_IDLE && globalThis.game?.gpuFence?.stats?.frames > 0;
  const uploadPending = () => {
    if (!uploadQ.length) {
      return;
    }
    // only with a live fence (it counts rendered frames; ?gpufence=0 leaves it at 0)
    if (UP_IDLE_LIVE()) {
      if (!upTimer) {
        upTimer = setTimeout(upTick, 0);
      }
      return;
    }
    uploadSome();
  };
  return {
    adoptG,
    release,
    sync,
    setRendering,
    uploadPending,
    stats,
    families,
    batches: allBatches,
    cfg,
    on: ON,
  };
}

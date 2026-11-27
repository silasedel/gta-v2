// GPU object janitor (crash pass, Nov 21: the Mac app died during the payday-loans robbery; the renderer process held
// 6-14 GB and the GPU process 3.5-6.5 GB in the app log, growing with every mission, cutscene and interior).
//
// three.js frees what it put on the GPU only when the owner calls dispose(). Anything simply dropped (a mission prop
// removed from the scene, a cutscene set, a one-off effect, a pooled mesh thrown away) stays for good:
//   - geometry: its GPU buffers, and its CPU arrays too (three.js's VAO cache keeps the attribute objects);
//   - material: its shader programs (three.js counts users and never hears that the material is gone), which is the
//     bulk of the GPU process on Metal (every program is several compiled pipelines);
//   - instanced mesh: its instance matrix / color buffers.
// texJanitor.v2.js already does this for textures. This module does it for the rest, but ONLY for things nobody can
// draw any more: a geometry / material / instanced mesh is freed when it has not been drawn for UNUSED_S seconds AND
// the last object that drew it is no longer under any Scene (removed, never re-added). Hidden objects that are still
// in a scene (interiors in their cache, pooled people, a set kept for the next mission) are never touched.
// Freeing only drops GPU state: if the object is ever added and drawn again, three.js uploads / compiles it again
// (geometry whose CPU arrays were dropped after upload is never freed, so it can always be rebuilt). Things with
// their own dispose listeners (owner-managed) are skipped.
// ?gpujanitor=0 turns it off, ?gpuunused=<s> shortens the wait for tests.
// game.gpuJanitor = { geo, mat, inst, geoFreed, matFreed, instFreed, programs, lastScanMs }
export const order = 946; // after the shader gate (941): wraps renderBufferDirect outside it

const Q = typeof location !== 'undefined' ? location.search : '';
const ON = !/[?&]gpujanitor=0\b/.test(Q);
const UNUSED_S = +((/[?&]gpuunused=(\d+)/.exec(Q) || [])[1] || 90);
// stale shader program variants (see sweepPrograms): ?progsweep=0 off, ?progstale=<s>
const SWEEP = !/[?&]progsweep=0\b/.test(Q);
const PROG_STALE_S = +((/[?&]progstale=(\d+)/.exec(Q) || [])[1] || 150);
const SCAN_EVERY_S = 10;

// three.js's own 'dispose' listeners (one closure per renderer; found by drawing a probe once: function names are
// mangled in the production build)
const THREE_L = { geo: null, mat: null, inst: null };
// true: only three.js listens; false: an owner listens too (it manages the object); null: not on the GPU (any more)
function onlyThree(o, mine) {
  const l = o._listeners?.dispose;
  if (!l || !l.length || !l.includes(mine)) return null;
  return l.length === 1;
}
function findListeners(game, THREE) {
  const r = game.renderer;
  const tri = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    return g;
  };
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(tri(), new THREE.MeshBasicMaterial());
  const inst = new THREE.InstancedMesh(tri(), new THREE.MeshBasicMaterial(), 1);
  mesh.frustumCulled = inst.frustumCulled = false;
  scene.add(mesh, inst);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const rt = new THREE.WebGLRenderTarget(1, 1);
  const prev = r.getRenderTarget();
  try {
    r.setRenderTarget(rt);
    r.render(scene, cam);
  } finally {
    r.setRenderTarget(prev);
  }
  const one = (o) => (o._listeners?.dispose?.length === 1 ? o._listeners.dispose[0] : null);
  THREE_L.geo = one(mesh.geometry);
  THREE_L.mat = one(mesh.material);
  THREE_L.inst = one(inst);
  for (const o of [mesh, inst]) {
    o.geometry.dispose();
    o.material.dispose();
  }
  inst.dispose();
  rt.dispose();
  return !!(THREE_L.geo && THREE_L.mat);
}
function detached(o) {
  if (!o) return true;
  let top = o;
  while (top.parent) top = top.parent;
  return !top.isScene;
}
function attrOk(a) {
  if (!a) return true;
  const arr = a.isInterleavedBufferAttribute ? a.data?.array : a.array;
  return !!arr && arr.length > 0;
}
// every array is still on the CPU: three.js can upload it again
function reuploadable(g) {
  if (g.userData?.keepGpu || g.userData?.psGone) return false;
  if (!attrOk(g.index)) return false;
  for (const k in g.attributes) if (!attrOk(g.attributes[k])) return false;
  for (const k in g.morphAttributes)
    for (const a of g.morphAttributes[k]) if (!attrOk(a)) return false;
  return true;
}

export function initV2(game) {
  const r = game.renderer;
  const THREE = game.THREE;
  if (!ON || !r?.renderBufferDirect || !THREE) return;
  try {
    if (!findListeners(game, THREE)) {
      console.warn('[gpuJanitor] three.js dispose listeners not found: off');
      return;
    }
  } catch (e) {
    console.warn('[gpuJanitor] probe failed: off', e);
    return;
  }
  const geos = new Set(),
    mats = new Set(),
    insts = new Set();
  const stats = (game.gpuJanitor = {
    geo: 0,
    mat: 0,
    inst: 0,
    geoFreed: 0,
    matFreed: 0,
    instFreed: 0,
    programs: 0,
    progFreed: 0,
    progRefsDropped: 0,
    lastScanMs: 0,
    unusedS: UNUSED_S,
  });
  let now = performance.now();
  const orig = r.renderBufferDirect;
  r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if (geometry) {
      if (geometry.__psJ === undefined) geos.add(geometry);
      geometry.__psJ = now;
      geometry.__psJo = object;
    }
    if (material) {
      if (material.__psJ === undefined) mats.add(material);
      material.__psJ = now;
      material.__psJo = object;
    }
    if (object && object.isInstancedMesh) {
      if (object.__psJ === undefined) insts.add(object);
      object.__psJ = now;
    }
    return orig.apply(this, arguments);
  };
  const forget = (o) => {
    delete o.__psJ;
    delete o.__psJo;
  };
  // ---- shader program variants (crash pass, Nov 21). three.js keeps every program a material was ever built with
  // (material properties .programs, keyed by the program cache key) until the material is disposed. A census after
  // the intro's first half: of ~1,700 programs, ~300 were variants no frame used any more: built at boot before the
  // light rig was complete (3 sun lights, 1 point, 0 spot: the lightning light and the spares come later), for the
  // canvas instead of the HDR target (tone mapped), or for a light count of a cutscene. Each one is several Metal
  // pipelines in the GPU process. Every PROG_STALE_S seconds, a material's programs other than its current one that
  // have not been used for a draw in that time are dropped from the material, and a program no material refers to
  // any more is deleted (exactly what three.js does on material.dispose()). If a dropped variant is ever needed
  // again, three.js builds it again (the shader gate compiles it in the background).
  const progs = r.info.programs;
  const pmats = new Set(); // WeakRefs of materials seen in compile() calls (precompiled, not drawn yet)
  const pseen = new WeakSet();
  if (SWEEP && Array.isArray(progs) && r.state?.useProgram && r.properties?.has) {
    const push0 = progs.push;
    progs.push = function (...ps) {
      for (const p of ps) if (p && p.__psBorn === undefined) p.__psBorn = now;
      return push0.apply(this, ps);
    };
    for (const p of progs) p.__psBorn = now;
    const use0 = r.state.useProgram;
    r.state.useProgram = function (glp) {
      if (glp) glp.__psU = now;
      return use0.apply(this, arguments);
    };
    const comp0 = r.compile;
    const note = (o) => {
      const ms = o.material;
      if (!ms) return;
      for (const m of Array.isArray(ms) ? ms : [ms])
        if (m && !pseen.has(m)) {
          pseen.add(m);
          pmats.add(new WeakRef(m));
        }
    };
    r.compile = function (sc) {
      try {
        if (sc && sc.traverse) sc.traverse(note);
      } catch (e) {
        /* */
      }
      return comp0.apply(this, arguments);
    };
    // what is in the scene now (compiled at boot, before this module)
    try {
      game.scene.traverse(note);
    } catch (e) {
      /* */
    }
  }
  function release(p) {
    if (--p.usedTimes > 0) return;
    const i = progs.indexOf(p);
    if (i >= 0) {
      progs[i] = progs[progs.length - 1];
      progs.pop();
    }
    try {
      p.destroy();
    } catch (e) {
      /* */
    }
    // anything still polling it (precompile batches, the shader gate, compile waits) must not wait forever on a
    // deleted program: report it as done
    p.isReady = () => true;
    stats.progFreed++;
  }
  function sweepMat(m, stale) {
    if (!r.properties.has(m)) return;
    const mp = r.properties.get(m);
    const map = mp.programs;
    if (!map || map.size < 2) return;
    for (const [key, p] of map) {
      if (p === mp.currentProgram) continue;
      const used = p.program?.__psU ?? p.__psBorn ?? now;
      if (used > stale) continue;
      map.delete(key);
      stats.progRefsDropped++;
      release(p);
      // the shader gate's per-material record of compiled variants is rebuilt from the current program
      delete m.__psVar;
      delete m.__psVarPend;
    }
  }
  let sweepT = 0;
  function sweepPrograms() {
    const stale = now - PROG_STALE_S * 1000;
    for (const m of mats) sweepMat(m, stale);
    for (const w of pmats) {
      const m = w.deref();
      if (!m) {
        pmats.delete(w);
        continue;
      }
      if (m.__psJ === undefined) sweepMat(m, stale); // drawn ones were swept above
    }
  }
  function scan() {
    const t0 = performance.now();
    const old = now - UNUSED_S * 1000;
    for (const g of geos) {
      const three = onlyThree(g, THREE_L.geo);
      if (three === null) {
        // disposed by its owner (or never uploaded): stop holding it
        geos.delete(g);
        forget(g);
        continue;
      }
      if (g.__psJ > old || !three || !detached(g.__psJo) || !reuploadable(g)) continue;
      try {
        g.dispose();
        stats.geoFreed++;
      } catch (e) {
        /* never break the game */
      }
      geos.delete(g);
      forget(g);
    }
    for (const m of mats) {
      const three = onlyThree(m, THREE_L.mat);
      if (three === null) {
        mats.delete(m);
        forget(m);
        continue;
      }
      if (m.__psJ > old || !three || m.userData?.keepGpu || !detached(m.__psJo)) continue;
      try {
        m.dispose();
        delete m.__psVar;
        delete m.__psVarPend;
        stats.matFreed++;
      } catch (e) {
        /* */
      }
      mats.delete(m);
      forget(m);
    }
    for (const o of insts) {
      const three = onlyThree(o, THREE_L.inst);
      if (three === null) {
        insts.delete(o);
        forget(o);
        continue;
      }
      if (o.__psJ > old || !three || o.morphTexture || !detached(o)) continue;
      try {
        o.dispose();
        stats.instFreed++;
      } catch (e) {
        /* */
      }
      insts.delete(o);
      forget(o);
    }
    if (SWEEP && (sweepT += SCAN_EVERY_S) >= 30) {
      sweepT = 0;
      sweepPrograms();
    }
    stats.geo = geos.size;
    stats.mat = mats.size;
    stats.inst = insts.size;
    stats.programs = r.info.programs?.length || 0;
    stats.lastScanMs = +(performance.now() - t0).toFixed(2);
  }
  let acc = 0;
  game.updaters.push((dt) => {
    now = performance.now();
    acc += dt;
    if (acc >= SCAN_EVERY_S) {
      acc = 0;
      try {
        scan();
      } catch (e) {
        console.warn('[gpuJanitor]', e);
      }
    }
  });
  stats.scan = scan;
}

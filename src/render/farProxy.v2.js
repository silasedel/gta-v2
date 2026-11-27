// Far proxies (overnight 60 fps, Nov 22, Agent R): HLOD for set pieces and aircraft that are only ever seen far away.
// Downtown, the airport 2 km off cost about 60 draws and the airliners in the sky about 50 (one per material of every
// far model), for objects a few dozen pixels tall. A far unit (a whole set piece, or one aircraft) is drawn instead by
// ONE merged mesh with one shared material: each part's geometry in the unit's frame, its color (material color x the
// mean of its color map, in linear light), roughness and metalness as vertex attributes. Every proxy shares one program
// and one material, so the proxies of all units draw back to back with no uniform upload in between.
// Seen from past FAR_ON m (distance to the unit's bounds), the originals that went into the proxy leave the camera's
// layer 0 (layers.disable(0)) and the proxy draws; nearer than FAR_OFF m they come back. Visibility (.visible) is never
// touched, so the set piece's own code keeps deciding what is shown. The sun shadow maps (layers 6 / 7) are unaffected.
// What stays original (still drawn as before): transparent, alpha-tested, emissive, unlit / custom-shader materials,
// per-material shader patches, canvas or video textures (compressed maps are read on the GPU), skinned / morphed / dynamic-instanced meshes, parts over
// R_MAX m in radius (runways, big terminals: their texture detail such as markings reads from far away), and any part
// that moved since the bake (checked every 2 s: the proxy is rebuilt without it).
// ?farproxy=0 turns it off; game.farProxy = { on, units, active, parts, draws } (draws = original draws replaced).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lowResImage } from './texCpuDrop.v2.js';
import {
  ASYNC_READ,
  readCompressedTexture,
  readCompressedTextureAsync,
} from './gpuTexRead.js';

export const order = 960;

const FAR_ON = 1200;
const FAR_OFF = 1100;
const R_MAX = 60;
const CELL = 400; // proxy cell size (m) in a unit's frame
const BAKE_MS = 1.5; // bake time per frame (all units)
const MAX_VERTS = 30000; // a bigger part (all its triangles x instances) stays original: one bake step stays short
// top-level set pieces handled as one unit, and roots whose direct children are the units (aircraft)
const ROOT_UNITS =
  /^(airport-|stealth-|fuel_station$|keysBar$|keys-welcome-sign$|set:)/;
const CHILD_UNITS = /^air-traffic$/;

const WAIT = 'wait'; // a bake step that only waits: the job gives up the rest of this frame
const gridCache = new WeakMap(); // texture -> { rgb: 32 x 32 linear colors, mean }
let canvas = null;
let ctx = null;

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

// a texture's colors at 32 x 32 in linear light (cached): sampled per vertex at the part's uvs, so a far proxy keeps the
// big color areas of a model (tail, stripes, a dark roof) and never averages in the unused parts of a texture sheet
const GRID = 32;
const gridPending = new WeakMap(); // texture -> true while its small copy is made off the main thread
let gridWaiting = 0;
function gridFrom(tex, src) {
  const srgb = tex.colorSpace === THREE.SRGBColorSpace;
  if (!canvas) {
    canvas =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(GRID, GRID)
        : Object.assign(document.createElement('canvas'), {
            width: GRID,
            height: GRID,
          });
    ctx = canvas.getContext('2d', { willReadFrequently: true });
  }
  ctx.clearRect(0, 0, GRID, GRID);
  ctx.drawImage(src, 0, 0, GRID, GRID);
  const d = ctx.getImageData(0, 0, GRID, GRID).data;
  const rgb = new Float32Array(GRID * GRID * 3);
  let r = 0,
    g = 0,
    b = 0,
    n = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
    const cr = d[i] / 255,
      cg = d[i + 1] / 255,
      cb = d[i + 2] / 255;
    rgb[j] = srgb ? srgbToLinear(cr) : cr;
    rgb[j + 1] = srgb ? srgbToLinear(cg) : cg;
    rgb[j + 2] = srgb ? srgbToLinear(cb) : cb;
    r += rgb[j];
    g += rgb[j + 1];
    b += rgb[j + 2];
    n++;
  }
  return { rgb, mean: [r / n, g / n, b / n] };
}
// null until known: a big image is first scaled down off the main thread (createImageBitmap with a resize), so reading
// a 2048 px map never costs a long frame; a small one (a thumbnail) is read at once
function textureGrid(tex) {
  if (gridCache.has(tex)) return gridCache.get(tex);
  if (gridPending.get(tex)) return null;
  if (tex.isCompressedTexture) {
    const res = compressedGrid(tex);
    if (res) gridCache.set(tex, res);
    return res;
  }
  try {
    const img = lowResImage(tex); // model textures drop their CPU copy after upload: their thumbnail is enough here
    if (!img || !(img.width || img.naturalWidth) || tex.isDataTexture)
      return null;
    const w = img.width || img.naturalWidth;
    const h = img.height || img.naturalHeight;
    if (w * h <= 128 * 128 || typeof createImageBitmap !== 'function') {
      const res = gridFrom(tex, img);
      gridCache.set(tex, res);
      return res;
    }
    gridPending.set(tex, true);
    gridWaiting++;
    createImageBitmap(img, {
      resizeWidth: GRID,
      resizeHeight: GRID,
      resizeQuality: 'medium',
    })
      .then((bmp) => {
        try {
          gridCache.set(tex, gridFrom(tex, bmp));
        } finally {
          bmp.close();
        }
      })
      .catch(() => {})
      .finally(() => {
        gridPending.delete(tex);
        gridWaiting--;
      });
  } catch (e) {
    /* tainted or unreadable image: the part stays original */
  }
  return null;
}

// Nov 25 (KTX2 textures): a compressed map has no pixels on the CPU, so the GPU draws it small and it is read back
// (src/render/gpuTexRead.js); the sampler decodes sRGB, so the values are already linear. Only once the map is on
// the GPU (null until then: asked again on the next bake).
function compressedGrid(tex) {
  const r = globalThis.game?.renderer;
  if (!r || !r.properties.has(tex) || !r.properties.get(tex).__webglTexture) {
    return null;
  }
  // Nov 26: read without waiting for the GPU (a blocking read was a 100-500 ms frame); the bake asks again later
  if (ASYNC_READ) {
    if (!gridPending.get(tex)) {
      gridPending.set(tex, true);
      gridWaiting++; // the bake waits for it like for a scaled-down image
      readCompressedTextureAsync(tex, GRID).then((d) => {
        gridPending.delete(tex);
        gridWaiting--;
        if (d) gridCache.set(tex, gridOfBytes(d));
      });
    }
    return null;
  }
  return gridOfBytes(readCompressedTexture(tex, GRID));
}
function gridOfBytes(d) {
  if (!d) {
    return null;
  }
  const rgb = new Float32Array(GRID * GRID * 3);
  let sr = 0;
  let sg = 0;
  let sb = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
    rgb[j] = d[i] / 255;
    rgb[j + 1] = d[i + 1] / 255;
    rgb[j + 2] = d[i + 2] / 255;
    sr += rgb[j];
    sg += rgb[j + 1];
    sb += rgb[j + 2];
  }
  const n = GRID * GRID;
  return { rgb, mean: [sr / n, sg / n, sb / n] };
}

function textureMean(tex) {
  if (!tex) return [1, 1, 1];
  const g = textureGrid(tex);
  return g ? g.mean : null;
}

function wrap(x, mode) {
  if (mode === THREE.ClampToEdgeWrapping) return Math.min(1, Math.max(0, x));
  if (mode === THREE.MirroredRepeatWrapping) {
    const f = ((x % 2) + 2) % 2;
    return f > 1 ? 2 - f : f;
  }
  return x - Math.floor(x);
}

// bilinear sample of a texture grid at uv (the texture's own transform, wrap and flipY applied) into out[0..2]
const _uv = new THREE.Vector2();
function sampleGrid(tex, grid, u, v, out) {
  _uv.set(u, v);
  if (tex.matrixAutoUpdate) tex.updateMatrix();
  _uv.applyMatrix3(tex.matrix);
  const x = wrap(_uv.x, tex.wrapS) * GRID - 0.5;
  let y = wrap(_uv.y, tex.wrapT);
  if (tex.flipY) y = 1 - y;
  y = y * GRID - 0.5;
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    fx = x - x0,
    fy = y - y0;
  const P = grid.rgb;
  const at = (xi, yi) => {
    const cx =
      tex.wrapS === THREE.ClampToEdgeWrapping
        ? Math.min(GRID - 1, Math.max(0, xi))
        : (xi + GRID) % GRID;
    const cy =
      tex.wrapT === THREE.ClampToEdgeWrapping
        ? Math.min(GRID - 1, Math.max(0, yi))
        : (yi + GRID) % GRID;
    return (cy * GRID + cx) * 3;
  };
  const a = at(x0, y0),
    b = at(x0 + 1, y0),
    c = at(x0, y0 + 1),
    d = at(x0 + 1, y0 + 1);
  for (let k = 0; k < 3; k++)
    out[k] =
      (P[a + k] * (1 - fx) + P[b + k] * fx) * (1 - fy) +
      (P[c + k] * (1 - fx) + P[d + k] * fx) * fy;
}

const protoOBC = THREE.Material.prototype.onBeforeCompile;

// can this material be drawn by the proxy's shared material without a visible difference from far away?
function materialOK(m) {
  if (!m || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial))
    return false;
  if (m.transparent || m.alphaTest > 0 || m.alphaMap || m.opacity < 1)
    return false;
  if (m.transmission > 0 || m.envMap || m.visible === false) return false;
  if (m.emissiveMap || (m.emissive && m.emissive.getHex() !== 0)) return false;
  if (m.onBeforeCompile !== protoOBC) return false;
  if (m.side === THREE.BackSide) return false;
  for (const t of [m.map, m.roughnessMap, m.metalnessMap]) {
    if (!t) continue;
    if (t.isCanvasTexture || t.isVideoTexture) return false;
    if (
      typeof HTMLCanvasElement !== 'undefined' &&
      t.source?.data instanceof HTMLCanvasElement
    )
      return false;
  }
  return true;
}

// can this mesh be drawn by the proxy?
function eligible(o, unit) {
  if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh) return false;
  if (o.userData.noFarProxy) return false;
  const m = o.material;
  const g = o.geometry;
  if (!g?.attributes?.position || g.morphAttributes?.position) return false;
  if (Array.isArray(m)) {
    if (!g.groups || !g.groups.length) return false;
    for (const gr of g.groups)
      if (!materialOK(m[gr.materialIndex])) return false;
  } else {
    if (!materialOK(m)) return false;
    if (g.groups && g.groups.length > 1) return false;
  }
  if (o.onBeforeRender !== THREE.Mesh.prototype.onBeforeRender) return false;
  if (g.drawRange.count !== Infinity || g.drawRange.start !== 0) return false;
  if (o.isInstancedMesh && o.instanceMatrix.usage === THREE.DynamicDrawUsage)
    return false;
  const tv = g.index ? g.index.count : g.attributes.position.count;
  if (tv * (o.isInstancedMesh ? o.count : 1) > MAX_VERTS) return false;
  // big parts keep their texture detail (runway markings, terminal facades)
  if (!g.boundingSphere) g.computeBoundingSphere();
  const s = o.matrixWorld.getMaxScaleOnAxis();
  if (!o.isInstancedMesh && g.boundingSphere.radius * s > R_MAX) return false;
  // hidden below the unit: not drawn now, so it must not be drawn by the proxy either
  for (let p = o; p && p !== unit; p = p.parent) if (!p.visible) return false;
  return true;
}

const _m = new THREE.Matrix4();
const _mi = new THREE.Matrix4();
const _c = new THREE.Color();

// the proxy color, roughness and metalness of one material (null: its color map has no readable pixels yet)
function materialLook(m) {
  const grid = m.map ? textureGrid(m.map) : null;
  const rm = m.roughnessMap ? textureMean(m.roughnessMap) : [1, 1, 1];
  const mm = m.metalnessMap ? textureMean(m.metalnessMap) : [1, 1, 1];
  if ((m.map && !grid) || !rm || !mm) return null;
  _c.copy(m.color);
  return {
    col: [_c.r, _c.g, _c.b],
    map: grid ? m.map : null,
    grid,
    rough: m.roughness * rm[1],
    metal: m.metalness * mm[2],
  };
}

// one part's triangles in the unit's frame (non-indexed) with color / rough-metal attributes; ranges = the vertex
// ranges of the non-indexed geometry with their look (one per material group)
function partGeometry(o, toUnit, ranges) {
  const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
  if (!src.attributes.normal) src.computeVertexNormals();
  const P = src.attributes.position;
  const N = src.attributes.normal;
  const UV = src.attributes.uv || null;
  const tc = new Float32Array(3);
  const VC =
    o.material.vertexColors && src.attributes.color
      ? src.attributes.color
      : null;
  const mats = [];
  if (o.isInstancedMesh) {
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, _mi);
      mats.push(
        new THREE.Matrix4()
          .multiplyMatrices(toUnit, o.matrixWorld)
          .multiply(_mi),
      );
    }
  } else {
    mats.push(new THREE.Matrix4().multiplyMatrices(toUnit, o.matrixWorld));
  }
  let total = 0;
  for (const r of ranges) total += r.count;
  const n = total * mats.length;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const rm = new Float32Array(n * 2);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let k = 0;
  for (const M of mats) {
    nm.getNormalMatrix(M);
    const flip = M.determinant() < 0;
    for (const r of ranges) {
      for (let t = 0; t < r.count; t += 3) {
        for (let j = 0; j < 3; j++) {
          // a mirrored part: the winding flips so the faces still point out
          const i = r.start + t + (flip ? [0, 2, 1][j] : j);
          v.fromBufferAttribute(P, i).applyMatrix4(M);
          pos[k * 3] = v.x;
          pos[k * 3 + 1] = v.y;
          pos[k * 3 + 2] = v.z;
          v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
          nor[k * 3] = v.x;
          nor[k * 3 + 1] = v.y;
          nor[k * 3 + 2] = v.z;
          if (r.look.grid && UV)
            sampleGrid(r.look.map, r.look.grid, UV.getX(i), UV.getY(i), tc);
          else if (r.look.grid) tc.set(r.look.grid.mean);
          else tc.fill(1);
          col[k * 3] = r.look.col[0] * tc[0] * (VC ? VC.getX(i) : 1);
          col[k * 3 + 1] = r.look.col[1] * tc[1] * (VC ? VC.getY(i) : 1);
          col[k * 3 + 2] = r.look.col[2] * tc[2] * (VC ? VC.getZ(i) : 1);
          rm[k * 2] = r.look.rough;
          rm[k * 2 + 1] = r.look.metal;
          k++;
        }
      }
    }
  }
  if (src !== o.geometry) src.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2));
  return g;
}

export function initV2(game) {
  if (
    typeof location !== 'undefined' &&
    /[?&]farproxy=0\b/.test(location.search)
  )
    return;
  const scene = game.scene;
  const cfg = (game.farProxy = {
    on: true,
    units: 0,
    active: 0,
    parts: 0,
    draws: 0,
    rebuilt: 0,
    bakeMs: 0,
    maxStepMs: 0,
    farOn: FAR_ON,
    farOff: FAR_OFF,
  });
  // debug: why a mesh is or is not in a proxy
  cfg.why = (o, unit) => {
    if (!eligible(o, unit)) return 'not eligible';
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (ms.some((m) => !materialLook(m))) return 'no pixels';
    return 'ok';
  };
  // the one material of every proxy: per-vertex albedo, roughness and metalness
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
  });
  mat.name = 'far-proxy';
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aRM;\nvarying vec2 vRM;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRM = aRM;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRM;')
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor *= vRM.x;',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor *= vRM.y;',
      );
  };
  mat.customProgramCacheKey = () => 'far-proxy';
  const units = new Map(); // unit Object3D -> { cells, skip, baked, radius, tries, retryT }
  cfg.units_ = units; // debug
  const camPos = new THREE.Vector3();
  const camLocal = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  let checkT = 0;
  let scanT = 0;

  function dropCells(st) {
    for (const c of st.cells) {
      if (c.active) setActive(c, false);
      c.proxy.parent?.remove(c.proxy);
      c.proxy.geometry.dispose();
    }
    st.cells = [];
  }

  // parts are grouped into spatial cells of CELL m (by the center of their bounds, in the unit's frame); each cell is
  // one proxy that switches on its own distance, so a 3 km airport seen from one end still swaps its far half
  // a bake runs as a job sliced over frames (BAKE_MS a frame for all jobs); the unit's current proxies keep working
  // until the new ones replace them at the end of the job
  function bake(unit, st) {
    if (!st.job) st.job = { it: bakeGen(unit, st), ms: 0 };
  }
  function runJobs(budget) {
    const t0 = performance.now();
    for (const [u, st] of units) {
      if (!st.job) continue;
      const j = st.job;
      while (performance.now() - t0 < budget) {
        const t1 = performance.now();
        let r;
        try {
          r = j.it.next();
        } catch (e) {
          r = { done: true };
          st.baked = true; // never retried every frame: the unit keeps drawing its originals
          cfg.errors = (cfg.errors || 0) + 1;
          cfg.lastError = (u.name || '') + ': ' + (e?.message || e);
          if (cfg.errors < 4)
            console.warn('[farProxy] bake failed', cfg.lastError);
        }
        const ms = performance.now() - t1;
        j.ms += ms;
        if (ms > cfg.maxStepMs) {
          cfg.maxStepMs = +ms.toFixed(1);
          cfg.maxStepAt = (u.name || '?') + ':' + st.phase;
        }
        if (r.value === WAIT) break;
        if (r.done) {
          st.job = null;
          cfg.bakeMs += j.ms;
          (cfg.bakeLog ||= []).push((u.name || '?') + ':' + j.ms.toFixed(1));
          if (cfg.bakeLog.length > 30) cfg.bakeLog.shift();
          break;
        }
      }
      if (performance.now() - t0 >= budget) break;
    }
  }
  function* bakeGen(unit, st) {
    st.phase = 'list';
    unit.updateMatrixWorld(true);
    const toUnit = new THREE.Matrix4().copy(unit.matrixWorld).invert();
    const cells = new Map();
    let missing = 0;
    const sph = new THREE.Sphere();
    const list = [];
    unit.traverse((o) => {
      if (o.name === 'far-proxy' || !o.isMesh || !(o.layers.mask & 1)) return;
      if (!st.skip.has(o)) list.push(o);
    });
    // eligibility (it may compute bounds) a few parts per step
    const ok = [];
    for (let i = 0; i < list.length; i++) {
      if (i > 0) yield;
      st.phase = 'eligible';
      if (eligible(list[i], unit)) ok.push(list[i]);
    }
    list.length = 0;
    list.push(...ok);
    // ask for every color / roughness / metalness map's small copy, then wait (at most 4 s) for the ones in flight
    for (const o of list) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const t of [m.map, m.roughnessMap, m.metalnessMap])
          if (t) textureGrid(t);
      }
    }
    const tw = performance.now();
    while (gridWaiting > 0 && performance.now() - tw < 4000) yield WAIT;
    yield;
    for (const o of list) {
      yield; // one part per step
      st.phase = 'part ' + (o.name || '?');
      if (!o.parent || !(o.layers.mask & 1)) continue; // removed or hidden since the list was made
      const m = o.material;
      const g = o.geometry;
      // the part's bounds in the unit's frame (instanced: all instances)
      if (o.isInstancedMesh) {
        if (!o.boundingSphere) o.computeBoundingSphere();
        sph.copy(o.boundingSphere);
      } else sph.copy(g.boundingSphere);
      sph.applyMatrix4(_m.multiplyMatrices(toUnit, o.matrixWorld));
      if (sph.radius > CELL) continue; // spread over a whole site (fence lines): stays original
      const vcount = g.index ? g.index.count : g.attributes.position.count;
      const ranges = [];
      if (Array.isArray(m)) {
        for (const gr of g.groups) {
          const look = materialLook(m[gr.materialIndex]);
          if (!look) {
            missing++;
            ranges.length = 0;
            break;
          }
          const end = Math.min(vcount, gr.start + gr.count);
          if (end > gr.start)
            ranges.push({ start: gr.start, count: end - gr.start, look });
        }
        if (!ranges.length) continue;
      } else {
        const look = materialLook(m);
        if (!look) {
          missing++;
          continue;
        }
        ranges.push({ start: 0, count: vcount, look });
      }
      // a unit smaller than a cell is one cell
      const key =
        st.radius < CELL
          ? '0'
          : Math.floor(sph.center.x / CELL) +
            ',' +
            Math.floor(sph.center.z / CELL);
      let c = cells.get(key);
      if (!c)
        cells.set(key, (c = { geos: [], parts: [], box: new THREE.Box3() }));
      try {
        c.geos.push(partGeometry(o, toUnit, ranges));
        // its matrix in the unit's frame: a part that moves inside the unit later is a mover (see the 2 s check)
        _m.multiplyMatrices(toUnit, o.matrixWorld);
        c.parts.push({ o, local: _m.elements.slice() });
        c.box.expandByPoint(sph.center.clone().addScalar(sph.radius));
        c.box.expandByPoint(sph.center.clone().addScalar(-sph.radius));
      } catch (e) {
        st.skip.add(o);
      }
    }
    const built = [];
    for (const c of cells.values()) {
      yield;
      st.phase = 'merge ' + c.parts.length;
      if (c.parts.length < 2) {
        for (const g of c.geos) g.dispose();
        continue; // one draw either way
      }
      const merged = mergeGeometries(c.geos, false);
      for (const g of c.geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const proxy = new THREE.Mesh(merged, mat);
      proxy.name = 'far-proxy';
      proxy.matrixAutoUpdate = false;
      proxy.castShadow = false;
      proxy.receiveShadow = true;
      proxy.raycast = () => {};
      proxy.userData.noFarProxy = true;
      proxy.userData.noBatch = true;
      proxy.visible = false;
      built.push({ proxy, parts: c.parts, box: c.box, active: false });
    }
    st.phase = 'swap';
    // swap: the old cells give their parts back, the new ones start inactive (the distance test switches them)
    dropCells(st);
    for (const c of built) {
      unit.add(c.proxy);
      st.cells.push(c);
    }
    st.missing = missing;
    st.baked = true;
  }

  function setActive(c, on) {
    c.active = on;
    c.proxy.visible = on;
    for (const p of c.parts) {
      if (on) p.o.layers.disable(0);
      else p.o.layers.enable(0);
    }
  }

  function unitsNow() {
    const list = [];
    for (const c of scene.children) {
      const n = c.name || '';
      if (ROOT_UNITS.test(n)) list.push(c);
      else if (CHILD_UNITS.test(n)) for (const k of c.children) list.push(k);
    }
    return list;
  }

  game.updaters.push(function farProxyTick(dt) {
    if (!cfg.on) {
      for (const st of units.values())
        for (const c of st.cells) if (c.active) setActive(c, false);
      cfg.active = 0;
      return;
    }
    camPos.copy(game.camera.position);
    const fov = game.camera.fov || 60;
    const zoomK = Math.min(
      1,
      Math.tan((fov * Math.PI) / 360) / Math.tan(Math.PI / 6),
    );
    scanT -= dt;
    if (scanT <= 0) {
      scanT = 1;
      const now = new Set(unitsNow());
      for (const [u, st] of units) {
        if (!now.has(u) || !u.parent) {
          dropCells(st);
          units.delete(u);
        }
      }
      for (const u of now) {
        if (units.has(u)) continue;
        // a rough size before the bake (once): the bake decision only needs to know the unit is far
        const box = new THREE.Box3().setFromObject(u);
        const r = box.isEmpty()
          ? 0
          : box.getBoundingSphere(new THREE.Sphere()).radius;
        units.set(u, {
          cells: [],
          skip: new Set(),
          baked: false,
          radius: r,
          tries: 0,
          retryT: 0,
        });
      }
    }
    // movers: a part whose matrix in the unit's frame changed since the bake is left out of the proxy from now on
    checkT -= dt;
    const verify = checkT <= 0;
    if (verify) checkT = 2;
    let active = 0,
      parts = 0,
      cellsN = 0,
      bakes = 0;
    for (const [u, st] of units) {
      inv.copy(u.matrixWorld).invert();
      if (verify && st.baked) {
        let moved = false;
        for (const c of st.cells)
          for (const p of c.parts) {
            // shown / hidden by the unit's own code since the bake (an aircraft swapping its near and far models):
            // bake again from what is visible now
            let vis = !!p.o.parent;
            for (let q = p.o; vis && q && q !== u; q = q.parent)
              if (!q.visible) vis = false;
            if (!vis) {
              moved = true;
              continue;
            }
            _m.multiplyMatrices(inv, p.o.matrixWorld);
            const e = _m.elements;
            for (let i = 0; i < 16; i++)
              if (Math.abs(e[i] - p.local[i]) > 1e-4) {
                moved = true;
                st.skip.add(p.o);
                break;
              }
          }
        if (moved) {
          bake(u, st); // the cells come back inactive; the distance test below switches them again
          cfg.rebuilt++;
        }
      }
      // textures without readable pixels yet (thumbnail not made): bake again later, at most 3 times
      if (st.baked && st.missing && st.tries < 3) {
        st.retryT -= dt;
        if (st.retryT <= 0 && bakes < 1) {
          st.tries++;
          st.retryT = 5;
          bake(u, st);
          bakes++;
        }
      }
      if (!st.baked) {
        const e = u.matrixWorld.elements;
        const d0 =
          Math.hypot(e[12] - camPos.x, e[13] - camPos.y, e[14] - camPos.z) +
          st.radius;
        // bake ahead of need (one unit per frame): anything of it can be far once the camera is FAR_ON past its center
        if (d0 > cfg.farOn && bakes < 1) {
          bake(u, st);
          bakes++;
        }
        continue;
      }
      camLocal.copy(camPos).applyMatrix4(inv);
      // a zoomed camera (scope, cinematic) sees far things bigger: distances count as they would at a 60 degree view
      const sc = (u.matrixWorld.getMaxScaleOnAxis() || 1) * zoomK;
      for (const c of st.cells) {
        const d = c.box.distanceToPoint(camLocal) * sc;
        const want = c.active ? d > cfg.farOff : d > cfg.farOn;
        if (want !== c.active) setActive(c, want);
        if (c.active) {
          active++;
          parts += c.parts.length;
        }
        cellsN++;
      }
    }
    runJobs(BAKE_MS);
    cfg.units = units.size;
    cfg.cells = cellsN;
    cfg.active = active;
    cfg.parts = parts;
  });
}

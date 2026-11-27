// CPU copies of model textures (GC round, Nov 20).
//
// Why: the renderer held ~10 GB of V8 "external" memory against V8's ~8 GiB global limit, so V8 ran a full
// mark-compact (~60 ms, between two frames) every 100-300 ms: the remaining long frames. ~3 GB of it were decoded
// ImageBitmaps of model textures (GLB images): three.js keeps `texture.image` after the upload, so every model
// texture lived twice, once on the GPU and once in the renderer.
//
// What: once every texture that uses an image source has been uploaded (and nothing asked for an upload for
// DROP_DELAY_S), the full ImageBitmap is closed and the source keeps only
//   - the encoded file bytes as a Blob (held by the browser process, not the renderer's V8 heap), and
//   - a small thumbnail (at most THUMB px).
// The image can come back at any time: three.js asks for it again when the texture janitor freed the GPU copy, when a
// clone with other sampler settings appears, or after a WebGL context loss. That upload gets the thumbnail (never a
// closed bitmap, so never black), which starts a re-decode of the Blob; when it is done the textures that got the
// thumbnail are disposed and upload the full image on their next draw.
//
// Readers outside the renderer (game code reading `texture.image`, mostly for its size) get a stub with the real
// width and height. Code that draws the pixels into a canvas must keep the CPU copy: `keepCpuImages(root)` /
// `texture.userData.keepCpu = true` before the texture is first drawn.
//
// ?texdrop=0 turns it off. ?texdropdebug=1 records where game code read a dropped image (game.texDrop.reads).
// game.texDrop = { sources, live, dropped, droppedMB, reloads, thumbUploads, stubReads, ... }.
import * as THREE from 'three';

export const order = 6;

const QS = typeof location !== 'undefined' ? location.search : '';
const ON =
  !/[?&]texdrop=0\b/.test(QS) && typeof createImageBitmap === 'function';
const DEBUG = /[?&]texdropdebug=1\b/.test(QS);
const DROP_DELAY_MS = 10000;
const SCAN_MS = 1000;
const THUMB = 64;
const MAX_DROPS_PER_SCAN = 24;
const RELOAD_CONCURRENCY = 4;
// canvases (sign atlases, vegetation / ground atlases, shop surfaces): ?texdropcanvas=0 keeps them
const CANVAS_ON = !/[?&]texdropcanvas=0\b/.test(QS);
const CANVAS_MIN_BYTES = 1 << 22; // 1024 x 1024 and up
const CANVAS_DELAY_MS = 45000;
// thumbnails made in the encode worker (60 fps pass, Nov 21); ?texthumbmain=1 = on the main thread (old)
const WORKER_THUMBS = !/[?&]texthumbmain=1\b/.test(QS);
// <img> textures (TextureLoader: the house, characters, signs): the file is fetched again. ?texdropimg=0 keeps them
const IMAGE_ON = !/[?&]texdropimg=0\b/.test(QS);
const IMAGE_MIN_BYTES = 1 << 20;
const IMAGE_DELAY_MS = 20000;
// bitmaps of cached models that were never drawn: dropped after NEVER_DELAY_MS (the first draw shows the thumbnail
// for the few frames the decode takes). ?texdropnever=0 keeps them
const NEVER_ON = !/[?&]texdropnever=0\b/.test(QS);
const NEVER_DELAY_MS = 120000;

// ImageBitmap -> { blob, opts }: how to decode it again (filled by the createImageBitmap wrapper)
const recipes = new WeakMap();
// thumbnail ImageBitmap -> its record (an upload of a thumbnail starts the full re-decode)
const thumbOf = new WeakMap();
const records = new Set();
const recordOf = new WeakMap(); // Source -> record
const canvasRedraws = new WeakMap(); // canvas -> how often game code drew into it after its pixels were dropped
const seenUser = new WeakSet();
let renderDepth = 0;
let rendererRef = null;

export const texDropStats = {
  sources: 0,
  live: 0,
  dropped: 0,
  droppedMB: 0,
  drops: 0,
  reloads: 0,
  reloadMs: 0,
  thumbUploads: 0,
  stubReads: 0,
  kept: 0,
  canvases: 0,
  canvasDrops: 0,
  canvasRestores: 0,
  canvasEncodeMs: 0,
  images: 0,
  reads: DEBUG ? {} : undefined,
};

// Remember the encoded bytes behind every ImageBitmap decoded from a Blob (GLTFLoader's ImageBitmapLoader, the
// game's own fetch + createImageBitmap). Bitmaps made from canvases or other bitmaps have no recipe and are never
// dropped.
function wrapCreateImageBitmap() {
  const create0 = globalThis.createImageBitmap;
  if (create0.__psTexDrop) return;
  const wrapped = function createImageBitmap(src, ...rest) {
    const p = create0.call(this, src, ...rest);
    if (typeof Blob === 'undefined' || !(src instanceof Blob)) return p;
    // only the (blob, options) form; a crop rectangle would need its own recipe
    if (rest.length > 1) return p;
    const opts = rest[0] ? { ...rest[0] } : undefined;
    return p.then((bmp) => {
      recipes.set(bmp, { blob: src, opts });
      return bmp;
    });
  };
  wrapped.__psTexDrop = true;
  globalThis.createImageBitmap = wrapped;
}

function bytesOf(w, h) {
  return w * h * 4;
}

function isBigCanvas(x) {
  if (!CANVAS_ON || !x) return false;
  const isCanvas =
    (typeof HTMLCanvasElement !== 'undefined' &&
      x instanceof HTMLCanvasElement) ||
    (typeof OffscreenCanvas !== 'undefined' && x instanceof OffscreenCanvas);
  if (!isCanvas || x.isConnected) return false;
  return x.width * x.height * 4 >= CANVAS_MIN_BYTES;
}

function isBigImage(x) {
  if (
    !IMAGE_ON ||
    typeof HTMLImageElement === 'undefined' ||
    !(x instanceof HTMLImageElement)
  ) {
    return false;
  }
  if (!x.complete || x.isConnected || !x.naturalWidth) return false;
  // a revoked blob: URL cannot be fetched again
  if (!/^(https?|app|file|data):/.test(x.currentSrc || x.src)) return false;
  return x.naturalWidth * x.naturalHeight * 4 >= IMAGE_MIN_BYTES;
}

function isBitmap(x) {
  return typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap;
}

// Turn `source.data` into an accessor run by this module. The record keeps the live bitmap, the thumbnail and the
// recipe; the source itself is only weakly held, so a forgotten texture is still collected.
function newRecord(source, w, h) {
  return {
    src: new WeakRef(source),
    users: [],
    bitmap: null,
    thumb: null,
    stub: { width: w, height: h, complete: false, __psDropped: true },
    w,
    h,
    blob: null,
    opts: undefined,
    canvasRef: null, // canvas records: the canvas the pixels came from (game code may draw into it again)
    state: 'live', // live | thumbing | dropped; canvas records start as canvas -> encoding -> dropped
    lastBump: performance.now(),
    reloading: false,
    thumbOnGpu: false,
    keep: false,
  };
}

function register(source, bmp, recipe) {
  const rec = newRecord(source, bmp.width, bmp.height);
  rec.bitmap = bmp;
  rec.blob = recipe.blob;
  rec.opts = recipe.opts;
  installAccessor(rec, source);
  records.add(rec);
  recordOf.set(source, rec);
  texDropStats.sources++;
  return rec;
}

// a big canvas texture: a candidate only (source.data stays the canvas) until it has been quiet for CANVAS_DELAY_MS
function registerCanvas(source, cv, isImage) {
  const rec = newRecord(source, cv.width, cv.height);
  rec.state = 'canvas';
  rec.elRef = new WeakRef(cv);
  rec.isImage = !!isImage;
  // an image cannot be drawn into: only a canvas is restored when its texture asks for an upload again
  if (!isImage) rec.canvasRef = new WeakRef(cv);
  records.add(rec);
  recordOf.set(source, rec);
  if (isImage) texDropStats.images++;
  else texDropStats.canvases++;
  return rec;
}

function installAccessor(rec, source) {
  Object.defineProperty(source, 'data', {
    configurable: true,
    enumerable: true,
    get() {
      return readData(rec);
    },
    set(v) {
      writeData(rec, source, v);
    },
  });
}

function readData(rec) {
  if (rec.state !== 'dropped') return rec.bitmap;
  if (renderDepth > 0) return rec.thumb;
  texDropStats.stubReads++;
  if (DEBUG) noteRead();
  return rec.stub;
}

// game code assigned a new image: the source is a plain one again
function writeData(rec, source, v) {
  if (v === rec.bitmap && rec.state !== 'dropped') return;
  unregister(rec, source);
  source.data = v;
}

function unregister(rec, source) {
  records.delete(rec);
  if (source) {
    recordOf.delete(source);
    // a canvas candidate never got the accessor: its data is the plain canvas property
    if (rec.state !== 'canvas' && rec.state !== 'encoding') delete source.data;
  }
  if (rec.thumb) rec.thumb.close();
  rec.thumb = null;
  rec.state = 'gone';
}

// debugging aid: where game code reads an image whose pixels were dropped
function noteRead() {
  const lines = (new Error().stack || '').split('\n').slice(3, 6);
  const key = lines
    .map((l) =>
      l
        .trim()
        .replace(/^at /, '')
        .replace(/\(.*\/(src\/[^?)]*).*\)/, '$1'),
    )
    .join(' < ');
  const r = texDropStats.reads;
  r[key] = (r[key] || 0) + 1;
}

// a texture asked for an upload: remember it as a user of its source; a dropped source starts decoding at once
function onNeedsUpdate(tex) {
  const source = tex.source;
  if (!source) return;
  let rec = recordOf.get(source);
  // game code drew into a canvas whose pixels were moved to a Blob: the canvas is the image again
  if (
    rec &&
    rec.canvasRef &&
    rec.state !== 'canvas' &&
    rec.state !== 'encoding'
  ) {
    const cv = rec.canvasRef.deref();
    if (cv) {
      const redraws = (canvasRedraws.get(cv) || 0) + 1;
      canvasRedraws.set(cv, redraws);
      if (rec.bitmap) rec.bitmap.close();
      else texDropStats.droppedMB -= bytesOf(rec.w, rec.h) / 1048576;
      rec.bitmap = null;
      unregister(rec, source);
      source.data = cv;
      rec = null;
      texDropStats.canvasRestores++;
    }
  }
  if (!rec) {
    const img = source.data;
    if (isBigCanvas(img)) {
      // a canvas that game code keeps redrawing stays a canvas
      if ((canvasRedraws.get(img) || 0) >= 2) return;
      rec = registerCanvas(source, img, false);
    } else if (isBigImage(img)) {
      rec = registerCanvas(source, img, true);
    } else {
      if (!isBitmap(img)) return;
      const recipe = recipes.get(img);
      if (!recipe) return;
      rec = register(source, img, recipe);
    }
  }
  if (!seenUser.has(tex)) {
    seenUser.add(tex);
    rec.users.push(new WeakRef(tex));
  }
  rec.lastBump = performance.now();
  if (rec.state === 'dropped') reload(rec);
}

function hookNeedsUpdate() {
  const proto = THREE.Texture.prototype;
  if (proto._psTexDropHook) return;
  const d = Object.getOwnPropertyDescriptor(proto, 'needsUpdate');
  if (!d || !d.set) return;
  proto._psTexDropHook = true;
  Object.defineProperty(proto, 'needsUpdate', {
    configurable: true,
    get: d.get,
    set(v) {
      d.set.call(this, v);
      if (v === true) onNeedsUpdate(this);
    },
  });
}

if (ON) {
  wrapCreateImageBitmap();
  hookNeedsUpdate();
}

// a drawable image of a texture for code that only needs its colors at low resolution (render/farProxy.v2.js): the
// full bitmap while it is held, else the thumbnail; null when neither is there (a dropped texture before its thumbnail)
export function lowResImage(tex) {
  const source = tex?.source;
  const rec = source ? recordOf.get(source) : null;
  if (!rec) return tex?.image || null;
  if (rec.state !== 'dropped') return rec.bitmap || tex.image || null;
  return rec.thumb || null;
}

// mark every texture under `root` (an Object3D, a material or a texture) as one whose pixels game code reads later
export function keepCpuImages(root) {
  const mark = (t) => {
    if (t && t.isTexture) t.userData.keepCpu = true;
  };
  const markMaterial = (m) => {
    if (!m) return;
    for (const k in m) mark(m[k]);
  };
  if (!root) return;
  if (root.isTexture) mark(root);
  else if (root.isMaterial) markMaterial(root);
  else if (root.traverse) {
    root.traverse((o) => {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(markMaterial);
    });
  }
}

// ---------------------------------------------------------------- reload (thumbnail uploaded -> full image back)
const queue = [];
let running = 0;

function reload(rec) {
  if (rec.reloading || rec.state !== 'dropped') return;
  rec.reloading = true;
  queue.push(rec);
  pump();
}

function pump() {
  while (running < RELOAD_CONCURRENCY && queue.length) {
    const rec = queue.shift();
    running++;
    decodeAgain(rec).finally(() => {
      running--;
      pump();
    });
  }
}

async function decodeAgain(rec) {
  const t0 = performance.now();
  let bmp = null;
  try {
    bmp = await createImageBitmap(rec.blob, rec.opts);
  } catch (e) {
    console.warn('[texDrop] re-decode failed', e);
  }
  rec.reloading = false;
  if (!bmp) return;
  if (rec.state !== 'dropped') {
    bmp.close();
    return;
  }
  rec.bitmap = bmp;
  rec.state = 'live';
  rec.lastBump = performance.now();
  texDropStats.reloads++;
  texDropStats.reloadMs += performance.now() - t0;
  texDropStats.droppedMB -= bytesOf(rec.w, rec.h) / 1048576;
  if (rec.thumbOnGpu) {
    // the GPU copies hold the thumbnail in thumbnail-sized storage: free them, the next draw uploads the full image
    rec.thumbOnGpu = false;
    for (const ref of rec.users) {
      const t = ref.deref();
      if (t) t.dispose();
    }
  }
}

// ---------------------------------------------------------------- drop (all users uploaded -> close the bitmap)
// 'drawn': every user that was drawn has the current pixels on the GPU; 'never': no user was drawn yet (a cached
// model); false: an upload is pending or the pixels must stay
function readyToDrop(rec, props, source) {
  let uploaded = 0;
  let pending = false;
  let w = 0;
  for (let i = 0; i < rec.users.length; i++) {
    const t = rec.users[i].deref();
    if (!t || t.source !== source) continue;
    rec.users[w++] = rec.users[i];
    if (t.userData && t.userData.keepCpu) rec.keep = true;
    if (!props.has(t)) continue;
    const p = props.get(t);
    if (p.__webglInit === undefined) continue;
    // a user that started its upload but has not finished it (or was changed since) still needs the pixels
    if (p.__version !== t.version || !p.__webglTexture) pending = true;
    else uploaded++;
  }
  rec.users.length = w;
  if (rec.keep || pending) return false;
  if (uploaded === 0) return 'never';
  if (!props.has(source) || props.get(source).__version !== source.version)
    return false;
  return 'drawn';
}

function thumbSize(w, h) {
  const k = Math.min(1, THUMB / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

function drop(rec) {
  rec.state = 'thumbing';
  const bmp = rec.bitmap;
  const started = performance.now();
  const done = (thumb) => {
    // a new user (clone) or an image change since the thumbnail was started: keep the pixels for now
    const bumped = rec.lastBump > started;
    if (bumped && rec.state === 'thumbing') rec.state = 'live';
    if (rec.state !== 'thumbing' || rec.bitmap !== bmp) {
      if (thumb && thumb !== rec.thumb) thumb.close();
      return;
    }
    if (thumb !== rec.thumb) {
      rec.thumb = thumb;
      thumbOf.set(thumb, rec);
    }
    bmp.close();
    rec.bitmap = null;
    rec.state = 'dropped';
    texDropStats.drops++;
    texDropStats.droppedMB += bytesOf(rec.w, rec.h) / 1048576;
  };
  if (rec.thumb) {
    done(rec.thumb);
    return;
  }
  const [tw, th] = thumbSize(rec.w, rec.h);
  const opts = {
    resizeWidth: tw,
    resizeHeight: th,
    resizeQuality: 'medium',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  };
  const fail = () => {
    if (rec.state === 'thumbing') rec.state = 'live';
  };
  // (a worker thumbnail would need a structured clone of the bitmap: as costly on this thread as the resize itself)
  createImageBitmap(bmp, opts).then(done, fail);
}

// unpack settings the upload of a canvas used, as ImageBitmap options (a bitmap ignores the GL unpack flags)
function canvasDecodeOpts(rec) {
  let flip = null;
  let premul = null;
  for (const ref of rec.users) {
    const t = ref.deref();
    if (!t) continue;
    if (flip === null) {
      flip = t.flipY;
      premul = t.premultiplyAlpha;
    } else if (flip !== t.flipY || premul !== t.premultiplyAlpha) {
      return null;
    }
  }
  if (flip === null) return null;
  return {
    premultiplyAlpha: premul ? 'premultiply' : 'none',
    colorSpaceConversion: 'none',
    imageOrientation: flip ? 'flipY' : 'from-image',
  };
}

let canvasEncoding = false;
let imageFetches = 0;

// the file of an <img> (fetched again: same bytes, from the HTTP cache or the app's own files), or a PNG of a canvas
async function encodedBytes(el, isImage, thumb) {
  if (isImage) {
    const r = await fetch(el.currentSrc || el.src);
    return { blob: r.ok ? await r.blob() : null, thumb: null };
  }
  // a snapshot of the canvas (unpremultiplied, as the upload saw it), encoded (and thumbnailed) in a worker
  const bmp = await createImageBitmap(el, {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const r = await encodeInWorker(bmp, WORKER_THUMBS ? { thumb } : {});
  return r || { blob: null, thumb: null };
}

let encoder = null;
let encodeId = 0;
const encodeWaits = new Map();

function encodeInWorker(bmp, msg = {}) {
  if (!encoder) {
    encoder = new Worker(new URL('./texEncodeWorker.js', import.meta.url), {
      type: 'module',
    });
    encoder.onmessage = (e) => {
      const { id, blob, thumb, error } = e.data;
      const done = encodeWaits.get(id);
      encodeWaits.delete(id);
      if (done) done(error ? null : { blob, thumb });
    };
  }
  const id = ++encodeId;
  return new Promise((res) => {
    encodeWaits.set(id, res);
    encoder.postMessage({ id, bmp, ...msg }, [bmp]);
  });
}

// PNG of the canvas into a Blob, a thumbnail, then the source forgets the canvas
async function encodeCanvas(rec, source) {
  const cv = source.data;
  const opts = canvasDecodeOpts(rec);
  if (!opts || cv !== rec.elRef.deref()) {
    rec.keep = true;
    return;
  }
  if (rec.isImage) imageFetches++;
  else canvasEncoding = true;
  rec.state = 'encoding';
  const started = performance.now();
  try {
    const [tw, th] = thumbSize(rec.w, rec.h);
    const topts = {
      ...opts,
      resizeWidth: tw,
      resizeHeight: th,
      resizeQuality: 'medium',
    };
    const enc = await encodedBytes(cv, rec.isImage, topts);
    const blob = enc.blob;
    const thumb = enc.thumb || (await createImageBitmap(cv, topts));
    const changed = rec.lastBump > started || source.data !== cv || !blob;
    if (changed || rec.state !== 'encoding') {
      thumb.close();
      if (rec.state === 'encoding') rec.state = 'canvas';
      return;
    }
    rec.blob = blob;
    rec.opts = opts;
    rec.thumb = thumb;
    thumbOf.set(thumb, rec);
    rec.state = 'dropped';
    installAccessor(rec, source);
    texDropStats.canvasDrops++;
    texDropStats.droppedMB += bytesOf(rec.w, rec.h) / 1048576;
  } catch (e) {
    rec.keep = true;
    if (rec.state === 'encoding') rec.state = 'canvas';
  } finally {
    if (rec.isImage) imageFetches--;
    else canvasEncoding = false;
    texDropStats.canvasEncodeMs += performance.now() - started;
  }
}

// debugging aid: MB of pixels still held, by record state (never drawn = a cached model that was not shown yet)
function census(renderer) {
  const props = renderer.properties;
  const out = {};
  for (const rec of records) {
    const source = rec.src.deref();
    if (!source) continue;
    let k = rec.state;
    if (k === 'live' || k === 'canvas') {
      const drawn = rec.users.some((r) => {
        const t = r.deref();
        return t && props.has(t) && props.get(t).__webglInit !== undefined;
      });
      k += drawn ? (rec.keep ? ':kept' : ':drawn') : ':neverDrawn';
      if (rec.isImage) k += ':img';
      else if (rec.canvasRef) k += ':canvas';
    }
    const e = out[k] || (out[k] = { n: 0, mb: 0 });
    e.n++;
    if (k !== 'dropped') e.mb += bytesOf(rec.w, rec.h) / 1048576;
  }
  for (const e of Object.values(out)) e.mb = Math.round(e.mb);
  return out;
}

// perf (Nov 22, ?texquiet=0 = old): reading a big canvas back (createImageBitmap on a GPU canvas) stalls the main thread
// for tens of ms between two frames. While the camera travels (driving, flying, a chase) that is a visible hitch, so
// canvas drops wait until the camera has been slow for a few seconds (on foot, at a light, in a menu).
const QUIET = !/[?&]texquiet=0\b/.test(QS);
const QUIET_MOVE_M = 5; // camera travel per scan (1 s) that counts as moving
const QUIET_WAIT_MS = 3000;
let gameRef = null;
let lastCam = null;
let movingUntil = 0;
function cameraMoving(now) {
  const p = gameRef?.camera?.position;
  if (!QUIET || !p) return false;
  if (lastCam) {
    const d = Math.hypot(p.x - lastCam.x, p.y - lastCam.y, p.z - lastCam.z);
    if (d > QUIET_MOVE_M) movingUntil = now + QUIET_WAIT_MS;
  }
  lastCam = { x: p.x, y: p.y, z: p.z };
  return now < movingUntil;
}

// perf (Nov 25, the swamp fight crash): reading a canvas back and making thumbnails are main-thread work too; in a
// gunfight every frame counts, so nothing is dropped from the first shot or hit until COMBAT_QUIET_MS after the last
// one (a few hundred MB more held for that time). ?texcombat=0 = old.
const COMBAT_GATE = !/[?&]texcombat=0\b/.test(QS);
const COMBAT_QUIET_MS = 20000;
let combatUntil = 0;
function noteCombat() {
  combatUntil = performance.now() + COMBAT_QUIET_MS;
}
function inCombat(now) {
  return COMBAT_GATE && now < combatUntil;
}

function scan() {
  const renderer = rendererRef;
  const props = renderer.properties;
  const now = performance.now();
  if (inCombat(now)) {
    texDropStats.combatSkips = (texDropStats.combatSkips || 0) + 1;
    return;
  }
  const moving = cameraMoving(now);
  let drops = 0;
  let live = 0;
  let dropped = 0;
  for (const rec of records) {
    const source = rec.src.deref();
    if (!source) {
      // the texture was collected: free its pixels now instead of at the bitmap's own finalization
      if (rec.bitmap) rec.bitmap.close();
      rec.bitmap = null;
      unregister(rec, null);
      continue;
    }
    if (rec.state === 'dropped') {
      dropped++;
      continue;
    }
    live++;
    if (rec.state === 'canvas') {
      const quiet = rec.isImage ? IMAGE_DELAY_MS : CANVAS_DELAY_MS;
      const busy = rec.isImage
        ? imageFetches >= RELOAD_CONCURRENCY
        : canvasEncoding;
      if (busy || now - rec.lastBump < quiet) continue;
      if (moving && !rec.isImage) continue;
      if (readyToDrop(rec, props, source) !== 'drawn') continue;
      encodeCanvas(rec, source);
      continue;
    }
    if (rec.state !== 'live' || drops >= MAX_DROPS_PER_SCAN) continue;
    if (now - rec.lastBump < DROP_DELAY_MS || rec.reloading) continue;
    const ready = readyToDrop(rec, props, source);
    if (!ready) continue;
    // a model loaded but not shown yet keeps its pixels for a while (it is usually shown soon after loading)
    if (ready === 'never' && (!NEVER_ON || now - rec.lastBump < NEVER_DELAY_MS))
      continue;
    drop(rec);
    drops++;
  }
  let kept = 0;
  for (const rec of records) if (rec.keep) kept++;
  texDropStats.live = live;
  texDropStats.dropped = dropped;
  texDropStats.kept = kept;
}

// renderer hooks: which reads come from three.js (render / upload) and which uploads got a thumbnail
function wrapRendererCall(renderer, name) {
  const f0 = renderer[name];
  if (typeof f0 !== 'function') return;
  renderer[name] = function (...args) {
    renderDepth++;
    try {
      return f0.apply(this, args);
    } finally {
      renderDepth--;
    }
  };
}

function noteThumbUpload(image) {
  const rec = image && thumbOf.get(image);
  if (!rec || rec.state !== 'dropped') return;
  rec.thumbOnGpu = true;
  texDropStats.thumbUploads++;
  reload(rec);
}

// three.js replaces renderer.state when a lost context is restored, so the upload hooks are installed again then
function hookState(renderer) {
  const state = renderer.state;
  if (!state || state.__psTexDrop) return;
  state.__psTexDrop = true;
  for (const name of ['texSubImage2D', 'texImage2D']) {
    const f0 = state[name];
    if (typeof f0 !== 'function') continue;
    state[name] = function (...args) {
      noteThumbUpload(args[args.length - 1]);
      return f0.apply(this, args);
    };
  }
}

export function initV2(game) {
  const renderer = game.renderer;
  if (!ON || !renderer?.properties?.has) return;
  rendererRef = renderer;
  gameRef = game;
  game.texDrop = texDropStats;
  game.on?.('shot', noteCombat);
  game.on?.('hit', noteCombat);
  texDropStats.census = () => census(renderer);
  for (const name of [
    'render',
    'compile',
    'compileAsync',
    'initTexture',
    'copyTextureToTexture',
  ]) {
    wrapRendererCall(renderer, name);
  }
  hookState(renderer);
  renderer.domElement?.addEventListener('webglcontextrestored', () => {
    // runs after three.js's own handler (registered first): the new state object needs the hooks again
    hookState(renderer);
  });
  setInterval(() => {
    if (game.contextGuard?.lost) return;
    try {
      scan();
    } catch (e) {
      console.warn('[texDrop]', e);
    }
  }, SCAN_MS);
}

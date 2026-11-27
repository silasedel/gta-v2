// GPU texture janitor (Nov 20, after the 24-minute crash: GPU memory 3.6 -> 8 GB, textures on the GPU 1,300 -> 3,800
// over a 15-minute tour, no end in sight).
//
// Several caches keep every texture they ever made: interior wall / floor surfaces (three canvases per surface and
// color, ~340 after one tour), the people's texture sets (every character type the crowd ever showed), far-crowd
// impostor bakes, sign canvases. Each one stayed on the GPU for good, even when no object had drawn it for many minutes.
// The janitor frees the GPU copy of any texture that has not been bound for a draw in UNUSED_S seconds. three.js keeps
// the image on the texture, so if the texture is drawn again later it is simply uploaded again (one small upload, like
// the first time). Render targets, video, cube and depth textures are never touched.
//
// How "used" is known: three.js binds a texture through renderer.state.bindTexture() for every draw that samples it
// (even when it is already bound), so that call stamps the WebGL texture with the time. Textures are found through the
// needsUpdate setter (every uploaded texture had needsUpdate = true at least once).
//
// Textures dropped without dispose() (Nov 20 census in the app: 4,475 textures on the GPU, only ~2,000 texture objects
// still alive): three.js deletes a GPU texture only in dispose(); a texture object that is simply forgotten is garbage
// collected and its GPU copy stays forever. So a texture is held STRONGLY while it is on the GPU (it cannot be collected
// with its GPU copy still there); once the janitor has disposed it, or it has left the GPU by itself, it is only held
// weakly again and may be collected normally.
// ?texjanitor=0 turns it off. game.texJanitor = { tracked, onGpu, freed, freedMB, lastScanMs, ages() }.
import * as THREE from 'three';
// first: wraps createImageBitmap before any model loads (CPU copies of uploaded model textures are dropped)
import './texCpuDrop.v2.js';

export const order = 6;

const ON = !(
  typeof location !== 'undefined' && /[?&]texjanitor=0\b/.test(location.search)
);
// ?texunused=<s> shortens it for tests
const UNUSED_Q =
  typeof location !== 'undefined' &&
  location.search.match(/[?&]texunused=(\d+)/);
const UNUSED_S = UNUSED_Q ? +UNUSED_Q[1] : 120;
const SCAN_EVERY_S = 10;

const strong = new Set(); // textures that are (or are about to be) on the GPU
let weak = []; // WeakRefs of textures that are not on the GPU
const seen = new WeakSet();

// remember every texture that asks for an upload (held strongly until it is known to be off the GPU)
function hookNeedsUpdate() {
  const proto = THREE.Texture.prototype;
  const d = Object.getOwnPropertyDescriptor(proto, 'needsUpdate');
  if (!d || !d.set || proto._psJanitorHook) return;
  proto._psJanitorHook = true;
  Object.defineProperty(proto, 'needsUpdate', {
    configurable: true,
    get: d.get,
    set(v) {
      d.set.call(this, v);
      if (v === true && !seen.has(this)) {
        seen.add(this);
        strong.add(this);
      }
    },
  });
}

if (ON) hookNeedsUpdate();

// a texture whose GPU copy can be dropped and rebuilt later from what the texture still holds
function reuploadable(t) {
  if (t.isRenderTargetTexture || t.isVideoTexture || t.isCubeTexture)
    return false;
  if (
    t.isDepthTexture ||
    t.isFramebufferTexture ||
    t.isData3DTexture ||
    t.isDataArrayTexture
  ) {
    return false;
  }
  if (t.userData && t.userData.keepGpu) return false;
  const img = t.image;
  if (!img) return false;
  if (t.isDataTexture) return !!img.data;
  if (t.isCompressedTexture)
    return Array.isArray(t.mipmaps) && t.mipmaps.length > 0;
  // a closed ImageBitmap or a canvas shrunk to nothing cannot be uploaded again
  return (img.width || 0) > 0 && (img.height || 0) > 0;
}

// rough GPU size (RGBA8 plus a mip chain), for the stats only
function approxMB(t) {
  const img = t.image;
  const w = img?.width || 0;
  const h = img?.height || 0;
  return (w * h * 4 * (t.generateMipmaps ? 1.33 : 1)) / 1048576;
}

export function initV2(game) {
  const renderer = game.renderer;
  if (!ON || !renderer?.state?.bindTexture || !renderer.properties?.has) return;
  const stats = { tracked: 0, onGpu: 0, freed: 0, freedMB: 0, lastScanMs: 0 };
  game.texJanitor = stats;
  // debugging aid: GPU-resident tracked textures by seconds since last bound (and how many could be freed)
  stats.ages = () => {
    const out = {
      onGpu: 0,
      never: 0,
      lt30: 0,
      lt120: 0,
      older: 0,
      olderKept: 0,
      clock: Math.round(now / 1000),
    };
    for (const t of strong) {
      const gl = glOf(t);
      if (!gl) continue;
      out.onGpu++;
      if (gl.__psUsed === undefined) {
        out.never++;
        continue;
      }
      const a = (now - gl.__psUsed) / 1000;
      if (a < 30) out.lt30++;
      else if (a < 120) out.lt120++;
      else {
        out.older++;
        if (!reuploadable(t)) out.olderKept++;
      }
    }
    return out;
  };

  // The janitor's clock runs only while the game world is drawn: a pause menu, a hidden window or a loading screen
  // stops it, so coming back never finds every texture freed (and re-uploads them all in one frame).
  let now = 0;
  let lastReal = performance.now();
  const render0 = renderer.render;
  renderer.render = function render(scene, camera) {
    if (scene === game.scene) {
      const t = performance.now();
      now += Math.min(100, Math.max(0, t - lastReal));
      lastReal = t;
    }
    return render0.call(this, scene, camera);
  };

  // stamp each WebGL texture with the (game) time a draw last bound it
  function hookBind() {
    const state = renderer.state;
    if (state.__psJanitor) return;
    state.__psJanitor = true;
    const bind0 = state.bindTexture;
    state.bindTexture = function bindTexture(type, tex, slot) {
      if (tex) tex.__psUsed = now;
      return bind0.call(this, type, tex, slot);
    };
  }
  hookBind();
  // a restored context comes with new renderer.state / renderer.properties objects (read through renderer below)
  renderer.domElement?.addEventListener('webglcontextrestored', hookBind);

  const glOf = (t) => {
    const p = renderer.properties;
    return p.has(t) ? p.get(t).__webglTexture : null;
  };

  // one scan: free textures unused for UNUSED_S seconds, move textures between the strong and weak sets
  function scan() {
    const t0 = now;
    const tReal = performance.now();
    let onGpu = 0;
    for (const t of strong) {
      const gl = glOf(t);
      if (!gl) {
        // not uploaded (yet, or any more): after two scans off the GPU it may be collected like any object
        t.__psOff = (t.__psOff || 0) + 1;
        if (t.__psOff >= 2) {
          strong.delete(t);
          weak.push(new WeakRef(t));
        }
        continue;
      }
      t.__psOff = 0;
      if (gl.__psUsed === undefined) {
        // uploaded but never seen bound since the janitor started: start its clock now
        gl.__psUsed = t0;
      }
      if (t0 - gl.__psUsed < UNUSED_S * 1000 || !reuploadable(t)) {
        onGpu++;
        continue;
      }
      stats.freedMB += approxMB(t);
      stats.freed++;
      t.dispose();
      strong.delete(t);
      weak.push(new WeakRef(t));
    }
    // a weakly held texture that was drawn (uploaded) again is held strongly again
    let w = 0;
    for (let i = 0; i < weak.length; i++) {
      const t = weak[i].deref();
      if (!t) continue;
      if (glOf(t)) {
        t.__psOff = 0;
        strong.add(t);
        onGpu++;
        continue;
      }
      weak[w++] = weak[i];
    }
    weak.length = w;
    stats.tracked = strong.size + w;
    stats.onGpu = onGpu;
    stats.lastScanMs = +(performance.now() - tReal).toFixed(2);
  }

  setInterval(() => {
    // not while the context is lost (nothing to free) or the game is paused in the background
    if (game.contextGuard?.lost) return;
    try {
      scan();
    } catch (e) {
      console.warn('[texJanitor]', e);
    }
  }, SCAN_EVERY_S * 1000);
}

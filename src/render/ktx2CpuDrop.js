// CPU copies of GPU-compressed (KTX2) textures (Nov 25, full-resolution textures).
//
// Why: a KTX2 texture is transcoded in a worker into mip levels (ArrayBuffers) that three.js keeps on the texture
// after the upload: ~5.6 MB of V8 external memory for every 2K map. That is the memory the Nov 20 GC round took off
// the image textures (texCpuDrop.v2.js: full mark-compacts every few hundred ms when external memory grew).
//
// What: the .ktx2 file bytes are kept as a Blob (browser process, not the renderer's V8 heap). After the real
// upload the mip levels are swapped for a tiny 4 x 4 placeholder of the same GPU format; the GPU keeps the real
// texture. If the texture is uploaded again (the janitor freed it, a context loss), the placeholder goes up first,
// the file is transcoded again, and the texture is rebuilt from it (dispose + upload of the real mips).
//
// Textures of models that are loaded but not drawn (cached, hidden, out of range) drop their mips after NEVER_MS
// the same way (8 s: a fresh area loads ~2 GB of them in its first minute); their first upload is the placeholder,
// which starts the rebuild.
//
// texture.userData.gpuBytes keeps the real size for the stats (tools/v2/textures/texmem.mjs).
// ?ktx2drop=0 keeps the mip levels on the CPU.
// game.ktx2Drop = { tracked, dropped, droppedMB, neverDrawn, reloads, mostReloads }.

const ON = !(
  typeof location !== 'undefined' && /[?&]ktx2drop=0\b/.test(location.search)
);

const NEVER_MS = 8000;
const SWEEP_MS = 10000;

export const stats = {
  tracked: 0,
  dropped: 0,
  droppedMB: 0,
  neverDrawn: 0,
  reloads: 0,
  // the most reloads of one texture (a texture re-uploaded again and again would show here)
  mostReloads: 0,
};

// debugging aid: the drop state of one texture (null = not a tracked KTX2 texture)
stats.recordOf = (t) => {
  const r = records.get(t);
  return r
    ? { state: r.state, uploaded: r.uploaded, reloads: r.reloads || 0 }
    : null;
};

// textures not uploaded yet: [WeakRef, time tracked]
let waiting = [];
let sweeper = null;

// texture -> { blob, loader, state: 'real' | 'placeholder' | 'loading' | 'restoring' }
const records = new WeakMap();

// one 4 x 4 block of mid gray in the transcoded format, so a placeholder that reaches the screen for a frame reads as
// a neutral color instead of black or the ASTC error magenta (an all-zero ASTC block is invalid)
const ASTC_4X4 = 37808;
const RGB_ETC2 = 37492;
const RGBA_ETC2_EAC = 37496;
const RGB_ETC1 = 36196;
// ETC1 / ETC2 individual mode, both base colors 0x88, codeword 0: gray
const ETC_GRAY = [0x88, 0x88, 0x88, 0x00, 0x00, 0x00, 0x00, 0x00];
// ASTC LDR void-extent block: constant color (UNORM16 R, G, B, A) over the whole block
const ASTC_GRAY = [
  0xfc, 0xfd, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x80, 0x80, 0x80, 0x80, 0x80,
  0x80, 0xff, 0xff,
];
// EAC alpha block: base 255, multiplier 0 (opaque)
const EAC_OPAQUE = [0xff, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];

function grayBlock(format) {
  if (format === ASTC_4X4) {
    return ASTC_GRAY;
  }
  if (format === RGB_ETC2 || format === RGB_ETC1) {
    return ETC_GRAY;
  }
  if (format === RGBA_ETC2_EAC) {
    return EAC_OPAQUE.concat(ETC_GRAY);
  }
  // BC1 / BC3 / BC7 / PVRTC: zeros (black for a frame on GPUs without ASTC / ETC2)
  const eight = [33776, 33777, 35840];
  return new Array(eight.includes(format) ? 8 : 16).fill(0);
}

function placeholderMips(format) {
  const block = grayBlock(format);
  return [4, 2, 1].map((s) => ({
    data: new Uint8Array(block),
    width: s,
    height: s,
  }));
}

function mipBytes(mipmaps) {
  let b = 0;
  for (const m of mipmaps) {
    b += m.data ? m.data.byteLength : 0;
  }
  return b;
}

/** keep the file of a freshly transcoded KTX2 texture, so its mip levels can leave the CPU after the upload */
export function trackCompressed(texture, blob, loader) {
  if (
    !texture ||
    !texture.isCompressedTexture ||
    texture.isCompressedArrayTexture
  ) {
    return;
  }
  texture.userData.gpuBytes = mipBytes(texture.mipmaps);
  if (!ON || !blob) {
    return;
  }
  stats.tracked++;
  if (globalThis.game && !globalThis.game.ktx2Drop) {
    globalThis.game.ktx2Drop = stats;
  }
  register(texture, { blob, loader, state: 'real', uploaded: false });
  watchNeverDrawn(texture);
}

function watchNeverDrawn(texture) {
  waiting.push([new WeakRef(texture), performance.now()]);
  if (!sweeper) {
    sweeper = setInterval(sweepNeverDrawn, SWEEP_MS);
  }
}

// mips of textures that were never uploaded within NEVER_MS leave the CPU too
function sweepNeverDrawn() {
  const now = performance.now();
  const keep = [];
  for (const item of waiting) {
    const t = item[0].deref();
    const rec = t && records.get(t);
    if (!rec || rec.uploaded || rec.state !== 'real') {
      continue;
    }
    if (now - item[1] < NEVER_MS) {
      keep.push(item);
      continue;
    }
    stats.neverDrawn++;
    dropMips(t, rec);
  }
  waiting = keep;
}

function dropMips(t, rec) {
  stats.dropped++;
  stats.droppedMB += mipBytes(t.mipmaps) / 1048576;
  // texture.image keeps the real size: game code reads it (texel density, size checks), and three.js sizes the GPU
  // storage of a compressed texture from mipmaps[0], so the placeholder still uploads as 4 x 4
  t.mipmaps = placeholderMips(t.format);
  rec.state = 'placeholder';
}

// hooks on one texture: the upload callback, and clone() (a clone of a dropped texture holds only the placeholder,
// so it gets the same file and rebuilds itself on its first upload)
function register(texture, rec) {
  records.set(texture, rec);
  const prev = texture.onUpdate;
  texture.onUpdate = (t) => {
    if (prev) {
      prev(t);
    }
    afterUpload(t);
  };
  const baseClone = texture.clone;
  texture.clone = function () {
    const c = baseClone.call(this);
    const state = rec.state === 'real' ? 'real' : 'placeholder';
    register(c, { blob: rec.blob, loader: rec.loader, state, uploaded: false });
    if (state === 'real') {
      watchNeverDrawn(c);
    }
    return c;
  };
}

function afterUpload(t) {
  const rec = records.get(t);
  if (!rec) {
    return;
  }
  if (rec.state === 'placeholder') {
    reload(t, rec);
    return;
  }
  rec.uploaded = true;
  // keepCpu (the heroes) is for image textures read back or re-uploaded from a dropped bitmap; a compressed
  // texture can always be rebuilt from its file, so its mips leave the CPU too
  if (rec.state !== 'real') {
    return;
  }
  // the real mips are on the GPU now: only the placeholder stays on the texture
  dropMips(t, rec);
}

// the placeholder was uploaded (the real texture had left the GPU): transcode the file again and put it back
async function reload(t, rec) {
  rec.state = 'loading';
  stats.reloads++;
  rec.reloads = (rec.reloads || 0) + 1;
  stats.mostReloads = Math.max(stats.mostReloads, rec.reloads);
  try {
    const buffer = await rec.blob.arrayBuffer();
    const fresh = await rec.loader._createTextureRaw(buffer);
    t.mipmaps = fresh.mipmaps;
    t.image = fresh.image;
    fresh.mipmaps = [];
    // new storage of the real size: the GPU texture made for the placeholder is only 4 x 4
    rec.state = 'restoring';
    t.dispose();
    rec.state = 'real';
    t.needsUpdate = true;
    // if it is not drawn again (it left the view while transcoding), the sweep drops the mips again
    rec.uploaded = false;
    watchNeverDrawn(t);
  } catch (e) {
    console.warn('[ktx2] reload failed', e);
    rec.state = 'placeholder';
  }
}

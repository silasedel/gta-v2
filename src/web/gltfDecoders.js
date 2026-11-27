// Southline web (r2-web): every GLTFLoader in the game can read compressed models. The game creates ~20 GLTFLoaders
// (vegetation, street kit, buildings, Nico's house, weapons...); only the car / NPC ones had a Draco decoder. The web
// build compresses model geometry (tools/v2/web/glb-compress.mjs: Draco, 16-bit positions), so any loader without a
// decoder gets the shared one here, plus the meshopt decoder. Loaders that already set their own keep it.
// Loaded by src/web/entry.js before the engine (same GLTFLoader module instance as three/addons/...), and by
// src/main.js, which hands the renderer to initKTX2() once it exists.
//
// KTX2 (Nov 25, full-resolution textures): model textures rebuilt from the user's originals ship as GPU-compressed
// KTX2 (KHR_texture_basisu; UASTC -> ASTC 4x4 at 1 byte / pixel, ETC1S -> ETC2 at 0.5-1 byte / pixel, with mips), so a
// 2048 texture costs what a 1024 RGBA one did. tools/v2/textures/upgrade_glb.py writes them. Every GLTFLoader gets
// the shared KTX2Loader here once the renderer is known; loadKTX2Texture() is for the hero textures loaded by URL.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { trackCompressed } from '../render/ktx2CpuDrop.js';

let draco = null;
let ktx2 = null;
const base = () => new URL('assets/humans/draco/', document.baseURI).href;
const basisBase = () => new URL('assets/basis/', document.baseURI).href;

// every transcoded texture keeps its .ktx2 file as a Blob, so its mip levels can leave the CPU after the upload
// (src/render/ktx2CpuDrop.js); the copy is made before the buffer is handed (transferred) to the worker
if (!KTX2Loader.prototype._createTextureRaw) {
  const createTexture = KTX2Loader.prototype._createTexture;
  KTX2Loader.prototype._createTextureRaw = createTexture;
  KTX2Loader.prototype._createTexture = function (buffer, config) {
    const blob = new Blob([buffer]);
    return createTexture.call(this, buffer, config).then((t) => {
      trackCompressed(t, blob, this);
      return t;
    });
  };
}

/** the shared KTX2Loader (needs the renderer to pick the GPU format); safe to call more than once */
export function initKTX2(renderer) {
  if (ktx2 || !renderer) {
    return ktx2;
  }
  try {
    ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath(basisBase());
    ktx2.setWorkerLimit(2);
    ktx2.detectSupport(renderer);
  } catch (e) {
    console.warn('[ktx2] not available', e);
    ktx2 = null;
  }
  return ktx2;
}

export function getKTX2Loader() {
  return ktx2;
}

/** a .ktx2 texture by URL (glTF UV convention: never flipped; color space from the file) */
export function loadKTX2Texture(url) {
  if (!ktx2) {
    return Promise.reject(new Error('KTX2 loader not initialized'));
  }
  return ktx2.loadAsync(url);
}

const parse = GLTFLoader.prototype.parse;
if (!GLTFLoader.prototype.__slDecoders) {
  GLTFLoader.prototype.__slDecoders = true;
  GLTFLoader.prototype.parse = function (data, path, onLoad, onError) {
    try {
      if (!this.dracoLoader) {
        if (!draco) {
          draco = new DRACOLoader();
          draco.setDecoderPath(base());
        }
        this.setDRACOLoader(draco);
      }
      if (!this.meshoptDecoder) this.setMeshoptDecoder(MeshoptDecoder);
      if (!this.ktx2Loader && ktx2) this.setKTX2Loader(ktx2);
    } catch (e) {
      /* decoders are optional: uncompressed models still load */
    }
    const done = (gltf) => {
      releaseParserBuffers(gltf && gltf.parser);
      onLoad(gltf);
    };
    return parse.call(this, data, path, done, onError);
  };
}

// Nov 25 (heap audit after the KTX2 pass): the game keeps many gltf results, and each gltf.parser held the GLB's
// whole binary chunk (extensions.KHR_binary_glTF.body) plus a copy of every buffer view it read (parser.cache),
// image bytes included. With KTX2 images (~4 MB per 2K map instead of ~0.3 MB WebP) that kept hundreds of MB of
// file bytes in the V8 heap after the textures were on the GPU. Nothing in the game reads the parser after the
// load, so its buffers are dropped once the scene is built.
function releaseParserBuffers(parser) {
  if (!parser) {
    return;
  }
  try {
    const bin = parser.extensions && parser.extensions.KHR_binary_glTF;
    if (bin) {
      bin.body = null;
    }
    if (parser.cache && parser.cache.removeAll) {
      parser.cache.removeAll();
    }
    parser.sourceCache = {};
    parser.textureCache = {};
  } catch (e) {
    /* only a memory saving */
  }
}

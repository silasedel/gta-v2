// Small copies of GPU-compressed (KTX2) textures, read back from the GPU (Nov 25, full-resolution textures).
//
// Some game code measures a model texture on the CPU: the art calibration takes its mean color
// (src/world/art/calibrate.js), the far proxies a 32 x 32 color grid (src/render/farProxy.v2.js). A compressed map
// has no pixels on the CPU (the GPU format cannot be decoded in JS, and its mips leave the CPU after the upload), so
// the GPU draws it into a small render target that is read back. The sampler decodes sRGB maps, so the values of a
// color map come back linear; data maps come back as stored.
import * as THREE from 'three';
import { stats as dropStats } from './ktx2CpuDrop.js';

let kit = null;

function makeKit(size) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: [
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  gl_Position = vec4(position.xy, 0.0, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D map;',
      'varying vec2 vUv;',
      'void main() {',
      '  gl_FragColor = texture2D(map, vUv);',
      '}',
    ].join('\n'),
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  return {
    size,
    rt: new THREE.WebGLRenderTarget(size, size),
    mat,
    scene,
    cam: new THREE.Camera(),
    buf: new Uint8Array(size * size * 4),
  };
}

/**
 * RGBA bytes (size x size, row 0 = v 0 = the top row of a glTF map) of a compressed texture, or null when there is
 * no renderer yet. The texture is uploaded first if it is not on the GPU. Returns a shared buffer: copy what you keep.
 */
export function readCompressedTexture(tex, size = 32) {
  const r = globalThis.game?.renderer;
  if (!r || !tex || !tex.isCompressedTexture) {
    return null;
  }
  if (!kit || kit.size !== size) {
    kit = makeKit(size);
  }
  try {
    if (!r.properties.has(tex) || !r.properties.get(tex).__webglTexture) {
      // off the GPU with only its placeholder left: it would read as gray until it is rebuilt
      const rec = dropStats.recordOf(tex);
      if (rec && rec.state !== 'real') {
        return null;
      }
      r.initTexture(tex);
    }
    const prev = r.getRenderTarget();
    kit.mat.uniforms.map.value = tex;
    r.setRenderTarget(kit.rt);
    r.render(kit.scene, kit.cam);
    r.readRenderTargetPixels(kit.rt, 0, 0, size, size, kit.buf);
    r.setRenderTarget(prev);
    kit.mat.uniforms.map.value = null;
    return kit.buf;
  } catch (e) {
    return null;
  }
}

// Async read (Keys frame rate, Nov 26). readPixels above waits for the GPU to finish every queued draw before it returns:
// at the Keys the art calibration of streamed library materials did it about once a second, each a frame of 100-500 ms.
// This one draws the texture small the same way, copies it into a pixel buffer on the GPU and takes the bytes a few
// frames later, once a fence says the copy is done, so the main thread never waits. ?texreadsync=1 = the old blocking
// read for every caller.
export const ASYNC_READ = !(
  typeof location !== 'undefined' && /[?&]texreadsync=1\b/.test(location.search)
);
const pending = new Map(); // texture -> Promise of the bytes (or null)

/**
 * Promise of the RGBA bytes (size x size, own buffer) of a compressed texture, or null when it cannot be read.
 * Several calls for the same texture share one read.
 */
export function readCompressedTextureAsync(tex, size = 32) {
  if (pending.has(tex)) {
    return pending.get(tex);
  }
  const r = globalThis.game?.renderer;
  if (
    !r ||
    !tex ||
    !tex.isCompressedTexture ||
    !r.readRenderTargetPixelsAsync
  ) {
    return Promise.resolve(null);
  }
  if (!kit || kit.size !== size) {
    kit = makeKit(size);
  }
  let p;
  try {
    if (!r.properties.has(tex) || !r.properties.get(tex).__webglTexture) {
      const rec = dropStats.recordOf(tex);
      if (rec && rec.state !== 'real') {
        return Promise.resolve(null);
      }
      r.initTexture(tex);
    }
    const prev = r.getRenderTarget();
    kit.mat.uniforms.map.value = tex;
    r.setRenderTarget(kit.rt);
    r.render(kit.scene, kit.cam);
    // the copy is queued after this draw on the GPU, so the next read may reuse the target at once
    const buf = new Uint8Array(size * size * 4);
    p = r
      .readRenderTargetPixelsAsync(kit.rt, 0, 0, size, size, buf)
      .then(() => buf)
      .catch(() => null);
    r.setRenderTarget(prev);
    kit.mat.uniforms.map.value = null;
  } catch (e) {
    p = Promise.resolve(null);
  }
  const done = p.finally(() => pending.delete(tex));
  pending.set(tex, done);
  return done;
}

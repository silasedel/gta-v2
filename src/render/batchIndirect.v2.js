// BatchedMesh indirect texture (overnight 60 fps, Nov 22, Agent R).
// three.js BatchedMesh culls and sorts its instances on every render and then marks its indirect texture (the list of
// visible instance ids, a RED_INTEGER / UNSIGNED_INT texture) for upload, even when the list came out exactly the same as
// last frame. The city tile batches (src/world/miami/tileBatch.js, about 16 in a downtown or Keys view) therefore
// uploaded 16-24 small integer textures a frame. Under ANGLE-Metal each texSubImage2D of an integer texture is slow:
// in a CPU profile at the Keys, texture uploads were about a third of setProgram, the biggest per-draw cost.
// Here the list three.js just wrote is compared with the last list that was marked for upload. When it is the same, the
// upload request is withdrawn (the texture and source versions go back to what they were), so the GPU copy, which
// already holds that list, is reused. The draw itself is unchanged: same instances, same order, same multi-draw ranges.
// Correctness: every write either matches the last marked list or marks a new upload, so whenever the texture is bound
// the GPU copy equals the CPU list.
// ?batchind=0 turns it off (old behavior).
import * as THREE from 'three';

export const order = 6;

export function initV2(game) {
  if (
    typeof location !== 'undefined' &&
    /[?&]batchind=0\b/.test(location.search)
  ) {
    return;
  }
  const proto = THREE.BatchedMesh?.prototype;
  if (!proto || proto._psIndirectSkip) {
    return;
  }
  proto._psIndirectSkip = true;
  const stats = (game.batchIndirect = { on: true, kept: 0, uploads: 0 });
  const orig = proto.onBeforeRender;
  proto.onBeforeRender = function (
    renderer,
    scene,
    camera,
    geometry,
    material,
    group,
  ) {
    const tex = this._indirectTexture;
    if (!stats.on || !tex || !tex.image?.data) {
      return orig.call(
        this,
        renderer,
        scene,
        camera,
        geometry,
        material,
        group,
      );
    }
    const v0 = tex.version;
    const sv0 = tex.source.version;
    orig.call(this, renderer, scene, camera, geometry, material, group);
    if (tex.version !== v0 + 1) {
      return; // not touched (nothing to cull or sort), or touched elsewhere too: leave it
    }
    const arr = tex.image.data;
    const n = this._multiDrawCount;
    let prev = this._psIndPrev;
    if (prev && this._psIndTex === tex && v0 > 0 && this._psIndN === n) {
      let same = true;
      for (let i = 0; i < n; i++) {
        if (prev[i] !== arr[i]) {
          same = false;
          break;
        }
      }
      if (same) {
        tex.version = v0;
        tex.source.version = sv0;
        stats.kept++;
        return;
      }
    }
    if (!prev || prev.length < arr.length) {
      prev = this._psIndPrev = new arr.constructor(arr.length);
    }
    for (let i = 0; i < n; i++) {
      prev[i] = arr[i];
    }
    this._psIndN = n;
    this._psIndTex = tex; // a new texture (resize) has never been uploaded: it always uploads first
    stats.uploads++;
  };
}

// Empty draws (60 fps pass, Nov 22): three.js binds the program and uploads every uniform of an object (setProgram, the
// biggest per-draw CPU cost) before it finds that there is nothing to draw. Idle instance pools (count 0: far cypress
// LOD bands, wildlife, explosion and fan pools, picnic tables out of range) still cost a full draw each in the main view
// and the shadow maps. This skips a draw whose instance count is 0 or whose draw range is empty. Nothing visible
// changes: such a draw puts no pixel on screen.
// Installed inside the shader gate and the GPU janitor wrappers (lower order), so the janitor still sees the object as
// in use and never frees an idle pool's buffers. ?emptyskip=0 turns it off; game.emptySkip = { on, skipped }.
export const order = 940;

export function initV2(game) {
  const QS = typeof location !== 'undefined' ? location.search : '';
  if (/[?&]emptyskip=0\b/.test(QS)) return;
  const r = game.renderer;
  if (!r?.renderBufferDirect) return;
  const cfg = (game.emptySkip = { on: true, skipped: 0 });
  const orig = r.renderBufferDirect;
  r.renderBufferDirect = function (
    camera,
    scene,
    geometry,
    material,
    object,
    group,
  ) {
    if (cfg.on && object) {
      if (
        (object.isInstancedMesh && object.count === 0) ||
        (geometry &&
          !geometry.isInstancedBufferGeometry &&
          geometry.drawRange?.count === 0)
      ) {
        cfg.skipped++;
        return;
      }
    }
    return orig.call(this, camera, scene, geometry, material, object, group);
  };
}

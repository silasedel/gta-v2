// Waterfront dusk: everything drawn within 40 m of the camera (the diagonal white pole), and pixel-ID by hiding candidates
import n from './nightwin.steps.mjs';
const i = n.findIndex((s) => s.name === 'tp waterfront');
const NEAR = `(() => {
  const T = game.THREE, cam = game.camera, E = cam.position, out = [], bs = new T.Sphere(), m = new T.Matrix4(), v = new T.Vector3();
  const chain = (o) => { const a = []; for (let p = o; p && a.length < 6; p = p.parent) a.push(p.name || p.type); return a.join('<'); };
  game.scene.traverse((o) => {
    if (!o.isMesh && !o.isLine && !o.isPoints && !o.isSprite) return;
    let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; }
    if (!vis || !o.geometry) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (o.isInstancedMesh) {
      for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m); m.premultiply(o.matrixWorld); bs.copy(o.geometry.boundingSphere).applyMatrix4(m); const d = bs.center.distanceTo(E) - bs.radius; if (d < 40) out.push({ ch: chain(o), k, d: +d.toFixed(1), r: +bs.radius.toFixed(1), c: bs.center.toArray().map((x) => +x.toFixed(1)), mat: (o.material?.name || o.material?.type) }); }
    } else { bs.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); const d = bs.center.distanceTo(E) - bs.radius; if (d < 40 && bs.radius < 400) out.push({ ch: chain(o), d: +d.toFixed(1), r: +bs.radius.toFixed(1), c: bs.center.toArray().map((x) => +x.toFixed(1)), mat: (o.material?.name || o.material?.type), t: o.type }); }
  });
  return JSON.stringify(out.slice(0, 80));
})()`;
export default [
  ...n.slice(0, 1),
  ...n.slice(i, i + 2).map((s) => ({ ...s, shot: undefined })),
  { name: 'near', eval: NEAR },
];

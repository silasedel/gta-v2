// Everglades layered water: which water meshes draw at the gator spot, and what each one contributes (hidden in turn)
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
const CAM = `(() => { const T = game.THREE, E = new T.Vector3(-2283, 2.4, -1012), L = new T.Vector3(-2295, -0.2, -1022); game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(L); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return 1; })()`;
const LIST = `(() => { const T = game.THREE, cam = game.camera; const fr = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const out = []; window.__wm = []; game.scene.traverse((o) => { if (!o.isMesh || !o.visible) return; const n = (o.name || '') + ' ' + (o.material?.name || '') + ' ' + (o.parent?.name || ''); if (!/water|sea|ocean|glade|spring|seabed|shore|fresh|tannin|lily|swamp/i.test(n)) return; let ok = true; try { if (o.frustumCulled !== false) { o.geometry.computeBoundingSphere?.(); const s = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); ok = fr.intersectsSphere(s); } } catch (e) {} if (!ok) return; window.__wm.push(o); const p = new T.Vector3(); o.getWorldPosition(p); out.push({ i: window.__wm.length - 1, n: n.trim().slice(0, 70), y: +p.y.toFixed(2), ro: o.renderOrder, tr: !!o.material?.transparent, dw: o.material?.depthWrite }); }); return out; })()`;
const solo = (i) =>
  `(() => { const o = window.__wm[${i}]; if (!o) return 'none'; window.__wm.forEach((m) => (m.userData.__v = m.visible)); o.visible = false; return o.name || o.material?.name; })()`;
const restore = `(() => { window.__wm.forEach((m) => (m.visible = m.userData.__v ?? true)); return 1; })()`;
export default [
  { name: 'hide', eval: HIDE },
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 11; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(-2280, undefined, -1008, 0); return 1; })()`,
    wait: 10,
  },
  { name: 'cam', eval: CAM, wait: 6, shot: 'water_dbg_all.png' },
  { name: 'list', eval: LIST },
  ...[0, 1, 2, 3, 4, 5].flatMap((i) => [
    {
      name: 'hide ' + i,
      eval: solo(i),
      wait: 1.5,
      shot: `water_dbg_no${i}.png`,
    },
    { name: 'restore', eval: restore },
  ]),
];

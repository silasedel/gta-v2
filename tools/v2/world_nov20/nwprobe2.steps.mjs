// Brickell night view: which meshes / materials draw the white streak and the neon rings
export default [
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 22.5; game.teleport(300, undefined, 1800, 0); return 1; })()`,
    wait: 14,
  },
  {
    name: 'cam',
    eval: `(() => { const T = game.THREE, E = new T.Vector3(330, 8, 1820), L = new T.Vector3(0, 45, 1750); game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(L); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
    wait: 8,
  },
  {
    name: 'pick',
    eval: `(() => { const T = game.THREE, rc = new T.Raycaster(), out = []; for (const [x, y] of [[0.13, 0.87], [0.13, 0.75], [0.16, 0.91], [0.16, 0.95], [-0.32, 0.6], [-0.32, 0.55], [0.12, 0.6], [0.3, -0.05], [-0.3, 0.2]]) { rc.setFromCamera(new T.Vector2(x, y), game.camera); const h = rc.intersectObjects(game.scene.children, true).filter((h) => h.object.visible && !/sky|cloud/i.test(h.object.name))[0]; const m = h && (Array.isArray(h.object.material) ? h.object.material[h.face?.materialIndex || 0] : h.object.material); out.push(h ? { xy: [x, y], n: h.object.name, m: m?.name, em: m?.emissive?.getHexString?.(), ei: m?.emissiveIntensity, emap: !!m?.emissiveMap, metal: m?.metalness, rough: m?.roughness, p: h.object.parent?.name, d: +h.distance.toFixed(0) } : null); } return out; })()`,
  },
];

// what draws the fully lit round building in the Brickell night view
export default [
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 22.5; game.teleport(0, undefined, 1800, 0); return 1; })()`,
    wait: 14,
  },
  {
    name: 'cam',
    eval: `(() => { const T = game.THREE, E = new T.Vector3(60, 1.7, 1900), L = new T.Vector3(-40, 50, 1650); game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(L); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
    wait: 8,
  },
  {
    name: 'pick',
    eval: `(() => { const T = game.THREE, rc = new T.Raycaster(), out = []; for (const [x, y] of [[0.3, 0.11], [0.3, -0.1], [0.32, 0.3], [0.25, 0.0]]) { rc.setFromCamera(new T.Vector2(x, y), game.camera); const h = rc.intersectObjects(game.scene.children, true).filter((h) => h.object.visible && !/sky|cloud/i.test(h.object.name))[0]; out.push(h ? { n: h.object.name, m: h.object.material?.name, p: h.object.parent?.name, d: +h.distance.toFixed(1), inst: h.instanceId } : null); } return out; })()`,
  },
];

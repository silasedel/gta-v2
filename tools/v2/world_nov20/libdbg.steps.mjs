// Why the library buildings never draw: is the ticker's scene the rendered scene, do hooks fire there
export default [
  {
    name: 'tp',
    eval: `(() => { game.teleport(407, undefined, -110, 0); return 1; })()`,
    wait: 8,
  },
  {
    name: 'probe',
    eval: `(async () => { const T = game.THREE, L = globalThis.__libBuildings; let top = L.group; while (top.parent) top = top.parent;
      const mk = (parent) => { const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial()); m.position.set(game.camera.position.x, -500, game.camera.position.z); m.frustumCulled = false; m.userData.n = 0; m.onBeforeRender = () => m.userData.n++; parent.add(m); return m; };
      const a = mk(game.scene), b = mk(L.group), c = mk(L.group.parent);
      const tk = L.group.children.find((x) => x.name === 'library-buildings-ticker'); let tn = 0; const f = tk.onBeforeRender; tk.onBeforeRender = function (...q) { tn++; return f.apply(this, q); };
      const r = game.renderer, f0 = r.info.render.frame; await new Promise((res) => setTimeout(res, 2000));
      return { sameScene: top === game.scene, topName: top.name || top.type, frames: r.info.render.frame - f0, scene: a.userData.n, libGroup: b.userData.n, city: c.userData.n, ticker: tn, tkGeo: tk.geometry.attributes.position.count, tkDrawRange: tk.geometry.drawRange, tkLayers: tk.layers.mask, camLayers: game.camera.layers.mask, tkMatVisible: tk.material.visible, autoReset: r.info.autoReset, groupMatrixAuto: L.group.matrixAutoUpdate }; })()`,
  },
];

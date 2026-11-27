(() => {
  const g = game,
    T = g.THREE,
    NH = g.nicoHouse;
  const r = {};
  r.nh = NH
    ? {
        pos: NH.group?.position?.toArray(),
        toW0: NH.toWorld ? NH.toWorld(new T.Vector3(0, 0, 0)).toArray() : null,
        keys: Object.keys(NH).slice(0, 40),
      }
    : null;
  r.sea = g.city?.seaLevel;
  r.player = g.player?.position?.toArray();
  const u = g.env?.ocean?.uniforms || null;
  r.oceanRect = u?.uShoreRect?.value?.toArray();
  const mats = {};
  g.scene.traverse((o) => {
    if (o.isMesh) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const n = (m && m.name) || '?';
      mats[n] = (mats[n] || 0) + 1;
    }
  });
  r.mats = Object.entries(mats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 80);
  r.cars = (g.vehicles?.list || []).slice(0, 12).map((v) => ({
    n: v.spec?.name || v.name || v.id,
    p: v.body?.translation?.(),
    len: v.spec?.length,
    w: v.spec?.width,
    keys: Object.keys(v).slice(0, 30).join(','),
  }));
  r.ocean = Object.keys(g.env || {}).join(',');
  // shore probe: walk from the house toward the water in 8 directions and record land->water transitions
  const c = NH ? NH.toWorld(new T.Vector3(0, 0, 0)) : g.player.position;
  r.shores = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    let prev = null;
    for (let d = 0; d < 400; d += 2) {
      const x = c.x + Math.cos(a) * d,
        z = c.z + Math.sin(a) * d;
      const w = g.city.isWater(x, z);
      if (prev === false && w) {
        r.shores.push([
          k,
          d,
          +x.toFixed(1),
          +z.toFixed(1),
          +(
            g.city.groundHeightAt(x - Math.cos(a) * 4, z - Math.sin(a) * 4) || 0
          ).toFixed(2),
        ]);
        break;
      }
      prev = w;
    }
  }
  return JSON.stringify(r);
})();

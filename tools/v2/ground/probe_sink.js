(async () => {
  const T = game.THREE,
    R = game.RAPIER || window.RAPIER;
  game.teleport(-864, undefined, 3323.2, 0);
  await new Promise((r) => setTimeout(r, 16000));
  const ray = (x, y, z) => {
    const h = game.world.castRay(
      new R.Ray({ x, y: y + 4, z }, { x: 0, y: -1, z: 0 }),
      12,
      true,
    );
    return h ? y + 4 - (h.timeOfImpact ?? h.toi) : null;
  };
  const th = game.miamiData.terrainHeightAt,
    ter = game.city.terrain,
    out = [],
    M = new T.Matrix4(),
    P = new T.Vector3();
  game.scene.traverse((o) => {
    if (
      !o.isInstancedMesh ||
      out.length > 14 ||
      !/countryside/.test(o.name || o.parent?.name || '')
    )
      return;
    for (let i = 0; i < o.count && out.length < 14; i += 37) {
      o.getMatrixAt(i, M);
      P.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld);
      if (Math.hypot(P.x + 864, P.z - 3323) > 80) continue;
      const hy = ray(P.x, P.y, P.z);
      if (hy === null || P.y - hy > -0.12) continue;
      out.push({
        n: o.name,
        x: +P.x.toFixed(1),
        z: +P.z.toFixed(1),
        y: +P.y.toFixed(3),
        ray: +hy.toFixed(3),
        terr: +ter.heightAt(P.x, P.z).toFixed(3),
        base: +(th.base(P.x, P.z) - 0.02).toFixed(3),
        rel: +th.relief(P.x, P.z).toFixed(3),
        gh: +game.city.groundHeightAt(P.x, P.z).toFixed(3),
      });
    }
  });
  return JSON.stringify(out);
})();

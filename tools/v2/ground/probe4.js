(() => {
  const c = game.city,
    sb = c.seabed,
    o = game.env.ocean;
  const r = {
    sbVis: sb?.mesh?.visible,
    sbC: sb?.mesh?.geometry?.boundingSphere?.center?.toArray().map(Math.round),
    player: game.player.position.toArray().map(Math.round),
    hc: {
      renders: o.heights.renders,
      cx: o.heights.cx,
      cz: o.heights.cz,
      near: o.heights.near,
    },
    hasShore: o.uniforms.uHasShore.value,
  };
  const pos = sb?.mesh?.geometry?.attributes?.position;
  if (pos) {
    r.sbY = [];
    for (const [x, z] of [
      [-905, 4800],
      [-915, 4800],
      [-925, 4800],
      [-940, 4800],
      [-960, 4800],
      [-930, 4830],
    ]) {
      let best = 1e9,
        by = null;
      for (let i = 0; i < pos.count; i += 1) {
        const d = (pos.getX(i) - x) ** 2 + (pos.getZ(i) - z) ** 2;
        if (d < best) {
          best = d;
          by = pos.getY(i);
        }
      }
      r.sbY.push([
        x,
        z,
        +by.toFixed(2),
        c.isWater(x, z),
        +c.terrain.heightAt(x, z).toFixed(2),
      ]);
    }
  }
  return JSON.stringify(r);
})();

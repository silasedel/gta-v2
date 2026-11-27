(() => {
  const c = game.city,
    sb = c.seabed;
  const r = {
    sbVis: sb?.mesh?.visible,
    sbPos: sb?.mesh?.geometry?.boundingSphere?.center?.toArray(),
    sbR: sb?.mesh?.geometry?.boundingSphere?.radius,
  };
  r.samples = [];
  for (const [x, z] of [
    [-905, 4800],
    [-915, 4800],
    [-925, 4800],
    [-940, 4800],
    [-960, 4800],
  ])
    r.samples.push([
      x,
      z,
      c.isWater(x, z),
      +(c.groundHeightAt(x, z) ?? 0).toFixed(2),
      c.terrain ? +c.terrain.heightAt(x, z).toFixed(2) : null,
    ]);
  return JSON.stringify(r);
})();

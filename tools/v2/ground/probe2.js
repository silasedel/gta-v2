(() => {
  const G = game.city.roadGraph;
  const out = {};
  for (const e of G.edges) {
    const n = e.name || e.ref || '';
    if (/pelican point|overseas/i.test(n)) {
      (out[n] = out[n] || []).push([
        e.pts[0].map(Math.round),
        e.pts[e.pts.length - 1].map(Math.round),
        e.kind,
        e.elevated || e.bridge ? 'B' : '',
      ]);
    }
  }
  for (const k in out)
    out[k] = out[k]
      .filter((s) => Math.hypot(s[0][0] + 873, s[0][1] - 4825) < 2500)
      .slice(0, 30);
  return JSON.stringify(out);
})();

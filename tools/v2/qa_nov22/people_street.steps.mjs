// QA Nov 22 (people): street life at noon downtown and Brickell. Normal-camera shots, close-ups, placement probe.
const site = (tag, x, z) => [
  {
    name: tag + ':go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const r = await __qa.goArea(${x}, ${z}, 0, 40); return JSON.stringify(r); })()`,
    wait: 22,
    shot: `${tag}_normal.jpg`,
  },
  {
    name: tag + ':probe',
    eval: `(() => { const r = __qn.people(60); const L = (game.peds.list || []).filter((p) => p.active); const acts = {}; L.forEach((p) => { const a = p.act || p.state || '?'; acts[a] = (acts[a] || 0) + 1; }); return JSON.stringify({ n: r.n, float: r.float.slice(0, 6), sink: r.sink.slice(0, 6), inWall: r.inWall.slice(0, 6), peds: L.length, acts }); })()`,
  },
  {
    name: tag + ':closeWalker',
    eval: `(() => { const P = game.player.position; const L = (game.peds.list || []).filter((p) => p.active && !p.ragdoll && (p.speed || 0) > 0.6).sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z)); const p = L[0]; if (!p) return 'none'; const h = p.heading ?? 0; __qa.aim(p.pos.x, p.pos.y, p.pos.z, Math.sin(h + 1.2), Math.cos(h + 1.2), 3.2, 0.9); window.__fol = setInterval(() => __qa.aim(p.pos.x, p.pos.y, p.pos.z, Math.sin(h + 1.2), Math.cos(h + 1.2), 3.2, 0.9), 16); return JSON.stringify({ act: p.act, sp: p.speed, x: p.pos.x | 0, z: p.pos.z | 0 }); })()`,
    wait: 1.5,
    shot: `${tag}_walker_close.jpg`,
  },
  {
    name: tag + ':closeStander',
    eval: `(() => { clearInterval(window.__fol); const P = game.player.position; const L = (game.peds.list || []).filter((p) => p.active && !p.ragdoll && (p.speed || 0) < 0.2).sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z)); const p = L[0]; if (!p) return 'none'; __qa.aim(p.pos.x, p.pos.y, p.pos.z, 0.6, 0.8, 3.5, 1.0); return JSON.stringify({ act: p.act, x: p.pos.x | 0, z: p.pos.z | 0 }); })()`,
    wait: 1.5,
    shot: `${tag}_stander_close.jpg`,
  },
  {
    name: tag + ':unaim',
    eval: `(() => { game.cameraOverride = null; return 1; })()`,
  },
];
export default [
  ...site('downtown', 407, -110),
  ...site('brickell', 0, 1760),
  ...site('beach', 2332, -660),
];

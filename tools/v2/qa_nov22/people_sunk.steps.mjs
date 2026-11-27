// QA Nov 22 (people, round 2): people standing below a raised walkable surface (downtown (413, -84): two talkers
// 0.34 m under the physics ground). Lists every sunk / floating person near three downtown spots with its details.
const PROBE = `(() => { const r = __qn.people(70); const det = (row) => { const p = (game.peds.list || []).find((q) => q.active && Math.abs(q.pos.x - row.x) < 0.05 && Math.abs(q.pos.z - row.z) < 0.05); if (!p) return row; return Object.assign(row, { st: p.state, v21: p.v21 ? { role: p.v21.role, y: p.v21.y } : null, gy: p.gy, map: +game.city.groundHeightAt(p.pos.x, p.pos.z, p.pos.y + 1.2).toFixed(2), grp: !!p.group, id: p.id }); };
  return JSON.stringify({ n: r.n, sink: r.sink.slice(0, 6).map(det), float: r.float.filter((x) => !/bench/.test(x.act)).slice(0, 6).map(det) }); })()`;
const site = (tag, x, z) => [
  {
    name: tag + ':go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const r = await __qa.goArea(${x}, ${z}, 0, 40); return JSON.stringify(r); })()`,
    wait: 20,
  },
  { name: tag + ':probe', eval: PROBE },
];
export default [
  ...site('a', 410, -90),
  {
    name: 'a:shot',
    eval: `(() => { const P = game.player.position; const r = JSON.parse(${JSON.stringify('')} || '{}'); const L = (game.peds.list || []).filter((p) => p.active && Math.hypot(p.pos.x - 410, p.pos.z + 84) < 8); const p = L[0]; if (!p) return 'none'; __qa.aim(p.pos.x, p.pos.y, p.pos.z, 0.7, 0.7, 4, 1.2); return JSON.stringify(L.map((q) => [q.state, +q.pos.y.toFixed(2)])); })()`,
    wait: 1.5,
    shot: 'sunk_a.jpg',
  },
  {
    name: 'unaim',
    eval: `(() => { game.cameraOverride = null; return 1; })()`,
  },
  ...site('b', 0, 1760),
  ...site('c', 300, -300),
];

// QA Nov 22 (people, round 2): barber waiting-room sitters (Miami Beach (2319, -662)), same camera as beach_stander_close.
export default [
  {
    name: 'go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const r = await __qa.goArea(2332, -660, 0, 40); return JSON.stringify(r); })()`,
    wait: 22,
  },
  {
    name: 'close',
    eval: `(() => { const P = game.player.position; const L = (game.peds.list || []).filter((p) => p.active && p.state === 'bench').sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z)); const p = L[0]; if (!p) return 'none'; __qa.aim(p.pos.x, p.pos.y, p.pos.z, 0.6, 0.8, 3.5, 1.0); return JSON.stringify(L.slice(0, 3).map((q) => ({ x: +q.pos.x.toFixed(1), z: +q.pos.z.toFixed(1), ok: !!q._furn?.ok, back: q._furn?.pr?.back, cushion: q._furn?.pr?.cushion }))); })()`,
    wait: 2,
    shot: 'barber_sitters_after.jpg',
  },
];

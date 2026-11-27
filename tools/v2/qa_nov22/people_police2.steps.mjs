// QA Nov 22 (people, round 2): 1-star response time, cruisers reaching a player on foot by road (no stall behind a
// block), and the blame rule (an officer killed by something else is not the player's cop_murder).
const TRACK = `(() => { const pp = game.player.position; const T0 = performance.now(); window.__tk = []; window.__first = null; window.__foot = null;
  clearInterval(window.__tkI); window.__tkI = setInterval(() => { const s = (performance.now() - T0) / 1000; const cars = (game.police.cars || []).map((c) => { const t = c.v.body.translation(); return Math.hypot(t.x - pp.x, t.z - pp.z) | 0; }).sort((a, b) => a - b); const foot = (game.police.units || []).filter((u) => u.active && !u.dead).map((u) => Math.hypot(u.pos.x - pp.x, u.pos.z - pp.z) | 0).sort((a, b) => a - b);
    if (window.__first === null && cars.length && cars[0] < 40) window.__first = +s.toFixed(1); if (window.__foot === null && foot.length && foot[0] < 15) window.__foot = +s.toFixed(1);
    window.__tk.push(Math.round(s) + ':' + cars.slice(0, 3).join('/') + ' f' + foot.slice(0, 3).join('/') + ' ' + (game.police.cars || []).slice(0, 1).map((c) => [Math.round(c.v.speedKmh || 0), c.path ? c.wp + '/' + c.path.length : 'np', c.pathEnd ? 'E' : '', c.tgt ? Math.hypot(c.tgt.x - pp.x, c.tgt.z - pp.z) | 0 : -1, c.losOk ? 'L' : ''].join(',')) + ' d' + (game.police.cars || []).filter((c) => c.deployed).length); }, 3000); return 1; })()`;
const OUT = `JSON.stringify({ lvl: game.wanted.level, first: window.__first, foot: window.__foot, track: window.__tk, up: +(window.__up || 0).toFixed(2) })`;
export default [
  {
    name: 'go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const s = __qa.sidewalkNear(430, -139); const r = await __qa.goArea(s.x, s.z, s.h + 1.57, 40);
      const P = game.player; const keep = () => { P.health = 100; P.armor = 100000; requestAnimationFrame(keep); }; keep(); const y0 = P.position.y; window.__up = 0; setInterval(() => { window.__up = Math.max(window.__up, P.position.y - y0); }, 250);
      return JSON.stringify(r); })()`,
    wait: 4,
  },
  {
    name: 'star1',
    eval: `(() => { const P = game.player.position; game.emit('crime', { type: 'assault', position: { x: P.x, y: P.y, z: P.z }, police: true, severity: 1 }); return ${TRACK}; })()`,
    wait: 30,
    shot: 'p2_star1_30s.jpg',
  },
  { name: 'star1res', eval: OUT },
  {
    name: 'star3',
    eval: `(() => { const P = game.player.position; game.wanted.set(3, { x: P.x, y: P.y, z: P.z }); return ${TRACK}; })()`,
    wait: 40,
    shot: 'p2_star3_40s.jpg',
  },
  { name: 'star3res', eval: OUT },
  {
    name: 'blame',
    eval: `(() => { const us = (game.police.units || []).filter((u) => u.active && !u.dead); if (us.length < 2) return 'units ' + us.length; const T = game.THREE; const l0 = game.wanted.level; const h0 = (game.wanted.law?.S?.history || []).length;
      game.police.damageCop(us[0], 999, new T.Vector3(0, 0, 1), 'explosion', null, { byPlayer: false });
      const h1 = (game.wanted.law?.S?.history || []).slice(h0).map((x) => x.reason);
      game.police.damageCop(us[1], 999, new T.Vector3(0, 0, 1), 'bullet', null, {});
      const h2 = (game.wanted.law?.S?.history || []).slice(h0).map((x) => x.reason);
      return JSON.stringify({ l0, notPlayer: { dead: us[0].dead, reasons: h1 }, player: { dead: us[1].dead, reasons: h2, lvl: game.wanted.level } }); })()`,
    wait: 2,
  },
];

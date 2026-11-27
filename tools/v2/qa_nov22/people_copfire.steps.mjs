// QA Nov 22 (people): officers still fire at 3-4 stars with the car line-of-fire check (no shots through car bodies).
export default [
  {
    name: 'go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const s = __qa.sidewalkNear(430, -139); const r = await __qa.goArea(s.x, s.z, s.h + 1.57, 40);
      const P = game.player; const keep = () => { P.health = 100; P.armor = 100000; requestAnimationFrame(keep); }; keep();
      window.__hits = 0; window.__cd = []; setInterval(() => { const pp = game.player.position; window.__cd.push((game.police.cars || []).map((c) => { const t = c.v.body.translation(); return Math.hypot(t.x - pp.x, t.z - pp.z) | 0; }).sort((a, b) => a - b).slice(0, 3).join('/') + ' d' + (game.police.cars || []).filter((c) => c.deployed).length); }, 4000); window.__up = 0; const gy0 = P.position.y; setInterval(() => { window.__up = Math.max(window.__up, P.position.y - gy0); }, 250); window.__runOver = 0; game.on('playerRagdoll', () => window.__runOver++); game.on('playerHit', () => window.__hits++);
      const G = game.gameplay?.G; window.__tr = 0; if (G?.tracer) { const f = G.tracer; G.tracer = function () { window.__tr++; return f.apply(this, arguments); }; }
      return JSON.stringify(r); })()`,
    wait: 5,
  },
  {
    name: 'star4',
    eval: `(() => { const P = game.player.position; game.wanted.set(4, { x: P.x, y: P.y, z: P.z }); return game.wanted.level; })()`,
    wait: 40,
    shot: 'copfire_4.jpg',
  },
  {
    name: 'count',
    eval: `JSON.stringify({ lvl: game.wanted.level, hits: window.__hits, tracers: window.__tr, maxUp: +window.__up.toFixed(2), cars: (game.police.cars || []).map((c) => { const t = c.v.body.translation(); return Math.hypot(t.x - game.player.position.x, t.z - game.player.position.z) | 0; }), track: window.__cd, foot: (game.police.units || []).filter((u) => u.active && !u.dead).length })`,
  },
];

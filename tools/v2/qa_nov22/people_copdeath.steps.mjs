// QA Nov 22 (people): who kills officers at 5 stars when the player does nothing? Wraps police.damageCop and logs callers.
export default [
  {
    name: 'go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const s = __qa.sidewalkNear(430, -139); const r = await __qa.goArea(s.x, s.z, s.h + 1.57, 40);
      const P = game.player; const keep = () => { P.health = 100; P.armor = 100000; window.__godR = requestAnimationFrame(keep); }; keep();
      window.__cd = []; const pol = game.police; const G = game.gameplay?.G;
      const wrap = (o, k) => { const f = o && o[k]; if (!f || f.__w) return; o[k] = function (u, amt, dir, kind) { if (window.__cd.length < 40) window.__cd.push({ k, amt: Math.round(amt), kind, mil: !!u.military, st: new Error().stack.split('\\n').slice(2, 7).map((s) => s.trim().replace(/https?:[^)]*\\/src\\//, '').replace(/\\?[^:]*:/, ':')).join(' < ') }); return f.apply(this, arguments); }; o[k].__w = 1; };
      wrap(pol, 'damageCop'); if (G?.police) wrap(G.police, 'damageCop');
      return JSON.stringify(r); })()`,
    wait: 5,
  },
  {
    name: 'star5',
    eval: `(() => { const P = game.player.position; game.wanted.set(5, { x: P.x, y: P.y, z: P.z }); return game.wanted.level; })()`,
    wait: 45,
  },
  {
    name: 'log',
    eval: `JSON.stringify({ lvl: game.wanted.level, hist: (game.wanted.law?.S?.history || []).slice(-4), dead: (game.police.units || []).filter((u) => u.dead).length, cd: window.__cd.slice(0, 12) })`,
    wait: 1,
    shot: 'copdeath_5.jpg',
  },
];

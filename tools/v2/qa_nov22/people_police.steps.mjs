// QA Nov 22 (people): police response on foot downtown, 1 -> 3 -> 5 stars. Normal-camera shots and unit states.
const UNITS = `(() => { const P = game.player.position; const us = (game.police.units || []).filter((u) => u.active); const m = {}; us.forEach((u) => { const k = (u.dead ? 'dead' : u.car ? 'car:' : 'foot:') + u.mode; m[k] = (m[k] || 0) + 1; }); const near = us.filter((u) => !u.dead).map((u) => Math.hypot(u.pos.x - P.x, u.pos.z - P.z) | 0).sort((a, b) => a - b).slice(0, 8); const pr = __qn.people(80); const cops = pr.float.concat(pr.sink).filter((r) => /cop|police|swat/i.test(r.name + r.act)); return JSON.stringify({ lvl: game.wanted.level, phase: game.wanted.phase, n: us.length, m, near, cars: (game.police.cars || []).filter((c) => c.active !== false).length, hp: game.player.health ?? game.G?.health, tactics: game.police.tactics, cops, float: pr.float.length, sink: pr.sink.length }); })()`;
export default [
  {
    name: 'go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const s = __qa.sidewalkNear(430, -139); const r = await __qa.goArea(s.x, s.z, s.h + 1.57, 40); window.__god = setInterval(() => { try { if (game.player.health !== undefined && game.player.health < 60) game.player.health = 100; } catch (e) {} }, 200); return JSON.stringify(r); })()`,
    wait: 8,
  },
  {
    name: 'star1',
    eval: `(() => { const P = game.player.position; game.emit('crime', { type: 'assault', position: { x: P.x, y: P.y, z: P.z }, police: true, severity: 1 }); return game.wanted.level; })()`,
    wait: 18,
    shot: 'police1_normal.jpg',
  },
  { name: 'units1', eval: UNITS, wait: 10, shot: 'police1_b.jpg' },
  { name: 'units1b', eval: UNITS },
  {
    name: 'star3',
    eval: `(() => { const P = game.player.position; game.wanted.set(3, { x: P.x, y: P.y, z: P.z }); return game.wanted.level; })()`,
    wait: 20,
    shot: 'police3_normal.jpg',
  },
  { name: 'units3', eval: UNITS, wait: 10, shot: 'police3_b.jpg' },
  {
    name: 'closeCop',
    eval: `(() => { const P = game.player.position; const us = (game.police.units || []).filter((u) => u.active && !u.dead && !u.car).sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z)); const u = us[0]; if (!u) return 'none'; window.__fol = setInterval(() => __qa.aim(u.pos.x, u.pos.y, u.pos.z, 0.7, 0.7, 3.5, 0.8), 16); return JSON.stringify({ mode: u.mode, sp: u.speed, d: Math.hypot(u.pos.x - P.x, u.pos.z - P.z) | 0 }); })()`,
    wait: 1.5,
    shot: 'police3_cop_close.jpg',
  },
  {
    name: 'star5',
    eval: `(() => { clearInterval(window.__fol); game.cameraOverride = null; const P = game.player.position; game.wanted.set(5, { x: P.x, y: P.y, z: P.z }); return game.wanted.level; })()`,
    wait: 30,
    shot: 'police5_normal.jpg',
  },
  { name: 'units5', eval: UNITS, wait: 1 },
  {
    name: 'overview',
    eval: `(() => { const P = game.player.position; __qa.aim(P.x, P.y, P.z, 0.6, 0.8, 22, 14); return 1; })()`,
    wait: 1.5,
    shot: 'police5_overview.jpg',
  },
  {
    name: 'surrender',
    eval: `(() => { game.cameraOverride = null; clearInterval(window.__god); game.police.arrest.setSurrender(true); return game.police.arrest.surrendered; })()`,
    wait: 15,
    shot: 'police5_surrender.jpg',
  },
  {
    name: 'after',
    eval: `JSON.stringify({ lvl: game.wanted.level, title: !!game.ui?.title, busted: !!game.police.arrest.active || !!game.police.arrest.jail, hist: (game.wanted.law?.S?.history || []).slice(-6) })`,
  },
];

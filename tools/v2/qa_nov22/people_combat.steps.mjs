// QA Nov 22 (people): gunfire on a busy sidewalk (Brickell, noon): crowd panic, a shot ped (hit reaction, death,
// ragdoll, blood), a punched ped, then 2 stars and the first officers. Normal camera and close-ups.
const NEAR = `const P = game.player.position; const L = (game.peds.list || []).filter((p) => p.active && !p.dead && !p.ragdoll && p.state !== 'bench').sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z));`;
export default [
  {
    name: 'go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const s = __qa.sidewalkNear(-14, 1742); const r = await __qa.goArea(s.x, s.z, s.h, 40); try { game.weapons.give('pistol', 60); } catch (e) {} return JSON.stringify(r); })()`,
    wait: 16,
    shot: 'combat_before.jpg',
  },
  {
    name: 'shoot',
    eval: `(() => { ${NEAR} const p = L.find((q) => Math.hypot(q.pos.x - P.x, q.pos.z - P.z) > 4); if (!p) return 'none'; window.__victim = p; const T = game.THREE; const dir = new T.Vector3(p.pos.x - P.x, 0, p.pos.z - P.z).normalize(); const pt = new T.Vector3(p.pos.x, p.pos.y + 1.25, p.pos.z);
      game.peds.panic?.(P.x, P.z, 1, 'shot'); game.emit('shot', { position: P.clone(), weapon: 'pistol', byPlayer: true });
      game.peds.damage(p, 140, dir, 'bullet', { zone: 'torso', point: pt, byPlayer: true, weapon: 'pistol', strength: 1 });
      return JSON.stringify({ d: Math.hypot(p.pos.x - P.x, p.pos.z - P.z) | 0, dead: !!p.dead, hp: p.health, st: p.state }); })()`,
    wait: 1.2,
    shot: 'combat_panic_1s.jpg',
  },
  {
    name: 'react',
    eval: `(() => { const P = game.player.position; const acts = {}; (game.peds.list || []).filter((p) => p.active).forEach((p) => { acts[p.state || p.act] = (acts[p.state || p.act] || 0) + 1; }); const v = window.__victim; return JSON.stringify({ acts, victim: { dead: !!v.dead, rag: !!(v.ragdoll || v.rag), st: v.state }, lvl: game.wanted.level }); })()`,
    wait: 2.5,
  },
  {
    name: 'victimClose',
    eval: `(() => { const v = window.__victim; const T = game.THREE; const p = new T.Vector3(); (v.char?.root || v.root || v.model)?.getWorldPosition?.(p); let hips = null; (v.char?.root || v.root)?.traverse?.((o) => { if (!hips && o.isBone && /Hips$/.test(o.name)) hips = o; }); if (hips) hips.getWorldPosition(p); else p.copy(v.pos); __qa.aim(p.x, p.y - 0.4, p.z, 0.7, 0.7, 3.2, 1.6); return JSON.stringify({ at: [p.x | 0, +p.y.toFixed(2), p.z | 0], ground: game.city.groundHeightAt(p.x, p.z) }); })()`,
    wait: 1.5,
    shot: 'combat_victim_close.jpg',
  },
  {
    name: 'unaim',
    eval: `(() => { game.cameraOverride = null; return 1; })()`,
    wait: 4,
    shot: 'combat_after5s.jpg',
  },
  {
    name: 'state',
    eval: `(() => { const P = game.player.position; const L = (game.peds.list || []).filter((p) => p.active); const acts = {}; L.forEach((p) => { acts[p.state || p.act] = (acts[p.state || p.act] || 0) + 1; }); const pr = __qn.people(50); return JSON.stringify({ acts, lvl: game.wanted.level, phase: game.wanted.phase, float: pr.float.slice(0, 4), sink: pr.sink.slice(0, 4), inWall: pr.inWall.slice(0, 4) }); })()`,
    wait: 18,
    shot: 'combat_after23s.jpg',
  },
  {
    name: 'cops',
    eval: `JSON.stringify({ lvl: game.wanted.level, phase: game.wanted.phase, units: (game.police.units || []).filter((u) => u.active && !u.dead).map((u) => [u.mode, Math.hypot(u.pos.x - game.player.position.x, u.pos.z - game.player.position.z) | 0]) })`,
  },
];

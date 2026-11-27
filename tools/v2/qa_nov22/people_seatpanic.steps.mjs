// QA Nov 22 (people): gunfire next to seated people (Brickell cafe tables): they must get up and run, not cower inside
// the chair. Counts the reactions of everyone who was seated within 12 m.
export default [
  {
    name: 'go',
    eval: `(async () => { game.timeExternal = true; game.timeOfDay = 12; const r = await __qa.goArea(-70, 1706, 0, 40); return JSON.stringify(r); })()`,
    wait: 16,
  },
  {
    name: 'panic',
    eval: `(() => { const P = game.player.position; const S = (game.peds.list || []).filter((p) => p.active && p.state === 'bench' && Math.hypot(p.pos.x - P.x, p.pos.z - P.z) < 14); window.__S = S; if (S[0]) __qa.aim(S[0].pos.x, S[0].pos.y, S[0].pos.z, 0.7, 0.7, 4, 1.4); game.peds.panic(P.x, P.z, 25, 'shot', true); return JSON.stringify({ seated: S.length }); })()`,
    wait: 2.5,
    shot: 'seatpanic_2s.jpg',
  },
  {
    name: 'states',
    eval: `JSON.stringify((window.__S || []).map((p) => p.state))`,
    wait: 2,
    shot: 'seatpanic_4s.jpg',
  },
  {
    name: 'states2',
    eval: `JSON.stringify((window.__S || []).map((p) => p.state))`,
  },
];

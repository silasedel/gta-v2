// QA Nov 21: a minute of driving through each area at daytime (the normal follow camera, a real car moved along the road
// graph like the benchmark), then a 2-star chase downtown. Run with ?crashinjury=0 (a kinematic car has no mass for the
// crash rule; page.js also keeps the driver at full health).
const AREAS = {
  downtown: [407, -110],
  brickell: [0, 1760],
  keys: [-2783, 6600],
  glades: [-1180, -700],
  beach: [2745, -660],
};
const STATE = `JSON.stringify({ P: [game.player.position.x, game.player.position.y, game.player.position.z].map((x) => Math.round(x * 10) / 10), inV: !!game.player.state.inVehicle, hp: Math.round(game.player.health ?? -1), wanted: game.wanted?.level, phase: game.wanted?.phase, d: __qn.driving(), clip: __qn.camClip()?.clip, cars: (() => { const c = __qn.cars(90); return { n: c.n, overlap: c.overlap.length, air: c.air.length, sunk: c.sunk.length, o: c.overlap.slice(0, 2), a: c.air.slice(0, 2) }; })(), people: (() => { const p = __qn.people(40); return { n: p.n, float: p.float.length, sink: p.sink.length, inWall: p.inWall.length }; })() })`;
const steps = [
  {
    name: 'setup',
    eval: `(() => { game.timeExternal = true; game.timeOfDay = 11.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); return 1; })()`,
  },
];
for (const [k, c] of Object.entries(AREAS)) {
  steps.push({
    name: k + ' go',
    eval: `(async () => { const sp = __qa.sidewalkNear(${c[0]}, ${c[1]}); const r = await __qa.goArea(sp.x, sp.z, sp.h || 0, 40); return JSON.stringify(r); })()`,
    wait: 4,
  });
  steps.push({ name: k + ' gaps', eval: '__qn.gapsStart()', log: false });
  steps.push({
    name: k + ' drive',
    eval: `(async () => JSON.stringify(await __qn.driveStart(14, 70)))()`,
    wait: 6,
  });
  for (let i = 0; i < 4; i++) {
    steps.push({
      name: `${k} t${i}`,
      eval: STATE,
      wait: 13,
      shot: `drv_${k}_${i}.jpg`,
    });
  }
  steps.push({
    name: k + ' end',
    eval: `(() => { const s = ${STATE}; __qn.driveStop(); return s + ' ' + JSON.stringify(__qn.gapsStop()); })()`,
  });
  steps.push({
    name: k + ' exit',
    eval: `(() => { try { game.exitVehicle(); } catch (e) {} return 1; })()`,
    wait: 2,
  });
}
// 2-star chase downtown: drive away with 2 stars, sample the police every 10 s
steps.push({
  name: 'chase go',
  eval: `(async () => { game.timeOfDay = 16; const sp = __qa.sidewalkNear(407, -110); return JSON.stringify(await __qa.goArea(sp.x, sp.z, sp.h || 0, 40)); })()`,
  wait: 3,
});
steps.push({
  name: 'chase drive',
  eval: `(async () => JSON.stringify(await __qn.driveStart(13, 90)))()`,
  wait: 2,
});
steps.push({
  name: 'chase stars',
  eval: `(() => { const P = game.player.position; game.wanted.set(2, { x: P.x, y: P.y, z: P.z }); return JSON.stringify({ level: game.wanted.level, phase: game.wanted.phase }); })()`,
});
for (let i = 0; i < 7; i++) {
  steps.push({
    name: 'chase t' + i,
    eval: `(() => { const s = ${STATE}; const cops = []; for (const v of __qn.vehicles()) { if (!(v.police || v.isPolice || /police|cop|interceptor/i.test(v.typeKey || v.name || ''))) continue; try { const t = v.body.translation(); cops.push([Math.round(t.x), Math.round(t.y * 10) / 10, Math.round(t.z)]); } catch (e) {} } return s + ' cops ' + JSON.stringify(cops.slice(0, 8)); })()`,
    wait: 10,
    shot: `chase2_${i}.jpg`,
  });
}
steps.push({ name: 'chase hud', eval: `JSON.stringify(__qn.hud())` });
steps.push({
  name: 'chase stop',
  eval: `(() => { __qn.driveStop(); return 1; })()`,
  wait: 4,
  shot: 'chase2_stopped.jpg',
});
steps.push({
  name: 'hud ids',
  eval: `(() => { const out = []; for (const el of document.querySelectorAll('body *')) { const cs = getComputedStyle(el); if (cs.position !== 'fixed' && cs.position !== 'absolute') continue; if (cs.display === 'none' || cs.visibility === 'hidden') continue; const r = el.getBoundingClientRect(); if (r.width * r.height < 3000) continue; const id = el.id || el.className?.toString?.().slice(0, 40) || el.tagName; if (id === 'U' || id === 'I' || id.length <= 2) out.push({ id, tag: el.tagName, parent: el.parentElement?.id || el.parentElement?.className?.toString?.().slice(0, 40), r: [r.left, r.top, r.width, r.height].map(Math.round), html: el.outerHTML.slice(0, 200) }); } return JSON.stringify(out.slice(0, 6)); })()`,
});
export default steps;

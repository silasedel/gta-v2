// QA Nov 21: watch the built-in benchmark's drives (run with --q "&bench=qa&benchsecs=0.5"): segment, player health,
// in the car or not, deaths, car height against the road. Checks the bench drive fix in src/perf/bench.v2.js.
const STATE = `(() => { const B = game.bench; const v = game.player.state.vehicle; let car = null; if (v?.body) { const t = v.body.translation(); car = [Math.round(t.x), +t.y.toFixed(2), Math.round(t.z), +(t.y - (game.groundHeightAt?.(t.x, t.z) ?? 0)).toFixed(2), Math.round(v.health)]; }
  return JSON.stringify({ seg: B?.seg?.id || B?.segs?.at?.(-1)?.id, done: !!window.__benchDone, hp: Math.round(game.player.health), inV: !!game.player.state.inVehicle, dead: !!(game.gameplay?.dead || game.gameplay?.G?.dead), deaths: window.__qaDeaths || 0, car }); })()`;
const steps = [
  {
    name: 'hook',
    eval: `(() => { window.__qaDeaths = 0; game.on?.('playerDied', () => { window.__qaDeaths++; }); return 1; })()`,
  },
];
for (let i = 0; i < 45; i++) {
  steps.push({
    name: 't' + i,
    eval: STATE,
    wait: 4,
    shot: i % 6 === 3 ? `bench_${i}.jpg` : undefined,
  });
}
steps.push({
  name: 'report',
  eval: `JSON.stringify((window.__benchReport && JSON.parse(typeof window.__benchReport === 'string' ? window.__benchReport : JSON.stringify(window.__benchReport)).segments || []).map((s) => [s.id, s.frames ?? s.gate?.frames, s.p95 ?? s.gate?.p95]))`,
});
export default steps;

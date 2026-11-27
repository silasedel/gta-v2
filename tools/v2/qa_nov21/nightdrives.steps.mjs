// QA Nov 21: 45 s night drives (22:00) through downtown, Brickell, South Beach and the Keys with the normal follow
// camera; a frame every 11 s, camera clipping and placement sampled. Run with ?crashinjury=0.
const AREAS = {
  downtown: [407, -110],
  brickell: [0, 1760],
  beach: [2745, -660],
  keys: [-836, 5272],
};
const STATE = `JSON.stringify({ P: [game.player.position.x, game.player.position.z].map(Math.round), inV: !!game.player.state.inVehicle, d: __qn.driving(), clip: __qn.camClip()?.clip, lights: (() => { let n = 0; game.scene.traverseVisible((o) => { if (o.isLight && o.intensity > 0) n++; }); return n; })() })`;
const steps = [
  {
    name: 'setup',
    eval: `(() => { game.timeExternal = true; game.timeOfDay = 22; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); return 1; })()`,
  },
];
for (const [k, c] of Object.entries(AREAS)) {
  steps.push({
    name: k + ' go',
    eval: `(async () => { const sp = __qa.sidewalkNear(${c[0]}, ${c[1]}); return JSON.stringify(await __qa.goArea(sp.x, sp.z, sp.h || 0, 40)); })()`,
    wait: 4,
  });
  steps.push({ name: k + ' gaps', eval: '__qn.gapsStart()', log: false });
  steps.push({
    name: k + ' drive',
    eval: `(async () => JSON.stringify(await __qn.driveStart(14, 60)))()`,
    wait: 4,
  });
  for (let i = 0; i < 4; i++) {
    steps.push({
      name: `${k} t${i}`,
      eval: STATE,
      wait: 11,
      shot: `night_${k}_${i}.jpg`,
    });
  }
  steps.push({
    name: k + ' end',
    eval: `(() => { __qn.driveStop(); try { game.exitVehicle(); } catch (e) {} return JSON.stringify(__qn.gapsStop()); })()`,
    wait: 2,
  });
}
export default steps;

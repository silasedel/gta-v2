#!/usr/bin/env node
// Rigid-body census (Nov 20): the app's body count rose 300 -> 1,300 over a 30-minute tour. Teleports through a few
// places and, at each stop, counts Rapier bodies by type and by distance from the player (bodies far from the player
// and every streamed area are leftovers), with the userData / collider shapes of a few far ones.
//   node tools/v2/perf/bodies_nov20.mjs [--wait 20]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const WAIT = +(argv[argv.indexOf('--wait') + 1] || 20) * 1000;
// --stops name:x:z,name:x:z,...: a custom tour
const SI = argv.indexOf('--stops');
const CUSTOM =
  SI >= 0
    ? argv[SI + 1].split(',').map((s) => {
        const [n, x, z] = s.split(':');
        return [n, +x, +z];
      })
    : null;
const STOPS0 = [
  ['downtown', 407, -110],
  ['beach', 2745, -660],
  ['gardens', 715, -3080],
  ['downtown', 407, -110],
  ['homestead', -1320, 3190],
  ['downtown', 407, -110],
];
const CENSUS = `(() => {
  const w = game.world, p = game.player.position;
  const out = { n: 0, type: {}, far: 0, farType: {}, farSample: [], sleeping: 0 };
  w.bodies.forEach((b) => {
    out.n++;
    const ty = b.isFixed() ? 'fixed' : b.isKinematic() ? 'kin' : 'dyn';
    out.type[ty] = (out.type[ty] || 0) + 1;
    if (b.isSleeping && b.isSleeping()) out.sleeping++;
    const t = b.translation();
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    if (d > 600) {
      out.far++;
      out.farType[ty] = (out.farType[ty] || 0) + 1;
      if (out.farSample.length < 12) {
        const c = b.numColliders() ? b.collider(0) : null;
        out.farSample.push([ty, Math.round(t.x), Math.round(t.y), Math.round(t.z), b.numColliders(),
          c ? c.shapeType() : null, JSON.stringify(b.userData || null).slice(0, 80)]);
      }
    }
  });
  out.cars = game.vehicles?.list?.length;
  out.peds = game.peds?.list?.length ?? game.npc?.count;
  return JSON.stringify(out);
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 600);
  await startGame(b);
  for (const [name, x, z] of CUSTOM || STOPS0) {
    await b.eval(`(game.teleport(${x}, undefined, ${z}), 1)`);
    await b.sleep(WAIT);
    console.log(name, await b.eval(CENSUS));
  }
});

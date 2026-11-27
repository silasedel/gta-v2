// Movement feel audit in the real game (Nov 20, combat feel pass): curbs (walk, jog, 35 deg diagonal), wall slides,
// the aiming camera swept around with Nico's back to a wall, in three districts; plus a vault lane of test obstacles
// (page side: tools/v2/combat/movePage.js).
//   node tools/v2/combat/move.mjs [--tag before] [--areas downtown,homestead,keylargo] [--skip vault]
//   vault lane only, on the range page: --range --areas none [--early: jump pressed 1.6 / 2.2 m out (run-up buffer)]
// Output: docs/v2/reports/combat-move-<tag>.json, shots in docs/v2/shots/combat_nov20/.
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      o[k] = next;
      i++;
    } else {
      o[k] = true;
    }
  }
}
const TAG = o.tag || 'run';
const AREAS = {
  downtown: [407, -110],
  homestead: [-1320, 3190],
  keylargo: [-1155, 5500],
  southbeach: [2398, 660],
};
const LIST = String(o.areas || 'downtown,homestead,keylargo')
  .split(',')
  .filter((a) => AREAS[a]);
const SKIP = new Set(String(o.skip || '').split(','));
const NCURB = +(o.curbs || 3);
const NWALL = +(o.walls || 2);
const SHOTS = 'docs/v2/shots/combat_nov20';
fs.mkdirSync(SHOTS, { recursive: true });
const pageJs = fs.readFileSync(
  new URL('./movePage.js', import.meta.url),
  'utf8',
);
const report = { tag: TAG, areas: {}, vault: null, summary: {} };
const outFile = `docs/v2/reports/combat-move-${TAG}.json`;
const save = () => fs.writeFileSync(outFile, JSON.stringify(report, null, 1));

const T0 = Date.now();
const lg = (...m) =>
  console.log(`[${Math.round((Date.now() - T0) / 1000)}s]`, ...m);
await withBrowser({ width: 1280, height: 720, maxSeconds: 470 }, async (b) => {
  lg('slot acquired');
  if (o.range) {
    // vault lane only, on the combat range page (flat ground, nothing else around): src/player/vault.v2.js is loaded
    // into it the way main.js loads it
    await b.goto('http://127.0.0.1:5200/src/gameplay/combat/range.html');
    await b.waitFor('window.rangeReady === true', 200);
    await b.eval(
      `(async () => { const m = await import('/src/player/vault.v2.js'); await m.initV2(game); return 1; })()`,
    );
  } else {
    await b.goto('http://127.0.0.1:5200/?mute=1');
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      400,
    );
    lg('game ready');
    await startGame(b);
    await b.eval(
      `(() => { game.timeExternal = true; game.timeOfDay = 12; return 1; })()`,
    );
  }
  lg('gameplay live');
  await b.eval(pageJs);
  const ev = async (code) =>
    JSON.parse(
      await b.eval(
        `(async () => JSON.stringify((await (${code})) ?? null))()`,
        170000,
      ),
    );
  for (const name of LIST) {
    const [x, z] = AREAS[name];
    await ev(`__mv.place(${x}, ${z}, 0)`);
    await b.sleep(2500);
    // warm-up (not recorded): the first walk after a long teleport waits on the streamed tile
    await ev(
      `__mv.walk([{ x: game.player.position.x + 3, z: game.player.position.z }], { maxT: 3 })`,
    );
    const A = { curbs: [], slides: [], cam: [] };
    report.areas[name] = A;
    const curbs = await ev(`__mv.curbs(${x}, ${z}, ${NCURB})`);
    for (const c of curbs) {
      const r = await ev(`__mv.curbRuns(${JSON.stringify(c)})`);
      A.curbs.push({
        step: c.step,
        at: [+c.mx.toFixed(1), +c.mz.toFixed(1)],
        n: [+c.nx.toFixed(2), +c.nz.toFixed(2)],
        ...r,
      });
      console.log(name, 'curb', c.step, JSON.stringify(r));
    }
    const walls = await ev(`__mv.walls(${x}, ${z}, ${NWALL})`);
    for (const w of walls) {
      const s = await ev(`__mv.slide(${JSON.stringify(w)})`);
      A.slides.push({ wall: [+w.x.toFixed(1), +w.z.toFixed(1)], ...s });
      console.log(name, 'slide', JSON.stringify(s));
      const c = await ev(`__mv.camWall(${JSON.stringify(w)})`);
      A.cam.push(c);
      console.log(name, 'camera', JSON.stringify(c));
    }
    await b.screenshot(`${SHOTS}/${TAG}_move_${name}.png`);
    save();
  }
  if (!SKIP.has('vault')) {
    // the vault lane in an open lot near Homestead's center (flat, no traffic)
    const lane = o.range
      ? { x: -80, z: 40 }
      : await ev(`(async () => {
      const C = game.city;
      for (let r = 0; r < 300; r += 12) for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, x = -1320 + Math.sin(a) * r, z = 3190 + Math.cos(a) * r;
        let ok = true;
        for (let i = -1; i <= 5 && ok; i++) for (let j = -1; j <= 1 && ok; j++) {
          const px = x + i * 8, pz = z + j * 4, y = C.groundHeightAt(px, pz);
          if (Math.abs(y - C.groundHeightAt(x, z)) > 0.3 || C.isWater(px, pz)) ok = false;
          else if (game.world.intersectionWithShape({ x: px, y: y + 1.0, z: pz }, { x: 0, y: 0, z: 0, w: 1 }, new game.RAPIER.Ball(2.2), game.RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, game.player.collider)) ok = false;
        }
        if (ok) return { x, z };
      }
      return null;
    })()`);
    console.log('vault lane', lane);
    if (lane) {
      await ev(`__mv.place(${lane.x}, ${lane.z - 3}, 0)`);
      report.vault = await ev(
        `__mv.vaultLane({ x: ${lane.x}, z: ${lane.z}, h: 0, presses: ${o.early ? '[1.6, 2.2]' : 'null'} })`,
      );
      for (const v of report.vault) {
        console.log('vault', v.name, JSON.stringify({ ...v, list: undefined }));
      }
      await b.screenshot(`${SHOTS}/${TAG}_vault_lane.png`);
      await ev('__mv.clearBuilt()');
    }
  }
  const all = Object.values(report.areas);
  const curbRuns = all.flatMap((a) =>
    a.curbs.flatMap((c) => [c.walk, c.jog, c.diagonal]),
  );
  const slides = all.flatMap((a) => a.slides);
  const cams = all.flatMap((a) => a.cam);
  report.summary = {
    curbRuns: curbRuns.length,
    curbReached: curbRuns.filter((r) => r.reached).length,
    curbStuckSecs: +curbRuns.reduce((s, r) => s + r.stuckT, 0).toFixed(2),
    curbSlowSecs: +curbRuns.reduce((s, r) => s + r.slowT, 0).toFixed(2),
    fellThroughFrames: curbRuns.reduce((s, r) => s + r.fellThrough, 0),
    slideAlongSpeed: slides.length
      ? +(
          slides.reduce((s, r) => s + (r.alongSpeed || 0), 0) / slides.length
        ).toFixed(2)
      : null,
    slideSnagFrames: slides.reduce((s, r) => s + r.snagFrames, 0),
    slideThrough: slides.reduce((s, r) => s + r.through, 0),
    cameraInsideFrames: cams.reduce((s, r) => s + r.cameraInside, 0),
    cameraWallBetweenFrames: cams.reduce((s, r) => s + r.wallBetween, 0),
    cameraFrames: cams.reduce((s, r) => s + r.frames, 0),
    vault: report.vault
      ? report.vault
          .filter((v) => v.oldProbeOk !== undefined)
          .reduce((s, v) => s + v.vaults + v.climbs, 0) +
        '/' +
        report.vault
          .filter((v) => v.oldProbeOk !== undefined)
          .reduce((s, v) => s + v.tries, 0)
      : null,
    consoleErrors: [...new Set(b.errors)].length,
  };
  console.log('SUMMARY', JSON.stringify(report.summary));
  if (b.errors.length) {
    console.log('CONSOLE ERRORS', [...new Set(b.errors)].slice(0, 10));
  }
  save();
});
console.log('wrote', outFile);

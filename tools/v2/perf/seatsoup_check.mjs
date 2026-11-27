// Seat-probe A/B (60 fps pass, Nov 22): for every seated person near a few places, the furniture probe runs with the
// triangle soup and with the old per-mesh rays (src/npc/furnitureSeat.js DEBUG.soup), uncached; prints mismatches and
// the time of each path.   node tools/v2/perf/seatsoup_check.mjs [--port 5200]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const port = argv.includes('--port') ? argv[argv.indexOf('--port') + 1] : 5200;
const PLACES = [
  [407, -110],
  [300, 60],
  [2745, -660],
];
await withBrowser({ width: 1280, height: 720, maxSeconds: 420 }, async (b) => {
  await b.goto(`http://127.0.0.1:${port}/?mute`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  for (const [x, z] of PLACES) {
    await b.eval(`(() => { game.teleport(${x}, null, ${z}); return 1; })()`);
    await b.sleep(30000);
    const res = await b.eval(
      `(async () => {
      const M = await import('/src/npc/furnitureSeat.js');
      const D = M.DEBUG;
      const seated = (game.peds?.list || []).filter((p) => p._furn || p.state === 'bench');
      let same = 0, diff = 0, tSoup = 0, tOld = 0, found = 0;
      const bad = [];
      D.noCache = true;
      try {
        for (const p of seated) {
          const pos = p.spot?.pos || p.pos;
          D.soup = true;
          let t0 = performance.now();
          const a = JSON.stringify(M.probeFurniture(game.scene, pos, p.heading, p._furn?.floor ?? p.groundY ?? p.pos.y));
          tSoup += performance.now() - t0;
          D.soup = false;
          t0 = performance.now();
          const o = JSON.stringify(M.probeFurniture(game.scene, pos, p.heading, p._furn?.floor ?? p.groundY ?? p.pos.y));
          tOld += performance.now() - t0;
          if (a !== 'null') found++;
          if (a === o) same++;
          else { diff++; if (bad.length < 3) bad.push([a, o]); }
        }
      } finally {
        D.noCache = false;
        D.soup = true;
      }
      const dbg = { near: +(D.msNear || 0).toFixed(1), nearPlusSoup: +(D.msSoup || 0).toFixed(1) }; D.msNear = D.msSoup = 0;
      return JSON.stringify({ dbg, seated: seated.length, found, same, diff, msSoup: +tSoup.toFixed(1), msOld: +tOld.toFixed(1), bad });
    })()`,
      120000,
    );
    console.log(x, z, res);
  }
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});

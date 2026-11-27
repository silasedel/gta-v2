// Updater spikes (60 fps pass, Nov 22): every game updater is timed on every frame of a downtown drive; prints each
// updater's mean, max and count of calls over 8 / 20 ms, with the first characters of its source to identify it.
//   node tools/v2/perf/updspikes_nov22.mjs [--port 5200] [--secs 20] [--wanted 3] [--q "&foo=0"]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const port = o.port || 5200;
const secs = +(o.secs || 20);

await withBrowser({ width: 1280, height: 720, maxSeconds: 420 }, async (b) => {
  await b.goto(`http://127.0.0.1:${port}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(`(() => { game.teleport(407, null, -110); return 1; })()`);
  await b.sleep(20000);
  await b.eval(`(() => {
    const S = (window.__updSpikes = new Map());
    const wrap = (list, tag) => list.forEach((u, i) => {
      if (u.__spk) return;
      const k = tag + i + ' ' + (u.name || '') + ' ' + String(u).slice(0, 90).replace(/\\s+/g, ' ');
      const w = function (...a) {
        const t0 = performance.now();
        try { return u.apply(this, a); } finally {
          const d = performance.now() - t0;
          let e = S.get(k);
          if (!e) S.set(k, (e = { n: 0, sum: 0, max: 0, o8: 0, o20: 0 }));
          e.n++; e.sum += d; if (d > e.max) e.max = d; if (d > 8) e.o8++; if (d > 20) e.o20++;
        }
      };
      w.__spk = true;
      Object.defineProperty(w, 'name', { value: u.name });
      list[i] = w;
    });
    wrap(game.updaters, 'u');
    return 1;
  })()`);
  await b.eval(
    `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
  );
  if (o.wanted) {
    await b.eval(
      `(game.wanted.set(${+o.wanted}, game.player.position, { visual: true }), 1)`,
    );
  }
  await b.key('KeyW', true, 'w');
  await b.sleep(secs * 1000);
  const res = await b.eval(
    `JSON.stringify([...window.__updSpikes].map(([k, e]) => [k, +(e.sum / e.n).toFixed(2), +e.max.toFixed(1), e.o8, e.o20, e.n]).sort((a, b) => b[2] - a[2]).slice(0, 14))`,
  );
  console.log('mean  max  >8ms  >20ms  calls  updater');
  for (const r of JSON.parse(res))
    console.log(r[1], r[2], r[3], r[4], r[5], r[0]);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});

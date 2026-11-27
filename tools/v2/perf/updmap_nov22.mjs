// Updater map (60 fps overnight, Nov 22): lists every registered updater (game.updaters) and fixed hook
// (game.fixedHooks) with its index, name and source file:line (CDP [[FunctionLocation]]), then times each one on a
// drive, so the bench's upd:anon#<i> labels can be traced to their owner.
//   node tools/v2/perf/updmap_nov22.mjs [--port 5293] [--at 407,-110] [--secs 15] [--wanted 3] [--q "&foo=0"]
//        [--speed 22] [--walk]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const port = o.port || 5293;
const secs = +(o.secs || 15);
const at = (o.at || '407,-110').split(',').map(Number);

await withBrowser({ width: 1280, height: 720, maxSeconds: 400 }, async (b) => {
  const scripts = new Map();
  b.on((method, params) => {
    if (method === 'Debugger.scriptParsed')
      scripts.set(params.scriptId, params.url);
  });
  await b.send('Debugger.enable');
  await b.goto(`http://127.0.0.1:${port}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(
    `(() => { game.timeOfDay = 15; game.teleport(${at[0]}, null, ${at[1]}); return 1; })()`,
  );
  await b.sleep(15000);

  // source locations
  const where = async (expr) => {
    const r = await b.send('Runtime.evaluate', { expression: expr });
    const id = r.result?.result?.objectId;
    if (!id) return '?';
    const p = await b.send('Runtime.getProperties', {
      objectId: id,
      ownProperties: true,
    });
    const loc = (p.result?.internalProperties || []).find(
      (x) => x.name === '[[FunctionLocation]]',
    )?.value?.value;
    if (!loc) return '?';
    const url = (scripts.get(loc.scriptId) || '?').replace(
      /^https?:\/\/[^/]+\//,
      '',
    );
    return `${url.split('?')[0]}:${loc.lineNumber + 1}`;
  };
  const nU = await b.eval('game.updaters.length');
  const nF = await b.eval('(game.fixedHooks || []).length');
  const locs = {};
  for (let i = 0; i < nU; i++)
    locs['u' + i] = await where(`game.updaters[${i}]`);
  for (let i = 0; i < nF; i++)
    locs['f' + i] = await where(`game.fixedHooks[${i}]`);

  // time every updater and fixed hook, plus the streamer inside city.update
  await b.eval(`(() => {
    const S = (window.__updT = new Map());
    const add = (k, d) => {
      let e = S.get(k);
      if (!e) S.set(k, (e = { n: 0, sum: 0, max: 0 }));
      e.n++; e.sum += d; if (d > e.max) e.max = d;
    };
    const wrap = (list, tag) => list.forEach((u, i) => {
      const k = tag + i + ' ' + (u.name || '');
      const w = function (...a) {
        const t0 = performance.now();
        try { return u.apply(this, a); } finally { add(k, performance.now() - t0); }
      };
      Object.defineProperty(w, 'name', { value: u.name });
      list[i] = w;
    });
    wrap(game.updaters, 'u');
    wrap(game.fixedHooks || [], 'f');
    const st = game.city?.streamer;
    if (st?.update) {
      const f = st.update.bind(st);
      st.update = (x) => { const t0 = performance.now(); try { return f(x); } finally { add('city:streamer.update', performance.now() - t0); } };
    }
    let fr = 0;
    const tick = () => { fr++; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    window.__updFrames = () => fr;
    return 1;
  })()`);
  if (!o.walk)
    await b.eval(
      `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
    );
  if (o.wanted)
    await b.eval(
      `(game.wanted.set(${+o.wanted}, game.player.position, { visual: true }), 1)`,
    );
  if (!o.walk) await b.key('KeyW', true, 'w');
  await b.sleep(secs * 1000);
  const res = JSON.parse(
    await b.eval(
      `JSON.stringify({ frames: window.__updFrames(), rows: [...window.__updT].map(([k, e]) => [k, e.sum, e.max, e.n]) })`,
    ),
  );
  const fr = res.frames || 1;
  res.rows.sort((x, y) => y[1] - x[1]);
  console.log(`frames ${fr}; ms per frame, max ms, calls, updater, source`);
  for (const r of res.rows.slice(0, +(o.top || 25))) {
    const key = r[0].split(' ')[0];
    console.log(
      (r[1] / fr).toFixed(2).padStart(6),
      r[2].toFixed(1).padStart(6),
      String(r[3]).padStart(5),
      r[0].padEnd(28),
      locs[key] || '',
    );
  }
  // sub-sections (?vehprof=1): rolling averages of the 'veh:*' / 'metro:*' keys
  const sub = await b.eval(
    `JSON.stringify(Object.entries(game.perf?.sysAvg || {}).filter(([k]) => /^(veh|metro):/.test(k)).map(([k, v]) => [k, +v.toFixed(2)]))`,
  );
  const cars = await b.eval(
    `JSON.stringify((() => { const L = game.vehicles?.list || []; const c = { all: L.length, ai: 0, parked: 0, ghost: 0, frozen: 0, sleeping: 0, far: 0, drivers: 0 }; for (const v of L) { if (v.ai) c.ai++; if (v.parked) c.parked++; if (v.ghost) c.ghost++; if (v.frozen) c.frozen++; if (v.body?.isSleeping?.()) c.sleeping++; if (v.car?.isFar) c.far++; if (v.driver) c.drivers++; } return c; })())`,
  );
  console.log('cars:', cars);
  if (sub && sub !== '[]') console.log('sections (ms, EMA):', sub);
  if (o.all) for (const k of Object.keys(locs)) console.log('  ', k, locs[k]);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});

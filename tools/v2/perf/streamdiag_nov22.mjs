// Long streaming steps on drives (60 fps pass, Nov 22): drives downtown and on the Keys and prints the streamer's step
// statistics (game.city.streamer.stats: maxStep, longSteps, and diag = [kind, ms, section before, section after]).
//   node tools/v2/perf/streamdiag_nov22.mjs [--port 5200] [--q "&foo=0"] [--secs 35]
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
const secs = +(o.secs || 35);
const DRIVES = [
  ['downtown', 407, -110],
  ['keys', -836, 5272],
];
await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto(`http://127.0.0.1:${port}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  for (const [name, x, z] of DRIVES) {
    await b.eval(`(() => { game.teleport(${x}, null, ${z}); return 1; })()`);
    await b.sleep(20000);
    await b.eval(
      `(() => { const s = game.city?.streamer?.stats; if (s) { s.diag = []; s.longSteps = {}; for (const k in s.maxStep) s.maxStep[k] = 0; } return 1; })()`,
    );
    await b.eval(
      `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
    );
    await b.key('KeyW', true, 'w');
    await b.sleep(secs * 1000);
    await b.key('KeyW', false, 'w');
    const s = await b.eval(
      `(() => { const s = game.city?.streamer?.stats || {}; return JSON.stringify({ maxStep: s.maxStep, longSteps: s.longSteps, diag: s.diag }); })()`,
    );
    console.log(name, s);
    await b.eval(`(() => { game.exitVehicle?.(); return 1; })()`);
  }
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});

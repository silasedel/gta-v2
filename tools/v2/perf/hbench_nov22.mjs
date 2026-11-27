// Headless run of the in-game bench route (60 fps overnight, Nov 22): the same segments the Mac app bench drives, in the
// test browser, printing each segment's p50 and per-system CPU. For comparing CPU sections between flags, not for
// absolute frame times (software GL).
//   node tools/v2/perf/hbench_nov22.mjs [--port 5293] [--only downtown,chase] [--q "&vehprof=1"]
import { withBrowser } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const port = o.port || 5293;
const only = o.only || 'downtown';

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto(
    `http://127.0.0.1:${port}/?mute&bench=h&benchroute=full&benchonly=${only}${o.q || ''}`,
  );
  await b.waitFor('window.__benchDone === true', 840);
  const rep = JSON.parse(await b.eval('window.__benchReport'));
  if (rep.error) console.log('ERROR', rep.error);
  for (const s of rep.segments || []) {
    if (s.settle) continue;
    const sys = (s.sys || [])
      .filter(([, v]) => v >= 0.2)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ');
    console.log(s.id, 'p50', s.p50, 'cpu50', s.cpuP50, '|', sys);
  }
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});

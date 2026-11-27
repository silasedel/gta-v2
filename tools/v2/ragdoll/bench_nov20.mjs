// Ragdoll + gore bench (src/npc/bench/ragdoll_nov20.html) in the shared test browser: every scenario as a frame
// sheet in docs/v2/shots/ragdoll_nov20/, the measurements in docs/v2/shots/ragdoll_nov20/bench.json.
// Usage: perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/ragdoll/bench_nov20.mjs [scenario ...] [--gore=reduced]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';

const DIR = 'docs/v2/shots/ragdoll_nov20';
const args = process.argv.slice(2);
const goreArg = args.find((a) => a.startsWith('--gore='));
const level = goreArg ? goreArg.split('=')[1] : 'full';
const ALL = [
  'limbs',
  'torso',
  'head',
  'car30',
  'car70',
  'fall10',
  'explosion',
  'train',
];
const names = args.filter((a) => !a.startsWith('--'));
const list = names.length ? names : [...ALL, 'minor', 'ten'];
const out = {};
await withBrowser({ width: 1100, height: 760, maxSeconds: 540 }, async (b) => {
  await b.goto(
    `http://127.0.0.1:5200/src/npc/bench/ragdoll_nov20.html?mute=1&gore=${level}`,
  );
  await b.waitFor('window.benchReady === true', 180);
  for (const name of list) {
    const expr =
      name === 'ten' || name === 'minor'
        ? `JSON.stringify(window.bench.${name}())`
        : `JSON.stringify(window.bench.run('${name}'))`;
    const r = JSON.parse(await b.eval(expr, 120000));
    const img = r.sheet || r.shot;
    delete r.sheet;
    delete r.shot;
    if (!img) {
      out[name] = r;
      console.log(name, JSON.stringify(r));
      continue;
    }
    const suffix = level === 'full' ? '' : '_' + level;
    fs.writeFileSync(
      `${DIR}/${name}${suffix}.jpg`,
      Buffer.from(img.split(',')[1], 'base64'),
    );
    out[name] = r;
    console.log(name, JSON.stringify(r).slice(0, 600));
  }
  out.errors = b.errors.filter((e) => !/favicon/.test(e));
  console.log('console errors', out.errors.length, out.errors.slice(0, 8));
});
const file = `${DIR}/bench${level === 'full' ? '' : '_' + level}.json`;
let prev = {};
try {
  prev = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (e) {
  prev = {};
}
fs.writeFileSync(file, JSON.stringify({ ...prev, ...out }, null, 1));

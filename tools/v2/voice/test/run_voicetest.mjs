#!/usr/bin/env node
// Runs the isolated voice test page (tools/v2/voice/integration/voicetest.html) in the one shared test browser and
// prints the results. Needs the dev server (npm run dev, 127.0.0.1:5200) and a bank: the real one, or the macOS `say`
// placeholders (node tools/v2/voice/generate.mjs --engine say --only story,local --sit filler,greet,gun).
// Usage: node tools/v2/voice/test/run_voicetest.mjs
import { withBrowser } from '../../browser.mjs';

const URL =
  'http://127.0.0.1:5200/tools/v2/voice/integration/voicetest.html?auto=1';
let failed = 0;
await withBrowser(
  {
    width: 1000,
    height: 700,
    maxSeconds: 150,
    extraArgs: ['--js-flags=--expose-gc', '--enable-precise-memory-info'],
  },
  async (b) => {
    await b.goto(URL);
    await b.waitFor('window.voiceTest && window.voiceTest.done === true', 120);
    const res = JSON.parse(await b.eval('JSON.stringify(window.voiceTest)'));
    for (const r of res.results) {
      console.log(
        `${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  (' + r.detail + ')' : ''}`,
      );
      if (!r.pass) failed++;
    }
    console.log('stats', JSON.stringify(res.stats));
    if (b.errors.length) console.log('console errors:', b.errors.slice(0, 5));
  },
);
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);

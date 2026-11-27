#!/usr/bin/env node
// Audio stall test runner: node tools/v2/audio/stall-test.mjs <port> [stallMs...]
// Prints, per stall length, how many dB the output dropped after main-thread stalls (0 dB = no dropout).
import { withBrowser } from '../browser.mjs';

const port = process.argv[2] || '5231';
const stalls = process.argv.slice(3).map(Number);
const list = stalls.length ? stalls : [250, 600];
await withBrowser({ width: 640, height: 360, maxSeconds: 120 }, async (b) => {
  for (const ms of list) {
    await b.goto(
      `http://127.0.0.1:${port}/src/audio/stalltest.html?stall=${ms}`,
    );
    await b.waitFor('!!window.result', 40);
    console.log(
      JSON.stringify(JSON.parse(await b.eval('JSON.stringify(window.result)'))),
    );
  }
  if (b.errors.length) {
    console.log('CONSOLE ERRORS', b.errors);
  }
});

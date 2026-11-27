#!/usr/bin/env node
// Audio gate test (Nov 20): loads src/audio/audioGate.js alone in the test browser and checks that
//   1. a hidden window suspends every AudioContext and pauses a playing stand-alone <audio>, and both resume on return,
//   2. a main-thread hang fades a context's output to silence by itself (the dead-man gain), and frames fade it back.
//   node tools/v2/perf/audiogate_test.mjs
import { withBrowser } from '../browser.mjs';

const TEST = `(async () => {
  window.game = { ready: true, settings: { muteOnFocusLoss: true } };
  await import('/src/audio/audioGate.js');
  const out = {};
  const ctx = new AudioContext();
  await ctx.resume();
  const osc = ctx.createOscillator();
  osc.connect(ctx.destination);
  osc.start();
  const el = new Audio('/assets/audio/sfx/southline_death.mp3');
  el.loop = true;
  await el.play().catch((e) => (out.playErr = String(e)));
  await new Promise((r) => setTimeout(r, 400));
  out.tracked = window.__psAudioGateStats;
  out.gateNode = ctx.destination.constructor.name;
  // 1. hidden
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise((r) => setTimeout(r, 300));
  out.hidden = { ctx: ctx.state, mediaPaused: el.paused };
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise((r) => setTimeout(r, 400));
  out.back = { ctx: ctx.state, mediaPaused: el.paused };
  // 2. hang: busy main thread for 0.8 s, then read the gate gain the audio thread applied meanwhile
  await new Promise((r) => setTimeout(r, 300));
  // the analyser listens after the gate: its buffer holds the last ~43 ms the audio thread produced
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  ctx._psGate.node.connect(an);
  const buf = new Float32Array(2048);
  const rms = () => {
    an.getFloatTimeDomainData(buf);
    let s = 0;
    for (const v of buf) s += v * v;
    return +Math.sqrt(s / buf.length).toFixed(4);
  };
  await new Promise((r) => setTimeout(r, 300));
  out.rmsBefore = rms();
  const t0 = performance.now();
  while (performance.now() - t0 < 800) {}
  out.rmsEndOfHang = rms();
  await new Promise((r) => setTimeout(r, 600));
  out.rmsAfter = rms();
  out.stalls = window.__psAudioGateStats.stalls;
  return JSON.stringify(out);
})()`;

await withBrowser({ width: 800, height: 600, maxSeconds: 120 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/assets/audio/sfx/southline_death.mp3');
  await b.goto('http://127.0.0.1:5200/src/ui/hudtest.html');
  await b.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  console.log(await b.eval(TEST));
});

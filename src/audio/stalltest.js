// Audio stall test (Nov 22): music + ambience + a voice line play through a tracked AudioContext while the main thread
// is blocked by busy loops (simulated slow frames). Measures how far the output level drops after each stall.
// Open /src/audio/stalltest.html?stall=250 ; result in window.result.
import { audioGate } from './audioGate.js';

window.game = { ready: true };
const params = new URLSearchParams(location.search);
const STALL_MS = Number(params.get('stall') || 250);
const EVERY = Number(params.get('every') || 4);
const SECONDS = Number(params.get('secs') || 6);

const ctx = new AudioContext();
const an = ctx.createAnalyser();
an.fftSize = 32768;
// listen after the gate: the gate node is what the speakers get
ctx._psGate.node.connect(an);

// "music": two oscillators; "ambience": looped noise; "voice": a 2 s buffer line, restarted every 2 s
const music = ctx.createOscillator();
music.frequency.value = 220;
const music2 = ctx.createOscillator();
music2.frequency.value = 330;
const mg = ctx.createGain();
mg.gain.value = 0.2;
music.connect(mg);
music2.connect(mg);
mg.connect(ctx.destination);
const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
const nd = noise.getChannelData(0);
for (let i = 0; i < nd.length; i++) {
  nd[i] = (Math.random() * 2 - 1) * 0.05;
}
const amb = ctx.createBufferSource();
amb.buffer = noise;
amb.loop = true;
amb.connect(ctx.destination);
const line = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
const ld = line.getChannelData(0);
for (let i = 0; i < ld.length; i++) {
  ld[i] = Math.sin((i / ctx.sampleRate) * 2 * Math.PI * 180) * 0.15;
}
let nextLine = 0;
function playLine() {
  const s = ctx.createBufferSource();
  s.buffer = line;
  s.connect(ctx.destination);
  s.start(Math.max(ctx.currentTime, nextLine));
  nextLine = Math.max(ctx.currentTime, nextLine) + 2;
}

const buf = new Float32Array(an.fftSize);
function blockRms(from, to) {
  let s = 0;
  for (let i = from; i < to; i++) {
    s += buf[i] * buf[i];
  }
  return Math.sqrt(s / Math.max(1, to - from));
}
// the lowest 10 ms RMS in the analyser window (about 0.68 s at 48 kHz)
function minBlock() {
  an.getFloatTimeDomainData(buf);
  const n = Math.round(ctx.sampleRate * 0.01);
  let lo = Infinity;
  for (let i = 0; i + n <= buf.length; i += n) {
    lo = Math.min(lo, blockRms(i, i + n));
  }
  return lo;
}

const res = {
  stallMs: STALL_MS,
  baseLatency: ctx.baseLatency,
  outputLatency: ctx.outputLatency,
  latencyHint: ctx._psLatencyHint ?? 'default',
  sampleRate: ctx.sampleRate,
  stalls: 0,
  baselineRms: 0,
  minAfterStall: Infinity,
  dropDb: 0,
  gateStalls: 0,
};

async function run() {
  await ctx.resume();
  music.start();
  music2.start();
  amb.start();
  playLine();
  // settle 1.5 s, then baseline
  await new Promise((r) => setTimeout(r, 1500));
  res.baselineRms = minBlock();
  let frame = 0;
  const t0 = performance.now();
  await new Promise((done) => {
    const tick = () => {
      frame++;
      if (ctx.currentTime + 0.5 > nextLine) playLine();
      if (frame % EVERY === 1) {
        // first frame after a stall: the analyser window holds the stall
        if (frame > 1) {
          res.minAfterStall = Math.min(res.minAfterStall, minBlock());
        }
        const end = performance.now() + STALL_MS;
        while (performance.now() < end) {
          // busy
        }
        res.stalls++;
      }
      if (performance.now() - t0 > SECONDS * 1000) {
        done();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  res.outputLatency = ctx.outputLatency;
  res.dropDb = 20 * Math.log10(res.minAfterStall / res.baselineRms);
  res.gateStalls = audioGate.stalls;
  window.result = res;
}
run();

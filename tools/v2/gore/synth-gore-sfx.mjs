// Synthesized stand-ins for the gore sounds (Nov 20) until real recordings arrive (docs/v2/briefs/WANTED_FROM_USER.md):
//   bone_snap      a limb bone breaking: tension clicks, a sharp woody crack with splinters, a muffled flesh thud, a
//                  short wet tail
//   bone_crack     a duller, grinding crunch (spine, hips, ribs, neck)
//   body_car_hit   a car hitting a person: bumper knock, heavy body thump, flesh slap, cloth, a little sheet metal
//   blood_spatter  a wet splat of drops on a hard surface
// Writes public/assets/audio/combat/<key>_NN.ogg (ffmpeg, Opus like the rest of the bank) and adds the keys to combat/index.json.
// Loudest 100 ms of every file is levelled to the impacts target (-16 dBFS RMS), peak under -1 dBFS.
// Usage: node tools/v2/gore/synth-gore-sfx.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Retired Nov 20 (night): the four keys are real recordings now (tools/v2/sfx/nov20b, docs/v2/reports/sfx_nov20b.md) and a
// run would overwrite them. Kept for reference; --force writes into a scratch folder only.
if (!process.argv.includes('--force')) {
  console.error(
    'synth-gore-sfx: retired (real recordings since Nov 20 night). --force renders to .v2-tmp/gore-synth/',
  );
  process.exit(1);
}
const SR = 48000;
const OUT = '.v2-tmp/gore-synth';
fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(OUT + '/index.json'))
  fs.writeFileSync(OUT + '/index.json', '{\n "_": 0\n}\n');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gore-sfx-'));

// deterministic random per file so a re-run makes the same sounds
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// RBJ biquad, processed in place over a Float32Array
function biquad(buf, type, freq, q) {
  const w = (2 * Math.PI * freq) / SR;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const a = sw / (2 * q);
  let b0, b1, b2;
  if (type === 'lp') {
    b0 = (1 - cw) / 2;
    b1 = 1 - cw;
    b2 = (1 - cw) / 2;
  } else if (type === 'hp') {
    b0 = (1 + cw) / 2;
    b1 = -(1 + cw);
    b2 = (1 + cw) / 2;
  } else {
    b0 = a;
    b1 = 0;
    b2 = -a;
  }
  const a0 = 1 + a;
  const a1 = -2 * cw;
  const a2 = 1 - a;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    buf[i] = y;
  }
  return buf;
}

// noise burst with an exponential decay starting at t0 (seconds)
function noiseBurst(n, r, t0, decay, gain) {
  const b = new Float32Array(n);
  const i0 = Math.floor(t0 * SR);
  for (let i = i0; i < n; i++) {
    const t = (i - i0) / SR;
    b[i] = (r() * 2 - 1) * gain * Math.exp(-t / decay);
  }
  return b;
}
// decaying sine (a resonant mode), optional pitch glide
function mode(n, t0, f0, f1, decay, gain, phase = 0) {
  const b = new Float32Array(n);
  const i0 = Math.floor(t0 * SR);
  let ph = phase;
  for (let i = i0; i < n; i++) {
    const t = (i - i0) / SR;
    const f = f1 + (f0 - f1) * Math.exp(-t / (decay * 0.8));
    ph += (2 * Math.PI * f) / SR;
    b[i] = Math.sin(ph) * gain * Math.exp(-t / decay);
  }
  return b;
}
// a single click (a few samples of an impulse) at t
function click(b, t, amp) {
  const i = Math.floor(t * SR);
  if (i + 2 >= b.length) return;
  b[i] += amp;
  b[i + 1] -= amp * 0.6;
  b[i + 2] += amp * 0.2;
}
function mix(out, src, g = 1) {
  for (let i = 0; i < out.length; i++) out[i] += src[i] * g;
}
function bandNoise(n, r, t0, decay, gain, f, q) {
  return biquad(noiseBurst(n, r, t0, decay, gain), 'bp', f, q);
}

function boneSnap(seed) {
  const r = rng(seed);
  const dur = 0.5;
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  const t0 = 0.012 + r() * 0.01;
  // tension: two or three tiny creaks just before the break
  const pre = new Float32Array(n);
  for (let k = 0; k < 2 + Math.floor(r() * 2); k++)
    click(pre, t0 - 0.002 - r() * 0.009, 0.25);
  mix(out, biquad(pre, 'hp', 2500, 0.7), 1);
  // the crack: a hard broadband transient through the "woody" resonances of the bone
  const crack = new Float32Array(n);
  click(crack, t0, 1.6);
  mix(crack, noiseBurst(n, r, t0, 0.004, 1.1));
  const res = new Float32Array(n);
  for (const [f, q, g] of [
    [900 + r() * 400, 7, 0.9],
    [2000 + r() * 600, 9, 0.7],
    [3600 + r() * 900, 10, 0.5],
  ])
    mix(res, biquad(crack.slice(), 'bp', f, q), g * 2.2);
  mix(out, res, 1);
  mix(out, biquad(crack, 'hp', 1500, 0.7), 0.6);
  // splinters: a short train of small cracks after the main one
  const spl = new Float32Array(n);
  const ns = 8 + Math.floor(r() * 8);
  for (let k = 0; k < ns; k++) {
    const t = t0 + 0.004 + Math.pow(r(), 1.6) * 0.08;
    click(spl, t, 0.5 * (1 - (t - t0) / 0.1) * (0.4 + r() * 0.6));
  }
  mix(
    out,
    biquad(biquad(spl, 'bp', 2600 + r() * 800, 1.4), 'hp', 900, 0.7),
    1.3,
  );
  // the meat around it: a muffled low thud with a pitch drop
  mix(out, mode(n, t0, 120 + r() * 30, 55, 0.07, 0.75));
  mix(out, biquad(noiseBurst(n, r, t0, 0.05, 0.9), 'lp', 320, 0.8), 0.9);
  // wet tail: band noise sweeping down, a little wobble
  const wet = noiseBurst(n, r, t0 + 0.02, 0.09, 0.35);
  const wetF = new Float32Array(n);
  let f = 1100;
  for (let i = 0; i < n; i += 256) {
    const seg = wet.slice(i, i + 256);
    biquad(seg, 'bp', f, 2.5);
    wetF.set(seg, i);
    f = Math.max(380, f * 0.985);
  }
  mix(out, wetF, 0.8);
  return out;
}

function boneCrack(seed) {
  const r = rng(seed);
  const dur = 0.6;
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  const t0 = 0.01;
  // a grinding crunch: dense small cracks over a quarter second, lower resonances than a limb snap
  const cr = new Float32Array(n);
  const nc = 35 + Math.floor(r() * 20);
  for (let k = 0; k < nc; k++) {
    const t = t0 + Math.pow(r(), 1.3) * 0.24;
    click(cr, t, (0.35 + r() * 0.65) * (1 - (t - t0) / 0.3));
  }
  click(cr, t0, 1.2);
  mix(out, biquad(cr.slice(), 'bp', 600 + r() * 200, 2.5), 2.2);
  mix(out, biquad(cr.slice(), 'bp', 1500 + r() * 400, 3), 1.6);
  mix(out, biquad(cr, 'hp', 2500, 0.7), 0.5);
  mix(out, mode(n, t0, 100, 48, 0.11, 0.9));
  mix(out, biquad(noiseBurst(n, r, t0, 0.09, 1), 'lp', 260, 0.8), 1);
  mix(out, bandNoise(n, r, t0 + 0.05, 0.12, 0.3, 700, 2), 0.7);
  return out;
}

function bodyCarHit(seed) {
  const r = rng(seed);
  const dur = 0.8;
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  const t0 = 0.008;
  // bumper / grille: plastic modes excited by a short burst
  const ex = noiseBurst(n, r, t0, 0.006, 1.5);
  for (const [f, q, g] of [
    [170 + r() * 40, 6, 1.2],
    [410 + r() * 80, 7, 0.9],
    [760 + r() * 120, 8, 0.6],
  ])
    mix(out, biquad(ex.slice(), 'bp', f, q), g * 2.5);
  // the body: a heavy low thump
  mix(out, mode(n, t0 + 0.004, 75 + r() * 15, 38, 0.16, 1.4));
  mix(out, biquad(noiseBurst(n, r, t0, 0.12, 1.3), 'lp', 220, 0.8), 1.2);
  // flesh slap and cloth
  mix(
    out,
    biquad(noiseBurst(n, r, t0 + 0.003, 0.012, 0.9), 'hp', 1400, 0.7),
    1,
  );
  const cloth = noiseBurst(n, r, t0, 0.16, 0.25);
  mix(out, biquad(cloth, 'bp', 3500, 0.8), 0.7);
  // a little sheet metal giving (the hood)
  for (const [f, g] of [
    [1350 + r() * 200, 0.12],
    [2150 + r() * 300, 0.08],
    [3400 + r() * 300, 0.05],
  ])
    mix(out, mode(n, t0 + 0.01, f, f * 0.98, 0.18, g));
  return out;
}

function bloodSpatter(seed) {
  const r = rng(seed);
  const dur = 0.35;
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  // many small drops: each a tiny rising chirp (a drop hitting a wet surface) plus a soft tick
  const nd = 18 + Math.floor(r() * 14);
  for (let k = 0; k < nd; k++) {
    const t = 0.005 + Math.pow(r(), 1.5) * 0.17;
    const f0 = 700 + r() * 900;
    mix(
      out,
      mode(n, t, f0, f0 * (1.8 + r()), 0.006 + r() * 0.006, 0.25 + r() * 0.35),
    );
  }
  mix(out, biquad(noiseBurst(n, r, 0.004, 0.03, 0.8), 'lp', 1800, 0.7), 0.8);
  mix(out, biquad(noiseBurst(n, r, 0.004, 0.05, 0.5), 'bp', 500, 1.5), 0.8);
  return out;
}

// level: loudest 100 ms RMS to -16 dBFS, a gentle saturation, peak under -1 dBFS, 3 ms fade in / 20 ms fade out
function finish(buf) {
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i] * 0.8) / 0.8;
  const win = Math.floor(0.1 * SR);
  let best = 0;
  for (let s = 0; s + win <= buf.length; s += win / 4) {
    let e = 0;
    for (let i = s; i < s + win; i++) e += buf[i] * buf[i];
    best = Math.max(best, Math.sqrt(e / win));
  }
  let g = Math.pow(10, -16 / 20) / Math.max(1e-6, best);
  let peak = 0;
  for (const x of buf) peak = Math.max(peak, Math.abs(x));
  g = Math.min(g, 0.89 / Math.max(1e-6, peak));
  const fi = Math.floor(0.003 * SR);
  const fo = Math.floor(0.02 * SR);
  for (let i = 0; i < buf.length; i++) {
    let k = g;
    if (i < fi) k *= i / fi;
    if (i > buf.length - fo) k *= (buf.length - i) / fo;
    buf[i] *= k;
  }
  return buf;
}
function wav(file, buf) {
  const data = Buffer.alloc(buf.length * 2);
  for (let i = 0; i < buf.length; i++) {
    const v = Math.max(-1, Math.min(1, buf[i]));
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

const SETS = {
  bone_snap: { fn: boneSnap, n: 6, seed: 101 },
  bone_crack: { fn: boneCrack, n: 4, seed: 202 },
  body_car_hit: { fn: bodyCarHit, n: 5, seed: 303 },
  blood_spatter: { fn: bloodSpatter, n: 4, seed: 404 },
};
const idxPath = path.join(OUT, 'index.json');
const idxText = fs.readFileSync(idxPath, 'utf8');
const idx = JSON.parse(idxText);
const added = {};
for (const [key, S] of Object.entries(SETS)) {
  const files = [];
  let durSum = 0;
  for (let v = 1; v <= S.n; v++) {
    const buf = finish(S.fn(S.seed * 31 + v * 7919));
    const name = `${key}_${String(v).padStart(2, '0')}.ogg`;
    const w = path.join(TMP, name.replace('.ogg', '.wav'));
    wav(w, buf);
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      w,
      '-c:a',
      'libopus',
      '-b:a',
      '96k',
      path.join(OUT, name),
    ]);
    files.push(name);
    durSum += buf.length / SR;
  }
  added[key] = {
    files,
    loop: false,
    gain: 1,
    category: 'impact',
    variants: files.length,
    avg_dur: +(durSum / files.length).toFixed(2),
    norm: files.map(() => 1),
    target: -16,
    measure: 'max-100ms',
    source:
      'synthesized stand-in (tools/v2/gore/synth-gore-sfx.mjs); real recordings wanted',
  };
  console.log(key, files.length);
}
// the other entries are kept byte for byte (their numbers were written by another tool): only our keys change
const kept = Object.fromEntries(
  Object.entries(idx).filter(([k]) => !(k in added)),
);
const body = Object.entries(kept).length
  ? idxText.trimEnd().replace(/\}$/, '').trimEnd()
  : '{';
let text = body;
for (const [k, v] of Object.entries(added)) {
  if (k in idx) continue; // already there: re-runs only replace the audio files
  text +=
    ',\n ' +
    JSON.stringify(k) +
    ': ' +
    JSON.stringify(v, null, 1).replace(/\n/g, '\n ');
}
fs.writeFileSync(idxPath, text + '\n}\n');
fs.rmSync(TMP, { recursive: true, force: true });

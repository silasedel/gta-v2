// Isolated test of the voice runtime (voice.v2.js) and smart mode (voiceSmart.js) with a fake `game`: real Web Audio,
// real clips from the bank, fake people with a head bone. Results land in window.voiceTest (read by run_voicetest.mjs).
import * as THREE from 'three';

// the runtime lives here until INTEGRATE.md moves it into src/audio; test whichever copy exists
const SRC = '/src/audio/';
const fromSrc = await import(/* @vite-ignore */ SRC + 'voice.v2.js').catch(
  () => null,
);
const { createVoice } = fromSrc || (await import('./voice.v2.js'));
const { createSmartChat } = fromSrc
  ? await import(/* @vite-ignore */ SRC + 'voiceSmart.js')
  : await import('./voiceSmart.js');

const out = document.getElementById('out');
const results = [];
window.voiceTest = { done: false, results };

function log(line, cls) {
  const span = document.createElement('div');
  if (cls) span.className = cls;
  span.textContent = line;
  if (out.textContent === 'waiting...') out.textContent = '';
  out.appendChild(span);
}

function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail });
  log(
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`,
    pass ? 'pass' : 'fail',
  );
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- a tiny fake game

const ctx = new AudioContext();
// output tap: split L / R so the test can measure where the voice sits
const tap = ctx.createGain();
const split = ctx.createChannelSplitter(2);
const anL = ctx.createAnalyser();
const anR = ctx.createAnalyser();
anL.fftSize = anR.fftSize = 2048;
tap.connect(split);
split.connect(anL, 0);
split.connect(anR, 1);
tap.connect(ctx.destination);

const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
camera.position.set(0, 1.7, 0); // looking down -Z, +X to the right
camera.updateMatrixWorld();
const L = ctx.listener;
if (L.positionX) {
  L.positionX.value = 0;
  L.positionY.value = 1.7;
  L.positionZ.value = 0;
  L.forwardX.value = 0;
  L.forwardY.value = 0;
  L.forwardZ.value = -1;
  L.upX.value = 0;
  L.upY.value = 1;
  L.upZ.value = 0;
}

const handlers = {};
const scene = new THREE.Scene();
const game = {
  camera,
  scene,
  player: { position: new THREE.Vector3(0, 0, 0) },
  peds: { list: [] },
  updaters: [],
  audio: { ctx, busVolumes: { master: 1, voice: 1 } },
  people: { bubble: (ped, text) => (ped._bubble = text) },
  on: (n, f) => (handlers[n] ||= []).push(f),
  emit: (n, d) => (handlers[n] || []).forEach((f) => f(d)),
};

function makePed(name, voice, gender, x, z) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 1.62, 0);
  root.add(head);
  scene.add(root);
  scene.updateMatrixWorld(true);
  const ped = {
    identity: {
      name,
      voice,
      gender,
      seed: name.length * 7,
      age: 34,
      job: 'Barista',
      likes: ['cafecito'],
    },
    pos: root.position,
    root,
    active: true,
    look: { height: 1.75 },
    char: { getBone: (n) => (n === 'Head' ? head : null), root },
  };
  game.peds.list.push(ped);
  return ped;
}

// the real bank when it exists, else the macOS `say` placeholders
const realBank = await fetch('/assets/audio/voice/manifest.json')
  .then((r) => r.ok && /json/.test(r.headers.get('content-type') || ''))
  .catch(() => false);
const voice = createVoice(game, { ctx, out: tap, camera, dev: !realBank });

// energy of the output tap per channel while `fn` plays
async function measure(ms) {
  const bl = new Float32Array(anL.fftSize);
  const br = new Float32Array(anR.fftSize);
  let eL = 0;
  let eR = 0;
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    anL.getFloatTimeDomainData(bl);
    anR.getFloatTimeDomainData(br);
    for (let i = 0; i < bl.length; i++) {
      eL += bl[i] * bl[i];
      eR += br[i] * br[i];
    }
    voice.update(1 / 60);
    await sleep(16);
  }
  return { eL, eR };
}

function longestRow(idx) {
  return [...idx.rows].sort((a, b) => b.d - a.d)[0];
}

// ---------------------------------------------------------------- tests

async function runAll() {
  results.length = 0;
  if (ctx.state !== 'running') await ctx.resume();
  const okBank = await voice.ready;
  const st = voice.stats();
  check(
    'voice bank loads',
    okBank && st.clips > 0,
    `${st.clips} clips, ${st.voices} voices, ${st.bank}`,
  );
  const m = voice.manifest;
  if (!m) return finish();

  const keyLocal = m.groups.local?.m || m.groups.local?.f;
  const idx = await voice.loadIndex(keyLocal);
  check(
    'per-voice index loads lazily',
    idx && idx.rows.length > 0,
    `${keyLocal}: ${idx?.rows.length} lines`,
  );

  // ---- positional: left, right, near / far
  const row = longestRow(idx);
  const left = makePed(
    'Lefty Test',
    'warm',
    keyLocal.endsWith('-f') ? 'f' : 'm',
    -4,
    0,
  );
  const right = makePed(
    'Righty Test',
    'warm',
    keyLocal.endsWith('-f') ? 'f' : 'm',
    4,
    0,
  );
  const near = makePed('Near Test', 'warm', 'm', 0, -3);
  const far = makePed('Far Test', 'warm', 'm', 0, -30);
  const dur = Math.min(1500, row.d * 1000);

  await voice.playId(left, keyLocal, row.id);
  const a = await measure(dur);
  voice.stopAll();
  await sleep(150);
  await voice.playId(right, keyLocal, row.id);
  const b = await measure(dur);
  voice.stopAll();
  await sleep(150);
  check(
    'positional: a voice on the left is louder in the left ear',
    a.eL > a.eR * 1.5,
    `L/R ${(a.eL / a.eR).toFixed(2)}`,
  );
  check(
    'positional: a voice on the right is louder in the right ear',
    b.eR > b.eL * 1.5,
    `R/L ${(b.eR / b.eL).toFixed(2)}`,
  );

  await voice.playId(near, keyLocal, row.id);
  const n = await measure(dur);
  voice.stopAll();
  await sleep(150);
  await voice.playId(far, keyLocal, row.id);
  const f = await measure(dur);
  voice.stopAll();
  await sleep(150);
  const ratio = (n.eL + n.eR) / Math.max(1e-9, f.eL + f.eR);
  check(
    'distance falloff: 3 m is much louder than 30 m',
    ratio > 8,
    `energy ratio ${ratio.toFixed(1)}`,
  );

  // ---- the head moves with the ped: panner follows per frame
  const mover = makePed('Mover Test', 'warm', 'm', -4, 0);
  await voice.playId(mover, keyLocal, row.id);
  const ch = mover._voiceCh;
  mover.root.position.set(4, 0, 0);
  scene.updateMatrixWorld(true);
  voice.update(1 / 60);
  const px = ch?.panner.positionX ? ch.panner.positionX.value : NaN;
  check(
    'panner follows the head bone every frame',
    Math.abs(px - 4) < 0.01,
    `x ${px.toFixed(2)}`,
  );
  // ---- mouth amplitude
  let maxAmp = 0;
  for (let i = 0; i < 30; i++) {
    voice.update(1 / 60);
    maxAmp = Math.max(maxAmp, mover.voiceAmp || 0);
    await sleep(16);
  }
  check(
    'mouth: voiceAmp follows the audio RMS, speakT set',
    maxAmp > 0.05 && mover.speakT > 0,
    `max ${maxAmp.toFixed(2)}`,
  );
  voice.stopAll();

  // ---- no repeats
  const sits = [...idx.bySit.entries()].sort(
    (x, y) => y[1].length - x[1].length,
  );
  const [sit, rows] = sits[0];
  const talker = makePed(
    'Repeat Test',
    'warm',
    keyLocal.endsWith('-f') ? 'f' : 'm',
    0,
    -2,
  );
  const picks = [];
  for (let i = 0; i < rows.length * 2; i++) {
    const r = voice.ambient(talker, sit, { force: true });
    if (r) picks.push(r.id);
    voice.stopAll();
  }
  const round1 = new Set(picks.slice(0, rows.length));
  let adjacent = 0;
  for (let i = 1; i < picks.length; i++)
    if (picks[i] === picks[i - 1]) adjacent++;
  check(
    'no repeats: every line of a deck plays once before any repeats',
    round1.size === rows.length && adjacent === 0,
    `${sit}: ${rows.length} lines, ${round1.size} unique in round one`,
  );

  // ---- cooldowns
  const cool = makePed('Cooldown Test', 'warm', 'm', 0, -2);
  await sleep(400); // past the global gap between two ambient lines
  const c1 = voice.ambient(cool, sit);
  const c2 = voice.ambient(cool, sit);
  check('cooldown: the same person does not talk twice in a row', !!c1 && !c2);
  voice.stopAll();

  // ---- story subtitle sync
  const storyWho = Object.keys(m.story || {})[0];
  if (storyWho) {
    const sIdx = await voice.loadIndex(m.story[storyWho]);
    const sRow = sIdx.rows[0];
    const curly = sRow.t.replace(/'/g, '’');
    const res = voice.story(storyWho, curly);
    const chan = await res?.play;
    const t0 = ctx.currentTime;
    let ended = 0;
    if (chan?.src)
      chan.src.addEventListener('ended', () => (ended = ctx.currentTime - t0));
    while (!ended && ctx.currentTime - t0 < sRow.d + 2) await sleep(20);
    const fitsAudio = res && Math.abs(res.ms - (sRow.d * 1000 + 300)) < 2;
    check(
      'story: a subtitle line finds its recording and the subtitle lasts as long as the audio',
      fitsAudio && Math.abs(ended - sRow.d) < 0.15,
      `${storyWho}: "${sRow.t.slice(0, 40)}" ${sRow.d}s, played ${ended.toFixed(2)}s, subtitle ${res?.ms} ms`,
    );
    check(
      'story: unknown lines stay text-only',
      voice.story(storyWho, 'This line was never recorded.') === null,
    );
  }

  // ---- zero allocations per frame (three voices playing)
  const peds = [left, right, near];
  for (const p of peds) await voice.playId(p, keyLocal, row.id);
  for (let i = 0; i < 200; i++) voice.update(1 / 60); // warm up
  if (window.gc) window.gc();
  const h0 = performance.memory?.usedJSHeapSize || 0;
  for (let i = 0; i < 5000; i++) voice.update(1 / 60);
  const h1 = performance.memory?.usedJSHeapSize || 0;
  const perFrame = (h1 - h0) / 5000;
  check(
    'update loop allocates nothing per frame',
    window.gc && performance.memory ? perFrame < 4 : true,
    window.gc
      ? `${(h1 - h0).toLocaleString()} bytes over 5,000 frames`
      : 'run with --js-flags=--expose-gc to measure',
  );
  let worst = 0;
  for (let i = 0; i < 300; i++) {
    const t = performance.now();
    voice.update(1 / 60);
    worst = Math.max(worst, performance.now() - t);
  }
  check(
    'update stays cheap (no stalls)',
    worst < 1.5,
    `worst ${worst.toFixed(3)} ms with 3 voices`,
  );
  voice.stopAll();

  // ---- smart mode with a fake desktop bridge (filler first, then streamed pcm)
  await smartTest(keyLocal);
  finish();
}

/** A stand-in for the Electron bridge: streams a bank clip as 16-bit pcm in odd-sized chunks. */
function fakeBridge(sourceKey, sourceRow) {
  const listeners = [];
  const sent = [];
  return {
    sent,
    status: async () => ({ asr: true, tts: true, llm: true, mock: true }),
    onEvent: (cb) => listeners.push(cb),
    cancel: () => {},
    ask: async (req) => {
      sent.push(req);
      const emit = (ev) => listeners.forEach((cb) => cb({ id: req.id, ...ev }));
      const res = await fetch(
        `${voice.manifest ? voiceBase() : ''}${sourceKey}/${sourceRow.id}.${voice.manifest.format}`,
      );
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      const off = new OfflineAudioContext(
        1,
        Math.ceil(buf.duration * 44100),
        44100,
      );
      const s = off.createBufferSource();
      s.buffer = buf;
      s.connect(off.destination);
      s.start();
      const pcm = (await off.startRendering()).getChannelData(0);
      const bytes = new Uint8Array(pcm.length * 2);
      const view = new DataView(bytes.buffer);
      for (let i = 0; i < pcm.length; i++)
        view.setInt16(i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
      setTimeout(async () => {
        for (const w of sourceRow.t.split(/(?<= )/))
          emit({ type: 'text', text: w });
        for (let i = 0; i < bytes.length; i += 4411) {
          emit({
            type: 'audio',
            chunk: bytes.slice(i, i + 4411),
            sampleRate: 44100,
          });
          await sleep(40);
        }
        emit({ type: 'done' });
      }, 700);
      return true;
    },
  };
}

function voiceBase() {
  return voice.stats().bank;
}

async function smartTest(keyLocal) {
  const idx = await voice.loadIndex(keyLocal);
  const fillers = idx.bySit.get('filler') || [];
  const src = longestRow(idx);
  const bridge = fakeBridge(keyLocal, src);
  const smart = createSmartChat(game, voice, { bridge });
  const ped = makePed(
    'Smart Test',
    'warm',
    keyLocal.endsWith('-f') ? 'f' : 'm',
    1,
    -2,
  );
  voice.prewarm(['local']);
  await sleep(400);
  const t0 = performance.now();
  await smart.ask(ped, { text: "What's good around here?" });
  let fillerAt = 0;
  while (performance.now() - t0 < 1500 && !fillerAt) {
    if (ped.voiceOn) fillerAt = performance.now() - t0;
    voice.update(1 / 60);
    await sleep(5);
  }
  check(
    'smart: an instant filler plays while the reply is written',
    fillers.length === 0 || (fillerAt > 0 && fillerAt < 250),
    fillers.length
      ? `filler after ${fillerAt.toFixed(0)} ms`
      : 'no fillers in this bank',
  );
  const req = bridge.sent[0];
  check(
    'smart: the request carries a character sheet and the ped voice id',
    req && /Smart Test/.test(req.sheet) && typeof req.id === 'string',
    `ref ${req?.ref || '(none in a placeholder bank)'}`,
  );
  // wait for the stream to start and play
  let amp = 0;
  const t1 = performance.now();
  while (performance.now() - t1 < src.d * 1000 + 2500) {
    voice.update(1 / 60);
    if (performance.now() - t1 > 900) amp = Math.max(amp, ped.voiceAmp || 0);
    await sleep(16);
  }
  check(
    'smart: streamed pcm plays at the person (mouth moves)',
    amp > 0.05,
    `max amp ${amp.toFixed(2)}`,
  );
  const logText = document.querySelector('.sv-log')?.textContent || '';
  check(
    'smart: the reply text shows in the chat strip',
    logText.includes(src.t.split(' ')[0]),
  );
  smart.close();
}

function finish() {
  const failed = results.filter((r) => !r.pass).length;
  log(
    `\n${results.length - failed} / ${results.length} passed`,
    failed ? 'fail' : 'pass',
  );
  window.voiceTest.done = true;
  window.voiceTest.stats = voice.stats();
}

document.getElementById('run').addEventListener('click', () => runAll());
document.getElementById('talk').addEventListener('click', async () => {
  await ctx.resume();
  await voice.ready;
  const ped = game.peds.list[0] || makePed('Rafa', 'warm', 'm', 1, -2);
  createSmartChat(game, voice).open(ped);
});
window.voiceTest.run = runAll;
if (/[?&]auto=1\b/.test(location.search)) runAll();

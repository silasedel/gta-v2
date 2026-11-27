#!/usr/bin/env node
// Cutscene loading sounds (Nov 21, user: "when things are loading for the cutscenes, there's weird sounds").
// Boots the game once, then for each case starts the mission from free roam the way the story does and records the
// audio from the moment the mission starts until 4 s after its first cutscene fades in: every source start / stop,
// every gain change, every media play / pause (with call sites), the frame gaps, and the actual output of every
// AudioContext (RMS, peak and click size per 128 samples; the raw main mix as a WAV). tools/v2/audio/cutscene_audio.py
// draws the timelines and the RMS / peak plots.
//   node tools/v2/audio/cutscene_audio.mjs --tag before|after [--cases a,b] [--q "&loadhush=0"]
// Output: docs/v2/shots/audio_nov21/<tag>/<case>.json.gz (+ scratchpad WAVs with --wav DIR)
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
// --ab: every case twice in one session, first with the loading hush off ('before'), then on ('after')
const RUNS = o.ab ? ['before', 'after'] : [o.tag || 'run'];
const BASE = 'http://127.0.0.1:5200/';
const ROOT = path.resolve('docs/v2/shots/audio_nov21');
for (const r of RUNS) fs.mkdirSync(path.join(ROOT, r), { recursive: true });
const WAV = o.wav ? path.resolve(o.wav) : null;
if (WAV) fs.mkdirSync(WAV, { recursive: true });

// the intro's opening scenes (in story order, the ones before skipped) and two later missions
const CASES = [
  { id: 'intro2.opening', key: 'opening' },
  // opening.meet ends with 'keep': the prison song runs on into the cell scene's black
  {
    id: 'intro2.prisonCell',
    key: 'prisonCell',
    score: 'jail_ashes_of_a_melody',
  },
  { id: 'intro2.counselor1', key: 'counselor1' },
  { id: 'intro2.robbery', key: 'robbery' },
  { id: 'story2.hardware', key: 'hardware', after: 'intro' },
  { id: 'story2.pastDue', key: 'pastDue', after: 'intro' },
].filter((c) => !o.cases || String(o.cases).split(',').includes(c.key));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lg = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const PROBE = fs.readFileSync(
  new URL('./cutscene_audio.page.js', import.meta.url),
  'utf8',
);

function writeWav(file, b64, sr) {
  const pcm = Buffer.from(b64, 'base64');
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sr, 24);
  h.writeUInt32LE(sr * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, pcm]));
}

await withBrowser({ width: 960, height: 540, maxSeconds: 1200 }, async (b) => {
  await b.goto(BASE + '?intro=1' + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval('game.audio.ctx && game.audio.ctx.resume()');
  lg('game up', await b.eval(PROBE));
  for (const c of CASES)
    for (const TAG of RUNS) {
      const OUT = path.join(ROOT, TAG);
      lg('case', c.key, TAG);
      if (o.ab)
        await b.eval(
          `(game.audio.loadingHush.enabled = ${TAG === 'after'}, 1)`,
        );
      // free roam on a busy downtown street first: ambience, traffic and footsteps running when the mission starts
      await b.eval(`(async () => {
      game.story.quitMission();
      game.story.state.reset();
      ${c.after === 'intro' ? 'await game.story.skipIntro({ save: false });' : ''}
      for (const id of game.story.intro) { if (id === ${JSON.stringify(c.id)}) break;
        await game.story.skipMission(id, { save: false, teleport: false }); }
      game.score.stop(0.1);
      game.teleport(407, null, -110, 0);
      return 1; })()`);
      await sleep(6000);
      if (c.score) {
        await b.eval(
          `(game.score.play(${JSON.stringify(c.score)}, { xf: 0.5 }), 1)`,
        );
        await sleep(4000);
      }
      await b.eval(`__acap.begin(${JSON.stringify(c.key)})`);
      await sleep(1500); // a little of the world before the black
      await b.eval(
        `(__acap.mark('startMission'), game.story.startMission(${JSON.stringify(c.id)}, { from: 'test' }), 1)`,
      );
      // until the first scene fades in, then 4 s of it
      let playingAt = 0;
      const t0 = Date.now();
      while (Date.now() - t0 < 45000) {
        await sleep(250);
        const st = await b.eval(
          `(() => { const cs = game.story.cutscenes.active; return cs ? (cs.t0 ? 2 : 1) : 0; })()`,
        );
        if (st === 2 && !playingAt) {
          playingAt = Date.now();
          await b.eval(`__acap.mark('scenePlaying')`);
        }
        if (playingAt && Date.now() - playingAt > 4000) break;
      }
      const rec = JSON.parse(
        await b.eval('__acap.end().then((r) => JSON.stringify(r))', 60000),
      );
      rec.case = c;
      for (const t of rec.taps) {
        if (t.pcm && WAV)
          writeWav(path.join(WAV, `${TAG}_${c.key}.wav`), t.pcm, t.sr);
        delete t.pcm;
      }
      fs.writeFileSync(
        path.join(OUT, c.key + '.json.gz'),
        zlib.gzipSync(JSON.stringify(rec)),
      );
      lg(
        c.key,
        'events',
        rec.ev.length,
        'frames',
        rec.frames.length,
        'taps',
        rec.taps.length,
        playingAt ? 'played' : 'NO SCENE',
      );
      await b.eval(
        `(() => { const cs = game.story.cutscenes.active; if (cs) cs.skipped = true; return 1; })()`,
      );
      await sleep(2500);
    }
  await b.eval('(game.story.quitMission(), 1)');
  const errs = [...new Set(b.errors)].filter(
    (e) => !/favicon|\[HMR\]|\[vite\]/.test(e),
  );
  fs.writeFileSync(
    path.join(ROOT, RUNS.join('_') + '_errors.json'),
    JSON.stringify(errs, null, 1),
  );
  lg('done, errors', errs.length);
});

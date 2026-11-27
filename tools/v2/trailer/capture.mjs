#!/usr/bin/env node
// Trailer capture: films the shots of tools/v2/trailer/shots.mjs in the running game, frame by frame.
//
//   node tools/v2/trailer/capture.mjs [--shots id,id] [--fps 30] [--stills] [--q '&x=1'] [--keep]
//
// - One headless Chrome through tools/v2/browser.mjs (shared slots), 1920 x 1080, HUD hidden, the cinema grade and
//   post (depth of field, flare) on.
// - The page clock is frozen and stepped one frame (1 / fps s) at a time (shim.js), so every frame is rendered at a
//   fixed timestep and saved as JPEG: stutter-free on any machine.
// - Frames go to docs/v2/trailer/frames/<shot>/ (git-ignored); each shot is encoded to frames/<shot>.mp4 (H.264).
// - --stills: only the first, middle and last frame of each shot (quick framing check), no video.
// The dev server must be running at http://127.0.0.1:5200.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync, spawnSync } from 'node:child_process';
import { withBrowser, startGame } from '../browser.mjs';
import { SHOTS } from './shots.mjs';
import { waitBenchLock } from './benchlock.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT = path.join(ROOT, 'docs/v2/trailer/frames');
const FPS = +(o.fps || 30);
const W = +(o.w || 1920);
const H = +(o.h || 1080);
const STILLS = !!o.stills;
const QUALITY = +(o.quality || 93);
const BASE_URL = 'http://127.0.0.1:5200/?mute&intro=0&newgame' + (o.q || '');

function haveFfmpeg() {
  try {
    execSync('which ffmpeg', { stdio: 'ignore' });
    return true;
  } catch (e) {
    return false;
  }
}

if (!STILLS && !haveFfmpeg()) {
  console.error('ffmpeg is not installed (`which ffmpeg` found nothing). Install it, then run this again.');
  process.exit(3);
}

const wanted = o.shots ? String(o.shots).split(',') : SHOTS.map((s) => s.id);
const list = wanted.map((id) => {
  const s = SHOTS.find((x) => x.id === id);
  if (!s) throw new Error('unknown shot ' + id);
  return s;
});

// a shot's data as plain JSON for the page (functions travel as source text)
function pageData(shot) {
  const d = {};
  for (const [k, v] of Object.entries(shot)) if (typeof v !== 'function') d[k] = v;
  return d;
}
function fnSrc(f) {
  if (!f) return 'null';
  const s = f.toString();
  // object-method shorthand `async setup(R, game, S) {` -> a function expression
  if (/^(async\s+)?[A-Za-z_$][\w$]*\s*\(/.test(s) && !/^(async\s+)?function\b/.test(s)) {
    return s.replace(/^(async\s+)?/, (m) => (m ? 'async function ' : 'function '));
  }
  return s;
}

async function boot(b) {
  await b.goto(BASE_URL);
  const ok = await startGame(b, 180);
  if (!ok) throw new Error('game did not leave the title screen');
  await b.eval(`(async () => {
    const m = await import('/tools/v2/trailer/rig.js');
    window.__R = m.install(game);
    __R.hud(false);
    __R.hideMarkers();
    try { game.intros?.places?.splice?.(0); } catch (e) {}
    try { game.uiSettings?.set?.('reducedMotion', false); } catch (e) {}
    return 1;
  })()`);
  await b.sleep(3000);
}

async function runPage(b, label, f, shot, timeoutMs = 240000) {
  if (!f) return null;
  const src = `(async () => {
    const S = ${JSON.stringify(pageData(shot))};
    const fn = ${fnSrc(f)};
    const r = await fn(window.__R, window.game, S);
    return JSON.stringify(r ?? null);
  })()`;
  try {
    const v = await b.eval(src, timeoutMs);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    console.error(`[${shot.id}] ${label} failed:`, String(e.message || e).slice(0, 600));
    return { error: String(e.message || e).slice(0, 300) };
  }
}

// fly the camera along the path in real time and let the streamer build what the shot will see
async function preStream(b, shot) {
  if (!shot.cam || shot.cam === 'cutscene') return;
  const n = shot.prestream ?? 6;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    await b.eval(`(() => { __R.holdAt(${JSON.stringify(shot.cam)}, ${u}); return 1; })()`);
    for (let k = 0; k < 40; k++) {
      await b.sleep(400);
      const st = await b.eval(`(() => {
        const c = game.camera.position;
        return { p: __R.streamPending(), ok: __R.readyAround(c.x, c.z, ${shot.streamR ?? 200}) };
      })()`);
      if (st.ok && st.p < 3) break;
    }
  }
}

function encode(dir, file) {
  const r = spawnSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-framerate', String(FPS),
      '-i', path.join(dir, 'f%05d.jpg'),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      file,
    ],
    { stdio: 'inherit' },
  );
  return r.status === 0;
}

// the clips a shot records: by default one clip of shot.dur from the roll; story scenes list several windows, timed on
// the scene's own clock (shot.clock, a page expression in seconds) or on the time since the roll
function clipsOf(shot) {
  if (shot.clips) return shot.clips;
  return [{ id: shot.id, at: shot.skip || 0, dur: shot.dur }];
}

async function clockNow(b, shot, rolled) {
  if (shot.clock) {
    const v = await b.eval(`(() => { try { return Number(${shot.clock}); } catch (e) { return NaN; } })()`);
    return Number.isFinite(v) ? v : null;
  }
  return rolled / FPS;
}

async function filmShot(b, shot) {
  const clips = clipsOf(shot);
  const total = Math.max(...clips.map((c) => c.at + c.dur));
  console.log(`\n== ${shot.id}: ${shot.title} (${clips.length} clip(s), ${total.toFixed(1)}s)`);
  await b.eval(`(() => { __R.stop(); __R.hud(false); __R.hidePlayer(false); return 1; })()`);
  if (shot.time != null) await b.eval(`(() => { __R.setTime(${shot.time}, 0); return 1; })()`);
  if (shot.weather) await b.eval(`(() => { __R.setWeather(${JSON.stringify(shot.weather)}); return 1; })()`);
  const info = await runPage(b, 'setup', shot.setup, shot);
  if (info?.error) throw new Error('setup: ' + info.error);
  // a setup may compute the camera path from what it found (a train's track, a yacht's mooring)
  if (info?.cam) shot = { ...shot, cam: info.cam };
  if (shot.time != null && !shot.keepTime) await b.eval(`(() => { __R.setTime(${shot.time}, 0); return 1; })()`);
  const rig = shot.cam && shot.cam !== 'cutscene';
  await preStream(b, shot);
  // a story scene is already running on the real clock: roll at once
  await b.sleep(shot.settle ?? (rig ? 1500 : 0));

  // hold the first pose for the preroll (auto exposure, TAA history, shadow maps), then roll
  await b.eval(`(() => {
    ${rig ? `__R.holdAt(${JSON.stringify(shot.cam)}, 0);` : ''}
    ${shot.time != null && !shot.keepTime ? `__R.setTime(${shot.time}, ${shot.timeRate || 0});` : ''}
    __cap.enable(${FPS});
    return 1;
  })()`);
  await b.eval(`__cap.step(${shot.preroll ?? (rig ? 45 : 2)})`, 600000);
  if (shot.onRoll) {
    // onRoll runs on the stepped clock: give its awaits frames to run on
    const pending = b.eval(`(async () => {
      const S = ${JSON.stringify(pageData(shot))};
      const fn = ${fnSrc(shot.onRoll)};
      window.__onRollDone = false;
      fn(window.__R, window.game, S).finally(() => { window.__onRollDone = true; });
      return 1;
    })()`);
    await pending;
  }
  if (rig)
    await b.eval(`(() => { __R.play(${JSON.stringify(shot.cam)}, ${total}, ${JSON.stringify(shot.look || {})}); return 1; })()`);
  let rolled = 0;
  const out = [];
  for (const c of clips) {
    // run up to the clip's start without saving frames
    let lost = 0;
    for (let guard = 0; guard < 4000; guard++) {
      const now = await clockNow(b, shot, rolled);
      if (now != null && now >= c.at) break;
      if (now == null && ++lost > 40) throw new Error(`clock lost before clip ${c.id} (scene over?)`);
      const n = now == null ? 3 : Math.max(1, Math.min(30, Math.round((c.at - now) * FPS)));
      await b.eval(`__cap.step(${n})`, 600000);
      rolled += n;
    }
    const dir = path.join(OUT, c.id);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const frames = Math.round(c.dur * FPS);
    const keep = STILLS ? new Set([0, Math.floor(frames / 2), frames - 1]) : null;
    for (let f = 0; f < frames; f++) {
      await b.eval(`__cap.step(1)`);
      rolled++;
      if (keep && !keep.has(f)) continue;
      const name = STILLS ? `still_${String(f).padStart(5, '0')}.jpg` : `f${String(f).padStart(5, '0')}.jpg`;
      await b.screenshot(path.join(dir, name), { quality: QUALITY });
      if (!STILLS && f % 30 === 0) process.stdout.write(`  ${c.id} frame ${f}/${frames}\r`);
    }
    out.push({ id: c.id, dir, frames });
  }
  await b.eval(`(() => { __cap.disable(); __R.stop(); return 1; })()`);
  if (shot.teardown) await runPage(b, 'teardown', shot.teardown, shot);
  const made = [];
  for (const c of out) {
    if (STILLS) {
      made.push({ id: c.id, stills: path.relative(ROOT, c.dir) });
      continue;
    }
    const mp4 = path.join(OUT, `${c.id}.mp4`);
    await waitBenchLock('ffmpeg encode');
    if (!encode(c.dir, mp4)) throw new Error('encode failed for ' + c.id);
    if (!o.keep) {
      // keep three frames for review, drop the rest (the mp4 is the record)
      const f3 = [0, Math.floor(c.frames / 2), c.frames - 1].map((f) => `f${String(f).padStart(5, '0')}.jpg`);
      for (const n of fs.readdirSync(c.dir)) if (!f3.includes(n)) fs.rmSync(path.join(c.dir, n));
    }
    made.push({ id: c.id, mp4: path.relative(ROOT, mp4), frames: c.frames });
  }
  return { setup: info, clips: made };
}

const report = [];
await waitBenchLock('the capture browser');
await withBrowser(
  { width: W, height: H, maxSeconds: +(o.max || 7200) },
  async (b) => {
    const shim = fs.readFileSync(path.join(ROOT, 'tools/v2/trailer/shim.js'), 'utf8');
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: shim });
    await boot(b);
    let needBoot = false;
    for (const shot of list) {
      const t0 = Date.now();
      try {
        if ((shot.reload && report.length) || needBoot) await boot(b);
        needBoot = false;
        const done = await filmShot(b, shot);
        const sec = Math.round((Date.now() - t0) / 1000);
        console.log(`  done in ${sec}s`);
        report.push({ id: shot.id, ok: true, sec, ...done });
      } catch (e) {
        console.error(`[${shot.id}] FAILED: ${String(e.message || e).slice(0, 500)}`);
        report.push({ id: shot.id, ok: false, error: String(e.message || e).slice(0, 300) });
        needBoot = true; // a failed shot may leave a mission, a camera or the clock in any state
        try {
          await b.eval('(() => { __cap.disable(); return 1; })()');
        } catch (e2) {
          /* */
        }
      }
    }
    if (b.errors.length) console.log('CONSOLE ERRORS', [...new Set(b.errors)].slice(0, 12));
  },
);
fs.mkdirSync(OUT, { recursive: true });
const repFile = path.join(OUT, `report_${Date.now()}.json`);
fs.writeFileSync(repFile, JSON.stringify(report, null, 2));
console.log('\nreport', path.relative(ROOT, repFile));

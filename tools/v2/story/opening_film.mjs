// Films the opening cinematic (intro2.opening, the street part) headless at ~10 frames per scene second and builds a
// contact sheet: docs/v2/shots/opening_nov22/sheet.jpg (the frames go to --out, default $TMPDIR/opening_film).
//   node tools/v2/story/opening_film.mjs [--port 5246] [--slow 4] [--fps 10] [--out <dir>] [--until 40]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) continue;
  const k = a[i].slice(2);
  o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const PORT = o.port || 5246;
const SLOW = Number(o.slow || 4);
const FPS = Number(o.fps || 10);
const UNTIL = Number(o.until || 39.4);
const SHOTS = 'docs/v2/shots/opening_nov22';
const OUT = o.out || path.join(os.tmpdir(), 'opening_film');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });
for (const f of fs.readdirSync(OUT))
  if (f.endsWith('.jpg')) fs.unlinkSync(path.join(OUT, f));

const log = (...x) => console.log('[film]', ...x);
const frames = [];
let errors = [];

await withBrowser({ width: 1280, height: 720, maxSeconds: 295 }, async (b) => {
  const t0 = Date.now();
  await b.goto(`http://127.0.0.1:${PORT}/?mute`);
  await startGame(b);
  await b.sleep(1500);
  await b.eval('game.story.quitMission(); true');
  await b.eval(`game.cutsceneSlow = ${SLOW}; true`);
  await b.eval(`game.story.startMission('intro2.opening'); true`);
  // wait for the street scene to be on its timeline
  for (let k = 0; k < 400; k++) {
    const ok = await b.eval(
      `!!(game.story.cutscenes.active && game.story.cutscenes.active.id === 'opening.meet' && game.story.cutscenes.active.t > 0)`,
    );
    if (ok) break;
    await b.sleep(250);
  }
  log('scene running', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  const probe = () =>
    b.eval(`JSON.stringify({
      cruiser: (() => { const v = game.story.active?.ctx?.h?.cruiser; if (!v) return null; const p = v.body.translation(); return { x: +p.x.toFixed(1), z: +p.z.toFixed(1), speed: +(v.speed||0).toFixed(1) }; })(),
      perf: !!game.story.active?.ctx?.h?.perf,
      mariBones: !!game.playerCharacter?.getBone?.('Head'),
    })`);
  log('probe', await probe());
  let next = 0;
  for (;;) {
    const t = await b.eval(
      'game.story.cutscenes.active ? game.story.cutscenes.active.t : -1',
    );
    if (t < 0 || t > UNTIL || Date.now() - t0 > 280000) break;
    if (t + 0.02 < next) {
      await b.sleep(20);
      continue;
    }
    const f = path.join(OUT, `f${String(frames.length).padStart(4, '0')}.jpg`);
    await b.screenshot(f, { format: 'jpeg', quality: 80 });
    frames.push({ f, t });
    if (frames.length === 60) log('probe', await probe());
    next = t + 1 / FPS;
  }
  errors = b.errors.slice();
});

log('frames', frames.length, 'errors', errors.length);
for (const e of errors.slice(0, 12)) log('ERR', String(e).slice(0, 300));
fs.writeFileSync(
  path.join(OUT, 'frames.json'),
  JSON.stringify({ frames, errors }, null, 1),
);

// contact sheet: one frame every half second of scene time, 8 across
const pick = [];
let want = 0;
for (const fr of frames)
  if (fr.t >= want) {
    pick.push(fr);
    want = fr.t + 0.5;
  }
const py = `
import json, sys
from PIL import Image, ImageDraw
pick = json.loads(sys.argv[1]); out = sys.argv[2]
W, H, C = 320, 180, 8
R = (len(pick) + C - 1) // C
sheet = Image.new('RGB', (W * C, H * R), (0, 0, 0))
d = ImageDraw.Draw(sheet)
for i, fr in enumerate(pick):
    im = Image.open(fr['f']).convert('RGB').resize((W, H))
    x, y = (i % C) * W, (i // C) * H
    sheet.paste(im, (x, y))
    d.text((x + 6, y + 4), '%.1fs' % fr['t'], fill=(255, 255, 0))
sheet.save(out, quality=82)
`;
execFileSync('python3', [
  '-c',
  py,
  JSON.stringify(pick),
  path.join(SHOTS, 'sheet.jpg'),
]);
log('sheet', path.join(SHOTS, 'sheet.jpg'), pick.length, 'cells');

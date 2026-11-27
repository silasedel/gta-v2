#!/usr/bin/env node
// Trailer rough cut: edits the captured shots to the music with every cut on a beat.
//
//   node tools/v2/trailer/cut.mjs [--edit docs/v2/trailer/edit_list.json] [--out docs/v2/trailer/rough_cut.mp4]
//
// The edit list (JSON, hand-editable) names the music, the music segments (source in / out, spliced with a short
// crossfade) and the slots in order. A slot is N beats long and holds either a shot (`shot`: id from shots.mjs, `in`:
// seconds into that shot's clip) or a gap (`gap`: 'title' | 'ai') for a title card or an AI-made shot, drawn as a dark
// placeholder card with its label. Beat times come from tools/v2/music/beats.py on the first segment; the script writes
// the resolved times (start, end, frames) back into the edit list so the plan and the editor agree.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync, spawnSync } from 'node:child_process';
import { waitBenchLock } from './benchlock.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  o[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const EDIT = path.resolve(ROOT, o.edit || 'docs/v2/trailer/edit_list.json');
const OUT = path.resolve(ROOT, o.out || 'docs/v2/trailer/rough_cut.mp4');
const SHOTS_DIR = path.join(ROOT, 'docs/v2/trailer/frames');
const WORK = path.join(SHOTS_DIR, '_cut');
const FPS = 30;

try {
  execSync('which ffmpeg', { stdio: 'ignore' });
} catch (e) {
  console.error('ffmpeg is not installed (`which ffmpeg` found nothing). Install it, then run this again.');
  process.exit(3);
}

function run(cmd, argv) {
  const r = spawnSync(cmd, argv, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64e6 });
  if (r.status !== 0) {
    console.error(cmd, argv.join(' '));
    console.error(String(r.stderr).slice(-2000));
    throw new Error(cmd + ' failed');
  }
  return String(r.stdout);
}

// beat times of a music region (beats.py prints "bpm ..." then the beat list)
function beatsOf(file, t0, t1) {
  const txt = run('python3', ['-I', path.join(ROOT, 'tools/v2/music/beats.py'), file, String(t0), String(t1)]);
  const lines = txt.trim().split('\n');
  const period = Number(lines[0].match(/beat ([\d.]+)/)[1]);
  const beats = lines[1].split(/\s+/).map((s) => Number(s.replace('*', '')));
  return { period, beats };
}

// a dark placeholder card for a gap (PIL; the user replaces it with a title card or an AI shot)
function placeholder(file, title, sub) {
  const py = `
import sys
from PIL import Image, ImageDraw, ImageFont
W, H = 1920, 1080
im = Image.new('RGB', (W, H), (8, 9, 11))
d = ImageDraw.Draw(im)
def font(sz):
    for f in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        try:
            return ImageFont.truetype(f, sz)
        except Exception:
            pass
    return ImageFont.load_default()
t, s = sys.argv[2], sys.argv[3]
f1, f2 = font(54), font(28)
w = d.textlength(t, font=f1)
d.text(((W - w) / 2, H / 2 - 50), t, fill=(200, 200, 205), font=f1)
w2 = d.textlength(s, font=f2)
d.text(((W - w2) / 2, H / 2 + 30), s, fill=(120, 122, 130), font=f2)
d.rectangle([60, 60, W - 60, H - 60], outline=(40, 42, 48), width=2)
im.save(sys.argv[1])
`;
  run('python3', ['-I', '-c', py, file, title, sub]);
}

const edit = JSON.parse(fs.readFileSync(EDIT, 'utf8'));
const music = path.resolve(ROOT, edit.music.file);
const segs = edit.music.segments;
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });

// ---- the beat grid on the timeline: segment 1's beats from its in point; later segments run on after it
const seg0 = segs[0];
const g = beatsOf(music, seg0.in - 0.5, seg0.out + 0.5);
let grid = g.beats.filter((b) => b >= seg0.in - 0.05 && b <= seg0.out + 0.05).map((b) => b - seg0.in);
if (grid[0] > 0.05) grid.unshift(0); // the in point is meant to sit on a beat
// beats.py can lock onto double time (eighth notes): keep the edit on the quarter-note pulse the edit list names
const want = edit.music.beat || 0;
if (want && g.period < want * 0.7) {
  grid = grid.filter((_, i) => i % 2 === 0);
  g.period *= 2;
}
const segLen = segs.map((s) => s.out - s.in);
const xf = edit.music.crossfade ?? 0.12;
const total = segLen.reduce((a, b) => a + b, 0) - xf * (segs.length - 1);
// past segment 1 the grid continues with the measured period (title cards there end on the music's own ending)
while (grid[grid.length - 1] < total) grid.push(grid[grid.length - 1] + g.period);
console.log(`beat ${g.period.toFixed(3)} s, music ${total.toFixed(2)} s`);

// ---- resolve slots to times (frame-exact)
let beat = 0;
const pieces = [];
for (const [i, s] of edit.slots.entries()) {
  const start = grid[beat];
  let end = s.toEnd ? total : grid[beat + s.beats];
  if (end == null || end > total) end = total;
  beat += s.beats || 0;
  const f0 = Math.round(start * FPS);
  const f1 = Math.round(end * FPS);
  s.start = +start.toFixed(3);
  s.end = +end.toFixed(3);
  s.frames = f1 - f0;
  pieces.push({ i, s, frames: f1 - f0 });
}

await waitBenchLock('the rough-cut encode');

// ---- music: segments spliced with a short crossfade, a fade-out at the very end
const musicWav = path.join(WORK, 'music.wav');
{
  const inArgs = [];
  const parts = [];
  segs.forEach((s, k) => {
    inArgs.push('-ss', String(s.in), '-to', String(s.out), '-i', music);
    parts.push(`[${k}:a]`);
  });
  let fc = '';
  let last = parts[0];
  for (let k = 1; k < parts.length; k++) {
    const lab = `[m${k}]`;
    fc += `${last}${parts[k]}acrossfade=d=${xf}:c1=tri:c2=tri${lab};`;
    last = lab;
  }
  const fadeOut = edit.music.fadeOut ?? 1.5;
  fc += `${last}afade=t=out:st=${(total - fadeOut).toFixed(3)}:d=${fadeOut},afade=t=in:d=0.04[out]`;
  run('ffmpeg', ['-y', '-v', 'error', ...inArgs, '-filter_complex', fc, '-map', '[out]', '-ar', '48000', musicWav]);
}

// ---- video pieces, each re-encoded to the same format so the concat is exact
const listFile = path.join(WORK, 'list.txt');
const listLines = [];
for (const p of pieces) {
  const s = p.s;
  const file = path.join(WORK, `p${String(p.i).padStart(2, '0')}.mp4`);
  const enc = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS)];
  if (s.gap) {
    const png = path.join(WORK, `gap${p.i}.png`);
    placeholder(png, s.label || s.gap.toUpperCase(), s.gap === 'ai' ? 'AI SHOT (Fish Creative)' : 'TITLE CARD');
    run('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-framerate', String(FPS), '-i', png,
      '-frames:v', String(p.frames), ...enc, file]);
  } else {
    const src = path.join(SHOTS_DIR, `${s.shot}.mp4`);
    if (!fs.existsSync(src)) throw new Error('missing shot clip ' + src);
    // the shot's own frames from `in`, never stretched; a clip shorter than its slot holds its last frame
    // optional punch-in: zoom (1 = none) around the point cx, cy (0..1 of the frame)
    const z = s.zoom || 1;
    const crop =
      z > 1
        ? `crop=iw/${z}:ih/${z}:(iw-iw/${z})*${s.cx ?? 0.5}:(ih-ih/${z})*${s.cy ?? 0.5},`
        : '';
    // optional speed (below 1 = slower), for a clip a few frames short of its slot
    const sp = s.speed && s.speed !== 1 ? `setpts=PTS/${s.speed},` : '';
    const vf = `${sp}fps=${FPS},${crop}scale=1920:1080:flags=lanczos,tpad=stop_mode=clone:stop_duration=2`;
    run('ffmpeg', ['-y', '-v', 'error', '-ss', String(s.in || 0), '-i', src, '-vf', vf,
      '-frames:v', String(p.frames), '-an', ...enc, file]);
  }
  listLines.push(`file '${file.replace(/'/g, "'\\''")}'`);
}
fs.writeFileSync(listFile, listLines.join('\n') + '\n');
const video = path.join(WORK, 'video.mp4');
run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', video]);

// ---- final: picture fade in / out, music, a size that stays well under 50 MB
fs.mkdirSync(path.dirname(OUT), { recursive: true });
run('ffmpeg', [
  '-y', '-v', 'error', '-i', video, '-i', musicWav,
  '-vf', `fade=t=in:d=0.35,fade=t=out:st=${(total - 1.0).toFixed(3)}:d=1.0`,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-maxrate', '9M', '-bufsize', '18M',
  '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', OUT,
]);

edit.resolved = { beat: +g.period.toFixed(4), duration: +total.toFixed(3), fps: FPS, made: new Date().toISOString() };
fs.writeFileSync(EDIT, JSON.stringify(edit, null, 2) + '\n');
const mb = fs.statSync(OUT).size / 1e6;
console.log(`rough cut ${path.relative(ROOT, OUT)}  ${total.toFixed(1)} s  ${mb.toFixed(1)} MB`);

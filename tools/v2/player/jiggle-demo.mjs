#!/usr/bin/env node
// Secondary-motion demo video (Nov 20): two adult women from the people set on the demo stage
// (src/npc/people/jiggle_demo.html), stepped at a fixed 1/30 s (1/60 s for the slow-motion part), frames grabbed from
// the canvas after each step, assembled with ffmpeg (H.264, 1280x720, 30 fps):
//   real time, side view: walk, run, stop, jump + landing, hit;  three-quarter view: the same;
//   0.5x slow motion: jump + landing;  side by side: ?jiggle=0 (left) vs on (right), walk + jump.
//   node tools/v2/player/jiggle-demo.mjs [--ids p30,p96] [--out docs/v2/shots/characters_nov20/jiggle_demo.mp4]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { withBrowser } from '../browser.mjs';

const args = process.argv.slice(2);
const opt = (k, d) =>
  args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : d;
const IDS = opt('ids', 'p30,p96,p101');
const OUT = path.resolve(
  opt('out', 'docs/v2/shots/characters_nov20/jiggle_demo.mp4'),
);
const TMP = path.resolve(opt('tmp', 'tools/v2/npcs/out/jiggle_demo'));
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

// a scripted sequence: [seconds, action at its start]
const MOVES = [
  [2.4, 'walk'],
  [2.0, 'run'],
  [0.9, 'idle'],
  [1.4, 'jump'],
  [1.3, 'hit'],
];

async function capture(b, dir, { view, dt, moves, label }) {
  fs.mkdirSync(dir, { recursive: true });
  await b.eval(`window.view = '${view}'; true`);
  let n = 0;
  for (const [secs, act] of moves) {
    await b.eval(`window.act('${act}')`);
    const steps = Math.round(secs / dt);
    for (let i = 0; i < steps; i++) {
      await b.eval(`window.step(${dt})`);
      const url = await b.eval(`window.frame(1280, ${JSON.stringify(label)})`);
      fs.writeFileSync(
        path.join(dir, String(n++).padStart(5, '0') + '.jpg'),
        Buffer.from(url.split(',')[1], 'base64'),
      );
    }
  }
  console.log(label, n, 'frames', await b.eval('JSON.stringify(window.jig())'));
}

async function stage(b, q) {
  await b.goto(
    'http://127.0.0.1:5200/src/npc/people/jiggle_demo.html?mute=1&ids=' +
      IDS +
      q,
  );
  await b.waitFor('window.ready === true', 240);
  // let the jiggle shader link (compiled off the frame) before recording
  for (let i = 0; i < 40; i++) await b.eval('window.step(1 / 30)');
}

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await stage(b, '');
  console.log('factors', await b.eval('JSON.stringify(window.factors())'));
  const DROP = [
    [0.3, 'idle'],
    [1.2, 'drop'],
    [1.3, 'run'],
    [0.5, 'idle'],
  ];
  await capture(b, path.join(TMP, 'a_front'), {
    view: 'front',
    dt: 1 / 30,
    moves: DROP,
    label: 'Front: off a 0.5 m ledge, landing, short run',
  });
  await capture(b, path.join(TMP, 'b_back'), {
    view: 'back',
    dt: 1 / 30,
    moves: DROP,
    label: 'Back: off a 0.5 m ledge, landing, short run',
  });
  await capture(b, path.join(TMP, 'c_slow'), {
    view: 'front',
    dt: 1 / 60,
    moves: [
      [0.1, 'idle'],
      [1.1, 'drop'],
    ],
    label: 'Landing, 0.5x slow motion',
  });
  if (b.errors.length)
    console.log('ERRORS', [...new Set(b.errors)].slice(0, 10).join('\n'));
});

// ---------------------------------------------------------------- assemble
const ff = (a) =>
  execFileSync('/opt/homebrew/bin/ffmpeg', ['-y', '-loglevel', 'error', ...a]);
const seg = (name, dir, text) => {
  ff([
    '-framerate',
    '30',
    '-i',
    path.join(dir, '%05d.jpg'),
    '-vf',
    'scale=1280:720',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '30',
    path.join(TMP, name + '.mp4'),
  ]);
};
seg('1', path.join(TMP, 'a_front'));
seg('2', path.join(TMP, 'b_back'));
seg('3', path.join(TMP, 'c_slow'));
fs.writeFileSync(
  path.join(TMP, 'list.txt'),
  ['1', '2', '3'].map((n) => `file '${n}.mp4'`).join('\n'),
);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
ff([
  '-f',
  'concat',
  '-safe',
  '0',
  '-i',
  path.join(TMP, 'list.txt'),
  '-c',
  'copy',
  OUT,
]);
console.log('wrote', OUT);

#!/usr/bin/env node
// The opening meeting's music against its cuts (Nov 25, user: Brown Plains over the whole meeting, its strong beat on
// the two-shot across the car roof). Plays intro2.opening from the start and records, at every cut of opening.meet,
// the scene clock, the cue playing and its track time (game.score.state()), plus every cue start. Brown Plains' strong
// beat is 22.36 s into the track; at the two-shot cut (shot 4) the track should read 22.36 s.
//   node tools/v2/story/opening_beat_check.mjs --port 5219 [--q '&linegap=0']
//   --mission intro2.switchNico --cs intro2.switchNico.dock --grid 0.333,0.6667: any scene; every cut's track time
//   against a beat grid (first beat, beat length in s): offBeat = distance to the nearest beat
// Report: docs/v2/reports/opening-beat.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const PORT = o.port || 5219;
const MISSION = String(o.mission || 'intro2.opening');
const CS = String(o.cs || 'opening.meet');
const GRID = o.grid ? String(o.grid).split(',').map(Number) : null;
const OUT = path.resolve(String(o.out || 'docs/v2/reports/opening-beat.json'));

const HOOK = `(async () => {
  const Q = (window.__ob = { cuts: [], cues: [] });
  game.on('score:cue', (d) => {
    const cs = game.story.cutscenes.active;
    Q.cues.push({ cue: d.id, cs: cs ? cs.id : null, cst: cs ? +cs.t.toFixed(2) : null });
  });
  let last = -1;
  const f = () => {
    const cs = game.story.cutscenes.active;
    if (cs && cs.id === ${JSON.stringify(CS)}) {
      const shot = cs.shot || 0;
      if (shot !== last) {
        last = shot;
        const s = game.score.state();
        Q.cuts.push({ shot, cst: +cs.t.toFixed(2), cue: s.cue, trackT: s.t });
      }
    }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
  game.story.quitMission();
  game.story.state.reset();
  for (const id of game.story.intro) {
    if (id === ${JSON.stringify(MISSION)}) break;
    await game.story.skipMission(id, { save: false, teleport: false });
  }
  for (let k = 0; k < 120 && !(game.story.active && game.story.active.def.id === ${JSON.stringify(MISSION)}); k++) {
    if (game.story.active) game.story.quitMission();
    game.story.startMission(${JSON.stringify(MISSION)}, { from: 'play' });
    await new Promise((r) => setTimeout(r, 500));
  }
  return 1;
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute&intro=1` + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(HOOK);
  // until the scene has played past the crane (or the mission moved on)
  for (let i = 0; i < 400; i++) {
    await b.sleep(1000);
    const done = await b.eval(
      `(() => { const cs = game.story.cutscenes.active; return !!(window.__ob.cuts.length && (!cs || cs.id !== ${JSON.stringify(CS)} || cs.t > 44)); })()`,
    );
    if (done) break;
  }
  const r = JSON.parse(await b.eval(`JSON.stringify(window.__ob)`));
  r.q = o.q || '';
  if (GRID) {
    for (const c of r.cuts) {
      if (c.trackT == null) continue;
      const k = Math.round((c.trackT - GRID[0]) / GRID[1]);
      c.offBeat = +(c.trackT - (GRID[0] + k * GRID[1])).toFixed(2);
    }
  }
  const two = r.cuts.find((c) => c.shot === 4);
  r.twoShot = two || null;
  r.beatOffset =
    two && two.trackT != null ? +(two.trackT - 22.36).toFixed(2) : null;
  fs.writeFileSync(OUT, JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1));
});

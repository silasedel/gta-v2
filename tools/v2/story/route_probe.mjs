#!/usr/bin/env node
// QA Nov 22: mission cars on real roads. Starts story2.tailLights, gets to the chase and reports the courier's road
// path (points, length) and where the car goes for ~25 s, with two top-down stills of the car and its path.
//   perl -e 'alarm shift; exec @ARGV' 400 node tools/v2/story/route_probe.mjs
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const OUT = 'docs/v2/shots/missions_nov22/route';
fs.mkdirSync(OUT, { recursive: true });
await withBrowser({ width: 1280, height: 720, maxSeconds: 380 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1&intro=0');
  await b.waitFor(GAME_READY, 300);
  await startGame(b);
  await b.eval(`(async () => {
    game.story.quitMission(); game.story.state.reset();
    await game.story.skipIntro({ save: false });
    for (const id of ['story2.hardware', 'story2.pastDue', 'story2.deepWater'])
      await game.story.skipMission(id, { save: false, teleport: false });
    game.story.startMission('story2.tailLights', { from: 'test' }); return 1; })()`);
  let rep = null;
  for (let i = 0; i < 120 && !rep; i++) {
    await b.sleep(1500);
    rep = JSON.parse(
      await b.eval(`(() => {
      const S = game.story; const cs = S.cutscenes.active;
      if (cs) { cs.skipped = true; return 'null'; }
      const r = S.active; if (!r) return 'null';
      const st = r.def.steps[r.index] || {};
      if (st.id === 'car') { game.enterVehicle(r.ctx.h.car); return 'null'; }
      if (st.id !== 'chase' || !r.ctx.data.drive) return 'null';
      const p = r.ctx.data.drive.path; let len = 0;
      for (let k = 1; k < p.length; k++) len += Math.hypot(p[k].x - p[k-1].x, p[k].z - p[k-1].z);
      return JSON.stringify({ points: p.length, len: Math.round(len), path: p.map((q) => [Math.round(q.x), Math.round(q.z)]) });
    })()`),
    );
  }
  console.log('path', rep && { points: rep.points, len: rep.len });
  const track = [];
  for (let k = 0; k < 3; k++) {
    await b.sleep(8000);
    const t = JSON.parse(
      await b.eval(`(() => { const v = game.story.active?.ctx.h.courier; if (!v) return 'null';
      const t = v.body.translation();
      game.cameraOverride = (dt, cam) => { const q = v.body.translation(); cam.position.set(q.x, q.y + 45, q.z + 25);
        cam.lookAt(q.x, q.y, q.z); return true; };
      return JSON.stringify({ x: Math.round(t.x), z: Math.round(t.z), road: game.city?.onRoad?.(t.x, t.z) ?? null }); })()`),
    );
    track.push(t);
    await b.sleep(1200);
    await b.screenshot(`${OUT}/courier_${k}.jpg`, { format: 'jpeg' });
  }
  console.log('track', JSON.stringify(track));
  fs.writeFileSync(
    `${OUT}/route.json`,
    JSON.stringify({ rep, track, errors: b.errors.slice(0, 10) }, null, 1),
  );
  console.log('errors', b.errors.slice(0, 5));
});

#!/usr/bin/env node
// Nico's half QA (Nov 25), the smuggling run played with the real boat controls (W throttle, A / D steering toward the
// next bale or the plane, closed loop from node), no teleports:
// - the plane: its heading spread over the run (a straight line has none), speed, lead on the boat, bales dropped;
// - the boat: pitch / roll extremes, height against the sea, hard stops on open water (an invisible collider: the speed
//   falls by half within half a second while the water 5 m ahead of the bow is drawn as water);
// - beatable: all six bales collected, time taken;
// - the shore: after the run the boat is aimed at the nearest drawn shore 70 m away at full throttle; where it stops,
//   how far that is from the first land along its line (isWater / ground height sampled every 0.5 m);
// - stills every 20 s and one beside the helm (Nico's head against the T-top).
//   node tools/v2/story/qa_nico_nov25.mjs --port 5219 [--max 420]
// Report: docs/v2/reports/qa-nico-nov25.json; stills in docs/v2/shots/showcase_nov25/qa/.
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
const MAX = +(o.max || 420);
const SHOTS = path.resolve('docs/v2/shots/showcase_nov25/qa');
const REPORT = path.resolve(
  String(o.out || 'docs/v2/reports/qa-nico-nov25.json'),
);
fs.mkdirSync(SHOTS, { recursive: true });

const START = (id) => `(async () => {
  game.story.quitMission();
  game.story.state.reset();
  for (const id of game.story.intro) {
    if (id === ${JSON.stringify(id)}) break;
    await game.story.skipMission(id, { save: false, teleport: false });
  }
  for (let k = 0; k < 120 && !(game.story.active && game.story.active.def.id === ${JSON.stringify(id)}); k++) {
    const cs = game.story.cutscenes.active;
    if (cs) cs.skipped = true;
    if (game.story.active && game.story.active.def.id !== ${JSON.stringify(id)}) game.story.quitMission();
    game.story.startMission(${JSON.stringify(id)}, { from: 'play' });
    await new Promise((r) => setTimeout(r, 500));
  }
  window.__qn = { music: [] };
  game.on('score:cue', (d) => {
    const cs = game.story.cutscenes.active;
    window.__qn.music.push({ cue: d.id, cs: cs ? cs.id : null, cst: cs ? +(cs.t || 0).toFixed(2) : null });
  });
  return 1;
})()`;

// one sample of the run, and the steering wanted toward the target (-1 left .. 1 right)
const SAMPLE = `JSON.stringify((() => {
  const S = game.story;
  const cs = S.cutscenes.active;
  const r = S.active;
  const out = { cs: cs ? cs.id : null, m: r ? r.def.id : null, step: r ? (r.def.steps[r.index] || {}).id : null };
  if (!r || cs) return out;
  const d = r.ctx.data;
  const b = r.ctx.h.boat;
  const P = game.player;
  out.inBoat = !!(P.state.inVehicle && P.state.vehicle === b);
  out.got = d.got || 0;
  const pl = d.plane;
  if (pl) {
    const p = pl.position;
    out.plane = { x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(1), h: +(pl.st.h || 0).toFixed(3), left: pl.dropsLeft };
  }
  if (b) {
    const m = b.mesh;
    const e = new m.rotation.constructor().setFromQuaternion(m.quaternion, 'YXZ');
    out.boat = {
      x: +m.position.x.toFixed(1), z: +m.position.z.toFixed(1), y: +m.position.y.toFixed(2),
      h: +e.y.toFixed(3), pitch: +(e.x * 57.3).toFixed(1), roll: +(e.z * 57.3).toFixed(1), v: +(b.speed || 0).toFixed(1),
      sub: +(b.submerged || 0).toFixed(2),
    };
    // the bow 5 m ahead: drawn water?
    const fx = Math.sin(e.y);
    const fz = Math.cos(e.y);
    out.bowWater = game.city.isWater(m.position.x + fx * 5, m.position.z + fz * 5);
    // the target: the nearest bale not yet taken, else 40 m behind the plane on its line
    let best = null;
    let bd = 1e9;
    for (const bale of d.bales || []) {
      if (!bale || bale.got) continue;
      const dd = Math.hypot(bale.x - m.position.x, bale.z - m.position.z);
      if (dd < bd) { bd = dd; best = bale; }
    }
    let tx;
    let tz;
    if (best) { tx = best.x; tz = best.z; out.baleD = Math.round(bd); }
    else if (pl) { tx = pl.position.x; tz = pl.position.z; }
    if (tx != null) {
      const want = Math.atan2(tx - m.position.x, tz - m.position.z);
      let dh = want - e.y;
      while (dh > Math.PI) dh -= 2 * Math.PI;
      while (dh < -Math.PI) dh += 2 * Math.PI;
      out.dh = +dh.toFixed(2);
      out.tD = Math.round(Math.hypot(tx - m.position.x, tz - m.position.z));
    }
    out.sea = game.city.seaLevel;
  }
  return out;
})())`;

// aim the boat at the nearest drawn shore and report the land along that line
const SHORE_SETUP = `JSON.stringify((() => {
  const r = game.story.active;
  const b = (r && r.ctx.h.boat) || game.player.state.vehicle;
  const m = b.mesh;
  const c = game.city;
  let best = null;
  for (let a = 0; a < 64; a++) {
    const h = (a / 64) * Math.PI * 2;
    for (let s = 20; s < 500; s += 2) {
      const x = m.position.x + Math.sin(h) * s;
      const z = m.position.z + Math.cos(h) * s;
      if (!c.isWater(x, z)) {
        if (!best || s < best.s) best = { h, s, x, z };
        break;
      }
    }
  }
  if (!best) return JSON.stringify({ none: true });
  // start 70 m short of the shore, facing it
  const sx = best.x - Math.sin(best.h) * 70;
  const sz = best.z - Math.cos(best.h) * 70;
  const body = b.body;
  body.setTranslation({ x: sx, y: c.seaLevel + 0.3, z: sz }, true);
  const q = new m.quaternion.constructor().setFromAxisAngle(new m.position.constructor(0, 1, 0), best.h);
  body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  window.__shore = { h: best.h, sx, sz, landAt: 70 };
  return { h: +best.h.toFixed(2), shore: { x: Math.round(best.x), z: Math.round(best.z) }, start: { x: Math.round(sx), z: Math.round(sz) } };
})())`;
const SHORE_END = `JSON.stringify((() => {
  const b = game.player.state.vehicle;
  const m = b.mesh;
  const s = window.__shore;
  const along = (m.position.x - s.sx) * Math.sin(s.h) + (m.position.z - s.sz) * Math.cos(s.h);
  // the first land along the line from the start, and the ground height there
  let land = null;
  for (let t = 0; t < 140; t += 0.5) {
    const x = s.sx + Math.sin(s.h) * t;
    const z = s.sz + Math.cos(s.h) * t;
    if (!game.city.isWater(x, z)) { land = { t, gy: +game.city.groundHeightAt(x, z).toFixed(2) }; break; }
  }
  return { stoppedAt: +along.toFixed(1), firstLand: land, bowGap: land ? +(land.t - along - 3.5).toFixed(1) : null, v: +(b.speed || 0).toFixed(1) };
})())`;

// map land drawn where the world has water (the user: "on the map it's an island but it's not there"): every land /
// beach / park polygon over Florida Bay and the Keys that the map draws (the map's own islet filter applied), sampled at
// up to 40 points inside it; a polygon whose inside is more than 80 % water in the world is a phantom island
const MAP_PROBE = `JSON.stringify((() => {
  const L = game.city.mapLayers || {};
  const isIsletAt = game.miamiData && game.miamiData.isIsletAt;
  const ringsOf = (p) => {
    if (!p) return [];
    if (p.outer) return [p.outer, ...(p.holes || [])];
    if (p.rings) return p.rings;
    if (p.pts) return [p.pts];
    return Array.isArray(p[0] && p[0][0]) ? p : [p];
  };
  const inRing = (r, x, z) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i];
      const b = r[j];
      if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = { drawn: 0, phantom: [] };
  for (const layer of ['land', 'beach', 'park']) {
    for (const p of L[layer] || []) {
      const rings = ringsOf(p).filter((r) => Array.isArray(r) && r.length > 2);
      if (!rings.length) continue;
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (const q of rings[0]) { a = Math.min(a, q[0]); c = Math.max(c, q[0]); b = Math.min(b, q[1]); d = Math.max(d, q[1]); }
      if (c < -5200 || a > 400 || d < 3600 || b > 7700) continue;
      if (isIsletAt && c - a < 270 && d - b < 270 && isIsletAt((a + c) / 2, (b + d) / 2)) continue;
      out.drawn++;
      let n = 0;
      let wet = 0;
      for (let k = 0; k < 400 && n < 40; k++) {
        const x = a + rnd() * (c - a);
        const z = b + rnd() * (d - b);
        if (!inRing(rings[0], x, z)) continue;
        if (rings.slice(1).some((h) => inRing(h, x, z))) continue;
        n++;
        if (game.city.isWater(x, z)) wet++;
      }
      if (n >= 4 && wet / n > 0.8) out.phantom.push({ layer, at: [Math.round((a + c) / 2), Math.round((b + d) / 2)], size: [Math.round(c - a), Math.round(d - b)], wet: +(wet / n).toFixed(2) });
    }
  }
  return out;
})())`;

const report = {
  when: new Date().toISOString(),
  samples: [],
  stops: [],
  shots: [],
};
await withBrowser(
  { width: 1600, height: 900, maxSeconds: MAX + 900 },
  async (b) => {
    const T0 = Date.now();
    const lg = (m) =>
      console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
    const shot = async (name) => {
      const f = path.join(SHOTS, `nico_${name}.jpg`);
      await b.screenshot(f).catch((e) => lg('shot ' + e));
      report.shots.push(path.relative(process.cwd(), f));
    };
    await b.goto(`http://127.0.0.1:${PORT}/?mute&intro=1` + (o.q || ''));
    await b.waitFor(GAME_READY, 600);
    await startGame(b);
    await b.eval(START('intro2.smuggling'));
    lg('smuggling started');
    let keys = { w: false, a: false, d: false };
    const setKey = async (k, code, on) => {
      if (keys[k] === on) return;
      keys[k] = on;
      await b.key(code, on, k);
    };
    let runT0 = null;
    let lastShot = 0;
    let prev = null;
    let helmShot = false;
    for (;;) {
      if ((Date.now() - T0) / 1000 > MAX + 200) {
        lg('time limit');
        break;
      }
      await b.sleep(250);
      let s;
      try {
        s = JSON.parse(await b.eval(SAMPLE));
      } catch (e) {
        lg('sample ' + e);
        continue;
      }
      if (s.cs) {
        if (!report.chaseShot) {
          report.chaseShot = true;
          await b.sleep(2500);
          await shot('smuggling_chase_cs');
        }
        continue;
      }
      if (s.m !== 'intro2.smuggling') {
        if (runT0 && s.m !== 'intro2.smuggling') {
          lg('left the smuggling run: ' + JSON.stringify(s));
          break;
        }
        continue;
      }
      if (s.step !== 'follow') {
        if (s.step === 'away' && runT0) {
          report.done = {
            seconds: Math.round((Date.now() - runT0) / 1000),
            got: s.got,
          };
          lg('all collected ' + JSON.stringify(report.done));
          break;
        }
        continue;
      }
      if (!s.inBoat || !s.boat) continue;
      if (!runT0) {
        runT0 = Date.now();
        lg('follow step, driving');
      }
      const t = (Date.now() - runT0) / 1000;
      report.samples.push({ t: +t.toFixed(2), ...s });
      // throttle always, steer toward the target with a dead band; ease off near a bale (tight turn)
      await setKey(
        'w',
        'KeyW',
        !(s.baleD != null && s.baleD < 25 && Math.abs(s.dh) > 0.9),
      );
      // heading grows turning left (+X is on the left when facing +Z)
      await setKey('a', 'KeyA', s.dh > 0.08);
      await setKey('d', 'KeyD', s.dh < -0.08);
      // hard stops on open water
      if (
        prev &&
        prev.boat &&
        prev.boat.v > 6 &&
        s.boat.v < prev.boat.v * 0.5 &&
        s.bowWater
      ) {
        report.stops.push({
          t,
          from: prev.boat.v,
          to: s.boat.v,
          at: [s.boat.x, s.boat.z],
        });
        lg('HARD STOP on open water ' + JSON.stringify(report.stops.at(-1)));
      }
      prev = s;
      if (t - lastShot > 20) {
        lastShot = t;
        await shot(`run_${Math.round(t)}s`);
      }
      if (!helmShot && t > 30 && s.boat.v > 8) {
        helmShot = true;
        // a still from beside the helm: the camera 4 m off the beam at T-top height, looking at Nico's head
        await b.eval(`(() => {
        const v = game.player.state.vehicle;
        const m = v.mesh;
        const h = m.rotation.y;
        const cam = game.camera;
        const side = new cam.position.constructor(Math.cos(h), 0, -Math.sin(h));
        game.__qaCam = () => {
          const p = game.player.position;
          cam.position.set(p.x + side.x * 4, p.y + 1.9, p.z + side.z * 4);
          cam.lookAt(p.x, p.y + 1.6, p.z);
        };
        game.updaters.push(game.__qaCam);
        return 1;
      })()`);
        await b.sleep(400);
        await shot('helm_side_head_vs_ttop');
        await b.eval(
          `(() => { const i = game.updaters.indexOf(game.__qaCam); if (i >= 0) game.updaters.splice(i, 1); return 1; })()`,
        );
      }
      if (t > MAX) {
        lg('run time limit');
        break;
      }
    }
    await setKey('a', 'KeyA', false);
    await setKey('d', 'KeyD', false);
    // the shore probe: three runs at the nearest drawn shore
    report.shore = [];
    for (let k = 0; k < 3; k++) {
      try {
        await setKey('w', 'KeyW', false);
        const st = JSON.parse(await b.eval(SHORE_SETUP));
        if (st.none) break;
        await b.sleep(800);
        await setKey('w', 'KeyW', true);
        await b.sleep(14000);
        const end = JSON.parse(await b.eval(SHORE_END));
        await shot(`shore_${k}`);
        report.shore.push({ ...st, ...end });
        lg('shore ' + JSON.stringify(report.shore.at(-1)));
        // move along for the next one
        await b.eval(
          `(() => { const v = game.player.state.vehicle; const t = v.body.translation(); v.body.setTranslation({ x: t.x + 400, y: t.y, z: t.z + 300 }, true); return 1; })()`,
        );
        await setKey('w', 'KeyW', false);
        await b.sleep(1500);
      } catch (e) {
        lg('shore ' + e);
      }
    }
    await setKey('w', 'KeyW', false);
    report.map = JSON.parse(await b.eval(MAP_PROBE, 240000));
    lg(
      'map: drawn ' +
        report.map.drawn +
        ', phantom ' +
        report.map.phantom.length,
    );
    report.music = JSON.parse(
      await b.eval(`JSON.stringify(window.__qn.music)`),
    );
    report.errors = [...new Set(b.errors)].slice(0, 40);
  },
);
// summary: plane heading spread, boat extremes
const S = report.samples.filter((x) => x.plane && x.boat);
const hs = S.map((x) => x.plane.h);
const hmin = Math.min(...hs);
const hmax = Math.max(...hs);
const speeds = [];
for (let i = 4; i < S.length; i += 4) {
  const a = S[i - 4];
  const c = S[i];
  const dt = c.t - a.t;
  if (dt > 0)
    speeds.push(Math.hypot(c.plane.x - a.plane.x, c.plane.z - a.plane.z) / dt);
}
report.summary = {
  samples: S.length,
  planeHeadingSpreadDeg: +((hmax - hmin) * 57.3).toFixed(1),
  planeSpeed: speeds.length
    ? [Math.min(...speeds).toFixed(1), Math.max(...speeds).toFixed(1)]
    : null,
  boatPitch: [
    Math.min(...S.map((x) => x.boat.pitch)),
    Math.max(...S.map((x) => x.boat.pitch)),
  ],
  boatRoll: [
    Math.min(...S.map((x) => x.boat.roll)),
    Math.max(...S.map((x) => x.boat.roll)),
  ],
  boatYMinusSea: [
    +Math.min(...S.map((x) => x.boat.y - x.sea)).toFixed(2),
    +Math.max(...S.map((x) => x.boat.y - x.sea)).toFixed(2),
  ],
  maxSubmerged: Math.max(...S.map((x) => x.boat.sub)),
  hardStops: report.stops.length,
  done: report.done || null,
};
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(
  JSON.stringify(
    {
      summary: report.summary,
      map: report.map,
      shore: report.shore,
      music: report.music,
      errors: report.errors.length,
    },
    null,
    1,
  ),
);

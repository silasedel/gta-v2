#!/usr/bin/env node
// Body contact audit (Nov 20 overnight): near people's hands, elbows and heads inside walls / cars (static world
// and dynamic bodies) and arms inside other people's or the player's chest, per frame checked, at crowded sidewalks.
// One page load per variant ('' = defaults, contact on; '&limbs=0' = off, counted without moving anybody). Optional
// eye-level crowd shot with the seven guards p201-p207 standing in front of the camera (--shot 1).
//   node tools/v2/npcs/contact-audit.mjs --tag r1 [--variants "&limbs=0,"] [--only downtown,brickell] [--shot 1]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const TAG = opt.tag || 'run';
const SECONDS = Number(opt.seconds ?? 14);
const SETTLE = Number(opt.settle ?? 15);
const VARIANTS =
  opt.variants === true ? [''] : String(opt.variants ?? '&limbs=0,').split(',');
const SITES = [
  { name: 'downtown', x: 407, z: -110 },
  { name: 'brickell', x: 0, z: 1760 },
  { name: 'keys', x: -1140, z: 5536 },
].filter((s) => !opt.only || String(opt.only).split(',').includes(s.name));
const OUT = 'docs/v2/shots/rig_nov20';
fs.mkdirSync(OUT, { recursive: true });
const out = { tag: TAG, variants: {} };
const save = () =>
  fs.writeFileSync(
    `docs/v2/reports/npcs-contact-${TAG}.json`,
    JSON.stringify(out, null, 1),
  );

await withBrowser(
  { width: 1280, height: 720, maxSeconds: Number(opt.max ?? 590) },
  async (b) => {
    for (const q of VARIANTS) {
      await b.goto('http://127.0.0.1:5200/?mute=1' + q);
      await b.waitFor(
        GAME_READY + " && typeof game.teleport === 'function'",
        480,
      );
      await startGame(b);
      const sites = {};
      out.variants[q || 'default'] = sites;
      for (const s of SITES) {
        await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 12;
        const q = game.city.randomSidewalkPoint?.({ x: ${s.x}, y: 0, z: ${s.z} }, 40) || { x: ${s.x}, z: ${s.z} };
        game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
        await b.sleep(SETTLE * 1000);
        await b.eval(`(() => { const L = game.peds.limbStats; L.on = true;
        Object.assign(L, { frames: 0, checks: 0, inside: 0, pedHits: 0, playerHits: 0, pushes: 0 }); L.worst.length = 0;
        return 1; })()`);
        await b.sleep(SECONDS * 1000);
        const r = JSON.parse(
          await b.eval(`JSON.stringify((() => { const L = game.peds.limbStats;
          return { frames: L.frames, checks: L.checks, inside: L.inside, pedHits: L.pedHits, playerHits: L.playerHits,
            pushes: L.pushes, insidePer1k: +(1000 * L.inside / Math.max(1, L.checks)).toFixed(2),
            pedHitsPer1k: +(1000 * L.pedHits / Math.max(1, L.checks)).toFixed(2), worst: L.worst.slice(0, 10),
            near: game.peds.list.filter((p) => p.active).length, fps: Math.round(game.perf?.fps || 0) }; })())`),
        );
        sites[s.name] = r;
        save();
        console.log(q || '(default)', s.name, JSON.stringify(r));
      }
    }
    if (opt.shot) {
      // eye-level crowd shot: the seven guards in a loose line 4-7 m in front of the camera, the street behind them
      const r = await b.eval(`(async () => {
      const lib = await import((performance.getEntriesByType('resource').find((e) => e.name.includes('/src/npc/people/lib.js')) || { name: '/src/npc/people/lib.js' }).name);
      const ids = ['p201', 'p202', 'p203', 'p204', 'p205', 'p206', 'p207'];
      for (const id of ids) await lib.loadPerson(id);
      const p = game.player.position, h = game.player.rotation?.y ?? 0;
      const fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
      const made = [];
      ids.forEach((id, k) => {
        const s = (k - 3) * 0.95, d = 4.2 + (k % 2) * 1.1;
        const x = p.x + fx * d + rx * s, z = p.z + fz * d + rz * s;
        const y = game.city.groundHeightAt?.(x, z, p.y + 1) ?? p.y;
        const hd = game.npc?.spawnPosed?.({ person: id, place: 'security', pos: { x, y, z }, rot: h + Math.PI,
          pose: k % 3 === 0 ? 'cross_arms' : k % 3 === 1 ? 'idle' : 'talk_b' });
        if (hd) made.push(id);
      });
      const cy = p.y + 1.62;
      game.cameraOverride = (dt, cam) => { cam.position.set(p.x - fx * 0.5, cy, p.z - fz * 0.5);
        cam.lookAt(p.x + fx * 6, cy - 0.15, p.z + fz * 6); return true; };
      return made.join(','); })()`);
      console.log('guards placed', r);
      await b.sleep(4000);
      await b.screenshot(`${OUT}/crowd_eye_${TAG}.jpg`, {
        format: 'jpeg',
        quality: 85,
      });
    }
    out.consoleErrors = [...new Set(b.errors)].slice(0, 20);
    save();
    console.log('console errors', out.consoleErrors.length);
    if (b.errors.length) console.log('ERRORS', out.consoleErrors.join('\n'));
  },
);

#!/usr/bin/env node
// Intro v2, Mari's cell (intro2.prisonCell): fixed camera views of the set for before / after polish sheets, plus a
// dust-motion check (two frames of the window beam a second apart, mean pixel change in the beam).
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/story/intro2_cell_shots.mjs --out docs/v2/shots/intro2/cell_nov20 --tag after
//   --tag before|after   file name prefix (default 'after')
//   --w 1600 --h 900     window size
// Report: <out>/<tag>_report.json (dust motion, console errors).
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) continue;
  const k = a[i].slice(2);
  o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/intro2/cell_nov20';
const TAG = o.tag || 'after';
const ONLY = o.views ? String(o.views).split(',') : null;
fs.mkdirSync(OUT, { recursive: true });
const log = (...m) => console.log('[cell]', ...m);

// set-frame camera views: [name, pos, look, mm]
const VIEWS = [
  // the cell (Nov 20: 4.6 x 4.8 m, four beds along the east wall, the left one seen from the door)
  ['from_door', [2.4, 1.6, 1.95], [2.6, 1.15, 5.2], 22],
  ['overview', [0.4, 1.75, 2.1], [3.9, 0.9, 5.8], 22],
  ['door', [2.4, 1.45, 6.0], [2.4, 1.15, 1.55], 26],
  ['door_close', [2.4, 1.35, 2.75], [2.4, 1.15, 1.55], 35],
  ['bunk', [1.3, 1.3, 2.6], [4.2, 0.9, 4.6], 24],
  ['bunk_lying', [3.0, 1.2, 2.3], [4.2, 0.7, 3.2], 32],
  ['toilet', [2.3, 1.35, 4.6], [1.0, 0.65, 6.3], 30],
  ['west_wall', [3.3, 1.45, 3.6], [0.0, 1.2, 2.9], 28],
  ['corner_top', [2.0, 1.5, 4.0], [4.6, 3.0, 6.6], 24],
  ['corner_floor', [2.6, 1.3, 3.6], [0.0, 0.0, 6.6], 26],
  ['window', [2.3, 1.25, 3.8], [2.3, 2.35, 6.6], 30],
  // the two caged fixtures on the 3.1 m ceiling, looking up from by the door
  ['ceiling_lights', [1.1, 1.55, 2.3], [2.3, 3.05, 4.4], 26],
  // the cell block (corridor and dayroom)
  ['corridor_east', [-2.6, 1.7, -0.6], [20, 1.2, 0.3], 24],
  ['corridor_west', [24.5, 1.7, 0.5], [-3.4, 1.1, 0], 24],
  ['solitary', [20.5, 1.5, 0.9], [24.6, 1.2, -1.6], 28],
  ['dayroom', [4.0, 1.7, -2.0], [8.0, 0.9, -5.6], 22],
  ['dayroom_door', [5.0, 1.5, -2.6], [8.2, 1.1, -6.0], 28],
];

const report = { tag: TAG, shots: [], dust: null, errors: [] };

await withBrowser(
  { width: +(o.w || 1600), height: +(o.h || 900), maxSeconds: 800 },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1');
    await b.waitFor(GAME_READY, 480);
    await startGame(b);
    await b.sleep(2500);
    await b.eval('game.story.quitMission(); true');
    await b.eval(
      `game.story.startMission('intro2.prisonCell').then(() => true)`,
    );
    await b.waitFor(
      'game.story.active && game.story.active.ctx.h.cellmate',
      120,
    );
    await b.sleep(4000);
    const shot = async (name) => {
      const f = path.join(OUT, `${TAG}_${name}.png`);
      await b.screenshot(f);
      report.shots.push(f);
      log('shot', f);
    };
    await shot('play');
    // the cinema camera, no letterbox, no depth of field, HUD hidden
    await b.eval(`(async () => {
    const { getCinema, mmToFov } = await import('/src/ui/menu/cinema.js');
    const cin = getCinema(game);
    cin.begin({ letterbox: false, dof: false, flare: false, grain: 0.6, owner: 'cellshots' });
    document.body.classList.add('st-cutscene', 'pm-intro');
    // Mari stands in the middle of the cell: out of the set views
    game.playerCharacter?.setVisible?.(false);
    window.__cellView = (pos, look, mm) => {
      const S = { x: -7050, y: 300, z: 1500 };
      const W = (v) => [S.x + v[0], S.y + v[1], S.z + v[2]];
      cin.shot({ from: { pos: W(pos), look: W(look) }, dur: 1e6, fov: mmToFov(mm), handheld: 0, aperture: 0 });
      return true;
    };
    return true;
  })()`);
    for (const [name, pos, look, mm] of VIEWS) {
      if (ONLY && !ONLY.includes(name)) continue;
      await b.eval(
        `window.__cellView(${JSON.stringify(pos)}, ${JSON.stringify(look)}, ${mm})`,
      );
      await b.sleep(1600);
      await shot(name);
    }
    // dust motion: the motes' own positions twice, 1 s apart (mean and max travel in cm), plus a still of the beam
    await b.eval(`window.__cellView([2.3, 1.25, 3.8], [2.3, 2.35, 6.6], 30)`);
    const motes = `(() => {
    let pts = null;
    game.scene.traverse((o) => {
      if (!pts && o.isPoints && /^set:prison/.test(o.parent?.name || '')) pts = o;
    });
    return pts ? Array.from(pts.geometry.attributes.position.array) : [];
  })()`;
    const A = await b.eval(motes);
    await b.sleep(1000);
    const B = await b.eval(motes);
    let sum = 0;
    let max = 0;
    for (let i = 0; i + 2 < Math.min(A.length, B.length); i += 3) {
      const d = Math.hypot(
        A[i] - B[i],
        A[i + 1] - B[i + 1],
        A[i + 2] - B[i + 2],
      );
      sum += d;
      max = Math.max(max, d);
    }
    const n = Math.max(1, Math.min(A.length, B.length) / 3);
    report.dust = {
      motes: n,
      meanCmPerS: +((sum / n) * 100).toFixed(2),
      maxCm: +(max * 100).toFixed(2),
    };
    log('dust motion', report.dust);
    // the story soundscape playing in the cell (src/story/soundscape.js) and the city's zone beds turned off
    report.sound = await b.eval(
      'JSON.parse(JSON.stringify({ scene: game.story.soundscape && game.story.soundscape.scene, bedsOff: !!game.audioBedOverride }))',
    );
    // the cellmates on the east bunks: their spines over the mattress tops (0.43 / 1.51 m), heads on the pillows
    report.lying = await b.eval(`(() => {
    const h = game.story.active && game.story.active.ctx.h;
    const out = {};
    for (const k of ['bunk0', 'bunk1', 'cellmate']) {
      const a = h && h[k];
      if (!a) continue;
      const V = game.camera.position.constructor;
      const b = {};
      a.root.traverse((o) => {
        if (o.isBone && /(Hips|Head|Spine1|LeftFoot|LeftLeg|RightFoot|LeftHand|RightHand)$/.test(o.name)) {
          const p = new V();
          o.getWorldPosition(p);
          b[o.name.replace('mixamorig', '')] = [+(p.x + 7050).toFixed(2), +(p.y - 300).toFixed(2), +(p.z - 1500).toFixed(2)];
        }
      });
      out[k] = { person: a.character && a.character.personMeta && a.character.personMeta.id, bones: b };
    }
    return out;
  })()`);
    report.errors = [...new Set(b.errors)].slice(0, 30);
    await b.eval('game.story.quitMission(); true');
  },
);

fs.writeFileSync(
  path.join(OUT, `${TAG}_report.json`),
  JSON.stringify(report, null, 1),
);
log('done', report.shots.length, 'shots, errors', report.errors.length);

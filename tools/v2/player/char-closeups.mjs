#!/usr/bin/env node
// Hero close-ups and secondary-motion frame strips (Nov 20 character pass: armpit hole, elbow / shoulder creases,
// soft-tissue motion). Boots the real game once, switches to Mari, shoots shoulder / underarm / elbow close-ups standing
// and walking, then frame strips (every 2nd rendered frame, cropped to the body) of a walk start, a jump and a hit,
// with the jiggle peaks per frame; then the same close-ups on Nico.
//   node tools/v2/player/char-closeups.mjs --tag before|after [--q "&jiggle=0"] [--only mari,nico,strips]
// -> docs/v2/shots/characters_nov20/<tag>/hero_*.png, strip_*.png, <tag>_hero.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) {
    const next = args[i + 1];
    o[args[i].slice(2)] = next && !next.startsWith('--') ? args[++i] : true;
  }
}
const TAG = o.tag || 'after';
const DIR = path.resolve('docs/v2/shots/characters_nov20', TAG);
fs.mkdirSync(DIR, { recursive: true });
const only = o.only ? String(o.only).split(',') : null;
const want = (k) => !only || only.includes(k);
const report = { tag: TAG, when: new Date().toISOString() };

// camera locked to the player: yaw from the facing (0 = in front), distance, eye height, look height, side shift
function orbit(yaw, dist, eye, look, side = 0) {
  return `(() => {
    const P = game.player;
    game.cameraOverride = (dt, cam) => {
      const a = P.heading + ${yaw};
      const r = P.heading + Math.PI / 2;
      const x = P.position.x + Math.sin(r) * ${side};
      const z = P.position.z + Math.cos(r) * ${side};
      cam.position.set(x + Math.sin(a) * ${dist}, P.position.y + ${eye}, z + Math.cos(a) * ${dist});
      cam.lookAt(x, P.position.y + ${look}, z);
      return true;
    };
    return true;
  })()`;
}

// In-page frame recorder: copies the canvas right after each rendered frame (crop around the screen center) and keeps
// every 2nd frame with the hero's jiggle peaks. Returns nothing; read back with STRIP_DONE.
const STRIP_SETUP = `(() => {
  const r = game.renderer;
  const canvas = r.domElement;
  const S = (window.__strip = { frames: [], peaks: [], want: 0, n: 0, last: null });
  if (!window.__stripHooked) {
    window.__stripHooked = true;
    const render = r.render.bind(r);
    r.render = (scene, cam) => {
      render(scene, cam);
      const s = window.__strip;
      if (!s || s.frames.length >= s.want) return;
      s.last = s.last || document.createElement('canvas');
      const cw = Math.round(canvas.width * 0.3);
      const ch = Math.round(canvas.height * 0.9);
      s.last.width = 300;
      s.last.height = Math.round((300 * ch) / cw);
      s.last.getContext('2d').drawImage(canvas, (canvas.width - cw) / 2, (canvas.height - ch) / 2, cw, ch, 0, 0,
        s.last.width, s.last.height);
      s.dirty = true;
    };
    const gate = game.frameGate;
    game.frameGate = (now) => {
      if (gate && !gate(now)) return false;
      const s = window.__strip;
      if (s && s.dirty && s.frames.length < s.want) {
        s.dirty = false;
        if (s.n++ % 2 === 0) {
          const c = document.createElement('canvas');
          c.width = s.last.width;
          c.height = s.last.height;
          c.getContext('2d').drawImage(s.last, 0, 0);
          s.frames.push(c);
          const J = game.playerCharacter?.jiggle;
          s.peaks.push(J ? J.peak.map((p) => +p.toFixed(2)) : null);
        }
      }
      return true;
    };
  }
  return true;
})()`;
const STRIP_START = (n) =>
  `(() => { Object.assign(window.__strip, { frames: [], peaks: [], want: ${n}, n: 0 }); return true; })()`;
const STRIP_DONE = `(() => {
  const s = window.__strip;
  const cols = 8;
  const w = s.frames[0].width;
  const h = s.frames[0].height;
  const out = document.createElement('canvas');
  out.width = w * cols;
  out.height = h * Math.ceil(s.frames.length / cols);
  const g = out.getContext('2d');
  s.frames.forEach((f, i) => {
    g.drawImage(f, (i % cols) * w, Math.floor(i / cols) * h);
    g.fillStyle = 'rgba(0,0,0,.6)';
    g.fillRect((i % cols) * w, Math.floor(i / cols) * h, w, 16);
    g.fillStyle = '#fff';
    g.font = '11px monospace';
    g.fillText('#' + i + ' ' + JSON.stringify(s.peaks[i]), (i % cols) * w + 3, Math.floor(i / cols) * h + 12);
  });
  return JSON.stringify({ png: out.toDataURL('image/png'), peaks: s.peaks });
})()`;

async function saveStrip(b, name, frames, during) {
  await b.eval(STRIP_START(frames));
  await during();
  await b.waitFor(`window.__strip.frames.length >= ${frames}`, 40);
  const r = JSON.parse(await b.eval(STRIP_DONE));
  const file = path.join(DIR, `strip_${name}.png`);
  fs.writeFileSync(file, Buffer.from(r.png.split(',')[1], 'base64'));
  report[name] = r.peaks;
  console.log(name, 'peaks (cm, chest/glutes/hair):', JSON.stringify(r.peaks));
}

// shoulder, underarm and elbow close-ups of the current hero, standing (idle) then walking
// the skinning matrices of the hero's current pose (mesh space: bindMatrixInverse x bone world x bone inverse x
// bindMatrix), for offline mesh work on exactly what the game shows (tools/v2/player/raised_corrective.py, pose_render.py)
const POSE_JS = `(() => {
        let mesh = null;
        game.playerCharacter.root.traverse((m) => {
          if (!mesh && m.isSkinnedMesh && m.morphTargetDictionary) mesh = m;
        });
        const T = game.THREE;
        const out = {};
        const M = new T.Matrix4();
        mesh.skeleton.bones.forEach((bn, i) => {
          M.copy(mesh.bindMatrixInverse).multiply(bn.matrixWorld).multiply(mesh.skeleton.boneInverses[i]);
          M.multiply(mesh.bindMatrix);
          out[bn.name] = M.toArray();
        });
        return JSON.stringify(out);
      })()`;

async function closeups(b, who) {
  const shots = [
    ['front', orbit(0, 1.15, 1.35, 1.25)],
    ['underarm_L', orbit(Math.PI / 2 + 0.25, 0.75, 1.12, 1.24, 0.12)],
    ['underarm_R', orbit(-Math.PI / 2 - 0.25, 0.75, 1.12, 1.24, -0.12)],
    ['back', orbit(Math.PI, 1.1, 1.35, 1.2)],
    ['elbow_L', orbit(Math.PI / 2 - 0.4, 0.8, 1.05, 1.0, 0.2)],
  ];
  for (const [id, cam] of shots) {
    await b.eval(cam);
    await b.sleep(700);
    await b.screenshot(path.join(DIR, `hero_${who}_${id}.png`));
  }
  await b.key('KeyW', true, 'w');
  await b.sleep(1300);
  await b.eval(orbit(Math.PI / 2 - 0.3, 1.3, 1.2, 1.1));
  await b.sleep(250);
  await b.screenshot(path.join(DIR, `hero_${who}_walk_side.png`));
  await b.eval(orbit(Math.PI - 0.5, 1.2, 1.25, 1.15));
  await b.sleep(250);
  await b.screenshot(path.join(DIR, `hero_${who}_walk_back.png`));
  await b.key('KeyW', false, 'w');
  await b.sleep(900);
}

await withBrowser({ width: 1280, height: 720, maxSeconds: 420 }, async (b) => {
  const t0 = Date.now();
  const log = (...m) =>
    console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...m);
  await b.goto('http://127.0.0.1:5200/?mute=1&newgame&nosave' + (o.q || ''));
  await startGame(b, 150);
  await b.eval('game.timeExternal = true; game.timeOfDay = 12.5; true');
  await b.eval(
    'game.characters.ready().then(() => true).catch((e) => String(e))',
  );
  log('game up');
  await b.eval(
    `window.__sw = game.characters.switchTo('mari', { instant: true }); true`,
  );
  await b.waitFor(
    '!game.characters.busy && game.playerCharacter?.hero === "mari"',
    60,
  );
  await b.sleep(2500);
  log('mari');
  report.jiggle = await b.eval(
    'JSON.stringify({ has: !!game.playerCharacter.jiggle, strength: game.playerCharacter.jiggle?.strength ?? null })',
  );
  if (want('mari')) await closeups(b, 'mari');
  if (want('poses')) {
    // standing (relaxed arms) and mid-walk poses for the offline checks
    await b.sleep(800);
    fs.writeFileSync(path.join(DIR, 'pose_idle.json'), await b.eval(POSE_JS));
    await b.key('KeyW', true, 'w');
    await b.sleep(1100);
    fs.writeFileSync(path.join(DIR, 'pose_walk.json'), await b.eval(POSE_JS));
    await b.key('KeyW', false, 'w');
    await b.sleep(900);
    // running (sprint key held), shoulders / underarms from the side and back
    await b.key('ShiftLeft', true, 'Shift');
    await b.key('KeyW', true, 'w');
    await b.sleep(1600);
    for (const [id, cam] of [
      ['run_side_L', orbit(Math.PI / 2 - 0.2, 1.4, 1.25, 1.2)],
      ['run_back', orbit(Math.PI - 0.3, 1.3, 1.3, 1.2)],
      ['run_side_R', orbit(-Math.PI / 2 + 0.2, 1.4, 1.25, 1.2)],
    ]) {
      await b.eval(cam);
      await b.sleep(220);
      await b.screenshot(path.join(DIR, `hero_mari_${id}.png`));
    }
    await b.key('KeyW', false, 'w');
    await b.key('ShiftLeft', false, 'Shift');
    await b.sleep(1500);
    for (const gun of ['pistol', 'rifle']) {
      // aiming a pistol (scripted aim input): the arm the bind now has to swing up
      await b.eval(`(() => {
        const P = game.player;
        if (!P.inventory.includes('${gun}')) P.inventory.push('${gun}');
        P.ammo['${gun}'] = 60;
        P.weapon = '${gun}';
        game.combatInput.aim = true;
        return true;
      })()`);
      await b.sleep(1500);
      // the raised-arm correctives while aiming (shoulders.js): influences per key
      report.aimMorphs = await b.eval(`(() => {
        let out = null;
        game.playerCharacter.root.traverse((m) => {
          if (!out && m.morphTargetDictionary && m.visible !== false) {
            out = Object.fromEntries(
              Object.entries(m.morphTargetDictionary).map(([k, i]) => [k, +m.morphTargetInfluences[i].toFixed(2)]),
            );
          }
        });
        const pc = game.playerCharacter;
        const before = JSON.stringify(out);
        pc.shoulders?.update();
        let after = null;
        pc.root.traverse((m) => {
          if (!after && m.morphTargetDictionary) after = Array.from(m.morphTargetInfluences).map((x) => +x.toFixed(2));
        });
        return JSON.stringify({ before: JSON.parse(before), shoulders: !!pc.shoulders, meshLOD: pc.meshLOD, after });
      })()`);
      console.log('aim morphs', report.aimMorphs);
      // the skinning matrices of the aim pose (mesh space: bindMatrixInverse x bone world x bone inverse x bindMatrix),
      // for the raised-arm correctives (tools/v2/player/raised_corrective.py --poses)
      fs.writeFileSync(
        path.join(DIR, `pose_${gun}.json`),
        await b.eval(POSE_JS),
      );
      for (const [id, cam] of [
        ['aim_front', orbit(0.5, 1.3, 1.4, 1.3)],
        ['aim_side_L', orbit(Math.PI / 2 + 0.2, 1.0, 1.25, 1.25)],
        ['aim_side_R', orbit(-Math.PI / 2 - 0.2, 1.0, 1.25, 1.25)],
        ['aim_back', orbit(Math.PI, 1.1, 1.35, 1.25)],
      ]) {
        await b.eval(cam);
        await b.sleep(500);
        await b.screenshot(path.join(DIR, `hero_mari_${id}_${gun}.png`));
      }
    }
    await b.eval(
      'game.combatInput.aim = null; game.player.weapon = "fist"; true',
    );
    await b.sleep(1200);
  }
  if (want('strips')) {
    await b.eval(STRIP_SETUP);
    // walk start: neutral side view of the whole torso
    await b.eval(orbit(Math.PI / 2, 2.0, 1.15, 1.05));
    await b.sleep(600);
    await saveStrip(b, 'walk', 32, async () => {
      await b.key('KeyW', true, 'w');
    });
    await b.key('KeyW', false, 'w');
    await b.sleep(1200);
    // jump in place
    await saveStrip(b, 'jump', 40, async () => {
      await b.key('Space', true, ' ');
      await b.sleep(120);
      await b.key('Space', false, ' ');
    });
    await b.sleep(1200);
    // a hit from the front-left (the game's own event; no health change)
    await saveStrip(b, 'hit', 24, async () => {
      await b.eval(`(() => {
        const P = game.player.position;
        const h = game.player.heading + 0.6;
        game.emit('playerHit', { damage: 12, from: { pos: { x: P.x + Math.sin(h) * 3, z: P.z + Math.cos(h) * 3 } } });
        return true;
      })()`);
    });
    log('strips');
  }
  if (want('nico')) {
    await b.eval(
      `window.__sw = game.characters.switchTo('nico', { instant: true }); true`,
    );
    await b.waitFor(
      '!game.characters.busy && game.playerCharacter?.hero !== "mari"',
      60,
    );
    await b.sleep(2500);
    await closeups(b, 'nico');
    log('nico');
  }
  await b.eval('game.cameraOverride = null; true');
  if (b.errors.length) report.errors = [...new Set(b.errors)].slice(0, 20);
  fs.writeFileSync(
    path.join(DIR, `${TAG}_hero.json`),
    JSON.stringify(report, null, 1),
  );
});

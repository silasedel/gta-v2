#!/usr/bin/env node
// Close-up texture shots for the full-resolution pass (Nov 25): the same framing before and after, so the two can
// be compared side by side. Subjects:
//   nico            the player's face, camera 0.55 m in front of his head
//   person          the nearest street person's face (downtown), camera 0.5 m in front
//   cast            the nearest story cast member on the Key Largo dock set (intro2.switchNico, cutscene skipped)
//   glb:<path>      any model GLB, loaded into the scene in daylight and framed close (a crop of its detail)
//   node tools/v2/textures/closeups.mjs --tag before [--q "&heroktx2=0"] [--port 5217]
//       [--subjects nico,person,glb:/assets/models/everglades/gator_a.glb]
// Shots: docs/v2/shots/showcase_nov25/textures/<tag>_<name>.png
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const PORT = o.port || 5217;
const TAG = o.tag || 'shot';
const OUT = o.out || 'docs/v2/shots/showcase_nov25/textures';
const SUBJECTS = (o.subjects || 'nico,person').split(',');
fs.mkdirSync(OUT, { recursive: true });

const UNPAUSE = `(() => {
  clearInterval(window.__unpause);
  window.__unpause = setInterval(() => {
    if (game.ui && game.ui.paused) {
      game.hud && game.hud.setPaused && game.hud.setPaused(false, false);
    }
  }, 150);
  return 1;
})()`;

// the head bone of the skinned mesh nearest to a point (x, z); '' when there is none within r
const FIND_HEAD = `(x, z, r, skipPlayer) => {
  const T = game.THREE;
  const v = new T.Vector3();
  let best = null;
  let bestD = r;
  const playerRoot = game.player && (game.player.model || game.player.mesh || game.player.root);
  game.scene.traverse((m) => {
    if (!m.isSkinnedMesh || !m.visible || !m.skeleton) return;
    const head = m.skeleton.bones.find((b) => /Head$/.test(b.name));
    if (!head) return;
    head.getWorldPosition(v);
    if (skipPlayer) {
      const p = game.player.position;
      if (Math.hypot(v.x - p.x, v.z - p.z) < 0.8) return;
    }
    const d = Math.hypot(v.x - x, v.z - z);
    if (d < bestD) {
      bestD = d;
      best = head;
    }
  });
  return best;
}`;

// point the camera at a head from in front (the head's facing comes from the character root's heading)
const AIM_HEAD = `(head, dist) => {
  const T = game.THREE;
  const p = new T.Vector3();
  head.getWorldPosition(p);
  let r = head;
  while (r.parent && r.parent !== game.scene) r = r.parent;
  const f = new T.Vector3(0, 0, 1).applyQuaternion(r.getWorldQuaternion(new T.Quaternion()));
  f.y = 0;
  f.normalize();
  const eye = p.clone().addScaledVector(f, dist);
  eye.y += 0.03;
  const look = p.clone();
  look.y += 0.05;
  game.cameraOverride = (dt, cam) => {
    cam.position.copy(eye);
    cam.lookAt(look);
    cam.fov = 40;
    cam.updateProjectionMatrix();
    return true;
  };
  return [eye.x, eye.y, eye.z].map((x) => +x.toFixed(2));
}`;

// load a GLB with the game's own loader setup and stand it in front of the camera
const SHOW_GLB = `async (url, x, z, frac) => {
  const T = game.THREE;
  const entry = performance.getEntriesByType('resource').map((e) => e.name)
    .find((n) => n.includes('GLTFLoader__js.js'));
  const { GLTFLoader } = await import(entry);
  const { getKTX2Loader } = await import('/src/web/gltfDecoders.js');
  const draco = entry.replace('GLTFLoader__js.js', 'DRACOLoader__js.js');
  const { DRACOLoader } = await import(draco);
  const gl = new GLTFLoader();
  const d = new DRACOLoader();
  d.setDecoderPath('/assets/humans/draco/');
  gl.setDRACOLoader(d);
  const k = getKTX2Loader();
  if (k) gl.setKTX2Loader(k);
  const g = await gl.loadAsync(url);
  const root = g.scene;
  if (window.__showRoot) game.scene.remove(window.__showRoot);
  window.__showRoot = root;
  const y = game.city.groundHeightAt(x, z) + 1.2;
  root.position.set(x, y, z);
  game.scene.add(root);
  root.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(root);
  const c = box.getCenter(new T.Vector3());
  const s = box.getSize(new T.Vector3());
  const big = Math.max(s.x, s.y, s.z);
  // camera close on one side so the frame shows a crop of the surface (frac of the model's size)
  const eye = c.clone().add(new T.Vector3(0.35, 0.25, 1).normalize().multiplyScalar(big * frac + Math.max(s.x, s.z) * 0.5));
  game.cameraOverride = (dt, cam) => {
    cam.position.copy(eye);
    cam.lookAt(c);
    cam.fov = 40;
    cam.updateProjectionMatrix();
    return true;
  };
  const tex = [];
  root.traverse((m) => {
    if (!m.material) return;
    for (const mm of Array.isArray(m.material) ? m.material : [m.material]) {
      for (const key of ['map', 'normalMap', 'roughnessMap']) {
        const t = mm[key];
        if (t) tex.push(key + ' ' + (t.isCompressedTexture ? 'ktx2 ' : '') + (t.image?.width || 0));
      }
    }
  });
  return JSON.stringify({ size: [s.x, s.y, s.z].map((v) => +v.toFixed(2)), tex: [...new Set(tex)] });
}`;

async function shoot(b, name) {
  await b.sleep(4000);
  const f = path.join(OUT, `${TAG}_${name}.png`);
  await b.screenshot(f);
  console.log('[shot]', f);
}

async function hideHud(b) {
  await b.eval(`(() => {
    const s = document.getElementById('__hidehud') || document.createElement('style');
    s.id = '__hidehud';
    s.textContent = 'body > *:not(canvas):not(#game) { visibility: hidden !important; }';
    document.head.appendChild(s);
    return 1;
  })()`);
}

await withBrowser({ width: 1280, height: 720, maxSeconds: 1500 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 600);
  await startGame(b);
  await b.eval(UNPAUSE);
  await hideHud(b);
  for (const sub of SUBJECTS) {
    await b.eval('game.cameraOverride = null; 1');
    if (sub === 'nico') {
      await b.eval(
        '(game.setHour && game.setHour(11), game.teleport(-2386, undefined, 2660, 0), 1)',
      );
      await b.sleep(15000);
      const r = await b.eval(`(() => {
        const head = (${FIND_HEAD})(game.player.position.x, game.player.position.z, 1.5, false);
        return head ? (${AIM_HEAD})(head, 0.55) : 'no head';
      })()`);
      console.log(
        '[nico]',
        r,
        await b.eval(`(() => {
        const out = [];
        const head = (${FIND_HEAD})(game.player.position.x, game.player.position.z, 1.5, false);
        let r = head;
        while (r && r.parent && r.parent !== game.scene) r = r.parent;
        r && r.traverse((m) => {
          if (m.isSkinnedMesh && m.material && m.material.map) {
            out.push(m.name + ' ' + (m.material.map.isCompressedTexture ? 'ktx2 ' : 'img ') + m.material.map.image.width);
          }
        });
        return out.slice(0, 4).join(', ');
      })()`),
      );
      await shoot(b, 'nico_face');
    } else if (sub === 'person') {
      await b.eval(
        '(game.setHour && game.setHour(11), game.teleport(407, undefined, -110, 0), 1)',
      );
      await b.sleep(25000);
      const r = await b.eval(`(() => {
        const p = game.player.position;
        const head = (${FIND_HEAD})(p.x, p.z, 40, true);
        return head ? (${AIM_HEAD})(head, 0.5) : 'no head';
      })()`);
      console.log('[person]', r);
      // the close-up texture level follows the camera (src/npc/people/cast.js, 0.4 s ticks, one upgrade per tick)
      await b.sleep(8000);
      await shoot(b, 'person_face');
    } else if (sub === 'cast') {
      await b.eval('game.story.quitMission(); true');
      await b.eval(
        "game.story.startMission('intro2.switchNico').then(() => true)",
      );
      await b.waitFor('game.story.cutscenes.active', 240);
      await b.sleep(8000);
      // remember the first cast member, then skip the cutscene (its camera would win over ours); the cast stays on
      // the set, and the story pins its close-up textures
      const who = await b.eval(`(() => {
        const cs = game.story.cutscenes.active;
        const actors = Object.entries(cs.actors || {}).filter(([k, h]) => h.character && h.character.personMeta);
        if (!actors.length) return 'no cast';
        const [k, h] = actors[0];
        window.__castRoot = h.root;
        cs.skipped = true;
        return k + ' ' + h.character.personMeta.id;
      })()`);
      await b.waitFor('!game.story.cutscenes.active', 60);
      await b.sleep(3000);
      const r = await b.eval(`(() => {
        let head = null;
        window.__castRoot.traverse((m) => {
          if (!head && m.isSkinnedMesh && m.skeleton) {
            head = m.skeleton.bones.find((x) => /Head$/.test(x.name)) || null;
          }
        });
        return head ? (${AIM_HEAD})(head, 0.5) : 'no head';
      })()`);
      console.log('[cast]', who, r);
      await b.sleep(10000);
      await shoot(b, 'cast_face');
      await b.eval('game.story.quitMission(); true');
    } else if (sub.startsWith('glb:')) {
      const url = sub.slice(4);
      const frac = +(o.frac || 0.35);
      await b.eval(
        '(game.setHour && game.setHour(11), game.teleport(-2386, undefined, 2660, 0), 1)',
      );
      await b.sleep(12000);
      const r = await b.eval(
        `(${SHOW_GLB})(${JSON.stringify(url)}, -2386, 2652, ${frac})`,
      );
      console.log('[glb]', url, r);
      await shoot(b, path.basename(url, '.glb'));
      await b.eval(
        '(window.__showRoot && game.scene.remove(window.__showRoot), 1)',
      );
    }
  }
  console.log('errors', b.errors.slice(0, 8));
});

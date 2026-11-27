#!/usr/bin/env node
// Talking mouths (src/player/mouth.v2.js): close-up stills of the player's face with the mouth closed and held open,
// then a staged person (a Tripo NPC), and a voiced story line with the mouth level logged per frame.
//   SL_PORT=52xx perl -e 'alarm shift; exec @ARGV' 400 node tools/v2/story/mouth_test.mjs [--out dir] [--person p196]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const OUT = arg('--out', 'docs/v2/shots/qa_nov22/mouth');
const PERSON = arg('--person', 'p196');
fs.mkdirSync(OUT, { recursive: true });
const log = (...m) => console.log('[mouth]', ...m);

await withBrowser({ width: 1280, height: 720, maxSeconds: 380 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute&intro=1');
  await b.waitFor(GAME_READY, 480);
  await startGame(b);
  await b.sleep(3000);
  // a fixed camera in front of a root's head (its facing = +z of the root)
  const face = async (rootExpr, name, dist = 0.55) => {
    const ok = await b.eval(`(() => {
      const root = ${rootExpr};
      if (!root) return 'no root';
      let head = null;
      root.traverse((o) => { if (!head && o.isBone && /Head$/.test(o.name)) head = o; });
      const THREE = game.THREE || null;
      const hp = head.getWorldPosition(head.position.clone());
      const q = root.getWorldQuaternion(head.quaternion.clone());
      const f = head.position.clone().set(0, 0, 1).applyQuaternion(q).setY(0).normalize();
      const pos = [hp.x + f.x * ${dist}, hp.y + 0.03, hp.z + f.z * ${dist}];
      const look = [hp.x, hp.y + 0.02, hp.z];
      window.__still = game.story.playCutscene({ id: 'mouth.test', skippable: false, fadeIn: false, fadeOut: false,
        shots: [{ dur: 30, mm: 50, from: { pos, look }, focus: look, handheld: 0 }] });
      window.__root = root;
      return JSON.stringify({ m: game.mouth && game.mouth.patch(root) && game.mouth.patch(root).length, info: (() => { let r = null; root.traverse((o) => { if (!r && o.isSkinnedMesh) r = game.mouth.mouthOf(o); }); return r && { c: r.c.toArray().map((v) => +v.toFixed(3)), s: +r.s.toFixed(2) }; })() });
    })()`);
    log(name, ok);
    await b.sleep(3500);
    await b.eval('(game.mouth.debug(window.__root, 0), 1)');
    await b.sleep(600);
    await b.screenshot(path.join(OUT, `${name}_closed.png`));
    await b.eval('(game.mouth.debug(window.__root, 1), 1)');
    await b.sleep(600);
    await b.screenshot(path.join(OUT, `${name}_open.png`));
    await b.eval('(game.mouth.debug(window.__root, 0), 1)');
    await b.eval(
      '(game.story.cutscenes.active && (game.story.cutscenes.active.skipped = true), 1)',
    );
    await b.sleep(1500);
  };
  await face('game.playerCharacter && game.playerCharacter.root', 'lead');
  // a Tripo person staged in front of the player
  await b.eval(`(async () => {
    const { loadPerson } = await import('/src/npc/people/lib.js');
    await loadPerson('${PERSON}');
    const P = game.player.position, h = game.player.heading;
    const a = game.npc.spawnPosed({ person: '${PERSON}', pos: { x: P.x + Math.sin(h) * 3, y: P.y, z: P.z + Math.cos(h) * 3 }, rot: h + Math.PI, pose: 'idle' });
    window.__npc = a;
    return !!a;
  })()`);
  await b.sleep(2500);
  await face(
    'window.__npc && (window.__npc.root || (window.__npc.char && window.__npc.char.root))',
    'person',
  );
  log('stats', await b.eval('JSON.stringify(game.mouth.stats)'));
  log('errors', JSON.stringify([...new Set(b.errors)].slice(0, 6)));
});

// Hands on the gun in the real game, both heroes (Nov 21 review: the support hand open under the handguard on Nico and
// Mari). For Nico and Mari, pistol / rifle / shotgun aimed straight ahead: close-ups of the support hand from below-left,
// the shooting hand from the right, and the pair from the front; one contact sheet per hero.
//   node tools/v2/weapons/hands.mjs [--tag t] [--guns pistol,rifle,shotgun] [--heroes nico,mari]
// -> docs/v2/shots/weapons_nov20/hands_<tag>_<hero>.jpg
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const TAG = o.tag || 'run';
const GUNS = String(o.guns || 'pistol,rifle,shotgun').split(',');
const HEROES = String(o.heroes || 'nico,mari').split(',');
const OUT = 'docs/v2/shots/weapons_nov20';
const TMP = `${OUT}/_tmp_hands`;
fs.mkdirSync(TMP, { recursive: true });

function sheet(files, labels, out, cols) {
  const py = `
import sys, json
from PIL import Image, ImageDraw
files, labels, out, cols = json.loads(sys.argv[1])
w, h = 480, 270
ims = [Image.open(f).convert('RGB').resize((w, h)) for f in files]
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (w * cols, h * rows), (20, 20, 20))
d = ImageDraw.Draw(S)
for k, (im, lb) in enumerate(zip(ims, labels)):
    x, y = (k % cols) * w, (k // cols) * h
    S.paste(im, (x, y))
    d.rectangle([x, y, x + 7 * len(lb) + 10, y + 18], fill=(0, 0, 0))
    d.text((x + 5, y + 3), lb, fill=(255, 255, 255))
S.save(out, quality=88)
`;
  execFileSync('python3', [
    '-c',
    py,
    JSON.stringify([files, labels, out, cols]),
  ]);
}

const PAGE = `(() => {
  const g = window.game, T = g.THREE, P = g.player;
  const f = () => new Promise((r) => requestAnimationFrame(() => r()));
  const frames = async (n) => { for (let i = 0; i < n; i++) await f(); };
  const H = (window.__hands = {});
  // the capture must not end in WASTED (Mari was hit by traffic mid-run): the hero is kept at full health
  g.updaters.push(function handsInvulnerable() {
    P.health = Math.max(P.health || 0, P.maxHealth || 100);
  });
  H.aim = async (gun) => {
    g.weapons.give(gun, 200);
    g.weapons.select(gun);
    await frames(90);
    g.combat.aimTarget = new T.Vector3(P.position.x + Math.sin(P.heading) * 25, P.position.y + 1.45, P.position.z + Math.cos(P.heading) * 25);
    g.combatInput = g.combatInput || {};
    g.combatInput.aim = true;
    await frames(70);
    return 1;
  };
  H.stop = async () => {
    g.combatInput.aim = null;
    g.combat.aimTarget = null;
    g.cameraOverride = null;
    await frames(20);
    return 1;
  };
  // view: 'support' (below-left of the support hand), 'trigger' (right of the shooting hand), 'front'
  H.cam = async (view) => {
    const ch = g.playerCharacter;
    g.cameraOverride = (dt, cam) => {
      const h = P.heading, fx = Math.sin(h), fz = Math.cos(h), lx = fz, lz = -fx;
      const hand = (s) => ch.getBone(s + 'Hand').getWorldPosition(new T.Vector3()).lerp(ch.getBone(s + 'HandMiddle1').getWorldPosition(new T.Vector3()), 0.5);
      let c, p;
      if (view === 'support') { c = hand('Left'); p = c.clone().add(new T.Vector3(lx * 0.42 + fx * 0.12, -0.16, lz * 0.42 + fz * 0.12)); }
      else if (view === 'trigger') { c = hand('Right'); p = c.clone().add(new T.Vector3(-lx * 0.45 + fx * 0.08, 0.03, -lz * 0.45 + fz * 0.08)); }
      else { c = hand('Left').lerp(hand('Right'), 0.5); p = c.clone().add(new T.Vector3(fx * 0.7 + lx * 0.15, 0.05, fz * 0.7 + lz * 0.15)); }
      cam.position.copy(p);
      cam.lookAt(c);
      cam.fov = 45;
      cam.updateProjectionMatrix();
      return true;
    };
    await frames(6);
    return 1;
  };
  return 1;
})()`;

await withBrowser({ width: 960, height: 540, maxSeconds: 470 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 400);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 12; return 1; })()`,
  );
  await b.eval(PAGE);
  const ev = async (code) =>
    JSON.parse(
      await b.eval(
        `(async () => JSON.stringify((await (${code})) ?? null))()`,
        120000,
      ),
    );
  for (const hero of HEROES) {
    if (hero !== 'nico') {
      await b.eval(
        `(() => { window.__sw = game.characters.switchTo('${hero}', { instant: true }); return 1; })()`,
      );
      await b.waitFor(
        `!game.characters.busy && game.playerCharacter?.hero === '${hero}'`,
        90,
      );
      await b.sleep(1500);
    }
    const files = [];
    const labels = [];
    for (const gun of GUNS) {
      await ev(`__hands.aim('${gun}')`);
      for (const view of ['support', 'trigger', 'front']) {
        await ev(`__hands.cam('${view}')`);
        const fl = `${TMP}/${hero}_${gun}_${view}.png`;
        await b.screenshot(fl);
        files.push(fl);
        labels.push(`${hero} ${gun} aim: ${view} hand`);
      }
      await ev('__hands.stop()');
    }
    sheet(files, labels, `${OUT}/hands_${TAG}_${hero}.jpg`, 3);
    console.log('sheet', hero);
  }
  console.log(
    'console errors',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 3),
  );
});
fs.rmSync(TMP, { recursive: true, force: true });

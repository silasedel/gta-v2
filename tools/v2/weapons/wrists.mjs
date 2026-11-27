// Wrist close-ups with guns (Nov 21; user: wrists bend "a little before the wrist", so they look broken). Nico, Mari,
// a police officer and a street person, each aiming a pistol and a rifle: the right wrist from the side and from above,
// plus the support wrist from the side. One contact sheet.
//   node tools/v2/weapons/wrists.mjs [--tag t] [--who nico,mari,cop,ped] [--guns pistol,rifle] [--q '&wristfix=0']
// -> docs/v2/shots/weapons_nov20/wrists_<tag>.jpg, numbers on stdout (wrist bend stats, hand joint to knuckle length)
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
const WHO = String(o.who || 'nico,mari,cop,ped').split(',');
const GUNS = String(o.guns || 'pistol,rifle').split(',');
const OUT = 'docs/v2/shots/weapons_nov20';
const TMP = `${OUT}/_tmp_wrists_${TAG}`;
fs.mkdirSync(TMP, { recursive: true });

function sheet(files, labels, out, cols) {
  const py = `
import sys, json
from PIL import Image, ImageDraw
files, labels, out, cols = json.loads(sys.argv[1])
w, h = 400, 300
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

const PAGE = `(async () => {
  const g = window.game, T = g.THREE, P = g.player;
  const f = () => new Promise((r) => requestAnimationFrame(() => r()));
  const frames = async (n) => { for (let i = 0; i < n; i++) await f(); };
  const H = await import('/src/gameplay/gunHold.js'), GM = await import('/src/gameplay/gunModels.js');
  const W = (window.__wr = { H });
  g.updaters.push(function wristsInvulnerable() { P.health = Math.max(P.health || 0, P.maxHealth || 100); });
  try { g.wanted?.clear?.('test'); } catch (e) { /* */ }
  const boneOf = (root, s) => { let b = null; root.traverse((x) => { if (!b && x.isBone && x.name.endsWith(s)) b = x; }); return b; };
  // the subject: { root, fwd() } ; the player aims through combat input, NPCs are posed after the mixer
  W.player = async (gun) => {
    g.weapons.give(gun, 200); g.weapons.select(gun); await frames(90);
    g.combat.aimTarget = new T.Vector3(P.position.x + Math.sin(P.heading) * 25, P.position.y + 1.45, P.position.z + Math.cos(P.heading) * 25);
    g.combatInput = g.combatInput || {}; g.combatInput.aim = true; await frames(70);
    W.root = g.playerCharacter.root || (() => { let r = g.playerCharacter.getBone('RightHand'); while (r.parent && r.parent !== g.scene) r = r.parent; return r; })();
    W.heading = () => P.heading;
    return 1;
  };
  W.npc = async (kind, gun) => {
    const h = P.heading, fx = Math.sin(h), fz = Math.cos(h);
    const pos = new T.Vector3(P.position.x + fx * 4, P.position.y, P.position.z + fz * 4);
    if (!W.c || W.kind !== kind) {
      if (W.c) { g.scene.remove(W.c.root); }
      W.c = kind === 'cop' ? g.npc.createCop({ seed: 7703, pos }) : g.npc.createPed({ seed: 4242, pos, force: true });
      if (!W.c?.root) return 'no ' + kind;
      if (kind === 'cop') try { W.c.setCopGear?.(true); } catch (e) { /* */ }
      W.kind = kind;
      g.scene.add(W.c.root); W.c.root.visible = true;
      for (let i = 0; i < 400 && !boneOf(W.c.root, 'RightHand'); i++) await f();
    }
    if (W.gun) g.scene.remove(W.gun);
    W.gun = GM.buildWeaponModel(gun); g.scene.add(W.gun);
    const ch = W.c, hd = h + Math.PI;
    W.pose = (dt) => {
      ch.root.position.copy(pos); ch.root.rotation.y = hd;
      try { ch.update(dt || 0.016, { speed: 0, grounded: true, jumping: false, sprint: false, driving: false, punch: false, dead: false, guard: false }); } catch (e) { /* */ }
      ch.root.position.copy(pos); ch.root.rotation.y = hd; ch.root.updateMatrixWorld(true);
      const t = pos.clone().add(new T.Vector3(Math.sin(hd) * 25, 1.4, Math.cos(hd) * 25));
      H.holdWeapon(W.gun, ch.root, { aim: t, dt: dt || 0.016, time: g.clock.elapsed });
    };
    if (!W.late) { W.late = (dt) => W.pose && W.pose(dt); g.combat.late = g.combat.late || []; g.combat.late.push(W.late); }
    await frames(60);
    W.root = ch.root; W.heading = () => hd;
    return 1;
  };
  // views: side (right of the shooting wrist), top (above it), support (left of the support wrist)
  W.cam = async (view) => {
    const root = W.root;
    const rh = boneOf(root, 'RightHand'), lh = boneOf(root, 'LeftHand');
    g.cameraOverride = (dt, cam) => {
      if (W.pose) W.pose(dt);
      const h = W.heading(), fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx;
      const c = (view === 'support' ? lh : rh).getWorldPosition(new T.Vector3());
      let p;
      if (view === 'side') p = c.clone().add(new T.Vector3(rx * 0.42, 0.02, rz * 0.42));
      else if (view === 'top') p = c.clone().add(new T.Vector3(-fx * 0.06, 0.45, -fz * 0.06));
      else p = c.clone().add(new T.Vector3(-rx * 0.42 + fx * 0.05, -0.08, -rz * 0.42 + fz * 0.05));
      cam.position.copy(p);
      if (view === 'top') cam.up.set(fx, 0, fz); else cam.up.set(0, 1, 0);
      cam.lookAt(c); cam.up.set(0, 1, 0);
      cam.fov = 45; cam.updateProjectionMatrix();
      return true;
    };
    await frames(6);
    const m = boneOf(root, 'RightHandMiddle1');
    return { handToKnuckle: m ? +rh.getWorldPosition(new T.Vector3()).distanceTo(m.getWorldPosition(new T.Vector3())).toFixed(3) : null, fix: root.userData.__wristFix || null, stats: { ...H.wristStats } };
  };
  W.stop = async () => {
    g.cameraOverride = null;
    if (g.combatInput) g.combatInput.aim = null;
    g.combat.aimTarget = null;
    await frames(10);
    return 1;
  };
  return 1;
})()`;

await withBrowser({ width: 800, height: 600, maxSeconds: 470 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 400);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 12; return 1; })()`,
  );
  await b.eval(PAGE, 60000);
  const ev = async (code) =>
    JSON.parse(
      await b.eval(
        `(async () => JSON.stringify((await (${code})) ?? null))()`,
        120000,
      ),
    );
  const files = [];
  const labels = [];
  for (const who of WHO) {
    if (who === 'mari') {
      await b.eval(
        `(() => { window.__sw = game.characters.switchTo('mari', { instant: true }); return 1; })()`,
      );
      await b.waitFor(
        `!game.characters.busy && game.playerCharacter?.hero === 'mari'`,
        90,
      );
      await b.sleep(1500);
    }
    for (const gun of GUNS) {
      const r =
        who === 'nico' || who === 'mari'
          ? await ev(`__wr.player('${gun}')`)
          : await ev(`__wr.npc('${who}', '${gun}')`);
      if (r !== 1) {
        console.log(who, gun, r);
        continue;
      }
      for (const view of ['side', 'top', 'support']) {
        const info = await ev(`__wr.cam('${view}')`);
        const fl = `${TMP}/${who}_${gun}_${view}.png`;
        await b.screenshot(fl);
        files.push(fl);
        labels.push(
          `${who} ${gun} aim: ${view === 'support' ? 'support wrist' : 'wrist ' + view}`,
        );
        if (view === 'side') console.log(who, gun, JSON.stringify(info));
      }
      await ev('__wr.stop()');
    }
  }
  sheet(files, labels, `${OUT}/wrists_${TAG}.jpg`, 3);
  console.log(
    'console errors',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 3),
  );
});
fs.rmSync(TMP, { recursive: true, force: true });

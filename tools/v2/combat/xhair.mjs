// Crosshair states in the real game (HUD): aiming at a person 8 m away (red), then with a post just in front of Nico
// that the over-the-shoulder camera sees past but the gun does not (hollow), then the hit marker after a headshot.
//   node tools/v2/combat/xhair.mjs [--at x,z]
// Shots: docs/v2/shots/combat_nov20/xhair_{on_target,blocked,headshot}.png
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const atArg = argv.includes('--at')
  ? argv[argv.indexOf('--at') + 1]
  : '-1171,1022';
const [X, Z] = atArg.split(',').map(Number);
const OUT = 'docs/v2/shots/combat_nov20';
fs.mkdirSync(OUT, { recursive: true });

const PAGE = `(() => {
  const g = window.game, T = g.THREE, R = g.RAPIER, W = g.world, P = g.player;
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const frames = async (n) => { for (let i = 0; i < n; i++) await frame(); };
  const xh = (window.__xh = {});
  xh.setup = async (x, z) => {
    g.settings.aimAssist = 'off';
    g.teleport(x, undefined, z, 0);
    await frames(120);
    g.weapons.give('pistol', 200);
    g.weapons.select('pistol');
    const y = g.city.groundHeightAt(x, z + 8);
    xh.ped = g.peds.spawnAt({ x, y, z: z + 8 }, { pin: true, reserved: true });
    xh.hold = () => {
      const p = xh.ped;
      if (!p) return;
      p.pos.set(x, y, z + 8);
      p.state = 'watch';
      p.stateT = 99;
      p.speed = 0;
      p.health = 1e6;
      p.threat = { x: P.position.x, z: P.position.z };
    };
    g.updaters.push(xh.hold);
    await frames(30);
    return !!xh.ped;
  };
  // aim the camera so the crosshair is on the person's head (frame-by-frame solve)
  xh.aim = async (frameCount = 90) => {
    g.combatInput = g.combatInput || {};
    g.combatInput.aim = true;
    const HZ = await import('/src/gameplay/hitZones.js');
    for (let f = 0; f < frameCount; f++) {
      await frame();
      const head = HZ.limbSegments(xh.ped.char, []).find((s) => s.key === 'head');
      if (!head) continue;
      const want = head.a.clone().sub(g.camera.position).normalize();
      const have = g.camera.getWorldDirection(new T.Vector3());
      let dy = Math.atan2(-want.x, -want.z) - Math.atan2(-have.x, -have.z);
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.cameraYaw += dy;
      g.cameraPitch += Math.asin(-want.y) - Math.asin(-have.y);
    }
    const el = document.querySelector('.ps-xhair');
    return { classes: el ? el.className : null, info: g.weapons.aimInfo?.() };
  };
  // a post 0.9 m ahead, on the side away from the camera: the gun's line from his chest hits it, the right-shoulder camera sees past
  xh.post = () => {
    const y = g.city.groundHeightAt(P.position.x, P.position.z);
    const body = W.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(P.position.x + 0.15, y + 1.2, P.position.z + 0.9));
    W.createCollider(R.ColliderDesc.cuboid(0.3, 1.2, 0.08), body);
    const m = new T.Mesh(new T.BoxGeometry(0.6, 2.4, 0.16), new T.MeshStandardMaterial({ color: 0x777777 }));
    m.position.set(P.position.x + 0.15, y + 1.2, P.position.z + 0.9);
    g.scene.add(m);
    xh.postParts = { body, m };
  };
  xh.unpost = () => {
    if (!xh.postParts) return;
    W.removeRigidBody(xh.postParts.body);
    g.scene.remove(xh.postParts.m);
    xh.postParts = null;
  };
  xh.fire = async () => {
    g.combatInput.fireOnce = true;
    await frames(4);
    const el = document.querySelector('.ps-hitm');
    return el ? el.className : null;
  };
  return 1;
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 460 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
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
        60000,
      ),
    );
  console.log('setup', await ev(`__xh.setup(${X}, ${Z})`));
  console.log('on target', JSON.stringify(await ev('__xh.aim()')));
  await b.screenshot(`${OUT}/xhair_on_target.png`);
  await ev('__xh.post()');
  console.log('blocked', JSON.stringify(await ev('__xh.aim(40)')));
  await b.screenshot(`${OUT}/xhair_blocked.png`);
  await ev('__xh.unpost()');
  await ev('__xh.aim(40)');
  console.log('hit marker', await ev('__xh.fire()'));
  await b.screenshot(`${OUT}/xhair_headshot.png`);
  if (b.errors.length) {
    console.log('CONSOLE ERRORS', [...new Set(b.errors)].slice(0, 8));
  }
});

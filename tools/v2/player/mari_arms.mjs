// Mari's arm hang check (Nov 22; user: "when she's just walking her arms are way too wide and rounded out ... bent
// in the middle weirdly"). Idle, walk and run, each from the front and the side, for the given heroes, plus arm numbers
// over a gait cycle: upper-arm angle out from vertical, elbow bend, elbow bow (elbow out past the shoulder-hand line).
//   node tools/v2/player/mari_arms.mjs [--tag before] [--who mari,nico] [--port 5243] [--q '&x=1']
// -> docs/v2/shots/mari_arms_nov22/arms_<tag>.jpg, numbers on stdout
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
const WHO = String(o.who || 'mari').split(',');
const PORT = o.port || 5243;
const OUT = 'docs/v2/shots/mari_arms_nov22';
const TMP = `${OUT}/_tmp_${TAG}`;
fs.mkdirSync(TMP, { recursive: true });

function sheet(files, labels, out, cols) {
  const py = `
import sys, json
from PIL import Image, ImageDraw
files, labels, out, cols = json.loads(sys.argv[1])
w, h = 360, 480
ims = [Image.open(f).convert('RGB').resize((w, h)) for f in files]
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (w * cols, h * rows), (20, 20, 20))
d = ImageDraw.Draw(S)
for k, (im, lb) in enumerate(zip(ims, labels)):
    x, y = (k % cols) * w, (k // cols) * h
    S.paste(im, (x, y))
    d.rectangle([x, y, x + 7 * len(lb) + 10, y + 18], fill=(0, 0, 0))
    d.text((x + 5, y + 3), lb, fill=(255, 255, 255))
S.save(out, quality=86)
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
  const W = (window.__arms = {});
  W.frames = async (n) => { for (let i = 0; i < n; i++) await f(); };
  g.updaters.push(function armsInvulnerable() { P.health = Math.max(P.health || 0, P.maxHealth || 100); });
  try { g.wanted?.clear?.('test'); } catch (e) { /* */ }
  const B = (n) => g.playerCharacter.getBone(n);
  const v = (b) => b.getWorldPosition(new T.Vector3());
  const deg = (r) => (r * 180) / Math.PI;
  // one sample of both arms
  W.sample = () => {
    const h = P.heading, fwd = new T.Vector3(Math.sin(h), 0, Math.cos(h));
    const left = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), fwd).normalize();
    const res = {};
    for (const s of ['Left', 'Right']) {
      const out = s === 'Left' ? left : left.clone().negate();
      const S = v(B(s + 'Arm')), E = v(B(s + 'ForeArm')), H = v(B(s + 'Hand'));
      const ua = E.clone().sub(S).normalize(), fa = H.clone().sub(E).normalize();
      const k = E.clone().sub(S).length() / (E.clone().sub(S).length() + H.clone().sub(E).length());
      const line = S.clone().lerp(H, k);
      res[s] = {
        upOut: deg(Math.atan2(ua.dot(out), -ua.y)),
        upFwd: deg(Math.atan2(ua.dot(fwd), -ua.y)),
        faOut: deg(Math.atan2(fa.dot(out), -fa.y)),
        bend: deg(Math.acos(Math.min(1, ua.dot(fa)))),
        bowCm: E.clone().sub(line).dot(out) * 100,
        handOutCm: H.clone().sub(v(B('Hips'))).dot(out) * 100,
        // the hand's sideways distance from the thigh's axis at its height (hip clipping check)
        handThighCm: (() => {
          const U = v(B(s + 'UpLeg')), K = v(B(s + 'Leg'));
          const t = Math.min(1, Math.max(0, (U.y - H.y) / Math.max(0.05, U.y - K.y)));
          return H.clone().sub(U.clone().lerp(K, t)).dot(out) * 100;
        })(),
      };
    }
    return res;
  };
  W.stats = async (n) => {
    const acc = {};
    for (let i = 0; i < n; i++) {
      const s = W.sample();
      for (const side in s) for (const k in s[side]) {
        const key = side[0] + '.' + k;
        (acc[key] = acc[key] || []).push(s[side][k]);
      }
      await f();
    }
    const r = {};
    for (const k in acc) {
      const a = acc[k];
      r[k] = [+(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), +Math.min(...a).toFixed(1), +Math.max(...a).toFixed(1)];
    }
    return r;
  };
  W.cam = (view) => {
    g.cameraOverride = (dt, cam) => {
      const h = P.heading, fx = Math.sin(h), fz = Math.cos(h);
      const c = new T.Vector3(P.position.x, P.position.y + 1.0, P.position.z);
      const p = view === 'front'
        ? c.clone().add(new T.Vector3(fx * 3.4, 0.15, fz * 3.4))
        : c.clone().add(new T.Vector3(-fz * 3.4, 0.15, fx * 3.4));
      cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(c);
      cam.fov = 40; cam.updateProjectionMatrix();
      return true;
    };
  };
  return 1;
})()`;

await withBrowser({ width: 600, height: 800, maxSeconds: 290 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1` + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 240);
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
    if (who !== 'nico') {
      await b.eval(
        `(() => { window.__sw = game.characters.switchTo('${who}', { instant: true }); return 1; })()`,
      );
      await b.waitFor(
        `!game.characters.busy && game.playerCharacter?.hero === '${who}'`,
        90,
      );
      await b.sleep(1500);
    }
    for (const mode of ['idle', 'walk', 'run']) {
      if (mode !== 'idle') await b.key('KeyW', true, 'w');
      if (mode === 'run') await b.key('ShiftLeft', true, 'Shift');
      await ev(`__arms.frames(${mode === 'idle' ? 90 : 50})`);
      const st = await ev('__arms.stats(40)');
      console.log(who, mode, JSON.stringify(st));
      for (const view of ['front', 'side']) {
        await ev(`(__arms.cam('${view}'), __arms.frames(4))`);
        const fl = `${TMP}/${who}_${mode}_${view}.png`;
        await b.screenshot(fl);
        files.push(fl);
        labels.push(`${TAG} ${who} ${mode} ${view}`);
      }
      await ev('(game.cameraOverride = null, 1)');
      if (mode === 'run') await b.key('ShiftLeft', false, 'Shift');
      if (mode !== 'idle') await b.key('KeyW', false, 'w');
      await ev('__arms.frames(40)');
    }
  }
  sheet(files, labels, `${OUT}/arms_${TAG}.jpg`, 6);
  console.log(
    'console errors',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 3),
  );
});
fs.rmSync(TMP, { recursive: true, force: true });

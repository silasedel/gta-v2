#!/usr/bin/env node
// Everglades nov20 shots: one boot, fixed or scripted cameras, a side-by-side sheet with the user's target per shot.
//   node tools/v2/everglades/nov20/shots.mjs --set a1 --spots tools/v2/everglades/nov20/spots.json [--only a,b] [--q "&x=1"]
// spot: { eye: [x, y, z], look: [x, y, z], at: [x, z] (player teleport), tod, fov, settle (ms), pre: "js" (runs after the
//         teleport, before streaming waits; may be async), post: "js" (after streaming), hidePlayer }
// -> docs/v2/shots/everglades_nov20/<set>_<id>.png and <set>_<id>_sheet.jpg (target left, game right)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { withBrowser, GAME_READY, startGame } from '../../browser.mjs';
const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) {
    const k = a[i].slice(2);
    o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
  }
const DIR = path.resolve('docs/v2/shots/everglades_nov20');
fs.mkdirSync(DIR, { recursive: true });
const SPOTS = JSON.parse(
  fs.readFileSync(o.spots || 'tools/v2/everglades/nov20/spots.json', 'utf8'),
);
const only = o.only
  ? String(o.only).split(',')
  : Object.keys(SPOTS).filter((k) => !SPOTS[k].skip);
const SET = o.set || 'a';
const rep = { set: SET, when: new Date().toISOString(), shots: {} };
await withBrowser(
  { width: +(o.w || 1600), height: +(o.h || 900), maxSeconds: +(o.max || 840) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
    const T0 = Date.now(),
      lg = (m) =>
        console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      600,
    );
    await startGame(b);
    lg('started');
    await b.eval(
      fs.readFileSync('tools/v2/everglades/nov20/helpers.js', 'utf8'),
    );
    await b.eval(`(() => { game.timeExternal = true; const st = document.createElement('style'); st.id = 'shotHide';
      st.textContent = 'body * { visibility: hidden !important; } canvas.gl-shot { visibility: visible !important; }';
      document.head.appendChild(st); game.renderer.domElement.classList.add('gl-shot'); return 1; })()`);
    for (const id of only) {
      const s = SPOTS[id];
      if (!s) continue;
      const setup = `(async () => { const s = ${JSON.stringify(s)}; const T = game.THREE;
        game.timeOfDay = s.tod ?? 11;
        if (game.weather?.set) { try { game.weather.set(s.weather || 'clear', { instant: true }); game.weather.hold?.(true); } catch (e) {} }
        const at = s.at || [s.eye[0], s.eye[2]];
        if (!s.keep) game.teleport(at[0], undefined, at[1], s.heading ?? 0);
        const eye = s.eye ? new T.Vector3(...s.eye) : null, look = s.look ? new T.Vector3(...s.look) : null;
        window.__shot = { eye, look, fov: s.fov || 55 };
        if (!s.keep) game.cameraOverride = (dt, cam) => { const S = window.__shot; if (!S.eye) return false; cam.position.copy(S.eye); cam.lookAt(S.look); if (cam.fov !== S.fov) { cam.fov = S.fov; cam.updateProjectionMatrix(); } return true; };
        if (s.hidePlayer !== false && game.playerCharacter?.setVisible) game.playerCharacter.setVisible(false);
        ${s.pre || ''}
        return 1; })()`;
      const r0 = await b.eval(setup).catch((e) => String(e).slice(0, 300));
      lg(id + ' set ' + (r0 === 1 ? '' : r0));
      for (let i = 0; i < 45; i++) {
        await b.sleep(1000);
        const ok = await b
          .eval(
            `(() => { const st = game.city?.streamer; const cs = game.vegetation?.countryside?.stats?.(); return (!st || st.pending() < 3) && (!cs || !cs.pending); })()`,
          )
          .catch(() => false);
        if (ok && i > 4) break;
      }
      if (s.post) {
        const r = await b
          .eval(
            `(async () => { const s = ${JSON.stringify(s)}; const T = game.THREE; ${s.post} })()`,
          )
          .catch((e) => String(e).slice(0, 300));
        console.log(id, 'post', typeof r === 'string' ? r : JSON.stringify(r));
        rep.shots[id] = { post: r };
      }
      await b.sleep(+(s.settle || o.settle || 2500));
      const perf = await b.eval(
        `new Promise((res) => { const ts = []; let last = performance.now(); const t0 = last; (function f() { const n = performance.now(); ts.push(n - last); last = n; if (n - t0 < 2000) requestAnimationFrame(f); else { ts.shift(); ts.sort((x, y) => x - y); const r = game.renderer.info.render; res({ avgMs: +(ts.reduce((x, y) => x + y, 0) / ts.length).toFixed(2), p95Ms: +ts[Math.floor(ts.length * 0.95)].toFixed(1), calls: r.calls, tris: r.triangles, gl: game.everglades?.stats?.() }); } })(); })`,
      );
      const png = path.join(DIR, `${SET}_${id}.png`);
      await b.screenshot(png);
      rep.shots[id] = { ...(rep.shots[id] || {}), perf };
      console.log(id, JSON.stringify(perf).slice(0, 400));
      if (s.sheet !== false) {
        try {
          execFileSync('python3', [
            'tools/v2/everglades/nov20/sheet.py',
            'docs/v2/plan/everglades_airboat_TARGET.webp',
            png,
            path.join(DIR, `${SET}_${id}_sheet.jpg`),
          ]);
        } catch (e) {
          console.log('sheet failed', String(e).slice(0, 200));
        }
      }
      if (s.after)
        await b.eval(`(async () => { ${s.after} })()`).catch(() => null);
    }
    const errs = [...new Set(b.errors.filter((e) => !/favicon/.test(e)))];
    if (errs.length) {
      rep.errors = errs.slice(0, 20);
      console.log('ERRORS', errs.slice(0, 8).join('\n'));
    }
  },
);
fs.mkdirSync('docs/v2/reports', { recursive: true });
fs.writeFileSync(
  `docs/v2/reports/everglades-nov20-${SET}.json`,
  JSON.stringify(rep, null, 1),
);

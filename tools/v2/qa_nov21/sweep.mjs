#!/usr/bin/env node
// QA sweep (Nov 21 overnight): one boot, then per area (downtown, Brickell, the Keys strip, an Everglades dock, a beach):
// day + night shots (player camera and a street-eye camera), the z-fight scan (game.zfight) from two still views,
// people / car placement, the float/sink audit (tools/v2/qa/tourPage.js scanArea), HUD overlaps, then a route drive
// with the normal follow camera (camera clipping and frame gaps sampled, shots every 20 s). --chase: a 2-star chase
// downtown. Console errors and warnings with their source.
//   perl -e 'alarm shift; exec @ARGV' 1700 node tools/v2/qa_nov21/sweep.mjs [--areas downtown,brickell] [--drive 60] [--chase]
// Output: docs/v2/shots/qa_nov21/*.jpg, docs/v2/reports/qa_nov21[-tag].json
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) {
    const k = a[i].slice(2);
    o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
  }
}
const SH = 'docs/v2/shots/qa_nov21';
fs.mkdirSync(SH, { recursive: true });
const OUT = `docs/v2/reports/qa_nov21${o.tag ? '-' + o.tag : ''}.json`;
const AREAS = {
  downtown: [407, -110],
  brickell: [0, 1760],
  keys: [-2783, 6600],
  glades: [-1677, -879.3, 3.1415], // Gator Gus Airboat Rides (src/world/everglades/camps.js PLACES)
  beach: [2745, -660],
};
const want = String(o.areas || Object.keys(AREAS).join(',')).split(',');
const DRIVE = +(o.drive || 60);
const rep = { when: new Date().toISOString(), areas: {}, console: [], log: [] };
const save = () => fs.writeFileSync(OUT, JSON.stringify(rep, null, 1));

await withBrowser(
  { width: 1600, height: 900, maxSeconds: +(o.max || 1650) },
  async (b) => {
    const T0 = Date.now();
    const log = (m) => {
      const s = `[${Math.round((Date.now() - T0) / 1000)}s] ${typeof m === 'string' ? m : JSON.stringify(m)}`;
      console.log(s.slice(0, 1500));
      rep.log.push(s.slice(0, 600));
    };
    const con = new Map();
    let phase = 'boot';
    b.on((m, p) => {
      let lvl;
      let text;
      let url = '';
      if (
        m === 'Runtime.consoleAPICalled' &&
        (p.type === 'error' || p.type === 'warning')
      ) {
        lvl = p.type;
        text = (p.args || [])
          .map((x) => x.value ?? x.description ?? '')
          .join(' ');
        const f = p.stackTrace?.callFrames?.[0];
        if (f)
          url = `${f.url.replace(/^https?:\/\/[^/]+\//, '').split('?')[0]}:${f.lineNumber + 1}`;
      } else if (m === 'Runtime.exceptionThrown') {
        lvl = 'exception';
        const d = p.exceptionDetails;
        text = d.exception?.description || d.text;
        const f = d.stackTrace?.callFrames?.[0];
        if (f)
          url = `${f.url.replace(/^https?:\/\/[^/]+\//, '').split('?')[0]}:${f.lineNumber + 1}`;
      } else return;
      const k = lvl + '|' + String(text).slice(0, 160) + '|' + url;
      const e = con.get(k);
      if (e) e.n++;
      else
        con.set(k, { lvl, text: String(text).slice(0, 400), url, n: 1, phase });
    });
    const J = async (expr, ms = 120000) => {
      const v = await b
        .eval(expr, ms)
        .catch((e) => JSON.stringify({ evalError: String(e).slice(0, 300) }));
      try {
        return typeof v === 'string' ? JSON.parse(v) : v;
      } catch (e) {
        return v;
      }
    };
    const shot = async (name) => {
      const f = `${SH}/${name}.jpg`;
      await b.screenshot(f, { format: 'jpeg', quality: 82 });
      return f;
    };
    const settle = async (maxS = 25) => {
      for (let i = 0; i < maxS; i++) {
        const n = await b
          .eval('(game.city?.streamer?.pending?.() ?? 0)')
          .catch(() => 0);
        if (n < 3) break;
        await b.sleep(1000);
      }
    };

    await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    log('ready');
    await startGame(b);
    log('started');
    await b.eval(fs.readFileSync('tools/v2/qa/tourPage.js', 'utf8'));
    await b.eval(fs.readFileSync('tools/v2/qa_nov21/page.js', 'utf8'));
    await b.eval(
      `(() => { game.timeExternal = true; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); return 1; })()`,
    );
    rep.boot = await J(
      `JSON.stringify({ lists: Object.keys(game).filter((k) => /ped|people|char|npc|vehicle/i.test(k)), chars: __qn.characters().length, cars: __qn.vehicles().length })`,
    );
    log(rep.boot);
    // the 737 MAX GLBs had a texture slot without an image (GLTFLoader failed the whole model)
    rep.airliner = await J(
      `(async () => { const M = await import('/src/world/airport/models.js'); const a = await M.loadModel('airport/airliner_737max'); const b = await M.loadModel('airport/airliner_737max_lod1'); return JSON.stringify({ full: !!a, lod1: !!b }); })()`,
    );
    log({ airliner: rep.airliner });

    for (const name of want) {
      const c = AREAS[name];
      if (!c) continue;
      phase = name;
      const A = (rep.areas[name] = {});
      try {
        // c[2]: a heading = stand exactly there (the Everglades dock), else the sidewalk of the nearest road
        const sp =
          c.length > 2
            ? { x: c[0], z: c[1], h: c[2] }
            : await J(`JSON.stringify(__qa.sidewalkNear(${c[0]}, ${c[1]}))`);
        A.spot = sp;
        await J(
          `(async () => { game.timeOfDay = 11.5; game.cameraOverride = null; return JSON.stringify(await __qa.goArea(${sp.x}, ${sp.z}, ${sp.h || 0}, 45)); })()`,
          90000,
        );
        await settle();
        await b.sleep(4000);
        // day, player camera
        await b
          .eval(
            `(() => { game.cameraYaw = ${(sp.h || 0) + Math.PI}; return 1; })()`,
          )
          .catch(() => 0);
        await b.sleep(1500);
        log(name + ' day tp ' + (await shot(`${name}_day_player`)));
        A.hudDay = await J('JSON.stringify(__qn.hud())');
        A.camDay = await J('JSON.stringify(__qn.camClip())');
        A.people = await J('JSON.stringify(__qn.people(60))');
        A.cars = await J('JSON.stringify(__qn.cars(120))');
        log({
          people: A.people.n,
          float: A.people.float?.length,
          sink: A.people.sink?.length,
          inWall: A.people.inWall?.length,
          cars: A.cars.n,
          overlap: A.cars.overlap?.length,
          air: A.cars.air?.length,
          sunk: A.cars.sunk?.length,
        });
        // street-eye and down-angle views: shot + z-fight scan
        const views = {
          eye: `[P.x, P.y + 1.7, P.z], [P.x + Math.sin(h) * 30, P.y + 1.0, P.z + Math.cos(h) * 30]`,
          down: `[P.x - Math.sin(h) * 3, P.y + 7, P.z - Math.cos(h) * 3], [P.x + Math.sin(h) * 9, P.y, P.z + Math.cos(h) * 9]`,
        };
        A.zf = {};
        for (const [vk, ve] of Object.entries(views)) {
          await b.eval(
            `(() => { const P = game.player.position.clone(), h = ${sp.h || 0}; const E = ${ve.split('], [')[0]}], L = [${ve.split('], [')[1]}; game.cameraOverride = (dt, cam) => { cam.position.set(...E); cam.lookAt(...L); return true; }; return 1; })()`,
          );
          await b.sleep(2500);
          log(name + ' ' + vk + ' ' + (await shot(`${name}_day_${vk}`)));
          const r = await J(
            `game.zfight({ scale: 0.5 }).then((x) => { window.__zfo = x.overlay; delete x.overlay; return JSON.stringify(x); })`,
            90000,
          );
          if (r && r.flagged > 40) {
            const url = await b.eval('window.__zfo || ""');
            if (url)
              fs.writeFileSync(
                `${SH}/${name}_zf_${vk}.png`,
                Buffer.from(url.split(',')[1], 'base64'),
              );
          }
          A.zf[vk] =
            r && r.pairs
              ? { flagged: r.flagged, pct: r.pct, pairs: r.pairs.slice(0, 10) }
              : r;
          log(
            `${name} zfight ${vk}: ${r?.flagged} px ` +
              JSON.stringify(
                (r?.pairs || [])
                  .slice(0, 5)
                  .map((p) => `${p.px} ${p.a} <-> ${p.b}`),
              ),
          );
        }
        await b.eval('(() => { game.cameraOverride = null; return 1; })()');
        // ground layers within 4 cm of each other (z-fight candidates) and instanced props standing on the carriageway
        A.layers = await J(
          `(async () => { const M = await import('/src/world/ground/layerAudit.js'); const L = M.layerScan(game, { x: ${sp.x}, z: ${sp.z}, r: 30, step: 1.5 }); const R = M.onRoad(game, { x: ${sp.x}, z: ${sp.z}, r: 45 }); return JSON.stringify({ pairs: L.pairs, samples: L.samples, onRoad: R }); })()`,
          90000,
        );
        log(
          `${name} layers ` +
            JSON.stringify(A.layers?.pairs) +
            ' onRoad ' +
            A.layers?.onRoad?.n,
        );
        // float / sink / hitbox scan (props, trees, signs)
        const scan = await J(
          `JSON.stringify(__qa.scanArea(${sp.x}, ${sp.z}, 45, 18))`,
          200000,
        );
        A.scan = {
          counts: scan.counts,
          float: (scan.float || []).slice(0, 12),
          sink: (scan.sink || []).slice(0, 12),
          floatChecked: scan.floatChecked,
          hitbox: (scan.hitbox || []).filter((h) => h.pen > 0.25).slice(0, 10),
        };
        log(
          `${name} scan: float ${scan.float?.length} sink ${scan.sink?.length} badHitbox ${A.scan.hitbox.length}`,
        );
        // drive
        await b.eval('__qn.gapsStart()');
        A.drive = {
          start: await J(
            `(async () => JSON.stringify(await __qn.driveStart(${name === 'glades' ? 16 : 18}, ${DRIVE})))()`,
          ),
        };
        log(name + ' drive ' + JSON.stringify(A.drive.start));
        A.drive.clip = [];
        const t0 = Date.now();
        let k = 0;
        while (Date.now() - t0 < DRIVE * 1000) {
          await b.sleep(2000);
          const cc = await J('JSON.stringify(__qn.camClip())');
          const st = await J(
            `JSON.stringify({ P: [game.player.position.x, game.player.position.y, game.player.position.z].map((x) => Math.round(x * 10) / 10), inV: !!game.player.state.inVehicle, hp: Math.round(game.player.health ?? game.player.hp ?? -1), wanted: game.wanted?.level, d: __qn.driving(), car: window.__qv ? (() => { const t = window.__qv.body.translation(); return [Math.round(t.x), Math.round(t.y * 10) / 10, Math.round(t.z)]; })() : null, money: game.wallet?.cash ?? game.wallet?.balance ?? null })`,
          );
          (A.drive.track ||= []).push(st);
          if (cc?.clip)
            A.drive.clip.push({
              t: Math.round((Date.now() - t0) / 1000),
              ...cc,
              at: (await J('JSON.stringify(__qn.driving())'))?.at,
            });
          if (Date.now() - t0 > [5000, 25000, 45000][k] && k < 3) {
            log(name + ' drive shot ' + (await shot(`${name}_drive_${k}`)));
            k++;
          }
        }
        A.drive.carsEnd = await J('JSON.stringify(__qn.cars(120))');
        A.drive.stop = await J('JSON.stringify(__qn.driveStop())');
        A.drive.gaps = await J('JSON.stringify(__qn.gapsStop())');
        log(
          name +
            ' drive done ' +
            JSON.stringify({
              clip: A.drive.clip.length,
              gaps: A.drive.gaps,
              overlap: A.drive.carsEnd?.overlap?.length,
            }),
        );
        await b.eval(
          '(() => { try { game.exitVehicle(); } catch (e) {} return 1; })()',
        );
        await b.sleep(1500);
        // night at the same spot
        await J(
          `(async () => { game.timeOfDay = 22; return JSON.stringify(await __qa.goArea(${sp.x}, ${sp.z}, ${sp.h || 0}, 30)); })()`,
          60000,
        );
        await settle(15);
        await b.sleep(4000);
        await b
          .eval(
            `(() => { game.cameraYaw = ${(sp.h || 0) + Math.PI}; return 1; })()`,
          )
          .catch(() => 0);
        await b.sleep(1500);
        log(name + ' night ' + (await shot(`${name}_night_player`)));
        await b.eval(
          `(() => { const P = game.player.position.clone(), h = ${sp.h || 0}; game.cameraOverride = (dt, cam) => { cam.position.set(P.x, P.y + 1.7, P.z); cam.lookAt(P.x + Math.sin(h) * 30, P.y + 1.0, P.z + Math.cos(h) * 30); return true; }; return 1; })()`,
        );
        await b.sleep(2500);
        log(name + ' night eye ' + (await shot(`${name}_night_eye`)));
        await b.eval('(() => { game.cameraOverride = null; return 1; })()');
        A.hudNight = await J('JSON.stringify(__qn.hud())');
      } catch (e) {
        A.err = String(e).slice(0, 300);
        log(name + ' ERROR ' + A.err);
      }
      save();
    }

    if (o.chase) {
      phase = 'chase';
      const C = (rep.chase = {});
      try {
        const sp = await J(`JSON.stringify(__qa.sidewalkNear(407, -110))`);
        await J(
          `(async () => { game.timeOfDay = 16; return JSON.stringify(await __qa.goArea(${sp.x}, ${sp.z}, ${sp.h || 0}, 40)); })()`,
          90000,
        );
        await settle();
        C.start = await J(
          `(async () => JSON.stringify(await __qn.driveStart(15, 70)))()`,
        );
        await b.sleep(1500);
        C.set = await J(
          `(() => { const P = game.player.position; game.wanted.set(2, { x: P.x, y: P.y, z: P.z }); return JSON.stringify({ level: game.wanted.level, phase: game.wanted.phase }); })()`,
        );
        log('chase ' + JSON.stringify(C));
        C.samples = [];
        for (let i = 0; i < 6; i++) {
          await b.sleep(10000);
          const s = await J(
            `JSON.stringify({ P: [game.player.position.x, game.player.position.z].map(Math.round), inV: !!game.player.state.inVehicle, d: __qn.driving(), level: game.wanted.level, phase: game.wanted.phase, cars: __qn.cars(80), clip: __qn.camClip(), cops: (game.police?.units || game.police?.list || []).length })`,
          );
          C.samples.push({
            t: (i + 1) * 10,
            P: s.P,
            inV: s.inV,
            d: s.d,
            level: s.level,
            phase: s.phase,
            cops: s.cops,
            overlap: s.cars?.overlap,
            air: s.cars?.air,
            clip: s.clip?.clip,
          });
          log(
            `chase ${(i + 1) * 10}s ` +
              (await shot(`chase_${i}`)) +
              ' ' +
              JSON.stringify(C.samples[i]).slice(0, 400),
          );
        }
        C.hud = await J('JSON.stringify(__qn.hud())');
        await J('JSON.stringify(__qn.driveStop())');
        await b.sleep(3000);
        log('chase stopped ' + (await shot('chase_stopped')));
        C.hudStopped = await J('JSON.stringify(__qn.hud())');
      } catch (e) {
        C.err = String(e).slice(0, 300);
        log('chase ERROR ' + C.err);
      }
    }
    rep.console = [...con.values()].sort((x, y) => y.n - x.n).slice(0, 80);
    log(
      `console: ${rep.console.length} distinct (${rep.console.filter((x) => x.lvl !== 'warning').length} errors/exceptions)`,
    );
    save();
  },
);
save();

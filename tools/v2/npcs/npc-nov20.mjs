#!/usr/bin/env node
// NPC behavior audit (Nov 20, user feedback "npc_group_keys"): per site, after the street has filled,
//   census   look classes and roles of everybody seen (near peds + far crowd), the area type, misfits
//   groups   size, social-type mix, member spacing, facing the group center, simultaneous talkers
//   walk     share of walking time on carriageways / in fields, overlap pairs (game.people.walkAudit)
//   slide    near tier: planted-foot speed (m/s) and its share of the body speed, crowd tier: cycle stride / speed
//   cost     ped logic ms per frame (game.perf.sysAvg.peds + game.people.ms) and JS heap growth per update call
// plus a group shot and a short frame sequence of a walker per site.
//   node tools/v2/npcs/npc-nov20.mjs --tag before [--only downtown,keys] [--q "&pedsmart=1"] [--shots 0]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
import { SLIDE_PROBE } from './slideProbe.mjs';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const TAG = opt.tag || 'run';
const Q = opt.q ?? '';
const SETTLE = Number(opt.settle ?? 22);
const SHOTS = opt.shots !== '0';
const OUT = 'docs/v2/shots/npcs_nov20';
fs.mkdirSync(OUT, { recursive: true });

const SITES = [
  { name: 'downtown', x: 407, z: -110, tod: 12 },
  { name: 'brickell', x: 0, z: 1760, tod: 12 },
  { name: 'keys', x: -1100, z: 5550, tod: 12 },
  { name: 'beach', x: 2398, z: 660, tod: 13 },
  { name: 'everglades', x: -1700, z: -860, tod: 12, road: true },
].filter((s) => !opt.only || String(opt.only).split(',').includes(s.name));

// in-page collector: window.__na
const COLLECT = `(() => {
  const SOC = { business: 'smart', evening: 'smart', tourist: 'beach', beach: 'beach', swim: 'beach',
    casual: 'easy', sport: 'easy', rugged: 'rural', redneck: 'rural', worker: 'work', staff: 'work',
    street: 'street', gang: 'street', uniform: 'uniform' };
  const REDNECK = /hunter|farmer|poacher/;
  const cast = game.npc?.cast;
  const lookOf = (m) => (m ? (cast?.lookOf ? cast.lookOf(m) : m.look) : null);
  const S = { seen: new Map(), cx: 0, cz: 0 };
  function census() {
    const one = (key, m, x, z) => {
      if (!m || Math.hypot(x - S.cx, z - S.cz) > 160 || S.seen.has(key)) return;
      const area = cast?.areaAt?.({ x, y: 0, z }) || '?';
      S.seen.set(key, { look: lookOf(m), role: m.role || '', id: m.id, area });
    };
    for (const w of game.people?.crowd?.list || []) {
      if (w.gone || w.leaving) continue;
      one('c' + w.i + ':' + (w.look?.personId || ''), w.look?.personMeta, w.pos.x, w.pos.z);
    }
    for (const p of game.peds?.list || []) {
      if (!p.active || p.dead || p.venue || !p.char?.personMeta) continue;
      one('p' + p.id + ':' + p.char.personMeta.id, p.char.personMeta, p.pos.x, p.pos.z);
    }
  }
  // standing groups of both tiers: near groups from game.peds.groups, crowd groups by their shared group record
  // (w.grp, Nov 20) or, before that existed, by clustering still crowd people with a talking pose within 2.6 m
  function groups() {
    const out = [];
    const add = (members, tier) => {
      if (members.length < 2) return;
      let cx = 0, cz = 0;
      for (const m of members) { cx += m.x; cz += m.z; }
      cx /= members.length; cz /= members.length;
      if (Math.hypot(cx - S.cx, cz - S.cz) > 140) return;
      const socs = new Set(members.map((m) => SOC[m.look] || 'easy'));
      let nn = 0, face = 0;
      for (const a of members) {
        let best = 1e9;
        for (const b of members) if (a !== b) best = Math.min(best, Math.hypot(a.x - b.x, a.z - b.z));
        nn += best;
        const want = Math.atan2(cx - a.x, cz - a.z);
        let d = Math.abs(want - a.h) % (Math.PI * 2);
        if (d > Math.PI) d = Math.PI * 2 - d;
        if (d < Math.PI / 4) face++;
      }
      out.push({ tier, n: members.length, socs: [...socs], mixed: socs.size > 1,
        looks: members.map((m) => m.look), nn: +(nn / members.length).toFixed(2),
        facing: +(face / members.length).toFixed(2), talking: members.filter((m) => m.talk).length,
        x: Math.round(cx), z: Math.round(cz) });
    };
    for (const g of game.peds?.groups || []) {
      if (!g.talk || !g.members?.length) continue;
      add(g.members.filter((p) => p.active && !p.dead).map((p) => ({
        x: p.pos.x, z: p.pos.z, h: p.heading ?? p.root?.rotation.y ?? 0,
        look: lookOf(p.char?.personMeta), talk: p.idleStyle === 'talk' })), 'near');
    }
    const TALKP = new Set([6, 28]);
    const crowd = (game.people?.crowd?.list || []).filter((w) => w.still && !w.leaving && !w.gone && !w.lounger && !w.spotKey);
    const byG = new Map();
    const loose = [];
    for (const w of crowd) {
      if (w.grp) { if (!byG.has(w.grp)) byG.set(w.grp, []); byG.get(w.grp).push(w); }
      else if (w.pose !== undefined) loose.push(w);
    }
    const used = new Set();
    for (const w of loose) {
      if (used.has(w)) continue;
      const cl = [w]; used.add(w);
      for (let k = 0; k < cl.length; k++)
        for (const o of loose) if (!used.has(o) && Math.hypot(o.pos.x - cl[k].pos.x, o.pos.z - cl[k].pos.z) < 2.6) { used.add(o); cl.push(o); }
      if (cl.length > 1) byG.set(cl, cl);
    }
    for (const L of byG.values())
      add(L.map((w) => ({ x: w.pos.x, z: w.pos.z, h: w.heading, look: lookOf(w.look?.personMeta),
        talk: TALKP.has(w.pose) })), 'crowd');
    return out;
  }
  // near tier foot slide: the lower foot of a walking person is the planted one; its horizontal speed while it stays
  // the lower foot is the slide. Sampled every animation frame for people within 25 m of the camera.
  const SL = { on: false, sum: 0, n: 0, body: 0, rows: new Map() };
  const V = game.player.position.constructor;
  const fa = new V(), fb = new V();
  function slideFrame(t) {
    if (!SL.on) return;
    const cam = game.camera.position;
    for (const p of game.peds?.list || []) {
      if (!p.active || p.dead || p.state !== 'walk' || !p.char?.getBone) continue;
      if (Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) > 25) continue;
      const L = p.char.getBone('LeftFoot'), R = p.char.getBone('RightFoot');
      if (!L || !R) continue;
      L.getWorldPosition(fa); R.getWorldPosition(fb);
      const low = fa.y < fb.y - 0.03 ? 'L' : fb.y < fa.y - 0.03 ? 'R' : null;
      const f = low === 'L' ? fa : fb;
      const r = SL.rows.get(p);
      if (r && low && r.low === low && t - r.t < 60) {
        const dt = (t - r.t) / 1000;
        const fv = Math.hypot(f.x - r.x, f.z - r.z) / dt;
        const bv = Math.hypot(p.pos.x - r.px, p.pos.z - r.pz) / dt;
        if (bv > 0.4 && bv < 3) { SL.sum += fv; SL.body += bv; SL.n++; }
      }
      SL.rows.set(p, { low, t, x: f.x, z: f.z, px: p.pos.x, pz: p.pos.z });
    }
    requestAnimationFrame(slideFrame);
  }
  // crowd tier: cycle stride x cycle rate vs the walker's speed (farCrowd debug accessor when present)
  function crowdSlide() {
    const impl = game.people?.crowd?.impl;
    if (!impl?.footSpeed) return null;
    let s = 0, n = 0, worst = 0;
    for (const w of game.people.crowd.list) {
      if (w.still || w.leaving || w.gone || w.lounger || !(w.v > 0.4)) continue;
      const fv = impl.footSpeed(w.i);
      if (!(fv > 0)) continue;
      const e = Math.abs(fv / w.v - 1);
      s += e; n++; worst = Math.max(worst, e);
    }
    return n ? { n, meanErr: +(s / n).toFixed(3), worstErr: +worst.toFixed(3) } : null;
  }
  // per-call JS heap growth of the ped updates (needs --enable-precise-memory-info); calls with a GC in them are skipped
  const AL = { on: false, peds: [0, 0, 0], people: [0, 0, 0] };
  function wrapAlloc() {
    if (!performance.memory || AL.wrapped) return;
    AL.wrapped = true;
    const P = game.peds, orig = P.update;
    P.update = function (dt) {
      if (!AL.on) return orig.call(this, dt);
      const m0 = performance.memory.usedJSHeapSize;
      const r = orig.call(this, dt);
      const d = performance.memory.usedJSHeapSize - m0;
      if (d >= 0) { AL.peds[0] += d; AL.peds[1]++; } else AL.peds[2]++;
      return r;
    };
    const U = game.updaters || [];
    const i = U.findIndex((f) => /updateCrowd/.test(String(f)));
    if (i >= 0) {
      const f0 = U[i];
      U[i] = (dt) => {
        if (!AL.on) return f0(dt);
        const m0 = performance.memory.usedJSHeapSize;
        const r = f0(dt);
        const d = performance.memory.usedJSHeapSize - m0;
        if (d >= 0) { AL.people[0] += d; AL.people[1]++; } else AL.people[2]++;
        return r;
      };
    }
  }
  window.__na = {
    begin(cx, cz) { S.cx = cx; S.cz = cz; S.seen.clear(); },
    census,
    groups,
    // near tier: the round-3 probe (tools/v2/npcs/slideProbe.mjs) unless ?oldslide; the old rAF probe is kept for A/B
    slideStart() {
      if (window.__slide && !window.__oldSlide) return window.__slide.start(25);
      SL.on = true; SL.sum = 0; SL.n = 0; SL.body = 0; SL.rows.clear(); requestAnimationFrame(slideFrame);
    },
    slideStop() {
      if (window.__slide && !window.__oldSlide) return { near: window.__slide.stop(), crowd: crowdSlide() };
      SL.on = false;
      return { near: SL.n ? { n: SL.n, footMs: +(SL.sum / SL.n).toFixed(3), shareOfBody: +(SL.sum / SL.body).toFixed(3) } : null,
        crowd: crowdSlide() };
    },
    allocStart() { wrapAlloc(); AL.peds = [0, 0, 0]; AL.people = [0, 0, 0]; AL.on = true; },
    allocStop() {
      AL.on = false;
      const per = (a) => ({ calls: a[1], gcSkipped: a[2], bytesPerCall: a[1] ? Math.round(a[0] / a[1]) : null });
      return { precise: !!performance.memory, peds: per(AL.peds), people: per(AL.people) };
    },
    report() {
      const looks = {}, areas = {}, misfit = [];
      for (const r of S.seen.values()) {
        const lk = r.look === 'rugged' && REDNECK.test(r.role) ? 'rugged(' + r.role + ')' : r.look;
        looks[lk] = (looks[lk] || 0) + 1;
        areas[r.area] = (areas[r.area] || 0) + 1;
        const bad =
          (r.look === 'business' && /keys|rural|beach/.test(r.area)) ||
          (r.look === 'rugged' && REDNECK.test(r.role) && r.area !== 'rural') ||
          (r.look === 'rugged' && /upscale|urban|beach|suburb/.test(r.area)) ||
          ((r.look === 'swim' || r.look === 'beach') && /upscale|rural/.test(r.area));
        if (bad) misfit.push(r.id + ':' + r.look + ':' + r.role + '@' + r.area);
      }
      return { people: S.seen.size, areas, looks, misfits: misfit.length, misfitList: misfit.slice(0, 12) };
    },
  };
  return 1;
})()`;

const results = { tag: TAG, q: Q, at: new Date().toISOString(), sites: {} };
await withBrowser(
  {
    width: 1280,
    height: 720,
    maxSeconds: Number(opt.max ?? 820),
    extraArgs: ['--enable-precise-memory-info'],
  },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + Q);
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    if (!(await startGame(b))) console.log('WARN: title did not close');
    await b.eval(
      `(() => { const t = document.getElementById('title'); if (t) t.style.display = 'none'; game.timeExternal = true; return 1; })()`,
    );
    await b.eval(SLIDE_PROBE);
    await b.eval(COLLECT);
    for (const s of SITES) {
      const at =
        await b.eval(`(() => { game.cameraOverride = null; game.timeOfDay = ${s.tod};
        const c = game.city; let q = null;
        // no sidewalks in the glades: stand on dry land 6 m beside the nearest road
        if (${!!s.road}) {
          const e = c.roadGraph.nearestEdge(${s.x}, ${s.z});
          if (e) for (const side of [6, -6, 9, -9]) {
            const x = e.point.x - e.dir.z * side, z = e.point.z + e.dir.x * side;
            if (!q && !c.isWater(x, z)) q = { x, z };
          }
        }
        for (let r = 30; r <= 480 && !q; r *= 2) for (let k = 0; k < 14 && !q; k++) {
          const p = c.randomSidewalkPoint?.({ x: ${s.x}, y: 0, z: ${s.z} }, r);
          if (p && Number.isFinite(p.x) && !c.isWater(p.x, p.z)) q = p;
        }
        q = q || { x: ${s.x}, z: ${s.z} };
        game.teleport(q.x, undefined, q.z, 0);
        return JSON.stringify({ x: Math.round(q.x), z: Math.round(q.z), zone: c.zoneAt(q.x, q.z), district: c.districtAt?.(q.x, q.z) }); })()`);
      console.log(s.name, 'at', at);
      const A = JSON.parse(at);
      await b.sleep(5000);
      for (let i = 0; i < 30; i++) {
        const q = await b.eval('(game.city?.streamer?.pending?.() ?? 0)');
        if (q < 3) break;
        await b.sleep(1000);
      }
      await b.sleep(SETTLE * 1000);
      await b.eval(
        `(__na.begin(${A.x}, ${A.z}), game.people.walkAudit.start(), __na.slideStart(), __na.allocStart(), 1)`,
      );
      const ms = [];
      const groupsSeen = [];
      for (let k = 0; k < 6; k++) {
        await b.sleep(2000);
        const r = JSON.parse(
          await b.eval(
            `JSON.stringify((() => { __na.census(); const a = game.perf?.sysAvg || {}; return { peds: a.peds || 0, people: game.people?.ms || 0, fps: game.perf?.fps || 0 }; })())`,
          ),
        );
        ms.push(r);
        if (k === 2 || k === 5)
          groupsSeen.push(
            ...JSON.parse(await b.eval('JSON.stringify(__na.groups())')),
          );
      }
      const walk = JSON.parse(
        await b.eval('JSON.stringify(game.people.walkAudit.stop())'),
      );
      delete walk.bad;
      const slide = JSON.parse(
        await b.eval('JSON.stringify(__na.slideStop())'),
      );
      const alloc = JSON.parse(
        await b.eval('JSON.stringify(__na.allocStop())'),
      );
      const census = JSON.parse(await b.eval('JSON.stringify(__na.report())'));
      // groups: dedupe the two samples by position
      const gm = new Map();
      for (const g of groupsSeen)
        gm.set(g.tier + Math.round(g.x / 3) + ':' + Math.round(g.z / 3), g);
      const G = [...gm.values()];
      const avg = (k) =>
        +(ms.reduce((s2, m) => s2 + m[k], 0) / ms.length).toFixed(3);
      const groupStats = {
        groups: G.length,
        sizes: G.reduce((o, g) => ((o[g.n] = (o[g.n] || 0) + 1), o), {}),
        mixedPct: G.length
          ? Math.round((100 * G.filter((g) => g.mixed).length) / G.length)
          : null,
        meanSpacing: G.length
          ? +(G.reduce((s2, g) => s2 + g.nn, 0) / G.length).toFixed(2)
          : null,
        facingPct: G.length
          ? Math.round((100 * G.reduce((s2, g) => s2 + g.facing, 0)) / G.length)
          : null,
        allTalkingPct: G.length
          ? Math.round(
              (100 * G.filter((g) => g.talking >= g.n && g.n > 1).length) /
                G.length,
            )
          : null,
        list: G.map(
          (g) =>
            `${g.tier} ${g.n} [${g.looks.join(',')}] sp ${g.nn} face ${g.facing} talk ${g.talking}`,
        ),
      };
      const peopleNow = JSON.parse(
        await b.eval(
          `JSON.stringify({ near: game.peds.list.filter((p) => p.active).length, crowd: game.people.crowd.count })`,
        ),
      );
      results.sites[s.name] = {
        at: A,
        live: peopleNow,
        census,
        groups: groupStats,
        walk,
        slide,
        cost: { pedsMs: avg('peds'), peopleMs: avg('people'), fps: avg('fps') },
        alloc,
      };
      console.log(
        s.name,
        JSON.stringify(results.sites[s.name], null, 0).slice(0, 1600),
      );
      if (SHOTS) {
        // group shot: the biggest standing group (either tier) seen from 4.5 m, eye height
        const gs = await b.eval(`(() => {
          const G = __na.groups().sort((a, b) => b.n - a.n);
          const g = G[0];
          if (!g) return 'none';
          const y = game.city.groundHeightAt?.(g.x, g.z, 50) ?? 0;
          const a = Math.random() * Math.PI * 2;
          const cx = g.x + Math.sin(a) * 4.6, cz = g.z + Math.cos(a) * 4.6;
          game.cameraOverride = (dt, cam) => { cam.position.set(cx, y + 1.7, cz); cam.lookAt(g.x, y + 1.15, g.z); return true; };
          return g.tier + ' ' + g.n + ' ' + g.looks.join(','); })()`);
        console.log('  group shot', gs);
        if (gs !== 'none') {
          for (let f = 0; f < 4; f++) {
            await b.sleep(f ? 700 : 1500);
            await b.screenshot(`${OUT}/${TAG}_${s.name}_group_${f}.jpg`, {
              format: 'jpeg',
              quality: 82,
            });
          }
        }
        // a walker: camera follows beside the nearest near-tier walker, 4 frames
        const ws = await b.eval(`(() => {
          const cam = game.camera.position;
          const L = game.peds.list.filter((p) => p.active && !p.dead && p.state === 'walk' && p.char)
            .sort((a, b) => a.pos.distanceTo(game.player.position) - b.pos.distanceTo(game.player.position));
          const p = L[0];
          if (!p) return 'none';
          window.__wf = p;
          game.cameraOverride = (dt, cam) => { const t = window.__wf.pos; const h = window.__wf.heading ?? 0;
            const sx = Math.cos(h), sz = -Math.sin(h);
            cam.position.set(t.x + sx * 3.6 + Math.sin(h) * 1.2, t.y + 1.3, t.z + sz * 3.6 + Math.cos(h) * 1.2);
            cam.lookAt(t.x, t.y + 0.8, t.z); return true; };
          return p.char.personMeta?.id + ' ' + p.char.personMeta?.role; })()`);
        console.log('  walker', ws);
        if (ws !== 'none') {
          for (let f = 0; f < 4; f++) {
            await b.sleep(f ? 250 : 900);
            await b.screenshot(`${OUT}/${TAG}_${s.name}_walk_${f}.jpg`, {
              format: 'jpeg',
              quality: 82,
            });
          }
        }
        await b.eval('(game.cameraOverride = null, 1)');
      }
    }
    if (b.errors.length)
      console.log('ERRORS', [...new Set(b.errors)].slice(0, 20).join('\n'));
  },
);
fs.writeFileSync(
  `docs/v2/reports/npcs-nov20-${TAG}.json`,
  JSON.stringify(results, null, 1),
);
console.log('wrote', `docs/v2/reports/npcs-nov20-${TAG}.json`);

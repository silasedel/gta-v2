// Shared retail fixtures. Every fixture: fx(ctx, x, z, ry, opts) builds geometry into ctx.G (in its own frame), adds colliders
// (ctx.solid), bake occluders, contact shadows, lights, items (through the stock helpers), points of interest and interactables.
// Fixture families (ctx.fam) keep a store's hardware consistent while differing from store to store.
import * as THREE from 'three';
import { M4 } from '../kit/geo.js';
import { shelfRun, pegRun } from '../items/stock.js';
import { FIXTURES as LIGHT } from '../lighting.js';
import { libModel, modelParts, modelBox } from '../kit/models.js';

export const FAMILIES = {
  // maker families (provisional until design.families lands): shelf metal, upright, back panel, kick
  almond: {
    shelf: '#e6dfcc',
    upright: '#d8d0ba',
    back: ['pegboard', { c: [226, 216, 194] }],
    kick: '#6b665c',
    edge: '#c8c0aa',
  },
  white: {
    shelf: '#eef0f0',
    upright: '#e2e4e4',
    back: ['pegboard', { c: [236, 236, 232] }],
    kick: '#3a3d42',
    edge: '#d0d3d6',
  },
  black: {
    shelf: '#202226',
    upright: '#16171a',
    back: ['slatwall', { c: [44, 46, 50] }],
    kick: '#101113',
    edge: '#2e3136',
  },
  gray: {
    shelf: '#a9adb2',
    upright: '#8d9196',
    back: ['pegboard', { c: [180, 182, 184] }],
    kick: '#4a4d52',
    edge: '#8a8e93',
  },
  wood: {
    shelf: '#b98a56',
    upright: '#2a2c30',
    back: ['woodPanel', { c: [150, 108, 70] }],
    kick: '#2a2c30',
    edge: '#8a6238',
  },
};
export function family(ctx, name) {
  const f = FAMILIES[name] || FAMILIES.almond,
    M = ctx.M,
    w = ctx.profile.wear;
  return (ctx.fam = {
    name,
    shelf: M.flat(f.shelf, { rough: 0.5, metal: 0.25, wear: w }),
    upright: M.flat(f.upright, { rough: 0.5, metal: 0.3 }),
    back: M.surf(f.back[0], { ...f.back[1], wear: w }),
    kick: M.flat(f.kick, { rough: 0.7 }),
    edge: M.flat(f.edge, { rough: 0.4, metal: 0.3 }),
    steel: M.surf('steel', { wear: w }),
    dark: M.flat('#1a1b1e', { rough: 0.6 }),
    chrome: M.flat('#d9dcdf', { rough: 0.2, metal: 0.9 }),
  });
}

// Double-sided gondola. o: { l, h, levels, d (shelf depth per side), sides: [frontPlan, backPlan] where a plan is [[pids] per level, bottom first], ends: [planA, planB] end caps, sign }
export function gondola(...a) {
  const it = gondolaGen(...a);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
} // r7: run-to-end wrapper; builders yield* gondolaGen
export function* gondolaGen(ctx, x, z, ry, o = {}) {
  const { G } = ctx,
    F = ctx.fam,
    l = o.l || 3.6,
    h = o.h || 1.45,
    d = o.d || 0.4,
    levels = o.levels || 4,
    zone = 'gon' + ctx.pois.length;
  G.push(M4(x, 0, z, ry));
  try {
    G.boxB(F.back, 0, 0.14, 0, l, h - 0.14, 0.03);
    G.boxB(F.kick, 0, 0, 0, l, 0.14, 2 * d + 0.06);
    G.boxB(F.edge, 0, h, 0, l + 0.04, 0.03, 0.06);
    for (
      let u = -l / 2;
      u <= l / 2 + 0.01;
      u += l / Math.max(1, Math.round(l / 1.22))
    )
      G.boxB(F.upright, u, 0, 0, 0.035, h + 0.02, 0.07);
    for (const s of [1, -1]) {
      const plan = o.sides?.[s > 0 ? 0 : 1];
      G.push(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI));
      for (let k = 0; k < levels; k++) {
        const y = 0.14 + (k * (h - 0.3)) / levels + (k ? 0.02 : 0),
          dd = k === 0 ? d + 0.02 : d - 0.03 * k * 0;
        G.box(F.shelf, 0, y - 0.012, 0.015 + dd / 2, l - 0.01, 0.024, dd);
        G.box(F.edge, 0, y - 0.018, 0.015 + dd + 0.004, l - 0.01, 0.036, 0.008);
        rail(ctx, 0, y - 0.018, 0.015 + dd + 0.0085, l - 0.02);
        if (plan?.[k])
          shelfRun(
            ctx,
            -l / 2 + 0.03,
            l / 2 - 0.03,
            y,
            0.015 + dd,
            dd - 0.02,
            plan[k],
            {
              zone,
              start: k * 3,
              shade: 0.04 * (levels - 1 - k),
              rows: typeof o.rows === 'function' ? o.rows(k) : o.rows,
              block: o.block,
            },
          );
      }
      ctx.poi(
        'browse',
        R(ctx).range(-l / 2 + 0.5, l / 2 - 0.5),
        d + 0.62,
        Math.PI,
        { zone },
      );
      ctx.poi(
        'restock',
        R(ctx).range(-l / 2 + 0.5, l / 2 - 0.5),
        d + 0.55,
        Math.PI,
        { zone },
      );
      G.pop();
      yield;
    }
    ctx.solid(-l / 2, 0, -d - 0.03, l / 2, h, d + 0.03);
    ctx.shadow(0, 0, l + 0.3, 2 * d + 0.5);
    // end caps: short shelves or a peg panel facing down the aisle
    for (const e of [1, -1]) {
      const plan = o.ends?.[e > 0 ? 0 : 1];
      if (!plan) continue;
      G.push(
        new THREE.Matrix4()
          .makeTranslation(e * (l / 2 + 0.02), 0, 0)
          .multiply(new THREE.Matrix4().makeRotationY((e * Math.PI) / 2)),
      );
      const w = 2 * d + 0.04;
      G.boxB(F.back, 0, 0.14, 0, w, h - 0.14, 0.03);
      G.boxB(F.kick, 0, 0, 0.16, w, 0.14, 0.34);
      if (plan.pegs)
        pegRun(
          ctx,
          -w / 2 + 0.02,
          w / 2 - 0.02,
          0.3,
          h - 0.02,
          0.015,
          plan.pegs,
          { zone },
        );
      else
        for (let k = 0; k < 4; k++) {
          const y = 0.14 + (k * (h - 0.3)) / 4;
          G.box(F.shelf, 0, y - 0.012, 0.17, w, 0.024, 0.32);
          G.box(F.edge, 0, y - 0.018, 0.334, w, 0.036, 0.008);
          if (plan[k])
            shelfRun(ctx, -w / 2 + 0.01, w / 2 - 0.01, y, 0.33, 0.3, plan[k], {
              zone,
              block: 0.4,
            });
        }
      if (plan.sign) {
        const p = plan.sign;
        G.plane(p.mat, 0, h + 0.2, 0.02, w, 0.34, { uvRect: p.rect });
        G.plane(p.mat, 0, h + 0.2, 0.018, w, 0.34, {
          uvRect: p.rect,
          ry: Math.PI,
        });
      }
      ctx.solid(-w / 2, 0, 0, w / 2, h, 0.36);
      ctx.poi('browse', 0, 0.95, Math.PI, { zone });
      G.pop();
      yield;
    }
  } finally {
    G.pop();
  }
}
const R = (ctx) => ctx.R;

// Wall shelving run against a wall face (frame: back against z = 0, faces +z). o: { l, h, levels, d, plan: [[pids] per level], pegsFrom (level index above which pegs replace shelves), pegs: [pids] }
export function wallShelf(...a) {
  const it = wallShelfGen(...a);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
} // r7: run-to-end wrapper; builders yield* wallShelfGen
export function* wallShelfGen(ctx, x, z, ry, o = {}) {
  const { G } = ctx,
    F = ctx.fam,
    l = o.l || 3,
    h = o.h || 2.1,
    d = o.d || 0.4,
    levels = o.levels || 5,
    zone = 'wall' + ctx.pois.length;
  G.push(M4(x, 0, z, ry));
  try {
    G.boxB(F.back, 0, 0.14, 0.02, l, h - 0.14, 0.03);
    G.boxB(F.kick, 0, 0, d / 2 + 0.03, l, 0.14, d + 0.02);
    for (
      let u = -l / 2;
      u <= l / 2 + 0.01;
      u += l / Math.max(1, Math.round(l / 1.22))
    )
      G.boxB(F.upright, u, 0, 0.04, 0.035, h + 0.02, 0.05);
    const top = o.pegs ? Math.min(levels, o.pegsFrom ?? 3) : levels;
    let yTop = 0;
    for (let k = 0; k < top; k++) {
      const y = 0.14 + (k * (h - 0.35)) / levels + (k ? 0.02 : 0);
      yTop = y;
      G.box(F.shelf, 0, y - 0.012, 0.035 + d / 2, l - 0.01, 0.024, d);
      G.box(F.edge, 0, y - 0.018, 0.035 + d + 0.004, l - 0.01, 0.036, 0.008);
      rail(ctx, 0, y - 0.018, 0.035 + d + 0.0085, l - 0.02);
      if (o.plan?.[k])
        shelfRun(
          ctx,
          -l / 2 + 0.03,
          l / 2 - 0.03,
          y,
          0.035 + d,
          d - 0.02,
          o.plan[k],
          {
            zone,
            start: k * 2,
            shade: 0.05 * (top - 1 - k),
          },
        );
      yield;
    }
    if (o.pegs)
      pegRun(ctx, -l / 2 + 0.03, l / 2 - 0.03, yTop + 0.3, h, 0.035, o.pegs, {
        zone,
      });
    ctx.solid(-l / 2, 0, 0, l / 2, h, d + 0.05);
    ctx.shadow(0, d / 2, l + 0.2, d + 0.4);
    for (let u = -l / 2 + 0.7; u < l / 2 - 0.3; u += 1.5) {
      ctx.poi('browse', u, d + 0.65, Math.PI, { zone });
    }
    ctx.poi('restock', 0, d + 0.55, Math.PI, { zone });
  } finally {
    G.pop();
  }
}

// Reach-in cooler bank against a wall (frame: back at z = 0, glass doors face +z). o: { doors, plans: [[[pids] per shelf] per door], header: print, led: color, hw (door width) }
export function coolerBank(...a) {
  const it = coolerBankGen(...a);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
} // r7: run-to-end wrapper; builders yield* coolerBankGen
export function* coolerBankGen(ctx, x, z, ry, o = {}) {
  const { G, M } = ctx,
    F = ctx.fam,
    n = o.doors || 4,
    dw = o.hw || 0.76,
    l = n * dw + 0.1,
    d = 0.82,
    h = 2.02,
    body = M.flat(o.c || '#1b1c20', { rough: 0.45, metal: 0.4 }),
    inner = M.flat('#eef2f4', { rough: 0.5 }),
    wire = M.flat('#c8ccd0', { rough: 0.35, metal: 0.7 }),
    ledC = o.led || '#dff2ff',
    zone = 'cool' + ctx.pois.length,
    out = { doors: [] };
  G.push(M4(x, 0, z, ry));
  try {
    G.boxB(body, 0, 0, d / 2, l, 0.16, d);
    G.boxB(body, 0, h, d / 2, l, 0.34, d);
    G.boxB(body, -l / 2 + 0.025, 0.16, d / 2, 0.05, h - 0.16, d);
    G.boxB(body, l / 2 - 0.025, 0.16, d / 2, 0.05, h - 0.16, d);
    G.boxB(inner, 0, 0.16, 0.03, l - 0.1, h - 0.16, 0.02);
    G.boxB(inner, 0, 0.16, d / 2, l - 0.1, 0.012, d - 0.08);
    for (let i = 0; i < 6; i++)
      G.box(
        M.flat('#0c0d0f', { rough: 0.7 }),
        -l / 2 + 0.2 + (i * (l - 0.4)) / 5,
        0.08,
        d + 0.002,
        0.18,
        0.07,
        0.004,
      ); // kick grille
    if (o.header) {
      G.plane(o.header.mat, 0, h + 0.17, d + 0.004, l - 0.08, 0.28, {
        uvRect: o.header.rect,
      });
      LIGHT.glowPanel(ctx, 0, h + 0.17, d + 0.01, {
        w: l,
        h: 0.3,
        color: o.headerC || '#cfe9ff',
        k: 0.9,
      });
    }
    for (let i = 0; i < n; i++) {
      const cx = -l / 2 + 0.05 + (i + 0.5) * dw,
        plan = o.plans?.[i % (o.plans?.length || 1)] || [];
      if (i) G.boxB(body, cx - dw / 2, 0.16, d - 0.05, 0.045, h - 0.16, 0.1);
      LIGHT.led(
        ctx,
        [cx - dw / 2 + 0.035, 0.22, d + 0.03],
        [cx - dw / 2 + 0.035, h - 0.06, d + 0.03],
        { color: ledC, k: 2.4, every: 0.45, d: [0.2, -0.45, 0.87], amb: 0.5 },
      );
      if (ctx.R.chance(0.7))
        G.plane(
          M.grime('#ffffff', 0.1),
          cx + ctx.R.jit(0.15),
          ctx.R.range(0.9, 1.4),
          d + 0.012,
          0.4,
          0.5,
          { uvRect: [0.01, 0.01, 0.49, 0.99], rz: ctx.R() * 3 },
        );
      const lv = 5;
      let host = null;
      // glass door: its own animated part, opens on reach
      {
        const hx = cx - dw / 2 + 0.03,
          door = ctx.dynHere(hx, 0.18, d - 0.01, 0, (LG) => {
            const fr = M.flat('#2a2c31', { rough: 0.4, metal: 0.6 }),
              w = dw - 0.06,
              hh = h - 0.2;
            LG.boxB(fr, 0.02, 0, 0, 0.04, hh, 0.035);
            LG.boxB(fr, w - 0.02, 0, 0, 0.04, hh, 0.035);
            LG.boxB(fr, w / 2, 0, 0, w, 0.04, 0.035);
            LG.boxB(fr, w / 2, hh - 0.04, 0, w, 0.04, 0.035);
            LG.box(
              M.glass({ opacity: 0.1, tint: '#d6ecf2' }),
              w / 2,
              hh / 2,
              0,
              w - 0.08,
              hh - 0.08,
              0.01,
            );
            LG.box(
              M.flat('#d9dcdf', { metal: 0.9, rough: 0.25 }),
              w - 0.05,
              hh * 0.52,
              0.035,
              0.022,
              0.4,
              0.03,
            );
          });
        host = {
          kind: 'coolerDoor',
          part: door,
          open: 0,
          want: 0,
          ry0: door.rotation.y,
          t: 0,
        };
        out.doors.push(host);
        ctx.anim.push((dt) => {
          if (host.t > 0) {
            host.t -= dt;
            if (host.t <= 0) host.want = 0;
          }
          const k = Math.max(-dt * 3, Math.min(dt * 3, host.want - host.open));
          if (!k) return;
          host.open += k;
          door.rotation.y = host.ry0 - host.open * 1.45;
          door.updateMatrix();
        });
      }
      for (let k = 0; k < lv; k++) {
        const y = 0.2 + (k * (h - 0.32)) / lv;
        G.box(wire, cx, y - 0.006, d / 2 - 0.02, dw - 0.07, 0.008, d - 0.16, {
          rx: 0.05,
        });
        G.box(wire, cx, y + 0.012, d - 0.1, dw - 0.07, 0.03, 0.006);
        if (plan[k])
          shelfRun(
            ctx,
            cx - dw / 2 + 0.045,
            cx + dw / 2 - 0.035,
            y,
            d - 0.105,
            0.5,
            plan[k],
            {
              zone,
              host,
              block: 0.24,
              rows: 4,
              tagY: 0.012,
              start: i + k,
              shade: 0,
            },
          );
      }
      ctx.poi('browse', cx, d + 0.7, Math.PI, { zone });
      if (i % 2 === 0)
        ctx.poi('restock', cx, d + 0.6, Math.PI, { zone, cooler: true });
      yield;
    }
    ctx.solid(-l / 2, 0, 0, l / 2, h + 0.34, d);
    ctx.shadow(0, d / 2 + 0.1, l + 0.2, d + 0.5);
  } finally {
    G.pop();
  }
  return out;
}

// Checkout counter (frame: customer side faces +z, clerk stands at z < 0). o: { l, top: surfSpec, front: surfSpec, glass (bullet-resistant screen), lotto: [pids], impulse: [pids], registerSide }
export function checkout(ctx, x, z, ry, o = {}) {
  const { G, M } = ctx,
    F = ctx.fam,
    l = o.l || 2.6,
    d = 0.72,
    h = 0.94,
    top = M.surf(o.top?.[0] || 'laminate', {
      ...(o.top?.[1] || { c: [60, 62, 66] }),
      wear: ctx.profile.wear,
    }),
    front = M.surf(o.front?.[0] || 'laminate', {
      ...(o.front?.[1] || { c: [200, 60, 50] }),
      wear: ctx.profile.wear,
    }),
    out = {};
  G.at(x, z, ry, () => {
    G.boxB(front, 0, 0.1, d / 2 - 0.02, l, h - 0.14, 0.04);
    G.boxB(F.kick, 0, 0, d / 2 - 0.06, l, 0.1, 0.03);
    G.boxB(top, 0, h - 0.04, 0.03, l + 0.04, 0.04, d + 0.1);
    for (const s of [-1, 1])
      G.boxB(front, s * (l / 2 - 0.02), 0.1, 0, 0.04, h - 0.14, d);
    G.boxB(F.dark, 0, 0.45, -d / 2 + 0.2, l - 0.08, 0.02, 0.4); // clerk-side shelf
    const rx = (o.registerSide ?? 1) * (l / 2 - 0.55);
    // POS: screen on a stand, cash drawer, card reader, scanner, receipt printer
    const pm = M.flat('#17181b', { rough: 0.45 }),
      scr = ctx.prints.screen('pos', 200, 130, (g, w, hh) =>
        posScreen(g, w, hh, ctx.store, []),
      );
    G.boxB(pm, rx, h, -0.1, 0.42, 0.11, 0.42);
    G.box(
      M.flat('#0b0c0e', { rough: 0.3 }),
      rx,
      h + 0.055,
      0.112,
      0.36,
      0.07,
      0.006,
    );
    G.cylB(pm, rx, h + 0.11, -0.16, 0.03, 0.16, { seg: 8 });
    G.box(pm, rx, h + 0.36, -0.14, 0.34, 0.24, 0.03, { rx: 0.25 });
    G.plane(scr.mat, rx, h + 0.362, -0.158, 0.3, 0.2, {
      ry: Math.PI,
      rx: -0.25,
      uvRect: scr.rect,
    });
    G.cylB(pm, rx + 0.02, h + 0.11, -0.06, 0.012, 0.35, { seg: 6 });
    G.boxB(pm, rx + 0.02, h, -0.06, 0.1, 0.012, 0.1);
    G.box(pm, rx + 0.02, h + 0.46, -0.06, 0.2, 0.12, 0.02, { rx: -0.3 });
    const cust = ctx.prints.screen('poscust', 120, 70, (g, w, hh) => {
      g.fillStyle = '#06210f';
      g.fillRect(0, 0, w, hh);
    });
    G.plane(cust.mat, rx + 0.02, h + 0.462, -0.048, 0.17, 0.095, {
      rx: -0.3,
      uvRect: cust.rect,
    });
    if (!libModel(ctx, 'card_reader', rx - 0.36, 0.2, 0, h)) {
      G.boxB(pm, rx - 0.36, h, 0.2, 0.09, 0.05, 0.14, { rx: -0.5 });
      G.box(
        M.glow('#7dffb0', 1.2, 2),
        rx - 0.36,
        h + 0.058,
        0.2,
        0.06,
        0.004,
        0.05,
        { rx: -0.5 },
      );
    } // r7: the user's chip-and-PIN terminal G.boxB(pm, rx + 0.34, h, 0.05, 0.11, 0.1, 0.16); G.box(M.flat('#fbfaf5', { rough: 0.9 }), rx + 0.34, h + 0.115, 0.07, 0.075, 0.04, 0.002, { rx: -0.4 });
    G.boxB(pm, rx - 0.3, h, -0.18, 0.1, 0.14, 0.08);
    G.box(
      M.glow('#ff3b30', 1.5, 2),
      rx - 0.3,
      h + 0.1,
      -0.138,
      0.06,
      0.012,
      0.004,
    );
    out.screen = scr;
    out.custScreen = cust;
    out.register = ctx.use(rx, h + 0.2, 0.25, {
      kind: 'register',
      r: 1.6,
      drawer: { cash: Math.round(ctx.R.range(60, 420)), open: 0 },
    });
    // rubber counter mat with an ad, penny tray, sanitizer
    G.box(
      M.surf('rubber', { c: [24, 24, 26] }),
      rx - 0.02,
      h + 0.003,
      0.22,
      0.42,
      0.006,
      0.3,
    );
    G.cylB(M.flat('#7a5a3a', { rough: 0.5 }), rx + 0.28, h, 0.3, 0.05, 0.02, {
      seg: 12,
    });
    G.cylB(
      M.glass({ opacity: 0.35, tint: '#bfe8ff' }),
      -rx * 0.2,
      h,
      0.3,
      0.03,
      0.13,
      { seg: 10 },
    );
    G.cylB(pm, -rx * 0.2, h + 0.13, 0.3, 0.012, 0.04, { seg: 6 });
    // impulse rack on the customer face: three angled trays of bars, gum, mints
    if (o.impulse) {
      const ix = -rx * 0.9,
        iw = Math.min(0.9, l * 0.36);
      for (let k = 0; k < 3; k++) {
        const y = 0.32 + k * 0.17,
          zz = d / 2 + 0.03 + (2 - k) * 0.035;
        G.box(F.shelf, ix, y - 0.01, zz + 0.06, iw, 0.012, 0.15, { rx: 0.18 });
        G.box(F.edge, ix, y + 0.005, zz + 0.135, iw, 0.035, 0.006);
        shelfRun(
          ctx,
          ix - iw / 2 + 0.01,
          ix + iw / 2 - 0.01,
          y,
          zz + 0.13,
          0.13,
          o.impulse.slice(k * 2).concat(o.impulse),
          { block: 0.2, rows: 3, zone: 'impulse', tagY: -0.004 },
        );
      }
      ctx.solid(ix - iw / 2, 0.2, d / 2, ix + iw / 2, 0.8, d / 2 + 0.2, {
        occ: false,
      });
    }
    // scratch-off dispenser: clear acrylic bins with ticket rolls, on the counter
    if (o.lotto) {
      const lx = -rx - (rx > 0 ? -0.1 : 0.1),
        ac = M.glass({ opacity: 0.22, tint: '#e8f4f8' }),
        nb = o.lotto.length;
      for (let i = 0; i < nb; i++) {
        const bx = lx + (i - (nb - 1) / 2) * 0.125;
        G.boxB(ac, bx, h, -0.02, 0.118, 0.26, 0.1);
        for (let j = 0; j < 4; j++)
          ctx.item(
            o.lotto[i],
            bx,
            h + 0.012 + j * 0.002,
            -0.02 + j * 0.012,
            0,
            {
              rx: -0.22,
              zone: 'lotto',
              row: 3 - j,
            },
          );
      }
      const lp = ctx.prints.make(
        'lottohdr',
        300,
        70,
        (g, w, hh) => {
          g.fillStyle = '#0c8a5a';
          g.fillRect(0, 0, w, hh);
          g.fillStyle = '#ffd21f';
          g.font = '900 34px Arial Black, Arial';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('SCRATCH & WIN', w / 2, hh / 2 + 2, w - 16);
        },
        { global: true, lit: 1.1, ch: 1 },
      );
      G.plane(lp.mat, lx, h + 0.31, 0.031, nb * 0.125, 0.07, {
        uvRect: lp.rect,
      });
      G.boxB(pm, lx, h + 0.26, -0.02, nb * 0.125 + 0.01, 0.09, 0.1);
      out.lotto = ctx.use(lx, h + 0.15, 0.3, {
        kind: 'lotto',
        r: 1.5,
        pids: o.lotto,
      });
    }
    if (o.glass) {
      const bg = M.glass({ opacity: 0.2, tint: '#cfe8d8', rough: 0.08 });
      G.boxB(bg, 0, h, d / 2 - 0.05, l, 1.25, 0.03);
      G.boxB(F.steel, 0, h + 1.25, d / 2 - 0.05, l, 0.05, 0.06);
      G.boxB(F.steel, rx, h, d / 2 - 0.05, 0.5, 0.05, 0.2);
      ctx.solid(-l / 2, h, d / 2 - 0.08, l / 2, h + 1.3, d / 2 - 0.02, {
        occ: false,
      });
    }
    {
      const st = M.flat('#b9bec3', { rough: 0.3, metal: 0.8 });
      G.boxB(st, 0, h - 0.07, d / 2 + 0.065, l + 0.04, 0.03, 0.012);
      G.boxB(st, 0, 0.1, d / 2 + 0.0, l, 0.02, 0.012); // steel trim: lip under the top, rail above the kick
      for (const sx of [-1, 1])
        G.boxB(
          M.flat('#16181b', { rough: 0.6 }),
          sx * (l / 2 - 0.3),
          0.3,
          d / 2 + 0.005,
          0.3,
          0.46,
          0.006,
        ); // recessed dark panels in the front
      G.boxB(
        M.flat('#e9e6dc', { rough: 0.8 }),
        -rx * 0.9,
        h,
        -0.12,
        0.14,
        0.2,
        0.1,
      );
      G.box(
        M.flat('#d8d4c6', { rough: 0.8 }),
        -rx * 0.9,
        h + 0.2,
        -0.12,
        0.15,
        0.012,
        0.11,
      );
    } // bag stack on the clerk side
    counterClutter(ctx, l, d, h, rx);
    ctx.solid(-l / 2, 0, -d / 2, l / 2, h, d / 2 + 0.05);
    ctx.shadow(0, 0, l + 0.3, d + 0.5);
    out.clerk = ctx.poi('post', rx, -d / 2 - 0.42, 0, {
      role: 'clerk',
      register: out.register,
    });
    out.pay = ctx.poi('register', rx, d / 2 + 0.6, Math.PI, {
      use: out.register,
    });
    for (let q = 1; q <= 4; q++)
      ctx.poi(
        'queue',
        rx - (o.registerSide ?? 1) * 0,
        d / 2 + 0.6 + q * 0.8,
        Math.PI,
        { n: q },
      );
  });
  return out;
}
export function posScreen(g, w, h, store, lines, total = 0, msg) {
  g.fillStyle = '#0d1b2a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b3a5c';
  g.fillRect(0, 0, w, 20);
  g.fillStyle = '#dfe9f2';
  g.font = '700 12px Arial';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText((store.name || '').toUpperCase().slice(0, 22), 6, 11);
  g.font = '11px Menlo, monospace';
  lines.slice(-5).forEach((l, i) => {
    g.fillStyle = '#cfe0ee';
    g.fillText(l[0].slice(0, 20), 6, 32 + i * 14);
    g.textAlign = 'right';
    g.fillText(l[1], w - 6, 32 + i * 14);
    g.textAlign = 'left';
  });
  g.fillStyle = '#19c37d';
  g.fillRect(0, h - 26, w, 26);
  g.fillStyle = '#04210f';
  g.font = '700 15px Arial';
  g.fillText(msg || 'TOTAL', 6, h - 12);
  g.textAlign = 'right';
  g.fillText('$' + total.toFixed(2), w - 6, h - 12);
  g.textAlign = 'left';
}

// ---------------------------------------------------------------- smaller pieces
export function trashCan(ctx, x, z, o = {}) {
  if (!o.c && libModel(ctx, 'bin_commercial', x, z, 0)) {
    ctx.G.at(x, z, 0, () => {
      ctx.solid(-0.3, 0, -0.3, 0.3, 1.02, 0.3, { occ: false });
      ctx.shadow(0, 0, 0.7, 0.7);
    });
    return;
  } // r4-library: the user's commercial bin (Street Props Pack 1)
  const { G, M } = ctx,
    c = M.flat(o.c || '#3a3d42', { rough: 0.6 });
  G.at(x, z, 0, () => {
    G.lathe(
      c,
      [
        [0.17, 0],
        [0.2, 0.62],
        [0.21, 0.64],
      ],
      0,
      0,
      0,
      { seg: 12 },
    );
    G.lathe(
      c,
      [
        [0.215, 0.64],
        [0.2, 0.7],
        [0.1, 0.76],
      ],
      0,
      0,
      0,
      { seg: 12 },
    );
    G.cylB(M.flat('#0c0c0e', {}), 0, 0.6, 0, 0.19, 0.01, { seg: 12 });
    ctx.solid(-0.2, 0, -0.2, 0.2, 0.76, 0.2, { occ: false });
    ctx.shadow(0, 0, 0.5, 0.5);
  });
}
export function floorSign(ctx, x, z, ry) {
  const { G, M } = ctx,
    p = ctx.prints.notice('wetfloor', { hand: false }),
    y = M.flat('#f2c81e', { rough: 0.5, side: THREE.DoubleSide });
  G.at(x, z, ry, () => {
    for (const s of [-1, 1]) {
      G.box(y, 0, 0.31, s * 0.1, 0.3, 0.64, 0.008, { rx: s * 0.3 });
      G.plane(p.mat, 0, 0.36, s * 0.106 + s * 0.004, 0.24, 0.2, {
        rx: -s * 0.3,
        ry: s > 0 ? 0 : Math.PI,
        uvRect: p.rect,
      });
    }
    ctx.solid(-0.15, 0, -0.2, 0.15, 0.6, 0.2, { occ: false });
  });
}
export function mopBucket(ctx, x, z, ry) {
  const { G, M } = ctx,
    y = M.flat('#e8b81e', { rough: 0.5 });
  G.at(x, z, ry, () => {
    // libswap (Nov 21): the user's Bucket 1 (story/bucket_5gal.glb, 0.38 x 0.39 m) with the wooden mop standing in it;
    // the code-built wheeled bucket only while the file is missing
    if (libModel(ctx, 'bucket_5gal', 0, 0, 0)) {
      G.cyl(
        M.surf('wood', { c: [180, 150, 100], uvw: 0.3 }),
        0.06,
        0.8,
        -0.08,
        0.014,
        1.3,
        { rx: -0.2, rz: 0.12, seg: 6 },
      );
      G.boxB(
        M.surf('fabric', { c: [200, 196, 186] }),
        0.0,
        0.12,
        0.02,
        0.22,
        0.16,
        0.1,
      );
      ctx.solid(-0.19, 0, -0.19, 0.19, 0.39, 0.19, { occ: false });
      ctx.shadow(0, 0, 0.45, 0.45);
      return;
    }
    G.boxB(y, 0, 0.06, 0, 0.36, 0.3, 0.5);
    G.boxB(M.flat('#3b4a52', { rough: 0.2 }), 0, 0.33, 0.05, 0.3, 0.012, 0.36);
    G.boxB(y, 0, 0.36, -0.17, 0.3, 0.16, 0.14);
    for (const [a, b] of [
      [-0.15, -0.2],
      [0.15, -0.2],
      [-0.15, 0.2],
      [0.15, 0.2],
    ])
      G.cyl(M.flat('#222', {}), a, 0.035, b, 0.035, 0.03, {
        rz: Math.PI / 2,
        seg: 8,
      });
    G.cyl(
      M.surf('wood', { c: [180, 150, 100], uvw: 0.3 }),
      0.05,
      0.85,
      -0.1,
      0.014,
      1.4,
      {
        rx: -0.22,
        rz: 0.1,
        seg: 6,
      },
    );
    G.boxB(
      M.surf('fabric', { c: [200, 196, 186] }),
      0.02,
      0.2,
      0.06,
      0.26,
      0.14,
      0.1,
    );
    ctx.solid(-0.2, 0, -0.27, 0.2, 0.5, 0.27, { occ: false });
    ctx.shadow(0, 0, 0.5, 0.6);
  });
}
export function cctvDome(ctx, x, y, z) {
  const { G, M } = ctx;
  // libswap (Nov 21): the user's ceiling dome (Security Camera 2, story/dome_camera.glb) at 0.8 = 0.15 m across, its mount
  // flush with the ceiling; the code-built dome only while the file is missing
  if (libModel(ctx, 'dome_camera', x, z, 0, y - 0.16, 0.8))
    G.sphere(M.glow('#ff2a2a', 2, 2), x + 0.055, y - 0.04, z + 0.05, 0.004, {
      seg: 5,
    });
  else {
    G.cyl(M.flat('#e8e8e6', { rough: 0.5 }), x, y - 0.015, z, 0.065, 0.03, {
      seg: 12,
    });
    G.sphere(
      M.flat('#0c0d10', { rough: 0.12, metal: 0.5 }),
      x,
      y - 0.03,
      z,
      0.052,
      { seg: 12 },
    );
    G.sphere(M.glow('#ff2a2a', 2, 2), x + 0.03, y - 0.062, z + 0.03, 0.004, {
      seg: 5,
    });
  }
  const p = G.local(x, y - 0.05, z, new THREE.Vector3());
  const cam = { x: p.x, y: p.y, z: p.z, range: 11 };
  (ctx.cameras ||= []).push(cam);
  return cam;
}
export function convexMirror(ctx, x, y, z, ry) {
  const { G, M } = ctx;
  G.at(
    x,
    z,
    ry,
    () => {
      G.sphere(M.flat('#cfd6da', { rough: 0.08, metal: 1 }), 0, 0, 0.03, 0.2, {
        seg: 14,
        sz: 0.3,
      });
      G.cyl(M.flat('#16171a', {}), 0, 0, 0.012, 0.21, 0.02, {
        rx: Math.PI / 2,
        seg: 16,
      });
      G.cyl(M.flat('#16171a', {}), 0, 0.1, -0.06, 0.008, 0.25, {
        rx: 0.9,
        seg: 5,
      });
    },
    y,
  );
}
// EXIT sign on a wall face (frame: wall at z = 0, facing +z, centered at height y). The user's lit sign (Nov 21 inbox,
// story/exit_sign.glb: red letters, emissive) with its back on the wall when loaded, else the code-built green panel.
export function exitSign(ctx, x, y, z, ry) {
  if (modelExitSign(ctx, x, y, z, ry)) return;
  const { G, M } = ctx,
    p = ctx.prints.make(
      'exit',
      160,
      80,
      (g, w, h) => {
        g.fillStyle = '#0a2a14';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#5dff9a';
        g.font = '900 52px Arial Black, Arial';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('EXIT', w / 2, h / 2 + 3);
      },
      { global: true, lit: 1.5, ch: 2 },
    );
  G.at(
    x,
    z,
    ry,
    () => {
      G.box(M.flat('#e8e8e6', {}), 0, 0, 0, 0.32, 0.19, 0.04);
      G.plane(p.mat, 0, 0, 0.022, 0.29, 0.15, { uvRect: p.rect });
      LIGHT.glowPanel(ctx, 0, 0, 0.03, {
        w: 0.3,
        h: 0.15,
        color: '#5dff9a',
        k: 2,
        ch: 1,
      });
    },
    y,
  );
}
// wall-mounted fan (frame: on a wall face, facing +z, mount height y). The user's electric wall fan when loaded (Nov 21
// inbox, story/wall_fan.glb, 0.62 m): its back plate on the wall, the blades turning about their own axis; else code-built.
export function wallFan(ctx, x, y, z, ry) {
  if (modelWallFan(ctx, x, y, z, ry)) return;
  const { G, M } = ctx,
    dk = M.flat('#1c1d20', { rough: 0.5, metal: 0.4 });
  G.at(
    x,
    z,
    ry,
    () => {
      G.box(dk, 0, 0, 0.03, 0.1, 0.14, 0.06);
      G.cyl(dk, 0, 0.02, 0.14, 0.02, 0.2, { rx: Math.PI / 2 - 0.35, seg: 6 });
      G.cyl(dk, 0, -0.04, 0.28, 0.06, 0.1, { rx: Math.PI / 2 - 0.25, seg: 10 });
      for (let r = 0.06; r <= 0.21; r += 0.05)
        G.add(
          dk,
          new THREE.TorusGeometry(r, 0.003, 4, 20),
          new THREE.Matrix4().makeRotationX(-0.25).setPosition(0, -0.055, 0.34),
        );
      G.add(
        dk,
        new THREE.TorusGeometry(0.21, 0.006, 5, 22),
        new THREE.Matrix4().makeRotationX(-0.25).setPosition(0, -0.05, 0.32),
      );
    },
    y,
  );
  const p = G.local(x, y, z, new THREE.Vector3());
  const blades = ctx.dyn(
    p.x + Math.sin(G.yaw() + ry) * 0.3,
    p.y - 0.045,
    p.z + Math.cos(G.yaw() + ry) * 0.3,
    G.yaw() + ry,
    (LG) => {
      const bm = M.flat('#8d9196', {
        rough: 0.4,
        metal: 0.5,
        side: THREE.DoubleSide,
      });
      for (let i = 0; i < 4; i++)
        LG.box(
          bm,
          Math.cos((i * Math.PI) / 2) * 0.1,
          Math.sin((i * Math.PI) / 2) * 0.1,
          0,
          0.17,
          0.07,
          0.004,
          { rz: (i * Math.PI) / 2, rx: 0.3 },
        );
    },
  );
  blades.rotation.order = 'YXZ';
  blades.rotation.x = -0.25;
  ctx.anim.push((dt) => {
    blades.rotation.z += dt * 17;
    blades.updateMatrix();
  });
}
function modelExitSign(ctx, x, y, z, ry) {
  const box = modelBox('exit_sign');
  if (!box) return false;
  let ok = false;
  ctx.G.at(
    x,
    z,
    ry,
    () => {
      if (
        typeof location !== 'undefined' &&
        /[?&]libtrace=1\b/.test(location.search)
      )
        (globalThis.__libPlaced ||= []).push({
          n: 'exit_sign_at',
          p: ctx.G.local(0, -1.0, 0.0, new THREE.Vector3()).toArray(),
          yaw: ctx.G.yaw(),
        }); // review shots: 1 m under the sign
      ok = libModel(
        ctx,
        'exit_sign',
        0,
        -box.min.z + 0.004,
        0,
        -(box.min.y + box.max.y) / 2,
      );
      if (ok)
        LIGHT.glowPanel(ctx, 0, 0, box.max.z - box.min.z + 0.01, {
          w: 0.26,
          h: 0.12,
          color: '#ff3a2a',
          k: 1.6,
          ch: 1,
        });
    },
    y,
  );
  return ok;
}
const _wf = { axis: null, center: null };
// the blade disc's center and axis (normal of the blades' best-fit plane), from the blade vertices, once
function bladeAxis(parts) {
  if (_wf.axis) return _wf;
  const P = [];
  for (const p of parts) {
    const a = p.geometry.attributes.position;
    for (let i = 0; i < a.count; i++)
      P.push(new THREE.Vector3().fromBufferAttribute(a, i));
  }
  const c = new THREE.Vector3();
  for (const v of P) c.add(v);
  c.divideScalar(P.length);
  // covariance, then the smallest-variance direction by power iteration on (trace * I - C)
  const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const v of P) {
    const d = [v.x - c.x, v.y - c.y, v.z - c.z];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) C[i * 3 + j] += d[i] * d[j];
  }
  const tr = C[0] + C[4] + C[8];
  let n = new THREE.Vector3(0.1, 0.2, 1);
  for (let k = 0; k < 60; k++) {
    const m = [n.x, n.y, n.z].map(
      (_, i) =>
        tr * [n.x, n.y, n.z][i] -
        (C[i * 3] * n.x + C[i * 3 + 1] * n.y + C[i * 3 + 2] * n.z),
    );
    n = new THREE.Vector3(...m).normalize();
  }
  if (n.z < 0) n.negate();
  _wf.axis = n;
  _wf.center = c;
  return _wf;
}
function modelWallFan(ctx, x, y, z, ry) {
  const parts = modelParts('wall_fan'),
    box = modelBox('wall_fan');
  if (!parts || !box) return false;
  const { G, M } = ctx;
  const blades = parts.filter((p) => /blade/i.test(p.material.name)),
    body = parts.filter((p) => !/blade/i.test(p.material.name));
  // model origin so that its back is on the wall (z = 0) and its top is 0.17 m over the mount height
  const oz = -box.min.z + 0.004,
    oy = y + 0.17 - box.max.y;
  const at = new THREE.Matrix4().makeTranslation(0, oy, oz);
  G.at(x, z, ry, () => {
    for (const p of body) G.add(M.adopt(p.material), p.geometry, at);
  });
  const { axis, center } = bladeAxis(blades);
  // the blades' group sits at the disc center (store-local), the geometry re-centered on it
  let p = null;
  G.at(x, z, ry, () => {
    p = G.local(center.x, center.y + oy, center.z + oz, new THREE.Vector3());
  });
  const shift = new THREE.Matrix4().makeTranslation(
    -center.x,
    -center.y,
    -center.z,
  );
  const yaw = G.yaw() + ry;
  if (
    typeof location !== 'undefined' &&
    /[?&]libtrace=1\b/.test(location.search)
  )
    (globalThis.__libPlaced ||= []).push({
      n: 'wall_fan',
      p: [p.x, p.y - 0.4, p.z],
      yaw,
    }); // review shots
  const g = ctx.dyn(p.x, p.y, p.z, yaw, (LG) => {
    for (const q of blades) LG.add(M.adopt(q.material), q.geometry, shift);
  });
  const qYaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      yaw,
    ),
    qSpin = new THREE.Quaternion();
  let a = 0;
  ctx.anim.push((dt) => {
    a += dt * 14;
    g.quaternion.copy(qYaw).multiply(qSpin.setFromAxisAngle(axis, a));
    g.updateMatrix();
  });
  return true;
}
export function floorMat(ctx, x, z, w, d, c) {
  ctx.G.box(
    ctx.M.surf('rubber', { c: c || [34, 30, 28] }),
    x,
    ctx.FLOOR_Y + 0.006,
    z,
    w,
    0.012,
    d,
  );
}
// ATM kiosk (frame: screen faces +z)
export function atm(ctx, x, z, ry) {
  if (libModel(ctx, 'atm', x, z, ry)) {
    ctx.G.at(x, z, ry, () => {
      ctx.solid(-0.35, 0, -0.45, 0.35, 1.75, 0.45);
      ctx.shadow(0, 0, 0.9, 1.0);
      ctx.use(0, 1.2, 0.6, { kind: 'atm', r: 1.3 });
      ctx.poi('atm', 0, 0.85, Math.PI);
    });
    return;
  }
  const { G, M } = ctx,
    body = M.flat('#2b3440', { rough: 0.5, metal: 0.3 }),
    scr = ctx.prints.screen('atm', 120, 90, (g, w, h) => {
      g.fillStyle = '#0b3d91';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.font = '700 16px Arial';
      g.textAlign = 'center';
      g.fillText('CASH', w / 2, 34);
      g.font = '11px Arial';
      g.fillText('Insert card to begin', w / 2, 58);
      g.fillText('Fee $3.50', w / 2, 76);
    }),
    top = ctx.prints.notice('atm', { hand: false });
  G.at(x, z, ry, () => {
    G.boxB(body, 0, 0, 0, 0.5, 1.05, 0.5);
    G.boxB(body, 0, 1.05, -0.06, 0.5, 0.5, 0.38);
    G.box(body, 0, 1.12, 0.14, 0.5, 0.2, 0.3, { rx: -0.5 });
    G.plane(scr.mat, 0, 1.33, 0.136, 0.26, 0.2, { uvRect: scr.rect });
    G.box(
      M.flat('#9aa0a6', { metal: 0.7, rough: 0.4 }),
      0,
      1.13,
      0.2,
      0.2,
      0.012,
      0.12,
      {
        rx: -0.5,
      },
    );
    G.box(M.flat('#0c0c0e', {}), 0.15, 1.3, 0.14, 0.09, 0.012, 0.01);
    G.box(M.flat('#0c0c0e', {}), 0, 0.82, 0.252, 0.26, 0.03, 0.01);
    G.box(M.glow('#35ff7a', 1.6, 2), 0.15, 1.325, 0.142, 0.05, 0.006, 0.006);
    G.boxB(M.flat('#1554c0', {}), 0, 1.55, -0.06, 0.5, 0.22, 0.38);
    G.plane(top.mat, 0, 1.66, 0.134, 0.44, 0.19, { uvRect: top.rect });
    ctx.solid(-0.25, 0, -0.25, 0.25, 1.77, 0.25);
    ctx.shadow(0, 0, 0.7, 0.7);
    ctx.use(0, 1.2, 0.4, { kind: 'atm', r: 1.3 });
    ctx.poi('atm', 0, 0.75, Math.PI);
  });
}

// shelf-edge price rail: a printed strip with worn spots and the odd yellow sale flag
function rail(ctx, x, y, z, l) {
  const p = ctx.prints.make(
    'rail' + ctx.R.int(0, 2),
    512,
    20,
    (g, w, h) => {
      g.fillStyle = '#f3f1e8';
      g.fillRect(0, 0, w, h);
      let s = 5;
      for (let i = 0; i < 40; i++) {
        s = (s * 1664525 + 1013904223) >>> 0;
        const u = (s >>> 8) % w;
        g.fillStyle =
          (s & 7) === 0
            ? '#ffd21f'
            : (s & 7) === 1
              ? '#d81e2c'
              : 'rgba(60,50,40,0.25)';
        g.fillRect(
          u,
          (s & 7) < 2 ? 0 : 3,
          (s & 7) < 2 ? 22 : 9,
          (s & 7) < 2 ? h : 2,
        );
      }
      g.fillStyle = 'rgba(90,70,40,0.18)';
      for (let i = 0; i < 30; i++) {
        s = (s * 1664525 + 1013904223) >>> 0;
        g.fillRect((s >>> 8) % w, 0, 3 + (s & 15), h);
      }
    },
    { global: true },
  );
  ctx.G.plane(p.mat, x, y, z, l, 0.032, { uvRect: p.rect });
}
// the clerk's own things and the paper drift around a register (frame of the checkout counter)
function counterClutter(ctx, l, d, h, rx) {
  const { G, M, R } = ctx,
    sg = Math.sign(rx) || 1,
    pl = M.flat('#17181b', { rough: 0.5 });
  const mx = rx - sg * 0.62;
  G.lathe(
    M.flat(R.pick(['#c8102e', '#1554c0', '#f2f0e6', '#1f7a3d']), {
      rough: 0.35,
    }),
    [
      [0.034, 0],
      [0.04, 0.09],
    ],
    mx,
    h,
    -0.22,
    { seg: 10 },
  );
  G.cylB(
    M.flat('#2a1608', { rough: 0.2 }),
    mx,
    h + 0.075,
    -0.22,
    0.034,
    0.004,
    { seg: 10 },
  );
  G.add(
    M.flat('#f2f0e6', { rough: 0.35 }),
    new THREE.TorusGeometry(0.024, 0.006, 5, 10),
    new THREE.Matrix4()
      .makeRotationY(Math.PI / 2)
      .setPosition(mx + 0.05, h + 0.045, -0.22),
  ); // mug of coffee
  G.box(pl, mx - sg * 0.16, h + 0.006, -0.2, 0.075, 0.01, 0.15, {
    ry: R.jit(0.5),
  });
  G.box(
    M.glow('#9fd0ff', 0.9, 2),
    mx - sg * 0.16,
    h + 0.0115,
    -0.2,
    0.066,
    0.001,
    0.14,
    { ry: 0 },
  );
  G.tube(
    M.flat('#f0f0ea', { rough: 0.5 }),
    [
      [mx - sg * 0.16, h + 0.008, -0.27],
      [mx - sg * 0.2, h + 0.01, -0.33],
      [mx - sg * 0.1, h + 0.006, -0.36],
      [mx, h + 0.004, -0.37],
    ],
    0.003,
    { seg: 4 },
  ); // phone on charge
  const rdx = -rx * 0.55;
  G.boxB(
    M.flat(R.pick(['#3a3d42', '#7a2a1e', '#c9ccd0']), { rough: 0.5 }),
    rdx,
    h,
    -0.2,
    0.26,
    0.14,
    0.09,
  );
  G.cyl(M.flat('#0c0c0e', {}), rdx - 0.06, h + 0.07, -0.153, 0.045, 0.004, {
    rx: Math.PI / 2,
    seg: 12,
  });
  G.box(
    M.glow('#ffb46a', 1.2, 2),
    rdx + 0.07,
    h + 0.09,
    -0.154,
    0.07,
    0.022,
    0.002,
  );
  G.cyl(
    M.flat('#c9ccd0', { metal: 0.9 }),
    rdx + 0.11,
    h + 0.26,
    -0.22,
    0.002,
    0.3,
    {
      rz: -0.3,
      seg: 4,
    },
  ); // radio
  const ph = ctx.prints.make(
    'photo' + R.int(0, 3),
    90,
    70,
    (g, w, hh) => {
      const gr = g.createLinearGradient(0, 0, 0, hh);
      gr.addColorStop(0, '#8fc4e8');
      gr.addColorStop(0.6, '#e8d6a8');
      gr.addColorStop(1, '#b89a68');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, hh);
      for (let i = 0; i < 3; i++) {
        g.fillStyle = ['#6a4630', '#c8946a', '#8a5a3c'][i];
        g.beginPath();
        g.arc(24 + i * 20, 34 - (i === 1 ? 5 : 0), 8, 0, 7);
        g.fill();
        g.fillStyle = ['#d81e2c', '#f2f0e6', '#1554c0'][i];
        g.fillRect(14 + i * 20, 42 - (i === 1 ? 5 : 0), 20, 30);
      }
    },
    { global: true },
  );
  G.box(
    M.flat('#5a3a22', { rough: 0.5 }),
    -rx * 0.2,
    h + 0.075,
    -0.27,
    0.15,
    0.12,
    0.012,
    {
      rx: -0.2,
    },
  );
  G.plane(ph.mat, -rx * 0.2, h + 0.076, -0.262, 0.125, 0.095, {
    rx: -0.2,
    uvRect: ph.rect,
  }); // family photo
  // paper drift: lottery play slips, flyers, a pen, receipts, a tip cup
  const pc = ['#fbfaf2', '#ffe9a8', '#ffd1dc', '#d8f0d0', '#cfe6ff'].map((c) =>
    M.flat(c, { rough: 0.9 }),
  );
  for (
    let i = 0, n = 9 + Math.round((ctx.profile.clutter ?? 0.6) * 12);
    i < n;
    i++
  )
    G.plane(
      R.pick(pc),
      R.range(-l / 2 + 0.15, l / 2 - 0.15),
      h + 0.002 + i * 0.0004,
      R.range(-0.25, 0.3),
      R.pick([0.085, 0.1, 0.14]),
      R.pick([0.19, 0.14, 0.21]),
      { rx: -Math.PI / 2, ry: R() * 6.3 },
    );
  G.cyl(M.flat('#1554c0', {}), rx * 0.3, h + 0.008, 0.18, 0.004, 0.14, {
    rz: Math.PI / 2,
    ry: R() * 3,
    seg: 5,
  });
  G.lathe(
    M.glass({ opacity: 0.3 }),
    [
      [0.035, 0],
      [0.045, 0.1],
    ],
    rx * 0.55,
    h,
    0.28,
    { seg: 10 },
  );
  G.cylB(M.flat('#3f8a3a', {}), rx * 0.55, h + 0.004, 0.28, 0.03, 0.02, {
    seg: 8,
  });
  // lost-and-found box and a spare case under the counter end, clerk side
  G.boxB(
    M.surf('cardboard', { wear: 0.7 }),
    -rx * 0.75,
    0,
    -d / 2 - 0.25,
    0.4,
    0.3,
    0.32,
    {
      ry: R.jit(0.3),
    },
  );
  const lf = ctx.prints.make(
    'lostfound',
    150,
    60,
    (g, w, hh) => {
      g.fillStyle = '#f7f4ea';
      g.fillRect(0, 0, w, hh);
      g.fillStyle = '#1b2a6b';
      g.font = '700 24px "Marker Felt", "Comic Sans MS", cursive';
      g.textAlign = 'center';
      g.fillText('LOST + FOUND', w / 2, 38, w - 10);
    },
    { global: true },
  );
  G.plane(lf.mat, -rx * 0.75, 0.18, -d / 2 - 0.085, 0.24, 0.1, {
    uvRect: lf.rect,
    rz: R.jit(0.1),
  });
}

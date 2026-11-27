// r7 specialty-shop pieces: pawn goods (guitars, TVs, tools, jewelry trays, watches, phones), gun counter goods (pistol and long-gun
// silhouettes, long-gun wall rack), barber stations (hydraulic chair, mirror station with tools, waiting chairs, striped pole).
// Code-built: the user's library has no guitars, TVs or barber chairs yet (docs/v2/briefs/MODEL_REQUESTS_interiors.md).
import * as THREE from 'three';
import { FIXTURES as LIGHT } from '../lighting.js';
import { libModel, hasModel, modelBox, modelParts } from '../kit/models.js';

// ---------------------------------------------------------------- pawn goods
export function guitar(ctx, x, y, z, ry, o = {}) {
  const { G, M } = ctx,
    body = M.flat(o.c || '#7a2a14', { rough: 0.25, metal: 0.1 }),
    dk = M.flat('#1a1210', { rough: 0.5 }),
    neck = M.surf('walnut', { c: [90, 56, 30] });
  G.at(x, z, ry, () => {
    const s = o.bass ? 1.12 : 1; // hangs from a wall hook by the headstock: body at the bottom
    G.extrude(
      body,
      [
        [-0.17, 0],
        [0.17, 0],
        [0.2, 0.1],
        [0.14, 0.2],
        [0.16, 0.3],
        [0.1, 0.38],
        [-0.1, 0.38],
        [-0.16, 0.3],
        [-0.14, 0.2],
        [-0.2, 0.1],
      ].map(([a, b]) => [a * s, b * s]),
      0.05,
      0,
      y - 1.0 * s,
      0.04,
    );
    G.cyl(dk, 0, y - 1.0 * s + 0.22 * s, 0.066, 0.045, 0.004, {
      rx: Math.PI / 2,
      seg: 14,
    });
    G.box(dk, 0, y - 1.0 * s + 0.08 * s, 0.067, 0.12, 0.02, 0.006);
    G.box(neck, 0, y - 0.38 * s, 0.05, 0.05, 0.62 * s, 0.025);
    G.box(dk, 0, y - 0.02, 0.05, 0.08, 0.17, 0.02);
    for (let k = 0; k < 6; k++)
      G.cyl(
        M.flat('#c9ccd0', { metal: 0.9 }),
        (k % 2 ? 1 : -1) * 0.045,
        y - 0.07 + Math.floor(k / 2) * 0.05,
        0.05,
        0.006,
        0.02,
        { rz: Math.PI / 2, seg: 5 },
      );
    G.box(
      M.flat('#2a2c30', { metal: 0.6 }),
      0,
      y + 0.07,
      0.03,
      0.03,
      0.03,
      0.06,
    );
  });
}
export function tv(ctx, x, y, z, ry, w = 0.9, o = {}) {
  if (!o.on && libModel(ctx, 'tv', x, z, ry, y, w / 1.076)) return; // r7: the user's 46-inch set (screens that play stay code-built)
  const { G, M, R } = ctx,
    h = w * 0.58,
    fr = M.flat('#0c0c0e', { rough: 0.35 });
  G.at(x, z, ry, () => {
    G.box(fr, 0, y + h / 2 + 0.06, 0, w, h, 0.05);
    G.box(
      M.flat('#05070a', { rough: 0.08, metal: 0.2 }),
      0,
      y + h / 2 + 0.06,
      0.026,
      w - 0.03,
      h - 0.03,
      0.002,
    );
    G.box(fr, 0, y + 0.01, 0, w * 0.35, 0.02, 0.18);
    G.box(fr, 0, y + 0.04, -0.01, 0.06, 0.06, 0.04);
    if (o.on) {
      const sc = ctx.prints.screen(
        'tv' + (o.key || R.int(0, 3)),
        160,
        90,
        (g, W, H) => {
          const gr = g.createLinearGradient(0, 0, W, H);
          gr.addColorStop(0, '#1a5aa0');
          gr.addColorStop(1, '#f2a040');
          g.fillStyle = gr;
          g.fillRect(0, 0, W, H);
          g.fillStyle = 'rgba(0,0,0,0.5)';
          g.fillRect(0, H - 18, W, 18);
          g.fillStyle = '#fff';
          g.font = '700 11px Arial';
          g.fillText('SOUTHLINE NEWS 7', 6, H - 6);
        },
        { k: 1.1 },
      );
      G.plane(sc.mat, 0, y + h / 2 + 0.06, 0.028, w - 0.04, h - 0.04, {
        uvRect: sc.rect,
      });
    }
    const tg = ctx.prints.make(
      'pawntag' + R.int(0, 5),
      100,
      60,
      (g, W, H) => {
        g.fillStyle = '#ffe14d';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#c8102e';
        g.font = '900 26px Arial Black, Arial';
        g.textAlign = 'center';
        g.fillText('$' + (60 + ((W * 7) % 9) * 20), W / 2, 40);
      },
      { global: true },
    );
    G.plane(tg.mat, w / 2 - 0.08, y + 0.1, 0.03, 0.09, 0.055, {
      uvRect: tg.rect,
      rz: 0.1,
    });
  });
}
export function powerTool(ctx, x, y, z, ry, c) {
  const { G, M } = ctx,
    b = M.flat(c || '#e8b81e', { rough: 0.45 }),
    k = M.flat('#16181c', { rough: 0.6 });
  G.at(x, z, ry, () => {
    G.box(b, 0, y + 0.1, 0, 0.06, 0.08, 0.2);
    G.box(k, 0, y + 0.03, 0.05, 0.05, 0.1, 0.05, { rx: 0.25 });
    G.box(k, 0, y + 0.0, 0.07, 0.08, 0.05, 0.09);
    G.cyl(M.flat('#9aa0a6', { metal: 0.8 }), 0, y + 0.11, -0.13, 0.012, 0.06, {
      rx: Math.PI / 2,
      seg: 6,
    });
  });
}
// jewelry / watches / phones on the deck of a display case (current frame: x0..x1 along the case, deck at y, z centered)
export function fillJewelry(ctx, x0, x1, y, z, kind = 'jewelry') {
  const { G, M, R } = ctx,
    gold = M.flat('#d9a83a', { metal: 1, rough: 0.22 }),
    silver = M.flat('#d8dcdf', { metal: 1, rough: 0.2 }),
    pad = M.surf('velvet', { c: [24, 24, 28] });
  for (let x = x0 + 0.12; x < x1 - 0.1; x += 0.3) {
    G.box(pad, x, y + 0.03, z + 0.05, 0.26, 0.05, 0.2, { rx: -0.35 });
    if (kind === 'jewelry') {
      for (let i = 0; i < 6; i++)
        G.add(
          R.chance(0.6) ? gold : silver,
          new THREE.TorusGeometry(0.012, 0.0028, 5, 12),
          new THREE.Matrix4()
            .makeRotationX(-0.35 + (Math.PI / 2) * 0)
            .setPosition(
              x - 0.09 + (i % 3) * 0.09,
              y + 0.05 + Math.floor(i / 3) * 0.03,
              z + 0.06 - Math.floor(i / 3) * 0.06,
            ),
        );
      G.tube(
        R.chance(0.7) ? gold : silver,
        [
          [x - 0.1, y + 0.01, z - 0.08],
          [x - 0.04, y + 0.012, z - 0.03],
          [x + 0.04, y + 0.012, z - 0.03],
          [x + 0.1, y + 0.01, z - 0.08],
        ],
        0.003,
        { seg: 4 },
      );
    } else if (kind === 'watch') {
      for (let i = 0; i < 3; i++) {
        const wx = x - 0.08 + i * 0.08,
          m = R.chance(0.5) ? gold : silver;
        G.cyl(m, wx, y + 0.07, z + 0.03, 0.018, 0.008, {
          rx: Math.PI / 2 - 0.35,
          seg: 12,
        });
        G.cyl(
          M.flat(R.pick(['#0b0b0e', '#f2f0ea', '#1b2a6b']), { rough: 0.2 }),
          wx,
          y + 0.07,
          z + 0.035,
          0.015,
          0.002,
          { rx: Math.PI / 2 - 0.35, seg: 12 },
        );
        G.box(
          M.flat(R.pick(['#2a1a10', '#16181c']), {}),
          wx,
          y + 0.05,
          z + 0.02,
          0.018,
          0.08,
          0.004,
          { rx: -0.35 },
        );
      }
    } else if (kind === 'phone') {
      for (let i = 0; i < 2; i++) {
        const px = x - 0.06 + i * 0.12;
        G.box(
          M.flat('#0c0c0e', { rough: 0.15 }),
          px,
          y + 0.06,
          z + 0.04,
          0.07,
          0.14,
          0.008,
          {
            rx: -0.35,
          },
        );
        G.box(
          M.flat(R.pick(['#1a2a4a', '#2a3a2a', '#3a1a2a']), { rough: 0.1 }),
          px,
          y + 0.06,
          z + 0.045,
          0.062,
          0.128,
          0.001,
          { rx: -0.35 },
        );
      }
    }
    if (R.chance(0.5)) {
      const t = ctx.prints.make(
        'jtag' + R.int(0, 4),
        80,
        40,
        (g, W, H) => {
          g.fillStyle = '#fbfaf2';
          g.fillRect(0, 0, W, H);
          g.fillStyle = '#16181c';
          g.font = '700 18px Arial';
          g.textAlign = 'center';
          g.fillText('$' + (W * 3 + R.int(0, 9) * 15), W / 2, 27);
        },
        { global: true },
      );
      G.plane(t.mat, x + 0.1, y + 0.002, z + 0.09, 0.05, 0.025, {
        rx: -Math.PI / 2,
        uvRect: t.rect,
      });
    }
  }
}

// ---------------------------------------------------------------- gun counter goods (display only; buying works through the counter)
const PISTOL = [
  [0, 0],
  [0.19, 0],
  [0.19, 0.035],
  [0.075, 0.035],
  [0.06, -0.1],
  [0.025, -0.1],
  [0.035, 0.0],
];
// the user's library pistols (Handgun 1 / Handgun 3) lying on their side; the code-built silhouette while they load
const PIST = {
  pistol_a: (ry) => [ry + Math.PI / 2, 0, Math.PI / 2, 0.0185],
  pistol_b: (ry) => [ry, Math.PI / 2, 0, 0.015],
};
export function pistol(ctx, x, y, z, ry, o = {}) {
  const { G, M } = ctx,
    name =
      o.model === false
        ? null
        : o.model || (ctx.R.chance(0.5) ? 'pistol_a' : 'pistol_b');
  if (name && PIST[name] && hasModel(name)) {
    const [yy, rx, rz, lift] = PIST[name](ry);
    libModel(ctx, name, x, z, yy, y + lift, 1, rx, rz);
    return;
  }
  const m = M.flat(o.c || '#16181c', { rough: 0.35, metal: 0.5 }),
    sl = M.flat(o.slide || '#1e2024', { rough: 0.3, metal: 0.7 });
  G.at(
    x,
    z,
    ry,
    () => {
      G.push(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
      G.extrude(m, PISTOL, 0.028, -0.1, 0, 0.0);
      G.box(sl, -0.005, 0.045, 0, 0.2, 0.03, 0.03);
      G.pop();
    },
    y + 0.016,
  );
}
const RIFLE = [
  [0, 0],
  [0.32, 0.02],
  [0.36, 0.08],
  [0.42, 0.08],
  [0.46, 0.0],
  [0.56, 0.0],
  [0.6, 0.05],
  [1.05, 0.05],
  [1.05, 0.075],
  [0.4, 0.09],
  [0.36, 0.12],
  [0.3, 0.12],
  [0.02, 0.07],
];
export function longGun(ctx, x, y, z, ry, o = {}) {
  const { G, M } = ctx,
    stock = o.wood
      ? M.surf('walnut', { c: [110, 66, 36] })
      : M.flat('#16181c', { rough: 0.5 }),
    metal = M.flat('#1e2024', { rough: 0.3, metal: 0.7 }),
    s = o.l || 1;
  G.at(
    x,
    z,
    ry,
    () => {
      G.push(
        new THREE.Matrix4()
          .makeRotationZ(Math.PI / 2)
          .multiply(new THREE.Matrix4().makeScale(s, s, 1)),
      );
      G.extrude(
        stock,
        RIFLE.slice(0, 7).concat([
          [0.36, 0.12],
          [0.02, 0.07],
        ]),
        0.035,
        0,
        0,
        0,
      );
      G.extrude(
        metal,
        [
          [0.56, 0.0],
          [0.6, 0.05],
          [1.05, 0.05],
          [1.05, 0.075],
          [0.4, 0.09],
          [0.4, 0.04],
        ],
        0.022,
        0,
        0,
        0,
      );
      if (o.scope)
        G.cyl(metal, 0.5, 0.12, 0, 0.018, 0.3, { rz: Math.PI / 2, seg: 10 });
      G.pop();
    },
    y,
  );
}
// long-gun wall: slatwall panel with a row of rifles / shotguns standing in a rack, lit from above
export function longGunWall(ctx, x, z, ry, o = {}) {
  const { G, M, R } = ctx,
    l = o.l || 3,
    h = o.h || 2.3;
  G.at(x, z, ry, () => {
    G.boxB(
      M.surf('slatwall', { c: [40, 42, 46] }),
      0,
      0.9,
      0.015,
      l,
      h - 0.9,
      0.03,
    );
    G.boxB(M.surf('walnut', { c: [80, 52, 32] }), 0, 0.9, 0.12, l, 0.08, 0.22);
    G.boxB(M.surf('walnut', { c: [80, 52, 32] }), 0, 1.75, 0.06, l, 0.05, 0.1);
    for (let u = -l / 2 + 0.12; u < l / 2 - 0.08; u += 0.17)
      longGun(ctx, u, 0.98, 0.1, 0, {
        wood: R.chance(0.45),
        scope: R.chance(0.3),
        l: R.range(0.95, 1.1),
      });
    for (let u = -l / 2 + 0.6; u < l / 2 - 0.3; u += 1.2)
      LIGHT.can(ctx, u, Math.min(ctx.plan.get('sales')?.ceilY ?? 3, 3), 0.5, {
        lamp: 'neutral',
        k: 3.5,
        cone: 0.7,
      });
  });
}

// ---------------------------------------------------------------- barber
// hydraulic chair, front +z, back at z -0.32. The user's chair when loaded (Nov 21 inbox, story/barber_chair.glb, black
// leather, 1.12 m): its back where the code chair's back is, the footrest reaching 0.68 m out; else code-built.
export function barberChair(ctx, x, z, ry, o = {}) {
  if (modelBarberChair(ctx, x, z, ry)) return;
  const { G, M } = ctx,
    chrome = M.flat('#d9dcdf', { metal: 0.95, rough: 0.18 }),
    lea = M.surf('leather', { c: o.c || [120, 20, 24] }),
    blk = M.flat('#16181c', { rough: 0.5 });
  G.at(x, z, ry, () => {
    G.cylB(chrome, 0, 0, 0, 0.3, 0.03, { seg: 20 });
    G.cylB(chrome, 0, 0.03, 0, 0.07, 0.36, { seg: 12 });
    G.cylB(blk, 0, 0.39, 0, 0.12, 0.04, { seg: 12 });
    G.boxB(lea, 0, 0.45, 0.02, 0.5, 0.12, 0.5);
    G.box(lea, 0, 0.85, -0.24, 0.48, 0.66, 0.1, { rx: -0.12 });
    G.box(lea, 0, 1.24, -0.29, 0.26, 0.14, 0.1, { rx: -0.12 });
    G.box(chrome, 0, 1.15, -0.27, 0.03, 0.12, 0.02);
    for (const s of [-1, 1]) {
      G.box(lea, s * 0.3, 0.72, 0.02, 0.09, 0.06, 0.46);
      G.box(chrome, s * 0.3, 0.6, 0.18, 0.02, 0.2, 0.02);
      G.box(chrome, s * 0.3, 0.6, -0.14, 0.02, 0.2, 0.02);
    }
    G.box(chrome, 0, 0.3, 0.42, 0.36, 0.02, 0.16, { rx: 0.2 });
    G.box(chrome, 0, 0.42, 0.3, 0.04, 0.2, 0.02, { rx: 0.5 });
    G.box(chrome, 0.27, 0.5, -0.2, 0.08, 0.03, 0.03);
    ctx.solid(-0.35, 0, -0.32, 0.35, 0.9, 0.5, { occ: false });
    ctx.shadow(0, 0.05, 0.8, 0.9);
  });
}
function modelBarberPole(ctx, x, y, z, ry) {
  const parts = modelParts('barber_pole'),
    box = modelBox('barber_pole');
  if (!parts || !box) return false;
  const { G, M } = ctx;
  const inner = parts.filter((p) => /inner/i.test(p.material.name)),
    rest = parts.filter((p) => !/inner/i.test(p.material.name));
  const oz = -box.min.z + 0.004,
    oy = y - 0.05 - box.min.y;
  const at = new THREE.Matrix4().makeTranslation(0, oy, oz);
  // the inner cylinder's own axis (center of its footprint)
  const ib = new THREE.Box3();
  for (const p of inner) {
    p.geometry.computeBoundingBox();
    ib.union(p.geometry.boundingBox);
  }
  const cx = (ib.min.x + ib.max.x) / 2,
    cz = (ib.min.z + ib.max.z) / 2;
  G.at(
    x,
    z,
    ry,
    () => {
      for (const p of rest)
        G.add(
          M.adopt(p.material),
          p.geometry,
          at.clone().setPosition(0, oy - y, oz),
        );
      const dyn = ctx.dynHere(cx, oy - y, cz + oz, 0, (LG) => {
        for (const p of inner)
          LG.add(
            M.adopt(p.material),
            p.geometry,
            new THREE.Matrix4().makeTranslation(-cx, 0, -cz),
          );
      });
      ctx.anim.push((dt) => {
        dyn.rotation.y += dt * 1.6;
        dyn.updateMatrix();
      });
      if (
        typeof location !== 'undefined' &&
        /[?&]libtrace=1\b/.test(location.search)
      )
        (globalThis.__libPlaced ||= []).push({
          n: 'barber_pole',
          p: G.local(0, 0.05, 0.1, new THREE.Vector3()).toArray(),
          yaw: G.yaw(),
        }); // review shots
      LIGHT.glowPanel(ctx, 0, box.max.y * 0.55 + oy - y, oz + 0.1, {
        w: 0.15,
        h: 0.6,
        color: '#ffffff',
        k: 1.2,
      });
    },
    y,
  );
  return true;
}
function modelBarberChair(ctx, x, z, ry) {
  const box = modelBox('barber_chair');
  if (!box) return false;
  let ok = false;
  ctx.G.at(x, z, ry, () => {
    ok = libModel(ctx, 'barber_chair', 0, -0.32 - box.min.z, 0, -box.min.y);
    if (!ok) return;
    ctx.solid(-0.38, 0, -0.32, 0.38, 0.9, 0.62, { occ: false });
    ctx.shadow(0, 0.1, 0.85, 1.0);
  });
  return ok;
}
// mirror station against a wall (frame: wall at z = 0): counter with tools, big mirror, lamp bar, outlet strip; the chair stands in front
export function barberStation(ctx, x, z, ry, o = {}) {
  const { G, M, R } = ctx,
    w = o.w || 1.5,
    top = M.surf(
      o.top?.[0] || 'laminate',
      o.top?.[1] || { c: [240, 240, 236] },
    ),
    cab = M.surf(o.cab?.[0] || 'walnut', o.cab?.[1] || { c: [60, 40, 26] }),
    mirror = M.flat('#c9d4d8', { metal: 1, rough: 0.04, probe: 1 }),
    chrome = M.flat('#d9dcdf', { metal: 0.9, rough: 0.2 });
  G.at(x, z, ry, () => {
    G.boxB(cab, 0, 0, 0.22, w - 0.1, 0.84, 0.44);
    G.boxB(top, 0, 0.84, 0.23, w, 0.04, 0.46);
    for (let k = 0; k < 3; k++)
      G.box(
        chrome,
        -w / 2 + 0.3 + (k * (w - 0.6)) / 2,
        0.6,
        0.446,
        0.14,
        0.012,
        0.012,
      );
    G.box(M.flat('#16181c', {}), 0, 1.6, 0.012, w - 0.1, 1.2, 0.024);
    G.box(mirror, 0, 1.6, 0.026, w - 0.18, 1.1, 0.004);
    if (o.lamp !== false) {
      G.box(chrome, 0, 2.26, 0.06, w - 0.2, 0.05, 0.08);
      for (let k = 0; k < 5; k++)
        G.sphere(
          M.glow('#fff1d8', 2.2, 0),
          -w / 2 + 0.2 + (k * (w - 0.4)) / 4,
          2.22,
          0.1,
          0.03,
          {
            seg: 8,
          },
        );
      LIGHT.sconce(ctx, 0, 2.2, 0.08, {
        w: w - 0.4,
        lamp: 'warm',
        k: 2.6,
        c: '#d9dcdf',
      });
    }
    // tools: clippers, spray bottle, barbicide jar (blue), comb, brush, towels, cape on a hook
    const y = 0.88,
      jar = M.glass({ opacity: 0.5, tint: '#2ec4ff' });
    G.cylB(jar, -w / 2 + 0.22, y, 0.25, 0.05, 0.2, { seg: 12 });
    G.cylB(M.flat('#16181c', {}), -w / 2 + 0.22, y + 0.2, 0.25, 0.052, 0.02, {
      seg: 12,
    });
    for (let k = 0; k < 4; k++)
      G.box(
        M.flat(['#16181c', '#c8102e', '#f2f0ea'][k % 3], {}),
        -w / 2 + 0.2 + k * 0.012,
        y + 0.18,
        0.25,
        0.006,
        0.16,
        0.025,
        { rz: (k - 1.5) * 0.08 },
      );
    G.cylB(
      M.flat('#1554c0', { rough: 0.3 }),
      -w / 2 + 0.42,
      y,
      0.3,
      0.035,
      0.16,
      { seg: 10 },
    );
    G.boxB(
      M.flat('#16181c', {}),
      -w / 2 + 0.42,
      y + 0.16,
      0.3,
      0.03,
      0.04,
      0.05,
    );
    for (let k = 0; k < 2; k++) {
      G.box(
        M.flat(R.pick(['#16181c', '#2a2c30', '#c9a24a']), {
          rough: 0.35,
          metal: 0.3,
        }),
        0.05 + k * 0.16,
        y + 0.02,
        0.32,
        0.05,
        0.035,
        0.14,
        { ry: R.jit(0.4) },
      );
      G.tube(
        M.flat('#16181c', {}),
        [
          [0.05 + k * 0.16, y + 0.02, 0.25],
          [0.08 + k * 0.16, y + 0.01, 0.12],
          [0.1 + k * 0.1, y + 0.3, 0.02],
        ],
        0.004,
        { seg: 4 },
      );
    }
    G.box(
      M.flat('#16181c', {}),
      w / 2 - 0.3,
      y + 0.004,
      0.35,
      0.18,
      0.006,
      0.03,
      { ry: 0.3 },
    );
    G.boxB(
      M.surf('fabric', { c: [240, 240, 236] }),
      w / 2 - 0.2,
      y,
      0.2,
      0.25,
      0.08,
      0.2,
    );
    G.box(
      M.surf('fabric', { c: o.cape || [20, 20, 24] }),
      w / 2 - 0.02,
      1.35,
      0.05,
      0.25,
      0.7,
      0.02,
      { rz: 0.05 },
    );
    G.box(chrome, w / 2 - 0.02, 1.72, 0.03, 0.03, 0.03, 0.06);
    ctx.solid(-w / 2, 0, 0, w / 2, 0.88, 0.46, { occ: false });
    ctx.shadow(0, 0.22, w + 0.1, 0.6);
  });
}
export function waitingChairs(ctx, x, z, ry, n = 4, o = {}) {
  const { G, M } = ctx,
    seat = M.surf('leather', { c: o.c || [24, 24, 28] }),
    frame = M.flat('#b9bec3', { metal: 0.8, rough: 0.3 });
  G.at(x, z, ry, () => {
    const w = 0.55;
    G.box(frame, 0, 0.42, 0.02, n * w, 0.03, 0.05);
    for (const s of [-1, 1]) {
      G.boxB(frame, (s * n * w) / 2, 0, 0.1, 0.04, 0.42, 0.04);
      G.boxB(frame, (s * n * w) / 2, 0, 0.36, 0.04, 0.42, 0.04);
    }
    for (let i = 0; i < n; i++) {
      const cx = (-n * w) / 2 + (i + 0.5) * w;
      G.boxB(seat, cx, 0.44, 0.24, w - 0.05, 0.08, 0.46);
      G.box(seat, cx, 0.78, 0.04, w - 0.05, 0.5, 0.06, { rx: -0.1 });
      if (i < n - 1) G.box(frame, cx + w / 2, 0.65, 0.24, 0.03, 0.03, 0.4);
      ctx.poi('sit', cx, 0.24, 0, {});
    }
    ctx.solid((-n * w) / 2, 0, 0, (n * w) / 2, 0.55, 0.5, { occ: false });
    ctx.shadow(0, 0.24, n * w + 0.1, 0.6);
  });
}
// barber pole on a wall (frame: wall at z = 0, facing +z; y = the bottom of the code pole). The user's pole (Nov 21 inbox,
// story/barber_pole.glb, 0.95 m) when loaded: bracket on the wall, its striped inner cylinder turning; else code-built.
export function barberPole(ctx, x, y, z, ry, o = {}) {
  if (modelBarberPole(ctx, x, y, z, ry)) return;
  const { G, M } = ctx,
    h = o.h || 0.7,
    chrome = M.flat('#d9dcdf', { metal: 0.9, rough: 0.2 }),
    p = ctx.prints.make(
      'pole',
      64,
      256,
      (g, w, H) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, w, H);
        for (let i = -4; i < 12; i++) {
          g.fillStyle = i % 2 ? '#c8102e' : '#1554c0';
          g.beginPath();
          g.moveTo(0, i * 32);
          g.lineTo(w, i * 32 - 24);
          g.lineTo(w, i * 32 - 12);
          g.lineTo(0, i * 32 + 12);
          g.fill();
        }
      },
      { global: true, lit: 1.2, ch: 1 },
    );
  G.at(
    x,
    z,
    ry,
    () => {
      G.box(chrome, 0, 0, 0.05, 0.12, 0.05, 0.1);
      G.box(chrome, 0, h + 0.08, 0.05, 0.12, 0.05, 0.1);
      G.sphere(chrome, 0, h + 0.15, 0.08, 0.07, { seg: 12 });
      G.cyl(M.glass({ opacity: 0.18 }), 0, h / 2 + 0.04, 0.08, 0.065, h, {
        seg: 16,
      });
      const dyn = ctx.dynHere(0, 0.04, 0.08, 0, (LG) => {
        LG.add(
          p.mat,
          new THREE.CylinderGeometry(0.05, 0.05, h, 16, 1, true),
          new THREE.Matrix4().makeTranslation(0, h / 2, 0),
          { uvRect: p.rect },
        );
      });
      ctx.anim.push((dt) => {
        dyn.rotation.y += dt * 1.6;
        dyn.updateMatrix();
      });
      LIGHT.glowPanel(ctx, 0, h / 2, 0.15, {
        w: 0.15,
        h,
        color: '#ffffff',
        k: 1.2,
      });
    },
    y,
  );
}

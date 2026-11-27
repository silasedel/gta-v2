// Nico's house, part 76: the bathroom and the hall / laundry nook.
// Bathroom: tiled tub-shower on the north wall (curtain on rings, shower head, valve, running water + steam), toilet with a
// working lid and flush handle, one-piece vanity with a faucet, a medicine cabinet whose mirror door opens, towels, toiletries,
// linen shelves, exhaust fan and lights on the wall switch, mildew. Hall: stacked washer-dryer, detergent shelf, breaker panel
// (door opens), coat hooks (rain jacket, hat, dive mask), boot tray, broom, tide clock, ceiling light on its switch.
// Interactions: shower, toilet, faucet, medicine_cabinet, switch_bath, breaker_panel, switch_hall.
// Lights: bath_ceiling, bath_vanity, hall_ceiling.
export const order = 76;

export function build(ctx) {
  const { THREE, kit, plan: P, col } = ctx,
    I = ctx.int,
    M = kit.M,
    mm = kit.mulM,
    imat = ctx.imat,
    F = P.F,
    CE = F + P.ceilH,
    C = P.colors;
  const r = kit.rng(7676),
    V = (c, a = 0.05) => kit.vary(c, r, a),
    PI = Math.PI;
  const BX0 = 4.055,
    BX1 = 6.45,
    BZ0 = -3.05,
    BZ1 = -0.055,
    HX0 = 2.055,
    HX1 = 3.945;

  // ---------- materials ----------
  const WD = imat.pbr('wood_cabinet_worn_long', { rep: 0.8, gain: 3.1 }),
    IP = imat.paint({ peel: 'a', fade: 0.1 }),
    TILE = imat.pbr('long_white_tiles', { rep: 1.8, gain: 1.5 });
  const COT = imat.pbr('cotton_jersey', {
      rep: 0.35,
      side: THREE.DoubleSide,
      gain: 1.5,
    }),
    TER = imat.pbr('terry_cloth', {
      rep: 0.3,
      side: THREE.DoubleSide,
      gain: 1.5,
    }),
    RUG = imat.pbr('tatami_mat', { rep: 0.5, gain: 1.5 });
  const PL = imat.plastic(),
    PLG = imat.plasticGloss(),
    PAPER = imat.matte(),
    MP = imat.metalPaint(),
    STL = imat.steel(),
    RUB = imat.rubber(),
    CER = imat.ceramic(),
    CHR = imat.chrome();
  const glow = (name, base, em) => {
    const m = new THREE.MeshStandardMaterial({
      color: base,
      emissive: em,
      emissiveIntensity: 0,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    m.name = name;
    m.userData.uvScale = 1;
    return kit.setIndirect(m);
  };
  const GBATH = glow('bath_glow', 0xe9e6dc, 0xfff0d0),
    GHALL = glow('hall_glow', 0xe9e4d4, 0xffd9a0);

  // ---------- helpers (same family as part 74) ----------
  const sm = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const vn = (x, y, s = 0) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = x - xi,
      fy = y - yi,
      ax = fx * fx * (3 - 2 * fx),
      ay = fy * fy * (3 - 2 * fy),
      h = (a, b) => kit.hash(a, b, s);
    return (
      h(xi, yi) * (1 - ax) * (1 - ay) +
      h(xi + 1, yi) * ax * (1 - ay) +
      h(xi, yi + 1) * (1 - ax) * ay +
      h(xi + 1, yi + 1) * ax * ay
    );
  };
  const ridge = (v) => 1 - Math.abs(2 * v - 1);
  const US = (m) => m.userData.uvScale || 1;
  const bx = (bt, m, sx, sy, sz, x, y, z, c, o = {}) =>
    bt.box(m, sx, sy, sz, M(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), {
      color: c,
      bevel: 0.004,
      wear: 0.08,
      rand: r,
      ...o,
    });
  const cy = (bt, m, rt, rb, h, x, y, z, c, o = {}) =>
    bt.cyl(m, rt, rb, h, M(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), {
      color: c,
      seg: 12,
      ...o,
    });
  const add = (bt, m, g, m4, c, uw = 1, vh = 1, o = {}) =>
    bt.geo(m, g, m4, {
      color: c,
      uvMul: [uw / US(m), vh / US(m)],
      uvOff: [r() * 4, r() * 4],
      ...o,
    });
  const rboxG = (sx, sy, sz, rad, o = {}) => {
    const nb = o.nb ?? 2,
      ni = o.ni ?? 1,
      n = nb * 2 + ni,
      h = [sx / 2, sy / 2, sz / 2],
      rr = Math.min(rad, h[0], h[1], h[2]);
    const g = new THREE.BoxGeometry(sx, sy, sz, n, n, n),
      p = g.attributes.position,
      nr = g.attributes.normal,
      uv = g.attributes.uv;
    const remap = (v, hh) => {
      const i = Math.round(((v / hh + 1) / 2) * n),
        k = i < nb ? i : i > n - nb ? n - i : -1;
      if (k < 0) return -(hh - rr) + ((i - nb) / ni) * 2 * (hh - rr);
      const e = hh - rr + rr * Math.tan(((1 - k / nb) * PI) / 4);
      return i < nb ? -e : e;
    };
    for (let i = 0; i < p.count; i++) {
      const v = [
          remap(p.getX(i), h[0]),
          remap(p.getY(i), h[1]),
          remap(p.getZ(i), h[2]),
        ],
        c = v.map((a, k) => Math.max(-(h[k] - rr), Math.min(h[k] - rr, a)));
      let d = [v[0] - c[0], v[1] - c[1], v[2] - c[2]];
      const l = Math.hypot(d[0], d[1], d[2]) || 1;
      d = [d[0] / l, d[1] / l, d[2] / l];
      let q = [c[0] + d[0] * rr, c[1] + d[1] * rr, c[2] + d[2] * rr];
      const ax =
        Math.abs(nr.getX(i)) > 0.5 ? 0 : Math.abs(nr.getY(i)) > 0.5 ? 1 : 2;
      uv.setXY(i, q[(ax + 1) % 3], q[(ax + 2) % 3]);
      if (o.def) q = o.def(q, d) || q;
      p.setXYZ(i, q[0], q[1], q[2]);
      nr.setXYZ(i, d[0], d[1], d[2]);
    }
    return g;
  };
  const rbox = (bt, m, sx, sy, sz, rad, m4, c, o = {}) =>
    add(bt, m, rboxG(sx, sy, sz, rad, o), m4, c);
  const blobG = (fn, ws = 16, hs = 10) => {
    const g = new THREE.SphereGeometry(1, ws, hs),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const q = fn([p.getX(i), p.getY(i), p.getZ(i)]);
      p.setXYZ(i, q[0], q[1], q[2]);
    }
    g.computeVertexNormals();
    return g;
  };
  const blob = (bt, m, rx, ry, rz, m4, c, o = {}) => {
    const s = o.seed ?? r() * 50,
      a = o.amp ?? 0.25;
    return add(
      bt,
      m,
      blobG(
        (d) => {
          const k =
            1 + (vn(d[0] * 2.2 + s, d[1] * 2.2 + d[2] * 1.7 + s) - 0.5) * 2 * a;
          return [d[0] * rx * k, d[1] * ry * k, d[2] * rz * k];
        },
        14,
        9,
      ),
      m4,
      c,
      (rx + rz) * 3,
      ry * 3,
    );
  };
  const surfG = (nu, nv, fn) => {
    const pos = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const q = fn(i / nu, j / nv);
        pos.push(q[0], q[1], q[2]);
        uv.push(q[3] ?? i / nu, q[4] ?? j / nv);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i,
          b = a + 1,
          c = a + nu + 1,
          d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const surf = (bt, m, nu, nv, fn, c) => add(bt, m, surfG(nu, nv, fn), null, c);
  const outward = (g, inv) => {
    const p = g.attributes.position,
      n = g.attributes.normal;
    let s = 0;
    for (let i = 0; i < p.count; i++)
      s += p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i);
    if (s < 0 !== !!inv) {
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const t = ix[i];
        ix[i] = ix[i + 1];
        ix[i + 1] = t;
      }
      for (let i = 0; i < n.count; i++)
        n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    }
    return g;
  };
  const lathe = (bt, m, pts, m4, c, seg = 16, inv = false) => {
    let rs = 0,
      y0 = 1e9,
      y1 = -1e9;
    for (const q of pts) {
      rs = Math.max(rs, q[0]);
      y0 = Math.min(y0, q[1]);
      y1 = Math.max(y1, q[1]);
    }
    return add(
      bt,
      m,
      outward(
        new THREE.LatheGeometry(
          pts.map((q) => new THREE.Vector2(q[0], q[1])),
          seg,
        ),
        inv,
      ),
      m4,
      c,
      6.28 * rs,
      y1 - y0,
    );
  };
  // towel hanging over a bar that runs along `axis` ('x' | 'z'); front drop d0, back drop d1, toward +n (the room side)
  const towel = (bt, cx, y, cz, axis, w, d0, d1, nSign, c, m = COT) =>
    surf(
      bt,
      m,
      22,
      10,
      (u, v) => {
        const d = -d1 + u * (d0 + d1),
          s = (v - 0.5) * w,
          a = Math.abs(d),
          off =
            nSign *
            (0.014 * Math.tanh(d / 0.012) +
              0.008 * Math.sin(s * 30 + d * 9) * Math.min(1, a / 0.2)),
          yy =
            y +
            0.012 -
            Math.sqrt(d * d + 0.0002) +
            0.006 * Math.sin(s * 9 + 1) * Math.min(1, a / 0.3);
        return axis === 'x'
          ? [cx + s, yy, cz + off, d, s]
          : [cx + off, yy, cz + s, d, s];
      },
      c,
    );

  // ---------- art atlas (labels, curtain print, tide clock, panel schedule) and a transparent grime atlas ----------
  const AW = 1024,
    AH = 1024,
    REG = {
      curtain: [0, 0, 512, 768],
      tide: [512, 0, 384, 384],
      breaker: [512, 384, 256, 384],
      deterg: [768, 384, 128, 160],
      bleach: [896, 384, 128, 160],
      pills: [768, 544, 256, 64],
      sunscr: [768, 608, 128, 128],
      note: [0, 768, 256, 160],
      mag: [256, 768, 192, 256],
      shamp: [448, 768, 192, 128],
      firstaid: [640, 768, 128, 128],
      softener: [896, 608, 128, 128],
    };
  const ART = imat.art(
    'bath_hall_atlas',
    AW,
    AH,
    (g) => {
      const HV = 'Helvetica Neue, Arial, sans-serif',
        HAND = 'Bradley Hand, Marker Felt, Comic Sans MS, cursive',
        IMP = 'Impact, Haettenschweiler, Arial Narrow Bold, sans-serif',
        SER = 'Georgia, Times New Roman, serif';
      const T = (s, x, y, px, c, o = {}) => {
        g.save();
        g.translate(x, y);
        if (o.rot) g.rotate(o.rot);
        g.font = `${o.wt ?? 700} ${px}px ${o.ff ?? HV}`;
        g.textAlign = o.al ?? 'center';
        g.textBaseline = 'middle';
        g.fillStyle = c;
        g.fillText(s, 0, 0, o.max);
        g.restore();
      };
      const reg = (k, fn) => {
        const [x, y, w, h] = REG[k];
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        g.translate(x, y);
        fn(w, h, kit.rng(x * 7 + y + 5));
        g.restore();
      };
      g.fillStyle = '#e8e4d8';
      g.fillRect(0, 0, AW, AH);
      reg('curtain', (w, h, q) => {
        g.fillStyle = '#e4ebe8';
        g.fillRect(0, 0, w, h);
        const fish = (x, y, s, c, fl) => {
          g.save();
          g.translate(x, y);
          g.scale(fl ? -1 : 1, 1);
          g.fillStyle = c;
          g.beginPath();
          g.ellipse(0, 0, s, s * 0.5, 0, 0, 6.3);
          g.fill();
          g.beginPath();
          g.moveTo(-s * 0.8, 0);
          g.lineTo(-s * 1.5, -s * 0.5);
          g.lineTo(-s * 1.5, s * 0.5);
          g.closePath();
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.7)';
          g.fillRect(-s * 0.1, -s * 0.48, s * 0.16, s * 0.96);
          g.fillStyle = '#223';
          g.beginPath();
          g.arc(s * 0.6, -s * 0.1, s * 0.08, 0, 6.3);
          g.fill();
          g.restore();
        };
        for (let i = 0; i < 40; i++) {
          const x = q() * w,
            y = q() * h * 0.9;
          if (i % 4 === 3) {
            g.strokeStyle = 'rgba(70,150,130,0.55)';
            g.lineWidth = 5;
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(x, y + 50);
            g.bezierCurveTo(x - 16, y + 25, x + 16, y, x, y - 30);
            g.stroke();
          } else
            fish(
              x,
              y,
              16 + q() * 14,
              [
                'rgba(240,130,70,0.75)',
                'rgba(60,140,170,0.7)',
                'rgba(240,200,80,0.75)',
              ][i % 3],
              q() > 0.5,
            );
        }
        for (let i = 0; i < 60; i++) {
          g.strokeStyle = 'rgba(120,170,190,0.35)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(q() * w, q() * h, 3 + q() * 5, 0, 6.3);
          g.stroke();
        }
        const m = g.createLinearGradient(0, h * 0.72, 0, h);
        m.addColorStop(0, 'rgba(90,80,50,0)');
        m.addColorStop(1, 'rgba(70,62,40,0.5)');
        g.fillStyle = m;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 500; i++) {
          g.fillStyle = `rgba(${(40 + q() * 40) | 0},${(50 + q() * 30) | 0},${(30 + q() * 20) | 0},${q() * 0.5})`;
          const y = h - Math.pow(q(), 2.2) * h * 0.3;
          g.beginPath();
          g.arc(q() * w, y, 1 + q() * 4, 0, 6.3);
          g.fill();
        }
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.fillRect(0, 0, w, 26);
      });
      reg('tide', (w, h, q) => {
        g.fillStyle = '#efe6cc';
        g.fillRect(0, 0, w, h);
        const cx = w / 2,
          cy = h / 2;
        g.fillStyle = '#f6f0dc';
        g.beginPath();
        g.arc(cx, cy, 180, 0, 6.3);
        g.fill();
        g.strokeStyle = '#1c4458';
        g.lineWidth = 5;
        g.beginPath();
        g.arc(cx, cy, 174, 0, 6.3);
        g.stroke();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.2832 - PI / 2;
          g.lineWidth = i % 6 === 0 ? 6 : 3;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * 150, cy + Math.sin(a) * 150);
          g.lineTo(cx + Math.cos(a) * 170, cy + Math.sin(a) * 170);
          g.stroke();
          if (i % 6)
            T(
              String(i < 6 ? 6 - i : 12 - i),
              cx + Math.cos(a) * 128,
              cy + Math.sin(a) * 128,
              22,
              '#1c4458',
            );
        }
        T('HIGH TIDE', cx, cy - 122, 20, '#b5523a');
        T('LOW TIDE', cx, cy + 124, 20, '#1c6a7a');
        T('HOURS TO', cx - 76, cy - 14, 11, '#556');
        T('HIGH', cx - 76, cy + 2, 11, '#556');
        T('HOURS TO', cx + 76, cy - 14, 11, '#556');
        T('LOW', cx + 76, cy + 2, 11, '#556');
        T('Southline Bar', cx, cy + 56, 17, '#1c4458', {
          ff: SER,
          wt: 'italic 400',
        });
        g.strokeStyle = '#1c6a7a';
        g.lineWidth = 2;
        g.beginPath();
        for (let x = -50; x <= 50; x += 4)
          g.lineTo(cx + x, cy + 80 + Math.sin(x * 0.2) * 5);
        g.stroke();
        g.save();
        g.translate(cx, cy);
        g.rotate(0.95);
        g.fillStyle = '#1a1a1e';
        g.beginPath();
        g.moveTo(-7, 24);
        g.lineTo(0, -142);
        g.lineTo(7, 24);
        g.closePath();
        g.fill();
        g.restore();
        g.fillStyle = '#b08a4a';
        g.beginPath();
        g.arc(cx, cy, 10, 0, 6.3);
        g.fill();
      });
      reg('breaker', (w, h, q) => {
        g.fillStyle = '#e9e5d6';
        g.fillRect(0, 0, w, h);
        T('CIRCUIT DIRECTORY', w / 2, 20, 15, '#222');
        g.strokeStyle = '#555';
        g.lineWidth = 1;
        const L = [
          'MAIN 100A',
          'kitchen',
          'fridge',
          'A/C wind.',
          'water htr',
          'bath + hall',
          'bedroom',
          'living rm',
          'washer',
          'DRYER 30A',
          'dock lights',
          'bilge pump',
          'porch',
          'spare',
          'do NOT touch',
          '??',
        ];
        for (let i = 0; i < 16; i++) {
          const cx = (i % 2) * (w / 2) + 8,
            cy = 40 + Math.floor(i / 2) * 41;
          g.strokeRect(cx, cy, w / 2 - 16, 38);
          T(String(i + 1), cx + 12, cy + 19, 12, '#222');
          T(
            L[i],
            cx + 26,
            cy + 20,
            i === 14 ? 13 : 15,
            i === 14 ? '#b03030' : '#1f2a44',
            {
              ff: HAND,
              al: 'left',
              rot: (q() - 0.5) * 0.05,
            },
          );
        }
      });
      const label = (k, bg, fn) =>
        reg(k, (w, h, q) => {
          g.fillStyle = bg;
          g.fillRect(0, 0, w, h);
          fn(w, h, q);
        });
      label('deterg', '#e86a2a', (w, h) => {
        g.fillStyle = '#f9e24a';
        g.beginPath();
        g.arc(w / 2, 62, 46, 0, 6.3);
        g.fill();
        g.fillStyle = '#1c4aa0';
        g.beginPath();
        g.arc(w / 2, 62, 34, 0, 6.3);
        g.fill();
        T('SURGE', w / 2, 62, 19, '#fff', { ff: IMP, wt: 400 });
        T('LAUNDRY', w / 2, 122, 15, '#fff');
        T('64 LOADS', w / 2, 142, 11, '#fff3c0');
      });
      label('bleach', '#f4f4f0', (w, h) => {
        g.fillStyle = '#1c5ab0';
        g.fillRect(0, 30, w, 70);
        T('BLEACH', w / 2, 60, 28, '#fff', { ff: IMP, wt: 400 });
        T('regular', w / 2, 86, 12, '#cfe0ff');
        T('1 GAL', w / 2, 124, 13, '#1c5ab0');
        g.fillStyle = '#e0c020';
        g.fillRect(0, 140, w, 8);
      });
      reg('pills', (w, h, q) => {
        for (let i = 0; i < 3; i++) {
          g.fillStyle = '#f4f2ea';
          g.fillRect(i * 85, 0, 84, h);
          g.fillStyle = ['#2a6ab0', '#b03a3a', '#3a8a5a'][i];
          g.fillRect(i * 85, 0, 84, 12);
          T(
            ['IBUPROFEN', 'ALLERGY', 'MOTION EASE'][i],
            i * 85 + 42,
            26,
            10,
            '#222',
          );
          g.fillStyle = '#888';
          for (let j = 0; j < 3; j++)
            g.fillRect(i * 85 + 8, 38 + j * 7, 50 + q() * 18, 2);
        }
      });
      label('sunscr', '#f2a23a', (w, h) => {
        g.fillStyle = '#fff3c0';
        g.beginPath();
        g.arc(w / 2, 46, 26, 0, 6.3);
        g.fill();
        T('SPF', w / 2, 84, 16, '#fff');
        T('50', w / 2, 108, 30, '#fff', { ff: IMP, wt: 400 });
      });
      label('note', '#f3ecd0', (w, h) => {
        T("DON'T OVERLOAD", w / 2, 40, 24, '#b03030', { ff: HAND });
        T('belt slips  -N', w / 2, 76, 20, '#1f2a44', { ff: HAND });
        T('(kick it if it stops)', w / 2, 114, 16, '#1f2a44', {
          ff: HAND,
          rot: -0.04,
        });
        g.fillStyle = 'rgba(200,200,180,0.7)';
        g.fillRect(w / 2 - 30, 0, 60, 14);
      });
      label('mag', '#1c5a6a', (w, h, q) => {
        T('SALT', w / 2, 34, 40, '#f6f0dc', { ff: IMP, wt: 400 });
        T('& SKIFF', w / 2, 68, 22, '#f2a23a', { ff: IMP, wt: 400 });
        g.fillStyle = '#f6c36a';
        g.fillRect(14, 90, w - 28, 110);
        g.fillStyle = '#1d4458';
        g.fillRect(14, 160, w - 28, 40);
        g.fillStyle = '#e9e6dc';
        g.beginPath();
        g.moveTo(40, 160);
        g.lineTo(140, 160);
        g.lineTo(150, 146);
        g.lineTo(132, 174);
        g.lineTo(48, 174);
        g.closePath();
        g.fill();
        T('TARPON ON THE FLATS', w / 2, 218, 11, '#fff');
        T('fix your own outboard', w / 2, 236, 10, '#cfe6e2');
      });
      label('shamp', '#2a8a7a', (w, h) => {
        T('2 in 1', w / 2, 36, 26, '#fff', { ff: IMP, wt: 400 });
        T('SHAMPOO', w / 2, 70, 18, '#dff');
        T('ocean mint', w / 2, 96, 13, '#bfe', { ff: SER, wt: 'italic 400' });
      });
      label('firstaid', '#f4f4f0', (w, h) => {
        g.fillStyle = '#c0392b';
        g.fillRect(w / 2 - 12, 22, 24, 64);
        g.fillRect(w / 2 - 32, 42, 64, 24);
        T('FIRST AID', w / 2, 106, 15, '#c0392b');
      });
      label('softener', '#6a8ad0', (w, h) => {
        T('DRYER', w / 2, 40, 22, '#fff', { ff: IMP, wt: 400 });
        T('SHEETS', w / 2, 66, 22, '#fff', { ff: IMP, wt: 400 });
        T('120 ct', w / 2, 98, 13, '#e0e8ff');
      });
    },
    { rough: 0.7, side: THREE.DoubleSide },
  );
  const artOpt = (k, fl) => {
    const q = REG[k];
    return {
      uvMul: [((fl ? -1 : 1) * q[2]) / AW, q[3] / AH],
      uvOff: [(q[0] + (fl ? q[2] : 0)) / AW, 1 - (q[1] + q[3]) / AH],
    };
  };
  const art = (bt, k, g, m4, fl) => bt.geo(ART, g, m4, artOpt(k, fl));
  const cylLabel = (bt, k, rad, h, m4, arc = PI) =>
    art(
      bt,
      k,
      new THREE.CylinderGeometry(rad, rad, h, 14, 1, true, -arc / 2, arc),
      m4,
    );
  const GR = {
    corner: [0, 0, 256, 256],
    speck: [256, 0, 256, 256],
    strip: [0, 256, 512, 128],
    drip: [0, 384, 512, 128],
  };
  const GRIME = imat.art(
    'bath_grime',
    512,
    512,
    (g) => {
      g.clearRect(0, 0, 512, 512);
      const q = kit.rng(91);
      for (let i = 0; i < 620; i++) {
        const a = (q() * PI) / 2,
          d = Math.pow(q(), 1.8) * 250;
        g.fillStyle = `rgba(${(38 + q() * 30) | 0},${(44 + q() * 26) | 0},${(30 + q() * 18) | 0},${0.04 + q() * 0.2 * (1 - d / 250)})`;
        g.beginPath();
        g.arc(
          Math.cos(a) * d,
          Math.sin(a) * d,
          1 + q() * 6 * (1 - d / 300),
          0,
          6.3,
        );
        g.fill();
      }
      for (let i = 0; i < 420; i++) {
        const x = 256 + 128 + (q() + q() + q() - 1.5) * 90,
          y = 128 + (q() + q() + q() - 1.5) * 90;
        g.fillStyle = `rgba(${(30 + q() * 30) | 0},${(36 + q() * 26) | 0},${(24 + q() * 16) | 0},${0.1 + q() * 0.35})`;
        g.beginPath();
        g.arc(
          Math.max(262, Math.min(506, x)),
          Math.max(6, Math.min(250, y)),
          1 + q() * 4,
          0,
          6.3,
        );
        g.fill();
      }
      for (let i = 0; i < 520; i++) {
        const y = 256 + 128 - Math.pow(q(), 2.5) * 110;
        g.fillStyle = `rgba(${(40 + q() * 30) | 0},${(44 + q() * 26) | 0},${(30 + q() * 16) | 0},${0.08 + q() * 0.3})`;
        g.beginPath();
        g.arc(q() * 512, y - 4, 1 + q() * 3.5, 0, 6.3);
        g.fill();
      }
      for (let i = 0; i < 26; i++) {
        const x = 10 + q() * 492,
          l = 30 + q() * 90,
          lg = g.createLinearGradient(0, 388, 0, 388 + l);
        lg.addColorStop(0, `rgba(120,70,30,${0.25 + q() * 0.3})`);
        lg.addColorStop(1, 'rgba(120,70,30,0)');
        g.fillStyle = lg;
        g.fillRect(x, 388, 2 + q() * 5, l);
      }
    },
    { transparent: true, rough: 0.9 },
  );
  const grime = (k, w, h, m4, fl) => {
    const q = GR[k];
    I.geo(GRIME, new THREE.PlaneGeometry(w, h), m4, {
      uvMul: [((fl ? -1 : 1) * q[2]) / 512, q[3] / 512],
      uvOff: [(q[0] + (fl ? q[2] : 0)) / 512, 1 - (q[1] + q[3]) / 512],
    });
  };

  // ---------- shared light / switch logic ----------
  const night = (t) => t < 6.5 || t > 18.5,
    switches = [];
  const plate = (wallX, y, z, face) => {
    bx(I, PLG, 0.007, 0.118, 0.072, wallX + face * 0.0035, y, z, 0xe9e4d6, {
      bevel: 0.003,
    });
    bx(
      I,
      PLG,
      0.014,
      0.024,
      0.011,
      wallX + face * 0.009,
      y + 0.005,
      z,
      0xf4f1e8,
      {
        rz: face * 0.35,
        bevel: 0.003,
      },
    );
  };
  const mkSwitch = (id, label, pos, lights, glowM, gi) => {
    const s = { manual: null, lights, on: false, glowM, gi };
    switches.push(s);
    ctx.addInteract({
      id,
      kind: 'switch',
      label: () => (s.on ? 'Turn off ' : 'Turn on ') + label,
      radius: 1.1,
      pos,
      use: () => {
        s.manual = !s.on;
        s.on = s.manual;
        for (const l of lights) l.on = s.on;
        return s.on;
      },
    });
    return s;
  };
  let wasNight = null;
  ctx.updaters.push((dt, env) => {
    const n = night(env?.timeOfDay ?? ctx.time ?? 12);
    if (wasNight !== n) {
      wasNight = n;
      for (const s of switches) s.manual = null;
    }
    for (const s of switches) {
      s.on = s.manual ?? n;
      for (const l of s.lights) l.on = s.on;
      s.glowM.emissiveIntensity +=
        ((s.on ? s.gi : 0) - s.glowM.emissiveIntensity) * Math.min(1, dt * 10);
    }
  });
  const dome = (x, z, GM, rad = 0.14) => {
    cy(I, MP, rad + 0.012, rad + 0.02, 0.022, x, CE - 0.011, z, 0xd8d3c4, {
      seg: 24,
    });
    add(
      I,
      GM,
      new THREE.SphereGeometry(rad, 22, 8, 0, 6.2832, PI * 0.5, PI * 0.5),
      M(x, CE - 0.018, z, 0, 0, 0, 1, 0.55, 1),
      0xffffff,
      0.8,
      0.2,
    );
    cy(I, STL, 0.008, 0.008, 0.012, x, CE - 0.018 - rad * 0.55, z, 0xb0a070, {
      seg: 8,
    });
  };

  // =====================================================================================================================
  // BATHROOM
  // =====================================================================================================================
  const TX0 = 4.93,
    TX1 = BX1,
    TZ0 = BZ0,
    TZ1 = -2.29,
    TXC = (TX0 + TX1) / 2,
    TZC = (TZ0 + TZ1) / 2,
    TR = F + 0.42,
    WHITE = 0xe9e6dc;
  // wet wall at the west end of the tub (holds the valve and the shower head)
  bx(
    I,
    IP,
    0.1,
    P.ceilH,
    0.78,
    TX0 - 0.05,
    F + P.ceilH / 2,
    TZC + 0.01,
    V(C.trim, 0.02),
    {
      wear: 0.06,
      grain: 1,
    },
  );
  col.box(TX0 - 0.05, F + P.ceilH / 2, TZC + 0.01, 0.1, P.ceilH, 0.78, {
    tag: 'wall',
  });
  // tub
  rbox(I, CER, 1.52, 0.4, 0.03, 0.012, M(TXC, F + 0.2, TZ1 - 0.015), WHITE);
  bx(I, CER, 1.3, 0.25, 0.008, TXC, F + 0.19, TZ1 + 0.001, 0xe2dfd4, {
    bevel: 0.004,
  });
  rbox(I, CER, 1.52, 0.045, 0.1, 0.02, M(TXC, TR - 0.022, TZ1 - 0.05), WHITE, {
    ni: 3,
  });
  rbox(I, CER, 1.52, 0.045, 0.07, 0.02, M(TXC, TR - 0.022, TZ0 + 0.035), WHITE);
  rbox(I, CER, 0.13, 0.045, 0.76, 0.02, M(TX0 + 0.065, TR - 0.022, TZC), WHITE);
  rbox(I, CER, 0.1, 0.045, 0.76, 0.02, M(TX1 - 0.05, TR - 0.022, TZC), WHITE);
  bx(I, CER, 1.32, 0.02, 0.58, TXC + 0.015, F + 0.075, TZC - 0.01, 0xe6e3d8);
  bx(I, CER, 1.32, 0.35, 0.02, TXC + 0.015, F + 0.235, TZ1 - 0.11, WHITE, {
    rx: -0.08,
  });
  bx(I, CER, 1.32, 0.35, 0.02, TXC + 0.015, F + 0.235, TZ0 + 0.075, WHITE, {
    rx: 0.06,
  });
  bx(I, CER, 0.02, 0.35, 0.6, TX0 + 0.135, F + 0.235, TZC - 0.01, WHITE, {
    rz: 0.1,
  });
  bx(I, CER, 0.02, 0.36, 0.6, TX1 - 0.13, F + 0.235, TZC - 0.01, WHITE, {
    rz: -0.3,
  });
  cy(I, CHR, 0.026, 0.026, 0.004, TX0 + 0.3, F + 0.087, TZC, 0xd8d8d4, {
    seg: 14,
  });
  cy(I, CHR, 0.03, 0.03, 0.008, TX0 + 0.15, F + 0.3, TZC, 0xd8d8d4, {
    rz: PI / 2 + 0.1,
    seg: 14,
  });
  cy(I, RUB, 0.022, 0.018, 0.016, TX0 + 0.42, F + 0.093, TZC + 0.1, 0xe8e4d8, {
    seg: 10,
  });
  for (let i = 0; i < 7; i++)
    bx(
      I,
      RUB,
      0.34,
      0.002,
      0.018,
      TXC + 0.1,
      F + 0.086,
      TZC - 0.2 + i * 0.065,
      0xd8d5c8,
      {
        bevel: 0,
      },
    ); // anti-slip strips
  col.box(TXC, F + 0.21, TZC, 1.52, 0.42, 0.76, { tag: 'furniture' });
  // tile surround (north wall with the window cut-out, east wall, wet wall) with a bullnose cap
  const TT = F + 2.05,
    tileH = TT - TR;
  bx(
    I,
    TILE,
    0.69,
    tileH,
    0.012,
    6.105,
    TR + tileH / 2,
    BZ0 + 0.006,
    0xffffff,
    {
      bevel: 0.002,
      grain: 0,
    },
  );
  bx(I, TILE, 0.83, 0.76, 0.012, 5.345, TR + 0.38, BZ0 + 0.006, 0xffffff, {
    bevel: 0.002,
    grain: 0,
  });
  bx(I, TILE, 0.012, tileH, 0.76, BX1 - 0.006, TR + tileH / 2, TZC, 0xffffff, {
    bevel: 0.002,
    grain: 2,
  });
  bx(I, TILE, 0.012, tileH, 0.76, TX0 + 0.006, TR + tileH / 2, TZC, 0xffffff, {
    bevel: 0.002,
    grain: 2,
  });
  bx(I, CER, 0.69, 0.022, 0.018, 6.105, TT + 0.011, BZ0 + 0.009, WHITE, {
    bevel: 0.008,
  });
  bx(I, CER, 0.018, 0.022, 0.76, BX1 - 0.009, TT + 0.011, TZC, WHITE, {
    bevel: 0.008,
  });
  bx(I, CER, 0.018, 0.022, 0.76, TX0 + 0.009, TT + 0.011, TZC, WHITE, {
    bevel: 0.008,
  });
  // ceramic soap dish with a worn bar of soap, shampoo bottles on the rim, a razor, a loofah on the shower arm
  rbox(I, CER, 0.14, 0.02, 0.09, 0.008, M(6.1, F + 1.12, BZ0 + 0.055), WHITE);
  rbox(
    I,
    PLG,
    0.075,
    0.022,
    0.05,
    0.01,
    M(6.1, F + 1.14, BZ0 + 0.055, 0, 0.2, 0),
    0xd9e6c0,
  );
  const bottle = (bt, x, y, z, rad, h, c, cap, lab) => {
    const m4 = M(x, y, z, 0, r() * 6, 0);
    bt.geo(
      PLG,
      rboxG(rad * 2, h, rad * 1.5, rad * 0.6),
      mm(m4, M(0, h / 2, 0)),
      {
        color: kit.rgb(c),
      },
    );
    bt.cyl(PL, rad * 0.45, rad * 0.45, h * 0.16, mm(m4, M(0, h * 1.08, 0)), {
      color: kit.rgb(cap),
      seg: 10,
    });
    if (lab)
      art(
        bt,
        lab,
        new THREE.PlaneGeometry(rad * 1.5, h * 0.5),
        mm(m4, M(0, h * 0.5, rad * 0.76)),
      );
  };
  bottle(I, 6.36, TR, BZ0 + 0.06, 0.036, 0.19, 0x2a8a7a, 0x1a1a1c, 'shamp');
  bottle(I, 6.25, TR, BZ0 + 0.05, 0.03, 0.16, 0xe8d8a0, 0xffffff);
  bottle(I, 6.38, TR, BZ0 + 0.16, 0.028, 0.13, 0x3a5a9a, 0x3a5a9a);
  cy(I, PLG, 0.03, 0.026, 0.07, 6.39, TR + 0.035, -2.52, 0xd8603a, { seg: 12 });
  bx(I, PL, 0.012, 0.012, 0.11, 5.5, TR + 0.006, BZ0 + 0.04, 0x2a6a9a, {
    ry: 0.5,
    bevel: 0.004,
  });
  bx(I, STL, 0.04, 0.008, 0.014, 5.47, TR + 0.008, BZ0 + 0.085, 0xb9b6ac, {
    ry: 0.5,
    bevel: 0.002,
  });
  // valve, spout, shower arm and head
  const SZ = TZC + 0.01,
    SXF = TX0 + 0.012;
  cy(I, CHR, 0.075, 0.075, 0.008, SXF + 0.004, F + 1.1, SZ, 0xd8d8d4, {
    rz: PI / 2,
    seg: 20,
  });
  cy(I, CHR, 0.03, 0.035, 0.05, SXF + 0.03, F + 1.1, SZ, 0xd8d8d4, {
    rz: PI / 2,
    seg: 14,
  });
  bx(I, CHR, 0.016, 0.1, 0.022, SXF + 0.06, F + 1.06, SZ + 0.02, 0xd8d8d4, {
    rx: -0.5,
    bevel: 0.006,
  });
  cy(I, CHR, 0.024, 0.027, 0.13, SXF + 0.065, F + 0.58, SZ, 0xd8d8d4, {
    rz: PI / 2,
    seg: 12,
  });
  cy(I, CHR, 0.036, 0.036, 0.006, SXF + 0.003, F + 0.58, SZ, 0xd8d8d4, {
    rz: PI / 2,
    seg: 14,
  });
  cy(I, CHR, 0.008, 0.008, 0.03, SXF + 0.11, F + 0.615, SZ, 0xd8d8d4, {
    seg: 6,
  });
  cy(I, CHR, 0.034, 0.034, 0.006, SXF + 0.003, F + 1.98, SZ, 0xd8d8d4, {
    rz: PI / 2,
    seg: 14,
  });
  I.tube(
    CHR,
    [
      [SXF, F + 1.98, SZ],
      [SXF + 0.07, F + 1.985, SZ],
      [SXF + 0.125, F + 1.955, SZ],
      [SXF + 0.15, F + 1.92, SZ],
    ],
    0.009,
    { color: 0xd8d8d4, seg: 8 },
  );
  const HEAD = [SXF + 0.17, F + 1.895, SZ];
  lathe(
    I,
    CHR,
    [
      [0.012, 0.03],
      [0.016, 0.0],
      [0.045, -0.03],
      [0.047, -0.04],
      [0, -0.04],
    ],
    M(HEAD[0], HEAD[1], HEAD[2], 0, 0, 0.55),
    0xd8d8d4,
    16,
  );
  I.tube(
    COT,
    [
      [SXF + 0.08, F + 1.98, SZ + 0.01],
      [SXF + 0.085, F + 1.9, SZ + 0.03],
      [SXF + 0.08, F + 1.8, SZ + 0.04],
    ],
    0.002,
    { color: 0xe8e4d8, seg: 4 },
  );
  blob(
    I,
    COT,
    0.06,
    0.06,
    0.06,
    M(SXF + 0.08, F + 1.75, SZ + 0.045),
    0xe07a9a,
    { amp: 0.3 },
  );
  // curtain rod, rings and the curtain pushed back to the east end
  const RODZ = TZ1 - 0.03,
    RODY = F + 1.98;
  I.rod(CHR, [TX0, RODY, RODZ], [BX1, RODY, RODZ], 0.012, { color: 0xc8c8c4 });
  for (const x of [TX0 + 0.006, BX1 - 0.006])
    cy(I, PL, 0.024, 0.024, 0.012, x, RODY, RODZ, 0xe8e4d8, {
      rz: PI / 2,
      seg: 12,
    });
  {
    const cx0 = 5.74,
      cw = 0.68,
      n = 9;
    art(
      I,
      'curtain',
      surfG(54, 12, (u, v) => {
        const ph = u * n * 2 * PI,
          amp = 0.016 + 0.008 * v;
        return [
          cx0 + u * cw + 0.012 * Math.sin(v * 3 + u * 5) * v,
          RODY - 0.035 - v * 1.84,
          RODZ + amp * Math.sin(ph) + 0.03 * v * Math.sin(u * 3),
          u,
          1 - v,
        ];
      }),
      null,
    );
    for (let i = 0; i < n; i++)
      add(
        I,
        CHR,
        new THREE.TorusGeometry(0.02, 0.0025, 5, 14),
        M(cx0 + ((i + 0.25) / n) * cw, RODY - 0.012, RODZ, 0, PI / 2, 0),
        0xc8c8c4,
        0.12,
        0.02,
      );
  }
  // running water (falling streaks drawn as line segments) + steam (soft point sprites); lines and points stay out of
  // screen-space AO passes, so they never darken what is behind them
  const shower = { on: false, k: 0, t: 0 };
  {
    const N = 80,
      q = kit.rng(77),
      jets = [],
      wp = new Float32Array(N * 6),
      drop = HEAD[1] - 0.04 - (F + 0.09);
    for (let i = 0; i < N; i++) {
      const a = q() * 6.2832,
        rr = Math.sqrt(q());
      jets.push({
        x: HEAD[0] + 0.02 + Math.cos(a) * 0.03 * rr,
        z: HEAD[2] + Math.sin(a) * 0.03 * rr,
        dx: 0.42 + Math.cos(a) * 0.26 * rr,
        dz: Math.sin(a) * 0.22 * rr,
        ph: q(),
        sp: 1.4 + q() * 0.5,
      });
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
    wg.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(TXC, F + 1.1, TZC),
      1.8,
    );
    const water = new THREE.LineSegments(
      wg,
      new THREE.LineBasicMaterial({
        color: 0xdcebf0,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      }),
    );
    water.name = 'shower_water';
    water.visible = false;
    ctx.groups.dyn.add(water);
    const NS = 26,
      sp = new Float32Array(NS * 3),
      sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(TXC, F + 1.4, TZC),
      2.2,
    );
    const puff = kit.canvasTex(
      64,
      64,
      (c) => {
        c.clearRect(0, 0, 64, 64);
        const rg = c.createRadialGradient(32, 32, 2, 32, 32, 31);
        rg.addColorStop(0, 'rgba(255,255,255,0.9)');
        rg.addColorStop(0.5, 'rgba(255,255,255,0.35)');
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, 64, 64);
      },
      { repeat: false },
    );
    const steam = new THREE.Points(
      sg,
      new THREE.PointsMaterial({
        map: puff,
        color: 0xe6ecee,
        size: 0.62,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    steam.name = 'shower_steam';
    steam.visible = false;
    steam.renderOrder = 4;
    ctx.groups.dyn.add(steam);
    ctx.addInteract({
      id: 'shower',
      kind: 'shower',
      label: () => (shower.on ? 'Turn off shower' : 'Take a shower'),
      radius: 1.4,
      pos: [5.35, F + 1.15, TZ1 + 0.05],
      use: (env) => {
        shower.on = !shower.on;
        if (shower.on) env?.emit?.('shower', { source: 'nico_house' });
        return shower.on;
      },
    });
    ctx.updaters.push((dt) => {
      shower.k +=
        ((shower.on ? 1 : 0) - shower.k) *
        Math.min(1, dt * (shower.on ? 0.5 : 0.8));
      water.visible = shower.on;
      const vis = shower.k > 0.02;
      steam.visible = vis;
      if (!vis && !shower.on) return;
      shower.t += dt;
      if (shower.on) {
        for (let i = 0; i < N; i++) {
          const j = jets[i],
            o = i * 6,
            u = (shower.t * j.sp + j.ph) % 1,
            u2 = Math.min(1, u + 0.06 + 0.05 * u);
          wp[o] = j.x + j.dx * u;
          wp[o + 1] = HEAD[1] - 0.04 - drop * (0.3 * u + 0.7 * u * u);
          wp[o + 2] = j.z + j.dz * u;
          wp[o + 3] = j.x + j.dx * u2;
          wp[o + 4] = HEAD[1] - 0.04 - drop * (0.3 * u2 + 0.7 * u2 * u2);
          wp[o + 5] = j.z + j.dz * u2;
        }
        wg.attributes.position.needsUpdate = true;
      }
      for (let i = 0; i < NS; i++) {
        const ph = (shower.t * 0.11 + kit.hash(i, 3)) % 1;
        sp[i * 3] =
          TX0 +
          0.3 +
          kit.hash(i, 1) * 1.0 +
          Math.sin(shower.t * 0.5 + i) * 0.08;
        sp[i * 3 + 1] = F + 0.45 + ph * 1.95;
        sp[i * 3 + 2] = TZ0 + 0.15 + kit.hash(i, 2) * 0.6;
      }
      sg.attributes.position.needsUpdate = true;
      steam.material.opacity = 0.14 * shower.k;
    });
  }
  // bath mat, scale
  surf(
    I,
    TER,
    22,
    14,
    (u, v) => {
      const x = 4.97 + u * 0.7,
        z = -2.24 + v * 0.46,
        e = Math.min(u, 1 - u, v, 1 - v),
        fl = sm(0.25, 0, u) * sm(0.3, 0, v);
      return [
        x + fl * 0.1,
        F +
          0.004 +
          0.012 * sm(0, 0.08, e) +
          0.008 * ridge(vn(x * 9, z * 9)) +
          fl * 0.05,
        z + fl * 0.06,
        x,
        z,
      ];
    },
    0xf2efe6,
  );
  rbox(
    I,
    PL,
    0.3,
    0.025,
    0.3,
    0.012,
    M(4.5, F + 0.013, -2.42, 0, 0.12, 0),
    0xd8d8d4,
  );
  bx(I, RUB, 0.24, 0.003, 0.2, 4.5, F + 0.027, -2.4, 0x2a2d33, {
    ry: 0.12,
    bevel: 0,
  });
  cy(I, PLG, 0.035, 0.035, 0.004, 4.5, F + 0.028, -2.53, 0xe8e8e0, { seg: 14 });

  // ---------- linen shelves in the north-west nook ----------
  {
    const LX = 4.44,
      LZ = BZ0 + 0.2,
      LW = 0.72,
      LD = 0.38,
      LH = 1.72,
      c0 = 0xcfc8b4;
    for (const s of [-1, 1])
      for (const dz of [-1, 1])
        bx(
          I,
          IP,
          0.035,
          LH,
          0.035,
          LX + s * (LW / 2 - 0.018),
          F + LH / 2,
          LZ + dz * (LD / 2 - 0.018),
          V(c0),
          { grain: 1, wear: 0.25 },
        );
    const ys = [0.12, 0.52, 0.92, 1.32, 1.7];
    for (const y of ys)
      bx(I, IP, LW, 0.02, LD, LX, F + y, LZ, V(c0), { wear: 0.2 });
    for (const s of [-1, 1])
      bx(
        I,
        IP,
        0.012,
        0.05,
        LD - 0.07,
        LX + s * (LW / 2 - 0.012),
        F + 0.86,
        LZ,
        V(c0),
        {
          wear: 0.2,
        },
      );
    // towels (terry is blue by nature; tints vary), toilet paper, cleaning things, first aid, hamper
    for (let i = 0; i < 4; i++)
      rbox(
        I,
        COT,
        0.3,
        0.05,
        0.3,
        0.022,
        M(
          LX - 0.17,
          F + 0.555 + i * 0.05,
          LZ + (r() - 0.5) * 0.02,
          0,
          (r() - 0.5) * 0.1,
          0,
        ),
        V([0xf2ead8, 0xd98a5a, 0x9ac0b0, 0xf2ead8][i], 0.04),
      );
    for (let i = 0; i < 2; i++)
      add(
        I,
        TER,
        new THREE.CylinderGeometry(0.06, 0.06, 0.3, 14),
        M(LX + 0.17, F + 0.59 + i * 0.105, LZ + i * 0.02, PI / 2, 0, 0),
        V(0xfff0d0),
        0.38,
        0.3,
      );
    for (let i = 0; i < 6; i++) {
      const x = LX - 0.22 + (i % 3) * 0.118,
        y = F + 0.985 + Math.floor(i / 3) * 0.105;
      cy(I, PAPER, 0.055, 0.055, 0.1, x, y, LZ, 0xf4f2ea, { seg: 14 });
      cy(I, PAPER, 0.02, 0.02, 0.102, x, y, LZ, 0x9a8468, { seg: 8 });
    }
    rbox(
      I,
      PAPER,
      0.2,
      0.13,
      0.09,
      0.01,
      M(LX + 0.2, F + 0.995, LZ + 0.02, 0, -0.15, 0),
      0xf4f4f0,
    );
    art(
      I,
      'firstaid',
      new THREE.PlaneGeometry(0.12, 0.12),
      M(LX + 0.193, F + 0.995, LZ + 0.067, 0, -0.15, 0),
    );
    cy(I, PL, 0.04, 0.045, 0.2, LX - 0.2, F + 1.43, LZ, 0x3a9ad0, { seg: 12 });
    cy(I, PL, 0.016, 0.02, 0.05, LX - 0.2, F + 1.555, LZ, 0xe8e4d8, { seg: 8 });
    bx(I, PL, 0.02, 0.03, 0.07, LX - 0.2, F + 1.59, LZ + 0.03, 0xc0392b, {
      bevel: 0.006,
    });
    rbox(I, PL, 0.1, 0.24, 0.07, 0.02, M(LX, F + 1.45, LZ), 0xe8e4d8);
    cy(I, PL, 0.018, 0.018, 0.03, LX, F + 1.585, LZ, 0x2a6ab0, { seg: 8 });
    add(
      I,
      COT,
      blobG((d) => [d[0] * 0.09, d[1] * 0.07, d[2] * 0.07], 10, 7),
      M(LX + 0.2, F + 1.4, LZ),
      0xd9d03a,
      0.3,
      0.2,
    );
    rbox(
      I,
      PAPER,
      0.24,
      0.1,
      0.2,
      0.01,
      M(LX + 0.12, F + 1.76, LZ),
      V(0x8a7a5a),
    );
    lathe(
      I,
      PL,
      [
        [0.0, 0],
        [0.17, 0],
        [0.2, 0.36],
        [0.205, 0.37],
        [0.19, 0.37],
        [0.165, 0.012],
        [0, 0.012],
      ],
      M(LX, F + 0.13, LZ, 0, 0, 0, 1.5, 1, 0.82),
      0xa8a290,
      20,
    );
    for (let i = 0; i < 4; i++)
      blob(
        I,
        i % 2 ? TER : COT,
        0.13,
        0.06,
        0.1,
        M(
          LX - 0.1 + i * 0.07,
          F + 0.44 + (i % 2) * 0.03,
          LZ + (r() - 0.5) * 0.08,
          0,
          r() * 3,
          0,
        ),
        V([0xb04a3a, 0xffffff, 0x33404f, 0xf0d8b0][i]),
        { amp: 0.4 },
      );
    col.box(LX, F + LH / 2, LZ, LW + 0.04, LH, LD + 0.04, { tag: 'furniture' });
  }

  // ---------- toilet ----------
  const WZ = -1.95,
    WXB = 5.98;
  {
    const el = (x, y, z, sx = 1.32, sz = 0.95) =>
      M(x, y, z, 0, 0, 0, sx, 1, sz);
    lathe(
      I,
      CER,
      [
        [0.0, 0],
        [0.115, 0],
        [0.125, 0.02],
        [0.11, 0.1],
        [0.1, 0.2],
        [0.15, 0.3],
        [0.195, 0.37],
        [0.2, 0.385],
      ],
      el(WXB, F, WZ),
      WHITE,
      22,
    );
    lathe(
      I,
      CER,
      [
        [0.165, 0.385],
        [0.16, 0.36],
        [0.12, 0.29],
        [0.06, 0.24],
        [0, 0.235],
      ],
      el(WXB, F, WZ),
      WHITE,
      22,
      true,
    );
    add(
      I,
      CER,
      new THREE.TorusGeometry(0.182, 0.02, 8, 26),
      mm(el(WXB, F + 0.385, WZ), M(0, 0, 0, PI / 2, 0, 0)),
      WHITE,
      1.2,
      0.12,
    );
    add(
      I,
      PLG,
      new THREE.CircleGeometry(0.09, 16),
      mm(el(WXB, F + 0.262, WZ), M(0, 0, 0, -PI / 2, 0, 0)),
      0x9fc4c8,
      0.2,
      0.2,
    );
    rbox(I, CER, 0.26, 0.37, 0.2, 0.03, M(6.25, F + 0.185, WZ), WHITE);
    rbox(I, CER, 0.19, 0.37, 0.46, 0.025, M(6.345, F + 0.57, WZ), WHITE, {
      ni: 2,
    });
    rbox(I, CER, 0.21, 0.035, 0.48, 0.012, M(6.34, F + 0.772, WZ), WHITE);
    for (const s of [-1, 1]) {
      cy(I, PL, 0.014, 0.014, 0.012, 6.15, F + 0.02, WZ + s * 0.1, 0xe8e4d8, {
        seg: 8,
      });
      cy(I, PL, 0.016, 0.016, 0.02, 6.2, F + 0.412, WZ + s * 0.075, 0xe8e6de, {
        seg: 8,
      });
    }
    add(
      I,
      PLG,
      new THREE.TorusGeometry(0.168, 0.028, 8, 26),
      mm(
        el(WXB - 0.005, F + 0.412, WZ, 1.3, 0.93),
        M(0, 0, 0, PI / 2, 0, 0, 1, 1, 0.42),
      ),
      0xf1eee6,
      1.2,
      0.15,
    ); // seat
    I.tube(
      STL,
      [
        [6.36, F + 0.4, WZ - 0.2],
        [6.42, F + 0.3, WZ - 0.21],
        [6.43, F + 0.16, WZ - 0.2],
      ],
      0.006,
      { color: 0xb9b6ac, seg: 6 },
    );
    cy(I, CHR, 0.02, 0.02, 0.03, 6.43, F + 0.15, WZ - 0.2, 0xd8d8d4, {
      rz: PI / 2,
      seg: 8,
    });
    // lid (hinged) and flush handle (dips)
    const lid = new THREE.Group();
    lid.name = 'toilet_lid';
    lid.position.set(6.2, F + 0.438, WZ);
    {
      const bt = kit.batch('toilet_lid');
      add(
        bt,
        PLG,
        blobG(
          (d) => [
            d[0] * 0.24 - 0.235,
            d[1] * 0.011 + 0.004,
            d[2] * 0.185 * (1 - 0.12 * Math.max(0, d[0])),
          ],
          22,
          8,
        ),
        null,
        0xf1eee6,
        0.5,
        0.4,
      );
      bt.build(lid);
      ctx.groups.dyn.add(lid);
    }
    const hnd = new THREE.Group();
    hnd.name = 'toilet_handle';
    hnd.position.set(6.245, F + 0.7, WZ + 0.17);
    {
      const bt = kit.batch('toilet_handle');
      bt.cyl(CHR, 0.012, 0.012, 0.014, M(-0.007, 0, 0, 0, 0, PI / 2), {
        color: kit.rgb(0xd8d8d4),
        seg: 10,
      });
      bt.box(CHR, 0.008, 0.016, 0.085, M(-0.016, 0, -0.035), {
        color: kit.rgb(0xd8d8d4),
        bevel: 0.004,
      });
      bt.build(hnd);
      ctx.groups.dyn.add(hnd);
    }
    const wc = { open: false, a: 0, flush: 0 };
    ctx.addInteract({
      id: 'toilet',
      kind: 'toilet',
      label: () => (wc.open ? 'Flush toilet' : 'Lift toilet lid'),
      radius: 1.25,
      pos: [WXB, F + 0.6, WZ],
      use: (env) => {
        if (!wc.open) wc.open = true;
        else if (wc.flush <= 0) {
          wc.flush = 2.6;
          env?.game?.audio?.play?.('flush', { volume: 0.6 });
        }
        return wc.open;
      },
    });
    ctx.updaters.push((dt) => {
      if (wc.flush > 0) {
        wc.flush -= dt;
        hnd.rotation.x =
          -0.55 * Math.sin(Math.min(1, (2.6 - wc.flush) / 0.7) * PI);
        if (wc.flush <= 0) {
          wc.open = false;
          hnd.rotation.x = 0;
        }
      }
      const tgt = wc.open ? 1 : 0;
      if (Math.abs(wc.a - tgt) < 1e-4) return;
      wc.a += (tgt - wc.a) * Math.min(1, dt * 5);
      if (Math.abs(wc.a - tgt) < 0.003) wc.a = tgt;
      lid.rotation.z = -1.6 * wc.a;
    });
    col.box(6.08, F + 0.4, WZ, 0.74, 0.8, 0.5, { tag: 'furniture' });
    // on the tank: a roll and a magazine; beside it: plunger, trash can, paper holder
    cy(I, PAPER, 0.055, 0.055, 0.1, 6.36, F + 0.84, WZ - 0.12, 0xf4f2ea, {
      seg: 14,
    });
    cy(I, PAPER, 0.02, 0.02, 0.102, 6.36, F + 0.84, WZ - 0.12, 0x9a8468, {
      seg: 8,
    });
    bx(I, PAPER, 0.15, 0.006, 0.2, 6.34, F + 0.793, WZ + 0.1, 0xe8e4d8, {
      ry: 0.15,
      bevel: 0.001,
    });
    art(
      I,
      'mag',
      new THREE.PlaneGeometry(0.15, 0.2),
      M(6.34, F + 0.7965, WZ + 0.1, -PI / 2, 0, 0.15 - PI / 2),
    );
    add(
      I,
      RUB,
      new THREE.SphereGeometry(0.065, 14, 7, 0, 6.2832, 0, PI / 2),
      M(6.34, F + 0.005, -1.58, 0, 0, 0, 1, 1.1, 1),
      0x8a2a22,
      0.4,
      0.1,
    );
    cy(I, RUB, 0.066, 0.07, 0.012, 6.34, F + 0.006, -1.58, 0x8a2a22, {
      seg: 14,
    });
    cy(I, WD, 0.011, 0.011, 0.5, 6.36, F + 0.31, -1.585, 0xc9a877, {
      rz: -0.08,
      seg: 8,
    });
    lathe(
      I,
      MP,
      [
        [0, 0],
        [0.1, 0],
        [0.115, 0.25],
        [0.118, 0.255],
        [0.11, 0.255],
        [0.095, 0.01],
        [0, 0.01],
      ],
      M(6.3, F, -1.3),
      0x8fa4a8,
      16,
    );
    for (let i = 0; i < 3; i++)
      blob(
        I,
        PAPER,
        0.05,
        0.035,
        0.05,
        M(6.28 + i * 0.025, F + 0.2 + i * 0.03, -1.3 + (i - 1) * 0.03),
        0xf1eee6,
        { amp: 0.5 },
      );
    const TPZ = -1.47,
      TPY = F + 0.68;
    bx(I, CHR, 0.006, 0.05, 0.05, BX1 - 0.003, TPY, TPZ - 0.075, 0xd8d8d4, {
      bevel: 0.002,
    });
    I.tube(
      CHR,
      [
        [BX1 - 0.005, TPY, TPZ - 0.075],
        [BX1 - 0.07, TPY, TPZ - 0.075],
        [BX1 - 0.075, TPY, TPZ - 0.06],
        [BX1 - 0.075, TPY, TPZ + 0.07],
      ],
      0.005,
      { color: 0xd8d8d4, seg: 6 },
    );
    cy(I, PAPER, 0.052, 0.052, 0.1, BX1 - 0.075, TPY, TPZ, 0xf4f2ea, {
      rx: PI / 2,
      seg: 14,
    });
    surf(
      I,
      PAPER,
      2,
      6,
      (u, v) => [
        BX1 - 0.127 + 0.004 * Math.sin(v * 5),
        TPY - v * 0.16,
        TPZ - 0.05 + u * 0.1,
        u * 0.1,
        v * 0.16,
      ],
      0xf4f2ea,
    );
  }

  // ---------- vanity with a molded sink, faucet, medicine cabinet, light bar ----------
  const VX0 = 5.62,
    VX1 = 6.44,
    VZ0 = -0.565,
    VZ1 = -0.062,
    VXC = (VX0 + VX1) / 2,
    VZC = (VZ0 + VZ1) / 2,
    VT = F + 0.84,
    SKX = VXC,
    SKZ = VZC - 0.02,
    VC = 0xd9d3c0;
  bx(
    I,
    IP,
    VX1 - VX0 - 0.01,
    0.1,
    0.44,
    VXC,
    F + 0.05,
    VZC + 0.03,
    V(kit.mul(VC, 0.7)),
    {
      wear: 0.3,
    },
  );
  bx(I, IP, 0.018, 0.71, 0.48, VX0 + 0.009, F + 0.455, VZC + 0.008, V(VC), {
    wear: 0.2,
    grain: 1,
  });
  bx(I, IP, VX1 - VX0, 0.018, 0.48, VXC, F + 0.109, VZC + 0.008, V(VC), {
    wear: 0.15,
  });
  bx(I, IP, VX1 - VX0, 0.06, 0.02, VXC, F + 0.78, VZ0 + 0.012, V(VC), {
    wear: 0.2,
  });
  bx(I, IP, 0.03, 0.62, 0.02, VXC, F + 0.44, VZ0 + 0.012, V(VC), {
    wear: 0.2,
    grain: 1,
  });
  for (const s of [-1, 1]) {
    bx(I, IP, 0.37, 0.61, 0.02, VXC + s * 0.2, F + 0.435, VZ0 - 0.006, V(VC), {
      wear: 0.26,
      bevel: 0.006,
      grain: 1,
    });
    bx(
      I,
      IP,
      0.27,
      0.5,
      0.006,
      VXC + s * 0.2,
      F + 0.435,
      VZ0 - 0.017,
      V(kit.mul(VC, 0.95)),
      {
        wear: 0.2,
        grain: 1,
      },
    );
    cy(
      I,
      CHR,
      0.012,
      0.01,
      0.022,
      VXC + s * 0.05,
      F + 0.62,
      VZ0 - 0.028,
      0xc8c8c4,
      {
        rx: PI / 2,
        seg: 10,
      },
    );
  }
  surf(
    I,
    CER,
    40,
    28,
    (u, v) => {
      const x = VX0 - 0.01 + u * (VX1 - VX0 + 0.01),
        z = VZ0 - 0.02 + v * (VZ1 - VZ0 + 0.02),
        e = Math.hypot((x - SKX) / 0.215, (z - SKZ) / 0.16),
        ed = Math.min(u, v, 1 - u * 0 - 0),
        lip = 0.008 * sm(0.03, 0, Math.min(u, v));
      return [x, VT - 0.125 * sm(1, 0.2, e) - lip, z, x, z];
    },
    0xe9e6dc,
  );
  bx(
    I,
    CER,
    VX1 - VX0 + 0.012,
    0.035,
    0.014,
    VXC - 0.005,
    VT - 0.02,
    VZ0 - 0.02,
    WHITE,
    {
      bevel: 0.006,
    },
  );
  bx(
    I,
    CER,
    0.014,
    0.035,
    VZ1 - VZ0 + 0.02,
    VX0 - 0.011,
    VT - 0.02,
    VZC - 0.01,
    WHITE,
    {
      bevel: 0.006,
    },
  );
  bx(I, CER, VX1 - VX0, 0.09, 0.016, VXC, VT + 0.045, VZ1 - 0.008, WHITE, {
    bevel: 0.006,
  });
  cy(I, CHR, 0.02, 0.02, 0.004, SKX, VT - 0.124, SKZ, 0xc8c8c4, { seg: 12 });
  // faucet: two cross handles and a spout
  const FZc = VZ1 - 0.07;
  bx(I, CHR, 0.2, 0.012, 0.05, SKX, VT + 0.006, FZc, 0xd8d8d4, {
    bevel: 0.005,
  });
  for (const s of [-1, 1]) {
    cy(I, CHR, 0.016, 0.02, 0.04, SKX + s * 0.075, VT + 0.032, FZc, 0xd8d8d4, {
      seg: 10,
    });
    bx(I, CHR, 0.06, 0.01, 0.012, SKX + s * 0.075, VT + 0.057, FZc, 0xd8d8d4, {
      ry: 0.5 * s,
      bevel: 0.004,
    });
    bx(I, CHR, 0.012, 0.01, 0.06, SKX + s * 0.075, VT + 0.057, FZc, 0xd8d8d4, {
      ry: 0.5 * s,
      bevel: 0.004,
    });
  }
  I.tube(
    CHR,
    [
      [SKX, VT + 0.01, FZc],
      [SKX, VT + 0.1, FZc],
      [SKX, VT + 0.125, FZc - 0.04],
      [SKX, VT + 0.1, FZc - 0.105],
      [SKX, VT + 0.085, FZc - 0.11],
    ],
    0.011,
    { color: 0xd8d8d4, seg: 8 },
  );
  const stream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.006, 0.2, 6, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xdcebf0,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  stream.name = 'faucet_water';
  stream.position.set(SKX, VT - 0.02, FZc - 0.11);
  stream.visible = false;
  stream.renderOrder = 3;
  ctx.groups.dyn.add(stream);
  const tap = { on: false };
  ctx.addInteract({
    id: 'faucet',
    kind: 'faucet',
    label: () => (tap.on ? 'Turn off faucet' : 'Turn on faucet'),
    radius: 1.0,
    pos: [SKX, VT + 0.1, FZc - 0.1],
    use: () => {
      tap.on = !tap.on;
      stream.visible = tap.on;
      return tap.on;
    },
  });
  col.box(VXC, F + 0.43, VZC, VX1 - VX0 + 0.02, 0.86, VZ1 - VZ0 + 0.03, {
    tag: 'furniture',
  });
  // counter clutter: toothbrush cup, toothpaste, soap pump, razor, hair gel, comb
  cy(I, PLG, 0.034, 0.03, 0.095, VX0 + 0.1, VT + 0.048, VZ1 - 0.1, 0x7ab0c0, {
    seg: 12,
  });
  for (let i = 0; i < 2; i++) {
    cy(
      I,
      PL,
      0.004,
      0.004,
      0.17,
      VX0 + 0.095 + i * 0.012,
      VT + 0.11,
      VZ1 - 0.1,
      [0xd9583a, 0x2a6ab0][i],
      { rz: 0.2 - i * 0.4, rx: 0.1, seg: 6 },
    );
    bx(
      I,
      PL,
      0.01,
      0.025,
      0.008,
      VX0 + 0.08 + i * 0.045,
      VT + 0.19,
      VZ1 - 0.108,
      0xf4f2ea,
      {
        rz: 0.2 - i * 0.4,
        bevel: 0.002,
      },
    );
  }
  rbox(
    I,
    PL,
    0.04,
    0.02,
    0.14,
    0.009,
    M(VX0 + 0.13, VT + 0.011, VZ0 + 0.1, 0, 0.5, 0),
    0xe8e8f0,
    {
      def: (q) => [q[0], q[1] * (0.4 + 0.6 * sm(-0.07, 0.07, q[2])), q[2]],
    },
  );
  cy(
    I,
    PL,
    0.012,
    0.012,
    0.02,
    VX0 + 0.164,
    VT + 0.012,
    VZ0 + 0.162,
    0x2a6ab0,
    {
      rx: PI / 2,
      ry: 0.5,
      seg: 8,
    },
  );
  cy(I, PLG, 0.033, 0.036, 0.13, VX1 - 0.09, VT + 0.065, VZ1 - 0.1, 0xe0c890, {
    seg: 12,
  });
  cy(I, PL, 0.01, 0.01, 0.05, VX1 - 0.09, VT + 0.155, VZ1 - 0.1, 0x2a2a2c, {
    seg: 6,
  });
  bx(I, PL, 0.016, 0.01, 0.05, VX1 - 0.09, VT + 0.182, VZ1 - 0.118, 0x2a2a2c, {
    bevel: 0.003,
  });
  bx(I, PL, 0.012, 0.012, 0.12, VX1 - 0.12, VT + 0.008, VZ0 + 0.09, 0x30343a, {
    ry: -0.6,
    bevel: 0.004,
  });
  bx(
    I,
    STL,
    0.042,
    0.008,
    0.016,
    VX1 - 0.155,
    VT + 0.01,
    VZ0 + 0.04,
    0xb9b6ac,
    {
      ry: -0.6,
      bevel: 0.002,
    },
  );
  cy(I, PL, 0.04, 0.04, 0.045, VX1 - 0.2, VT + 0.023, VZ1 - 0.13, 0x1c4a6a, {
    seg: 14,
  });
  bx(I, PL, 0.15, 0.004, 0.028, VX0 + 0.3, VT + 0.003, VZ0 + 0.06, 0x1a1a1c, {
    ry: 0.2,
    bevel: 0.001,
  });
  // medicine cabinet (surface-mounted steel box; the mirror door swings open)
  const MX = VXC,
    MY = F + 1.52,
    MW = 0.42,
    MH = 0.56,
    MD = 0.11,
    MZ = BZ1 - MD / 2;
  bx(I, MP, MW, MH, 0.008, MX, MY, BZ1 - 0.004, 0xd8d5ca);
  for (const s of [-1, 1]) {
    bx(I, MP, 0.01, MH, MD, MX + s * (MW / 2 - 0.005), MY, MZ, 0xe2dfd4);
    bx(I, MP, MW, 0.01, MD, MX, MY + s * (MH / 2 - 0.005), MZ, 0xe2dfd4);
  }
  for (const y of [-0.09, 0.09])
    bx(I, PLG, MW - 0.02, 0.005, MD - 0.02, MX, MY + y, MZ + 0.004, 0xcfe0e0, {
      bevel: 0.001,
    });
  {
    const sh = (row) => MY + [-0.27, -0.087, 0.093][row],
      z = MZ + 0.005; // bottom shelf: razor can, deodorant, sunscreen; middle: pill bottles, bandages; top: toothpaste box, nail clipper, cotton swabs
    cy(I, MP, 0.026, 0.026, 0.13, MX - 0.15, sh(0) + 0.07, z, 0x2a4a8a, {
      seg: 12,
    });
    cy(I, PL, 0.02, 0.02, 0.025, MX - 0.15, sh(0) + 0.147, z, 0xe8e4d8, {
      seg: 10,
    });
    rbox(
      I,
      PLG,
      0.05,
      0.12,
      0.028,
      0.012,
      M(MX - 0.07, sh(0) + 0.065, z),
      0xf2a23a,
    );
    art(
      I,
      'sunscr',
      new THREE.PlaneGeometry(0.044, 0.08),
      M(MX - 0.07, sh(0) + 0.07, z - 0.0145, 0, PI, 0),
    );
    cy(I, PL, 0.012, 0.012, 0.016, MX - 0.07, sh(0) + 0.132, z, 0xf4f2ea, {
      seg: 8,
    });
    cy(I, PL, 0.024, 0.024, 0.1, MX + 0.02, sh(0) + 0.055, z, 0x3a3d42, {
      seg: 12,
    });
    cy(I, PL, 0.025, 0.025, 0.03, MX + 0.02, sh(0) + 0.12, z, 0x9aa0a8, {
      seg: 12,
    });
    bx(I, PL, 0.012, 0.012, 0.1, MX + 0.11, sh(0) + 0.011, z, 0x2a6a9a, {
      ry: 1.2,
      bevel: 0.004,
    });
    bx(
      I,
      STL,
      0.014,
      0.008,
      0.04,
      MX + 0.155,
      sh(0) + 0.012,
      z + 0.018,
      0xb9b6ac,
      {
        ry: 1.2,
        bevel: 0.002,
      },
    );
    for (let i = 0; i < 3; i++) {
      const x = MX - 0.14 + i * 0.07;
      cy(I, PLG, 0.021, 0.021, 0.062, x, sh(1) + 0.036, z, 0xc97a2a, {
        seg: 12,
      });
      cy(I, PL, 0.023, 0.023, 0.018, x, sh(1) + 0.076, z, 0xf4f2ea, {
        seg: 12,
      });
      art(
        I,
        'pills',
        new THREE.CylinderGeometry(
          0.0216,
          0.0216,
          0.04,
          12,
          1,
          true,
          PI - 1.1,
          2.2,
        ),
        M(x, sh(1) + 0.036, z),
        false,
      );
    }
    bx(I, PAPER, 0.09, 0.06, 0.03, MX + 0.1, sh(1) + 0.035, z, 0xe8d8c0, {
      ry: 0.1,
      bevel: 0.002,
    });
    bx(I, PAPER, 0.092, 0.012, 0.031, MX + 0.1, sh(1) + 0.05, z, 0xc0392b, {
      ry: 0.1,
      bevel: 0,
    });
    bx(I, PAPER, 0.15, 0.04, 0.035, MX - 0.09, sh(2) + 0.025, z, 0xe8e8f0, {
      bevel: 0.002,
    });
    bx(I, PAPER, 0.151, 0.014, 0.036, MX - 0.09, sh(2) + 0.025, z, 0xc0392b, {
      bevel: 0,
    });
    cy(I, PLG, 0.03, 0.03, 0.07, MX + 0.05, sh(2) + 0.04, z, 0xd8e4ec, {
      seg: 12,
    });
    bx(I, STL, 0.05, 0.008, 0.012, MX + 0.14, sh(2) + 0.009, z, 0xb9b6ac, {
      ry: 0.6,
      bevel: 0.002,
    });
  }
  const mdoor = new THREE.Group();
  mdoor.name = 'medicine_door';
  mdoor.position.set(MX + MW / 2, MY, BZ1 - MD - 0.004);
  {
    const bt = kit.batch('medicine_door');
    bt.box(CHR, MW, MH, 0.012, M(-MW / 2, 0, 0), {
      color: kit.rgb(0xdfe4e2),
      bevel: 0.003,
    });
    for (const s of [-1, 1]) {
      bt.box(
        CHR,
        MW + 0.004,
        0.014,
        0.016,
        M(-MW / 2, s * (MH / 2 - 0.007), -0.001),
        {
          color: kit.rgb(0x8f9494),
          bevel: 0.004,
        },
      );
      bt.box(
        CHR,
        0.014,
        MH,
        0.016,
        M(-MW / 2 + s * (MW / 2 - 0.007), 0, -0.001),
        {
          color: kit.rgb(0x8f9494),
          bevel: 0.004,
        },
      );
    }
    bt.build(mdoor);
    ctx.groups.dyn.add(mdoor);
  }
  const med = { open: false, a: 0 };
  ctx.addInteract({
    id: 'medicine_cabinet',
    kind: 'cabinet',
    label: () =>
      med.open ? 'Close medicine cabinet' : 'Open medicine cabinet',
    radius: 1.1,
    pos: [MX, MY, BZ1 - 0.2],
    use: () => (med.open = !med.open),
  });
  ctx.updaters.push((dt) => {
    const tgt = med.open ? 1 : 0;
    if (Math.abs(med.a - tgt) < 1e-4) return;
    med.a += (tgt - med.a) * Math.min(1, dt * 5);
    if (Math.abs(med.a - tgt) < 0.003) med.a = tgt;
    mdoor.rotation.y = -1.75 * med.a;
  });
  // light bar over the cabinet
  bx(I, CHR, 0.46, 0.06, 0.03, MX, F + 1.93, BZ1 - 0.015, 0xc8c8c4, {
    bevel: 0.008,
  });
  for (let i = -1; i <= 1; i++) {
    cy(
      I,
      CHR,
      0.022,
      0.03,
      0.03,
      MX + i * 0.15,
      F + 1.93,
      BZ1 - 0.045,
      0xc8c8c4,
      {
        rx: PI / 2,
        seg: 10,
      },
    );
    add(
      I,
      GBATH,
      new THREE.SphereGeometry(0.042, 12, 8),
      M(MX + i * 0.15, F + 1.93, BZ1 - 0.095),
      0xffffff,
      0.2,
      0.1,
    );
  }
  // towels: bar on the east wall, hook on the south wall
  {
    const y = F + 1.22,
      z0 = -1.22,
      z1 = -0.68,
      x = BX1 - 0.07;
    I.rod(CHR, [x, y, z0], [x, y, z1], 0.008, { color: 0xc8c8c4 });
    for (const z of [z0, z1]) {
      I.rod(CHR, [x, y, z], [BX1, y, z], 0.007, { color: 0xc8c8c4 });
      cy(I, CHR, 0.02, 0.02, 0.006, BX1 - 0.003, y, z, 0xc8c8c4, {
        rz: PI / 2,
        seg: 10,
      });
    }
    towel(I, x, y, -1.05, 'z', 0.26, 0.52, 0.3, -1, 0xe9e2cf);
    towel(I, x, y, -0.8, 'z', 0.18, 0.3, 0.22, -1, 0xffffff, TER);
    cy(I, CHR, 0.006, 0.006, 0.05, 5.0, F + 1.72, BZ1 - 0.025, 0xc8c8c4, {
      rx: PI / 2,
      seg: 6,
    });
    cy(I, CHR, 0.018, 0.018, 0.005, 5.0, F + 1.72, BZ1 - 0.003, 0xc8c8c4, {
      rx: PI / 2,
      seg: 10,
    });
    surf(
      I,
      COT,
      12,
      24,
      (u, v) => {
        const w = (u - 0.5) * (0.07 + 0.22 * sm(0, 0.35, v)),
          yy = F + 1.73 - v * 1.05;
        return [
          5.0 + w,
          yy,
          BZ1 - 0.03 - 0.025 * Math.cos(u * PI * 5) * sm(0, 0.3, v) - 0.02,
          w,
          v * 1.05,
        ];
      },
      0xd98a5a,
    );
  }
  // exhaust fan (ceiling), dome light, switch
  const EX = 5.55,
    EZ = -1.95;
  bx(I, PL, 0.27, 0.012, 0.27, EX, CE - 0.006, EZ, 0x18181a, { bevel: 0 });
  for (const s of [-1, 1]) {
    bx(I, PL, 0.3, 0.03, 0.022, EX, CE - 0.015, EZ + s * 0.139, 0xdcd8cc, {
      bevel: 0.004,
    });
    bx(I, PL, 0.022, 0.03, 0.256, EX + s * 0.139, CE - 0.015, EZ, 0xdcd8cc, {
      bevel: 0.004,
    });
  }
  for (let i = 0; i < 8; i++)
    bx(
      I,
      PL,
      0.256,
      0.004,
      0.018,
      EX,
      CE - 0.027,
      EZ - 0.112 + i * 0.032,
      0xd4d0c2,
      {
        rx: 0.5,
        bevel: 0,
      },
    );
  const exf = new THREE.Group();
  exf.name = 'bath_exhaust';
  exf.position.set(EX, CE - 0.016, EZ);
  {
    const bt = kit.batch('bath_exhaust');
    for (let i = 0; i < 5; i++)
      bt.box(
        PL,
        0.1,
        0.003,
        0.045,
        mm(M(0, 0, 0, 0, (i / 5) * PI * 2, 0), M(0.06, 0, 0, 0.4, 0, 0)),
        { color: kit.rgb(0x6a6e72) },
      );
    bt.cyl(PL, 0.025, 0.025, 0.012, M(0, 0, 0), {
      color: kit.rgb(0x8a8e92),
      seg: 10,
    });
    bt.build(exf);
    ctx.groups.dyn.add(exf);
  }
  dome(5.2, -1.2, GBATH);
  const bathL = [
    ctx.addLight({
      id: 'bath_ceiling',
      pos: [5.2, CE - 0.25, -1.2],
      color: 0xfff0d8,
      intensity: 13,
      range: 7,
      on: false,
    }),
    ctx.addLight({
      id: 'bath_vanity',
      pos: [MX, F + 1.88, BZ1 - 0.22],
      color: 0xfff0d8,
      intensity: 4,
      range: 4,
      on: false,
    }),
  ];
  plate(BX0, F + 1.2, -1.88, 1);
  const sBath = mkSwitch(
    'switch_bath',
    'bathroom light and fan',
    [BX0 + 0.1, F + 1.2, -1.88],
    bathL,
    GBATH,
    2.4,
  );
  let exSpd = 0;
  ctx.updaters.push((dt) => {
    exSpd += ((sBath.on ? 22 : 0) - exSpd) * Math.min(1, dt * 1.5);
    exf.rotation.y += exSpd * dt;
  });
  // mildew, rust and water stains
  grime(
    'corner',
    0.6,
    0.5,
    M(BX1 - 0.3, CE - 0.25, BZ0 + 0.004, 0, 0, 0),
    true,
  );
  grime(
    'corner',
    0.5,
    0.5,
    M(BX1 - 0.004, CE - 0.25, BZ0 + 0.25, 0, -PI / 2, 0),
  );
  grime(
    'corner',
    0.7,
    0.7,
    M(BX1 - 0.35, CE - 0.003, BZ0 + 0.35, PI / 2, 0, 0),
    true,
  );
  grime('speck', 0.6, 0.6, M(5.6, CE - 0.003, -2.6, PI / 2, 0, 0));
  grime('corner', 0.5, 0.45, M(TX0 + 0.25, CE - 0.225, BZ0 + 0.004, 0, 0, 0));
  grime('strip', 1.5, 0.14, M(TXC, TR + 0.07, BZ0 + 0.0135));
  grime('strip', 0.74, 0.14, M(BX1 - 0.0135, TR + 0.07, TZC, 0, -PI / 2, 0));
  grime('strip', 0.74, 0.12, M(TX0 + 0.0135, TR + 0.06, TZC, 0, PI / 2, 0));
  grime('drip', 0.4, 0.3, M(5.35, F + 1.05, BZ0 + 0.0135));
  grime('drip', 0.3, 0.25, M(TX0 + 0.0135, F + 0.95, SZ, 0, PI / 2, 0));
  grime('speck', 0.5, 0.5, M(6.2, F + 0.25, BZ1 - 0.003, 0, PI, 0));
  grime('corner', 0.4, 0.4, M(BX0 + 0.004, F + 0.2, BZ1 - 0.2, 0, PI / 2, PI));
  grime('strip', 0.8, 0.1, M(VXC, VT + 0.12, BZ1 - 0.003, 0, PI, 0));
  grime('speck', 0.5, 0.4, M(TXC + 0.2, F + 0.0875, TZC, -PI / 2, 0, 0));
  grime('drip', 0.5, 0.3, M(TXC, F + 0.25, TZ1 + 0.006));
  grime('speck', 0.5, 0.5, M(6.1, F + 0.004, -1.6, -PI / 2, 0, 0));

  // =====================================================================================================================
  // HALL / LAUNDRY NOOK
  // =====================================================================================================================
  // stacked washer-dryer in the north-east corner (faces south)
  const LX0 = 3.4,
    LX1 = 3.94,
    LXC = 3.67,
    LZ0 = -3.04,
    LZ1 = -2.42,
    LZC = -2.73,
    LH = 1.9,
    APP = 0xe6e3da;
  rbox(I, MP, 0.54, 0.86, 0.62, 0.014, M(LXC, F + 0.03 + 0.43, LZC), APP);
  rbox(I, MP, 0.54, 0.14, 0.62, 0.014, M(LXC, F + 0.96, LZC), 0xd9d6cc);
  rbox(I, MP, 0.54, 0.86, 0.62, 0.014, M(LXC, F + 1.03 + 0.43, LZC), APP);
  bx(I, PL, 0.5, 0.03, 0.56, LXC, F + 0.015, LZC, 0x2a2a2c, { bevel: 0.004 });
  {
    const fz = LZ1 + 0.001; // washer door (porthole), dryer door, controls
    add(
      I,
      MP,
      new THREE.TorusGeometry(0.175, 0.03, 8, 28),
      M(LXC, F + 0.5, fz + 0.012),
      0xcfccc2,
      1.1,
      0.2,
    );
    add(
      I,
      PLG,
      new THREE.SphereGeometry(0.155, 20, 8, 0, 6.2832, 0, PI * 0.42),
      M(LXC, F + 0.5, fz - 0.1, PI / 2, 0, 0),
      0x1c2228,
      0.5,
      0.3,
    );
    bx(I, MP, 0.03, 0.09, 0.03, LXC + 0.19, F + 0.5, fz + 0.02, 0xb9b6ac, {
      bevel: 0.01,
    });
    bx(I, MP, 0.5, 0.1, 0.008, LXC, F + 0.11, fz, 0xd9d6cc, { bevel: 0.003 });
    bx(I, MP, 0.44, 0.5, 0.012, LXC, F + 1.42, fz + 0.004, 0xdedbd0, {
      bevel: 0.01,
    });
    add(
      I,
      MP,
      new THREE.TorusGeometry(0.15, 0.018, 6, 26),
      M(LXC, F + 1.42, fz + 0.012),
      0xcfccc2,
      0.9,
      0.12,
    );
    add(
      I,
      PLG,
      new THREE.CircleGeometry(0.145, 22),
      M(LXC, F + 1.42, fz + 0.011),
      0x20262c,
      0.3,
      0.3,
    );
    bx(I, PL, 0.02, 0.12, 0.02, LXC + 0.2, F + 1.42, fz + 0.016, 0x8a8a86, {
      bevel: 0.006,
    });
    bx(I, PL, 0.5, 0.1, 0.006, LXC, F + 0.96, fz + 0.002, 0x30343a, {
      bevel: 0.002,
    });
    for (const [dx, rr] of [
      [-0.17, 0.032],
      [0.02, 0.026],
      [0.13, 0.026],
    ]) {
      cy(I, PL, rr, rr * 1.1, 0.022, LXC + dx, F + 0.96, fz + 0.016, 0xd8d5ca, {
        rx: PI / 2,
        seg: 14,
      });
      bx(
        I,
        PL,
        0.005,
        rr * 1.6,
        0.006,
        LXC + dx,
        F + 0.96,
        fz + 0.029,
        0x30343a,
        {
          rz: dx * 9,
          bevel: 0,
        },
      );
    }
    for (let i = 0; i < 3; i++)
      bx(
        I,
        PLG,
        0.022,
        0.012,
        0.006,
        LXC - 0.09 + i * 0.03,
        F + 0.975,
        fz + 0.007,
        [0xc0392b, 0xd8d5ca, 0xd8d5ca][i],
        { bevel: 0.002 },
      );
    art(
      I,
      'note',
      new THREE.PlaneGeometry(0.2, 0.125),
      M(LXC - 0.1, F + 1.78, fz + 0.012, 0, 0, 0.06),
    );
    // rust along the bottom edges, dents
    for (let i = 0; i < 7; i++)
      bx(
        I,
        MP,
        0.03 + r() * 0.08,
        0.02 + r() * 0.05,
        0.002,
        LX0 + 0.04 + r() * 0.46,
        F + 0.05 + r() * 0.04,
        fz + 0.001,
        V(0x8a5a30, 0.15),
        { bevel: 0 },
      );
    for (let i = 0; i < 6; i++)
      bx(
        I,
        MP,
        0.002,
        0.02 + r() * 0.06,
        0.03 + r() * 0.1,
        LX0 - 0.001,
        F + 0.05 + r() * 0.05,
        LZ0 + 0.06 + r() * 0.5,
        V(0x8a5a30, 0.15),
        { bevel: 0 },
      );
  }
  // foil dryer duct up to the ceiling, hoses, things on top
  I.tube(
    STL,
    [
      [LXC + 0.1, F + LH - 0.05, LZ0 + 0.12],
      [LXC + 0.12, F + LH + 0.2, LZ0 + 0.1],
      [LXC + 0.05, F + LH + 0.45, LZ0 + 0.12],
      [LXC + 0.08, CE, LZ0 + 0.14],
    ],
    0.05,
    { color: 0xc9c9c4, seg: 10, stepLen: 0.03 },
  );
  for (let i = 0; i < 12; i++)
    add(
      I,
      STL,
      new THREE.TorusGeometry(0.052, 0.004, 4, 12),
      M(
        LXC + 0.1 + Math.sin(i * 0.5) * 0.02,
        F + LH + 0.03 + i * 0.058,
        LZ0 + 0.115,
        PI / 2,
        0,
        0,
      ),
      0xdcdcd6,
      0.3,
      0.02,
    );
  rbox(
    I,
    PAPER,
    0.24,
    0.13,
    0.12,
    0.008,
    M(LXC - 0.1, F + LH + 0.065, LZC + 0.14, 0, 0.15, 0),
    0x6a8ad0,
  );
  art(
    I,
    'softener',
    new THREE.PlaneGeometry(0.2, 0.12),
    M(LXC - 0.091, F + LH + 0.065, LZC + 0.2, 0, 0.15, 0),
  );
  blob(
    I,
    TER,
    0.16,
    0.07,
    0.13,
    M(LXC + 0.08, F + LH + 0.06, LZC + 0.02),
    0xf7f0e0,
    { amp: 0.4 },
  );
  for (const [dz, c] of [
    [0.1, 0xb0392b],
    [0.16, 0x2a5ab0],
  ])
    I.tube(
      RUB,
      [
        [LX0 - 0.004, F + 0.9, LZ0 + dz],
        [LX0 - 0.03, F + 1.05, LZ0 + dz],
        [LX0 - 0.02, F + 1.25, LZ0 + dz - 0.04],
        [LX0 + 0.02, F + 1.3, LZ0 + 0.02],
      ],
      0.009,
      { color: c, seg: 6 },
    );
  col.box(LXC, F + LH / 2, LZC, 0.56, LH, 0.64, { tag: 'furniture' });
  // wall shelf with detergent and bleach, laundry basket below
  {
    const SY = F + 1.42,
      SZc = -2.14,
      SXc = HX1 - 0.1;
    bx(I, WD, 0.2, 0.022, 0.46, SXc, SY, SZc, V(0xa98a62), {
      bevel: 0.005,
      grain: 2,
    });
    for (const dz of [-0.17, 0.17]) {
      bx(I, MP, 0.16, 0.006, 0.02, SXc + 0.01, SY - 0.014, SZc + dz, 0xd8d5ca, {
        bevel: 0.002,
      });
      bx(I, MP, 0.006, 0.14, 0.02, HX1 - 0.004, SY - 0.08, SZc + dz, 0xd8d5ca, {
        bevel: 0.002,
      });
      I.strut(
        MP,
        [HX1 - 0.01, SY - 0.14, SZc + dz],
        [SXc - 0.07, SY - 0.016, SZc + dz],
        0.016,
        0.005,
        { color: kit.rgb(0xd8d5ca) },
      );
    }
    const jug = (z, c, cap, lab, h = 0.27) => {
      const m4 = M(SXc, SY + 0.011, z, 0, -PI / 2 + (r() - 0.5) * 0.3, 0);
      I.geo(
        PLG,
        rboxG(0.17, h, 0.1, 0.03, {
          nb: 2,
          ni: 2,
          def: (q) => [
            q[0] * (1 - 0.35 * sm(h * 0.1, h / 2, q[1]) * (q[0] > 0 ? 0.3 : 1)),
            q[1],
            q[2] * (1 - 0.3 * sm(h * 0.2, h / 2, q[1])),
          ],
        }),
        mm(m4, M(0, h / 2, 0)),
        { color: kit.rgb(c) },
      );
      I.cyl(PL, 0.022, 0.022, 0.035, mm(m4, M(0.03, h + 0.012, 0)), {
        color: kit.rgb(cap),
        seg: 10,
      });
      add(
        I,
        PLG,
        new THREE.TorusGeometry(0.04, 0.011, 6, 12, PI),
        mm(m4, M(-0.05, h * 0.7, 0, 0, 0, PI / 2)),
        c,
        0.2,
        0.05,
      );
      art(
        I,
        lab,
        new THREE.PlaneGeometry(0.1, 0.125),
        mm(m4, M(0.015, h * 0.42, 0.0515)),
      );
    };
    jug(SZc - 0.13, 0xe86a2a, 0x1c4aa0, 'deterg');
    jug(SZc + 0.02, 0xf4f4f0, 0x1c5ab0, 'bleach', 0.29);
    cy(I, PL, 0.035, 0.04, 0.16, SXc, SY + 0.091, SZc + 0.15, 0x6ac0a0, {
      seg: 12,
    });
    cy(I, PL, 0.014, 0.018, 0.04, SXc, SY + 0.19, SZc + 0.15, 0xe8e4d8, {
      seg: 8,
    });
    bx(I, PL, 0.06, 0.028, 0.02, SXc - 0.025, SY + 0.22, SZc + 0.15, 0xe8e4d8, {
      bevel: 0.006,
    });
    // hip basket on the floor
    const KX = 3.72,
      KZ = -2.13;
    add(
      I,
      PL,
      outward(
        new THREE.LatheGeometry(
          [
            [0.0, 0],
            [0.19, 0],
            [0.235, 0.28],
            [0.245, 0.285],
          ].map((q) => new THREE.Vector2(q[0], q[1])),
          20,
        ),
      ),
      M(KX, F + 0.005, KZ, 0, 0.2, 0, 0.82, 1, 1.15),
      0xe4e0d4,
      1.3,
      0.3,
    );
    add(
      I,
      PL,
      outward(
        new THREE.LatheGeometry(
          [
            [0.24, 0.285],
            [0.228, 0.28],
            [0.185, 0.01],
            [0, 0.01],
          ].map((q) => new THREE.Vector2(q[0], q[1])),
          20,
        ),
        true,
      ),
      M(KX, F + 0.005, KZ, 0, 0.2, 0, 0.82, 1, 1.15),
      0xcfcbbf,
      1.3,
      0.3,
    );
    for (let i = 0; i < 5; i++)
      blob(
        I,
        i % 2 ? TER : COT,
        0.13,
        0.06,
        0.12,
        M(
          KX + (r() - 0.5) * 0.12,
          F + 0.2 + i * 0.035,
          KZ + (r() - 0.5) * 0.2,
          r() - 0.5,
          r() * 3,
          0,
        ),
        V([0x8f9aa0, 0xffffff, 0x2c5a6a, 0xf0d8b0, 0xd9b23a][i]),
        { amp: 0.45 },
      );
  }
  // breaker panel on the west wall (door opens), conduit, fire extinguisher below
  const PZ = -1.05,
    PY = F + 1.52,
    PW = 0.36,
    PH = 0.52,
    PD = 0.09,
    PXF = HX0 + PD;
  bx(I, MP, 0.006, PH, PW, HX0 + 0.003, PY, PZ, 0x6f7578);
  for (const s of [-1, 1]) {
    bx(
      I,
      MP,
      PD,
      PH,
      0.006,
      HX0 + PD / 2,
      PY,
      PZ + s * (PW / 2 - 0.003),
      0x7a8084,
      {
        bevel: 0.002,
      },
    );
    bx(
      I,
      MP,
      PD,
      0.006,
      PW,
      HX0 + PD / 2,
      PY + s * (PH / 2 - 0.003),
      PZ,
      0x7a8084,
      {
        bevel: 0.002,
      },
    );
  }
  bx(I, MP, 0.006, PH - 0.03, PW - 0.03, PXF - 0.03, PY, PZ, 0x3a3d40, {
    bevel: 0,
  });
  bx(I, PL, 0.016, 0.07, 0.05, PXF - 0.022, PY + 0.2, PZ, 0x15171a, {
    bevel: 0.004,
  });
  bx(I, PL, 0.012, 0.03, 0.022, PXF - 0.01, PY + 0.21, PZ, 0x2a2a2c, {
    bevel: 0.003,
  });
  for (let i = 0; i < 16; i++) {
    const z = PZ + (i % 2 ? 0.045 : -0.045),
      y = PY + 0.13 - Math.floor(i / 2) * 0.04,
      tr = i === 5 || i === 12;
    bx(I, PL, 0.016, 0.034, 0.075, PXF - 0.022, y, z, 0x1c1e22, {
      bevel: 0.003,
    });
    bx(
      I,
      PL,
      0.012,
      0.014,
      0.022,
      PXF - 0.01,
      y,
      z + (i % 2 ? 1 : -1) * (tr ? -0.004 : 0.012),
      tr ? 0xc9682a : 0x30343a,
      { bevel: 0.003 },
    );
  }
  cy(
    I,
    STL,
    0.013,
    0.013,
    CE - PY - PH / 2,
    HX0 + 0.03,
    (CE + PY + PH / 2) / 2,
    PZ - 0.08,
    0xa9a9a4,
    { seg: 8 },
  );
  cy(
    I,
    STL,
    0.01,
    0.01,
    0.5,
    HX0 + 0.025,
    PY - PH / 2 - 0.25,
    PZ + 0.1,
    0xa9a9a4,
    { seg: 8 },
  );
  const pdoor = new THREE.Group();
  pdoor.name = 'breaker_door';
  pdoor.position.set(PXF + 0.004, PY, PZ + PW / 2 + 0.006);
  {
    const bt = kit.batch('breaker_door');
    bt.box(MP, 0.008, PH + 0.012, PW + 0.012, M(0, 0, -(PW + 0.012) / 2), {
      color: kit.rgb(0x80868a),
      bevel: 0.003,
    });
    bt.box(MP, 0.012, 0.05, 0.02, M(0.006, 0, -PW + 0.01), {
      color: kit.rgb(0x2a2d30),
      bevel: 0.004,
    });
    bt.box(MP, 0.002, 0.07, 0.12, M(0.0052, 0.17, -PW / 2), {
      color: kit.rgb(0xd9c23a),
      bevel: 0,
    });
    art(
      bt,
      'breaker',
      new THREE.PlaneGeometry(PW - 0.08, PH - 0.1),
      M(-0.0045, 0, -(PW + 0.012) / 2, 0, -PI / 2, 0),
    );
    bt.build(pdoor);
    ctx.groups.dyn.add(pdoor);
  }
  const pan = { open: false, a: 0 };
  ctx.addInteract({
    id: 'breaker_panel',
    kind: 'panel',
    label: () => (pan.open ? 'Close breaker panel' : 'Open breaker panel'),
    radius: 1.1,
    pos: [PXF + 0.1, PY, PZ],
    use: () => (pan.open = !pan.open),
  });
  ctx.updaters.push((dt) => {
    const tgt = pan.open ? 1 : 0;
    if (Math.abs(pan.a - tgt) < 1e-4) return;
    pan.a += (tgt - pan.a) * Math.min(1, dt * 5);
    if (Math.abs(pan.a - tgt) < 0.003) pan.a = tgt;
    pdoor.rotation.y = -1.9 * pan.a;
  });
  {
    const ex = HX0 + 0.075,
      ez = PZ - 0.02,
      ey = F + 0.72;
    cy(I, MP, 0.055, 0.055, 0.36, ex, ey, ez, 0xb8261e, { seg: 16 });
    add(
      I,
      MP,
      new THREE.SphereGeometry(0.055, 14, 6, 0, 6.2832, 0, PI / 2),
      M(ex, ey + 0.18, ez),
      0xb8261e,
      0.3,
      0.1,
    );
    cy(I, STL, 0.016, 0.02, 0.05, ex, ey + 0.25, ez, 0xa9a9a4, { seg: 8 });
    bx(I, PL, 0.02, 0.016, 0.1, ex, ey + 0.285, ez + 0.03, 0x1a1a1c, {
      rx: 0.2,
      bevel: 0.004,
    });
    cy(I, PLG, 0.016, 0.016, 0.01, ex + 0.02, ey + 0.26, ez, 0xe8e4d8, {
      rz: PI / 2,
      seg: 10,
    });
    I.tube(
      RUB,
      [
        [ex, ey + 0.25, ez - 0.02],
        [ex + 0.01, ey + 0.2, ez - 0.06],
        [ex + 0.02, ey + 0.02, ez - 0.062],
      ],
      0.008,
      { color: 0x15171a, seg: 6 },
    );
    bx(I, STL, 0.004, 0.04, 0.12, HX0 + 0.004, ey + 0.05, ez, 0xa9a9a4, {
      bevel: 0.001,
    });
    bx(I, PAPER, 0.001, 0.12, 0.085, ex + 0.056, ey + 0.02, ez, 0xe8e4d8, {
      bevel: 0,
    });
  }
  // coat hooks: rain jacket, hat, dive mask
  {
    const HY = F + 1.7,
      z0 = -0.72,
      z1 = -0.12,
      zc = (z0 + z1) / 2;
    bx(I, WD, 0.02, 0.09, z1 - z0, HX0 + 0.01, HY, zc, V(0x9a7d58), {
      grain: 2,
      bevel: 0.005,
    });
    const hz = [z0 + 0.08, z0 + 0.23, z0 + 0.38, z0 + 0.53];
    for (const z of hz) {
      I.tube(
        STL,
        [
          [HX0 + 0.02, HY + 0.01, z],
          [HX0 + 0.06, HY - 0.01, z],
          [HX0 + 0.075, HY + 0.02, z],
          [HX0 + 0.07, HY + 0.04, z],
        ],
        0.005,
        { color: 0x4a4a48, seg: 6 },
      );
      cy(I, STL, 0.012, 0.012, 0.004, HX0 + 0.022, HY + 0.01, z, 0x4a4a48, {
        rz: PI / 2,
        seg: 8,
      });
    }
    // yellow slicker on the second hook
    const sh = new THREE.Shape(),
      w = 0.27;
    sh.moveTo(-w + 0.03, 0);
    sh.lineTo(w - 0.03, 0);
    sh.lineTo(w, 0.62);
    sh.lineTo(w + 0.1, 0.2);
    sh.lineTo(w + 0.2, 0.22);
    sh.lineTo(w + 0.06, 0.84);
    sh.lineTo(0.08, 0.9);
    sh.lineTo(0, 0.86);
    sh.lineTo(-0.08, 0.9);
    sh.lineTo(-w - 0.06, 0.84);
    sh.lineTo(-w - 0.2, 0.22);
    sh.lineTo(-w - 0.1, 0.2);
    sh.lineTo(-w, 0.62);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
        depth: 0.05,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
      }),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      p.setXYZ(
        i,
        x * (0.55 + 0.25 * (1 - y / 0.9)),
        y,
        p.getZ(i) +
          0.03 * Math.sin(x * 14) * (1 - y / 0.95) +
          0.012 * Math.sin(y * 17),
      );
    }
    g.computeVertexNormals();
    const jm = M(HX0 + 0.045, HY - 0.86, hz[1], 0, PI / 2, 0);
    add(I, PLG, g, jm, 0xd9b21a, 1, 1);
    add(
      I,
      PLG,
      blobG(
        (d) => [d[0] * 0.1, d[1] * 0.11 - 0.02 * d[2], d[2] * 0.055],
        12,
        8,
      ),
      mm(jm, M(0, 0.9, 0.04)),
      0xcfa818,
      0.4,
      0.3,
    );
    for (let i = 0; i < 4; i++)
      I.cyl(
        PL,
        0.008,
        0.008,
        0.006,
        mm(jm, M(0.012, 0.2 + i * 0.16, 0.075, PI / 2, 0, 0)),
        {
          color: kit.rgb(0x2a2a2c),
          seg: 8,
        },
      );
    // straw hat, dive mask on its strap, a set of keys on a float
    lathe(
      I,
      RUG,
      [
        [0.0, 0.1],
        [0.07, 0.095],
        [0.09, 0.06],
        [0.095, 0.0],
        [0.19, -0.012],
        [0.2, -0.014],
      ],
      M(HX0 + 0.11, HY - 0.015, hz[3], 0.2, 0, -1.25),
      0xd9c28a,
      20,
    );
    add(
      I,
      COT,
      new THREE.TorusGeometry(0.094, 0.006, 4, 20),
      M(HX0 + 0.1, HY - 0.012, hz[3], 0.2, 0, -1.25 + PI / 2),
      0x2a2420,
      0.6,
      0.03,
    );
    {
      const m4 = M(HX0 + 0.06, HY - 0.3, hz[2], 0, PI / 2, 0);
      I.tube(
        RUB,
        [
          [-0.07, 0.0, 0.0],
          [-0.05, 0.2, -0.02],
          [0, 0.31, -0.03],
          [0.05, 0.2, -0.02],
          [0.07, 0, 0],
        ],
        0.007,
        { color: 0x15171a, seg: 5, m4 },
      );
      I.geo(RUB, rboxG(0.17, 0.09, 0.05, 0.03), mm(m4, M(0, -0.02, 0.01)), {
        color: kit.rgb(0x15171a),
      });
      for (const s of [-1, 1])
        I.geo(
          PLG,
          rboxG(0.066, 0.06, 0.006, 0.02),
          mm(m4, M(s * 0.04, -0.018, 0.037)),
          {
            color: kit.rgb(0x3a6a7a),
          },
        );
      I.geo(RUB, rboxG(0.04, 0.05, 0.05, 0.016), mm(m4, M(0, -0.055, 0.035)), {
        color: kit.rgb(0x15171a),
      });
    }
    I.tube(
      COT,
      [
        [HX0 + 0.065, HY + 0.02, hz[0]],
        [HX0 + 0.06, HY - 0.08, hz[0] + 0.01],
        [HX0 + 0.05, HY - 0.14, hz[0]],
      ],
      0.003,
      { color: 0xd9583a, seg: 4 },
    );
    add(
      I,
      PL,
      blobG((d) => [d[0] * 0.022, d[1] * 0.045, d[2] * 0.022], 8, 6),
      M(HX0 + 0.045, HY - 0.185, hz[0]),
      0xe86a2a,
      0.1,
      0.1,
    );
    for (let i = 0; i < 3; i++)
      bx(
        I,
        STL,
        0.003,
        0.05,
        0.016,
        HX0 + 0.03 + i * 0.006,
        HY - 0.25,
        hz[0] + (i - 1) * 0.012,
        0xb9b09a,
        { rx: (i - 1) * 0.3, bevel: 0.001 },
      );
  }
  // boot tray with white rubber boots and flip-flops
  {
    const TXc = HX0 + 0.2,
      TZc = -0.46;
    bx(I, RUB, 0.36, 0.008, 0.66, TXc, F + 0.004, TZc, 0x1c1c1e, {
      bevel: 0.002,
    });
    for (const s of [-1, 1]) {
      bx(
        I,
        RUB,
        0.012,
        0.024,
        0.66,
        TXc + s * 0.176,
        F + 0.012,
        TZc,
        0x1c1c1e,
        { bevel: 0.004 },
      );
      bx(
        I,
        RUB,
        0.36,
        0.024,
        0.012,
        TXc,
        F + 0.012,
        TZc + s * 0.326,
        0x1c1c1e,
        { bevel: 0.004 },
      );
    }
    for (const [z, ry, lean] of [
      [-0.62, 1.45, 0],
      [-0.5, 1.7, 0.1],
    ]) {
      const m4 = M(TXc - 0.02, F + 0.008, z, 0, ry, lean);
      I.geo(RUB, rboxG(0.1, 0.09, 0.28, 0.035), mm(m4, M(0, 0.045, 0.04)), {
        color: kit.rgb(0xe9e6dc),
      });
      lathe(
        I,
        RUB,
        [
          [0.05, 0.05],
          [0.052, 0.2],
          [0.06, 0.34],
          [0.062, 0.345],
          [0.055, 0.345],
          [0.047, 0.2],
          [0.044, 0.05],
        ],
        mm(m4, M(0, 0, -0.045)),
        0xe9e6dc,
        12,
      );
      I.geo(RUB, rboxG(0.105, 0.016, 0.29, 0.007), mm(m4, M(0, 0.008, 0.04)), {
        color: kit.rgb(0xc9b88a),
      });
    }
    for (const [x, z, ry] of [
      [TXc - 0.04, -0.3, 1.5],
      [TXc + 0.03, -0.2, 1.75],
    ]) {
      I.geo(RUB, rboxG(0.1, 0.016, 0.26, 0.008), M(x, F + 0.016, z, 0, ry, 0), {
        color: kit.rgb(0xd9583a),
      });
      I.tube(
        RUB,
        [
          [-0.035, 0.022, -0.02],
          [0, 0.05, -0.07],
          [0.035, 0.022, -0.02],
        ],
        0.004,
        { color: 0x202428, m4: M(x, F + 0.008, z, 0, ry, 0) },
      );
    }
    for (let i = 0; i < 40; i++)
      bx(
        I,
        PAPER,
        0.004 + r() * 0.006,
        0.002,
        0.004 + r() * 0.006,
        TXc + (r() - 0.5) * 0.3,
        F + 0.009,
        TZc + (r() - 0.5) * 0.6,
        V(0xcfc0a0, 0.1),
        { bevel: 0 },
      );
  }
  // broom in the south-east corner, tide clock, door mat, attic pull cord
  {
    const a = [3.78, F + 0.06, -0.24],
      b = [3.905, F + 1.42, -0.1];
    I.rod(WD, a, b, 0.012, { color: 0xc9a877 });
    const sp = kit.span(a, b),
      m4 = sp.m.clone().multiply(M(0, -sp.len / 2, 0));
    I.box(PL, 0.3, 0.035, 0.05, mm(m4, M(0, 0.0, 0)), {
      color: kit.rgb(0x2a6a4a),
      bevel: 0.008,
    });
    for (let i = 0; i < 22; i++)
      I.box(
        PAPER,
        0.012,
        0.13,
        0.03 + r() * 0.012,
        mm(m4, M(-0.14 + i * 0.0133, -0.075, 0, 0, 0, (i - 10.5) * 0.012)),
        { color: V(0xc9a84a, 0.12), bevel: 0 },
      );
  }
  {
    const m4 = M(HX1 - 0.002, F + 1.62, -0.46, 0, -PI / 2, 0);
    add(
      I,
      WD,
      new THREE.TorusGeometry(0.15, 0.02, 8, 30),
      mm(m4, M(0, 0, 0.014)),
      0x7a5230,
      1,
      0.12,
    );
    I.cyl(PAPER, 0.15, 0.15, 0.012, mm(m4, M(0, 0, 0.006, PI / 2, 0, 0)), {
      color: kit.rgb(0xd8d0b8),
      seg: 24,
    });
    art(I, 'tide', new THREE.CircleGeometry(0.14, 30), mm(m4, M(0, 0, 0.0125)));
  }
  {
    const cs = [0x3a4a3a, 0x6a6a52, 0x3a4a3a, 0x6a6a52, 0x3a4a3a];
    cs.forEach((c, i) =>
      I.box(
        RUG,
        0.74,
        0.01,
        0.09,
        M(2.95, F + 0.005, -2.88 + i * 0.09, 0, 0.0, 0),
        {
          color: V(c, 0.08),
          bevel: 0.003,
          grain: 0,
          rand: r,
          skip: 'ny',
        },
      ),
    );
  }
  I.tube(
    COT,
    [
      [3.0, CE - 0.01, -1.9],
      [3.0, CE - 0.14, -1.9],
      [3.004, CE - 0.26, -1.9],
    ],
    0.002,
    { color: 0xe8e4d8, seg: 4 },
  );
  cy(I, WD, 0.012, 0.012, 0.03, 3.004, CE - 0.275, -1.9, 0xc9a877, { seg: 8 });
  // ceiling light and switch
  dome(3.0, -1.1, GHALL, 0.13);
  const hallL = [
    ctx.addLight({
      id: 'hall_ceiling',
      pos: [3.0, CE - 0.25, -1.1],
      color: 0xffd9a8,
      intensity: 12,
      range: 6.5,
      on: false,
    }),
  ];
  plate(HX1, F + 1.2, -1.85, -1);
  mkSwitch(
    'switch_hall',
    'hall light',
    [HX1 - 0.1, F + 1.2, -1.85],
    hallL,
    GHALL,
    2.4,
  );
}

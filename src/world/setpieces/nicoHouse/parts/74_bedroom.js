// Nico's house, part 74: the bedroom. An unmade queen bed under the east window (fitted sheet, a rumpled comforter with real
// folds, two dented pillows), nightstand with a working lamp and an alarm clock that shows the game time, a six-drawer dresser
// (every drawer opens and has contents), a louvered two-door wardrobe with hanging shirts, a desk with the journal (save point),
// a ceiling fan on the wall switch, milk-crate shelves with a box fan, laundry, a guitar, a dive bag, posters and a corkboard.
// Interactions: bed (sleep), wardrobe, dresser_left / dresser_right, lamp_bedroom, switch_bedroom, save.
// Anchors: bed, wardrobe, spawn. Lights: bedroom_ceiling, bedroom_lamp.
export const order = 74;

export function build(ctx) {
  const { THREE, kit, plan: P, col } = ctx,
    I = ctx.int,
    M = kit.M,
    mm = kit.mulM,
    imat = ctx.imat,
    F = P.F,
    CE = F + P.ceilH;
  const r = kit.rng(7474),
    V = (c, a = 0.05) => kit.vary(c, r, a),
    PI = Math.PI;
  const X0 = 2.055,
    X1 = 6.45,
    Z0 = 0.055,
    Z1 = 4.25;

  // ---------- materials ----------
  const WD = imat.pbr('wood_cabinet_worn_long', { rep: 0.8, gain: 3.1 }),
    IP = imat.paint({ peel: 'a', fade: 0.1 });
  const COT = imat.pbr('cotton_jersey', {
      rep: 0.35,
      side: THREE.DoubleSide,
      gain: 1.5,
    }),
    COMF = COT;
  const TER = imat.pbr('terry_cloth', {
      rep: 0.3,
      side: THREE.DoubleSide,
      gain: 1.5,
    }),
    DEN = imat.pbr('denim_fabric', { rep: 0.3, gain: 1.5 }),
    RUG = imat.pbr('tatami_mat', { rep: 0.5, gain: 1.5 });
  const PL = imat.plastic(),
    PLG = imat.plasticGloss(),
    PAPER = imat.matte(),
    MP = imat.metalPaint(),
    STL = imat.steel(),
    RUB = imat.rubber(),
    CER = imat.ceramic();
  const glow = (name, base, em) => {
    const m = new THREE.MeshStandardMaterial({
      color: base,
      emissive: em,
      emissiveIntensity: 0,
      roughness: 0.7,
      side: THREE.DoubleSide,
    });
    m.name = name;
    m.userData.uvScale = 1;
    return kit.setIndirect(m);
  };
  const SHADE = glow('bed_lampshade', 0xd9c9a4, 0xffb060),
    GLOBE = glow('bed_fanglobe', 0xe9e4d4, 0xffd9a0);

  // ---------- helpers ----------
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
      wear: 0.12,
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
  // rounded box: every vertex is pushed onto a box with radius-rad edges; nb = segments in each rounded band, ni = flat segments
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
  // displaced sphere: fn maps a unit direction to a point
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
            1 +
            (vn(d[0] * 2.2 + s, d[1] * 2.2 + d[2] * 1.7 + s) - 0.5) * 2 * a +
            (vn(d[0] * 6 + s, d[2] * 6 - d[1] * 5) - 0.5) * a * 0.5;
          return [
            d[0] * rx * k,
            Math.max(o.flat ?? -9, d[1] * ry * k),
            d[2] * rz * k,
          ];
        },
        o.ws ?? 14,
        o.hs ?? 9,
      ),
      m4,
      c,
      (rx + rz) * 3,
      ry * 3,
    );
  };
  // grid surface: fn(u, v) -> [x, y, z, uMeters, vMeters, r, g, b]; x should grow with u and z with v for an upward normal
  const surfG = (nu, nv, fn, hasCol) => {
    const pos = [],
      uv = [],
      cl = [],
      idx = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const q = fn(i / nu, j / nv);
        pos.push(q[0], q[1], q[2]);
        uv.push(q[3] ?? i / nu, q[4] ?? j / nv);
        if (hasCol) cl.push(q[5] ?? 1, q[6] ?? 1, q[7] ?? 1);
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
    if (hasCol)
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const surf = (bt, m, nu, nv, fn, c, hasCol) =>
    add(bt, m, surfG(nu, nv, fn, hasCol), null, c, 1, 1, {
      keepColor: !!hasCol,
    });
  const outward = (g) => {
    const p = g.attributes.position,
      n = g.attributes.normal;
    let s = 0;
    for (let i = 0; i < p.count; i++)
      s += p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i);
    if (s < 0) {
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
  const lathe = (bt, m, pts, m4, c, seg = 16) => {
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
      ),
      m4,
      c,
      6.28 * rs,
      y1 - y0,
    );
  };
  // crumpled cloth lying on the floor
  const crumple = (m, x, z, R, c, seed, hh = 0.05) =>
    surf(
      I,
      m,
      28,
      12,
      (u, v) => {
        const a = u * 6.2832,
          rad =
            R *
            (0.7 +
              0.5 * vn(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4 + seed)) *
            v,
          px = x + Math.cos(a) * rad,
          pz = z + Math.sin(a) * rad;
        return [
          px,
          F +
            0.004 +
            (1 - v * v) * hh * 0.7 +
            ridge(vn(px * 13 + seed, pz * 13)) * hh * (1 - v * v * v),
          pz,
          px,
          pz,
        ];
      },
      c,
    );

  // ---------- art atlas (posters, corkboard, prints, labels; all our own designs) ----------
  const AW = 2048,
    AH = 2048,
    REG = {
      band: [0, 0, 512, 680],
      surf: [512, 0, 512, 680],
      keys: [1024, 0, 512, 680],
      cal: [1536, 0, 256, 384],
      bills: [1792, 0, 256, 320],
      journal: [1536, 384, 384, 256],
      cork: [0, 680, 768, 512],
      boat: [768, 680, 384, 288],
      tropA: [1152, 680, 384, 384],
      tropB: [1536, 680, 384, 384],
      spines: [768, 968, 384, 224],
      flag: [1152, 1064, 256, 128],
      shoe: [1408, 1064, 256, 128],
      tropC: [0, 1192, 384, 384],
      shirt: [384, 1192, 384, 512],
      plaid: [768, 1192, 256, 256],
      rec: [1024, 1192, 256, 256],
    };
  const ART = imat.art(
    'bedroom_atlas',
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
        fn(w, h, kit.rng(x * 7 + y + 11));
        g.restore();
      };
      const grad = (x0, y0, x1, y1, st) => {
        const l = g.createLinearGradient(x0, y0, x1, y1);
        st.forEach((c, i) => l.addColorStop(i / (st.length - 1), c));
        return l;
      };
      const age = (w, h, q, k = 1) => {
        for (let i = 0; i < 500 * k; i++) {
          g.fillStyle = `rgba(${q() > 0.5 ? 255 : 30},${q() > 0.5 ? 250 : 25},${q() > 0.5 ? 235 : 20},${q() * 0.07})`;
          g.fillRect(q() * w, q() * h, 1 + q() * 3, 1 + q() * 3);
        }
        g.strokeStyle = 'rgba(255,255,255,0.10)';
        g.lineWidth = 2;
        for (const f of [1 / 3, 2 / 3]) {
          g.beginPath();
          g.moveTo(0, h * f + q() * 6);
          g.lineTo(w, h * f + q() * 6);
          g.stroke();
        }
        const e = g.createRadialGradient(
          w / 2,
          h / 2,
          Math.min(w, h) * 0.35,
          w / 2,
          h / 2,
          Math.max(w, h) * 0.75,
        );
        e.addColorStop(0, 'rgba(120,90,50,0)');
        e.addColorStop(1, 'rgba(120,90,50,0.22)');
        g.fillStyle = e;
        g.fillRect(0, 0, w, h);
      };
      const leaf = (x, y, s, c, rot) => {
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(s * 0.5, -s * 0.55, 0, -s * 1.35);
        g.quadraticCurveTo(-s * 0.5, -s * 0.55, 0, 0);
        g.fill();
        g.strokeStyle = 'rgba(0,30,20,0.3)';
        g.lineWidth = Math.max(1, s * 0.045);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -s * 1.25);
        for (let i = 1; i < 5; i++) {
          g.moveTo(0, -s * 0.24 * i);
          g.lineTo(s * 0.2, -s * 0.24 * i - s * 0.16);
          g.moveTo(0, -s * 0.24 * i);
          g.lineTo(-s * 0.2, -s * 0.24 * i - s * 0.16);
        }
        g.stroke();
        g.restore();
      };
      const flower = (x, y, s, c1, c2, rot) => {
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.fillStyle = c1;
        for (let i = 0; i < 5; i++) {
          g.rotate((PI * 2) / 5);
          g.beginPath();
          g.ellipse(0, -s * 0.55, s * 0.36, s * 0.56, 0, 0, 6.3);
          g.fill();
        }
        g.fillStyle = 'rgba(120,10,30,0.35)';
        g.beginPath();
        g.arc(0, 0, s * 0.3, 0, 6.3);
        g.fill();
        g.strokeStyle = c2;
        g.lineWidth = s * 0.07;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(s * 0.45, -s * 0.62);
        g.stroke();
        g.fillStyle = c2;
        g.beginPath();
        g.arc(s * 0.45, -s * 0.62, s * 0.1, 0, 6.3);
        g.fill();
        g.restore();
      };
      const frond = (x, y, s, c, rot) => {
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.strokeStyle = c;
        g.lineCap = 'round';
        g.lineWidth = s * 0.05;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(s * 0.5, -s * 0.5, s * 1.3, -s * 0.15);
        g.stroke();
        g.lineWidth = s * 0.035;
        for (let i = 1; i <= 12; i++) {
          const t = i / 12,
            px = 2 * (1 - t) * t * s * 0.5 + t * t * s * 1.3,
            py = 2 * (1 - t) * t * -s * 0.5 + t * t * -s * 0.15,
            l = s * 0.42 * Math.sin(t * PI * 0.9 + 0.25);
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + l * 0.35, py + l);
          g.moveTo(px, py);
          g.lineTo(px + l * 0.1, py - l * 0.75);
          g.stroke();
        }
        g.restore();
      };
      const pine = (x, y, s, rot) => {
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.fillStyle = '#e9b63a';
        g.beginPath();
        g.ellipse(0, 0, s * 0.42, s * 0.6, 0, 0, 6.3);
        g.fill();
        g.strokeStyle = 'rgba(140,80,10,0.7)';
        g.lineWidth = 1.2;
        for (let i = -3; i <= 3; i++) {
          g.beginPath();
          g.moveTo(i * s * 0.16 - s * 0.3, -s * 0.5);
          g.lineTo(i * s * 0.16 + s * 0.3, s * 0.5);
          g.moveTo(i * s * 0.16 + s * 0.3, -s * 0.5);
          g.lineTo(i * s * 0.16 - s * 0.3, s * 0.5);
          g.stroke();
        }
        for (let i = -2; i <= 2; i++)
          leafRaw(0, -s * 0.5, s * 0.5, '#4fa56a', i * 0.38);
        g.restore();
      };
      const leafRaw = (x, y, s, c, rot) => {
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(s * 0.3, -s * 0.5, 0, -s * 1.2);
        g.quadraticCurveTo(-s * 0.3, -s * 0.5, 0, 0);
        g.fill();
        g.restore();
      };
      const trop = (kind, w, h, q) => {
        if (kind === 'A') {
          g.fillStyle = '#1f6f78';
          g.fillRect(0, 0, w, h);
          for (let i = 0; i < 60; i++) {
            const x = q() * w,
              y = q() * h,
              s = 22 + q() * 22;
            if (i % 3)
              leaf(x, y, s * 1.2, i % 2 ? '#2f9a6a' : '#a7d58c', q() * 6.3);
            else
              flower(
                x,
                y,
                s,
                i % 2 ? '#f0694a' : '#f7a0b0',
                '#ffd76a',
                q() * 6.3,
              );
          }
        } else if (kind === 'B') {
          g.fillStyle = '#efe0b8';
          g.fillRect(0, 0, w, h);
          for (let i = 0; i < 16; i++) {
            g.fillStyle = i % 2 ? '#f08a3c' : '#e25b3a';
            g.beginPath();
            g.arc(q() * w, q() * h, 16 + q() * 16, 0, 6.3);
            g.fill();
          }
          for (let i = 0; i < 44; i++)
            frond(
              q() * w,
              q() * h,
              36 + q() * 30,
              i % 3 ? '#1f5a44' : '#3d8a5c',
              q() * 6.3,
            );
        } else {
          g.fillStyle = '#1b2848';
          g.fillRect(0, 0, w, h);
          for (let i = 0; i < 46; i++) {
            const x = q() * w,
              y = q() * h;
            if (i % 3 === 0) pine(x, y, 30 + q() * 14, (q() - 0.5) * 1.2);
            else if (i % 3 === 1)
              flower(x, y, 14 + q() * 8, '#f2efe6', '#f0c24a', q() * 6.3);
            else leaf(x, y, 26 + q() * 14, '#2e7d74', q() * 6.3);
          }
        }
        g.fillStyle = 'rgba(235,230,215,0.13)';
        g.fillRect(0, 0, w, h);
      };
      const boatPic = (w, h, q) => {
        g.fillStyle = grad(0, 0, 0, h * 0.6, ['#f6c36a', '#f08c5a', '#b9577a']);
        g.fillRect(0, 0, w, h * 0.6);
        g.fillStyle = '#fff3c4';
        g.beginPath();
        g.arc(w * 0.7, h * 0.56, h * 0.11, 0, 6.3);
        g.fill();
        g.fillStyle = grad(0, h * 0.58, 0, h, [
          '#c9806a',
          '#3e6d80',
          '#1d4458',
        ]);
        g.fillRect(0, h * 0.58, w, h * 0.42);
        for (let i = 0; i < 40; i++) {
          g.fillStyle = `rgba(255,220,170,${0.1 + q() * 0.25})`;
          g.fillRect(
            w * 0.5 + (q() - 0.5) * w * 0.5 * (1 + i / 30),
            h * 0.6 + i * h * 0.01,
            10 + q() * 30,
            1.5,
          );
        }
        g.fillStyle = '#e9e6dc';
        g.beginPath();
        g.moveTo(w * 0.14, h * 0.66);
        g.lineTo(w * 0.6, h * 0.66);
        g.quadraticCurveTo(w * 0.66, h * 0.66, w * 0.7, h * 0.61);
        g.lineTo(w * 0.64, h * 0.76);
        g.lineTo(w * 0.18, h * 0.76);
        g.closePath();
        g.fill();
        g.fillStyle = '#2f8a8e';
        g.fillRect(w * 0.17, h * 0.725, w * 0.48, h * 0.02);
        g.fillStyle = '#d8d4c8';
        g.fillRect(w * 0.36, h * 0.55, w * 0.09, h * 0.11);
        g.fillStyle = '#31404a';
        g.fillRect(w * 0.365, h * 0.52, w * 0.08, h * 0.035);
        g.fillStyle = '#22282c';
        g.fillRect(w * 0.12, h * 0.6, w * 0.035, h * 0.13);
        g.fillStyle = '#3a2c22';
        for (const px of [0.82, 0.93])
          g.fillRect(w * px, h * 0.45, w * 0.03, h * 0.5);
        g.fillRect(w * 0.78, h * 0.62, w * 0.22, h * 0.03);
      };
      reg('band', (w, h, q) => {
        g.fillStyle = '#131c27';
        g.fillRect(0, 0, w, h);
        g.fillStyle = grad(0, 80, 0, 420, ['#ffcf5a', '#f47a35', '#d43a3a']);
        g.beginPath();
        g.arc(256, 250, 172, 0, 6.3);
        g.fill();
        g.fillStyle = '#131c27';
        for (let i = 0; i < 7; i++)
          g.fillRect(60, 262 + i * 24, 400, 4 + i * 2.6);
        g.strokeStyle = '#131c27';
        g.lineWidth = 16;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(256, 120);
        g.lineTo(256, 356);
        g.moveTo(206, 168);
        g.lineTo(306, 168);
        g.stroke();
        g.beginPath();
        g.arc(256, 104, 18, 0, 6.3);
        g.stroke();
        g.beginPath();
        g.arc(256, 276, 86, 0.15, PI - 0.15);
        g.stroke();
        T('SALT RASH', 256, 478, 118, '#f3ead4', {
          ff: IMP,
          wt: 400,
          max: 470,
        });
        T('LOW TIDE TOUR', 256, 552, 34, '#f47a35', { ff: IMP, wt: 400 });
        T(
          'FRI NOV 20  ·  THE RUSTY CLEAT  ·  SOUTHLINE',
          256,
          598,
          16,
          '#d8d2c0',
        );
        T('with THE BILGE RATS  +  DJ MANATEE', 256, 622, 15, '#9fb0b8');
        T(
          'ALL AGES  ·  $8 AT THE DOOR  ·  DOORS 8 PM',
          256,
          648,
          13,
          '#9fb0b8',
        );
        age(w, h, q, 1.4);
      });
      reg('surf', (w, h, q) => {
        g.fillStyle = grad(0, 0, 0, h, [
          '#f9d27a',
          '#f2975a',
          '#e0665a',
          '#1a6f80',
        ]);
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff1bd';
        g.beginPath();
        g.arc(380, 210, 70, 0, 6.3);
        g.fill();
        g.fillStyle = '#0f5f70';
        g.beginPath();
        g.moveTo(0, 330);
        g.bezierCurveTo(120, 200, 300, 190, 360, 300);
        g.bezierCurveTo(390, 360, 330, 400, 280, 380);
        g.bezierCurveTo(330, 470, 470, 500, 512, 480);
        g.lineTo(512, 680);
        g.lineTo(0, 680);
        g.closePath();
        g.fill();
        g.fillStyle = '#1b8a96';
        g.beginPath();
        g.moveTo(0, 420);
        g.bezierCurveTo(150, 330, 250, 420, 300, 480);
        g.bezierCurveTo(380, 560, 470, 560, 512, 540);
        g.lineTo(512, 680);
        g.lineTo(0, 680);
        g.closePath();
        g.fill();
        g.strokeStyle = '#f4f1e4';
        g.lineWidth = 9;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(40, 300);
        g.bezierCurveTo(140, 205, 300, 200, 352, 300);
        g.bezierCurveTo(378, 352, 332, 388, 290, 372);
        g.stroke();
        for (let i = 0; i < 26; i++) {
          g.fillStyle = 'rgba(250,248,238,0.85)';
          g.beginPath();
          g.arc(250 + q() * 120, 340 + q() * 70, 3 + q() * 9, 0, 6.3);
          g.fill();
        }
        g.strokeStyle = '#f6e7b8';
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(150, 452);
        g.lineTo(236, 430);
        g.stroke();
        g.strokeStyle = '#1a1a1e';
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(186, 440);
        g.lineTo(196, 410);
        g.lineTo(188, 388);
        g.moveTo(196, 410);
        g.lineTo(216, 400);
        g.moveTo(194, 398);
        g.lineTo(172, 404);
        g.stroke();
        g.fillStyle = '#1a1a1e';
        g.beginPath();
        g.arc(188, 378, 7, 0, 6.3);
        g.fill();
        T('SWELL', 256, 70, 104, '#fbf6e6', { ff: IMP, wt: 400 });
        T('SEASON', 256, 150, 62, '#12323c', { ff: IMP, wt: 400 });
        T('REEF BREAK CLASSIC', 256, 600, 30, '#fbf6e6', { ff: IMP, wt: 400 });
        T(
          '12TH ANNUAL  ·  SOUTHLINE SHOALS  ·  BRING WAX',
          256,
          640,
          14,
          '#cfe6e2',
        );
        age(w, h, q);
      });
      reg('keys', (w, h, q) => {
        g.fillStyle = '#efe3c4';
        g.fillRect(0, 0, w, h);
        g.save();
        g.beginPath();
        g.rect(26, 26, w - 52, h - 150);
        g.clip();
        g.fillStyle = grad(0, 26, 0, 400, ['#f8bd62', '#f08e5c', '#cf5f7c']);
        g.fillRect(0, 0, w, 400);
        g.fillStyle = '#fff0b8';
        g.beginPath();
        g.arc(300, 400, 92, 0, 6.3);
        g.fill();
        g.strokeStyle = 'rgba(255,240,190,0.5)';
        g.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
          const a = PI + (i / 11) * PI;
          g.beginPath();
          g.moveTo(300 + Math.cos(a) * 110, 400 + Math.sin(a) * 110);
          g.lineTo(300 + Math.cos(a) * 240, 400 + Math.sin(a) * 240);
          g.stroke();
        }
        for (let i = 0; i < 7; i++) {
          g.fillStyle = [
            '#1c6a7a',
            '#217786',
            '#2a8794',
            '#1c6a7a',
            '#195e6e',
            '#16505f',
            '#124452',
          ][i];
          g.beginPath();
          g.moveTo(0, 400 + i * 22);
          for (let x = 0; x <= w; x += 32)
            g.quadraticCurveTo(x + 16, 400 + i * 22 - 7, x + 32, 400 + i * 22);
          g.lineTo(w, h);
          g.lineTo(0, h);
          g.fill();
        }
        g.fillStyle = '#e8d9a8';
        g.beginPath();
        g.ellipse(100, 545, 190, 46, -0.05, 0, 6.3);
        g.fill();
        g.strokeStyle = '#2a2018';
        g.lineWidth = 15;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(96, 530);
        g.quadraticCurveTo(150, 360, 128, 200);
        g.stroke();
        for (let i = 0; i < 8; i++)
          frond(128, 200, 100, '#17352a', -2.9 + i * 0.72);
        g.fillStyle = '#16304a';
        g.beginPath();
        g.moveTo(330, 330);
        g.quadraticCurveTo(400, 250, 452, 262);
        g.lineTo(500, 232);
        g.lineTo(458, 282);
        g.quadraticCurveTo(410, 322, 362, 348);
        g.lineTo(336, 380);
        g.lineTo(344, 346);
        g.closePath();
        g.fill();
        g.fillStyle = '#28587a';
        g.beginPath();
        g.moveTo(352, 316);
        g.quadraticCurveTo(372, 232, 440, 258);
        g.closePath();
        g.fill();
        g.restore();
        g.strokeStyle = '#16304a';
        g.lineWidth = 3;
        g.strokeRect(26, 26, w - 52, h - 150);
        T('Gateway to the Keys', 256, 74, 36, '#fff4d2', {
          ff: SER,
          wt: 'italic 700',
        });
        T('SOUTHLINE', 256, 590, 60, '#16304a', { ff: SER, max: 440 });
        T('FISHING  ·  DIVING  ·  SUNSETS', 256, 640, 17, '#b5523a');
        age(w, h, q, 1.5);
      });
      reg('cal', (w, h, q) => {
        g.fillStyle = '#f1ede2';
        g.fillRect(0, 0, w, h);
        g.save();
        g.beginPath();
        g.rect(10, 10, w - 20, 170);
        g.clip();
        g.translate(10, 10);
        boatPic(w - 20, 170, q);
        g.restore();
        T('NOVEMBER', 128, 204, 22, '#b5523a');
        T('TIDES  ·  SOUTHLINE BAR', 128, 224, 9, '#667');
        g.strokeStyle = '#99a';
        g.lineWidth = 1;
        for (let i = 0; i < 35; i++) {
          const cx = 16 + (i % 7) * 32,
            cy = 236 + Math.floor(i / 7) * 28;
          g.strokeRect(cx, cy, 32, 28);
          if (i >= 0 && i < 30) {
            T(String(i + 1), cx + 8, cy + 8, 9, '#334', { wt: 600 });
            g.strokeStyle = '#4a8aa0';
            g.beginPath();
            g.moveTo(cx + 3, cy + 20);
            g.quadraticCurveTo(cx + 10, cy + 12 + q() * 10, cx + 16, cy + 20);
            g.quadraticCurveTo(cx + 22, cy + 26 - q() * 6, cx + 29, cy + 19);
            g.stroke();
            g.strokeStyle = '#99a';
          }
        }
        g.strokeStyle = '#c0392b';
        g.lineWidth = 2.5;
        g.beginPath();
        g.ellipse(16 + 5 * 32 + 16, 236 + 2 * 28 + 14, 15, 12, 0.2, 0, 6.3);
        g.stroke();
        T('rent!!', 16 + 5 * 32 + 16, 236 + 3 * 28 + 6, 11, '#c0392b', {
          ff: HAND,
        });
        g.fillStyle = '#333';
        g.beginPath();
        g.arc(128, 7, 4, 0, 6.3);
        g.fill();
      });
      reg('bills', (w, h, q) => {
        g.fillStyle = '#f4f1e8';
        g.fillRect(0, 0, w, h);
        T('KEYS COUNTY ELECTRIC CO-OP', 128, 26, 13, '#234');
        g.fillStyle = '#9aa';
        for (let i = 0; i < 12; i++)
          g.fillRect(20, 60 + i * 17, 120 + q() * 90, 3);
        T('AMOUNT DUE   $184.37', 128, 284, 15, '#222');
        g.save();
        g.translate(150, 170);
        g.rotate(-0.3);
        g.strokeStyle = '#c0392b';
        g.lineWidth = 4;
        g.strokeRect(-92, -26, 184, 52);
        T('FINAL NOTICE', 0, 2, 26, '#c0392b', { ff: IMP, wt: 400 });
        g.restore();
      });
      reg('journal', (w, h, q) => {
        g.fillStyle = '#f3eeda';
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(0,0,0,0.12)';
        g.fillRect(w / 2 - 6, 0, 12, h);
        g.strokeStyle = 'rgba(90,130,170,0.5)';
        g.lineWidth = 1;
        for (let y = 34; y < h - 8; y += 15) {
          g.beginPath();
          g.moveTo(8, y);
          g.lineTo(w - 8, y);
          g.stroke();
        }
        g.strokeStyle = 'rgba(200,80,80,0.5)';
        for (const x of [34, w / 2 + 30]) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, h);
          g.stroke();
        }
        const L = [
          'Tues. skiff motor fixed',
          'Capt. Reyes owes me $60',
          'rent due FRIDAY - $450',
          'ask Mo about the dock job',
          'tide 5:40am -> flats',
          'new prop??  $$$',
        ];
        L.forEach((s, i) =>
          T(s, 42, 44 + i * 30, 15, '#1f2a44', {
            ff: HAND,
            al: 'left',
            rot: (q() - 0.5) * 0.03,
          }),
        );
        T('$ 212', 250, 190, 22, '#1f2a44', { ff: HAND });
        T('- 450', 250, 214, 22, '#b03030', { ff: HAND });
        g.strokeStyle = '#1f2a44';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(215, 228);
        g.lineTo(290, 228);
        g.stroke();
        g.beginPath();
        g.moveTo(238, 120);
        g.lineTo(330, 120);
        g.quadraticCurveTo(350, 118, 360, 104);
        g.lineTo(346, 140);
        g.lineTo(246, 140);
        g.closePath();
        g.moveTo(290, 120);
        g.lineTo(290, 60);
        g.lineTo(335, 112);
        g.moveTo(228, 150);
        g.quadraticCurveTo(250, 142, 270, 150);
        g.quadraticCurveTo(292, 158, 314, 150);
        g.quadraticCurveTo(336, 142, 366, 150);
        g.stroke();
        T('someday', 300, 172, 14, '#1f2a44', { ff: HAND });
      });
      reg('cork', (w, h, q) => {
        g.fillStyle = '#b08a56';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 5200; i++) {
          g.fillStyle = `rgba(${(60 + q() * 150) | 0},${(40 + q() * 100) | 0},${(20 + q() * 50) | 0},${0.12 + q() * 0.3})`;
          g.fillRect(q() * w, q() * h, 1 + q() * 4, 1 + q() * 3);
        }
        const paper = (x, y, pw, ph, rot, c, fn) => {
            g.save();
            g.translate(x, y);
            g.rotate(rot);
            g.fillStyle = 'rgba(0,0,0,0.3)';
            g.fillRect(-pw / 2 + 4, -ph / 2 + 5, pw, ph);
            g.fillStyle = c;
            g.fillRect(-pw / 2, -ph / 2, pw, ph);
            fn && fn(pw, ph);
            g.restore();
          },
          pin = (x, y, c) => {
            g.fillStyle = 'rgba(0,0,0,0.35)';
            g.beginPath();
            g.arc(x + 3, y + 4, 8, 0, 6.3);
            g.fill();
            g.fillStyle = c;
            g.beginPath();
            g.arc(x, y, 8, 0, 6.3);
            g.fill();
            g.fillStyle = 'rgba(255,255,255,0.6)';
            g.beginPath();
            g.arc(x - 2.5, y - 2.5, 2.6, 0, 6.3);
            g.fill();
          };
        paper(250, 250, 400, 300, -0.03, '#ebe0bf', (pw, ph) => {
          g.strokeStyle = '#3a4a5a';
          g.lineWidth = 2.5;
          g.lineJoin = 'round';
          const isl = (cx, cy, rx, ry, s) => {
            g.beginPath();
            for (let i = 0; i <= 24; i++) {
              const a = (i / 24) * 6.2832,
                k =
                  0.75 + 0.4 * vn(Math.cos(a) * 1.5 + s, Math.sin(a) * 1.5 + s);
              g.lineTo(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
            }
            g.closePath();
            g.stroke();
            g.fillStyle = 'rgba(120,150,90,0.25)';
            g.fill();
          };
          isl(-110, -60, 70, 40, 1);
          isl(-10, -20, 44, 26, 2);
          isl(70, 20, 60, 30, 3);
          isl(140, 70, 34, 22, 4);
          isl(-140, 60, 30, 20, 5);
          g.setLineDash([9, 7]);
          g.strokeStyle = '#b03030';
          g.beginPath();
          g.moveTo(-120, -20);
          g.quadraticCurveTo(-60, 60, 20, 40);
          g.quadraticCurveTo(90, 90, 150, 110);
          g.stroke();
          g.setLineDash([]);
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(142, 100);
          g.lineTo(160, 120);
          g.moveTo(160, 100);
          g.lineTo(142, 120);
          g.stroke();
          T('home', -128, -98, 17, '#1f2a44', { ff: HAND });
          T('the flats', -22, 16, 16, '#1f2a44', { ff: HAND });
          T('wreck? 40 ft', 110, 134, 16, '#b03030', { ff: HAND });
          T('sandbar - low tide only', -100, 104, 14, '#1f2a44', { ff: HAND });
          T('BIG snook here', 80, -70, 15, '#1f2a44', { ff: HAND, rot: -0.1 });
          g.strokeStyle = '#3a4a5a';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(160, -108, 20, 0, 6.3);
          g.moveTo(160, -136);
          g.lineTo(160, -80);
          g.moveTo(132, -108);
          g.lineTo(188, -108);
          g.stroke();
          T('N', 160, -146, 13, '#3a4a5a');
        });
        const polaroid = (x, y, rot, fn) =>
          paper(x, y, 150, 176, rot, '#f2efe6', () => {
            g.save();
            g.beginPath();
            g.rect(-65, -78, 130, 124);
            g.clip();
            g.translate(-65, -78);
            fn(130, 124);
            g.restore();
          });
        polaroid(560, 120, 0.07, (pw, ph) => boatPic(pw, ph, q));
        polaroid(676, 300, -0.09, (pw, ph) => {
          g.fillStyle = grad(0, 0, 0, ph, ['#8fd0e6', '#d9f0f0']);
          g.fillRect(0, 0, pw, ph);
          g.fillStyle = '#e2cf9a';
          g.fillRect(0, ph * 0.7, pw, ph);
          g.fillStyle = '#7a5a40';
          g.beginPath();
          g.arc(46, 44, 13, 0, 6.3);
          g.fill();
          g.fillStyle = '#d2603a';
          g.fillRect(30, 58, 32, 44);
          g.fillStyle = '#9aa7ae';
          g.beginPath();
          g.ellipse(92, 66, 12, 40, 0.1, 0, 6.3);
          g.fill();
          g.beginPath();
          g.moveTo(92, 102);
          g.lineTo(78, 120);
          g.lineTo(106, 120);
          g.fill();
        });
        polaroid(520, 396, 0.04, (pw, ph) => {
          g.fillStyle = grad(0, 0, 0, ph, ['#2a2f4a', '#c9684a', '#f2b45a']);
          g.fillRect(0, 0, pw, ph);
          g.fillStyle = '#16181c';
          g.fillRect(0, ph * 0.72, pw, ph);
          for (const px of [24, 60, 96]) {
            g.fillRect(px, ph * 0.4, 5, ph * 0.4);
            g.beginPath();
            g.arc(px + 2, ph * 0.36, 12, 0, 6.3);
            g.fill();
          }
        });
        paper(86, 96, 96, 190, 0.05, '#f6f4ee', (pw, ph) => {
          T('BAIT + ICE', 0, -80, 11, '#333');
          g.fillStyle = '#777';
          for (let i = 0; i < 9; i++) {
            g.fillRect(-38, -62 + i * 13, 34 + q() * 20, 2.5);
            g.fillRect(22, -62 + i * 13, 16, 2.5);
          }
          T('TOTAL  23.80', 0, 68, 11, '#222');
        });
        paper(690, 96, 90, 150, -0.12, '#f6f4ee', (pw, ph) => {
          T('FUEL DOCK', 0, -60, 10, '#333');
          g.fillStyle = '#777';
          for (let i = 0; i < 7; i++)
            g.fillRect(-34, -44 + i * 12, 30 + q() * 34, 2.5);
          T('41.06', 12, 54, 13, '#222');
        });
        paper(110, 420, 130, 124, -0.06, '#f4e36a', () => {
          T('RENT DUE', 0, -24, 22, '#30303a', { ff: HAND });
          T('FRIDAY', 0, 4, 24, '#b03030', { ff: HAND });
          T('call Mo back', 0, 36, 16, '#30303a', { ff: HAND });
        });
        paper(350, 452, 170, 90, 0.03, '#e9eef0', () => {
          T('DOCKSIDE MARINE REPAIR', 0, -22, 11, '#1c4b5c');
          T('outboards · trailers · fiberglass', 0, -4, 9, '#456');
          T('ask for Mo', 0, 22, 15, '#1f2a44', { ff: HAND });
        });
        for (const [x, y, c] of [
          [250, 108, '#c0392b'],
          [560, 40, '#e0b33a'],
          [676, 220, '#2f7fb0'],
          [520, 316, '#c0392b'],
          [86, 10, '#3a9a5a'],
          [690, 28, '#e0b33a'],
          [110, 366, '#2f7fb0'],
          [350, 414, '#3a9a5a'],
          [60, 250, '#c0392b'],
          [440, 250, '#e0b33a'],
        ])
          pin(x, y, c);
      });
      reg('boat', (w, h, q) => {
        boatPic(w, h, q);
        g.fillStyle = 'rgba(240,200,120,0.12)';
        g.fillRect(0, 0, w, h);
      });
      reg('tropA', (w, h, q) => trop('A', w, h, q));
      reg('tropB', (w, h, q) => trop('B', w, h, q));
      reg('tropC', (w, h, q) => trop('C', w, h, q));
      reg('spines', (w, h, q) => {
        g.fillStyle = '#1a1612';
        g.fillRect(0, 0, w, h);
        let x = 0;
        const cs = [
          '#7a2e2a',
          '#22485e',
          '#d8cfae',
          '#2f5d44',
          '#c08a2e',
          '#3a3540',
          '#b4552f',
          '#e6e1d2',
          '#1f3a5a',
          '#6b7a3a',
        ];
        while (x < w) {
          const bw = 16 + q() * 26,
            top = q() * 44,
            c = cs[(q() * cs.length) | 0];
          g.fillStyle = c;
          g.fillRect(x, top, bw - 1.5, h - top);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.fillRect(x + bw - 5, top, 3.5, h - top);
          g.fillStyle = c === '#d8cfae' || c === '#e6e1d2' ? '#333' : '#e9e2c8';
          g.fillRect(x + bw * 0.25, top + 16, bw * 0.4, 6);
          g.save();
          g.translate(x + bw / 2 - 1, top + (h - top) / 2 + 6);
          g.rotate(PI / 2);
          g.fillRect(-46 - q() * 20, -2, 60 + q() * 50, 4);
          g.restore();
          x += bw;
        }
      });
      reg('flag', (w, h) => {
        g.fillStyle = '#c8302a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#f1eee4';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(w * 0.2, 0);
        g.lineTo(w, h * 0.8);
        g.lineTo(w, h);
        g.lineTo(w * 0.8, h);
        g.lineTo(0, h * 0.2);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(255,240,210,0.14)';
        g.fillRect(0, 0, w, h);
      });
      reg('shoe', (w, h, q) => {
        g.fillStyle = '#c9b38a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#efeadc';
        g.fillRect(20, 22, 150, 84);
        T('DECK SHOE', 95, 44, 15, '#222');
        T('MENS  11', 95, 68, 20, '#222');
        g.fillStyle = '#222';
        for (let i = 0; i < 30; i++)
          g.fillRect(34 + i * 4, 84, 1 + (q() > 0.5 ? 1.5 : 0), 16);
        g.fillStyle = '#b5523a';
        g.fillRect(186, 22, 50, 84);
      });
      reg('shirt', (w, h, q) => {
        trop('A', w, h, q);
        g.fillStyle = 'rgba(0,0,0,0.18)';
        g.fillRect(w / 2 - 12, 0, 3, h);
        g.fillRect(w / 2 + 10, 0, 2, h);
        g.fillStyle = '#f3efe2';
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.arc(w / 2, 96 + i * 74, 5.5, 0, 6.3);
          g.fill();
        }
        g.strokeStyle = 'rgba(0,0,0,0.25)';
        g.lineWidth = 2;
        g.strokeRect(w * 0.6, 150, 74, 80);
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.beginPath();
        g.moveTo(w / 2 - 60, 0);
        g.lineTo(w / 2, 86);
        g.lineTo(w / 2 + 60, 0);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(0,0,0,0.1)';
        for (let i = 0; i < 7; i++) g.fillRect(q() * w, 0, 5, h);
      });
      reg('plaid', (w, h) => {
        g.fillStyle = '#a23a32';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 8; i++) {
          g.fillStyle = 'rgba(20,20,30,0.45)';
          g.fillRect(i * 32, 0, 12, h);
          g.fillRect(0, i * 32, w, 12);
          g.fillStyle = 'rgba(240,230,200,0.5)';
          g.fillRect(i * 32 + 20, 0, 2.5, h);
          g.fillRect(0, i * 32 + 20, w, 2.5);
        }
      });
      reg('rec', (w, h, q) => {
        g.fillStyle = '#e8dcc0';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#d9583a';
        g.beginPath();
        g.arc(128, 150, 84, PI, 0);
        g.fill();
        for (let i = 0; i < 5; i++) {
          g.fillStyle = ['#1f6f78', '#2a8794', '#1f6f78', '#195e6e', '#124452'][
            i
          ];
          g.fillRect(0, 150 + i * 22, w, 22);
        }
        T('THE BILGE RATS', 128, 34, 24, '#1b2848', { ff: IMP, wt: 400 });
        T('songs for a slow leak', 128, 240, 13, '#f3efe2', {
          ff: SER,
          wt: 'italic 400',
        });
        age(w, h, q);
      });
    },
    { rough: 0.82 },
  );
  const artOpt = (k) => {
    const q = REG[k];
    return {
      uvMul: [q[2] / AW, q[3] / AH],
      uvOff: [q[0] / AW, 1 - (q[1] + q[3]) / AH],
    };
  };
  const art = (bt, k, g, m4) => bt.geo(ART, g, m4, artOpt(k));
  const regUV = (g, k, fn) => {
    const q = REG[k],
      p = g.attributes.position,
      uv = g.attributes.uv,
      cl = (v) => Math.max(0.02, Math.min(0.98, v));
    for (let i = 0; i < p.count; i++) {
      const st = fn(p.getX(i), p.getY(i), p.getZ(i));
      uv.setXY(
        i,
        (q[0] + cl(st[0]) * q[2]) / AW,
        1 - (q[1] + (1 - cl(st[1])) * q[3]) / AH,
      );
    }
    return g;
  };
  const sheetG = (w, h, curl = 0.012, seed = 1) => {
    const g = new THREE.PlaneGeometry(w, h, 6, 8),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / (w / 2),
        y = p.getY(i) / (h / 2);
      p.setZ(
        i,
        0.002 +
          curl *
            Math.pow(Math.abs(x * y), 2.4) *
            (0.3 + 1.4 * kit.hash(Math.sign(x), Math.sign(y), seed)) +
          0.003 * vn(x * 2 + seed, y * 2),
      );
    }
    g.computeVertexNormals();
    return g;
  };
  const WALL = {
    n: [0, 0, 1, 0],
    s: [0, 0, -1, PI],
    w: [1, 0, 0, PI / 2],
    e: [-1, 0, 0, -PI / 2],
  }; // wall -> inward normal and ry
  const wallM = (wall, a, y, off = 0) => {
    const q = WALL[wall];
    return wall === 'n'
      ? M(a, y, Z0 + off, 0, q[3], 0)
      : wall === 's'
        ? M(a, y, Z1 - off, 0, q[3], 0)
        : wall === 'w'
          ? M(X0 + off, y, a, 0, q[3], 0)
          : M(X1 - off, y, a, 0, q[3], 0);
  };
  const poster = (k, wall, a, y, w, h, tilt = 0, seed = 1) => {
    const m4 = mm(wallM(wall, a, y, 0.001), M(0, 0, 0, 0, 0, tilt));
    art(I, k, sheetG(w, h, 0.014, seed), m4);
    for (const [sx, sy] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ])
      if (kit.hash(sx, sy, seed) > 0.2)
        I.box(
          PAPER,
          0.045,
          0.018,
          0.0015,
          mm(
            m4,
            M(
              sx * (w / 2 - 0.012),
              sy * (h / 2 - 0.006),
              0.004,
              0,
              0,
              sx * sy * 0.7,
            ),
          ),
          { color: V(0xd9d2b8) },
        );
  };
  const framed = (k, wall, a, y, w, h, c, tilt = 0) => {
    const m4 = mm(wallM(wall, a, y, 0), M(0, 0, 0, 0, 0, tilt)),
      fw = 0.022;
    I.box(PAPER, w + fw, h + fw, 0.008, mm(m4, M(0, 0, 0.004)), {
      color: 0xe8e4d8,
    });
    art(I, k, new THREE.PlaneGeometry(w, h), mm(m4, M(0, 0, 0.0095)));
    for (const s of [-1, 1]) {
      I.box(
        WD,
        w + fw * 2,
        fw,
        0.02,
        mm(m4, M(0, s * (h / 2 + fw / 2), 0.01)),
        {
          color: V(c),
          bevel: 0.004,
          rand: r,
        },
      );
      I.box(WD, fw, h, 0.02, mm(m4, M(s * (w / 2 + fw / 2), 0, 0.01)), {
        color: V(c),
        bevel: 0.004,
        grain: 1,
        rand: r,
      });
    }
  };

  // ---------- wall art ----------
  poster('band', 'n', 4.22, F + 1.72, 0.46, 0.61, -0.015, 3);
  framed('boat', 'n', 4.86, F + 1.6, 0.32, 0.24, 0x4a3a2a, 0.02);
  poster('surf', 'n', 5.78, F + 1.62, 0.5, 0.664, 0.02, 5);
  framed('keys', 'e', 0.92, F + 1.66, 0.42, 0.558, 0x2a2622, -0.012);
  poster('cal', 'w', 1.46, F + 1.62, 0.28, 0.42, 0.01, 7);
  {
    const m4 = wallM('e', 3.62, F + 1.86, 0.002);
    art(I, 'flag', sheetG(0.6, 0.3, 0.02, 9), m4);
    for (const s of [-1, 1])
      I.box(STL, 0.012, 0.012, 0.006, mm(m4, M(s * 0.285, 0.135, 0.006)), {
        color: 0x8a8a86,
      });
  }
  // corkboard over the desk
  {
    const m4 = wallM('w', 2.44, F + 1.52, 0),
      w = 0.9,
      h = 0.6;
    I.box(PAPER, w, h, 0.012, mm(m4, M(0, 0, 0.006)), { color: 0x8a6a40 });
    art(I, 'cork', new THREE.PlaneGeometry(w, h), mm(m4, M(0, 0, 0.0125)));
    for (const s of [-1, 1]) {
      I.box(
        WD,
        w + 0.05,
        0.026,
        0.022,
        mm(m4, M(0, s * (h / 2 + 0.012), 0.011)),
        {
          color: V(0x8a6f4c),
          rand: r,
          bevel: 0.004,
        },
      );
      I.box(WD, 0.026, h, 0.022, mm(m4, M(s * (w / 2 + 0.012), 0, 0.011)), {
        color: V(0x8a6f4c),
        rand: r,
        bevel: 0.004,
        grain: 1,
      });
    }
  }

  // batten over the joint where the kitchen partition meets the porch wall
  bx(
    I,
    IP,
    0.008,
    P.ceilH - 0.02,
    0.2,
    X0 + 0.002,
    F + P.ceilH / 2,
    2.725,
    V(P.colors.trim, 0.02),
    { wear: 0.06, grain: 1 },
  );

  // ---------- rug ----------
  {
    const cs = [
      0xb5523a, 0xe6dcc0, 0x2f6f78, 0xe6dcc0, 0xc79a3c, 0x2f6f78, 0xe6dcc0,
      0xb5523a, 0x3a4a5a, 0xe6dcc0, 0xb5523a,
    ];
    cs.forEach((c, i) =>
      I.box(
        RUG,
        0.148,
        0.009,
        1.05,
        mm(M(3.5, F + 0.0045, 2.0, 0, 0.06, 0), M(-0.74 + i * 0.148, 0, 0)),
        {
          color: V(kit.mul(c, 0.8), 0.07),
          bevel: 0.003,
          grain: 2,
          rand: r,
          skip: 'ny',
        },
      ),
    );
    for (let i = 0; i < 30; i++)
      for (const s of [-1, 1])
        I.box(
          COT,
          0.004,
          0.003,
          0.05,
          mm(
            M(3.5, F + 0.003, 2.0, 0, 0.06, 0),
            M(-0.8 + i * 0.055, 0, s * 0.55, 0, (r() - 0.5) * 0.7, 0),
          ),
          { color: 0xd8d0b8 },
        );
  }

  // ---------- bed ----------
  const BX0 = 4.36,
    BX1 = 6.385,
    BZ0 = 1.54,
    BZ1 = 3.06,
    BZC = 2.3,
    MT = F + 0.66,
    BEDC = 0x6e4f36;
  for (const [x, z] of [
    [BX0 + 0.04, BZ0 + 0.035],
    [BX0 + 0.04, BZ1 - 0.035],
    [6.412, BZ0 + 0.035],
    [6.412, BZ1 - 0.035],
  ])
    bx(
      I,
      WD,
      0.07,
      x > 6 ? 1.04 : 0.36,
      0.07,
      x,
      F + (x > 6 ? 0.52 : 0.18),
      z,
      V(BEDC),
      {
        grain: 1,
        bevel: 0.01,
      },
    );
  for (const z of [BZ0 + 0.014, BZ1 - 0.014])
    bx(I, WD, 2.0, 0.15, 0.026, 5.39, F + 0.27, z, V(BEDC), { bevel: 0.006 });
  bx(I, WD, 0.026, 0.15, 1.46, BX0 + 0.016, F + 0.27, BZC, V(BEDC), {
    bevel: 0.006,
  });
  bx(I, WD, 0.045, 0.09, 1.45, 6.412, F + 0.99, BZC, V(BEDC), { bevel: 0.012 });
  bx(I, WD, 0.03, 0.07, 1.45, 6.412, F + 0.6, BZC, V(BEDC), { bevel: 0.006 });
  for (let i = 0; i < 9; i++)
    bx(
      I,
      WD,
      0.018,
      0.33,
      0.085,
      6.415,
      F + 0.79,
      BZ0 + 0.14 + i * 0.1525,
      V(BEDC, 0.09),
      {
        grain: 1,
        bevel: 0.005,
      },
    );
  rbox(I, COT, 2.0, 0.17, 1.5, 0.03, M(5.385, F + 0.355, BZC), V(0xb9b3a2)); // box spring
  rbox(I, COT, 2.02, 0.22, 1.52, 0.06, M(5.375, F + 0.55, BZC), 0xd6d8d2, {
    nb: 3,
    ni: 2,
  }); // mattress
  for (let i = 0; i < 4; i++)
    bx(
      I,
      COT,
      1.96,
      0.004,
      0.012,
      5.375,
      F + 0.5 + i * 0.03,
      BZ0 - 0.001,
      0x9aa3ab,
      { bevel: 0 },
    ); // ticking stripes on the mattress edge
  // fitted sheet with wrinkles radiating from where he slept
  surf(
    I,
    COT,
    54,
    40,
    (u, v) => {
      const x = BX0 + 0.03 + u * 1.97,
        z = BZ0 + 0.03 + v * 1.46,
        e = Math.min(u, 1 - u, v, 1 - v),
        k = sm(0, 0.06, e),
        d = Math.hypot(x - 5.5, (z - 1.95) * 1.2);
      const w =
        ridge(vn(x * 5 + 2, z * 9)) * 0.011 +
        ridge(vn(d * 9, Math.atan2(z - 1.95, x - 5.5) * 3.2)) *
          0.012 *
          sm(0.9, 0.1, d) +
        vn(x * 17, z * 15) * 0.004;
      return [x, MT - 0.02 * (1 - k) + 0.003 + w * k, z, x, z];
    },
    0xcfd9dc,
  );
  // pillows
  const pillow = (m4, c, seed, dent = 0.3) =>
    add(
      I,
      COT,
      blobG(
        (d) => {
          const dx = d[1],
            dy = d[0],
            dz = -d[2],
            sg = Math.sign,
            x = sg(dx) * Math.pow(Math.abs(dx), 0.55) * 0.34,
            z = sg(dz) * Math.pow(Math.abs(dz), 0.55) * 0.235;
          let y = sg(dy) * Math.pow(Math.abs(dy), 0.72) * 0.085;
          if (dy > 0)
            y -=
              dent *
              0.085 *
              Math.exp(-((x - 0.03) * (x - 0.03) + z * z) / 0.022) *
              dy;
          else y *= 0.5;
          y +=
            (vn(x * 13 + seed, z * 13) - 0.5) * 0.016 * Math.abs(dy) +
            ridge(vn(x * 6 + seed, z * 22)) * 0.006 * Math.abs(dy);
          return [
            x * (1 + 0.05 * Math.abs(dz)),
            y,
            z * (1 + 0.06 * Math.abs(dx)),
          ];
        },
        30,
        20,
      ),
      m4,
      c,
      0.7,
      0.5,
    );
  pillow(M(6.1, MT + 0.05, 1.9, 0, PI / 2 + 0.08, 0), 0xdfe3e0, 1, 0.75);
  pillow(M(6.13, MT + 0.085, 2.68, 0, PI / 2 - 0.22, 0.28), 0xb9c9cf, 2, 0.35);
  // comforter: thrown back toward the foot and the south side, hanging to the floor on the south side
  {
    const top = MT + 0.014,
      Wc = 2.15,
      rc = 0.07,
      eS = BZ1 - 0.012,
      eN = BZ0 + 0.012,
      eF = BX0 + 0.012,
      hp = rc * 1.5708;
    const drape = (d) =>
      d <= 0
        ? [d, 0]
        : d < hp
          ? [rc * Math.sin(d / rc), -rc * (1 - Math.cos(d / rc))]
          : [rc + (d - hp) * 0.12, -rc - (d - hp)];
    surf(
      I,
      COMF,
      76,
      64,
      (t, s) => {
        const zN = 1.42 + 0.55 * sm(0.25, 1, t) + 0.05 * Math.sin(t * 9),
          z0 = zN + s * Wc,
          xT = 5.28 + 0.52 * s + 0.07 * Math.sin(s * 8) - 0.25 * sm(0.75, 1, s),
          x0 =
            eF -
            0.4 +
            (Math.min(t, 0.95) / 0.95) * (xT - (eF - 0.4)) -
            Math.max(0, t - 0.95) * 2.4;
        const roll =
            Math.exp(-Math.pow((t - 0.93) / 0.045, 2)) *
            0.12 *
            (t > 0.95 ? 0.35 : 1),
          f =
            0.075 * ridge(vn(x0 * 2.3 + 3, z0 * 3.4)) +
            0.04 * ridge(vn(x0 * 5.1, z0 * 6.3 + 7)) +
            0.02 * vn(x0 * 9, z0 * 10) +
            0.05 *
              Math.exp(-Math.pow((x0 - 4.95 - 0.45 * (z0 - 2.3)) / 0.09, 2)) +
            0.035 *
              Math.exp(-Math.pow((z0 - 2.75 + 0.3 * (x0 - 5)) / 0.07, 2)) +
            roll;
        const dS = z0 - eS,
          dN = eN - z0,
          dF = eF - x0;
        let x = x0,
          z = z0,
          drop = 0;
        if (dS > 0) {
          const q = drape(dS);
          z = eS + q[0];
          drop = Math.min(drop, q[1]);
        }
        if (dN > 0) {
          const q = drape(dN);
          z = eN - q[0];
          drop = Math.min(drop, q[1]);
        }
        if (dF > 0) {
          const q = drape(dF);
          x = eF - q[0];
          drop = Math.min(drop, q[1]);
        }
        const hang = Math.min(1, -drop / 0.16),
          pl =
            Math.sin(
              (dS > 0 || dN > 0 ? x0 : z0) * 16 + vn(x0 * 3, z0 * 3) * 6,
            ) *
            0.03 *
            hang;
        let y = top + 0.014 + f * (1 - hang) + drop;
        if (dS > 0) z += pl + 0.02 * hang;
        if (dN > 0) z -= pl + 0.02 * hang;
        if (dF > 0) x -= pl + 0.02 * hang;
        const fl = F + 0.02 + 0.03 * ridge(vn(x0 * 8, z0 * 8));
        if (y < fl) {
          const ex = fl - y;
          y = fl + 0.012 * Math.sin(ex * 34);
          if (dS > 0) z += ex * 0.8;
          if (dF > 0) x -= ex * 0.8;
        }
        const band = Math.max(
            sm(0.13, 0.05, Math.abs(((z0 * 2.2) % 1) - 0.5)),
            0.7 * sm(0.13, 0.05, Math.abs(((x0 * 2.2) % 1) - 0.5)),
          ),
          dirt = 0.86 + 0.2 * vn(x0 * 2, z0 * 2);
        return [
          x,
          y,
          z,
          x0,
          z0,
          (0.13 + 0.5 * band) * dirt,
          (0.3 + 0.36 * band) * dirt,
          (0.36 + 0.27 * band) * dirt,
        ];
      },
      0xffffff,
      true,
    );
  }
  col.box(5.405, F + 0.36, BZC, 2.09, 0.72, 1.52, { tag: 'furniture' });
  col.box(6.415, F + 0.55, BZC, 0.07, 1.1, 1.5, { tag: 'furniture' });
  // under and around the bed: storage bin, sneakers, flip-flops
  rbox(I, PL, 0.6, 0.16, 0.4, 0.02, M(5.0, F + 0.085, 1.82), 0x3c5d74);
  bx(I, PL, 0.62, 0.02, 0.42, 5.0, F + 0.175, 1.82, 0x2e4a5e, { bevel: 0.006 });
  const shoe = (bt, x, z, ry, c, sole = 0xe8e4d8) => {
    const m4 = M(x, F, z, 0, ry, 0);
    bt.geo(RUB, rboxG(0.1, 0.03, 0.29, 0.014), mm(m4, M(0, 0.015, 0)), {
      color: kit.rgb(sole),
    });
    add(
      bt,
      COT,
      blobG(
        (d) => [
          d[0] * 0.048 * (1 - 0.15 * d[2]),
          Math.max(-0.2, d[1]) * 0.055 * (1 + 0.5 * Math.max(0, -d[2])) + 0.015,
          d[2] * 0.14,
        ],
        10,
        7,
      ),
      mm(m4, M(0, 0.04, 0)),
      c,
      0.3,
      0.2,
    );
  };
  shoe(I, 4.7, 1.36, 0.5, 0x8f8b80);
  shoe(I, 4.86, 1.3, 0.2, 0x8f8b80);
  for (const [x, z, ry] of [
    [5.35, 1.3, 1.9],
    [5.48, 1.18, 1.5],
  ]) {
    I.geo(RUB, rboxG(0.1, 0.016, 0.26, 0.008), M(x, F + 0.008, z, 0, ry, 0), {
      color: kit.rgb(0x1f6f78),
    });
    I.tube(
      RUB,
      [
        [-0.035, 0.014, -0.02],
        [0, 0.042, -0.07],
        [0.035, 0.014, -0.02],
      ],
      0.004,
      { color: 0x202428, m4: M(x, F, z, 0, ry, 0) },
    );
  }

  // ---------- nightstand, lamp, alarm clock, charger ----------
  const NX = 6.18,
    NZ = 1.21,
    NH = 0.58,
    NC = 0x7b5a3c;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      bx(
        I,
        WD,
        0.04,
        NH - 0.02,
        0.04,
        NX + sx * 0.2,
        F + (NH - 0.02) / 2,
        NZ + sz * 0.21,
        V(NC),
        {
          grain: 1,
          bevel: 0.006,
        },
      );
  bx(I, WD, 0.48, 0.024, 0.5, NX, F + NH - 0.012, NZ, V(NC), { bevel: 0.006 });
  bx(I, WD, 0.42, 0.016, 0.44, NX, F + 0.16, NZ, V(NC));
  for (const sz of [-1, 1])
    bx(I, WD, 0.4, 0.16, 0.016, NX, F + NH - 0.105, NZ + sz * 0.222, V(NC));
  bx(I, WD, 0.016, 0.16, 0.42, NX + 0.214, F + NH - 0.105, NZ, V(NC));
  bx(I, WD, 0.018, 0.14, 0.4, NX - 0.222, F + NH - 0.105, NZ, V(NC, 0.1), {
    bevel: 0.005,
  });
  cy(I, STL, 0.013, 0.016, 0.018, NX - 0.238, F + NH - 0.105, NZ, 0x9a8f78, {
    rz: PI / 2,
    seg: 10,
  });
  for (let i = 0; i < 5; i++)
    bx(
      I,
      PAPER,
      0.2 + r() * 0.04,
      0.008 + r() * 0.008,
      0.27,
      NX - 0.02 + r() * 0.03,
      F + 0.175 + i * 0.014,
      NZ + (r() - 0.5) * 0.05,
      V([0.5 + r() * 0.3, 0.45 + r() * 0.3, 0.4 + r() * 0.3], 0.1),
      { ry: (r() - 0.5) * 0.3, bevel: 0.002 },
    ); // magazines on the shelf
  const NT = F + NH;
  lathe(
    I,
    CER,
    [
      [0.0, 0],
      [0.075, 0],
      [0.08, 0.012],
      [0.05, 0.03],
      [0.062, 0.09],
      [0.07, 0.15],
      [0.045, 0.21],
      [0.02, 0.235],
      [0.014, 0.27],
    ],
    M(6.28, NT, 1.06),
    0x2f7f86,
    18,
  );
  cy(I, STL, 0.006, 0.006, 0.13, 6.28, NT + 0.33, 1.06, 0xb0a070, { seg: 6 });
  cy(I, PLG, 0.022, 0.022, 0.05, 6.28, NT + 0.3, 1.06, 0xe8e2d0, { seg: 8 });
  add(
    I,
    SHADE,
    new THREE.CylinderGeometry(0.1, 0.15, 0.2, 24, 1, true),
    M(6.28, NT + 0.37, 1.06, 0.03, 0, 0.05),
    0xffffff,
    0.8,
    0.2,
  );
  const lampL = ctx.addLight({
    id: 'bedroom_lamp',
    pos: [6.24, NT + 0.36, 1.08],
    color: 0xffb46a,
    intensity: 7,
    range: 5,
    on: false,
  });
  // alarm clock (game time on a red LED display)
  const CK = M(6.07, NT + 0.03, 1.36, 0, -0.62, 0);
  rbox(I, PL, 0.12, 0.06, 0.065, 0.012, CK, 0x1a1a1c);
  I.box(PL, 0.05, 0.008, 0.02, mm(CK, M(0, 0.032, 0)), {
    color: 0x38383c,
    bevel: 0.002,
  });
  const clockTex = kit.canvasTex(
    128,
    48,
    (g) => {
      g.fillStyle = '#120404';
      g.fillRect(0, 0, 128, 48);
    },
    { repeat: false },
  );
  const drawClock = (h) => {
    const g = clockTex.image.getContext('2d'),
      hh = Math.floor(h) % 24,
      mi = Math.floor((h - Math.floor(h)) * 60),
      h12 = hh % 12 || 12;
    g.fillStyle = '#120404';
    g.fillRect(0, 0, 128, 48);
    g.font = '700 40px Courier New, Menlo, monospace';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.shadowColor = '#ff2a1a';
    g.shadowBlur = 6;
    g.fillStyle = '#ff4a30';
    g.fillText(`${h12}:${String(mi).padStart(2, '0')}`, 116, 26);
    g.shadowBlur = 0;
    if (hh >= 12) {
      g.beginPath();
      g.arc(8, 10, 3, 0, 6.3);
      g.fill();
    }
    clockTex.needsUpdate = true;
  };
  {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.094, 0.036),
      new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false }),
    );
    m.name = 'bed_clock';
    m.applyMatrix4(mm(CK, M(0, 0.002, 0.0332)));
    ctx.groups.dyn.add(m);
    let last = -1;
    ctx.updaters.push((dt, env) => {
      const t = env?.timeOfDay ?? ctx.time ?? 12,
        k = Math.floor(t * 60);
      if (k !== last) {
        last = k;
        drawClock(t);
      }
    });
  }
  // glass of water, phone on its charger, coins, paperback
  cy(I, PLG, 0.032, 0.027, 0.11, 6.02, NT + 0.055, 1.12, 0xbfd6dc, { seg: 14 });
  rbox(
    I,
    PLG,
    0.072,
    0.009,
    0.148,
    0.004,
    M(6.1, NT + 0.0045, 1.2, 0, 0.5, 0),
    0x16181c,
  );
  bx(I, PAPER, 0.11, 0.022, 0.175, 6.3, NT + 0.011, 1.32, 0xa8442f, {
    ry: -0.2,
    bevel: 0.002,
  });
  bx(I, PAPER, 0.104, 0.018, 0.17, 6.3, NT + 0.012, 1.321, 0xe9e2cc, {
    ry: -0.2,
    bevel: 0,
  });
  for (let i = 0; i < 6; i++)
    cy(
      I,
      STL,
      0.011,
      0.011,
      0.002,
      5.99 + r() * 0.07,
      NT + 0.001 + (i % 2) * 0.002,
      1.27 + r() * 0.06,
      i % 3 ? 0xb9b4a6 : 0xb08a4a,
      { seg: 10 },
    );
  bx(I, PLG, 0.07, 0.115, 0.006, X1 - 0.003, F + 0.36, 0.84, 0xe6e1d2, {
    ry: PI / 2,
  });
  bx(I, PLG, 0.03, 0.03, 0.04, X1 - 0.022, F + 0.375, 0.84, 0xf1eee6, {
    ry: PI / 2,
    bevel: 0.006,
  });
  I.tube(
    PL,
    [
      [X1 - 0.04, F + 0.375, 0.84],
      [X1 - 0.09, F + 0.2, 0.88],
      [X1 - 0.07, F + 0.02, 0.95],
      [X1 - 0.05, F + 0.3, 0.98],
      [6.36, NT + 0.02, 1.0],
      [6.24, NT + 0.006, 1.16],
      [6.13, NT + 0.006, 1.26],
    ],
    0.0022,
    { color: 0xeeeae0, seg: 5 },
  );
  col.box(6.2, F + 0.3, NZ, 0.5, 0.6, 0.5, { tag: 'furniture' });

  // ---------- dresser (six working drawers) ----------
  const DX0 = 3.85,
    DW = 1.2,
    DZ = 0.06,
    DD = 0.48,
    DH = 0.86,
    DC = 0x8a6844,
    DXC = DX0 + DW / 2,
    DZC = DZ + DD / 2;
  for (const s of [-1, 1])
    bx(
      I,
      WD,
      0.02,
      DH - 0.03,
      DD,
      DXC + s * (DW / 2 - 0.01),
      F + (DH - 0.03) / 2,
      DZC,
      V(DC),
      {
        grain: 1,
      },
    );
  bx(
    I,
    WD,
    DW + 0.03,
    0.026,
    DD + 0.025,
    DXC,
    F + DH - 0.013,
    DZC + 0.006,
    V(DC),
    {
      bevel: 0.007,
    },
  );
  bx(
    I,
    WD,
    DW - 0.04,
    DH - 0.1,
    0.008,
    DXC,
    F + 0.07 + (DH - 0.1) / 2,
    DZ + 0.006,
    V(kit.mul(DC, 0.7)),
  );
  bx(I, WD, DW - 0.04, 0.018, DD - 0.02, DXC, F + 0.081, DZC, V(DC));
  bx(
    I,
    WD,
    DW - 0.06,
    0.07,
    0.018,
    DXC,
    F + 0.035,
    DZ + DD - 0.05,
    V(kit.mul(DC, 0.8)),
  );
  bx(
    I,
    WD,
    0.02,
    DH - 0.12,
    DD - 0.012,
    DXC,
    F + 0.09 + (DH - 0.12) / 2,
    DZC,
    V(DC),
    { grain: 1 },
  );
  const rowH = 0.2467,
    rowY = (k) => 0.09 + rowH * (2 - k + 0.5),
    colX = [DX0 + 0.305, DX0 + 0.895];
  for (const k of [1, 2])
    bx(
      I,
      WD,
      DW - 0.04,
      0.012,
      DD - 0.012,
      DXC,
      F + 0.09 + rowH * k,
      DZC,
      V(DC),
    );
  const drawers = [];
  for (let c = 0; c < 2; c++)
    for (let k = 0; k < 3; k++) {
      const g = new THREE.Group();
      g.name = `bed_drawer_${c}${k}`;
      g.position.set(colX[c], F + rowY(k), DZ + DD);
      const bt = kit.batch(g.name),
        dc = V(DC, 0.08),
        ic = V(0xb9a585);
      bx(bt, WD, 0.562, 0.236, 0.02, 0, 0, -0.008, dc, { bevel: 0.006 });
      for (const s of [-1, 1]) {
        bx(bt, WD, 0.011, 0.17, 0.4, s * 0.264, -0.02, -0.218, ic);
        cy(bt, WD, 0.017, 0.013, 0.024, s * 0.15, 0, 0.013, kit.mul(dc, 0.55), {
          rx: PI / 2,
          seg: 10,
        });
      }
      bx(bt, WD, 0.53, 0.007, 0.4, 0, -0.1, -0.218, ic);
      bx(bt, WD, 0.53, 0.17, 0.011, 0, -0.02, -0.414, ic);
      const fy = -0.096,
        id = c * 3 + k,
        mat4 = (x, y, z, rx = 0, ry = 0, rz = 0) => M(x, fy + y, z, rx, ry, rz);
      if (id === 0) {
        for (let i = 0; i < 11; i++)
          add(
            bt,
            PAPER,
            blobG((d) => [d[0] * 0.045, d[1] * 0.036, d[2] * 0.06], 8, 6),
            mat4(
              -0.19 + (i % 4) * 0.095 + r() * 0.02,
              0.036 + (i > 7 ? 0.05 : 0),
              -0.09 - Math.floor(i / 4) * 0.115 - r() * 0.02,
              0,
              r() * 3,
              0,
            ),
            V(
              [
                [0.8, 0.8, 0.76],
                [0.12, 0.13, 0.15],
                [0.45, 0.47, 0.5],
                [0.6, 0.2, 0.15],
              ][i % 4],
              0.1,
            ),
            0.2,
            0.2,
          );
        rbox(
          bt,
          PAPER,
          0.16,
          0.05,
          0.13,
          0.015,
          mat4(0.16, 0.03, -0.33),
          0x2f6f8f,
        );
        rbox(
          bt,
          PAPER,
          0.16,
          0.04,
          0.13,
          0.015,
          mat4(0.16, 0.075, -0.33, 0, 0.1, 0),
          0x8a8f96,
        );
        add(
          bt,
          PAPER,
          surfG(4, 10, (u, v) => {
            const d = v * 0.19 - 0.06,
              w = (u - 0.5) * 0.07;
            return [
              -0.13 + w,
              d < 0 ? 0.118 : 0.118 - (d > 0.02 ? d - 0.02 : 0) * 0.98,
              d < 0 ? d : Math.min(d, 0.02) + 0.004 + 0.004 * Math.sin(u * 9),
            ];
          }),
          null,
          0xdad6c8,
          1,
          1,
        );
      } // a sock hanging out of the top drawer
      if (id === 3) {
        rbox(
          bt,
          PAPER,
          0.235,
          0.012,
          0.115,
          0.004,
          mat4(-0.1, 0.012, -0.12, 0, 0.18, 0),
          0xc9a968,
        );
        for (let i = 0; i < 4; i++)
          bx(
            bt,
            PAPER,
            0.15,
            0.002,
            0.064,
            -0.05 + i * 0.012,
            fy + 0.02 + i * 0.002,
            -0.13 - i * 0.006,
            V(0x6f9a6a, 0.08),
            { ry: 0.18 + i * 0.07, bevel: 0 },
          );
        bx(bt, PAPER, 0.1, 0.05, 0.1, 0.15, fy + 0.026, -0.12, 0x1c1c22, {
          bevel: 0.006,
        });
        bx(bt, PAPER, 0.1, 0.012, 0.1, 0.15, fy + 0.1, -0.175, 0x1c1c22, {
          rx: -1.2,
          bevel: 0.004,
        });
        bx(bt, PAPER, 0.086, 0.01, 0.086, 0.15, fy + 0.05, -0.12, 0xd8d2c0, {
          bevel: 0.004,
        });
        add(
          bt,
          PAPER,
          new THREE.TorusGeometry(0.024, 0.006, 6, 14),
          mat4(0.15, 0.062, -0.12, PI / 2),
          0x30343a,
          0.15,
          0.04,
        );
        cy(bt, PAPER, 0.019, 0.019, 0.008, 0.15, fy + 0.066, -0.12, 0xe9e6da, {
          seg: 12,
        });
        for (let i = 0; i < 9; i++)
          cy(
            bt,
            PAPER,
            0.011,
            0.011,
            0.0022,
            -0.2 + r() * 0.12,
            fy + 0.002 + (i % 3) * 0.002,
            -0.3 - r() * 0.08,
            i % 3 ? 0xa8a59a : 0xa07a3a,
            { seg: 8 },
          );
        rbox(
          bt,
          PAPER,
          0.09,
          0.012,
          0.022,
          0.005,
          mat4(0.02, 0.008, -0.3, 0, 0.6, 0),
          0x7a2e2a,
        );
        bx(bt, PAPER, 0.13, 0.03, 0.05, 0.14, fy + 0.016, -0.32, 0x22262c, {
          ry: -0.3,
          bevel: 0.01,
        });
        for (let i = 0; i < 3; i++)
          bx(
            bt,
            PAPER,
            0.085,
            0.001,
            0.054,
            -0.06 + i * 0.05,
            fy + 0.002 + i * 0.001,
            -0.37,
            V(0xe8e2d0),
            { ry: r() * 2, bevel: 0 },
          );
      }
      if (id === 1)
        for (let s = 0; s < 2; s++)
          for (let i = 0; i < 4; i++)
            rbox(
              bt,
              PAPER,
              0.22,
              0.034,
              0.3,
              0.014,
              mat4(
                -0.125 + s * 0.25 + (r() - 0.5) * 0.015,
                0.018 + i * 0.035,
                -0.21 + (r() - 0.5) * 0.02,
                0,
                (r() - 0.5) * 0.08,
                0,
              ),
              V(
                [
                  [0.82, 0.8, 0.74],
                  [0.16, 0.2, 0.28],
                  [0.55, 0.6, 0.6],
                  [0.7, 0.35, 0.2],
                  [0.2, 0.42, 0.44],
                  [0.86, 0.78, 0.5],
                  [0.3, 0.3, 0.32],
                  [0.62, 0.2, 0.2],
                ][s * 4 + i],
                0.06,
              ),
            );
      if (id === 4) {
        const cs = [0xd9583a, 0x1f6f78, 0xe0b33a, 0x2c3c5c, 0x6f9a6a];
        cs.forEach((cc, i) =>
          rbox(
            bt,
            PAPER,
            0.2,
            0.03,
            0.24,
            0.012,
            mat4(
              -0.13 + (i % 2) * 0.24,
              0.016 + Math.floor(i / 2) * 0.031,
              -0.17 - (i % 2) * 0.02,
              0,
              (r() - 0.5) * 0.14,
              0,
            ),
            V(cc, 0.06),
          ),
        );
        add(
          bt,
          PAPER,
          new THREE.TorusGeometry(0.05, 0.012, 6, 16),
          mat4(0.1, 0.014, -0.35, PI / 2),
          0x3a2a1e,
          0.3,
          0.07,
        );
        cy(bt, PAPER, 0.02, 0.02, 0.006, 0.15, fy + 0.02, -0.35, 0xa8a59a, {
          seg: 8,
        });
      }
      if (id === 2) {
        for (let i = 0; i < 3; i++)
          rbox(
            bt,
            PAPER,
            0.26,
            0.045,
            0.32,
            0.018,
            mat4(-0.12, 0.024 + i * 0.046, -0.2, 0, (r() - 0.5) * 0.06, 0),
            V([0x2e4468, 0x3a5278, 0x1f2c44][i], 0.06),
          );
        rbox(
          bt,
          PAPER,
          0.22,
          0.09,
          0.3,
          0.035,
          mat4(0.14, 0.046, -0.2, 0, 0.05, 0),
          0x55595e,
        );
      }
      if (id === 5) {
        bt.tube(
          PAPER,
          Array.from({ length: 22 }, (_, i) => [
            -0.14 + Math.cos(i * 0.9) * (0.05 + i * 0.001),
            fy + 0.008 + i * 0.0012,
            -0.13 + Math.sin(i * 0.9) * (0.05 + i * 0.001),
          ]),
          0.0035,
          { color: 0x1c1c1e, seg: 5 },
        );
        cy(bt, PAPER, 0.018, 0.022, 0.15, 0.06, fy + 0.022, -0.1, 0xc9a23a, {
          rz: PI / 2,
          ry: 0.3,
          seg: 10,
        });
        rbox(
          bt,
          PAPER,
          0.07,
          0.014,
          0.13,
          0.006,
          mat4(0.18, 0.008, -0.14, 0, -0.4, 0),
          0x2a2d33,
        );
        for (let i = 0; i < 4; i++)
          cy(
            bt,
            PAPER,
            0.007,
            0.007,
            0.05,
            -0.02 + i * 0.018,
            fy + 0.008,
            -0.27 - r() * 0.02,
            i % 2 ? 0xc9a23a : 0x30343a,
            { rx: PI / 2, ry: r(), seg: 6 },
          );
        bx(bt, PAPER, 0.24, 0.012, 0.3, 0.1, fy + 0.008, -0.27, 0xc9a968, {
          ry: 0.08,
          bevel: 0.002,
        });
        bx(bt, PAPER, 0.15, 0.016, 0.21, 0.12, fy + 0.023, -0.27, 0x1f4a6a, {
          ry: -0.2,
          bevel: 0.003,
        });
        rbox(
          bt,
          PAPER,
          0.05,
          0.03,
          0.05,
          0.008,
          mat4(-0.19, 0.016, -0.3),
          0xe8e4d8,
        );
      }
      bt.build(g);
      ctx.groups.dyn.add(g);
      drawers.push({
        g,
        c,
        k,
        a: 0,
        rest: id === 0 ? 0.05 : id === 4 ? 0.015 : 0,
        z0: DZ + DD,
      });
    }
  for (const d of drawers) d.g.position.z = d.z0 + d.rest;
  const colState = [0, 0],
    rowName = ['top', 'middle', 'bottom'];
  for (let c = 0; c < 2; c++)
    ctx.addInteract({
      id: c ? 'dresser_right' : 'dresser_left',
      kind: 'drawer',
      radius: 1.15,
      pos: [colX[c], F + 0.6, DZ + DD + 0.12],
      label: () =>
        colState[c] < 3
          ? `Open ${rowName[colState[c]]} drawer`
          : 'Close drawer',
      use: () => {
        colState[c] = (colState[c] + 1) % 4;
        return colState[c];
      },
    });
  ctx.updaters.push((dt) => {
    for (const d of drawers) {
      const tgt = colState[d.c] === d.k + 1 ? 0.31 : d.rest;
      if (Math.abs(d.a - tgt) < 1e-4 && d.init) continue;
      d.init = true;
      d.a += (tgt - d.a) * Math.min(1, dt * 7);
      if (Math.abs(d.a - tgt) < 0.002) d.a = tgt;
      d.g.position.z = d.z0 + d.a;
    }
  });
  for (const d of drawers) d.a = d.rest;
  col.box(DXC, F + DH / 2, DZC, DW, DH, DD, { tag: 'furniture' });
  // on the dresser: folded tees, ball cap, coin dish, deodorant, cologne, sunglasses, a conch shell, a small radio
  const DT = F + DH;
  for (let i = 0; i < 3; i++)
    rbox(
      I,
      COT,
      0.24,
      0.035,
      0.3,
      0.014,
      M(
        4.02 + (r() - 0.5) * 0.02,
        DT + 0.018 + i * 0.035,
        0.3,
        0,
        0.12 + (r() - 0.5) * 0.1,
        0,
      ),
      V([0xd8d2c4, 0x2c5a6a, 0xb04a3a][i]),
    );
  {
    const m4 = M(4.02, DT + 0.105, 0.3, 0, 0.9, 0);
    add(
      I,
      COT,
      new THREE.SphereGeometry(0.09, 14, 7, 0, 6.2832, 0, PI / 2),
      mm(m4, M(0, 0, 0, 0, 0, 0, 1, 0.8, 1.05)),
      0x1f3a52,
      0.5,
      0.15,
    );
    rbox(
      I,
      COT,
      0.15,
      0.008,
      0.1,
      0.004,
      mm(m4, M(0, 0.006, 0.12, 0.12)),
      0x1f3a52,
    );
  }
  lathe(
    I,
    CER,
    [
      [0, 0],
      [0.05, 0],
      [0.075, 0.022],
      [0.07, 0.026],
      [0.045, 0.008],
      [0, 0.008],
    ],
    M(4.4, DT, 0.36),
    0x5a9aa0,
    16,
  );
  for (let i = 0; i < 7; i++)
    cy(
      I,
      STL,
      0.011,
      0.011,
      0.002,
      4.38 + r() * 0.05,
      DT + 0.01 + i * 0.0015,
      0.34 + r() * 0.05,
      i % 2 ? 0xb9b4a6 : 0xb08a4a,
      { seg: 8, rx: (r() - 0.5) * 0.4 },
    );
  I.tube(
    STL,
    [
      [4.37, DT + 0.014, 0.4],
      [4.33, DT + 0.004, 0.44],
      [4.36, DT + 0.004, 0.47],
      [4.4, DT + 0.004, 0.45],
      [4.37, DT + 0.014, 0.4],
    ],
    0.0018,
    { color: 0xb0aa98, seg: 4 },
  );
  bx(I, STL, 0.05, 0.002, 0.012, 4.33, DT + 0.002, 0.46, 0xb9b09a, {
    ry: 0.8,
    bevel: 0,
  });
  cy(I, PL, 0.027, 0.027, 0.11, 4.62, DT + 0.055, 0.2, 0x2a4f7a, { seg: 12 });
  cy(I, PL, 0.028, 0.028, 0.03, 4.62, DT + 0.125, 0.2, 0xe6e1d2, { seg: 12 });
  rbox(
    I,
    PLG,
    0.05,
    0.085,
    0.028,
    0.008,
    M(4.72, DT + 0.043, 0.18, 0, 0.3, 0),
    0x8a5a2a,
  );
  cy(I, STL, 0.012, 0.012, 0.022, 4.72, DT + 0.096, 0.18, 0xb9b4a6, { seg: 8 });
  for (const s of [-1, 1]) {
    I.geo(
      PLG,
      rboxG(0.052, 0.04, 0.004, 0.002),
      M(
        4.62 + s * 0.031 * Math.cos(0.4),
        DT + 0.022,
        0.42 - s * 0.031 * Math.sin(0.4),
        -0.2,
        0.4,
        0,
      ),
      { color: kit.rgb(0x15171a) },
    );
    I.tube(
      PLG,
      [
        [s * 0.058, 0.03, 0],
        [s * 0.062, 0.028, -0.06],
        [s * 0.058, 0.012, -0.13],
      ],
      0.002,
      { color: 0x15171a, seg: 4, m4: M(4.62, DT, 0.42, 0, 0.4, 0) },
    );
  }
  add(
    I,
    CER,
    blobG(
      (d) => {
        const a = Math.atan2(d[2], d[0]),
          k = 1 + 0.16 * Math.sin(a * 7) * (1 - Math.abs(d[1]));
        return [
          d[0] * 0.065 * k * (1 - 0.5 * Math.max(0, d[1])),
          d[1] * 0.085 + 0.02 * Math.sin(a),
          d[2] * 0.05 * k,
        ];
      },
      20,
      12,
    ),
    M(4.9, DT + 0.05, 0.3, 0, 0.6, 1.3),
    0xe3b5a0,
    0.3,
    0.2,
  );
  rbox(
    I,
    PL,
    0.2,
    0.11,
    0.07,
    0.014,
    M(4.82, DT + 0.056, 0.12, 0, -0.08, 0),
    0x3a3d42,
  );
  cy(I, PL, 0.036, 0.036, 0.006, 4.775, DT + 0.056, 0.157, 0x1a1a1c, {
    rx: PI / 2,
    ry: -0.08,
    seg: 14,
  });
  cy(I, STL, 0.003, 0.002, 0.22, 4.9, DT + 0.2, 0.1, 0xb9b4a6, {
    rz: -0.3,
    seg: 5,
  });
  for (let i = 0; i < 2; i++)
    cy(
      I,
      PLG,
      0.009,
      0.009,
      0.008,
      4.85 + i * 0.03,
      DT + 0.09,
      0.158,
      0xc9c4b4,
      {
        rx: PI / 2,
        seg: 8,
      },
    );

  // ---------- wardrobe (louvered doors, hanging shirts) ----------
  const WZ0 = 3.02,
    WZ1 = 4.22,
    WH = 1.98,
    WZC = 3.62,
    WXC = 2.37,
    WC = 0x86b3ad,
    wp = (w = 0.22) => ({ wear: w + r() * 0.14, bevel: 0.005 });
  for (const z of [WZ0 + 0.011, WZ1 - 0.011])
    bx(
      I,
      IP,
      0.6,
      WH - 0.06,
      0.022,
      WXC,
      F + 0.06 + (WH - 0.06) / 2,
      z,
      V(WC),
      {
        grain: 1,
        ...wp(),
      },
    );
  bx(I, IP, 0.64, 0.03, 1.24, WXC + 0.005, F + WH - 0.015, WZC, V(WC), wp(0.3));
  bx(I, IP, 0.035, 0.055, 1.26, 2.685, F + WH - 0.05, WZC, V(WC), wp(0.3));
  bx(
    I,
    IP,
    0.008,
    WH - 0.1,
    1.17,
    2.07,
    F + 1.0,
    WZC,
    V(kit.mul(WC, 0.8)),
    wp(0.1),
  );
  bx(I, IP, 0.58, 0.02, 1.156, WXC, F + 0.26, WZC, V(WC), wp(0.1));
  bx(I, IP, 0.02, 0.17, 1.156, 2.668, F + 0.166, WZC, V(WC), wp(0.3));
  bx(
    I,
    IP,
    0.56,
    0.06,
    1.2,
    2.36,
    F + 0.03,
    WZC,
    V(kit.mul(WC, 0.85)),
    wp(0.4),
  );
  bx(I, IP, 0.56, 0.018, 1.156, 2.36, F + 1.66, WZC, V(WC), wp(0.1));
  for (const s of [-1, 1])
    cy(I, WD, 0.017, 0.013, 0.024, 2.69, F + 0.166, WZC + s * 0.3, 0x5a4330, {
      rz: -PI / 2,
      seg: 10,
    });
  I.rod(STL, [WXC, F + 1.58, WZ0 + 0.02], [WXC, F + 1.58, WZ1 - 0.02], 0.012, {
    color: 0xa9a59a,
  });
  // hanging clothes
  const garb = [
    ['tropA', 0.74, 0.05],
    [0xe3ded0, 0.76, 0.04],
    ['tropB', 0.72, 0.05],
    ['plaid', 0.78, 0.055],
    [0x38404c, 0.7, 0.11],
    ['tropC', 0.74, 0.05],
    [0xa9483a, 0.66, 0.035],
    [0x3f6f8a, 0.72, 0.04],
    [0xd9b23a, 0.8, 0.08],
    [0xcfd4d2, 0.74, 0.04],
  ];
  garb.forEach(([kd, len, th], i) => {
    const z = WZ0 + 0.1 + i * 0.105 + (r() - 0.5) * 0.02,
      ry = (r() - 0.5) * 0.28,
      yT = F + 1.535,
      dp = 0.44;
    const g = rboxG(dp, len, th, th * 0.45, {
        nb: 2,
        ni: 3,
        def: (q) => {
          const sh =
            Math.pow(Math.abs(q[0]) / (dp / 2), 1.7) *
            0.085 *
            sm(0, len / 2, q[1] + len * 0.15);
          return [
            q[0] * (1 - 0.1 * sm(-len / 2, len / 2, q[1])),
            q[1] - sh,
            q[2] * (1 + 0.5 * sm(len * 0.2, -len / 2, q[1])) +
              0.006 * Math.sin(q[0] * 30 + i) * sm(0, -len / 2, q[1]),
          ];
        },
      }),
      m4 = M(WXC + 0.01, yT - len / 2, z, 0, ry, 0);
    if (typeof kd === 'string')
      I.geo(
        ART,
        regUV(g, kd, (x, y, zz) => [0.5 + x / 0.5 + zz * 1.4, 0.5 + y / 0.82]),
        m4,
        {},
      );
    else add(I, COT, g, m4, V(kd));
    I.tube(
      STL,
      [
        [-0.19, -0.075, 0],
        [0, 0.0, 0],
        [0.19, -0.075, 0],
      ],
      0.0025,
      { color: 0xb9b6ac, seg: 4, m4: M(WXC + 0.01, yT + 0.012, z, 0, ry, 0) },
    );
    add(
      I,
      STL,
      new THREE.TorusGeometry(0.016, 0.0022, 4, 10, PI * 1.4),
      M(WXC + 0.01, yT + 0.03, z, 0, ry, -0.3),
      0xb9b6ac,
      0.1,
      0.02,
    );
  });
  for (let i = 0; i < 3; i++)
    rbox(
      I,
      DEN,
      0.3,
      0.05,
      0.27,
      0.02,
      M(
        WXC - 0.02,
        F + 1.695 + i * 0.05,
        3.25 + (r() - 0.5) * 0.02,
        0,
        (r() - 0.5) * 0.1,
        0,
      ),
      V([0x4a6488, 0x2c3a54, 0x6f87a6][i]),
    );
  add(
    I,
    TER,
    new THREE.CylinderGeometry(0.075, 0.075, 0.34, 14),
    M(WXC, F + 1.745, 3.62, PI / 2, 0, 0),
    0xffffff,
    0.47,
    0.34,
  );
  add(
    I,
    TER,
    new THREE.CylinderGeometry(0.07, 0.07, 0.34, 14),
    M(WXC, F + 1.74, 3.775, PI / 2, 0, 0),
    0xf0d8b0,
    0.44,
    0.34,
  );
  const shoebox = (x, y, z, ry, c) => {
    const m4 = M(x, y, z, 0, ry, 0);
    I.box(PAPER, 0.2, 0.115, 0.33, m4, { color: V(c), bevel: 0.003 });
    I.box(PAPER, 0.208, 0.03, 0.338, mm(m4, M(0, 0.05, 0)), {
      color: V(kit.mul(c, 0.85)),
      bevel: 0.003,
    });
    art(
      I,
      'shoe',
      new THREE.PlaneGeometry(0.16, 0.08),
      mm(m4, M(0.1012, -0.005, 0, 0, PI / 2, 0)),
    );
  };
  shoebox(2.53, F + 0.328, 3.2, 0.04, 0xc9b38a);
  shoebox(2.53, F + 0.445, 3.21, -0.08, 0x3a4a5a);
  shoebox(2.52, F + 0.328, 4.02, -0.05, 0xb5523a);
  shoebox(2.5, F + 1.73, 4.03, 0.1, 0xc9b38a);
  for (const [z, ry] of [
    [3.52, 1.45],
    [3.66, 1.7],
  ]) {
    const m4 = M(2.45, F + 0.27, z, 0, ry, 0);
    I.geo(RUB, rboxG(0.11, 0.03, 0.3, 0.012), mm(m4, M(0, 0.015, 0)), {
      color: kit.rgb(0x2a241c),
    });
    add(
      I,
      COT,
      blobG(
        (d) => [d[0] * 0.052, Math.max(-0.1, d[1]) * 0.06 + 0.01, d[2] * 0.145],
        10,
        7,
      ),
      mm(m4, M(0, 0.05, 0)),
      0x6a4a2c,
      0.3,
      0.2,
    );
    add(
      I,
      COT,
      new THREE.CylinderGeometry(0.05, 0.052, 0.14, 10, 1, true),
      mm(m4, M(0, 0.14, -0.07)),
      0x6a4a2c,
      0.3,
      0.14,
    );
  }
  // doors
  const wdoors = [];
  for (const s of [1, -1]) {
    const g = new THREE.Group();
    g.name = 'wardrobe_door_' + (s > 0 ? 'a' : 'b');
    g.position.set(2.692, F + 0.28, s > 0 ? WZ0 + 0.024 : WZ1 - 0.024);
    const bt = kit.batch(g.name),
      DWd = 0.574,
      Hd = 1.64,
      c = V(WC, 0.03);
    for (const z of [0.0275, DWd - 0.0275])
      bx(bt, IP, 0.022, Hd, 0.055, 0, Hd / 2, s * z, c, {
        grain: 1,
        ...wp(0.28),
      });
    for (const y of [0.0375, 0.82, Hd - 0.0375])
      bx(bt, IP, 0.022, 0.075, DWd - 0.11, 0, y, (s * DWd) / 2, c, {
        grain: 2,
        ...wp(0.28),
      });
    for (const [y0, y1] of [
      [0.085, 0.775],
      [0.865, Hd - 0.085],
    ])
      for (let y = y0 + 0.012; y < y1; y += 0.029)
        bt.box(
          IP,
          0.036,
          0.006,
          DWd - 0.108,
          M(0, y, (s * DWd) / 2, 0, 0, -0.62),
          {
            color: kit.mul(c, 0.94 + r() * 0.08),
            wear: 0.15 + r() * 0.2,
            grain: 2,
            rand: r,
          },
        );
    cy(
      bt,
      IP,
      0.016,
      0.012,
      0.024,
      0.022,
      0.86,
      s * (DWd - 0.03),
      kit.mul(c, 0.5),
      {
        rz: -PI / 2,
        seg: 10,
        wear: 0.5,
      },
    );
    bt.build(g);
    ctx.groups.dyn.add(g);
    wdoors.push({ g, s, max: s > 0 ? 1.58 : 1.42 });
  }
  const ward = { open: false, a: 0 };
  ctx.addInteract({
    id: 'wardrobe',
    kind: 'wardrobe',
    radius: 1.5,
    pos: [2.85, F + 1.1, WZC],
    label: () =>
      ward.open ? 'Close wardrobe' : 'Open wardrobe (change clothes)',
    use: (env) => {
      ward.open = !ward.open;
      if (ward.open) env?.emit?.('wardrobe:open', { source: 'nico_house' });
      return ward.open;
    },
  });
  ctx.updaters.push((dt) => {
    const tgt = ward.open ? 1 : 0;
    if (Math.abs(ward.a - tgt) < 1e-4) return;
    ward.a += (tgt - ward.a) * Math.min(1, dt * 5);
    if (Math.abs(ward.a - tgt) < 0.003) ward.a = tgt;
    for (const d of wdoors) d.g.rotation.y = d.s * d.max * ward.a;
  });
  col.box(WXC, F + WH / 2, WZC, 0.63, WH, 1.2, { tag: 'furniture' });
  ctx.anchors.wardrobe = {
    pos: new THREE.Vector3(3.5, F, WZC),
    heading: -PI / 2,
  };
  // on top of the wardrobe: a cardboard box and a rolled sleeping bag
  bx(I, PAPER, 0.42, 0.26, 0.5, 2.36, F + WH + 0.13, 3.38, V(0xa98a5c), {
    ry: 0.06,
    bevel: 0.004,
  });
  bx(I, PAPER, 0.05, 0.002, 0.5, 2.36, F + WH + 0.261, 3.38, 0xc9b88a, {
    ry: 0.06,
    bevel: 0,
  });
  add(
    I,
    COT,
    new THREE.CylinderGeometry(0.12, 0.12, 0.42, 16),
    M(2.36, F + WH + 0.12, 3.92, PI / 2, 0.1, 0),
    0x3a5a3a,
    0.75,
    0.42,
  );

  // ---------- desk, chair, journal (save point) ----------
  const KX = 2.33,
    KZ = 2.435,
    KT = F + 0.75,
    KC = 0x9a7d58;
  bx(I, WD, 0.56, 0.028, 1.08, KX, KT - 0.014, KZ, V(KC), {
    bevel: 0.006,
    grain: 2,
  });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      bx(
        I,
        WD,
        0.05,
        0.722,
        0.05,
        KX + sx * 0.235,
        F + 0.361,
        KZ + sz * 0.5,
        V(KC),
        {
          grain: 1,
          bevel: 0.006,
        },
      );
  for (const sx of [-1, 1])
    bx(I, WD, 0.018, 0.09, 0.95, KX + sx * 0.24, KT - 0.075, KZ, V(KC), {
      grain: 2,
    });
  for (const sz of [-1, 1])
    bx(I, WD, 0.43, 0.09, 0.018, KX, KT - 0.075, KZ + sz * 0.505, V(KC));
  col.box(KX, F + 0.38, KZ, 0.56, 0.77, 1.08, { tag: 'furniture' });
  // spiral notebook, open, with a pen
  {
    const m4 = M(2.36, KT, 2.72, 0, PI / 2 + 0.08, 0);
    I.box(PAPER, 0.3, 0.008, 0.205, mm(m4, M(0, 0.004, 0)), {
      color: 0xe9e3cf,
      bevel: 0.002,
    });
    art(
      I,
      'journal',
      new THREE.PlaneGeometry(0.296, 0.2),
      mm(m4, M(0, 0.0086, 0, -PI / 2, 0, 0)),
    );
    for (let i = 0; i < 16; i++)
      add(
        I,
        STL,
        new THREE.TorusGeometry(0.006, 0.0009, 4, 8),
        mm(m4, M(0, 0.008, -0.092 + i * 0.0123, 0, PI / 2, 0)),
        0x9a9a98,
        0.04,
        0.01,
      );
    cy(I, PLG, 0.004, 0.004, 0.14, 2.45, KT + 0.013, 2.76, 0x1f3a6a, {
      rz: PI / 2,
      ry: 0.5,
      seg: 6,
    });
  }
  ctx.addInteract({
    id: 'save',
    kind: 'save',
    label: 'Write in journal (save game)',
    radius: 1.3,
    pos: [2.38, KT + 0.1, 2.72],
    use: (env) => {
      env?.emit?.('save:request', { source: 'nico_house' });
      env?.notify?.('Game saved');
      return true;
    },
  });
  // mug of pens, a fishing reel being serviced on a rag, a spool of line, overdue bills, an energy drink can
  cy(I, CER, 0.04, 0.036, 0.09, 2.2, KT + 0.045, 2.02, 0xd8d2c0, { seg: 14 });
  add(
    I,
    CER,
    new THREE.TorusGeometry(0.025, 0.006, 6, 10, PI),
    M(2.2, KT + 0.045, 2.06, 0, PI / 2, -PI / 2),
    0xd8d2c0,
    0.1,
    0.03,
  );
  for (let i = 0; i < 4; i++)
    cy(
      I,
      PL,
      0.0035,
      0.0035,
      0.15,
      2.2 + (r() - 0.5) * 0.03,
      KT + 0.1,
      2.02 + (r() - 0.5) * 0.03,
      [0x1f3a6a, 0xc0392b, 0x222222, 0xd9b23a][i],
      { rx: (r() - 0.5) * 0.4, rz: (r() - 0.5) * 0.4, seg: 6 },
    );
  surf(
    I,
    COT,
    10,
    10,
    (u, v) => {
      const x = 2.24 + u * 0.24,
        z = 2.2 + v * 0.22;
      return [
        x + 0.02 * Math.sin(v * 7),
        KT + 0.003 + ridge(vn(x * 30, z * 30)) * 0.009,
        z + 0.02 * Math.sin(u * 6),
        x,
        z,
      ];
    },
    0xa94a3a,
  );
  {
    const m4 = M(2.36, KT + 0.045, 2.31, 0, 0.5, 0);
    I.cyl(STL, 0.033, 0.033, 0.03, mm(m4, M(0, 0, 0, 0, 0, PI / 2)), {
      color: kit.rgb(0x2a2d33),
      seg: 16,
    });
    I.cyl(STL, 0.022, 0.022, 0.045, mm(m4, M(0.035, 0, 0, 0, 0, PI / 2)), {
      color: kit.rgb(0xc9a23a),
      seg: 14,
    });
    I.cyl(STL, 0.03, 0.03, 0.004, mm(m4, M(0.06, 0, 0, 0, 0, PI / 2)), {
      color: kit.rgb(0x2a2d33),
      seg: 14,
    });
    I.box(STL, 0.012, 0.03, 0.012, mm(m4, M(0, -0.03, 0)), {
      color: kit.rgb(0x2a2d33),
      bevel: 0.003,
    });
    I.box(STL, 0.07, 0.006, 0.014, mm(m4, M(0, -0.042, 0, 0, PI / 2, 0)), {
      color: kit.rgb(0x2a2d33),
      bevel: 0.002,
    });
    I.box(STL, 0.006, 0.05, 0.008, mm(m4, M(-0.022, 0.02, 0.01, 0.5, 0, 0)), {
      color: kit.rgb(0x9a9a98),
      bevel: 0.002,
    });
    I.cyl(
      PL,
      0.008,
      0.008,
      0.022,
      mm(m4, M(-0.03, 0.04, 0.022, 0, 0, PI / 2)),
      {
        color: kit.rgb(0x15171a),
        seg: 8,
      },
    );
  }
  cy(I, STL, 0.003, 0.003, 0.11, 2.2, KT + 0.004, 2.36, 0xb9b6ac, {
    rx: PI / 2,
    ry: 0.7,
    seg: 5,
  });
  cy(I, PL, 0.011, 0.009, 0.08, 2.17, KT + 0.011, 2.44, 0xd9a23a, {
    rx: PI / 2,
    ry: 0.7,
    seg: 8,
  });
  cy(I, PL, 0.035, 0.035, 0.03, 2.5, KT + 0.015, 2.15, 0x3a8a5a, { seg: 14 });
  cy(I, PL, 0.043, 0.043, 0.003, 2.5, KT + 0.0015, 2.15, 0x1a1a1c, { seg: 14 });
  cy(I, PL, 0.043, 0.043, 0.003, 2.5, KT + 0.03, 2.15, 0x1a1a1c, { seg: 14 });
  for (let i = 0; i < 3; i++)
    I.box(
      PAPER,
      0.215,
      0.0016,
      0.28,
      M(
        2.24 + i * 0.012,
        KT + 0.001 + i * 0.0018,
        2.83 + i * 0.008,
        0,
        0.2 + i * 0.13,
        0,
      ),
      { color: V(0xe9e5d8, 0.03) },
    );
  art(
    I,
    'bills',
    new THREE.PlaneGeometry(0.2, 0.25),
    M(2.264, KT + 0.0066, 2.846, -PI / 2, 0, 0.46 - PI / 2),
  );
  cy(I, STL, 0.027, 0.027, 0.125, 2.15, KT + 0.0625, 2.6, 0x2a9a8a, {
    seg: 14,
  });
  cy(I, STL, 0.024, 0.024, 0.004, 2.15, KT + 0.127, 2.6, 0xc9c6bc, { seg: 12 });
  // chair with a towel over the back
  {
    const CXc = 2.83,
      CZc = 2.72,
      c0 = 0x8a7250;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        bx(
          I,
          WD,
          0.036,
          sx > 0 ? 0.9 : 0.44,
          0.036,
          CXc + sx * 0.185,
          F + (sx > 0 ? 0.45 : 0.22),
          CZc + sz * 0.185,
          V(c0),
          { grain: 1, bevel: 0.006, rz: sx > 0 ? -0.04 : 0 },
        );
    bx(I, WD, 0.42, 0.022, 0.42, CXc, F + 0.45, CZc, V(c0), { bevel: 0.008 });
    for (const y of [0.2, 0.32])
      for (const sz of [-1, 1])
        bx(I, WD, 0.36, 0.02, 0.018, CXc, F + y, CZc + sz * 0.185, V(c0));
    for (const y of [0.62, 0.84])
      bx(I, WD, 0.016, 0.07, 0.36, CXc + 0.2, F + y, CZc, V(c0), { grain: 2 });
    surf(
      I,
      TER,
      26,
      12,
      (u, v) => {
        const d = -0.36 + u * 0.82,
          z = CZc - 0.17 + v * 0.34,
          a = Math.abs(d),
          x =
            CXc +
            0.2 +
            0.026 * Math.tanh(d / 0.02) +
            0.014 * Math.sin(z * 26 + d * 8) * Math.min(1, a / 0.2) +
            (d > 0 ? d * 0.06 : 0);
        return [
          x,
          F +
            0.9 -
            Math.sqrt(d * d + 0.0003) +
            0.02 +
            0.012 * Math.sin(v * 5 + 1) * Math.min(1, a / 0.3),
          z,
          d,
          z,
        ];
      },
      0xf4f0e6,
    );
    col.box(CXc, F + 0.45, CZc, 0.44, 0.9, 0.44, { tag: 'furniture' });
  }

  // ---------- milk-crate shelves under the south window, with a box fan on top ----------
  const crate = (x, y, z, c) => {
    const s = [0.33, 0.28, 0.33],
      bar = (n, a, b, pa, pb, len, w) => {
        const d = [0, 0, 0],
          p = [x, y, z];
        d[n] = 0.012;
        d[a] = len;
        d[b] = w;
        p[n] += pa;
        p[b] += pb;
        I.box(PL, d[0], d[1], d[2], M(p[0], p[1], p[2]), { color: c });
      };
    for (const [n, sg, a, b] of [
      [1, -1, 0, 2],
      [1, 1, 0, 2],
      [0, -1, 1, 2],
      [0, 1, 1, 2],
      [2, 1, 0, 1],
    ]) {
      const off = sg * (s[n] / 2 - 0.006);
      for (let i = 0; i < 5; i++) {
        bar(
          n,
          a,
          b,
          off,
          -s[b] / 2 + 0.01 + (i * (s[b] - 0.02)) / 4,
          s[a],
          i % 4 ? 0.012 : 0.022,
        );
        bar(
          n,
          b,
          a,
          off,
          -s[a] / 2 + 0.01 + (i * (s[a] - 0.02)) / 4,
          s[b],
          i % 4 ? 0.012 : 0.022,
        );
      }
    }
  };
  const CRX = 3.785,
    CRZ = 4.075,
    crC = [0xa8382e, 0x2a4f7a, 0x1c1c1e, 0x2f6f4a, 0xc9682a, 0x2a4f7a];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++)
      crate(
        CRX + i * 0.333,
        F + 0.14 + j * 0.281,
        CRZ,
        V(crC[i + j * 3], 0.08),
      );
  {
    const cz = CRZ - 0.02,
      y0 = F + 0.014,
      y1 = F + 0.295;
    // paperbacks (one block with drawn spines + a few leaning ones)
    I.box(PAPER, 0.2, 0.19, 0.13, M(CRX - 0.04, y0 + 0.095, cz + 0.03), {
      color: 0xd8d0b8,
    });
    art(
      I,
      'spines',
      new THREE.PlaneGeometry(0.2, 0.19),
      M(CRX - 0.04, y0 + 0.095, cz - 0.036, 0, PI, 0),
    );
    for (let i = 0; i < 3; i++)
      bx(
        I,
        PAPER,
        0.022 + r() * 0.012,
        0.18,
        0.125,
        CRX + 0.085 + i * 0.03,
        y0 + 0.088,
        cz + 0.03,
        V([0x7a2e2a, 0x22485e, 0xc08a2e][i]),
        { rz: -0.16 - i * 0.02, bevel: 0.002 },
      );
    // records
    for (let i = 0; i < 16; i++)
      bx(
        I,
        PAPER,
        0.006,
        0.25,
        0.25,
        CRX + 0.333 - 0.12 + i * 0.0155,
        y1 + 0.125,
        cz + 0.02,
        V([0.3 + r() * 0.5, 0.3 + r() * 0.4, 0.25 + r() * 0.4], 0.1),
        { rz: 0.03 + r() * 0.03, bevel: 0.001 },
      );
    art(
      I,
      'rec',
      new THREE.PlaneGeometry(0.25, 0.25),
      M(CRX + 0.333, y1 + 0.127, cz - 0.108, 0, PI, 0),
    );
    I.box(
      PAPER,
      0.25,
      0.25,
      0.004,
      M(CRX + 0.333, y1 + 0.127, cz - 0.105, 0.0, 0, 0),
      {
        color: 0xd8cfb8,
      },
    );
    // tackle box, spray can, dive light
    rbox(
      I,
      PL,
      0.27,
      0.14,
      0.17,
      0.015,
      M(CRX + 0.333, y0 + 0.07, cz),
      0x3a6a4a,
    );
    bx(I, PL, 0.275, 0.012, 0.175, CRX + 0.333, y0 + 0.1, cz, 0x2a2a2c, {
      bevel: 0.004,
    });
    bx(I, PL, 0.1, 0.014, 0.02, CRX + 0.333, y0 + 0.15, cz, 0x1a1a1c, {
      bevel: 0.005,
    });
    for (const s of [-1, 1])
      bx(
        I,
        STL,
        0.025,
        0.03,
        0.006,
        CRX + 0.333 + s * 0.08,
        y0 + 0.095,
        cz - 0.087,
        0xb9b6ac,
        {
          bevel: 0.002,
        },
      );
    // folded hoodie, sneakers
    rbox(
      I,
      COT,
      0.27,
      0.11,
      0.27,
      0.04,
      M(CRX + 0.666, y0 + 0.055, cz + 0.01),
      0x8a8f96,
      {
        nb: 2,
        ni: 2,
        def: (q) => [
          q[0],
          q[1] + 0.01 * Math.sin(q[0] * 20) * (q[1] > 0 ? 1 : 0),
          q[2],
        ],
      },
    );
    cy(I, PL, 0.03, 0.03, 0.17, CRX + 0.72, y0 + 0.2, cz + 0.02, 0x2a4f7a, {
      seg: 12,
    });
    cy(I, PL, 0.012, 0.012, 0.03, CRX + 0.72, y0 + 0.3, cz + 0.02, 0xc0392b, {
      seg: 8,
    });
    const sh2 = (x, ry) => {
      const m4 = M(x, y1, cz - 0.01, 0, ry, 0);
      I.geo(RUB, rboxG(0.1, 0.03, 0.28, 0.014), mm(m4, M(0, 0.015, 0)), {
        color: kit.rgb(0xe8e4d8),
      });
      add(
        I,
        COT,
        blobG(
          (d) => [
            d[0] * 0.048,
            Math.max(-0.2, d[1]) * 0.055 * (1 + 0.5 * Math.max(0, d[2])) +
              0.015,
            d[2] * 0.135,
          ],
          10,
          7,
        ),
        mm(m4, M(0, 0.04, 0)),
        0xb04a3a,
        0.3,
        0.2,
      );
    };
    sh2(CRX - 0.06, 0.15);
    sh2(CRX + 0.06, -0.1);
    cy(I, PL, 0.03, 0.024, 0.2, CRX + 0.62, y1 + 0.03, cz, 0xd9b23a, {
      rz: PI / 2,
      ry: 0.4,
      seg: 12,
    });
    cy(I, PL, 0.042, 0.03, 0.05, CRX + 0.73, y1 + 0.03, cz - 0.045, 0x1a1a1c, {
      rz: PI / 2,
      ry: 0.4,
      seg: 12,
    });
    add(
      I,
      COT,
      blobG(
        (d) => [d[0] * 0.1, Math.max(-0.3, d[1]) * 0.06, d[2] * 0.09],
        10,
        7,
      ),
      M(CRX + 0.7, y1 + 0.03, cz + 0.08),
      0x2c5a6a,
      0.3,
      0.2,
    );
  }
  col.box(CRX + 0.333, F + 0.28, CRZ, 1.0, 0.56, 0.34, { tag: 'furniture' });
  // box fan
  const BFX = 4.12,
    BFZ = 4.07,
    BFY = F + 0.562 + 0.265,
    fanC = 0xe2ddcf;
  for (const s of [-1, 1]) {
    bx(I, PL, 0.53, 0.03, 0.12, BFX, BFY + s * 0.25, BFZ, fanC, {
      bevel: 0.01,
    });
    bx(I, PL, 0.03, 0.47, 0.12, BFX + s * 0.25, BFY, BFZ, fanC, {
      bevel: 0.01,
    });
    bx(I, PL, 0.06, 0.012, 0.15, BFX + s * 0.2, BFY - 0.262, BFZ, 0x2a2a2c, {
      bevel: 0.004,
    });
  }
  for (const dz of [-0.052, 0.052]) {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI * 2;
      I.box(
        STL,
        0.2,
        0.004,
        0.004,
        M(
          BFX + Math.cos(a) * 0.135,
          BFY + Math.sin(a) * 0.135,
          BFZ + dz,
          0,
          0,
          a,
        ),
        { color: kit.rgb(0xc9c6bc) },
      );
    }
    for (const rr of [0.08, 0.16, 0.235])
      add(
        I,
        STL,
        new THREE.TorusGeometry(rr, 0.003, 4, 28),
        M(BFX, BFY, BFZ + dz),
        0xc9c6bc,
        1,
        0.02,
      );
    cy(I, PL, 0.045, 0.045, 0.006, BFX, BFY, BFZ + dz * 1.05, 0xd8d3c5, {
      rx: PI / 2,
      seg: 16,
    });
  }
  cy(I, PL, 0.016, 0.016, 0.018, BFX + 0.2, BFY + 0.272, BFZ, 0x2a2a2c, {
    seg: 10,
  });
  I.tube(
    PL,
    [
      [BFX + 0.25, BFY - 0.2, BFZ + 0.05],
      [BFX + 0.42, F + 0.5, 4.2],
      [BFX + 0.55, F + 0.05, 4.2],
      [BFX + 0.9, F + 0.012, 4.21],
      [BFX + 1.1, F + 0.25, 4.235],
    ],
    0.003,
    { color: 0xd8d3c5, seg: 5 },
  );
  bx(I, PLG, 0.07, 0.115, 0.006, 5.22, F + 0.3, Z1 - 0.003, 0xe6e1d2);
  bx(I, PLG, 0.028, 0.028, 0.02, 5.22, F + 0.28, Z1 - 0.014, 0xd8d3c5, {
    bevel: 0.005,
  });
  const bfan = new THREE.Group();
  bfan.name = 'boxfan_blades';
  bfan.position.set(BFX, BFY, BFZ);
  {
    const bt = kit.batch('boxfan');
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      bt.geo(
        PL,
        rboxG(0.2, 0.004, 0.1, 0.002, {
          def: (q) => [
            q[0],
            q[1] + q[2] * 0.3 * (0.5 + q[0] * 2),
            q[2] * (0.75 + q[0] * 2.2),
          ],
        }),
        mm(M(0, 0, 0, PI / 2, 0, 0), M(0, 0, 0, 0, a, 0), M(0.125, 0, 0)),
        { color: kit.rgb(0x9fb4c0) },
      );
    }
    bt.cyl(PL, 0.04, 0.04, 0.05, M(0, 0, 0, PI / 2, 0, 0), {
      color: kit.rgb(0x8fa4b0),
      seg: 12,
    });
    bt.build(bfan);
    ctx.groups.dyn.add(bfan);
  }
  col.box(BFX, BFY, BFZ, 0.53, 0.53, 0.14, { tag: 'furniture' });

  // ---------- guitar leaning in the south-west gap ----------
  {
    const G0 = M(3.14, F + 0.015, 4.1, -0.115, PI, 0),
      sh = new THREE.Shape(),
      pts = [
        [0.13, 0.008],
        [0.19, 0.09],
        [0.185, 0.19],
        [0.125, 0.27],
        [0.118, 0.31],
        [0.14, 0.38],
        [0.135, 0.45],
        [0.08, 0.495],
        [0, 0.5],
      ];
    sh.moveTo(0, 0);
    sh.splineThru(pts.map((q) => new THREE.Vector2(q[0], q[1])));
    sh.splineThru(
      pts
        .slice(0, -1)
        .reverse()
        .map((q) => new THREE.Vector2(-q[0], q[1]))
        .concat([new THREE.Vector2(0, 0)]),
    );
    add(
      I,
      WD,
      new THREE.ExtrudeGeometry(sh, {
        depth: 0.095,
        bevelEnabled: true,
        bevelSize: 0.005,
        bevelThickness: 0.005,
        bevelSegments: 2,
        curveSegments: 16,
      }),
      G0,
      0xc98a44,
      1,
      1,
    );
    I.cyl(PL, 0.046, 0.046, 0.002, mm(G0, M(0, 0.33, 0.101, PI / 2, 0, 0)), {
      color: kit.rgb(0x0c0a08),
      seg: 20,
    });
    add(
      I,
      PL,
      new THREE.TorusGeometry(0.052, 0.004, 4, 24),
      mm(G0, M(0, 0.33, 0.1005)),
      0x2a1c12,
      0.3,
      0.02,
    );
    I.box(WD, 0.15, 0.03, 0.01, mm(G0, M(0, 0.14, 0.105)), {
      color: kit.rgb(0x2a1c12),
      bevel: 0.003,
    });
    I.box(WD, 0.052, 0.4, 0.024, mm(G0, M(0, 0.69, 0.088)), {
      color: kit.rgb(0x8a5a30),
      bevel: 0.008,
      grain: 1,
    });
    I.box(WD, 0.05, 0.47, 0.006, mm(G0, M(0, 0.655, 0.103)), {
      color: kit.rgb(0x241a12),
      bevel: 0.002,
      grain: 1,
    });
    for (let i = 0; i < 12; i++)
      I.box(
        STL,
        0.05,
        0.0015,
        0.002,
        mm(G0, M(0, 0.44 + i * 0.037 * (1 - i * 0.02), 0.1065)),
        {
          color: kit.rgb(0xc9c6bc),
        },
      );
    I.box(WD, 0.075, 0.16, 0.016, mm(G0, M(0, 0.965, 0.078, -0.2, 0, 0)), {
      color: kit.rgb(0x6a4424),
      bevel: 0.006,
      grain: 1,
    });
    for (let i = 0; i < 6; i++) {
      const x = -0.02 + i * 0.008;
      I.geo(
        STL,
        new THREE.CylinderGeometry(0.0007, 0.0007, 0.75, 3),
        mm(G0, M(x, 0.515, 0.1085)),
        {
          color: kit.rgb(0xd8d4c4),
        },
      );
      I.cyl(
        STL,
        0.006,
        0.006,
        0.02,
        mm(
          G0,
          M(
            (i < 3 ? -1 : 1) * 0.046,
            0.92 + (i % 3) * 0.04,
            0.07,
            0,
            0,
            PI / 2,
          ),
        ),
        { color: kit.rgb(0xb9b6ac), seg: 6 },
      );
    }
  }

  // ---------- dive gear in the south-east corner: mesh duffel, fins, snorkel, weight belt ----------
  {
    add(
      I,
      COT,
      blobG(
        (d) => {
          const sg = Math.sign,
            e = 0.6;
          return [
            sg(d[0]) * Math.pow(Math.abs(d[0]), e) * 0.36,
            Math.max(-0.55, d[1]) * 0.17 * (1 + 0.15 * vn(d[0] * 3, d[2] * 3)) +
              0.09,
            sg(d[2]) * Math.pow(Math.abs(d[2]), e) * 0.19,
          ];
        },
        22,
        12,
      ),
      M(5.86, F, 3.93, 0, 0.12, 0),
      0x1a2634,
      0.9,
      0.5,
    );
    I.tube(
      PL,
      [
        [5.56, F + 0.255, 3.9],
        [5.75, F + 0.268, 3.92],
        [5.98, F + 0.266, 3.95],
        [6.16, F + 0.25, 3.97],
      ],
      0.006,
      { color: 0xd9b23a, seg: 5 },
    );
    for (const dz of [-0.1, 0.1])
      I.tube(
        COT,
        [
          [5.7, F + 0.22, 3.92 + dz],
          [5.74, F + 0.3, 3.92 + dz * 0.4],
          [5.86, F + 0.33, 3.93 + dz * 0.3],
          [5.98, F + 0.3, 3.94 + dz * 0.4],
          [6.02, F + 0.22, 3.95 + dz],
        ],
        0.012,
        { color: 0x0e141c, seg: 5 },
      );
    const fin = new THREE.Shape();
    fin.moveTo(-0.055, 0);
    fin.lineTo(0.055, 0);
    fin.lineTo(0.065, 0.2);
    fin.quadraticCurveTo(0.12, 0.45, 0.105, 0.62);
    fin.lineTo(0.06, 0.6);
    fin.lineTo(0, 0.64);
    fin.lineTo(-0.06, 0.6);
    fin.lineTo(-0.105, 0.62);
    fin.quadraticCurveTo(-0.12, 0.45, -0.065, 0.2);
    fin.closePath();
    const fg = new THREE.ExtrudeGeometry(fin, {
      depth: 0.012,
      bevelEnabled: true,
      bevelSize: 0.004,
      bevelThickness: 0.004,
      bevelSegments: 1,
      curveSegments: 8,
    });
    for (const [z, rz, c] of [
      [3.52, 0.2, 0xd9b23a],
      [3.66, 0.26, 0xd9b23a],
    ]) {
      const m4 = M(6.4 - 0.02, F + 0.01, z, 0, -PI / 2, 0);
      add(I, RUB, fg, mm(m4, M(0, 0, 0, -rz, 0, (z - 3.6) * 0.8)), c, 1, 1);
      I.geo(
        RUB,
        rboxG(0.11, 0.2, 0.06, 0.025),
        mm(m4, M(0, 0, 0, -rz, 0, (z - 3.6) * 0.8), M(0, 0.1, 0.03)),
        { color: kit.rgb(0x15171a) },
      );
    }
    I.tube(
      RUB,
      [
        [6.3, F + 0.2, 3.86],
        [6.33, F + 0.42, 3.9],
        [6.36, F + 0.62, 3.96],
        [6.37, F + 0.7, 4.04],
        [6.33, F + 0.68, 4.1],
      ],
      0.011,
      { color: 0x1f6f78, seg: 7 },
    );
    cy(I, RUB, 0.016, 0.014, 0.05, 6.3, F + 0.19, 3.855, 0x15171a, { seg: 8 });
    for (let i = 0; i < 4; i++)
      rbox(
        I,
        STL,
        0.07,
        0.035,
        0.09,
        0.012,
        M(
          5.45 + i * 0.1,
          F + 0.02,
          3.56 + Math.sin(i * 1.3) * 0.03,
          0,
          0.3 + i * 0.15,
          0,
        ),
        0x55585c,
      );
    I.tube(
      COT,
      [
        [5.38, F + 0.02, 3.55],
        [5.5, F + 0.024, 3.58],
        [5.6, F + 0.024, 3.59],
        [5.7, F + 0.024, 3.56],
        [5.8, F + 0.02, 3.54],
        [5.92, F + 0.008, 3.6],
      ],
      0.02,
      { color: 0x15171a, seg: 4 },
    );
  }
  // tropical shirt on a hanger, on a nail in the south wall
  {
    const sh = new THREE.Shape(),
      w = 0.27,
      m4 = M(5.78, F + 1.12, Z1 - 0.022, 0.02, PI, 0.03);
    sh.moveTo(-w + 0.02, 0);
    sh.lineTo(w - 0.02, 0);
    sh.lineTo(w, 0.5);
    sh.lineTo(w + 0.16, 0.44);
    sh.lineTo(w + 0.2, 0.56);
    sh.lineTo(w - 0.02, 0.72);
    sh.lineTo(0.08, 0.76);
    sh.lineTo(0, 0.7);
    sh.lineTo(-0.08, 0.76);
    sh.lineTo(-w + 0.02, 0.72);
    sh.lineTo(-w - 0.2, 0.56);
    sh.lineTo(-w - 0.16, 0.44);
    sh.lineTo(-w, 0.5);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
        depth: 0.014,
        bevelEnabled: true,
        bevelSize: 0.006,
        bevelThickness: 0.006,
        bevelSegments: 2,
      }),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setZ(
        i,
        p.getZ(i) +
          0.012 * Math.sin(p.getX(i) * 16) * (1 - p.getY(i) / 0.76) +
          0.006 * Math.sin(p.getY(i) * 22),
      );
    g.computeVertexNormals();
    I.geo(
      ART,
      regUV(g, 'shirt', (x, y) => [0.5 + x / 0.96, y / 0.76]),
      m4,
      {},
    );
    I.tube(
      STL,
      [
        [-0.2, 0.7, 0.008],
        [0, 0.775, 0.008],
        [0.2, 0.7, 0.008],
      ],
      0.003,
      { color: 0xb9b6ac, seg: 4, m4 },
    );
    add(
      I,
      STL,
      new THREE.TorusGeometry(0.02, 0.0025, 4, 10, PI * 1.4),
      mm(m4, M(0, 0.8, 0.008, 0, 0, -0.3)),
      0xb9b6ac,
      0.1,
      0.02,
    );
    cy(I, STL, 0.003, 0.003, 0.03, 5.78, F + 1.945, Z1 - 0.014, 0x8a8a86, {
      rx: PI / 2,
      seg: 5,
    });
  }

  // ---------- laundry: overflowing basket, clothes on the floor ----------
  {
    const LX = 6.12,
      LZ = 0.42,
      bc = 0x9fc0c8;
    cy(I, PL, 0.2, 0.2, 0.012, LX, F + 0.008, LZ, bc, { seg: 20 });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * PI * 2;
      I.strut(
        PL,
        [LX + Math.cos(a) * 0.2, F + 0.01, LZ + Math.sin(a) * 0.2],
        [LX + Math.cos(a) * 0.245, F + 0.54, LZ + Math.sin(a) * 0.245],
        0.022,
        0.004,
        { color: V(bc, 0.03), roll: -a + PI / 2 },
      );
    }
    for (const [y, rr, t] of [
      [0.54, 0.247, 0.012],
      [0.3, 0.226, 0.006],
      [0.1, 0.208, 0.006],
    ])
      add(
        I,
        PL,
        new THREE.TorusGeometry(rr, t, 6, 28),
        M(LX, F + y, LZ, PI / 2, 0, 0),
        bc,
        1.5,
        0.04,
      );
    const lc = [
      0x8f9aa0, 0xd8d2c4, 0x2c5a6a, 0xb04a3a, 0x33404f, 0xd9b23a, 0x6f9a6a,
    ];
    for (let i = 0; i < 7; i++) {
      const a = i * 2.3;
      blob(
        I,
        i % 3 === 1 ? TER : COT,
        0.13 + r() * 0.05,
        0.07 + r() * 0.04,
        0.12 + r() * 0.05,
        M(
          LX + Math.cos(a) * 0.09,
          F + 0.36 + i * 0.045,
          LZ + Math.sin(a) * 0.09,
          r() - 0.5,
          r() * 3,
          r() - 0.5,
        ),
        V(lc[i]),
        { amp: 0.4 },
      );
    }
    surf(
      I,
      COT,
      6,
      14,
      (u, v) => {
        const d = v * 0.5,
          w = (u - 0.5) * 0.13;
        return [
          LX -
            0.2 -
            (d < 0.1 ? d : 0.1 + (d - 0.1) * 0.25) -
            0.01 * Math.sin(u * 6),
          F + 0.6 - (d < 0.1 ? d * d * 2 : 0.02 + (d - 0.1) * 0.95),
          LZ + 0.05 + w + 0.015 * Math.sin(d * 20),
          d,
          w,
        ];
      },
      0xb04a3a,
    ); // a sleeve hanging over the rim
    col.cyl(LX, F + 0.32, LZ, 0.26, 0.64, { tag: 'furniture' });
    crumple(COT, 4.05, 2.95, 0.28, V(0x7a3a34), 3, 0.11);
    crumple(COT, 5.55, 0.78, 0.2, V(0xd8d2c4), 8, 0.07);
    crumple(COT, 3.2, 3.55, 0.26, V(0xd98a5a), 5, 0.1);
    for (const [x, z, ry] of [
      [5.7, 0.36, 0.4],
      [3.75, 3.2, 2.2],
    ])
      add(
        I,
        COT,
        blobG(
          (d) => [
            d[0] * 0.11,
            Math.max(-0.2, d[1]) * 0.018 + 0.006,
            d[2] * 0.035 * (1 + 0.6 * d[0]),
          ],
          10,
          6,
        ),
        M(x, F, z, 0, ry, 0),
        0xdad6c8,
        0.3,
        0.1,
      );
  }

  // ---------- ceiling fan with a light, wall switch ----------
  const FX = 4.25,
    FZ = 2.15;
  cy(I, MP, 0.07, 0.09, 0.05, FX, CE - 0.025, FZ, 0xe9e4d6, { seg: 20 });
  cy(I, MP, 0.013, 0.013, 0.2, FX, CE - 0.14, FZ, 0xd9d3c4, { seg: 8 });
  lathe(
    I,
    MP,
    [
      [0.02, 0.075],
      [0.09, 0.062],
      [0.118, 0.025],
      [0.118, -0.03],
      [0.09, -0.06],
      [0.05, -0.075],
      [0.05, -0.11],
      [0.075, -0.125],
      [0.075, -0.14],
    ],
    M(FX, CE - 0.3, FZ),
    0xe6e0d0,
    24,
  );
  add(
    I,
    GLOBE,
    new THREE.SphereGeometry(0.1, 20, 10, 0, 6.2832, PI * 0.36, PI * 0.64),
    M(FX, CE - 0.475, FZ),
    0xffffff,
    0.6,
    0.3,
  );
  for (const [dx, c] of [
    [0.05, 0xb9a070],
    [-0.04, 0xb9a070],
  ]) {
    I.tube(
      STL,
      [
        [FX + dx, CE - 0.43, FZ + 0.06],
        [FX + dx * 1.2, CE - 0.52, FZ + 0.075],
        [FX + dx * 1.2, CE - 0.66 - dx, FZ + 0.078],
      ],
      0.0012,
      { color: c, seg: 4 },
    );
    add(
      I,
      STL,
      new THREE.SphereGeometry(0.006, 6, 4),
      M(FX + dx * 1.2, CE - 0.665 - dx, FZ + 0.078),
      c,
      0.03,
      0.02,
    );
  }
  const fan = new THREE.Group();
  fan.name = 'bed_ceiling_fan';
  fan.position.set(FX, CE - 0.325, FZ);
  {
    const bt = kit.batch('bedfan');
    for (let i = 0; i < 5; i++) {
      const R0 = M(0, 0, 0, 0, (i / 5) * PI * 2, 0);
      bt.box(WD, 0.5, 0.008, 0.125, mm(R0, M(0.41, 0, 0, 0.21, 0, 0)), {
        color: V(0x7a5a3c, 0.04),
        bevel: 0.003,
        rand: r,
      });
      bt.box(WD, 0.17, 0.005, 0.04, mm(R0, M(0.15, 0.003, 0, 0.21, 0, 0)), {
        color: kit.rgb(0x2c2a26),
        bevel: 0.002,
      });
      bt.box(WD, 0.06, 0.006, 0.09, mm(R0, M(0.22, 0.004, 0, 0.21, 0, 0)), {
        color: kit.rgb(0x2c2a26),
        bevel: 0.002,
      });
    }
    bt.build(fan);
    ctx.groups.dyn.add(fan);
  }
  const ceilL = ctx.addLight({
    id: 'bedroom_ceiling',
    pos: [FX, CE - 0.55, FZ],
    color: 0xffd9a8,
    intensity: 17,
    range: 8,
    on: false,
  });
  bx(I, PLG, 0.072, 0.118, 0.007, 3.68, F + 1.2, Z0 + 0.0035, 0xe9e4d6, {
    bevel: 0.003,
  });
  bx(I, PLG, 0.011, 0.024, 0.014, 3.68, F + 1.205, Z0 + 0.009, 0xf4f1e8, {
    rx: 0.35,
    bevel: 0.003,
  });
  const night = (t) => t < 6.5 || t > 18.5,
    sw = { ceil: null, lamp: null, fan: true, wasNight: null, spd: 0 };
  ctx.addInteract({
    id: 'switch_bedroom',
    kind: 'switch',
    label: () => (ceilL.on ? 'Turn off' : 'Turn on') + ' fan and light',
    radius: 1.1,
    pos: [3.68, F + 1.2, Z0 + 0.1],
    use: () => {
      const s = !ceilL.on;
      sw.ceil = s;
      sw.fan = s;
      ceilL.on = s;
      return s;
    },
  });
  ctx.addInteract({
    id: 'lamp_bedroom',
    kind: 'switch',
    label: () => (lampL.on ? 'Turn off' : 'Turn on') + ' lamp',
    radius: 1.15,
    pos: [6.22, NT + 0.3, 1.1],
    use: () => {
      sw.lamp = !lampL.on;
      lampL.on = sw.lamp;
      return sw.lamp;
    },
  });
  ctx.updaters.push((dt, env) => {
    const n = night(env?.timeOfDay ?? ctx.time ?? 12);
    if (sw.wasNight !== n) {
      sw.wasNight = n;
      sw.ceil = sw.lamp = null;
    }
    ceilL.on = sw.ceil ?? n;
    lampL.on = sw.lamp ?? n;
    GLOBE.emissiveIntensity +=
      ((ceilL.on ? 2.6 : 0) - GLOBE.emissiveIntensity) * Math.min(1, dt * 10);
    SHADE.emissiveIntensity +=
      ((lampL.on ? 1.5 : 0) - SHADE.emissiveIntensity) * Math.min(1, dt * 10);
    sw.spd += ((sw.fan ? 5.2 : 0) - sw.spd) * Math.min(1, dt * 0.9);
    fan.rotation.y -= sw.spd * dt;
    bfan.rotation.z += 16 * dt;
  });

  // ---------- sleep, anchors ----------
  ctx.addInteract({
    id: 'bed',
    kind: 'sleep',
    label: 'Sleep (8 hours)',
    radius: 1.5,
    pos: [5.25, F + 0.75, 1.75],
    use: (env) => {
      env?.emit?.('sleep', { hours: 8, anchor: 'bed', source: 'nico_house' });
      return true;
    },
  });
  ctx.anchors.bed = { pos: new THREE.Vector3(5.2, F, 1.17), heading: 0 };
  ctx.anchors.spawn = { pos: new THREE.Vector3(3.85, F, 1.6), heading: 0 };
}

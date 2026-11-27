// Strip-mall kit prints: the fascia box signs and the window paper (posters, notices, blinds, OPEN neon), drawn once
// into canvases with the game's bundled fonts (src/ui/styles/fonts.css). Brand names are original (Southline).
//   signFace(spec) -> CanvasTexture            spec: { w, h (m), bg, border, lines: [{ t, c, font, italic, outline, size }] }
//   poster(kind, seed) / notice(seed) / blinds(seed) / openNeon() -> CanvasTexture
import * as THREE from 'three';
import { canvasTex, rnd } from './materials.js';

export const FONT = {
  block: '"Archivo Black", "Arial Black", Impact, sans-serif',
  cond: '"Barlow Condensed", "Arial Narrow", sans-serif',
  semi: '"Barlow Semi Condensed", "Arial Narrow", sans-serif',
  sans: 'Inter, "Helvetica Neue", Arial, sans-serif',
};

export async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load(`400 80px ${FONT.block}`),
      document.fonts.load(`700 80px ${FONT.cond}`),
      document.fonts.load(`italic 700 80px ${FONT.cond}`),
      document.fonts.load(`800 80px ${FONT.semi}`),
    ]);
  } catch (e) {
    /* system fallbacks */
  }
}

// fit a line of text into (w, h): returns the font size
function fit(g, str, font, w, h, weight = '400', italic = false) {
  let px = h;
  for (let i = 0; i < 30; i++) {
    g.font = `${italic ? 'italic ' : ''}${weight} ${px}px ${font}`;
    if (g.measureText(str).width <= w) break;
    px *= 0.94;
  }
  return px;
}

// weathering for printed faces: faded edges, a dirt gradient from the top, specks
function weather(g, w, h, seed, k = 1) {
  const r = rnd(seed);
  // sun fade: the whole face washed toward a chalky cream
  g.fillStyle = `rgba(250,244,226,${Math.min(0.3, 0.09 * k)})`;
  g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, `rgba(70,60,45,${0.16 * k})`);
  gr.addColorStop(0.25, 'rgba(70,60,45,0)');
  gr.addColorStop(0.85, 'rgba(70,60,45,0)');
  gr.addColorStop(1, `rgba(70,60,45,${0.22 * k})`);
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260 * k; i++) {
    g.fillStyle = `rgba(40,32,24,${0.04 + r() * 0.08})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
  // a couple of drip stains below the top edge
  for (let i = 0; i < 6 * k; i++) {
    const x = r() * w,
      len = h * (0.15 + r() * 0.5);
    const d = g.createLinearGradient(0, 0, 0, len);
    d.addColorStop(0, 'rgba(60,50,40,0.18)');
    d.addColorStop(1, 'rgba(60,50,40,0)');
    g.fillStyle = d;
    g.fillRect(x, 0, 2 + r() * 5, len);
  }
}

export function signFace(spec) {
  const pxm = spec.pxm || 300; // pixels per meter
  const W = Math.min(2048, Math.round(spec.w * pxm)),
    H = Math.round((W * spec.h) / spec.w);
  return canvasTex(
    W,
    H,
    (g, w, h) => {
      g.fillStyle = spec.bg || '#fff';
      g.fillRect(0, 0, w, h);
      if (spec.inner) {
        g.fillStyle = spec.inner;
        g.fillRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
      }
      if (spec.border) {
        g.strokeStyle = spec.border;
        g.lineWidth = h * 0.035;
        g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
      }
      const L = spec.lines;
      const tot = L.reduce((a, l) => a + (l.size || 1), 0);
      let y = h * (spec.padY ?? 0.1);
      const avail = h * (1 - 2 * (spec.padY ?? 0.1));
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const l of L) {
        const lh = (avail * (l.size || 1)) / tot;
        const cx = w / 2;
        const px = fit(
          g,
          l.t,
          l.font || FONT.block,
          w * (l.width || 0.88),
          lh * 0.92,
          l.weight || '400',
          false,
        );
        g.font = `${l.weight || '400'} ${px}px ${l.font || FONT.block}`;
        g.save();
        g.translate(cx, y + lh / 2 + px * 0.04);
        if (l.italic) g.transform(1, 0, -0.22, 1, 0, 0);
        if (l.outline) {
          g.lineJoin = 'round';
          g.strokeStyle = l.outline;
          g.lineWidth = px * 0.16;
          g.strokeText(l.t, 0, 0);
          if (l.inline) {
            g.strokeStyle = l.inline;
            g.lineWidth = px * 0.07;
            g.strokeText(l.t, 0, 0);
          }
        }
        g.fillStyle = l.c || '#111';
        g.fillText(l.t, 0, 0);
        g.restore();
        y += lh;
      }
      weather(g, w, h, spec.seed || 7, spec.wear ?? 1);
    },
    { clamp: true },
  );
}

// window posters (paper taped inside the glass)
export function poster(kind, seed = 1) {
  const r = rnd(seed);
  return canvasTex(
    256,
    340,
    (g, w, h) => {
      if (kind === 'advance') {
        g.fillStyle = '#f3d23a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#c21d1d';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `400 ${fit(g, 'CASH', FONT.block, w * 0.86, 70)}px ${FONT.block}`;
        g.fillText('CASH', w / 2, h * 0.18);
        g.font = `400 ${fit(g, 'ADVANCES', FONT.block, w * 0.86, 60)}px ${FONT.block}`;
        g.fillText('ADVANCES', w / 2, h * 0.36);
        g.fillStyle = '#1b3f8f';
        g.font = `400 ${fit(g, 'UP TO', FONT.block, w * 0.5, 34)}px ${FONT.block}`;
        g.fillText('UP TO', w / 2, h * 0.53);
        g.fillStyle = '#c21d1d';
        g.font = `400 ${fit(g, '$500', FONT.block, w * 0.86, 110)}px ${FONT.block}`;
        g.fillText('$500', w / 2, h * 0.73);
        g.fillStyle = '#222';
        g.font = `600 16px ${FONT.sans}`;
        g.fillText('NO CREDIT CHECK · SAME DAY', w / 2, h * 0.92);
      } else if (kind === 'payday') {
        g.fillStyle = '#f6dc45';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#1b3f8f';
        g.fillRect(0, h * 0.62, w, h * 0.38);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#c21d1d';
        g.font = `400 ${fit(g, 'PAYDAY', FONT.block, w * 0.86, 80)}px ${FONT.block}`;
        g.fillText('PAYDAY', w / 2, h * 0.22);
        g.font = `400 ${fit(g, 'LOANS', FONT.block, w * 0.86, 80)}px ${FONT.block}`;
        g.fillText('LOANS', w / 2, h * 0.45);
        g.fillStyle = '#fff';
        g.font = `700 ${fit(g, 'WALK IN · WALK OUT', FONT.cond, w * 0.86, 40, '700')}px ${FONT.cond}`;
        g.fillText('WALK IN · WALK OUT', w / 2, h * 0.74);
        g.font = `700 ${fit(g, 'WITH CASH', FONT.cond, w * 0.6, 40, '700')}px ${FONT.cond}`;
        g.fillText('WITH CASH', w / 2, h * 0.88);
      } else {
        g.fillStyle = '#f7f5ef';
        g.fillRect(0, 0, w, h);
      }
      // sun fade and tape
      g.fillStyle = 'rgba(255,250,230,0.18)';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(235,230,200,0.75)';
      g.fillRect(w * 0.06, -4, 46, 18);
      g.fillRect(w * 0.94 - 46, -4, 46, 18);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(80,60,40,${r() * 0.06})`;
        g.fillRect(r() * w, r() * h, 2 + r() * 8, 2 + r() * 8);
      }
    },
    { clamp: true },
  );
}

// small white notices (hours, "WE DO NOT KEEP CASH ON PREMISES", ID required...)
const NOTICES = [
  ['HOURS', 'MON-SAT 9-7', 'SUN 10-4'],
  ['ID REQUIRED', 'FOR ALL', 'TRANSACTIONS'],
  ['NO LOITERING'],
  ['WE CASH', 'PAYROLL · GOV', 'TAX CHECKS'],
  ['SE HABLA', 'ESPAÑOL'],
];
export function notice(seed = 1) {
  const r = rnd(seed);
  const L = NOTICES[seed % NOTICES.length];
  return canvasTex(
    160,
    200,
    (g, w, h) => {
      g.fillStyle = '#fbfaf6';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#1c1c1c';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      L.forEach((t, i) => {
        g.font = `${i === 0 ? 800 : 600} ${fit(g, t, FONT.semi, w * 0.84, i === 0 ? 34 : 26, i === 0 ? '800' : '600')}px ${FONT.semi}`;
        g.fillText(t, w / 2, h * (0.28 + i * 0.22));
      });
      g.fillStyle = 'rgba(220,215,180,0.8)';
      g.fillRect(w / 2 - 22, -3, 44, 14);
      for (let i = 0; i < 20; i++) {
        g.fillStyle = `rgba(90,70,40,${r() * 0.07})`;
        g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6);
      }
    },
    { clamp: true },
  );
}

// vertical blinds seen through the glass (a few slats twisted open, one missing)
export function blinds(seed = 1, color = '#d9d2c2') {
  const r = rnd(seed);
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#2b2a27';
    g.fillRect(0, 0, w, h);
    const n = 28,
      sw = w / n;
    for (let i = 0; i < n; i++) {
      if (r() < 0.04) continue;
      const open = r() < 0.12 ? 0.35 + r() * 0.4 : 1;
      const x = i * sw + (sw * (1 - open)) / 2;
      const gr = g.createLinearGradient(x, 0, x + sw * open, 0);
      gr.addColorStop(0, color);
      gr.addColorStop(0.5, '#efe9dc');
      gr.addColorStop(1, '#b5ad9c');
      g.fillStyle = gr;
      g.fillRect(x, 4, sw * open - 1, h - 8);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(x, h - 8, sw * open - 1, 2);
    }
    g.fillStyle = '#c9c2b2';
    g.fillRect(0, 0, w, 6);
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(0,0,0,0.25)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
}

// horizontal mini blinds (upper floor windows), half drawn
export function miniBlinds(seed = 1) {
  const r = rnd(seed);
  const drawn = 0.35 + r() * 0.6;
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#1e1f20';
    g.fillRect(0, 0, w, h);
    const by = h * drawn;
    for (let y = 0; y < by; y += 7) {
      g.fillStyle = r() < 0.03 ? '#9e978a' : '#e4ddcf';
      const tilt = r() < 0.05 ? 6 : 0;
      g.fillRect(2, y, w - 4, 5);
      if (tilt) {
        g.fillStyle = '#8f8878';
        g.fillRect(w * 0.3, y + 5, w * 0.3, 3);
      }
    }
    g.fillStyle = '#d8d0c0';
    g.fillRect(0, by, w, 8);
    const gr = g.createLinearGradient(0, by, 0, h);
    gr.addColorStop(0, 'rgba(60,55,50,0.35)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, by + 8, w, h);
  });
}

// "OPEN" neon: red letters in a blue border (emissive; the dark tube shows by day)
export function openNeon() {
  return canvasTex(
    512,
    220,
    (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      const tube = (draw, color, glow) => {
        g.save();
        g.shadowColor = glow;
        g.shadowBlur = 18;
        g.strokeStyle = color;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.lineWidth = 9;
        draw();
        g.stroke();
        g.restore();
        g.save();
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 3;
        draw();
        g.stroke();
        g.restore();
      };
      tube(
        () => {
          g.beginPath();
          const r = 26;
          g.roundRect(24, 24, w - 48, h - 48, r);
        },
        '#2f7bff',
        '#2f7bff',
      );
      g.font = `400 120px ${FONT.block}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.save();
      g.shadowColor = '#ff2a2a';
      g.shadowBlur = 22;
      g.strokeStyle = '#ff3030';
      g.lineWidth = 8;
      g.strokeText('OPEN', w / 2, h / 2 + 6);
      g.restore();
      g.strokeStyle = 'rgba(255,230,230,0.9)';
      g.lineWidth = 2.5;
      g.strokeText('OPEN', w / 2, h / 2 + 6);
    },
    { clamp: true },
  );
}

// door number plaque
export function plaque(num) {
  return canvasTex(
    128,
    64,
    (g, w, h) => {
      g.fillStyle = '#b89548';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#2a2418';
      g.font = `700 52px ${FONT.cond}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(num), w / 2, h / 2 + 2);
      g.fillStyle = 'rgba(0,0,0,0.15)';
      g.fillRect(0, h - 6, w, 6);
    },
    { clamp: true },
  );
}

// a crumpled paper scrap / flyer on the ground
export function scrap(seed = 1) {
  const r = rnd(seed);
  return canvasTex(
    64,
    64,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = ['#f1eee6', '#e9dfc6', '#f4d44a', '#dfe6ee'][seed % 4];
      g.beginPath();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2,
          rr = 18 + r() * 12;
        g.lineTo(w / 2 + Math.cos(a) * rr, h / 2 + Math.sin(a) * rr);
      }
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.18)';
      g.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.moveTo(w / 2 + (r() - 0.5) * 30, h / 2 + (r() - 0.5) * 30);
        g.lineTo(w / 2 + (r() - 0.5) * 30, h / 2 + (r() - 0.5) * 30);
        g.stroke();
      }
    },
    { clamp: true },
  );
}

// weed tufts: grass blades on transparent background
export function weeds(seed = 1) {
  const r = rnd(seed);
  return canvasTex(
    256,
    128,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const x = w * (0.1 + r() * 0.8),
          len = h * (0.3 + r() * 0.65),
          bend = (r() - 0.5) * 50;
        const c = r();
        g.strokeStyle = c < 0.5 ? '#6f8a3a' : c < 0.8 ? '#8f9a4c' : '#b1a565';
        g.lineWidth = 1.5 + r() * 2.5;
        g.beginPath();
        g.moveTo(x, h);
        g.quadraticCurveTo(x + bend * 0.3, h - len * 0.6, x + bend, h - len);
        g.stroke();
      }
    },
    { clamp: true },
  );
}

// soft puddle mask (alpha) with ragged edge
export function puddleMask(seed = 1) {
  const r = rnd(seed);
  return canvasTex(
    256,
    128,
    (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      for (let i = 0; i < 26; i++) {
        const x = w * (0.2 + r() * 0.6),
          y = h * (0.25 + r() * 0.5),
          rx = 18 + r() * 40,
          ry = 10 + r() * 22;
        g.beginPath();
        g.ellipse(x, y, rx, ry, r() * 0.6, 0, Math.PI * 2);
        g.fill();
      }
      g.filter = 'blur(3px)';
      g.drawImage(g.canvas, 0, 0);
      g.filter = 'none';
    },
    { srgb: false, clamp: true },
  );
}

export function spillTex() {
  return canvasTex(
    128,
    128,
    (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, '#fff');
      gr.addColorStop(0.45, 'rgba(255,255,255,0.45)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    },
    { srgb: false, clamp: true },
  );
}

export { THREE };

// the hosted shop seen through its glass while its interior is not loaded: back wall with the trade painted on it, a
// teller counter under a glass partition, ceiling troffers (o: { wall, band, text, counter })
export function shopCard(o = {}) {
  return canvasTex(
    1024,
    360,
    (g, w, h) => {
      g.fillStyle = o.wall || '#e6e0cc';
      g.fillRect(0, 0, w, h);
      // ceiling and troffers
      g.fillStyle = '#d8d4c6';
      g.fillRect(0, 0, w, h * 0.1);
      for (const x of [0.18, 0.5, 0.82]) {
        g.fillStyle = '#fffdf2';
        g.fillRect(w * x - 70, h * 0.02, 140, h * 0.05);
      }
      // painted trade on the back wall
      g.fillStyle = o.band || '#127a3e';
      g.fillRect(0, h * 0.36, w, h * 0.03);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `400 ${fit(g, o.text || 'PAYDAY LOANS', FONT.block, w * 0.6, h * 0.16)}px ${FONT.block}`;
      g.fillText(o.text || 'PAYDAY LOANS', w / 2, h * 0.24);
      // glass partition (pale) over the counter (dark green laminate), deal trays
      g.fillStyle = 'rgba(200,230,228,0.55)';
      g.fillRect(w * 0.12, h * 0.42, w * 0.86, h * 0.26);
      g.strokeStyle = 'rgba(120,130,130,0.8)';
      g.lineWidth = 3;
      for (let k = 0; k <= 4; k++) {
        g.beginPath();
        g.moveTo(w * (0.12 + 0.215 * k), h * 0.42);
        g.lineTo(w * (0.12 + 0.215 * k), h * 0.68);
        g.stroke();
      }
      g.fillStyle = o.counter || '#245c3c';
      g.fillRect(w * 0.12, h * 0.68, w * 0.86, h * 0.32);
      g.fillStyle = '#d2cec4';
      g.fillRect(w * 0.12, h * 0.67, w * 0.86, h * 0.025);
      // a staff door at the left, waiting chairs
      g.fillStyle = '#8a8478';
      g.fillRect(w * 0.02, h * 0.38, w * 0.08, h * 0.62);
      g.fillStyle = '#2b2f33';
      for (let k = 0; k < 3; k++)
        g.fillRect(w * (0.2 + k * 0.07), h * 0.86, w * 0.05, h * 0.1);
      // floor shadow and a soft vignette
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(0,0,0,0.1)');
      gr.addColorStop(0.5, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.25)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    },
    { clamp: true },
  );
}

// a run of water / rust stain: color rgb, strongest at the top, fading down, ragged sides
export function stainTex(rgb, a0 = 0.7) {
  return canvasTex(
    64,
    256,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const r = rnd(rgb[0] * 7 + rgb[1]);
      for (let k = 0; k < 9; k++) {
        const x = w * (0.2 + r() * 0.6),
          ww = w * (0.08 + r() * 0.25),
          len = h * (0.4 + r() * 0.6);
        const gr = g.createLinearGradient(0, 0, 0, len);
        gr.addColorStop(
          0,
          `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a0 * (0.4 + r() * 0.6)})`,
        );
        gr.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x - ww / 2, 0);
        g.lineTo(x + ww / 2, 0);
        g.lineTo(x + ww * 0.15, len);
        g.lineTo(x - ww * 0.15, len);
        g.fill();
      }
    },
    { clamp: true },
  );
}

// rusted steel (foot plates, post bases)
export function rustTex() {
  return canvasTex(128, 128, (g, w, h) => {
    const r = rnd(77);
    g.fillStyle = '#6e3a1c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      const c = r();
      g.fillStyle =
        c < 0.4
          ? 'rgba(150,80,35,0.5)'
          : c < 0.7
            ? 'rgba(60,30,15,0.5)'
            : 'rgba(45,94,166,0.35)';
      g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6);
    }
  });
}

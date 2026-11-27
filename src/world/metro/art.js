// Southline metro: 2D art drawn on canvases (the made-up transit brand, station name signs, the route map, wayfinding,
// ad posters for made-up brands, the platform edge lettering, the car livery). Everything is drawn at 1-2 K so it stays
// sharp on a 1080p screen from a meter away.
import * as THREE from 'three';

export const COL = {
  cream: '#fff4e3',
  coral: '#ff6b5a',
  pink: '#ff5fa8',
  gold: '#ffd27a',
  ink: '#18122a',
  teal: '#1fb5a8',
};
const SANS = '"Helvetica Neue", Arial, sans-serif';
const BLACK = `"Archivo Black", "DIN Alternate", ${SANS}`;

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function canvasTex(c, o = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (o.repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  // canvases that are redrawn later must keep their CPU copy (src/render/texCpuDrop.v2.js)
  t.userData.keepCpu = true;
  return t;
}

// ---------------------------------------------------------------- the roundel (line logo)
function drawRoundel(g, px) {
  const r = px / 2;
  g.save();
  g.beginPath();
  g.arc(r, r, r * 0.84, 0, Math.PI * 2);
  g.clip();
  const gr = g.createLinearGradient(0, 0, 0, px);
  gr.addColorStop(0, COL.gold);
  gr.addColorStop(0.5, COL.coral);
  gr.addColorStop(1, COL.pink);
  g.fillStyle = gr;
  g.fillRect(0, 0, px, px);
  g.fillStyle = COL.ink;
  for (const [y0, h] of [
    [0.6, 0.035],
    [0.7, 0.05],
    [0.81, 0.065],
  ]) {
    g.fillRect(0, px * y0, px, px * h);
  }
  g.restore();
  g.lineWidth = px * 0.05;
  g.strokeStyle = COL.ink;
  g.beginPath();
  g.arc(r, r, r * 0.9, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = px * 0.03;
  g.strokeStyle = COL.cream;
  g.beginPath();
  g.arc(r, r, r * 0.97, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = COL.cream;
  g.font = `900 ${Math.round(px * 0.62)}px ${BLACK}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('S', r, r * 1.04);
}
let ROUNDEL = null;
export function roundel() {
  if (!ROUNDEL) {
    ROUNDEL = canvas(512, 512);
    drawRoundel(ROUNDEL.getContext('2d'), 512);
  }
  return ROUNDEL;
}

// ---------------------------------------------------------------- station name sign (porcelain enamel panel)
export function drawNameSign(g, w, h, name, sub) {
  g.fillStyle = '#15121d';
  g.fillRect(0, 0, w, h);
  // enamel sheen + a thin cream border inset
  const sh = g.createLinearGradient(0, 0, 0, h);
  sh.addColorStop(0, 'rgba(255,255,255,0.07)');
  sh.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.fillStyle = sh;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,244,227,0.55)';
  g.lineWidth = h * 0.02;
  g.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08);
  const band = g.createLinearGradient(0, 0, w, 0);
  band.addColorStop(0, COL.gold);
  band.addColorStop(0.5, COL.coral);
  band.addColorStop(1, COL.pink);
  g.fillStyle = band;
  g.fillRect(h * 0.04, h * 0.84, w - h * 0.08, h * 0.08);
  g.drawImage(roundel(), h * 0.1, h * 0.1, h * 0.68, h * 0.68);
  g.fillStyle = COL.cream;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.font = `800 ${Math.round(h * 0.42)}px ${BLACK}`;
  g.fillText(name.toUpperCase(), h * 0.92, h * 0.4);
  g.fillStyle = 'rgba(255,244,227,0.7)';
  g.font = `600 ${Math.round(h * 0.15)}px ${SANS}`;
  g.fillText(
    sub ? `SOUTHLINE METRO  ·  ${sub}` : 'SOUTHLINE METRO',
    h * 0.95,
    h * 0.71,
  );
}

// ---------------------------------------------------------------- route map (line diagram with connections)
export function drawRouteMap(g, w, h, stations, here) {
  g.fillStyle = '#f4efe6';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#16131f';
  g.fillRect(0, 0, w, h * 0.18);
  g.drawImage(roundel(), h * 0.025, h * 0.02, h * 0.14, h * 0.14);
  g.fillStyle = COL.cream;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.font = `800 ${Math.round(h * 0.075)}px ${BLACK}`;
  g.fillText('SOUTHLINE METRO', h * 0.2, h * 0.075);
  g.font = `500 ${Math.round(h * 0.04)}px ${SANS}`;
  g.fillStyle = 'rgba(255,244,227,0.7)';
  g.fillText(
    'Line S  ·  Airport  –  South Beach  ·  every 4 minutes, 5 am – 1 am',
    h * 0.2,
    h * 0.135,
  );
  const x0 = w * 0.09,
    x1 = w * 0.91,
    y = h * 0.56;
  const gr = g.createLinearGradient(x0, 0, x1, 0);
  gr.addColorStop(0, COL.gold);
  gr.addColorStop(0.5, COL.coral);
  gr.addColorStop(1, COL.pink);
  g.strokeStyle = gr;
  g.lineWidth = h * 0.05;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, y);
  g.lineTo(x1, y);
  g.stroke();
  const links = {
    airport: '✈ Terminals  ·  Bus 7',
    havana: 'Calle Ocho trolley',
    downtown: 'Bayfront ferry  ·  Bus 3',
    sobe: 'Beach trolley',
  };
  stations.forEach((s, i) => {
    const x = x0 + ((x1 - x0) * i) / (stations.length - 1),
      me = i === here;
    g.fillStyle = '#fff';
    g.strokeStyle = '#16131f';
    g.lineWidth = h * 0.016;
    g.beginPath();
    g.arc(x, y, h * (me ? 0.055 : 0.038), 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#16131f';
    g.textAlign = 'center';
    const up = i % 2 === 1;
    g.font = `${me ? 800 : 700} ${Math.round(h * 0.062)}px ${SANS}`;
    g.fillText(s.name, x, y + (up ? -h * 0.13 : h * 0.13));
    g.font = `500 ${Math.round(h * 0.036)}px ${SANS}`;
    g.fillStyle = '#5c5866';
    g.fillText(links[s.id] || '', x, y + (up ? -h * 0.2 : h * 0.2));
    if (me) {
      g.fillStyle = COL.coral;
      g.font = `800 ${Math.round(h * 0.045)}px ${SANS}`;
      g.fillText('YOU ARE HERE', x, y + (up ? h * 0.12 : -h * 0.12));
    }
  });
  g.fillStyle = '#8a8592';
  g.font = `500 ${Math.round(h * 0.032)}px ${SANS}`;
  g.textAlign = 'left';
  g.fillText(
    'Fare $2.75 on the train  ·  cash or card  ·  southline.metro',
    h * 0.05,
    h * 0.94,
  );
}

// ---------------------------------------------------------------- wayfinding (hanging signs)
export function drawWayfinding(g, w, h, left, right) {
  g.fillStyle = '#121019';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.fillRect(0, 0, w, h * 0.5);
  g.fillStyle = COL.gold;
  g.fillRect(0, h - h * 0.07, w, h * 0.07);
  const half = (txt, x0, x1, arrow, align) => {
    if (!txt) return;
    g.fillStyle = COL.cream;
    g.textBaseline = 'middle';
    g.font = `800 ${Math.round(h * 0.42)}px ${SANS}`;
    const ax = align === 'left' ? x0 + h * 0.45 : x1 - h * 0.45;
    g.textAlign = 'center';
    g.fillText(arrow, ax, h * 0.47);
    g.font = `700 ${Math.round(h * 0.3)}px ${SANS}`;
    g.textAlign = align;
    g.fillText(txt, align === 'left' ? x0 + h * 0.95 : x1 - h * 0.95, h * 0.47);
  };
  if (left) half(left.txt, 0, w / 2, left.arrow, 'left');
  if (right) half(right.txt, w / 2, w, right.arrow, 'right');
}

export function drawExit(g, w, h) {
  g.fillStyle = '#0d3b2a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.fillRect(0, 0, w, h * 0.5);
  g.fillStyle = '#eafff3';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.font = `800 ${Math.round(h * 0.5)}px ${SANS}`;
  g.fillText('↑  EXIT', h * 0.3, h * 0.52);
  g.font = `600 ${Math.round(h * 0.3)}px ${SANS}`;
  g.fillStyle = 'rgba(234,255,243,0.75)';
  g.textAlign = 'right';
  g.fillText('Street  ·  Elevator', w - h * 0.3, h * 0.54);
}

// ---------------------------------------------------------------- platform edge lettering (on the coping strip)
export function drawEdgeText(g, w, h) {
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.fillRect(0, 0, w, h * 0.14);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  const n = 3;
  for (let i = 0; i < n; i++) {
    const cx = ((i + 0.5) * w) / n;
    g.drawImage(roundel(), cx - h * 1.45, h * 0.22, h * 0.62, h * 0.62);
    g.fillStyle = 'rgba(24,18,42,0.88)';
    g.font = `900 ${Math.round(h * 0.42)}px ${SANS}`;
    g.fillText('MIND THE GAP', cx + h * 0.55, h * 0.56);
  }
}

// ---------------------------------------------------------------- ad posters (made-up brands)
const ADS = [
  {
    brand: 'MANGO BREEZE',
    line: 'Sun in a can.',
    sub: 'Sparkling mango soda · zero guilt',
    bg: ['#ffb347', '#ff6b5a'],
    fg: '#fff8ec',
    shape: 'can',
  },
  {
    brand: 'Coral Key Bank',
    line: 'Banking that floats.',
    sub: 'Open an account in 4 minutes. Member CKB.',
    bg: ['#0f4c5c', '#1fb5a8'],
    fg: '#f2fffd',
    shape: 'card',
  },
  {
    brand: 'flamingo air',
    line: 'Miami to everywhere.',
    sub: 'Nonstop to 40 cities from $59',
    bg: ['#ff5fa8', '#ffd27a'],
    fg: '#2a0f22',
    shape: 'plane',
  },
  {
    brand: 'PALMETTO MOBILE',
    line: '5G that keeps up.',
    sub: 'Unlimited for $35/mo. Taxes extra, vibes included.',
    bg: ['#1b1440', '#6b48ff'],
    fg: '#ffffff',
    shape: 'phone',
  },
  {
    brand: 'NeonSol',
    line: 'SPF 50. Zero excuses.',
    sub: 'Reef-safe sunscreen · at every drugstore',
    bg: ['#fff1b8', '#ffcf5a'],
    fg: '#3a2400',
    shape: 'sun',
  },
  {
    brand: 'BISCAYNE BITES',
    line: 'Cuban toast, 24/7.',
    sub: 'Order in the app · free delivery over $15',
    bg: ['#2b1a12', '#8a3b1f'],
    fg: '#ffe7c7',
    shape: 'cup',
  },
  {
    brand: 'Tidewater Insurance',
    line: 'Hurricane season? Handled.',
    sub: 'Quotes in 60 seconds · 1-800-TIDEWTR',
    bg: ['#e8eef3', '#a9c4d6'],
    fg: '#0d2b45',
    shape: 'wave',
  },
  {
    brand: 'LUMEN FITNESS',
    line: 'Sweat like you mean it.',
    sub: 'First month free · 12 clubs in Miami',
    bg: ['#111111', '#2d2d2d'],
    fg: '#d7ff3a',
    shape: 'bolt',
  },
];
export const AD_COUNT = ADS.length;

function drawAdShape(g, w, h, shape, fg) {
  const cx = w * 0.5,
    cy = h * 0.47;
  g.save();
  g.fillStyle = fg;
  g.strokeStyle = fg;
  g.globalAlpha = 0.92;
  if (shape === 'can') {
    g.globalAlpha = 1;
    const gw = w * 0.32,
      gh = h * 0.36;
    const gr = g.createLinearGradient(cx - gw / 2, 0, cx + gw / 2, 0);
    gr.addColorStop(0, '#d9d9d9');
    gr.addColorStop(0.35, '#ffffff');
    gr.addColorStop(1, '#9a9a9a');
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(cx - gw / 2, cy - gh / 2, gw, gh, w * 0.04);
    g.fill();
    g.fillStyle = '#ff6b5a';
    g.fillRect(cx - gw / 2, cy - gh * 0.18, gw, gh * 0.36);
    g.fillStyle = '#fff8ec';
    g.font = `900 ${Math.round(w * 0.05)}px ${BLACK}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('MANGO', cx, cy - gh * 0.04);
    g.fillText('BREEZE', cx, cy + gh * 0.1);
  } else if (shape === 'sun') {
    g.beginPath();
    g.arc(cx, cy, w * 0.17, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = w * 0.025;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * w * 0.22, cy + Math.sin(a) * w * 0.22);
      g.lineTo(cx + Math.cos(a) * w * 0.3, cy + Math.sin(a) * w * 0.3);
      g.stroke();
    }
  } else if (shape === 'plane') {
    g.translate(cx, cy);
    g.rotate(-0.4);
    g.beginPath();
    g.ellipse(0, 0, w * 0.32, w * 0.045, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(-w * 0.04, 0);
    g.lineTo(-w * 0.12, -w * 0.24);
    g.lineTo(w * 0.04, 0);
    g.lineTo(-w * 0.12, w * 0.24);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(-w * 0.26, 0);
    g.lineTo(-w * 0.31, -w * 0.09);
    g.lineTo(-w * 0.22, 0);
    g.closePath();
    g.fill();
  } else if (shape === 'phone') {
    g.lineWidth = w * 0.02;
    g.beginPath();
    g.roundRect(cx - w * 0.14, cy - h * 0.2, w * 0.28, h * 0.4, w * 0.04);
    g.stroke();
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(
        cx,
        cy + h * 0.06,
        w * (0.05 + i * 0.05),
        Math.PI * 1.2,
        Math.PI * 1.8,
      );
      g.stroke();
    }
  } else if (shape === 'card') {
    g.beginPath();
    g.roundRect(cx - w * 0.28, cy - w * 0.17, w * 0.56, w * 0.34, w * 0.03);
    g.fill();
    g.fillStyle = '#0f4c5c';
    g.fillRect(cx - w * 0.22, cy - w * 0.06, w * 0.1, w * 0.07);
    g.font = `700 ${Math.round(w * 0.035)}px ${SANS}`;
    g.textAlign = 'left';
    g.fillText('4417  2088  5512  0042', cx - w * 0.22, cy + w * 0.08);
  } else if (shape === 'cup') {
    g.beginPath();
    g.moveTo(cx - w * 0.15, cy - h * 0.12);
    g.lineTo(cx + w * 0.15, cy - h * 0.12);
    g.lineTo(cx + w * 0.11, cy + h * 0.14);
    g.lineTo(cx - w * 0.11, cy + h * 0.14);
    g.closePath();
    g.fill();
    g.lineWidth = w * 0.015;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      const x = cx - w * 0.06 + i * w * 0.06;
      g.moveTo(x, cy - h * 0.16);
      g.bezierCurveTo(
        x - w * 0.03,
        cy - h * 0.2,
        x + w * 0.03,
        cy - h * 0.23,
        x,
        cy - h * 0.27,
      );
      g.stroke();
    }
  } else if (shape === 'wave') {
    g.lineWidth = w * 0.03;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const x = w * 0.15 + (i / 40) * w * 0.7;
        const y = cy + k * h * 0.06 + Math.sin(i * 0.5 + k) * h * 0.025;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
  } else if (shape === 'bolt') {
    g.beginPath();
    g.moveTo(cx + w * 0.05, cy - h * 0.22);
    g.lineTo(cx - w * 0.12, cy + h * 0.02);
    g.lineTo(cx, cy + h * 0.02);
    g.lineTo(cx - w * 0.06, cy + h * 0.22);
    g.lineTo(cx + w * 0.14, cy - h * 0.04);
    g.lineTo(cx + w * 0.02, cy - h * 0.04);
    g.closePath();
    g.fill();
  }
  g.restore();
}

export function drawAd(g, w, h, k) {
  const a = ADS[((k % ADS.length) + ADS.length) % ADS.length];
  const gr = g.createLinearGradient(0, 0, w * 0.4, h);
  gr.addColorStop(0, a.bg[0]);
  gr.addColorStop(1, a.bg[1]);
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  // soft print grain so a poster under glass does not look like flat vector art
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.035)`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  drawAdShape(g, w, h, a.shape, a.fg);
  g.fillStyle = a.fg;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.font = `900 ${Math.round(w * 0.1)}px ${BLACK}`;
  wrapText(g, a.line, w * 0.08, h * 0.13, w * 0.84, w * 0.11);
  g.font = `600 ${Math.round(w * 0.038)}px ${SANS}`;
  g.globalAlpha = 0.85;
  wrapText(g, a.sub, w * 0.08, h * 0.83, w * 0.84, w * 0.05);
  g.globalAlpha = 1;
  g.font = `900 ${Math.round(w * 0.07)}px ${BLACK}`;
  g.fillText(a.brand, w * 0.08, h * 0.94);
}

function wrapText(g, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  for (const word of words) {
    const t = line ? line + ' ' + word : word;
    if (g.measureText(t).width > maxW && line) {
      g.fillText(line, x, y);
      line = word;
      y += lh;
    } else line = t;
  }
  if (line) g.fillText(line, x, y);
}

// ---------------------------------------------------------------- train livery (side stripe) and car number
export function drawLivery(g, w, h) {
  g.clearRect(0, 0, w, h);
  const bands = [
    [0.0, 0.22, COL.gold],
    [0.3, 0.24, COL.coral],
    [0.62, 0.38, COL.pink],
  ];
  for (const [y, hh, c] of bands) {
    g.fillStyle = c;
    g.fillRect(0, y * h, w, hh * h);
  }
}

export function drawCarBadge(g, w, h, num) {
  g.clearRect(0, 0, w, h);
  g.drawImage(roundel(), 0, 0, h, h);
  g.fillStyle = COL.ink;
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(h * 0.56)}px ${BLACK}`;
  g.fillText('SOUTHLINE', h * 1.12, h * 0.52);
  g.font = `700 ${Math.round(h * 0.44)}px ${SANS}`;
  g.textAlign = 'right';
  g.fillText(String(num), w - h * 0.1, h * 0.54);
}

// in-car line strip over the doors (the next stop lights up)
export function drawCarLineStrip(g, w, h, stations, next) {
  g.fillStyle = '#16131f';
  g.fillRect(0, 0, w, h);
  const x0 = w * 0.08,
    x1 = w * 0.92,
    y = h * 0.58;
  g.strokeStyle = COL.coral;
  g.lineWidth = h * 0.08;
  g.beginPath();
  g.moveTo(x0, y);
  g.lineTo(x1, y);
  g.stroke();
  stations.forEach((s, i) => {
    const x = x0 + ((x1 - x0) * i) / (stations.length - 1);
    g.fillStyle = i === next ? COL.gold : '#fff';
    g.beginPath();
    g.arc(x, y, h * (i === next ? 0.14 : 0.1), 0, Math.PI * 2);
    g.fill();
    g.fillStyle = i === next ? COL.gold : COL.cream;
    g.font = `${i === next ? 800 : 600} ${Math.round(h * 0.2)}px ${SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s.name, x, h * 0.24);
  });
}

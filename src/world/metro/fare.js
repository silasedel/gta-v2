// Southline metro: paying to ride. In each station's concourse (station.js CONC):
// - two ticket vending machines on the unpaid side: walk up, [E], a full-screen machine UI (single ride, day pass,
//   30-day pass, annual pass), pay cash or card, the ticket prints (bar, sound) and drops into the tray, then into the
//   inventory. Passes are kept with their expiry in game minutes (game.save slice 'metroFare').
// - a bank of four tripod turnstiles: walk up with a valid ticket and it scans (beep, green light), the arm turns with
//   you and a single ride is used up; without one the light goes red and the arm (a real collider) stops you. Leaving
//   the paid side is free. [Space] at a locked turnstile vaults it.
// - one or two station guards (guards.js) watch the turnstiles.
// The turnstile bank and the machine are code-built until the user's models arrive (docs/v2/briefs/WANTED_FROM_USER.md).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { stationMats, CONC, TURN_X, CORR_Y, SHAFT_TOP } from './station.js';
import { HALL, PLAT_Y } from './line.js';
import { metroMaterial, hdSet, fromGltf } from './mat.js';
import { canvas, canvasTex, roundel } from './art.js';
import { help } from '../../jobs/kit.js';
import { poseMove, MOVE_ANIM } from './moves.js';
import { buildGateLine } from './gates.js';
import { planFor } from './stationPlans.js';

export const TICKETS = [
  {
    id: 'southline_single',
    kind: 'single',
    name: 'Single Ride',
    price: 3,
    minutes: 0,
    line: 'One trip',
  },
  {
    id: 'southline_day',
    kind: 'day',
    name: 'Day Pass',
    price: 10,
    minutes: 1440,
    line: 'Unlimited rides, 24 h',
  },
  {
    id: 'southline_30',
    kind: 'month',
    name: '30-Day Pass',
    price: 60,
    minutes: 30 * 1440,
    line: 'Unlimited rides, 30 days',
  },
  {
    id: 'southline_year',
    kind: 'year',
    name: 'Annual Pass',
    price: 450,
    minutes: 365 * 1440,
    line: 'Unlimited rides, 365 days',
  },
];
// ticket machines on the north wall, unpaid side, facing -z
// (the user's train ticket machine model: 1.86 m tall, ~0.6 x 0.77 m, its back to the wall)
export const TVM = { h: 1.86, w: 0.77, d: 0.6 };

const fmt$ = (n) => '$' + n.toFixed(2);
// library dome cameras on the ceilings (station frame): concourse, then along the platform
const DOME_CAMS = [
  [79.4, SHAFT_TOP, 6.4],
  [84.0, SHAFT_TOP, 12.8],
  [-45, HALL.top, 9.0],
  [-5, HALL.top, 9.0],
  [35, HALL.top, 9.0],
];

// ---------------------------------------------------------------- library models (public/assets/metro/lib)
const LIB = new Map();
function libModel(name) {
  if (!LIB.has(name)) {
    const base = (import.meta.env && import.meta.env.BASE_URL) || '/';
    LIB.set(
      name,
      new GLTFLoader()
        .loadAsync(base + 'assets/metro/lib/' + name + '.glb')
        .then((g) => g.scene)
        .catch((e) => {
          console.warn('[metro] library model', name, e);
          return null;
        }),
    );
  }
  return LIB.get(name);
}
// a copy scaled to fit a box (x, y, z sizes in metres, keeping proportions), its base at y = 0 and centred in x / z
const _bb = new THREE.Box3(),
  _bs = new THREE.Vector3(),
  _bc = new THREE.Vector3();
function fitted(src, sx, sy, sz, rotY = 0) {
  const holder = new THREE.Group();
  const o = src.clone(true);
  o.rotation.y = rotY;
  holder.add(o);
  holder.updateMatrixWorld(true);
  _bb.setFromObject(o);
  _bb.getSize(_bs);
  const k = Math.min(sx / _bs.x, sy / _bs.y, sz / _bs.z);
  o.scale.multiplyScalar(k);
  holder.updateMatrixWorld(true);
  _bb.setFromObject(o);
  _bb.getCenter(_bc);
  o.position.x -= _bc.x;
  o.position.z -= _bc.z;
  o.position.y -= _bb.min.y;
  o.traverse((m) => {
    if (m.isMesh) {
      // lit by the station rig like everything else down here (mat.js), not by the sun above the street
      const conv = (mt) =>
        mt.userData.metroConv || (mt.userData.metroConv = fromGltf(mt));
      m.material = Array.isArray(m.material)
        ? m.material.map(conv)
        : conv(m.material);
      m.castShadow = false;
      m.receiveShadow = false;
      m.renderOrder = 12;
    }
  });
  return holder;
}

// ---------------------------------------------------------------- materials / textures
let MAT = null;
function fareMats() {
  if (MAT) return MAT;
  const M = stationMats();
  // brushed stainless: fine horizontal streaks for the roughness / color variation
  const c = canvas(512, 512);
  const g = c.getContext('2d');
  g.fillStyle = '#b9bcc0';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const y = Math.random() * 512;
    const v = 160 + Math.floor(Math.random() * 80);
    g.strokeStyle = `rgba(${v},${v + 2},${v + 5},${0.08 + Math.random() * 0.18})`;
    g.lineWidth = Math.random() < 0.9 ? 0.6 : 1.4;
    g.beginPath();
    const x0 = Math.random() * 512;
    g.moveTo(x0, y);
    g.lineTo(x0 + 60 + Math.random() * 300, y + (Math.random() - 0.5) * 0.8);
    g.stroke();
  }
  const brushed = canvasTex(c);
  brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping;
  // stainless: the station's 2K brushed-steel scan (colour, normal, roughness), a fine grain across the cabinets
  // (the textures are the station's cached ones: shared as they are, same repeat)
  const hd = hdSet('steel');
  // kick plates: dark stainless, scuffed by shoes and greyed by mop water along the floor
  const kc = canvas(512, 128);
  {
    const kg = kc.getContext('2d');
    kg.fillStyle = '#3a3c40';
    kg.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 900; i++) {
      const v = 70 + Math.floor(Math.random() * 60);
      kg.strokeStyle = `rgba(${v},${v},${v + 4},0.25)`;
      kg.beginPath();
      const x0 = Math.random() * 512,
        y0 = Math.random() * 128;
      kg.moveTo(x0, y0);
      kg.lineTo(x0 + 20 + Math.random() * 120, y0 + (Math.random() - 0.5));
      kg.stroke();
    }
    const gr = kg.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(20,18,15,0)');
    gr.addColorStop(0.65, 'rgba(26,23,19,0.35)');
    gr.addColorStop(1, 'rgba(30,26,20,0.75)');
    kg.fillStyle = gr;
    kg.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 60; i++) {
      kg.fillStyle = `rgba(15,14,12,${0.15 + Math.random() * 0.3})`;
      kg.beginPath();
      kg.ellipse(
        Math.random() * 512,
        70 + Math.random() * 50,
        6 + Math.random() * 22,
        2 + Math.random() * 5,
        0,
        0,
        7,
      );
      kg.fill();
    }
  }
  const kickTex = canvasTex(kc);
  MAT = {
    steel: metroMaterial({
      map: hd.map || brushed,
      normalMap: hd.normalMap || null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: hd.roughnessMap || brushed,
      color: 0xe4e7ea,
      roughness: 0.75,
      metalness: 0.92,
      envMapIntensity: 1.25,
    }),
    kick: metroMaterial({
      map: kickTex,
      roughness: 0.6,
      metalness: 0.75,
      envMapIntensity: 0.8,
    }),
    chrome: metroMaterial({
      color: 0xf2f4f6,
      roughness: 0.12,
      metalness: 1,
      envMapIntensity: 1.6,
    }),
    anchor: metroMaterial({
      map: hd.map || brushed,
      normalMap: hd.normalMap || null,
      color: 0x55585e,
      roughness: 0.85,
      metalness: 0.8,
    }),
    darkSteel: metroMaterial({
      color: 0x24262b,
      roughness: 0.45,
      metalness: 0.7,
    }),
    rubber: metroMaterial({ color: 0x111214, roughness: 0.9, metalness: 0 }),
    coral: metroMaterial({ color: 0xff6b5a, roughness: 0.45, metalness: 0.1 }),
    glass: M.glass,
    black: M.black,
    ledIdle: new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.75, 0.8, 0.9),
      fog: false,
    }),
    ledOk: new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.25, 2.4, 0.6),
      fog: false,
    }),
    ledNo: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.6, 0.2, 0.15),
      fog: false,
    }),
    paper: metroMaterial({ color: 0xf4efe2, roughness: 0.8 }),
  };
  for (const m of Object.values(MAT)) m.userData.shared = true;
  return MAT;
}

function rbox(w, h, d, r = 0.04) {
  return new RoundedBoxGeometry(
    w,
    h,
    d,
    3,
    Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001),
  );
}

// ---------------------------------------------------------------- the turnstile bank (station frame)
// ---------------------------------------------------------------- the ticket machine (station frame)
function drawMachineScreen(g, w, h, msg) {
  g.fillStyle = '#0d1420';
  g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, 0, h * 0.28);
  gr.addColorStop(0, '#ff6b5a');
  gr.addColorStop(1, '#ff5fa8');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h * 0.24);
  g.drawImage(roundel(), w * 0.04, h * 0.03, h * 0.18, h * 0.18);
  g.fillStyle = '#18122a';
  g.font = `900 ${Math.round(h * 0.1)}px "Archivo Black", Arial`;
  g.textBaseline = 'middle';
  g.fillText('SOUTHLINE', w * 0.04 + h * 0.22, h * 0.12);
  g.fillStyle = '#eef2f6';
  g.font = `700 ${Math.round(h * 0.075)}px Arial`;
  g.fillText(msg || 'Tickets & Passes', w * 0.06, h * 0.36);
  g.font = `500 ${Math.round(h * 0.055)}px Arial`;
  const rows = TICKETS.map((t) => [t.name, fmt$(t.price)]);
  rows.forEach(([a, b], i) => {
    const y = h * (0.5 + i * 0.11);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(w * 0.05, y - h * 0.045, w * 0.9, h * 0.09);
    g.fillStyle = '#eef2f6';
    g.fillText(a, w * 0.08, y);
    g.textAlign = 'right';
    g.fillStyle = '#ffd27a';
    g.fillText(b, w * 0.92, y);
    g.textAlign = 'left';
  });
  g.fillStyle = '#9fb0c2';
  g.font = `500 ${Math.round(h * 0.045)}px Arial`;
  g.fillText(
    'Touch to start  ·  Cash  ·  Card  ·  Contactless',
    w * 0.06,
    h * 0.95,
  );
}

// the ticket machine: the user's model (public/assets/metro/lib/ticket_machine.glb, from
// Models/_Inbox/models_nov20/train-ticket-machine.zip; Southline screen painted over the source's, emissive screen)
// with a cheaper LOD past 12 m and a contact shadow on the floor. The code-built machine below stays as the fallback.
let SHADOW_TEX = null;
function contactShadow(w, d) {
  if (!SHADOW_TEX) {
    const c = canvas(128, 128);
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    rg.addColorStop(0, 'rgba(0,0,0,0.75)');
    rg.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
    SHADOW_TEX = canvasTex(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: SHADOW_TEX,
      transparent: true,
      depthWrite: false,
      color: 0x000000,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  m.material.alphaMap = SHADOW_TEX;
  m.position.y = 0.004;
  m.renderOrder = 11;
  return m;
}
// a paper OUT OF ORDER sign taped over a machine's screen
let OOO_TEX = null;
function outOfOrderSign() {
  if (!OOO_TEX) {
    const c = canvas(512, 384);
    const g = c.getContext('2d');
    g.fillStyle = '#f3efe2';
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = 'rgba(120,110,80,0.18)';
    for (let k = 0; k < 40; k++)
      g.fillRect(Math.random() * 512, Math.random() * 384, 30, 2);
    g.fillStyle = '#b3221c';
    g.font = '900 78px "Arial Black", Arial';
    g.textAlign = 'center';
    g.fillText('OUT OF', 256, 150);
    g.fillText('ORDER', 256, 240);
    g.fillStyle = '#333';
    g.font = 'italic 30px Arial';
    g.fillText('use the other machine - sorry', 256, 320);
    // tape across the corners
    g.fillStyle = 'rgba(230,220,170,0.85)';
    for (const [x, y, r] of [
      [40, 30, -0.6],
      [470, 30, 0.6],
      [40, 350, 0.6],
      [470, 350, -0.6],
    ]) {
      g.save();
      g.translate(x, y);
      g.rotate(r);
      g.fillRect(-60, -14, 120, 28);
      g.restore();
    }
    OOO_TEX = canvasTex(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.31),
    metroMaterial({ map: OOO_TEX, roughness: 0.9 }),
  );
  m.position.set(0, 1.48, TVM.d / 2 + 0.035);
  m.rotation.set(-0.08, 0, 0.04);
  m.renderOrder = 13;
  return m;
}
function buildMachine(group, m) {
  const root = new THREE.Group();
  root.position.set(m.x, CORR_Y, m.z);
  root.rotation.y = m.rot ?? Math.PI; // its front faces into the concourse
  group.add(root);
  root.add(contactShadow(TVM.w * 1.6, TVM.d * 1.5));
  if (m.broken) root.add(outOfOrderSign());
  const out = {
    ...m,
    root,
    broken: !!m.broken,
    screenCanvas: canvas(8, 8),
    screenTex: null,
    ticket: null,
    trayLed: null,
    printT: 0,
  };
  Promise.all([
    libModel('ticket_machine'),
    libModel('ticket_machine_lod1'),
  ]).then(([hi, lo]) => {
    if (!hi) {
      Object.assign(out, buildMachineCode(group, m));
      root.removeFromParent();
      return;
    }
    const lod = new THREE.LOD();
    lod.addLevel(fitted(hi, 5, TVM.h, 5, Math.PI / 2), 0); // the model's front is its -x
    if (lo) lod.addLevel(fitted(lo, 5, TVM.h, 5, Math.PI / 2), 12);
    lod.name = 'metro-ticket-machine';
    root.add(lod);
    // the printed ticket slides out of the tray
    const ticket = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.002, 0.054),
      fareMats().paper,
    );
    ticket.position.set(0, 0.82, TVM.d / 2 - 0.02);
    ticket.visible = false;
    root.add(ticket);
    out.ticket = ticket;
  });
  return out;
}
function buildMachineCode(group, m) {
  const X = fareMats();
  const root = new THREE.Group();
  root.position.set(m.x, CORR_Y, m.z);
  root.rotation.y = Math.PI; // faces -z (into the concourse)
  group.add(root);
  // body: rounded cabinet on a plinth, a dark recessed face, a lit header
  const body = new THREE.Mesh(rbox(1.0, 1.78, 0.5, 0.07), X.steel);
  body.position.set(0, 0.95, 0);
  const plinth = new THREE.Mesh(rbox(0.96, 0.08, 0.46, 0.02), X.rubber);
  plinth.position.set(0, 0.04, 0);
  const face = new THREE.Mesh(rbox(0.86, 1.4, 0.04, 0.03), X.darkSteel);
  face.position.set(0, 1.02, 0.25);
  const hc = canvas(512, 96);
  {
    const g = hc.getContext('2d');
    g.fillStyle = '#ff6b5a';
    g.fillRect(0, 0, 512, 96);
    g.drawImage(roundel(), 12, 8, 80, 80);
    g.fillStyle = '#fff4e3';
    g.font = '900 54px "Archivo Black", Arial';
    g.textBaseline = 'middle';
    g.fillText('TICKETS', 112, 50);
  }
  const header = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.16),
    new THREE.MeshBasicMaterial({
      map: canvasTex(hc),
      color: new THREE.Color(1.5, 1.5, 1.5),
    }),
  );
  header.position.set(0, 1.74, 0.252);
  // touch screen (canvas, redrawn while printing)
  const sc = canvas(512, 384);
  drawMachineScreen(sc.getContext('2d'), 512, 384);
  const st = canvasTex(sc);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.465),
    new THREE.MeshBasicMaterial({
      map: st,
      color: new THREE.Color(1.35, 1.35, 1.35),
    }),
  );
  screen.position.set(0, 1.3, 0.273);
  screen.rotation.x = -0.12;
  const bezel = new THREE.Mesh(rbox(0.7, 0.54, 0.03, 0.02), X.black);
  bezel.position.set(0, 1.3, 0.262);
  bezel.rotation.x = -0.12;
  // card reader, coin slot, note slot, the ticket tray with its light
  const card = new THREE.Mesh(rbox(0.16, 0.12, 0.05, 0.015), X.black);
  card.position.set(-0.25, 0.92, 0.28);
  const cardLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.008, 0.01),
    X.ledOk,
  );
  cardLed.position.set(-0.25, 0.99, 0.302);
  const coin = new THREE.Mesh(rbox(0.12, 0.08, 0.04, 0.01), X.darkSteel);
  coin.position.set(0.05, 0.93, 0.275);
  const coinSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.05, 0.01),
    X.black,
  );
  coinSlot.position.set(0.05, 0.93, 0.297);
  const note = new THREE.Mesh(rbox(0.2, 0.06, 0.04, 0.01), X.darkSteel);
  note.position.set(0.26, 0.93, 0.275);
  const noteSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.006, 0.01),
    X.black,
  );
  noteSlot.position.set(0.26, 0.93, 0.297);
  const tray = new THREE.Mesh(rbox(0.36, 0.16, 0.08, 0.02), X.black);
  tray.position.set(0, 0.6, 0.27);
  const trayLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.01, 0.01),
    X.ledIdle,
  );
  trayLed.position.set(0, 0.69, 0.312);
  // the printed ticket (hidden until a sale), slides out of the tray
  const ticket = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, 0.002, 0.054),
    X.paper,
  );
  ticket.position.set(0, 0.6, 0.2);
  ticket.visible = false;
  root.add(
    body,
    plinth,
    face,
    header,
    bezel,
    screen,
    card,
    cardLed,
    coin,
    coinSlot,
    note,
  );
  // the screen's glow on the dark face (additive, soft edge)
  const gc = canvas(256, 192);
  {
    const g = gc.getContext('2d');
    const rg = g.createRadialGradient(128, 96, 30, 128, 96, 128);
    rg.addColorStop(0, 'rgba(120,170,255,0.55)');
    rg.addColorStop(1, 'rgba(120,170,255,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 256, 192);
  }
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.66),
    new THREE.MeshBasicMaterial({
      map: canvasTex(gc),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.position.set(0, 1.3, 0.268);
  glow.rotation.x = -0.12;
  glow.renderOrder = 13;
  const kick = new THREE.Mesh(rbox(0.98, 0.16, 0.06, 0.02), X.kick);
  kick.position.set(0, 0.17, 0.23);
  const plate = new THREE.Mesh(rbox(1.1, 0.012, 0.6, 0.004), X.anchor);
  plate.position.set(0, 0.006, 0);
  root.add(noteSlot, tray, trayLed, ticket, glow, kick, plate);
  return {
    ...m,
    root,
    screenCanvas: sc,
    screenTex: st,
    ticket,
    trayLed,
    printT: 0,
  };
}

// ---------------------------------------------------------------- the module
export function createFare(game, metro) {
  const P = game.player;
  const F = {
    singles: 0,
    pass: null,
    stats: { scans: 0, sold: 0, vaults: 0, denied: 0 },
  };
  const stations = new Map(); // i -> { lanes, machines, body }
  game.metroFare = F;

  // items (the inventory shows what you carry); the fare state is the truth for the gates
  try {
    for (const t of TICKETS) {
      if (game.items?.has?.(t.id)) continue;
      game.items?.define?.({
        id: t.id,
        name: 'Southline ' + t.name,
        category: 'ticket',
        price: t.price,
        weight: 0.002,
        size: 1,
        stack: t.kind === 'single' ? 20 : 1,
        use: null,
      });
    }
  } catch (e) {
    console.warn('[metro] ticket items', e);
  }
  try {
    game.save?.register?.('metroFare', {
      version: 1,
      save: () => ({ singles: F.singles, pass: F.pass }),
      load(d) {
        F.singles = d?.singles | 0;
        F.pass = d?.pass || null;
      },
    });
  } catch (e) {
    /* tools without the save system */
  }

  const nowMin = () => game.time?.now ?? (performance.now() / 1000) * 10;
  function passValid() {
    return !!F.pass && nowMin() < F.pass.until;
  }
  function validTicket() {
    if (passValid()) return 'pass';
    if (F.singles > 0) return 'single';
    return null;
  }
  function useSingle() {
    F.singles = Math.max(0, F.singles - 1);
    try {
      game.inventory?.remove?.('southline_single', 1);
    } catch (e) {
      /* */
    }
  }

  // ---- sounds (tiny synth: no asset needed)
  let actx = null;
  const muted = () => /[?&]mute=1\b/.test(location.search) || game.audio?.muted;
  function tone(seq) {
    if (muted()) return;
    try {
      actx =
        actx ||
        game.audio?.ctx ||
        new (window.AudioContext || window.webkitAudioContext)();
      let t = actx.currentTime + 0.01;
      for (const [f, d, type = 'square', v = 0.05] of seq) {
        const o = actx.createOscillator(),
          gn = actx.createGain();
        o.type = type;
        o.frequency.value = f;
        gn.gain.setValueAtTime(v, t);
        gn.gain.exponentialRampToValueAtTime(0.0005, t + d);
        o.connect(gn).connect(actx.destination);
        o.start(t);
        o.stop(t + d + 0.02);
        t += d * 0.9;
      }
    } catch (e) {
      /* no audio */
    }
  }
  const SND = {
    ok: () =>
      tone([
        [1568, 0.09],
        [2093, 0.12],
      ]),
    no: () => tone([[220, 0.32, 'sawtooth', 0.04]]),
    key: () => tone([[1200, 0.04, 'sine', 0.04]]),
    print: () =>
      tone(
        Array.from({ length: 10 }, (_, i) => [
          i % 2 ? 300 : 260,
          0.07,
          'sawtooth',
          0.018,
        ]).concat([[1760, 0.1, 'sine', 0.05]]),
      ),
    clunk: () => tone([[90, 0.12, 'triangle', 0.08]]),
  };
  F.sound = SND;

  // ---- per station
  function attach(i, group, body) {
    const { RAPIER, world } = game;
    const plan = planFor(metro.S.stations[i]?.id);
    const addBox = (cx, cy, cz, hx, hy, hz) => {
      const c = world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz),
        body,
      );
      metro.handles.add(c.handle);
    };
    const st = { lanes: [], machines: [], body, plan, gates: null };
    stations.set(i, st);
    // the gate line (asset kit turnstiles, per-station layout): lanes appear when the models are in
    buildGateLine(game, group, body, metro.handles, plan).then((g) => {
      st.gates = g;
      st.lanes = g.lanes;
    });
    libModel('dome_cam').then((src) => {
      if (!src) return;
      for (const [x, y, z] of DOME_CAMS) {
        const c = fitted(src, 0.26, 0.16, 0.26);
        _bb.setFromObject(c);
        c.position.set(x, y - (_bb.max.y - _bb.min.y) - 0.02, z);
        c.name = 'metro-dome-cam';
        group.add(c);
      }
    });
    for (const m of plan.machines) {
      const rot = m.face === 'n' ? Math.PI : m.face === 's' ? 0 : -Math.PI / 2;
      const mm = buildMachine(group, { ...m, rot });
      st.machines.push(mm);
      const along = m.face === 'e';
      addBox(
        m.x,
        CORR_Y + TVM.h / 2,
        m.z,
        along ? TVM.d / 2 : TVM.w / 2,
        TVM.h / 2,
        along ? TVM.w / 2 : TVM.d / 2,
      );
    }
  }

  // ---- the player in the station frame
  const _v = new THREE.Vector3();
  function local(i, p) {
    return _v.copy(p).applyMatrix4(metro.frames()[i].inv);
  }
  function playerLocal(i) {
    const t = P.body.translation();
    const c = P.capsule?.center ?? 0.9;
    return local(i, { x: t.x, y: t.y - c, z: t.z });
  }
  // the lane the player is in front of / in, and where he is in its frame (u: + = unpaid side)
  function laneAt(st, x, z) {
    if (!st.gates) return null;
    const q = st.gates.toLine(x, z);
    if (Math.abs(q.u) > 1.3) return null;
    for (const L of st.lanes)
      if (Math.abs(q.v - L.v) < L.half + 0.06) return { L, u: q.u };
    return null;
  }

  // ---- turnstiles: per physics step for the station the player is in
  let lastSpace = false;
  function fixed(h) {
    const i = metro.S.playerStation;
    for (const [k, st] of stations) {
      for (const L of st.lanes) stepLane(L, h, k === i ? st : null, st);
    }
    if (i < 0 || !stations.has(i) || !P.body || P.state?.inVehicle) return;
    const st = stations.get(i);
    const p = playerLocal(i);
    const y = p.y;
    if (Math.abs(y - CORR_Y) > 0.6) return;
    const hit = laneAt(st, p.x, p.z);
    if (!hit) {
      if (scanHelp) {
        scanHelp = false;
        help(game, 'metroFare', null);
      }
      return;
    }
    const L = hit.L;
    const side = hit.u > 0 ? 1 : -1;
    const near = Math.abs(hit.u) < 0.95;
    if (
      L.open > 0 &&
      L.who === 'player' &&
      Math.abs(hit.u) < 0.75 &&
      game.carryPlayer
    ) {
      const q = st.gates.toLine(p.x, p.z);
      const off = q.v - L.v;
      if (Math.abs(off) > 0.01) {
        // a line-local v step back to the middle, in the station frame, then the world
        const a0 = st.gates.toStation(q.u, q.v),
          a1 = st.gates.toStation(q.u, q.v - off * Math.min(1, h * 12));
        const f = metro.frames()[i];
        const w0 = new THREE.Vector3(a0.x, 0, a0.z).applyMatrix4(f.m),
          w1 = new THREE.Vector3(a1.x, 0, a1.z).applyMatrix4(f.m);
        game.carryPlayer(w1.x - w0.x, 0, w1.z - w0.z, 0);
      }
    }
    // leaving: free
    if (side < 0 && near && !L.open) openLane(L, -1, 'player');
    // entering: scan
    if (
      side > 0 &&
      near &&
      !L.open &&
      L.redT <= 0 &&
      L.scanT <= 0 &&
      validTicket()
    ) {
      // tap the ticket on the reader: a short beat with the prompt, then the light and the arm
      L.scanT = 0.45;
      scanHelp = true;
      help(game, 'metroFare', 'Scanning ticket...');
      SND.key();
    }
    if (L.scanT > 0) {
      L.scanT -= h;
      if (L.scanT <= 0) {
        const v = validTicket();
        if (v === 'single') useSingle();
        F.stats.scans++;
        L.flash = 1.2;
        st.gates.setLight(L, st.gates.GREEN);
        SND.ok();
        help(
          game,
          'metroFare',
          v === 'pass' ? 'Pass accepted' : 'Ticket accepted',
        );
        hideHelpIn = 1.2;
        openLane(L, 1, 'player');
        game.emit?.('metroFarePaid', { station: i, kind: v });
        metro.onPaid?.(i, v);
        if (v === 'pass')
          metro.notify(
            `${F.pass.name} · valid until ${untilText(F.pass.until)}`,
            2200,
          );
      }
    } else if (side > 0 && near && !L.open && L.redT <= 0 && !validTicket()) {
      {
        L.redT = 2.2;
        L.flash = 2.2;
        st.gates.setLight(L, st.gates.RED);
        F.stats.denied++;
        SND.no();
        help(
          game,
          'metroFare',
          'No valid ticket: buy one at the machines  ·  [Space] jump the turnstile',
        );
        hideHelpIn = 3;
      }
    }
    // vault: [Space] at a locked arm from the unpaid side (never through the arm: the script lifts him over)
    const space = !!game.input?.down?.('Space');
    if (space && !lastSpace && side > 0 && near && !L.open && !P.script)
      startVault(i, st, L, p);
    lastSpace = space;
  }
  let hideHelpIn = 0;
  let scanHelp = false;

  // A real lane is narrower than the player's capsule (Perey 0.48 m, modern 0.60 m clear): while a lane is open for
  // him the two cabinets beside it stop colliding and fixed() steers him down the middle of the lane instead.
  function setCabs(L, on) {
    for (const c of [L.cabA, L.cabB]) {
      try {
        c?.setEnabled(on);
      } catch (e) {
        /* */
      }
    }
  }
  function openLane(L, dir, who) {
    L.open = 2.4;
    L.dir = dir;
    L.who = who;
    L.target = L.ang + ((Math.PI * 2) / 3) * dir;
    try {
      L.col.setEnabled(false);
    } catch (e) {
      /* */
    }
    if (who === 'player') setCabs(L, false);
    SND.clunk();
  }
  function stepLane(L, h, here, st) {
    st.gates.step(L, h);
    if (L.open > 0) {
      L.open -= h;
      let clear = true;
      if (here && L.who === 'player') {
        const p = playerLocal(metro.S.playerStation);
        const q = st.gates.toLine(p.x, p.z);
        if (Math.abs(q.u) < 0.5 && Math.abs(q.v - L.v) < L.half + 0.2)
          clear = false;
      }
      if (L.open <= 0 && !clear) L.open = 0.2;
      if (L.open <= 0) {
        L.open = 0;
        try {
          L.col.setEnabled(true);
        } catch (e) {
          /* */
        }
        setCabs(L, true);
      }
    }
  }

  // ---- the vault: hands on the cabinet, legs over the arm, land on the paid side (about 0.9 s)
  let vault = null;
  function startVault(i, st, L, p) {
    const f = metro.frames()[i];
    const from = p.clone();
    const tp = st.gates.toStation(-0.85, L.v);
    const to = new THREE.Vector3(tp.x, CORR_Y, tp.z);
    vault = { i, L, f, from, to, t: 0, dur: 0.95 };
    F.stats.vaults++;
    try {
      P.collider?.setEnabled(false);
    } catch (e) {
      /* */
    }
    const yaw = Math.atan2(tp.x - p.x, tp.z - p.z) + f.yaw;
    P.heading = yaw;
    P.script = {
      lock: true,
      vault: true,
      fixed: stepVault,
      anim: { ...MOVE_ANIM }, // the body pose is moves.js (tick)
    };
    SND.clunk();
    game.emit?.('metroFareEvasion', { station: i, lane: L.z });
    metro.onEvasion?.(i, L);
    void st;
  }
  const _w = new THREE.Vector3();
  function stepVault(h) {
    const v = vault;
    if (!v) return;
    v.t += h;
    const k = Math.min(1, v.t / v.dur);
    const e = k * k * (3 - 2 * k);
    _w.lerpVectors(v.from, v.to, e);
    _w.y =
      v.from.y +
      (v.to.y - v.from.y) * e +
      Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.85;
    _w.applyMatrix4(v.f.m);
    game.movePlayerTo?.(_w.x, _w.y, _w.z);
    P.state.grounded = false;
    if (k >= 1) {
      vault = null;
      if (P.script?.vault) P.script = null;
      try {
        P.collider?.setEnabled(true);
      } catch (e) {
        /* */
      }
      P.state.grounded = true;
      P.state.jumping = false;
    }
  }
  // ---------------------------------------------------------------- the machine UI
  const ui = {
    open: false,
    sel: 0,
    st: -1,
    m: null,
    busy: false,
    el: null,
    msg: '',
  };
  function untilText(until) {
    const d = Math.floor(until / 1440) + 1;
    const mins = until % 1440;
    const hh = Math.floor(mins / 60),
      mm = Math.floor(mins % 60);
    const ap = hh >= 12 ? 'PM' : 'AM';
    const h12 = ((hh + 11) % 12) + 1;
    return `Day ${d}, ${h12}:${String(mm).padStart(2, '0')} ${ap}`;
  }
  const CSS = `
.sl-tvm{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:70;
 background:radial-gradient(ellipse at center,rgba(6,9,14,.55),rgba(6,9,14,.85));font-family:Inter,system-ui,sans-serif}
.sl-tvm.on{display:flex}
.sl-tvm .box{width:min(560px,92vw);border-radius:18px;overflow:hidden;background:#0d1420;color:#eef2f6;
 box-shadow:0 30px 80px rgba(0,0,0,.6),inset 0 0 0 1px rgba(255,255,255,.08)}
.sl-tvm .hd{display:flex;align-items:center;gap:14px;padding:16px 22px;background:linear-gradient(90deg,#ff6b5a,#ff5fa8)}
.sl-tvm .hd b{font:900 26px "Archivo Black",Arial;color:#18122a;letter-spacing:.5px}
.sl-tvm .hd i{width:44px;height:44px;border-radius:50%;background:#18122a;display:flex;align-items:center;justify-content:center;
 font:900 24px "Archivo Black",Arial;color:#ff8a5a;font-style:normal}
.sl-tvm .bd{padding:16px 18px 6px}
.sl-tvm .st{font-size:13px;color:#9fb0c2;margin:0 4px 10px}
.sl-tvm .row{display:flex;align-items:center;justify-content:space-between;padding:13px 16px;margin:7px 0;border-radius:12px;
 background:rgba(255,255,255,.05);cursor:pointer;border:1px solid transparent}
.sl-tvm .row.sel{background:rgba(255,107,90,.16);border-color:#ff6b5a}
.sl-tvm .row .n{font-weight:800;font-size:17px}
.sl-tvm .row .d{font-size:12px;color:#9fb0c2;margin-top:2px}
.sl-tvm .row .p{font:800 20px Inter,Arial;color:#ffd27a}
.sl-tvm .ft{display:flex;justify-content:space-between;padding:12px 22px 16px;font-size:12px;color:#9fb0c2}
.sl-tvm .ft kbd{background:#1d2633;border-radius:5px;padding:2px 7px;color:#eef2f6;font:700 11px Inter,Arial}
.sl-tvm .pr{height:8px;border-radius:4px;background:#1d2633;margin:12px 4px 4px;overflow:hidden;display:none}
.sl-tvm .pr b{display:block;height:100%;width:0;background:linear-gradient(90deg,#ff6b5a,#ffd27a)}
.sl-tvm .msg{min-height:20px;margin:6px 4px 0;font-weight:700;font-size:14px}
`;
  function el() {
    if (ui.el) return ui.el;
    const s = document.createElement('style');
    s.textContent = CSS;
    document.head.appendChild(s);
    const d = document.createElement('div');
    d.className = 'sl-tvm';
    d.innerHTML = `<div class="box"><div class="hd"><i>S</i><b>SOUTHLINE TICKETS</b></div>
      <div class="bd"><div class="st"></div><div class="rows"></div><div class="pr"><b></b></div><div class="msg"></div></div>
      <div class="ft"><span><kbd>W</kbd> <kbd>S</kbd> choose · <kbd>E</kbd> / <kbd>Enter</kbd> buy</span><span><kbd>Q</kbd> / <kbd>Esc</kbd> leave</span></div></div>`;
    document.body.appendChild(d);
    d.querySelector('.rows').innerHTML = TICKETS.map(
      (t, k) =>
        `<div class="row" data-k="${k}"><div><div class="n">${t.name}</div><div class="d">${t.line}</div></div><div class="p">${fmt$(t.price)}</div></div>`,
    ).join('');
    d.querySelectorAll('.row').forEach((r) =>
      r.addEventListener('click', () => {
        ui.sel = +r.dataset.k;
        render();
        buy();
      }),
    );
    ui.el = d;
    return d;
  }
  function render() {
    const d = el();
    d.querySelectorAll('.row').forEach((r, k) =>
      r.classList.toggle('sel', k === ui.sel),
    );
    const v = passValid()
      ? `${F.pass.name}, valid until ${untilText(F.pass.until)}`
      : F.singles
        ? `${F.singles} single ride${F.singles > 1 ? 's' : ''} left`
        : 'No ticket';
    const cash = game.wallet?.cash ?? P.money ?? 0;
    d.querySelector('.st').textContent =
      `${metro.S.stations[ui.st]?.name || ''} · You have: ${v} · Cash ${fmt$(cash)}`;
    d.querySelector('.msg').textContent = ui.msg;
  }
  function openUI(i, m) {
    ui.open = true;
    ui.st = i;
    ui.m = m;
    ui.msg = '';
    ui.busy = false;
    el().classList.add('on');
    render();
    help(game, 'metroFare', null);
    P.script = {
      lock: true,
      machine: true,
      fixed() {},
      anim: { speed: 0, grounded: true },
    };
    game.ui.metroMachine = true;
    SND.key();
  }
  function closeUI() {
    if (!ui.open || ui.busy) return;
    ui.open = false;
    el().classList.remove('on');
    if (P.script?.machine) P.script = null;
    game.ui.metroMachine = false;
  }
  F.openMachine = (i, k = 0) => openUI(i, stations.get(i)?.machines[k]);
  F.closeMachine = closeUI;
  F.ui = ui;
  function buy() {
    if (ui.busy) return;
    const t = TICKETS[ui.sel];
    if (
      t.kind !== 'single' &&
      passValid() &&
      F.pass.until - nowMin() > t.minutes
    ) {
      ui.msg = 'Your current pass already covers that.';
      SND.no();
      return render();
    }
    let ok = false;
    const w = game.wallet;
    if (w?.pay) {
      const r = w.pay(t.price, {
        to: 'Southline Metro',
        category: 'transit',
        memo: 'Southline ' + t.name,
        accepts: ['cash', 'card'],
        place: 'Southline Metro',
      });
      ok = !!r?.ok;
    } else if ((P.money ?? 0) >= t.price) {
      P.money -= t.price;
      ok = true;
    }
    if (!ok) {
      ui.msg = 'Payment declined: not enough money.';
      SND.no();
      return render();
    }
    ui.busy = true;
    ui.msg = `Printing your ${t.name}...`;
    render();
    SND.print();
    const pr = ui.el.querySelector('.pr'),
      bar = pr.querySelector('b');
    pr.style.display = 'block';
    bar.style.transition = 'none';
    bar.style.width = '0';
    requestAnimationFrame(() => {
      bar.style.transition = 'width 1.3s linear';
      bar.style.width = '100%';
    });
    const m = ui.m;
    if (m) {
      if (m.screenTex) {
        drawMachineScreen(
          m.screenCanvas.getContext('2d'),
          512,
          384,
          'Printing... please wait',
        );
        m.screenTex.needsUpdate = true;
      }
      m.printT = 0.001;
    }
    setTimeout(() => {
      if (t.kind === 'single') F.singles++;
      else {
        const base = passValid() ? F.pass.until : nowMin();
        F.pass = {
          kind: t.kind,
          id: t.id,
          name: t.name,
          until: base + t.minutes,
        };
      }
      F.stats.sold++;
      try {
        const have = game.inventory?.count?.(t.id) || 0;
        if (t.kind === 'single' || !have)
          game.inventory?.add?.(t.id, { qty: 1, to: 'pockets' });
      } catch (e) {
        /* inventory is optional in tools */
      }
      ui.busy = false;
      pr.style.display = 'none';
      ui.msg =
        t.kind === 'single'
          ? 'Ticket printed. Take your ticket.'
          : `Pass printed. Valid until ${untilText(F.pass.until)}.`;
      render();
      if (m) {
        if (m.screenTex) {
          drawMachineScreen(
            m.screenCanvas.getContext('2d'),
            512,
            384,
            'Take your ticket',
          );
          m.screenTex.needsUpdate = true;
        }
      }
      metro.notify(`Southline ${t.name} · ${fmt$(t.price)}`, 2600);
      game.emit?.('metroTicketBought', { kind: t.kind, price: t.price });
      metro.onBought?.(t.kind);
    }, 1350);
  }
  // keys while the machine is open (capture: the pause menu must not see Escape)
  addEventListener(
    'keydown',
    (e) => {
      if (!ui.open) return;
      const k = e.code;
      if (k === 'KeyW' || k === 'ArrowUp')
        ui.sel = (ui.sel + TICKETS.length - 1) % TICKETS.length;
      else if (k === 'KeyS' || k === 'ArrowDown')
        ui.sel = (ui.sel + 1) % TICKETS.length;
      else if (/^Digit[1-4]$/.test(k)) ui.sel = +k.slice(5) - 1;
      else if (k === 'KeyE' || k === 'Enter' || k === 'Space') buy();
      else if (k === 'KeyQ' || k === 'Escape' || k === 'Backspace') closeUI();
      else return;
      SND.key();
      render();
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );

  // ---- per frame: machine prompts, the printed ticket sliding out, help timeout
  function tick(dt) {
    if (vault) poseMove(game, 'vault', Math.min(1, vault.t / vault.dur));
    if (hideHelpIn > 0) {
      hideHelpIn -= dt;
      if (hideHelpIn <= 0) help(game, 'metroFare', null);
    }
    for (const st of stations.values()) {
      for (const m of st.machines) {
        if (m.printT > 0) {
          m.printT += dt;
          const k = Math.min(1, Math.max(0, (m.printT - 1.0) / 0.5));
          if (m.ticket) {
            m.ticket.visible = m.printT > 1.0 && m.printT < 4.5;
            m.ticket.position.z =
              (m.trayLed ? 0.2 : TVM.d / 2 - 0.02) + 0.1 * k;
          }
          if (m.trayLed)
            m.trayLed.material =
              m.printT < 4.5 ? fareMats().ledOk : fareMats().ledIdle;
          if (m.printT > 4.5) {
            m.printT = 0;
            if (m.screenTex) {
              drawMachineScreen(m.screenCanvas.getContext('2d'), 512, 384);
              m.screenTex.needsUpdate = true;
            }
          }
        }
      }
    }
    if (ui.open) return;
    const i = metro.S.playerStation;
    const st = stations.get(i);
    if (!st || !P.body || P.script) {
      if (!P.script) help(game, 'metroMachine', null);
      return;
    }
    const p = playerLocal(i);
    let near = null;
    for (const m of st.machines) {
      // in front of its face: local depth 0.3 .. 1.7 m, within 0.6 m of its centre line
      const fx = Math.sin(m.rot ?? Math.PI),
        fz = Math.cos(m.rot ?? Math.PI);
      const dx = p.x - m.x,
        dz = p.z - m.z;
      const ahead = dx * fx + dz * fz,
        side = Math.abs(dx * fz - dz * fx);
      if (
        ahead > 0.2 &&
        ahead < 1.7 &&
        side < 0.6 &&
        Math.abs(p.y - CORR_Y) < 0.6
      )
        near = m;
    }
    if (near?.broken)
      help(game, 'metroMachine', 'Out of order: use the other machine');
    else if (near) {
      help(game, 'metroMachine', '[E] Buy a Southline ticket');
      if (game.input?.pressed?.('KeyE')) openUI(i, near);
    } else help(game, 'metroMachine', null);
  }

  // staff walk through a lane (the guards): it turns for them
  function openFor(i, L) {
    if (!L) return;
    if (!L.open) openLane(L, -1, 'staff');
    else L.open = Math.max(L.open, 1.0);
  }
  // the lanes of a station (station frame centres + the line transforms), for the guards' paths
  function lanesOf(i) {
    const st = stations.get(i);
    return st?.gates
      ? {
          lanes: st.lanes,
          toLine: st.gates.toLine,
          toStation: st.gates.toStation,
        }
      : null;
  }

  return {
    attach,
    fixed,
    tick,
    validTicket,
    openFor,
    lanesOf,
    stations,
    F,
    TICKETS,
  };
}

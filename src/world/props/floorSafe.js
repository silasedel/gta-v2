// Floor safe (user, Nov 21): "so you don't have to have all the money on you". A section of floorboards lifts and slides
// aside, revealing a safe set in concrete under the floor, lying on its back with its door up. E lifts the boards (Nico
// kneels at the hatch: floorSafeKneel.js), E again punches the code on the keypad and swings the door open. Then, no
// menu (user: "just a button where you can put a stack at a time in there"): E puts a $500 stack in, R takes one out,
// a "Safe $..." line sits under the cash in the HUD corner, and Esc or a movement key shuts the door and lowers the
// boards. The stash (src/gameplay/stash.js) survives death and arrest; only cash on hand is ever taken.
//
// The model is the user's rectangular keypad safe (Models/_Inbox/nov21_user/safe-model.zip -> tools/v2/library/
// build_safe.sh -> public/assets/models/story/floor_safe.glb + floor_safe_lod1.glb; nodes 'body' and 'door', upright,
// base at y = 0, door on +Z, hinge on the right). The cash inside is the library's banded $20 stack
// (models/mission/money_stack_20.glb), one model per $500 stack, up to MAX_STACKS.
//
// The house part builds the boards (its own planks, as a group with its origin at the hatch's closed center) and the
// pit; this module places the safe, animates boards and door, frames the reveal with the camera, kneels Nico at the
// hatch and runs the prompts, sounds and the stack keys. installFloorSafe(o):
//   THREE, parent      the house group the coordinates below are in (Y up, floor plane at o.floorY)
//   safe: { x, z, top, hingeZ: +1 | -1 }  the safe's center, the height of its door face, the end its hinge is on
//   hatch: Group       the board section (closed pose = its current position / rotation)
//   aside: { x, y, z, rx, ry }  where the boards end up beside the hole (flat on the floor, or leaning on a wall)
//   kneel: { x, z }    where Nico kneels (he faces the safe)
//   prompt: [x, y, z]  optional: where the E prompt is anchored (default: over the safe)
//   cam: { eye: [x, y, z], look: [x, y, z] }  the reveal camera
//   interact(desc)     registers the E interaction (the house's interaction list; label may be a function)
//   updaters           array of (dt, env) per-frame functions (the house's)
//   interactions       the house's interaction list (the others are muted while Nico is at the safe)
//   material(m)        optional material hook for the loaded meshes (interior lighting)
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { help } from '../../jobs/kit.js';
import { getStash } from '../../gameplay/stash.js';
import { kneelLayer, KNEEL_BLEND } from './floorSafeKneel.js';

const BASE =
  ((typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/') +
  'assets/models/';
const OWNER = 'floorSafe';
// model frame (meters): the cavity behind the door (measured on floor_safe.glb)
const SAFE = {
  front: 0.142, // body front face (z)
  back: -0.142, // inner back wall (z)
  cavY: [0.024, 0.272],
  cavX: 0.186,
  doorOpen: 1.92, // rad: a little past upright, resting back on its stop
};
// one press moves one stack of cash; one stack model shows per stack in the safe, up to what the cavity holds
const STACK = 500;
const MAX_STACKS = 7;
const T = {
  lift: 1.7, // boards up and aside
  lower: 1.5,
  keypad: 1.35, // four keys and the accept chirp
  bolt: 0.35,
  swing: 0.95,
  shut: 0.55,
  camIn: 0.7,
};

const loader = new GLTFLoader();
const loads = new Map();
function loadGLB(file) {
  if (!loads.has(file))
    loads.set(
      file,
      loader
        .loadAsync(BASE + file)
        .then((g) => g.scene)
        .catch((e) => {
          console.warn('[floorSafe] model', file, e?.message || e);
          return null;
        }),
    );
  return loads.get(file);
}

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const fmt = (v) =>
  '$' +
  (Math.round(v * 100) / 100).toLocaleString('en-US', {
    minimumFractionDigits: v % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  });

export function installFloorSafe(o) {
  const { THREE } = o;
  const root = new THREE.Group();
  root.name = 'floorSafe';
  o.parent.add(root);
  root.visible = false; // only drawn while the boards are off (nothing shows through closed boards)
  const hatch = o.hatch;
  const closedPos = hatch.position.clone();
  const closedRot = hatch.rotation.y;
  const st = {
    phase: 'closed', // closed | lifting | boards | unlocking | opening | open | shutting | lowering
    t: 0,
    game: null,
    door: null, // the door's hinge pivot
    doorA: 0,
    cash: null, // group of stack layers
    shownLayers: -1,
    lod: [null, null],
    camFrom: null,
    camT: 0,
    playerHeld: false,
  };

  // ---------------------------------------------------------------- the model
  // upright model -> on its back: door up (+Y), width along Z, hinge at the o.safe.hingeZ end
  const lay = new THREE.Group();
  lay.name = 'floorSafe:lay';
  lay.rotation.set(-Math.PI / 2, 0, 0); // front (+Z) up
  const turn = new THREE.Group();
  turn.rotation.y = o.safe.hingeZ > 0 ? -Math.PI / 2 : Math.PI / 2; // width X -> Z, hinge (+X) -> the hinge end
  turn.add(lay);
  root.add(turn);
  // the safe's height (model Y 0 .. 0.297) runs along X after the turn: center it, door face at o.safe.top
  function placeModel(height) {
    const sx = o.safe.hingeZ > 0 ? 1 : -1;
    turn.position.set(
      o.safe.x - (sx * height) / 2,
      o.safe.top - SAFE.front,
      o.safe.z,
    );
  }

  function prepMesh(m) {
    m.traverse((n) => {
      if (!n.isMesh) return;
      n.raycast = () => {};
      n.castShadow = false;
      n.receiveShadow = true;
      let mat = n.material.clone();
      mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1, 0.35);
      if (o.material) mat = o.material(mat) || mat;
      n.material = mat;
    });
  }
  function buildLod(scene, k) {
    const g = new THREE.Group();
    g.name = 'floorSafe:lod' + k;
    const c = scene.clone(true);
    prepMesh(c);
    let door = null;
    c.traverse((n) => {
      if (!door && /^door/i.test(n.name)) door = n;
    });
    g.add(c);
    // the door turns about its hinge: the front right corner (model +X edge, front face)
    if (door) {
      c.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(door);
      const pivot = new THREE.Group();
      pivot.name = 'floorSafe:hinge';
      pivot.position.set(bb.max.x, 0, SAFE.front + 0.004);
      const parent = door.parent;
      parent.add(pivot);
      pivot.attach(door);
      g.userData.hinge = pivot;
    }
    return g;
  }
  Promise.all([
    loadGLB('story/floor_safe.glb'),
    loadGLB('story/floor_safe_lod1.glb'),
    loadGLB('mission/money_stack_20.glb'),
  ]).then(([s0, s1, cash]) => {
    if (!s0) return;
    const b = new THREE.Box3().setFromObject(s0);
    placeModel(b.max.y - b.min.y);
    st.lod[0] = buildLod(s0, 0);
    lay.add(st.lod[0]);
    if (s1) {
      st.lod[1] = buildLod(s1, 1);
      st.lod[1].visible = false;
      lay.add(st.lod[1]);
    }
    if (cash) {
      prepMesh(cash);
      st.cashSrc = cash;
      st.cash = new THREE.Group();
      st.cash.name = 'floorSafe:cash';
      lay.add(st.cash);
      showCash(true);
    }
    setDoor(st.doorA);
  });

  function setDoor(a) {
    st.doorA = a;
    for (const L of st.lod)
      if (L?.userData.hinge) L.userData.hinge.rotation.y = a;
  }
  // stack layers on the safe's back wall (model -Z is down once it lies on its back)
  function showCash(force) {
    if (!st.cash || !st.cashSrc) return;
    const v = st.game?.stash?.cash ?? 0;
    const n = Math.min(MAX_STACKS, Math.ceil(v / STACK - 1e-6));
    if (n === st.shownLayers && !force) return;
    st.shownLayers = n;
    st.cash.clear();
    for (let i = 0; i < n; i++) {
      const s = st.cashSrc.clone(true);
      // the stack's thin axis (its Y, 36 mm) along the safe's depth; 0.32 x 0.144 across the cavity
      s.rotation.set(Math.PI / 2, (i % 2 ? -1 : 1) * 0.035 * ((i * 7) % 3), 0);
      const dy = ((i * 37) % 5) * 0.012 - 0.024;
      s.position.set(
        ((i * 13) % 3) * 0.006 - 0.006,
        (SAFE.cavY[0] + SAFE.cavY[1]) / 2 + dy,
        SAFE.back + 0.036 * i,
      );
      st.cash.add(s);
    }
  }

  // ---------------------------------------------------------------- sounds (real recordings where the bank has one, synth otherwise)
  let actx = null;
  const muted = () =>
    (typeof location !== 'undefined' &&
      /[?&]mute(=1)?\b/.test(location.search)) ||
    !!st.game?.audio?.muted;
  function ac() {
    try {
      actx ||= st.game?.audio?.ctx || null;
    } catch (e) {
      actx = null;
    }
    return actx && actx.state === 'running' && !muted() ? actx : null;
  }
  function worldPos(x, y, z) {
    return o.parent.localToWorld(new THREE.Vector3(x, y, z));
  }
  function real(name, volume = 0.8) {
    try {
      st.game?.audio?.play?.(name, {
        position: worldPos(o.safe.x, o.safe.top, o.safe.z),
        volume,
        indoor: true,
      });
    } catch (e) {
      /* no audio */
    }
  }
  // a wood creak: stick-slip pulses through three resonances of the board (sample buffer made on the fly)
  function creak(dur = 0.9, pitch = 1, vol = 0.22) {
    const c = ac();
    if (!c) return;
    const sr = c.sampleRate;
    const n = Math.floor(sr * dur);
    const buf = c.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const res = [
      [430 * pitch, 0.996],
      [1010 * pitch, 0.992],
      [2250 * pitch, 0.985],
    ].map(([f, r]) => ({
      a1: 2 * r * Math.cos((2 * Math.PI * f) / sr),
      a2: -r * r,
      y1: 0,
      y2: 0,
    }));
    let next = 0;
    let seed = (Math.random() * 1e9) | 0;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    let peak = 1e-6;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      let x = 0;
      if (i >= next) {
        x = 0.5 + 0.5 * rnd();
        const rate =
          28 + 95 * Math.sin(Math.PI * t) * (0.7 + 0.3 * Math.sin(t * 17));
        next = i + sr / (rate * (0.75 + 0.5 * rnd()));
      }
      let y = 0;
      for (const R of res) {
        const v = x + R.a1 * R.y1 + R.a2 * R.y2;
        R.y2 = R.y1;
        R.y1 = v;
        y += v;
      }
      d[i] = y * Math.pow(Math.sin(Math.PI * t), 0.6);
      peak = Math.max(peak, Math.abs(d[i]));
    }
    for (let i = 0; i < n; i++) d[i] /= peak;
    const s = c.createBufferSource();
    const g = c.createGain();
    s.buffer = buf;
    g.gain.value = vol;
    s.connect(g).connect(c.destination);
    s.start();
  }
  function tone(seq) {
    const c = ac();
    if (!c) return;
    let t = c.currentTime + 0.01;
    for (const [f, dur, type = 'sine', v = 0.05, gap = dur] of seq) {
      if (f > 0) {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = type;
        osc.frequency.value = f;
        g.gain.setValueAtTime(v, t);
        g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
        osc.connect(g).connect(c.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      }
      t += gap;
    }
  }
  // a short filtered noise hit (bolts, the door meeting its stop)
  function knock(freq = 900, dur = 0.06, vol = 0.25) {
    const c = ac();
    if (!c) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++)
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    s.buffer = buf;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 1.4;
    g.gain.value = vol;
    s.connect(f).connect(g).connect(c.destination);
    s.start();
  }
  const SND = {
    boardsUp() {
      creak(0.85, 1, 0.2);
      setTimeout(() => creak(0.6, 0.8, 0.14), 420);
    },
    boardsDown() {
      real('footsteps:land_wood', 0.55);
      knock(320, 0.09, 0.3);
    },
    keypad() {
      // four keys, then the accept chirp
      tone([
        [1960, 0.07, 'sine', 0.045, 0.2],
        [1960, 0.07, 'sine', 0.045, 0.22],
        [1960, 0.07, 'sine', 0.045, 0.19],
        [1960, 0.07, 'sine', 0.045, 0.3],
        [1568, 0.09, 'square', 0.02, 0.1],
        [2093, 0.14, 'square', 0.02, 0.14],
      ]);
    },
    bolts() {
      tone([[118, 0.22, 'sawtooth', 0.025]]);
      knock(1400, 0.05, 0.22);
      setTimeout(() => knock(700, 0.07, 0.3), 160);
      real('ambience:lock_turn', 0.5);
    },
    doorStop() {
      knock(260, 0.12, 0.28);
    },
    doorShut() {
      real('vehicles:clunk', 0.45);
      knock(220, 0.14, 0.4);
      setTimeout(() => tone([[150, 0.12, 'sawtooth', 0.02]]), 90);
    },
    cash() {
      real('cash', 0.7);
    },
    deny() {
      tone([
        [330, 0.12, 'square', 0.025, 0.14],
        [262, 0.18, 'square', 0.025],
      ]);
    },
  };

  // ---------------------------------------------------------------- the player (kneels at the hatch) and the camera
  const kneelW = new THREE.Vector3();
  const lookW = new THREE.Vector3();
  const eyeW = new THREE.Vector3();
  function holdPlayer(game) {
    const C = game.combat;
    const P = game.player;
    const k = worldPos(o.kneel.x, o.floorY, o.kneel.z);
    const s = worldPos(o.safe.x, 0, o.safe.z);
    kneelW.copy(k); // feet on the floor
    const heading = Math.atan2(s.x - k.x, s.z - k.z);
    const from = P.position.clone();
    st.from = from; // he gets up where he stood (the kneel spot may sit inside furniture colliders)
    const h0 = P.heading || 0;
    st.fromHeading = h0;
    let t = 0;
    // the captured kneel (floorSafeKneel.js) over the 'kneel' idle style, which fades his walk and idle out
    st.kneel = kneelLayer(game.playerCharacter);
    st.kneel?.set(true);
    const script = {
      lock: true,
      anim: { speed: 0, grounded: true, idleStyle: 'kneel' },
      fixed(dt) {
        t = Math.min(1, t + dt / 0.45);
        const e = ease(t);
        const x = from.x + (kneelW.x - from.x) * e;
        const z = from.z + (kneelW.z - from.z) * e;
        game.movePlayerTo?.(x, from.y + (kneelW.y - from.y) * e, z);
        let dh = heading - h0;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        P.heading = h0 + dh * e;
      },
    };
    st.script = script;
    st.playerHeld = C?.claimPlayer ? C.claimPlayer(OWNER, script) : false;
    if (!st.playerHeld && !P.script) {
      P.script = script;
      st.playerHeld = 'raw';
    }
  }
  function releasePlayer(game) {
    if (st.playerHeld && st.from) {
      game.movePlayerTo?.(st.from.x, st.from.y, st.from.z);
      game.player.heading = st.fromHeading;
    }
    st.from = null;
    st.script = null;
    st.standT = 0;
    if (st.playerHeld === 'raw') {
      if (game.player.script?.lock) game.player.script = null;
    } else if (st.playerHeld) game.combat?.releasePlayer?.(OWNER);
    st.playerHeld = false;
  }
  function camFn(dt, cam) {
    st.camT = Math.min(1, st.camT + dt / T.camIn);
    // the game camera hides Nico when it is squeezed against him; this camera shows him kneeling at the hatch
    const hero = st.game?.playerCharacter?.root;
    if (hero && !hero.visible) hero.visible = true;
    const e = ease(st.camT);
    eyeW.copy(worldPos(...o.cam.eye));
    lookW.copy(worldPos(...o.cam.look));
    if (st.camFrom) {
      cam.position.copy(st.camFrom.p).lerp(eyeW, e);
      const l = st.camFrom.l.clone().lerp(lookW, e);
      cam.lookAt(l);
    } else {
      cam.position.copy(eyeW);
      cam.lookAt(lookW);
    }
    const fov = 55;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = st.camFrom ? st.camFrom.fov + (fov - st.camFrom.fov) * e : fov;
      cam.updateProjectionMatrix();
    }
    return true;
  }
  function takeCamera(game) {
    const cam = game.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    st.camFrom = {
      p: cam.position.clone(),
      l: cam.position.clone().addScaledVector(dir, 2),
      fov: cam.fov,
    };
    st.camT = 0;
    st.heroHidden = game.playerCharacter?.root?.visible === false;
    if (game.combat?.claimCamera)
      st.camHeld = game.combat.claimCamera(OWNER, camFn, 3);
    else if (!game.cameraOverride) {
      game.cameraOverride = camFn;
      st.camHeld = 'raw';
    }
  }
  function releaseCamera(game) {
    const cam = game.camera;
    if (st.camFrom && cam.fov !== st.camFrom.fov) {
      cam.fov = st.camFrom.fov;
      cam.updateProjectionMatrix();
    }
    if (st.camHeld === 'raw') {
      if (game.cameraOverride === camFn) game.cameraOverride = null;
    } else if (st.camHeld) game.combat?.releaseCamera?.(OWNER);
    st.camHeld = false;
    // hand Nico back as the game camera left him (it shows him again itself once it pulls away)
    const hero = game.playerCharacter?.root;
    if (hero && st.heroHidden) hero.visible = false;
  }

  // ---------------------------------------------------------------- the open safe: one stack at a time (user, Nov 21)
  // No menu: a prompt line (E puts a $500 stack in, R takes one out, Esc or a movement key closes) and a "Safe $..."
  // line under the cash in the HUD corner while the safe is open. Weapons are held off meanwhile (game.ui.shopOpen, the
  // flag shop menus use), so R does not reload and the shoe shelf beside the hatch keeps its prompt to itself.
  let hudLine = null;
  let note = '';
  let noteT = 0;
  let escAt = -1;
  function css() {
    if (document.getElementById('floor-safe-css')) return;
    const el = document.createElement('style');
    el.id = 'floor-safe-css';
    el.textContent = `
.ps-corner .fs-safe-line{margin:calc(var(--u) * -6px) calc(var(--u) * 124px) 0 0;font:400 calc(var(--u) * 104px)/1.1 "Archivo Black",
  "Arial Black",sans-serif;color:#fff;letter-spacing:.5px;white-space:nowrap;
  text-shadow:0 0 2px #000,0 0 2px #000,1px 1px 0 #000,-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000}
.ps-corner .fs-safe-line span{color:#8fe07a;margin-right:calc(var(--u) * 24px)}
.ps-corner .fs-safe-line.pop{animation:fs-pop .3s cubic-bezier(.22,1,.36,1)}
@keyframes fs-pop{40%{transform:scale(1.08)}}`;
    document.head.appendChild(el);
  }
  // the "Safe $2,500" line, placed right under the cash row of the HUD corner
  function showSafeLine(on) {
    if (!on) {
      hudLine?.remove();
      hudLine = null;
      return;
    }
    css();
    const cash = document.querySelector('.ps-corner .hc-cash');
    if (!hudLine) {
      hudLine = document.createElement('div');
      hudLine.className = 'fs-safe-line';
    }
    if (cash && hudLine.previousElementSibling !== cash) cash.after(hudLine);
    else if (!cash && !hudLine.parentNode) document.body.appendChild(hudLine);
    const t = '<span>SAFE</span>' + fmt(getStash(st.game).cash);
    if (hudLine.innerHTML !== t) {
      hudLine.innerHTML = t;
      hudLine.classList.remove('pop');
      void hudLine.offsetWidth;
      hudLine.classList.add('pop');
    }
  }
  function prompt() {
    const S = getStash(st.game);
    const w = st.game.wallet;
    const onHand = Number(w ? w.cash : st.game.player?.money) || 0;
    const put = Math.min(STACK, onHand);
    const take = Math.min(STACK, S.cash);
    const k = (c) => `<b>${c}</b>`;
    const parts = [];
    if (S.locked()) parts.push('Dev mode is on: the safe stays as it is');
    else {
      parts.push(
        put > 0 ? `${k('E')} Put a stack in (${fmt(put)})` : 'No cash on you',
      );
      if (take > 0) parts.push(`${k('R')} Take one out`);
    }
    parts.push(`${k('Esc')} / move Close`);
    let html = parts.join(' · ');
    if (note && noteT > 0) html = note + ' · ' + html;
    // the rows sit on the open safe (world prompt), just over the door
    help(st.game, OWNER, html, worldPos(o.safe.x, o.floorY + 0.25, o.safe.z));
  }
  function moveStack(dir) {
    const S = getStash(st.game);
    const r = dir > 0 ? S.deposit(STACK) : S.withdraw(STACK);
    if (r.ok) {
      SND.cash();
      note = '';
      showCash();
    } else {
      SND.deny();
      note = r.reason === 'dev' ? 'Dev mode is on' : '';
      noteT = 1.5;
    }
    showSafeLine(true);
  }
  function openStash() {
    note = '';
    st.game.ui.shopOpen = true;
    showSafeLine(true);
    prompt();
  }
  function closeStash() {
    help(st.game, OWNER, null);
    showSafeLine(false);
    if (st.game?.ui) st.game.ui.shopOpen = false;
  }
  // Esc closes the safe, not the game: the HUD opens the pause menu on Esc (its listener runs first), so the pause
  // that follows a safe-closing Esc is undone for a moment, as the shared menu panel does (src/jobs/kit.js)
  addEventListener(
    'keydown',
    (e) => {
      if (st.phase !== 'open' || e.code !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      escAt = performance.now();
      // the game's updaters stop while paused: undo the pause from here, frame by frame, for a moment
      const undo = () => {
        swallowPause();
        if (escAt >= 0) requestAnimationFrame(undo);
      };
      requestAnimationFrame(undo);
    },
    true,
  );
  function swallowPause() {
    if (escAt < 0) return;
    if (performance.now() - escAt > 450) escAt = -1;
    else if (st.game?.ui?.paused) st.game.hud?.setPaused?.(false, false);
  }

  // ---------------------------------------------------------------- the sequence
  function go(phase) {
    st.phase = phase;
    st.t = 0;
  }
  function begin(game) {
    st.game = game;
    if (st.phase === 'closed') {
      const P = game.player;
      const c = worldPos(o.safe.x, 0, o.safe.z);
      const dx = P.position.x - c.x;
      const dz = P.position.z - c.z;
      if (dx * dx + dz * dz < 0.32 * 0.32) {
        game.hud?.notify?.('Step off the floorboards first', 2000);
        return false;
      }
      holdPlayer(game);
      takeCamera(game);
      muteOthers(true);
      root.visible = true;
      showCash(true);
      go('lifting');
      SND.boardsUp();
      return true;
    }
    if (st.phase === 'boards') {
      if (!st.playerHeld) holdPlayer(game);
      if (!st.camHeld) takeCamera(game);
      go('unlocking');
      SND.keypad();
      return true;
    }
    return false;
  }
  // boards: closed pose at k = 0, aside at k = 1: prized up a few centimeters (far edge first), carried over in an arc
  // and set down at the aside pose (o.aside: x, y, z, rx, ry in the parent frame; yaw, then tilt about the boards' X)
  hatch.rotation.order = 'YXZ';
  const PRY = 0.22;
  function setBoards(k) {
    const A = o.aside;
    const p = Math.min(1, k / PRY);
    const s = ease((k - PRY) / (1 - PRY));
    const pryY = closedPos.y + 0.045 * ease(p);
    const pryRx = -0.12 * ease(p);
    const ay = A.y ?? closedPos.y + 0.033;
    hatch.position.set(
      closedPos.x + (A.x - closedPos.x) * s,
      pryY + (ay - pryY) * s + Math.sin(Math.PI * s) * 0.14,
      closedPos.z + (A.z - closedPos.z) * s,
    );
    hatch.rotation.x = pryRx + ((A.rx ?? 0) - pryRx) * s;
    hatch.rotation.y = closedRot + (A.ry ?? 0) * s;
  }
  // the house's other prompts (the clothes rack beside the hatch) stay quiet while Nico is at the safe, so E only
  // ever means the safe
  const quiet = new Map();
  function muteOthers(on) {
    for (const x of o.interactions || []) {
      if (x === it) continue;
      if (on) {
        if (!quiet.has(x)) quiet.set(x, x.enabled);
        x.enabled = false;
      } else if (quiet.has(x)) x.enabled = quiet.get(x);
    }
    if (!on) quiet.clear();
  }
  // he gets up: the kneel blends out over KNEEL_BLEND while he steps back to where he stood, then he is free
  function standUp(game) {
    const sc = st.script;
    const P = game.player;
    if (!st.playerHeld || !sc || !st.from) return releasePlayer(game);
    st.kneel?.set(false);
    const a = P.position.clone();
    const b = st.from;
    const h0 = P.heading || 0;
    let dh = (st.fromHeading ?? h0) - h0;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    let t = 0;
    sc.anim = { speed: 0, grounded: true };
    sc.fixed = (dt) => {
      t = Math.min(1, t + dt / KNEEL_BLEND);
      const e = ease(t);
      game.movePlayerTo?.(
        a.x + (b.x - a.x) * e,
        a.y + (b.y - a.y) * e,
        a.z + (b.z - a.z) * e,
      );
      P.heading = h0 + dh * e;
    };
    st.standT = KNEEL_BLEND;
  }
  function finishClose(game) {
    releaseCamera(game);
    standUp(game);
    muteOthers(false);
    root.visible = false;
    go('closed');
  }
  // dead or busted at the safe: everything snaps shut at once (the death and arrest cameras need the screen)
  function abort(game) {
    closeStash();
    st.kneel?.cut();
    releasePlayer(game);
    setDoor(0);
    hatch.position.copy(closedPos);
    hatch.rotation.set(0, closedRot, 0);
    finishClose(game);
  }
  function tick(dt, env) {
    const game = env?.game || st.game;
    if (!game) return;
    st.game ||= game;
    st.t += dt;
    st.kneel?.update(dt);
    swallowPause();
    if (st.standT > 0 && (st.standT -= dt) <= 0) releasePlayer(game);
    // LOD: the light model past a few meters (the boards may stay up while Nico walks off)
    if (root.visible && st.lod[1]) {
      const cam = game.camera.position;
      const c = worldPos(o.safe.x, o.safe.top, o.safe.z);
      const far = cam.distanceToSquared(c) > 36;
      st.lod[0].visible = !far;
      st.lod[1].visible = far;
    }
    if (st.phase !== 'closed' && st.phase !== 'open' && st.phase !== 'boards')
      if (game.ui?.dead || game.ui?.arrested) return abort(game);
    switch (st.phase) {
      case 'lifting': {
        const k = Math.min(1, st.t / T.lift);
        setBoards(k);
        if (k >= 1) {
          SND.boardsDown();
          // Nico stays down at the hatch looking at the safe's top: E opens it, a movement key puts the boards back
          go('boards');
        }
        break;
      }
      case 'boards': {
        const I = game.input;
        const move = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].some((k) =>
          I?.pressed?.(k),
        );
        const P = game.player.position;
        const c = worldPos(o.safe.x, 0, o.safe.z);
        const away = (P.x - c.x) ** 2 + (P.z - c.z) ** 2 > 3.5 * 3.5;
        if (game.ui?.dead || game.ui?.arrested) abort(game);
        else if ((move && st.t > 0.25) || away) {
          go('lowering');
          SND.boardsUp();
        }
        break;
      }
      case 'unlocking':
        if (st.t >= T.keypad) {
          SND.bolts();
          go('opening');
        }
        break;
      case 'opening': {
        const k = Math.max(0, (st.t - T.bolt) / T.swing);
        setDoor(SAFE.doorOpen * ease(Math.min(1, k)));
        if (k >= 1) {
          SND.doorStop();
          go('open');
          openStash();
        }
        break;
      }
      case 'open': {
        // E / R move one stack, Esc or a movement key closes the safe
        const I = game.input;
        noteT -= dt;
        if (game.ui?.dead || game.ui?.arrested) abort(game);
        else if (
          escAt >= 0 ||
          ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].some((k) => I?.pressed?.(k))
        ) {
          closeStash();
          go('shutting');
        } else {
          if (st.t > 0.2 && I?.pressed?.('KeyE')) moveStack(1);
          else if (st.t > 0.2 && I?.pressed?.('KeyR')) moveStack(-1);
          showSafeLine(true);
          prompt();
        }
        break;
      }
      case 'shutting': {
        const k = Math.min(1, st.t / T.shut);
        setDoor(SAFE.doorOpen * (1 - k * k));
        if (k >= 1) {
          SND.doorShut();
          go('lowering');
          setTimeout(() => SND.boardsUp(), 250);
        }
        break;
      }
      case 'lowering': {
        const k = Math.min(1, st.t / T.lower);
        setBoards(1 - k);
        if (k >= 1) {
          hatch.position.copy(closedPos);
          hatch.rotation.set(0, closedRot, 0);
          SND.boardsDown();
          finishClose(game);
        }
        break;
      }
      default:
        break;
    }
  }
  o.updaters.push(tick);

  const it = o.interact({
    id: 'floorSafe',
    kind: 'safe',
    radius: 1.5,
    // the prompt sits over the hatch's near edge at knee-to-hip height, so it wins over the clothes rack beside it
    // when Nico faces the boards (the house picks the nearest prompt in front of him)
    pos: o.prompt || [o.safe.x, o.floorY + 0.6, o.safe.z],
    // where the world prompt is drawn: on the boards over the safe (pos above only picks the nearest interaction)
    anchor: () => worldPos(o.safe.x, o.floorY + 0.12, o.safe.z),
    label: () => (st.phase === 'boards' ? 'Open safe' : 'Lift floorboards'),
    use: (env) => begin(env?.game || st.game),
  });
  // only while something can be done (closed or boards up)
  o.updaters.push(() => {
    if (it) it.enabled = st.phase === 'closed' || st.phase === 'boards';
  });

  const api = {
    root,
    get phase() {
      return st.phase;
    },
    begin,
    // tests: jump to a state without the animation
    debugSet(phase) {
      if (phase === 'closed' && st.game) abort(st.game);
    },
    showCash,
    // tests and shot tools: the reveal camera and the safe's spot in world space
    camPose() {
      return {
        eye: worldPos(...o.cam.eye).toArray(),
        look: worldPos(...o.cam.look).toArray(),
        safe: worldPos(o.safe.x, o.safe.top, o.safe.z).toArray(),
        kneel: worldPos(o.kneel.x, o.floorY, o.kneel.z).toArray(),
      };
    },
  };
  if (it) it.safe = api;
  return api;
}

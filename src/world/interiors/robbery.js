// Store robbery in the V2 interiors (GTA style). Any V2 store with a register and a clerk at the counter can be robbed:
//   aim a weapon at the clerk -> hands up (fear) -> the clerk turns to the register and fills a bag (a timed hold: keep
//   them covered; shouting with E or shooting near them makes it go faster) -> the bag lands on the counter -> grab it.
// Rules (GTA V style, through the police knowledge model in src/gameplay/wantedSense.js):
//   - the clerk is a witness and calls it in; the store camera records you (a mask hides the face, a smashed recorder
//     loses the footage); stores with a silent alarm send it on their own after a few seconds;
//   - the clerk may keep a shotgun under the counter (the choice: keep them covered, or look away and get shot);
//     armed clerks are common in gun and pawn shops, rare in a burger place;
//   - shoot the clerk and you can empty the register yourself (slower, louder);
//   - a robbed store closes for the rest of the game day (store cooldown, store.state.robbedUntil, saved).
// The intro's payday shop and robbery cafe (src/story/**) run their own robbery and are skipped here.
// Debug: game.interiorsV2.robbery.state(), .start(store) (tests), ?robbery=0 turns it off.
import * as THREE from 'three';
import { reachIK } from './interact.js';
import {
  holdWeapon,
  releaseHands,
  raiseHands,
} from '../../gameplay/gunHold.js';
import {
  buildWeaponModel,
  preloadWeaponLibrary,
} from '../../gameplay/gunModels.js';
import { damageTarget } from '../../gameplay/combat/shared.js';

const OFF = /[?&]robbery=0\b/.test(globalThis.location?.search || '');
// types the story owns (src/story/**): their robbery is scripted
const STORY_TYPES = new Set([
  'payday',
  'cafe_robbery',
  'robbery-cafe',
  'robberyCafe',
]);
const STAFF_ROLES = new Set([
  'clerk',
  'barista',
  'server',
  'host',
  'bartender',
]);
// chance that the clerk keeps a shotgun under the counter, by store type
const ARMED = {
  gunshop: 0.9,
  pawn: 0.5,
  liquor: 0.38,
  'gas-convenience': 0.22,
  grocery: 0.14,
  barber: 0.06,
  boutique: 0.06,
  shoes: 0.06,
  fastfood: 0.05,
};
// base time (s) the clerk needs to empty the register, by store type (a supermarket till is slow, a bodega quick)
const FILL_TIME = {
  grocery: 11,
  gunshop: 10,
  pawn: 10,
  liquor: 8,
  'gas-convenience': 8,
};
// how much cash a till holds on top of the drawer float, by store type
const TAKE = {
  grocery: [380, 1100],
  gunshop: [600, 1600],
  pawn: [500, 1400],
  liquor: [300, 900],
  'gas-convenience': [250, 800],
  fastfood: [160, 520],
  boutique: [300, 950],
  shoes: [260, 820],
  barber: [120, 380],
};
const FEAR_LINES = [
  "Okay, okay! Don't shoot!",
  'Please! Take it, take it!',
  'Easy, easy! I got kids, man!',
  "Alright! Just don't hurt me!",
  "Whoa, whoa! It's not my money anyway!",
];
const SHOUT_LINES = [
  'Faster!',
  'Hurry up!',
  'Move it, now!',
  'Fill the bag!',
  'All of it! Quick!',
];
const DONE_LINES = [
  "That's all of it, I swear!",
  'There! Take it and go!',
  "It's all there!",
];
const SHOTGUN_LINES = [
  'Not today, pendejo!',
  'Not in MY store!',
  'Get out of my store!',
];
const COOLDOWN_LINES = [
  "We already got hit today! There's nothing left!",
  "Again?! The register's empty, man!",
];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rand = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _d = new THREE.Vector3();

// ---------------------------------------------------------------- the cash bag (paper, kraft) and a stack of twenties
function makeBag() {
  const g = new THREE.Group();
  const kraft = new THREE.MeshStandardMaterial({
    color: 0xa47a4c,
    roughness: 0.92,
  });
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.2, 0.1, 2, 3, 1),
    kraft,
  );
  // crumple the paper a little so it does not read as a box
  const pos = body.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const k = 1 + Math.sin(i * 12.9898) * 0.06;
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * (y > 0.05 ? 0.85 : 1) * k);
  }
  body.geometry.computeVertexNormals();
  body.position.y = 0.1;
  const fold = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.03, 0.06), kraft);
  fold.position.set(0, 0.205, 0);
  fold.rotation.x = 0.35;
  const cash = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.02, 0.07),
    new THREE.MeshStandardMaterial({ color: 0x7f9a6a, roughness: 0.8 }),
  );
  cash.position.set(0, 0.21, 0.01);
  cash.rotation.z = 0.25;
  g.add(body, fold, cash);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}
let stackTpl = null;
function loadStack() {
  if (stackTpl) return stackTpl;
  stackTpl = import('three/addons/loaders/GLTFLoader.js')
    .then(({ GLTFLoader }) =>
      new GLTFLoader().loadAsync('/assets/models/mission/money_stack_20.glb'),
    )
    .then((gl) => {
      const s = gl.scene;
      const box = new THREE.Box3().setFromObject(s);
      const size = box.getSize(new THREE.Vector3());
      const k = 0.156 / Math.max(size.x, size.z, 1e-3);
      s.scale.setScalar(k);
      return s;
    })
    .catch(() => null);
  return stackTpl;
}

// ---------------------------------------------------------------- store alarm bell (synthesized: a 7 kHz-ish bell rattle)
function createBell(game) {
  let node = null;
  return {
    start(pos) {
      const ctx = game.audio?.ctx;
      if (!ctx || node || game.audio?.muted) return;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2300;
      const trem = ctx.createOscillator();
      trem.frequency.value = 22;
      const tremGain = ctx.createGain();
      tremGain.gain.value = 0.5;
      const amp = ctx.createGain();
      amp.gain.value = 0.5;
      trem.connect(tremGain).connect(amp.gain);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 2600;
      band.Q.value = 3;
      const out = ctx.createGain();
      out.gain.value = 0;
      osc.connect(amp).connect(band).connect(out).connect(ctx.destination);
      osc.start();
      trem.start();
      node = { osc, trem, out, pos: pos.clone(), t0: performance.now() };
    },
    // louder near the store, fades with distance; rings about a minute, or until you are far away
    update() {
      if (!node) return;
      const P = game.player?.position;
      const d = P ? P.distanceTo(node.pos) : 0;
      if (d > 140 || performance.now() - node.t0 > 70000) {
        this.stop();
        return;
      }
      const vols = game.audio?.busVolumes || {};
      const v =
        0.06 * (vols.master ?? 1) * (vols.sfx ?? 1) * Math.max(0, 1 - d / 70);
      const ctx = game.audio.ctx;
      node.out.gain.setTargetAtTime(
        game.ui?.paused ? 0 : v,
        ctx.currentTime,
        0.1,
      );
    },
    stop() {
      if (!node) return;
      try {
        node.out.gain.setTargetAtTime(0, game.audio.ctx.currentTime, 0.2);
        const n = node;
        setTimeout(() => {
          n.osc.stop();
          n.trem.stop();
        }, 800);
      } catch (e) {
        /* */
      }
      node = null;
    },
    get on() {
      return !!node;
    },
  };
}

// ---------------------------------------------------------------- HUD: "EMPTYING THE REGISTER" bar
function createBar() {
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;left:50%;bottom:17vh;transform:translateX(-50%);z-index:40;pointer-events:none;' +
    'font:800 13px/1 var(--ps-sans,system-ui);letter-spacing:.18em;color:#f4f1ea;text-transform:uppercase;' +
    'text-shadow:0 1px 3px rgba(0,0,0,.8);display:none;text-align:center;width:300px';
  el.innerHTML =
    '<div class="t" style="margin-bottom:7px"></div>' +
    '<div style="height:8px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.25)">' +
    '<div class="f" style="height:100%;width:0;background:#8ff0a4"></div></div>';
  document.body.appendChild(el);
  const t = el.querySelector('.t');
  const f = el.querySelector('.f');
  return {
    show(text, k, color) {
      el.style.display = 'block';
      t.textContent = text;
      f.style.width = Math.round(Math.max(0, Math.min(1, k)) * 100) + '%';
      f.style.background = color || '#8ff0a4';
    },
    hide() {
      el.style.display = 'none';
    },
  };
}

export function createRobbery(game, engine, inter) {
  const P = game.player;
  const bell = createBell(game);
  const bar = createBar();
  let rob = null; // the robbery in progress (one at a time)
  let lastCooldownLine = -99;
  const notify = (t, ms = 2600) => {
    try {
      game.hud?.notify?.(t, ms);
    } catch (e) {
      /* */
    }
  };
  const say = (who, line, ms = 2600) => notify(`${who}: "${line}"`, ms);
  const sfx = (name, pos, volume = 1) => {
    try {
      game.audio?.play?.(name, { position: pos, volume });
    } catch (e) {
      /* */
    }
  };
  const absHour = (hour) =>
    (game.day ?? 0) * 24 + (hour ?? game.timeOfDay ?? 12);
  const clock = () => game.clock?.elapsed ?? performance.now() / 1000;

  // ---------------------------------------------------------------- store queries
  // world prompt anchor of the last help line update() returned (interact.js reads robbery.promptAt)
  let promptAt = null;
  function regPoint(s, reg) {
    const w = s.toWorld(reg.x, reg.z);
    return { x: w.x, y: s.baseY + (reg.y ?? 1.0) + 0.25, z: w.z };
  }
  function registerOf(s) {
    return (s.built?.uses || []).find((u) => u.kind === 'register') || null;
  }
  function clerkOf(s) {
    const L = engine.hooks.people?.live?.get(s);
    if (!L) return null;
    const staff = L.peds.filter(
      (e) => STAFF_ROLES.has(e.role) && e.p.active && !e.p.dead,
    );
    const reg = registerOf(s);
    if (!staff.length || !reg) return null;
    // the one standing closest to the register
    let best = null;
    let bd = Infinity;
    for (const e of staff) {
      const l = s.toLocal(e.p.pos.x, e.p.pos.z, {});
      const d = Math.hypot(l.x - reg.x, l.z - reg.z);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return bd < 3.5 ? best : null;
  }
  function robbable(s) {
    if (
      OFF ||
      !s?.built?.visible ||
      STORY_TYPES.has(s.type) ||
      s.heist ||
      s.sf?.story
    )
      return false;
    return !!registerOf(s);
  }
  const onCooldown = (s, hour) => s.state.robbedUntil > absHour(hour);
  function regWorld(s, reg, out = new THREE.Vector3()) {
    s.toWorld(reg.x, reg.z, out);
    out.y = s.baseY + reg.y;
    return out;
  }
  // the clerk's name from the store profile (owner on small shops), first name only
  function clerkName(s) {
    const n = s.profile?.owner || 'Clerk';
    return String(n).split(' ')[0];
  }
  function armedChance(s) {
    return ARMED[s.type] ?? 0.12;
  }

  // ---------------------------------------------------------------- police: the store's real cameras and recorder
  // The police fallback (wantedSense.ensureStoreSecurity) puts one invisible camera at the room center. V2 stores have
  // real CCTV domes and a recorder (dvr) in the back office: move the police camera / recorder onto them, so what you see
  // is what records you, and smashing the dvr really loses the footage.
  function syncSecurity(s) {
    const sense = game.police?.law?.sense;
    if (!sense || s._secSynced || !s.built?.ctx) return;
    const reg = registerOf(s);
    if (reg) {
      s.counterPos = regWorld(s, reg, new THREE.Vector3());
      s.counterFallback = true; // no extra recorder model: the store has its own dvr
    }
    const key = s.key || s.name;
    let sec = null;
    try {
      sec = sense.ensureStoreSecurity(s);
    } catch (e) {
      sec = null;
    }
    let rec = sense.recorders.get('rec:' + key) || sec?.rec || null;
    let cam = sense.cams.get('store:' + key) || sec?.cam || null;
    if (!rec)
      rec = sense.registerRecorder({
        id: 'rec:' + key,
        name: `${s.name} recorder`,
        position: s.center,
      });
    if (!cam)
      cam = sense.registerCamera({
        id: 'store:' + key,
        kind: 'store',
        name: `Store camera, ${s.name}`,
        position: {
          x: s.counterPos.x,
          y: s.counterPos.y + 2.7,
          z: s.counterPos.z,
        },
        range: 13,
        recorderId: rec.id,
      });
    const domes = s.built.ctx.cameras || [];
    domes.forEach((d, i) => {
      s.toWorld(d.x, d.z, _w);
      const p = { x: _w.x, y: s.baseY + d.y, z: _w.z };
      if (i === 0) {
        cam.pos.set(p.x, p.y, p.z);
        cam.range = (d.range || 11) + 2;
        return;
      }
      sense.registerCamera({
        id: `store:${key}:${i}`,
        kind: 'store',
        name: `Store camera ${i + 1}, ${s.name}`,
        position: p,
        range: (d.range || 11) + 2,
        recorderId: rec.id,
      });
    });
    const dvr = (s.built.uses || []).find((u) => u.kind === 'dvr');
    if (dvr) {
      s.toWorld(dvr.x, dvr.z, _w);
      rec.pos.set(_w.x, s.baseY + dvr.y, _w.z);
    }
    // a recorder smashed on an earlier visit (saved in store.state) stays dead
    if (s.state.dvr === false && !rec.destroyed) {
      rec.destroyed = true;
      for (const cid of rec.cams) {
        const c = sense.cams.get(cid);
        if (c) c.alive = false;
      }
    }
    s._secRec = rec.id;
    s._secSynced = true;
  }
  // the store's dvr was smashed (interact.js 'dvr' use): the police recorder dies with it
  function recorderSmashed(s) {
    const sense = game.police?.law?.sense;
    if (!sense) return;
    syncSecurity(s);
    if (s._secRec) sense.destroyRecorder(s._secRec, 'smashed');
  }

  // ---------------------------------------------------------------- clerk pose hook (runs after the ped's animation)
  function hookPose(p, fn) {
    const c = p.char;
    if (!c || c.__robInner) return;
    const inner = c.update;
    c.__robInner = inner;
    c.update = (dt, anim) => {
      inner.call(c, dt, anim);
      try {
        fn(dt);
      } catch (e) {
        /* the pose is decoration: never break the ped */
      }
    };
  }
  function unhookPose(p) {
    const c = p?.char;
    if (c?.__robInner) {
      c.update = c.__robInner;
      delete c.__robInner;
    }
  }
  function bone(p, n) {
    try {
      return p.char?.getBone?.(n) || null;
    } catch (e) {
      return null;
    }
  }

  // ---------------------------------------------------------------- aiming at the clerk
  // true while the player holds a weapon up and the crosshair is on the clerk's upper body (or very close to it)
  function aimingAt(p) {
    if (!P.aiming || !P.weapon || P.weapon === 'fist') return false;
    const W = game.weapons;
    const def = W?.defs?.[P.weapon];
    if (def?.throw) return false;
    const cam = game.camera;
    if (!cam) return false;
    cam.getWorldDirection(_d);
    _v.set(p.pos.x, p.pos.y + 1.3, p.pos.z).sub(cam.position);
    const dist = _v.length();
    if (dist > 16) return false;
    _v.normalize();
    const melee = !!def?.melee;
    if (melee && P.position.distanceTo(p.pos) > 2.6) return false;
    return _d.dot(_v) > (melee ? 0.8 : 0.975 - Math.min(0.03, 0.4 / dist));
  }
  const armedNow = () =>
    P.weapon && P.weapon !== 'fist' && !game.weapons?.defs?.[P.weapon]?.throw;

  // ---------------------------------------------------------------- start
  function start(s, why = 'aim') {
    if (rob || !robbable(s)) return false;
    const e = clerkOf(s);
    if (!e) return false;
    const hour = game.timeOfDay;
    if (onCooldown(s, hour)) {
      if (clock() - lastCooldownLine > 6) {
        lastCooldownLine = clock();
        say(clerkName(s), pick(COOLDOWN_LINES));
      }
      return false;
    }
    syncSecurity(s);
    const p = e.p;
    const reg = registerOf(s);
    const seed = (s.seed ^ Math.floor(absHour(hour) / 24)) >>> 0;
    const armed = Math.random() < armedChance(s);
    rob = {
      s,
      e,
      p,
      reg,
      who: clerkName(s),
      phase: 'fear',
      t: 0,
      fill: 0,
      boostT: 0,
      boostK: 1,
      shoutCd: 0,
      notAimedT: 0,
      armed,
      // a tough one draws as soon as the fear wears off; the rest only when you look away
      tough: armed && (seed % 4 === 0 || s.type === 'gunshop'),
      fearT: rand(0.9, 1.5),
      fillTime: (FILL_TIME[s.type] ?? 9) * rand(0.9, 1.15),
      bag: null,
      stack: null,
      gun: null,
      fireT: rand(0.9, 1.3),
      take: 0,
      why,
      guests: [],
      reported: false,
    };
    p.robHold = true;
    p.state = 'freeze';
    p.act = 'freeze';
    p.stateT = 1e9;
    p.threat = P.position;
    p.target = null;
    p.speed = 0;
    // the clerk stays at their post behind the counter for the whole robbery (the ped system would drift them)
    const post = e.poi || s.toLocal(p.pos.x, p.pos.z, {});
    rob.home = s.toWorld(post.x, post.z, new THREE.Vector3());
    s.clerk = { x: post.x, z: post.z, persona: { name: rob.who } };
    hookPose(p, (dt) => poseClerk(dt));
    say(rob.who, pick(FEAR_LINES));
    sfx('scream', p.pos, 0.55);
    freezeGuests(s);
    report(s, why === 'aim' ? 2 : 3);
    game.emit?.('robbery:start', { store: s, armed: rob.armed });
    return true;
  }
  // customers drop and cover (they stay inside: running through shelves looks broken)
  function freezeGuests(s) {
    const L = engine.hooks.people?.live?.get(s);
    if (!L) return;
    for (const e of L.peds) {
      if (e === rob.e || !e.p.active || e.p.dead) continue;
      const p = e.p;
      p.robHold = true;
      p.state = 'cower';
      p.act = 'cower';
      p.stateT = 1e9;
      p.threat = P.position;
      p.target = null;
      p.speed = 0;
      e.walk = null;
      rob.guests.push(e);
    }
  }
  // a gunshot makes the ped system send people running: inside a shop they stay down instead
  function holdGuests() {
    for (const e of rob?.guests || []) {
      const p = e.p;
      if (!p.active || p.dead || p.state === 'cower') continue;
      p.state = 'cower';
      p.act = 'cower';
      p.stateT = 1e9;
      p.target = null;
      p.speed = 0;
    }
  }
  function releaseGuests() {
    for (const e of rob?.guests || []) {
      const p = e.p;
      p.robHold = false;
      if (!p.active || p.dead) continue;
      p.state = e.state;
      p.act = e.state;
      p.idleStyle = null;
      p.stateT = 1e9;
    }
  }
  // the crime: the clerk is a witness (calls it in), the camera records, a silent alarm may go out on its own
  function report(s, severity) {
    if (rob.reported) return;
    rob.reported = true;
    // GTA V: every till has a hold-up button. The clerk presses it while you watch the bag fill (sooner in gun and
    // pawn shops); covering the clerk stops the phone call (wantedSense intimidation), not the alarm
    const alarm = true;
    try {
      game.emit?.('crime', {
        type: 'robbery',
        position: P.position.clone(),
        severity,
        witnessed: true,
        store: s,
        witnessName: `${rob.who}, clerk at ${s.name}`,
        alarm,
        alarmName: `${s.name} silent alarm`,
        alarmDelay:
          s.type === 'gunshop' || s.type === 'pawn' ? rand(4, 7) : rand(8, 14),
      });
    } catch (e) {
      console.error('[robbery] crime', e);
    }
    rob.silentAlarm = alarm;
  }

  // ---------------------------------------------------------------- clerk animation per phase
  function poseClerk(dt) {
    const r = rob;
    if (!r || r.p.dead) return;
    const p = r.p;
    if (r.phase === 'fear' || r.phase === 'bag' || r.phase === 'after') {
      r.handsK = Math.min(1, (r.handsK || 0) + dt * 4);
      raiseHands(p.char.root, r.handsK * r.handsK * (3 - 2 * r.handsK));
      return;
    }
    r.handsK = 0;
    if (r.phase === 'fill') {
      // right hand: drawer -> bag -> drawer (0.9 s cycle); left hand holds the bag low in front
      const cyc = (r.t * 1.15) % 1;
      const toDrawer = cyc < 0.5;
      const k = Math.sin(cyc * Math.PI * 2) * 0.5 + 0.5;
      regWorld(r.s, r.reg, _w);
      _w.y += 0.02;
      const hips = bone(p, 'Hips');
      hips?.getWorldPosition(_v);
      const fwd = _d.set(Math.sin(p.heading), 0, Math.cos(p.heading));
      const bagAt = _v.clone().addScaledVector(fwd, 0.32);
      bagAt.y += 0.12;
      const tgt = toDrawer
        ? _w.clone().lerp(bagAt, 1 - k)
        : bagAt.clone().lerp(_w, k * 0.3);
      reachIK(
        bone(p, 'RightArm'),
        bone(p, 'RightForeArm'),
        bone(p, 'RightHand'),
        tgt,
        0.85,
      );
      reachIK(
        bone(p, 'LeftArm'),
        bone(p, 'LeftForeArm'),
        bone(p, 'LeftHand'),
        bagAt
          .clone()
          .addScaledVector(fwd, -0.05)
          .setY(bagAt.y - 0.05),
        0.9,
      );
      if (r.stack) r.stack.visible = cyc > 0.25 && cyc < 0.75;
    } else if (r.phase === 'armed' && r.gun) {
      const aim = _w.set(P.position.x, P.position.y + 1.25, P.position.z);
      holdWeapon(r.gun, p.char.root, { aim, dt, time: clock() });
    }
  }
  function attachTo(p, boneName, obj, pos, rot) {
    const b = bone(p, boneName);
    if (!b) return false;
    b.add(obj);
    const s = 1 / (b.getWorldScale(_v).x || 1);
    obj.scale.multiplyScalar(s);
    obj.position.set(pos[0] * s, pos[1] * s, pos[2] * s);
    obj.rotation.set(rot[0], rot[1], rot[2]);
    return true;
  }
  function beginFill() {
    const r = rob;
    r.phase = 'fill';
    r.t = 0;
    const p = r.p;
    p.state = 'talk';
    p.act = 'talk';
    p.idleStyle = null;
    p.handsUp = false;
    p.stateT = 1e9;
    regWorld(r.s, r.reg, _w);
    p.heading = Math.atan2(_w.x - p.pos.x, _w.z - p.pos.z);
    r.bag = makeBag();
    attachTo(p, 'LeftHand', r.bag, [0, 0.08, 0.04], [Math.PI, 0, 0]);
    loadStack().then((tpl) => {
      if (!tpl || rob !== r || r.phase !== 'fill') return;
      r.stack = tpl.clone();
      attachTo(p, 'RightHand', r.stack, [0, 0.09, 0.03], [0, 0, Math.PI / 2]);
    });
  }
  // the clerk drops the bag on the counter, hands back up
  function handOver() {
    const r = rob;
    r.phase = 'bag';
    r.t = 0;
    const p = r.p;
    r.stack?.removeFromParent();
    r.stack = null;
    const bag = r.bag || makeBag();
    bag.removeFromParent();
    bag.scale.setScalar(1);
    regWorld(r.s, r.reg, _w);
    // on the counter, a little toward the customer side
    const off = r.s.toWorld(r.reg.x + 0.32, r.reg.z + 0.3, new THREE.Vector3());
    bag.position.set(off.x, _w.y - 0.2, off.z);
    bag.rotation.set(0, r.s.facing + rand(-0.6, 0.6), 0);
    game.scene.add(bag);
    r.bag = bag;
    r.bagWorld = bag.position.clone();
    p.state = 'freeze';
    p.act = 'freeze';
    p.stateT = 1e9;
    p.threat = P.position;
    r.take = cashFor(r.s);
    say(r.who, pick(DONE_LINES));
  }
  function cashFor(s) {
    const [a, b] = TAKE[s.type] || [200, 700];
    const drawer = rob.reg?.drawer?.cash || 0;
    const tier =
      s.profile?.tier === 'luxury'
        ? 1.6
        : s.profile?.tier === 'budget'
          ? 0.8
          : 1;
    return Math.round((drawer + rand(a, b)) * tier);
  }
  function grabBag() {
    const r = rob;
    const s = r.s;
    const take = r.take || cashFor(s);
    if (game.wallet?.earn)
      game.wallet.earn(take, {
        hot: true,
        category: 'robbery',
        memo: `Robbed ${s.name}`,
        place: s.name,
      });
    else P.money = (P.money || 0) + take;
    sfx('cash', P.position);
    notify(`Robbed ${s.name}: +$${take.toLocaleString('en-US')}`, 3200);
    r.bag?.removeFromParent();
    r.bag = null;
    if (r.reg?.drawer) r.reg.drawer.cash = 0;
    cooldown(s);
    game.emit?.('robbery', {
      store: s,
      take,
      masked: !!game.headwear?.masked?.(),
    });
    r.phase = 'after';
    r.t = 0;
  }
  // the store closes for the rest of the day and opens the next morning (store cooldown, saved with the interiors)
  function cooldown(s) {
    const now = absHour(game.timeOfDay);
    const nextMorning = (Math.floor(now / 24) + 1) * 24 + (s.hours?.[0] ?? 8);
    s.state.robbedUntil = Math.max(now + 6, nextMorning);
  }
  function startAlarm(s) {
    if (bell.on) return;
    bell.start(s.center.clone().setY(s.baseY + 2.6));
  }

  // ---------------------------------------------------------------- the clerk draws the shotgun
  function drawGun() {
    const r = rob;
    r.phase = 'armed';
    r.t = 0;
    r.fireT = rand(0.7, 1.0);
    const p = r.p;
    r.bag?.removeFromParent();
    r.stack?.removeFromParent();
    r.bag = null;
    r.stack = null;
    p.state = 'talk';
    p.act = 'talk';
    p.handsUp = false;
    p.idleStyle = null;
    p.stateT = 1e9;
    say(r.who, pick(SHOTGUN_LINES), 2200);
    preloadWeaponLibrary(['shotgun'])
      .catch(() => {})
      .then(() => {
        if (rob !== r || r.phase !== 'armed') return;
        try {
          r.gun = buildWeaponModel('shotgun', { lod: 0 });
          game.scene.add(r.gun);
        } catch (e) {
          r.gun = null;
        }
      });
    startAlarm(r.s);
  }
  function clerkFires(dt) {
    const r = rob;
    const p = r.p;
    p.heading = Math.atan2(P.position.x - p.pos.x, P.position.z - p.pos.z);
    r.fireT -= dt;
    if (r.fireT > 0 || !r.gun) return;
    r.fireT = rand(1.1, 1.6);
    const from = r.gun.userData.muzzle
      ? r.gun.localToWorld(_v.copy(r.gun.userData.muzzle))
      : _v.set(p.pos.x, p.pos.y + 1.4, p.pos.z);
    sfx('shotgun', from, 1);
    try {
      game.fx?.muzzleFlash?.(
        from.clone(),
        _d.copy(P.position).sub(from).normalize(),
      );
    } catch (e) {
      /* */
    }
    try {
      game.peds?.panic?.(from.x, from.z, 30, 'shot', false);
    } catch (e) {
      /* */
    }
    const dist = P.position.distanceTo(p.pos);
    const inside = r.s.isInside(P.position);
    const hitK = inside ? Math.max(0.25, 0.85 - dist * 0.05) : 0.12;
    if (Math.random() < hitK) {
      const dmg = Math.round(rand(16, 30) * Math.max(0.45, 1 - dist / 16));
      damageTarget(
        game,
        { kind: 'player' },
        dmg,
        _d.copy(P.position).sub(p.pos),
        'shotgun',
        {
          from: p,
        },
      );
    }
  }

  // ---------------------------------------------------------------- empty the register yourself (clerk down or gone)
  let selfTake = null;
  function selfEmpty(s, dt, inp) {
    const reg = registerOf(s);
    if (!reg) return null;
    const l = s.toLocal(P.position.x, P.position.z, {});
    const near = Math.hypot(l.x - reg.x, l.z - reg.z) < 1.7;
    if (!near) {
      selfTake = null;
      return null;
    }
    if (!selfTake) {
      if (inp?.pressed?.('KeyE')) selfTake = { s, t: 0 };
      promptAt = regPoint(s, reg);
      return 'E  Empty the register';
    }
    selfTake.t += dt;
    bar.show('Emptying the register', selfTake.t / 5, '#ffd25a');
    if (selfTake.t >= 5) {
      rob = rob || { s, reg, who: clerkName(s), guests: [], reported: true };
      rob.reg = reg;
      rob.take = Math.round(cashFor(s) * 0.85);
      grabBag();
      bar.hide();
      selfTake = null;
      return null;
    }
    return 'Emptying the register...';
  }

  // ---------------------------------------------------------------- end / cleanup
  function finish(reason) {
    const r = rob;
    if (!r) return;
    bar.hide();
    if (r.p) {
      unhookPose(r.p);
      try {
        if (r.p.char?.root) releaseHands(r.p.char.root);
      } catch (e) {
        /* */
      }
      r.p.robHold = false;
      if (r.p.active && !r.p.dead) {
        r.p.state = 'talk';
        r.p.act = 'talk';
        r.p.handsUp = false;
        r.p.threat = null;
        r.p.stateT = 1e9;
        r.p.heading = r.s.facing + (r.e?.poi?.ry || 0);
      }
    }
    r.bag?.removeFromParent();
    r.stack?.removeFromParent();
    r.gun?.removeFromParent();
    releaseGuests();
    game.emit?.('robbery:end', { store: r.s, reason });
    rob = null;
  }

  // ---------------------------------------------------------------- events: shots and punches in the store
  function shotNear(d) {
    const s = engine.current;
    if (!s || !d?.origin) return;
    if (!rob) {
      // a gunshot in a shop: the clerk gives up the register (GTA: shoot the ceiling)
      if (d.byPlayer && robbable(s)) start(s, 'shot');
      return;
    }
    if (rob.s !== s) return;
    rob.boostT = 3;
    rob.boostK = 2.6;
    if (rob.phase === 'fill' && Math.random() < 0.3)
      say(rob.who, 'Okay! OKAY!', 1400);
    startAlarm(s);
  }
  game.on?.('shot', shotNear);
  game.on?.('shot:suppressed', shotNear);

  // ---------------------------------------------------------------- per frame (called by interact.update)
  // returns the help text while it owns the prompt, or null
  function update(dt, s, hour) {
    promptAt = null;
    bell.update();
    if (
      rob &&
      (!rob.s.built?.visible || (rob.s !== s && rob.phase !== 'after'))
    ) {
      // left the store mid-robbery: the clerk calls it in (already reported) and hits the alarm
      if (rob.phase === 'fill' || rob.phase === 'fear' || rob.phase === 'bag') {
        startAlarm(rob.s);
        if (rob.phase === 'bag')
          notify('You left the cash on the counter', 2400);
      }
      finish('left');
    }
    if (rob && rob.phase === 'after' && rob.s !== s) finish('done');
    if (!s) return null;
    if (s._secSynced !== true && s.built?.ready) syncSecurity(s);
    if (!rob) {
      if (!robbable(s) || P.state?.inVehicle) return null;
      const e = clerkOf(s);
      if (e) s._clerkPed = e.p;
      else if (s._clerkPed?.dead) s._clerkDown = true;
      if (e && armedNow() && aimingAt(e.p)) start(s, 'aim');
      else if (!e && s._clerkDown && !onCooldown(s, hour)) {
        // the clerk is dead: the register is there for the taking
        return selfEmpty(s, dt, game.input);
      }
      if (!rob) return null;
    }
    const r = rob;
    r.t += dt;
    const p = r.p;
    if (!p || p.dead || !p.active) {
      // shot the clerk: the robbery is now a smash and grab
      if (r.phase !== 'after') {
        s._clerkDown = true;
        startAlarm(s);
        finish('clerk-down');
      }
      return null;
    }
    p.robHold = true;
    if (r.home) {
      p.pos.x = r.home.x;
      p.pos.z = r.home.z;
      p.speed = 0;
      p.target = null;
    }
    holdGuests();
    const aimed = aimingAt(p);
    if (r.phase === 'fear') {
      p.state = 'freeze';
      p.stateT = 1e9;
      if (r.t > r.fearT) {
        if (r.tough) drawGun();
        else beginFill();
      }
      return 'Keep the clerk covered';
    }
    if (r.phase === 'fill') {
      p.state = 'talk';
      p.stateT = 1e9;
      r.notAimedT = aimed ? 0 : r.notAimedT + dt;
      // looked away: an armed clerk goes for the shotgun, the rest slow down and stall
      if (r.armed && r.notAimedT > 0.9 && Math.random() < dt * 2.2) {
        drawGun();
        return null;
      }
      r.shoutCd -= dt;
      if (game.input?.pressed?.('KeyE') && r.shoutCd <= 0) {
        r.shoutCd = 1.4;
        r.boostT = 2.2;
        r.boostK = Math.max(r.boostK, 1.7);
        say(
          game.playerCharacter?.hero === 'mari' ? 'Mari' : 'Nico',
          pick(SHOUT_LINES),
          1300,
        );
        if (Math.random() < 0.35)
          setTimeout(() => say(r.who, "I'm going, I'm going!", 1300), 600);
      }
      r.boostT -= dt;
      if (r.boostT <= 0) r.boostK = 1;
      const rate = (aimed ? 1 : 0.3) * r.boostK;
      r.fill += (dt * rate) / r.fillTime;
      bar.show(
        r.boostK > 1
          ? 'Emptying the register · faster'
          : 'Emptying the register',
        r.fill,
        aimed ? '#8ff0a4' : '#ff7a5a',
      );
      if (r.fill >= 1) {
        bar.hide();
        handOver();
        return null;
      }
      promptAt = { x: p.pos.x, y: (p.pos.y ?? s.baseY) + 1.95, z: p.pos.z };
      return aimed
        ? 'Keep them covered   ·   E  Shout "Faster!"'
        : 'Aim at the clerk or they stall';
    }
    if (r.phase === 'bag') {
      p.state = 'freeze';
      p.stateT = 1e9;
      if (r.armed && !aimed && r.t > 1.2 && Math.random() < dt * 0.9) {
        drawGun();
        return null;
      }
      const d = r.bagWorld
        ? Math.hypot(P.position.x - r.bagWorld.x, P.position.z - r.bagWorld.z)
        : 9;
      if (d < 1.5 && (game.input?.pressed?.('KeyE') || d < 0.9)) {
        grabBag();
        return null;
      }
      if (r.bagWorld)
        promptAt = {
          x: r.bagWorld.x,
          y: (r.bagWorld.y ?? s.baseY + 1) + 0.25,
          z: r.bagWorld.z,
        };
      return d < 1.5 ? 'E  Grab the bag' : 'The bag is on the counter';
    }
    if (r.phase === 'armed') {
      clerkFires(dt);
      return null;
    }
    if (r.phase === 'after') {
      p.state = 'freeze';
      p.stateT = 1e9;
      return null;
    }
    return null;
  }

  return {
    update,
    get promptAt() {
      return promptAt;
    },
    // the door alarm for a shoplifter caught on camera (interact.js theft)
    ringAlarm: (s) => startAlarm(s),
    get alarmOn() {
      return !!bell.on;
    },
    start: (s) => start(s || engine.current, 'test'),
    finish,
    syncSecurity,
    recorderSmashed,
    robbable,
    clerkOf,
    get active() {
      return rob;
    },
    state() {
      if (!rob) return null;
      return {
        store: rob.s.name,
        type: rob.s.type,
        phase: rob.phase,
        t: +rob.t.toFixed(2),
        fill: +rob.fill?.toFixed?.(2),
        armed: rob.armed,
        tough: rob.tough,
        take: rob.take,
        alarm: rob.silentAlarm,
      };
    },
    // tests: force the next robbery's clerk armed / unarmed
    _force(o) {
      if (rob) Object.assign(rob, o);
    },
  };
}

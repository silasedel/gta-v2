// GRAPPLE: grabbing, holding, throwing, shoving and tackling people, for the player and for NPCs (game.grapple).
//
// Player (keyboard G, controller B; B only takes over from crouch while someone is within reach):
//   tap G             shove (both hands into the chest; they stumble, sometimes fall)
//   hold G            grab and hold (collar from the front, upper arms from behind); walk to drag them
//     G again           throw them to the ground (toward your move direction, else a hip toss to the side)
//     Space             shove them away
//     LMB               knee to the body
//   sprint + G        diving tackle: both go down, you get up first
//   grabbed?          mash G or Space (pad B or A), or hold it, to break free
//
// Grabs connect only when the hands can reach: shoulder bones (after a short lunge) against the victim's limb capsules
// (actors.js reachTest). A tackle connects when the diving body's capsules touch the victim's (bodiesTouch, tested on
// the posed skeleton in the late pass). Falls are the shared active ragdoll (src/npc/ragdoll.js via peds.knockDown,
// police units through their own small pool, the player through game.playerRagdoll) with the throw's momentum.
//
// NPC API (subway guards, police):
//   const h = game.grapple.npcGrab(npc, game.player, { line, strength, timeout, takedown, hold, onEscape, onTimeout,
//     onMiss })
//   npc: a street ped (game.peds.list), a police unit, or a staged character ({ root, character }).
//   Returns null when the NPC cannot reach (more than ~1.4 m, height, busy player). The NPC lunges, and the hold only
//   starts if its hands reach the player's skeleton; h.state: 'reach' | 'hold' | 'escaped' | 'held' | 'missed' |
//   'released' | 'takedown'. h.release(), h.takedown(dir?), h.progress (0..1 break-free meter).
//   Events: grapple:npcGrab, grapple:npcHold, grapple:npcMiss, grapple:escape, grapple:held, grapple:end, and for the
//   player's moves grapple:grab, grapple:throw, grapple:shove, grapple:tackle, grapple:knee, grapple:break.
//
// Police tackle (src/gameplay/police/tackle.js decides when an officer dives):
//   game.grapple.npcTackle(unit, { strength, window, onEscape, onPinned }) the dive connects: both go down, then the
//     break-free meter on the ground (mash G / Space); full before `window` s = he gets away, else pinned (cuffed).
//   game.grapple.copDive(unit, dir) the dive misses: the officer lands on his face.
//   Events: grapple:tackled, grapple:tackleEscape, grapple:pinned.
import * as THREE from 'three';
import {
  ensureCombat,
  claimPlayer,
  releasePlayer,
  rayStatic,
} from '../combat/shared.js';
import { hitTargets } from '../hitZones.js';
import { sfx, rand, pick, groundAt, tryCall } from '../util.js';
import { createRagdollSystem } from '../../npc/ragdoll.js';
import { say } from '../../activities/common.js';
import {
  actorOf,
  reachTest,
  bodiesTouch,
  torsoRadius,
  torsoGap,
  boneWorld,
} from './actors.js';
import {
  smooth,
  holdPose,
  pushPose,
  throwPose,
  divePose,
  spineLayer,
  createEmphasis,
} from './pose.js';

export const order = 120;

const OWNER = 'grapple';
const REACH_T = 0.2; // s of lunge before the hands close (tap released before this = shove)
const LUNGE = 0.45; // m the lunge may cover
const TACKLE_MIN_SPEED = 4.2; // m/s
const COP_LINES = [
  'Stop resisting!',
  'Get down! Get down!',
  'I got him! I got him!',
  "You're not going anywhere!",
];
const DOWN_STATES = new Set([
  'down',
  'dead',
  'gettingUp',
  'swim',
  'bench',
  'sunbathe',
]);

export async function initV2(game) {
  const P = game.player;
  const C = ensureCombat(game);
  const G = () => C.G;
  const E = createEmphasis(game);
  const now = () => game.clock?.elapsed ?? 0;
  const me = () => actorOf(game, P);

  const S = {
    move: null, // the player's current grapple move
    grabbed: null, // an NPC's hold on the player (npcGrab handle)
    tackled: null, // an officer's tackle has the player on the ground (npcTackle handle)
    falls: [], // people on the ground from a throw or tackle (thud, get-up, fight back)
    copDowns: [], // police units on the ground (own ragdoll pool)
    copCd: new WeakMap(),
    mash: 0,
    padB: false,
    late: 0,
    stats: {
      grabs: 0,
      misses: 0,
      throws: 0,
      shoves: 0,
      tackles: 0,
      tackleHits: 0,
      escapes: 0,
    },
    log: [],
  };
  let nextId = 1;
  let copRag = null;

  function log(kind, data = {}) {
    S.log.push({ t: +now().toFixed(2), kind, ...data });
    if (S.log.length > 200) S.log.shift();
    tryCall('grapple.emit', () => game.emit?.('grapple:' + kind, data));
  }

  // ---------------------------------------------------------------- input
  tryCall('grapple.binding', () =>
    game.bindings?.register?.({
      id: 'grapple',
      label: 'Grab (hold) / shove (tap) / tackle (sprint)',
      group: 'On foot',
      context: 'foot',
      key: 'KeyG',
      pad: 'B',
      exclusive: () => S.padB,
    }),
  );
  // mashing counts every press, also several in one frame (the frame-based input keeps only one)
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyG' || e.code === 'Space') S.mash++;
  });
  const inp = () => game.input || { pressed: () => false, down: () => false };
  const glyph = (id, fallback) =>
    tryCall('glyph', () => game.bindings?.glyph?.(id), null) || fallback;

  // move input in world space (camera relative), {x, z, len}
  function moveInput() {
    const i = inp();
    let f = (i.down('KeyW') ? 1 : 0) - (i.down('KeyS') ? 1 : 0);
    let r = (i.down('KeyD') ? 1 : 0) - (i.down('KeyA') ? 1 : 0);
    if (i.padMove) {
      f -= i.padMove.y || 0;
      r += i.padMove.x || 0;
    }
    const yaw = game.cameraYaw ?? P.heading + Math.PI;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const x = fx * f - fz * r;
    const z = fz * f + fx * r;
    const len = Math.hypot(x, z);
    return len > 0.15
      ? { x: x / len, z: z / len, len: Math.min(1, len) }
      : null;
  }

  // ---------------------------------------------------------------- the prompt / meter pill
  let pillEl = null;
  // world prompt rows on the player (user, Nov 21): the grip's key rows and the break-free mash ring sit on Nico, not in a
  // pill at the bottom of the screen. pill(null) clears them too.
  function wprompt(rows) {
    if (!game.prompts) return false;
    game.prompts.set(
      'grapple',
      rows
        ? {
            at: 'player',
            rows,
            priority: 15,
            offset: [34, -24],
            occlude: false,
          }
        : null,
    );
    return true;
  }
  function pill(html) {
    if (!html) wprompt(null);
    if (!pillEl) {
      pillEl = document.createElement('div');
      pillEl.style.cssText =
        'position:fixed;left:50%;bottom:23%;transform:translateX(-50%);z-index:45;pointer-events:none;' + // above two subtitle lines
        'padding:7px 16px;border-radius:18px;background:rgba(10,12,16,.72);color:#fff;' +
        'font:600 15px/1.3 Inter,system-ui,sans-serif;letter-spacing:.02em;white-space:nowrap;' +
        'box-shadow:0 4px 18px rgba(0,0,0,.35);transition:opacity .15s;opacity:0';
      document.body.appendChild(pillEl);
    }
    if (!html) {
      pillEl.style.opacity = '0';
      return;
    }
    if (pillEl.innerHTML !== html) pillEl.innerHTML = html;
    pillEl.style.opacity = '1';
  }
  function meterHtml(text, k) {
    const pct = Math.round(Math.max(0, Math.min(1, k)) * 100);
    return (
      `${text}<span style="display:inline-block;width:120px;height:8px;margin-left:10px;border-radius:4px;` +
      'background:rgba(255,255,255,.18);vertical-align:middle;overflow:hidden">' +
      `<span style="display:block;height:100%;width:${pct}%;background:#ff5a4a"></span></span>`
    );
  }

  // ---------------------------------------------------------------- targets
  function grabbable(tg) {
    const o = tg.obj;
    if (tg.kind === 'ped')
      return !o.rag && !o.grappleDrive && !DOWN_STATES.has(o.state);
    if (tg.kind === 'cop') return !o.rag && !o.cuffing;
    return false;
  }
  // nearest person in front within `maxD` (center distance) and the cone, scored by distance and angle
  function bestTarget(maxD, cone) {
    let best = null;
    let bs = Infinity;
    const fx = Math.sin(P.heading);
    const fz = Math.cos(P.heading);
    for (const tg of hitTargets(game, G(), P.position, maxD + 0.5)) {
      if (!grabbable(tg)) continue;
      const dx = tg.pos.x - P.position.x;
      const dz = tg.pos.z - P.position.z;
      const d = Math.hypot(dx, dz);
      if (d > maxD || d < 0.05 || Math.abs(tg.pos.y - P.position.y) > 0.9)
        continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      if (ang > cone) continue;
      const s = d + ang * 0.8;
      if (s < bs) {
        bs = s;
        best = tg;
      }
    }
    return best ? actorOf(game, best.obj) : null;
  }

  function canAct() {
    const ui = game.ui || {};
    return (
      !P.state.inVehicle &&
      !P.swimming &&
      !P.ragdoll &&
      !P.script &&
      P.health > 0 &&
      P.state.grounded !== false &&
      !ui.paused &&
      !ui.phoneOpen &&
      !ui.dead &&
      !ui.arrested &&
      !ui.busted
    );
  }

  // ---------------------------------------------------------------- player script (claimed through combat/shared)
  function claim(anim) {
    const script = {
      lock: true,
      grapple: true,
      fixed: (dt) => fixedStep(dt),
      anim,
    };
    return claimPlayer(game, OWNER, script) ? script : null;
  }
  function unclaim() {
    releasePlayer(game, OWNER);
    if (P.script?.grapple) P.script = null;
  }
  // guns away while the hands are busy (back when the move ends)
  function holster() {
    if (
      P.weapon &&
      P.weapon !== 'fist' &&
      !game.weapons?.defs?.[P.weapon]?.melee
    ) {
      S.prevWeapon = P.weapon;
      P.weapon = 'fist';
      tryCall('weaponChange', () =>
        game.emit?.('weaponChange', { weapon: 'fist' }),
      );
    }
  }
  function unholster() {
    if (!S.prevWeapon) return;
    if (P.weapon === 'fist') {
      P.weapon = S.prevWeapon;
      tryCall('weaponChange', () =>
        game.emit?.('weaponChange', { weapon: P.weapon }),
      );
    }
    S.prevWeapon = null;
  }

  // player movement for the scripted moves: kinematic, stopped by walls (ray at chest height)
  function stepPlayer(dx, dz, extraReach = 0) {
    const len = Math.hypot(dx, dz);
    if (len < 1e-5) return 0;
    const o = new THREE.Vector3(P.position.x, P.position.y + 1.1, P.position.z);
    const d = new THREE.Vector3(dx / len, 0, dz / len);
    const hit = rayStatic(game, o, d, len + 0.35 + extraReach, false);
    let k = 1;
    if (hit) k = Math.max(0, (hit.t - 0.35 - extraReach) / len);
    if (k <= 0) return 0;
    const x = P.position.x + dx * k;
    const z = P.position.z + dz * k;
    const y = groundAt(game, x, z, P.position.y + 1.2);
    const gy = Math.abs(y - P.position.y) < 0.5 ? y : P.position.y;
    game.movePlayerTo(x, gy, z);
    return len * k;
  }

  // ---------------------------------------------------------------- holding someone (or being held): who drives whom
  const DRIVE_ANIM = { speed: 0, grounded: true };
  const CAP_STRUGGLE = !/[?&]capgrapple=0\b/.test(
    globalThis.location?.search || '',
  );
  // Take a person out of their own AI while a hold lasts; `place` is read every frame.
  function takeOver(a, place) {
    a.hold = place;
    const o = a.obj;
    if (a.kind === 'ped') {
      o.speed = 0;
      o.grappleDrive = (dt) => drivePed(a, dt);
      tryCall('ped.collider', () => o.collider?.setEnabled(false));
    } else if (a.kind === 'cop') {
      o.staggerT = Math.max(o.staggerT || 0, 0.5);
      tryCall('cop.collider', () => o.collider?.setEnabled(false));
    }
  }
  function giveBack(a) {
    if (!a) return;
    a.hold = null;
    const o = a.obj;
    if (a.kind === 'ped') {
      o.grappleDrive = null;
      o.teleported = true;
      o.nav = tryCall('nav', () => game.peds?._nav?.navFromPos?.(o), o.nav);
      if (o.state !== 'down' && o.state !== 'dead')
        tryCall('ped.collider', () => o.collider?.setEnabled(true));
      tryCall('ped.body', () =>
        o.body?.setTranslation(
          { x: o.pos.x, y: o.pos.y + 0.9, z: o.pos.z },
          true,
        ),
      );
    } else if (a.kind === 'cop') {
      if (!o.rag) tryCall('cop.collider', () => o.collider?.setEnabled(true));
      tryCall('cop.body', () =>
        o.body?.setTranslation(
          { x: o.pos.x, y: o.pos.y + 0.9, z: o.pos.z },
          true,
        ),
      );
    }
  }
  // a held street ped: placed and animated here (peds.js skips its own update while grappleDrive is set)
  function drivePed(a, dt) {
    const o = a.obj;
    const h = a.hold;
    if (h) placeHeld(a, h);
    o.root.visible = true;
    o.char.setLOD?.(1);
    const anim = Object.assign({}, DRIVE_ANIM, h?.anim || null);
    o.char.update(dt, anim);
    if (h?.anim) h.anim.hit = false;
  }
  // where a held / holding NPC stands this frame: relative to the player
  function placeHeld(a, h) {
    const k = smooth(h.t / 0.16);
    const tx = P.position.x + Math.sin(h.baseHeading()) * h.dist + h.jx;
    const tz = P.position.z + Math.cos(h.baseHeading()) * h.dist + h.jz;
    const x = h.from.x + (tx - h.from.x) * k;
    const z = h.from.z + (tz - h.from.z) * k;
    const want = h.heading();
    const dh = Math.atan2(Math.sin(want - h.fromH), Math.cos(want - h.fromH));
    a.place(x, P.position.y, z, h.fromH + dh * k);
  }
  function makePlace(a, dist, headingFn) {
    const from = a.pos(new THREE.Vector3());
    return {
      t: 0,
      from,
      fromH: a.heading,
      dist,
      jx: 0,
      jz: 0,
      baseHeading: () => P.heading,
      heading: headingFn,
      anim: { hit: false },
    };
  }
  // chest-to-chest spacing for a hold, from both bodies' measured torso depth
  function holdDistance(g, v, front) {
    const r = torsoRadius(g.char) + torsoRadius(v.char);
    return r + (front ? 0.26 : 0.1);
  }

  // ---------------------------------------------------------------- falls (ragdoll) and get-ups
  // One place that decides how a person goes down (the shared active ragdoll today; game.ragdoll when it lands).
  function fall(a, o) {
    const dir = o.dir;
    const v = o.speed ?? 3;
    const pos = a.pos(new THREE.Vector3());
    const point = pos.clone().setY(pos.y + (o.high ? 1.3 : 1.0));
    const vel = { x: dir.x * v, y: o.up ?? 0.6, z: dir.z * v };
    const impulse = new THREE.Vector3(
      dir.x * v * 9,
      (o.up ?? 0.6) * 4,
      dir.z * v * 9,
    );
    const entry = {
      a,
      t: 0,
      thud: false,
      kick: o.kick ?? 0.3,
      gy: groundAt(game, pos.x, pos.z, pos.y + 1.2),
      kind: o.kind,
      tough: false,
      sawGetUp: false,
    };
    if (a.kind === 'ped') {
      const ped = a.obj;
      ped.health = Math.max(1, (ped.health ?? 100) - (o.damage ?? 5));
      const kd = game.peds?.knockDown;
      if (!kd) return false;
      kd(ped, new THREE.Vector3(dir.x, 0, dir.z), {
        kind: 'melee',
        strength: o.strength ?? 0.12,
        lethal: false,
        balance: false,
        vel,
        spin: o.spin ?? 0,
        point,
        impulse,
      });
      ped.getUpT = rand(o.getUp?.[0] ?? 2.2, o.getUp?.[1] ?? 3.2);
      ped.stayDownUntil = now() + (o.stayDown ?? 1.2);
      entry.tough = !!ped.tough || Math.random() < 0.28;
    } else if (a.kind === 'cop') {
      if (
        !copFall(a.obj, {
          vel,
          impulse,
          point,
          strength: o.strength,
          stayDown: o.stayDown,
        })
      )
        return false;
    } else return false;
    S.falls.push(entry);
    return true;
  }

  // police units have no non-lethal ragdoll of their own: a small pool here, with the unit's own get-up clip
  const COP_DOWN = { frozen: true, meshes: [], grapple: true }; // police.js skips the unit's visuals while u.rag is set
  function copFall(u, o) {
    if (!copRag)
      copRag = tryCall(
        'grapple.copRag',
        () => createRagdollSystem(game, 3),
        null,
      );
    if (!copRag || !u.char?.getBone || u.rag) return false;
    u.char.root.position.copy(u.pos);
    u.char.root.rotation.y = u.heading;
    u.char.root.updateMatrixWorld(true);
    const rd = tryCall(
      'grapple.copRag.start',
      () =>
        copRag.start(u.char, {
          vel: o.vel,
          hit: { impulse: o.impulse, point: o.point },
          kind: 'melee',
          strength: o.strength ?? 0.15,
          lethal: false,
          balance: false,
        }),
      null,
    );
    if (!rd) return false;
    u.rag = COP_DOWN;
    u.staggerT = 99;
    tryCall('cop.collider', () => u.collider?.setEnabled(false));
    S.copDowns.push({ u, rd, t: 0, stayDown: o.stayDown ?? 1.5, phase: 'rag' });
    return true;
  }
  function copDownTick(dt) {
    if (copRag && copRag.active.length)
      tryCall('grapple.copRag.update', () => copRag.update(dt));
    for (let i = S.copDowns.length - 1; i >= 0; i--) {
      const c = S.copDowns[i];
      const u = c.u;
      c.t += dt;
      const gone =
        !u.active || u.dead || (c.phase === 'rag' && u.rag !== COP_DOWN);
      if (gone) {
        if (c.phase === 'rag')
          tryCall('copRag.remove', () => copRag.remove(c.rd));
        if (u.rag === COP_DOWN) u.rag = null;
        // despawned while down: units are pooled, and the next officer out of this one must not start stunned
        if (!u.active) u.staggerT = 0;
        restoreUpdate(u.char);
        S.copDowns.splice(i, 1);
        continue;
      }
      if (c.phase === 'rag') {
        const p = copRag.pelvisPos(c.rd);
        if (p) u.pos.set(p.x, groundAt(game, p.x, p.z, p.y + 0.5), p.z);
        u.staggerT = 99;
        if ((copRag.readyToGetUp(c.rd) && c.t > c.stayDown) || c.t > 7)
          copGetUp(c);
      } else if (c.phase === 'getup') {
        u.staggerT = Math.max(u.staggerT, 0.2);
        if (c.t > 2.5) {
          restoreUpdate(u.char);
          u.staggerT = 0;
          S.copDowns.splice(i, 1);
        }
      }
    }
  }
  function copGetUp(c) {
    const u = c.u;
    const info = copRag.poseInfo(c.rd);
    if (info) {
      const hx = info.head.x - info.pelvis.x;
      const hz = info.head.z - info.pelvis.z;
      const face = info.faceUp ? 'back' : 'fwd';
      u.heading = face === 'back' ? Math.atan2(-hx, -hz) : Math.atan2(hx, hz);
      u.pos.set(
        info.pelvis.x,
        groundAt(game, info.pelvis.x, info.pelvis.z, info.pelvis.y + 0.5),
        info.pelvis.z,
      );
      u.char.root.position.copy(u.pos);
      u.char.root.rotation.y = u.heading;
      copRag.handoff(c.rd);
      u.char.snapshotPose?.(0.6);
      injectUpdate(u.char, { getUp: face, speed: 0 });
    } else copRag.remove(c.rd);
    u.rag = null;
    tryCall('cop.collider', () => u.collider?.setEnabled(true));
    tryCall('cop.body', () =>
      u.body?.setTranslation(
        { x: u.pos.x, y: u.pos.y + 0.9, z: u.pos.z },
        true,
      ),
    );
    c.phase = 'getup';
    c.t = 0;
  }
  // the police update passes its own animation input: merge the get-up into it while it plays
  function injectUpdate(char, extra) {
    if (char.__grappleUpdate) return;
    const orig = char.update;
    char.__grappleUpdate = orig;
    char.update = (dt, anim = {}) =>
      orig.call(char, dt, Object.assign({}, anim, extra));
  }
  function restoreUpdate(char) {
    if (!char?.__grappleUpdate) return;
    char.update = char.__grappleUpdate;
    char.__grappleUpdate = null;
  }

  // thud when the body lands, and what people do once they are back up
  function fallsTick(dt) {
    for (let i = S.falls.length - 1; i >= 0; i--) {
      const f = S.falls[i];
      f.t += dt;
      const hips = boneWorld(f.a.char, 'Hips', new THREE.Vector3());
      if (
        !f.thud &&
        f.t > 0.12 &&
        ((hips && hips.y - f.gy < 0.3) || f.t > 0.85)
      ) {
        f.thud = true;
        const p = hips || f.a.pos(new THREE.Vector3());
        const surf =
          tryCall(
            'surface',
            () => game.footSurfaceAt?.(p.x, f.gy, p.z),
            null,
          ) || 'concrete';
        sfx(game, 'bodyfall_' + surf, p, 1);
        sfx(game, 'punch_hit', p, 0.45);
        if (p.distanceTo(P.position) < 12) E.kick(f.kick, 3);
        log('impact', { kind: f.kind, who: f.a.kind });
      }
      const o = f.a.obj;
      if (f.a.kind === 'ped') {
        if (o.state === 'gettingUp') f.sawGetUp = true;
        else if (f.sawGetUp && o.state === 'flee') {
          if (f.tough) startFight(o);
          S.falls.splice(i, 1);
          continue;
        }
      }
      if (f.t > 14) S.falls.splice(i, 1);
    }
  }
  function startFight(ped) {
    ped.state = 'fight';
    ped.stateT = rand(6, 10);
    ped.foughtBack = true;
    ped.hitCd = 0.6;
    ped.guard = true;
    ped.idleStyle = null;
    ped.leaveGroup = true;
  }
  function voice(a, kind) {
    const p = a.pos(new THREE.Vector3());
    tryCall('pedVoice', () =>
      game.emit?.('pedVoice', {
        kind,
        position: p,
        ped: a.obj,
        female: a.female,
        personality: a.obj?.personality,
      }),
    );
  }

  // ---------------------------------------------------------------- player moves
  function startReach() {
    const victim = bestTarget(1.9, 1.05);
    const script = claim({ speed: 0, grounded: true });
    if (!script) return;
    holster();
    let dir = new THREE.Vector3(Math.sin(P.heading), 0, Math.cos(P.heading));
    if (victim) {
      const vp = victim.pos(new THREE.Vector3());
      dir = new THREE.Vector3(
        vp.x - P.position.x,
        0,
        vp.z - P.position.z,
      ).normalize();
    }
    S.move = { mode: 'reach', t: 0, victim, dir, tap: false, lunged: 0, k: 0 };
    sfx(game, 'swing', P.position, 0.35);
  }

  function reachFixed(m, dt) {
    const want = Math.atan2(m.dir.x, m.dir.z);
    const dh = Math.atan2(
      Math.sin(want - P.heading),
      Math.cos(want - P.heading),
    );
    P.heading += dh * Math.min(1, dt * 18);
    if (m.lunged >= LUNGE || m.t > REACH_T) {
      m.lungeDone = true;
      return;
    }
    let room = LUNGE - m.lunged;
    if (m.victim) {
      const vp = m.victim.pos(new THREE.Vector3());
      const d = Math.hypot(vp.x - P.position.x, vp.z - P.position.z);
      room = Math.min(room, d - holdDistance(me(), m.victim, true) - 0.04);
    }
    const step = Math.min(room, 3.0 * dt);
    const moved = step > 0 ? stepPlayer(m.dir.x * step, m.dir.z * step) : 0;
    m.lunged += moved;
    if (room <= 0.005 || moved < step * 0.5) m.lungeDone = true;
  }

  function resolveReach(m) {
    const v = m.victim;
    let rt = null;
    if (v && v.alive)
      rt = reachTest(me(), v, { step: 0.05, cone: 1.1, pad: 0.02 });
    S.lastReach = rt
      ? {
          ok: rt.ok,
          gap: +(rt.gap ?? 9).toFixed(3),
          dist: +(rt.dist ?? 9).toFixed(3),
          why: rt.why,
        }
      : { ok: false, why: 'nobody' };
    if (!rt?.ok) {
      S.stats.misses++;
      log('miss', { reason: S.lastReach.why, dist: S.lastReach.dist });
      S.move = { mode: 'whiff', t: 0, point: whiffPoint() };
      return;
    }
    if (m.tap) startShove(v, false);
    else startHold(v, rt.front);
  }
  function whiffPoint() {
    return P.position
      .clone()
      .add(
        new THREE.Vector3(
          Math.sin(P.heading) * 0.75,
          1.3,
          Math.cos(P.heading) * 0.75,
        ),
      );
  }

  function startHold(v, front) {
    const d = holdDistance(me(), v, front);
    const place = makePlace(v, d, () =>
      front ? P.heading + Math.PI : P.heading,
    );
    takeOver(v, place);
    // base layer under the IK: the held person pulls and twists against the grip (captured CMU take, anim.js
    // 'struggle', Nov 21 pm; '?capgrapple=0' = the standing idle as before)
    if (CAP_STRUGGLE) place.anim.idleStyle = 'struggle';
    const tough = v.kind === 'cop' || !!v.obj.tough;
    S.move = {
      mode: 'hold',
      t: 0,
      victim: v,
      front,
      place,
      breakT:
        v.kind === 'cop' ? rand(2.2, 3.4) : rand(3.5, 6.5) * (tough ? 0.65 : 1),
      kneeCd: 0,
      kneeT: 0,
      struggle: 0.6,
    };
    P.script.anim = { speed: 0, grounded: true };
    S.stats.grabs++;
    voice(v, 'gasp');
    sfx(
      game,
      'punch_light',
      v.pos(new THREE.Vector3()).setY(P.position.y + 1.3),
      0.5,
    );
    E.kick(0.18, 2);
    tryCall('crime', () =>
      G().reportCrime?.('assault', v.pos(new THREE.Vector3()), v.obj),
    );
    tryCall('panic', () =>
      game.peds?.panic?.(P.position.x, P.position.z, 14, 'hit'),
    );
    log('grab', { target: v.kind, front, dist: +d.toFixed(2) });
  }

  function holdTick(m, dt) {
    const v = m.victim;
    if (!v.alive) {
      endMove('victim gone');
      return;
    }
    const i = inp();
    m.kneeCd -= dt;
    m.kneeT = Math.max(0, m.kneeT - dt);
    m.place.t += dt;
    // the struggle: they pull side to side, harder when fresh
    const sw = Math.sin(m.t * 3.1) * 0.035 * m.struggle;
    const ax = Math.cos(P.heading);
    const az = -Math.sin(P.heading);
    m.place.jx = ax * sw;
    m.place.jz = az * sw;
    if (v.kind !== 'ped') placeHeld(v, m.place);
    if (v.kind === 'cop') v.obj.staggerT = Math.max(v.obj.staggerT || 0, 0.3);
    if (i.pressed('KeyG') && m.t > 0.15) {
      startThrow(m);
      return;
    }
    if (i.pressed('Space')) {
      const vv = v;
      endMove('shove', true);
      startShove(vv, true);
      return;
    }
    if (i.mouseClicked && m.kneeCd <= 0) knee(m);
    if (m.t > m.breakT) victimBreaks(m);
    if (
      wprompt([
        { key: 'G', label: 'Throw' },
        { key: 'Space', label: 'Shove away' },
        { key: 'Mouse0', label: 'Knee' },
      ])
    )
      return;
    pill(
      `<b>${glyph('grapple', 'G')}</b> throw &nbsp;·&nbsp; <b>${glyph('jump', 'Space')}</b> shove away` +
        ` &nbsp;·&nbsp; <b>${glyph('fire', 'LMB')}</b> knee`,
    );
  }
  // dragging: slow walk, the camera turns the pair
  function holdFixed(m, dt) {
    const mv = moveInput();
    if (!mv) {
      P.script.anim.speed = 0;
      return;
    }
    const fwdDot = mv.x * Math.sin(P.heading) + mv.z * Math.cos(P.heading);
    const speed = (fwdDot > 0 ? 1.15 : 0.85) * mv.len;
    // face the camera's forward so the victim goes where you look
    const yaw = (game.cameraYaw ?? P.heading + Math.PI) + Math.PI;
    const dh = Math.atan2(Math.sin(yaw - P.heading), Math.cos(yaw - P.heading));
    P.heading += dh * Math.min(1, dt * 2.2);
    const extra = fwdDot > 0 ? m.place.dist + 0.3 : 0;
    const moved = stepPlayer(mv.x * speed * dt, mv.z * speed * dt, extra);
    P.script.anim.speed = moved > 0 ? speed : 0;
  }

  function knee(m) {
    m.kneeCd = 0.55;
    m.kneeT = 0.3;
    m.breakT += 0.9;
    m.struggle = Math.max(0.25, m.struggle - 0.2);
    const v = m.victim;
    const p = v.pos(new THREE.Vector3()).setY(P.position.y + 1.0);
    if (v.kind === 'ped') {
      v.obj.health = Math.max(1, (v.obj.health ?? 100) - 9);
      m.place.anim.hit = true;
    } else if (v.kind === 'cop') v.obj.health = Math.max(1, v.obj.health - 9);
    sfx(game, 'punch_heavy', p, 0.95); // a knee to the gut: the deep body thump
    voice(v, 'shove');
    E.kick(0.15, 1.5);
    log('knee', { target: v.kind });
  }

  function victimBreaks(m) {
    const v = m.victim;
    const pushDir = new THREE.Vector3(
      Math.sin(P.heading),
      0,
      Math.cos(P.heading),
    );
    endMove('break');
    if (v.kind === 'ped') {
      const o = v.obj;
      o.knock.set(pushDir.x * 2.2, 0, pushDir.z * 2.2);
      o.shoveT = 0.4;
      if (o.tough || Math.random() < 0.35) startFight(o);
      else {
        o.state = 'flee';
        o.fleeT = rand(4, 7);
        o.threat = { x: P.position.x, z: P.position.z };
        o.scream = true;
      }
    }
    // he wrenches free: a short stagger back
    const script = claim({ speed: 0, grounded: true, hit: true });
    if (script)
      S.move = { mode: 'stagger', t: 0, dir: pushDir.clone().negate() };
    voice(v, 'shove');
    S.stats.escapes++;
    log('break', { by: v.kind });
  }

  function throwDir(m) {
    const mv = moveInput();
    if (mv) return new THREE.Vector3(mv.x, 0, mv.z);
    const side = Math.random() < 0.5 ? 1 : -1;
    m.side = side;
    // a hip toss: across the body, a little forward
    const a = P.heading + (m.front ? side * 1.1 : side * 0.35);
    return new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
  }
  function startThrow(m) {
    const dir = throwDir(m);
    S.move = {
      mode: 'throw',
      t: 0,
      victim: m.victim,
      front: m.front,
      place: m.place,
      dir,
      side: m.side || 1,
      released: false,
    };
  }
  function throwTick(m) {
    const v = m.victim;
    if (!m.released && m.t >= 0.16) {
      m.released = true;
      giveBack(v);
      const ok = fall(v, {
        dir: m.dir,
        speed: 3.4,
        up: 0.9,
        spin: 1.2 * m.side,
        strength: 0.12,
        getUp: [2.4, 3.4],
        stayDown: 1.4,
        kind: 'throw',
        kick: 0.35,
        damage: 6,
      });
      S.stats.throws++;
      voice(v, 'gasp');
      sfx(game, 'swing_heavy', P.position, 0.5);
      tryCall('crime', () =>
        G().reportCrime?.('assault', v.pos(new THREE.Vector3()), v.obj),
      );
      log('throw', {
        target: v.kind,
        ragdoll: ok,
        dir: [+m.dir.x.toFixed(2), +m.dir.z.toFixed(2)],
      });
    }
    if (!m.released && v.kind !== 'ped') placeHeld(v, m.place);
    if (m.t >= 0.6) endMove('thrown');
  }

  function startShove(v, fromHold) {
    if (!P.script?.grapple) {
      if (!claim({ speed: 0, grounded: true })) return;
    }
    const point = v.pos(new THREE.Vector3()).setY(P.position.y + 1.3);
    S.move = { mode: 'shove', t: 0, victim: v, point, fromHold, done: false };
  }
  function shoveTick(m) {
    const v = m.victim;
    if (!m.done && m.t >= 0.08) {
      m.done = true;
      const d = v.pos(new THREE.Vector3()).sub(P.position).setY(0);
      if (d.lengthSq() < 1e-4)
        d.set(Math.sin(P.heading), 0, Math.cos(P.heading));
      d.normalize();
      applyShove(v, d, m.fromHold);
    }
    if (m.t >= 0.32) endMove('shove');
  }
  function applyShove(v, d, hard) {
    S.stats.shoves++;
    const p = v.pos(new THREE.Vector3());
    sfx(game, 'punch_light', p.clone().setY(p.y + 1.3), 0.7);
    tryCall('pedShove', () =>
      game.emit?.('pedShove', { position: p, victim: v.obj }),
    );
    E.kick(0.12, 1.5);
    let fell = false;
    if (Math.random() < (hard ? 0.5 : 0.2)) {
      fell = fall(v, {
        dir: d,
        speed: 2.2,
        up: 0.3,
        strength: 0.3,
        getUp: [1.6, 2.6],
        stayDown: 0.6,
        kind: 'shove',
        kick: 0.2,
        damage: 2,
      });
    }
    if (!fell) {
      if (v.kind === 'ped') {
        const o = v.obj;
        o.knock.set(d.x * 3.2, 0, d.z * 3.2);
        o.shoveT = 0.5;
        o.stumbleT = 0.8; // the 'shoved' clip (two steps back) before running or fighting back (peds.js)
        if (o.tough && Math.random() < 0.6) startFight(o);
        else if (o.state !== 'cop' && o.state !== 'fight') {
          o.state = 'flee';
          o.fleeT = rand(3, 5);
          o.threat = { x: P.position.x, z: P.position.z };
        }
      } else if (v.kind === 'cop') {
        v.obj.knock = d.clone().multiplyScalar(2.6);
        v.obj.staggerT = Math.max(v.obj.staggerT || 0, 0.7);
        G().copAggroT = now();
      }
    }
    tryCall('crime', () => G().reportCrime?.('assault', p, v.obj));
    log('shove', { target: v.kind, fell, hard: !!hard });
  }

  // ---------------------------------------------------------------- tackle
  function startDive() {
    const victim = bestTarget(3.4, 0.6);
    const script = claim({ speed: 0, grounded: false, jumping: true });
    if (!script) return;
    holster();
    let dir = new THREE.Vector3(Math.sin(P.heading), 0, Math.cos(P.heading));
    if (victim) {
      const vp = victim.pos(new THREE.Vector3());
      dir = new THREE.Vector3(
        vp.x - P.position.x,
        0,
        vp.z - P.position.z,
      ).normalize();
      P.heading = Math.atan2(dir.x, dir.z);
    }
    const v0 = Math.max(P.state.speed || 0, 5.5) + 1.0;
    S.move = {
      mode: 'dive',
      t: 0,
      victim,
      dir,
      v0,
      y0: P.position.y,
      touch: null,
      start: P.position.clone(),
    };
    S.stats.tackles++;
    voice(me(), 'shove');
    sfx(game, 'swing_heavy', P.position, 0.6);
  }
  function diveFixed(m, dt) {
    const v = m.v0 * Math.max(0.15, 1 - m.t * 1.4);
    stepPlayer(m.dir.x * v * dt, m.dir.z * v * dt);
  }
  function diveTick(m) {
    if (m.touch) {
      tackleHit(m);
      return;
    }
    if (m.t > 0.55) {
      // missed: he hits the ground alone
      endMove('dive miss');
      playerFall(m.dir, 2.6, 'tackle');
      log('tackle', {
        hit: false,
        dist: +m.start.distanceTo(P.position).toFixed(2),
      });
    }
  }
  function tackleHit(m) {
    const v = m.touch.actor;
    const dir = m.dir.clone();
    endMove('tackle');
    const ok = fall(v, {
      dir,
      speed: 4.2,
      up: 0.5,
      strength: 0.08,
      getUp: [3.0, 4.0],
      stayDown: 3.6,
      kind: 'tackle',
      kick: 0.55,
      damage: 10,
      high: true,
    });
    playerFall(dir, 3.0, 'tackle');
    S.stats.tackleHits++;
    voice(v, 'gasp');
    // the tackle lands: the big crack-and-boom hit over the body thump
    sfx(game, 'punch_hard', m.touch.point, 0.9);
    sfx(game, 'punch_heavy', m.touch.point, 0.7);
    E.kick(0.55, 6);
    tryCall('crime', () =>
      G().reportCrime?.('assault', v.pos(new THREE.Vector3()), v.obj),
    );
    log('tackle', {
      hit: true,
      target: v.kind,
      ragdoll: ok,
      limb: m.touch.limb,
    });
  }
  // the player goes down (tackle, takedown): the player's active ragdoll and its get-up
  function playerFall(dir, speed, kind) {
    unclaim();
    const pr = game.playerRagdoll;
    const ok = pr?.trigger?.(kind, {
      ragKind: 'melee',
      lethal: false,
      strength: 0.5,
      vel: { x: dir.x * speed, y: 0.4, z: dir.z * speed },
      impulse: new THREE.Vector3(dir.x * speed * 10, 2, dir.z * speed * 10),
      point: P.position.clone().setY(P.position.y + 1.1),
    });
    if (ok) return true;
    // no ragdoll: lie down with the clip, then the get-up
    const script = claim({
      speed: 0,
      grounded: true,
      dead: true,
      deadStyle: 'front',
    });
    if (script) S.move = { mode: 'floor', t: 0 };
    return false;
  }

  // ---------------------------------------------------------------- end of a move
  function endMove(why, keepScript = false) {
    const m = S.move;
    S.move = null;
    if (m?.victim && m.victim.hold) giveBack(m.victim);
    pill(null);
    if (!keepScript) {
      unclaim();
      unholster();
    }
    if (m && (m.mode === 'hold' || m.mode === 'throw')) log('end', { why });
  }

  // Scripted movement runs once per frame with the frame's dt (fixed steps can be skipped when the frame rate
  // drops, which shortened the lunge); the kinematic body takes the new position on the next physics step.
  function fixedStep() {}
  function moveStep(m, dt) {
    if (m.mode === 'reach') reachFixed(m, dt);
    else if (m.mode === 'hold') holdFixed(m, dt);
    else if (m.mode === 'dive') diveFixed(m, dt);
    else if (m.mode === 'stagger' && m.t < 0.3)
      stepPlayer(m.dir.x * 1.6 * dt, m.dir.z * 1.6 * dt);
    else if (m.mode === 'throw') {
      const want = Math.atan2(m.dir.x, m.dir.z);
      const dh = Math.atan2(
        Math.sin(want - P.heading),
        Math.cos(want - P.heading),
      );
      P.heading += dh * Math.min(1, dt * 5);
    }
  }

  // ---------------------------------------------------------------- NPC grabs the player
  function npcGrab(npc, player = P, opts = {}) {
    if (player !== P && player?.kind !== 'player') return null;
    const a = actorOf(game, npc);
    if (!a || !a.char || !a.alive) return null;
    if (
      S.grabbed ||
      P.state.inVehicle ||
      P.ragdoll ||
      P.health <= 0 ||
      P.swimming
    )
      return null;
    if (S.move) endMove('grabbed');
    if (P.script && !opts.force) return null;
    const ap = a.pos(new THREE.Vector3());
    const dist = Math.hypot(ap.x - P.position.x, ap.z - P.position.z);
    if (dist > (opts.reach ?? 1.4) || Math.abs(ap.y - P.position.y) > 0.9) {
      log('npcMiss', { reason: 'range', dist: +dist.toFixed(2) });
      opts.onMiss?.(null);
      return null;
    }
    if (opts.force && P.script && !P.script.grapple) P.script = null;
    const script = claim({ speed: 0, grounded: true });
    if (!script) return null;
    holster();
    const h = {
      id: nextId++,
      npc,
      actor: a,
      line: opts.line || null,
      state: 'reach',
      t: 0,
      holdT: 0,
      progress: 0.08,
      strength: opts.strength ?? 1,
      timeout: opts.timeout ?? 5,
      opts,
      front: true,
      release: () => endGrabbed('released'),
      takedown: (dir) => npcTakedown(h, dir),
    };
    S.grabbed = h;
    S.mash = 0;
    // the NPC lunges at the player from where it stands
    const place = makePlace(a, Math.max(0.45, dist), () => P.heading + Math.PI);
    place.baseHeading = () =>
      Math.atan2(ap.x - P.position.x, ap.z - P.position.z);
    place.fixedBase = place.baseHeading();
    place.baseHeading = () => place.fixedBase;
    place.heading = () => place.fixedBase + Math.PI;
    place.t = 1; // placement follows the lunge directly
    h.place = place;
    takeOver(a, place);
    if (h.line) speak(a, h.line);
    voice(a, 'shove');
    log('npcGrab', { npc: a.kind, dist: +dist.toFixed(2), line: h.line });
    return h;
  }
  function speak(a, text) {
    if (a.kind === 'cop')
      tryCall('cop.shout', () =>
        game.police?.comms?.shout?.(a.obj, text, { priority: 3 }),
      );
    else say(game, a.label || 'Guard', text, 2600);
  }

  function grabbedTick(dt) {
    const h = S.grabbed;
    const a = h.actor;
    h.t += dt;
    if (!a.alive || P.health <= 0 || P.state.inVehicle) {
      endGrabbed('npc gone');
      return;
    }
    const pl = me();
    if (h.state === 'reach') {
      // close the gap over the lunge, then test the hands against the player's skeleton
      const want = holdDistance(a, pl, true);
      h.place.dist = Math.max(want, h.place.dist - 2.6 * dt);
      if (a.kind !== 'ped') placeHeld(a, h.place);
      if (h.t >= 0.24) {
        const rt = reachTest(a, pl, { step: 0.05, cone: 1.3, pad: 0.03 });
        if (!rt.ok) {
          h.state = 'missed';
          log('npcMiss', { reason: rt.why, gap: +(rt.gap ?? 9).toFixed(3) });
          h.opts.onMiss?.(h);
          endGrabbed('missed');
          return;
        }
        // from behind if the player faces away from the NPC: the player keeps his heading
        h.front = rt.front;
        h.state = 'hold';
        h.place.dist = holdDistance(a, pl, h.front);
        h.turnFrom = P.heading;
        h.turnTo = h.front ? h.place.fixedBase : h.place.fixedBase + Math.PI;
        if (!h.front) h.place.heading = () => h.place.fixedBase + Math.PI;
        E.kick(0.25, 3);
        sfx(
          game,
          'punch_light',
          P.position.clone().setY(P.position.y + 1.3),
          0.5,
        );
        log('npcHold', { npc: a.kind, front: h.front });
      }
      return;
    }
    if (h.state !== 'hold') return;
    h.holdT += dt;
    grabbedFixed();
    // the meter: every press counts, holding the key fills slowly, it drains on its own
    const presses = S.mash;
    S.mash = 0;
    const i = inp();
    const holding = i.down('KeyG') || i.down('Space');
    h.progress += (presses * 0.11) / h.strength;
    if (holding && !presses) h.progress += (dt * 0.3) / h.strength;
    h.progress -= dt * 0.16 * h.strength;
    h.progress = Math.max(0, h.progress);
    h.mashRate = (h.mashRate || 0) * Math.exp(-dt * 3) + presses;
    // the struggle sways the pair
    const sw =
      Math.sin(h.holdT * 5.3) * (0.02 + Math.min(0.05, h.mashRate * 0.01));
    h.place.jx = Math.cos(h.place.fixedBase) * sw;
    h.place.jz = -Math.sin(h.place.fixedBase) * sw;
    if (a.kind !== 'ped') placeHeld(a, h.place);
    if (a.kind === 'cop') a.obj.staggerT = Math.max(a.obj.staggerT || 0, 0.3);
    const key = `<b>${glyph('grapple', 'G')}</b>`;
    if (!wprompt([{ key: 'G', label: 'Mash to break free', hold: h.progress }]))
      pill(meterHtml(`Mash ${key} to break free`, h.progress));
    if (h.progress >= 1) {
      playerEscapes(h);
      return;
    }
    if (h.holdT >= h.timeout && !h.timedOut) {
      h.timedOut = true;
      log('held', { npc: a.kind, t: +h.holdT.toFixed(2) });
      h.opts.onTimeout?.(h);
      if (S.grabbed !== h) return;
      if (h.opts.hold) return; // the caller keeps holding (and decides)
      if (h.opts.takedown === false) endGrabbed('timeout');
      else npcTakedown(h);
    }
  }
  function grabbedFixed() {
    const h = S.grabbed;
    if (h.state !== 'hold' || h.turnTo === undefined) return;
    const k = smooth(h.holdT / 0.2);
    const d = Math.atan2(
      Math.sin(h.turnTo - h.turnFrom),
      Math.cos(h.turnTo - h.turnFrom),
    );
    P.heading = h.turnFrom + d * k;
  }
  function playerEscapes(h) {
    const a = h.actor;
    const ap = a.pos(new THREE.Vector3());
    const d = new THREE.Vector3(
      ap.x - P.position.x,
      0,
      ap.z - P.position.z,
    ).normalize();
    h.state = 'escaped';
    S.stats.escapes++;
    endGrabbed('escaped', true);
    if (a.kind === 'ped') {
      a.obj.knock.set(d.x * 2.6, 0, d.z * 2.6);
      a.obj.shoveT = 0.5;
      a.obj.hitNow = true;
    } else if (a.kind === 'cop') {
      a.obj.knock = d.clone().multiplyScalar(2.4);
      a.obj.staggerT = 1.1;
    }
    voice(me(), 'shove');
    E.kick(0.2, 2);
    log('escape', { npc: a.kind, t: +h.holdT.toFixed(2) });
    h.opts.onEscape?.(h);
  }
  function npcTakedown(h, dir) {
    if (S.grabbed !== h) return;
    const a = h.actor;
    const ap = a.pos(new THREE.Vector3());
    const d =
      dir ||
      new THREE.Vector3(
        P.position.x - ap.x,
        0,
        P.position.z - ap.z,
      ).normalize();
    h.state = 'takedown';
    endGrabbed('takedown', true);
    playerFall(d, 2.6, 'takedown');
    E.kick(0.4, 4);
    log('takedown', { npc: a.kind });
  }
  function endGrabbed(why, keepState = false) {
    const h = S.grabbed;
    if (!h) return;
    S.grabbed = null;
    if (!keepState && (h.state === 'reach' || h.state === 'hold'))
      h.state = why === 'missed' ? 'missed' : 'released';
    giveBack(h.actor);
    pill(null);
    unclaim();
    unholster();
    if (why === 'escaped') {
      // a beat of the shove pose after breaking free
      const script = claim({ speed: 0, grounded: true });
      if (script)
        S.move = {
          mode: 'shove',
          t: 0.08,
          victim: h.actor,
          point: h.actor.pos(new THREE.Vector3()).setY(P.position.y + 1.3),
          done: true,
        };
    }
    log('npcEnd', { why });
  }

  // ---------------------------------------------------------------- police tackle (the officer's dive connected)
  function npcTackle(u, opts = {}) {
    if (S.tackled || S.grabbed || !u?.active || u.dead || u.rag) return null;
    if (P.state.inVehicle || P.health <= 0 || P.swimming || P.ragdoll)
      return null;
    if (S.move) endMove('tackled');
    holster();
    const dir = new THREE.Vector3(
      P.position.x - u.pos.x,
      0,
      P.position.z - u.pos.z,
    );
    if (dir.lengthSq() < 1e-4)
      dir.set(Math.sin(u.heading), 0, Math.cos(u.heading));
    dir.normalize();
    const h = {
      u,
      t: 0,
      progress: 0.05,
      strength: opts.strength ?? 1,
      window: opts.window ?? 2.6,
      opts,
      state: 'down',
      char: u.char,
    };
    S.tackled = h;
    S.mash = 0;
    // hit at the waist from behind: a loose body pitched forward, so he is down at once (lead, Nov 21: he still
    // stood behind the officer when the meter came up)
    h.ragdoll = tackleFall(dir);
    if (!h.ragdoll) playerFall(dir, 3.4, 'tackled');
    // the officer goes down with him (his own ragdoll, up again in time to cuff); without one he kneels over him
    u.heading = Math.atan2(dir.x, dir.z);
    const ua = actorOf(game, u);
    const copDown =
      ua &&
      fall(ua, {
        dir,
        speed: 3.2,
        up: 0.2,
        strength: 0.1,
        stayDown: 1.1,
        kind: 'tackle',
        kick: 0.35,
        damage: 0,
        high: true,
      });
    if (!copDown) {
      u.staggerT = Math.max(u.staggerT || 0, h.window + 0.5);
      u.knock = dir.clone().multiplyScalar(1.4);
      injectUpdate(u.char, { idleStyle: 'kneel', speed: 0 });
    }
    const at = P.position.clone().setY(P.position.y + 0.9);
    sfx(game, 'punch_hard', at, 0.9);
    sfx(game, 'punch_heavy', at, 0.6);
    E.kick(0.5, 5);
    speak(actorOf(game, u) || { kind: 'cop', obj: u }, pick(COP_LINES));
    log('tackled', { by: u.name || null });
    return h;
  }
  function tackledTick(dt) {
    const h = S.tackled;
    const u = h.u;
    h.t += dt;
    if (!u.active || u.dead || P.health <= 0 || P.state.inVehicle) {
      endTackled('gone');
      return;
    }
    u.staggerT = Math.max(u.staggerT || 0, 0.3);
    u.heading = Math.atan2(P.position.x - u.pos.x, P.position.z - u.pos.z);
    // same meter as a grab: every press counts, holding fills slowly, it drains on its own. The first beat of the
    // fall does not count (no mashing through the impact).
    const presses = S.mash;
    S.mash = 0;
    if (h.t > 0.3) {
      const i = inp();
      const holding = i.down('KeyG') || i.down('Space');
      h.progress += (presses * 0.11) / h.strength;
      if (holding && !presses) h.progress += (dt * 0.3) / h.strength;
      h.progress -= dt * 0.14 * h.strength;
      h.progress = Math.max(0, h.progress);
    }
    // the meter comes up once he is on the ground (the ragdoll has pitched him over), not on the first frame
    const key = `<b>${glyph('grapple', 'G')}</b>`;
    if (
      h.t > 0.35 &&
      !wprompt([{ key: 'G', label: 'Mash to break free', hold: h.progress }])
    )
      pill(meterHtml(`Tackled! Mash ${key} to break free`, h.progress));
    if (h.progress >= 1) {
      tackleEscape(h);
      return;
    }
    if (h.t >= h.window) {
      h.state = 'pinned';
      endTackled('pinned');
      log('pinned', { t: +h.t.toFixed(2) });
      h.opts.onPinned?.(u);
    }
  }
  function tackleEscape(h) {
    const u = h.u;
    h.state = 'escaped';
    endTackled('escaped');
    S.stats.escapes++;
    // he scrambles up rather than the slow get-up of a fall (src/player/ragdoll.v2.js hurry)
    tryCall('ragdoll.hurry', () => game.playerRagdoll?.hurry?.(1.7));
    // he kicks the officer off: the officer goes over backwards and needs a moment
    const d = new THREE.Vector3(
      u.pos.x - P.position.x,
      0,
      u.pos.z - P.position.z,
    );
    if (d.lengthSq() < 1e-4)
      d.set(-Math.sin(u.heading), 0, -Math.cos(u.heading));
    d.normalize();
    const a = actorOf(game, u);
    const down =
      a &&
      fall(a, {
        dir: d,
        speed: 2.6,
        up: 0.4,
        strength: 0.12,
        stayDown: 1.6,
        kind: 'shove',
        kick: 0.3,
        damage: 0,
      });
    if (!down) {
      u.knock = d.clone().multiplyScalar(2.4);
      u.staggerT = 1.8;
    }
    sfx(game, 'punch_hit', P.position.clone().setY(P.position.y + 0.6), 0.7);
    E.kick(0.25, 3);
    log('tackleEscape', { t: +h.t.toFixed(2) });
    h.opts.onEscape?.(u);
  }
  function endTackled(why) {
    const h = S.tackled;
    if (!h) return;
    S.tackled = null;
    restoreUpdate(h.char);
    if (why !== 'pinned') h.u.staggerT = Math.min(h.u.staggerT || 0, 0.2);
    pill(null);
    unholster();
    if (why === 'gone' || why === 'reset') h.state = 'released';
  }
  // the player's fall from a tackle: hit at the hips from behind, upper body thrown forward, little balance
  function tackleFall(dir) {
    unclaim();
    const pr = game.playerRagdoll;
    return !!pr?.trigger?.('tackled', {
      ragKind: 'melee',
      lethal: false,
      strength: 0.2,
      vel: { x: dir.x * 4.4, y: 0.1, z: dir.z * 4.4 },
      impulse: new THREE.Vector3(dir.x * 60, -4, dir.z * 60),
      point: P.position.clone().setY(P.position.y + 1.35),
    });
  }
  // the dive missed: the officer hits the ground alone (face first, the way he was going)
  function copDive(u, dir) {
    const a = actorOf(game, u);
    const d = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    const ok =
      a &&
      fall(a, {
        dir: d,
        speed: 4.2,
        up: 0.3,
        strength: 0.08,
        stayDown: 1.0,
        kind: 'tackle',
        kick: 0.2,
        damage: 0,
        high: true,
      });
    if (!ok) u.staggerT = Math.max(u.staggerT || 0, 1.4);
    log('copDive', { ragdoll: !!ok });
    return !!ok;
  }

  // ---------------------------------------------------------------- police grab the player at one and two stars
  const LAW_LINES = COP_LINES;
  function copsTick(dt) {
    const lvl = G().wanted?.level || 0;
    if (
      lvl < 1 ||
      lvl > 2 ||
      S.grabbed ||
      S.move ||
      P.script ||
      P.state.inVehicle
    )
      return;
    const arrest = game.police?.arrest;
    if (!arrest || arrest.busy || arrest.surrendered || arrest.jail) return;
    // an officer is winding up or diving (police/tackle.js): that move decides, no grab on top of it
    if (arrest.tackle?.busy) return;
    const t = now();
    for (const u of game.police?.units || []) {
      if (!u.active || u.dead || u.rag || u.cuffing || (u.staggerT || 0) > 0)
        continue;
      const dx = P.position.x - u.pos.x;
      const dz = P.position.z - u.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.25 || Math.abs(P.position.y - u.pos.y) > 0.8) continue;
      if ((Math.sin(u.heading) * dx + Math.cos(u.heading) * dz) / d < 0.3)
        continue;
      if ((S.copCd.get(u) || 0) > t) continue;
      if (Math.random() > dt * ((P.state.speed || 0) > 0.6 ? 1.6 : 0.7))
        continue;
      S.copCd.set(u, t + 7);
      npcGrab(u, P, {
        line: pick(LAW_LINES),
        strength: 1.15,
        timeout: 4.5,
        takedown: false,
        onTimeout: () => {
          // he has you: stunned and compliant, the arrest cuffs you
          tryCall('arrest.stun', () => {
            arrest.stunT = Math.max(arrest.stunT || 0, 2.4);
          });
        },
      });
      return;
    }
  }

  // ---------------------------------------------------------------- per frame
  function moveTick(dt) {
    const m = S.move;
    m.t += dt;
    if (P.health <= 0 || P.state.inVehicle) {
      endMove('interrupted');
      return;
    }
    moveStep(m, dt);
    if (S.move !== m) return;
    switch (m.mode) {
      case 'reach':
        if (!inp().down('KeyG')) m.tap = true;
        // the hands close once the lunge is done (or it is stopped), at the latest a little after REACH_T
        if ((m.t >= REACH_T && m.lungeDone) || m.t >= REACH_T + 0.14)
          resolveReach(m);
        break;
      case 'hold':
        holdTick(m, dt);
        break;
      case 'throw':
        throwTick(m);
        break;
      case 'shove':
        shoveTick(m);
        break;
      case 'whiff':
        if (m.t > 0.35) endMove('whiff');
        break;
      case 'stagger':
        if (m.t > 0.45) endMove('stagger');
        break;
      case 'dive':
        diveTick(m);
        break;
      case 'floor':
        if (m.t > 0.9 && !m.up) {
          m.up = true;
          P.script.anim = { speed: 0, grounded: true, getUp: 'fwd' };
        }
        if (m.t > 3.2) endMove('floor');
        break;
      default:
        endMove('unknown');
    }
  }

  function startInput() {
    const i = inp();
    if (!i.pressed('KeyG') || !canAct()) return;
    if (P.aiming) return;
    const sprinting = P.state.sprint && (P.state.speed || 0) > TACKLE_MIN_SPEED;
    if (sprinting) startDive();
    else startReach();
  }

  // pad B belongs to grapple while it has something to do (else it crouches as before)
  function padBTick() {
    if (S.move || S.grabbed) {
      S.padB = true;
      return;
    }
    if (!canAct()) {
      S.padB = false;
      return;
    }
    const sprint = P.state.sprint && (P.state.speed || 0) > TACKLE_MIN_SPEED;
    S.padB = !!bestTarget(sprint ? 3.4 : 1.6, sprint ? 0.6 : 1.05);
  }

  game.updaters.push(function grappleTick(dt) {
    try {
      E.tick(dt);
      if (S.tackled) tackledTick(dt);
      else if (S.grabbed) grabbedTick(dt);
      else if (S.move) moveTick(dt);
      else {
        S.mash = 0;
        startInput();
        copsTick(dt);
      }
      padBTick();
      fallsTick(dt);
      copDownTick(dt);
    } catch (e) {
      console.warn('[grapple]', e);
      tryCall('grapple.reset', () => resetAll());
    }
  });

  // ---------------------------------------------------------------- late pass: poses after every animation update
  function latePass() {
    const t = now();
    if (t === S.late) return;
    S.late = t;
    const m = S.move;
    const pl = me();
    if (!pl.char) return;
    if (m) {
      if (m.mode === 'reach') {
        const k = smooth(m.t / REACH_T);
        const point = m.victim ? reachPoint(m.victim) : whiffPoint();
        pushPose(pl, point, k * 0.9);
      } else if (m.mode === 'hold') {
        const v = m.victim;
        placeLate(v, m.place);
        const k = smooth(m.t / 0.16);
        holdPose(
          pl,
          v,
          m.front,
          k,
          m.struggle * (0.6 + 0.4 * Math.sin(m.t * 1.7)),
          m.t,
        );
        if (m.kneeT > 0)
          spineLayer(
            pl.char,
            P.heading,
            Math.sin((m.kneeT / 0.3) * Math.PI) * 0.35,
          );
        finish(pl, v);
      } else if (m.mode === 'throw') {
        if (!m.released) {
          placeLate(m.victim, m.place);
          holdPose(pl, m.victim, m.front, 1, 0.3, m.t);
          finish(pl, m.victim);
        }
        const k = smooth(m.t / 0.2) * (1 - smooth((m.t - 0.4) / 0.2));
        throwPose(pl, m.dir, k, m.side);
      } else if (m.mode === 'shove') {
        const k = smooth(m.t / 0.08) * (1 - smooth((m.t - 0.14) / 0.18));
        pushPose(pl, m.point, k);
      } else if (m.mode === 'whiff') {
        pushPose(pl, m.point, 0.9 * (1 - smooth(m.t / 0.35)));
      } else if (m.mode === 'dive') {
        const k = smooth(m.t / 0.14);
        const tp = m.victim
          ? reachPoint(m.victim).setY(P.position.y + 0.9)
          : null;
        divePose(pl, k, tp);
        pl.char.root.updateMatrixWorld(true);
        // contact on the posed skeleton (the dive's real reach)
        if (!m.touch && m.t > 0.05) {
          for (const tg of hitTargets(game, G(), P.position, 2.6)) {
            if (!grabbable(tg)) continue;
            const v = actorOf(game, tg.obj);
            const hit = v && bodiesTouch(pl, v, 0.03);
            if (hit) {
              m.touch = { actor: v, point: hit.point, limb: hit.limb };
              break;
            }
          }
        }
      }
    }
    const h = S.grabbed;
    if (h && (h.state === 'reach' || h.state === 'hold')) {
      const a = h.actor;
      placeLate(a, h.place);
      if (h.state === 'reach') {
        pushPose(
          a,
          P.position.clone().setY(P.position.y + 1.35),
          smooth(h.t / 0.24),
        );
      } else {
        const k = smooth(h.holdT / 0.16);
        holdPose(
          a,
          pl,
          h.front,
          k,
          0.35 + Math.min(0.65, (h.mashRate || 0) * 0.12),
          h.holdT,
        );
        finish(a, pl);
      }
    }
  }
  function reachPoint(v) {
    const p =
      boneWorld(v.char, 'Spine2', new THREE.Vector3()) ||
      v.pos(new THREE.Vector3()).setY(P.position.y + 1.3);
    return p;
  }
  // police update their own root after us: put a held unit where the hold says before posing
  function placeLate(a, place) {
    if (!a || !place || a.kind === 'player') return;
    if (
      a.kind === 'ped' ||
      a.kind === 'cop' ||
      a.kind === 'npc' ||
      a.kind === 'staged'
    ) {
      const r = a.root;
      const p = a.pos(new THREE.Vector3());
      if (a.kind !== 'staged') {
        r.position.copy(p);
        r.rotation.y = a.heading;
      }
      r.updateMatrixWorld(true);
    }
  }
  // no interpenetration: if the torsos overlap after posing, ease the held body back
  function finish(g, v) {
    const gap = torsoGap(g.char, v.char);
    S.lastGap = +gap.toFixed(3);
    const hold =
      (S.move?.victim === v && S.move.place) ||
      (S.grabbed?.actor === g && S.grabbed.place);
    if (hold && gap < -0.005)
      hold.dist = Math.min(hold.dist + Math.min(0.02, -gap), 0.9);
    g.root?.updateMatrixWorld(true);
    v.root?.updateMatrixWorld(true);
  }
  const scene = game.scene;
  const prevB = scene.onBeforeRender;
  scene.onBeforeRender = function grappleLate(r, sc, cam, ...rest) {
    if (cam === game.camera)
      try {
        latePass();
      } catch (e) {
        console.warn('[grapple late]', e);
      }
    prevB?.call(this, r, sc, cam, ...rest);
  };

  function resetAll() {
    if (S.tackled) endTackled('reset');
    if (S.grabbed) endGrabbed('reset');
    if (S.move) endMove('reset');
    pill(null);
  }
  game.on?.('playerDied', resetAll);
  game.on?.('arrest', resetAll);

  game.grapple = {
    npcGrab,
    npcTackle,
    copDive,
    get tackled() {
      return S.tackled;
    },
    get state() {
      if (S.tackled) return 'tackled';
      return (
        S.move?.mode || (S.grabbed ? 'grabbed:' + S.grabbed.state : 'idle')
      );
    },
    get holding() {
      return S.move?.mode === 'hold' ? S.move.victim.obj : null;
    },
    get grabbed() {
      return S.grabbed;
    },
    release: resetAll,
    stats: S.stats,
    log: S.log,
    get lastReach() {
      return S.lastReach;
    },
    get lastGap() {
      return S.lastGap;
    },
    // tests / tools: the reach test the player's grab uses, for any NPC
    reachTest: (npc, o) => reachTest(me(), actorOf(game, npc), o),
    _S: S,
  };
}

// game.ragdoll: one entry point to the active ragdolls for every system that hits people (Nov 20). The crowd, the
// police and the player each own a ragdoll system (src/npc/ragdoll.js); this routes a hit to the right owner so their
// state machines (down, get-up, dead, respawn) stay in charge, and handles what happens after a bone breaks.
//
//   game.ragdoll.hit(target, impulse, point, opts) -> ragdoll | null
//     target   a ped (game.peds.list), a police unit (game.police.units), 'player' / game.player, or a bare
//              character ({ getBone, root, model }: the caller then pauses that character's own animation)
//     impulse  {x,y,z} N s, world; applied at `point` (world) on the nearest body part. A body already down gets
//              the impulse too (a train hitting a corpse throws it), a frozen corpse is woken up again.
//     opts     kind: 'car' | 'train' | 'fall' | 'explosion' | 'melee' | 'throw' | 'bullet' (default 'melee')
//              vel: {x,y,z} whole-body velocity (a car's speed at the bumper, a throw), lethal: true | false
//              (default: target's health <= 0), damage: health taken first (peds / cops / player),
//              strength 0..1, spin, part: 'uArmL' | 'thighR' | ... (where the impulse lands),
//              break: ['lArmR', ...] joints broken now (an arm-bar), breaks: false (unbreakable, cutscenes),
//              toughness: break threshold scale (default 1; 0.7 = frail)
//   game.ragdoll.breakBone(target, part)   breaks a joint of a live ragdoll (grapple)
//   game.ragdoll.injuries(target)          { armL, armR, legL, legR, neck, spine } (true = broken) or null
//   game.ragdoll.heal(target)              clears injuries (the player's heal after a while / on respawn)
//   game.ragdoll.stats()                   summed stats of every ragdoll system (breaks, maxOver, nan, ...)
// Events: 'boneBreak' { character, owner, part, joint, limb, point, lethal }, 'bodyfall' { position, surface, speed }.
// Survivors with a broken leg limp (slower, a dipping gait), with a broken arm it hangs and they drop what they hold;
// the player cannot fire two-handed guns with a broken arm and cannot run on a broken leg (heals after 2 minutes).
import * as THREE from 'three';
import {
  createRagdollSystem,
  HOOKS,
  SYSTEMS,
  BY_CHAR,
  isMinor,
} from './ragdoll.js';

const LIMB = {
  uArmL: 'armL',
  lArmL: 'armL',
  handL: 'armL',
  uArmR: 'armR',
  lArmR: 'armR',
  handR: 'armR',
  thighL: 'legL',
  shinL: 'legL',
  footL: 'legL',
  thighR: 'legR',
  shinR: 'legR',
  footR: 'legR',
  head: 'neck',
  abdomen: 'spine',
  chest: 'spine',
};
const PLAYER_HEAL_S = 120;
const TWO_HANDED = /rifle|smg|shotgun|sniper|carbine|mg|launcher|minigun/i;

const _v = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion();

export function installRagdollApi(game) {
  let own = null; // ragdoll system for bare characters
  const now = () => game.clock?.elapsed ?? performance.now() / 1000;
  const peds = () => game.peds?.list || [];
  const cops = () => game.police?.units || [];

  // ------------------------------------------------------------ who is this?
  function resolve(target) {
    if (!target) return null;
    const pc = game.playerCharacter;
    if (target === 'player' || target === game.player || (pc && target === pc))
      return { type: 'player', obj: game.player, char: pc };
    if (cops().includes(target))
      return { type: 'cop', obj: target, char: target.char };
    if (peds().includes(target))
      return { type: 'ped', obj: target, char: target.char };
    if (target.getBone)
      return ownerOf(target) || { type: 'char', obj: null, char: target };
    return null;
  }
  function ownerOf(ch) {
    if (!ch) return null;
    if (ch === game.playerCharacter)
      return { type: 'player', obj: game.player, char: ch };
    const p = peds().find((x) => x.char === ch);
    if (p) return { type: 'ped', obj: p, char: ch };
    const u = cops().find((x) => x.char === ch);
    if (u) return { type: 'cop', obj: u, char: ch };
    return null;
  }
  function liveRd(r) {
    if (r.type === 'ped' || r.type === 'cop') return r.obj.rag || null;
    if (r.type === 'player')
      return game.playerRagdoll?.active ? BY_CHAR.get(r.char) || null : null;
    return BY_CHAR.get(r.char) || null;
  }

  // ------------------------------------------------------------ hit
  function hit(target, impulse, point, opts = {}) {
    const r = resolve(target);
    if (!r?.char) return null;
    const kind = opts.kind || 'melee';
    const I = impulse
      ? _v.set(impulse.x || 0, impulse.y || 0, impulse.z || 0).clone()
      : null;
    const pt = point ? new THREE.Vector3(point.x, point.y, point.z) : null;
    const dir = I ? I.clone().setY(0) : new THREE.Vector3(0, 0, 1);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    dir.normalize();
    if (opts.damage)
      takeDamage(r, opts.damage, dir, kind, pt, opts.byPlayer !== false);
    const lethal = opts.lethal ?? isDead(r);
    const o = { ...opts, kind, lethal };
    let rd = liveRd(r);
    if (rd && !rd.frozen) {
      rd.sys.push(rd, I, pt, o);
    } else if (rd && rd.frozen) {
      rd = wakeCorpse(r, rd, I, pt, o);
    } else {
      rd = startNew(r, dir, I, pt, o);
    }
    // kids and teens: thrown like anyone, never broken (isMinor, src/npc/ragdoll.js)
    const minor = isMinor(r.char, r.obj);
    if (rd && minor) rd.canBreak = false;
    if (rd && opts.break && !minor)
      for (const key of opts.break) rd.sys.breakJoint(rd, key);
    return rd || null;
  }
  function isDead(r) {
    const o = r.obj;
    if (!o) return false;
    if (r.type === 'player') return (o.health ?? 100) <= 0;
    return !!(o.dead || (o.health ?? 100) <= 0);
  }
  function takeDamage(r, amount, dir, kind, point, byPlayer = true) {
    const o = r.obj;
    if (!o) return;
    if (r.type === 'player') {
      const G = game.gameplay?.G;
      if (G?.damagePlayer) G.damagePlayer(amount, kind);
      else o.health = Math.max(0, (o.health ?? 100) - amount);
      return;
    }
    if (r.type === 'cop') {
      // the police own their officers' deaths (crime reports, dropped guns, their ragdoll)
      game.police?.damageCop?.(
        o,
        amount,
        dir,
        kind === 'train' ? 'car' : kind,
        point,
        {
          heavy: true,
          // QA Nov 22: callers say opts.byPlayer = false for throws the player did not cause (blame rule)
          byPlayer,
        },
      );
      return;
    }
    o.health = (o.health ?? 100) - amount;
  }
  // momentum the person already had from walking / running
  function carryOf(r) {
    const o = r.obj;
    if (r.type === 'player' && o?.velocity)
      return { x: o.velocity.x, y: 0, z: o.velocity.z };
    if (r.type === 'ped' && o && o.speed > 0.05) {
      return {
        x: Math.sin(o.heading) * o.speed,
        y: 0,
        z: Math.cos(o.heading) * o.speed,
      };
    }
    return null;
  }
  function startNew(r, dir, I, pt, o) {
    const carry = carryOf(r);
    if (r.type === 'ped') {
      const kd = game.peds?.knockDown;
      if (!kd) return null;
      kd(r.obj, dir, {
        kind: o.kind,
        strength: o.strength ?? 0.8,
        lethal: o.lethal,
        vel: o.vel || { x: 0, y: 0, z: 0 },
        spin: o.spin || 0,
        point: pt,
        impulse: I,
        carry,
        part: o.part,
        breaks: o.breaks,
        toughness: o.toughness,
      });
      if (!o.lethal && r.obj.rag) r.obj.getUpT = 2 + Math.random();
      return r.obj.rag || null;
    }
    if (r.type === 'cop') {
      // officers only ragdoll when they die (the police module's own rule); a lethal hit has already killed them
      const rd = r.obj.rag;
      if (rd && !rd.frozen) rd.sys.push(rd, I, pt, o);
      return rd || null;
    }
    if (r.type === 'player') {
      const PR = game.playerRagdoll;
      if (!PR?.trigger) return null;
      const ok = PR.trigger(o.kind === 'train' ? 'car' : o.kind, {
        vel: addVel(o.vel, carry),
        impulse: I,
        point: pt,
        lethal: o.lethal,
        strength: o.strength ?? 0.8,
        ragKind: o.kind,
      });
      return ok ? BY_CHAR.get(r.char) || null : null;
    }
    own ||= createRagdollSystem(game, 4);
    const rd = own.start(r.char, {
      vel: o.vel,
      spin: o.spin,
      hit: I ? { impulse: I, point: pt, part: o.part } : null,
      kind: o.kind,
      strength: o.strength,
      lethal: o.lethal,
      breaks: o.breaks,
      toughness: o.toughness,
    });
    return rd;
  }
  function addVel(a, b) {
    if (!a && !b) return undefined;
    return {
      x: (a?.x || 0) + (b?.x || 0),
      y: (a?.y || 0) + (b?.y || 0),
      z: (a?.z || 0) + (b?.z || 0),
    };
  }
  // a frozen body is hit again (a car over a corpse, the train): a fresh ragdoll from the pose it lies in
  function wakeCorpse(r, old, I, pt, o) {
    const sys = old.sys;
    if (!sys || r.type === 'player') return null;
    try {
      sys.remove(old);
      const rd = sys.start(r.char, {
        vel: o.vel,
        hit: I ? { impulse: I, point: pt, part: o.part } : null,
        kind: o.kind,
        strength: 1,
        lethal: true,
        breaks: o.breaks,
      });
      if (r.obj) r.obj.rag = rd;
      return rd;
    } catch (e) {
      console.warn('[ragdoll] wake corpse', e);
      return null;
    }
  }

  // ------------------------------------------------------------ breaks and injuries
  function onBreak(rd, part, info) {
    const ch = rd.character;
    if (isMinor(ch, ownerOf(ch)?.obj)) return;
    const limb = LIMB[part.key] || part.key;
    const owner = ownerOf(ch);
    // how far past the break threshold: 2x and more is an open fracture
    const violent = Math.min(1, Math.max(0, info.over - 1));
    // Nov 22 (user: falling should not be "the blood squirt and bone breaking sound"): the crack and the open-fracture
    // blood only for cars, trains, explosions and gunfire; a fall, a shove, a tackle or a punch breaks quietly
    if (LOUD_BREAK.has(rd.kind))
      game.gore?.boneSnap?.(info.point, { joint: part.jt, violent, char: ch });
    const inj = (ch.injuries ||= {});
    inj[limb] = now();
    // a broken neck, or a spine snapped by a train-sized blow, is not survivable
    const fatal = limb === 'neck' || (limb === 'spine' && info.over > 1.6);
    if (fatal) kill(rd, owner);
    if (limb === 'armL' || limb === 'armR') dropHeld(owner, limb);
    if (owner?.type === 'player') syncPlayerInjury();
    if (!rd.lethal) watchInjured(ch);
    game.emit?.('boneBreak', {
      character: ch,
      owner: owner?.obj || null,
      part: part.key,
      joint: part.jt,
      limb,
      point: info.point,
      lethal: !!rd.lethal,
    });
  }
  // an injury nobody survives: the ragdoll goes limp for good, the owner dies, the body bleeds once it lies still
  function kill(rd, owner) {
    if (rd.lethal) return;
    rd.lethal = true;
    rd.protect = false;
    if (owner?.type === 'ped') {
      const p = owner.obj;
      p.health = 0;
      p.dead = true;
      p.state = 'dead';
    } else if (owner?.type === 'player')
      game.gameplay?.G?.damagePlayer?.(999, 'fall');
    game.gore?.pool?.(rd.character, 1.3);
  }
  function dropHeld(owner, limb) {
    const o = owner?.obj;
    if (!o) return;
    if (owner.type === 'cop' && o.gun && limb === 'armR') {
      o.disarmed = true;
      o.disarmedUntil = Infinity;
      o.gun.visible = false;
    } else if (owner.type === 'ped' && o.armedWith) {
      o.armedWith = null;
      if (o.weaponMesh) o.weaponMesh.visible = false;
    }
  }
  function syncPlayerInjury() {
    const P = game.player;
    const ch = game.playerCharacter;
    if (!P) return;
    const inj = ch?.injuries || null;
    P.injury = inj && Object.keys(inj).length ? inj : null;
  }
  function injuries(target) {
    const r = resolve(target);
    const inj = r?.char?.injuries;
    return inj && Object.keys(inj).length ? inj : null;
  }
  function heal(target) {
    const r = resolve(target);
    if (!r?.char) return;
    r.char.injuries = null;
    injured.delete(r.char);
    if (r.type === 'player') syncPlayerInjury();
  }
  function breakBone(target, part) {
    const r = resolve(target);
    const rd = r ? liveRd(r) : null;
    if (!rd || rd.frozen || isMinor(r.char, r.obj)) return false;
    return rd.sys.breakJoint(rd, part);
  }

  // ------------------------------------------------------------ the injured after they get up: limp, hanging arm
  const injured = new Set();
  function watchInjured(ch) {
    if (injured.has(ch)) return;
    injured.add(ch);
    if (ch.__injWrapped) return;
    const base = ch.update;
    if (typeof base !== 'function') return;
    ch.__injWrapped = true;
    ch.update = function injuredUpdate(dt, anim) {
      const out = base.call(this, dt, anim);
      if (ch.injuries && !ch.__ragdoll) injuredPose(ch, anim);
      return out;
    };
  }
  // rotate a bone so its segment (bone -> child) turns toward a world direction, by k (0..1)
  function aimBone(bone, child, dirW, k) {
    if (!bone || !child || !bone.parent) return;
    bone.getWorldPosition(_v);
    child.getWorldPosition(_v2);
    _v2.sub(_v);
    if (_v2.lengthSq() < 1e-8) return;
    _v2.normalize();
    _q.setFromUnitVectors(_v2, dirW);
    _q2.identity().slerp(_q, k);
    // world delta -> local: q_local' = parentW^-1 * delta * parentW * q_local
    bone.parent.getWorldQuaternion(_q);
    const inv = _q.clone().invert();
    bone.quaternion.premultiply(inv.multiply(_q2).multiply(_q));
    bone.updateMatrixWorld(true);
  }
  const _down = new THREE.Vector3();
  function injuredPose(ch, anim) {
    const inj = ch.injuries;
    const t = now();
    const yaw = ch.root.rotation.y;
    const fwd = _down.set(Math.sin(yaw), 0, Math.cos(yaw));
    for (const side of ['L', 'R']) {
      const S = side === 'L' ? 'Left' : 'Right';
      if (inj['arm' + side]) {
        // the broken arm hangs: upper arm down along the body, the forearm a little bent the wrong way
        const hang = new THREE.Vector3(0, -1, 0)
          .addScaledVector(fwd, 0.12)
          .normalize();
        aimBone(ch.getBone(S + 'Arm'), ch.getBone(S + 'ForeArm'), hang, 0.85);
        const fa = hang.clone().addScaledVector(fwd, -0.18).normalize();
        aimBone(ch.getBone(S + 'ForeArm'), ch.getBone(S + 'Hand'), fa, 0.85);
      }
      if (inj['leg' + side]) {
        // limp: the hips dip onto the good leg, the bad knee stays stiff and the steps get short
        const speed = anim?.speed ?? 0;
        const ph = Math.sin(t * 7.5);
        const spine = ch.getBone('Spine');
        if (spine?.parent) {
          spine.parent.getWorldQuaternion(_q);
          _v.copy(fwd).applyQuaternion(_q.clone().invert()).normalize();
          spine.quaternion.premultiply(
            _q2.setFromAxisAngle(
              _v,
              (side === 'L' ? 1 : -1) * (0.08 + 0.05 * ph) * Math.min(1, speed),
            ),
          );
          spine.updateMatrixWorld(true);
        }
      }
    }
  }
  // peds with a broken leg walk slowly; dead or despawned characters leave the set
  function tickInjured(dt) {
    for (const ch of injured) {
      const owner = ownerOf(ch);
      if (
        !ch.injuries ||
        !owner ||
        (owner.obj && (owner.obj.dead || owner.obj.active === false))
      ) {
        injured.delete(ch);
        continue;
      }
      const o = owner.obj;
      if (
        owner.type === 'ped' &&
        (ch.injuries.legL || ch.injuries.legR) &&
        o.speed > 1.1
      )
        o.speed = 1.1;
      if (owner.type === 'player') {
        const P = game.player;
        const first = Math.min(...Object.values(ch.injuries));
        if (now() - first > PLAYER_HEAL_S || (P.health ?? 100) <= 0)
          heal('player');
      }
    }
  }
  if (Array.isArray(game.updaters))
    game.updaters.push(function ragdollInjuries(dt) {
      tickInjured(dt);
    });
  // the player: two-handed guns need both arms (weapons.js asks this before firing)
  function canFire(weaponKey, cls) {
    const inj = game.player?.injury;
    if (!inj) return true;
    if (inj.armR || inj.armL)
      return !TWO_HANDED.test(String(cls || weaponKey || ''));
    return true;
  }

  // ------------------------------------------------------------ falls: surface sounds
  // A hard landing hurts where the body hits, even when no joint is bent into its limit (a flat landing spreads the
  // load). ~12 m/s (a 7 m fall): the joints nearest the part that landed first break; a head or torso landing at
  // ~15 m/s (11 m) is fatal. Feet first: ankle and knee.
  const LAND_BREAK = 12;
  const LAND_FATAL = 15;
  const LAND_JOINTS = {
    footL: ['footL', 'shinL'],
    footR: ['footR', 'shinR'],
    head: ['head'],
  };
  const LOUD_BREAK = new Set(['car', 'train', 'explosion', 'bullet']);
  function landingInjury(rd, part, pos, speed) {
    if (!rd.canBreak || speed < LAND_BREAK) return;
    const by = rd.byKey;
    let keys = LAND_JOINTS[part.key];
    if (!keys) {
      // pelvis -> the hip on the lower side, chest -> the shoulder on the lower side
      const lowSide = (a, b) =>
        by[a] &&
        by[b] &&
        by[a].body.translation().y < by[b].body.translation().y
          ? a
          : b;
      keys =
        part.key === 'pelvis'
          ? [lowSide('thighL', 'thighR')]
          : [lowSide('uArmL', 'uArmR')];
    }
    for (const k of keys) rd.sys.breakJoint(rd, k);
    if (game.gore && speed > 8 && LOUD_BREAK.has(rd.kind))
      game.gore.wound(
        rd.character,
        pos,
        new THREE.Vector3(0, 1, 0),
        'abrasion',
      );
    if (speed >= LAND_FATAL && /head|chest|pelvis/.test(part.key))
      kill(rd, ownerOf(rd.character));
  }
  function onFall(rd, part, pos, speed) {
    if (speed < 2.4) return;
    try {
      landingInjury(rd, part, new THREE.Vector3(pos.x, pos.y, pos.z), speed);
    } catch (e) {
      console.warn('[ragdoll] landing injury', e);
    }
    let surface = 'concrete';
    const hgt = pos.y - rd.groundY;
    try {
      surface =
        hgt > 0.45
          ? 'metal'
          : game.city?.surfaceAt?.(pos.x, pos.z) || 'concrete';
    } catch (e) {
      /* concrete */
    }
    game.emit?.('bodyfall', {
      position: new THREE.Vector3(pos.x, pos.y - 0.1, pos.z),
      surface,
      speed,
      character: rd.character,
      lethal: !!rd.lethal,
    });
  }
  function onStart(rd, opts) {
    // a body that dies with open wounds (or after a violent impact) bleeds a pool once it lies still
    if (!rd.lethal || !game.gore) return;
    const wounds = game.gore.woundCount(rd.character);
    const heavy =
      opts.kind === 'car' || opts.kind === 'train' || opts.kind === 'explosion';
    if (wounds || heavy)
      game.gore.pool(rd.character, wounds >= 2 || heavy ? 1.5 : 1.1);
  }
  HOOKS.onBreak = onBreak;
  HOOKS.onFall = onFall;
  HOOKS.onStart = onStart;

  function stats() {
    const out = {
      systems: SYSTEMS.size,
      active: 0,
      started: 0,
      breaks: 0,
      maxOver: 0,
      overSteps: 0,
      maxStretch: 0,
      nan: 0,
      blowups: 0,
    };
    for (const s of SYSTEMS) {
      out.active += s.active.length;
      for (const k of ['started', 'breaks', 'overSteps', 'nan', 'blowups'])
        out[k] += s.stats[k] || 0;
      out.maxOver = Math.max(out.maxOver, s.stats.maxOver || 0);
      out.maxStretch = Math.max(out.maxStretch, s.stats.maxStretch || 0);
    }
    return out;
  }

  const api = { hit, breakBone, injuries, heal, canFire, stats, resolve, LIMB };
  game.ragdoll = api;
  return api;
}

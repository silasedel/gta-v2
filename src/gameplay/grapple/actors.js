// GRAPPLE: one shape for everyone who can grab or be grabbed (the player, street peds, police units, staged NPCs such
// as the subway's people), plus the skeleton reach tests. Grabs only connect when the hands can actually get there:
// reach is measured from the grabber's shoulder bones to the victim's limb capsules (src/gameplay/hitZones.js), the
// same capsules bullets and punches hit.
import * as THREE from 'three';
import { limbSegments } from '../hitZones.js';

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _segs = [];

// ---------------------------------------------------------------- bones
const BONE_CACHE = new WeakMap();

// A bone by its Mixamo name (character.getBone when the character has it, else a search by suffix, cached).
export function boneOf(char, name) {
  if (!char) return null;
  if (char.getBone) {
    const b = char.getBone(name);
    if (b) return b;
  }
  let m = BONE_CACHE.get(char);
  if (!m) {
    m = new Map();
    BONE_CACHE.set(char, m);
  }
  if (m.has(name)) return m.get(name);
  let found = null;
  char.root?.traverse((o) => {
    if (!found && o.isBone && o.name.endsWith(name)) found = o;
  });
  m.set(name, found);
  return found;
}

export function boneWorld(char, name, out) {
  const b = boneOf(char, name);
  if (!b) return null;
  return b.getWorldPosition(out);
}

// The arm chains of a character sorted by anatomy (some rigs name their sides mirrored): `right` is the chain whose
// shoulder sits on the character's right side.
export function armsOf(char, heading) {
  const L = {
    arm: boneOf(char, 'LeftArm'),
    fore: boneOf(char, 'LeftForeArm'),
    hand: boneOf(char, 'LeftHand'),
  };
  const R = {
    arm: boneOf(char, 'RightArm'),
    fore: boneOf(char, 'RightForeArm'),
    hand: boneOf(char, 'RightHand'),
  };
  if (!L.arm || !L.fore || !L.hand || !R.arm || !R.fore || !R.hand) return null;
  // the character's right in world space for a root that faces +Z
  const rx = -Math.cos(heading);
  const rz = Math.sin(heading);
  L.arm.getWorldPosition(_a);
  R.arm.getWorldPosition(_b);
  const lSide = (_a.x - _b.x) * rx + (_a.z - _b.z) * rz;
  return lSide > 0 ? { right: L, left: R } : { right: R, left: L };
}

// Arm length (shoulder to the middle of the palm), measured on the skeleton.
export function armLength(chain) {
  chain.arm.getWorldPosition(_a);
  chain.fore.getWorldPosition(_b);
  chain.hand.getWorldPosition(_c);
  return _a.distanceTo(_b) + _b.distanceTo(_c) + 0.08;
}

// ---------------------------------------------------------------- actors
// actor: { kind, obj, char, root, pos(out), heading, place(x, y, z, heading), alive, label }
export function actorOf(game, x) {
  if (!x) return null;
  const P = game.player;
  if (x === P || x === 'player' || x.kind === 'player')
    return playerActor(game);
  if (x.__grapple) return x.__grapple;
  let a = null;
  const units = game.police?.units || [];
  if (game.peds?.list?.includes(x)) a = pedActor(game, x);
  else if (units.includes(x)) a = copActor(game, x);
  else if (x.char && x.pos) a = genericActor(game, x, x.char);
  else if (x.root && (x.character || x.char))
    a = stagedActor(game, x, x.character || x.char);
  if (!a) return null;
  Object.defineProperty(x, '__grapple', {
    value: a,
    configurable: true,
    writable: true,
  });
  return a;
}

let _player = null;
function playerActor(game) {
  if (_player) return _player;
  const P = game.player;
  _player = {
    kind: 'player',
    obj: P,
    get char() {
      return game.playerCharacter;
    },
    get root() {
      return game.playerCharacter?.root;
    },
    pos: (out = new THREE.Vector3()) => out.copy(P.position),
    get heading() {
      return P.heading;
    },
    set heading(h) {
      P.heading = h;
    },
    place(x, y, z, h) {
      game.movePlayerTo?.(x, y, z);
      if (typeof h === 'number') P.heading = h;
    },
    get alive() {
      return P.health > 0;
    },
    label: 'You',
  };
  return _player;
}

function pedActor(game, ped) {
  return {
    kind: 'ped',
    obj: ped,
    get char() {
      return ped.char;
    },
    get root() {
      return ped.root;
    },
    pos: (out = new THREE.Vector3()) => out.copy(ped.pos),
    get heading() {
      return ped.heading;
    },
    set heading(h) {
      ped.heading = h;
    },
    place(x, y, z, h) {
      ped.pos.set(x, y, z);
      if (typeof h === 'number') ped.heading = h;
      ped.root.position.copy(ped.pos);
      ped.root.rotation.y = ped.heading;
    },
    get alive() {
      return ped.active && !ped.dead && ped.state !== 'dead';
    },
    get female() {
      return /^f/i.test(
        String(ped.gender || ped.char?.personMeta?.gender || ''),
      );
    },
    label: ped.isCop ? 'Officer' : 'Stranger',
  };
}

function copActor(game, u) {
  return {
    kind: 'cop',
    obj: u,
    get char() {
      return u.char;
    },
    get root() {
      return u.char?.root;
    },
    pos: (out = new THREE.Vector3()) => out.copy(u.pos),
    get heading() {
      return u.heading;
    },
    set heading(h) {
      u.heading = h;
    },
    place(x, y, z, h) {
      u.pos.set(x, y, z);
      if (typeof h === 'number') u.heading = h;
      const r = u.char?.root;
      if (r) {
        r.position.copy(u.pos);
        r.rotation.y = u.heading;
      }
    },
    get alive() {
      return u.active && !u.dead;
    },
    label: 'Officer',
  };
}

// anything with { pos, heading, char } (activities NPCs and the like)
function genericActor(game, n, char) {
  return {
    kind: 'npc',
    obj: n,
    char,
    get root() {
      return char.root;
    },
    pos: (out = new THREE.Vector3()) => out.copy(n.pos),
    get heading() {
      return n.heading ?? char.root.rotation.y;
    },
    set heading(h) {
      n.heading = h;
    },
    place(x, y, z, h) {
      n.pos.set(x, y, z);
      if (typeof h === 'number') n.heading = h;
      char.root.position.copy(n.pos);
      char.root.rotation.y = h ?? char.root.rotation.y;
    },
    get alive() {
      return n.alive !== false && !n.dead;
    },
    label: n.name || 'Guard',
  };
}

// staged characters (game.npc.spawnPosed handles): only the root exists, maybe under a parent
function stagedActor(game, h, char) {
  const root = h.root;
  const q = new THREE.Quaternion();
  return {
    kind: 'staged',
    obj: h,
    char,
    root,
    pos: (out = new THREE.Vector3()) => root.getWorldPosition(out),
    get heading() {
      root.getWorldQuaternion(q);
      _d.set(0, 0, 1).applyQuaternion(q);
      return Math.atan2(_d.x, _d.z);
    },
    set heading(v) {
      this.place(null, null, null, v);
    },
    place(x, y, z, hd) {
      const par = root.parent;
      if (x !== null) {
        _d.set(x, y, z);
        if (par) {
          par.updateMatrixWorld(true);
          par.worldToLocal(_d);
        }
        root.position.copy(_d);
      }
      if (typeof hd === 'number') {
        let base = 0;
        if (par) {
          par.getWorldQuaternion(q);
          _d.set(0, 0, 1).applyQuaternion(q);
          base = Math.atan2(_d.x, _d.z);
        }
        root.rotation.y = hd - base;
      }
    },
    get alive() {
      return root.visible !== false && !h.dead;
    },
    label: h.name || 'Guard',
  };
}

// ---------------------------------------------------------------- geometry
// closest point on segment ab to p
function closestOnSeg(p, a, b, out) {
  _c.subVectors(b, a);
  const L2 = _c.lengthSq();
  const t =
    L2 > 1e-9 ? Math.max(0, Math.min(1, _d.subVectors(p, a).dot(_c) / L2)) : 0;
  return out.copy(a).addScaledVector(_c, t);
}

// Upper torso depth (capsule radius) of a character, from its own fitted hit zones.
export function torsoRadius(char) {
  limbSegments(char, _segs);
  let r = 0;
  for (const s of _segs) if (s.key === 'torso_upper') r = Math.max(r, s.r);
  return r || 0.135;
}

// Shortest gap between the torsos of two characters (negative = they overlap).
export function torsoGap(charA, charB) {
  const A = limbSegments(charA, []).filter((s) => s.zone === 'torso');
  const B = limbSegments(charB, []).filter((s) => s.zone === 'torso');
  let best = Infinity;
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (const sa of A)
    for (const sb of B) {
      // sample segment A, closest points on B (cheap and plenty for two short capsules)
      for (let i = 0; i <= 4; i++) {
        p.copy(sa.a).lerp(sa.b, i / 4);
        closestOnSeg(p, sb.a, sb.b, q);
        best = Math.min(best, p.distanceTo(q) - sa.r - sb.r);
      }
    }
  return best;
}

const GRAB_ZONES = new Set(['torso', 'arm', 'head']);

/**
 * Can grabber `g` put a hand on victim `v`, allowing a lunge of `step` meters toward them?
 * Measured on the skeletons: shoulder bones (moved by the lunge) against the victim's limb capsules.
 * Returns { ok, dist, angle, dy, front, gap, point, limb, why }.
 */
export function reachTest(g, v, { step = 0.45, cone = 0.87, pad = 0.0 } = {}) {
  const out = { ok: false, why: '' };
  const gc = g.char;
  const vc = v.char;
  if (!gc || !vc) {
    out.why = 'no character';
    return out;
  }
  const gp = g.pos(new THREE.Vector3());
  const vp = v.pos(new THREE.Vector3());
  const dx = vp.x - gp.x;
  const dz = vp.z - gp.z;
  const dist = Math.hypot(dx, dz);
  out.dist = dist;
  out.dy = vp.y - gp.y;
  if (dist < 1e-3 || dist > 2.2 || Math.abs(out.dy) > 0.9) {
    out.why = 'range';
    return out;
  }
  const ux = dx / dist;
  const uz = dz / dist;
  const gh = g.heading;
  const cosA = Math.sin(gh) * ux + Math.cos(gh) * uz;
  out.angle = Math.acos(Math.max(-1, Math.min(1, cosA)));
  if (out.angle > cone) {
    out.why = 'cone';
    return out;
  }
  // victim facing away from the grabber -> a grab from behind
  const vh = v.heading;
  out.front = Math.sin(vh) * ux + Math.cos(vh) * uz < 0.35;
  gc.root?.updateMatrixWorld(true);
  vc.root?.updateMatrixWorld(true);
  const arms = armsOf(gc, gh);
  if (!arms) {
    out.why = 'no arms';
    return out;
  }
  limbSegments(vc, _segs);
  const segs = _segs.filter((s) => GRAB_ZONES.has(s.zone) && s.key !== 'head');
  let bestGap = Infinity;
  let hands = 0;
  const sh = new THREE.Vector3();
  const near = new THREE.Vector3();
  for (const chain of [arms.right, arms.left]) {
    const len = armLength(chain);
    chain.arm.getWorldPosition(sh);
    sh.x += ux * step;
    sh.z += uz * step;
    let g0 = Infinity;
    let pt = null;
    let limb = null;
    for (const s of segs) {
      closestOnSeg(sh, s.a, s.b, near);
      const gap = sh.distanceTo(near) - s.r - len;
      if (gap < g0) {
        g0 = gap;
        pt = near.clone();
        limb = s.key;
      }
    }
    if (g0 < bestGap) {
      bestGap = g0;
      out.point = pt;
      out.limb = limb;
    }
    if (g0 <= pad) hands++;
  }
  out.gap = bestGap;
  // one hand must make it; the other may need the last few centimeters of the lunge
  out.ok = hands >= 1 && bestGap <= pad;
  if (!out.ok) out.why = 'reach';
  return out;
}

// Does any torso / arm capsule of `a` touch any limb capsule of `b` right now (a tackle connecting)?
export function bodiesTouch(a, b, pad = 0.04) {
  const A = limbSegments(a.char, []).filter(
    (s) => s.zone === 'torso' || s.zone === 'arm',
  );
  const B = limbSegments(b.char, []);
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (const sa of A)
    for (const sb of B)
      for (let i = 0; i <= 3; i++) {
        p.copy(sa.a).lerp(sa.b, i / 3);
        closestOnSeg(p, sb.a, sb.b, q);
        if (p.distanceTo(q) < sa.r + sb.r + pad)
          return { point: q.clone(), limb: sb.key };
      }
  return null;
}

export { UP };

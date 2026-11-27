// POLICE track: the military response at 5 and 6 stars (GTA V scale, BIG_UPDATE_PLAN §12 round 3).
//   5 stars  two Humvees from Southline Air Station join the pursuit; each drops four soldiers with rifles
//   6 stars  four Humvees, faster dispatch, a Humvee across every roadblock (police.js roadblockTick)
// The Humvee is the vehicles agent's library model (humvee1, olive like the base's own); the soldiers are the user's
// military people (p173, p185, p186, p189). The model loads at three stars, the figures are made and the textures
// uploaded in idle moments at four, so little is left to do when the fifth star comes. They come from the base when
// the player is near it, otherwise from out of view on the road graph like every other unit.
import * as THREE from 'three';
import { tryCall, distXZ, inView } from '../util.js';
import { loadCarModel } from '../../vehicles/glb/glbCar.js';

export const MILITARY_OLIVE = 0x4b5320;
const HUMVEE = 'humvee1';
const FALLBACK = 'suv1'; // olive, when the Humvee model is missing (as the base does)
const BASE_FALLBACK = { x: -4470, z: 6040 }; // outside the base's main gate (game.base.spot fallback)
const BASE_RANGE = 3500; // closer than this, the convoy drives out of the base gate

// The soldiers of the user's people (the rifle carriers; p172 is the officer without one). Soldiers in one uniform may
// repeat in a squad, so these come straight from the person library, not through the street casting (which never
// puts the same person twice within 320 m).
const SOLDIER_IDS = ['p186', 'p173', 'p185', 'p189'];
const pool = []; // figures made ahead (warmSoldier), handed out first
let nextId = 0;

function buildSoldier(game, pos) {
  const cast = game.npc?.cast;
  if (!cast?.get || !cast?.make) return null;
  let b = null;
  for (let k = 0; k < SOLDIER_IDS.length && !b; k++) {
    b = cast.get(SOLDIER_IDS[nextId % SOLDIER_IDS.length]);
    nextId++;
  }
  if (!b) {
    cast.want?.(SOLDIER_IDS);
    return null;
  }
  const c = cast.make(b, { pos });
  if (!c) return null;
  c.root.visible = false;
  return c;
}
// make one soldier ahead of need (called from an idle callback while the chase is at four stars)
export function warmSoldier(game, max = 6) {
  if (pool.length >= max) return false;
  const c = tryCall(
    'warm soldier',
    () => buildSoldier(game, game.player?.position),
    null,
  );
  if (c) pool.push(c);
  return !!c;
}

// A soldier figure from the user's people, or null while none is loaded (the caller falls back to a patrol officer)
export function makeSoldierChar(game, pos) {
  const c = pool.pop() || buildSoldier(game, pos);
  if (!c) return null;
  if (pos) c.root.position.set(pos.x, pos.y || 0, pos.z);
  c.zoneTag = 'cop';
  if (c.human) c.human.zone = 'cop';
  c.root.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  return c;
}

export function createMilitary(game, G, law, police) {
  const S = law.S,
    P = game.player;
  const state = {
    humveeReady: false,
    loading: false,
    announced: 0,
    spawnCd: 0,
  };

  const idle = (f) =>
    globalThis.requestIdleCallback
      ? requestIdleCallback(f, { timeout: 600 })
      : setTimeout(f, 120);
  // the Humvee's textures go to the GPU one per idle moment (its first frame on screen cost ~0.5 s otherwise)
  function uploadTextures(rec) {
    const r = game.renderer;
    if (!r?.initTexture || !rec) return;
    const seen = new Set();
    const texs = [];
    const walk = (o, depth) => {
      if (!o || typeof o !== 'object' || seen.has(o) || depth > 6) return;
      seen.add(o);
      if (o.isTexture) {
        texs.push(o);
        return;
      }
      if (o.isBufferGeometry) return;
      for (const k in o) walk(o[k], depth + 1);
    };
    walk(rec, 0);
    const step = () => {
      const t = texs.pop();
      if (!t) return;
      tryCall('initTexture', () => r.initTexture(t));
      setTimeout(() => idle(step), 60);
    };
    idle(step);
  }
  // three stars: load the Humvee model and ask for the soldiers; four: make the figures and upload the textures
  function warm() {
    const lvl = S.level;
    if (!state.loading) {
      state.loading = true;
      const key = game.vehicles?.types?.[HUMVEE]?.fileKey || HUMVEE;
      if (game.vehicles?.types?.[HUMVEE]) {
        loadCarModel(key)
          .then((rec) => {
            state.humveeReady = !!game.vehicles?.fleet?.loaded?.(HUMVEE);
            state.rec = rec;
            // the model failed to load (or is not in this build): the convoy drives olive SUVs instead
            if (!rec) state.failed = true;
          })
          .catch((e) => console.warn('[military] humvee', e));
      }
    }
    const now = game.clock?.elapsed ?? 0;
    if (now - (state.wantT ?? -99) > 5) {
      state.wantT = now;
      tryCall('soldiers', () => game.npc?.cast?.want?.(SOLDIER_IDS));
    }
    if (lvl < 4) return;
    if (state.rec && !state.uploaded) {
      state.uploaded = true;
      uploadTextures(state.rec);
    }
    // one soldier figure per idle moment, so the first squad out of a Humvee costs nothing
    if (!state.warming && now - (state.warmT ?? -99) > 1) {
      state.warmT = now;
      state.warming = true;
      const step = () => {
        if (S.level < 4 || !warmSoldier(game)) {
          state.warming = false;
          return;
        }
        setTimeout(() => idle(step), 250);
      };
      idle(step);
    }
  }
  // a Humvee, or the fallback SUV once the model is known to be missing
  function available() {
    return ready() || !!state.failed;
  }
  function ready() {
    if (!state.humveeReady)
      state.humveeReady = !!game.vehicles?.fleet?.loaded?.(HUMVEE);
    return state.humveeReady;
  }

  // where the base's gate is (the convoy's start), if the base is part of this map
  function baseGate() {
    return (
      tryCall('base gate', () => game.base?.spot?.('gate'), null) ||
      BASE_FALLBACK
    );
  }
  // a road point 170-320 m from what the police know, on the route from the base gate when the base is near
  function convoyPoint(known) {
    const C = G.city;
    const gate = baseGate();
    const iv = (q) => inView(game, q);
    if (
      C?.findPath &&
      Math.hypot(gate.x - known.x, gate.z - known.z) < BASE_RANGE
    ) {
      const path = tryCall(
        'convoy path',
        () => C.findPath(known.x, known.z, gate.x, gate.z),
        null,
      );
      if (path?.length > 1) {
        for (const q of path) {
          const d = Math.hypot(q.x - known.x, q.z - known.z);
          if (d < 170) continue;
          if (d > 320) break;
          const r = C.roadPoint(
            new THREE.Vector3(q.x, known.y || 0, q.z),
            0,
            30,
            {
              avoidView: true,
              inView: iv,
            },
          );
          if (r && distXZ(r.position, P.position) > 140) return r;
        }
      }
    }
    return police.dispatchPoint(known, police.cars.length % 3);
  }

  function announce(level) {
    if (state.announced >= level) return;
    state.announced = level;
    tryCall('radio', () =>
      law.radio?.say('military', { level, from: 'Southline Air Station' }),
    );
    tryCall('notify', () =>
      law.notify?.(
        level >= 6
          ? 'The Guard is weapons free. More convoys are coming.'
          : 'Military response authorized. Guard convoy inbound.',
        3800,
        { kind: 'crime' },
      ),
    );
    game.emit?.('police:military', { level });
  }

  function tick(dt) {
    const lvl = S.level;
    if (lvl >= 3) warm();
    if (lvl < 5) {
      state.announced = Math.min(state.announced, lvl);
      state.spawnCd = Math.min(state.spawnCd, 4);
      return;
    }
    let humvees = 0;
    for (const c of police.cars) if (c.military) humvees++;
    const want = lvl >= 6 ? 4 : 2;
    state.spawnCd -= dt;
    if (humvees >= want || state.spawnCd > 0 || !available()) return;
    state.spawnCd = lvl >= 6 ? 6 : 10;
    const W = G.wanted;
    const known = W.seen
      ? P.position
      : W.evading && W.searchCenter
        ? W.searchCenter
        : W.lastSeen;
    const r = convoyPoint(known);
    if (!r) return;
    const c = police.dispatchUnit({ military: true, at: r, near: known });
    if (c) announce(lvl);
  }
  function reset() {
    state.announced = 0;
    state.spawnCd = 0;
  }

  return {
    tick,
    reset,
    ready,
    warm,
    available,
    vehicleKey: () => (ready() ? HUMVEE : FALLBACK),
    get stats() {
      let humvees = 0,
        soldiers = 0;
      for (const c of police.cars) if (c.military) humvees++;
      for (const u of police.units)
        if (u.active && !u.dead && u.military) soldiers++;
      return { humvees, soldiers, ready: state.humveeReady };
    },
  };
}

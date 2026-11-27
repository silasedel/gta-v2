// Shared data and helpers for the story3.* missions: the casino job (House Money, after the eight story2 jobs) and
// Mari's errands (the necklace, the flowers; after the intro, between the crime jobs). Places, cast, unlock rules, the
// errand calls on Mari's phone, the "spent" line on an errand's Mission Passed card, holding a small thing in hand.
// Not a mission file (the loader only reads src/story/missions/*.js).
import * as THREE from 'three';
import { LINES, lineMs } from './story3Lines.js';
import { phoneCall, subtitle } from '../../ui.js';
import { readyGate } from '../../ready.js';
import { getCinema } from '../../../ui/menu/cinema.js';

// ---------------------------------------------------------------- unlocks
export const NECKLACE = 'story3.necklace';
export const FLOWERS = 'story3.flowers';
export const CASINO = 'story3.casino';

// Mari's errands (the necklace, the flowers) are both open once the intro is behind the player, in either order;
// the casino after the eighth story2 job
export const REQUIRES = {
  [NECKLACE]: (s) => s.meets(['intro.done']),
  [FLOWERS]: (s) => s.meets(['intro.done']),
  [CASINO]: (s) => s.meets(['intro.done', 'story2.nightRun']),
};

// the people (rows of public/assets/npc/people/index.json)
export const CAST3 = {
  lou: 'p162',
  odette: 'p82', // the jeweler: black blazer, pencil skirt
  rosa: 'p47', // the florist: green apron
  guards: ['p123', 'p60'], // casino security in black, the pit boss in a dark suit
  cashier: 'p77', // the cage cashier: white blouse, black skirt
  dealers: ['p88', 'p164'], // dealers in black vests
  guests: [
    'p21',
    'p36',
    'p134',
    'p166',
    'p48',
    'p29',
    'p146',
    'p62',
    'p76',
    'p8',
  ],
};

// The hour each one is set at
export const HOURS3 = {
  casino: 19.7, // blue hour: the tower lit against the last of the sky
  necklace: 17.2, // golden hour on the highway for the gift
  flowers: 11.0,
};

// Storefronts by id in the map's spots.json (the live ones come from game.city.storefronts)
const SHOPS3 = {
  diveShop: { id: 4520, fx: -1165.96, fz: 5471.63, facing: 0.9295 }, // Mari's place
  jewelers: { id: 4538, fx: -1081.3, fz: 5463.1, facing: -2.4054 }, // Coral Coast Jewelers
  florist: { id: 4519, fx: -1122.4, fz: 5425.5, facing: 0.7512 }, // the stand goes on its sidewalk
};

export function shop3(game, key) {
  const s = SHOPS3[key];
  const live = (game.city?.storefronts || []).find((f) => f.id === s.id);
  const src = live || s;
  return { x: src.fx, z: src.fz, facing: src.facing };
}

// a point `out` m in front of a storefront door, `right` m to its right (facing the street), heading facing + turn
export function front3(game, key, out, right = 0, turn = 0) {
  const s = shop3(game, key);
  const fx = Math.sin(s.facing);
  const fz = Math.cos(s.facing);
  return {
    x: s.x + fx * out - fz * right,
    z: s.z + fz * out + fx * right,
    heading: s.facing + turn,
  };
}

// ---------------------------------------------------------------- small helpers
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

export function cash(game) {
  return Math.floor(game.wallet?.cash ?? game.player?.money ?? 0);
}

// pay from the wallet; false when he can't
export function pay(game, amount, memo, to) {
  const paid = game.wallet?.pay?.(amount, { category: 'shopping', memo, to });
  if (paid && paid.ok === false) return false;
  game.audio?.play?.('register');
  game.emit?.('purchase', { item: memo, price: amount, store: to });
  return true;
}

// An errand pays nothing: its Mission Passed card says what it cost instead (the runner shows the title there, so
// the title carries the line while the card plays)
export function spentOnCard(ctx, amount) {
  const def = ctx.mission;
  if (!def || !amount) return;
  const base = def.title;
  def.title = `${base} · <b>Spent ${money(amount)}</b>`;
  setTimeout(() => {
    def.title = base;
  }, 1500);
}

// Look target at a staged root's head height
export function headOf(root, up = 1.55) {
  return () => {
    const p = root?.position;
    return p ? [p.x, p.y + up, p.z] : [0, 0, 0];
  };
}

// ---------------------------------------------------------------- Mari's phone: the errands
// While an errand is open and Nico has not heard about it, calling Mari on the phone (or the wheel's call) plays the
// errand's call instead of "come help", and the errand's marker gets a notice. Mari also rings once by herself, a
// while into free roam.
const ERRAND_CALLS = {
  [NECKLACE]: {
    ids: [
      's3.necklace.call.01',
      's3.necklace.call.02',
      's3.necklace.call.03',
      's3.necklace.call.04',
      's3.necklace.call.05',
    ],
    note: 'Errand: buy Mari something at Coral Coast Jewelers (the pink M on the map).',
  },
  [FLOWERS]: {
    ids: ['s3.flowers.call.01', 's3.flowers.call.02', 's3.flowers.call.03'],
    note: 'Errand: flowers for Mari from the Bloom & Tide stand (the pink M on the map).',
  },
};

function openErrand(game) {
  const S = game.story;
  if (!S || S.active) return null;
  for (const id of [NECKLACE, FLOWERS]) {
    if (S.state.isDone(id)) continue;
    if (!REQUIRES[id](S.state)) continue;
    if (S.state.has(id + '.called')) continue;
    return id;
  }
  return null;
}

function markCalled(game, id) {
  game.story.state.set(id + '.called', true);
  game.hud?.notify?.(ERRAND_CALLS[id].note, 6000);
  game.story.markers?.refresh?.();
}

function errandScript(game, id) {
  return {
    lines: ERRAND_CALLS[id].ids.map((k) => ({
      who: LINES[k].who,
      text: LINES[k].text,
    })),
    onEnd: () => markCalled(game, id),
  };
}

let installed = false;
export function installErrandCalls(game) {
  if (installed || !game?.characters || !game?.story) return;
  installed = true;
  const C = game.characters;
  const inner = C.callScript;
  C.callScript = function callScriptErrands(id) {
    const errand =
      id === 'mari' && C.active?.id === 'nico' ? openErrand(game) : null;
    if (errand) return errandScript(game, errand);
    return inner.call(this, id);
  };
  // Mari rings by herself once an errand opens (after a minute of free roam, never over a mission or a cutscene)
  let calm = 0;
  let ringing = false;
  game.updaters.push(function errandRing(dt) {
    const S = game.story;
    const busy =
      S.active ||
      S.cutscenes?.active ||
      game.ui?.dead ||
      game.ui?.arrested ||
      game.ui?.title;
    calm = busy ? 0 : calm + dt;
    if (ringing || calm < 60 || C.active?.id !== 'nico') return;
    const id = openErrand(game);
    if (!id) return;
    ringing = true;
    incomingErrand(game, id).finally(() => {
      ringing = false;
      calm = 0;
    });
  });
}

async function incomingErrand(game, id) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  game.audio?.play?.('phoneRing');
  phoneCall('Mari');
  await sleep(1200);
  for (const k of ERRAND_CALLS[id].ids) {
    const l = LINES[k];
    const ms = lineMs(l.text);
    subtitle(l.who, l.text, ms);
    game.emit?.('story:line', { id: k, who: l.who, text: l.text });
    await sleep(ms + 250);
  }
  phoneCall(null);
  markCalled(game, id);
}

// the module installs itself once the game, its story and its characters are up (mission files import this lib)
if (typeof window !== 'undefined') {
  const wait = setInterval(() => {
    const g = window.game;
    if (!g?.story || !g?.characters) return;
    clearInterval(wait);
    installErrandCalls(g);
  }, 1000);
}

// ---------------------------------------------------------------- moving through a door (a fade)
// Black, teleport to `at` (world, its own y kept: a floating room's floor), wait for the ground and the set around the
// new spot (the ready gate), fade back in.
export async function goThrough(ctx, at, o = {}) {
  const game = ctx.game;
  const cin = getCinema(game);
  await cin.black(true, o.fadeOut ?? 380);
  game.audio?.play?.('door');
  // [loading-hush hook] the world sound goes down while the new spot loads under the black (src/audio/loadingHush.js),
  // after the door has had its moment, and comes back with the picture
  const hush = game.audio?.loadingHush;
  const hushTag = 'door:' + Math.round(performance.now());
  let loaded = false;
  const hushTimer = setTimeout(() => {
    if (!loaded) hush?.hold(hushTag);
  }, 600);
  if (game.player?.state?.inVehicle) game.exitVehicle?.();
  game.teleport(at.x, at.y ?? null, at.z, at.heading ?? 0);
  try {
    await readyGate(game, {
      label: 'story3:door',
      // o.points: more camera spots to wait for (a filmed moment right after the door looks further out)
      points: [
        [at.x, (at.y ?? game.player.position.y) + 1.6, at.z],
        ...(o.points || []),
      ],
      maxMs: o.maxMs ?? 7000,
    });
  } catch (e) {
    /* the gate never blocks the game */
  }
  loaded = true;
  clearTimeout(hushTimer);
  hush?.release(hushTag, { fadeIn: (o.fadeIn ?? 520) / 1000, grace: 0 });
  await cin.black(false, o.fadeIn ?? 520);
}

// ---------------------------------------------------------------- small things on people
function findBone(root, re) {
  let hit = null;
  root?.traverse((o) => {
    if (!hit && o.isBone && re.test(o.name)) hit = o;
  });
  return hit;
}

// Hang `obj` on a bone of a character root (her neck, his hand): `at` in meters in the bone's frame, the bone's world
// scale undone (centimeter rigs). Returns a function that takes it off again.
export function attachToBone(root, re, obj, at = [0, 0, 0], rot = [0, 0, 0]) {
  const bone = findBone(root, re);
  if (!bone) return () => {};
  bone.updateWorldMatrix(true, false);
  const s = new THREE.Vector3();
  bone.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
  const k = 1 / Math.max(1e-3, s.x);
  obj.scale.multiplyScalar(k);
  obj.position.set(at[0] * k, at[1] * k, at[2] * k);
  obj.rotation.set(rot[0], rot[1], rot[2]);
  bone.add(obj);
  return () => bone.remove(obj);
}

// something small in the player's right hand
export function inHand(ctx, obj, at = [0.02, -0.07, 0.05], rot = [0, 0, 0]) {
  const root = ctx.game.playerCharacter?.root;
  const off = attachToBone(root, /RightHand$/i, obj, at, rot);
  ctx.track(obj, off);
  return off;
}

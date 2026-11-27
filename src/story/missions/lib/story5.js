// Shared data and helpers for the optional missions added Nov 22 (story5.* missions: the Southline Cup boat races and
// Gator Country): the gate, the lines (stable ids, voiced through the story subtitle like every other story line), the
// givers' texts, the race courses, and two small overlays (the race countdown and the camera shutter).
// Not a mission file (the loader only reads src/story/missions/*.js).
import { subtitle } from '../../ui.js';
import { LINES5 } from './story5Lines.js';
import {
  INTRO_MISSIONS,
  INTRO_DONE_FLAG,
  FREE_ROAM_UNLOCK,
} from '../../intro.js';
import { loadGLB } from '../../../activities/common.js';

// ---------------------------------------------------------------- gate
// Gate: the story5 markers are on (tools/v2/story/story5_play.mjs passes them with 0 console errors, Nov 22);
// ?story5=0 turns them off.
export const STORY5_ON =
  typeof location === 'undefined' || !/[?&]story5=0\b/.test(location.search);

// The intro is behind the player (played, or skipped through Free Roam)
function introBehind(S) {
  if (S.has(INTRO_DONE_FLAG) || S.isUnlocked(FREE_ROAM_UNLOCK)) return true;
  return INTRO_MISSIONS.every((id) => S.isDone(id));
}

// `requires` for a story5 mission: the gate, the intro done, then the missions before it
export const gated5 =
  (list = []) =>
  (S) =>
    STORY5_ON && introBehind(S) && S.meets(list);

// ---------------------------------------------------------------- cast
export const CAST5 = {
  benny: 'p160', // Benny Marlin, who runs the Southline Cup: boat captain in a white polo and cap
  ortiz: 'p69', // Ranger Ortiz: park ranger in khaki
  boss: 'p188', // the poachers' boss: bearded, camo hunting jacket and cap
  poachers: ['p177', 'p178'],
};

// ---------------------------------------------------------------- lines
// The text lives in story5Lines.js (no imports: tools/v2/story/story5_voice_lines.mjs reads it in node)
export { LINES5 };

// A cutscene line, and a line during play (subtitle + event; the subtitle plays the recorded voice when one exists)
export function line5(id, at, ms) {
  const l = LINES5[id];
  return {
    id,
    at,
    who: l.who,
    text: l.text,
    ms: ms ?? Math.max(1800, 900 + l.text.length * 48),
  };
}

export function say5(ctx, id) {
  const l = LINES5[id];
  if (!l) return 0;
  const ms = Math.max(1800, 900 + l.text.length * 48);
  subtitle(l.who, l.text, ms);
  ctx.game.emit?.('story:line', { id, who: l.who, text: l.text });
  return ms / 1000;
}

// Several lines one after the other (waits for each); stops early when the mission is gone
export async function sayAll5(ctx, ids) {
  for (const id of ids) {
    if (ctx.game.story?.active?.ctx !== ctx) return;
    const s = say5(ctx, id);
    await ctx.wait(s + 0.25);
  }
}

// ---------------------------------------------------------------- phone
// A text from a giver, once (remembered in the story state): it lands in the phone's Messages and shows as a toast.
// Texts wait in one queue (shared by every giver): none while a cutscene, a mission or the Free Roam card is up, the
// first one some seconds after things calm down, then one at a time 60-120 s apart, so text cards never stack.
const textQueue = [];
let textPump = null;
let nextTextAt = 0;
function deliverText(game, thread, l) {
  try {
    game.phone?.data?.addMessage?.(thread, l.text);
  } catch (e) {
    /* the phone is optional */
  }
  game.audio?.play?.('phoneText');
  game.hud?.notify?.(`${l.who}: ${l.text}`, 8000);
}
function busy(game) {
  return !!(
    game.story?.active ||
    game.story?.cutscenes?.active ||
    game.cinema?.active ||
    game.ui?.title ||
    game.frontEnd?.active
  );
}
export function textOnce(game, key, thread, id) {
  const S = game.story?.state;
  if (!S || S.has(key)) return;
  S.set(key, true);
  const l = LINES5[id];
  if (!l) return;
  textQueue.push({ thread, l });
  if (textPump) return;
  const now = performance.now();
  // the first text of a calm stretch: 20 s on, past the Free Roam card
  nextTextAt = Math.max(nextTextAt, now + 20000);
  textPump = setInterval(() => {
    const t = performance.now();
    if (busy(game)) {
      nextTextAt = Math.max(nextTextAt, t + 15000);
      return;
    }
    if (t < nextTextAt || !textQueue.length) {
      if (!textQueue.length) {
        clearInterval(textPump);
        textPump = null;
      }
      return;
    }
    const m = textQueue.shift();
    deliverText(game, m.thread, m.l);
    nextTextAt = t + 60000 + Math.random() * 60000;
  }, 1000);
}

// ---------------------------------------------------------------- models
// A story5 model (public/assets/models/story5, tools/v2/story/story5_props.sh): a fresh clone, or null
export function loadModel5(name) {
  return loadGLB(`assets/models/story5/${name}.glb`);
}

// ---------------------------------------------------------------- overlays
let overlayCss = false;
function css() {
  if (overlayCss) return;
  overlayCss = true;
  const s = document.createElement('style');
  s.textContent = `
.s5-count { position: fixed; left: 50%; top: 38%; transform: translate(-50%, -50%) scale(1); z-index: 60;
  font: 800 120px/1 'Inter', system-ui, sans-serif; color: #fff; letter-spacing: 2px; pointer-events: none;
  text-shadow: 0 4px 24px rgba(0, 0, 0, 0.6); opacity: 0; transition: opacity 0.15s, transform 0.5s; }
.s5-count.on { opacity: 1; transform: translate(-50%, -50%) scale(1.15); }
.s5-count.go { color: #ffd23a; }
.s5-shot { position: fixed; inset: 0; z-index: 61; pointer-events: none; background: #fff; opacity: 0; }
.s5-shot.on { animation: s5flash 0.6s ease-out; }
@keyframes s5flash { 0% { opacity: 0.95; } 100% { opacity: 0; } }
.s5-frame { position: fixed; inset: 12% 18%; z-index: 59; pointer-events: none; opacity: 0;
  border: 2px solid rgba(255, 255, 255, 0.7); transition: opacity 0.2s; }
.s5-frame.on { opacity: 1; }
.s5-frame::after { content: 'REC'; position: absolute; right: 12px; top: 10px; color: #ff4d4d;
  font: 700 14px/1 'Inter', system-ui, sans-serif; letter-spacing: 1px; }
`;
  document.head.appendChild(s);
}

function el(cls) {
  css();
  const d = document.createElement('div');
  d.className = cls;
  document.body.appendChild(d);
  return d;
}

// The race start: "3", "2", "1", "GO" in the middle of the screen, one a second. Resolves on GO.
export async function countdown(ctx, from = 3) {
  const d = el('s5-count');
  ctx.track(d, () => d.remove());
  for (let n = from; n >= 0; n--) {
    d.textContent = n ? String(n) : 'GO!';
    d.classList.toggle('go', !n);
    d.classList.remove('on');
    void d.offsetWidth;
    d.classList.add('on');
    ctx.game.audio?.play?.(n ? 'checkpoint' : 'raceGo');
    if (n) await ctx.wait(1);
  }
  setTimeout(() => d.remove(), 900);
}

// A photo: a viewfinder frame for a moment, then the shutter flash
export async function snapPhoto(ctx) {
  const frame = el('s5-frame');
  const flash = el('s5-shot');
  ctx.track(frame, () => frame.remove());
  ctx.track(flash, () => flash.remove());
  frame.classList.add('on');
  await ctx.wait(0.45);
  ctx.game.audio?.play?.('camera');
  flash.classList.add('on');
  await ctx.wait(0.6);
  frame.remove();
  flash.remove();
}

// ---------------------------------------------------------------- places
// The glades camps (src/world/everglades/camps.js finds them on the live map; the hints are the spots it found on the
// current map, used until the live sites are in). Each camp's layout is local to its bank: +z toward the water.
const GLADES = {
  gator_gus: { x: -1677, z: -879.3, heading: Math.PI, dW: 28 },
};

export function gladesCamp(game, id) {
  const live = game?.everglades?.parts?.camps?.sites?.find((s) => s.id === id);
  return live || GLADES[id];
}

// a point in a glades camp's frame: lx to the side, lz from the yard toward the water (fromBank: counted from the bank)
export function campPoint(
  game,
  id,
  lx,
  lz,
  { fromBank = false, toBank = false } = {},
) {
  const s = gladesCamp(game, id);
  const z = fromBank ? s.dW + lz : lz;
  const c = Math.cos(s.heading);
  const sn = Math.sin(s.heading);
  return {
    x: s.x + lx * c + z * sn,
    z: s.z - lx * sn + z * c,
    heading: toBank ? s.heading + Math.PI : s.heading,
  };
}

// The briefing spot at Gator Gus Airboat Rides: out on his mossy pier (camps.js puts it at lx 4, past the bank; its
// deck is 0.55 m over the water), turned so the two people stand along the planks, not across them
// (Nov 24: out at dW + 11, past the guide who stands at dW + 6.5: at dW + 7 he stood between the two speakers)
export function gusPier(game) {
  const s = gladesCamp(game, 'gator_gus');
  const p = campPoint(game, 'gator_gus', 4, s.dW + 11);
  const sea = game.city?.seaLevel ?? -0.12;
  return { x: p.x, z: p.z, y: sea + 0.58, heading: s.heading + Math.PI / 2 };
}

// The player's spot on Gus's pier for a cutscene `player.at`, `right` / `fwd` m in the pier frame, with the deck's
// height. A frame-local array would drop him to the ground under the pier: the cutscene teleport snaps arrays to the
// terrain (the slough bed, 8 m down), so he was missing from the wide and the reverse shot looked at the planks.
export function onGusPier(right, fwd, turn = 0) {
  return (game) => {
    const f = gusPier(game);
    const fx = Math.sin(f.heading);
    const fz = Math.cos(f.heading);
    return {
      x: f.x - right * fz + fwd * fx,
      y: f.y,
      z: f.z + right * fx + fwd * fz,
      heading: f.heading + turn,
    };
  };
}

// Shared helpers for the car-ownership systems (garage, security, fuel, trunk): the player's car, positions in a car's
// own frame, prompts with an owner, and a small HUD chip (tracker countdown, refuel progress).
import { help as kitHelp, canAct as kitCanAct } from '../../jobs/kit.js';

export const fmt$ = (n) =>
  '$' + Math.round(Number(n) || 0).toLocaleString('en-US');

export function playerCar(game) {
  const st = game.player?.state;
  return st?.inVehicle ? st.vehicle || null : null;
}

// A road car of the vehicle core (not a boat, plane or bike of another kind).
export function isCar(v) {
  return (
    !!v && v.kind === 'car' && !!v.body && !v.disposed && v.alive !== false
  );
}

export function carPos(v) {
  try {
    return v.body.translation();
  } catch (e) {
    return v.mesh?.position || null;
  }
}

// Heading from the body (the vehicle core keeps v.heading for AI cars; parked ones may not update it).
export function carHeading(v) {
  try {
    const r = v.body.rotation();
    return Math.atan2(
      2 * (r.w * r.y + r.x * r.z),
      1 - 2 * (r.y * r.y + r.x * r.x),
    );
  } catch (e) {
    return v.heading || 0;
  }
}

// World point -> the car's frame: x = left (+), z = forward (+), from the car's center.
export function toCarLocal(v, x, z) {
  const t = carPos(v);
  const h = carHeading(v);
  const dx = x - t.x;
  const dz = z - t.z;
  const c = Math.cos(h);
  const s = Math.sin(h);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

// A point in the car's frame (x right, z forward, y up from the body center) -> world: world-prompt anchors
export function carPoint(v, lx, ly, lz) {
  const t = carPos(v);
  if (!t) return null;
  const h = carHeading(v);
  const c = Math.cos(h);
  const s = Math.sin(h);
  return { x: t.x + lx * c + lz * s, y: t.y + ly, z: t.z - lx * s + lz * c };
}

export function distXZ(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function now(game) {
  return game.clock?.elapsed ?? performance.now() / 1000;
}

export function canAct(game) {
  const ui = game.ui || {};
  return kitCanAct(game) && !ui.title && !game.story?.cutscenes?.active;
}

export function help(game, who, html, at) {
  kitHelp(game, who, html, at);
}

export function notify(game, text, ms = 3200) {
  try {
    game.hud?.notify?.(text, ms);
  } catch (e) {
    /* the HUD is optional in tools */
  }
}

// ---------------------------------------------------------------- chip: one small status pill above the minimap
const CHIP_CSS = `
.sl-own-chip{position:fixed;left:50%;top:84px;transform:translateX(-50%);display:none;gap:10px;align-items:center;
 padding:7px 14px 7px 11px;border-radius:999px;background:rgba(10,13,18,.82);color:#f2efe8;z-index:55;pointer-events:none;
 font:700 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.08em;text-transform:uppercase;
 box-shadow:0 8px 26px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.07)}
.sl-own-chip.on{display:flex}
.sl-own-chip i{width:9px;height:9px;border-radius:50%;background:var(--c,#ffb35a);box-shadow:0 0 10px var(--c,#ffb35a)}
.sl-own-chip.blink i{animation:slOwnBlink .8s steps(2) infinite}
.sl-own-chip .bar{width:120px;height:6px;border-radius:3px;background:#1d2128;overflow:hidden}
.sl-own-chip .bar b{display:block;height:100%;width:0;background:var(--c,#ffb35a)}
@keyframes slOwnBlink{50%{opacity:.15}}
`;

export function createChip({ top = 84 } = {}) {
  if (!document.getElementById('sl-own-css')) {
    const s = document.createElement('style');
    s.id = 'sl-own-css';
    s.textContent = CHIP_CSS;
    document.head.appendChild(s);
  }
  const el = document.createElement('div');
  el.className = 'sl-own-chip';
  el.style.top = top + 'px';
  el.innerHTML = '<i></i><span></span><div class="bar"><b></b></div>';
  document.body.appendChild(el);
  const label = el.querySelector('span');
  const bar = el.querySelector('.bar');
  const fill = el.querySelector('.bar b');
  let owner = null;
  return {
    // text; frac 0..1 shows the bar (null hides it); color: CSS color; blink: pulse the dot
    show(who, text, { frac = null, color = '#ffb35a', blink = false } = {}) {
      owner = who;
      el.style.setProperty('--c', color);
      el.classList.toggle('blink', blink);
      if (label.textContent !== text) label.textContent = text;
      bar.style.display = frac === null ? 'none' : 'block';
      if (frac !== null)
        fill.style.width =
          Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%';
      el.classList.add('on');
    },
    hide(who) {
      if (who && owner !== who) return;
      owner = null;
      el.classList.remove('on');
    },
    get owner() {
      return owner;
    },
  };
}

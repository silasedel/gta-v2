// Story overlays: the mission title banner, the Mission Failed screen (Retry / Quit), cutscene subtitles, the hold-to-skip
// prompt and the phone-call card. Plain DOM with one style sheet; the Mission Passed card itself is game.passed
// (src/audio/passed.v2.js, CONVENTIONS 4d). Every overlay works with mouse, keyboard and controller.
// The leads' names on screen follow Settings > Game > Characters (nameText, src/ui/core/names.js).
import { nameText } from '../ui/core/names.js';

// story polish (Nov 21): in play the subtitle sits above the HUD's objective line (it was drawn over it) and the
// title banner above both; the police radio ticker (it sits outside the HUD) is hidden under a cutscene and while
// the mission title banner is up (it ran through the banner's first word); the police radio ticker (it sits outside the HUD) is hidden under a cutscene
const CSS = `
.st-banner{position:fixed;left:0;right:0;bottom:30vh;display:flex;flex-direction:column;align-items:center;
  pointer-events:none;z-index:58;opacity:0;transition:opacity .5s}
.st-banner.on{opacity:1}
.st-banner small{font:700 13px/1 var(--ps-sans,Inter,sans-serif);letter-spacing:.34em;text-transform:uppercase;
  color:#ff9bd0;text-shadow:0 2px 6px rgba(0,0,0,.7)}
.st-banner b{margin-top:8px;font:900 italic 58px/1 var(--ps-cond,'Archivo Black',sans-serif);letter-spacing:.04em;
  text-transform:uppercase;color:#fff;text-shadow:3px 3px 0 #3b0f46,0 0 22px rgba(255,46,138,.55)}
.st-banner i{display:block;width:0;height:3px;margin-top:12px;background:linear-gradient(90deg,#8a4dff,#ff2e8a);
  transition:width .9s .2s cubic-bezier(.16,1,.3,1)}
.st-banner.on i{width:220px}

.st-fail{position:fixed;inset:0;z-index:62;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:radial-gradient(ellipse at center,rgba(30,6,30,.55),rgba(8,4,14,.88));opacity:0;transition:opacity .35s}
.st-fail.on{opacity:1}
.st-fail h1{margin:0;font:900 italic 76px/1 var(--ps-cond,'Archivo Black',sans-serif);letter-spacing:.04em;
  color:#ff3d6e;text-transform:uppercase;text-shadow:0 4px 0 #4a0a22,0 0 24px rgba(255,61,110,.45)}
.st-fail p{margin:14px 0 30px;font:600 22px/1.3 var(--ps-sans,Inter,sans-serif);color:#f3ede2}
.st-fail .st-acts{display:flex;gap:16px}
.st-fail.busted{background:radial-gradient(ellipse at center,rgba(40,4,6,.6),rgba(6,2,4,.92))}
.st-fail.busted img{width:min(78vw,980px);height:auto;mix-blend-mode:screen;pointer-events:none}
.st-fail.busted p{margin-top:0;letter-spacing:.06em}
.st-fail button{min-width:190px;padding:12px 22px;border-radius:10px;border:1px solid rgba(255,255,255,.18);
  background:rgba(20,12,34,.8);color:#fff;font:800 18px/1 var(--ps-sans,Inter,sans-serif);letter-spacing:.12em;
  text-transform:uppercase;cursor:pointer;transition:background .15s,transform .15s,box-shadow .15s}
.st-fail button.cur,.st-fail button:hover{background:linear-gradient(90deg,#ff2e8a,#8a4dff);transform:scale(1.04);
  box-shadow:0 0 22px rgba(255,46,138,.45)}

.st-sub{position:fixed;left:50%;bottom:13vh;transform:translateX(-50%);max-width:92vw;text-align:center;z-index:61;
  pointer-events:none;font:600 22px/1.4 var(--ps-sans,Inter,sans-serif);color:#fff;opacity:0;transition:opacity .2s;
  text-shadow:0 2px 3px #000,0 0 10px rgba(0,0,0,.85);white-space:nowrap;overflow:hidden}
.st-sub.on{opacity:1}
body:not(.st-cutscene) .st-sub{bottom:max(13vh,128px)}
body.st-cutscene .pl-radio,body:has(.st-banner.on) .pl-radio{opacity:0!important;transition:opacity .3s}
body.st-cutscene .pl-radio,body:has(.st-banner.on) .pl-radio{opacity:0!important;transition:opacity .3s}
.st-sub b{color:#ff9bd0;margin-right:8px}

.st-skip{position:fixed;right:4vw;bottom:5vh;z-index:63;display:flex;align-items:center;gap:10px;pointer-events:none;
  font:700 14px/1 var(--ps-sans,Inter,sans-serif);letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.75);
  opacity:0;transition:opacity .4s}
.st-skip.on{opacity:1}
.st-skip svg{width:26px;height:26px;transform:rotate(-90deg)}
.st-skip circle{fill:none;stroke-width:3}
.st-skip .bg{stroke:rgba(255,255,255,.22)}
.st-skip .fg{stroke:#ff2e8a;stroke-dasharray:63;stroke-dashoffset:63}
.st-skip kbd{padding:3px 7px;border-radius:5px;background:rgba(255,255,255,.14);font:inherit;color:#fff}

.st-call{position:fixed;right:4vw;top:16vh;z-index:61;display:flex;align-items:center;gap:14px;padding:14px 22px 14px 14px;
  border-radius:20px;background:rgba(16,12,26,.86);border:1px solid rgba(255,255,255,.12);
  box-shadow:0 16px 40px rgba(0,0,0,.45);color:#fff;opacity:0;transform:translateY(-10px);transition:opacity .3s,transform .3s}
.st-call.on{opacity:1;transform:none}
.st-call .av{width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(135deg,#8a4dff,#ff2e8a);font:800 22px/1 var(--ps-sans,Inter,sans-serif)}
.st-call b{display:block;font:700 18px/1.2 var(--ps-sans,Inter,sans-serif)}
.st-call small{font:500 14px/1.2 var(--ps-sans,Inter,sans-serif);color:#9fd8a8}

.st-hint{position:fixed;left:0;top:0;z-index:57;pointer-events:none;display:flex;align-items:center;gap:8px;
  padding:6px 12px 6px 6px;border-radius:16px;background:rgba(16,12,26,.72);border:1px solid rgba(255,255,255,.14);
  font:700 15px/1 var(--ps-sans,Inter,sans-serif);color:#fff;white-space:nowrap;opacity:0;transition:opacity .25s;
  text-shadow:0 1px 2px rgba(0,0,0,.6);will-change:transform}
.st-hint.on{opacity:1}
.st-hint kbd{min-width:22px;padding:4px 7px;border-radius:7px;background:#fff;color:#16121f;font:800 14px/1
  var(--ps-sans,Inter,sans-serif);text-align:center;text-shadow:none}
.st-hint.name{padding:6px 12px;background:rgba(16,12,26,.55)}
.st-hint.name b{color:#ff9bd0}
`;

let styled = false;
function ensureStyle() {
  if (styled) return;
  styled = true;
  const st = document.createElement('style');
  st.id = 'story-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

// named: the overlay applies nameText() itself, so the on-screen name watcher leaves it alone (data-nt)
function makeEl(cls, html = '', named = false) {
  ensureStyle();
  const e = document.createElement('div');
  e.className = cls;
  if (named) e.dataset.nt = '1';
  e.innerHTML = html;
  document.body.appendChild(e);
  return e;
}

export const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- mission title banner
let bannerEl = null;
export async function showBanner(title, kicker = '', ms = 3200) {
  if (!bannerEl)
    bannerEl = makeEl('st-banner', '<small></small><b></b><i></i>', true);
  bannerEl.querySelector('small').textContent = nameText(kicker);
  bannerEl.querySelector('b').textContent = nameText(title);
  bannerEl.classList.remove('on');
  void bannerEl.offsetWidth;
  bannerEl.classList.add('on');
  await wait(ms);
  bannerEl.classList.remove('on');
}

// ---------------------------------------------------------------- Mission Failed: Retry / Quit
// Resolves to 'retry' or 'quit'. Arrows / D-pad move, Enter / A choose, Esc / B = Quit.
// busted: the police caught the player: the BUSTED card (public/assets/ui/screens/busted.png) instead of the title.
export function showFailScreen(
  game,
  { reason, canRetry = true, canSkip = false, busted = false },
) {
  const retry = canRetry ? '<button data-act="retry">Retry</button>' : '';
  const skip = canSkip ? '<button data-act="skip">Skip</button>' : '';
  const base = (import.meta.env && import.meta.env.BASE_URL) || '/';
  const title = busted
    ? `<img alt="Busted" src="${base}assets/ui/screens/busted.png">`
    : '<h1>Mission Failed</h1>';
  const el = makeEl(
    'st-fail ps-interactive' + (busted ? ' busted' : ''),
    `${title}<p>${esc(reason || '')}</p><div class="st-acts">
      ${retry}${skip}<button data-act="quit">Quit</button></div>`,
  );
  // nothing left over on top of the card: no subtitle, and freeing the mouse for the buttons must not open the pause
  // menu (the HUD pauses on any pointer-lock loss: its map page and the "map opens once the story lets you go" note
  // showed through the fail card, user Nov 22)
  subtitle(null, null);
  if (busted) game.score?.sting?.('sting_busted');
  let open = true;
  const keepUnpaused = () => {
    if (!open) return;
    if (game.ui?.paused) game.hud?.setPaused?.(false, false);
    requestAnimationFrame(keepUnpaused);
  };
  keepUnpaused();
  const buttons = [...el.querySelectorAll('button')];
  let cur = 0;
  const leaveUI = game.bindings?.pushMode?.('ui');
  try {
    document.exitPointerLock?.();
  } catch (e) {
    /* */
  }
  function focus(i) {
    cur = (i + buttons.length) % buttons.length;
    buttons.forEach((b, k) => b.classList.toggle('cur', k === cur));
  }
  focus(0);
  requestAnimationFrame(() => el.classList.add('on'));
  return new Promise((resolve) => {
    let off = null;
    function done(act) {
      open = false;
      off?.();
      removeEventListener('keydown', onKey, true);
      leaveUI?.();
      el.classList.remove('on');
      setTimeout(() => el.remove(), 400);
      resolve(act);
    }
    function onKey(e) {
      // without the bindings layer (tests, mock game) the keyboard still works
      if (game.bindings) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') focus(cur - 1);
      else if (e.code === 'ArrowRight' || e.code === 'ArrowDown')
        focus(cur + 1);
      else if (e.code === 'Enter') done(buttons[cur].dataset.act);
      else if (e.code === 'Escape') done('quit');
    }
    addEventListener('keydown', onKey, true);
    off = game.bindings?.on?.('nav', (d) => {
      d.handled = true;
      if (d.dir === 'left' || d.dir === 'up' || d.dir === 'prev')
        focus(cur - 1);
      else if (d.dir === 'right' || d.dir === 'down' || d.dir === 'next')
        focus(cur + 1);
      else if (d.dir === 'accept') done(buttons[cur].dataset.act);
      else if (d.dir === 'back') done('quit');
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) done(b.dataset.act);
    });
    el.addEventListener('mousemove', (e) => {
      const b = e.target.closest('button');
      if (b) focus(buttons.indexOf(b));
    });
  });
}

// ---------------------------------------------------------------- subtitles ("Speaker  line")
// Always one line (user, Nov 22: "never have it be 2 lines"): a line too wide for the box is first set a little
// smaller (down to SUB_MIN_PX), and if it still does not fit it is split at punctuation (or between words) into
// consecutive one-line subtitles, each up for its share of the clip by text length.
let subEl = null;
let subTimers = [];
const SUB_PX = 22;
const SUB_MIN_PX = 18;
export function subtitle(who, text, ms = 3200) {
  if (!subEl) subEl = makeEl('st-sub', '', true);
  for (const t of subTimers) clearTimeout(t);
  subTimers = [];
  if (!text) {
    subEl.classList.remove('on');
    return;
  }
  // a recorded line plays now and the subtitle stays up as long as the recording (src/audio/voice.v2.js)
  const voiced = globalThis.__southlineVoice?.story(who, text);
  if (voiced) ms = voiced.ms;
  // the voice lookup above uses the original line; the screen shows the player's chosen lead names
  const name = who ? nameText(who) : '';
  const parts = oneLineParts(name, nameText(text), subFamily(subEl));
  const total = parts.reduce((n, p) => n + p.text.length, 0) || 1;
  let at = 0;
  parts.forEach((p, i) => {
    const show = () => {
      subEl.style.fontSize = p.px + 'px';
      subEl.innerHTML = (name ? `<b>${esc(name)}</b>` : '') + esc(p.text);
      subEl.classList.add('on');
    };
    if (i === 0) show();
    else subTimers.push(setTimeout(show, at));
    at += (ms * p.text.length) / total;
  });
  subTimers.push(setTimeout(() => subEl.classList.remove('on'), ms));
}

function subFamily(el) {
  try {
    return getComputedStyle(el).fontFamily || 'Inter, sans-serif';
  } catch (e) {
    return 'Inter, sans-serif';
  }
}

let measureCtx = null;
function textWidth(text, px, family, weight = 600) {
  if (!measureCtx)
    measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = `${weight} ${px}px ${family}`;
  return measureCtx.measureText(text).width;
}

// Splits `text` into parts that each fit on one line of the subtitle box (92vw, less the speaker's name):
// [{ text, px }]. Shared with the side activities' subtitles (src/activities/common.js).
export function oneLineParts(name, text, family = 'Inter, sans-serif', o = {}) {
  const basePx = o.px ?? SUB_PX;
  const minPx = o.minPx ?? SUB_MIN_PX;
  const room = (px) => {
    const nameW = name ? textWidth(name, px, family, 700) + 8 : 0;
    // 92vw box, a little slack for the text shadow and font fallback
    return Math.max(160, innerWidth * 0.9 - nameW - 12);
  };
  const fit = (t) => {
    const w = textWidth(t, basePx, family);
    if (w <= room(basePx)) return basePx;
    const px = Math.floor((basePx * room(basePx)) / w);
    return px >= minPx ? px : 0;
  };
  const whole = fit(text);
  if (whole) return [{ text, px: whole }];
  // clauses ending in punctuation (the punctuation stays with its clause), then words for a clause still too long
  const pieces = [];
  const clauses = text.match(
    /[^.!?;:,\u2014\u2013]+[.!?;:,\u2014\u2013]*["\u201d')]*\s*|.+$/g,
  ) || [text];
  for (const c of clauses) {
    if (textWidth(c.trim(), basePx, family) <= room(basePx)) pieces.push(c);
    else pieces.push(...c.split(/(?<=\s)/));
  }
  // pack the pieces greedily toward an even share of the line (sentence ends close a part early once it is half full)
  const fullW = textWidth(text, basePx, family);
  const count = Math.ceil(fullW / room(basePx));
  const target = fullW / count;
  const out = [];
  let cur = '';
  for (const p of pieces) {
    const next = cur + p;
    if (cur && textWidth(next.trim(), basePx, family) > room(basePx)) {
      out.push(cur.trim());
      cur = p;
      continue;
    }
    cur = next;
    const w = textWidth(cur.trim(), basePx, family);
    if (/[.!?]["\u201d')]*\s*$/.test(cur) && w >= target * 0.5) {
      out.push(cur.trim());
      cur = '';
    } else if (/[,;:\u2014\u2013]\s*$/.test(cur) && w >= target * 0.85) {
      out.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  // a single word too long for the box still gets the smallest size rather than a second line
  return out.map((t) => ({ text: t, px: fit(t) || minPx }));
}

// ---------------------------------------------------------------- hold-to-skip prompt
let skipEl = null;
export function skipPrompt(on, progress = 0, glyph = 'Enter') {
  if (!skipEl) {
    skipEl = makeEl(
      'st-skip',
      `<svg viewBox="0 0 24 24"><circle class="bg" cx="12" cy="12" r="10"/><circle class="fg" cx="12" cy="12" r="10"/></svg>
       <span>Hold <kbd></kbd> to skip</span>`,
    );
  }
  skipEl.querySelector('kbd').innerHTML = glyph;
  skipEl.classList.toggle('on', !!on);
  skipEl.querySelector('.fg').style.strokeDashoffset = String(
    63 * (1 - progress),
  );
}

// ---------------------------------------------------------------- phone call card
let callEl = null;
let callTimer = 0;
export function phoneCall(who) {
  if (!callEl)
    callEl = makeEl(
      'st-call',
      '<div class="av"></div><div><b></b><small></small></div>',
      true,
    );
  clearInterval(callTimer);
  if (!who) {
    callEl.classList.remove('on');
    return;
  }
  const t0 = performance.now();
  const shown = nameText(String(who));
  callEl.querySelector('.av').textContent = shown
    .trim()
    .charAt(0)
    .toUpperCase();
  callEl.querySelector('b').textContent = shown;
  const small = callEl.querySelector('small');
  const tick = () => {
    const s = Math.floor((performance.now() - t0) / 1000);
    small.textContent = `on call · ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  tick();
  callTimer = setInterval(tick, 500);
  callEl.classList.add('on');
}

// A hint that stands next to a person or a thing in the world (projected every frame): "[E] untie Cisco" or a name
// tag ("Dolores") over someone the player should walk up to. hint.set(html, kind) / hint.update(game, worldPoint) /
// hint.remove(). kind 'key' (a key cap and an action) or 'name'.
let hintSeq = 0;
export function worldHint() {
  ensureStyle();
  const el = document.createElement('div');
  el.className = 'st-hint';
  document.body.appendChild(el);
  let html = '';
  // key hints ('<kbd>E</kbd>Grab cash') are drawn by the shared world-prompt layer (src/ui/worldPrompt.js, user Nov 21);
  // name tags ('Dolores') keep this element
  const owner = `storyHint${++hintSeq}`;
  let keyKind = false;
  let lastGame = null;
  const at = { x: 0, y: 0, z: 0 };
  const clearPrompt = () => lastGame?.prompts?.set(owner, null);
  return {
    set(next, kind = 'key') {
      if (next === html) return;
      html = next || '';
      keyKind = kind !== 'name';
      if (!html) clearPrompt();
      // a key hint waits for update() (world-prompt layer or this element)
      el.className =
        'st-hint' +
        (kind === 'name' ? ' name' : '') +
        (html && !keyKind ? ' on' : '');
      if (html) el.innerHTML = html;
    },
    // p: { x, y, z } world point (a head, a rope); hidden behind the camera or off screen
    update(game, p) {
      const cam = game.camera;
      lastGame = game;
      if (html && keyKind && p && game.prompts) {
        el.classList.remove('on');
        at.x = p.x;
        at.y = p.y;
        at.z = p.z;
        const rows = game.prompts.parse(html).rows;
        game.prompts.set(owner, rows.length ? { at, rows, priority: 1 } : null);
        return;
      }
      if (!html || !cam || !p) {
        el.classList.remove('on');
        return;
      }
      const P = cam.position.clone().set(p.x, p.y, p.z).project(cam);
      const on = P.z < 1 && Math.abs(P.x) < 1.05 && Math.abs(P.y) < 1.05;
      el.classList.toggle('on', on);
      if (!on) return;
      const x = ((P.x + 1) / 2) * innerWidth;
      const y = ((1 - P.y) / 2) * innerHeight;
      el.style.transform = `translate(${Math.round(x + 18)}px, ${Math.round(y - 14)}px)`;
    },
    remove() {
      clearPrompt();
      el.remove();
    },
  };
}

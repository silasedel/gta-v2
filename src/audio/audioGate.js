// Audio gate (Nov 20, user: "when the game freezes or the window is hidden, the sound must stop too").
//
// The main mixer (src/core/audio.js) already suspends its own AudioContext when the tab is hidden and fades itself out
// when frames stop. Several other systems make their own contexts (car engines, skids, sirens, the helicopter, the
// loading music) or play plain <audio> elements (cutscene lines, yacht party music), and those kept playing in the
// background and through hangs. This module is imported first by main.js and covers all of them in one place:
//   - every AudioContext made from now on is tracked (window.AudioContext is a thin subclass),
//   - hidden window (or unfocused, with "mute when the window is in the background" on): every running context is
//     suspended and every playing stand-alone <audio> / <video> element paused; both resume on return,
//   - freeze / hang: every tracked context gets a dead-man gain in front of its speakers. Each animation frame pushes
//     a fade-out a little further into the future; when frames stop (main-thread hang, long GC, stuck tab) nothing
//     pushes it and the audio thread fades out by itself, without any JavaScript running. Frames coming back fade it
//     in again.
// ?audiogate=0 turns it off (A/B). game.audioGate = { contexts, media, stalls, suspendedByGate }.

const ON = !(
  typeof location !== 'undefined' && /[?&]audiogate=0\b/.test(location.search)
);

// a frame gap longer than HOLD seconds starts the fade (the 10 fps unfocused throttle has 0.1 s gaps).
// user (Nov 22): "audio cutting in and out, making the cutscenes terrible". A 0.35 s hold muted every slow frame
// (shader compiles, model loads in a cutscene); only a real freeze should mute, so hold 1.5 s and fade softly.
// The main mixer (src/core/audio.js) imports these, so both watchdogs agree.
export const HOLD = 1.5;
export const FADE_OUT = 0.4;
export const FADE_IN = 0.3;
// under the loading hush (src/audio/loadingHush.js: the picture is black while a scene loads) a long frame is expected:
// hold longer and fade slowly instead of chopping the music in and out at every stall
export const HUSH_HOLD = 2.0;
export const HUSH_OUT = 0.35;
export const HUSH_IN = 0.5;
const HUSH_FLOOR = 0.03;

const gate = {
  on: ON,
  contexts: new Set(),
  media: new Set(),
  suspendedByGate: new Set(),
  pausedByGate: new Set(),
  stalls: 0,
  background: false,
  hushOn: false,
};

// the player's choice in the settings ("mute when the window is in the background", default on)
function muteInBackground() {
  const s = typeof window !== 'undefined' ? window.game?.settings : null;
  return !s || s.muteOnFocusLoss !== false;
}

function isBackground() {
  if (document.hidden) return true;
  return muteInBackground() && !document.hasFocus();
}

// ---- dead-man gain per context ----

function addDeadMan(ctx) {
  const realDest = ctx.destination;
  const node = ctx.createGain();
  node.gain.value = 1;
  node.connect(realDest);
  // the loading hush of this context (not used on the main mixer, which hushes its world buses itself)
  const hush = ctx.createGain();
  hush.gain.value = 1;
  hush.connect(node);
  // code that connects to ctx.destination now connects to the hush -> gate nodes
  Object.defineProperty(ctx, 'destination', {
    configurable: true,
    get() {
      return hush;
    },
  });
  ctx._psGate = { node, hush, realDest, last: 0, fadeInEnd: 0, soft: false };
}

// called every animation frame: keep each gain open for HOLD more seconds, then fade out. Not armed while the game
// loads (boot is one long run of big tasks; the loading music would stutter in and out).
function renewDeadMen() {
  if (window.game?.ready !== true) return;
  for (const ctx of gate.contexts) {
    const d = ctx._psGate;
    if (!d || ctx.state !== 'running') continue;
    const t = ctx.currentTime;
    const g = d.node.gain;
    try {
      let cur = 1;
      // a stall is measured against the constants the last renewal scheduled with
      const hold0 = d.soft ? HUSH_HOLD : HOLD;
      const out0 = d.soft ? HUSH_OUT : FADE_OUT;
      const in0 = d.soft ? HUSH_IN : FADE_IN;
      if (d.last > 0 && t - d.last > hold0) {
        // the fade-out has (at least partly) played: fade back in from where it is
        const into = Math.min(1, (t - d.last - hold0) / out0);
        cur = 1 - into;
        d.fadeInEnd = t + in0 * into;
        gate.stalls++;
      } else if (t < d.fadeInEnd) {
        cur = 1 - (d.fadeInEnd - t) / in0;
      }
      d.last = t;
      d.soft = gate.hushOn;
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(0, Math.min(1, cur)), t);
      if (t < d.fadeInEnd) g.linearRampToValueAtTime(1, d.fadeInEnd);
      const hold = Math.max(d.fadeInEnd, t + (d.soft ? HUSH_HOLD : HOLD));
      g.setValueAtTime(1, hold);
      g.linearRampToValueAtTime(0, hold + (d.soft ? HUSH_OUT : FADE_OUT));
    } catch (e) {
      // a closed context: forget it
      gate.contexts.delete(ctx);
    }
  }
}

// a context whose gain must stay open while no frames come (hidden window, player keeps sound in the background)
function holdOpen(ctx) {
  const d = ctx._psGate;
  if (!d) return;
  try {
    const t = ctx.currentTime;
    d.node.gain.cancelScheduledValues(t);
    d.node.gain.setValueAtTime(1, t);
    d.last = 0;
  } catch (e) {
    // closed
  }
}

// ---- loading hush (src/audio/loadingHush.js) ----

// ramp one context's hush gain from where it is now
function rampHush(ctx, target, dur) {
  const g = ctx._psGate?.hush?.gain;
  if (!g || ctx.state === 'closed') return;
  try {
    const t = ctx.currentTime;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
    else {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
    }
    g.linearRampToValueAtTime(target, t + Math.max(0.02, dur));
  } catch (e) {
    // closed
  }
}

// on: every context but the main mixer (`main`, hushed on its world buses) fades to the floor; both watchdogs go soft
function setHush(on, dur = 0.3, main = null) {
  gate.hushOn = !!on;
  for (const ctx of gate.contexts) {
    if (on && ctx === main) continue;
    rampHush(ctx, on ? HUSH_FLOOR : 1, dur);
  }
}

// ---- background: suspend contexts, pause stand-alone media ----

function enterBackground() {
  if (gate.background) return;
  gate.background = true;
  for (const ctx of gate.contexts) {
    if (ctx.state === 'running') {
      gate.suspendedByGate.add(ctx);
      ctx.suspend().catch(() => {});
    }
  }
  for (const el of gate.media) {
    if (!el.paused && !el.ended && !el._psRouted) {
      gate.pausedByGate.add(el);
      el.pause();
    }
  }
}

function leaveBackground() {
  if (!gate.background) return;
  gate.background = false;
  for (const ctx of gate.suspendedByGate) {
    if (ctx.state === 'suspended') {
      holdOpen(ctx);
      ctx.resume().catch(() => {});
    }
  }
  gate.suspendedByGate.clear();
  for (const el of gate.pausedByGate) {
    if (!el.ended) {
      el.play().catch(() => {});
    }
  }
  gate.pausedByGate.clear();
}

function syncBackground() {
  if (isBackground()) {
    enterBackground();
  } else {
    leaveBackground();
  }
  if (document.hidden && !muteInBackground()) {
    // the player keeps sound in the background: no frames come, so keep every gain open
    for (const ctx of gate.contexts) holdOpen(ctx);
  }
}

// ---- tracking ----

function track(ctx) {
  gate.contexts.add(ctx);
  try {
    addDeadMan(ctx);
  } catch (e) {
    // no gate for this one; it is still suspended in the background
  }
  if (gate.background && ctx.state === 'running') {
    gate.suspendedByGate.add(ctx);
    ctx.suspend().catch(() => {});
  }
  // a context made on the loading black (a siren, a horn) starts hushed
  if (gate.hushOn && ctx._psGate) ctx._psGate.hush.gain.value = HUSH_FLOOR;
}

function wrapContextClass(Native) {
  // a subclass, so `instanceof AudioContext` and every method keep working
  return class TrackedAudioContext extends Native {
    constructor(...args) {
      // user (Nov 22): audio cut out when frames were slow. The default 'interactive' hint gives a ~5 ms render
      // buffer, which underruns when the renderer is busy; 'playback' gives the audio thread more headroom.
      // A caller that passes its own options keeps them.
      const opts = args[0] && typeof args[0] === 'object' ? args[0] : {};
      const hint = opts.latencyHint ?? 'playback';
      super({ ...opts, latencyHint: hint }, ...args.slice(1));
      this._psLatencyHint = hint;
      track(this);
    }
  };
}

function patchMedia() {
  const proto = HTMLMediaElement.prototype;
  const nativePlay = proto.play;
  proto.play = function play(...args) {
    gate.media.add(this);
    if (gate.background && !this._psRouted) {
      // started while in the background (a cutscene line on a timer): wait for the window to come back
      gate.pausedByGate.add(this);
      return Promise.resolve();
    }
    return nativePlay.apply(this, args);
  };
  // elements routed into Web Audio follow their context (suspended with it); never pause them separately
  const B = window.BaseAudioContext || window.AudioContext;
  const nativeSrc = B && B.prototype.createMediaElementSource;
  if (nativeSrc) {
    B.prototype.createMediaElementSource = function createMediaElementSource(
      el,
    ) {
      el._psRouted = true;
      return nativeSrc.call(this, el);
    };
  }
  // ended / removed elements are dropped from the set now and then (no unbounded growth)
  setInterval(() => {
    for (const el of gate.media) {
      if (el.ended || (el.paused && !gate.pausedByGate.has(el)))
        gate.media.delete(el);
    }
  }, 10000);
}

function install() {
  if (!ON || typeof window === 'undefined' || window.__psAudioGate) return;
  window.__psAudioGate = gate;
  gate.hush = setHush;
  if (window.AudioContext) {
    window.AudioContext = wrapContextClass(window.AudioContext);
  }
  if (window.webkitAudioContext) {
    window.webkitAudioContext =
      window.AudioContext || wrapContextClass(window.webkitAudioContext);
  }
  if (typeof HTMLMediaElement !== 'undefined') patchMedia();
  // the browser's own rAF (captured before the frame pacer wraps it): a hang stops it, the throttled game loop does not
  const nativeRAF = window.requestAnimationFrame.bind(window);
  const tick = () => {
    nativeRAF(tick);
    if (!gate.background) renewDeadMen();
  };
  nativeRAF(tick);
  document.addEventListener('visibilitychange', syncBackground);
  window.addEventListener('blur', syncBackground);
  window.addEventListener('focus', syncBackground);
  // a game that installs later picks the gate up from here
  Object.defineProperty(window, '__psAudioGateStats', {
    configurable: true,
    get: () => ({
      contexts: gate.contexts.size,
      media: gate.media.size,
      stalls: gate.stalls,
      background: gate.background,
    }),
  });
}

install();

export { gate as audioGate };

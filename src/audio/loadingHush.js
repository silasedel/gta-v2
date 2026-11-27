// Loading hush (Nov 21, user: "when things are loading for the cutscenes, there's weird sounds").
//
// While the picture is held on black for loading (a cutscene staging its cast and set, a mission start, the ready
// gate), the game world keeps running underneath: the street's ambience and traffic engines follow the camera as it
// teleports to the scene, footsteps and ambient one-shots fire, and the main thread stalls for hundreds of
// milliseconds at a time while models parse and shaders compile. The two freeze watchdogs (core/audio.js and
// audioGate.js) read every such stall as a hang and chop all sound out in 30-50 ms and back in, over and over: the
// "weird sounds" were that pumping, plus the ambience of the new place starting mid-black.
//
// The hush:
//   - one gain on the world path of the main mixer (everything but the score / menu-music and UI buses) ramps to
//     FLOOR (-30 dB) over FADE_DOWN s; the other AudioContexts (horn, sirens, skids, helicopter, metro) are hushed
//     the same way through the audio gate;
//   - while it is on, core/audio.js treats the world as paused: engine voices, ambience beds, ambient one-shots,
//     the radio and footsteps are suspended (so nothing new starts on the black);
//   - both watchdogs use a long hold and slow fades (a stall under black is expected, nothing is on screen);
//   - the score defers any cue asked for while it is on until it lifts (a scene's own cues are on its timeline,
//     which starts after the gate anyway); music carried over from the previous scene ('keep') plays on;
//   - release() fades the world back in with the picture.
// Holds are tagged and nest (a mission start holds, its opening cutscene holds, the ready gate inside it holds);
// the hush lifts when the last one is released, after a short grace so back-to-back holds never un-duck in between.
// A safety timeout lifts a forgotten hold. ?loadhush=0 (or game.audio.loadingHush.enabled = false) = off (A/B).
//   hold(tag)  release(tag, { fadeIn, grace })  on  state()

export const FLOOR = 0.03;
export const FADE_DOWN = 0.3;
const FADE_UP = 0.6;
const GRACE_MS = 350;
const MAX_HOLD_MS = 45000;

const OFF =
  typeof location !== 'undefined' && /[?&]loadhush=0\b/.test(location.search);

export function createLoadingHush({ getCtx, getNode }) {
  const tags = new Map(); // tag -> performance.now() it was taken
  let on = false;
  let liftTimer = 0;
  let since = 0;
  const log = [];

  function note(s) {
    log.push(Math.round(performance.now()) + ' ' + s);
    if (log.length > 30) log.shift();
  }

  // ramp the world gain from where it is now (never from a time in the past)
  function ramp(target, dur) {
    const ctx = getCtx();
    const g = getNode()?.gain;
    if (!ctx || !g) return;
    const t = ctx.currentTime;
    try {
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
      else {
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
      }
      g.linearRampToValueAtTime(target, t + Math.max(0.02, dur));
    } catch (e) {
      // a closed context
    }
  }

  function gate(state, dur) {
    try {
      window.__psAudioGate?.hush?.(state, dur, getCtx());
    } catch (e) {
      /* no audio gate */
    }
  }

  function engage() {
    if (on) return;
    on = true;
    since = performance.now();
    ramp(FLOOR, FADE_DOWN);
    gate(true, FADE_DOWN);
    note('down');
  }

  function lift(fadeIn) {
    if (!on) return;
    on = false;
    ramp(1, fadeIn);
    gate(false, fadeIn);
    note('up ' + fadeIn);
    for (const fn of api.onLift.splice(0)) {
      try {
        fn();
      } catch (e) {
        console.warn('[loadingHush] onLift', e);
      }
    }
  }

  function hold(tag = 'load') {
    if (!api.enabled) return;
    clearTimeout(liftTimer);
    liftTimer = 0;
    tags.set(tag, performance.now());
    note('hold ' + tag);
    engage();
  }

  function release(tag = 'load', { fadeIn = FADE_UP, grace = GRACE_MS } = {}) {
    if (!tags.delete(tag)) return;
    note('release ' + tag);
    if (tags.size) return;
    clearTimeout(liftTimer);
    liftTimer = setTimeout(() => {
      liftTimer = 0;
      if (!tags.size) lift(fadeIn);
    }, grace);
  }

  // a hold nobody released (an aborted scene): lift it
  setInterval(() => {
    if (!on) return;
    const now = performance.now();
    for (const [tag, t] of tags) {
      if (now - t > MAX_HOLD_MS) {
        tags.delete(tag);
        note('timeout ' + tag);
      }
    }
    if (!tags.size && !liftTimer) lift(FADE_UP);
  }, 1000);

  const api = {
    // ?loadhush=0 = off; tests flip it at run time for an A/B in one session
    enabled: !OFF,
    hold,
    release,
    // callbacks run once when the hush lifts (the score's deferred cue)
    onLift: [],
    get on() {
      return on;
    },
    state() {
      const g = getNode()?.gain;
      return {
        on,
        enabled: api.enabled,
        tags: [...tags.keys()],
        ms: on ? Math.round(performance.now() - since) : 0,
        k: g ? +g.value.toFixed(3) : 1,
        log: log.slice(-12),
      };
    },
  };
  return api;
}

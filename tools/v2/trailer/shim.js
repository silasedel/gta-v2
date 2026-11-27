// Trailer capture clock (injected before the page loads, see capture.mjs).
//
// With window.__cap.on = false the page runs on the real clock, exactly as in play.
// With it on, the page only advances when the capture script calls __cap.step(): every step is one video frame of
// exactly 1 / fps seconds, whatever the machine needs to render it. That makes shots stutter-free and repeatable on a
// slow machine. What is virtualized while on:
// - requestAnimationFrame: callbacks are queued and run by step() with the virtual timestamp (the game's dt comes from it).
// - performance.now(): the virtual frame time plus a tiny share of the real time spent since the step began, so the
//   cutscene timeline, water, signals and crowd clocks advance by one frame per step, and per-frame budget loops
//   (`while (now() - t0 < 4)`) still finish. It never runs backward.
// - setTimeout with a delay of 16 ms or more (mission sleeps, cutscene polls) fires on virtual time. Shorter delays are
//   yields and loading slices: they stay real, so streaming keeps working between frames.
(() => {
  if (window.__cap) return;
  const realRAF = window.requestAnimationFrame.bind(window);
  const realCAF = window.cancelAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  const realSetTimeout = window.setTimeout.bind(window);
  const realClearTimeout = window.clearTimeout.bind(window);

  const C = {
    on: false,
    fps: 30,
    vt: 0, // virtual time of the current frame (ms)
    last: 0, // last value performance.now() returned
    stepReal: 0, // real time when the current step began
    rate: 0.02, // share of real time that leaks into virtual time inside a step
    queue: [], // rAF callbacks waiting for the next step
    ids: new Map(), // our rAF id -> { cb, cancelled }
    nextId: 1,
    timers: [], // virtual timeouts { due, fn, args, id, dead }
    frames: 0,
  };
  window.__cap = C;

  performance.now = function now() {
    if (!C.on) {
      const t = realNow();
      if (t > C.last) C.last = t;
      return Math.max(t, C.last);
    }
    const dtMs = 1000 / C.fps;
    let t = C.vt + Math.min((realNow() - C.stepReal) * C.rate, dtMs * 0.5);
    if (t <= C.last) t = C.last + 0.0001;
    C.last = t;
    return t;
  };

  // every callback goes through the real rAF wrapped, so a frame Chrome schedules while capture is on is diverted to
  // our queue instead of running on the real clock
  function wrap(rec) {
    return (ts) => {
      if (rec.cancelled) return;
      if (C.on) {
        C.queue.push(rec);
        return;
      }
      C.ids.delete(rec.id);
      rec.cb(Math.max(ts, C.last));
    };
  }
  window.requestAnimationFrame = function requestAnimationFrame(cb) {
    const rec = { id: C.nextId++, cb, cancelled: false };
    C.ids.set(rec.id, rec);
    if (C.on) C.queue.push(rec);
    else rec.realId = realRAF(wrap(rec));
    return rec.id;
  };
  window.cancelAnimationFrame = function cancelAnimationFrame(id) {
    const rec = C.ids.get(id);
    if (!rec) return;
    rec.cancelled = true;
    C.ids.delete(id);
    if (rec.realId) realCAF(rec.realId);
  };

  window.setTimeout = function setTimeout(fn, ms, ...args) {
    const d = Number(ms) || 0;
    if (!C.on || d < 16 || typeof fn !== 'function') return realSetTimeout(fn, ms, ...args);
    const id = realSetTimeout(() => {}, 0) + 1e7; // unique, never collides with real ids
    C.timers.push({ due: C.vt + d, fn, args, id, dead: false });
    return id;
  };
  window.clearTimeout = function clearTimeout(id) {
    if (id > 1e7) {
      for (const t of C.timers) if (t.id === id) t.dead = true;
      return;
    }
    realClearTimeout(id);
  };

  function fireTimers() {
    if (!C.timers.length) return;
    const due = [];
    const keep = [];
    for (const t of C.timers) {
      if (t.dead) continue;
      if (t.due <= C.vt) due.push(t);
      else keep.push(t);
    }
    C.timers = keep;
    due.sort((a, b) => a.due - b.due);
    for (const t of due) {
      try {
        t.fn(...t.args);
      } catch (e) {
        console.warn('[cap] timer', e);
      }
    }
  }

  C.enable = (fps = 30) => {
    if (C.on) return;
    C.fps = fps;
    C.vt = Math.max(realNow(), C.last);
    C.stepReal = realNow();
    C.on = true;
  };
  C.disable = () => {
    if (!C.on) return;
    C.on = false;
    // pending virtual timers fire now; queued frames go back to the real clock
    for (const t of C.timers) if (!t.dead) realSetTimeout(t.fn, 0, ...t.args);
    C.timers = [];
    const q = C.queue;
    C.queue = [];
    for (const rec of q) if (!rec.cancelled) rec.realId = realRAF(wrap(rec));
  };
  // advance n frames; each runs every queued rAF callback once with the frame's timestamp
  C.step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      // the frame timestamp stays exact (the game's dt = 1 / fps); performance.now() may run a little ahead of it
      C.vt += 1000 / C.fps;
      C.stepReal = realNow();
      fireTimers();
      const q = C.queue;
      C.queue = [];
      for (const rec of q) {
        if (rec.cancelled) continue;
        C.ids.delete(rec.id);
        try {
          rec.cb(C.vt);
        } catch (e) {
          console.error('[cap] frame', e);
        }
      }
      C.frames++;
    }
    return C.frames;
  };
})();

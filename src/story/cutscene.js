// Cutscenes as data, filmed on the cinematic director (src/ui/menu/cinema.js: lens, moves, depth of field, letterbox,
// fades). A cutscene places actors (the user's people through game.npc.spawnPosed), vehicles and props, plays its shots
// back to back, shows subtitles and a phone-call card on a timeline, and can be skipped by holding Enter / Esc / pad B
// for one second. Skipping jumps straight to the end state (end.player, end.vehicle, onEnd), so a skipped scene leaves
// the world exactly as a watched one. See README.md for the full format; the short version:
//
//   await game.story.playCutscene({
//     id: 'demo', skippable: true,
//     frame: { x, z, heading },                       // optional: shot / actor arrays are local to this frame
//     actors:   { boss: { person: 'p12', at: [0, 0, 6, Math.PI], pose: 'talk_g' } },
//     vehicles: { car:  { key: 'pickup', at: { x, z, heading } } },
//     shots: [{ dur: 4, mm: 35, from: { pos: [2, 1.7, -3], look: 'actor:boss' }, to: { ... } }],
//     lines: [{ at: 0.5, who: 'Marcus', text: 'You up?', ms: 2500, audio: 'vo/marcus_01.ogg' }],
//     phone: { who: 'Marcus', from: 0, to: 4 },
//     events: [{ at: 2, run: (cs) => cs.actors.boss.setPose('cross_arms') }],
//     end: { player: { at: { x, z, heading } }, vehicle: 'car' },
//     onEnd(cs, { skipped }) {},
//   });
//
// Positions: { x, y?, z, heading? } is world space. With a frame, [right, up, forward, heading?] is local to it (right =
// screen right when you stand on the frame facing its heading; up is above the ground at the frame origin). Look targets
// may also be 'actor:<name>', 'vehicle:<name>' or 'player' (that object's head / roof height).
import { getCinema, EASE, mmToFov } from '../ui/menu/cinema.js';
import { subtitle, skipPrompt, phoneCall } from './ui.js';
import { loadMissionProp } from './props.js';
import { readyGate, releasePins, watchFirstSeconds } from './ready.js';
import { loadPerson } from '../npc/people/lib.js';

const SKIP_HOLD_S = 1;
const FAR_CUT_M = 300; // a camera this far from the last one is a cut to another place
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

export function createCutscenes(game) {
  const P = game.player;
  const C = {
    active: null,
    // Animation hook: return true when you played `name` on the actor yourself (Mixamo clips, later). Otherwise the
    // actor's built-in pose library is used (game.npc.poses()).
    animHook: null,
    // Voice hook: called for every subtitle line that names an `audio` file; the default plays it from /assets/audio/.
    voice: defaultVoice,
    play,
  };

  function defaultVoice(line) {
    if (!line.audio) return null;
    try {
      const a = new Audio(BASE + 'assets/audio/' + line.audio);
      const vols = game.audio?.busVolumes || {};
      a.volume = Math.min(
        1,
        (vols.master ?? 1) * (vols.voice ?? vols.sfx ?? 1),
      );
      a.play().catch(() => {});
      return a;
    } catch (e) {
      return null;
    }
  }

  // ---------------------------------------------------------------- coordinates
  function groundY(x, z) {
    try {
      const y = game.city?.groundHeightAt?.(x, z, 40);
      return Number.isFinite(y) ? y : 0;
    } catch (e) {
      return 0;
    }
  }

  function makeFrame(def) {
    const f = typeof def.frame === 'function' ? def.frame(game) : def.frame;
    if (!f) return null;
    const heading = f.heading || 0;
    return { x: f.x, z: f.z, y: f.y ?? groundY(f.x, f.z), heading };
  }

  // local [right, up, forward] -> world [x, y, z]
  function toWorld(frame, v) {
    if (!frame) return [v[0], v[1], v[2]];
    const fx = Math.sin(frame.heading);
    const fz = Math.cos(frame.heading);
    const x = frame.x - v[0] * fz + v[2] * fx;
    const z = frame.z + v[0] * fx + v[2] * fz;
    return [x, frame.y + v[1], z];
  }

  // any position spec -> { x, y, z, heading }
  function resolveAt(cs, at) {
    if (!at) return null;
    if (typeof at === 'function') return resolveAt(cs, at(game, cs));
    if (Array.isArray(at)) {
      const w = toWorld(cs.frame, at);
      const heading = (cs.frame?.heading || 0) + (at[3] || 0);
      return {
        x: w[0],
        y: cs.frame ? w[1] : (at[1] ?? groundY(w[0], w[2])),
        z: w[2],
        heading,
      };
    }
    if (at.isVector3) return { x: at.x, y: at.y, z: at.z, heading: 0 };
    // fixedY: the spot gave its own height (a floor above the terrain: an interior set, a deck), keep it when teleporting
    const fixedY = Number.isFinite(at.y);
    return {
      x: at.x,
      y: fixedY ? at.y : groundY(at.x, at.z),
      z: at.z,
      heading: at.heading || 0,
      fixedY,
    };
  }

  // a look / camera point: array, {x,y,z}, or 'actor:name' / 'vehicle:name' / 'player'
  function resolvePoint(cs, p) {
    if (typeof p === 'string') return () => namedPoint(cs, p);
    if (typeof p === 'function') return () => p(game, cs);
    if (Array.isArray(p)) return toWorld(cs.frame, p);
    return [p.x, p.y ?? groundY(p.x, p.z) + 1.6, p.z];
  }

  function namedPoint(cs, name) {
    if (name === 'player') {
      const pp = P.position;
      return [pp.x, pp.y + 1.6, pp.z];
    }
    const [kind, id] = name.split(':');
    // the scene's own actors first, then the running mission's handles (opts.handles)
    const actor = kind === 'actor' && (cs.actors[id] || cs.handles[id]);
    if (actor?.root) {
      const r = actor.root.position;
      return [r.x, r.y + 1.62, r.z];
    }
    const v = kind === 'vehicle' && (cs.vehicles[id] || cs.handles[id]);
    if (v) {
      const t = v.body?.translation?.() ||
        v.mesh?.position || { x: 0, y: 0, z: 0 };
      return [t.x, t.y + 1.2, t.z];
    }
    return [0, 0, 0];
  }

  // ---------------------------------------------------------------- cast and set
  function spawnActor(cs, name, a) {
    const at = resolveAt(cs, a.at);
    if (!at || !game.npc?.spawnPosed) return null;
    let h = null;
    try {
      h = game.npc.spawnPosed({
        person: a.person,
        place: a.place,
        pos: { x: at.x, y: at.y, z: at.z },
        rot: at.heading,
        pose: a.pose || 'idle',
        seed: a.seed,
        gender: a.gender,
      });
    } catch (e) {
      console.warn('[story] actor', name, e);
    }
    if (!h) return null;
    h.wantPerson = a.person || null;
    if (a.anim) animate(h, a.anim);
    cs.actors[name] = h;
    return h;
  }

  function animate(handle, name) {
    if (!handle || !name) return;
    try {
      if (C.animHook && C.animHook(handle, name) === true) return;
    } catch (e) {
      console.warn('[story] animHook', e);
    }
    const known = game.npc?.poses?.() || [];
    const pose = !known.length || known.includes(name) ? name : 'idle';
    try {
      handle.setPose(pose);
    } catch (e) {
      /* pose missing on this rig */
    }
  }

  async function spawnVehicle(cs, name, v) {
    const at = resolveAt(cs, v.at);
    if (!at || !game.vehicles?.spawnParked) return null;
    try {
      const car = await game.vehicles.spawnParked(v.key || 'sedan', {
        x: at.x,
        z: at.z,
        heading: at.heading,
        color: v.color,
        wear: v.wear,
        keepSpot: true,
        locked: false,
      });
      if (car) cs.vehicles[name] = car;
      return car;
    } catch (e) {
      console.warn('[story] vehicle', name, e);
      return null;
    }
  }

  async function spawnProp(cs, name, p) {
    const at = resolveAt(cs, p.at);
    let obj = null;
    try {
      if (p.prop) obj = await loadMissionProp(p.prop);
      else if (typeof p.object === 'function') obj = await p.object(game, cs);
      else if (p.url) obj = await loadGLB(p.url);
    } catch (e) {
      console.warn('[story] prop', name, e);
    }
    if (!obj) return null;
    if (at) {
      obj.position.set(at.x, at.y, at.z);
      obj.rotation.y = at.heading;
    }
    if (p.scale) obj.scale.setScalar(p.scale);
    game.scene.add(obj);
    cs.props[name] = obj;
    return obj;
  }

  async function loadGLB(url) {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(
      url.startsWith('/') ? url : BASE + url,
    );
    return gltf.scene;
  }

  // ---------------------------------------------------------------- shots
  function shotSpec(cs, s) {
    const from = {
      pos: resolvePoint(cs, s.from.pos),
      look: resolvePoint(cs, s.from.look),
    };
    const to = s.to
      ? {
          pos: resolvePoint(cs, s.to.pos ?? s.from.pos),
          look: resolvePoint(cs, s.to.look ?? s.from.look),
        }
      : null;
    return {
      dur: s.dur || 4,
      fov: s.mm ? mmToFov(s.mm) : (s.fov ?? 40),
      fov1: s.mm1 ? mmToFov(s.mm1) : s.fov1,
      aperture: s.aperture ?? 0.8,
      handheld: s.handheld ?? 0.5,
      focus: s.focus ? resolvePoint(cs, s.focus) : undefined,
      // rack focus: the focus pulls from `focus` to `focus1` through the middle of the shot
      focus1: s.focus1 ? resolvePoint(cs, s.focus1) : undefined,
      roll: s.roll,
      ease: typeof s.ease === 'function' ? s.ease : EASE[s.ease || 'slider'],
      from,
      to,
    };
  }

  // ---------------------------------------------------------------- play
  async function play(def, opts = {}) {
    if (C.active) {
      console.warn('[story] a cutscene is already playing:', C.active.id);
      return { skipped: false, busy: true };
    }
    const cin = getCinema(game);
    const skippable = opts.skippable ?? def.skippable ?? true;
    const cs = {
      id: def.id || 'cutscene',
      def,
      game,
      frame: makeFrame(def),
      actors: {},
      handles: opts.handles || {},
      vehicles: {},
      props: {},
      t: 0,
      skipped: false,
      at: (a) => resolveAt(cs, a),
      animate,
    };
    C.active = cs;
    const wasScript = P.script;
    P.script = {
      lock: true,
      fixed() {},
      anim: { speed: 0, grounded: true },
      cutscene: cs.id,
    };
    const leaveUI = game.bindings?.pushMode?.('ui');
    document.body.classList.add('pm-intro', 'st-cutscene');
    game.emit?.('cutscene:start', { id: cs.id });
    // [loading-hush hook] the world sound fades down with the picture while the scene loads under black, and comes
    // back with the fade-in (src/audio/loadingHush.js); a scene that cuts in from play without a black keeps it
    const hushTag = 'cutscene:' + cs.id;
    const hush =
      def.fadeIn !== false || underBlack() ? game.audio?.loadingHush : null;
    hush?.hold(hushTag);

    // ---- set the stage under black
    cin.begin({
      letterbox: def.letterbox !== false,
      dof: true,
      flare: true,
      grain: 1.4,
      vignette: 0.14,
      owner: 'story',
    });
    if (def.fadeIn !== false) await cin.black(true, opts.fastIn ? 1 : 450);
    if (def.player?.at) {
      const p = resolveAt(cs, def.player.at);
      try {
        game.teleport(p.x, p.fixedY ? p.y : null, p.z, p.heading);
      } catch (e) {
        /* */
      }
    }
    try {
      game.playerCharacter?.setVisible?.(def.player?.visible !== false);
    } catch (e) {
      /* */
    }
    // the cast's models before anyone is staged (an actor staged before its model is in is a crowd stand-in)
    const persons = Object.values(def.actors || {})
      .map((a) => a.person)
      .filter(Boolean);
    if (persons.length) {
      const all = Promise.all(
        persons.map((id) => loadPerson(id).catch(() => null)),
      );
      await Promise.race([all, sleepMs(15000)]);
    }
    for (const [name, a] of Object.entries(def.actors || {}))
      spawnActor(cs, name, a);
    const loads = [];
    for (const [name, v] of Object.entries(def.vehicles || {}))
      loads.push(spawnVehicle(cs, name, v));
    for (const [name, p] of Object.entries(def.props || {}))
      loads.push(spawnProp(cs, name, p));
    await Promise.race([Promise.all(loads), sleepMs(9000)]);
    try {
      def.setup?.(cs);
    } catch (e) {
      console.error('[story] cutscene setup', e);
    }
    // Recorded lines never cut each other (Nov 25, user: "all their lines keep cutting off each other"): a line whose
    // recording would start before the one before it has finished is pushed back, and everything after it (lines,
    // events, cuts) moves with it, the shot it falls in held longer. ?linegap=0 = the scene's own times.
    const retime = spaceVoicedLines(def);
    const shots = retime.shots;
    let gate = null;
    if (shots.length) {
      const first = shotSpec(cs, shots[0]);
      cin.shot({ ...first, dur: 1e6 });
      // the ready gate: hold the black until the first shot's world, set, cast and shaders are all in
      gate = await readyGate(game, {
        label: 'cutscene:' + cs.id,
        points: cameraPoints(cs, shots),
        roots: () => sceneRoots(cs),
        actors: () => sceneActors(cs),
        persons: [],
        // a scene that cuts in without the black (the camera picks up from play) waits only briefly: what it shows
        // is where the player already is
        maxMs:
          def.readyMaxMs ??
          (def.fadeIn === false && !underBlack() ? 1500 : 14000),
      });
    }

    // ---- timeline: lines, phone card, events and the hold-to-skip input, driven by one updater
    const lines = retime.lines.map((l) => ({ ...l, fired: false }));
    const events = retime.events.map((e) => ({ ...e, fired: false }));
    let hold = 0;
    let phoneOn = false;
    const glyph = game.bindings?.codeGlyph?.('Enter') || 'Enter';
    function tick(dt) {
      // the timeline runs on the same real-time clock as the shots (they sleep in real time), so lines and events stay
      // on their shots even when frames are slow and the game's dt is clamped
      // (held while a far cut waits for the city under the black: QA Nov 22, the opening's lines and events ran on
      // during that wait, so the black lifted on the old street shot with the "Two years later" card over it)
      cs.t = ((cs.holdAt || performance.now()) - cs.t0) / 1000 / slow;
      for (const l of lines) {
        if (l.fired || cs.t < (l.at || 0)) continue;
        l.fired = true;
        // (a slowed test scene keeps each line up for its slowed share of the timeline)
        subtitle(l.who, l.text, readableMs(l) * slow);
        if (l.audio) {
          try {
            l.sound = C.voice?.(l);
          } catch (e) {
            /* */
          }
        }
      }
      for (const e of events) {
        if (e.fired || cs.t < (e.at || 0)) continue;
        e.fired = true;
        try {
          e.run?.(cs);
        } catch (err) {
          console.error('[story] cutscene event', err);
        }
      }
      if (def.phone) {
        const want =
          cs.t >= (def.phone.from || 0) && cs.t < (def.phone.to ?? 1e9);
        if (want !== phoneOn) {
          phoneOn = want;
          phoneCall(want ? def.phone.who : null);
        }
      }
      if (skippable) {
        const B = game.bindings;
        const held =
          B?.held?.('Enter') ||
          B?.held?.('Escape') ||
          B?.held?.('NumpadEnter') ||
          B?.padHeld?.('B');
        hold = held ? hold + dt : Math.max(0, hold - dt * 2);
        // the prompt shows for the first seconds and while the button is held, not over the whole film
        skipPrompt(
          cs.t < 4 || hold > 0,
          Math.min(1, hold / SKIP_HOLD_S),
          glyph,
        );
        if (hold >= SKIP_HOLD_S) cs.skipped = true;
      }
    }
    // game.cutsceneSlow = k (tests): every shot and the whole timeline run k times slower, so a slow machine still films
    // each shot while it is on screen
    const slow = Math.max(1, game.cutsceneSlow || 1);
    cs.t0 = performance.now();
    game.updaters.push(tick);
    const sleep = (sec) =>
      new Promise((r) => {
        const t0 = performance.now();
        const step = () => {
          if (cs.skipped || (performance.now() - t0) / 1000 >= sec) r();
          else setTimeout(step, 30);
        };
        step();
      });
    // the shots end on the timeline's own clock (cs.t0, held by a far-cut wait), not on a sleep per shot: per-shot
    // sleeps drifted ~3 s behind the lines and events over the opening on slow frames (QA Nov 22: the black after the
    // street lifted on the old shot and the cut to the prison came 3 s late)
    const sleepUntil = (end) =>
      new Promise((r) => {
        const step = () => {
          const t = ((cs.holdAt || performance.now()) - cs.t0) / 1000 / slow;
          if (cs.skipped || t >= end) r();
          else setTimeout(step, 15);
        };
        step();
      });

    try {
      // a scene that cuts in without its own black (fadeIn: false) still has to lift one it inherits: a mission that
      // opens on it starts under the runner's black (intro2.smuggling's chase played entirely black, Nov 21)
      if (def.fadeIn !== false || underBlack()) cin.black(false, 700);
      hush?.release(hushTag, { fadeIn: 0.7, grace: 0 }); // [loading-hush hook]
      if (gate) watchFirstSeconds(game, gate, 2000);
      let shotEnd = 0;
      for (let i = 0; i < shots.length && !cs.skipped; i++) {
        cs.shot = i; // which shot is on screen (tests film by shot, not by the game-time clock)
        const s = shots[i];
        if (i > 0) await farCutWait(cs, shots[i - 1], s);
        if (i > 0 && s.cut === 'dissolve') cin.crossfade(900);
        const spec = shotSpec(cs, s);
        // the move runs a little past the cut so the camera still travels when the next shot lands
        cin.shot({ ...spec, dur: (spec.dur + 0.4) * slow });
        shotEnd += spec.dur;
        await sleepUntil(shotEnd);
      }
      if (!shots.length && def.duration) await sleep(def.duration);
    } catch (e) {
      console.error('[story] cutscene', e);
    }

    // ---- end state (the same whether watched or skipped)
    hush?.release(hushTag, { fadeIn: 0.7, grace: 0 }); // [loading-hush hook] (a scene that threw before its fade-in)
    const ti = game.updaters.indexOf(tick);
    if (ti >= 0) game.updaters.splice(ti, 1);
    skipPrompt(false);
    subtitle(null);
    phoneCall(null);
    for (const l of lines) l.sound?.pause?.();
    if (cs.skipped || def.fadeOut !== false) {
      cin.cancelFade();
      await cin.black(true, cs.skipped ? 200 : 450);
    }
    for (const e of events) {
      // events marked `always` change the world (not just the picture): they run on a skip too
      if (!e.fired && e.always) {
        try {
          e.run?.(cs);
        } catch (err) {
          console.error('[story] cutscene event', err);
        }
      }
    }
    releasePins(game, gate?.pinned);
    applyEnd(cs, def);
    try {
      def.onEnd?.(cs, { skipped: cs.skipped });
    } catch (e) {
      console.error('[story] cutscene onEnd', e);
    }
    game.cameraYaw = P.heading + Math.PI;
    game.cameraPitch = 0.2;
    cin.handoff(cs.skipped || def.fadeOut !== false ? 10 : 900);
    cin.end();
    P.script =
      wasScript?.cutscene || wasScript?.title ? null : wasScript || null;
    leaveUI?.();
    document.body.classList.remove('pm-intro', 'st-cutscene');
    C.active = null;
    if (def.fadeOut !== false || cs.skipped) cin.black(false, 500);
    game.emit?.('cutscene:end', { id: cs.id, skipped: cs.skipped });
    return {
      skipped: cs.skipped,
      actors: cs.actors,
      vehicles: cs.vehicles,
      props: cs.props,
    };
  }

  // ---------------------------------------------------------------- what the ready gate waits for
  // the cameras of the shots near the first one (the place the scene opens on); a shot somewhere else in the world
  // waits at its own cut (farCutWait)
  function cameraPoints(cs, shots) {
    const pts = [];
    for (const s of shots) {
      const pos = shotSpec(cs, s).from.pos;
      const p = typeof pos === 'function' ? pos() : pos;
      if (p && Number.isFinite(p[0])) pts.push(p);
    }
    const p0 = pts[0];
    return p0
      ? pts.filter((p) => Math.hypot(p[0] - p0[0], p[2] - p0[2]) < FAR_CUT_M)
      : [];
  }

  // everything staged for the scene: its props and vehicles, the mission's handles, interior sets
  function sceneRoots(cs) {
    const out = [];
    for (const o of Object.values(cs.props)) out.push(o);
    for (const v of Object.values(cs.vehicles))
      out.push(v.mesh || v.root || v.group);
    for (const h of Object.values(cs.handles || {})) {
      if (h?.isObject3D) out.push(h);
      else if (h?.mesh?.isObject3D) out.push(h.mesh);
    }
    for (const o of game.scene.children) if (/^set:/.test(o.name)) out.push(o);
    return out;
  }

  function sceneActors(cs) {
    const out = [...Object.values(cs.actors)];
    for (const h of Object.values(cs.handles || {})) {
      if (h?.root && h.character && !out.includes(h)) out.push(h);
    }
    return out;
  }

  // a cut to another place (a camera more than FAR_CUT_M from the last one) under the black: wait there for the
  // city to stream in (at most 5 s); behind a visible picture the cut goes on time
  async function farCutWait(cs, prev, next) {
    const a = shotSpec(cs, prev).from.pos;
    const b = shotSpec(cs, next).from.pos;
    const pa = typeof a === 'function' ? a() : a;
    const pb = typeof b === 'function' ? b() : b;
    if (!pa || !pb || Math.hypot(pa[0] - pb[0], pa[2] - pb[2]) < FAR_CUT_M)
      return;
    if (!underBlack()) return;
    const st = game.city?.streamer;
    const t0 = performance.now();
    cs.holdAt = t0;
    while (st?.readyAround && performance.now() - t0 < 5000 && !cs.skipped) {
      const anyTile = [...st.tiles.values()].some(
        (t) => Math.hypot(t.cx - pb[0], t.cz - pb[2]) < 420,
      );
      if (!anyTile || st.readyAround(pb[0], pb[2], 200)) break;
      await sleepMs(100);
    }
    // the lines and events keep their places on the shots
    cs.t0 += performance.now() - t0;
    cs.holdAt = 0;
  }

  // the cinema's fade-to-black overlay is (nearly) opaque
  function underBlack() {
    const el = getCinema(game).root?.querySelector?.('.pm-cine-black');
    return !!el && Number(getComputedStyle(el).opacity) > 0.95;
  }

  function applyEnd(cs, def) {
    const end = def.end || {};
    try {
      game.playerCharacter?.setVisible?.(true);
    } catch (e) {
      /* */
    }
    if (end.player?.at) {
      const p = resolveAt(cs, end.player.at);
      try {
        game.teleport(p.x, p.fixedY ? p.y : null, p.z, p.heading);
      } catch (e) {
        /* */
      }
    }
    const keep = new Set(end.keep || []);
    for (const [name, h] of Object.entries(cs.actors)) {
      if (keep.has(name)) continue;
      try {
        h.remove();
      } catch (e) {
        /* */
      }
    }
    for (const [name, o] of Object.entries(cs.props)) {
      if (keep.has(name)) continue;
      game.scene.remove(o);
    }
    // vehicles stay by default (the car he drives off in); `temp: true` ones go
    for (const [name, v] of Object.entries(cs.vehicles)) {
      if (!def.vehicles?.[name]?.temp || keep.has(name)) continue;
      try {
        game.vehicles?.remove?.(v, { force: true });
      } catch (e) {
        /* */
      }
    }
    if (end.vehicle && cs.vehicles[end.vehicle]) {
      try {
        game.enterVehicle(cs.vehicles[end.vehicle]);
      } catch (e) {
        console.warn('[story] end.vehicle', e);
      }
    }
  }

  return C;
}

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

// A subtitle stays up at least as long as it takes to read (READ_CPS characters a second); the next line replaces
// it, so a long line fills the pause after it instead of vanishing before the player has read it (story polish,
// Nov 21: many lines were timed at 20-26 characters a second).
const READ_CPS = 15;
function readableMs(line) {
  const ms = line.ms || 3000;
  const len = String(line.text || '').length;
  return Math.max(ms, Math.round((len * 1000) / READ_CPS));
}

// ---------------------------------------------------------------- spacing recorded lines
const LINE_GAP = 0.15; // s of quiet between two recorded lines
const SPACE_ON =
  typeof location === 'undefined' || !/[?&]linegap=0\b/.test(location.search);

// -> { lines, events, shots } on a timeline where no recorded line starts before the previous one has ended
function spaceVoicedLines(def) {
  const lines = def.lines || [];
  const events = def.events || [];
  const shots = def.shots || [];
  const V = globalThis.__southlineVoice;
  if (!SPACE_ON || !V?.storyLen || !lines.length) {
    return { lines, events, shots };
  }
  // the pushes: [scene time on the old clock, seconds added from there on]
  const pushes = [];
  const shift = (t) => {
    let d = 0;
    for (const [at, add] of pushes) {
      if (t >= at) d += add;
    }
    return t + d;
  };
  let end = -1;
  const order = lines
    .map((l, i) => ({ l, i }))
    .sort((a, b) => (a.l.at || 0) - (b.l.at || 0));
  for (const { l } of order) {
    const len = l.text ? V.storyLen(l.who, l.text) : null;
    if (!len) continue;
    const at = shift(l.at || 0);
    if (at < end + LINE_GAP) {
      pushes.push([l.at || 0, end + LINE_GAP - at]);
    }
    end = shift(l.at || 0) + len;
  }
  if (!pushes.length) {
    return { lines, events, shots };
  }
  const outLines = lines.map((l) => ({ ...l, at: shift(l.at || 0) }));
  const outEvents = events.map((e) => ({ ...e, at: shift(e.at || 0) }));
  // a cut moves with the lines before it: a push inside a shot lengthens that shot
  // a cut moves with the pushes made before it (a push exactly on a cut belongs to the shot after it): the shot a push
  // falls in is held longer
  const cutAt = (t) => {
    let d = 0;
    for (const [at, add] of pushes) {
      if (at < t) d += add;
    }
    return t + d;
  };
  let t = 0;
  let from = 0;
  const outShots = shots.map((sh) => {
    t += sh.dur || 0;
    const to = cutAt(t);
    const dur = Math.max(0.1, to - from);
    from = to;
    return { ...sh, dur };
  });
  return { lines: outLines, events: outEvents, shots: outShots };
}

// The story loading screen (user, Nov 22: "have a loading-story type screen so it can load most of it, so you're not
// waiting so long between things"; then: "simple loading things that just show it's loading, and ideally load
// everything at the intro so it's all kind of ready").
//
// New Game, Restart Story and a Continue into the intro keep the menu's loading screen (src/ui/menu/loadScreen.js) up
// while this module loads the intro ahead of time, with the bar driven by the real work:
//   - Mari and Nico, and every person the intro chain stages (models, their animation clips, textures uploaded,
//     shaders compiled);
//   - the prison set (cell block + counselor's office), kept standing for the whole Mari part (hidden while she is
//     out in the city), so the counselor scenes after the robbery need no rebuild;
//   - the city tiles and colliders around the first scene (the player is put there under the screen);
//   - the cutscene music of every intro part and every recorded intro line (bytes);
//   - shader programs for everything now in the scene.
// The screen stays up until the first mission's own setup and ready gate are through (the first step starts), so the
// black-with-nothing that the QA report measured (10-45 s headless) is gone.
//
// During the intro (installStoryLoad): the cast of the next parts stays loaded (the crowd's unloader skips them,
// game.peopleKeep) and is reloaded in idle time if it was dropped; the city around the next part's start gets a
// stream anchor (colliders in ahead of time). A mission start that still has to wait on black shows one small
// loading card instead of plain black.
//
// game.storyLoadLog: { firstShotMs, transitions: [{ id, ms }] } (time from Play / a mission start until the black
// lifts on a picture), measured with the flag on and off. ?storyload=0 = the old flow.
import * as THREE from 'three';
import { INTRO_MISSIONS } from './intro.js';
import { CAST2 } from './missions/lib/intro2Prison.js';
import { CAST3 } from './missions/lib/intro2Robbery.js';
import { CAST } from './missions/lib/intro.js';
import { acquirePrisonSet, releasePrisonSet } from './sets/prison.js';
import { getPerson, loadPerson } from '../npc/people/lib.js';
import {
  compileSliced,
  compileForGame,
  compileProgress,
} from '../core/pace.js';

export const STORY_LOAD = !(
  typeof location !== 'undefined' && /[?&]storyload=0\b/.test(location.search)
);

// who each intro part stages (its own cast plus the cutscene actors)
const MISSION_CAST = {
  'intro2.opening': [CAST2.cellmate],
  'intro2.prisonCell': [CAST2.cellmate, CAST2.guard, ...CAST2.inmates],
  'intro2.prisonWalk': [CAST2.guard, ...CAST2.inmates],
  'intro2.counselor1': [CAST2.counselor],
  'intro2.robbery': [
    CAST3.cashier,
    CAST3.customer,
    CAST3.officerF,
    CAST3.officerM,
  ],
  'intro2.escape': [CAST3.officerF, CAST3.officerM],
  'intro2.arrest': [CAST3.officerF, CAST3.officerM, CAST3.barista],
  'intro2.counselor2': [CAST2.counselor],
  'intro2.switchNico': [CAST.lou, CAST.dex],
  'intro2.smuggling': [CAST.dex, CAST.dropPilot],
  'intro2.packages': [CAST.dex, CAST.lou],
  'intro2.swamp': [CAST.cisco, ...CAST.poachers, ...CAST.sawgrass],
  'intro2.seaplane': [
    CAST.vale,
    CAST.lou,
    CAST.dex,
    CAST.cisco,
    ...CAST.guards,
    CAST.seaplanePilot,
  ],
  'intro2.home': [],
};

// the parts that play in the prison set (it is kept standing until the last of them has set up)
const PRISON_PARTS = [
  'intro2.opening',
  'intro2.prisonCell',
  'intro2.prisonWalk',
  'intro2.counselor1',
  'intro2.counselor2',
];
const LAST_PRISON_PART = 'intro2.counselor2';

// how many parts ahead keep their cast pinned against the crowd's unloader (the rest may be dropped and come back
// in idle time before they are needed)
const KEEP_AHEAD = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function remainingIntro(fromId) {
  const i = INTRO_MISSIONS.indexOf(fromId);
  return i < 0 ? [] : INTRO_MISSIONS.slice(i);
}

function castOf(ids) {
  const out = new Set();
  for (const id of ids) {
    for (const p of MISSION_CAST[id] || []) {
      if (p) out.add(p);
    }
  }
  return [...out];
}

// pin the cast of the current part and the next few against the crowd's unloader (npc/people/cast.js trim)
function keepCastFrom(game, id) {
  const i = INTRO_MISSIONS.indexOf(id);
  const ids = i < 0 ? [] : INTRO_MISSIONS.slice(i, i + 1 + KEEP_AHEAD);
  game.peopleKeep = new Set(castOf(ids));
}

// ---------------------------------------------------------------- the black overlay (cinema.js)
function blackOpacity() {
  const el = document.querySelector('.pm-cine-black');
  return el ? Number(getComputedStyle(el).opacity) : 0;
}

function loadScreenUp() {
  const el = document.querySelector('.sl-load');
  return !!el && el.style.display !== 'none' && !el.classList.contains('out');
}

// a picture is on screen: no loading screen and the black has lifted
function pictureOn() {
  return !loadScreenUp() && blackOpacity() < 0.5;
}

// ---------------------------------------------------------------- the prison set, held for the Mari part
let prisonHold = null; // { api, tick }

function holdPrison(game, api) {
  if (prisonHold) {
    releasePrisonSet(game, api);
    return;
  }
  // hidden while Mari is out in the city (robbery, escape, arrest): it floats 300 m over the Gulf, nothing to draw
  const tick = () => {
    const id = game.story?.active?.def?.id;
    const want = !id || PRISON_PARTS.includes(id);
    if (api.root && api.root.visible !== want) api.root.visible = want;
  };
  game.updaters.push(tick);
  prisonHold = { api, tick };
}

function releasePrisonHold(game) {
  if (!prisonHold) return;
  const { api, tick } = prisonHold;
  prisonHold = null;
  const i = game.updaters.indexOf(tick);
  if (i >= 0) game.updaters.splice(i, 1);
  if (api.root) api.root.visible = true;
  releasePrisonSet(game, api);
}

// ---------------------------------------------------------------- the load behind the screen
// a few textures uploaded per slice (an upload in the first visible frame is a hitch)
async function uploadPersonTextures(game, ids) {
  const r = game.renderer;
  for (const id of ids) {
    const b = getPerson(id);
    if (!b) continue;
    for (const t of [b.tex?.a, b.tex?.n, b.tex?.o]) {
      if (!t || t.userData?.warm) continue;
      try {
        r.initTexture(t);
        t.userData.warm = true;
      } catch (e) {
        /* uploads with its first draw */
      }
    }
    await sleep(0);
  }
}

// programs for the people (their template meshes; the staged copies share the material setup) and the scene
async function compileAll(game, ids, onFrac) {
  const { renderer, scene, camera } = game;
  if (!renderer?.compile || !scene || !camera) return;
  for (let i = 0; i < ids.length; i++) {
    const b = getPerson(ids[i]);
    if (b?.scene) {
      try {
        compileForGame(renderer, THREE, b.scene, camera, scene);
      } catch (e) {
        /* a person three cannot compile alone: compiled when staged */
      }
    }
    onFrac(0.3 * ((i + 1) / ids.length));
    await sleep(0);
  }
  const job = compileSliced(renderer, THREE, [scene], camera, scene, 10);
  const poll = setInterval(() => {
    const u = compileProgress.units || 1;
    onFrac(0.3 + 0.7 * Math.min(1, compileProgress.unitsDone / u));
  }, 150);
  try {
    await Promise.race([job, sleep(15000)]);
  } finally {
    clearInterval(poll);
  }
}

// where a part begins in the city (null: a set off the map, or a spot that needs the mission running)
function startPoint(game, id) {
  const def = game.story?.missions?.get?.(id);
  const at = def?.start?.at;
  try {
    const p = typeof at === 'function' ? at(game) : at;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) return p;
  } catch (e) {
    /* computed from the running mission */
  }
  return null;
}

// the city around (x, z) streamed in (near tiles + colliders), at most maxMs
async function streamAround(game, x, z, maxMs, onFrac) {
  const st = game.city?.streamer;
  const t0 = performance.now();
  // Nov 22 (street agent): nearRingReady also waits for the ring's textures to load and upload, so roads and
  // textures don't pop in after the loading screen. readyAround never became true at the robbery block.
  if (st?.nearRingReady) {
    const tick = setInterval(() => {
      const pend = st.pending?.() ?? 0;
      onFrac(Math.min(0.95, (performance.now() - t0) / maxMs + 1 / (1 + pend)));
    }, 120);
    try {
      await st.nearRingReady(x, z, { r: 220, maxMs, renderer: game.renderer });
    } catch (e) {
      /* fall through: the time cap still applies below */
    } finally {
      clearInterval(tick);
    }
    onFrac(1);
    return;
  }
  if (!st?.readyAround) return;
  while (performance.now() - t0 < maxMs) {
    if (st.readyAround(x, z, 220)) break;
    const pend = st.pending?.() ?? 0;
    onFrac(Math.min(0.95, (performance.now() - t0) / maxMs + 1 / (1 + pend)));
    await sleep(120);
  }
  onFrac(1);
}

/**
 * Load the intro from part `fromId` on, behind the loading screen `ls` ({ set(pct, msg), place(text) }).
 * Resolves when everything is in (or each step's cap ran out); never throws.
 */
export async function preloadIntro(game, ls, fromId, opts = {}) {
  const t0 = performance.now();
  const parts = remainingIntro(fromId);
  const cast = castOf(parts);
  const rep = { from: fromId, parts: parts.length, cast: cast.length, ms: {} };
  const mark = (k, since) => {
    rep.ms[k] = Math.round(performance.now() - since);
  };
  const say = (a, b, frac, msg) => ls.set(a + (b - a) * frac, msg);
  let since = performance.now();

  // music and voice go first: they load over the network while the rest is built
  try {
    game.score?.preloadMissions?.(parts);
  } catch (e) {
    /* */
  }
  const voiceJob = Promise.resolve(game.voice?.prefetchStory?.(parts)).catch(
    () => 0,
  );

  // Mari and Nico
  say(2, 8, 0, 'Loading Mari and Nico');
  try {
    await Promise.race([game.characters?.ready?.(), sleep(20000)]);
  } catch (e) {
    /* the intro switches over in its setup anyway */
  }
  mark('characters', since);

  // the cast of the whole intro (models with their animation clips), a few at a time
  since = performance.now();
  keepCastFrom(game, fromId);
  let done = 0;
  const one = async (id) => {
    await loadPerson(id).catch(() => null);
    done++;
    say(8, 42, done / cast.length, `Loading the cast (${done}/${cast.length})`);
  };
  const queue = cast.slice();
  const workers = [0, 1, 2].map(async () => {
    while (queue.length) await one(queue.shift());
  });
  await Promise.race([Promise.all(workers), sleep(45000)]);
  await uploadPersonTextures(game, cast);
  mark('cast', since);

  // the prison set (cell block and office), held until the last prison part has set up
  since = performance.now();
  if (parts.some((id) => PRISON_PARTS.includes(id))) {
    say(42, 44, 0, 'Building the prison');
    try {
      const api = await Promise.race([
        acquirePrisonSet(game, 'full'),
        sleep(30000).then(() => null),
      ]);
      if (api) holdPrison(game, api);
    } catch (e) {
      console.warn('[storyLoad] prison', e);
    }
  }
  say(55, 55, 0, 'Building the prison');
  mark('prison', since);

  // the city where the first part begins
  since = performance.now();
  const p = startPoint(game, fromId);
  const def = game.story?.missions?.get?.(fromId);
  if (p && opts.teleport !== false && def?.start?.teleport) {
    try {
      ls.place(game.city?.districtAt?.(p.x, p.z) || '');
    } catch (e) {
      /* */
    }
    game.teleport(p.x, null, p.z, p.heading ?? game.player?.heading ?? 0);
    await streamAround(game, p.x, p.z, 25000, (f) =>
      say(55, 75, f, 'Streaming the streets'),
    );
  }
  mark('world', since);

  // shaders for the cast, the set and the city around
  since = performance.now();
  await compileAll(game, cast, (f) => say(75, 90, f, 'Warming up shaders'));
  mark('shaders', since);

  since = performance.now();
  say(90, 92, 0, 'Cueing the music');
  rep.voiceClips = await Promise.race([voiceJob, sleep(8000).then(() => -1)]);
  mark('audio', since);

  rep.total = Math.round(performance.now() - t0);
  game.storyLoadReport = rep;
  console.info('[storyLoad] intro loaded', JSON.stringify(rep));
  return rep;
}

/**
 * After preloadIntro: the first part is starting under the screen. Resolves once its setup and ready gate are through
 * (the first step begins), at most maxMs.
 */
export function waitFirstStep(game, ls, maxMs = 45000) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let open = true;
    const done = () => {
      if (!open) return;
      open = false;
      clearInterval(timer);
      resolve();
    };
    const timer = setInterval(() => {
      const f = Math.min(1, (performance.now() - t0) / 8000);
      ls.set(92 + 7 * f, 'Setting the scene');
      if (performance.now() - t0 > maxMs) done();
    }, 200);
    // (the game's event bus has no off(): the listener stays and does nothing once resolved)
    game.on?.('mission:step', done);
  });
}

// ---------------------------------------------------------------- the loading card between parts
const CARD_CSS = `
.sl-card { position: fixed; left: clamp(20px, 4vw, 80px); bottom: clamp(22px, 5.2vh, 72px); z-index: 1000; width: min(28vw, 360px); pointer-events: none; opacity: 0; transition: opacity .35s ease; font-family: var(--ps-cond); color: #fff4e3; }
.sl-card.in { opacity: 1; }
.sl-card-w { font: 400 clamp(16px, 1.5vw, 24px)/1 var(--ps-cond); letter-spacing: .04em; transform: skewX(-11deg); transform-origin: 0 100%; text-shadow: 2px 3px 0 #3b0f46, 0 0 18px rgba(255, 46, 138, .5); }
.sl-card-bar { position: relative; margin-top: 10px; height: 8px; border-radius: 99px; background: rgba(22, 6, 34, .82); box-shadow: inset 0 0 0 1px rgba(255, 244, 227, .14); overflow: hidden; }
.sl-card-bar b { position: absolute; top: 2px; bottom: 2px; width: 30%; border-radius: 99px; background: linear-gradient(90deg, #ff2e8a, #ff5fa8 60%, #ffb3d4); box-shadow: 0 0 10px rgba(255, 46, 138, .8); animation: sl-card-run 1.3s ease-in-out infinite; }
@keyframes sl-card-run { from { left: -30%; } to { left: 100%; } }
.ps-reduced .sl-card-bar b { animation: none; left: 0; width: 100%; opacity: .6; }
`;

let card = null;

function showCard() {
  if (card) return;
  if (!document.getElementById('sl-card-css')) {
    const st = document.createElement('style');
    st.id = 'sl-card-css';
    st.textContent = CARD_CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.className = 'sl-card';
  el.innerHTML =
    '<div class="sl-card-w">LOADING</div><div class="sl-card-bar"><b></b></div>';
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  card = el;
}

function hideCard() {
  if (!card) return;
  const el = card;
  card = null;
  el.classList.remove('in');
  setTimeout(() => el.remove(), 400);
}

// ---------------------------------------------------------------- during the intro
// idle-time reload of the next parts' cast (dropped by the crowd's unloader, or never loaded on a Continue)
function refillCast(game, id) {
  const i = INTRO_MISSIONS.indexOf(id);
  if (i < 0) return;
  const ids = castOf(INTRO_MISSIONS.slice(i + 1, i + 1 + KEEP_AHEAD));
  const missing = ids.filter((p) => !getPerson(p));
  const idle =
    window.requestIdleCallback ||
    ((fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 50));
  const next = () => {
    const p = missing.shift();
    if (!p) return;
    idle(
      () => {
        loadPerson(p)
          .catch(() => null)
          .then(() => setTimeout(next, 1500));
      },
      { timeout: 4000 },
    );
  };
  // after the part has faded in (its own loading comes first)
  setTimeout(next, 6000);
}

// the city around the next part's start: a stream anchor (colliders in ahead of time; the near detail follows the
// player there with the streamer's teleport boost)
let anchor = null;

function anchorNext(game, id) {
  if (anchor) {
    game.city?.unregisterAnchor?.(anchor);
    anchor = null;
  }
  const i = INTRO_MISSIONS.indexOf(id);
  const next = i >= 0 ? INTRO_MISSIONS[i + 1] : null;
  const p = next && startPoint(game, next);
  if (!p || !game.city?.registerAnchor) return;
  anchor = { x: p.x, z: p.z };
  game.city.registerAnchor(anchor, 160);
}

export function installStoryLoad(game) {
  const log = (game.storyLoadLog = { firstShotMs: null, transitions: [] });

  // how long a start stayed dark: from the mission start until the black lifts on a picture
  game.on?.('mission:start', ({ id }) => {
    const t0 = performance.now();
    const intro = INTRO_MISSIONS.includes(id);
    let shown = false;
    const watch = setInterval(() => {
      const ms = performance.now() - t0;
      const up = loadScreenUp();
      if (pictureOn() || ms > 90000) {
        clearInterval(watch);
        hideCard();
        log.transitions.push({ id, ms: Math.round(ms) });
        if (log.transitions.length > 40) log.transitions.shift();
        return;
      }
      // a start that still waits on black: one small loading card, never over the loading screen
      if (STORY_LOAD && !shown && !up && ms > 900 && blackOpacity() > 0.5) {
        shown = true;
        showCard();
      }
      if (up && card) hideCard();
    }, 100);
    if (!STORY_LOAD || !intro) return;
    keepCastFrom(game, id);
    refillCast(game, id);
    anchorNext(game, id);
  });

  // the held prison set goes back to the last prison part once it has set up
  game.on?.('mission:step', ({ id }) => {
    if (id === LAST_PRISON_PART) releasePrisonHold(game);
  });

  // the intro is over (or left): nothing pinned, no anchor
  const clear = () => {
    if (game.story?.nextIntro?.()) return;
    game.peopleKeep = null;
    releasePrisonHold(game);
    if (anchor) game.city?.unregisterAnchor?.(anchor);
    anchor = null;
  };
  game.on?.('mission:pass', () => setTimeout(clear, 500));
}

// From Play / Restart Story / Continue (src/ui/menu/frontend.v2.js): the time until the first picture
export function measureFirstShot(game) {
  const t0 = performance.now();
  const watch = setInterval(() => {
    const ms = performance.now() - t0;
    const on = !!game.story?.cutscenes?.active || !!game.story?.active;
    if ((on && pictureOn()) || ms > 180000) {
      clearInterval(watch);
      if (game.storyLoadLog) game.storyLoadLog.firstShotMs = Math.round(ms);
    }
  }, 100);
}

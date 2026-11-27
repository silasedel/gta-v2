// The ready gate (Nov 20, user: "cutscenes play before things are loaded"): every cutscene and every mission start
// holds on black until what the first shot shows is really there, then fades in. It waits for:
//   - the city tiles and ground around every camera position of the scene (near tiles built, colliders in);
//   - the set and its models (their image textures decoded and uploaded to the GPU);
//   - the cast: real people, not crowd stand-ins, with their close-up textures in when a shot comes near them;
//   - the shaders: everything in the scene compiled (renderer.compileAsync), nothing still hidden by the streamed
//     shader warm-up;
//   - smooth frames: a run of frames under the frame budget, so the fade-in does not stutter.
// A hard timeout (14 s by default) means it can never hang: whatever is still missing is logged and the scene plays.
// After the fade-in, watchFirstSeconds() records what still changed on screen in the first 2 s (new shader programs,
// new textures, tiles un-hidden by the warm-up, long frames): the pop-in check of tools/v2/story/intro2_ready.mjs.
// Every gate and watch is logged in game.readyLog (newest last, at most 60).
import * as THREE from 'three';
import { getPerson, isLoadingPerson, loadPerson } from '../npc/people/lib.js';
import { compileSliced } from '../core/pace.js';

const DEFAULTS = {
  maxMs: 14000,
  streamR: 160, // m around each camera position (the near tiles a shot can see in detail)
  streamMaxMs: 7000,
  frameMs: 42, // a frame slower than this is not "smooth"
  smoothFrames: 10, // this many in a row
  smoothMaxMs: 1500, // the frame-pacing wait never takes longer than this
  hiResMaxMs: 1500, // close-up textures are waited for this long at most
  hiResR: 6, // people closer than this to a shot's camera get their close-up textures first (cast.js hi-res rule)
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () =>
  new Promise((r) => requestAnimationFrame(() => r(performance.now())));

function log(game, entry) {
  const L = (game.readyLog ||= []);
  entry.n = game.readyCount = (game.readyCount || 0) + 1;
  L.push(entry);
  if (L.length > 60) L.splice(0, L.length - 60);
  return entry;
}

// ---------------------------------------------------------------- streaming
// The city around a point is complete: the streamer's own test (near tiles within reach, colliders), or nothing to
// stream there at all (the prison set floats over open water, outside the tile grid).
function streamReadyAt(game, x, z, r) {
  const st = game.city?.streamer;
  if (!st) return true;
  let anyTile = false;
  for (const t of st.tiles.values()) {
    if (Math.hypot(t.cx - x, t.cz - z) < r + (st.tileSize || 200)) {
      anyTile = true;
      break;
    }
  }
  if (!anyTile) return true;
  if (st.readyAround) return st.readyAround(x, z, r);
  return game.cinema?.streamReady?.(x, z, r) ?? true;
}

// ---------------------------------------------------------------- textures
const MAP_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
];

function texturesOf(roots) {
  const out = new Set();
  for (const root of roots) {
    root?.traverse?.((o) => {
      if (!o.material || !o.visible) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        for (const k of MAP_KEYS) if (m[k]?.isTexture) out.add(m[k]);
        // custom shader maps (the set's grit and grime scans)
        for (const u of Object.values(m.uniforms || {}))
          if (u?.value?.isTexture) out.add(u.value);
      }
    });
  }
  return out;
}

// the image of a texture has arrived (a canvas, a decoded image, compressed mip data)
function decoded(t) {
  if (t.isCanvasTexture || t.isDataTexture || t.isRenderTargetTexture)
    return true;
  if (t.isCompressedTexture) return !!t.mipmaps?.length;
  const img = t.image ?? t.source?.data;
  if (!img) return false;
  if (img.complete === false) return false;
  return (img.width ?? img.videoWidth ?? 1) > 0;
}

// already uploaded to the GPU (the texture memory pass may have dropped the CPU copy of the image since: that is
// not a texture still loading)
function onGpu(game, t) {
  try {
    return !!game.renderer?.properties.get(t).__webglInit;
  } catch (e) {
    return false;
  }
}

function texName(t) {
  const img = t.image ?? t.source?.data;
  return (
    t.name || img?.src?.split('/').pop() || t.constructor?.name || 'texture'
  );
}

// upload the decoded textures nobody has drawn yet, a few per frame (an upload in the first visible frame is a hitch)
async function uploadTextures(game, texs, budgetMs = 8) {
  const r = game.renderer;
  if (!r?.initTexture) return 0;
  let n = 0;
  let t0 = performance.now();
  for (const t of texs) {
    if (!decoded(t)) continue;
    let fresh = true;
    try {
      fresh = !r.properties.get(t).__webglInit;
    } catch (e) {
      fresh = true;
    }
    if (!fresh) continue;
    try {
      r.initTexture(t);
      n++;
    } catch (e) {
      /* a texture three cannot upload alone (video, array): it goes up with its first draw */
    }
    if (performance.now() - t0 > budgetMs) {
      await nextFrame();
      t0 = performance.now();
    }
  }
  return n;
}

// ---------------------------------------------------------------- cast
// actor handles: the real person loaded and staged (castActor swaps a stand-in once the model is in, so the list is
// asked again on every poll)
function castMissing(actors) {
  const miss = [];
  for (const a of actors) {
    if (!a || a.removed) continue;
    const want = a.wantPerson;
    if (!want) continue;
    // a person whose model failed to load stays a stand-in: nothing to wait for
    if (!getPerson(want) && !isLoadingPerson(want)) continue;
    const id = a.character?.personMeta?.id;
    if (id !== want) miss.push(want);
  }
  return miss;
}

// close-up textures in for the people near a shot's camera (cast.js swaps 1K for 2K / 4K maps by camera distance;
// the ids pinned in game.peopleHiPin are kept at full detail while a scene runs)
function hiResMissing(actors) {
  const miss = [];
  for (const a of actors) {
    const id = a?.character?.personMeta?.id;
    const b = id && getPerson(id);
    if (!b || !b.meta?.a2) continue;
    const hi = Object.values(b.tex?.hi || {}).filter(Boolean);
    let on = false;
    a.root?.traverse?.((o) => {
      if (on || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some((m) => hi.includes(m.map))) on = true;
    });
    if (!on) miss.push(id);
  }
  return miss;
}

// ---------------------------------------------------------------- shaders
// Programs for everything the scene stages (its set, props, vehicles, people), then the rest of the scene (the city
// around the first shot), compiled the way the boot does it (src/core/pace.js compileSliced): against the post
// composer's HDR target with the scene's light-set hooks, in short slices, then waiting until the GPU has linked
// them. A plain renderer.compile with no target built canvas variants the game never draws with, so the opening
// street still linked new programs in its first second; compileAsync over the scene threw in three's poll.
const compiledTop = new WeakSet();

async function compileScene(game, roots, maxMs) {
  const { renderer, scene, camera } = game;
  if (!renderer?.compile || !scene || !camera) return 'none';
  // the staged roots every time; the rest of the scene only for top-level objects no earlier gate compiled (a whole
  // pass over the city every gate held each scene start 3-4 s on a slow machine)
  const fresh = scene.children.filter((o) => !compiledTop.has(o));
  for (const o of fresh) compiledTop.add(o);
  const all = [...roots.filter((r) => r?.isObject3D), ...fresh];
  const job = compileSliced(renderer, THREE, all, camera, scene, 8).then(
    () => 'done',
    () => 'error',
  );
  return Promise.race([job, sleep(maxMs).then(() => 'timeout')]);
}

// ---------------------------------------------------------------- frame pacing
async function smoothFrames(o) {
  const t0 = performance.now();
  let last = await nextFrame();
  let run = 0;
  let worst = 0;
  while (run < o.smoothFrames && performance.now() - t0 < o.smoothMaxMs) {
    const now = await nextFrame();
    const dt = now - last;
    last = now;
    worst = Math.max(worst, dt);
    run = dt < o.frameMs ? run + 1 : 0;
  }
  return {
    ok: run >= o.smoothFrames,
    ms: Math.round(performance.now() - t0),
    worst: Math.round(worst),
  };
}

/**
 * Hold until the scene is ready (call it under black). Returns the report (also pushed to game.readyLog).
 *   points:  [[x, y, z], ...] world camera positions (the first shot first)
 *   roots:   () => Object3D[]  the set, props, vehicles: their textures must be in
 *   actors:  () => handles[]    staged people ({ root, character, wantPerson })
 *   persons: ['p196', ...]      people to load before anything is staged
 */
export async function readyGate(game, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const t0 = performance.now();
  const deadline = t0 + o.maxMs;
  const left = () => Math.max(0, deadline - performance.now());
  const rep = {
    label: o.label || 'scene',
    t: Math.round(t0),
    waits: {},
    missing: [],
  };
  const mark = (k, since) => {
    rep.waits[k] = Math.round(performance.now() - since);
  };
  const roots = () => (o.roots ? o.roots().filter(Boolean) : []);
  const actors = () => (o.actors ? o.actors().filter(Boolean) : []);
  const points = (o.points || []).filter((p) => p && Number.isFinite(p[0]));

  // people first (staging them before their model is in gives a crowd stand-in)
  let since = performance.now();
  if (o.persons?.length) {
    const all = Promise.all(
      o.persons.map((id) => loadPerson(id).catch(() => null)),
    );
    await Promise.race([all, sleep(left())]);
  }
  mark('persons', since);

  // the people near a camera keep their close-up textures for the whole scene
  const pins = new Set();
  if (points.length) {
    for (const a of actors()) {
      const r = a.root?.position;
      const id = a.character?.personMeta?.id;
      if (!r || !id) continue;
      const near = points.some(
        (p) => Math.hypot(p[0] - r.x, p[1] - r.y - 1.5, p[2] - r.z) < o.hiResR,
      );
      if (near) pins.add(id);
    }
  }
  if (pins.size) {
    game.peopleHiPin ||= new Set();
    for (const id of pins) game.peopleHiPin.add(id);
  }
  rep.pinned = [...pins];

  // poll: streaming, textures, cast, warm-up
  since = performance.now();
  let lastMiss = [];
  const texStall = { n: -1, t: performance.now() };
  for (;;) {
    const miss = [];
    // the city streaming in: waited for at most streamMaxMs (the swamp camp, the marina and the house held the gate
    // to its 14 s cap on the test machine with the tiles under the camera already drawn; what is still missing then
    // is detail streaming on, not a hole)
    const streamLate = performance.now() - t0 > o.streamMaxMs;
    for (const p of points) {
      if (!streamReadyAt(game, p[0], p[2], o.streamR)) {
        const tag = 'stream@' + Math.round(p[0]) + ',' + Math.round(p[2]);
        if (streamLate) rep.streamLate = (rep.streamLate || 0) + 1;
        else miss.push(tag);
      }
    }
    const texs = texturesOf([...roots(), ...actors().map((a) => a.root)]);
    const waiting = [...texs].filter((t) => !decoded(t) && !onGpu(game, t));
    // a count that has not moved for 4 s is not loading at all (an image nothing will ever fetch, a map on a mesh
    // that is never drawn): stop waiting for it
    if (waiting.length !== texStall.n) {
      texStall.n = waiting.length;
      texStall.t = performance.now();
    }
    const stalled = performance.now() - texStall.t > 4000;
    if (waiting.length && stalled) rep.texturesStalled = waiting.length;
    if (waiting.length && !stalled) {
      miss.push('textures:' + waiting.length);
      rep.textureSample = waiting.slice(0, 4).map(texName);
    }
    const cast = castMissing(actors());
    if (cast.length) miss.push('cast:' + cast.join('+'));
    // close-up textures are a nicety: waited for a few seconds at most, never the whole timeout
    const hi = hiResMissing(
      actors().filter((a) => pins.has(a.character?.personMeta?.id)),
    );
    if (hi.length && performance.now() - t0 < o.hiResMaxMs)
      miss.push('hires:' + hi.join('+'));
    else rep.hiResLate = hi;
    if ((game.shaderWarm?.pending ?? 0) > 0)
      miss.push('warm:' + game.shaderWarm.pending);
    lastMiss = miss;
    if (!miss.length || !left()) break;
    await sleep(80);
  }
  mark('assets', since);

  // shaders and texture uploads for everything that will be drawn
  since = performance.now();
  rep.compile = await compileScene(
    game,
    [...roots(), ...actors().map((a) => a.root)],
    Math.min(4000, Math.max(800, left())),
  );
  rep.uploaded = await uploadTextures(
    game,
    texturesOf([...roots(), ...actors().map((a) => a.root)]),
  );
  mark('gpu', since);

  // a few rendered frames under the black (first draws of new meshes), then smooth pacing
  since = performance.now();
  for (let i = 0; i < 3; i++) await nextFrame();
  const pace = await smoothFrames({
    ...o,
    smoothMaxMs: Math.min(o.smoothMaxMs, Math.max(300, left())),
  });
  mark('frames', since);
  rep.pace = pace;

  rep.missing = lastMiss;
  rep.ms = Math.round(performance.now() - t0);
  rep.timedOut = lastMiss.length > 0;
  rep.ok = !rep.timedOut && pace.ok;
  if (rep.timedOut)
    console.warn(
      '[ready]',
      rep.label,
      'timed out after',
      rep.ms,
      'ms; missing',
      lastMiss,
    );
  log(game, rep);
  return rep;
}

// Let the pinned close-up people go back to the distance rule (end of the scene)
export function releasePins(game, ids) {
  if (!game.peopleHiPin) return;
  for (const id of ids || []) game.peopleHiPin.delete(id);
}

/**
 * After the fade-in: record for `ms` what still changes (pop-in) and how smooth the frames are.
 * Resolves to the record (also attached to `rep.after` and in game.readyLog through the gate's entry).
 */
export async function watchFirstSeconds(game, rep, ms = 2000) {
  const info = game.renderer?.info;
  const programs0 = info?.programs?.length ?? 0;
  const tex0 = info?.memory?.textures ?? 0;
  const warm0 = game.shaderWarm?.warmed ?? 0;
  const t0 = performance.now();
  let last = await nextFrame();
  const frames = [];
  while (performance.now() - t0 < ms) {
    const now = await nextFrame();
    frames.push(now - last);
    last = now;
  }
  frames.sort((a, b) => a - b);
  const after = {
    newPrograms: (info?.programs?.length ?? 0) - programs0,
    newTextures: (info?.memory?.textures ?? 0) - tex0,
    warmedTiles: (game.shaderWarm?.warmed ?? 0) - warm0,
    frames: frames.length,
    p50: Math.round(frames[Math.floor(frames.length / 2)] || 0),
    max: Math.round(frames[frames.length - 1] || 0),
    over50: frames.filter((f) => f > 50).length,
  };
  if (rep) rep.after = after;
  return after;
}

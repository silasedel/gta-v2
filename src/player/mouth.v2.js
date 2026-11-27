// Talking mouths (user, Nov 22: "Can you animate their mouths a bit when they're talking?").
// None of the rigs has a jaw bone or face morphs (Nico, Mari and the Tripo people p1-p209 are scans on a Mixamo
// skeleton with one Head bone), so the jaw is opened in the vertex shader: the skin below the lip line, in front of
// the face and within the mouth's width, moves down and slightly back in bind space before skinning, by an "open"
// value per material. The mouth line is found per model from the face profile (nose tip, then a fixed share of the
// head size below it).
// Driven by the voice that is playing: a story line's speaker (game.voice.story, its channel loudness, smoothed, with a
// little random variation) or a person's ambient / talk line (ped.voiceAmp). Closed when silent.
// ?mouth=0 = off. game.mouth = { patch(root), stats, debug(root, open) }.
import * as THREE from 'three';

export const order = 955; // after the voices (950)

const ON =
  typeof location === 'undefined' || !/[?&]mouth=0\b/.test(location.search);

const CHUNK = '#include <skinning_vertex>';
const PATCH = `{
  // talking mouth (src/player/mouth.v2.js): the skin under the lip line drops with uMouthS.x
  vec3 mp = transformed - uMouthC;
  float s = uMouthS.y;
  float below = 1.0 - smoothstep( -0.0035 * s, 0.0015 * s, mp.y );
  float chin = smoothstep( -0.085 * s, -0.05 * s, mp.y );
  float side = 1.0 - smoothstep( 0.02 * s, 0.038 * s, abs( mp.x ) );
  float front = smoothstep( -0.055 * s, -0.02 * s, mp.z );
  float w = below * chin * side * front * uMouthS.x;
  transformed.y -= w * 0.009 * s;
  transformed.z -= w * 0.003 * s;
}
${CHUNK}`;

const _v = new THREE.Vector3();

// the mouth center and the head scale of a skinned mesh, in its bind space (cached per geometry), from the geometry
// alone (the bone inverses of a staged character are not in the mesh's frame): standing models, feet at the bottom,
// facing +z
function mouthOf(mesh) {
  const g = mesh.geometry;
  if (g.userData.mouth !== undefined) return g.userData.mouth;
  g.userData.mouth = null;
  const pos = g.getAttribute('position');
  if (!pos || !mesh.skeleton) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  const top = bb.max.y;
  const sc = (top - bb.min.y) / 1.75;
  if (!(sc > 0.5 && sc < 1.5)) return null;
  // the head's center line: the mean x of the crown
  let sx = 0,
    n = 0;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < top - 0.1 * sc) continue;
    sx += pos.getX(i);
    n++;
  }
  if (!n) return null;
  const cx = sx / n;
  // the nose tip: the frontmost point of the face's center line
  let tipY = null,
    tipZ = -1e9;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < top - 0.2 * sc || y > top - 0.07 * sc) continue;
    if (Math.abs(pos.getX(i) - cx) > 0.012 * sc) continue;
    const z = pos.getZ(i);
    if (z > tipZ) {
      tipZ = z;
      tipY = y;
    }
  }
  if (tipY === null) return null;
  const mouthY = tipY - 0.029 * sc;
  // the front of the face at the mouth line
  let fz = -1e9;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getX(i) - cx) > 0.02 * sc) continue;
    if (Math.abs(pos.getY(i) - mouthY) > 0.006 * sc) continue;
    fz = Math.max(fz, pos.getZ(i));
  }
  if (fz < -1e8) fz = tipZ - 0.02 * sc;
  g.userData.mouth = { c: new THREE.Vector3(cx, mouthY, fz), s: sc };
  return g.userData.mouth;
}

const matU = new WeakMap(); // material -> its mouth uniforms

// a person's own copy of a material: people of the same model share one, and a crowd double must not talk along with
// the speaker (the copy shares the original's userData, so tints and wetness written there still reach it)
function ownCopy(m) {
  const ud = m.userData;
  m.userData = {};
  let c;
  try {
    c = m.clone();
  } finally {
    m.userData = ud;
  }
  c.userData = ud;
  if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile'))
    c.onBeforeCompile = m.onBeforeCompile;
  if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey'))
    c.customProgramCacheKey = m.customProgramCacheKey;
  return c;
}

function patchMaterial(mat, mouth) {
  if (matU.has(mat)) return matU.get(mat);
  const U = {
    uMouthC: { value: mouth.c.clone() },
    uMouthS: { value: new THREE.Vector4(0, mouth.s, 0, 0) },
  };
  matU.set(mat, U);
  const prev = mat.onBeforeCompile;
  const own = Object.prototype.hasOwnProperty.call(
    mat,
    'customProgramCacheKey',
  );
  const prevKey = own ? mat.customProgramCacheKey.bind(mat) : null;
  const prevStr = prev ? prev.toString() : '';
  mat.onBeforeCompile = function (shader, renderer) {
    prev?.call(this, shader, renderer);
    if (!shader.vertexShader.includes(CHUNK)) return;
    shader.uniforms.uMouthC = U.uMouthC;
    shader.uniforms.uMouthS = U.uMouthS;
    shader.vertexShader =
      'uniform vec3 uMouthC; uniform vec4 uMouthS;\n' +
      shader.vertexShader.replace(CHUNK, PATCH);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : prevStr) + '|mouth1';
  mat.needsUpdate = true;
  return U;
}

export function initV2(game) {
  if (!ON) return;
  const stats = { patched: 0, speaking: 0 };
  // root -> [uniform sets] of its talking materials
  const byRoot = new WeakMap();
  const open = new Map(); // uniform set -> current open
  const staged = {}; // lead id -> the double's root (characters.stage)

  function patch(root) {
    if (!root) return null;
    if (byRoot.has(root)) return byRoot.get(root);
    const list = [];
    root.traverse((o) => {
      if (!o.isSkinnedMesh || !o.material) return;
      const mouth = mouthOf(o);
      if (!mouth) return;
      // the leads are one of a kind: their own materials; anybody else talks on a copy
      const lead =
        root === game.playerCharacter?.root ||
        root === staged.mari ||
        root === staged.nico;
      const arr = Array.isArray(o.material) ? o.material : [o.material];
      const mine = arr.map((m) => (lead || matU.has(m) ? m : ownCopy(m)));
      o.material = Array.isArray(o.material) ? mine : mine[0];
      for (const m of mine) {
        const U = patchMaterial(m, mouth);
        if (!list.includes(U)) list.push(U);
      }
    });
    byRoot.set(root, list);
    stats.patched += list.length;
    return list;
  }

  // the leads: the playing one and the staged double
  const C = game.characters;
  if (C?.stage) {
    const stage = C.stage.bind(C);
    C.stage = (id, at) => {
      const r = stage(id, at);
      if (r) {
        staged[id] = r;
        patch(r);
      }
      return r;
    };
  }

  // who is talking in a story line: the voice's own channel, with its loudness
  let story = null; // { who, ch }
  const V = game.voice || globalThis.__southlineVoice;
  if (V?.story) {
    const orig = V.story.bind(V);
    V.story = (who, text) => {
      const r = orig(who, text);
      story = null;
      if (r?.play?.then) {
        const mine = { who, ch: null };
        story = mine;
        r.play.then((ch) => {
          mine.ch = ch || null;
        });
      }
      return r;
    };
  }

  const ALIAS = {
    dolores: ['cellmate'],
    'officer pratt': ['guard'],
    'ms. harlow': ['counselor', 'harlow'],
    'ms harlow': ['counselor', 'harlow'],
  };
  function speakerRoot(who) {
    const w = String(who || '')
      .trim()
      .toLowerCase();
    if (!w) return null;
    const lead = w === 'mari' || w === 'nico' ? w : null;
    if (lead) {
      if (C?.active?.id === lead) return game.playerCharacter?.root || null;
      return staged[lead] || game.story?.active?.ctx?.h?.[lead]?.root || null;
    }
    const h = game.story?.active?.ctx?.h || {};
    const keys = [...(ALIAS[w] || []), w.replace(/[^a-z]/g, '')];
    for (const k of keys) if (h[k]?.root) return h[k].root;
    // one person of the scene close to the camera: the one talking
    const cam = game.camera?.position;
    let best = null,
      n = 0;
    for (const a of Object.values(h)) {
      if (!a?.root || !a.character || a.root === staged.mari) continue;
      if (a.root === staged.nico) continue;
      a.root.getWorldPosition(_v);
      if (cam && _v.distanceTo(cam) < 8) {
        best = a.root;
        n++;
      }
    }
    return n === 1 ? best : null;
  }

  let t = 0;
  function update(dt) {
    t += dt;
    const want = new Map(); // uniform set -> target open
    const add = (root, amp) => {
      if (!root || !(amp > 0.01)) return;
      const list = patch(root);
      if (!list) return;
      // a little random variation so the jaw does not just follow the envelope
      const k =
        Math.min(1, amp * 1.6) *
        (0.75 + 0.25 * Math.sin(t * 17.3) * Math.sin(t * 5.1 + 1.3));
      for (const U of list) want.set(U, Math.max(want.get(U) || 0, k));
    };
    if (story?.ch?.src) {
      const r = speakerRoot(story.who);
      add(r, story.ch.amp || 0);
      stats.who = r ? story.who : story.who + ' (no face)';
    }
    for (const p of game.peds?.list || [])
      if (p.active && p.voiceOn && p.voiceAmp > 0.01)
        add(p.char?.root || p.root, p.voiceAmp);
    stats.speaking = want.size;
    stats.k = 0;
    for (const k of want.values()) stats.k = Math.max(stats.k, +k.toFixed(2));
    for (const [U, k] of want) if (!open.has(U)) open.set(U, 0);
    for (const [U, cur] of open) {
      const k = want.get(U) || 0;
      const next = cur + (k - cur) * Math.min(1, dt * (k > cur ? 22 : 12));
      U.uMouthS.value.x = next;
      if (next < 0.002 && !k) {
        U.uMouthS.value.x = 0;
        open.delete(U);
      }
    }
  }
  game.updaters?.push(update);

  // compile the leads' talking materials at boot and the cast's as a scene starts (under its black)
  setTimeout(() => {
    try {
      patch(game.playerCharacter?.root);
    } catch (e) {
      console.warn('[mouth] lead', e);
    }
  }, 0);
  game.on?.('cutscene:start', () => {
    try {
      patch(game.playerCharacter?.root);
      for (const a of Object.values(game.story?.active?.ctx?.h || {}))
        if (a?.root && a.character) patch(a.root);
    } catch (e) {
      console.warn('[mouth] cast', e);
    }
  });

  game.mouth = {
    patch,
    stats,
    // tests: hold a root's mouth open (0..1)
    debug(root, k) {
      for (const U of patch(root) || []) U.uMouthS.value.x = k;
    },
    mouthOf,
  };
}

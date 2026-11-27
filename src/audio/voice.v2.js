// Southline voice runtime: pre-generated voice lines (Fish Audio, see tools/v2/voice/) played from the speaker's head,
// plus the voiced story subtitles and the live "smart mode" talk (src/audio/voiceSmart.js).
//
// Data: /assets/audio/voice/manifest.json + /assets/audio/voice/<voice>/index.json + <voice>/<id>.ogg, written by
// tools/v2/voice/generate.mjs. With no bank everything stays text-only, exactly as before. ?voice=0 turns the whole
// system off, ?voicedev=1 uses the macOS `say` dev placeholders in /assets/audio/voice_dev/ instead.
//
// API (game.voice, also globalThis.__southlineVoice for modules without `game`):
//   ambient(ped, situation, ctx?) -> { text, ms } | null   pick + play an ambient line (people.v2.js say hook)
//   reply(ped, topic, tier?)      -> { text, ms } | null   pick + play a talk-wheel reply (talk.js compose hook)
//   story(who, text)              -> { ms } | null         play a story line, returns its length (subtitle hook)
//   fill(ped)                     -> { text, ms } | null   instant thinking filler (smart mode)
//   stream(ped, sampleRate)       -> { push(pcm16), end(), stop() }   live TTS audio at the ped (smart mode)
//   prewarm(groups?)  stats()  stopAll()  ready (Promise)
// Lines are picked from a shuffled deck per voice and situation: no line repeats until every line of that deck played.
// The mouth: ped.speakT (seconds left, drives talk.js speechMotion) and ped.voiceAmp (0..1 from the audio RMS).
import * as THREE from 'three';
import {
  Deck,
  GAME_SITUATION,
  genderFor,
  groupFor,
  normText,
  slug,
} from './voiceLib.js';

export const order = 950; // after people (120) and the story (940)

const CHANNELS = 6; // voices that can talk at the same time
const HEAR_M = 42; // farther than this, an ambient line is shown but not played
const PED_COOLDOWN_S = 2.5;
const GLOBAL_GAP_S = 0.35; // two ambient lines never start closer than this
const DECODED_MAX = 64; // decoded AudioBuffers kept (about 0.5 MB each)
const BYTES_MAX = 1500; // compressed clips kept in memory (about 10 KB each)

// situations worth having on hand before anyone speaks (prewarm fetches the next lines of each)
const HOT = [
  'greet',
  'bumped',
  'nearmiss',
  'gun',
  'gunfire',
  'chat',
  'insulted',
  'complimented',
  'bye',
  'filler',
];

// which groups to prewarm in a zone (src/world: city.zoneAt)
const ZONE_GROUPS = {
  beach: ['beach', 'tourist', 'local'],
  nightlife: ['beach', 'street', 'local'],
  downtown: ['business', 'local', 'street'],
  business: ['business', 'local'],
  commercial: ['local', 'shop', 'elder'],
  residential: ['local', 'elder', 'nervous'],
  park: ['local', 'elder', 'tourist'],
  port: ['rural', 'local'],
  industrial: ['street', 'rural'],
  airport: ['tourist', 'business'],
  rural: ['rural'],
  wilderness: ['rural'],
};

export async function initV2(game) {
  if (typeof location !== 'undefined' && /[?&]voice=0\b/.test(location.search))
    return;
  const voice = createVoice(game);
  game.voice = voice;
  globalThis.__southlineVoice = voice;
  game.updaters?.push((dt) => voice.update(dt));
  voice.ready.then(() => voice.prewarmHere());
  try {
    const { createSmartChat } = await import('./voiceSmart.js');
    voice.smart = createSmartChat(game, voice);
  } catch (e) {
    console.warn('[voice] smart mode unavailable', e);
  }
}

/**
 * The voice system. opts: { base?: url of the bank folder, ctx?: AudioContext, out?: AudioNode,
 * camera?: Object3D (listener), dev?: bool }. Everything else comes from `game`.
 */
export function createVoice(game, opts = {}) {
  const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
  const query = typeof location !== 'undefined' ? location.search : '';
  const forceDev = opts.dev ?? /[?&]voicedev=1\b/.test(query);
  const muted = /[?&]mute\b/.test(query);

  const S = {
    base: opts.base || null,
    manifest: null,
    indexes: new Map(), // voice key -> { rows, bySit: Map, byText: Map } | Promise
    decks: new Map(), // `${voice}|${situation}` -> Deck
    bytes: new Map(), // `${voice}/${id}` -> ArrayBuffer | Promise
    decoded: new Map(), // `${voice}/${id}` -> AudioBuffer
    storyIdx: new Map(), // `${who}|${normText}` -> { voice, row }
    lastGlobal: -1e9,
    played: 0,
    misses: 0,
    zone: '',
    zoneT: 0,
    out: null,
  };
  const chans = [];
  for (let i = 0; i < CHANNELS; i++) chans.push(makeChannelSlot());
  const now = () => performance.now() / 1000;

  // ---------------------------------------------------------------- loading

  const ready = (async () => {
    const tryBase = async (dir) => {
      const url = `${BASE}assets/audio/${dir}/`;
      const res = await fetch(url + 'manifest.json', {
        cache: 'no-cache',
      }).catch(() => null);
      if (!res || !res.ok) return false;
      const ct = res.headers.get('content-type') || '';
      if (!/json/.test(ct)) return false; // the dev server answers missing files with index.html
      S.manifest = await res.json();
      S.base = url;
      return true;
    };
    if (S.base) {
      const res = await fetch(S.base + 'manifest.json').catch(() => null);
      if (res && res.ok) S.manifest = await res.json();
    } else if (forceDev) {
      // macOS `say` placeholders only on request: without a real bank the game stays exactly as before
      await tryBase('voice_dev');
    } else {
      await tryBase('voice');
    }
    if (!S.manifest) {
      console.info(
        '[voice] no voice bank found (run tools/v2/voice/generate.mjs); lines stay text-only',
      );
      return false;
    }
    if (S.manifest.placeholder)
      console.info('[voice] using macOS say dev placeholders (voice_dev)');
    // story lines are few: index them all now so subtitles can be timed the moment they appear
    await Promise.all(
      Object.entries(S.manifest.story || {}).map(([, key]) => loadIndex(key)),
    );
    for (const [who, key] of Object.entries(S.manifest.story || {})) {
      const idx = S.indexes.get(key);
      if (!idx || idx.then) continue;
      for (const row of idx.rows)
        S.storyIdx.set(`${normText(who)}|${normText(row.t)}`, {
          voice: key,
          row,
        });
    }
    return true;
  })();

  function loadIndex(key) {
    const have = S.indexes.get(key);
    if (have) return have.then ? have : Promise.resolve(have);
    if (!S.manifest?.voices?.[key]) return Promise.resolve(null);
    const p = fetch(`${S.base}${key}/index.json`)
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
      .then((rows) => {
        const idx = { rows, bySit: new Map(), byText: new Map() };
        for (const row of rows) {
          if (!idx.bySit.has(row.s)) idx.bySit.set(row.s, []);
          idx.bySit.get(row.s).push(row);
          idx.byText.set(normText(row.t), row);
        }
        S.indexes.set(key, idx);
        return idx;
      });
    S.indexes.set(key, p);
    return p;
  }

  /** The loaded index of a voice, or null (and starts loading it). */
  function indexNow(key) {
    const idx = S.indexes.get(key);
    if (!idx) {
      loadIndex(key);
      return null;
    }
    return idx.then ? null : idx;
  }

  function fetchBytes(key, id) {
    const k = `${key}/${id}`;
    const have = S.bytes.get(k);
    if (have) return have.then ? have : Promise.resolve(have);
    const ext = S.manifest?.format || 'ogg';
    const p = fetch(`${S.base}${key}/${id}.${ext}`)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null)
      .then((ab) => {
        if (ab) S.bytes.set(k, ab);
        else S.bytes.delete(k);
        trimMap(S.bytes, BYTES_MAX);
        return ab;
      });
    S.bytes.set(k, p);
    return p;
  }

  async function getBuffer(key, id) {
    const k = `${key}/${id}`;
    const have = S.decoded.get(k);
    if (have) {
      // refresh its LRU position
      S.decoded.delete(k);
      S.decoded.set(k, have);
      return have;
    }
    const ctx = audioCtx();
    if (!ctx) return null;
    const ab = await fetchBytes(key, id);
    if (!ab) return null;
    // decodeAudioData detaches its input: decode a copy so the bytes cache stays usable
    const buf = await ctx.decodeAudioData(ab.slice(0)).catch(() => null);
    if (buf) {
      S.decoded.set(k, buf);
      trimMap(S.decoded, DECODED_MAX);
    }
    return buf;
  }

  function trimMap(map, max) {
    while (map.size > max) map.delete(map.keys().next().value);
  }

  // ---------------------------------------------------------------- audio graph

  function audioCtx() {
    const ctx = opts.ctx || game.audio?.ctx || null;
    if (!ctx || ctx.state === 'closed') return null;
    return ctx;
  }

  /** Where voice audio goes: the game's voice bus when it exposes one, else our own gain to the speakers. */
  function outNode(ctx) {
    if (opts.out) return opts.out;
    const bus = game.audio?.voiceBus;
    if (bus) return bus;
    if (!S.out || S.out.context !== ctx) {
      S.out = ctx.createGain();
      S.out.connect(ctx.destination);
    }
    const vols = game.audio?.busVolumes || {};
    S.out.gain.value = muted ? 0 : (vols.master ?? 1) * (vols.voice ?? 1);
    return S.out;
  }

  function makeChannelSlot() {
    return {
      ctx: null,
      gain: null,
      panner: null,
      analyser: null,
      data: null,
      src: null,
      ped: null,
      bone: null,
      positional: true,
      prio: 0,
      t0: 0,
      until: 0,
      amp: 0.01, // a double from the start, so per-frame writes stay in place
      px: 1e9, // last panner position written
      py: 0.5,
      pz: 0.5,
      live: null, // smart-mode stream state
    };
  }

  /** Builds the channel's nodes once per AudioContext: source -> gain -> panner -> analyser tap -> out. */
  function wire(ch, ctx) {
    if (ch.ctx === ctx) return;
    ch.ctx = ctx;
    ch.gain = ctx.createGain();
    ch.panner = ctx.createPanner();
    ch.panner.panningModel = 'HRTF';
    ch.panner.distanceModel = 'inverse';
    ch.panner.refDistance = 2;
    ch.panner.rolloffFactor = 1.3;
    ch.panner.maxDistance = 80;
    ch.analyser = ctx.createAnalyser();
    ch.analyser.fftSize = 512;
    ch.data = new Float32Array(ch.analyser.fftSize);
    ch.gain.connect(ch.panner);
    ch.panner.connect(outNode(ctx));
    ch.gain.connect(ch.analyser);
  }

  function setPannerPos(p, x, y, z) {
    if (p.positionX) {
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
    } else p.setPosition(x, y, z);
  }

  /** Free channel, else the least important / oldest one. Story lines outrank everything. */
  function takeChannel(prio) {
    let best = null;
    for (const ch of chans) if (!ch.src && !ch.live) return ch;
    for (const ch of chans) {
      if (ch.prio > prio) continue;
      if (
        !best ||
        ch.prio < best.prio ||
        (ch.prio === best.prio && ch.t0 < best.t0)
      )
        best = ch;
    }
    if (best) stopChannel(best);
    return best;
  }

  function stopChannel(ch, fade = 0.06) {
    if (ch.src) {
      const ctx = ch.ctx;
      try {
        ch.gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
        ch.src.stop(ctx.currentTime + fade);
      } catch (e) {
        /* already stopped */
      }
      ch.src.onended = null;
      ch.src = null;
    }
    if (ch.live) ch.live.stopped = true;
    ch.live = null;
    releasePed(ch);
  }

  function releasePed(ch) {
    if (ch.ped) {
      ch.ped.voiceOn = false;
      ch.ped.voiceAmp = 0;
      if (ch.ped._voiceCh === ch) ch.ped._voiceCh = null;
    }
    ch.ped = null;
    ch.bone = null;
  }

  function headBone(ped) {
    try {
      return ped?.char?.getBone?.('Head') || null;
    } catch (e) {
      return null;
    }
  }

  const _v = new THREE.Vector3();
  function speakerPos(ch, out) {
    const ped = ch.ped;
    if (ch.bone) {
      ch.bone.getWorldPosition(out);
      return out;
    }
    const p = ped?.pos || ped?.position || ped?.root?.position;
    if (!p) return null;
    out.set(p.x, (p.y || 0) + (ped.look?.height || 1.7) * 0.93, p.z);
    return out;
  }

  function distToListener(ped) {
    const cam = opts.camera || game.camera;
    const p = ped?.pos || ped?.position || ped?.root?.position;
    if (!cam || !p) return 0;
    return Math.hypot(p.x - cam.position.x, p.z - cam.position.z);
  }

  /** Plays one clip. ped null = non-positional (story). Returns the channel or null. */
  async function playClip(key, row, ped, prio) {
    const ctx = audioCtx();
    if (!ctx || ctx.state !== 'running') return null;
    const buf = await getBuffer(key, row.id);
    if (!buf) return null;
    const ch = takeChannel(prio);
    if (!ch) return null;
    wire(ch, ctx);
    if (ped?._voiceCh) stopChannel(ped._voiceCh);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ch.gain);
    ch.gain.gain.cancelScheduledValues(ctx.currentTime);
    ch.gain.gain.setValueAtTime(1, ctx.currentTime);
    ch.positional = !!ped;
    ch.panner.panningModel = ped ? 'HRTF' : 'equalpower';
    ch.panner.distanceModel = ped ? 'inverse' : 'linear';
    ch.panner.rolloffFactor = ped ? 1.3 : 0;
    ch.src = src;
    ch.prio = prio;
    ch.t0 = now();
    ch.until = ch.t0 + buf.duration;
    ch.ped = ped || null;
    ch.bone = ped ? headBone(ped) : null;
    ch.px = 1e9;
    if (ped) {
      ped._voiceCh = ch;
      ped.voiceOn = true;
      ped.speakT = Math.max(ped.speakT || 0, buf.duration + 0.15);
    }
    placeChannel(ch);
    src.onended = () => {
      if (ch.src === src) {
        ch.src = null;
        releasePed(ch);
      }
    };
    src.start();
    S.played++;
    return ch;
  }

  function placeChannel(ch) {
    if (!ch.positional) {
      const cam = opts.camera || game.camera;
      if (cam)
        setPannerPos(ch.panner, cam.position.x, cam.position.y, cam.position.z);
      return;
    }
    if (!speakerPos(ch, _v)) return;
    // AudioParam writes cost more than the check: only move the panner when the head moved (1 cm)
    const dx = _v.x - ch.px;
    const dy = _v.y - ch.py;
    const dz = _v.z - ch.pz;
    if (dx * dx + dy * dy + dz * dz < 1e-4) return;
    ch.px = _v.x;
    ch.py = _v.y;
    ch.pz = _v.z;
    setPannerPos(ch.panner, ch.px, ch.py, ch.pz);
  }

  // ---------------------------------------------------------------- picking

  function voiceKeyFor(ped, groupOverride) {
    const id = ped?.identity || ped || {};
    let zone = '';
    let district = '';
    const p = ped?.pos || ped?.position;
    if (p && game.city) {
      try {
        zone = game.city.zoneAt?.(p.x, p.z) || '';
        district = game.city.districtAt?.(p.x, p.z) || '';
      } catch (e) {
        /* */
      }
    }
    const group =
      groupOverride || groupFor(id, { zone, district, role: ped?.role });
    const gender = genderFor(id);
    const g = S.manifest?.groups?.[group];
    if (!g) return null;
    return g[gender] || g.m || g.f || null;
  }

  function contextTokens() {
    const set = new Set();
    const h = game.time?.hour ?? game.timeOfDay;
    if (Number.isFinite(h)) {
      if (h < 6) set.add('latenight');
      else if (h < 8) set.add('dawn');
      else if (h < 11.5) set.add('morning');
      else if (h < 13.5) set.add('noon');
      else if (h < 17.5) set.add('afternoon');
      else if (h < 20.5) set.add('evening');
      else set.add('night');
    }
    const W = game.weather;
    if (W) {
      if (W.kind) set.add(String(W.kind));
      if ((W.rain || 0) > 0.3) set.add('rain');
      if ((W.storm || 0) > 0.3) set.add('storm');
    }
    return set;
  }

  /** Next unplayed line of a voice + situations (several situations are pooled, e.g. talk replies + bank lines). */
  function pickRow(key, situations, tokens) {
    const idx = indexNow(key);
    if (!idx) return null;
    const deckKey = key + '|' + situations.join('+');
    let deck = S.decks.get(deckKey);
    if (!deck) {
      const items = [];
      for (const s of situations)
        for (const r of idx.bySit.get(s) || []) items.push(r);
      if (!items.length) return null;
      deck = new Deck(items);
      S.decks.set(deckKey, deck);
      prefetchDeck(key, deck);
    }
    const row = deck.next((r) => !r.w || fitsWhen(r.w, tokens));
    prefetchDeck(key, deck);
    return row;
  }

  function fitsWhen(w, tokens) {
    if (!tokens) return false;
    for (const t of w.split(' ')) if (!tokens.has(t)) return false;
    return true;
  }

  function prefetchDeck(key, deck) {
    for (const r of deck.peek(2)) fetchBytes(key, r.id);
  }

  function canStartAmbient(ped, force) {
    const t = now();
    if (!force && t - S.lastGlobal < GLOBAL_GAP_S) return false;
    if (!force && ped && ped._voiceT && t - ped._voiceT < PED_COOLDOWN_S)
      return false;
    return true;
  }

  function result(row, ped, play) {
    const ms = Math.round(row.d * 1000) + 350;
    if (ped) ped._voiceT = now();
    S.lastGlobal = now();
    return { text: row.t, ms, id: row.id, play };
  }

  // ---------------------------------------------------------------- public API

  /** Ambient line for a person (lines.js situation names or bank names). Plays it; returns { text, ms } or null. */
  function ambient(ped, situation, ctx = {}) {
    if (!S.manifest || !ped) return null;
    if (game.story?.cutscenes?.active && !ctx.force) return null;
    if (!canStartAmbient(ped, ctx.force)) return null;
    const s = GAME_SITUATION[situation] || situation;
    const key = voiceKeyFor(ped, ctx.group);
    if (!key) return null;
    const row = pickRow(key, [s], contextTokens());
    if (!row) {
      S.misses++;
      return null;
    }
    const near = distToListener(ped) <= (ctx.far ? HEAR_M * 1.4 : HEAR_M);
    const play = near ? playClip(key, row, ped, ctx.force ? 2 : 1) : null;
    return result(row, ped, play);
  }

  /** Talk-wheel reply: talk.js topic (greet, compliment, insult, area, bye, threatBrave...) and mood tier. */
  function reply(ped, topic, tier = 'neutral') {
    if (!S.manifest || !ped) return null;
    const key = voiceKeyFor(ped);
    if (!key) return null;
    const pools = [`talk-${topic}-${tier}`];
    const bank = GAME_SITUATION[topic];
    // the big bank has no mood tiers: use it for neutral and warm replies only
    if (bank && tier !== 'cold') pools.push(bank);
    const row = pickRow(key, pools, contextTokens());
    if (!row) return null;
    return result(row, ped, playClip(key, row, ped, 2));
  }

  /** Story subtitle: plays the recording of `who` saying `text`. Returns { ms } so the subtitle lasts as long. */
  function story(who, text) {
    if (!who || !text) return null;
    const hit = S.storyIdx.get(`${normText(who)}|${normText(text)}`);
    if (!hit) return null;
    // a new story line cuts the previous one (dialogue lines do not overlap)
    for (const ch of chans)
      if (ch.prio >= 3 && (ch.src || ch.live)) stopChannel(ch, 0.08);
    const play = playClip(hit.voice, hit.row, null, 3);
    return { ms: Math.round(hit.row.d * 1000) + 300, id: hit.row.id, play };
  }

  /** The length in seconds of the recording of `who` saying `text`, or null (cutscene.js spaces lines with it). */
  function storyLen(who, text) {
    if (!who || !text) return null;
    const hit = S.storyIdx.get(`${normText(who)}|${normText(text)}`);
    return hit ? hit.row.d : null;
  }

  /**
   * The story loading screen (src/story/storyLoad.js): fetch the recorded story lines of these missions ahead of time
   * (bytes only; decoding waits for the line). Resolves with the number of clips fetched.
   */
  async function prefetchStory(missionIds) {
    await ready;
    const want = new Set(missionIds || []);
    const jobs = [];
    for (const hit of S.storyIdx.values()) {
      if (!want.has(hit.row.s)) continue;
      jobs.push(fetchBytes(hit.voice, hit.row.id));
    }
    const got = await Promise.all(jobs);
    return got.filter(Boolean).length;
  }

  /** Instant filler while a live reply is being written ("Hm.", "Look..."). */
  function fill(ped, groupOverride) {
    if (!S.manifest || !ped) return null;
    const key = voiceKeyFor(ped, groupOverride);
    if (!key) return null;
    const row = pickRow(key, ['filler'], null);
    if (!row) return null;
    return result(row, ped, playClip(key, row, ped, 2));
  }

  /**
   * Live audio at a ped: push 16-bit little-endian mono PCM chunks as they arrive (smart mode). Chunks are scheduled
   * back to back; a chunk may end mid-sample (the odd byte is carried over).
   */
  function stream(ped, sampleRate = 44100) {
    const ctx = audioCtx();
    const st = {
      stopped: false,
      at: 0,
      carry: null,
      ended: false,
      queued: 0,
      done: null,
    };
    st.done = new Promise((res) => (st.resolve = res));
    if (!ctx) {
      st.resolve();
      return { push() {}, end() {}, stop() {}, done: st.done };
    }
    const ch = takeChannel(2);
    if (!ch) {
      st.resolve();
      return { push() {}, end() {}, stop() {}, done: st.done };
    }
    wire(ch, ctx);
    if (ped?._voiceCh && ped._voiceCh !== ch) stopChannel(ped._voiceCh);
    ch.live = st;
    ch.prio = 2;
    ch.positional = !!ped;
    ch.panner.panningModel = ped ? 'HRTF' : 'equalpower';
    ch.panner.distanceModel = 'inverse';
    ch.panner.rolloffFactor = ped ? 1.3 : 0;
    ch.gain.gain.cancelScheduledValues(ctx.currentTime);
    ch.gain.gain.setValueAtTime(1, ctx.currentTime);
    ch.ped = ped || null;
    ch.bone = ped ? headBone(ped) : null;
    ch.px = 1e9;
    ch.t0 = now();
    if (ped) {
      ped._voiceCh = ch;
      ped.voiceOn = true;
    }
    placeChannel(ch);
    const finishIfDone = () => {
      if (st.ended && st.queued === 0) {
        if (ch.live === st) {
          ch.live = null;
          releasePed(ch);
        }
        st.resolve();
      }
    };
    return {
      done: st.done,
      push(chunk) {
        if (st.stopped) return;
        let bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        if (st.carry) {
          const joined = new Uint8Array(st.carry.length + bytes.length);
          joined.set(st.carry);
          joined.set(bytes, st.carry.length);
          bytes = joined;
          st.carry = null;
        }
        const n = bytes.length >> 1;
        if (bytes.length & 1) st.carry = bytes.slice(bytes.length - 1);
        if (!n) return;
        const buf = ctx.createBuffer(1, n, sampleRate);
        const data = buf.getChannelData(0);
        const view = new DataView(bytes.buffer, bytes.byteOffset, n * 2);
        for (let i = 0; i < n; i++)
          data[i] = view.getInt16(i * 2, true) / 32768;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ch.gain);
        // a little lead on the first chunk so network jitter does not cause gaps
        const t = Math.max(ctx.currentTime + (st.at ? 0.01 : 0.06), st.at);
        src.start(t);
        st.at = t + buf.duration;
        st.queued++;
        if (ped)
          ped.speakT = Math.max(ped.speakT || 0, st.at - ctx.currentTime + 0.1);
        src.onended = () => {
          st.queued--;
          finishIfDone();
        };
      },
      end() {
        st.ended = true;
        finishIfDone();
      },
      stop() {
        if (ch.live === st) stopChannel(ch);
        st.stopped = true;
        st.resolve();
      },
    };
  }

  /** Plays one specific line of a voice (tools, tests, scripted moments). */
  async function playId(ped, key, id) {
    const idx = await loadIndex(key);
    const row = idx?.rows.find((r) => r.id === id);
    if (!row) return null;
    return playClip(key, row, ped, 2);
  }

  /** Fetch the next lines of the groups heard in the current zone (called on zone changes). */
  function prewarm(groups) {
    if (!S.manifest) return;
    for (const group of groups) {
      for (const gender of ['m', 'f']) {
        const key = S.manifest.groups?.[group]?.[gender];
        if (!key) continue;
        loadIndex(key).then((idx) => {
          if (!idx) return;
          for (const s of HOT) {
            const rows = idx.bySit.get(s);
            if (!rows) continue;
            const deckKey = key + '|' + s;
            if (!S.decks.has(deckKey)) S.decks.set(deckKey, new Deck(rows));
            prefetchDeck(key, S.decks.get(deckKey));
          }
        });
      }
    }
  }

  function prewarmHere() {
    const p = game.player?.position;
    let zone = 'residential';
    if (p && game.city?.zoneAt) {
      try {
        zone = game.city.zoneAt(p.x, p.z) || zone;
      } catch (e) {
        /* */
      }
    }
    S.zone = zone;
    prewarm([...(ZONE_GROUPS[zone] || ZONE_GROUPS.residential), 'cop']);
  }

  // listens to the existing ambient lines (people.v2.js emits 'pedLine'): voices a legacy line by its exact text
  game.on?.('pedLine', (e) => {
    const ped = e?.ped;
    if (!ped || !S.manifest || ped.voiceOn) return;
    if (ped._voiceT && now() - ped._voiceT < 0.5) return; // the ambient() hook already voiced it
    const key = voiceKeyFor(ped);
    const idx = key && indexNow(key);
    const row = idx?.byText.get(normText(e.text));
    if (!row || distToListener(ped) > HEAR_M) return;
    ped._voiceT = now();
    playClip(key, row, ped, 1);
  });

  // ---------------------------------------------------------------- per frame (no allocations)

  function update(dt) {
    for (let i = 0; i < CHANNELS; i++) {
      const ch = chans[i];
      if (!ch.src && !ch.live) continue;
      placeChannel(ch);
      // mouth: RMS of what this channel plays right now, smoothed
      ch.analyser.getFloatTimeDomainData(ch.data);
      let sum = 0;
      const d = ch.data;
      for (let k = 0; k < d.length; k++) sum += d[k] * d[k];
      const rms = Math.sqrt(sum / d.length);
      const target = rms * 5 > 1 ? 1 : rms * 5;
      ch.amp += (target - ch.amp) * (target > ch.amp ? 0.6 : 0.25);
      if (ch.ped) ch.ped.voiceAmp = ch.amp;
    }
    // zone changes: prewarm the voices heard there (checked twice a second)
    S.zoneT -= dt;
    if (
      S.zoneT <= 0 &&
      S.manifest &&
      game.player?.position &&
      game.city?.zoneAt
    ) {
      S.zoneT = 0.5;
      const p = game.player.position;
      let z = S.zone;
      try {
        z = game.city.zoneAt(p.x, p.z) || S.zone;
      } catch (e) {
        /* */
      }
      if (z !== S.zone) prewarmHere();
    }
  }

  function stopAll() {
    for (const ch of chans) stopChannel(ch, 0.03);
  }

  function stats() {
    let active = 0;
    for (const ch of chans) if (ch.src || ch.live) active++;
    return {
      bank: S.base,
      placeholder: !!S.manifest?.placeholder,
      clips: S.manifest?.clips || 0,
      voices: Object.keys(S.manifest?.voices || {}).length,
      indexes: [...S.indexes.values()].filter((x) => !x.then).length,
      decoded: S.decoded.size,
      bytes: S.bytes.size,
      decks: S.decks.size,
      played: S.played,
      misses: S.misses,
      active,
    };
  }

  /** Voice key and ref for live TTS of a ped (smart mode). */
  function liveVoice(ped, groupOverride) {
    const key = voiceKeyFor(ped, groupOverride);
    const who = ped?.storyName;
    const storyKey = who && S.manifest?.story?.[who];
    const k = storyKey || key;
    return { key: k, ref: S.manifest?.refs?.[k] || null };
  }

  return {
    ready,
    ambient,
    reply,
    story,
    storyLen,
    prefetchStory,
    fill,
    stream,
    playId,
    loadIndex,
    prewarm,
    prewarmHere,
    update,
    stopAll,
    stats,
    liveVoice,
    voiceKeyFor,
    slug,
    get manifest() {
      return S.manifest;
    },
    _channels: chans,
  };
}

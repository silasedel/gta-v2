// Southline voice bank: shared pure logic (no DOM, no three.js). Used by the runtime (src/audio/voice.v2.js once it is
// switched on), by the generator (tools/v2/voice/generate.mjs) and by the node tests, so ids and picks agree everywhere.
//
// Line ids are content hashes: `<situation>_<hash of the spoken text>`. The same text keeps the same id (and the same
// recording) forever; editing a line makes a new id, which is right because it needs a new recording.

// ---------------------------------------------------------------- text helpers

/** FNV-1a 32-bit hash of a string, as 7 base-36 characters. */
export function hash7(s) {
  let h = 2166136261 >>> 0;
  const str = String(s);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

/** Removes Fish Audio inline tags like "[whispering]" from a line (subtitles never show them). */
export function stripTags(text) {
  return String(text)
    .replace(/\[[^\]]*\]\s*/g, '')
    .trim();
}

/** Matching key for a spoken line: lower case, typographic quotes folded, punctuation and tags dropped. */
export function normText(text) {
  return stripTags(text)
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Stable id of an ambient / cop / shop / talk line. */
export function lineId(situation, text) {
  const s = String(situation).replace(/[^a-zA-Z0-9]+/g, '-');
  return `${s}_${hash7(normText(text))}`;
}

/** Stable id of a story line: who + text (the same words from two characters are two recordings). */
export function storyId(mission, who, text) {
  const m = String(mission)
    .replace(/^intro2\./, '')
    .replace(/[^a-zA-Z0-9]+/g, '-');
  return `${m}_${hash7(normText(who) + '|' + normText(text))}`;
}

/** File-system-safe key of a story character ("Ms. Harlow" -> "ms-harlow"). */
export function slug(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// ---------------------------------------------------------------- who sounds like what

// identity.voice (src/npc/identity.js) -> voice group of the bank
export const VOICE_TO_GROUP = {
  warm: 'local',
  kreyol: 'local',
  kid: 'local',
  drunk: 'local',
  tourist: 'tourist',
  elder_cuban: 'elder',
  gruff: 'street',
  tough: 'street',
  hustler: 'street',
  anxious: 'nervous',
  chill: 'beach',
  bro: 'beach',
  artsy: 'beach',
  flirty: 'beach',
  influencer: 'beach',
  worker: 'rural',
  pro: 'business',
  snob: 'business',
};

// voices that sound rural when the person lives out in the Glades / Keys / farm country
const RURAL_ZONES = new Set(['rural', 'wilderness']);
const RURALIZE = new Set([
  'warm',
  'gruff',
  'tough',
  'chill',
  'worker',
  'drunk',
  'bro',
]);

/** Ambient groups the runtime picks from (cop and shop are chosen by role, not by identity.voice). */
export const GROUPS = [
  'local',
  'elder',
  'nervous',
  'business',
  'tourist',
  'beach',
  'rural',
  'street',
  'cop',
  'shop',
];

/**
 * Voice group for a person. identity: { voice, gender, job? }, opts: { zone?, district?, role? }.
 * Police and shop staff are chosen by role; everyone else by identity.voice, ruralized out of town.
 */
export function groupFor(identity, opts = {}) {
  const role = opts.role || identity?.role || '';
  const job = identity?.jobKey || '';
  if (role === 'police' || role === 'cop' || job === 'police') return 'cop';
  if (role === 'shop' || role === 'clerk' || opts.atCounter) return 'shop';
  const v = identity?.voice || 'warm';
  const zone = opts.zone || '';
  const district = String(opts.district || '').toLowerCase();
  const outOfTown =
    RURAL_ZONES.has(zone) ||
    /glades|okeechobee|clewiston|key largo|marathon|homestead/.test(district);
  if (outOfTown && RURALIZE.has(v)) return 'rural';
  return VOICE_TO_GROUP[v] || 'local';
}

/** 'm' | 'f' for a person (anything else gets a stable pick from the seed). */
export function genderFor(identity) {
  const g = identity?.gender;
  if (g === 'm' || g === 'f') return g;
  return ((identity?.seed ?? 1) & 1) === 0 ? 'm' : 'f';
}

// game situations (src/npc/lines.js SITUATIONS, talk.js topics, events) -> bank situations
export const GAME_SITUATION = {
  greet: 'greet',
  bumped: 'bumped',
  honked: 'honked',
  weapon: 'gun',
  crash: 'crash',
  gunfire: 'gunfire',
  rain: 'rain',
  heat: 'heat',
  carPraise: 'complimented',
  carInsult: 'insulted',
  chat: 'chat',
  compliment: 'complimented',
  insult: 'insulted',
  area: 'area',
  bye: 'bye',
  threatBrave: 'gun',
  threatTimid: 'gun',
  nearmiss: 'nearmiss',
  carjacked: 'carjacked',
  hit: 'hit',
  police: 'police',
  stare: 'stare',
  phone: 'phone',
  morning: 'morning',
  night: 'night',
};

// ---------------------------------------------------------------- picking without repeats

/**
 * A shuffled deck per (voice, situation): every line plays once before any line repeats, and after a reshuffle the
 * lines heard most recently are kept away from the top. Deterministic with a seed (tests), Math.random otherwise.
 */
export class Deck {
  constructor(items, seed = 0) {
    this.items = items;
    this.order = [];
    this.pos = 0;
    this.recent = [];
    this.seed = seed >>> 0 || (Math.random() * 4294967295) >>> 0 || 1;
    this.reshuffle();
  }

  rand() {
    // xorshift32: no allocations, good enough for shuffling
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x >>> 0;
    return this.seed / 4294967296;
  }

  reshuffle() {
    const n = this.items.length;
    this.order.length = n;
    for (let i = 0; i < n; i++) this.order[i] = i;
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      const t = this.order[i];
      this.order[i] = this.order[j];
      this.order[j] = t;
    }
    // keep the last few heard lines out of the first slots of the new round
    const guard = Math.min(this.recent.length, Math.floor(n / 2));
    for (let k = 0; k < guard; k++) {
      const idx = this.order.indexOf(this.recent[this.recent.length - 1 - k]);
      if (idx >= 0 && idx < guard) {
        const swap = n - 1 - k;
        const t = this.order[idx];
        this.order[idx] = this.order[swap];
        this.order[swap] = t;
      }
    }
    this.pos = 0;
  }

  /** The next n items without taking them (for prefetching). */
  peek(n) {
    const out = [];
    for (let k = 0; k < n && k < this.items.length; k++) {
      const p = this.pos + k;
      if (p < this.order.length) out.push(this.items[this.order[p]]);
    }
    return out;
  }

  /** Takes the next item, optionally the first that passes `ok` within the next few. */
  next(ok) {
    if (!this.items.length) return null;
    if (this.pos >= this.order.length) this.reshuffle();
    let p = this.pos;
    if (ok) {
      const end = Math.min(this.order.length, this.pos + 6);
      for (let q = this.pos; q < end; q++) {
        if (ok(this.items[this.order[q]])) {
          p = q;
          break;
        }
      }
      if (p !== this.pos) {
        const t = this.order[p];
        this.order[p] = this.order[this.pos];
        this.order[this.pos] = t;
      }
    }
    const idx = this.order[this.pos++];
    this.recent.push(idx);
    if (this.recent.length > 8) this.recent.shift();
    return this.items[idx];
  }
}

// ---------------------------------------------------------------- reading the line scripts

/** A line row in a script: "text" or { t, g?, when? } -> { t, g, when }. */
export function readLine(row) {
  if (typeof row === 'string') return { t: row, g: '', when: '' };
  return { t: String(row.t || ''), g: row.g || '', when: row.when || '' };
}

/** Does a line fit the context? when-tokens must all be present in ctx.tokens (a Set). */
export function lineFits(line, gender, tokens) {
  if (line.g && gender && line.g !== gender) return false;
  if (!line.w) return true;
  if (!tokens) return false;
  const parts = line.w.split(' ');
  for (let i = 0; i < parts.length; i++)
    if (!tokens.has(parts[i])) return false;
  return true;
}

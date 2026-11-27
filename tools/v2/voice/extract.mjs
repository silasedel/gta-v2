#!/usr/bin/env node
// Pulls the lines the game already speaks out of the source into the voice scripts (tools/v2/voice/lines/):
//   story.intro2.json  every subtitled story line of the intro missions (cutscene `lines: [{ who, text }]` and
//                      `ctx.say(who, text)`), speaker names resolved through the mission constants
//   legacy.bank.json   the ambient bank of src/npc/lines.js (lines without {slots}), so today's bubbles get a voice
//   talk.json          the talk-wheel replies of src/npc/talk.js (core lines, per topic and mood tier)
// Re-run after story edits: ids are content hashes, so unchanged lines keep their recordings.
// Usage: node tools/v2/voice/extract.mjs [--check]   (--check: print counts, write nothing)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const OUT = path.join(HERE, 'lines');
const CHECK = process.argv.includes('--check');

// the library moves to src/audio when the voice system is switched on (tools/v2/voice/INTEGRATE.md)
const libPath = fs.existsSync(path.join(ROOT, 'src/audio/voiceLib.js'))
  ? path.join(ROOT, 'src/audio/voiceLib.js')
  : path.join(HERE, 'integration/voiceLib.js');
const lib = await import(pathToFileURL(libPath).href);

// ---------------------------------------------------------------- tiny JS literal scanner

/** Reads a JS string literal ('..', "..", `..`) starting at src[i]. Returns { value, end } or null. */
function readString(src, i, consts) {
  const q = src[i];
  if (q !== "'" && q !== '"' && q !== '`') return null;
  let out = '';
  let j = i + 1;
  while (j < src.length && src[j] !== q) {
    if (src[j] === '\\') {
      const n = src[j + 1];
      out += n === 'n' ? '\n' : n;
      j += 2;
      continue;
    }
    if (q === '`' && src[j] === '$' && src[j + 1] === '{') {
      const close = src.indexOf('}', j);
      const expr = src.slice(j + 2, close).trim();
      if (!(expr in consts))
        return { value: null, end: close + 1, unresolved: expr };
      out += consts[expr];
      j = close + 1;
      continue;
    }
    out += src[j];
    j++;
  }
  return { value: out, end: j + 1 };
}

/** Splits a call's argument list at top-level commas, starting right after "(". */
function readArgs(src, i) {
  const args = [];
  let depth = 0;
  let start = i;
  let j = i;
  while (j < src.length) {
    const c = src[j];
    if (c === "'" || c === '"' || c === '`') {
      j = readString(
        src,
        j,
        new Proxy({}, { has: () => true, get: () => '' }),
      ).end;
      continue;
    }
    if (c === '(' || c === '[' || c === '{') depth++;
    if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) {
        args.push(src.slice(start, j).trim());
        return args;
      }
      depth--;
    }
    if (c === ',' && depth === 0) {
      args.push(src.slice(start, j).trim());
      start = j + 1;
    }
    j++;
  }
  return args;
}

/** Every string literal inside an expression (a ternary gives two lines). */
function stringsIn(expr, consts) {
  const out = [];
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (c === "'" || c === '"' || c === '`') {
      const s = readString(expr, i, consts);
      if (s.value) out.push(s.value);
      i = s.end - 1;
    }
  }
  return out;
}

/** Resolves a speaker expression: a literal, a known constant, or OBJ.name. */
function resolveWho(expr, consts) {
  const e = expr.trim();
  const lit = stringsIn(e, consts);
  if (lit.length === 1 && /^['"`]/.test(e)) return lit[0];
  if (e in consts) return consts[e];
  return null;
}

// ---------------------------------------------------------------- story lines

function storyConstants() {
  const consts = {};
  const files = [
    ...fs
      .readdirSync(path.join(ROOT, 'src/story/missions/lib'))
      .map((f) => `src/story/missions/lib/${f}`),
    ...fs
      .readdirSync(path.join(ROOT, 'src/story/sets'))
      .map((f) => `src/story/sets/${f}`),
  ].filter((f) => f.endsWith('.js'));
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of src.matchAll(
      /(?:export )?const ([A-Z_0-9]+) = (['"`])([^'"`\n]*)\2;/g,
    ))
      consts[m[1]] = m[3];
    for (const m of src.matchAll(
      /(?:export )?const ([A-Z_0-9]+) = \{[^}\n]*\bname: (['"])([^'"]+)\2/g,
    ))
      consts[m[1] + '.name'] = m[3];
  }
  return consts;
}

function extractStory() {
  const base = storyConstants();
  const dir = path.join(ROOT, 'src/story/missions');
  const lines = [];
  const unresolved = [];
  for (const f of fs
    .readdirSync(dir)
    .filter((x) => /^intro2\..*\.js$/.test(x))
    .sort()) {
    const mission = f.replace(/\.js$/, '');
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const consts = { ...base };
    for (const m of src.matchAll(/const ([A-Z_0-9]+) = ([A-Z_0-9]+)\.name;/g))
      if (base[m[2] + '.name']) consts[m[1]] = base[m[2] + '.name'];
    for (const m of src.matchAll(/const ([A-Z_0-9]+) = (['"])([^'"\n]*)\2;/g))
      consts[m[1]] = m[3];
    const add = (who, text, at) => {
      if (!who || !text || !text.trim()) return;
      const t = text.trim();
      if (
        lines.some((l) => l.mission === mission && l.who === who && l.t === t)
      )
        return;
      lines.push({ id: lib.storyId(mission, who, t), mission, who, t, at });
    };
    // cutscene / table entries: { who: X, text: Y } or { who: 'p197', name: 'Keisha', text: Y }
    for (const m of src.matchAll(/\bwho:\s*/g)) {
      const at = src.lastIndexOf('{', m.index);
      const obj = '{' + readArgs(src, at + 1).join(',') + '}';
      const textAt = obj.search(/\btext:\s*/);
      if (textAt < 0) continue;
      const nameM = obj.match(/\bname:\s*(['"])([^'"]+)\1/);
      const whoExpr = obj.slice(obj.search(/\bwho:\s*/) + 4).split(/,|\n/)[0];
      const who = nameM ? nameM[2] : resolveWho(whoExpr, consts);
      const textExpr = obj.slice(textAt + 5).replace(/^\s*/, '');
      const s = readString(textExpr, 0, consts);
      if (!s || s.value === null) {
        unresolved.push(`${f}: ${obj.replace(/\s+/g, ' ').slice(0, 80)}`);
        continue;
      }
      if (!who) {
        unresolved.push(`${f}: who ${whoExpr.trim()}`);
        continue;
      }
      const atM = obj.match(/\bat:\s*([0-9.]+)/);
      add(who, s.value, atM ? +atM[1] : null);
    }
    // ctx.say(who, text, ms) and subtitle(who, text, ms)
    for (const m of src.matchAll(/\b(?:ctx\.say|subtitle)\(/g)) {
      const args = readArgs(src, m.index + m[0].length);
      if (args.length < 2) continue;
      const who = resolveWho(args[0], consts);
      const texts = stringsIn(args[1], consts);
      if (!who) {
        if (texts.length && !/^c\.name$/.test(args[0]))
          unresolved.push(`${f}: say(${args[0]})`);
        continue;
      }
      for (const t of texts) add(who, t, null);
    }
  }
  return { lines, unresolved };
}

// ---------------------------------------------------------------- existing ambient bank and talk replies

async function extractLegacy() {
  const mod = await import(
    pathToFileURL(path.join(ROOT, 'src/npc/lines.js')).href
  );
  // BANK is not exported; parse it from the source (strings joined by '|')
  const src = fs.readFileSync(path.join(ROOT, 'src/npc/lines.js'), 'utf8');
  const start = src.indexOf('const BANK = {');
  const end = src.indexOf('\n};', start);
  const BANK = Function(
    `"use strict"; return (${src.slice(start + 13, end + 2)});`,
  )();
  // which voice groups each legacy group can be heard in (VOICE_GROUP voice -> legacy group, voice -> bank group)
  const reach = {};
  for (const [voice, legacy] of Object.entries(mod.VOICE_GROUP)) {
    const set = (reach[legacy] ||= new Set());
    set.add(lib.groupFor({ voice }, {}));
    set.add(lib.groupFor({ voice }, { zone: 'rural' }));
  }
  const banks = {};
  let n = 0;
  for (const [g, sits] of Object.entries(BANK)) {
    const situations = {};
    for (const [s, joined] of Object.entries(sits)) {
      const rows = joined.split('|').filter((t) => !/\{\w+\}/.test(t));
      if (rows.length) situations[s] = rows;
      n += rows.length;
    }
    banks[g] = { groups: [...(reach[g] || ['local'])].sort(), situations };
  }
  return { banks, n };
}

function extractTalk() {
  const src = fs.readFileSync(path.join(ROOT, 'src/npc/talk.js'), 'utf8');
  const start = src.indexOf('const R = {');
  const end = src.indexOf('\n};', start);
  const R = Function(
    `"use strict"; return (${src.slice(start + 10, end + 2)});`,
  )();
  const situations = {};
  let n = 0;
  for (const [topic, tiers] of Object.entries(R)) {
    for (const [tier, rows] of Object.entries(tiers)) {
      const ok = rows.filter((t) => !/\{\w+\}/.test(t));
      if (ok.length) situations[`talk-${topic}-${tier}`] = ok;
      n += ok.length;
    }
  }
  return { situations, n };
}

// ---------------------------------------------------------------- write

const story = extractStory();
const legacy = await extractLegacy();
const talk = extractTalk();

const whoCount = {};
for (const l of story.lines) whoCount[l.who] = (whoCount[l.who] || 0) + 1;
console.log(
  `story lines: ${story.lines.length}  speakers: ${JSON.stringify(whoCount)}`,
);
if (story.unresolved.length)
  console.log('unresolved (skipped):\n  ' + story.unresolved.join('\n  '));
console.log(`legacy bank lines: ${legacy.n}   talk replies: ${talk.n}`);

if (!CHECK) {
  const write = (name, obj) =>
    fs.writeFileSync(path.join(OUT, name), JSON.stringify(obj, null, 2) + '\n');
  write('story.intro2.json', {
    group: 'story',
    from: 'src/story/missions/intro2.*.js (generated by tools/v2/voice/extract.mjs; do not edit by hand)',
    lines: story.lines.map(({ id, mission, who, t }) => ({
      id,
      mission,
      who,
      t,
    })),
  });
  write('legacy.bank.json', {
    group: 'legacy',
    from: 'src/npc/lines.js BANK (generated by tools/v2/voice/extract.mjs; lines with {slots} are left out)',
    banks: legacy.banks,
  });
  write('talk.json', {
    group: 'talk',
    from: 'src/npc/talk.js R (generated by tools/v2/voice/extract.mjs; core replies, spoken in every group voice)',
    situations: talk.situations,
  });
  console.log(
    'wrote lines/story.intro2.json, lines/legacy.bank.json, lines/talk.json',
  );
}

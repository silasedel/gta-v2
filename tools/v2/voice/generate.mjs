#!/usr/bin/env node
// Southline voice bank generator: turns the line scripts (tools/v2/voice/lines/*.json) into loudness-normalized voice
// clips with the Fish Audio TTS REST API (POST https://api.fish.audio/v1/tts), one voice per group / character from
// tools/v2/voice/cast.json. Resumable: clips already on disk are skipped, so it can be stopped and restarted any time.
//
// Output (what the runtime reads):
//   public/assets/audio/voice/manifest.json          groups -> voice keys, story characters -> voice keys, totals
//   public/assets/audio/voice/<voice>/index.json      [{ id, s, t, d, w?, who? }]  (s situation, t text, d seconds)
//   public/assets/audio/voice/<voice>/<id>.ogg        Opus 32 kbps mono, -18 LUFS, silence trimmed (or .mp3)
//
// Usage:
//   node tools/v2/voice/generate.mjs --dry                 count lines, characters and the estimated price
//   node tools/v2/voice/generate.mjs                       generate everything (needs the Fish Audio key)
//   node tools/v2/voice/generate.mjs --only story          only the story characters (or a group: --only cop,rural-f)
//   node tools/v2/voice/generate.mjs --limit 200           stop after 200 new clips (a short run for the camera)
//   node tools/v2/voice/generate.mjs --sit filler,greet    only these situations (smart-mode fillers first, say)
//   node tools/v2/voice/generate.mjs --engine say          macOS `say` dev placeholders -> public/assets/audio/voice_dev/
// Options: --concurrency N (default 4; Fish Audio's starter tier allows 5 at once), --model s2.1-pro, --format ogg|mp3,
//          --out <dir>, --force (redo existing clips), --seed N (random order for --limit samples), --plain (no live UI).
//
// The key is read from FISH_API_KEY or ~/.config/southline/fish_audio_key (outside the repo). It is never printed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const LINES = path.join(HERE, 'lines');
const KEY_FILE = path.join(os.homedir(), '.config/southline/fish_audio_key');
const TTS_URL = process.env.FISH_TTS_URL || 'https://api.fish.audio/v1/tts';
const PRICE_PER_MILLION_BYTES = 15; // USD, s2.1-pro / s2-pro (docs.fish.audio pricing, Nov 2026)

const lib = await importVoiceLib();

// ---------------------------------------------------------------- options

function parseArgs(argv) {
  const o = {
    dry: false,
    engine: 'fish',
    only: null,
    sit: null,
    limit: Infinity,
    concurrency: 4,
    model: null,
    format: 'ogg',
    out: null,
    force: false,
    seed: 0,
    plain: !process.stdout.isTTY,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--dry') o.dry = true;
    else if (a === '--engine') o.engine = next();
    else if (a === '--only') o.only = next().split(',');
    else if (a === '--sit') o.sit = next().split(',');
    else if (a === '--limit') o.limit = Number(next());
    else if (a === '--concurrency') o.concurrency = Math.max(1, Number(next()));
    else if (a === '--model') o.model = next();
    else if (a === '--format') o.format = next();
    else if (a === '--out') o.out = path.resolve(next());
    else if (a === '--force') o.force = true;
    else if (a === '--seed') o.seed = Number(next());
    else if (a === '--plain') o.plain = true;
    else if (a === '--help' || a === '-h') {
      printHelp();
      process.exit(0);
    } else {
      console.error(`unknown option ${a} (try --help)`);
      process.exit(1);
    }
  }
  if (!['fish', 'say'].includes(o.engine)) fail(`--engine must be fish or say`);
  if (!['ogg', 'mp3'].includes(o.format)) fail(`--format must be ogg or mp3`);
  const dir = o.engine === 'say' ? 'voice_dev' : 'voice';
  o.out ||= path.join(ROOT, 'public/assets/audio', dir);
  return o;
}

function printHelp() {
  const src = fs
    .readFileSync(fileURLToPath(import.meta.url), 'utf8')
    .split('\n');
  console.log(
    src
      .slice(1, 23)
      .map((l) => l.replace(/^\/\/ ?/, ''))
      .join('\n'),
  );
}

function fail(msg, code = 1) {
  console.error(`\n  ${msg}\n`);
  process.exit(code);
}

async function importVoiceLib() {
  // after the integration step the library lives in src/audio; before it, in tools/v2/voice/integration
  const inSrc = path.join(ROOT, 'src/audio/voiceLib.js');
  const inTools = path.join(HERE, 'integration/voiceLib.js');
  return import(pathToFileURL(fs.existsSync(inSrc) ? inSrc : inTools).href);
}

// ---------------------------------------------------------------- jobs from the scripts

const TALK_DELIVERY = {
  greet: '[friendly]',
  compliment: '[pleased]',
  insult: '[offended]',
  area: '[casual]',
  directions: '[helpful]',
  threatBrave: '[defiant]',
  threatTimid: '[scared]',
  bye: '',
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Every clip the cast and scripts describe: { voice, group, gender, ref, say, id, s, t, spoken, w, who }. */
function buildJobs(cast) {
  const sits = readJson(path.join(LINES, '_situations.json'));
  const jobs = [];
  const seen = new Set();
  const voiceOf = (group, g) => cast.groups[group]?.[g];
  const push = (voiceKey, slot, base) => {
    const key = voiceKey + '/' + base.id;
    if (seen.has(key) || !slot) return;
    seen.add(key);
    jobs.push({ voice: voiceKey, ref: slot.ref, say: slot.say, ...base });
  };
  const pushGroupLine = (group, situation, row, delivery) => {
    const line = lib.readLine(row);
    const text = line.t.trim();
    if (!text) return;
    const id = lib.lineId(situation, text);
    const genders = line.g ? [line.g] : ['m', 'f'];
    for (const g of genders) {
      const base = {
        group,
        gender: g,
        id,
        s: situation,
        t: text,
        w: line.when,
        who: '',
      };
      base.spoken = (delivery ? delivery + ' ' : '') + text;
      push(`${group}-${g}`, voiceOf(group, g), base);
    }
  };

  for (const file of fs.readdirSync(LINES).sort()) {
    if (!file.endsWith('.json') || file.startsWith('_')) continue;
    const doc = readJson(path.join(LINES, file));
    if (
      file.startsWith('ambient.') ||
      file === 'cop.json' ||
      file === 'shop.json'
    ) {
      const kind =
        file === 'cop.json' ? 'cop' : file === 'shop.json' ? 'shop' : 'ambient';
      for (const [s, rows] of Object.entries(doc.situations)) {
        const delivery = doc.delivery?.[s] ?? sits[kind][s]?.delivery ?? '';
        for (const row of rows) pushGroupLine(doc.group, s, row, delivery);
      }
    } else if (file === 'fillers.json') {
      for (const [group, rows] of Object.entries(doc.groups))
        for (const row of rows) pushGroupLine(group, 'filler', row, '');
    } else if (file === 'legacy.bank.json') {
      for (const bank of Object.values(doc.banks)) {
        for (const [s0, rows] of Object.entries(bank.situations)) {
          const s = lib.GAME_SITUATION[s0] || s0;
          const delivery = sits.ambient[s]?.delivery ?? '';
          for (const group of bank.groups)
            for (const row of rows) pushGroupLine(group, s, row, delivery);
        }
      }
    } else if (file === 'talk.json') {
      for (const [s, rows] of Object.entries(doc.situations)) {
        const [, topic, tier] = s.split('-');
        const delivery =
          tier === 'cold' ? '[annoyed]' : TALK_DELIVERY[topic] || '';
        for (const group of lib.GROUPS)
          for (const row of rows) pushGroupLine(group, s, row, delivery);
      }
    } else if (doc.group === 'story') {
      for (const l of doc.lines) {
        const slot = cast.story[l.who];
        if (!slot) {
          console.warn(
            `  story speaker "${l.who}" has no voice in cast.json (skipped)`,
          );
          continue;
        }
        const voiceKey = 'story-' + lib.slug(l.who);
        const base = {
          group: 'story',
          gender: '',
          id: l.id,
          s: l.mission,
          t: l.t,
          w: '',
          who: l.who,
        };
        base.spoken = l.t;
        push(voiceKey, slot, base);
      }
    }
  }
  return jobs;
}

function matchesOnly(job, only) {
  if (!only) return true;
  return only.some(
    (o) =>
      job.voice === o ||
      job.group === o ||
      (o === 'story' && job.group === 'story'),
  );
}

// ---------------------------------------------------------------- the key (never printed)

function readKey() {
  if (process.env.FISH_API_KEY && process.env.FISH_API_KEY.trim())
    return process.env.FISH_API_KEY.trim();
  try {
    const st = fs.statSync(KEY_FILE);
    if (st.mode & 0o077) {
      console.warn(
        `  note: ${KEY_FILE} is readable by other users; run: chmod 600 "${KEY_FILE}"`,
      );
    }
    const k = fs.readFileSync(KEY_FILE, 'utf8').trim();
    return k || null;
  } catch (e) {
    return null;
  }
}

function noKeyMessage() {
  return [
    'No Fish Audio API key found, so nothing was generated.',
    '',
    'Put the key in place (it stays outside the repo), then run this again:',
    '',
    '    mkdir -p ~/.config/southline',
    '    pbpaste > ~/.config/southline/fish_audio_key      # after copying the key from fish.audio -> API keys',
    '    chmod 600 ~/.config/southline/fish_audio_key',
    '',
    'or for one shell:  export FISH_API_KEY=...',
    'To test without a key:  node tools/v2/voice/generate.mjs --engine say --only story',
  ].join('\n  ');
}

// ---------------------------------------------------------------- engines

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { maxBuffer: 16 << 20, timeout: 120000, ...opts },
      (err, stdout, stderr) => {
        if (err) {
          err.stderr = String(stderr || '');
          reject(err);
        } else resolve({ stdout: String(stdout), stderr: String(stderr) });
      },
    );
  });
}

class FatalError extends Error {}

/** One clip from Fish Audio (mp3 bytes). Retries rate limits and server errors; 401 / 402 stop the whole run. */
async function fishTTS(job, key, model) {
  const body = JSON.stringify({
    text: job.spoken,
    reference_id: job.ref,
    format: 'mp3',
    mp3_bitrate: 128,
    normalize: true,
    latency: 'normal',
  });
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(TTS_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          model,
        },
        body,
      });
    } catch (e) {
      if (attempt >= 5) throw e;
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const msg = (await res.text().catch(() => '')).slice(0, 200);
    if (res.status === 401)
      throw new FatalError(
        'Fish Audio rejected the API key (401). Check the key file.',
      );
    if (res.status === 402)
      throw new FatalError(
        'Fish Audio says the account is out of API credit (402).',
      );
    if ((res.status === 429 || res.status >= 500) && attempt < 6) {
      const wait =
        Number(res.headers.get('retry-after')) * 1000 || 1500 * 2 ** attempt;
      await sleep(Math.min(wait, 30000));
      continue;
    }
    throw new Error(`HTTP ${res.status} ${msg}`);
  }
}

/** One clip from macOS `say` (dev placeholder, AIFF). */
async function sayTTS(job, tmp) {
  const file = path.join(tmp, `${job.voice}_${job.id}.aiff`);
  const args = ['-o', file];
  if (job.say) args.unshift('-v', job.say);
  try {
    await run('say', [...args, lib.stripTags(job.t)], { timeout: 20000 });
  } catch (e) {
    // the cast's voice is not installed on this Mac (or `say` hung): try once with the system voice
    await run('say', ['-o', file, lib.stripTags(job.t)], { timeout: 20000 });
  }
  const buf = fs.readFileSync(file);
  fs.rmSync(file, { force: true });
  return buf;
}

// trim leading / trailing silence so a line starts the moment it is played
const TRIM =
  'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,' +
  'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08,areverse';

/** Two-pass EBU R128 normalization to -18 LUFS (story -17), then Opus or MP3. Returns the clip length in seconds. */
async function normalize(input, out, format, story) {
  const I = story ? -17 : -18;
  const target = `I=${I}:TP=-1.5:LRA=11`;
  const pass1 = await run('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-i',
    input,
    '-af',
    `${TRIM},loudnorm=${target}:print_format=json`,
    '-f',
    'null',
    '-',
  ]);
  const json = pass1.stderr.slice(
    pass1.stderr.lastIndexOf('{'),
    pass1.stderr.lastIndexOf('}') + 1,
  );
  let filter = `${TRIM},loudnorm=${target}`;
  try {
    const m = JSON.parse(json);
    if (Number.isFinite(+m.input_i) && +m.input_i > -70) {
      filter +=
        `:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
        `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
    }
  } catch (e) {
    // very short clips sometimes give no measurement: the one-pass filter still lands close
  }
  const codec =
    format === 'ogg'
      ? [
          '-c:a',
          'libopus',
          '-b:a',
          '32k',
          '-application',
          'voip',
          '-ar',
          '48000',
        ]
      : ['-c:a', 'libmp3lame', '-b:a', '64k', '-ar', '44100'];
  const tmpOut = out + '.part';
  await run('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-y',
    '-i',
    input,
    '-af',
    filter,
    '-ac',
    '1',
    ...codec,
    '-f',
    format === 'ogg' ? 'ogg' : 'mp3',
    tmpOut,
  ]);
  fs.renameSync(tmpOut, out);
  return probeDuration(out);
}

async function probeDuration(file) {
  const r = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=nw=1:nk=1',
    file,
  ]);
  return Math.round(Number(r.stdout.trim()) * 1000) / 1000;
}

// ---------------------------------------------------------------- index and manifest

function loadDurations(out) {
  try {
    return readJson(path.join(out, '.durations.json'));
  } catch (e) {
    return {};
  }
}

function saveDurations(out, durations) {
  fs.mkdirSync(out, { recursive: true });
  const tmp = path.join(out, '.durations.json.tmp');
  fs.writeFileSync(tmp, JSON.stringify(durations));
  fs.renameSync(tmp, path.join(out, '.durations.json'));
}

/** Rewrites every voice's index.json and the manifest from the clips that exist on disk. */
function writeIndexes(allJobs, out, durations, opts, cast) {
  const byVoice = new Map();
  for (const j of allJobs) {
    if (!byVoice.has(j.voice)) byVoice.set(j.voice, []);
    byVoice.get(j.voice).push(j);
  }
  const voices = {};
  let clips = 0;
  let seconds = 0;
  for (const [voice, jobs] of byVoice) {
    const rows = [];
    for (const j of jobs) {
      const d = durations[`${voice}/${j.id}`];
      if (!d || !fs.existsSync(path.join(out, voice, `${j.id}.${opts.format}`)))
        continue;
      const row = { id: j.id, s: j.s, t: j.t, d };
      if (j.w) row.w = j.w;
      if (j.who) row.who = j.who;
      rows.push(row);
    }
    if (!rows.length) continue;
    fs.mkdirSync(path.join(out, voice), { recursive: true });
    fs.writeFileSync(path.join(out, voice, 'index.json'), JSON.stringify(rows));
    const secs = rows.reduce((a, r) => a + r.d, 0);
    voices[voice] = { clips: rows.length, seconds: Math.round(secs) };
    clips += rows.length;
    seconds += secs;
  }
  const groups = {};
  for (const g of Object.keys(cast.groups)) {
    groups[g] = {};
    for (const gender of ['m', 'f'])
      if (voices[`${g}-${gender}`]) groups[g][gender] = `${g}-${gender}`;
  }
  const story = {};
  for (const who of Object.keys(cast.story)) {
    const key = 'story-' + lib.slug(who);
    if (voices[key]) story[who] = key;
  }
  // voice model ids for live speech (smart mode streams new lines in the same voices); ids are not secret
  const refs = {};
  for (const [g, slots] of Object.entries(cast.groups)) {
    for (const gender of ['m', 'f'])
      if (slots[gender]?.ref) refs[`${g}-${gender}`] = slots[gender].ref;
  }
  for (const [who, slot] of Object.entries(cast.story))
    if (slot.ref) refs['story-' + lib.slug(who)] = slot.ref;
  const manifest = {
    version: 1,
    engine: opts.engine,
    placeholder: opts.engine === 'say',
    model: opts.engine === 'fish' ? opts.model : null,
    format: opts.format,
    generated: new Date().toISOString(),
    clips,
    seconds: Math.round(seconds),
    groups,
    story,
    voices,
    refs,
  };
  fs.writeFileSync(
    path.join(out, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
  );
  return manifest;
}

// ---------------------------------------------------------------- terminal UI (made to be filmed)

const ESC = '\x1b[';
const C = {
  dim: (s) => `${ESC}2m${s}${ESC}0m`,
  bold: (s) => `${ESC}1m${s}${ESC}0m`,
  teal: (s) => `${ESC}38;5;44m${s}${ESC}0m`,
  coral: (s) => `${ESC}38;5;209m${s}${ESC}0m`,
  gold: (s) => `${ESC}38;5;221m${s}${ESC}0m`,
  green: (s) => `${ESC}38;5;114m${s}${ESC}0m`,
  red: (s) => `${ESC}38;5;203m${s}${ESC}0m`,
};

function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h)
    return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  if (m) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

const fmtN = (n) => n.toLocaleString('en-US');

function bar(frac, width, fill = '█', empty = '░') {
  const n = Math.round(Math.max(0, Math.min(1, frac)) * width);
  return fill.repeat(n) + empty.repeat(width - n);
}

function createUI(state, opts) {
  let drawn = 0;
  let lastPlain = -1;
  const width = Math.min(process.stdout.columns || 100, 110);

  function frame() {
    const s = state;
    const done = s.done + s.skipped;
    const frac = s.total ? done / s.total : 1;
    const elapsed = (Date.now() - s.t0) / 1000;
    const rate = s.done / Math.max(1, elapsed);
    const eta = rate > 0 ? (s.todo - s.done) / rate : 0;
    const L = [];
    L.push('');
    L.push(
      '  ' +
        C.bold(C.teal('SOUTHLINE')) +
        C.dim('  ×  ') +
        C.bold(
          C.coral(
            opts.engine === 'say'
              ? 'macOS say (dev placeholders)'
              : 'FISH AUDIO',
          ),
        ) +
        C.dim('      voice bank generator'),
    );
    L.push('  ' + C.dim('─'.repeat(width - 4)));
    L.push(
      '  ' +
        C.dim('model ') +
        (opts.engine === 'fish' ? opts.model : 'say') +
        C.dim('  ·  ') +
        fmtN(s.voices) +
        ' voices' +
        C.dim('  ·  ') +
        fmtN(s.lines) +
        ' lines' +
        C.dim('  ·  ') +
        fmtN(s.bank) +
        ' clips' +
        C.dim('  ·  ') +
        opts.format,
    );
    L.push('');
    const bw = Math.max(20, width - 34);
    L.push(
      '  ' +
        C.teal(bar(frac, bw)) +
        '  ' +
        C.bold((frac * 100).toFixed(1).padStart(5) + '%') +
        C.dim(`  ${fmtN(done)} / ${fmtN(s.total)}`) +
        (s.total < s.bank ? C.dim(`  (bank ${fmtN(s.bank)})`) : ''),
    );
    L.push('');
    const cur = s.last
      ? `${C.gold('▸ ' + s.last.voice.padEnd(18))} ${C.dim('“')}${s.last.t.slice(0, width - 30)}${C.dim('”')}`
      : C.dim('  waiting for the first clip...');
    L.push('  ' + cur);
    L.push('');
    L.push(
      '  ' +
        C.bold(C.green(fmtN(s.done))) +
        ' new clips' +
        C.dim('   ·   ') +
        C.bold(fmtTime(s.seconds)) +
        ' of speech generated' +
        C.dim('   ·   ') +
        fmtN(s.skipped) +
        ' already on disk',
    );
    L.push(
      '  ' +
        C.dim('rate ') +
        rate.toFixed(1) +
        C.dim(' clips/s   ·   ETA ') +
        (s.todo > s.done ? fmtTime(eta) : 'done') +
        C.dim('   ·   spent ≈ ') +
        (opts.engine === 'fish'
          ? `$${((s.bytes / 1e6) * PRICE_PER_MILLION_BYTES).toFixed(2)}`
          : '$0.00') +
        C.dim('   ·   errors ') +
        (s.errors ? C.red(String(s.errors)) : '0'),
    );
    L.push('');
    // per-voice mini bars, three columns
    const keys = [...s.perVoice.keys()].filter(
      (k) => s.perVoice.get(k).total > 0,
    );
    const colW = Math.floor((width - 4) / 3);
    for (let i = 0; i < keys.length; i += 3) {
      let row = '  ';
      for (let k = i; k < i + 3 && k < keys.length; k++) {
        const v = s.perVoice.get(keys[k]);
        const f = v.total ? v.done / v.total : 1;
        const label = keys[k].slice(0, 16).padEnd(16);
        const cell = `${f >= 1 ? C.green(label) : label} ${C.teal(bar(f, 8, '▓', '·'))} ${String(Math.round(f * 100)).padStart(3)}%`;
        row += cell + ' '.repeat(Math.max(1, colW - 31));
      }
      L.push(row);
    }
    L.push('');
    return L;
  }

  function draw(final = false) {
    if (opts.plain) {
      const pct = Math.floor(
        ((state.done + state.skipped) / Math.max(1, state.total)) * 50,
      );
      if (pct !== lastPlain || final) {
        lastPlain = pct;
        console.log(
          `[voice] ${state.done + state.skipped}/${state.total} clips, ${fmtTime(state.seconds)} of speech, ` +
            `${state.errors} errors`,
        );
      }
      return;
    }
    const lines = frame();
    let outStr = '';
    if (drawn) outStr += `${ESC}${drawn}A`;
    for (const l of lines) outStr += `${ESC}2K${l}\n`;
    process.stdout.write(outStr);
    drawn = lines.length;
  }
  return { draw };
}

// ---------------------------------------------------------------- main

async function main() {
  const opts = parseArgs(process.argv);
  const cast = readJson(path.join(HERE, 'cast.json'));
  opts.model ||= cast.model || 's2.1-pro';

  let all = buildJobs(cast);
  const missing = new Set();
  for (const j of all)
    if (!j.ref || /todo|placeholder/i.test(j.ref)) missing.add(j.voice);
  const selected = all.filter(
    (j) => matchesOnly(j, opts.only) && (!opts.sit || opts.sit.includes(j.s)),
  );
  if (!selected.length) fail(`nothing matches --only ${opts.only}`);

  // ---- counts and price
  const bytes = selected.reduce(
    (a, j) => a + Buffer.byteLength(j.spoken, 'utf8'),
    0,
  );
  const texts = new Set(selected.map((j) => j.t)).size;
  const voices = new Set(selected.map((j) => j.voice));
  if (opts.dry) {
    const est = (bytes / 1e6) * PRICE_PER_MILLION_BYTES;
    const speech = selected.reduce((a, j) => a + j.t.length / 14.5 + 0.25, 0);
    const per = {};
    for (const j of selected) per[j.group] = (per[j.group] || 0) + 1;
    console.log(`\n  Southline voice bank (dry run)\n`);
    console.log(`  unique lines      ${fmtN(texts)}`);
    console.log(
      `  clips (x voices)  ${fmtN(selected.length)} in ${voices.size} voices`,
    );
    console.log(
      `  billed text       ${fmtN(bytes)} UTF-8 bytes (tags included)`,
    );
    console.log(
      `  estimated price   $${est.toFixed(2)} at $${PRICE_PER_MILLION_BYTES} per million bytes`,
    );
    console.log(`  estimated speech  ${fmtTime(speech)}`);
    console.log(
      `  per group         ${Object.entries(per)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')}`,
    );
    if (missing.size)
      console.log(`  voices still to cast: ${[...missing].join(', ')}`);
    console.log('');
    return;
  }

  // ---- preflight
  let key = null;
  if (opts.engine === 'fish') {
    key = readKey();
    if (!key) fail(noKeyMessage(), 2);
    const bad = selected.filter((j) => missing.has(j.voice));
    if (bad.length)
      fail(`cast.json has no Fish Audio voice for: ${[...missing].join(', ')}`);
  }
  for (const tool of ['ffmpeg', 'ffprobe']) {
    try {
      await run(tool, ['-version']);
    } catch (e) {
      fail(`${tool} is needed (brew install ffmpeg)`);
    }
  }

  const out = opts.out;
  fs.mkdirSync(out, { recursive: true });
  if (opts.engine === 'say') {
    // dev placeholders never go into git: the folder ignores itself
    fs.writeFileSync(
      path.join(out, '.gitignore'),
      '# macOS say dev placeholders, local only\n*\n',
    );
  }
  const durations = loadDurations(out);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'southline-voice-'));

  // ---- what is left to do
  const exists = (j) =>
    fs.existsSync(path.join(out, j.voice, `${j.id}.${opts.format}`));
  let todo = selected.filter(
    (j) => opts.force || !exists(j) || !durations[`${j.voice}/${j.id}`],
  );
  const onDisk = selected.length - todo.length;
  if (opts.seed) {
    const deck = new lib.Deck(todo, opts.seed);
    todo = deck.order.map((i) => todo[i]);
  }
  if (Number.isFinite(opts.limit)) todo = todo.slice(0, opts.limit);

  const state = {
    t0: Date.now(),
    total: onDisk + todo.length, // what this run reaches (all of it unless --limit)
    bank: selected.length,
    todo: todo.length,
    skipped: onDisk,
    done: 0,
    errors: 0,
    seconds: 0,
    bytes: 0,
    last: null,
    lines: texts,
    voices: voices.size,
    perVoice: new Map(),
  };
  const todoSet = new Set(todo);
  for (const j of selected) {
    const v = state.perVoice.get(j.voice) || { total: 0, done: 0 };
    const have = !todoSet.has(j) && exists(j);
    if (todoSet.has(j) || have) v.total++;
    if (have) v.done++;
    if (have) state.seconds += durations[`${j.voice}/${j.id}`] || 0;
    state.perVoice.set(j.voice, v);
  }

  const ui = createUI(state, opts);
  const timer = setInterval(() => ui.draw(), 100);
  const errors = [];
  let fatal = null;
  let stopping = false;
  const onSig = () => {
    stopping = true;
  };
  process.on('SIGINT', onSig);

  // ---- workers
  let next = 0;
  let sinceSave = 0;
  async function worker() {
    while (!fatal && !stopping && next < todo.length) {
      const job = todo[next++];
      try {
        const raw =
          opts.engine === 'fish'
            ? await fishTTS(job, key, opts.model)
            : await sayTTS(job, tmp);
        const ext = opts.engine === 'fish' ? 'mp3' : 'aiff';
        const rawFile = path.join(tmp, `${job.voice}_${job.id}.${ext}`);
        fs.writeFileSync(rawFile, raw);
        fs.mkdirSync(path.join(out, job.voice), { recursive: true });
        const d = await normalize(
          rawFile,
          path.join(out, job.voice, `${job.id}.${opts.format}`),
          opts.format,
          job.group === 'story',
        );
        fs.rmSync(rawFile, { force: true });
        durations[`${job.voice}/${job.id}`] = d;
        state.done++;
        state.seconds += d;
        state.bytes += Buffer.byteLength(job.spoken, 'utf8');
        state.last = job;
        state.perVoice.get(job.voice).done++;
        if (++sinceSave >= 40) {
          sinceSave = 0;
          saveDurations(out, durations);
        }
      } catch (e) {
        if (e instanceof FatalError) {
          fatal = e;
          break;
        }
        state.errors++;
        errors.push(
          `${job.voice}/${job.id}: ${String(e.message || e)
            .split('\n')[0]
            .slice(0, 160)}`,
        );
      }
    }
  }
  const n =
    opts.engine === 'say' ? Math.min(opts.concurrency, 4) : opts.concurrency;
  await Promise.all(Array.from({ length: n }, worker));

  clearInterval(timer);
  saveDurations(out, durations);
  ui.draw(true);
  const manifest = writeIndexes(all, out, durations, opts, cast);
  fs.rmSync(tmp, { recursive: true, force: true });
  process.off('SIGINT', onSig);

  if (errors.length) {
    console.log(
      `  ${errors.length} clips failed (they will be retried on the next run):`,
    );
    for (const e of errors.slice(0, 8)) console.log('   ' + e);
  }
  console.log(
    `  bank now holds ${fmtN(manifest.clips)} clips, ${fmtTime(manifest.seconds)} of speech, ` +
      `in ${Object.keys(manifest.voices).length} voices -> ${path.relative(ROOT, out)}/`,
  );
  if (fatal) fail(fatal.message, 3);
  if (stopping)
    console.log(
      '  stopped; run the same command again to continue where it left off.',
    );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

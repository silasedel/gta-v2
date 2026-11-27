// Southline smart mode, main process: the live-talk pipeline. The API keys never leave this process.
//
//   renderer (src/audio/voiceSmart.js) --ipc ask { id, text | audio, sheet, history, ref }-->
//     1. speech -> text      Fish Audio ASR   POST https://api.fish.audio/v1/asr (multipart, model transcribe-1-pro)
//     2. reply in character  Claude Messages  POST https://api.anthropic.com/v1/messages (stream, claude-sonnet-5-5)
//     3. text -> speech      Fish Audio live  wss://api.fish.audio/v1/tts/live (MessagePack, pcm, latency balanced)
//   <--ipc events { id, type: transcript | text | audio | done | error }--
// The TTS socket opens while the reply is still being written; text goes in as it streams, so the first audio comes
// back after the first sentence, not after the whole reply.
//
// Keys: FISH_API_KEY or ~/.config/southline/fish_audio_key; ANTHROPIC_API_KEY or ~/.config/southline/anthropic_key.
// They are read on every request (adding a key needs no restart) and are never logged or sent to the renderer.
// SOUTHLINE_VOICE_MOCK=1 runs the whole pipeline offline (canned reply, macOS `say` audio) for tests.
//
// Claude is called over its HTTP API with fetch (no SDK): the desktop app ships without node modules
// (desktop/electron-builder.config.cjs).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const msgpack = require('./msgpack.cjs');

// read per request, so tests (and a changed environment) take effect without a restart
const FISH_BASE = () => process.env.FISH_API_BASE || 'https://api.fish.audio';
const FISH_WS = () =>
  process.env.FISH_WS_URL || 'wss://api.fish.audio/v1/tts/live';
const ANTHROPIC_BASE = () =>
  process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
const LLM_MODEL = () => process.env.SOUTHLINE_LLM_MODEL || 'claude-sonnet-5-5';
const TTS_MODEL = () => process.env.SOUTHLINE_TTS_MODEL || 's2.1-pro';
const ASR_MODEL = 'transcribe-1-pro';
const SAMPLE_RATE = 44100;
const MAX_AUDIO_BYTES = 8 << 20;

// Frozen rules first (cache friendly), the per-person sheet after.
const RULES = `You are voicing one character in Southline, an open-world crime game set in a fictional South Florida \
(a Miami-like city, beaches, the Everglades and the Keys). The player just spoke to you on the street.

How to answer:
- Stay in character. Never say you are an AI, a model or in a game.
- Answer out loud the way this person talks: one to three short sentences, under 45 words, contractions, natural rhythm.
- Plain spoken words only: no lists, no stage directions, no asterisks, no emojis, no brackets.
- PG-13. Mild swearing at most. No slurs, no sexual content. Never give real-world instructions for crimes, drugs or \
weapons; brush it off in character.
- Only made-up brands, businesses and people. Never name real companies, products or celebrities.
- You only know what this person would know about the area. If unsure, say so in character.
- If the player is rude or threatening, react the way this person would.`;

// ---------------------------------------------------------------- keys

function readKey(envName, file) {
  const v = process.env[envName];
  if (v && v.trim()) return v.trim();
  try {
    const k = fs
      .readFileSync(path.join(os.homedir(), '.config/southline', file), 'utf8')
      .trim();
    return k || null;
  } catch (e) {
    return null;
  }
}

const fishKey = () => readKey('FISH_API_KEY', 'fish_audio_key');
const claudeKey = () => readKey('ANTHROPIC_API_KEY', 'anthropic_key');
const MOCK = () => process.env.SOUTHLINE_VOICE_MOCK === '1';

// ---------------------------------------------------------------- 1. speech to text

async function transcribe(audio, mime, key, signal) {
  const form = new FormData();
  const type = mime || 'audio/webm';
  const ext = /wav/.test(type)
    ? 'wav'
    : /ogg/.test(type)
      ? 'ogg'
      : /mp4|m4a/.test(type)
        ? 'm4a'
        : 'webm';
  form.append('audio', new Blob([audio], { type }), `speech.${ext}`);
  form.append('language', 'en');
  form.append('ignore_timestamps', 'true');
  form.append('tag_audio_events', 'false');
  form.append('diarize', 'false');
  const res = await fetch(`${FISH_BASE()}/v1/asr`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, model: ASR_MODEL },
    body: form,
    signal,
  });
  if (!res.ok) throw new Error(`speech-to-text failed (${res.status})`);
  const json = await res.json();
  return String(json.text || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------- 2. the reply (streamed)

/** Streams Claude's reply; calls onText(delta) for each piece of text. Returns the stop reason. */
async function streamReply(req, key, signal, onText) {
  const messages = [];
  for (const m of req.history || []) {
    if (
      (m.role === 'user' || m.role === 'assistant') &&
      typeof m.content === 'string' &&
      m.content
    ) {
      messages.push({ role: m.role, content: m.content.slice(0, 600) });
    }
  }
  while (messages.length && messages[0].role !== 'user') messages.shift();
  messages.push({ role: 'user', content: String(req.text).slice(0, 600) });
  const body = {
    model: LLM_MODEL(),
    max_tokens: 400,
    stream: true,
    system: [
      { type: 'text', text: RULES },
      {
        type: 'text',
        text: 'CHARACTER\n' + String(req.sheet || '').slice(0, 2000),
      },
    ],
    messages,
    // short spoken replies: low effort keeps time-to-first-word down
    output_config: { effort: 'low' },
    // a policy decline is retried on a fallback model inside the same call
    fallbacks: 'default',
  };
  const res = await fetch(`${ANTHROPIC_BASE()}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    throw new Error(`reply failed (${res.status}) ${detail}`);
  }
  // server-sent events: "event: x\ndata: {...}\n\n"
  const decoder = new TextDecoder();
  let buf = '';
  let stop = null;
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true });
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      const dataLine = block.split('\n').find((l) => l.startsWith('data:'));
      if (!dataLine) continue;
      let ev;
      try {
        ev = JSON.parse(dataLine.slice(5).trim());
      } catch (e) {
        continue;
      }
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta')
        onText(ev.delta.text);
      else if (ev.type === 'message_delta' && ev.delta?.stop_reason)
        stop = ev.delta.stop_reason;
      else if (ev.type === 'error')
        throw new Error(`reply failed: ${ev.error?.message || 'stream error'}`);
    }
  }
  return stop;
}

/** Drops *stage directions* and [tags] from streamed text, across chunk boundaries. */
function makeCleaner() {
  let inStar = false;
  let inBracket = false;
  return (s) => {
    let out = '';
    for (const c of s) {
      if (c === '*') inStar = !inStar;
      else if (c === '[') inBracket = true;
      else if (c === ']') inBracket = false;
      else if (!inStar && !inBracket) out += c;
    }
    return out;
  };
}

// ---------------------------------------------------------------- 3. text to speech (live socket)

/** Opens the live TTS socket. Returns { text(s), flush(), stop(), close(), finished: Promise }. */
function openTTS(ref, key, onAudio) {
  const ws = new WebSocket(FISH_WS(), {
    headers: { Authorization: `Bearer ${key}`, model: TTS_MODEL() },
  });
  ws.binaryType = 'arraybuffer';
  const queue = [];
  let open = false;
  let resolveFinish;
  let rejectFinish;
  const finished = new Promise((res, rej) => {
    resolveFinish = res;
    rejectFinish = rej;
  });
  finished.catch(() => {});
  const send = (obj) => {
    const bytes = msgpack.encode(obj);
    if (open) ws.send(bytes);
    else queue.push(bytes);
  };
  ws.onopen = () => {
    open = true;
    for (const b of queue.splice(0)) ws.send(b);
  };
  ws.onmessage = (m) => {
    let ev;
    try {
      ev = msgpack.decode(Buffer.from(m.data));
    } catch (e) {
      return;
    }
    if (ev.event === 'audio' && ev.audio) onAudio(ev.audio);
    else if (ev.event === 'finish') {
      if (ev.reason === 'error')
        rejectFinish(new Error('speech synthesis failed'));
      else resolveFinish();
    }
  };
  ws.onerror = () => rejectFinish(new Error('speech connection failed'));
  ws.onclose = () => resolveFinish();
  send({
    event: 'start',
    request: {
      text: '',
      reference_id: ref || null,
      format: 'pcm',
      sample_rate: SAMPLE_RATE,
      latency: 'balanced',
      normalize: true,
      chunk_length: 100,
    },
  });
  return {
    text: (s) => s && send({ event: 'text', text: s }),
    flush: () => send({ event: 'flush' }),
    stop: () => send({ event: 'stop' }),
    close: () => {
      try {
        ws.close();
      } catch (e) {
        /* */
      }
    },
    finished,
  };
}

// ---------------------------------------------------------------- mock pipeline (no keys, no network)

const MOCK_REPLIES = [
  "Around here? Get a cafecito at the window on the corner, then stay out of the sun. That's the whole secret.",
  'Look, I just live here. The beach is that way, the trouble is the other way. Pick one.',
  "Okay, okay. You want my advice? Don't park by the canal after dark. Gators don't pay tickets.",
];

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { encoding: 'buffer', maxBuffer: 64 << 20 },
      (err, stdout) => (err ? reject(err) : resolve(stdout)),
    );
  });
}

async function mockSpeech(text) {
  const tmp = path.join(
    os.tmpdir(),
    `southline-mock-${process.pid}-${Date.now()}.aiff`,
  );
  await run('say', ['-o', tmp, text]);
  const pcm = await run('ffmpeg', [
    '-v',
    'error',
    '-i',
    tmp,
    '-f',
    's16le',
    '-ac',
    '1',
    '-ar',
    String(SAMPLE_RATE),
    '-',
  ]);
  fs.rmSync(tmp, { force: true });
  return pcm;
}

// ---------------------------------------------------------------- the pipeline

function createSmartVoice({ log = console } = {}) {
  const jobs = new Map(); // id -> { abort, tts }

  function status() {
    if (MOCK()) return { asr: true, tts: true, llm: true, mock: true };
    const f = !!fishKey();
    return { asr: f, tts: f, llm: !!claudeKey(), mock: false };
  }

  function cancel(id) {
    const j = jobs.get(id);
    if (!j) return;
    jobs.delete(id);
    j.abort.abort();
    j.tts?.close();
  }

  /** Runs one exchange; emit(ev) receives { id, type, ... } events. Resolves when done or failed. */
  async function ask(req, emit) {
    const id = String(req.id || Date.now());
    const job = { abort: new AbortController(), tts: null };
    jobs.set(id, job);
    const send = (ev) => {
      if (jobs.get(id) === job) emit({ id, ...ev });
    };
    try {
      if (MOCK()) await askMock(req, send, job);
      else await askLive(req, send, job);
      send({ type: 'done' });
    } catch (e) {
      if (!job.abort.signal.aborted) {
        log.warn?.(`[voice] smart mode: ${e.message}`);
        send({ type: 'error', message: e.message });
      }
    } finally {
      job.tts?.close();
      jobs.delete(id);
    }
  }

  async function askLive(req, send, job) {
    const fk = fishKey();
    const ck = claudeKey();
    if (!fk || !ck)
      throw new Error('Live talk needs both API keys (see docs/v2/VOICE.md).');
    const ref = /^[0-9a-f]{32}$/.test(String(req.ref || '')) ? req.ref : null;
    // open the speech socket first: its handshake overlaps speech-to-text and the first reply tokens
    job.tts = openTTS(ref, fk, (audio) =>
      send({ type: 'audio', chunk: audio, sampleRate: SAMPLE_RATE }),
    );
    let text = String(req.text || '').trim();
    if (!text && req.audio) {
      const audio = Buffer.from(req.audio);
      if (audio.length > MAX_AUDIO_BYTES) throw new Error('recording too long');
      text = await transcribe(audio, req.mime, fk, job.abort.signal);
      send({ type: 'transcript', text });
    }
    if (!text) throw new Error("Didn't catch that.");
    const clean = makeCleaner();
    let pending = '';
    let any = false;
    const stop = await streamReply(
      { ...req, text },
      ck,
      job.abort.signal,
      (delta) => {
        const t = clean(delta);
        if (!t) return;
        any = true;
        send({ type: 'text', text: t });
        job.tts.text(t);
        pending += t;
        // a finished sentence: synthesize it now instead of waiting for more text
        if (/[.!?…]["')\]]?\s*$/.test(pending)) {
          job.tts.flush();
          pending = '';
        }
      },
    );
    if (!any) {
      // declined or empty: an in-character brush-off instead of silence
      const t =
        stop === 'refusal'
          ? "Nah. I'm not getting into that."
          : 'Hm. Forget it.';
      send({ type: 'text', text: t });
      job.tts.text(t);
    }
    job.tts.stop();
    await job.tts.finished;
  }

  async function askMock(req, send, job) {
    let text = String(req.text || '').trim();
    if (!text && req.audio) {
      text = "Hey, what's good around here?";
      send({ type: 'transcript', text });
    }
    await new Promise((r) => setTimeout(r, 450)); // about the real time-to-first-word
    const reply = MOCK_REPLIES[Math.abs(hashStr(text)) % MOCK_REPLIES.length];
    for (const word of reply.split(/(?<= )/)) {
      if (job.abort.signal.aborted) return;
      send({ type: 'text', text: word });
      await new Promise((r) => setTimeout(r, 25));
    }
    const pcm = await mockSpeech(reply);
    const CHUNK = 8820; // 0.1 s of 16-bit mono at 44.1 kHz, odd sizes are fine too
    for (let i = 0; i < pcm.length; i += CHUNK + 1) {
      if (job.abort.signal.aborted) return;
      send({
        type: 'audio',
        chunk: pcm.subarray(i, i + CHUNK + 1),
        sampleRate: SAMPLE_RATE,
      });
      await new Promise((r) => setTimeout(r, 30));
    }
  }

  return { status, ask, cancel };
}

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

/** Wires the pipeline to IPC. Only the game's own pages may call it. */
function install({ ipcMain, log = console, origin }) {
  const smart = createSmartVoice({ log });
  const trusted = (e) =>
    !origin || String(e.senderFrame?.url || '').startsWith(origin);
  ipcMain.handle('southline-voice:status', (e) =>
    trusted(e) ? smart.status() : null,
  );
  ipcMain.handle('southline-voice:ask', (e, req) => {
    if (!trusted(e) || !req || typeof req !== 'object') return false;
    const wc = e.sender;
    smart.ask(req, (ev) => {
      if (!wc.isDestroyed()) wc.send('southline-voice:event', ev);
    });
    return true;
  });
  ipcMain.handle('southline-voice:cancel', (e, id) => {
    if (trusted(e)) smart.cancel(String(id));
    return true;
  });
  return smart;
}

module.exports = { install, createSmartVoice, RULES, makeCleaner };

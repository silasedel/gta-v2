#!/usr/bin/env node
// Smart mode, main-process pipeline, against local mock servers (no keys, no network):
// a fake Fish Audio (ASR over HTTP + live TTS over WebSocket/MessagePack) and a fake Claude Messages stream (SSE).
// Checks the exact wire protocol the real services expect, then a full ask: transcript -> text -> audio -> done.
// Also: msgpack round trip, the no-repeat deck, the stage-direction cleaner, and the offline mock pipeline.
// Usage: node tools/v2/voice/test/smart.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { WebSocketServer } = require('ws');
// before the integration step the files live in tools/v2/voice/integration, after it in desktop/app and src/audio
const INT = path.join(HERE, '../integration');
const integrated = fs.existsSync(
  path.join(ROOT, 'desktop/app/voice/smart.cjs'),
);
const DESK = integrated
  ? path.join(ROOT, 'desktop/app/voice')
  : path.join(INT, 'desktop/voice');
const LIB = integrated
  ? path.join(ROOT, 'src/audio/voiceLib.js')
  : path.join(INT, 'voiceLib.js');
const msgpack = require(path.join(DESK, 'msgpack.cjs'));
const lib = await import(pathToFileURL(LIB).href);

let passed = 0;
function ok(name) {
  passed++;
  console.log('  ok  ' + name);
}

// ---------------------------------------------------------------- pure parts

{
  const v = {
    event: 'start',
    request: {
      text: '',
      n: 300,
      f: 0.7,
      neg: -3,
      big: 70000,
      bin: Buffer.from([1, 2, 3]),
    },
  };
  const back = msgpack.decode(msgpack.encode(v));
  assert.equal(back.event, 'start');
  assert.equal(back.request.n, 300);
  assert.equal(back.request.f, 0.7);
  assert.equal(back.request.neg, -3);
  assert.equal(back.request.big, 70000);
  assert.deepEqual([...back.request.bin], [1, 2, 3]);
  const long = 'x'.repeat(70000);
  assert.equal(msgpack.decode(msgpack.encode({ t: long })).t.length, 70000);
  ok('msgpack round trip');
}

{
  const items = Array.from({ length: 30 }, (_, i) => i);
  const deck = new lib.Deck(items, 1234);
  const seen = new Set();
  for (let i = 0; i < 30; i++) seen.add(deck.next());
  assert.equal(seen.size, 30, 'one full round plays every line once');
  const last = [];
  for (let i = 0; i < 200; i++) {
    const x = deck.next();
    assert.ok(!last.includes(x), `no line within 8 picks of itself (got ${x})`);
    last.push(x);
    if (last.length > 8) last.shift();
  }
  ok('deck: no repeats in a round, none within 8 picks across rounds');
}

{
  const { makeCleaner } = require(path.join(DESK, 'smart.cjs'));
  const c = makeCleaner();
  const out = ['Well *sigh', 's* okay. [laughs] Fine', '.'].map(c).join('');
  assert.equal(out.replace(/\s+/g, ' ').trim(), 'Well okay. Fine.');
  ok('stage directions and tags are cleaned out of streamed text');
}

{
  assert.equal(
    lib.groupFor({ voice: 'gruff' }, { zone: 'wilderness' }),
    'rural',
  );
  assert.equal(
    lib.groupFor({ voice: 'gruff' }, { zone: 'downtown' }),
    'street',
  );
  assert.equal(lib.groupFor({ voice: 'pro', role: 'police' }), 'cop');
  assert.equal(
    lib.lineId('greet', 'Hey there!'),
    lib.lineId('greet', 'hey there'),
  );
  assert.equal(
    lib.storyId('intro2.opening', 'Mari', 'It’s not yours either.'),
    lib.storyId('intro2.opening', 'Mari', "It's not yours either."),
  );
  ok('voice groups and stable ids');
}

// ---------------------------------------------------------------- mock services

const seen = { ws: null, wsMsgs: [], asr: null, llm: null };
const wss = new WebSocketServer({ port: 0 });
wss.on('connection', (ws, req) => {
  seen.ws = { auth: req.headers.authorization, model: req.headers.model };
  ws.on('message', (data) => {
    const ev = msgpack.decode(data);
    seen.wsMsgs.push(ev);
    if (ev.event === 'flush' || ev.event === 'stop') {
      // two little pcm chunks per synthesized piece (odd length on purpose)
      ws.send(msgpack.encode({ event: 'audio', audio: Buffer.alloc(441, 1) }));
      ws.send(msgpack.encode({ event: 'audio', audio: Buffer.alloc(882, 2) }));
    }
    if (ev.event === 'stop') {
      ws.send(msgpack.encode({ event: 'finish', reason: 'stop' }));
      ws.close();
    }
  });
});

const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  if (req.url === '/v1/asr') {
    seen.asr = {
      auth: req.headers.authorization,
      model: req.headers.model,
      type: req.headers['content-type'],
      body,
    };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        text: "[noise] What's good around here?",
        duration: 1.2,
      }),
    );
  } else if (req.url === '/v1/messages') {
    seen.llm = { headers: req.headers, body: JSON.parse(body.toString()) };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, data) =>
      res.write(
        `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`,
      );
    ev('message_start', { message: { id: 'msg_test' } });
    ev('content_block_start', {
      index: 0,
      content_block: { type: 'text', text: '' },
    });
    for (const t of [
      'Ay, mira. ',
      'Get a cafecito ',
      '*laughs* at the corner window.',
      ' Then go to the beach.',
    ])
      ev('content_block_delta', {
        index: 0,
        delta: { type: 'text_delta', text: t },
      });
    ev('content_block_stop', { index: 0 });
    ev('message_delta', {
      delta: { stop_reason: 'end_turn' },
      usage: { output_tokens: 20 },
    });
    ev('message_stop', {});
    res.end();
  } else {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

process.env.FISH_API_BASE = `http://127.0.0.1:${server.address().port}`;
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${server.address().port}`;
process.env.FISH_WS_URL = `ws://127.0.0.1:${wss.address().port}/v1/tts/live`;
process.env.FISH_API_KEY = 'test-fish-key';
process.env.ANTHROPIC_API_KEY = 'test-claude-key';

const smartMod = require(path.join(DESK, 'smart.cjs'));
const smart = smartMod.createSmartVoice({
  log: { warn: (m) => console.log('   warn', m) },
});

{
  assert.deepEqual(smart.status(), {
    asr: true,
    tts: true,
    llm: true,
    mock: false,
  });
  const events = [];
  const ref = 'a977507705634a59a63ee8dfd52939e2';
  await smart.ask(
    {
      id: 't1',
      audio: new Uint8Array([26, 69, 223, 163, 1, 2, 3]),
      mime: 'audio/webm;codecs=opus',
      sheet: 'Mari, late 20s.',
      history: [
        {
          role: 'assistant',
          content: 'dropped: history must start with the user',
        },
      ],
      ref,
    },
    (e) => events.push(e),
  );
  const types = events.map((e) => e.type);
  assert.equal(types[0], 'transcript');
  assert.equal(events[0].text, "What's good around here?");
  assert.equal(
    types.at(-1),
    'done',
    JSON.stringify(events.filter((e) => e.type === 'error')),
  );
  const text = events
    .filter((e) => e.type === 'text')
    .map((e) => e.text)
    .join('');
  assert.equal(
    text.replace(/\s+/g, ' ').trim(),
    'Ay, mira. Get a cafecito at the corner window. Then go to the beach.',
  );
  const audio = events.filter((e) => e.type === 'audio');
  assert.ok(audio.length >= 4, 'audio chunks arrive');
  assert.equal(audio[0].sampleRate, 44100);
  ok('full ask: transcript, text, audio, done');

  // Fish ASR wire format
  assert.equal(seen.asr.auth, 'Bearer test-fish-key');
  assert.equal(seen.asr.model, 'transcribe-1-pro');
  assert.match(seen.asr.type, /^multipart\/form-data/);
  assert.match(
    seen.asr.body.toString('latin1'),
    /name="audio"; filename="speech.webm"/,
  );
  assert.match(seen.asr.body.toString('latin1'), /name="language"\r\n\r\nen/);
  ok('ASR: bearer auth, model header, multipart audio field');

  // Claude Messages wire format
  const h = seen.llm.headers;
  const b = seen.llm.body;
  assert.equal(h['x-api-key'], 'test-claude-key');
  assert.equal(h['anthropic-version'], '2026-10-21');
  assert.equal(b.model, 'claude-sonnet-5-5');
  assert.equal(b.stream, true);
  assert.equal(b.messages[0].role, 'user');
  assert.equal(b.messages.at(-1).content, "What's good around here?");
  assert.match(b.system[1].text, /Mari, late 20s/);
  ok(
    'Claude: x-api-key, version, sonnet 5.5, streamed, history starts with the user',
  );

  // Fish live TTS wire format
  assert.equal(seen.ws.auth, 'Bearer test-fish-key');
  assert.equal(seen.ws.model, 's2.1-pro');
  const first = seen.wsMsgs[0];
  assert.equal(first.event, 'start');
  assert.equal(first.request.reference_id, ref);
  assert.equal(first.request.format, 'pcm');
  assert.equal(first.request.latency, 'balanced');
  const evs = seen.wsMsgs.map((m) => m.event);
  assert.ok(
    evs.includes('text') && evs.includes('flush'),
    'text is sent as it streams, flushed per sentence',
  );
  assert.equal(evs.at(-1), 'stop');
  ok(
    'live TTS: auth + model headers, start(pcm, balanced, reference_id) -> text/flush -> stop',
  );
}

{
  delete process.env.FISH_API_KEY;
  const home = process.env.HOME;
  process.env.HOME = '/nonexistent-home-for-test';
  const s2 = smartMod.createSmartVoice({ log: { warn() {} } });
  // os.homedir() caches nothing; the key files are not there either
  const st = s2.status();
  assert.equal(st.tts, false);
  const evs = [];
  await s2.ask({ id: 'nokey', text: 'hi' }, (e) => evs.push(e));
  assert.equal(evs.at(-1).type, 'error');
  process.env.HOME = home;
  ok('no key: status says so, ask fails with a clear message');
}

if (process.platform === 'darwin') {
  process.env.SOUTHLINE_VOICE_MOCK = '1';
  const evs = [];
  const t0 = Date.now();
  await smart.ask({ id: 'mock', text: 'Where should I eat?' }, (e) =>
    evs.push(e),
  );
  const audio = evs.filter((e) => e.type === 'audio');
  assert.equal(evs.at(-1).type, 'done');
  const bytes = audio.reduce((a, e) => a + e.chunk.length, 0);
  assert.ok(bytes > 44100, 'more than half a second of mock speech');
  delete process.env.SOUTHLINE_VOICE_MOCK;
  ok(
    `offline mock pipeline (say): ${(bytes / 88200).toFixed(1)} s of audio in ${Date.now() - t0} ms`,
  );
}

server.close();
wss.close();
console.log(`\n  ${passed} checks passed`);

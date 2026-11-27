// Smart mode (live talk): walk up to anyone, tap K and type, or hold K and speak. The person answers live in their own
// voice: speech -> Fish Audio speech-to-text, a reply written in character by Claude, Fish Audio real-time TTS streamed
// back and played from the person's head. While the reply is being written they say an instant pre-generated filler.
//
// All network calls and API keys live in the Electron main process (desktop/app/voice/smart.cjs). This module only
// talks to the preload bridge `window.southlineVoice`; in the web build there is no bridge and smart mode stays off
// (tapping K shows a short note instead).
//
// API (voice.smart): open(ped?)  close()  ask(ped, { text } | { audio, mime })  available  status
import characters from './voiceCharacters.json';

const KEY = 'KeyK';
const HOLD_MS = 320; // holding K this long = push-to-talk instead of the typing box
const NEAR_M = 5;
const SAMPLE_RATE = 44100; // pcm from Fish Audio live TTS (the main process asks for this rate)
const HISTORY_TURNS = 6;

export function createSmartChat(game, voice, opts = {}) {
  const bridge =
    opts.bridge ||
    (typeof window !== 'undefined' ? window.southlineVoice : null);
  const S = {
    status: null,
    ped: null,
    open: false,
    busy: null, // { id, stream, ped }
    history: new Map(), // ped -> [{ role, content }]
    keyDownAt: 0,
    rec: null,
  };

  // ---------------------------------------------------------------- UI (a GTA-style chat strip at the bottom)

  const root = document.createElement('div');
  root.className = 'sv-smart';
  root.innerHTML = `
    <style>
      .sv-smart { position: fixed; left: 50%; bottom: 7vh; transform: translateX(-50%); z-index: 60;
        width: min(560px, 92vw); font: 500 14px/1.35 system-ui, -apple-system, sans-serif; color: #f4f1ea;
        display: none; }
      .sv-smart.on { display: block; }
      .sv-card { background: rgba(14, 18, 22, 0.86); border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 14px; padding: 10px 12px; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35); }
      .sv-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
      .sv-dot { width: 9px; height: 9px; border-radius: 50%; background: #3bd6c6; }
      .sv-dot.rec { background: #ff5a5a; animation: svp 0.8s infinite alternate; }
      @keyframes svp { to { opacity: 0.35; } }
      .sv-name { font-weight: 700; }
      .sv-sub { opacity: 0.6; font-size: 12px; }
      .sv-log { max-height: 26vh; overflow: auto; margin: 4px 0 8px; }
      .sv-log p { margin: 3px 0; }
      .sv-log .me { color: #ffd479; }
      .sv-row { display: flex; gap: 8px; }
      .sv-row input { flex: 1; background: rgba(255, 255, 255, 0.08); color: inherit; border: 1px solid
        rgba(255, 255, 255, 0.16); border-radius: 9px; padding: 8px 10px; font: inherit; outline: none; }
      .sv-row button { background: #3bd6c6; color: #08201d; border: 0; border-radius: 9px; padding: 0 12px;
        font: 700 13px system-ui, sans-serif; cursor: pointer; }
      .sv-row button.mic { background: rgba(255, 255, 255, 0.12); color: inherit; }
      .sv-note { position: fixed; left: 50%; bottom: 9vh; transform: translateX(-50%); z-index: 60;
        background: rgba(14, 18, 22, 0.86); color: #f4f1ea; padding: 8px 14px; border-radius: 10px;
        font: 500 13px system-ui, sans-serif; display: none; }
    </style>
    <div class="sv-card">
      <div class="sv-head"><span class="sv-dot"></span><span class="sv-name"></span>
        <span class="sv-sub"></span></div>
      <div class="sv-log"></div>
      <div class="sv-row">
        <input type="text" maxlength="240" placeholder="Say something... (Enter to send, Esc to leave)">
        <button class="mic" title="Hold to speak">Hold to talk</button>
        <button class="send">Send</button>
      </div>
    </div>`;
  const note = document.createElement('div');
  note.className = 'sv-note';
  document.body.appendChild(root);
  document.body.appendChild(note);
  const $ = (sel) => root.querySelector(sel);
  const input = $('input');
  const log = $('.sv-log');
  const dot = $('.sv-dot');

  function showNote(text, ms = 2200) {
    note.textContent = text;
    note.style.display = 'block';
    clearTimeout(showNote.t);
    showNote.t = setTimeout(() => (note.style.display = 'none'), ms);
  }

  function addLog(who, text, me = false) {
    const p = document.createElement('p');
    if (me) p.className = 'me';
    const b = document.createElement('b');
    b.textContent = who + ': ';
    const span = document.createElement('span');
    span.textContent = text;
    p.append(b, span);
    log.appendChild(p);
    log.scrollTop = log.scrollHeight;
    return span;
  }

  // ---------------------------------------------------------------- who the player is talking to

  function nearestPed() {
    const pp = game.player?.position;
    const list = game.peds?.list || [];
    if (!pp) return null;
    let best = null;
    let bestD = NEAR_M;
    for (const p of list) {
      if (!p.active || p.dead || !p.pos) continue;
      const d = Math.hypot(p.pos.x - pp.x, p.pos.z - pp.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function displayName(ped) {
    return ped?.storyName || ped?.identity?.name || 'Stranger';
  }

  /** A short character sheet: who they are, where and when, and how they talk. */
  function characterSheet(ped) {
    const id = ped.identity || {};
    const key = voice.voiceKeyFor(ped) || 'local-m';
    const group = key.replace(/-[mf]$/, '');
    const lines = [];
    const special = characters.people[ped.storyName];
    if (special) lines.push(special);
    else {
      lines.push(
        `${id.name || 'A local'}, ${id.age || 'adult'}, ${id.job || 'local resident'}` +
          (id.heritage ? `, ${id.heritage} heritage` : '') +
          '.',
      );
      lines.push(characters.groups[group] || characters.groups.local);
      if (id.likes?.length) lines.push(`Likes: ${id.likes.join(', ')}.`);
      if (id.dislikes?.length)
        lines.push(`Dislikes: ${id.dislikes.join(', ')}.`);
      if (id.quirk) lines.push(`Quirk: ${id.quirk}.`);
      const t = id.traits || {};
      if (t.temper > 0.7) lines.push('Short temper.');
      if (t.kindness > 0.7) lines.push('Kind at heart.');
    }
    const p = ped.pos || game.player?.position;
    const city = game.city;
    let where = '';
    try {
      const district = city?.districtAt?.(p.x, p.z) || '';
      const street = city?.streetNameAt?.(p.x, p.z) || '';
      const zone = city?.zoneAt?.(p.x, p.z) || '';
      where = [
        street && `on ${street}`,
        district && `in ${district}`,
        zone && `(${zone} area)`,
      ]
        .filter(Boolean)
        .join(' ');
    } catch (e) {
      /* */
    }
    const hour = game.time?.hour ?? game.timeOfDay;
    const when = Number.isFinite(hour)
      ? `${Math.floor(hour)}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`
      : '';
    const weather = game.weather?.kind || '';
    lines.push(
      `Right now: ${where || 'somewhere in Southline, South Florida'}${when ? `, ${when}` : ''}` +
        `${weather ? `, ${weather}` : ''}. A stranger (the player) walked up and talks to you.`,
    );
    return lines.join('\n');
  }

  // ---------------------------------------------------------------- asking

  async function refreshStatus() {
    if (!bridge) return null;
    try {
      S.status = await bridge.status();
    } catch (e) {
      S.status = null;
    }
    return S.status;
  }

  /** Sends what the player said; streams the answer into the ped's voice. */
  async function ask(ped, what) {
    if (!bridge || !ped) return null;
    const st = S.status || (await refreshStatus());
    if (!st?.llm || !st?.tts || (what.audio && !st.asr)) {
      showNote('Live talk needs the API keys (see docs/v2/VOICE.md).', 3200);
      return null;
    }
    cancel();
    const name = displayName(ped);
    const hist = S.history.get(ped) || [];
    if (what.text) addLog('You', what.text, true);
    ped.lookAt = game.player?.position;
    // no dead air: an instant filler in the ped's own voice
    voice.fill(ped);
    const lv = voice.liveVoice(ped);
    // the id is made here so no event can arrive before we know it
    const id = `v${Date.now().toString(36)}${(S.n = (S.n || 0) + 1)}`;
    const busy = {
      id,
      ped,
      stream: null,
      text: '',
      span: null,
      heard: what.text || '',
    };
    S.busy = busy;
    busy.span = addLog(name, '...');
    await bridge.ask({
      id,
      text: what.text || null,
      audio: what.audio || null,
      mime: what.mime || null,
      sheet: characterSheet(ped),
      history: hist.slice(-HISTORY_TURNS * 2),
      ref: lv.ref,
      sampleRate: SAMPLE_RATE,
    });
    return id;
  }

  function cancel() {
    const b = S.busy;
    if (!b) return;
    S.busy = null;
    try {
      bridge.cancel(b.id);
    } catch (e) {
      /* */
    }
    b.stream?.stop();
  }

  // events from the main process
  bridge?.onEvent?.((e) => {
    const b = S.busy;
    if (!b || e.id !== b.id) return;
    if (e.type === 'transcript') {
      b.heard = e.text;
      addLog('You', e.text, true);
    } else if (e.type === 'text') {
      b.text += e.text;
      b.span.textContent = b.text;
      game.people?.bubble?.(b.ped, b.text, 4000);
    } else if (e.type === 'audio') {
      if (!b.stream)
        b.stream = voice.stream(b.ped, e.sampleRate || SAMPLE_RATE);
      b.stream.push(e.chunk);
    } else if (e.type === 'done') {
      b.stream?.end();
      const hist = S.history.get(b.ped) || [];
      if (b.heard) hist.push({ role: 'user', content: b.heard });
      if (b.text) hist.push({ role: 'assistant', content: b.text });
      S.history.set(b.ped, hist.slice(-HISTORY_TURNS * 2));
      S.busy = null;
    } else if (e.type === 'error') {
      b.stream?.stop();
      b.span.textContent = '(...)';
      showNote(e.message || 'Live talk failed', 3000);
      S.busy = null;
    }
  });

  // ---------------------------------------------------------------- open / close, keys, microphone

  function open(ped) {
    ped = ped || nearestPed();
    if (!ped) {
      showNote('Get closer to someone to talk.');
      return false;
    }
    if (!bridge) {
      showNote('Live talk works in the desktop app.');
      return false;
    }
    S.ped = ped;
    S.open = true;
    $('.sv-name').textContent = displayName(ped);
    $('.sv-sub').textContent = 'live';
    log.textContent = '';
    root.classList.add('on');
    try {
      document.exitPointerLock?.();
    } catch (e) {
      /* */
    }
    refreshStatus();
    setTimeout(() => input.focus(), 0);
    return true;
  }

  function close() {
    S.open = false;
    root.classList.remove('on');
    input.blur();
    stopRecording(true);
  }

  async function startRecording() {
    if (S.rec || !bridge) return;
    let streamIn;
    try {
      streamIn = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      showNote('Microphone not available.');
      return;
    }
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : '';
    const rec = new MediaRecorder(
      streamIn,
      mime ? { mimeType: mime } : undefined,
    );
    const parts = [];
    rec.ondataavailable = (ev) => ev.data.size && parts.push(ev.data);
    S.rec = {
      rec,
      parts,
      stream: streamIn,
      t0: performance.now(),
      discard: false,
    };
    rec.onstop = async () => {
      const r = S.rec;
      S.rec = null;
      dot.classList.remove('rec');
      streamIn.getTracks().forEach((t) => t.stop());
      if (r.discard || performance.now() - r.t0 < 350) return;
      const blob = new Blob(parts, { type: rec.mimeType || 'audio/webm' });
      const audio = new Uint8Array(await blob.arrayBuffer());
      const ped = S.ped || nearestPed();
      if (ped) ask(ped, { audio, mime: blob.type });
    };
    rec.start();
    dot.classList.add('rec');
  }

  function stopRecording(discard = false) {
    if (!S.rec) return;
    S.rec.discard = discard;
    S.rec.rec.stop();
  }

  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // typing never reaches the game
    if (e.code === 'Enter' && input.value.trim()) {
      const text = input.value.trim();
      input.value = '';
      ask(S.ped, { text });
    } else if (e.code === 'Escape') close();
  });
  input.addEventListener('keyup', (e) => e.stopPropagation());
  $('.send').addEventListener('click', () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    ask(S.ped, { text });
  });
  const mic = $('.mic');
  mic.addEventListener('pointerdown', () => startRecording());
  mic.addEventListener('pointerup', () => stopRecording());
  mic.addEventListener('pointerleave', () => stopRecording());

  refreshStatus();

  // K: tap = typing box, hold = push-to-talk to the nearest person (no box needed)
  window.addEventListener('keydown', (e) => {
    // K does nothing outside the desktop app (the web build keeps the key free)
    if (!bridge || e.code !== KEY || e.repeat || S.open) return;
    if (
      document.activeElement &&
      /INPUT|TEXTAREA/.test(document.activeElement.tagName)
    )
      return;
    S.keyDownAt = performance.now();
    S.holdTimer = setTimeout(() => {
      const ped = nearestPed();
      if (!ped || !S.status?.asr) return;
      S.ped = ped;
      startRecording();
    }, HOLD_MS);
  });
  window.addEventListener('keyup', (e) => {
    if (!bridge || e.code !== KEY || S.open) return;
    clearTimeout(S.holdTimer);
    if (S.rec) stopRecording();
    else if (performance.now() - S.keyDownAt < HOLD_MS) {
      // no keys in place yet: stay quiet, the game plays as before
      refreshStatus().then((st) => st?.llm && st?.tts && open());
    }
  });

  return {
    open,
    close,
    ask,
    cancel,
    characterSheet,
    refreshStatus,
    get available() {
      return !!bridge;
    },
    get status() {
      return S.status;
    },
  };
}

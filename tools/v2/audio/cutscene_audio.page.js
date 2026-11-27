// In-page audio probe for tools/v2/audio/cutscene_audio.mjs (cutscene loading sounds, Nov 21).
// Evaluated in the game page after boot. Installs once:
//   - wraps AudioScheduledSourceNode start/stop, AudioParam automation and value sets, HTMLMediaElement play/pause:
//     every call is logged with its call site, the audio clock and how far in the past or future it was scheduled;
//   - an AudioWorklet tap on the final output of every AudioContext (behind the freeze watchdogs and the audio gate's
//     dead-man gain, so it records what would reach the speakers): per 128-sample block RMS, peak and the largest
//     sample-to-sample step (a click), plus the raw mono signal of the main mixer;
//   - a frame sampler on the browser's own rAF: frame gaps, cutscene / gate state, score cue, watchdog stalls.
// window.__acap.begin(label) / await window.__acap.end() -> JSON-able record.
(() => {
  if (window.__acap) return 'ok';
  const CAP = (window.__acap = {
    on: false,
    label: '',
    t0: 0,
    ev: [],
    frames: [],
    taps: new Map(),
    nCtx: 0,
  });
  Error.stackTraceLimit = 6;
  const ctxId = new WeakMap();
  const idOf = (ctx) => {
    if (!ctx) return -1;
    if (!ctxId.has(ctx)) ctxId.set(ctx, CAP.nCtx++);
    return ctxId.get(ctx);
  };
  const mainCtx = () => window.game?.audio?.ctx || null;
  // the first stack frame outside this probe: file:line of the caller
  function site() {
    const s = new Error().stack.split('\n').slice(3);
    for (const l of s) {
      const m = l.match(/\/(src\/[^?:)]+)(?:\?[^:)]*)?:(\d+)/);
      if (m) return m[1].replace(/^src\//, '') + ':' + m[2];
    }
    return '?';
  }
  const now = () => performance.now() - CAP.t0;
  function push(e) {
    if (!CAP.on || CAP.ev.length > 250000) return;
    CAP.ev.push(e);
  }

  // ---- sources
  const ASN = window.AudioScheduledSourceNode?.prototype;
  for (const name of ['start', 'stop']) {
    const orig = ASN[name];
    ASN[name] = function (when = 0, ...rest) {
      if (CAP.on) {
        const ct = this.context.currentTime;
        push({
          k: 'src.' + name,
          t: now(),
          c: idOf(this.context),
          node: this.constructor.name.replace('Node', ''),
          when: +when || 0,
          ct,
          past: when > 0 && when < ct - 0.003 ? +(ct - when).toFixed(4) : 0,
          loop: !!this.loop,
          buf: this.buffer ? +this.buffer.duration.toFixed(2) : undefined,
          site: site(),
        });
      }
      return orig.call(this, when, ...rest);
    };
  }

  // ---- automation (gain, frequency, ...)
  const AP = AudioParam.prototype;
  const autos = [
    'setValueAtTime',
    'linearRampToValueAtTime',
    'exponentialRampToValueAtTime',
    'setTargetAtTime',
    'setValueCurveAtTime',
    'cancelScheduledValues',
  ];
  // the two freeze watchdogs renew their gain every frame: counted, not logged one by one
  const WATCHDOG = /core\/audio\.js:(3[5-9]\d|4[0-3]\d)\b|audio\/audioGate\.js/;
  for (const name of autos) {
    const orig = AP[name];
    AP[name] = function (a, b, c) {
      if (CAP.on) {
        const s = site();
        if (WATCHDOG.test(s)) CAP.wd = (CAP.wd || 0) + 1;
        else {
          const when =
            name === 'linearRampToValueAtTime' ||
            name === 'exponentialRampToValueAtTime'
              ? b
              : name === 'setValueCurveAtTime'
                ? b
                : name === 'cancelScheduledValues'
                  ? a
                  : b;
          const val =
            name === 'setValueCurveAtTime'
              ? '[curve]'
              : name === 'cancelScheduledValues'
                ? null
                : a;
          push({
            k: 'param.' + name,
            t: now(),
            when,
            val: typeof val === 'number' ? +val.toFixed(4) : val,
            tc: c,
            site: s,
          });
        }
      }
      return orig.call(this, a, b, c);
    };
  }
  const vd = Object.getOwnPropertyDescriptor(AP, 'value');
  Object.defineProperty(AP, 'value', {
    configurable: true,
    get: vd.get,
    set(v) {
      if (CAP.on)
        push({
          k: 'param.value',
          t: now(),
          val: +(+v).toFixed(4),
          site: site(),
        });
      return vd.set.call(this, v);
    },
  });

  // ---- media elements
  const HM = HTMLMediaElement.prototype;
  for (const name of ['play', 'pause']) {
    const orig = HM[name];
    HM[name] = function (...a) {
      if (CAP.on)
        push({
          k: 'media.' + name,
          t: now(),
          src: (this.currentSrc || this.src || '').split('/').pop(),
          routed: !!this._psRouted,
          site: site(),
        });
      return orig.apply(this, a);
    };
  }

  // ---- output taps (AudioWorklet: runs on the audio thread, so it records through main-thread stalls)
  const WORKLET = `
  class Tap extends AudioWorkletProcessor {
    constructor(o) { super(); this.on = false; this.raw = o.processorOptions.raw; this.prev = 0;
      this.port.onmessage = (e) => {
        if (e.data === 'on') { this.on = true; this.st = []; this.pcm = []; this.t0 = currentTime; }
        else if (e.data === 'off') { this.on = false;
          const st = new Float32Array(this.st); let n = 0; for (const p of this.pcm) n += p.length;
          const pcm = new Float32Array(n); let o = 0; for (const p of this.pcm) { pcm.set(p, o); o += p.length; }
          this.port.postMessage({ t0: this.t0, sr: sampleRate, st, pcm }, [st.buffer, pcm.buffer]); this.st = []; this.pcm = []; }
      };
    }
    process(inputs, outputs) {
      const ch = inputs[0];
      if (this.on) {
        const n = ch && ch.length ? ch[0].length : 128; const m = new Float32Array(n);
        if (ch && ch.length) for (let c = 0; c < ch.length; c++) { const d = ch[c]; for (let i = 0; i < n; i++) m[i] += d[i] / ch.length; }
        let pk = 0, ss = 0, dmax = 0, prev = this.prev;
        for (let i = 0; i < n; i++) { const x = m[i]; const a = Math.abs(x); if (a > pk) pk = a; ss += x * x; const d = Math.abs(x - prev); if (d > dmax) dmax = d; prev = x; }
        this.prev = prev;
        this.st.push(currentTime, Math.sqrt(ss / n), pk, dmax);
        if (this.raw) this.pcm.push(m);
      }
      return true;
    }
  }
  registerProcessor('acap-tap', Tap);`;
  const url = URL.createObjectURL(
    new Blob([WORKLET], { type: 'application/javascript' }),
  );
  async function tap(ctx) {
    if (CAP.taps.has(ctx) || ctx.state === 'closed') return;
    CAP.taps.set(ctx, null);
    try {
      await ctx.audioWorklet.addModule(url);
      const raw = ctx === mainCtx();
      const node = new AudioWorkletNode(ctx, 'acap-tap', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        processorOptions: { raw },
      });
      const g = ctx._psGate;
      const out = g ? g.node : ctx.destination; // the dead-man gain = everything that reaches the speakers
      out.connect(node);
      const sink = ctx.createGain();
      sink.gain.value = 0;
      node.connect(sink).connect(g ? g.realDest : ctx.destination);
      CAP.taps.set(ctx, { node, raw, id: idOf(ctx) });
    } catch (e) {
      CAP.tapErr = String(e);
    }
  }
  function tapAll() {
    const set = window.__psAudioGate?.contexts;
    if (set) for (const c of set) tap(c);
    if (mainCtx()) tap(mainCtx());
  }
  tapAll();
  setInterval(tapAll, 500);

  // ---- frame sampler (the browser's own rAF)
  let last = performance.now();
  const raf = window.__psNativeRAF || window.requestAnimationFrame.bind(window);
  function frame(ts) {
    raf(frame);
    const t = performance.now();
    const dt = t - last;
    last = t;
    if (!CAP.on) return;
    const g = window.game;
    const cs = g?.story?.cutscenes?.active;
    const a = g?.audio;
    const fr = a?.freeze;
    const sc = g?.score?.state?.();
    CAP.frames.push([
      +now().toFixed(1),
      +dt.toFixed(1),
      cs ? (cs.t0 ? 2 : 1) : 0, // 0 no scene, 1 scene loading (gate), 2 scene playing
      fr ? fr.stalls : -1,
      window.__psAudioGate?.stalls ?? -1,
      sc?.cue || '',
      fr?.gain ? +fr.gain().toFixed(3) : -1,
      a?.loadingHush?.state?.().k ?? -1,
      g?.story?.active ? (g.story.active.starting ? 1 : 2) : 0,
    ]);
  }
  raf(frame);

  CAP.begin = (label) => {
    tapAll();
    CAP.label = label;
    CAP.ev = [];
    CAP.frames = [];
    CAP.wd = 0;
    CAP.t0 = performance.now();
    CAP.marks = [];
    CAP.clock = [];
    for (const [ctx, t] of CAP.taps) {
      if (!t) continue;
      t.node.port.postMessage('on');
      // audio clock <-> performance clock
      const ts = ctx.getOutputTimestamp?.() || {};
      CAP.clock.push({
        c: t.id,
        ct: ctx.currentTime,
        pt: (ts.performanceTime ?? performance.now()) - CAP.t0,
        oct: ts.contextTime,
      });
    }
    CAP.on = true;
    return CAP.taps.size;
  };
  CAP.mark = (m) => CAP.on && CAP.marks.push([+now().toFixed(1), m]);
  CAP.end = async () => {
    CAP.on = false;
    const out = {
      label: CAP.label,
      ev: CAP.ev,
      frames: CAP.frames,
      wd: CAP.wd,
      marks: CAP.marks,
      clock: CAP.clock,
      taps: [],
    };
    const jobs = [];
    for (const [ctx, t] of CAP.taps) {
      if (!t) continue;
      jobs.push(
        new Promise((res) => {
          const to = setTimeout(() => res(null), 4000);
          t.node.port.onmessage = (e) => {
            clearTimeout(to);
            const d = e.data;
            const ts = ctx.getOutputTimestamp?.() || {};
            // the raw signal as 16-bit PCM in base64 (main mixer only)
            let pcm = null;
            if (d.pcm.length) {
              const i16 = new Int16Array(d.pcm.length);
              for (let i = 0; i < d.pcm.length; i++)
                i16[i] = Math.max(-1, Math.min(1, d.pcm[i])) * 32767;
              let s = '';
              const u8 = new Uint8Array(i16.buffer);
              for (let i = 0; i < u8.length; i += 0x8000)
                s += String.fromCharCode.apply(
                  null,
                  u8.subarray(i, i + 0x8000),
                );
              pcm = btoa(s);
            }
            res({
              c: t.id,
              main: ctx === mainCtx(),
              sr: d.sr,
              t0: d.t0,
              st: Array.from(d.st, (x) => +x.toFixed(5)),
              pcm,
              clockEnd: {
                ct: ctx.currentTime,
                pt: (ts.performanceTime ?? performance.now()) - CAP.t0,
              },
            });
          };
          t.node.port.postMessage('off');
        }),
      );
    }
    out.taps = (await Promise.all(jobs)).filter(Boolean);
    out.readyLog = (window.game?.readyLog || []).slice(-4);
    return out;
  };
  return 'installed';
})();

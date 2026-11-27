// Southline radio: real songs (the owner's licensed songs and CC BY 4.0 tracks, see CREDITS.md) streamed per
// station from /assets/audio/music. Every track is loudness-normalized to -16 LUFS offline
// (tools/v2/radio/), and consecutive tracks overlap by `crossfade` seconds (index.json) with an
// equal-power crossfade between two <audio> decks.
// Each station is a "live broadcast": its playlist runs on a shared wall clock, so every listener
// (car radio, club, passing car) hears the same song at the same moment, and switching away and back
// lands where the station is now. Songs stream through <audio> elements into the Web Audio graph.
//   const radio = createRadioStreams();  await radio.ready;
//   radio.has(id) / radio.list / radio.alias(id) / radio.nowPlaying(id)
//   const s = radio.source(ctx, id, onTrack);  s.node -> connect it;  s.stop()
const BASE = '/assets/audio/music/';
// the procedural stations in core/audio.js map onto the real ones
const ALIAS = {
  tropical: 'latin',
  reggaeton: 'latin',
  house: 'deepwater',
  synthwave: 'neon',
  hiphop: 'lowtide',
  ambient: 'lowtide',
  lofi: 'lowtide',
};
// stations start at different points in their playlists
const EPOCH = Date.UTC(2026, 0, 1) / 1000;

export function createRadioStreams() {
  const st = new Map();
  let xfade = 4;
  const api = {
    list: [],
    ready: null,
    has(id) {
      return st.has(id);
    },
    alias(id) {
      if (st.has(id)) return id;
      const a = ALIAS[id];
      return a && st.has(a) ? a : null;
    },
    // Which song is on air right now and how far into it. Each track owns a slot of (dur - crossfade)
    // seconds: the next track starts while the last `crossfade` seconds of this one fade out.
    // `left` = seconds until the next track starts.
    nowPlaying(id) {
      const s = st.get(id);
      if (!s) return null;
      const now = Date.now() / 1000 - EPOCH + s.phase;
      let t = ((now % s.total) + s.total) % s.total;
      for (let i = 0; i < s.tracks.length; i++) {
        const tr = s.tracks[i];
        if (t < tr.slot)
          return {
            station: s,
            index: i,
            track: tr,
            offset: t,
            left: tr.slot - t,
          };
        t -= tr.slot;
      }
      const first = s.tracks[0];
      return {
        station: s,
        index: 0,
        track: first,
        offset: 0,
        left: first.slot,
      };
    },
    source(ctx, id, onTrack) {
      const sid = api.alias(id);
      if (!sid || typeof ctx.createMediaElementSource !== 'function')
        return null;
      if (
        typeof OfflineAudioContext !== 'undefined' &&
        ctx instanceof OfflineAudioContext
      )
        return null;
      const node = ctx.createGain();
      const decks = [];
      for (let k = 0; k < 2; k++) {
        const deck = makeDeck(ctx, node);
        if (!deck) {
          for (const d of decks) d.close();
          return null;
        }
        decks.push(deck);
      }
      let dead = false;
      let cur = -1;
      let on = 0;
      let timer = 0;
      const tune = () => {
        if (dead) return;
        const np = api.nowPlaying(sid);
        if (!np) return;
        const deck = decks[on];
        if (np.index !== cur) {
          // a fresh tune-in (or a jump after the tab slept) cuts in quickly; a track change
          // on air crossfades from the deck still playing the previous track
          const onAir = cur >= 0 && np.offset < xfade;
          const fade = onAir ? Math.max(0.3, xfade - np.offset) : 0.6;
          const next = cur >= 0 ? decks[1 - on] : deck;
          if (cur >= 0) {
            deck.fadeTo(0, fade);
            deck.stopAfter(fade + 0.25);
            on = 1 - on;
          }
          cur = np.index;
          next.load(
            BASE + np.track.file,
            () => api.nowPlaying(sid)?.offset ?? 0,
          );
          next.fadeTo(1, fade);
          try {
            onTrack?.(np.track, np.station);
          } catch (e) {
            /* */
          }
        } else if (
          Math.abs(deck.el.currentTime - np.offset) > 2.5 &&
          deck.el.readyState >= 1
        ) {
          deck.seek(np.offset);
        } else if (deck.el.paused) {
          deck.play();
        }
        clearTimeout(timer);
        timer = setTimeout(
          tune,
          Math.min(4000, Math.max(250, np.left * 1000 + 30)),
        );
      };
      for (const d of decks) {
        d.el.addEventListener('ended', () => setTimeout(tune, 30));
      }
      tune();
      return {
        node,
        get el() {
          return decks[on].el;
        },
        station: sid,
        // debug: both decks (paused, position, gain, file)
        get decks() {
          return decks.map((d) => ({
            paused: d.el.paused,
            t: +d.el.currentTime.toFixed(1),
            gain: +d.gain.gain.value.toFixed(3),
            file: d.el.src.split('/music/')[1] || '',
            ready: d.el.readyState,
          }));
        },
        stop() {
          dead = true;
          clearTimeout(timer);
          for (const d of decks) d.close();
        },
      };
    },
  };
  api.ready = fetch(BASE + 'index.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j) return;
      if (Number.isFinite(j.crossfade))
        xfade = Math.max(0, Math.min(8, j.crossfade));
      let k = 0;
      for (const s of j.stations || []) {
        const tracks = (s.tracks || [])
          .filter((t) => t.dur > 5)
          .map((t) => ({
            ...t,
            slot: Math.max(1, t.dur - Math.min(xfade, t.dur / 4)),
          }));
        if (!tracks.length) continue;
        const total = tracks.reduce((a, t) => a + t.slot, 0);
        const rec = { ...s, tracks, total, phase: (k++ * 997) % total };
        st.set(s.id, rec);
        api.list.push({
          id: s.id,
          name: s.name,
          genre: s.genre,
          color: s.color,
        });
      }
    })
    .catch(() => {
      /* procedural stations stay */
    });
  return api;
}

// One playback deck: an <audio> element routed through its own gain into the station node.
function makeDeck(ctx, out) {
  const el = new Audio();
  el.crossOrigin = 'anonymous';
  el.preload = 'auto';
  const gain = ctx.createGain();
  gain.gain.value = 0;
  let src = null;
  try {
    src = ctx.createMediaElementSource(el);
  } catch (e) {
    return null;
  }
  src.connect(gain).connect(out);
  let stopT = 0;
  const deck = {
    el,
    gain,
    play() {
      el.play().catch(() => {
        /* resumes on the next tune once the page has had a gesture */
      });
    },
    seek(t) {
      try {
        el.currentTime = t;
      } catch (e) {
        /* not seekable yet */
      }
    },
    // start `url` at the on-air offset (read when the metadata is in, so a slow load stays in sync)
    load(url, offsetNow) {
      clearTimeout(stopT);
      if (!el.src.endsWith(url)) el.src = url;
      if (el.readyState >= 1) deck.seek(offsetNow());
      else
        el.addEventListener('loadedmetadata', () => deck.seek(offsetNow()), {
          once: true,
        });
      deck.play();
    },
    // equal-power ramp of this deck's gain to `to` over `sec` seconds
    fadeTo(to, sec) {
      const g = gain.gain;
      const t0 = ctx.currentTime;
      const from = g.value;
      const n = 32;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const p = i / (n - 1);
        const w =
          to > from ? Math.sin((p * Math.PI) / 2) : Math.cos((p * Math.PI) / 2);
        curve[i] = to > from ? from + (to - from) * w : to + (from - to) * w;
      }
      try {
        g.cancelScheduledValues(t0);
        g.setValueAtTime(from, t0);
        g.setValueCurveAtTime(curve, t0 + 0.01, Math.max(0.05, sec));
      } catch (e) {
        g.value = to;
      }
    },
    stopAfter(sec) {
      clearTimeout(stopT);
      stopT = setTimeout(() => el.pause(), sec * 1000);
    },
    close() {
      clearTimeout(stopT);
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
        src.disconnect();
        gain.disconnect();
      } catch (e) {
        /* */
      }
    },
  };
  return deck;
}

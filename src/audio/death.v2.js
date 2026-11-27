// "Wasted": the user's own death sound (public/assets/audio/sfx/southline_death.mp3) plays when the WASTED screen comes
// up (gameplay.js emits 'playerDied'). Decoded once on the first user gesture so it hits with the card, on the sfx bus
// (master x sfx volume), and radio / venue music duck under it for its length.
export const order = 121;
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const URL_ = BASE + 'assets/audio/sfx/southline_death.mp3';

export async function initV2(game) {
  let buf = null;
  let loading = null;
  let playing = null;
  const load = () =>
    (loading ||= (async () => {
      const ctx = game.audio?.ctx;
      if (!ctx) {
        loading = null;
        return null;
      }
      try {
        const ab = await (await fetch(URL_)).arrayBuffer();
        buf = await ctx.decodeAudioData(ab);
      } catch (e) {
        console.warn('[death] sound load failed', e);
        loading = null;
      }
      return buf;
    })());

  async function play() {
    const A = game.audio;
    const ctx = A?.ctx;
    if (!ctx || A.muted || playing) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (e) {
        return false;
      }
    }
    const b = buf || (await load());
    if (!b) return false;
    const vols = A.busVolumes || {};
    const g = ctx.createGain();
    g.gain.value = 0.95 * (vols.master ?? 1) * (vols.sfx ?? 1);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(g).connect(ctx.destination);
    // duck the radio and venue music under it, restore afterwards unless the player moved a slider meanwhile
    const keep = { radio: vols.radio ?? 1, music: vols.music ?? 1 };
    const ducked = { radio: keep.radio * 0.15, music: keep.music * 0.15 };
    A.setBusVolume?.('radio', ducked.radio);
    A.setBusVolume?.('music', ducked.music);
    playing = src;
    src.onended = () => {
      playing = null;
      const v = A.busVolumes || {};
      for (const k of ['radio', 'music'])
        if (Math.abs((v[k] ?? 0) - ducked[k]) < 1e-3)
          A.setBusVolume?.(k, keep[k]);
    };
    src.start();
    game.emit?.('deathSound', { duration: b.duration });
    return true;
  }
  game.on?.('playerDied', () => {
    play();
  });
  game.deathSound = { play, preload: load, url: URL_ };
  // decode early once audio exists (it needs the first user gesture), so the sound lands with the card
  const warm = () => {
    if (game.audio?.ctx) load();
    else setTimeout(warm, 2000);
  };
  warm();
}

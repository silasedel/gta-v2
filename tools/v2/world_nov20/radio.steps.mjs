// Radio check by measurement (run with --sound): every station's level on the radio bus, and a track change
// crossing (Date.now shifted to 3 s before a boundary) sampled every 0.25 s for dropouts.
const SAMPLE = (station, secs) => `(async () => {
  const A = game.audio, L = A.stations, i = L.findIndex((s) => s.id === '${station}');
  A.setStation(i);
  await new Promise((r) => setTimeout(r, 6000));
  const v = [];
  for (let k = 0; k < ${secs} * 4; k++) { v.push(A.meter().radio); await new Promise((r) => setTimeout(r, 250)); }
  const ok = v.filter((x) => x > -70);
  const mean = 10 * Math.log10(ok.reduce((a, x) => a + Math.pow(10, x / 10), 0) / Math.max(1, ok.length));
  const mus = (A.debug?.music || []).filter((m) => m.id === 'radio');
  return { station: '${station}', now: A.nowPlaying(), meanDb: +mean.toFixed(1), minDb: Math.min(...v), n: v.length, inCar: !!game.player?.state?.inVehicle, mus };
})()`;
export default [
  {
    name: 'car',
    eval: `(() => { game.teleport(-1003, undefined, 5190, 0); const P = game.player; const v = game.vehicles.spawn('sedan', P.position.clone(), P.heading || 0, {}); if (!v) return 'no car'; game.enterVehicle(v); return { ctx: game.audio.ctx?.state, stations: game.audio.stations }; })()`,
    wait: 4,
  },
  {
    name: 'resume',
    eval: `(async () => { await game.audio.ctx?.resume?.(); return game.audio.ctx?.state; })()`,
  },
  { name: 'latin', eval: SAMPLE('latin', 8) },
  { name: 'neon', eval: SAMPLE('neon', 8) },
  { name: 'lowtide', eval: SAMPLE('lowtide', 8) },
  { name: 'pulse', eval: SAMPLE('pulse', 8) },
  { name: 'deepwater', eval: SAMPLE('deepwater', 8) },
  {
    name: 'crossfade',
    eval: `(async () => {
      const A = game.audio, L = A.stations, i = L.findIndex((s) => s.id === 'pulse');
      const idx = await (await fetch('/assets/audio/music/index.json')).json();
      const st = idx.stations.find((s) => s.id === 'pulse'), XF = idx.crossfade;
      A.setStation(-1);
      await new Promise((r) => setTimeout(r, 1500));
      const np = A.nowPlaying('pulse');
      const tr = st.tracks.find((t) => t.title === np.title);
      const left = tr.dur - XF - np.offset;
      const dn = Date.now.bind(Date), shift = (left - 8) * 1000;
      Date.now = () => dn() + shift;
      A.setStation(i);
      const v = [];
      const titles = [];
      for (let k = 0; k < 64; k++) {
        v.push(A.meter().radio);
        const n = A.nowPlaying();
        if (!titles.includes(n?.title)) titles.push(n?.title);
        await new Promise((r) => setTimeout(r, 250));
      }
      const body = v.slice(16);
      return { from: np.title, titles, minDbAfterTuneIn: Math.min(...body), maxDb: Math.max(...body), trace: body.map((x) => Math.round(x)).join(' ') };
    })()`,
  },
];

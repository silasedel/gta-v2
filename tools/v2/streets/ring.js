// nearRingReady check: teleport far, then back to the robbery block, and time the ring
(async () => {
  const st = game.city.streamer;
  const t0 = performance.now();
  game.teleport(400, undefined, -100, 0);
  await new Promise((r) => setTimeout(r, 1500));
  game.teleport(2421.9, undefined, -755.4, 0);
  const before = st.readyAround(2421.9, -755.4, 220);
  const res = await st.nearRingReady(2421.9, -755.4, { r: 220, maxMs: 30000, renderer: game.renderer });
  const around = st.readyAround(2421.9, -755.4, 220);
  return JSON.stringify({ before, res, around, flag: { ...st.nearRing }, total: Math.round(performance.now() - t0) });
})()

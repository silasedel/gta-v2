// QA Nov 21 z-fight items re-checked with the QA sweep's own down views (tools/v2/qa_nov21/sweep.mjs): the Everglades
// airboat camp (ocean <-> terrain) and downtown (shop:id1971 <-> facade / shop glass). Run plain and with
// --q "&seaband=0&doorproud=0" --suffix _old
const view = (x, z, h) =>
  `(() => { const P = game.player.position.clone(), hh = ${h}; const E = [P.x - Math.sin(hh) * 3, P.y + 7, P.z - Math.cos(hh) * 3], L = [P.x + Math.sin(hh) * 9, P.y, P.z + Math.cos(hh) * 9]; game.cameraOverride = (dt, cam) => { cam.position.set(...E); cam.lookAt(...L); return true; }; return 1; })()`;
const tp = (x, z, h) =>
  `(() => { game.timeOfDay = 11.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(${x}, undefined, ${z}, ${h}); return 1; })()`;
const ZF = `game.zfight({ scale: 0.5 }).then((x) => { delete x.overlay; return JSON.stringify({ flagged: x.flagged, pairs: (x.pairs || []).slice(0, 6).map((p) => p.px + ' ' + p.a + ' <-> ' + p.b + ' @ ' + p.at) }); })`;
export default [
  { name: 'tp glades', eval: tp(-1677, -879.3, 3.1415), wait: 14 },
  {
    name: 'view glades',
    eval: view(-1677, -879.3, 3.1415),
    wait: 3,
    shot: 'qazf_glades_down{S}.png',
  },
  { name: 'zf glades', eval: ZF },
  { name: 'tp downtown', eval: tp(430.3, -158.1, -1.375), wait: 14 },
  {
    name: 'view downtown',
    eval: view(430.3, -158.1, -1.375),
    wait: 3,
    shot: 'qazf_downtown_down{S}.png',
  },
  { name: 'zf downtown', eval: ZF },
];

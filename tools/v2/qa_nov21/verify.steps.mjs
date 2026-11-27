// QA Nov 21: close looks at single findings of the sweep (float / sink audit, a car overlap) to sort real ones from
// audit noise. Each: go there at noon, describe what is there, aim a camera, screenshot.
const LOOK = (id, x, z, dist = 6, hgt = 2.2) => [
  {
    name: id + ' go',
    eval: `(async () => { game.cameraOverride = null; return JSON.stringify(await __qa.goArea(${x}, ${z} + 14, 0, 40)); })()`,
    wait: 3,
  },
  {
    name: id + ' what',
    eval: `(() => { const o = __qa.objects(${x}, ${z}, 3).sort((a, b) => a.d - b.d).slice(0, 6); const gy = __qa.physY(${x}, ${z}, 40, true); return JSON.stringify({ gy, o: o.map((q) => ({ kind: q.kind, label: q.label, d: +(+q.d).toFixed(2), base: q.box ? +q.box.min.y.toFixed(2) : null, top: q.box ? +q.box.max.y.toFixed(2) : null })) }); })()`,
  },
  {
    name: id + ' aim',
    eval: `(() => { const gy = __qa.physY(${x}, ${z}, 40, true) ?? 0; __qa.aim(${x}, gy, ${z}, 0.6, 0.8, ${dist}, ${hgt}); return 1; })()`,
    wait: 3,
    shot: `verify_${id}.jpg`,
  },
];
export default [
  {
    name: 'setup',
    eval: `(() => { game.timeExternal = true; game.timeOfDay = 12; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); return 1; })()`,
  },
  ...LOOK('dt_sunk_countryside', 422.64, -178.23),
  ...LOOK('dt_float_countryside', 419.29, -157.6),
  ...LOOK('dt_float_city', 452.66, -155.6, 5, 1.8),
  ...LOOK('bk_overlap_van_bus', -38.02, 1624.41, 10, 4),
  ...LOOK('bk_float_sign', -32.4, 1738.15, 8, 3),
  ...LOOK('gl_float_fx_panels', -1638.44, -884.25, 7, 3),
  ...LOOK('beach_float_mannequin', 2676.01, -715.53, 4, 1.6),
  { name: 'free', eval: `(() => { game.cameraOverride = null; return 1; })()` },
];

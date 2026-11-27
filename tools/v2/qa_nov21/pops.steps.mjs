// QA Nov 21: pop-in and flicker near the camera. Drive 25 s through downtown and Brickell (day) and downtown at night,
// and stand still 10 s on the downtown sidewalk with the follow camera orbiting slowly: page.js popWatch lists meshes
// that appear within 35 m after the first sample and meshes that flip hidden / shown twice within 2 s while in view.
const GO = (x, z) =>
  `(async () => { const sp = __qa.sidewalkNear(${x}, ${z}); return JSON.stringify(await __qa.goArea(sp.x, sp.z, sp.h || 0, 40)); })()`;
const DRIVE = (tag) => [
  {
    name: tag + ' drive',
    eval: `(async () => JSON.stringify(await __qn.driveStart(14, 40)))()`,
    wait: 3,
  },
  {
    name: tag + ' pops',
    eval: `(async () => JSON.stringify(await __qn.popWatch(25, 100, 90, 35)))()`,
    shot: `pops_${tag}.jpg`,
  },
  {
    name: tag + ' stop',
    eval: `(() => { __qn.driveStop(); try { game.exitVehicle(); } catch (e) {} return 1; })()`,
    wait: 2,
  },
];
export default [
  {
    name: 'setup',
    eval: `(() => { game.timeExternal = true; game.timeOfDay = 12; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); return 1; })()`,
  },
  { name: 'dt go', eval: GO(407, -110), wait: 4 },
  {
    name: 'dt orbit pops',
    eval: `(async () => { let a = 0; const id = setInterval(() => { a += 0.05; game.cameraYaw = (game.cameraYaw || 0) + 0.05; }, 100); const r = await __qn.popWatch(10, 100, 90, 35); clearInterval(id); return JSON.stringify(r); })()`,
  },
  ...DRIVE('downtown'),
  { name: 'bk go', eval: GO(0, 1760), wait: 4 },
  ...DRIVE('brickell'),
  { name: 'night', eval: `(() => { game.timeOfDay = 22; return 1; })()` },
  { name: 'dt go 2', eval: GO(407, -110), wait: 4 },
  ...DRIVE('downtown_night'),
];

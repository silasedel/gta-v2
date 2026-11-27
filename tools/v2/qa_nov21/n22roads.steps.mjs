// QA Nov 22 roads sweep: a short drive through each district at daytime (normal follow camera, a real car moved along
// the road graph), 3 shots each plus traffic state. Pick districts with --q is not possible, so the area list comes from
// the env var N22_AREAS (comma list of keys below).
//   SL_PORT=52xx N22_AREAS=downtown,brickell node tools/v2/qa_nov21/run.mjs n22roads --q "&crashinjury=0"
const ALL = {
  downtown: [407, -110],
  brickell: [0, 1760],
  havana: [-660, -55],
  beach: [2332, -660],
  sobe: [2398, 660],
  edgewater: [308, -1452],
  causeway: [-700, -3492],
  macarthur: [-900, -250],
  homestead: [-1320, 3190],
  keylargo: [-1155, 5500],
  marathon: [-2783, 6600],
  keywest: [-4895, 5940],
  glades: [-1180, -700],
  naples: [-4730, -220],
  fortmyers: [-5335, -3960],
  clewiston: [-1540, -2805],
  // the bay crossings (fictional names in this map): north causeway (State Road 946), the port causeway (State Road 920),
  // the Key Biscayne-style crossing south of Brickell (State Road 968); Everglades: Snake Rd, Sawgrass Rd, Janes Scenic Dr
  tuttle: [1992, -894],
  macarthur2: [888, 807],
  rick: [543, 1303],
  snake: [-2797, -74],
  sawgrass: [-2429, -2627],
  janes: [-2544, 3192],
};
const pick = (process.env.N22_AREAS || 'downtown,brickell').split(',');
const STATE = `JSON.stringify({ P: [game.player.position.x, game.player.position.y, game.player.position.z].map((x) => Math.round(x * 10) / 10), d: __qn.driving(), cars: (() => { const c = __qn.cars(90); return { n: c.n, overlap: c.overlap.length, air: c.air.length, sunk: c.sunk.length, o: c.overlap.slice(0, 2), a: c.air.slice(0, 2), s: c.sunk.slice(0, 2) }; })(), people: (() => { const p = __qn.people(40); return { n: p.n, float: p.float.length, sink: p.sink.length, inWall: p.inWall.length }; })() })`;
const steps = [
  {
    name: 'setup',
    eval: `(() => { game.timeExternal = true; game.timeOfDay = 11.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); return 1; })()`,
  },
];
for (const k of pick) {
  const c = ALL[k];
  steps.push({
    name: k + ' go',
    eval: `(async () => { const sp = __qa.sidewalkNear(${c[0]}, ${c[1]}); const r = await __qa.goArea(sp.x, sp.z, sp.h || 0, 20); return JSON.stringify(r); })()`,
    wait: 3,
  });
  steps.push({ name: k + ' gaps', eval: '__qn.gapsStart()', log: false });
  steps.push({
    name: k + ' drive',
    eval: `(async () => JSON.stringify(await __qn.driveStart(15, 40)))()`,
    wait: 5,
  });
  for (let i = 0; i < 2; i++) {
    steps.push({
      name: `${k} t${i}`,
      eval: STATE,
      wait: 6,
      shot: `n22r_${k}_${i}.jpg`,
    });
  }
  steps.push({
    name: k + ' end',
    eval: `(() => { const s = ${STATE}; __qn.driveStop(); return s + ' ' + JSON.stringify(__qn.gapsStop()); })()`,
  });
  steps.push({
    name: k + ' exit',
    eval: `(() => { try { game.exitVehicle(); } catch (e) {} return 1; })()`,
    wait: 1,
  });
}
export default steps;

// The HUD area name in the Everglades west of the city (was "Miami International Airport") and at the airport itself.
const AREA = `(() => { const el = [...document.querySelectorAll('*')].find((e) => e.className && String(e.className).includes('area') && e.querySelector?.('span')); return { district: game.city.districtAt(game.player.position.x, game.player.position.z), hud: el ? el.textContent.trim().slice(0, 80) : null }; })()`;
export default [
  {
    name: 'tp glades',
    eval: `(() => { game.timeOfDay = 12; game.teleport(-2600, undefined, 1200, 0); return 1; })()`,
    wait: 9,
    shot: 'label_everglades_west.png',
  },
  { name: 'area', eval: AREA },
  {
    name: 'probe',
    eval: `[[-2600,1200],[-2000,2000],[-1210,1045],[-800,900],[-2900,600]].map(([x,z]) => x + ',' + z + ' ' + game.city.districtAt(x, z))`,
  },
  {
    name: 'tp airport',
    eval: `(() => { game.teleport(-1210, undefined, 1045, 0); return 1; })()`,
    wait: 9,
    shot: 'label_airport.png',
  },
  { name: 'area', eval: AREA },
];

// Cars you take and keep (big update plan §6c / §6d / §13; audit Nov 20 items 8, 16, 17, 18): the home garage and the
// reported-stolen rule (garage.js), alarms and trackers by car age and value (security.js), fuel and EV charging at the
// gas stations (fuel.js, stations.js), and trunk storage (trunk.js). One per-frame updater; everything else hooks the
// game's events. game.ownership exposes the parts for tools and missions.  ?carlife=0 turns it all off.
import { createChip } from './common.js';
import { createBlips } from './blips.js';
import { createStations } from './stations.js';
import { createSecurity } from './security.js';
import { createFuel } from './fuel.js';
import { createTrunk } from './trunk.js';
import { createGarage } from './garage.js';

export const order = 196; // after the core systems (5), the vehicles and gameplay (main.js) and the service trucks (190)

export function initV2(game) {
  if (/[?&]carlife=0\b/.test(location.search)) return;
  if (!game.vehicles) return;
  const own = {
    chipTop: createChip({ top: 84 }),
    chipLow: createChip({ top: 124 }),
    blips: createBlips(game),
    forceSpot: false,
  };
  own.stations = createStations(game);
  own.security = createSecurity(game, own);
  own.fuel = createFuel(game, own);
  own.trunk = createTrunk(game, own);
  own.garage = createGarage(game, own);

  // a fuel blip on every station that is loaded
  const stationBlips = new Map();
  game.on?.('fuel:station', ({ station }) => {
    if (!station || stationBlips.has(station.id) || station.id === 'home')
      return;
    stationBlips.set(
      station.id,
      own.blips.add({
        x: station.x,
        z: station.z,
        icon: 'fuel',
        color: '#7fe08c',
        label: station.name,
        prio: 60,
        size: 7,
      }),
    );
  });

  let blipT = 0;
  const parts = ['stations', 'security', 'fuel', 'trunk', 'garage'];
  game.updaters?.push(function carLife(dt) {
    if (!(dt > 0) || game.ui?.paused) return;
    for (const k of parts) {
      try {
        own[k].update(Math.min(dt, 0.1));
      } catch (e) {
        if (!own['err_' + k]) {
          own['err_' + k] = true;
          console.error('[carlife] ' + k, e);
        }
      }
    }
    // drop blips of stations that streamed out (every 2 s)
    blipT -= dt;
    if (blipT <= 0 && stationBlips.size) {
      blipT = 2;
      const live = new Set(own.stations.all().map((s) => s.id));
      for (const [id, b] of stationBlips)
        if (!live.has(id)) {
          own.blips.remove(b);
          stationBlips.delete(id);
        }
    }
  });
  game.ownership = own;
}

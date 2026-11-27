// POLICE track: the hospital and station lots claim their ground at startup (order 2, right after the world reservations
// of src/world/reserve.v2.js and before most tiles build), so what the city would put there stays off it:
//   - game.reserve (src/world/reserve.js): the city's library building models (a garage, an office block) are not drawn
//     on the lot and get no collider;
//   - the house-lot reservations (src/world/setpieces/houses/lots.js reserve / reservedAt): the trees, palms and street
//     scatter of the tile builder skip the lot and its front yard, and no house is generated on it;
//   - the shared placement index (src/world/ground/occupancy.js): the world dressing's palms, sea grape and oaks and
//     the street props ask it before they stand anywhere, so a grid of footprints over the lot keeps them off.
// The lot reserved per site is the first of its table (police/civicSites.js); police/civic.js builds on it.
import { CIVIC_LOTS } from './civicSites.js';
import { lots as houseLots } from '../../world/setpieces/houses/lots.js';
import { occupancy } from '../../world/ground/occupancy.js';

export const order = 2;

// the building's footprint plus its front yard (out to the road edge), as one rectangle turned like the lot
export function lotGround(lot) {
  const yard = lot.yard || 9;
  const h = lot.heading;
  const half = yard / 2;
  return {
    x: lot.x + Math.sin(h) * half,
    z: lot.z + Math.cos(h) * half,
    hw: lot.halfFront + 1,
    hd: lot.halfDepth + half + 1,
    ry: h,
  };
}

// circles of 5 m every 7 m over the lot rectangle (the index is circles; tall plants also test their crowns)
function occupyLot(g, owner) {
  const c = Math.cos(g.ry),
    s = Math.sin(g.ry);
  for (let u = -g.hw; u <= g.hw + 0.1; u += 7)
    for (let v = -g.hd; v <= g.hd + 0.1; v += 7)
      occupancy.add({
        x: g.x + u * c + v * s,
        z: g.z - u * s + v * c,
        r: 5,
        h: 12,
        kind: 'civic',
        src: 'civic',
        owner,
      });
}

export async function initV2(game) {
  const out = [];
  for (const kind of ['hospital', 'police'])
    for (const [name, list] of Object.entries(CIVIC_LOTS[kind] || {})) {
      const lot = [].concat(list)[0];
      if (!lot) continue;
      const g = lotGround(lot);
      const tag = 'civic:' + kind + ':' + name;
      try {
        game.reserve?.add?.(
          { x: g.x, z: g.z, hw: g.hw, hd: g.hd, ry: g.ry },
          tag,
          'clear',
        );
        // a lot taken over from a small map building: its library model goes too (ours stands over its footprint)
        if (lot.id != null) game.reserve?.addBuilding?.(lot.id, tag, 'clear');
        houseLots.reserve({ ...g, id: tag });
        occupyLot(g, tag);
        lot.preReserved = tag;
        out.push(tag);
      } catch (e) {
        console.warn('[civic] reserve', name, e);
      }
    }
  game.civicReserved = out;
}

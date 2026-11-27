// World reservations: registers the hand-placed sites the game knows about in src/world/reserve.js, so the city's
// library building models stay off them (Nov 20, lead: "make placement self-reconciling").
//   at once (order 1, before most tiles build): the layout's set pieces (Nico's house lot and yard with the garage bays,
//     the school, the Keys sign, the Keys bar), the story sets with fixed sites (the robbery block's shop and cafe
//     buildings and frame, the casino plaza spots)
//   story-used storefront interiors (the missions' named shops) keep their buildings; other interiors are re-hosted
//   every 2 s afterwards (systems that place their sites at run time): metro entrances, town plans (every reserved footprint of src/world/setpieces/towns), police / hospital respawn signs
// API: game.reserve = reserved (add / addBuilding / hit / hitBuilding / stats / list). ?reserve=0 = nothing registered.
import { reserved } from './reserve.js';
import {
  FRAME as ROBBERY_FRAME,
  SHOP_LOT,
  CAFE_LOT,
} from '../story/sets/robberyBlock.js';
import { CASINO_SPOTS } from '../story/sets/casinoExterior.js';
import { SHOPS as STORY2_SHOPS } from '../story/missions/lib/story2.js';

// story3's storefronts (src/story/missions/lib/story3.js SHOPS3, not exported): the dive shop, the jewelers, the florist
const STORY3_SHOP_IDS = { diveShop: 4520, jewelers: 4538, florist: 4519 };

export const order = 1;

// a polygon as a covering circle (centroid, farthest vertex + pad)
function polyCircle(P, pad = 2) {
  let x = 0,
    z = 0;
  for (const p of P) {
    x += p[0];
    z += p[1];
  }
  x /= P.length;
  z /= P.length;
  let r = 0;
  for (const p of P) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z));
  return { x, z, r: r + pad };
}

export async function initV2(game) {
  game.reserve = reserved;
  if (/[?&]reserve=0\b/.test(globalThis.location?.search || '')) return;
  // ---------------------------------------------------------------- static sites
  let layout = null;
  try {
    layout = await (
      await fetch(
        (import.meta.env?.BASE_URL ?? '/') + 'assets/world/layout.json',
        {
          cache: 'no-cache',
        },
      )
    ).json();
  } catch (e) {
    /* no layout: the run-time sites still register */
  }
  const SET_R = { keys_sign: 12, keys_bar: 20 };
  for (const sp of layout?.setpieces || []) {
    if (Array.isArray(sp.lot) && sp.lot.length > 2)
      reserved.add(
        polyCircle(sp.lot, sp.id === 'nico_house' ? 14 : 2),
        'setpiece:' + sp.id,
      );
    else
      reserved.add(
        { x: sp.x, z: sp.z, r: SET_R[sp.id] ?? 15 },
        'setpiece:' + sp.id,
      );
  }
  // story sets: the robbery block (its shop and cafe host buildings, and the block frame) and the casino plaza spots
  const sfs = game.city?.storefronts || [];
  // story-used storefront interiors keep the building they were written for (named shops of the missions); every other
  // storefront's interior is re-hosted on its library model (src/world/interiors/engine.js rehost)
  const storyShops = [
    ['robbery', SHOP_LOT],
    ['robbery', CAFE_LOT],
    ...Object.entries(STORY2_SHOPS || {}).map(([k, v]) => [k, v.id]),
    ...Object.entries(STORY3_SHOP_IDS),
  ];
  for (const [k, id] of storyShops) {
    const sf = sfs.find((s) => s.id === id);
    if (sf?.buildingId != null)
      reserved.addBuilding(sf.buildingId, 'story:' + k, 'noLib');
  }
  reserved.add(
    { x: ROBBERY_FRAME.x, z: ROBBERY_FRAME.z, r: 10 },
    'story:robbery',
  );
  for (const s of Object.values(CASINO_SPOTS || {}))
    if (Number.isFinite(s?.x))
      reserved.add({ x: s.x, z: s.z, r: 7 }, 'story:casino');

  // ---------------------------------------------------------------- run-time sites (polled)
  const seen = new Set();
  function once(key, fn) {
    if (seen.has(key)) return;
    seen.add(key);
    try {
      fn();
    } catch (e) {
      /* a malformed record: skipped */
    }
  }
  function poll() {
    for (const st of game.metro?.stations || [])
      if (Number.isFinite(st.kx) && Number.isFinite(st.kz))
        once('metro:' + st.name, () =>
          reserved.add({ x: st.kx, z: st.kz, r: 9 }, 'metro'),
        );
    for (const T of game.towns?.list || [])
      if (T.plan?.reserved)
        once('town:' + T.name, () => {
          for (const q of T.plan.reserved)
            reserved.add(
              { x: q.x, z: q.z, hw: q.hw, hd: q.hd, ry: q.ry },
              'town:' + T.name,
            );
        });
    for (const sp of game.respawn?.spots?.() || [])
      if (sp?.sign)
        once('respawn:' + sp.name, () =>
          reserved.add({ x: sp.x, z: sp.z, r: 4 }, 'respawn'),
        );
  }
  let t = 0;
  game.updaters.push((dt) => {
    if ((t -= dt) > 0) return;
    t = 2;
    poll();
  });
}

// Strip malls (Nov 21): the sites of sites.js are built with the strip-mall kit (kit.js) in place of their map buildings.
// At once (order 2, right after reserve.v2.js and before the tiles around them build):
//   - the host building is reserved with mode 'replace' (src/world/reserve.js): no procedural shell / shop front / collider
//   - the lot's rectangles go into the house-lots reservations (setpieces/houses/lots.js), so the city leaves its street
//     props (lamps, trees, bins, hydrants) out of the lot
//   - the hosted storefront is flagged: sf.hostSigns (the strip mall carries its signs: the interior's front dressing skips
//     its fascia sign, blade sign and lamps), sf.shellAwning (the walkway is its canopy: no awning, no roll-down shutter),
//     sf.hostFront (style of its glass front)
// The strip mall itself is built the first time the camera comes within 900 m (textures and models load then), parked
// pickups are spawned once the player is within 160 m. game.stripMall = { sites, built, info() }. ?strip=0 = off.
import { SITES, toWorld } from './sites.js';
import { lots as houseLots } from '../setpieces/houses/lots.js';

export const order = 2;

export async function initV2(game) {
  const OFF = /[?&]strip=0\b/.test(globalThis.location?.search || '');
  const state = { sites: SITES, built: new Map(), off: OFF };
  game.stripMall = {
    ...state,
    info: () => [...state.built.values()].map((h) => (h.info ? h.info() : h)),
  };
  if (OFF) return;
  const sfs = game.city?.storefronts || [];
  const active = [];
  // a hosted storefront: its building replaced, the interior contract stamped (tilebuild.js annotateStorefronts does
  // it when it cuts a shop shell; with the building replaced no shell is cut, and without it the interior never builds)
  const host = (sf, tag, o = {}) => {
    game.reserve?.addBuilding?.(sf.buildingId, tag, 'replace');
    sf.hostSigns = true;
    sf.shellAwning = true;
    sf.hostFront = o.hostFront || null;
    sf.stripMall = o.id || tag;
    if (sf.doorW === undefined) {
      const GF = o.hostGF ?? 4.2,
        fc = sf.facing || 0;
      sf.h = +(GF - 0.02 - (sf.y || 0)).toFixed(2);
      sf.doorW = 1.9;
      sf.doorH = 2.75;
      sf.doorX = +(
        ((sf.fx ?? sf.x) - sf.x) * -Math.cos(fc) +
        ((sf.fz ?? sf.z) - sf.z) * Math.sin(fc)
      ).toFixed(2);
      sf._gf = GF;
    }
  };
  for (const site of SITES) {
    if (site.enabled === false) continue;
    const sf = sfs.find((s) => s.id === site.storefront);
    if (!sf || sf.buildingId == null) continue;
    host(sf, 'stripmall:' + site.id, site);
    // the cafe across the street (cafe.js), in its own storefront's frame
    if (site.cafe) {
      const cf = sfs.find((s) => s.id === site.cafe.storefront);
      if (cf && cf.buildingId != null) {
        host(cf, 'stripmall:' + site.id + ':cafe', { id: site.id + ':cafe' });
        site.cafe.frame = { x: cf.x, z: cf.z, heading: cf.facing };
        site.cafe.id = site.id + ':cafe';
      }
    }
    for (const r of site.reserve || []) {
      const w = toWorld(site, r.u, r.v);
      houseLots.reserve({
        x: w.x,
        z: w.z,
        hw: r.hw,
        hd: r.hd,
        ry: site.frame.heading,
      });
    }
    active.push(site);
  }
  if (!active.length) return;
  let kitP = null;
  const parked = new Set();
  let t = 0;
  game.updaters.push((dt) => {
    for (const h of state.built.values()) h.update?.();
    if ((t -= dt) > 0) return;
    t = 1;
    const cam = game.camera?.position,
      pl = game.player?.position;
    if (!cam) return;
    for (const site of active) {
      const d = Math.hypot(cam.x - site.frame.x, cam.z - site.frame.z);
      if (site.cafe?.frame && !state.built.has(site.cafe.id) && d < 900) {
        state.built.set(site.cafe.id, { pending: true });
        import('./cafe.js')
          .then((C) => {
            const st = (game.interiorsV2?.list || []).find(
              (x) => x.sf?.id === site.cafe.storefront,
            );
            return C.buildCafe(game, {
              ...site.cafe,
              W: st?.W ?? site.cafe.W,
              D: st?.D ?? site.cafe.D,
            });
          })
          .then((h) => state.built.set(site.cafe.id, h))
          .catch((e) => {
            console.warn('[stripmall] cafe failed', e);
            state.built.set(site.cafe.id, { failed: String(e?.message || e) });
          });
      }
      if (!state.built.has(site.id) && d < 900) {
        state.built.set(site.id, { pending: true });
        kitP ||= import('./kit.js');
        kitP
          .then((K) => K.buildStripMall(game, site))
          .then((h) => state.built.set(site.id, h))
          .catch((e) => {
            console.warn('[stripmall] build failed', site.id, e);
            state.built.set(site.id, { failed: String(e?.message || e) });
          });
      }
      if (
        pl &&
        !parked.has(site.id) &&
        Math.hypot(pl.x - site.frame.x, pl.z - site.frame.z) < 160 &&
        game.vehicles?.spawnParked
      ) {
        parked.add(site.id);
        for (const pk of site.parked || []) {
          // nose in: front bumper at the walk curb, rear short of the street (apron edge), facing the building
          const L = pk.L || 4.2;
          if (site.lot.walkV1 + 0.05 + L > site.lot.apronV) continue;
          const w = toWorld(site, pk.u, site.lot.walkV1 + 0.05 + L / 2);
          const look = {
            faded: [0xb8b4a8, 0.6],
            old: [0x5a6a72, 0.85],
            rusty: [0x7a6a52, 0.95],
          }[pk.look] || [null, 0.6];
          game.vehicles
            .spawnParked(pk.kind || 'compact', {
              x: w.x,
              z: w.z,
              heading: site.frame.heading + Math.PI,
              color: look[0] ?? undefined,
              wear: look[1],
              locked: true,
            })
            .catch(() => {});
        }
      }
    }
  });
}

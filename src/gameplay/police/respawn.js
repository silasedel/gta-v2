// POLICE track: where you come back after WASTED or BUSTED (GTA V rules, user Nov 20).
//   death   -> the NEAREST hospital to where you died (HOSPITAL_SITES: every district and town, the Keys and the
//              Everglades side included), at its entrance, facing out
//   arrest  -> the NEAREST police station (stations.js), on its steps, facing out
// A site is resolved once to a real spot: the front of the nearest building (city storefronts: the door side, out of
// the building's footprint) or else a sidewalk point next to the road, never water, never in the road; the heading
// points away from the building (or toward the street). A short establishing shot shows the building and the player
// walking out, then the normal camera takes over behind him.
// The impound lot for cars taken at an arrest is set next to the police headquarters, with a counter to pay and drive
// the car out (game.garage.release).
import * as THREE from 'three';
import { tryCall, hasLOS } from '../util.js';
import { help } from '../../jobs/kit.js';
import { createCivic } from './civic.js';

// Fictional hospitals near each district / town center of the map (tools/v2/map3 anchors); each snaps to a building
// front within SNAP_R at run time.
export const HOSPITAL_SITES = [
  { name: 'Southline General Hospital', x: 600, z: -300 },
  { name: 'Edgewater Memorial Hospital', x: 420, z: -1640 },
  { name: 'Liberty City Health Center', x: -620, z: -1150 },
  { name: 'Little Havana Community Hospital', x: -800, z: -240 },
  { name: 'Brickell Bay Medical Center', x: 150, z: 1900 },
  { name: 'Coconut Grove Medical Center', x: -500, z: 2400 },
  { name: 'Bayside Medical Center', x: 2300, z: -900 },
  { name: 'Ocean Drive Medical Center', x: 2400, z: 520 },
  { name: 'Key Biscayne Clinic', x: 1540, z: 2250 },
  { name: 'Airport West Medical Center', x: -1400, z: 1200 },
  { name: 'Miami Gardens Regional Hospital', x: 800, z: -2900 },
  { name: 'Opa-locka Community Clinic', x: -200, z: -2300 },
  { name: 'Hialeah Gardens Hospital', x: 300, z: -5000 },
  { name: 'Homestead Hospital', x: -1200, z: 3300 },
  { name: 'Florida City Clinic', x: -300, z: 3600 },
  { name: 'Key Largo Medical Center', x: -1050, z: 5600 },
  { name: 'Marathon Community Hospital', x: -2750, z: 6550 },
  { name: 'Lower Keys Medical Center', x: -4800, z: 6050 },
  { name: 'Everglades City Health Clinic', x: -3400, z: 3100 },
  { name: 'Glades General Hospital', x: -1450, z: -2700 },
  { name: 'Lakeside Hospital Okeechobee', x: -2150, z: -6350 },
  { name: 'Naples Community Hospital', x: -4650, z: -300 },
  { name: 'Caloosa Memorial Hospital', x: -5250, z: -3850 },
  { name: 'Charlotte Harbor Hospital', x: -4400, z: -3000 },
];
const SNAP_R = 320; // a building front this close to the site counts as its entrance
const IMPOUND_NEAR = { x: 407, z: -110 }; // next to the police headquarters
const IMPOUND_R = 7;

export function createRespawn(game, G, stations) {
  const P = game.player;
  const C = () => G.city;
  const cache = new Map();
  const b = C()?.bounds;
  const inB = (p) =>
    !b ||
    (p.x > b.minX + 20 &&
      p.x < b.maxX - 20 &&
      p.z > b.minZ + 20 &&
      p.z < b.maxZ - 20);
  const hospitals = HOSPITAL_SITES.filter(inB);
  // the hospital / station buildings themselves (police/civic.js); the storefront dressing below is the fallback
  const civic = tryCall('civic', () => createCivic(game, G), null);

  // free space in front of a spot (not inside a building, nothing right ahead)
  function clear(x, y, z, h) {
    const a = new THREE.Vector3(x, y + 1.1, z);
    const f = new THREE.Vector3(
      x + Math.sin(h) * 3,
      y + 1.1,
      z + Math.cos(h) * 3,
    );
    const up = new THREE.Vector3(x, y + 8, z);
    return hasLOS(game, a, f) && hasLOS(game, a, up);
  }
  function water(x, z) {
    return !!tryCall('isWater', () => C().isWater?.(x, z), false);
  }
  // not on the carriageway (the sidewalk or the lot beside it)
  function offRoad(x, z) {
    const ne = tryCall('edge', () => C().nearestEdge(x, z), null);
    return !ne || ne.dist > (ne.edge?.width || 10) / 2 + 0.8;
  }
  function ground(x, z) {
    return tryCall('ground', () => C().groundHeight?.(x, z), 0) ?? 0;
  }
  // the door side of the nearest building front: out of its footprint, facing away from it
  function fromStorefront(site) {
    const fronts =
      tryCall('fronts', () => C().storefrontsNear(site, SNAP_R), []) || [];
    fronts.sort(
      (p, q) =>
        Math.hypot(p.x - site.x, p.z - site.z) -
        Math.hypot(q.x - site.x, q.z - site.z),
    );
    for (const s of fronts.slice(0, 12)) {
      // one building, one purpose: a front already taken by another hospital / station is skipped
      if (
        [...cache.values()].some((c) => Math.hypot(c.x - s.x, c.z - s.z) < 14)
      )
        continue;
      const f = s.facing ?? 0;
      // the door step first, then a little closer to the front when the sidewalk is narrow
      for (const out of [2.2, 1.4, 0.8]) {
        const k = (s.d || 10) / 2 + out;
        const x = s.x + Math.sin(f) * k,
          z = s.z + Math.cos(f) * k;
        if (water(x, z) || !offRoad(x, z)) continue;
        const y = s.y ?? ground(x, z);
        if (!clear(x, y, z, f)) continue;
        return { x, y, z, heading: f };
      }
    }
    return null;
  }
  // a sidewalk point near the site, turned toward the nearest road
  function fromSidewalk(site) {
    for (let i = 0; i < 6; i++) {
      const p = tryCall(
        'sidewalk',
        () =>
          C().sidewalkPoint(site, 0, 160 + i * 60, null, { zoneLoose: true }),
        null,
      );
      if (!p || water(p.x, p.z) || !offRoad(p.x, p.z)) continue;
      const ne = tryCall('edge', () => C().nearestEdge(p.x, p.z), null);
      const h = ne ? Math.atan2(ne.point.x - p.x, ne.point.z - p.z) : 0;
      return { x: p.x, y: p.y ?? ground(p.x, p.z), z: p.z, heading: h };
    }
    return null;
  }
  // last resort: beside the nearest road, off the carriageway, facing it
  function fromRoad(site) {
    const ne = tryCall('edge', () => C().nearestEdge(site.x, site.z), null);
    if (!ne) return null;
    const e = ne.edge;
    const w = (e?.width || 10) / 2 + 2.5;
    let dx = site.x - ne.point.x,
      dz = site.z - ne.point.z;
    const l = Math.hypot(dx, dz);
    if (l < 0.5) {
      dx = 1;
      dz = 0;
    } else {
      dx /= l;
      dz /= l;
    }
    const x = ne.point.x + dx * w,
      z = ne.point.z + dz * w;
    return { x, y: ground(x, z), z, heading: Math.atan2(-dx, -dz) };
  }
  function resolve(kind, site) {
    const key = kind + ':' + site.name;
    const had = cache.get(key);
    if (had?.civic || (had && kind === 'impound')) return had;
    // the building is preferred over the storefront dressing, also after a dressing was put up while it could not be
    // placed (asked inside a physics step, or before its ground streamed in)
    if (kind !== 'impound') {
      const cs = civic?.site(kind, site.name, site);
      if (cs?.spot) {
        cs.spot.site = cs;
        if (had) dropDressing(had);
        cache.set(key, cs.spot);
        return cs.spot;
      }
    }
    if (had) return had;
    const s = fromStorefront(site) || fromSidewalk(site) || fromRoad(site);
    if (!s) return null;
    const spot = new THREE.Vector3(s.x, s.y, s.z);
    spot.heading = s.heading;
    spot.name = site.name;
    spot.kind = kind;
    // only the storefront answer depends on streamed colliders; keep the others for next time too
    cache.set(key, spot);
    if (kind === 'hospital' || kind === 'police')
      tryCall('sign', () => placeSign(spot));
    return spot;
  }
  // A monument sign beside the door (no hospital or station buildings in the map yet): white with a red cross for
  // a hospital, navy with the star for the police; it tells the player where he is the moment he comes back.
  const postGeo = new THREE.BoxGeometry(0.12, 1.1, 0.12);
  const panelGeo = new THREE.BoxGeometry(2.4, 0.9, 0.12);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x3a3d42,
    roughness: 0.6,
    metalness: 0.4,
  });
  function signTexture(spot) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const g = c.getContext('2d');
    const med = spot.kind === 'hospital';
    g.fillStyle = med ? '#f4f4f2' : '#1c2c4c';
    g.fillRect(0, 0, 512, 192);
    g.fillStyle = med ? '#d3202e' : '#d8b45a';
    if (med) {
      g.fillRect(40, 66, 100, 34);
      g.fillRect(73, 33, 34, 100);
    } else {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2,
          r = i % 2 ? 22 : 50;
        g.lineTo(90 + Math.cos(a) * r, 84 + Math.sin(a) * r);
      }
      g.fill();
    }
    g.fillStyle = med ? '#1d2228' : '#f2f2f2';
    g.font = 'bold 30px Arial, sans-serif';
    const words = spot.name.split(' ');
    const mid = Math.ceil(words.length / 2);
    g.fillText(words.slice(0, mid).join(' '), 172, 70);
    g.fillText(words.slice(mid).join(' '), 172, 108);
    g.font = 'bold 22px Arial, sans-serif';
    g.fillStyle = med ? '#d3202e' : '#d8b45a';
    g.fillText(med ? 'EMERGENCY' : 'POLICE', 172, 150);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function placeSign(spot) {
    const h = spot.heading ?? 0;
    const sx = Math.cos(h),
      sz = -Math.sin(h);
    const x = spot.x + sx * 4.4 + Math.sin(h) * 0.6,
      z = spot.z + sz * 4.4 + Math.cos(h) * 0.6;
    const y = ground(x, z);
    const tex = signTexture(spot);
    const face = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.7,
      emissive: 0x222222,
      emissiveMap: tex,
    });
    const g = new THREE.Group();
    const panel = new THREE.Mesh(panelGeo, [
      postMat,
      postMat,
      postMat,
      postMat,
      face,
      postMat,
    ]);
    panel.position.y = 1.45;
    g.add(panel);
    for (const px of [-0.9, 0.9]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, 0.55, 0);
      g.add(post);
    }
    g.position.set(x, y, z);
    g.rotation.y = h;
    g.name = 'respawn-sign:' + spot.name;
    game.scene.add(g);
    spot.sign = g;
    spot.entrance = buildEntrance(spot);
  }
  // the entrance itself: a canopy out from the front over the door with the fascia lettered EMERGENCY (white canopy,
  // red band) or POLICE (navy canopy, white band), on two posts at its outer corners
  function fasciaTexture(med) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = med ? '#c8202c' : '#f2f2f0';
    g.fillRect(0, 0, 1024, 96);
    g.fillStyle = med ? '#ffffff' : '#1c2c4c';
    g.font = 'bold 64px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(med ? 'EMERGENCY' : 'POLICE', 512, 52);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function buildEntrance(spot) {
    const med = spot.kind === 'hospital';
    const h = spot.heading ?? 0;
    const W = 6.2,
      D = 4.2,
      H = med ? 3.3 : 4.0; // above a shop awning when the station front is an old storefront
    const roofMat = new THREE.MeshStandardMaterial({
      color: med ? 0xeef0f0 : 0x1f2f4f,
      roughness: 0.6,
    });
    const tex = fasciaTexture(med);
    const band = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    });
    const g = new THREE.Group();
    // local frame: +z out of the building, the front wall at z = -2.2 (the spot is 2.2 m out from it)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W, 0.22, D), roofMat);
    roof.position.set(0, H, -2.2 + D / 2);
    g.add(roof);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(W, 0.62, 0.12), [
      roofMat,
      roofMat,
      roofMat,
      roofMat,
      band,
      roofMat,
    ]);
    fascia.position.set(0, H - 0.1, -2.2 + D + 0.06);
    g.add(fascia);
    for (const px of [-W / 2 + 0.15, W / 2 - 0.15]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, H, 10),
        postMat,
      );
      post.position.set(px, H / 2, -2.2 + D - 0.15);
      g.add(post);
    }
    g.position.set(spot.x, spot.y, spot.z);
    g.rotation.y = h;
    g.name = 'respawn-entrance:' + spot.name;
    game.scene.add(g);
    return g;
  }
  // when he comes back here: an ambulance in the bay at the curb (hospital), two cruisers out front (station)
  // build the site now (under the WASTED / BUSTED screen) so the respawn shot shows it
  function prepare(spot) {
    if (spot?.civic) tryCall('civic ensure', () => civic?.ensure(spot.site));
  }
  function arrive(spot) {
    if (spot?.civic) {
      prepare(spot);
      return;
    }
    if (!spot || spot.carsPlaced || !game.vehicles?.spawnParked) return;
    spot.carsPlaced = true;
    const ne = tryCall('edge', () => C().nearestEdge(spot.x, spot.z), null);
    if (!ne) return;
    let nx = spot.x - ne.point.x,
      nz = spot.z - ne.point.z;
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    const w = (ne.edge?.width || 10) / 2 - 1.3;
    const cx = ne.point.x + nx * w,
      cz = ne.point.z + nz * w;
    const tx = nz,
      tz = -nx;
    const heading = Math.atan2(tx, tz);
    const put = (key, along) =>
      game.vehicles
        .spawnParked(key, {
          x: cx + tx * along,
          z: cz + tz * along,
          heading,
          keepSpot: true,
          locked: true,
        })
        .then((v) => {
          if (v) v.respawnProp = true;
        })
        .catch(() => null);
    if (spot.kind === 'hospital') put('ambulance', 6);
    else {
      put('police', 6);
      put('police', -6);
    }
  }
  function dropDressing(spot) {
    for (const g of [spot.sign, spot.entrance]) if (g) g.parent?.remove(g);
  }
  function nearestSite(kind, pos) {
    const list = kind === 'hospital' ? hospitals : stations.list;
    let best = null,
      bd = Infinity;
    for (const s of list) {
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }
  // the respawn spot (a Vector3 with .heading, .name) for 'hospital' or 'police', nearest to pos
  function spot(kind, pos) {
    const site = nearestSite(kind, pos || P.position);
    return site ? resolve(kind, site) : null;
  }

  // ------------------------------------------------------------------ establishing shot
  // a wide shot of the building with the player at its door, pushing in for a few seconds; then the normal camera
  // sits behind him, looking out the way he faces
  let shot = null;
  function establish(s, secs = 3.2) {
    const h = s.heading ?? 0;
    const ox = Math.sin(h),
      oz = Math.cos(h);
    const sx = Math.cos(h),
      sz = -Math.sin(h);
    const from = new THREE.Vector3(
      s.x + ox * 17 + sx * 7,
      s.y + 7.5,
      s.z + oz * 17 + sz * 7,
    );
    const to = new THREE.Vector3(
      s.x + ox * 6 + sx * 2,
      s.y + 2.4,
      s.z + oz * 6 + sz * 2,
    );
    const look = new THREE.Vector3(s.x - ox * 3, s.y + 2.6, s.z - oz * 3);
    let t = 0;
    const fn = (dt, cam) => {
      t += dt;
      const k = Math.min(1, t / secs);
      const e = k * k * (3 - 2 * k);
      cam.position.lerpVectors(from, to, e);
      cam.lookAt(look);
      if (k >= 1) {
        if (game.cameraOverride === fn) game.cameraOverride = null;
        game.cameraYaw = h + Math.PI;
        return false;
      }
      return true;
    };
    shot = fn;
    game.cameraOverride = fn;
    game.cameraYaw = h + Math.PI;
  }
  function cancelShot() {
    if (shot && game.cameraOverride === shot) game.cameraOverride = null;
    shot = null;
  }

  // ------------------------------------------------------------------ impound (arrest)
  let lot = null;
  function impoundLot() {
    const g = game.garage;
    if (!g?.setImpoundLot) return null;
    if (lot) return lot;
    const s = resolve('impound', {
      name: 'Southline PD Impound',
      ...IMPOUND_NEAR,
    });
    if (!s) return null;
    lot = { pos: s, heading: s.heading, name: 'Southline PD Impound' };
    tryCall('setImpoundLot', () =>
      g.setImpoundLot({
        pos: [s.x, s.y, s.z],
        heading: s.heading,
        name: lot.name,
      }),
    );
    return lot;
  }
  // the car he was arrested in: his own goes to the impound lot (pay to get it back), a stolen one back to its owner
  function impound(v) {
    if (!v || v.isBoat || v.isAircraft) return null;
    const g = game.garage;
    const rec = tryCall('garage.of', () => g?.of?.(v), null);
    if (rec && g?.impound) {
      impoundLot();
      tryCall('impound', () => g.impound(rec.id, { reason: 'arrest' }));
      const fee = tryCall('fee', () => g.impoundFee(rec.id), 0) || 0;
      return { name: rec.name || 'your car', fee, owned: true };
    }
    // a few seconds later (he is at the station by then): a car still in the shader warm-up must not be freed under it
    const rm = game.vehicles?.remove;
    if (rm)
      setTimeout(
        () => tryCall('vehicles.remove', () => rm.call(game.vehicles, v)),
        4000,
      );
    return { name: 'the car', fee: 0, owned: false };
  }
  // at the lot: E pays the fee and the car is brought round
  function impoundTick() {
    const g = game.garage;
    if (!lot && g?.setImpoundLot && game.ready) impoundLot();
    if (!lot || !g?.records) return;
    const far =
      Math.hypot(P.position.x - lot.pos.x, P.position.z - lot.pos.z) >
      IMPOUND_R;
    const r =
      far || P.state.inVehicle
        ? null
        : g.records.find((x) => x.location?.kind === 'impound');
    if (!r) {
      help(game, 'impound', null);
      return;
    }
    const fee = tryCall('fee', () => g.impoundFee(r.id), 0) || 0;
    const money = fee.toLocaleString('en-US');
    help(
      game,
      'impound',
      `Press <b>E</b> to pay $${money} and take back ${r.name}`,
      { x: lot.pos.x, z: lot.pos.z }, // world prompt at the impound lot's gate
    );
    if (!game.input?.pressed?.('KeyE')) return;
    const h = lot.heading;
    const pos = [
      lot.pos.x + Math.sin(h) * 5,
      lot.pos.y,
      lot.pos.z + Math.cos(h) * 5,
    ];
    const res = tryCall(
      'release',
      () => g.release(r.id, { pos, heading: h + Math.PI / 2 }),
      null,
    );
    tryCall('notify', () =>
      game.hud?.notify?.(
        res?.ok
          ? `${r.name} released. $${fee.toLocaleString('en-US')} paid.`
          : `Not enough money: the release fee is $${fee.toLocaleString('en-US')}.`,
        3200,
      ),
    );
  }
  game.updaters?.push(() => tryCall('impoundTick', impoundTick));

  return {
    spot,
    prepare,
    arrive,
    civic,
    establish,
    cancelShot,
    impound,
    impoundLot,
    hospitals,
    get lot() {
      return lot;
    },
  };
}

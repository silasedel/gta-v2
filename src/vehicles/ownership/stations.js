// Where cars refuel. The gas stations in the world are the user's canopy station model (Models/Gas Stations/Gas Station 1,
// public/assets/models/buildings/gas_station.glb, placed on shop lots by src/world/miami/bldmodels.js). Its two pump
// islands are part of the model; this file knows where they are in the model's own frame and turns every placed station
// into pump spots (a car stops beside an island). The model has no EV chargers and the library has none, so each
// station gets two charger posts (built here, small and plain) against the restroom block, plus one at Nico's garage.
// The current map build places no gas station model, so the map's fuel sites (layout places.json `sites`, use 'fuel')
// get a pump canopy cut from that same model (public/assets/models/street/fuel_canopy.glb, tools/v2/garage/fuel_canopy.py)
// on the open ground between the site and its street, with colliders for the pumps and columns and two chargers.
//   stations.near(x, z, r) -> [{ id, name, x, z, spots: [{ x, y, z, ev }] }]
//   stations.add(def) -> a hand-placed station (missions, set pieces)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildPad, PAD_TOP } from './stationPad.js';

// model frame (meters, +Z = the street side): islands at x 6.7 and 20.7, a pump at z -6.2 and -0.8 on each
const ISLANDS_X = [6.7, 20.7];
const PUMPS_Z = [-6.2, -0.8];
const LANE = 2.7; // car center beside an island
// chargers against the restroom block (its front face is at z -6.3), cars nose in from the apron
const CHARGERS = [
  { x: -4.4, z: -5.75 },
  { x: -1.0, z: -5.75 },
];
const CHARGER_BAY_Z = -3.2;
// fuel_canopy.glb frame: islands at x -7.2 and 6.8, pumps at z -2.4 and 3.0, columns at the island ends (z -4.4, 5.4)
const CANOPY = {
  url: '/assets/models/street/fuel_canopy.glb',
  L: 17, // along local z (toward the street)
  W: 22,
  islandsX: [-7.2, 6.8],
  pumpsZ: [-2.4, 3.0],
  columnsZ: [-4.4, 5.4],
  chargers: [
    { x: -1.6, z: -7.6 },
    { x: 1.4, z: -7.6 },
  ],
  chargerBayZ: -5.0,
};
const SITE_R = 450; // build a site's canopy inside this range
const STATION_NAME = 'Fuel 24'; // the model's own (invented) emblem

const hashName = (s) => {
  let h = 7;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
};

export function createStations(game) {
  const list = new Map(); // id -> station
  const posts = new Map(); // id -> { group, body }
  let mats = null;

  // instance transform of bldmodels.js (collide): x' = x cos + z sin, z' = -x sin + z cos, mirrored in x when mir
  function toWorld(e, lx, lz) {
    const k = (e.s || 1) * (e.mir ? -1 : 1);
    const x = lx * k;
    const z = lz * (e.s || 1);
    const c = Math.cos(e.ry);
    const s = Math.sin(e.ry);
    return { x: e.x + x * c + z * s, z: e.z - x * s + z * c };
  }

  function fromEntry(id, e) {
    const spots = [];
    for (const ix of ISLANDS_X)
      for (const pz of PUMPS_Z)
        for (const side of [-1, 1]) {
          const p = toWorld(e, ix + side * LANE, pz);
          spots.push({ x: p.x, y: e.y, z: p.z, ev: false });
        }
    const chargers = CHARGERS.map((c) => {
      const p = toWorld(e, c.x, c.z);
      const bay = toWorld(e, c.x, CHARGER_BAY_Z);
      spots.push({ x: bay.x, y: e.y, z: bay.z, ev: true });
      return { x: p.x, y: e.y, z: p.z, ry: e.ry };
    });
    const n = hashName(id) % 90;
    return {
      id,
      name: n < 30 ? STATION_NAME : `${STATION_NAME} #${n}`,
      x: e.x,
      z: e.z,
      y: e.y,
      spots,
      chargers,
    };
  }

  // the library's placed stations come and go with the tiles near the player
  let scanT = 0;
  function scan() {
    const E = globalThis.__libBuildings?.entries;
    if (!E) return;
    const seen = new Set();
    for (const [bid, e] of E) {
      if (e.name !== 'gas_station') continue;
      const id = 'gs:' + bid;
      seen.add(id);
      if (!list.has(id)) {
        const st = fromEntry(id, e);
        list.set(id, st);
        game.emit?.('fuel:station', { station: st });
      }
    }
    for (const id of [...list.keys()])
      if (id.startsWith('gs:') && !seen.has(id)) {
        list.delete(id);
        dropPosts(id);
      }
  }

  // ---------------------------------------------------------------- map fuel sites without a station model
  const sitesTried = new Set();
  let canopyGltf = null;
  function loadCanopy() {
    canopyGltf ||= import('three/addons/loaders/GLTFLoader.js').then(
      ({ GLTFLoader }) =>
        new Promise((res, rej) =>
          new GLTFLoader().load(
            CANOPY.url,
            (g) => res(g.scene),
            undefined,
            rej,
          ),
        ),
    );
    return canopyGltf;
  }
  // the canopy's spot: between the site and its street, long side along the street, on open ground
  // the canopy's spot: between the site and its street, square to the street (local +z faces it), on open ground
  function siteFrame(site) {
    const G = game.city?.roadGraph;
    const r = G?.nearestEdge?.(site.x, site.z, {}, 90);
    if (!r) return null;
    const dx = r.point.x - site.x;
    const dz = r.point.z - site.z;
    const d = Math.hypot(dx, dz) || 1;
    // the street's own direction, so the forecourt lines up with the curb even at a corner
    let tx = r.dir?.x ?? dz / d;
    let tz = r.dir?.z ?? -dx / d;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    let nx = -tz;
    let nz = tx;
    if (nx * dx + nz * dz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const heading = Math.atan2(nx, nz);
    const P = game.placement;
    const half = (r.edge?.width || 8) / 2;
    const toCurb = nx * dx + nz * dz - half; // site -> curb line, measured square to the street
    const shop = (site.r || 8) + 1; // keep clear of the site's own building
    const front = toCurb - CANOPY.L / 2 - 4; // room for the lanes between the canopy and the curb
    const cands = [];
    // in front of the building first, then sliding along the street (corner lots, a neighbor in the way), then beside it
    for (const t of [0, 8, -8, 16, -16, 24, -24, 32, -32])
      for (let k = front; k >= 0; k -= 2) cands.push([k, t]);
    for (const side of [1, -1])
      cands.push([Math.max(0, front), side * (shop + CANOPY.W / 2 + 3)]);
    for (const [k, t] of cands) {
      // the forecourt (canopy plus lanes) must stay off the site's own building
      if (Math.abs(t) < CANOPY.W / 2 + 4 + shop && k < CANOPY.L / 2 + 3 + shop)
        continue;
      const x = site.x + nx * k + tx * t;
      const z = site.z + nz * k + tz * t;
      // buildings and walls block it; trees and small props are cleared from the footprint afterward
      const q = P?.clearSpot
        ? P.clearSpot(x, z, heading, CANOPY.L, CANOPY.W, 6)
        : [x, z];
      if (!q) continue;
      const curbZ = nx * (r.point.x - q[0]) + nz * (r.point.z - q[1]) - half;
      return { x: q[0], z: q[1], ry: heading, curbZ };
    }
    return null;
  }
  // the forecourt in the canopy frame: the slab reaches the curb, trees and props inside it (plus 2 m) go
  function padExtent(f) {
    return {
      halfW: CANOPY.W / 2 + 4,
      back: -CANOPY.L / 2 - 3,
      front: Math.max(CANOPY.L / 2 + 2, f.curbZ - 0.2),
    };
  }
  async function buildSite(site, id) {
    const f = siteFrame(site);
    if (!f) {
      console.info('[fuel] no open ground for a canopy at site', id); // left as the map has it
      return;
    }
    // the slab sits on the highest grade under it (never sunk into a rise); the lowest sets how deep its edge goes
    const e0 = { x: f.x, z: f.z, ry: f.ry, s: 1, mir: 0 };
    const ext0 = padExtent(f);
    let gMax = -Infinity;
    let gMin = Infinity;
    for (let lx = -ext0.halfW; lx <= ext0.halfW; lx += ext0.halfW / 3)
      for (
        let lz = ext0.back;
        lz <= ext0.front;
        lz += (ext0.front - ext0.back) / 6
      ) {
        const w = toWorld(e0, lx, lz);
        const gy = game.city?.groundHeightAt?.(w.x, w.z);
        if (!Number.isFinite(gy)) continue;
        gMax = Math.max(gMax, gy);
        gMin = Math.min(gMin, gy);
      }
    if (!Number.isFinite(gMax))
      gMax = gMin = game.city?.groundHeightAt?.(f.x, f.z) ?? 0;
    const y = gMax;
    const e = { ...e0, y };
    let scene;
    try {
      scene = await loadCanopy();
    } catch (err) {
      console.warn('[fuel] canopy model', err);
      return;
    }
    const g = new THREE.Group();
    g.name = 'fuel_station';
    const canopy = scene.clone(true);
    canopy.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    // the model's pumps stand 15 cm up and its columns 12 cm (it had its own apron): set them onto the slab top
    canopy.position.y = PAD_TOP - 0.15;
    canopy.traverse((o) => {
      if (o.isMesh && /light/i.test(o.material?.name || ''))
        lamps.push(o.material);
    });
    g.add(canopy);
    // the canopy's down-lights: a glow on the light panels and one soft fill over the forecourt at night
    const fill = new THREE.PointLight(0xfff1dc, 0, 26, 1.6);
    fill.position.set(0, 5.2, 0);
    g.add(fill);
    nightLights.push({ fill, mats: lamps.slice() });
    lamps.length = 0;
    const ext = padExtent(f);
    const bays = [];
    for (const ix of CANOPY.islandsX)
      for (const pz of CANOPY.pumpsZ)
        for (const side of [-1, 1]) bays.push({ x: ix + side * 2.7, z: pz });
    const lanes = [...new Set(bays.map((b) => b.x))];
    g.add(
      buildPad({
        ...ext,
        cutHalf: ext.halfW - 3,
        bays,
        lanes,
        drop: gMax - gMin,
      }),
    );
    g.position.set(f.x, y, f.z);
    g.rotation.y = f.ry;
    game.scene?.add(g);
    const cleared = clearFootprint(e, ext, 2);
    const solids = [];
    for (const ix of CANOPY.islandsX) {
      for (const pz of CANOPY.pumpsZ)
        solids.push({ ...toWorld(e, ix, pz), hx: 0.45, hz: 0.75 });
      for (const cz of CANOPY.columnsZ)
        solids.push({ ...toWorld(e, ix, cz), hx: 0.4, hz: 0.4 });
    }
    const bodies = addSolids(solids, y, f.ry);
    bodies.push(...padColliders(e, ext));
    const spots = bays.map((b) => ({ ...toWorld(e, b.x, b.z), y, ev: false }));
    const chargers = CANOPY.chargers.map((c) => {
      spots.push({ ...toWorld(e, c.x, CANOPY.chargerBayZ), y, ev: true });
      return { ...toWorld(e, c.x, c.z), y: y + 0.06, ry: f.ry };
    });
    const st = {
      id,
      name: STATION_NAME,
      x: f.x,
      z: f.z,
      y,
      ry: f.ry,
      ext,
      spots,
      chargers,
      keepPosts: true,
    };
    st.cleared = cleared;
    list.set(id, st);
    siteModels.set(id, { group: g, bodies });
    game.emit?.('fuel:station', { station: st });
  }

  // Trees, palms and street props standing on the forecourt (plus pad m) are taken out: instanced plants and props get a
  // zero-scale matrix (the instance stays, drawn as nothing), plain meshes are hidden, and the area is registered in the
  // shared occupancy index so placers that run later (re-streamed tiles) keep out of it.
  function clearFootprint(e, ext, pad, register = true) {
    const c = Math.cos(e.ry);
    const s = Math.sin(e.ry);
    const inside = (x, z) => {
      const dx = x - e.x;
      const dz = z - e.z;
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      return (
        Math.abs(lx) < ext.halfW + pad &&
        lz > ext.back - pad &&
        lz < ext.front + pad
      );
    };
    const R = Math.hypot(ext.halfW + pad, Math.max(-ext.back, ext.front) + pad);
    const M = new THREE.Matrix4();
    const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    const P = new THREE.Vector3();
    let n = 0;
    game.scene?.traverse((o) => {
      if (!o.visible || o.name === 'fuel_station' || isProtected(o)) return;
      if (o.isInstancedMesh) {
        if (!clearable(o)) return;
        // only meshes whose instances changed since the last pass (streamed fields refill them)
        const ver = o.instanceMatrix.version + ':' + o.count;
        const seen = o.userData.fuelSeen || (o.userData.fuelSeen = {});
        if (seen[e.x] === ver) return;
        let hit = false;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, M);
          P.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld);
          if (!inside(P.x, P.z)) continue;
          if (M.elements[0] === 0 && M.elements[5] === 0) continue;
          o.setMatrixAt(i, ZERO);
          hit = true;
          n++;
        }
        if (hit) {
          o.instanceMatrix.needsUpdate = true;
          watched.add(o);
        }
        seen[e.x] = o.instanceMatrix.version + ':' + o.count;
      } else if (o.isMesh && CLEAR_RE.test(label(o)) && clearable(o)) {
        o.getWorldPosition(P);
        if (inside(P.x, P.z)) {
          o.visible = false;
          n++;
        }
      }
    });
    const occ = game.placement?.occupancy;
    if (register && occ?.add)
      for (let lx = -ext.halfW; lx <= ext.halfW; lx += 5)
        for (let lz = ext.back; lz <= ext.front; lz += 5) {
          const w = toWorld(e, lx, lz);
          occ.add({
            x: w.x,
            z: w.z,
            r: 3.6,
            y: e.y,
            h: 8,
            kind: 'fuel_pad',
            owner: 'fuel:' + e.x,
          });
        }
    return n;
  }
  // what may be cleared: small instanced things (plants, grass tufts, grates, street props) and named plain meshes,
  // never the ground, roads, buildings, the store, people or cars
  const CLEAR_RE =
    /palm|tree|veg|plant|shrub|bush|flora|grass|lamp|bench|bin|bollard|sign|prop|hydrant|planter|grate|collar/i;
  const KEEP_RE =
    /shop|store|interior|person|npc|body|car|vehicle|wheel|sky|ground(?!grass)|road|terrain|water/i;
  const label = (o) =>
    `${o.name} ${o.parent?.name || ''} ${o.material?.name || ''}`;
  function clearable(o) {
    if (
      KEEP_RE.test(label(o)) &&
      !/grass|veg|tree|palm|grate|collar/i.test(label(o))
    )
      return false;
    const g = o.geometry;
    if (!g) return false;
    if (!g.boundingSphere) {
      if (!o.isInstancedMesh) return false;
      g.computeBoundingSphere();
    }
    return (g.boundingSphere?.radius ?? 99) < 14;
  }
  function isProtected(o) {
    return o === game.player?.character?.root || o.userData?.keepOnPad;
  }
  // the slab (its top 6 cm over the grade) and the curbs, so wheels ride on what is drawn
  function padColliders(e, ext) {
    const R = game.RAPIER;
    const W = game.world;
    if (!R || !W) return [];
    const q = { x: 0, y: Math.sin(e.ry / 2), z: 0, w: Math.cos(e.ry / 2) };
    const out = [];
    const box = (lx, lz, hx, hy, hz, top) => {
      const p = toWorld(e, lx, lz);
      try {
        const body = W.createRigidBody(
          R.RigidBodyDesc.fixed()
            .setTranslation(p.x, e.y + top - hy, p.z)
            .setRotation(q),
        );
        W.createCollider(R.ColliderDesc.cuboid(hx, hy, hz), body);
        out.push(body);
      } catch (err) {
        /* drawn only */
      }
    };
    const D = ext.front - ext.back;
    const cz = (ext.front + ext.back) / 2;
    box(0, cz, ext.halfW, 0.15, D / 2, 0.06);
    box(0, ext.back, ext.halfW, 0.1, 0.15, 0.21);
    box(-ext.halfW, cz, 0.15, 0.1, D / 2, 0.21);
    box(ext.halfW, cz, 0.15, 0.1, D / 2, 0.21);
    return out;
  }
  function addSolids(solids, y, ry) {
    const R = game.RAPIER;
    const W = game.world;
    const out = [];
    if (!R || !W) return out;
    const q = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };
    for (const b of solids) {
      try {
        const body = W.createRigidBody(
          R.RigidBodyDesc.fixed()
            .setTranslation(b.x, y + 0.9, b.z)
            .setRotation(q),
        );
        W.createCollider(R.ColliderDesc.cuboid(b.hx, 0.9, b.hz), body);
        out.push(body);
      } catch (e) {
        /* drawn only */
      }
    }
    return out;
  }
  const siteModels = new Map();
  // Instanced fields (vegetation LODs, ground grass) rewrite their matrices whenever the camera moves, so a cleared
  // instance would come back. Every mesh that had something on a forecourt is re-checked right before each frame is
  // drawn (scene.onBeforeRender runs before three.js uploads the instance buffers), only when its matrices changed.
  const watched = new Set();
  const _wm = new THREE.Matrix4();
  const _wp = new THREE.Vector3();
  const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
  function onPad(x, z) {
    for (const st of list.values()) {
      if (!st.ext) continue;
      const dx = x - st.x;
      const dz = z - st.z;
      if (dx * dx + dz * dz > 1600) continue;
      const c = Math.cos(st.ry);
      const s = Math.sin(st.ry);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (
        Math.abs(lx) < st.ext.halfW + 2 &&
        lz > st.ext.back - 2 &&
        lz < st.ext.front + 2
      )
        return true;
    }
    return false;
  }
  function rezero() {
    for (const o of watched) {
      if (!o.parent) {
        watched.delete(o);
        continue;
      }
      const key = o.instanceMatrix.version + ':' + o.count;
      if (o.userData.fuelVer === key) continue;
      let hit = false;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, _wm);
        if (_wm.elements[0] === 0 && _wm.elements[5] === 0) continue;
        _wp.setFromMatrixPosition(_wm).applyMatrix4(o.matrixWorld);
        if (!onPad(_wp.x, _wp.z)) continue;
        o.setMatrixAt(i, _zero);
        hit = true;
      }
      if (hit) o.instanceMatrix.needsUpdate = true;
      o.userData.fuelVer = o.instanceMatrix.version + ':' + o.count;
    }
  }
  if (game.scene) {
    const prev = game.scene.onBeforeRender;
    game.scene.onBeforeRender = function (...a) {
      if (typeof prev === 'function') prev.apply(this, a);
      if (watched.size) rezero();
    };
  }
  const pp0 = () => game.player?.position || { x: 1e9, z: 1e9 };
  const lamps = [];
  const nightLights = []; // { fill, mats } per canopy
  // canopy lights on from dusk to dawn
  function lightTick() {
    const h = game.timeOfDay ?? 12;
    const night = h < 6.2 || h > 18.6;
    for (const L of nightLights) {
      L.fill.intensity = night ? 9 : 0;
      for (const m of L.mats) {
        if (!m.emissive) continue;
        m.emissive.setHex(0xfff4e0);
        m.emissiveIntensity = night ? 2.4 : 0.15;
      }
    }
  }
  function realStationNear(x, z) {
    for (const st of list.values())
      if (st.id.startsWith('gs:') && Math.hypot(st.x - x, st.z - z) < 80)
        return true;
    return false;
  }
  // a library station turned up (bldmodels.js draws them now): its own pumps take over from a canopy built nearby
  function dropSitesNearReal() {
    for (const [id, m] of siteModels) {
      const st = list.get(id);
      if (!st || !realStationNear(st.x, st.z)) continue;
      game.scene?.remove(m.group);
      for (const b of m.bodies) {
        try {
          game.world.removeRigidBody(b);
        } catch (e) {
          /* gone */
        }
      }
      siteModels.delete(id);
      list.delete(id);
      dropPosts(id);
    }
  }
  function scanSites() {
    const pp = game.player?.position;
    const sites = game.miamiData?.sites;
    if (!pp || !Array.isArray(sites)) return;
    sites.forEach((site, i) => {
      if (site.use !== 'fuel') return;
      const id = 'site:' + (site.b ?? i);
      if (
        sitesTried.has(id) ||
        Math.hypot(site.x - pp.x, site.z - pp.z) > SITE_R
      )
        return;
      if (realStationNear(site.x, site.z)) return; // the map's own station model is there
      sitesTried.add(id);
      buildSite(site, id);
    });
  }

  // ---------------------------------------------------------------- charger posts
  function materials() {
    if (mats) return mats;
    mats = {
      body: new THREE.MeshStandardMaterial({
        color: 0xe9ecef,
        roughness: 0.45,
        metalness: 0.1,
      }),
      dark: new THREE.MeshStandardMaterial({
        color: 0x1b1f24,
        roughness: 0.6,
        metalness: 0.2,
      }),
      screen: new THREE.MeshStandardMaterial({
        color: 0x0b1a24,
        emissive: 0x2bb3ff,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      }),
      led: new THREE.MeshStandardMaterial({
        color: 0x103a20,
        emissive: 0x39ff88,
        emissiveIntensity: 1.6,
      }),
      base: new THREE.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.9 }),
    };
    return mats;
  }
  // Nov 21 inbox: the user's DC charging post (ev-charging-model.zip -> street/ev_charger.glb, 1.75 m, front +Z, two
  // plugs on their cables), loaded once; ?libswap=0 or a failed load = the code-built post below
  let evTpl = null;
  if (!(
    typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search)
  ))
    new GLTFLoader()
      .loadAsync(
        (import.meta.env?.BASE_URL ?? '/') +
          'assets/models/street/ev_charger.glb',
      )
      .then((g) => {
        g.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        evTpl = g.scene;
      })
      .catch((e) =>
        console.warn('[stations] ev charger model missing', e?.message),
      );
  function buildPost() {
    if (evTpl) {
      const g = evTpl.clone(true);
      g.name = 'ev_charger';
      return g;
    }
    const m = materials();
    const g = new THREE.Group();
    g.name = 'ev_charger';
    const add = (geo, mat, x, y, z) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      o.castShadow = true;
      o.receiveShadow = true;
      g.add(o);
      return o;
    };
    add(new THREE.BoxGeometry(0.7, 0.12, 0.5), m.base, 0, 0.06, 0); // concrete plinth
    add(new THREE.BoxGeometry(0.46, 1.5, 0.3), m.body, 0, 0.87, 0); // cabinet
    add(new THREE.BoxGeometry(0.47, 0.18, 0.31), m.dark, 0, 1.7, 0); // cap
    add(new THREE.BoxGeometry(0.3, 0.22, 0.02), m.screen, 0, 1.32, 0.16); // screen
    add(new THREE.BoxGeometry(0.36, 0.03, 0.02), m.led, 0, 1.56, 0.16); // status light
    add(new THREE.BoxGeometry(0.12, 0.2, 0.08), m.dark, 0.17, 0.95, 0.18); // holster
    // the coiled cable hanging from the holster
    const cable = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.018, 6, 20),
      m.dark,
    );
    cable.position.set(0.17, 0.7, 0.2);
    cable.rotation.y = Math.PI / 2;
    g.add(cable);
    return g;
  }
  function placePosts(st) {
    if (posts.has(st.id) || !st.chargers?.length) return;
    const group = new THREE.Group();
    const bodies = [];
    const R = game.RAPIER;
    const W = game.world;
    for (const c of st.chargers) {
      const y = Number.isFinite(c.y)
        ? c.y
        : game.city?.groundHeightAt?.(c.x, c.z) || 0;
      const p = buildPost();
      p.position.set(c.x, y, c.z);
      p.rotation.y = c.ry || 0;
      group.add(p);
      if (R && W) {
        try {
          const b = W.createRigidBody(
            R.RigidBodyDesc.fixed()
              .setTranslation(c.x, y + 0.9, c.z)
              .setRotation({
                x: 0,
                y: Math.sin((c.ry || 0) / 2),
                z: 0,
                w: Math.cos((c.ry || 0) / 2),
              }),
          );
          W.createCollider(
            R.ColliderDesc.cuboid(evTpl ? 0.42 : 0.26, 0.9, evTpl ? 0.3 : 0.2),
            b,
          ); // the model post is wider (plugs, cables)
          bodies.push(b);
        } catch (e) {
          /* drawn only */
        }
      }
    }
    game.scene?.add(group);
    posts.set(st.id, { group, bodies });
  }
  function dropPosts(id) {
    const P = posts.get(id);
    if (!P) return;
    posts.delete(id);
    game.scene?.remove(P.group);
    for (const b of P.bodies) {
      try {
        game.world.removeRigidBody(b);
      } catch (e) {
        /* gone with the world */
      }
    }
  }

  function update(dt) {
    scanT -= dt;
    if (scanT > 0) return;
    scanT = 2;
    lightTick();
    for (const st of list.values())
      if (st.ext && Math.hypot(st.x - pp0().x, st.z - pp0().z) < 260)
        clearFootprint(
          { x: st.x, z: st.z, y: st.y, ry: st.ry },
          st.ext,
          2,
          false,
        );
    scan();
    dropSitesNearReal();
    scanSites();
    const pp = game.player?.position;
    if (!pp) return;
    for (const st of list.values()) {
      const d = Math.hypot(st.x - pp.x, st.z - pp.z);
      if (d < 260) placePosts(st);
      else if (d > 340 && !st.keepPosts) dropPosts(st.id);
    }
  }

  return {
    update,
    near(x, z, r) {
      const out = [];
      for (const st of list.values())
        if (Math.hypot(st.x - x, st.z - z) < r + 40) out.push(st);
      return out;
    },
    all: () => [...list.values()],
    siteModels,
    // a hand-placed station: { id, name, x, z, y?, spots: [{ x, z, ev }], chargers?: [{ x, z, ry }] }
    add(def) {
      const st = {
        y: 0,
        chargers: [],
        ...def,
        spots: def.spots.map((s) => ({ y: def.y, ...s })),
      };
      list.set(def.id, st);
      game.emit?.('fuel:station', { station: st });
      return st;
    },
    remove(id) {
      list.delete(id);
      dropPosts(id);
    },
    toWorld,
  };
}

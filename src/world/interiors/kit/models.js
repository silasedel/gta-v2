// Library models for interior fixtures (public/assets/models/street/*.glb, built by tools/v2/street-models/build_props.sh).
// Loaded once by the engine (preloadModels); fixtures call libModel() and fall back to their code-built version while a file is missing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadModelProducts } from '../items/modelProducts.js';
import { loadFan } from '../../props/ceilingFan.js';
const BASE = '/assets/models/street/',
  cache = new Map();
let started = null,
  done = false;
export const hasModel = (n) => cache.has(n);
// the loaded parts [{ geometry, material }] (model frame) for fixtures that animate a piece of a model, else null
export const modelParts = (n) => cache.get(n) || null;
const TRACE =
  typeof location !== 'undefined' && /[?&]libtrace=1\b/.test(location.search);
// r7: interior-only library models converted from Models/ (tools/v2/street-models/convert.py) live next to this code
const LOCAL = {
  pistol_a: new URL('../models/pistol_a.glb', import.meta.url).href,
  pistol_b: new URL('../models/pistol_b.glb', import.meta.url).href,
  cart: new URL('../models/cart.glb', import.meta.url).href,
  mannequin_m: new URL('../models/mannequin_m.glb', import.meta.url).href,
  mannequin_torso: new URL('../models/mannequin_torso.glb', import.meta.url)
    .href,
  clothing_rack: new URL('../models/clothing_rack.glb', import.meta.url).href,
  barrel: new URL('../models/barrel.glb', import.meta.url).href,
  card_reader: new URL('../models/card_reader.glb', import.meta.url).href,
  tv: new URL('../models/tv.glb', import.meta.url).href,
  backbar_set: new URL('../models/backbar_set.glb', import.meta.url).href,
  // Models/Shelves/Shelf 3 (rustic wood and metal), the shoe store's racks (types/shoes.js)
  shoe_rack: new URL('../models/shoe_rack.glb', import.meta.url).href,
};
// libswap (Nov 21): the user's library props that replace code-built fixtures (tools/v2/library/build_libswap.sh,
// docs/v2/reports/libswap_nov21.md): public/assets/models/<path>.glb
const PUB_BASE =
  ((typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/') +
  'assets/models/';
const PUB = {
  dome_camera: 'story/dome_camera', // Security Camera 2 (ceiling dome)
  water_cooler: 'story/water_cooler', // the mission water cooler (police lobby, types/police.js)
  metal_shelf: 'story/metal_shelf', // Shelf 8 (stock-room shelving)
  pallet: 'street/pallet', // Pallet 1
  toilet: 'story/toilet', // Bathroom 1 (toilet)
  sink_wall: 'story/sink_wall', // Sink 3
  bucket_5gal: 'story/bucket_5gal', // Bucket 1 (mop bucket)
  pastry_top: 'story/pastry_top', // Display Case 1, countertop
  diner_booth: 'story/diner_booth', // Diner Booth 2
  reception_round: 'story/reception_round', // Reception Desk 2
  locker_bank3: 'story/locker_bank3', // Nov 21 inbox locker.zip: three-door bank
  locker_single: 'story/locker_single', // and its single locker
  wall_fan: 'story/wall_fan', // Nov 21 inbox electric-wall-fan.zip
  barber_chair: 'story/barber_chair', // Nov 21 inbox barber-chair (second download)
  exit_sign: 'story/exit_sign', // Nov 21 inbox exit-sign (1).zip
  barber_pole: 'story/barber_pole', // Nov 21 inbox barbers-pole.zip
  pool_table: 'story/pool_table', // Nov 21 inbox pool-table-traditional.zip
  hand_truck: 'story/hand_truck', // Nov 21 inbox simple-dolly.zip
  chesterfield: 'story/chesterfield', // Nov 21 inbox chesterfield-sofa.zip (lux lobby)
  old_sofa: 'story/old_sofa', // Nov 21 inbox old-sofa.zip (motel lobby)
  roller_grill: 'story/roller_grill', // Nov 21 inbox hot-dog-roller-game-ready-asset.zip
  fry_station: 'story/fry_station', // Nov 21 inbox deep-fryer.zip (fast-food kitchen line)
  griddle: 'story/griddle', // Nov 21 inbox old-flat-top-grill (maker's marks painted out)
  office_desk_small: 'story/office_desk_small', // web: Poly Haven Metal Office Desk (CC0), cut to 1.3 m
  beer_tap: 'story/beer_tap', // web: Sketchfab "CC0 - Beer Tap" by plaggy (CC-BY 4.0)
  // Nov 22: Models/Elevators 1, 2, 4 (fixtures/elevator.js): door frame with sliding doors, call panel, cab
  elevator_frame: 'story/elevator_frame',
  elevator_panel: 'story/elevator_panel',
  elevator_cab: 'story/elevator_cab',
  // Nov 22 audit: back-office chair (Chair 1, padded leather), the store safe (_Inbox old-safe.zip)
  office_chair: 'story/office_chair',
  old_safe: 'story/old_safe',
  money_stack_20: 'mission/money_stack_20', // Cash 3 (banded twenties): payday counter cash
};
// ?libswap=0: these fixtures keep their code-built versions (before / after review)
if (!(
  typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search)
))
  for (const k in PUB) LOCAL[k] = PUB_BASE + PUB[k] + '.glb';
export function preloadModels(
  names = [
    'atm',
    'wall_clock',
    'plant_ficus',
    'plant_palm',
    'bin_commercial',
    ...Object.keys(LOCAL),
  ],
) {
  if (started) return started;
  const gl = new GLTFLoader();
  started = Promise.all([
    loadModelProducts().catch(() => {}),
    // the user's ceiling fan (fixtures/dining.js ceilingFan; src/world/props/ceilingFan.js)
    loadFan(0),
    loadFan(0, 'tropical'),
    loadFan(0, 'old'),
    ...names.map(async (n) => {
      try {
        const s = (await gl.loadAsync(LOCAL[n] || BASE + n + '.glb')).scene;
        s.updateMatrixWorld(true);
        const parts = [];
        s.traverse((o) => {
          if (o.isMesh) {
            const g = o.geometry.clone();
            g.applyMatrix4(o.matrixWorld);
            if (o.material.map) o.material.map.anisotropy = 8;
            if (o.material.metalness > 0.6) o.material.metalness = 0.6;
            // the store batches carry no vertex colors: a GLB with COLOR_0 would draw black / brown (pool table)
            o.material.vertexColors = false;
            parts.push({ geometry: g, material: o.material, name: o.name });
          }
        });
        cache.set(n, parts);
      } catch (e) {
        console.warn('[interiors] model missing', n, e?.message);
      }
    }),
  ]).then(() => {
    done = true;
  });
  return started;
}
// add a loaded model at (x, z) facing ry in the current G frame; false when it has not loaded (caller draws its fallback)
// sc: one scale, or [sx, sy, sz] in the model's own frame (a longer shelf)
export function libModel(ctx, name, x, z, ry, y = 0, sc = 1, rx = 0, rz = 0) {
  const parts = cache.get(name);
  if (!parts) return false;
  const m =
    rx || rz
      ? new THREE.Matrix4()
          .makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'))
          .setPosition(x, y, z)
      : new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  if (Array.isArray(sc)) m.multiply(new THREE.Matrix4().makeScale(...sc));
  else if (sc !== 1) m.multiply(new THREE.Matrix4().makeScale(sc, sc, sc));
  for (const p of parts) ctx.G.add(ctx.M.adopt(p.material), p.geometry, m);
  if (TRACE)
    (globalThis.__libPlaced ||= []).push({
      n: name,
      p: ctx.G.local(x, y, z, new THREE.Vector3()).toArray(),
      yaw: ctx.G.yaw() + ry,
    }); // ?libtrace=1: where each library fixture went (review shots)
  return true;
}
// libModel without some of its parts, by material name (QA Nov 22: the clothing rack's own shirts carry a printed
// web address; the boutique hangs its own garments on the rail instead)
export function libModelWithout(ctx, name, x, z, ry, skip = []) {
  const parts = cache.get(name);
  if (!parts) return false;
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
  for (const p of parts) {
    if (skip.includes(p.material?.name)) continue;
    ctx.G.add(ctx.M.adopt(p.material), p.geometry, m);
  }
  return true;
}
// the model's bounding box (model frame, meters) once loaded, else null
export function modelBox(name) {
  const parts = cache.get(name);
  if (!parts) return null;
  if (!parts.box) {
    parts.box = new THREE.Box3();
    for (const p of parts) {
      p.geometry.computeBoundingBox();
      parts.box.union(p.geometry.boundingBox);
    }
  }
  return parts.box;
}
// builds wait for the files (a missing file still ends the wait: done is set either way)
export const modelsReady = () => done || !started;

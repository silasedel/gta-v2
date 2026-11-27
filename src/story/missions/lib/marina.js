// The employer's dock on the Florida Bay beach of Key Largo (intro2: the smuggling crew meets here, the floatplane
// comes back here): a long plank pier out from the sand over the turquoise flats, a boathouse beside it, crates, a
// lifebuoy and fishing gear. Built only while a mission that uses it runs (ctx.track(marina, () => marina.dispose())).
//
//   const marina = await buildMarina(game, PLACES.marina);
//   marina.spots     { shore, pierEnd, boat, plane, crew }   world points along the pier
//   marina.dispose()
import * as THREE from 'three';
import { loadModel } from '../../../world/everglades/models.js';

const SECTION = 11.4; // m of one clean_pier piece (the model is 11.6 long; a little overlap hides the joint)
const DECK_TOP = 0; // the dock models have their origin on the walking surface (docks/SOURCES.txt)

export async function buildMarina(game, at) {
  const city = game.city;
  const sea = city?.seaLevel ?? -0.12;
  const h = at.heading || 0;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  // walk out from `at` along the heading to the first water: the pier starts a few meters up the beach
  let start = 0;
  for (let d = 0; d < 80; d += 1) {
    if (city?.isWater?.(at.x + fx * d, at.z + fz * d)) {
      start = d - 4;
      break;
    }
  }
  const P = (d, side = 0) => ({
    x: at.x + fx * d + fz * side,
    z: at.z + fz * d - fx * side,
  });
  const group = new THREE.Group();
  group.name = 'intro2:marina';
  const deckY = sea + 0.75;
  const pieces = 3;
  const pier = await loadModel('docks/clean_pier.glb');
  if (pier) {
    for (let i = 0; i < pieces; i++) {
      const c = P(start + SECTION * (i + 0.5));
      const m = pier.clone(true);
      m.position.set(c.x, deckY - DECK_TOP, c.z);
      m.rotation.y = h;
      group.add(m);
    }
  }
  const len = SECTION * pieces;
  const extras = [
    [
      'docks/boathouse.glb',
      P(start + len * 0.45, -9.5),
      h + Math.PI / 2,
      deckY,
    ],
    ['keys/crate.glb', P(start + 6, 0.9), h + 0.3, deckY],
    ['keys/crate.glb', P(start + 6.7, 1.1), h + 1.1, deckY],
    ['keys/crate.glb', P(start + 6.3, 1.0), h + 0.7, deckY + 0.6],
    ['keys/lifebuoy.glb', P(start + 14, 1.55), h + Math.PI / 2, deckY],
    ['keys/fishing_gear.glb', P(start + len - 3, -1.1), h, deckY],
    ['keys/coolers.glb', P(start + len - 6, 1.0), h + 0.4, deckY],
    // a working dock (user, Nov 25: "a plain plank pier"): rope coiled by the boat, a dinghy pulled up on the
    // sand beside the pier, a channel marker out on the flats
    ['mission/rope_coil.glb', P(start + len - 3.2, 1.45), h + 1.2, deckY],
    ['mission/rope_coil.glb', P(start + len - 9.5, 1.4), h - 0.6, deckY],
    ['keys/rowboat.glb', P(start + 2, -4.5), h + 0.5, null],
    ['story5/buoy.glb', P(start + len + 38, -14), h, sea - 0.9],
  ];
  for (const [path, p, yaw, y] of extras) {
    const src = await loadModel(path);
    if (!src) continue;
    const m = src.clone(true);
    // (y null: on the ground there, the dinghy on the sand)
    const gy = y ?? city?.groundHeightAt?.(p.x, p.z) ?? sea;
    m.position.set(p.x, gy, p.z);
    m.rotation.y = yaw;
    group.add(m);
  }
  // no plant grows through the pier or the boathouse while it stands
  const veg = game.vegetation;
  const blocks = [];
  if (veg?.block) {
    for (let d = start; d <= start + len; d += 6) {
      const c = P(d);
      blocks.push(veg.block(c.x, c.z, 4.5));
    }
    const bh = P(start + len * 0.45, -9.5);
    blocks.push(veg.block(bh.x, bh.z, 9));
    // open water around the pier end and the floatplane spot: the cutscene cameras look across it
    for (let d = start + len - 12; d <= start + len + 24; d += 8) {
      for (const side of [-8, 0, 8]) {
        const c = P(d, side);
        blocks.push(veg.block(c.x, c.z, 7));
      }
    }
  }
  game.scene.add(group);
  try {
    game.shaderWarmWrap?.(group);
  } catch (e) {
    /* optional */
  }

  // one walkable slab over the whole pier (Rapier, rotated with it)
  let body = null;
  const R = game.RAPIER;
  const W = game.world;
  if (R && W) {
    const c = P(start + len / 2);
    const q = { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) };
    body = W.createRigidBody(
      R.RigidBodyDesc.fixed().setTranslation(c.x, deckY - 0.15, c.z),
    );
    W.createCollider(
      R.ColliderDesc.cuboid(1.7, 0.15, len / 2).setRotation(q),
      body,
    );
  }

  // The water around the pier is ours while it stands: the city's moored boats there are hidden (claimed) and the
  // boat fleet's drivable ones are sent away, so no yacht ends up parked on the mission pier. Moorings exist only
  // while their tile is streamed in, so this runs once a second.
  const CLEAR_R = 60;
  const mid = P(start + len / 2);
  const claimed = new Set();
  let clearT = 1;
  let claimT = 1;
  function clearWater(dt) {
    // ten times a second: a mooring given back to the city (its drivable boat removed below; the release is deferred
    // until the boat fleet's next update) is claimed before the fleet swaps a new drivable boat onto it (every 0.2 s):
    // that loop kept a boat lying through the pier
    claimT += dt;
    if (claimT >= 0.1) {
      claimT = 0;
      claimMoorings();
    }
    clearT += dt;
    if (clearT < 1) return;
    clearT = 0;
    const B = game.boatSystem;
    const mine = game.player?.state?.inVehicle
      ? game.player.state.vehicle
      : null;
    for (const b of (B?.list || []).slice()) {
      if (b.intro2 || b === mine) continue;
      const t = b.body?.translation?.();
      if (t && Math.hypot(t.x - mid.x, t.z - mid.z) < CLEAR_R) B.remove(b);
    }
  }
  function claimMoorings() {
    const near = rawMoorings?.(mid.x, mid.z, CLEAR_R) || [];
    for (const m of near) {
      if (m.claimed || claimed.has(m.id)) continue;
      if (city.claimMooring(m.id)) claimed.add(m.id);
    }
  }
  game.updaters.push(clearWater);
  // The boat fleet swaps a drivable boat onto any free mooring near the player, and the map's own berths here cross our
  // pier: every boat removed above came straight back (its mooring released, swapped again). While the set stands the
  // fleet sees the moorings around it as taken; ours are claimed once released (claimMoorings).
  const rawMoorings = city?.moorings;
  function setMoorings(x, z, r) {
    const list = rawMoorings.call(city, x, z, r) || [];
    return list.map((m) =>
      Math.hypot(m.x - mid.x, m.z - mid.z) < CLEAR_R
        ? { ...m, claimed: true }
        : m,
    );
  }
  if (typeof rawMoorings === 'function') city.moorings = setMoorings;

  // Nobody from the street crowd stands on the set while it stands: the map has a pier of its own here (0.3 m, under
  // our deck) and the boathouse deck, and a passer-by or a dock worker there stood in the crew's shots, half sunk into
  // the planks (user, Nov 25: a second camo fisherman on the pier end). Hidden while inside, shown again once out.
  const hiddenPeds = new Set();
  function onSet(x, z) {
    const dx = x - at.x;
    const dz = z - at.z;
    const along = dx * fx + dz * fz;
    const side = dx * fz - dz * fx;
    return (
      along > start - 3 && along < start + len + 6 && side > -16 && side < 8
    );
  }
  function clearPeds() {
    const list = game.peds?.list;
    if (!list) return;
    for (const p of list) {
      const root = p.root;
      if (!root || !p.pos) continue;
      const inside = p.active && onSet(p.pos.x, p.pos.z);
      if (inside && root.visible) {
        root.visible = false;
        hiddenPeds.add(p);
      } else if (!inside && hiddenPeds.has(p)) {
        root.visible = true;
        hiddenPeds.delete(p);
      }
    }
  }
  game.updaters.push(clearPeds);

  // Staged people of other systems (a dock hand the world stands on the map's pier under the boathouse: a camo-shirt
  // fisherman, the same look as Lou, in the background of the crew's close-ups) are hidden on the set too. The story's
  // own cast (the running cutscene's actors, the mission's handles) is kept. Twice a second.
  const hiddenStaged = new Set();
  let stagedT = 0;
  function storyCast() {
    const keep = new Set();
    const cs = game.story?.cutscenes?.active;
    for (const a of Object.values(cs?.actors || {}))
      if (a?.root) keep.add(a.root);
    const h = game.story?.active?.ctx?.h;
    for (const a of Object.values(h || {})) if (a?.root) keep.add(a.root);
    return keep;
  }
  function clearStaged(dt) {
    stagedT += dt;
    if (stagedT < 0.5) return;
    stagedT = 0;
    const keep = storyCast();
    for (const o of game.scene.children) {
      if (!o.name.startsWith('npc-') || keep.has(o) || !o.visible) continue;
      if (!onSet(o.position.x, o.position.z)) continue;
      o.visible = false;
      hiddenStaged.add(o);
    }
  }
  game.updaters.push(clearStaged);

  const spots = {
    shore: { ...P(start + 1), heading: h },
    pierEnd: { ...P(start + len - 1.5), y: deckY, heading: h },
    crew: { ...P(start + len - 5), y: deckY, heading: h + Math.PI },
    // the crew's meeting spot on the pier, facing out to sea (cutscene frame)
    meet: { ...P(start + len - 6), y: deckY, heading: h },
    boat: { ...P(start + len - 4, 4.2), heading: h },
    plane: { ...P(start + len + 14, 9), heading: h + Math.PI },
    planeApproach: { ...P(start + len + 320, 0), heading: h + Math.PI },
    deckY,
  };

  function dispose() {
    const i = game.updaters.indexOf(clearWater);
    if (i >= 0) game.updaters.splice(i, 1);
    const k = game.updaters.indexOf(clearPeds);
    if (k >= 0) game.updaters.splice(k, 1);
    for (const p of hiddenPeds) if (p.root) p.root.visible = true;
    hiddenPeds.clear();
    const s2 = game.updaters.indexOf(clearStaged);
    if (s2 >= 0) game.updaters.splice(s2, 1);
    for (const o of hiddenStaged) o.visible = true;
    hiddenStaged.clear();
    if (city && city.moorings === setMoorings) city.moorings = rawMoorings;
    for (const id of claimed) city?.releaseMooring?.(id);
    claimed.clear();
    if (body) {
      try {
        W.removeRigidBody(body);
      } catch (e) {
        /* the world was reset */
      }
      body = null;
    }
    group.parent?.remove(group);
    for (const id of blocks) veg?.unblock?.(id);
    blocks.length = 0;
  }

  return { group, spots, dispose };
}

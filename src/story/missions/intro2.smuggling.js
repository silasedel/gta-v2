// Intro v2, storyboard panels 8-9 (SMUGGLING RUN): Nico drives the white center-console motorboat across the turquoise
// flats of Florida Bay under the low single-engine drop plane. The plane flies the drop line slowly and dead straight,
// a little ahead of the bow, and lets the wrapped bales go one at a time; each one lands on the water just ahead of the
// boat and Nico runs over it to haul it in. Following the plane and collecting the bales are one step (user, Nov 25:
// "I literally can't follow the plane, it's zigzagging way too much").
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import { addBlip, removeBlip } from '../markers.js';
import {
  PLACES,
  HOURS,
  asNico,
  setHour,
  useMarina,
  shared,
  takeBoat,
  placeBoat,
  spawnBale,
  bobBales,
} from './lib/intro.js';
import { createDropPlane } from './lib/dropPlane.js';
import { dropPath } from './intro2.switchNico.js';

const BALES = 6;
const DROPS = [2, 3, 4, 5, 6, 7]; // drop line points a bale goes at (PLACES.dropLine)
const PICK_R = 6.5; // m from the boat's middle to a bale: the hull runs over it, he hauls it in
const LOST_AT = 900; // m behind the plane while it still has bales aboard: the run is blown
const OBJECTIVE = 'Follow the plane and collect the packages';
const BALE_GREEN = 0x7dffb0;

// the plane still in the air from the briefing, else a new one coming in over the island
async function takePlane(ctx) {
  let plane = shared.plane;
  if (!plane || plane.A.disposed) {
    plane = await createDropPlane(ctx.game, {
      path: dropPath(),
      start: PLACES.planeIn,
      drops: DROPS,
      alt: 18,
    });
    shared.plane = plane;
  }
  if (!plane) return null;
  plane.hold = false;
  plane.setDrops(DROPS);
  plane.follow = () => ctx.pos('boat');
  ctx.h.plane = plane.A;
  ctx.data.plane = plane;
  ctx.data.bales = [];
  ctx.data.got = 0;
  plane.onDrop = (i, at) => onBaleLanded(ctx, i, at);
  ctx.track(plane, () => {
    plane.dispose();
    if (shared.plane === plane) shared.plane = null;
  });
  return plane;
}

// a bale hit the water: it floats there with a green ring and a map blip until the boat runs over it
async function onBaleLanded(ctx, i, at) {
  const bale = { i, x: at.x, z: at.z, got: false, ring: null, blip: null };
  ctx.data.bales[i] = bale;
  bale.blip = addBlip(ctx.game, {
    x: at.x,
    z: at.z,
    color: '#7dffb0',
    label: 'Package',
  });
  bale.ring = baleRing(ctx, at);
  ctx.track(bale, () => {
    removeBlip(ctx.game, bale.blip);
    bale.ring?.parent?.remove(bale.ring);
  });
  if (i === 0)
    ctx.say(
      'Lou',
      'First one’s in the water. Run it over, I’ll do the math.',
      3000,
    );
  await spawnBale(ctx, i, at);
}

// a flat glowing ring on the water around a floating bale, so it can be seen from the helm
function baleRing(ctx, at) {
  const sea = ctx.game.city?.seaLevel ?? -0.12;
  ctx.data.ringGeo ||= new THREE.RingGeometry(PICK_R * 0.55, PICK_R * 0.7, 48);
  ctx.data.ringMat ||= new THREE.MeshBasicMaterial({
    color: BALE_GREEN,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ctx.data.ringGeo, ctx.data.ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(at.x, sea + 0.12, at.z);
  ring.renderOrder = 2;
  ctx.game.scene.add(ring);
  return ring;
}

// every frame of the run: the bales bob, the boat hauls in any bale it runs over
function collectTick(ctx, dt) {
  bobBales(ctx, dt);
  const b = ctx.pos('boat');
  if (!b) return;
  for (const bale of ctx.data.bales) {
    if (!bale || bale.got) continue;
    if (Math.hypot(bale.x - b.x, bale.z - b.z) > PICK_R) continue;
    haulIn(ctx, bale);
  }
}

function haulIn(ctx, bale) {
  bale.got = true;
  ctx.data.got++;
  removeBlip(ctx.game, bale.blip);
  bale.ring?.parent?.remove(bale.ring);
  const obj = ctx.h['bale' + bale.i];
  if (obj) {
    obj.parent?.remove(obj);
    ctx.h['bale' + bale.i] = null;
  }
  try {
    ctx.game.audio?.play?.('splash', { volume: 0.6 });
  } catch (e) {
    /* the audio module is optional */
  }
  ctx.objective(`${OBJECTIVE} (${ctx.data.got}/${BALES})`);
  if (ctx.data.got === 3)
    ctx.say('Lou', 'Halfway. Don’t leave one for the fish.', 2400);
}

// the waypoint: the nearest bale on the water, else the plane
function nextTarget(ctx) {
  const b = ctx.pos('boat');
  let best = null;
  let bestD = Infinity;
  for (const bale of ctx.data.bales) {
    if (!bale || bale.got || !b) continue;
    const d = Math.hypot(bale.x - b.x, bale.z - b.z);
    if (d < bestD) {
      bestD = d;
      best = bale;
    }
  }
  const out = (ctx.data.target ||= { x: 0, z: 0 });
  const p = best || ctx.data.plane?.position;
  if (!p) return null;
  out.x = p.x;
  out.z = p.z;
  return out;
}

// fail while the plane still has bales aboard and the boat has fallen far behind it
function lostPlane(ctx) {
  const pl = ctx.data.plane;
  if (!pl || pl.dropsLeft <= 0) return false;
  return ctx.dist('plane') > LOST_AT ? 'You lost the plane.' : false;
}

// The opening frame of the run (storyboard panel 8): the boat at speed out on the flats, the drop plane low over the
// water just ahead of the bow. The scene puts both on the drop line and drives the boat straight down it; the player
// takes the helm at speed when it ends (or is skipped).
const CHASE_SPEED = 14; // m/s, the boat during the shot
const CHASE_LEAD = 45; // m the plane starts ahead of the bow

// the drop line's first leg as a unit direction, and the side to its right
function lineFrame() {
  const a = PLACES.dropLine[0];
  const b = PLACES.dropLine[1];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz) || 1;
  return { fx: dx / d, fz: dz / d, sx: -dz / d, sz: dx / d };
}

// the boat's start on the line: its first point (open water, off the dock)
function chaseStart() {
  const a = PLACES.dropLine[0];
  return { x: a.x, z: a.z };
}

function chaseShot(ctx) {
  const game = ctx.game;
  const sea = game.city?.seaLevel ?? -0.12;
  const f = lineFrame();
  const heading = Math.atan2(f.fx, f.fz);
  const boat = () => ctx.pos('boat') || { x: 0, y: 0, z: 0 };
  const planeAt = () => ctx.data.plane?.position || boat();
  // low off the port quarter, looking up the line past the bow to the plane
  const stern = () => {
    const b = boat();
    return [
      b.x - f.fx * 12 - f.sx * 3.5,
      sea + 1.9,
      b.z - f.fz * 12 - f.sz * 3.5,
    ];
  };
  const sternLook = () => {
    const b = boat();
    const p = planeAt();
    return [b.x * 0.45 + p.x * 0.55, sea + 4.5, b.z * 0.45 + p.z * 0.55];
  };
  // right down on the water off the starboard quarter, a longer lens: the stern and the wake in the foreground, the
  // plane over the bow
  const bow = () => {
    const b = boat();
    return [
      b.x - f.fx * 9 + f.sx * 2.5,
      sea + 0.8,
      b.z - f.fz * 9 + f.sz * 2.5,
    ];
  };
  const bowLook = () => {
    const b = boat();
    const p = planeAt();
    return [b.x * 0.25 + p.x * 0.75, sea + 6, b.z * 0.25 + p.z * 0.75];
  };
  return {
    id: 'intro2.smuggling.chase',
    fadeIn: false,
    setup(cs) {
      const start = chaseStart();
      placeBoat(ctx.h.boat, start, heading);
      const pl = ctx.data.plane;
      if (pl) pl.place(pl.lineS(start.x, start.z) + CHASE_LEAD, CHASE_SPEED);
      // the boat runs straight down the line while the scene plays
      cs.drive = () => {
        const v = ctx.h.boat;
        try {
          v.body.setLinvel(
            { x: f.fx * CHASE_SPEED, y: 0, z: f.fz * CHASE_SPEED },
            true,
          );
          v.body.setRotation(
            { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) },
            true,
          );
          v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        } catch (e) {
          /* the boat went away */
        }
      };
      game.updaters.push(cs.drive);
    },
    onEnd(cs) {
      const i = game.updaters.indexOf(cs.drive);
      if (i >= 0) game.updaters.splice(i, 1);
    },
    shots: [
      {
        dur: 4.5,
        mm: 35,
        from: { pos: stern, look: sternLook },
        handheld: 0.6,
        aperture: 0.3,
      },
      {
        dur: 4,
        mm: 50,
        from: { pos: bow, look: bowLook },
        handheld: 0.5,
        aperture: 0.3,
      },
    ],
    lines: [
      {
        at: 0.5,
        who: 'Lou',
        text: 'He’s right in front of you. Stay under him.',
        ms: 2600,
      },
    ],
  };
}

// dev auto-play (tools/v2/story/intro2_play.mjs): put the boat on the nearest bale, else just behind the plane
function autoRun(ctx) {
  const pl = ctx.data.plane;
  const bale = ctx.data.bales.find((b) => b && !b.got);
  if (bale) {
    placeBoat(ctx.h.boat, bale);
    return;
  }
  const p = pl?.position;
  if (!p) return;
  const h = pl.st.h;
  placeBoat(
    ctx.h.boat,
    { x: p.x - Math.sin(h) * 40, z: p.z - Math.cos(h) * 40 },
    h,
  );
}

export default defineMission({
  id: 'intro2.smuggling',
  title: 'Smuggling Run',
  giver: 'Lou',
  intro: true,
  requires: ['intro2.switchNico'],
  start: { teleport: false, at: PLACES.marina },
  end: { at: PLACES.dropLine[PLACES.dropLine.length - 1] },
  async setup(ctx) {
    await asNico(ctx.game);
    setHour(ctx.game, HOURS.marina + 0.2);
    // the dock goes when this run is over (it is rebuilt for the flight home)
    const marina = await useMarina(ctx, false);
    takeBoat(ctx, 'boat', marina.spots.boat);
    await takePlane(ctx);
  },
  steps: [
    // the run opens on the storyboard frame: the boat at speed, the plane low over the water just ahead
    { id: 'chase', cutscene: chaseShot },
    {
      // the step id stays 'follow' (the score stops its cue on 'intro2.smuggling.follow')
      id: 'follow',
      text: `${OBJECTIVE} (0/${BALES})`,
      waypoint: (ctx) => nextTarget(ctx),
      ringRadius: PICK_R * 0.6,
      gps: false,
      enter(ctx) {
        ctx.objective(`${OBJECTIVE} (${ctx.data.got || 0}/${BALES})`);
        // the opening scene did not run (or did not place it): the plane joins the line just ahead of the boat
        const pl = ctx.data.plane;
        const b = ctx.pos('boat');
        if (pl && b && ctx.dist('plane') > 300 && pl.dropsLeft > 0)
          pl.place(pl.lineS(b.x, b.z) + CHASE_LEAD, CHASE_SPEED);
      },
      onTick: collectTick,
      until: (ctx) => ctx.data.got >= BALES,
      fail: {
        vehicleDestroyed: 'boat',
        custom: lostPlane,
      },
      auto: autoRun,
    },
    {
      id: 'away',
      enter(ctx) {
        ctx.say(
          'Lou',
          'That’s six. Bird’s heading home. Nice work, Nico.',
          3200,
        );
      },
      onTick: (ctx, dt) => bobBales(ctx, dt),
      trigger: { wait: 3.4 },
    },
  ],
});

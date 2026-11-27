// POLICE track: the precinct holding cell for the night after an arrest (arrest.js booking scene, BIG_UPDATE_PLAN §13
// "jail scenario"). A small closed set from the mission set kit (src/story/sets/setKit.js) with the user's prison
// models (the wall-hung steel bunk and the stainless toilet-sink from Models/Prison, converted for the intro prison):
// painted block on three sides, a barred front onto a short corridor, a caged ceiling light turned down for the night.
// It is built high over the precinct the player was taken to (the same streamed tiles, nothing far away has to load),
// lives only for the few seconds of the cell shot and is disposed right after.
//   const cell = buildHoldingCell(game, { x, y, z });  await cell.ready();  cell.enter();  ...  cell.leave(); cell.dispose();
import * as THREE from 'three';
import { createSet } from '../../story/sets/setKit.js';

const RISE = 140; // meters over the precinct
const W = 3.0; // cell width (x), floor y = 0, bars at z = 0, back wall at z = D
const D = 3.8;
const H = 2.8;

// The library bunk's brackets are white plastic-looking paint: worn steel instead (as in the intro prison)
function bunkLook(mt) {
  mt.color.multiply(new THREE.Color(0xb8b8b4));
  mt.roughness = 0.85;
  mt.metalnessMap = null;
  mt.metalness = 0.15;
  mt.needsUpdate = true;
}
function stainlessLook(mt) {
  mt.color.multiply(new THREE.Color(0xd2d6da));
  mt.metalnessMap = null;
  mt.metalness = 0.6;
  mt.roughness = 0.55;
  mt.needsUpdate = true;
}

// stenciled cell number over the bars
function drawPlate(g, w, h) {
  g.fillStyle = '#2b3036';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#d9d4c6';
  g.font = 'bold 54px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('HOLDING  4', w / 2, h / 2 + 2);
}

export function buildHoldingCell(game, at) {
  const site = { x: at.x, y: at.y + RISE, z: at.z };
  const S = createSet(game, { ...site, name: 'holding-cell' });
  const wall = S.surf(
    'cmu',
    { c: [158, 160, 150], wear: 0.8 },
    { rough: 0.9, ambient: 0x020202 },
  );
  const low = S.surf(
    'cmu',
    { c: [70, 82, 92], wear: 0.8 },
    { rough: 0.75, ambient: 0x020202 },
  );
  const floor = S.surf(
    'concrete',
    { c: [120, 118, 112], wear: 0.7 },
    { rough: 0.95 },
  );
  const ceil = S.surf(
    'concrete',
    { c: [150, 148, 140], wear: 0.5 },
    { rough: 0.95 },
  );
  const steel = S.flat(0x2e3337, { rough: 0.55, metal: 0.6 });
  const glow = S.glow(0xc8dcff, 1.6);

  // floor, ceiling, the cell's three walls (lower band dark), the corridor in front
  S.box(floor, -1.2, -0.2, -2.6, W + 1.2, 0, D + 0.2);
  S.box(ceil, -1.2, H, -2.6, W + 1.2, H + 0.2, D + 0.2, { collide: false });
  S.box(low, -0.2, 0, 0, 0, 1.1, D);
  S.box(wall, -0.2, 1.1, 0, 0, H, D);
  S.box(low, W, 0, 0, W + 0.2, 1.1, D);
  S.box(wall, W, 1.1, 0, W + 0.2, H, D);
  S.box(low, -0.2, 0, D, W + 0.2, 1.1, D + 0.2);
  S.box(wall, -0.2, 1.1, D, W + 0.2, H, D + 0.2);
  // the corridor's far wall (what the cell looks out on) and its ends
  S.box(low, -1.2, 0, -2.8, W + 1.2, 1.1, -2.6);
  S.box(wall, -1.2, 1.1, -2.8, W + 1.2, H, -2.6);
  S.box(wall, -1.4, 0, -2.8, -1.2, H, D + 0.2);
  S.box(wall, W + 1.2, 0, -2.8, W + 1.4, H, D + 0.2);

  // the barred front: rails top and bottom, round bars every 13 cm, a cross band at waist height
  S.box(steel, -0.05, 0, -0.06, W + 0.05, 0.08, 0.06, { collide: false });
  S.box(steel, -0.05, 2.12, -0.06, W + 0.05, 2.22, 0.06, { collide: false });
  S.box(steel, -0.05, 1.02, -0.04, W + 0.05, 1.08, 0.04, { collide: false });
  S.box(wall, -0.05, 2.22, -0.1, W + 0.05, H, 0.1, { collide: false });
  for (let x = 0.07; x < W; x += 0.13)
    S.cyl(steel, x, 1.11, 0, 0.012, 2.06, { seg: 8 });
  S.solid(0, 0, -0.06, W, H, 0.06);
  S.quad(S.picture(512, 96, drawPlate), W / 2, 2.42, -0.11, 0.9, 0.17, Math.PI);

  // the user's bunk on the east wall, the toilet-sink at the back on the west side
  S.model('prison_wall_bunk', W - 0.392, 0, 2.2, Math.PI, { look: bunkLook });
  S.solid(W - 0.78, 0, 2.2 - 0.98, W, 0.5, 2.2 + 0.98);
  S.blob(W - 0.42, 2.2, 1.0, 2.3, 0.5);
  S.model('prison_toilet_sink', 0.55, 0, D - 0.4, Math.PI / 2, {
    look: stainlessLook,
  });
  S.blob(0.55, D - 0.4, 0.85, 0.95, 0.5);

  // night lighting: the cell's caged fixture turned down and cold, the corridor light warmer through the bars
  S.model('caged_fluorescent', W / 2, H - 0.19, 2.0, Math.PI / 2, {
    scale: 0.8,
  });
  S.round(
    glow,
    W / 2 - 0.04,
    H - 0.12,
    1.6,
    W / 2 + 0.04,
    H - 0.085,
    2.4,
    0.012,
  );
  S.light(W / 2, H - 0.5, 2.0, 0x9fb6d8, 1.1, 5.5);
  S.light(W / 2 - 0.4, 2.3, -1.6, 0xffd2a0, 2.2, 6);
  S.light(W - 0.6, 0.8, 1.2, 0x6f86a8, 0.5, 3);

  // a dark shell all round: what the camera's near plane cuts shows black, never the sky 140 m up
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(10, 6, 10),
    new THREE.MeshBasicMaterial({ color: 0x07080a, side: THREE.BackSide }),
  );
  shell.position.set(W / 2, 1.4, 0.6);
  S.add(shell);
  S.build();

  const toWorld = (x, y, z) =>
    new THREE.Vector3(site.x + x, site.y + y, site.z + z);
  const env = {};

  // the player sits on the edge of the bunk, turned a little toward the bars
  const seat = toWorld(W - 0.95, 0, 2.15);
  const seatHeading = -Math.PI / 2 - 0.45;
  const cam = toWorld(0.55, 1.45, -2.2);
  const look = toWorld(W - 0.9, 0.95, 2.1);

  // While the cell shot runs: the ground here is the cell floor (the render's near plane grows with the camera's height
  // over the ground), the player counts as indoors and the clock is held by the caller.
  function enter() {
    const city = game.city;
    if (city?.groundHeightAt && !env.ground) {
      const orig = city.groundHeightAt;
      env.ground = orig;
      city.groundHeightAt = function groundHeightAtCell(x, z, ...rest) {
        if (Math.abs(x - site.x - W / 2) < 6 && Math.abs(z - site.z - 0.6) < 6)
          return site.y;
        return orig.call(this, x, z, ...rest);
      };
    }
    env.indoor = game.player?.state?.indoor;
    if (game.player?.state) game.player.state.indoor = true;
    try {
      game.env?.setIndoor?.(true);
    } catch (e) {
      /* the env may not have an indoor mode */
    }
  }
  function leave() {
    if (env.ground && game.city) game.city.groundHeightAt = env.ground;
    env.ground = null;
    if (game.player?.state) game.player.state.indoor = !!env.indoor;
    try {
      game.env?.setIndoor?.(false);
    } catch (e) {
      /* */
    }
  }

  return {
    site,
    seat,
    seatHeading,
    cam,
    look,
    ready: (ms) => S.ready(ms),
    enter,
    leave,
    hide: () => {
      S.root.visible = false;
    },
    dispose: () => S.dispose(),
  };
}

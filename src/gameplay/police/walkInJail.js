// POLICE track (TODO 21, "police station and jail interiors"): the walk-in jail. When Nico is busted in free roam near
// one of the Miami precincts (the walk-in police interiors, src/world/interiors/types/police.js), the booking scene of
// arrest.js ends with him in a real cell of that precinct's holding block instead of the night-in-a-cell shot, and he
// plays it out. No menus; what he does decides:
//   - wait it out: lie down on the bunk (E) and the night passes: released in the morning (bail paid, weapons taken),
//   - break out: lift the guard's key ring through the bars when he walks past with his back turned (E), or pick the cell
//     lock (E at the door: a short timing game on the prompt, Space when the pin is in the gold zone); then out through
//     the station (the desk sergeant raises the alarm if he sees you), into the cruiser at the curb, away with three stars
//     (the bail is not paid).
// The cell row, bars, bunks, toilets and the sliding cell doors are built here with the prison set kit
// (src/story/sets/setKit.js, the holding-cell look of holdingCell.js), inside the precinct's own holding block (store-local
// points in store.precinct), so the doors can open at run time. ?walkjail=0 keeps the old cell shot.
import * as THREE from 'three';
import { createSet } from '../../story/sets/setKit.js';
import { subtitle } from '../../story/ui.js';
import { runner } from '../../story/missions/lib/story2.js';

const ON =
  typeof location === 'undefined' || !/[?&]walkjail=0\b/.test(location.search);
const NEAR_M = 320; // a precinct this close to the release point takes the jailed player
const CELL_W = 2.6;
const PICK_TRIES = 3;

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

export function installWalkInJail(game) {
  if (!ON) return null;
  const P = game.player;
  let run = null; // the jailed run: { store, set, cells, guard, ... }

  // the built precinct interior nearest a point, or null
  function precinctNear(at) {
    const all = game.interiorsV2?.list || [];
    let best = null;
    let bd = NEAR_M;
    for (const s of all) {
      if (s.type !== 'police') continue;
      const d = Math.hypot(s.center.x - at.x, s.center.z - at.z);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }
  const v2api = () => game.interiorsV2;

  // ---------------------------------------------------------------- the cell block (set kit, in the store's frame)
  function buildBlock(store) {
    const pc = store.precinct;
    const C = pc.cells;
    const H = Math.min(2.8, pc.block.h - 0.05);
    const S = createSet(game, {
      x: store.center.x,
      y: store.baseY,
      z: store.center.z,
      ry: Math.atan2(store.sin, store.cos),
      name: 'precinct-cells',
    });
    const steel = S.flat(0x2e3337, { rough: 0.55, metal: 0.6 });
    const wall = S.surf(
      'cmu',
      { c: [158, 160, 150], wear: 0.8 },
      { rough: 0.9, ambient: 0x020202 },
    );
    const n = Math.max(1, Math.floor((C.x1 - C.x0) / CELL_W));
    const front = C.z1;
    const cells = [];
    for (let i = 0; i < n; i++) {
      const x0 = C.x0 + i * CELL_W;
      const x1 = x0 + CELL_W;
      // dividing walls between cells (and at the row's open end)
      S.box(wall, x0 - 0.1, 0, C.z0, x0 + 0.05, H, front);
      // the barred front: fixed bars on the left, the sliding door on the right (0.9 m)
      const doorX0 = x1 - 1.05;
      const doorX1 = x1 - 0.1;
      S.box(steel, x0, 0, front - 0.06, x1, 0.08, front + 0.06, {
        collide: false,
      });
      S.box(steel, x0, 2.12, front - 0.06, x1, 2.22, front + 0.06, {
        collide: false,
      });
      S.box(wall, x0, 2.22, front - 0.1, x1, H, front + 0.1);
      for (let x = x0 + 0.1; x < doorX0 - 0.05; x += 0.13)
        S.cyl(steel, x, 1.11, front, 0.012, 2.06, { seg: 8 });
      S.solid(x0, 0, front - 0.06, doorX0, 2.22, front + 0.06);
      const parts = [];
      for (let x = doorX0 + 0.07; x < doorX1; x += 0.13) {
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.012, 2.06, 8),
          steel,
        );
        bar.position.set(x, 1.11, front);
        parts.push(bar);
      }
      const door = S.slideDoor({
        x0: doorX0,
        x1: doorX1,
        z0: front - 0.03,
        z1: front + 0.03,
        height: 0.08,
        material: steel,
        slide: [-(doorX1 - doorX0) + 0.05, 0],
        parts,
      });
      // the user's bunk on the cell's right wall, the toilet-sink at the back left
      S.model('prison_wall_bunk', x1 - 0.392 - 0.1, 0, C.z0 + 1.3, Math.PI, {
        look: bunkLook,
      });
      S.solid(x1 - 0.88, 0, C.z0 + 0.32, x1 - 0.1, 0.5, C.z0 + 2.28);
      S.model('prison_toilet_sink', x0 + 0.55, 0, C.z0 + 0.45, Math.PI / 2, {
        look: stainlessLook,
      });
      S.light((x0 + x1) / 2, H - 0.4, C.z0 + 1.4, 0x9fb6d8, 0.9, 4.5);
      cells.push({
        i,
        door,
        lock: { x: doorX1 - 0.15, z: front + 0.45 },
        bunk: { x: x1 - 0.55, z: C.z0 + 1.3 },
        inside: { x: (x0 + x1) / 2 - 0.3, z: C.z0 + 1.6 },
      });
    }
    // the far side wall of the last cell
    S.box(
      wall,
      C.x0 + n * CELL_W - 0.05,
      0,
      C.z0,
      C.x0 + n * CELL_W + 0.1,
      H,
      front,
    );
    S.light((C.x0 + C.x1) / 2, H - 0.3, pc.corridorZ, 0xffd8b0, 1.4, 7);
    S.build();
    return { S, cells };
  }

  // store-local -> world
  const W = (store, p) => {
    const v = store.toWorld(p.x, p.z);
    return { x: v.x, y: store.baseY, z: v.z };
  };

  // Put the player on a floor point (inside a building: no ground ray from above, it would find the roof)
  function placePlayer(p) {
    // the player body is kinematic: it is moved through a short script (as arrest.js holds him for the mugshots), the
    // controller places him from the script for a few frames, then hands control back
    const sc = {
      lock: true,
      fixed() {
        game.movePlayerTo?.(p.x, p.y + 0.02, p.z);
        P.state.grounded = true;
        P.velocity?.set?.(0, 0, 0);
      },
      anim: { speed: 0, grounded: true },
    };
    P.script = sc;
    sc.fixed();
    setTimeout(() => {
      if (P.script === sc) P.script = null;
    }, 500);
  }

  // ---------------------------------------------------------------- arrest.js hooks
  // While the mugshots run: keep the nearest precinct loaded and build its cell row
  function prepare(J) {
    if (run || !J?.set?.pos) return;
    const store = precinctNear(J.set.pos);
    if (!store) return;
    v2api()?.pin?.(store.sf?.id, true);
    run = { store, J, stage: 'prep' };
  }
  // The precinct is built, its block known: the jail can take over the night
  function ready(J) {
    if (!run || run.J !== J) return false;
    const st = run.store;
    if (!st.built || !st.precinct) return false;
    if (!run.block) {
      try {
        run.block = buildBlock(st);
      } catch (e) {
        console.warn('[jail] cell block', e);
        cancel();
        return false;
      }
    }
    return true;
  }
  function cancel() {
    if (!run) return;
    try {
      run.block?.S.dispose();
    } catch (e) {
      /* */
    }
    v2api()?.pin?.(run.store.sf?.id, false);
    try {
      run.guard?.remove?.();
    } catch (e) {
      /* the guard went with the set */
    }
    game.prompts?.set?.('jail', null);
    pickUi(false);
    run = null;
  }

  // Take the player: into the cell, control back; `api.sleep()` / `api.escape()` hand back to arrest.js
  function take(J, api) {
    if (!ready(J)) return false;
    const st = run.store;
    run.api = api;
    run.stage = 'cell';
    run.cell = run.block.cells[0];
    run.cell.door.set(0);
    const p = W(st, run.cell.inside);
    placePlayer(p);
    P.heading = Math.atan2(st.sin, st.cos) + Math.PI;
    // the night begins (as the old cell shot did)
    const h = game.timeOfDay ?? 12;
    J.arrestHour = h;
    J.cellHour = h >= 21 || h < 5 ? (h + 0.4) % 24 : 23.6;
    game.timeOfDay = J.cellHour;
    spawnGuard();
    setTimeout(() => {
      subtitle(
        'Officer',
        'Make yourself comfortable. Bunk’s yours till morning.',
        3600,
      );
    }, 900);
    game.hud?.notify?.(
      'Lie down on the bunk to wait for morning, or find a way out.',
      5000,
    );
    game.emit?.('jail:walkIn', { precinct: st.precinct.name });
    return true;
  }

  // the night guard: a staged security officer (the user's people) walking the corridor in front of the cells, back and
  // forth with the walk cycle (lib/story2.js runner), stopping a few seconds at each end
  function spawnGuard() {
    const st = run.store;
    const pc = st.precinct;
    const a = W(st, { x: pc.cells.x0 + 0.3, z: pc.corridorZ });
    const b = W(st, { x: pc.cells.x1 - 0.3, z: pc.corridorZ });
    const g = game.npc?.spawnPosed?.({
      person: 'p123',
      pos: a,
      rot: Math.atan2(b.x - a.x, b.z - a.z),
      pose: 'idle',
    });
    if (!g) return;
    run.guard = g;
    run.patrol = { a, b, to: b, wait: 1, walk: null };
  }
  function guardTick(dt) {
    const g = run.guard;
    const pt = run.patrol;
    if (!g?.root || !pt) return;
    if (pt.wait > 0) {
      pt.wait -= dt;
      if (pt.wait <= 0) pt.walk = runner(game, g, [pt.to], { speed: 1.3 });
      return;
    }
    pt.walk?.update(dt);
    if (pt.walk?.done) {
      pt.to = pt.to === pt.b ? pt.a : pt.b;
      pt.walk = null;
      pt.wait = 3 + Math.random() * 3;
    }
  }
  const guardPos = () => run.guard?.root?.position || null;
  const guardYaw = () => run.guard?.root?.rotation?.y ?? 0;

  // ---------------------------------------------------------------- the lock-pick timing game (a prompt, no menu)
  let pickEl = null;
  function pickUi(on, k = 0, zone = [0.62, 0.78]) {
    if (!on) {
      pickEl?.remove();
      pickEl = null;
      return;
    }
    if (!pickEl) {
      pickEl = document.createElement('div');
      pickEl.style.cssText =
        'position:fixed;left:50%;bottom:22vh;transform:translateX(-50%);width:280px;height:16px;z-index:62;' +
        'background:rgba(14,16,20,.8);border:1px solid rgba(255,255,255,.25);border-radius:8px;overflow:hidden';
      pickEl.innerHTML =
        '<i style="position:absolute;top:0;bottom:0;background:#c9a646;opacity:.8"></i>' +
        '<b style="position:absolute;top:-3px;width:4px;height:22px;background:#fff"></b>' +
        '<span style="position:absolute;top:22px;left:0;right:0;text-align:center;color:#fff;font:600 13px system-ui">' +
        'Space when the pin is in the gold</span>';
      document.body.appendChild(pickEl);
    }
    const z = pickEl.querySelector('i');
    z.style.left = zone[0] * 100 + '%';
    z.style.width = (zone[1] - zone[0]) * 100 + '%';
    pickEl.querySelector('b').style.left = k * 100 + '%';
  }

  const pressed = (code) => !!game.input?.pressed?.(code);
  const near = (p, r) => Math.hypot(P.position.x - p.x, P.position.z - p.z) < r;

  // ---------------------------------------------------------------- every frame while jailed
  function tick(dt) {
    if (!run || run.stage === 'prep') return;
    const st = run.store;
    const pc = st.precinct;
    guardTick(dt);
    if (run.stage === 'cell') {
      const bunk = W(st, run.cell.bunk);
      const lock = W(st, run.cell.lock);
      const lockIn = W(st, { x: run.cell.lock.x, z: run.cell.lock.z - 0.9 });
      // the guard right outside the bars with his back to Nico: the key ring on his belt is in reach
      let keys = false;
      const gp = guardPos();
      if (gp && near(lockIn, 1.6)) {
        const gd = Math.hypot(gp.x - lock.x, gp.z - lock.z);
        const toNico = Math.atan2(P.position.x - gp.x, P.position.z - gp.z);
        const facing = Math.cos(toNico - guardYaw()) > 0.3;
        keys = gd < 1.4 && !facing;
      }
      let row = null;
      if (near(bunk, 1.3))
        row = { key: 'E', label: 'Lie down and wait for morning' };
      else if (keys) row = { key: 'E', label: 'Lift the guard’s keys' };
      else if (near(lockIn, 1.2)) row = { key: 'E', label: 'Pick the lock' };
      game.prompts?.set?.(
        'jail',
        row
          ? {
              at: () => P.position.clone().setY(P.position.y + 1.6),
              rows: [row],
            }
          : null,
      );
      if (run.picking) return pickTick(dt);
      if (!row || !pressed('KeyE')) return;
      if (row.label.startsWith('Lie')) return sleep();
      if (row.label.startsWith('Lift')) {
        game.hud?.notify?.('Got the keys. He didn’t feel a thing.', 2600);
        return openCell();
      }
      run.picking = {
        k: 0,
        dir: 1,
        tries: PICK_TRIES,
        zone: [0.55 + Math.random() * 0.25, 0],
      };
      run.picking.zone[1] = run.picking.zone[0] + 0.14;
      return;
    }
    if (run.stage === 'out') {
      // out of the cell: through the block's back door into the lot, then any car with three stars
      const v = P.state?.inVehicle ? P.state.vehicle : null;
      if (v && !run.wantedSet) {
        run.wantedSet = true;
        try {
          const p = P.position;
          game.wanted?.set?.(3, { x: p.x, y: p.y, z: p.z });
        } catch (e) {
          /* */
        }
        finishEscape();
        return;
      }
      // seen in the station by the desk: the alarm goes up early (still on foot)
      if (!run.alarm && near(W(st, pc.desk), 4)) {
        run.alarm = true;
        subtitle('Desk sergeant', 'Hey! How did you get out here?!', 2600);
        try {
          const p = P.position;
          game.wanted?.set?.(2, { x: p.x, y: p.y, z: p.z });
        } catch (e) {
          /* */
        }
      }
    }
  }
  function pickTick(dt) {
    const pk = run.picking;
    pk.k += pk.dir * dt * 0.9;
    if (pk.k > 1 || pk.k < 0) {
      pk.dir *= -1;
      pk.k = Math.max(0, Math.min(1, pk.k));
    }
    pickUi(true, pk.k, pk.zone);
    if (!pressed('Space')) return;
    if (pk.k >= pk.zone[0] && pk.k <= pk.zone[1]) {
      pickUi(false);
      run.picking = null;
      game.hud?.notify?.('Click. The lock gives.', 2200);
      openCell();
      return;
    }
    pk.tries--;
    game.audio?.play?.('click');
    if (pk.tries <= 0) {
      pickUi(false);
      run.picking = null;
      subtitle('Officer', 'Hey! Hands off the door!', 2400);
      game.hud?.notify?.('The pin snapped. Try again when he’s gone.', 2600);
    }
  }
  function openCell() {
    run.stage = 'out';
    game.prompts?.set?.('jail', null);
    run.cell.door.animate(1, 0.8);
    game.hud?.notify?.(
      'The cell is open. A cruiser is parked out front: get to it.',
      4200,
    );
    // a cruiser parked at the curb in front of the station
    const st = run.store;
    const curb = W(st, { x: 3, z: st.D / 2 + 5.5 });
    try {
      const v = game.gameplay?.G?.police?.spawnPoliceCar?.(
        new THREE.Vector3(curb.x, curb.y, curb.z),
        st.facing + Math.PI / 2,
        false,
      );
      if (v) {
        v.ai = null;
        run.cruiser = v;
      }
    } catch (e) {
      console.warn('[jail] cruiser', e);
    }
  }

  // ---------------------------------------------------------------- the two endings
  function sleep() {
    game.prompts?.set?.('jail', null);
    const api = run.api;
    const J = run.J;
    cancel();
    api?.sleep?.(J);
  }
  function finishEscape() {
    const api = run.api;
    const J = run.J;
    // the cell row stays until the player is away; then everything goes
    const st = run.store;
    const block = run.block;
    run.block = null;
    cancel();
    const away = setInterval(() => {
      if (
        Math.hypot(P.position.x - st.center.x, P.position.z - st.center.z) > 150
      ) {
        clearInterval(away);
        try {
          block?.S.dispose();
        } catch (e) {
          /* */
        }
      }
    }, 2000);
    api?.escape?.(J);
  }

  // ---------------------------------------------------------------- the precinct's own people
  // Any built precinct near the player gets its desk sergeant behind the glass and an officer in the lobby (the user's
  // police people, staged), whether Nico walks in from the street or is brought in
  const staff = new Map(); // store key -> [actors]
  let staffT = 0;
  function staffTick(dt) {
    staffT -= dt;
    if (staffT > 0) return;
    staffT = 1;
    for (const s of game.interiorsV2?.list || []) {
      if (s.type !== 'police') continue;
      const near =
        s.built &&
        s.precinct &&
        Math.hypot(P.position.x - s.center.x, P.position.z - s.center.z) < 70;
      const have = staff.get(s.key);
      if (near && !have) {
        const pc = s.precinct;
        const list = [];
        const desk = W(s, pc.desk);
        const lobby = W(s, { x: pc.lobby.x + 1.2, z: pc.lobby.z });
        const a = game.npc?.spawnPosed?.({
          person: 'p130',
          pos: desk,
          rot: s.facing,
          pose: 'idle',
        });
        const b = game.npc?.spawnPosed?.({
          person: 'p16',
          pos: lobby,
          rot: s.facing + Math.PI,
          pose: 'cross_arms',
        });
        if (a) list.push(a);
        if (b) list.push(b);
        staff.set(s.key, list);
      } else if (!near && have) {
        for (const a of have) a.remove?.();
        staff.delete(s.key);
      }
    }
  }

  game.updaters.push((dt) => {
    try {
      staffTick(dt);
      tick(dt);
    } catch (e) {
      console.warn('[jail] tick', e);
    }
  });
  const api = {
    prepare,
    ready,
    take,
    cancel,
    place: placePlayer,
    get state() {
      return run;
    },
  };
  game.walkInJail = api;
  return api;
}

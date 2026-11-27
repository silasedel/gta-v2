// Street events that play out in the world (TODO 19). No menus: what Nico does is the choice, like the random events
// of the big open-world games. The kinds of src/gameplay/world.js (a mugging, a police chase, a broken-down car,
// street racers) get consequences for what he does, and two new kinds join them:
//   shoplifter  a man runs out of a store with a bag, the clerk shouts. Stop him (tackle, hit or shoot) and he drops
//               the bag: bring it back to the clerk for a reward, or walk off with it (the clerk calls the police).
//               Do nothing and he gets away.
//   crash       two cars in a wreck, smoke, the driver trapped. Stand at his door and Nico pulls him out (a reward);
//               reach into the wreck from the other side and take the wallet (somebody sees it).
//   breakdown   stand at the car for a few seconds and Nico gets it running (a tip); get in and drive it away (the
//               owner screams, a star).
//   chase       wreck the runner and the police pay a bounty.
// Events are rare and need people around and dry weather (world.js asks `allowed()`).
//
//   const sc = installStreetChoices(game, KINDS, helpers)   world.js, once (adds the new kinds to KINDS)
//   sc.tick(events, dt)                                       every frame with the live events
//
// Off with ?story6=0 (the events stay as they were). Not a mission file.
import * as THREE from 'three';
import { subtitle } from '../../ui.js';

// One star for something a witness saw (the wanted system's own heat, CONVENTIONS 4a)
function witnessed(game) {
  const p = game.player.position;
  try {
    if ((game.wanted?.level || 0) < 1)
      game.wanted?.set?.(1, { x: p.x, y: p.y, z: p.z });
  } catch (e) {
    /* no wanted system */
  }
}

// People nearby flee from Nico (they saw what he did)
function scatter(game, r = 22) {
  const p = game.player.position;
  for (const ped of game.peds?.list || []) {
    if (!ped.active || ped.dead || ped.isCop) continue;
    if (Math.hypot(ped.pos.x - p.x, ped.pos.z - p.z) > r) continue;
    ped.state = 'flee';
    ped.fleeT = 6;
    ped.threat = { x: p.x, z: p.z };
  }
}

function earn(game, amount, memo, hot = false) {
  try {
    game.wallet?.earn?.(amount, { category: 'street', memo, hot });
  } catch (e) {
    /* the wallet is optional */
  }
}

// A short spoken line in the world (the story subtitle; no card, no menu)
function shout(who, text, ms = 2600) {
  subtitle(who, text, ms);
}

export function installStreetChoices(game, KINDS, h) {
  const P = game.player;
  const {
    spawnCar,
    removeCar,
    tryCall,
    distXZ,
    makeMarker,
    scene,
    pointNear,
    inView,
    rand,
    G,
  } = h;

  const near = (pos, r) => pos && distXZ(pos, P.position) < r;
  const carPos = (v) =>
    tryCall('translation', () => v.body.translation(), null);
  const onFoot = () => !P.state.inVehicle;

  // Believable moments only: dry weather and people on the street
  function allowed() {
    const w = game.weather || game.env?.weather;
    if ((w?.rain ?? 0) > 0.2 || w?.storm) return false;
    let n = 0;
    for (const p of game.peds?.list || []) {
      if (!p.active || p.dead) continue;
      if (distXZ(p.pos, P.position) < 60) n++;
    }
    return n >= 4;
  }

  // ---------------------------------------------------------------- consequences on the old kinds
  function chaseResult(e) {
    if (e.paid) return;
    e.h0 ??= e.runner.health ?? 1000;
    const v = e.runner;
    const t = carPos(v);
    if (!near(t, 60)) return;
    if (v.health <= e.h0 * 0.45 || v.disabled) {
      e.paid = true;
      earn(game, 450, 'bounty');
      game.hud?.notify?.('Runner stopped. The police pay a $450 bounty.', 3200);
      tryCall('stop', () => v.setChaseTarget?.(null));
      if (v.ai) v.ai.cruise = 0;
    }
  }

  function breakdownResult(e, dt) {
    const v = e.v;
    if (e.done) return;
    // he took the car
    if (P.state.vehicle === v) {
      e.done = true;
      v._gpBrokenDown = false;
      if (e.owner) {
        e.owner.state = 'flee';
        e.owner.fleeT = 6;
        e.owner.threat = { x: P.position.x, z: P.position.z };
      }
      shout('Owner', 'Hey! That’s my car! Somebody call the police!');
      witnessed(game);
      return;
    }
    // he stands at the car for a few seconds: he gets it running
    const t = carPos(v);
    if (!t || !onFoot()) return;
    if (near(t, 3.6)) {
      e.fixT = (e.fixT || 0) + dt;
      if (e.fixT > 0.6 && !e.hinted) {
        e.hinted = true;
        G.setHelp?.('Taking a look under the hood...', 'player');
      }
      if (e.fixT > 4.5) {
        e.done = true;
        G.setHelp?.(null, 'player');
        const tip = Math.round(rand(40, 120));
        earn(game, tip, 'helped a driver');
        shout('Owner', 'It started! You’re a lifesaver. Here, take this.');
        game.hud?.notify?.(`+$${tip}`, 2000);
        e.t = 1e6;
      }
    } else if (e.fixT > 0) {
      e.fixT = 0;
      e.hinted = false;
      G.setHelp?.(null, 'player');
    }
  }

  // ---------------------------------------------------------------- new: the shoplifter
  function startShoplifter() {
    const peds = game.peds;
    const list =
      game.city?.storefrontsNear?.(P.position.x, P.position.z, 70) || [];
    const lot = list.find((s) => {
      const d = Math.hypot(
        (s.fx ?? s.x) - P.position.x,
        (s.fz ?? s.z) - P.position.z,
      );
      return d > 14 && d < 60;
    });
    const sf = lot && {
      fx: lot.fx ?? lot.x,
      fz: lot.fz ?? lot.z,
      facing: lot.facing ?? 0,
    };
    if (!sf || !peds?.spawnAt) return null;
    const out = (k, r = 0) =>
      new THREE.Vector3(
        sf.fx + Math.sin(sf.facing) * k + Math.cos(sf.facing) * r,
        0,
        sf.fz + Math.cos(sf.facing) * k - Math.sin(sf.facing) * r,
      );
    const a = out(1.5);
    a.y = game.city.groundHeightAt?.(a.x, a.z) ?? 0;
    const thief = tryCall('spawnAt', () => peds.spawnAt(a, {}), null);
    const b = out(0.8, 1.4);
    b.y = a.y;
    const clerk = tryCall('spawnAt', () => peds.spawnAt(b, {}), null);
    if (!thief || !clerk || thief === clerk) return null;
    thief.state = 'flee';
    thief.fleeT = 40;
    thief.threat = { x: sf.fx, z: sf.fz };
    thief._gpCriminal = true;
    thief._gpHitByPlayer = false;
    clerk.state = 'talk';
    clerk.talkT = 60;
    clerk.idleStyle = 'talk';
    clerk.pending = null;
    const marker = makeMarker('!', '#ffcf3a', 0.4);
    scene.add(marker);
    shout('Clerk', 'Stop him! He took the bag! Thief!');
    return {
      kind: 'shoplifter',
      t: 0,
      thief,
      clerk,
      marker,
      home: { x: b.x, z: b.z },
      stage: 'run',
    };
  }
  function tickShoplifter(e) {
    const { thief, clerk } = e;
    if (e.stage === 'run') {
      e.marker.position.set(thief.pos.x, thief.pos.y + 2.2, thief.pos.z);
      const down =
        thief.dead ||
        thief.state === 'dead' ||
        thief.state === 'down' ||
        thief._gpHitByPlayer;
      // caught: hit, shot, run over, or Nico right on him (a tackle)
      if (down || (onFoot() && distXZ(thief.pos, P.position) < 1.3)) {
        e.stage = 'bag';
        e.bag = { x: thief.pos.x + 0.6, y: thief.pos.y, z: thief.pos.z };
        if (!thief.dead && thief.state !== 'dead') {
          thief.state = 'flee';
          thief.fleeT = 8;
          thief.threat = { x: P.position.x, z: P.position.z };
          shout('Thief', 'Okay, okay! Take it!', 1800);
        }
        thief._gpCriminal = false;
        return false;
      }
      return e.t > 60 || distXZ(thief.pos, P.position) > 140;
    }
    if (e.stage === 'bag') {
      e.marker.position.set(e.bag.x, e.bag.y + 1.0, e.bag.z);
      if (onFoot() && near(e.bag, 1.6)) {
        e.stage = 'carry';
        G.setHelp?.(
          'You have the bag. Bring it back to the clerk, or keep it.',
          'player',
        );
        setTimeout(() => G.setHelp?.(null, 'player'), 4500);
      }
      return e.t > 120;
    }
    // carrying the bag: back to the clerk, or away with it
    e.marker.position.set(clerk.pos.x, clerk.pos.y + 2.2, clerk.pos.z);
    if (near(clerk.pos, 2.6)) {
      earn(game, 150, 'returned stolen goods');
      shout('Clerk', 'You got it back! Here, for your trouble.');
      game.hud?.notify?.('+$150', 2000);
      return true;
    }
    if (!near(e.home, 70)) {
      const cash = Math.round(rand(160, 320));
      earn(game, cash, 'stolen goods', true);
      game.hud?.notify?.(
        `You kept the bag (+$${cash}). The clerk called the police.`,
        3200,
      );
      witnessed(game);
      return true;
    }
    return e.t > 180;
  }
  function endShoplifter(e) {
    scene.remove(e.marker);
    e.thief._gpCriminal = false;
    if (e.clerk?.state === 'talk') e.clerk.state = 'walk';
  }

  // ---------------------------------------------------------------- new: the crash with a trapped driver
  function startCrash() {
    const r =
      G.city?.roadPoint?.(P.position, 45, 110, {
        avoidView: true,
        inView: (x) => inView(game, x),
      }) || pointNear(game, P.position, 45, 110, 'road', true);
    if (!r) return null;
    const fx = Math.sin(r.heading);
    const fz = Math.cos(r.heading);
    const a = spawnCar('sedan', r.position.clone(), r.heading + 0.5);
    const b = spawnCar(
      'compact',
      r.position
        .clone()
        .add(new THREE.Vector3(fx * 5.6 + fz * 0.9, 0, fz * 5.6 - fx * 0.9)),
      // nose into the sedan's front corner; far enough apart that the physics does not push them apart
      r.heading + Math.PI - 0.7,
    );
    if (!a || !b) {
      removeCar(a);
      removeCar(b);
      return null;
    }
    for (const v of [a, b]) {
      v.ai = null;
      v._gpBrokenDown = true;
      v.health = Math.min(v.health ?? 1000, 260);
      if (v.ctrl) {
        v.ctrl.throttle = 0;
        v.ctrl.brake = 1;
      }
    }
    const marker = makeMarker('+', '#ff4d5e', 0.4);
    scene.add(marker);
    return { kind: 'crash', t: 0, a, b, marker, smokeT: 0 };
  }
  function tickCrash(e, dt) {
    const t = carPos(e.a);
    if (!t) return true;
    e.marker.position.set(t.x, t.y + 2.4, t.z);
    e.smokeT -= dt;
    if (e.smokeT <= 0 && near(t, 120)) {
      e.smokeT = 0.3;
      tryCall('fx.smoke', () =>
        game.fx?.smoke?.(new THREE.Vector3(t.x, t.y + 0.9, t.z)),
      );
    }
    if (!e.called && near(t, 25)) {
      e.called = true;
      shout('Driver', 'Help! I’m stuck! The door won’t open!');
    }
    if (e.done) return e.t > e.doneT;
    // the driver's door (the car's exit spot), or the far side of the wreck
    const door = tryCall('exitPosition', () => e.a.exitPosition(), null);
    if (!onFoot() || !door) return e.t > 120 || !near(t, 220);
    if (near(door, 1.8)) {
      e.pullT = (e.pullT || 0) + dt;
      G.setHelp?.('Pulling the driver out...', 'player');
      if (e.pullT > 2.4) {
        G.setHelp?.(null, 'player');
        const d = game.peds?.spawnAt
          ? tryCall('spawnAt', () => game.peds.spawnAt(door.clone(), {}), null)
          : null;
        if (d) {
          d.state = 'cower';
          d.stateT = 8;
        }
        earn(game, 200, 'saved a driver');
        shout('Driver', 'I thought I was going to burn in there. Thank you.');
        game.hud?.notify?.('+$200', 2000);
        e.done = true;
        e.doneT = e.t + 6;
      }
    } else if (near(t, 2.6) && distXZ(door, P.position) > 2.6) {
      // the passenger side: his wallet is on the seat
      e.lootT = (e.lootT || 0) + dt;
      if (e.lootT > 1.6) {
        const cash = Math.round(rand(80, 220));
        earn(game, cash, 'wallet from a wreck', true);
        game.hud?.notify?.(`You took the wallet (+$${cash}).`, 2600);
        shout('Witness', 'Hey! He’s robbing him! I’m calling 911!');
        witnessed(game);
        scatter(game, 18);
        e.done = true;
        e.doneT = e.t + 3;
      }
    } else {
      if (e.pullT > 0) G.setHelp?.(null, 'player');
      e.pullT = 0;
      e.lootT = 0;
    }
    return e.t > 120 || !near(t, 220);
  }
  function endCrash(e) {
    scene.remove(e.marker);
    for (const v of [e.a, e.b]) {
      if (v) v._gpBrokenDown = false;
      removeCar(v);
    }
  }

  KINDS.shoplifter = {
    start: startShoplifter,
    tick: tickShoplifter,
    end: endShoplifter,
  };
  KINDS.crash = { start: startCrash, tick: tickCrash, end: endCrash };

  // every frame: consequences for what Nico does around the old kinds
  function tick(events, dt) {
    for (const e of events) {
      try {
        if (e.kind === 'chase') chaseResult(e);
        else if (e.kind === 'breakdown') breakdownResult(e, dt);
      } catch (err) {
        console.warn('[street] event', e.kind, err);
      }
    }
  }

  return { tick, allowed };
}

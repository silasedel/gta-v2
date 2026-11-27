// Southline metro: station guards at the turnstiles (usually two, sometimes one).
// They stand at their posts; when one sees the player vault a turnstile (fare.js onEvasion) he walks up, calls out
// ("Hey! Where's your ticket?") and grabs him. The choice while held:
//   [E] comply      -> let go, pointed back to the machines; buy a ticket within the minute and it is settled
//   [Space] x6      -> break free and run (the guard stumbles; he follows, angrier)
//   [F] fight back  -> shove him down (he radios it in) or fail and take a baton hit
// Not cooperating escalates: verbal -> grab -> baton -> taser -> the police on the radio (a wanted star), and the guards
// get faster and rougher the longer you run. Shooting or hitting a guard skips to the radio. Boarding a train whose
// doors close before they reach you ends it. game.grapple (another agent's system) is used for the hold when present.
import * as THREE from 'three';
import { CONC, TURN_X, CORR_Y, STAIR } from './station.js';
import { PLAT_Y } from './line.js';
import { planFor } from './stationPlans.js';
import { loadPerson, getPerson } from '../../npc/people/lib.js';
import { say } from '../../activities/common.js';
import { addBaton } from '../../npc/dutyBelt.js';

const GUARD_POSES = ['cross_arms', 'clasp_belt', 'radio_check'];
const POSTS = [
  { x: 83.7, z: 5.6, yaw: -2.2, pose: 'cross_arms' }, // unpaid side, by the machines' opposite wall
  { x: 78.9, z: 12.6, yaw: -0.9, pose: 'idle' }, // paid side, by the platform stair
];
const SHOUT = [
  "Hey! Where's your ticket?",
  'Hold it! You need a ticket for that.',
  'Whoa, whoa. Back up. Ticket?',
  "Sir! You can't jump the gates.",
  'Hey, buddy! That turnstile is not a hurdle.',
];
const GRAB = [
  "Easy now. Let's see a ticket.",
  "Hands where I can see 'em. You got a ticket?",
  "Not so fast. Where's your fare?",
];
const COMPLY = [
  "Alright. Machine's right over there. Get a ticket and we're good.",
  "Okay. Go buy a ticket, I'll be watching.",
  'Smart move. Ticket machine, then you ride.',
];
const PAID = [
  'Thank you. Have a good one.',
  'There we go. Enjoy the ride.',
  'Appreciate it.',
];
const ANGRY = [
  "That's it, you're coming with me!",
  'Stop resisting!',
  "You're making this worse, pal!",
];
const RADIO = [
  'Dispatch, fare evader resisting at the turnstiles, need a unit.',
  "Central, I've got a combative subject, send PD.",
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function createGuards(game, metro) {
  const P = game.player;
  const guards = new Map(); // station i -> [guard]
  const inc = {
    st: -1,
    anger: 0,
    owed: false,
    oweT: 0,
    pursuit: 0,
    radioed: false,
    guard: null,
  };
  const G = {
    guards,
    inc,
    stats: { seen: 0, grabs: 0, comply: 0, breakFree: 0, fights: 0, radio: 0 },
  };
  const _v = new THREE.Vector3();
  const S_NAME = (i) => metro.S.stations[i]?.name || i;

  // ---- station-frame helpers
  function floorY(x) {
    if (x >= CONC.x0) return CORR_Y;
    if (x >= STAIR.x0)
      return (
        PLAT_Y + ((x - STAIR.x0) / (STAIR.x1 - STAIR.x0)) * (CORR_Y - PLAT_Y)
      );
    return PLAT_Y;
  }
  function playerLocal(i) {
    const t = P.body.translation();
    return _v
      .set(t.x, t.y - (P.capsule?.center ?? 0.9), t.z)
      .applyMatrix4(metro.frames()[i].inv)
      .clone();
  }

  // ---- spawn / remove with the station
  // each station has its own staff (stationPlans.js guards: the uniformed p201 / p203 / p204 / p206 / p207, the
  // plain-clothes p202 / p205); a person is only cast once loaded, so the station waits for its people
  const loading = new Map(); // person id -> 'pending' | 'ready' | 'fail'
  function personReady(id) {
    // the crowd trims people nobody uses: a guard loaded earlier may be gone again by the time his station comes up
    if (loading.get(id) === 'ready' && !getPerson(id)) loading.delete(id);
    if (!loading.has(id)) {
      loading.set(id, 'pending');
      loadPerson(id)
        .then(() => loading.set(id, 'ready'))
        .catch((e) => {
          console.warn('[metro] guard person', id, e);
          loading.set(id, 'fail');
        });
    }
    return loading.get(id);
  }
  function spawn(i) {
    const ids = planFor(metro.S.stations[i]?.id).guards || [];
    const states = ids.map(personReady);
    if (states.includes('pending')) return;
    const n = Math.min(ids.length, POSTS.length);
    const list = [];
    for (let k = 0; k < n; k++) {
      const post = POSTS[k];
      // the guards' idle set (src/npc/arch/anim.js): arms crossed, hands clasped at the belt, a radio check;
      // per station and post, so two posts of one station never stand alike
      const pose = GUARD_POSES[(i + k * 2) % GUARD_POSES.length];
      let h = null;
      try {
        h =
          (states[k] === 'ready' &&
            game.npc?.spawnPosed?.({
              person: ids[k],
              pose,
              pos: { x: 0, y: -400, z: 0 },
              rot: 0,
              seed: 4100 + i * 31 + k * 7,
            })) ||
          game.npc?.spawnPosed?.({
            place: 'security',
            pose,
            pos: { x: 0, y: -400, z: 0 },
            rot: 0,
            seed: 4100 + i * 31 + k * 7,
          });
      } catch (e) {
        h = null;
      }
      if (!h) continue;
      h.character.inCar = true; // LOD by world position (moved in the station frame)
      game.scene.add(h.root); // world space: the grapple places the guard itself while it holds
      const g = {
        h,
        i,
        post,
        x: post.x,
        z: post.z,
        y: CORR_Y,
        yaw: post.yaw,
        state: 'post',
        t: 0,
        idlePose: pose, // this guard's pose at the post (the idle set above)
      };
      place(g);
      addBaton(h.character); // the user's side-handle baton on the duty belt (src/npc/dutyBelt.js)
      list.push(g);
    }
    if (list.length) guards.set(i, list); // the people kit may still be loading: try again next frame
  }
  function despawn(i) {
    for (const g of guards.get(i) || []) {
      try {
        g.h.root.parent?.remove(g.h.root);
        g.h.remove();
      } catch (e) {
        /* */
      }
    }
    guards.delete(i);
  }
  const _pw = new THREE.Vector3();
  function place(g) {
    g.y = floorY(g.x);
    const f = metro.frames()[g.i];
    _pw.set(g.x, g.y, g.z).applyMatrix4(f.m);
    g.h.root.position.copy(_pw);
    g.h.root.rotation.set(0, g.yaw + f.yaw, 0);
  }
  function setPose(g, p) {
    if (g.pose === p) return;
    g.pose = p;
    try {
      g.h.setPose(p);
    } catch (e) {
      /* */
    }
  }

  // ---- walking: straight legs through the lane and down the stair, never into the track bays
  // the nearest lane of the station's gate line (fare.lanesOf) and which side of the line a point is on
  function gateInfo(i) {
    return metro.fare?.lanesOf?.(i) || null;
  }
  function waypoint(g, tx, tz) {
    const gi = gateInfo(g.i);
    const side = (x, z) => (gi ? gi.toLine(x, z).u > 0 : x > TURN_X);
    const gUnpaid = side(g.x, g.z),
      tUnpaid = side(tx, tz);
    const gPlat = g.x < STAIR.x1 - 0.2,
      tPlat = tx < STAIR.x1 - 0.2;
    if (gUnpaid !== tUnpaid && gi && gi.lanes.length && g.x >= CONC.x0) {
      const q = gi.toLine(g.x, g.z);
      let L = gi.lanes[0];
      for (const l of gi.lanes)
        if (Math.abs(l.v - q.v) < Math.abs(L.v - q.v)) L = l;
      if (Math.abs(q.u) > 1.6) {
        const w = gi.toStation(gUnpaid ? 1.0 : -1.0, L.v);
        return [w.x, w.z];
      }
      // through the lane (it turns for staff)
      metro.fare?.openFor?.(g.i, L);
      if (Math.abs(q.v - L.v) > 0.12) {
        const w = gi.toStation(q.u, L.v);
        return [w.x, w.z];
      }
      const w = gi.toStation(gUnpaid ? -0.9 : 0.9, L.v);
      return [w.x, w.z];
    }
    if (gPlat !== tPlat) {
      // the stair runs along x at z ~9
      if (!gPlat && g.x > STAIR.x1 + 0.3) return [STAIR.x1 - 0.1, 9];
      if (gPlat && g.x < STAIR.x0 - 0.3) return [STAIR.x0 + 0.1, 9];
      return [tPlat ? STAIR.x0 - 1.2 : STAIR.x1 + 0.8, 9];
    }
    // same level: clamp to walkable space (the island between the screen doors, the concourse)
    if (tPlat) return [tx, Math.min(15.0, Math.max(3.0, tz))];
    return [tx, Math.min(CONC.z1 - 0.5, Math.max(CONC.z0 + 0.5, tz))];
  }
  function walkTo(g, tx, tz, speed, dt) {
    const [wx, wz] = waypoint(g, tx, tz);
    const dx = wx - g.x,
      dz = wz - g.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const step = Math.min(d, speed * dt);
    g.x += (dx / d) * step;
    g.z += (dz / d) * step;
    const want = Math.atan2(dx, dz);
    let da = want - g.yaw;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    g.yaw += da * Math.min(1, dt * 8);
    setPose(g, 'idle');
    g.h.speed = speed;
    place(g);
    return false;
  }
  function face(g, tx, tz, dt) {
    const want = Math.atan2(tx - g.x, tz - g.z);
    let da = want - g.yaw;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    g.yaw += da * Math.min(1, dt * 6);
    g.h.speed = 0;
    place(g);
  }

  // ---- incidents
  function onEvasion(i) {
    const list = guards.get(i) || [];
    const p = playerLocal(i);
    let best = null,
      bd = 1e9;
    for (const g of list) {
      if (g.state === 'down') continue;
      const d = Math.hypot(g.x - p.x, g.z - p.z);
      // the turnstiles are what they watch: anyone within ~25 m sees a vault (rarely one is looking away)
      if (d < 25 && Math.random() < 0.95 && d < bd) {
        best = g;
        bd = d;
      }
    }
    console.info(
      '[metro] fare evasion at',
      S_NAME(i),
      best ? 'seen by a guard' : `not seen (${list.length} guards)`,
    );
    if (!best) return;
    G.stats.seen++;
    if (inc.st !== i) {
      inc.anger = Math.max(0, inc.anger - 1);
      inc.radioed = false;
    }
    inc.st = i;
    inc.owed = true;
    inc.pursuit = 0;
    inc.guard = best;
    best.state = 'approach';
    say(game, 'Guard', pick(SHOUT), 2600, '#9fd0ff', true);
  }
  function onPaid() {
    if (!inc.owed) return;
    settle();
  }
  function onBought() {
    if (!inc.owed || inc.st < 0) return;
    // the owed fare is taken from what he just bought (a single is used up)
    const F = game.metroFare;
    if (F && F.singles > 0 && !(F.pass && (game.time?.now ?? 0) < F.pass.until))
      F.singles--;
    settle();
  }
  function settle() {
    inc.owed = false;
    inc.pursuit = 0;
    const g = inc.guard;
    if (g) say(game, 'Guard', pick(PAID), 2200, '#9fd0ff');
    for (const gg of guards.get(inc.st) || [])
      if (gg.state !== 'down') gg.state = 'return';
    inc.guard = null;
  }
  function radio() {
    if (inc.radioed) return;
    inc.radioed = true;
    G.stats.radio++;
    say(game, 'Guard (radio)', pick(RADIO), 3000, '#9fd0ff');
    try {
      const W = game.wanted;
      const lv = Math.max(1, (W?.level | 0) + (inc.anger >= 4 ? 1 : 0));
      W?.set?.(Math.min(2, lv), P.position.clone(), { visual: true });
    } catch (e) {
      /* */
    }
  }
  function hurt(dmg, kind) {
    P.health = Math.max(0, (P.health ?? 100) - dmg);
    try {
      game.emit?.('hit', {
        target: 'player',
        damage: dmg,
        kind,
        point: P.position.clone(),
      });
      metro.fare?.F?.sound?.clunk?.();
    } catch (e) {
      /* */
    }
  }

  // ---- the hold (choices overlay)
  const hold = {
    on: false,
    g: null,
    t: 0,
    mash: 0,
    mashT: 0,
    el: null,
    lastSpace: false,
  };
  const CSS = `.sl-grab{position:fixed;left:50%;bottom:29%;transform:translateX(-50%);display:none;gap:10px;z-index:65;
 font:700 14px Inter,system-ui,sans-serif;color:#eef2f6}
.sl-grab.on{display:flex}
.sl-grab div{background:rgba(10,13,20,.86);border-radius:10px;padding:10px 14px;box-shadow:0 10px 30px rgba(0,0,0,.45);
 border:1px solid rgba(255,255,255,.1)}
.sl-grab kbd{background:#ff6b5a;color:#18122a;border-radius:5px;padding:2px 7px;margin-right:7px;font:800 12px Inter,Arial}
.sl-grab .bar{height:5px;border-radius:3px;background:#1d2633;margin-top:7px;overflow:hidden}
.sl-grab .bar b{display:block;height:100%;width:0;background:#ffd27a}`;
  function holdEl() {
    if (hold.el) return hold.el;
    const s = document.createElement('style');
    s.textContent = CSS;
    document.head.appendChild(s);
    const d = document.createElement('div');
    d.className = 'sl-grab';
    d.innerHTML = `<div><kbd>E</kbd>Comply</div><div class="mash"><kbd>Space</kbd>Break free<div class="bar"><b></b></div></div><div><kbd>F</kbd>Fight back</div>`;
    document.body.appendChild(d);
    hold.el = d;
    return d;
  }
  function startHold(g) {
    G.stats.grabs++;
    hold.on = true;
    hold.g = g;
    hold.t = 0;
    hold.mash = 0;
    hold.mashT = 0;
    hold.lastSpace = true;
    g.state = 'hold';
    setPose(g, 'grab'); // lunge and a low holding stance (anim.js); the grapple IK puts the hands on him
    say(game, 'Guard', pick(GRAB), 2600, '#9fd0ff');
    holdEl().classList.add('on');
    hold.gh = null;
    try {
      hold.gh =
        game.grapple?.npcGrab?.(
          { root: g.h.root, character: g.h.character },
          game.player,
          {
            hold: true,
            timeout: 8,
            strength: 1 + 0.3 * inc.anger,
            reach: 1.6,
            force: true,
            onEscape: () => {
              if (hold.on && hold.g === g) breakFree(g);
            },
          },
        ) || null;
    } catch (e) {
      hold.gh = null;
    }
    // without the grapple system (or when its hands miss): our own simple hold
    if (!hold.gh)
      P.script = {
        lock: true,
        grabbed: true,
        fixed() {},
        anim: { speed: 0, grounded: true },
      };
    holdEl().querySelector('.mash').style.display = hold.gh ? 'none' : '';
  }
  function breakFree(g) {
    G.stats.breakFree++;
    endHold(true);
    g.state = 'stagger';
    g.t = 1.3;
    setPose(g, 'shoved'); // thrown off balance: two steps back
    inc.anger++;
    say(game, 'Guard', pick(ANGRY), 2200, '#9fd0ff');
  }
  // world prompt on the player (user, Nov 21) in place of the bottom card: Comply / break free (mash ring) / Fight back
  function holdPrompt() {
    if (!game.prompts) return;
    hold.el?.classList.remove('on');
    const free = hold.gh
      ? { key: 'G', label: 'Mash to break free', hold: hold.gh.progress || 0 }
      : {
          key: 'Space',
          label: 'Mash to break free',
          hold: Math.min(1, hold.mash / 6),
        };
    game.prompts.set('metroGuard', {
      at: 'player',
      rows: [
        { key: 'E', label: 'Comply' },
        free,
        { key: 'F', label: 'Fight back' },
      ],
      priority: 16,
      offset: [34, -24],
      occlude: false,
      frame: true,
    });
  }
  function endHold(escaped = false) {
    game.prompts?.set('metroGuard', null);
    hold.on = false;
    holdEl().classList.remove('on');
    if (P.script?.grabbed) P.script = null;
    const gh = hold.gh;
    hold.gh = null;
    if (gh && !escaped && (gh.state === 'hold' || gh.state === 'reach')) {
      try {
        gh.release();
      } catch (e) {
        /* */
      }
    }
    // the grapple moved the guard in world space: read his spot back into the station frame
    const g = hold.g;
    if (g) {
      g.h.root.getWorldPosition(_pw).applyMatrix4(metro.frames()[g.i].inv);
      g.x = _pw.x;
      g.z = _pw.z;
    }
  }
  function stepHold(dt) {
    const g = hold.g;
    hold.t += dt;
    const i = g.i;
    const p = playerLocal(i);
    const gh = hold.gh;
    if (
      gh &&
      (gh.state === 'missed' ||
        gh.state === 'released' ||
        gh.state === 'takedown')
    ) {
      // the grapple ended the hold on its own (missed reach, takedown): fall back to ours
      hold.gh = null;
      if (!P.script)
        P.script = {
          lock: true,
          grabbed: true,
          fixed() {},
          anim: { speed: 0, grounded: true },
        };
      holdEl().querySelector('.mash').style.display = '';
    }
    if (!hold.gh) {
      // our own hold: the guard stands at the player's side, a hand on his arm
      const a = Math.atan2(g.x - p.x, g.z - p.z);
      g.x = p.x + Math.sin(a) * 0.62;
      g.z = p.z + Math.cos(a) * 0.62;
      face(g, p.x, p.z, dt * 3);
    }
    const inp = game.input;
    const space = !!inp?.down?.('Space');
    if (space && !hold.lastSpace) {
      hold.mash++;
      hold.mashT = 2.5;
    }
    hold.lastSpace = space;
    if (hold.mashT > 0) hold.mashT -= dt;
    else hold.mash = Math.max(0, hold.mash - dt * 2);
    const bar = hold.el.querySelector('.bar b');
    bar.style.width = `${Math.min(100, (hold.mash / 6) * 100)}%`;
    holdPrompt();
    if (inp?.pressed?.('KeyE')) {
      G.stats.comply++;
      endHold();
      say(game, 'Guard', pick(COMPLY), 3200, '#9fd0ff');
      g.state = 'watch';
      inc.oweT = 60;
      return;
    }
    if (!hold.gh && hold.mash >= 6) {
      breakFree(g);
      return;
    }
    if (inp?.pressed?.('KeyF')) {
      G.stats.fights++;
      endHold();
      if (Math.random() < 0.55) {
        g.state = 'down';
        g.t = 5;
        setPose(g, 'lie');
        inc.anger = Math.max(inc.anger + 2, 3);
        if (inc.anger >= 3) radio();
      } else {
        hurt(10, 'baton');
        inc.anger++;
        say(game, 'Guard', pick(ANGRY), 2200, '#9fd0ff');
        startHold(g);
      }
      return;
    }
    if (hold.t > 8) {
      // stalling counts as not cooperating
      endHold();
      inc.anger++;
      if (inc.anger >= 3) radio();
      hurt(6, 'baton');
      startHold(g);
    }
  }

  // ---- per frame
  let lastPunch = false;
  function tick(dt) {
    const cur = metro.S.playerStation;
    // spawn with the station the player is in; drop the others once he is well away
    for (const i of metro.built.keys()) {
      if (i === cur && !guards.has(i)) spawn(i);
    }
    for (const i of [...guards.keys()]) {
      const f = metro.frames()[i];
      if (i !== cur && game.player.position.distanceTo(f.origin) > 180)
        despawn(i);
    }
    if (hold.on) {
      stepHold(dt);
      return;
    }
    const pc = metro.S.playerCar;
    // escaped on a train: the doors closed before they got there
    if (inc.owed && pc && pc.tr.st.phase === 'run') {
      inc.owed = false;
      for (const g of guards.get(inc.st) || [])
        if (g.state !== 'down') g.state = 'return';
      inc.guard = null;
    }
    if (inc.owed) {
      inc.pursuit += dt;
      if (inc.pursuit > 22) {
        inc.pursuit = 0;
        inc.anger = Math.min(4, inc.anger + 1);
        if (inc.anger >= 3) radio();
      }
    }
    // the player hits a guard: straight to the radio
    const punch = !!P.state?.punch;
    for (const list of guards.values())
      for (const g of list) {
        stepGuard(g, dt, punch && !lastPunch);
      }
    lastPunch = punch;
  }
  function stepGuard(g, dt, punched) {
    const i = g.i;
    const here = metro.S.playerStation === i;
    const p = here ? playerLocal(i) : null;
    const d = p ? Math.hypot(g.x - p.x, g.z - p.z) : 1e9;
    if (punched && d < 1.5 && g.state !== 'down') {
      g.state = 'stagger';
      g.t = 1.0;
      inc.st = i;
      inc.owed = true;
      inc.guard = g;
      inc.anger = Math.max(inc.anger + 2, 3);
      radio();
    }
    switch (g.state) {
      case 'post': {
        if (Math.hypot(g.x - g.post.x, g.z - g.post.z) > 0.1)
          g.state = 'return';
        else {
          setPose(g, g.idlePose || g.post.pose);
          g.h.speed = 0;
          if (p && d < 8) face(g, p.x, p.z, dt * 0.5);
        }
        break;
      }
      case 'return': {
        if (walkTo(g, g.post.x, g.post.z, 1.3, dt)) {
          g.state = 'post';
          g.yaw = g.post.yaw;
        }
        break;
      }
      case 'approach': {
        if (!p || !inc.owed) {
          g.state = 'return';
          break;
        }
        const speed = 2.3 + 0.45 * inc.anger;
        const dy = Math.abs(p.y - floorY(g.x));
        // on the tracks, or mid-vault / mid-climb: wait at the platform edge, never grab him there
        const busy =
          (metro.S.tracks?.onTrack ?? -1) >= 0 ||
          (P.script && !P.script.grabbed);
        if (busy) {
          if (d > 2.2) walkTo(g, p.x, p.z, speed, dt);
          else face(g, p.x, p.z, dt);
          break;
        }
        if (d < 1.15 && dy < 0.9) {
          // reached: escalate by how this has gone so far
          if (inc.anger >= 3) {
            radio();
            hurt(5, 'taser');
            try {
              game.playerRagdoll?.trigger?.('test', {
                lethal: false,
                strength: 0.25,
              });
            } catch (e) {
              /* */
            }
            say(game, 'Guard', 'Taser! Taser!', 1600, '#9fd0ff', true);
            g.state = 'waitUp';
            break;
          }
          if (inc.anger >= 2) hurt(10, 'baton');
          startHold(g);
          break;
        }
        walkTo(g, p.x, p.z, speed, dt);
        break;
      }
      case 'waitUp': {
        face(g, p?.x ?? g.x, p?.z ?? g.z, dt);
        if (!game.playerRagdoll?.active) startHold(g);
        break;
      }
      case 'watch': {
        // after "comply": he keeps an eye on the player until the fare is paid
        if (p) face(g, p.x, p.z, dt);
        setPose(g, 'cross_arms');
        g.h.speed = 0;
        inc.oweT -= dt;
        // going down to the platform instead of to the machines, or the minute is up
        if (
          inc.owed &&
          p &&
          (inc.oweT <= 0 || (p.x < STAIR.x1 - 1 && p.x < TURN_X))
        ) {
          inc.anger++;
          g.state = 'approach';
          say(
            game,
            'Guard',
            'Hey! I said ticket first!',
            2200,
            '#9fd0ff',
            true,
          );
        }
        if (!inc.owed) g.state = 'return';
        break;
      }
      case 'stagger': {
        g.t -= dt;
        g.h.speed = 0;
        if (g.t <= 0) g.state = inc.owed ? 'approach' : 'return';
        break;
      }
      case 'down': {
        g.t -= dt;
        g.h.speed = 0;
        if (g.t <= 0) {
          setPose(g, 'idle');
          g.state = inc.owed ? 'approach' : 'return';
        }
        break;
      }
    }
  }

  // shots fired near the station: the guards radio it in
  game.on?.('shot', (e) => {
    if (!e || e.byPlayer === false) return;
    const i = metro.S.playerStation;
    if (i < 0 || !guards.has(i)) return;
    inc.st = i;
    inc.anger = 4;
    inc.owed = true;
    radio();
  });

  // call everything off (tests, cutscenes): the hold ends cleanly (grapple released, prompt hidden), guards go back
  function reset() {
    if (hold.on) endHold();
    inc.owed = false;
    inc.anger = 0;
    inc.guard = null;
    for (const l of guards.values())
      for (const g of l) if (g.state !== 'down') g.state = 'return';
  }
  Object.assign(G, { tick, onEvasion, onPaid, onBought, floorY, hold, reset });
  return G;
}

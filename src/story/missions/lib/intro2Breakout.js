// Intro v2, the prison walk gone wrong (user, Nov 22): if Mari does not follow the officer (runs back to her cell, off
// down the corridor, or tries another cell door or the gate), Officer Pratt shouts and chases her. The doors and the
// gate can be tried (E: locked, they rattle). If she keeps running, the block's buzzer goes and two more officers come
// in from both ends of the corridor; whoever reaches her takes her down (the player's tackle ragdoll, as in the police
// tackle), and the escort cutscene walks her between two officers to the counselor's door (intro2.prisonWalk).
// No mission fail and no soft lock: they always get her in the end (faster and with a longer reach the longer it runs).
// ?prisonrun=0 turns it off (the walk is the plain follow again).
import { PRISON, prisonSpot } from '../../sets/prison.js';
import { worldHint } from '../../ui.js';
import { sfx } from '../../../gameplay/util.js';
import { GUARD, MARI_NUMBER, prisonActor } from './intro2Prison.js';

export const BREAKOUT_ON =
  typeof location === 'undefined' || !/[?&]prisonrun=0\b/.test(location.search);

// the two officers who come when the buzzer goes (the user's people: dark uniforms)
export const BACKUP = ['p63', 'p73'];
const BACKUP_NAME = 'Officer';

const S = PRISON.site;
// the cell doors along the corridor that can be tried (set frame x; the doors' centers, as in prison.js) and where Mari
// stands to try each one. Her own cell (2.4) is open; the one by the office door (28.0) stays out of the way of the
// office door.
const SOUTH = [5.6, 8.8, 12.0, 15.2, 18.4, 21.6, 24.8];
const NORTH = [0.6, 10.2, 13.4, 16.6, 19.8, 23.0, 26.2];
const DOORS = [
  ...SOUTH.map((x) => ({ x, z: 1.2, faceZ: 1.6, kind: 'door' })),
  ...NORTH.map((x) => ({ x, z: -1.2, faceZ: -1.6, kind: 'door' })),
  { x: -2.85, z: 0, faceX: -3.3, kind: 'gate' },
];
const TRY_R = 1.05;

const STRAY_M = 7; // farther than this from the officer and still going: straying
const WARN_S = 0.6; // s of straying before he warns her
const CHASE_S = 2.4; // ...and before he goes after her
const CHASE_M = 11; // this far away he goes after her at once
const BACKUP_S = 9; // s into the chase when the buzzer goes and the backup comes
const CATCH_M = 0.95;

const LINES = {
  warn: 'Hey! Back on the line, ' + MARI_NUMBER + '!',
  chase: ['Stop! Stop right there!', 'Hey! Where do you think you’re going?'],
  door: 'Hey! Get off that door!',
  chase2: 'Don’t make me run, Mari!',
  radio: 'Runner on C-block! I need hands down here!',
  backup: ['Stop right there!', 'Get down! On the ground!'],
  caught: ['Down! Stay down!', 'Don’t move!'],
  mariCaught: 'Okay! Okay! I’m down!',
  pratt: 'Get her up. She’s going to see the counselor anyway.',
  rattle: ['Locked.', 'Come on, come on…', 'Nothing.'],
  gate: 'Gate’s locked. Of course it is.',
  inmate: 'Go, Mari! Run!',
};

// local set-frame position of a world point
const local = (p) => ({ x: p.x - S.x, z: p.z - S.z });

/**
 * The breakout watcher for the follow step. update(dt) every frame (instead of the walker while it is running);
 * B.active: the officer has gone after her; B.done: she was taken down and is ready for the escort cutscene.
 */
export function createBreakout(ctx) {
  const { game } = ctx;
  const P = game.player;
  const B = {
    active: false,
    caught: false,
    done: false,
    warned: false,
    strayT: 0,
    t: 0,
    tries: 0,
    backup: false,
    catcher: null,
  };
  const tag = worldHint();
  const glyph = game.bindings?.codeGlyph?.('KeyE') || 'E';
  let pressedAt = -1e9;
  const onKey = (e) => {
    if (e.code === 'KeyE' && !e.repeat) pressedAt = performance.now();
  };
  addEventListener('keydown', onKey);
  let buzz = null;
  ctx.track(B, () => {
    removeEventListener('keydown', onKey);
    tag.remove();
    buzz?.stop();
  });

  const pressed = () => {
    if (game.input?.pressed?.('KeyE') || performance.now() - pressedAt < 400) {
      pressedAt = -1e9;
      return true;
    }
    return false;
  };

  // ---------------------------------------------------------------- doors and the gate
  let near = null;
  function doorsTick() {
    const m = local(P.position);
    let best = null;
    let bestD = TRY_R;
    for (const d of DOORS) {
      const dd = Math.hypot(m.x - d.x, m.z - d.z);
      if (dd < bestD) {
        bestD = dd;
        best = d;
      }
    }
    if (B.caught) best = null;
    if (best !== near) {
      near = best;
      const label = best?.kind === 'gate' ? 'Try the gate' : 'Try the door';
      tag.set(best ? `<kbd>${glyph}</kbd>${label}` : '');
    }
    if (!near) return;
    const at = {
      x: S.x + (near.faceX ?? near.x),
      y: S.y + 1.25,
      z: S.z + (near.faceZ ?? near.z),
    };
    tag.update(game, at);
    if (pressed()) tryDoor(near, at);
  }

  function tryDoor(d, at) {
    B.tries++;
    // a locked steel door: the leaf knocks in its frame, the bolt rattles
    sfx(game, 'door', at, 0.55);
    setTimeout(() => sfx(game, 'metal', at, 0.9), 140);
    setTimeout(() => sfx(game, 'door', at, 0.35), 330);
    const line =
      d.kind === 'gate'
        ? LINES.gate
        : LINES.rattle[(B.tries - 1) % LINES.rattle.length];
    ctx.say('Mari', line, 1600);
    if (!B.active) setTimeout(() => startChase('door'), 900);
  }

  // ---------------------------------------------------------------- straying
  function strayTick(dt) {
    const g = ctx.h.guard?.root;
    if (!g) return;
    const pp = P.position;
    const d = Math.hypot(pp.x - g.position.x, pp.z - g.position.z);
    if (d > STRAY_M) B.strayT += dt;
    else B.strayT = Math.max(0, B.strayT - dt * 2);
    if (!B.warned && B.strayT > WARN_S) {
      B.warned = true;
      ctx.say(GUARD, LINES.warn, 2400);
    }
    if (B.strayT > CHASE_S || d > CHASE_M) startChase('stray');
  }

  function startChase(why) {
    if (B.active || B.caught) return;
    B.active = true;
    B.t = 0;
    const line =
      why === 'door' ? LINES.door : B.warned ? LINES.chase[0] : LINES.chase[1];
    ctx.say(GUARD, line, 2200);
    ctx.objective?.(null);
    game.emit?.('story:prisonRun', { why });
    // a cellmate cheers her on from the dayroom table
    setTimeout(() => {
      if (B.active && !B.caught) ctx.say('Tina', LINES.inmate, 1600);
    }, 2600);
  }

  // ---------------------------------------------------------------- the chase
  function chaseTick(dt) {
    B.t += dt;
    if (B.t > 4.5 && !B.said2) {
      B.said2 = true;
      ctx.say(GUARD, LINES.chase2, 2000);
    }
    if (B.t > BACKUP_S && !B.backup) callBackup();
    // the longer she runs, the faster they are and the longer their reach (she can't outlast them in a closed block)
    const late = Math.max(0, B.t - 16);
    const reach = CATCH_M + Math.min(1.1, late * 0.08);
    const chasers = [
      { a: ctx.h.guard, speed: 4.7 },
      { a: ctx.h.co1, speed: 5.2 },
      { a: ctx.h.co2, speed: 5.0 },
    ];
    for (const c of chasers) {
      if (!c.a?.root || c.a.removed) continue;
      const speed = c.speed + Math.min(2.2, late * 0.12);
      const d = pursue(c.a, speed, dt);
      if (d < reach) {
        takeDown(c.a);
        return;
      }
    }
  }

  // run an officer at Mari: through her cell's door when she is in the cell, into the dayroom between its columns
  function pursue(a, speed, dt) {
    const r = a.root;
    const m = local(P.position);
    const o = local(r.position);
    let tx = m.x;
    let tz = m.z;
    const inCell = (q) => q.z > 1.7 && q.x > 0 && q.x < 4.6;
    const inDayroom = (q) => q.z < -1.65;
    if (inCell(m) !== inCell(o)) {
      // via the cell door (corridor side), then in
      const door = { x: 2.4, z: inCell(o) ? 2.3 : 1.0 };
      if (Math.hypot(o.x - door.x, o.z - door.z) > 0.35) {
        tx = door.x;
        tz = door.z;
      }
    } else if (inDayroom(m) !== inDayroom(o)) {
      const gx = Math.min(9.0, Math.max(3.8, inDayroom(o) ? o.x : m.x));
      const gz = inDayroom(o) ? -1.9 : -1.2;
      if (Math.hypot(o.x - gx, o.z - gz) > 0.4) {
        tx = gx;
        tz = gz;
      }
    }
    const dx = tx - o.x;
    const dz = tz - o.z;
    const d = Math.hypot(dx, dz);
    const dMari = Math.hypot(m.x - o.x, m.z - o.z);
    const want = dMari < 0.7 ? 0 : speed;
    a.speed += (want - a.speed) * Math.min(1, dt * 5);
    if (d > 1e-3) {
      const step = Math.min(d, a.speed * dt);
      r.position.x += (dx / d) * step;
      r.position.z += (dz / d) * step;
      turnTo(r, Math.atan2(dx, dz), dt * 8);
    }
    a.lookAt = P.position;
    return dMari;
  }

  // the buzzer, a radio call and two officers in from both ends of the block
  function callBackup() {
    B.backup = true;
    ctx.say(GUARD, LINES.radio, 2600);
    buzz = buzzer(game);
    const set = ctx.data.set;
    // one through the office door at the east end, one in from the sally port gate at the west end
    set?.officeDoor?.animate?.(1, 0.6);
    setTimeout(() => {
      if (!B.caught) set?.officeDoor?.animate?.(0, 0.9);
    }, 1800);
    const east = { x: 28.9, z: 0.9, heading: -Math.PI / 2 };
    const west = { x: -2.5, z: 0.4, heading: Math.PI / 2 };
    const a1 = prisonActor(ctx, 'co1', BACKUP[0], east, 'idle');
    const a2 = prisonActor(ctx, 'co2', BACKUP[1], west, 'idle');
    for (const a of [a1, a2]) if (a) a.speed = 0;
    setTimeout(() => {
      if (!B.caught) ctx.say(BACKUP_NAME, LINES.backup[0], 1800);
    }, 1400);
  }

  // ---------------------------------------------------------------- caught
  function takeDown(a) {
    B.caught = true;
    B.active = false;
    B.catcher = a;
    tag.set('');
    for (const k of ['guard', 'co1', 'co2']) {
      const c = ctx.h[k];
      if (c) c.speed = 0;
    }
    const r = a.root;
    const dx = P.position.x - r.position.x;
    const dz = P.position.z - r.position.z;
    const n = Math.hypot(dx, dz) || 1;
    const dir = { x: dx / n, z: dz / n };
    // the police tackle's fall (src/gameplay/grapple/grapple.v2.js tackleFall): hit at the waist, pitched forward
    const pr = game.playerRagdoll;
    let down = false;
    try {
      const Vec = P.position.constructor;
      down = !!pr?.trigger?.('tackled', {
        ragKind: 'melee',
        lethal: false,
        strength: 0.2,
        vel: { x: dir.x * 3.6, y: 0.1, z: dir.z * 3.6 },
        impulse: new Vec(dir.x * 50, -4, dir.z * 50),
        point: P.position.clone().setY(P.position.y + 1.35),
      });
    } catch (e) {
      down = false;
    }
    if (!down) {
      // no ragdoll: she goes down where she stands (the arrest's stunned pose)
      P.script = {
        lock: true,
        fixed() {},
        anim: { speed: 0, grounded: true, dead: true, deadStyle: 'front' },
        breakout: true,
      };
    }
    // he goes down on a knee over her
    r.position.x += dir.x * 0.35;
    r.position.z += dir.z * 0.35;
    r.rotation.y = Math.atan2(dir.x, dir.z);
    a.setPose?.('kneel');
    const at = P.position.clone().setY(P.position.y + 0.9);
    sfx(game, 'punch_hard', at, 0.9);
    sfx(game, 'punch_heavy', at, 0.6);
    const who = a === ctx.h.guard ? GUARD : BACKUP_NAME;
    ctx.say(who, LINES.caught[0], 1700);
    setTimeout(() => ctx.say('Mari', LINES.mariCaught, 1800), 1800);
    setTimeout(() => ctx.say(GUARD, LINES.pratt, 2600), 3700);
    setTimeout(() => buzz?.stop(), 4200);
    // she scrambles up a little sooner than after a real tackle (the escort scene starts once she is up)
    setTimeout(() => {
      try {
        game.playerRagdoll?.hurry?.(1.6);
      } catch (e) {
        /* */
      }
    }, 2600);
    B.caughtT = 0;
  }

  // ready for the escort once the lines are said and she is off the floor (a ragdoll under the cutscene's teleport
  // would pull her back to where she fell); never waits more than 12 s
  function caughtTick(dt) {
    B.caughtT += dt;
    const down = !!P.ragdoll || !!game.playerRagdoll?.active;
    if ((B.caughtT > 6.2 && !down) || B.caughtT > 12) {
      if (P.script?.breakout) P.script = null;
      B.done = true;
    }
  }

  B.update = (dt) => {
    doorsTick();
    if (B.caught) {
      if (!B.done) caughtTick(dt);
      return;
    }
    if (B.active) chaseTick(dt);
    else strayTick(dt);
  };
  return B;
}

function turnTo(obj, heading, k) {
  const a = obj.rotation.y;
  const diff = Math.atan2(Math.sin(heading - a), Math.cos(heading - a));
  obj.rotation.y = a + diff * Math.min(1, k);
}

// The block's alarm: a harsh two-tone buzz every 1.2 s until stop() (synth on the game's audio context; muted runs and
// a suspended context stay silent).
function buzzer(game) {
  const muted =
    (typeof location !== 'undefined' && /[?&]mute\b/.test(location.search)) ||
    !!game.audio?.muted;
  const c = game.audio?.ctx;
  if (muted || !c || c.state !== 'running') return { stop() {} };
  const out = c.createGain();
  out.gain.value = 0.05;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1800;
  lp.connect(out).connect(c.destination);
  let n = 0;
  const pulse = () => {
    const t = c.currentTime + 0.01;
    for (const f of [311, 466]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'square';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.02);
      g.gain.setValueAtTime(0.5, t + 0.55);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.62);
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + 0.65);
    }
    n++;
  };
  pulse();
  const iv = setInterval(() => (n < 14 ? pulse() : clearInterval(iv)), 1200);
  return {
    stop() {
      clearInterval(iv);
      try {
        out.gain.setTargetAtTime(0, c.currentTime, 0.1);
      } catch (e) {
        /* */
      }
    },
  };
}

// ---------------------------------------------------------------- the escort (replaces the plain door scene)
// Two officers walk her up the corridor by the arms to the counselor's door; Pratt opens it.
export function escortCutscene(ctx) {
  const { game } = ctx;
  const P = game.player;
  const door = ctx.data.set?.officeDoor;
  const W = (x, y, z) => [S.x + x, S.y + y, S.z + z];
  const FROM = { x: 21.2, z: 0.0 };
  const TO = { x: 28.3, z: 0.6 };
  const SPEED = 1.35;
  const len = Math.hypot(TO.x - FROM.x, TO.z - FROM.z);
  const ux = (TO.x - FROM.x) / len;
  const uz = (TO.z - FROM.z) / len;
  const heading = Math.atan2(ux, uz);
  // the second officer: the backup who came, or one called now
  const second = () => ctx.h.co1 || ctx.h.co2;
  // the officers' places beside her at distance s along the walk (Pratt on her left, the other on her right)
  const place = (s) => {
    const mx = FROM.x + ux * s;
    const mz = FROM.z + uz * s;
    // left of the walk direction = -z side when walking +x
    const lx = uz;
    const lz = -ux;
    return {
      mari: { x: mx, z: mz },
      left: { x: mx + lx * 0.55 + ux * 0.1, z: mz + lz * 0.55 + uz * 0.1 },
      right: { x: mx - lx * 0.55 + ux * 0.1, z: mz - lz * 0.55 + uz * 0.1 },
    };
  };
  const putActor = (a, p, speed) => {
    if (!a?.root) return;
    a.root.position.set(S.x + p.x, S.y, S.z + p.z);
    a.root.rotation.y = heading;
    a.speed = speed;
    a.lookAt = null;
  };
  const standAt = (s, speed) => {
    const q = place(s);
    putActor(ctx.h.guard, q.left, speed);
    putActor(second(), q.right, speed);
  };
  return {
    id: 'prisonWalk.escort',
    player: { at: prisonSpot({ ...FROM, heading }) },
    shots: [
      {
        // from ahead by the office door, looking back down the corridor as they bring her up
        dur: 4.2,
        mm: 35,
        from: { pos: W(28.95, 1.62, -1.15), look: W(22.5, 1.25, 0.1) },
        to: { pos: W(28.95, 1.58, -1.0), look: W(25.6, 1.2, 0.2) },
        focus: W(25.2, 1.4, 0.2),
        aperture: 1.6,
      },
      {
        // behind them as they reach the door and he opens it
        dur: 5.8,
        mm: 32,
        from: { pos: W(23.6, 1.7, -0.55), look: W(29.4, 1.3, 0.8) },
        to: { pos: W(24.3, 1.66, -0.5) },
        focus: W(28.4, 1.4, 0.6),
        aperture: 1.4,
      },
    ],
    lines: [
      {
        at: 0.5,
        who: GUARD,
        text: 'Counselor’s waiting. Let’s go.',
        ms: 2200,
      },
      {
        at: 5.9,
        who: GUARD,
        text: 'In. Ten minutes, then I walk you back.',
        ms: 2600,
      },
      { at: 8.4, who: 'Mari', text: 'Ten minutes. Sure.', ms: 1400 },
    ],
    events: [
      {
        at: 0,
        always: true,
        run: () => {
          // nobody kneeling, the buzzer off, a second officer for the other arm
          for (const k of ['guard', 'co1', 'co2']) ctx.h[k]?.setPose?.('idle');
          if (!second())
            prisonActor(ctx, 'co1', BACKUP[0], { x: 21, z: 0.6 }, 'idle');
          standAt(0, SPEED);
          const far = ctx.h.co1 && ctx.h.co2 ? ctx.h.co2 : null;
          if (far)
            putActor(far, { x: FROM.x - 1.2, z: FROM.z + 0.3 }, SPEED * 0.9);
          // walk her by the arms (the cutscene's own player lock: moved here, the walk clip from anim.speed)
          // one clock for her and the officers (real time since the scene began, as the shots run)
          const t0 = performance.now();
          const sc = P.script;
          if (!sc) return;
          sc.anim = { speed: SPEED, grounded: true };
          sc.fixed = () => {
            const s = Math.min(len, ((performance.now() - t0) / 1000) * SPEED);
            const q = place(s);
            const y = P.position.y;
            game.movePlayerTo?.(S.x + q.mari.x, y, S.z + q.mari.z);
            P.heading = heading;
            const moving = s < len;
            sc.anim.speed = moving ? SPEED : 0;
            standAt(s, moving ? SPEED : 0);
            if (far) {
              const fx = q.mari.x - ux * 1.2;
              const fz = q.mari.z - uz * 1.2 + 0.3;
              putActor(far, { x: fx, z: fz }, moving ? SPEED : 0);
            }
          };
        },
      },
      { at: 6.1, always: true, run: () => door?.animate(1, 1.4) },
    ],
    end: { player: { at: prisonSpot({ ...TO, heading }) } },
    onEnd() {
      door?.set(1);
      standAt(len, 0);
      if (ctx.h.guard) ctx.h.guard.lookAt = P.position;
    },
  };
}

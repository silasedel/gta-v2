// POLICE track: officers tackle a suspect who runs from them on foot (Nov 21).
//
// Fair and skill-based, GTA style:
//   1. Wind-up (0.5 s): an officer within a few meters of a running suspect commits. He shouts, a red mark comes up
//      over his head, a "Dodge" prompt shows, and he puts on a burst of speed.
//   2. Dive (0.32 s): he launches at where the suspect is going.
//   3. Dodge window: the last 0.3 s of the wind-up and the first 0.15 s of the dive. Space (or Left Alt) in the
//      window sidesteps him; he dives past and lands on his face. Pressing too early burns the dodge for this dive.
//   4. Hit: both go down (game.grapple.npcTackle), then the existing break-free meter on the ground (mash G /
//      Space). Fill it and you kick him off and run; run out of time and he cuffs you (busted).
// Only from one star up, only when both are on foot, one dive at a time, a cooldown per officer.
// Called every frame from arrest.js (tick). Tests: tools/v2/police/tackle.mjs.
import * as THREE from 'three';
import { tryCall, sfx, distXZ, pick } from '../util.js';
import { claimPlayer, releasePlayer, rayStatic } from '../combat/shared.js';

const WINDUP = 0.5; // s from the tell to the dive
const DIVE = 0.32; // s of the dive
const DIVE_SPEED = 8.2; // m/s along the ground during the dive
const WINDUP_BOOST = 2.4; // m/s the officer adds to his run while winding up
const DODGE_OPEN = WINDUP - 0.3; // s into the wind-up when the dodge window opens
const DODGE_CLOSE = WINDUP + 0.15; // ...and when it closes (into the dive)
const DODGE_DIST = 2.3; // m of the sidestep
const DODGE_TIME = 0.28; // s of the sidestep
const TRIGGER_MAX = 5.2; // m: an officer this close to a running suspect may commit
const TRIGGER_MIN = 1.2;
const DIVE_MAX = 4.6; // m: farther than this when the wind-up ends and he does not dive
const HIT_R = 1.05; // m between the two when the dive connects
const RUN_SPEED = 3.0; // m/s: the suspect counts as running from here
const UNIT_CD = 9; // s before the same officer tries again
const GAP = 2.5; // s between any two dives
const ESCAPE_GRACE = 6; // s after breaking free (the get-up takes ~3 of them) when no officer tackles or cuffs him
const BREAK_WINDOW = 3.4; // s on the ground to fill the break-free meter (it counts from 0.3 s)
const DODGE_KEYS = ['Space', 'AltLeft'];

const LINES = {
  windup: ['Get down!', 'Stop right there!', "I've got him!", 'On the ground!'],
  miss: ["He's slippery!", 'Missed him!', 'Get back here!'],
  escape: ["He's loose!", 'Suspect broke free!', 'Grab him!'],
};

export function createTackle(game, G, ctx) {
  const P = game.player;
  const { S, units, comms, A, cuff } = ctx;
  const T = {
    cur: null, // { u, t, phase: 'windup' | 'dive', dir, dodged, burned, hit }
    lastEnd: -99,
    graceUntil: -99,
    dodge: null, // the player's sidestep in progress
    stats: {
      windups: 0,
      dives: 0,
      hits: 0,
      dodges: 0,
      misses: 0,
      escapes: 0,
      pinned: 0,
      calledOff: 0,
    },
    log: [],
  };
  const now = () => game.clock.elapsed;
  const note = (kind, data = {}) => {
    T.log.push({ t: +now().toFixed(2), kind, ...data });
    if (T.log.length > 80) T.log.shift();
    tryCall('tackle.emit', () =>
      game.emit?.('police:tackle', { kind, ...data }),
    );
  };

  // ---------------------------------------------------------------- the tell: a red mark over the officer's head
  // Drawn on the HUD layer at the head's screen position (a world-space sprite did not land where it was placed
  // through the post-processing passes).
  const mark = makeMark();
  const _v = new THREE.Vector3();
  function placeMark(u, k) {
    if (!u || !game.camera) {
      mark.el.style.opacity = '0';
      return;
    }
    // over the head of the figure on screen (u.pos runs a physics step ahead of the dive)
    const head = headOf(u.char);
    if (head) {
      head.getWorldPosition(mark.pos);
      mark.pos.y += 0.45;
    } else if (u.char?.root) {
      mark.pos.copy(u.char.root.position);
      mark.pos.y += 2.2;
    } else mark.pos.set(u.pos.x, u.pos.y + 2.2, u.pos.z);
    const dist = mark.pos.distanceTo(game.camera.position);
    _v.copy(mark.pos).project(game.camera);
    if (_v.z > 1 || Math.abs(_v.x) > 1.2 || Math.abs(_v.y) > 1.2) {
      mark.el.style.opacity = '0';
      return;
    }
    const r = game.renderer?.domElement?.getBoundingClientRect?.() || {
      left: 0,
      top: 0,
      width: innerWidth,
      height: innerHeight,
    };
    const x = r.left + ((_v.x + 1) / 2) * r.width;
    const y = r.top + ((1 - _v.y) / 2) * r.height;
    const pulse = 1 + 0.15 * Math.sin(now() * 26);
    const size = Math.max(26, Math.min(64, 520 / Math.max(1, dist)));
    const sc = (size / 64) * pulse * (0.75 + 0.25 * k);
    mark.el.style.transform =
      `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ` +
      `translate(-50%, -100%) scale(${sc.toFixed(3)})`;
    mark.el.style.opacity = String(0.7 + 0.3 * k);
  }

  // ---------------------------------------------------------------- the dodge prompt
  // world prompt (user, Nov 21): "Space Dodge" beside the player; the white circle flashes red in the dodge window and
  // turns green on a clean dodge. The old center pill is only the fallback when the prompt layer is missing.
  let promptEl = null;
  function prompt(state) {
    if (game.prompts) {
      game.prompts.set(
        'dodge',
        state
          ? {
              at: 'player',
              rows: [
                {
                  key: 'Space',
                  label: 'Dodge',
                  hot: state === 'hot',
                  done: state === 'done',
                },
              ],
              priority: 20,
              offset: [42, -30],
              occlude: false,
            }
          : null,
      );
      return;
    }
    if (!promptEl) {
      promptEl = document.createElement('div');
      promptEl.className = 'pl-dodge';
      promptEl.innerHTML = '<b>SPACE</b><span>DODGE</span><i></i>';
      const st = document.createElement('style');
      st.textContent = PROMPT_CSS;
      document.head.appendChild(st);
      document.body.appendChild(promptEl);
    }
    promptEl.classList.toggle('on', !!state);
    promptEl.classList.toggle('hot', state === 'hot');
    promptEl.classList.toggle('done', state === 'done');
  }

  // ---------------------------------------------------------------- who may dive
  function suspectRunning() {
    return (P.state.speed || 0) > RUN_SPEED;
  }
  function blocked() {
    const grapple = game.grapple;
    return (
      (S.level || 0) < 1 ||
      P.state.inVehicle ||
      P.swimming ||
      P.ragdoll ||
      P.health <= 0 ||
      G.dead ||
      G.busted ||
      A.jail ||
      A.cuff ||
      A.surrendered ||
      A.stunT > 0 ||
      !!grapple?.grabbed ||
      !!grapple?.tackled ||
      (P.script && P.script._owner !== 'tackleDodge')
    );
  }
  function pickOfficer() {
    if (now() - T.lastEnd < GAP || now() < T.graceUntil) return null;
    if (!suspectRunning()) return null;
    // the one-star "Stop right there!" comes first
    if (A.window && !A.window.failed) return null;
    let best = null;
    let bd = TRIGGER_MAX;
    for (const u of units) {
      if (!u.active || u.dead || u.rag || u.cuffing) continue;
      if ((u.staggerT || 0) > 0 || coolingDown(u)) continue;
      if (!u.sees) continue;
      const d = distXZ(u.pos, P.position);
      if (d < TRIGGER_MIN || d > bd) continue;
      if (Math.abs(u.pos.y - P.position.y) > 1.2) continue;
      best = u;
      bd = d;
    }
    return best;
  }

  // the cooldown belongs to one spawn: units are pooled, and a respawned officer starts ready. Same spawn = his
  // life clock (lifeT, reset at spawn) moved on as much as the game clock since the stamp.
  function coolingDown(u) {
    const c = u.tackleCd;
    if (!c || c.until <= now()) return false;
    return Math.abs((u.lifeT || 0) - c.life - (now() - c.at)) < 1;
  }

  // ---------------------------------------------------------------- one dive, start to end
  function begin(u) {
    T.cur = {
      u,
      t: 0,
      phase: 'windup',
      dir: new THREE.Vector3(),
      dodged: false,
      burned: false,
    };
    T.stats.windups++;
    // the cooldown belongs to this spawn: units are pooled, and a fresh officer starts ready (lifeT restarts at 0)
    u.tackleCd = { until: now() + UNIT_CD, at: now(), life: u.lifeT || 0 };
    comms.shout(u, pick(LINES.windup), { priority: 3, gap: 1 });
    sfx(game, 'punch_swing', u.pos, 0.5);
    note('windup', { d: +distXZ(u.pos, P.position).toFixed(2) });
  }
  function end(why) {
    const c = T.cur;
    T.cur = null;
    T.lastEnd = now();
    placeMark(null);
    prompt(why === 'dodged' ? 'done' : null);
    if (why === 'dodged') setTimeout(() => prompt(null), 500);
    if (c?.u && why !== 'hit') c.u.knock = null;
    note('end', { why });
  }

  // where the suspect will be a moment from now (he is running)
  function lead(sec) {
    const sp = P.state.speed || 0;
    return new THREE.Vector3(
      P.position.x + Math.sin(P.heading) * sp * sec,
      0,
      P.position.z + Math.cos(P.heading) * sp * sec,
    );
  }

  function windupTick(c, dt) {
    const u = c.u;
    const aim = lead(0.25);
    c.dir.set(aim.x - u.pos.x, 0, aim.z - u.pos.z);
    const d = c.dir.length();
    if (d > 1e-3) c.dir.divideScalar(d);
    // a burst of speed on top of his own run (police.js moveUnit adds knock * 3 m/s)
    u.knock = c.dir.clone().multiplyScalar(WINDUP_BOOST / 3);
    placeMark(u, Math.min(1, c.t / WINDUP));
    prompt(c.t >= DODGE_OPEN ? 'hot' : 'on');
    if (c.t < WINDUP) return;
    // the suspect got away during the wind-up: he does not throw himself at nothing
    if (distXZ(u.pos, P.position) > DIVE_MAX) {
      T.stats.calledOff++;
      end('calledOff');
      return;
    }
    c.phase = 'dive';
    c.t = 0;
    c.from = u.pos.clone();
    T.stats.dives++;
    u.staggerT = Math.max(u.staggerT || 0, DIVE + 0.2); // police.js: no steering of his own
    u.heading = Math.atan2(c.dir.x, c.dir.z);
    sfx(game, 'swing', u.pos, 0.7);
    note('dive', {
      d: +distXZ(u.pos, P.position).toFixed(2),
      dodged: c.dodged,
    });
  }

  function diveTick(c) {
    const u = c.u;
    u.knock = c.dir.clone().multiplyScalar(DIVE_SPEED / 3);
    u.staggerT = Math.max(u.staggerT || 0, 0.2);
    placeMark(u, 1);
    prompt(c.t + WINDUP <= DODGE_CLOSE ? 'hot' : 'on');
    const d = distXZ(u.pos, P.position);
    if (
      !c.dodged &&
      !T.dodge &&
      d < HIT_R &&
      Math.abs(u.pos.y - P.position.y) < 1
    ) {
      connect(c);
      return;
    }
    if (c.t < DIVE) return;
    // nothing: he hits the ground alone
    T.stats.misses++;
    u.knock = null;
    tryCall('copDive', () => game.grapple?.copDive?.(u, c.dir));
    comms.shout(u, pick(LINES.miss), { priority: 2, gap: 1.5 });
    end(c.dodged ? 'dodged' : 'missed');
  }

  function connect(c) {
    const u = c.u;
    u.knock = null;
    const h = game.grapple?.npcTackle?.(u, {
      window: BREAK_WINDOW,
      strength: 1 + 0.08 * Math.max(0, (S.level || 1) - 1),
      onEscape: (cop) => {
        T.stats.escapes++;
        T.graceUntil = now() + ESCAPE_GRACE;
        A.tackleGraceUntil = T.graceUntil;
        comms.shout(cop, pick(LINES.escape), { priority: 3, gap: 1 });
        note('escape');
      },
      onPinned: (cop) => {
        T.stats.pinned++;
        note('pinned');
        cuff(cop);
      },
    });
    if (!h) {
      end('noGrapple');
      return;
    }
    T.stats.hits++;
    end('hit');
  }

  // ---------------------------------------------------------------- the player's sidestep
  function dodgePressed() {
    const i = game.input;
    return DODGE_KEYS.some((k) => i?.pressed?.(k));
  }
  function tryDodge(c) {
    const at = c.phase === 'windup' ? c.t : WINDUP + c.t;
    if (c.burned || c.dodged) return;
    if (at < DODGE_OPEN) {
      // too early: committed to nothing, and this dive cannot be dodged any more
      c.burned = true;
      note('dodgeEarly');
      return;
    }
    if (at > DODGE_CLOSE) return;
    // sidestep across his line, to the side the suspect is already drifting to
    const u = c.u;
    const to = new THREE.Vector3(
      P.position.x - u.pos.x,
      0,
      P.position.z - u.pos.z,
    ).normalize();
    const side = new THREE.Vector3(-to.z, 0, to.x);
    const mv = new THREE.Vector3(Math.sin(P.heading), 0, Math.cos(P.heading));
    const s = mv.dot(side) >= 0 ? 1 : -1;
    side.multiplyScalar(s);
    // a wall on that side: step the other way
    const o = new THREE.Vector3(P.position.x, P.position.y + 1, P.position.z);
    if (rayStatic(game, o, side, DODGE_DIST + 0.4, false))
      side.multiplyScalar(-1);
    const script = {
      lock: true,
      fixed() {},
      anim: { speed: 5.5, grounded: true, sprint: true },
    };
    if (!claimPlayer(game, 'tackleDodge', script)) return;
    c.dodged = true;
    T.stats.dodges++;
    T.dodge = { t: 0, dir: side.clone(), done: 0 };
    sfx(game, 'punch_swing', P.position, 0.6);
    note('dodge', { at: +at.toFixed(2) });
  }
  function dodgeTick(dt) {
    const D = T.dodge;
    D.t += dt;
    const k = Math.min(1, D.t / DODGE_TIME);
    const want = DODGE_DIST * (1 - (1 - k) * (1 - k)); // fast out, eased stop
    const step = want - D.done;
    D.done = want;
    if (step > 0) {
      const o = new THREE.Vector3(P.position.x, P.position.y + 1, P.position.z);
      const hit = rayStatic(game, o, D.dir, step + 0.35, false);
      const f = hit ? Math.max(0, (hit.t - 0.35) / step) : 1;
      if (f > 0)
        tryCall('dodge.move', () =>
          game.movePlayerTo(
            P.position.x + D.dir.x * step * f,
            P.position.y,
            P.position.z + D.dir.z * step * f,
          ),
        );
    }
    if (k >= 1 || P.ragdoll || P.state.inVehicle) {
      T.dodge = null;
      releasePlayer(game, 'tackleDodge');
    }
  }

  // ---------------------------------------------------------------- per frame (arrest.js)
  function tick(dt) {
    if (T.dodge) dodgeTick(dt);
    const c = T.cur;
    if (c) {
      const u = c.u;
      if (!u.active || u.dead || u.rag || (blocked() && !T.dodge)) {
        end('interrupted');
        return;
      }
      c.t += dt;
      if (dodgePressed()) tryDodge(c);
      if (c.phase === 'windup') windupTick(c, dt);
      else diveTick(c);
      return;
    }
    if (blocked()) return;
    const u = pickOfficer();
    if (u) begin(u);
  }

  // tests: make the nearest officer try at once
  function force(u) {
    if (T.cur || blocked()) return false;
    u = u || units.find((x) => x.active && !x.dead);
    if (!u) return false;
    begin(u);
    return true;
  }

  // getters stay live (Object.assign would copy their value once)
  Object.defineProperties(T, {
    busy: { get: () => !!T.cur },
    phase: { get: () => T.cur?.phase || null },
  });
  // tests and tools: why no officer may dive right now (null = free to)
  T.why = () => {
    const g = game.grapple;
    const checks = [
      ['stars', (S.level || 0) < 1],
      ['vehicle', P.state.inVehicle],
      ['swimming', P.swimming],
      ['down', P.ragdoll],
      ['dead', P.health <= 0 || G.dead],
      ['busted', G.busted],
      ['jail', A.jail],
      ['cuff', A.cuff],
      ['surrendered', A.surrendered],
      ['stunned', A.stunT > 0],
      ['grabbed', !!g?.grabbed || !!g?.tackled],
      ['script', P.script && P.script._owner !== 'tackleDodge'],
    ];
    return checks.find((c) => c[1])?.[0] || null;
  };
  T.mark = mark;
  T.tick = tick;
  T.force = force;
  T.reset = () => {
    if (T.cur) end('reset');
    if (T.dodge) {
      T.dodge = null;
      releasePlayer(game, 'tackleDodge');
    }
  };
  return T;
}

// the head bone of an officer's current figure (cached on the figure: units swap figures)
function headOf(char) {
  if (!char?.root) return null;
  if (char.__tackleHead !== undefined) return char.__tackleHead;
  let head = null;
  char.root.traverse((o) => {
    if (!head && o.isBone && /Head$/i.test(o.name)) head = o;
  });
  char.__tackleHead = head;
  return head;
}

// a red chevron with an exclamation mark, drawn once on a canvas that lives on the HUD layer
function makeMark() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  g.beginPath();
  g.moveTo(0, 54);
  g.lineTo(-40, -30);
  g.quadraticCurveTo(0, -58, 40, -30);
  g.closePath();
  g.fillStyle = '#ff3b3b';
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = 10;
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = 5;
  g.strokeStyle = '#2a0606';
  g.stroke();
  g.fillStyle = '#fff';
  g.fillRect(-6, -34, 12, 40);
  g.beginPath();
  g.arc(0, 20, 7, 0, Math.PI * 2);
  g.fill();
  c.className = 'pl-tackle-mark';
  c.style.cssText =
    'position:fixed;left:0;top:0;width:64px;height:64px;z-index:44;pointer-events:none;' +
    'opacity:0;transform-origin:50% 100%;transition:opacity .08s';
  document.body.appendChild(c);
  return { el: c, pos: new THREE.Vector3() };
}

const PROMPT_CSS = `
.pl-dodge {
  position: fixed; left: 50%; bottom: 30%; transform: translate(-50%, 8px) scale(0.96); z-index: 46;
  pointer-events: none; display: flex; align-items: center; gap: 10px; padding: 8px 16px 8px 10px;
  border-radius: 999px; background: rgba(14, 10, 16, 0.78); border: 1px solid rgba(255, 80, 70, 0.45);
  color: #fff; font: 800 15px/1 Inter, system-ui, sans-serif; letter-spacing: 0.18em;
  opacity: 0; transition: opacity 0.12s ease, transform 0.12s ease, border-color 0.1s, background 0.1s;
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.4);
}
.pl-dodge.on { opacity: 1; transform: translate(-50%, 0) scale(1); }
.pl-dodge b {
  font: 800 12px/1 Inter, system-ui, sans-serif; letter-spacing: 0.08em; padding: 6px 9px; border-radius: 6px;
  background: rgba(255, 255, 255, 0.14); border: 1px solid rgba(255, 255, 255, 0.3);
}
.pl-dodge.hot { background: rgba(200, 30, 30, 0.88); border-color: #ff8a80; transform: translate(-50%, 0) scale(1.08); }
.pl-dodge.hot b { background: #fff; color: #b01010; }
.pl-dodge.done { background: rgba(30, 140, 80, 0.85); border-color: #9be7b8; }
`;

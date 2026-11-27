// AIRBOAT TOUR (activities, Everglades nov20; user: "buy a tour, a guided ride with an NPC captain past the scenic spots
// and the tower, commentary, wildlife, a cinematic camera, skip or leave").
// At Gator Gus Airboat Rides (world/everglades/camps.js finds the place on the map) a tour board stands on the pier
// next to the ticket marker: E buys the Spring Run Tour (TOUR_FEE, paid from the wallet: the HUD money drops).
// The player takes the front bench of a tour airboat, a local captain at the stick drives a loop planned on the
// boats' water router (vehicles/boats.js nav): out past the observation tower (world/everglades/tower.js), two wide
// scenic reaches, back to the pier. Commentary subtitles fire on the way (time, the tower, a gator on the bank,
// egret flocks lifting off: world/everglades/flocks.js flushNear). C = cinematic camera (chase / side / bank / crane
// shots), X = skip to the end, F = leave the boat (into the water, or onto the pier when close).
// API: game.airboatTour { busy, buy(), end(reason), state }.
import * as THREE from 'three';
import { createMarker } from '../../gameplay/markers.js';
import {
  getHub,
  blip,
  help,
  notify,
  canAct,
  say,
  payCash,
  pill,
  clock,
  canvasTex,
  std,
  shadows,
  fmt,
} from '../common.js';
import {
  createPilot,
  seatCaptain,
  removeCaptain,
  addGuestBench,
  AIRBOAT_GUESTS,
} from '../../vehicles/boats/airboatPilot.js';

export const order = 186; // after the Everglades (160) and the activities hub users
export const TOUR_FEE = 45;
const BRAND = 'Gator Gus';
const TOUR = 'Spring Run Tour';
const CAPTAIN = 'Captain Dale';
const SITE_ID = 'gator_gus';

// commentary: a line once per tour, fired by its trigger (see tick)
const LINES = {
  start: [
    'Welcome aboard the Spring Run, folks. Hold on to your hats, this fan pushes a lot of wind.',
    'Sit back, keep your hands in the boat, and holler if you spot something with teeth.',
  ],
  clear:
    "This here's spring water. Comes up out of the limestone at seventy-two degrees all year. That's why you can see the bottom.",
  moss: "That gray beard in the oaks is Spanish moss. Not Spanish, not moss either. It's kin to the pineapple.",
  tower:
    'Up on the bank, the old Cypress Bend lookout. Fire crews built it way back. Best sunrise in the county from up top.',
  gator: [
    "Gator, on the bank there. Ten footer, easy. Don't wave at him, he takes it personal.",
    'Another one sunning himself. They just lie there all day and let the world come to them.',
  ],
  egrets:
    "There go the egrets. Great egrets. They were nearly wiped out a hundred years back, all for ladies' hat feathers.",
  deep: "See the water turn darker green? It drops off here. There's a spring vent down there you could lose a truck in.",
  cypress:
    "Those big ones with the fluted trunks are bald cypress. Lose their needles every winter, that's why they call 'em bald.",
  back: "Alright, swinging her around. Hope y'all enjoyed the Spring Run.",
  end: `Watch your step getting off. And tell your friends about ${BRAND}!`,
};

export async function initV2(game) {
  if (/[?&]airboattour=0\b/.test(globalThis.location?.search || '')) return;
  const hub = getHub(game);
  const P = () => game.player.position;
  const R = {
    phase: 'idle', // idle | planning | ride | ending
    boat: null,
    pilot: null,
    route: null,
    said: new Set(),
    t: 0,
    cine: false,
    shot: 0,
    shotT: 0,
    gatorT: 0,
    gators: 0,
    eventT: 0,
    dock: null,
    planT: 0,
    lastLeg: 0,
  };
  const S = {
    site: null,
    built: false,
    root: null,
    marker: null,
    blip: null,
    ticket: null,
  };

  // ---------------------------------------------------------------- the place (Gator Gus, found by camps.js)
  function gusSite() {
    const sites = game.everglades?.parts?.camps?.sites;
    const s =
      sites && sites.find((q) => q.id === SITE_ID && q.dW !== undefined);
    return s || null;
  }
  const W = (s, lx, lz) => {
    const c = Math.cos(s.heading),
      sn = Math.sin(s.heading);
    return { x: s.x + lx * c + lz * sn, z: s.z - lx * sn + lz * c };
  };
  const SEA = () => game.city?.seaLevel ?? -0.12;
  const region = () => game.everglades?.region;

  // the tour board: a painted sign on two posts at the pier head, facing the yard
  function tourBoard() {
    const tex = canvasTex(512, 320, (g, w, h) => {
      g.fillStyle = '#20402c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#e9dfc2';
      g.fillRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#20402c';
      g.textAlign = 'center';
      g.font = '900 64px Georgia, serif';
      g.fillText('GATOR GUS', w / 2, 82);
      g.font = '800 40px Georgia, serif';
      g.fillText('SPRING RUN', w / 2, 140);
      g.fillText('AIRBOAT TOURS', w / 2, 186);
      g.fillStyle = '#9b2f1f';
      g.font = '800 34px Inter, Arial, sans-serif';
      g.fillText(`GUIDED  ·  ${fmt(TOUR_FEE)}`, w / 2, 240);
      g.fillStyle = '#3a3a2c';
      g.font = '600 24px Inter, Arial, sans-serif';
      g.fillText('Gators · Egrets · The Old Lookout', w / 2, 284);
      // a little gator silhouette
      g.fillStyle = '#20402c';
      g.beginPath();
      g.ellipse(70, 250, 34, 8, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(100, 248);
      g.lineTo(128, 252);
      g.lineTo(100, 255);
      g.fill();
    });
    const grp = new THREE.Group();
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.19),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }),
    );
    face.position.y = 1.75;
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 1.28, 0.06),
      std(0x4a3a2a),
    );
    back.position.set(0, 1.75, -0.04);
    grp.add(face, back);
    for (const sx of [-0.85, 0.85]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 2.4, 0.1),
        std(0x5a4632),
      );
      post.position.set(sx, 1.2, -0.08);
      grp.add(post);
    }
    return shadows(grp);
  }
  function build(s) {
    if (S.built) return;
    S.site = s;
    const y = SEA() + 0.55;
    // ticket spot on the pier by the guide, the board right behind it
    const tk = W(s, 4.2, s.dW + 5.2);
    S.ticket = new THREE.Vector3(tk.x, y, tk.z);
    S.root = tourBoard();
    const bp = W(s, 5.3, s.dW + 6.6);
    S.root.position.set(bp.x, y, bp.z);
    S.root.rotation.y = s.heading + Math.PI * 0.75;
    game.scene.add(S.root);
    S.marker = createMarker(THREE, { color: 0x7ee08a, radius: 0.9 });
    S.marker.position.set(tk.x, y + 0.02, tk.z);
    game.scene.add(S.marker);
    S.blip = blip(game, {
      x: tk.x,
      z: tk.z,
      color: '#7ee08a',
      label: `${BRAND} ${TOUR}`,
    });
    S.built = true;
  }
  function drop() {
    if (!S.built) return;
    if (S.root) game.scene.remove(S.root);
    if (S.marker) game.scene.remove(S.marker);
    if (S.blip) hub.unblip(game, S.blip);
    S.root = S.marker = S.blip = null;
    S.built = false;
    help(game, 'airboatTour', null);
  }
  hub.site({
    id: 'airboatTour',
    on: 260,
    off: 340,
    anchor: () => {
      const s = gusSite();
      return s ? { x: s.x, z: s.z } : null;
    },
    build() {
      const s = gusSite();
      if (s) build(s);
    },
    drop() {
      if (R.phase === 'idle') drop();
    },
    tick(dt) {
      if (!S.built) {
        const s = gusSite();
        if (s) build(s);
        return;
      }
      tickSite(dt);
    },
  });

  function onFoot() {
    const st = game.player.state;
    return !st?.inVehicle && !game.player.script && game.player.health > 0;
  }
  function tickSite() {
    if (R.phase !== 'idle') return;
    if (S.marker) S.marker.visible = true;
    if (!onFoot() || !S.ticket) {
      help(game, 'airboatTour', null);
      return;
    }
    const d = Math.hypot(P().x - S.ticket.x, P().z - S.ticket.z);
    if (d < 2.2 && Math.abs(P().y - S.ticket.y) < 2.2) {
      help(
        game,
        'airboatTour',
        `Press <b>E</b> to buy the ${TOUR} (${fmt(TOUR_FEE)})`,
        { x: S.ticket.x, y: S.ticket.y + 1.2, z: S.ticket.z }, // on the ticket window
      );
      if (canAct(game) && game.input.pressed('KeyE')) buy();
    } else help(game, 'airboatTour', null);
  }

  // ---------------------------------------------------------------- buying, boarding
  function buy() {
    if (R.phase !== 'idle' || !S.site) return false;
    if (
      !payCash(game, TOUR_FEE, {
        to: BRAND,
        place: `${BRAND} Airboat Rides`,
        memo: TOUR,
      })
    ) {
      notify(
        game,
        `The ${TOUR} is ${fmt(TOUR_FEE)}. You don't have enough cash.`,
        2800,
      );
      return false;
    }
    help(game, 'airboatTour', null);
    notify(game, `${TOUR} · ${fmt(TOUR_FEE)}`, 2200);
    const s = S.site;
    const B = game.boatSystem;
    const at = W(s, 1.4, s.dW + 7.5);
    let b = null;
    try {
      b = B.spawn('airboat', { x: at.x, z: at.z }, s.heading, {
        name: `${BRAND} Tour Boat`,
      });
    } catch (e) {
      b = null;
    }
    if (!b) {
      notify(game, 'The tour boat is not ready. Try again in a moment.', 2400);
      return false;
    }
    b.tourBoat = true;
    addGuestBench(b);
    R.boat = b;
    R.dock = { x: at.x, z: at.z, h: s.heading };
    R.phase = 'planning';
    R.planT = 0;
    R.t = 0;
    R.said.clear();
    R.gators = 0;
    R.lastLeg = 0;
    try {
      B.nav?.ensure?.({ x: at.x, z: at.z }, true);
    } catch (e) {
      /* */
    }
    seatPlayer();
    if (S.marker) S.marker.visible = false;
    say(game, CAPTAIN, LINES.start[0], 3800, '#7ee08a', true);
    return true;
  }
  // the player on the front bench: input locked, his body follows the boat (the capsule kept well above it, so it never
  // pushes the hull), the character shown seated at the bench
  const _seat = new THREE.Vector3(),
    _q = new THREE.Quaternion();
  function seatWorld(out) {
    const b = R.boat,
      tr = b.body.translation(),
      r = b.body.rotation(),
      g = AIRBOAT_GUESTS[0];
    _q.set(r.x, r.y, r.z, r.w);
    out.set(g.x, g.y, g.z).applyQuaternion(_q);
    out.x += tr.x;
    out.y += tr.y;
    out.z += tr.z;
    return out;
  }
  function seatPlayer() {
    const Pl = game.player;
    Pl.script = {
      lock: true,
      airboatTour: true,
      anim: { driving: true, speed: 0, grounded: true },
      fixed() {
        if (!R.boat || R.boat.disposed) return;
        seatWorld(_seat);
        game.movePlayerTo(_seat.x, _seat.y + 40, _seat.z);
        Pl.position.set(_seat.x, _seat.y, _seat.z);
      },
      pose(dt, ch) {
        if (!R.boat || R.boat.disposed) return;
        seatWorld(_seat);
        ch.root.position.set(_seat.x, _seat.y - 0.42, _seat.z);
        ch.root.quaternion.copy(R.boat.mesh.quaternion);
      },
    };
  }
  function unseatPlayer(spot) {
    const Pl = game.player;
    if (Pl.script?.airboatTour) Pl.script = null;
    if (spot) game.teleport(spot.x, spot.y, spot.z, spot.h);
  }

  // ---------------------------------------------------------------- route planning (boats' water router)
  function scenicPoints(dock) {
    const G = region();
    const out = [];
    const tw = game.everglades?.parts?.tower?.spot;
    if (tw?.found) {
      // the tower's view water: in front of it, far enough out to pass under its gaze
      for (const d of [26, 34, 44]) {
        const x = tw.x + Math.sin(tw.heading) * d,
          z = tw.z + Math.cos(tw.heading) * d;
        if (G.isWater(x, z) && G.waterRing(x, z, 8, 8) >= 7) {
          out.push({ x, z, kind: 'tower', slow: 5, pause: 5 });
          break;
        }
      }
    }
    const cand = [];
    for (let r = 260; r <= 520; r += 40)
      for (let a = 0; a < 32; a++) {
        const an = (a / 32) * Math.PI * 2,
          x = dock.x + Math.sin(an) * r,
          z = dock.z + Math.cos(an) * r;
        if (!G.isWater(x, z) || !G.inGlades(x, z)) continue;
        const wide =
          G.waterRing(x, z, 18, 12) + G.waterRing(x, z, 36, 12) * 0.5;
        if (wide < 12) continue;
        cand.push({ x, z, an, s: wide + Math.random() * 3 });
      }
    cand.sort((p, q) => q.s - p.s);
    const angOf = (p) => Math.atan2(p.x - dock.x, p.z - dock.z);
    for (const c of cand) {
      if (out.length >= 3) break;
      const far = out.every((o) => {
        const da = Math.abs(
          Math.atan2(Math.sin(angOf(o) - c.an), Math.cos(angOf(o) - c.an)),
        );
        return da > 0.9 || Math.hypot(o.x - c.x, o.z - c.z) > 260;
      });
      if (far) out.push({ x: c.x, z: c.z, kind: 'reach' });
    }
    // a loop: visit in order of bearing from the dock
    out.sort((p, q) => angOf(p) - angOf(q));
    return out;
  }
  function plan() {
    const B = game.boatSystem,
      G = region();
    if (!B?.nav?.path || !G) return null;
    const dock = R.dock;
    const out0 = {
      x: dock.x + Math.sin(dock.h) * 22,
      z: dock.z + Math.cos(dock.h) * 22,
      r: 7,
      slow: 6,
    };
    const stops = scenicPoints(dock);
    const route = [out0];
    let from = out0;
    for (const st of [...stops, { x: out0.x, z: out0.z, kind: 'home' }]) {
      const leg = B.nav.path(from.x, from.z, st.x, st.z);
      if (leg && leg.length) {
        for (const p of leg) route.push({ x: p.x, z: p.z, r: 10 });
        Object.assign(route[route.length - 1], st, {
          r: st.kind === 'tower' ? 12 : 14,
        });
      } else route.push({ ...st, r: 14 });
      from = st;
    }
    // back alongside the pier, slow
    route.push({
      x: dock.x + Math.sin(dock.h) * 6,
      z: dock.z + Math.cos(dock.h) * 6,
      r: 4,
      slow: 3,
    });
    route.push({ x: dock.x, z: dock.z, r: 3, slow: 2 });
    R.homeLeg = route.findIndex((w) => w.kind === 'home');
    return route;
  }

  // ---------------------------------------------------------------- the ride
  function line(key, i = 0) {
    if (R.said.has(key)) return false;
    R.said.add(key);
    const L = LINES[key];
    say(game, CAPTAIN, Array.isArray(L) ? L[i % L.length] : L, 5200, '#7ee08a');
    return true;
  }
  function startRide() {
    const b = R.boat;
    seatCaptain(game, b);
    R.pilot = createPilot(b, {
      route: R.route,
      cruise: 10,
      isWater: region()?.isWater,
      onWaypoint(i, w) {
        if (w.kind === 'home') line('back');
      },
      onDone() {
        finish('done');
      },
    });
    R.phase = 'ride';
    R.t = 0;
    notify(
      game,
      'C: cinematic camera · X: skip the tour · F: leave the boat',
      4200,
    );
  }
  function nearestGator(x, z, r) {
    const cells = game.everglades?.parts?.wildlife?.cells;
    if (!cells) return null;
    for (const c of cells.values())
      for (const g of c.gators || [])
        if (!g.gone && (g.x - x) ** 2 + (g.z - z) ** 2 < r * r) return g;
    return null;
  }
  function events(dt) {
    const b = R.boat,
      tr = b.body.translation();
    R.t += dt;
    if (R.t > 9) line('start', 1);
    if (R.t > 22) line('clear');
    if (R.t > 48) line('moss');
    if (R.t > 75) line('cypress');
    const tw = game.everglades?.parts?.tower?.spot;
    if (tw?.found && Math.hypot(tw.x - tr.x, tw.z - tr.z) < 90) line('tower');
    if ((R.eventT -= dt) > 0) return;
    R.eventT = 1;
    const G = region();
    // a gator on the bank near the boat
    if ((R.gatorT -= 1) <= 0 && nearestGator(tr.x, tr.z, 50)) {
      R.gatorT = 40;
      R.said.delete('gator');
      line('gator', R.gators++);
    }
    // egrets: lift a flock off the water ahead now and then
    if (R.t > 30 && !R.said.has('egrets') && G?.isWater(tr.x, tr.z)) {
      const fl = game.everglades?.parts?.flocks;
      const f = b.mesh.getWorldDirection(_seat);
      if (fl?.flushNear?.(tr.x + f.x * 50, tr.z + f.z * 50)) line('egrets');
    }
    // deep water: wide open reach
    if (R.t > 60 && G && G.waterRing(tr.x, tr.z, 30, 12) === 12) line('deep');
  }
  function tickRide(dt) {
    const b = R.boat;
    if (!b || b.disposed) {
      finish('lost');
      return;
    }
    R.pilot.update(dt);
    events(dt);
    const left = R.route ? R.route.length - R.pilot.i : 0;
    pill(
      'airboatTour',
      `${TOUR} · ${clock(R.t)} · ${left > 0 ? 'C camera · X skip · F leave' : 'docking'}`,
    );
    if (!canAct(game)) return;
    const inp = game.input;
    if (inp.pressed('KeyC')) setCine(!R.cine);
    if (inp.pressed('KeyX')) skip();
    if (inp.pressed('KeyF')) leave();
  }
  function tick(dt) {
    if (R.phase === 'planning') {
      R.planT += dt;
      const B = game.boatSystem;
      if (R.planT > 0.6 && (!B?.nav?.building || R.planT > 8)) {
        R.route = plan();
        if (!R.route || R.route.length < 3) {
          // no router: a short out-and-back along the water in front of the dock
          const d = R.dock;
          R.route = [100, 200, 300, 200, 60, 0].map((k) => ({
            x: d.x + Math.sin(d.h) * k,
            z: d.z + Math.cos(d.h) * k,
            r: 10,
          }));
        }
        startRide();
      }
      return;
    }
    if (R.phase === 'ride') tickRide(dt);
  }
  game.updaters.push((dt) => {
    if (!(dt > 0) || R.phase === 'idle') return;
    try {
      tick(dt);
    } catch (e) {
      console.error('[airboatTour]', e);
      finish('error');
    }
  });

  // ---------------------------------------------------------------- endings
  function dockSpot() {
    const s = S.site;
    if (!s) return null;
    const p = W(s, 4.1, s.dW + 3.5);
    return { x: p.x, y: SEA() + 0.6, z: p.z, h: s.heading + Math.PI };
  }
  async function fade(on) {
    let el = document.getElementById('abtFade');
    if (!el) {
      el = document.createElement('div');
      el.id = 'abtFade';
      el.style.cssText =
        'position:fixed;inset:0;background:#000;opacity:0;transition:opacity .45s;pointer-events:none;z-index:60';
      document.body.appendChild(el);
    }
    el.style.opacity = on ? '1' : '0';
    await new Promise((r) => setTimeout(r, 480));
  }
  async function skip() {
    if (R.phase !== 'ride' || R.busy) return;
    R.busy = true;
    await fade(true);
    finish('skip');
    await fade(false);
    R.busy = false;
  }
  function leave() {
    if (R.phase !== 'ride') return;
    const b = R.boat,
      tr = b.body.translation(),
      d = dockSpot();
    const nearDock = d && Math.hypot(d.x - tr.x, d.z - tr.z) < 45;
    if (nearDock) finish('left', d);
    else {
      // over the side: into the water next to the boat
      const r = b.body.rotation();
      _q.set(r.x, r.y, r.z, r.w);
      _seat.set(-2.2, 0, 0.4).applyQuaternion(_q);
      finish('left', {
        x: tr.x + _seat.x,
        y: SEA() - 0.4,
        z: tr.z + _seat.z,
        h: b.heading,
      });
    }
  }
  function finish(reason, spot = null) {
    if (R.phase === 'idle') return;
    const ok = reason === 'done' || reason === 'skip';
    if (ok) say(game, CAPTAIN, LINES.end, 4200, '#7ee08a');
    else if (reason === 'left')
      say(
        game,
        CAPTAIN,
        'Suit yourself, partner! No refunds.',
        3200,
        '#7ee08a',
      );
    setCine(false);
    pill('airboatTour', null);
    unseatPlayer(spot || dockSpot());
    const b = R.boat;
    R.boat = null;
    R.pilot = null;
    R.route = null;
    R.phase = 'idle';
    if (b && !b.disposed) {
      // the captain takes the boat back out of sight: here it simply goes away once the player is off it
      setTimeout(
        () => {
          removeCaptain(b);
          try {
            game.boatSystem?.remove?.(b);
          } catch (e) {
            /* */
          }
        },
        ok ? 400 : 6000,
      );
    }
  }

  // ---------------------------------------------------------------- cinematic camera
  const cam = {
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    fixed: new THREE.Vector3(),
    init: false,
  };
  const _f = new THREE.Vector3(),
    _r = new THREE.Vector3(),
    _bp = new THREE.Vector3(),
    _want = new THREE.Vector3(),
    _wl = new THREE.Vector3();
  const SHOTS = ['chase', 'side', 'bank', 'crane', 'chase'];
  function setCine(on) {
    if (on === R.cine) return;
    R.cine = on;
    if (on) {
      R.shot = 0;
      R.shotT = 0;
      cam.init = false;
      game.cameraOverride = cineCamera;
    } else if (game.cameraOverride === cineCamera) game.cameraOverride = null;
  }
  function cineCamera(dt, c) {
    const b = R.boat;
    if (!b || b.disposed) return false;
    const tr = b.body.translation(),
      sea = SEA();
    _bp.set(tr.x, tr.y, tr.z);
    b.mesh.getWorldDirection(_f);
    _f.y = 0;
    _f.normalize();
    _r.set(_f.z, 0, -_f.x);
    R.shotT -= dt;
    let cut = false;
    if (R.shotT <= 0) {
      R.shot = (R.shot + 1) % SHOTS.length;
      R.shotT = 6.5;
      cut = true;
      if (SHOTS[R.shot] === 'bank') {
        // a fixed camera just above the water ahead and to the side; the boat runs past it
        cam.fixed
          .copy(_bp)
          .addScaledVector(_f, 45)
          .addScaledVector(_r, Math.random() < 0.5 ? 16 : -16);
        cam.fixed.y = sea + 1.1;
      }
    }
    const shot = SHOTS[R.shot];
    if (shot === 'chase') {
      // the target framing: low behind the fan cage, the river opening ahead
      _want.copy(_bp).addScaledVector(_f, -8.5);
      _want.y = tr.y + 3.0;
      _wl.copy(_bp).addScaledVector(_f, 30);
      _wl.y = sea + 1.2;
    } else if (shot === 'side') {
      _want.copy(_bp).addScaledVector(_r, 12).addScaledVector(_f, 4);
      _want.y = sea + 1.8;
      _wl.copy(_bp);
      _wl.y += 1;
    } else if (shot === 'bank') {
      _want.copy(cam.fixed);
      _wl.copy(_bp);
      _wl.y += 1;
    } else {
      _want.copy(_bp).addScaledVector(_f, -18);
      _want.y = tr.y + 13;
      _wl.copy(_bp).addScaledVector(_f, 14);
    }
    if (!cam.init || cut) {
      cam.pos.copy(_want);
      cam.look.copy(_wl);
      cam.init = true;
    } else {
      const k = 1 - Math.exp(-dt * (shot === 'bank' ? 30 : 5));
      cam.pos.lerp(_want, k);
      cam.look.lerp(_wl, 1 - Math.exp(-dt * 8));
    }
    c.position.copy(cam.pos);
    c.lookAt(cam.look);
    const fov = shot === 'bank' ? 42 : 58;
    if (c.fov !== fov) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
    return true;
  }

  const api = {
    get busy() {
      return R.phase !== 'idle';
    },
    get state() {
      return {
        phase: R.phase,
        t: +R.t.toFixed(1),
        wp: R.pilot ? R.pilot.i : 0,
        route: R.route ? R.route.length : 0,
        cine: R.cine,
        site: S.site
          ? { x: Math.round(S.site.x), z: Math.round(S.site.z) }
          : null,
        ticket: S.ticket ? S.ticket.toArray().map((v) => +v.toFixed(1)) : null,
      };
    },
    buy,
    end: (reason = 'left') => finish(reason),
    setCine,
    skip,
    leave,
    get boat() {
      return R.boat;
    },
    get route() {
      return R.route;
    },
  };
  hub.api('airboatTour', api);
  game.airboatTour = api;
}

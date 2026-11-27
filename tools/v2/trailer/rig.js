// Trailer camera rig and staging helpers (page side; capture.mjs imports it with `await import('/tools/v2/trailer/rig.js')`).
// It only reads the game and drives the camera through the existing hooks (game.cameraOverride, the cinema rig's depth of
// field / lens flare pass, game.timeOfDay, game.weather): no game file is changed.
//
// Camera path spec (a shot's `cam`):
//   {
//     frame: { x, z, y?, heading },          optional: [right, up, forward] keys are local to it (cutscene convention)
//     follow: 'name',                        optional: keys are local to a tracked object (R.track) instead
//     keys: [{ t: 0..1, pos: [..], look: [..] | 'track:name', fov: 40 }, ...],
//     ease: 'slider' | 'inOut' | 'linear' | 'out' | 'in',
//     handheld: 0..1, aperture: 1.2, focus: 'look' | metres,
//   }
// Positions are interpolated with a Catmull-Rom spline through the keys (smooth, passes every key), the field of view
// linearly, both on the eased shot time.
import * as THREE from 'three';
import { getCinema, EASE } from '/src/ui/menu/cinema.js';

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

// local [right, up, forward] in a frame { x, y, z, heading } -> world (same math as src/story/cutscene.js toWorld)
function toWorld(frame, v, out) {
  if (!frame) return out.set(v[0], v[1], v[2]);
  const fx = Math.sin(frame.heading);
  const fz = Math.cos(frame.heading);
  return out.set(
    frame.x - v[0] * fz + v[2] * fx,
    frame.y + v[1],
    frame.z + v[0] * fx + v[2] * fz,
  );
}

function catmull(p0, p1, p2, p3, t, out) {
  const t2 = t * t;
  const t3 = t2 * t;
  for (const k of ['x', 'y', 'z']) {
    out[k] =
      0.5 *
      (2 * p1[k] +
        (-p0[k] + p2[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
  }
  return out;
}

// sample a list of world points at key times `ts` (0..1) for parameter u
function spline(points, ts, u, out) {
  const n = points.length;
  if (n === 1) return out.copy(points[0]);
  let i = 0;
  while (i < n - 2 && u > ts[i + 1]) i++;
  const span = Math.max(1e-6, ts[i + 1] - ts[i]);
  const t = Math.min(1, Math.max(0, (u - ts[i]) / span));
  const p0 = points[Math.max(0, i - 1)];
  const p3 = points[Math.min(n - 1, i + 2)];
  return catmull(p0, points[i], points[i + 1], p3, t, out);
}

export function install(game) {
  if (window.__trailer) return window.__trailer;
  const cin = getCinema(game);
  const tracked = new Map(); // name -> () => { x, y, z, heading }
  const smooth = new Map(); // name -> smoothed heading
  let cur = null; // { spec, dur, t, world }
  let css = null;

  // a tracked object's pose, with the heading smoothed (physics noise must never shake a follow camera)
  function pose(name, dt) {
    const f = tracked.get(name);
    if (!f) return null;
    const p = f();
    if (!p) return null;
    let h = smooth.get(name);
    if (h == null || !Number.isFinite(h)) h = p.heading;
    let d = p.heading - h;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    h += d * Math.min(1, dt / 0.35);
    smooth.set(name, h);
    return { x: p.x, y: p.y, z: p.z, heading: h };
  }

  function resolveFrame(spec, dt) {
    if (spec.follow) return pose(spec.follow, dt);
    const f = spec.frame;
    if (!f) return null;
    const y = f.y ?? game.city?.groundHeightAt?.(f.x, f.z) ?? 0;
    return { x: f.x, y, z: f.z, heading: f.heading || 0 };
  }

  function lookPoint(key, frame, dt, out) {
    const L = key.look;
    if (typeof L === 'string' && L.startsWith('track:')) {
      const p = pose(L.slice(6), 0);
      if (p) return out.set(p.x, p.y + (key.lookUp ?? 1.2), p.z);
    }
    return toWorld(frame, L, out);
  }

  // camera position / look / fov at eased time u
  function sample(spec, u, dt) {
    const frame = resolveFrame(spec, dt);
    const keys = spec.keys;
    const ts = keys.map((k, i) => k.t ?? i / Math.max(1, keys.length - 1));
    const P = keys.map((k) => toWorld(frame, k.pos, new THREE.Vector3()));
    const Lk = keys.map((k) => lookPoint(k, frame, dt, new THREE.Vector3()));
    const pos = spline(P, ts, u, new THREE.Vector3());
    const look = spline(Lk, ts, u, new THREE.Vector3());
    let i = 0;
    while (i < keys.length - 2 && u > ts[i + 1]) i++;
    const j = Math.min(keys.length - 1, i + 1);
    const k = Math.min(1, Math.max(0, (u - ts[i]) / Math.max(1e-6, ts[j] - ts[i])));
    const f0 = keys[i].fov ?? spec.fov ?? 40;
    const f1 = keys[j].fov ?? f0;
    const r0 = keys[i].roll ?? 0;
    const r1 = keys[j].roll ?? r0;
    return { pos, look, fov: f0 + (f1 - f0) * k, roll: r0 + (r1 - r0) * k };
  }

  let shakeT = 0;
  function override(dt, cam) {
    if (!cur) return false;
    cur.t = Math.min(cur.dur, cur.t + dt);
    const ease = EASE[cur.spec.ease || 'slider'] || EASE.slider;
    const u = ease(cur.dur > 0 ? cur.t / cur.dur : 1);
    const s = sample(cur.spec, u, dt);
    if (cur.spec.clampGround !== false) {
      const g = game.city?.groundHeightAt?.(s.pos.x, s.pos.z, s.pos.y);
      if (Number.isFinite(g) && s.pos.y < g + 0.4) s.pos.y = g + 0.4;
      if (s.pos.y < 0.5 && game.city?.isWater?.(s.pos.x, s.pos.z)) s.pos.y = 0.5;
    }
    cam.position.copy(s.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(s.look);
    // a slow operator drift (rotation only), scaled by the lens like cinema.js
    shakeT += dt;
    const amp = cur.spec.handheld ?? 0.35;
    if (amp > 0) {
      const lens = Math.min(1.4, Math.max(0.45, s.fov / 40)) * amp;
      const t = shakeT;
      cam.rotateY((Math.sin(t * 0.61) * 0.6 + Math.sin(t * 1.43 + 1.1) * 0.28) * 0.0042 * lens);
      cam.rotateX((Math.sin(t * 0.47 + 2.0) * 0.6 + Math.sin(t * 1.21 + 0.6) * 0.3) * 0.0032 * lens);
    }
    if (s.roll) cam.rotateZ(s.roll);
    if (Math.abs(cam.fov - s.fov) > 1e-3) {
      cam.fov = s.fov;
      cam.updateProjectionMatrix();
    }
    const st = cin.state;
    st.focus =
      typeof cur.spec.focus === 'number' ? cur.spec.focus : Math.max(0.5, s.pos.distanceTo(s.look));
    st.aperture = cur.spec.aperture ?? 0.9;
    st.maxCoc = cur.spec.maxCoc ?? 9;
    const wantNear = Math.min(1.5, Math.max(0.2, st.focus * 0.02));
    if (Math.abs(cam.near - wantNear) > 0.02) {
      cam.near = wantNear;
      cam.updateProjectionMatrix();
    }
    return true;
  }

  const R = {
    game,
    cin,
    tracked,
    /** Hide (false) or restore (true) every DOM overlay: HUD, prompts, subtitles, letterbox bars, toasts. */
    hud(on) {
      if (!on && !css) {
        // only the renderer's own canvas stays: overlay canvases (world prompts, the minimap) go with the HUD
        game.renderer.domElement.setAttribute('data-trailer-main', '1');
        css = document.createElement('style');
        css.textContent =
          'body *:not([data-trailer-main]) { visibility: hidden !important; }' +
          ' #title, #ps-hud, #ps-hud * { display: none !important; }' +
          ' canvas[data-trailer-main] { visibility: visible !important; }';
        document.head.appendChild(css);
      } else if (on && css) {
        css.remove();
        css = null;
      }
    },
    /** Register an object a follow camera or a 'track:name' look can use. getter() -> { x, y, z, heading }. */
    track(name, getter) {
      tracked.set(name, getter);
      smooth.delete(name);
    },
    trackObject(name, obj, headingOffset = 0) {
      R.track(name, () => {
        if (!obj) return null;
        obj.updateWorldMatrix?.(true, false);
        const p = obj.getWorldPosition(tmpA);
        const d = tmpB.set(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()));
        return { x: p.x, y: p.y, z: p.z, heading: Math.atan2(d.x, d.z) + headingOffset };
      });
    },
    /** Start a camera path of `dur` seconds (the cinema look: depth of field and lens flare on). */
    play(spec, dur, look = {}) {
      cin.begin({
        letterbox: false,
        dof: look.dof ?? true,
        flare: look.flare ?? true,
        grain: look.grain ?? 0.5,
        vignette: look.vignette ?? 0.1,
        exposure: look.exposure ?? 1,
        bloom: look.bloom ?? 0.85,
        owner: 'trailer',
      });
      cur = { spec, dur, t: 0 };
      shakeT = 0;
      for (const k of smooth.keys()) smooth.delete(k);
      game.cameraOverride = override;
    },
    stop() {
      cur = null;
      if (game.cameraOverride === override) game.cameraOverride = null;
      try {
        cin.end();
      } catch (e) {
        /* */
      }
    },
    /** World points along a path (u = 0..1), for pre-streaming the route before recording. */
    samples(spec, n = 6) {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const s = sample(spec, i / n, 0);
        out.push({ x: s.pos.x, y: s.pos.y, z: s.pos.z, lx: s.look.x, lz: s.look.z });
      }
      return out;
    },
    /** Put the camera at a path point without starting it (pre-streaming). */
    holdAt(spec, u) {
      const s = sample(spec, u, 0);
      game.cameraOverride = (dt, cam) => {
        cam.position.copy(s.pos);
        cam.lookAt(s.look);
        cam.fov = s.fov;
        cam.updateProjectionMatrix();
        return true;
      };
      return { x: s.pos.x, z: s.pos.z };
    },
    streamPending() {
      const st = game.city?.streamer;
      return st?.pending?.() ?? 0;
    },
    readyAround(x, z, r = 220) {
      const st = game.city?.streamer;
      if (!st?.readyAround) return true;
      try {
        return !!st.readyAround(x, z, r);
      } catch (e) {
        return true;
      }
    },
    /** Hour of the day, held (no clock drift) unless rate (game minutes per real second) is given. */
    setTime(hour, rate = 0) {
      game.timeOfDay = hour;
      const T = game.time;
      if (T) {
        T.paused = !rate;
        // rate = game minutes per real second: T.rate multiplies the clock's own scale
        T.rate = rate ? rate / Math.max(1e-6, T.scale) : 1;
      }
    },
    setWeather(kind) {
      try {
        game.weather?.set?.(kind, { instant: true });
        game.weather?.hold?.(true);
      } catch (e) {
        console.warn('[trailer] weather', e);
      }
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    async waitFor(fn, ms = 20000, every = 200) {
      const t0 = performance.now();
      for (;;) {
        let v = null;
        try {
          v = await fn();
        } catch (e) {
          v = null;
        }
        if (v) return v;
        if (performance.now() - t0 > ms) return null;
        await new Promise((r) => setTimeout(r, every));
      }
    },
    /** Teleport and wait until the player is released onto ground (or water). */
    async teleport(x, z, heading = 0, y = null) {
      game.teleport(x, y, z, heading);
      await R.waitFor(() => !game.teleportHolding, 30000);
      await R.sleep(300);
    },
    /** Nearest lane point { x, z, heading } to (x, z). */
    roadPoint(x, z, r = 60) {
      const G = game.gameplay?.G?.city;
      const q = G?.roadPoint?.({ x, y: 0, z }, 0, r);
      if (!q) return null;
      return { x: q.position.x, z: q.position.z, heading: q.heading };
    },
    /**
     * A straight road as a frame: at(s, off) = the point s m along from (ax, az) toward (bx, bz), off m to the right;
     * h = the heading along it; project(x, z) = s of a point; route(s0, s1, off) = waypoints every 20 m.
     */
    lineFrame(ax, az, bx, bz) {
      const L = Math.hypot(bx - ax, bz - az);
      const ux = (bx - ax) / L;
      const uz = (bz - az) / L;
      // right of the direction of travel (cutscene convention: right = (-cos h, sin h))
      const rx = -uz;
      const rz = ux;
      const F = {
        h: Math.atan2(ux, uz),
        at: (s, off = 0) => ({ x: ax + ux * s + rx * off, z: az + uz * s + rz * off }),
        project: (x, z) => (x - ax) * ux + (z - az) * uz,
        route(s0, s1, off = 0) {
          const out = [];
          for (let s = s0; s <= s1; s += 20) out.push(F.at(s, off));
          return out;
        },
      };
      return F;
    },
    /**
     * A road graph edge as a frame (same API as lineFrame, following the edge's polyline): at(s, off) also returns the
     * local heading h of the road at s.
     */
    edgeFrame(edgeId) {
      const e = game.city.roadGraph.edges.find((x) => x.id === edgeId);
      const pts = e.pts.map((p) => ({ x: p[0] ?? p.x, z: p[1] ?? p.z }));
      const cum = [0];
      for (let i = 1; i < pts.length; i++)
        cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
      const F = {
        length: cum[cum.length - 1],
        at(s, off = 0) {
          s = Math.max(0, Math.min(F.length - 0.01, s));
          let i = 0;
          while (i < cum.length - 2 && cum[i + 1] < s) i++;
          const a = pts[i];
          const b = pts[i + 1];
          const L = Math.max(1e-6, cum[i + 1] - cum[i]);
          const k = (s - cum[i]) / L;
          const ux = (b.x - a.x) / L;
          const uz = (b.z - a.z) / L;
          return {
            x: a.x + (b.x - a.x) * k - uz * off,
            z: a.z + (b.z - a.z) * k + ux * off,
            h: Math.atan2(ux, uz),
          };
        },
        project(x, z) {
          let best = 0;
          let bd = Infinity;
          for (let s = 0; s < F.length; s += 2) {
            const p = F.at(s);
            const d = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (d < bd) {
              bd = d;
              best = s;
            }
          }
          return best;
        },
        route(s0, s1, off = 0) {
          const out = [];
          for (let s = s0; s <= s1; s += 20) out.push(F.at(s, off));
          return out;
        },
      };
      F.h = F.at(F.length / 2).h;
      return F;
    },
    /** Put the player in a new car on a lane near (x, z) (or exactly there with opts.exact); returns the vehicle. */
    async driveCar(key, x, z, opts = {}) {
      const rp = (!opts.exact && R.roadPoint(x, z)) || { x, z, heading: opts.heading || 0 };
      await R.teleport(rp.x, rp.z, rp.heading);
      let v = null;
      try {
        v = await game.vehicles.spawnParked(key, {
          x: rp.x,
          z: rp.z,
          heading: opts.heading ?? rp.heading,
          color: opts.color,
        });
      } catch (e) {
        v = null;
      }
      // spawnParked only knows the library car keys: any other type spawns as a plain car
      if (!v) {
        const y = (game.city.groundHeightAt(rp.x, rp.z) ?? 0) + 0.6;
        v = game.vehicles.spawn(key, { x: rp.x, y, z: rp.z }, opts.heading ?? rp.heading, { color: opts.color });
      }
      if (!v) throw new Error('could not spawn ' + key);
      game.enterVehicle(v);
      await R.sleep(800);
      return v;
    },
    /**
     * Autopilot for the player's car (the police chase test's driver, src/gameplay/police/tests/chase.mjs): holds W / A /
     * D / S along a route on the road graph. R.ap.on = true to drive, R.ap.target = cruise speed (m/s).
     */
    autopilot(target = 22) {
      if (R.ap) {
        R.ap.target = target;
        return R.ap;
      }
      const keys = {};
      const inp = game.input;
      const down0 = inp.down.bind(inp);
      inp.down = (k) => (k in keys ? keys[k] : down0(k));
      const A = { on: false, route: null, i: 0, target, stuckT: 0, revT: 0, keys };
      A.plan = (far = 1600, dir = null) => {
        const p = game.player.position;
        const C = game.gameplay.G.city;
        for (let k = 0; k < 16; k++) {
          const a = dir != null ? dir + (Math.random() - 0.5) * 0.6 : Math.random() * Math.PI * 2;
          const r = C.findPath(p.x, p.z, p.x + Math.sin(a) * far, p.z + Math.cos(a) * far);
          if (r && r.length > 8) {
            A.route = r;
            A.i = 0;
            return r.length;
          }
        }
        return 0;
      };
      A.tick = (dt) => {
        keys.KeyW = keys.KeyA = keys.KeyD = keys.KeyS = false;
        const v = game.player.state.vehicle;
        if (!A.on || !v || !A.route) return;
        const t = v.body.translation();
        while (A.i < A.route.length - 1) {
          const q = A.route[A.i];
          const dx = q.x - t.x;
          const dz = q.z - t.z;
          if (dx * dx + dz * dz > 196) break;
          A.i++;
        }
        if (A.i >= A.route.length - 2) A.plan(1600);
        const q = A.route[Math.min(A.i + 1, A.route.length - 1)];
        const r = v.body.rotation();
        const fx = 2 * (r.x * r.z + r.w * r.y);
        const fz = 1 - 2 * (r.x * r.x + r.y * r.y);
        let d = Math.atan2(q.x - t.x, q.z - t.z) - Math.atan2(fx, fz);
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const spd = Math.abs(v.speed || 0);
        if (A.revT > 0) {
          A.revT -= dt;
          keys.KeyS = true;
          if (d > 0) keys.KeyD = true;
          else keys.KeyA = true;
          return;
        }
        A.stuckT = spd < 1.5 ? A.stuckT + dt : 0;
        if (A.stuckT > 2.5) {
          A.stuckT = 0;
          A.revT = 1.4;
          return;
        }
        if (d > 0.08) keys.KeyA = true;
        else if (d < -0.08) keys.KeyD = true;
        const tgt = Math.abs(d) > 0.6 ? 9 : A.target;
        if (spd < tgt) keys.KeyW = true;
        else if (spd > tgt + 4) keys.KeyS = true;
      };
      game.updaters.push(A.tick);
      R.ap = A;
      return A;
    },
    /** End whatever mission / cutscene runs (a skipped scene leaves the world as a watched one would). */
    async clearStory() {
      const cs = game.story?.cutscenes?.active;
      if (cs) cs.skipped = true;
      await R.waitFor(() => !game.story?.cutscenes?.active, 15000);
      try {
        if (game.story?.active) await game.story.quitMission();
      } catch (e) {
        /* */
      }
      await R.waitFor(() => !game.story?.active, 15000);
      await R.sleep(1500);
    },
    /**
     * Start a story mission at a step and wait until the cutscene `csId` (or any, when null) is playing. `next` = how many
     * steps to finish by hand first (a give scene after a walk step). Returns the cutscene's id.
     */
    async startScene(missionId, checkpoint = 0, csId = null, next = 0) {
      await R.clearStory();
      const ok = await game.story.startMission(missionId, { checkpoint });
      if (!ok) throw new Error('startMission refused ' + missionId);
      for (let i = 0; i < next; i++) {
        await R.waitFor(() => game.story.active?.ctx, 30000);
        await R.sleep(1500);
        game.story.active.ctx.next();
      }
      const cs = await R.waitFor(() => {
        const c = game.story.cutscenes.active;
        if (!c || !(c.t > 0.05)) return null;
        if (csId && c.id !== csId && c.def?.id !== csId) return null;
        return c;
      }, 120000, 50);
      if (!cs) throw new Error('cutscene did not start: ' + (csId || missionId));
      return cs.id || cs.def?.id;
    },
    /**
     * Hide the in-world gameplay markers (mission / activity rings and chevrons, src/gameplay/markers.js groups named
     * 'marker'): they are HUD, not world. Checked twice a second, so markers made later go too.
     */
    hideMarkers() {
      if (R._markers) return;
      let t = 0;
      R._markers = (dt) => {
        t -= dt;
        if (t > 0) return;
        t = 0.1;
        game.scene.traverse((o) => {
          if (o.name === 'marker' && o.visible) o.visible = false;
          // icons drawn over everything (NPC alert / action badges): sprites that skip the depth test
          else if (o.isSprite && o.visible && o.material?.depthTest === false) o.visible = false;
        });
      };
      game.updaters.push(R._markers);
      R._markers(1);
    },
    /** Keep the player alive through a staged fight or chase (health topped up every frame). */
    keepAlive() {
      if (R._alive) return;
      R._alive = () => {
        const P = game.player;
        if (P && P.health < 100) P.health = 100;
      };
      game.updaters.push(R._alive);
    },
    hidePlayer(hidden = true) {
      const pc = game.playerCharacter;
      if (pc?.setVisible) pc.setVisible(!hidden);
      else if (pc?.root) pc.root.visible = !hidden;
    },
  };
  window.__trailer = R;
  return R;
}

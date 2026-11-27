// Combat range in the real game, page side (driven by tools/v2/combat/range.mjs). Defines window.__cr:
//   __cr.setup({ x, z, weapon })    finds a clear 35 m firing lane near (x, z), puts Nico at its start and three
//                                    test people at 5, 15 and 30 m (pinned, unkillable, posed by a hook every frame)
//   __cr.pose(i, mode)               'stand' | 'move' | 'crouch' for target i
//   __cr.shoot(i, zone, opts)        aims the camera so the crosshair sits on the head or torso center of target i
//                                    (frame-by-frame solve, like a player's hand), fires one shot and returns what the
//                                    crosshair was on at the instant of the shot and what the bullet hit
//   __cr.punch(i, opts)              melee test: one punch at target i from a given range / angle
// Ground truth for every shot is the exact camera center ray of the frame that fired: the hit zones it crosses first
// (src/gameplay/hitZones.js) and the visible skinned mesh it crosses (three.js raycast on the posed mesh).
(() => {
  const g = window.game;
  const T = g.THREE;
  const R = g.RAPIER;
  const W = g.world;
  const QF = R.QueryFilterFlags;
  const P = g.player;
  const raycaster = new T.Raycaster();
  let HZ = null;

  const state = {
    targets: [],
    lane: null,
    hits: [],
    shots: [],
    melee: [],
    pending: null,
  };

  function characterHandles() {
    const set = new Set();
    if (P.collider) {
      set.add(P.collider.handle);
    }
    for (const p of g.peds?.list || []) {
      if (p.collider) {
        set.add(p.collider.handle);
      }
    }
    for (const u of g.combat?.G?.police?.units ||
      g.gameplay?.G?.police?.units ||
      []) {
      if (u.collider) {
        set.add(u.collider.handle);
      }
    }
    return set;
  }

  function worldRay(o, d, max) {
    const skip = characterHandles();
    const h = W.castRay(
      new R.Ray(o, d),
      max,
      true,
      QF.EXCLUDE_SENSORS,
      undefined,
      undefined,
      undefined,
      (c) => !skip.has(c.handle),
    );
    return h ? (h.timeOfImpact ?? h.toi) : null;
  }

  function laneClear(x, z, h) {
    const dx = Math.sin(h);
    const dz = Math.cos(h);
    const y0 = g.city.groundHeightAt(x, z);
    for (const up of [0.4, 1.0, 1.7]) {
      const t = worldRay({ x, y: y0 + up, z }, { x: dx, y: 0, z: dz }, 36);
      if (t !== null) {
        return false;
      }
    }
    for (let s = 0; s <= 34; s += 2) {
      const gy = g.city.groundHeightAt(x + dx * s, z + dz * s);
      if (Math.abs(gy - y0) > 0.5 || g.city.isWater?.(x + dx * s, z + dz * s)) {
        return false;
      }
    }
    return true;
  }

  function findLane(cx, cz) {
    for (let ring = 0; ring < 12; ring++) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + ring * 0.37;
        const x = cx + Math.cos(a) * ring * 14;
        const z = cz + Math.sin(a) * ring * 14;
        for (let hk = 0; hk < 8; hk++) {
          const h = (hk / 8) * Math.PI * 2;
          if (laneClear(x, z, h)) {
            return { x, z, h };
          }
        }
      }
    }
    return null;
  }

  function frame() {
    return new Promise((res) => requestAnimationFrame(() => res()));
  }
  async function frames(n) {
    for (let i = 0; i < n; i++) {
      await frame();
    }
  }

  // ---- target posing: runs right before and right after the peds update every frame
  function poseTarget(t, dt) {
    const p = t.ped;
    if (!p || !p.active) {
      return;
    }
    p.health = 1e6;
    p.dead = false;
    p.pinned = 1e9;
    p.reserved = true;
    p.threat = { x: P.position.x, z: P.position.z };
    p.fleeT = 0;
    p.knock?.set?.(0, 0, 0);
    p.shoveT = 0;
    if (t.mode === 'move') {
      t.phase += dt * 1.4;
      const s = Math.sin(t.phase / 3) * 3;
      const v = Math.cos(t.phase / 3);
      p.pos.set(t.home.x + t.side.x * s, t.home.y, t.home.z + t.side.z * s);
      p.heading = Math.atan2(t.side.x * Math.sign(v), t.side.z * Math.sign(v));
      p.state = 'walk';
      p.speed = 1.4;
      p.idleStyle = null;
      t.vel = { x: t.side.x * v * 1.4, z: t.side.z * v * 1.4 };
    } else {
      p.pos.copy(t.home);
      p.heading = Math.atan2(P.position.x - t.home.x, P.position.z - t.home.z);
      p.speed = 0;
      p.state = t.mode === 'crouch' ? 'cower' : 'watch';
      p.idleStyle = t.mode === 'crouch' ? 'cower' : null;
      p.stateT = 99;
      t.vel = { x: 0, z: 0 };
    }
    if (p.root) {
      p.root.position.copy(p.pos);
      p.root.rotation.y = p.heading;
    }
  }
  function installHook() {
    if (g.peds.__crWrapped) {
      return;
    }
    const orig = g.peds.update.bind(g.peds);
    g.peds.update = (dt) => {
      for (const t of state.targets) {
        poseTarget(t, 0);
      }
      orig(dt);
      for (const t of state.targets) {
        poseTarget(t, dt);
      }
    };
    g.peds.__crWrapped = true;
  }

  function onShot(e) {
    if (!e || !e.byPlayer) {
      return;
    }
    const cam = g.camera;
    const o = cam.position.clone();
    const d = cam.getWorldDirection(new T.Vector3());
    const tw =
      worldRay({ x: o.x, y: o.y, z: o.z }, { x: d.x, y: d.y, z: d.z }, 200) ??
      200;
    const all = HZ.hitTargets(g, g.combat?.G || {}, null, 0);
    const lim = HZ.rayLimbs(o, d, tw, all);
    const rec = {
      t: g.clock.elapsed,
      spread: g.weapons.spread(),
      speed: +(P.state.speed || 0).toFixed(2),
      crosshair: lim
        ? { ped: lim.target.obj, zone: lim.zone, limb: lim.limb }
        : null,
      worldT: +tw.toFixed(2),
      mesh: null,
      hits: state.hits.splice(0),
    };
    const want = state.pending;
    if (want) {
      raycaster.set(o, d);
      raycaster.near = 0;
      raycaster.far = tw;
      const meshes = [];
      want.ped.char.root.traverse((m) => {
        if (m.isMesh && m.visible) {
          meshes.push(m);
        }
      });
      const mh = raycaster.intersectObjects(meshes, false)[0];
      rec.mesh = mh ? +mh.distance.toFixed(2) : null;
    }
    state.shots.push(rec);
  }

  function onHit(e) {
    state.hits.push({
      ped: e.target?.obj,
      zone: e.zone,
      limb: e.limb,
      dmg: e.damage,
    });
  }

  function aimPoint(t, zone) {
    const segs = HZ.limbSegments(t.ped.char, []);
    if (zone === 'head') {
      const h = segs.find((s) => s.key === 'head');
      return h.a.clone();
    }
    const up = segs.filter((s) => s.key === 'torso_upper');
    const lo = segs.filter((s) => s.key === 'torso_lower');
    const c = new T.Vector3();
    for (const s of up) {
      c.add(s.a).add(s.b);
    }
    for (const s of lo) {
      c.add(s.b);
    }
    return c.multiplyScalar(1 / (up.length * 2 + lo.length));
  }

  async function setup(opts = {}) {
    HZ = await import('/src/gameplay/hitZones.js');
    // precision runs are free aim; the assist has its own test below
    g.settings.aimAssist = 'off';
    const lane = opts.lane || findLane(opts.x, opts.z);
    if (!lane) {
      return { error: 'no clear lane' };
    }
    state.lane = lane;
    g.teleport(lane.x, undefined, lane.z, lane.h);
    await frames(90);
    const W8 = opts.weapon || 'pistol';
    g.weapons.give(W8, 9999);
    g.weapons.select(W8);
    P.ammo[W8] = 9999;
    const fx = Math.sin(lane.h);
    const fz = Math.cos(lane.h);
    const side = { x: fz, z: -fx };
    const spots = [
      [5, -1.6],
      [15, 0.4],
      [30, 2.2],
    ];
    for (const t of state.targets) {
      t.ped.reserved = false;
      t.ped.pinned = 0;
    }
    state.targets = [];
    installHook();
    for (const [dist, lat] of spots) {
      const x = lane.x + fx * dist + side.x * lat;
      const z = lane.z + fz * dist + side.z * lat;
      const y = g.city.groundHeightAt(x, z);
      const ped = g.peds.spawnAt({ x, y, z }, { pin: true, reserved: true });
      if (!ped) {
        return { error: 'spawn failed' };
      }
      state.targets.push({
        ped,
        dist,
        home: new T.Vector3(x, y, z),
        side,
        mode: 'stand',
        phase: 0,
        vel: { x: 0, z: 0 },
      });
    }
    if (!state.listening) {
      g.on('shot', onShot);
      g.on('hitConfirm', onHit);
      g.on('punch', () => {
        state.punches = (state.punches || 0) + 1;
      });
      g.on('hit', (e) => {
        if (e && (e.kind === 'punch' || e.kind === 'melee')) {
          state.melee.push({ ped: e.object, dmg: e.damage || 0 });
        }
      });
      state.listening = true;
    }
    await frames(60);
    return {
      lane: {
        x: +lane.x.toFixed(1),
        z: +lane.z.toFixed(1),
        h: +lane.h.toFixed(2),
      },
      targets: state.targets.length,
    };
  }

  function pose(i, mode) {
    state.targets[i].mode = mode;
    state.targets[i].phase = 0;
  }

  // aims frame by frame until the crosshair is on the point (or tracks a mover), then fires once
  async function shoot(i, zone, opts = {}) {
    const t = state.targets[i];
    const cin = (g.combatInput = g.combatInput || {});
    cin.aim = true;
    state.pending = t;
    const tol = opts.tol ?? (t.mode === 'move' ? 0.004 : 0.0006);
    let good = 0;
    let err = 1;
    const n0 = state.shots.length;
    for (let f = 0; f < 240; f++) {
      await frame();
      const cam = g.camera;
      const lead = 1 / 60;
      const pt = aimPoint(t, zone);
      pt.x += t.vel.x * lead;
      pt.z += t.vel.z * lead;
      const want = pt.clone().sub(cam.position).normalize();
      const have = cam.getWorldDirection(new T.Vector3());
      err = Math.acos(Math.min(1, want.dot(have)));
      const ready =
        f > (opts.settle ?? 20) && g.weapons.clip() > 0 && !g.weapons.reloading;
      if (err < tol && ready) {
        good++;
      } else {
        good = 0;
      }
      if (good >= 2) {
        cin.fireOnce = true;
        break;
      }
      // camera looks along -raydir: yaw = atan2(-x, -z), pitch = asin(-y)
      const yawNow = Math.atan2(-have.x, -have.z);
      const pitchNow = Math.asin(-have.y);
      const yawWant = Math.atan2(-want.x, -want.z);
      const pitchWant = Math.asin(-want.y);
      let dy = yawWant - yawNow;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.cameraYaw += dy;
      g.cameraPitch += pitchWant - pitchNow;
    }
    for (let f = 0; f < 30 && state.shots.length === n0; f++) {
      await frame();
    }
    state.pending = null;
    if (!opts.keepAim) {
      cin.aim = null;
    }
    const rec = state.shots[state.shots.length - 1];
    if (!rec || state.shots.length === n0) {
      return { fired: false, err: +err.toFixed(5) };
    }
    const onZone =
      !!rec.crosshair &&
      rec.crosshair.ped === t.ped &&
      rec.crosshair.zone === zone;
    const hit = rec.hits.find((h) => h.ped === t.ped);
    return {
      fired: true,
      err: +err.toFixed(5),
      spread: +rec.spread.toFixed(5),
      speed: rec.speed,
      crosshairZone: rec.crosshair
        ? rec.crosshair.ped === t.ped
          ? rec.crosshair.zone
          : 'other'
        : null,
      onZone,
      onMesh: rec.mesh !== null,
      hitZone: hit ? hit.zone : null,
      hitLimb: hit ? hit.limb : null,
      dmg: hit ? +hit.dmg.toFixed(1) : 0,
      hitOther: rec.hits.some((h) => h.ped !== t.ped),
    };
  }

  // one punch at target i: Nico is put at `range` m from the target, facing `angle` rad off the target
  async function punch(i, opts = {}) {
    const t = state.targets[i];
    const range = opts.range ?? 1.0;
    const off = opts.angle ?? 0;
    g.weapons.select('fist');
    t.mode = opts.mode || 'stand';
    const ax = Math.sin(state.lane.h);
    const az = Math.cos(state.lane.h);
    const px = t.home.x - ax * range;
    const pz = t.home.z - az * range;
    g.teleport(px, undefined, pz, state.lane.h + off);
    await frames(40);
    const n0 = state.hits.length;
    const p0 = state.punches || 0;
    const m0 = state.melee.length;
    // main.js turns a click into a punch the next frame (pointer lock is not needed for the flag itself)
    g.input.mouseClicked = true;
    await frames(45);
    // health is reset every frame by the posing hook: count the melee hit events on this person instead
    const dmg = state.melee
      .slice(m0)
      .filter((h) => h.ped === t.ped)
      .reduce((a, h) => a + h.dmg, 0);
    const dist = Math.hypot(
      P.position.x - t.ped.pos.x,
      P.position.z - t.ped.pos.z,
    );
    return {
      connected: dmg > 0,
      dmg: +dmg.toFixed(1),
      dist: +dist.toFixed(2),
      punched: (state.punches || 0) - p0,
      weapon: P.weapon,
    };
  }

  // aim assist: the camera is put `off` rad to the side of target i's chest, aim is pressed with the setting at
  // `mode`, and after `wait` frames the crosshair's angle to the chest is measured (plus which target got the lock)
  async function assist(i, off, mode, wait = 30) {
    const t = state.targets[i];
    const cin = (g.combatInput = g.combatInput || {});
    g.settings.aimAssist = mode;
    cin.aim = false;
    await frames(12);
    for (let f = 0; f < 6; f++) {
      const pt = aimPoint(t, 'torso');
      const d = pt.clone().sub(g.camera.position).normalize();
      g.cameraYaw = Math.atan2(-d.x, -d.z) + off;
      g.cameraPitch = Math.asin(-d.y);
      await frame();
    }
    cin.aim = true;
    await frames(wait);
    const pt = aimPoint(t, 'torso');
    const want = pt.clone().sub(g.camera.position).normalize();
    const have = g.camera.getWorldDirection(new T.Vector3());
    const err = Math.acos(Math.min(1, want.dot(have)));
    const lt = g.weapons.lockTarget;
    const idx = lt ? state.targets.findIndex((q) => q.ped === lt.obj) : -1;
    cin.aim = null;
    g.settings.aimAssist = 'off';
    await frames(6);
    return { off, mode, err: +err.toFixed(4), locked: idx };
  }

  window.__cr = {
    assist,
    setup,
    pose,
    shoot,
    punch,
    state,
    frames,
    findLane,
    worldRay,
  };
})();

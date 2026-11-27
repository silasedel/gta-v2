// Movement feel audit, page side (driven by tools/v2/combat/move.mjs). Defines window.__mv:
//   __mv.curbs(cx, cz, n)      street edges with a raised sidewalk (8 - 30 cm) and nothing parked on the crossing line
//   __mv.walls(cx, cz, n)      flat building walls (tall and wide) seen from the road
//   __mv.walk(pts, opts)       autopilot over waypoints (W, Shift for jog); records stuck time, slowdowns, airborne
//                              frames, fall-through (feet under the ground) and vertical pops
//   __mv.slide(wall, opts)     walk into a wall at 40 deg and keep pushing: speed kept along the wall, snag frames
//   __mv.camWall(wall)         back to the wall, aiming, the camera swept all the way around: frames the camera is
//                              inside solid geometry or has a wall between it and Nico
//   __mv.vaultLane(opts)       builds test obstacles (box 0.6 / 0.9 / 1.15 m, a 4 cm fence, a bar railing) and runs at
//                              each from several angles, pressing jump at varied distances: vaults / attempts
(() => {
  const g = window.game;
  const T = g.THREE;
  const R = g.RAPIER;
  const W = g.world;
  const QF = R.QueryFilterFlags;
  const P = g.player;
  const STATIC = QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS;
  const city = g.city;

  const frame = () => new Promise((res) => requestAnimationFrame(() => res()));
  async function frames(n) {
    for (let i = 0; i < n; i++) {
      await frame();
    }
  }
  const key = (code, down) =>
    dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }),
    );
  function ray(o, d, len) {
    return W.castRayAndGetNormal(
      new R.Ray(o, d),
      len,
      true,
      STATIC,
      undefined,
      P.collider,
    );
  }
  function groundRay(x, y, z) {
    const h = W.castRay(
      new R.Ray({ x, y: y + 0.6, z }, { x: 0, y: -1, z: 0 }),
      4,
      true,
      STATIC,
      undefined,
      P.collider,
    );
    return h ? y + 0.6 - h.timeOfImpact : null;
  }
  function carNear(x, z, r) {
    return (g.vehicles?.list || []).some((v) => {
      try {
        const t = v.body.translation();
        return Math.hypot(t.x - x, t.z - z) < r;
      } catch (e) {
        return false;
      }
    });
  }

  function curbs(cx, cz, n) {
    const G = city.roadGraph;
    const out = [];
    for (const e of G.edges) {
      if (out.length >= n) {
        break;
      }
      if (e.bridge || e.elevated || !e.pts || e.length < 30) {
        continue;
      }
      const mi = Math.floor(e.pts.length / 2);
      const m = e.pts[mi];
      const mx = m.x ?? m[0];
      const mz = m.z ?? m[1];
      if (Math.hypot(mx - cx, mz - cz) > 500) {
        continue;
      }
      const q = e.pts[mi + 1] || e.pts[mi - 1];
      let dx = (q.x ?? q[0]) - mx;
      let dz = (q.z ?? q[1]) - mz;
      const L = Math.hypot(dx, dz) || 1;
      dx /= L;
      dz /= L;
      for (const side of [1, -1]) {
        const nx = -dz * side;
        const nz = dx * side;
        const half = (e.width || 10) / 2;
        const h0 = city.groundHeightAt(
          mx + nx * (half - 1.5),
          mz + nz * (half - 1.5),
        );
        const h1 = city.groundHeightAt(
          mx + nx * (half + 2.5),
          mz + nz * (half + 2.5),
        );
        const step = h1 - h0;
        if (!(step > 0.08 && step < 0.3)) {
          continue;
        }
        let clear = true;
        for (let k = -3; k <= 3 && clear; k++) {
          const px = mx + nx * (half + k);
          const pz = mz + nz * (half + k);
          const y = city.groundHeightAt(px, pz);
          if (carNear(px, pz, 4)) {
            clear = false;
          } else if (
            W.intersectionWithShape(
              { x: px, y: y + 0.8, z: pz },
              { x: 0, y: 0, z: 0, w: 1 },
              new R.Ball(0.4),
              QF.EXCLUDE_SENSORS,
              undefined,
              P.collider,
            ) ||
            W.intersectionWithShape(
              { x: px, y: y + 1.1, z: pz },
              { x: 0, y: 0, z: 0, w: 1 },
              new R.Ball(0.45),
              QF.EXCLUDE_SENSORS,
              undefined,
              P.collider,
            )
          ) {
            clear = false;
          }
        }
        if (clear && !out.some((c) => Math.hypot(c.mx - mx, c.mz - mz) < 40)) {
          out.push({
            step: +step.toFixed(3),
            mx,
            mz,
            nx,
            nz,
            tx: dx,
            tz: dz,
            half,
          });
          break;
        }
      }
    }
    return out;
  }

  function walls(cx, cz, n) {
    const G = city.roadGraph;
    const out = [];
    for (const e of G.edges) {
      if (out.length >= n) {
        break;
      }
      if (e.bridge || e.elevated || !e.pts) {
        continue;
      }
      const m = e.pts[Math.floor(e.pts.length / 2)];
      const ox = m.x ?? m[0];
      const oz = m.z ?? m[1];
      if (Math.hypot(ox - cx, oz - cz) > 500) {
        continue;
      }
      const y = city.groundHeightAt(ox, oz) + 1.0;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const d = { x: Math.sin(a), y: 0, z: Math.cos(a) };
        const h = ray({ x: ox, y, z: oz }, d, 14);
        if (!h || h.timeOfImpact < 4 || Math.abs(h.normal.y) > 0.2) {
          continue;
        }
        if (Math.abs(h.normal.x * d.x + h.normal.z * d.z) < 0.85) {
          continue;
        }
        const tall = ray({ x: ox, y: y + 0.8, z: oz }, d, 14);
        const sa = ray({ x: ox - d.z * 1.5, y, z: oz + d.x * 1.5 }, d, 14);
        const sb = ray({ x: ox + d.z * 1.5, y, z: oz - d.x * 1.5 }, d, 14);
        const near = (r) =>
          r && Math.abs(r.timeOfImpact - h.timeOfImpact) < 0.4;
        if (!near(tall) || !near(sa) || !near(sb)) {
          continue;
        }
        const wx = ox + d.x * h.timeOfImpact;
        const wz = oz + d.z * h.timeOfImpact;
        if (carNear(wx - d.x * 2, wz - d.z * 2, 4)) {
          continue;
        }
        if (out.some((w) => Math.hypot(w.x - wx, w.z - wz) < 30)) {
          continue;
        }
        out.push({ x: wx, z: wz, nx: h.normal.x, nz: h.normal.z });
        break;
      }
    }
    return out;
  }

  // autopilot: steer the camera so W walks toward the next waypoint
  const pilot = { on: false, pts: [], i: 0 };
  function steer() {
    if (!pilot.on) {
      return;
    }
    const tg = pilot.pts[pilot.i];
    if (!tg) {
      return;
    }
    const dx = tg.x - P.position.x;
    const dz = tg.z - P.position.z;
    if (Math.hypot(dx, dz) < (pilot.jog ? 0.9 : 0.45)) {
      pilot.i++;
      return;
    }
    g.cameraYaw = Math.atan2(-dx, -dz);
  }
  if (!g.__mvSteer) {
    g.updaters.unshift(steer);
    g.__mvSteer = true;
  }

  async function walk(pts, opts = {}) {
    const jog = !!opts.jog;
    const maxT = opts.maxT ?? 12;
    pilot.pts = pts;
    pilot.i = 0;
    pilot.jog = jog;
    pilot.on = true;
    if (jog) {
      key('ShiftLeft', true);
    }
    key('KeyW', true);
    const S = {
      frames: 0,
      stuckT: 0,
      stuckMax: 0,
      slowT: 0,
      air: 0,
      fellThrough: 0,
      popMax: 0,
      t: 0,
    };
    let stuck = 0;
    let prevY = P.position.y;
    let prevT = performance.now();
    while (pilot.i < pts.length && S.t < maxT) {
      await frame();
      const now = performance.now();
      const dt = Math.min(0.1, (now - prevT) / 1000);
      prevT = now;
      S.t += dt;
      S.frames++;
      const sp = P.state.speed || 0;
      if (S.t > 0.6) {
        if (sp < 0.25) {
          if (!S.stuckAt) {
            S.stuckAt = [
              +P.position.x.toFixed(2),
              +P.position.y.toFixed(2),
              +P.position.z.toFixed(2),
            ];
            S.stuckGrounded = !!P.state.grounded;
            S.stuckWp = pilot.i;
          }
          stuck += dt;
          S.stuckT += dt;
          S.stuckMax = Math.max(S.stuckMax, stuck);
        } else {
          stuck = 0;
        }
        if (sp < (jog ? 2.0 : 0.9)) {
          S.slowT += dt;
        }
      }
      if (!P.state.grounded) {
        S.air++;
      }
      const gy = groundRay(P.position.x, P.position.y + 0.4, P.position.z);
      const gyCity = city.groundHeightAt(P.position.x, P.position.z);
      if (gy === null && P.position.y < gyCity - 0.4) {
        S.fellThrough++;
      }
      S.popMax = Math.max(S.popMax, Math.abs(P.position.y - prevY));
      prevY = P.position.y;
    }
    pilot.on = false;
    key('KeyW', false);
    key('ShiftLeft', false);
    await frames(20);
    return {
      reached: pilot.i >= pts.length,
      t: +S.t.toFixed(2),
      stuckT: +S.stuckT.toFixed(2),
      stuckMax: +S.stuckMax.toFixed(2),
      slowT: +S.slowT.toFixed(2),
      air: S.air,
      fellThrough: S.fellThrough,
      popMax: +S.popMax.toFixed(3),
      stuckAt: S.stuckMax > 0.5 ? S.stuckAt : undefined,
      stuckGrounded: S.stuckMax > 0.5 ? S.stuckGrounded : undefined,
      stuckWp: S.stuckMax > 0.5 ? S.stuckWp : undefined,
    };
  }

  // teleport and make sure it took (right after a vault the body's last scripted move can win over a teleport)
  async function place(x, z, h) {
    for (let k = 0; k < 3; k++) {
      g.teleport(x, undefined, z, h);
      for (let i = 0; i < 120; i++) {
        await frame();
        if (!g.teleportHolding && P.state.grounded && i > 20) {
          break;
        }
      }
      await frames(10);
      if (Math.hypot(P.position.x - x, P.position.z - z) < 0.6) {
        return;
      }
    }
  }

  async function curbRuns(c) {
    const P0 = { x: c.mx + c.nx * (c.half - 3), z: c.mz + c.nz * (c.half - 3) };
    const P1 = {
      x: c.mx + c.nx * (c.half + 2.4),
      z: c.mz + c.nz * (c.half + 2.4),
    };
    const res = {};
    for (const gait of ['walk', 'jog']) {
      await place(P0.x - c.nx, P0.z - c.nz, Math.atan2(c.nx, c.nz));
      res[gait] = await walk([P0, P1, P0, P1], {
        jog: gait === 'jog',
        maxT: gait === 'jog' ? 14 : 22,
      });
    }
    // diagonal: across the curb at 35 deg (the angle that snags on seams)
    const ca = Math.cos(0.61);
    const sa = Math.sin(0.61);
    const dx = c.nx * ca + c.tx * sa;
    const dz = c.nz * ca + c.tz * sa;
    const A = {
      x: c.mx + c.nx * (c.half - 2.5) - dx * 1.0,
      z: c.mz + c.nz * (c.half - 2.5) - dz * 1.0,
    };
    const B = { x: A.x + dx * 5.5, z: A.z + dz * 5.5 };
    await place(A.x, A.z, Math.atan2(dx, dz));
    res.diagonal = await walk([B], { maxT: 8 });
    return res;
  }

  async function slide(w) {
    // start 2.5 m out, aim 40 deg into the wall and keep pushing for 3 s
    const tx = -w.nz;
    const tz = w.nx;
    const sx = w.x + w.nx * 2.5;
    const sz = w.z + w.nz * 2.5;
    await place(sx, sz, Math.atan2(-w.nx, -w.nz));
    const ang = 0.87;
    const dx = -w.nx * Math.cos(ang) + tx * Math.sin(ang);
    const dz = -w.nz * Math.cos(ang) + tz * Math.sin(ang);
    const far = { x: sx + dx * 30, z: sz + dz * 30 };
    pilot.pts = [far];
    pilot.i = 0;
    pilot.jog = false;
    pilot.on = true;
    key('KeyW', true);
    let t = 0;
    let along = 0;
    let snag = 0;
    let n = 0;
    let atWall = 0;
    let through = 0;
    let prev = P.position.clone();
    let pt = performance.now();
    while (t < 4) {
      await frame();
      const now = performance.now();
      const dt = Math.min(0.1, (now - pt) / 1000);
      pt = now;
      t += dt;
      const dist = (P.position.x - w.x) * w.nx + (P.position.z - w.z) * w.nz;
      if (dist < -0.05) {
        through++;
      }
      if (dist < 0.6) {
        atWall += dt;
        const v =
          ((P.position.x - prev.x) * tx + (P.position.z - prev.z) * tz) /
          Math.max(1e-3, dt);
        along += Math.abs(v);
        n++;
        if ((P.state.speed || 0) < 0.3) {
          snag++;
        }
      }
      prev = P.position.clone();
    }
    pilot.on = false;
    key('KeyW', false);
    await frames(10);
    return {
      atWallT: +atWall.toFixed(2),
      alongSpeed: n ? +(along / n).toFixed(2) : null,
      snagFrames: snag,
      wallFrames: n,
      through,
    };
  }

  async function camWall(w) {
    // back to the wall, 0.35 m out, aiming; the camera yaw swept a full turn in 2.4 s
    const x = w.x + w.nx * 0.35;
    const z = w.z + w.nz * 0.35;
    await place(x, z, Math.atan2(w.nx, w.nz));
    const cin = (g.combatInput = g.combatInput || {});
    g.weapons.give('pistol', 50);
    g.weapons.select('pistol');
    cin.aim = true;
    await frames(30);
    let inside = 0;
    let firstInside = null;
    let occluded = 0;
    let n = 0;
    const y0 = g.cameraYaw;
    const t0 = performance.now();
    for (;;) {
      await frame();
      const k = (performance.now() - t0) / 2400;
      if (k >= 1) {
        break;
      }
      g.cameraYaw = y0 + k * Math.PI * 2;
      const c = g.camera.position;
      n++;
      const inS = W.intersectionWithShape(
        { x: c.x, y: c.y, z: c.z },
        { x: 0, y: 0, z: 0, w: 1 },
        new R.Ball(0.06),
        STATIC,
      );
      if (inS) {
        inside++;
        if (!firstInside) {
          const sh = inS.shape;
          firstInside = {
            cam: [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)],
            type: sh?.type,
            half: sh?.halfExtents
              ? [sh.halfExtents.x, sh.halfExtents.y, sh.halfExtents.z].map(
                  (v) => +v.toFixed(2),
                )
              : undefined,
            at: (() => {
              const t = inS.translation();
              return [+t.x.toFixed(1), +t.y.toFixed(1), +t.z.toFixed(1)];
            })(),
            owner: window.__colOwners?.get?.(inS.handle),
            ground: +city.groundHeightAt(c.x, c.z).toFixed(2),
          };
        }
      }
      const head = new T.Vector3(
        P.position.x,
        P.position.y + 1.55,
        P.position.z,
      );
      const d = c.clone().sub(head);
      const L = d.length();
      if (L > 0.2) {
        d.multiplyScalar(1 / L);
        const h = W.castRay(
          new R.Ray(head, d),
          L - 0.05,
          true,
          STATIC,
          undefined,
          P.collider,
        );
        if (h) {
          occluded++;
        }
      }
    }
    cin.aim = null;
    await frames(10);
    return {
      frames: n,
      cameraInside: inside,
      wallBetween: occluded,
      firstInside,
    };
  }

  // ---- vault lane: obstacles built right here (fixed colliders + visible boxes), so valid geometry is guaranteed
  const built = [];
  function addBox(cx, cy, cz, sx, sy, sz, h, color) {
    const body = W.createRigidBody(
      R.RigidBodyDesc.fixed()
        .setTranslation(cx, cy + sy / 2, cz)
        .setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }),
    );
    W.createCollider(R.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2), body);
    const mesh = new T.Mesh(
      new T.BoxGeometry(sx, sy, sz),
      new T.MeshStandardMaterial({ color: color || 0x9a8f80 }),
    );
    mesh.position.set(cx, cy + sy / 2, cz);
    mesh.rotation.y = h;
    g.scene.add(mesh);
    built.push({ body, mesh });
  }
  function clearBuilt() {
    for (const b of built) {
      W.removeRigidBody(b.body);
      g.scene.remove(b.mesh);
    }
    built.length = 0;
  }

  // the vault probe as it was before Nov 20 (one knee ray, one top ray 12 cm past the face), run on the same approach
  // for the before / after numbers; the landing / climb checks are the same in both and left out here
  function oldProbe(p, h) {
    const d = { x: Math.sin(h), y: 0, z: Math.cos(h) };
    const knee = ray({ x: p.x, y: p.y + 0.35, z: p.z }, d, 1.3);
    if (!knee || Math.abs(knee.normal.y) > 0.5) {
      return false;
    }
    if (ray({ x: p.x, y: p.y + 1.45, z: p.z }, d, knee.timeOfImpact + 0.6)) {
      return false;
    }
    const fx = p.x + d.x * (knee.timeOfImpact + 0.12);
    const fz = p.z + d.z * (knee.timeOfImpact + 0.12);
    const down = ray(
      { x: fx, y: p.y + 1.5, z: fz },
      { x: 0, y: -1, z: 0 },
      1.5,
    );
    if (!down) {
      return false;
    }
    const hgt = 1.5 - down.timeOfImpact;
    return hgt >= 0.5 && hgt <= 1.2;
  }

  async function vaultLane(opts = {}) {
    const x0 = opts.x;
    const z0 = opts.z;
    const kinds = [
      { name: 'box 0.6 m', h: 0.6, thick: 0.4 },
      { name: 'box 0.9 m', h: 0.9, thick: 0.4 },
      { name: 'wall 1.15 m', h: 1.15, thick: 0.3 },
      { name: 'fence 4 cm', h: 1.0, thick: 0.04 },
      { name: 'railing (bars)', h: 1.0, thick: 0.05, bars: true },
    ];
    const out = [];
    const yaw = opts.h || 0;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const sx = fz;
    const sz = -fx;
    for (let ki = 0; ki < kinds.length; ki++) {
      const K = kinds[ki];
      const cx = x0 + sx * ki * 8;
      const cz = z0 + sz * ki * 8;
      // the collider ground (city.groundHeightAt can be under a slab or a lot that is built up)
      const gh = W.castRay(
        new R.Ray({ x: cx, y: 80, z: cz }, { x: 0, y: -1, z: 0 }),
        200,
        true,
        STATIC,
      );
      const gy = gh ? 80 - gh.timeOfImpact : city.groundHeightAt(cx, cz);
      if (K.bars) {
        addBox(cx, gy + K.h - 0.05, cz, 4, 0.05, 0.05, yaw, 0x555555);
        for (let b = -1.9; b <= 1.9; b += 0.14) {
          addBox(
            cx + sx * b,
            gy,
            cz + sz * b,
            0.025,
            K.h,
            0.025,
            yaw,
            0x555555,
          );
        }
      } else {
        addBox(cx, gy, cz, 4, K.h, K.thick, yaw);
      }
      await frames(4);
      const res = {
        name: K.name,
        tries: 0,
        vaults: 0,
        climbs: 0,
        oldProbeOk: 0,
      };
      for (const ang of [0, 0.6]) {
        for (const pressAt of opts.presses || [0.5, 0.9]) {
          // run-up 2.6 m before the face along a line at `ang` to the obstacle's normal
          const dx = fx * Math.cos(ang) + sx * Math.sin(ang);
          const dz = fz * Math.cos(ang) + sz * Math.sin(ang);
          const st = { x: cx - dx * 2.6, z: cz - dz * 2.6 };
          await place(st.x, st.z, Math.atan2(dx, dz));
          const v0 = g.playerVault.stats.vaults;
          const c0 = g.playerVault.stats.climbs;
          pilot.pts = [{ x: cx + dx * 4, z: cz + dz * 4 }];
          pilot.i = 0;
          pilot.on = true;
          key('KeyW', true);
          let pressed = false;
          const t0 = performance.now();
          while (performance.now() - t0 < 3000) {
            await frame();
            const face =
              (cx - P.position.x) * dx +
              (cz - P.position.z) * dz -
              K.thick / 2 / Math.max(0.3, Math.cos(ang));
            if (!pressed && face <= pressAt + 0.3) {
              if (oldProbe(P.position, P.heading)) {
                res.oldProbeOk++;
              }
              res.atPress ||= [];
              res.atPress.push({
                face: +face.toFixed(2),
                grounded: !!P.state.grounded,
                speed: +(P.state.speed || 0).toFixed(2),
                script: !!P.script,
                probe: !!g.playerVault.probe(),
                far: !!g.playerVault.probe(null, null, 2.5),
                heading: +P.heading.toFixed(2),
                buffered: g.playerVault.stats.buffered,
                refused: g.playerVault.stats.refused,
              });
              key('Space', true);
              pressed = true;
              await frame();
              key('Space', false);
            }
            if (
              g.playerVault.stats.vaults + g.playerVault.stats.climbs >
              v0 + c0
            ) {
              break;
            }
          }
          pilot.on = false;
          key('KeyW', false);
          await frames(40);
          res.tries++;
          (res.list ||= []).push({
            ang,
            pressAt,
            ok:
              g.playerVault.stats.vaults + g.playerVault.stats.climbs > v0 + c0,
            refused: g.playerVault.stats.refused,
          });
          if (g.playerVault.stats.vaults > v0) {
            res.vaults++;
          }
          if (g.playerVault.stats.climbs > c0) {
            res.climbs++;
          }
        }
      }
      out.push(res);
    }
    // false vaults: jump while running on flat open ground, and at a parked car's side (never onto its roof)
    const events = [];
    const onV = (e) => events.push(e);
    g.on('playerVault', onV);
    const flat = { name: 'flat ground (expect 0)', tries: 0, vaults: 0 };
    for (let k = 0; k < 4; k++) {
      const st = {
        x: x0 - sx * 12 + fz * 0,
        z: z0 - sz * 12 - fz * (6 + k * 6),
      };
      await place(st.x, st.z, yaw);
      const n0 = events.length;
      pilot.pts = [{ x: st.x + fx * 8, z: st.z + fz * 8 }];
      pilot.i = 0;
      pilot.on = true;
      key('KeyW', true);
      await frames(30);
      key('Space', true);
      await frame();
      key('Space', false);
      await frames(60);
      pilot.on = false;
      key('KeyW', false);
      await frames(20);
      flat.tries++;
      flat.vaults += events.length - n0;
    }
    out.push(flat);
    const carRes = {
      name: 'parked car side (expect no roof)',
      tries: 0,
      roof: 0,
      vaults: 0,
    };
    const cx = x0 - sx * 12;
    const cz = z0 + fz * 10;
    const car = g.vehicles.spawn(
      'sedan',
      { x: cx, y: city.groundHeightAt(cx, cz), z: cz },
      yaw + Math.PI / 2,
      {
        snap: false,
      },
    );
    await frames(30);
    for (const pressAt of [0.6, 1.2, 2.0]) {
      const st = { x: cx - fx * 4, z: cz - fz * 4 };
      await place(st.x, st.z, yaw);
      const n0 = events.length;
      pilot.pts = [{ x: cx + fx * 3, z: cz + fz * 3 }];
      pilot.i = 0;
      pilot.on = true;
      key('KeyW', true);
      let pressed = false;
      const t0 = performance.now();
      while (performance.now() - t0 < 2500) {
        await frame();
        const d = (cx - P.position.x) * fx + (cz - P.position.z) * fz - 1.0;
        if (!pressed && d <= pressAt) {
          key('Space', true);
          pressed = true;
          await frame();
          key('Space', false);
        }
      }
      pilot.on = false;
      key('KeyW', false);
      await frames(20);
      carRes.tries++;
      const ev = events.slice(n0);
      carRes.vaults += ev.length;
      carRes.roof += ev.filter((e) => e.height > 1.25).length;
    }
    try {
      g.vehicles.remove?.(car);
    } catch (e) {
      // range cars may not be removable
    }
    out.push(carRes);
    return out;
  }

  window.__mv = {
    curbs,
    walls,
    walk,
    place,
    curbRuns,
    slide,
    camWall,
    vaultLane,
    clearBuilt,
    frames,
  };
})();

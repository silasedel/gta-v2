// Weapon grip audit, page side (driven by tools/v2/weapons/grip-audit.mjs on the combat range page). Defines window.__ga:
//   __ga.weapon(key)          select it and wait for the library model
//   __ga.state(name, secs)    run a state (idle, walk, run, aim, aimTurn, fire, auto, reload) and measure, every frame,
//                             how deep the gun's mesh goes into Nico's body: torso, upper arms, forearms (the hands
//                             hold it and are left out), head, legs; plus how far the support palm is from the gun's
//                             foregrip (two-handed guns, aiming)
//   __ga.cam(view)            close-up camera on the gun: 'right' | 'left' | 'front' | 'top'
// Body volumes are the hit-zone capsules (src/gameplay/hitZones.js) shrunk by 10 %, so a gun resting on the skin is
// not counted; only geometry inside the body is.
(() => {
  const g = window.game;
  const T = g.THREE;
  const P = g.player;
  const C = g.combat;
  let HZ = null;
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  async function frames(n) {
    for (let i = 0; i < n; i++) {
      await frame();
    }
  }
  const ga = (window.__ga = { verts: [], key: null });

  // a fixed aim point 25 m ahead of Nico, so the close-up cameras never change where he aims
  function aimAhead(yawOff = 0) {
    const h = P.heading + yawOff;
    C.aimTarget = new T.Vector3(
      P.position.x + Math.sin(h) * 25,
      P.position.y + 1.45,
      P.position.z + Math.cos(h) * 25,
    );
  }

  function sampleVerts(model) {
    const out = [];
    model.updateMatrixWorld(true);
    const inv = model.matrixWorld.clone().invert();
    model.traverse((m) => {
      if (!m.isMesh || !m.geometry?.attributes?.position) {
        return;
      }
      const pos = m.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 150));
      for (let i = 0; i < pos.count; i += step) {
        const v = new T.Vector3().fromBufferAttribute(pos, i);
        const lz = v.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv).z;
        out.push({ m, v, lz });
      }
    });
    return out;
  }

  ga.weapon = async (key) => {
    HZ = HZ || (await import('/src/gameplay/hitZones.js'));
    // back to the same open spot for every weapon (the walk / run states carry him forward)
    g.teleport(-60, 0, -40, Math.PI);
    g.weapons.give(key, 500);
    g.weapons.select(key);
    ga.key = key;
    C.aimTarget = null;
    g.combatInput = g.combatInput || {};
    g.combatInput.aim = null;
    g.combatInput.fire = null;
    for (let i = 0; i < 300; i++) {
      await frame();
      const m = g.weapons.heldModel();
      if (m && m.children.some((c) => /^lib-/.test(c.name))) {
        break;
      }
    }
    await frames(20);
    const m = g.weapons.heldModel();
    ga.model = m;
    ga.verts = m ? sampleVerts(m) : [];
    return {
      model: !!m,
      lib: m?.userData?.lib,
      hold: m?.userData?.hold,
      verts: ga.verts.length,
    };
  };

  const GROUP = {
    torso_upper: 'torso',
    torso_lower: 'torso',
    upperarm_l: 'upperArmL',
    upperarm_r: 'upperArmR',
    forearm_l: 'forearmL',
    forearm_r: 'forearmR',
    head: 'head',
    neck: 'head',
  };
  const _w = new T.Vector3();
  const _p = new T.Vector3();
  const _q = new T.Vector3();
  let lastT = 0;
  function segDist(p, a, b) {
    _p.subVectors(b, a);
    const L2 = _p.lengthSq();
    const raw = L2 > 1e-9 ? _q.subVectors(p, a).dot(_p) / L2 : 0;
    lastT = raw;
    const t = Math.max(0, Math.min(1, raw));
    return p.distanceTo(_q.copy(a).addScaledVector(_p, t));
  }
  // deepest gun vertex inside each body part this frame (m)
  function measure(acc) {
    const m = ga.model;
    if (!m || !m.visible) {
      return;
    }
    const ch = g.playerCharacter;
    ch.root.updateMatrixWorld(true);
    m.updateMatrixWorld(true);
    const segs = HZ.limbSegments(ch, []);
    const hr = ch.getBone('RightHand')?.getWorldPosition(new T.Vector3());
    const hl = ch.getBone('LeftHand')?.getWorldPosition(new T.Vector3());
    const body = segs.filter((s) => {
      if (!GROUP[s.key]) {
        return false;
      }
      // the hands hold the gun: their capsules are left out
      if (hr && s.a.distanceTo(hr) < 0.01) {
        return false;
      }
      if (hl && s.a.distanceTo(hl) < 0.01) {
        return false;
      }
      return true;
    });
    for (const { m: mesh, v, lz } of ga.verts) {
      _w.copy(v).applyMatrix4(mesh.matrixWorld);
      for (const s of body) {
        const pen = s.r * 0.9 - segDist(_w, s.a, s.b);
        // the forearm capsule's rounded end reaches past the wrist into the palm, where the grip belongs
        if (pen > 0 && /forearm/.test(s.key) && lastT > 0.9) {
          continue;
        }
        if (pen > 0) {
          let k = GROUP[s.key];
          // a long gun's stock in the shoulder pocket (aiming and at low ready) is the hold itself: counted apart
          if (
            k === 'torso' &&
            ga.model.userData.hold === 'long' &&
            lz < -0.12
          ) {
            k = 'stockInShoulder';
          }
          acc.clip[k] = Math.max(acc.clip[k] || 0, pen);
        }
      }
    }
    // aim accuracy (Nov 21): the barrel's angle off the line from the gun to the aim point, degrees
    if (acc.support && C.aimTarget) {
      const z = new T.Vector3(0, 0, 1)
        .transformDirection(m.matrixWorld)
        .normalize();
      const o = new T.Vector3().setFromMatrixPosition(m.matrixWorld);
      const want = C.aimTarget.clone().sub(o).normalize();
      const deg = (Math.acos(Math.min(1, z.dot(want))) * 180) / Math.PI;
      (acc._aim = acc._aim || []).push(deg);
    }
    // support palm vs. the foregrip (two-handed guns while the support hand is on)
    const ud = m.userData;
    if (ud.twoHand && ud.leftGrip && hl && acc.support) {
      const lg = m.localToWorld(ud.leftGrip.clone());
      const mid = ch
        .getBone('LeftHandMiddle1')
        ?.getWorldPosition(new T.Vector3());
      const palm = mid ? hl.clone().lerp(mid, 0.55) : hl;
      acc.supportErr = Math.max(acc.supportErr || 0, palm.distanceTo(lg));
    }
  }

  ga.measure = measure;
  ga.state = async (name, secs = 1.2) => {
    const cin = g.combatInput;
    g.testKeys.clear();
    cin.aim = null;
    cin.fire = null;
    C.aimTarget = null;
    const acc = { state: name, clip: {}, support: false, frames: 0 };
    const aim = ['aim', 'aimTurn', 'fire', 'auto', 'walkAim'].includes(name);
    if (aim) {
      aimAhead();
      cin.aim = true;
      acc.support = true;
    }
    if (name === 'walk' || name === 'walkAim') {
      g.testKeys.add('KeyW');
    }
    if (name === 'run') {
      g.testKeys.add('KeyW');
      g.testKeys.add('ShiftLeft');
    }
    if (name === 'reload') {
      P.clip[ga.key] = 1;
      g.testPress('KeyR');
    }
    await frames(aim ? 25 : 10);
    const t0 = performance.now();
    let shots = 0;
    while (performance.now() - t0 < secs * 1000) {
      const k = (performance.now() - t0) / (secs * 1000);
      if (name === 'aimTurn') {
        aimAhead(Math.sin(k * Math.PI * 2) * 1.0);
      }
      if (name === 'fire' && shots < 3 && k > shots / 3) {
        cin.fireOnce = true;
        shots++;
      }
      if (name === 'auto') {
        cin.fire = true;
      }
      await frame();
      measure(acc);
      acc.frames++;
    }
    cin.fire = null;
    g.testKeys.clear();
    for (const k in acc.clip) {
      acc.clip[k] = +acc.clip[k].toFixed(3);
    }
    if (acc.supportErr !== undefined) {
      acc.supportErr = +acc.supportErr.toFixed(3);
    }
    if (acc._aim) {
      const a = acc._aim.slice().sort((x, y) => x - y);
      acc.aimErrDegP50 = +a[Math.floor(a.length / 2)].toFixed(2);
      acc.aimErrDegMax = +a[a.length - 1].toFixed(2);
      delete acc._aim;
    }
    return acc;
  };

  // aim, then a single shot; the camera is frozen 2 frames after (mid recoil) for the sheet
  ga.midRecoil = async () => {
    aimAhead();
    g.combatInput.aim = true;
    await frames(30);
    g.combatInput.fireOnce = true;
    await frames(3);
    g.timeScaleFreeze = true;
    return 1;
  };

  // close-up cameras around the gun (the aim point stays fixed, see aimAhead)
  ga.cam = (view) => {
    g.cameraOverride = (dt, cam) => {
      const m = ga.model;
      if (!m) {
        return false;
      }
      let c = m.getWorldPosition(new T.Vector3());
      // hand close-ups: 0.35 m from the hand, from the outside and a little below
      if (view === 'handR' || view === 'handL') {
        const hb = g.playerCharacter.getBone(
          view === 'handR' ? 'RightHand' : 'LeftHand',
        );
        const mid = g.playerCharacter.getBone(
          view === 'handR' ? 'RightHandMiddle1' : 'LeftHandMiddle1',
        );
        c = hb
          .getWorldPosition(new T.Vector3())
          .lerp(mid.getWorldPosition(new T.Vector3()), 0.6);
        const s0 = view === 'handR' ? 1 : -1;
        const hh = P.heading;
        cam.position.set(
          c.x - Math.cos(hh) * 0.3 * s0 + Math.sin(hh) * 0.12,
          c.y - 0.06,
          c.z + Math.sin(hh) * 0.3 * s0 + Math.cos(hh) * 0.12,
        );
        cam.lookAt(c);
        cam.fov = 40;
        cam.updateProjectionMatrix();
        return true;
      }
      const h = P.heading;
      const fx = Math.sin(h);
      const fz = Math.cos(h);
      const rx = -fz;
      const rz = fx;
      const d = 0.75;
      const off = {
        right: [rx * d + fx * 0.15, 0.08, rz * d + fz * 0.15],
        left: [-rx * d + fx * 0.25, 0.12, -rz * d + fz * 0.25],
        front: [fx * d * 1.1 + rx * 0.25, 0.1, fz * d * 1.1 + rz * 0.25],
        top: [-fx * 0.35 + rx * 0.3, 0.75, -fz * 0.35 + rz * 0.3],
      }[view];
      cam.position.set(c.x + off[0], c.y + off[1], c.z + off[2]);
      cam.lookAt(c.x + fx * 0.05, c.y, c.z + fz * 0.05);
      cam.fov = 40;
      cam.updateProjectionMatrix();
      return true;
    };
  };
  ga.camOff = () => {
    g.cameraOverride = null;
  };
  ga.aim = (on) => {
    if (on) {
      aimAhead();
    } else {
      C.aimTarget = null;
    }
    g.combatInput.aim = on ? true : null;
  };
  ga.frames = frames;
})();

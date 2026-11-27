// Trailer shot list (data). capture.mjs films these; cut.mjs edits the clips to the music (docs/v2/trailer/edit_list.json).
//
// A shot: id, title, dur (s), time (hour; timeRate = game minutes per real second for a time-lapse), weather, cam (a
// rig.js camera path, or 'cutscene' to film a story scene through its own camera), look (cinema overrides), clips
// (several windows of one run: { id, at, dur }, `at` on shot.clock or on the time since the roll), and page functions
// setup / onRoll / teardown (R, game, S): R = tools/v2/trailer/rig.js. A setup may return { cam } computed from what it
// found. Page functions travel as source text: they may only use their arguments and browser globals.

// the clock of the story scene that is playing (NaN when none)
const CS_CLOCK = 'game.story.cutscenes.active?.t ?? NaN';

export const SHOTS = [
  // ------------------------------------------------------------------ the city
  {
    id: 'skyline_sunrise',
    title: 'Aerial sunrise over the Miami skyline',
    dur: 4.5,
    time: 6.6,
    timeRate: 3,
    weather: 'partly',
    async setup(R) {
      await R.teleport(420, -110, 0);
      R.hidePlayer(true);
    },
    cam: {
      keys: [
        { t: 0, pos: [40, 150, -55], look: [1500, 60, -210], fov: 42 },
        { t: 1, pos: [150, 143, -82], look: [1500, 45, -205], fov: 40 },
      ],
      ease: 'linear',
      handheld: 0.15,
    },
  },
  {
    id: 'downtown_night_aerial',
    title: 'Downtown at night from the air',
    dur: 4,
    time: 22.3,
    weather: 'clear',
    async setup(R) {
      await R.teleport(420, -110, 0);
      R.hidePlayer(true);
    },
    cam: {
      keys: [
        { t: 0, pos: [760, 165, -430], look: [380, 45, -90], fov: 40 },
        { t: 1, pos: [800, 150, -250], look: [390, 50, -110], fov: 38 },
      ],
      ease: 'linear',
      handheld: 0.15,
    },
  },
  {
    id: 'downtown_night_street',
    title: 'Neon street level downtown, traffic',
    dur: 4,
    time: 22.4,
    weather: 'clear',
    async setup(R, game) {
      game.vehicles.trafficDebug.target = 24;
      const rp = R.roadPoint(470, -60) || { x: 470, z: -60, heading: 0 };
      await R.teleport(rp.x + 8, rp.z + 8, 0);
      R.hidePlayer(true);
      await R.sleep(6000);
      const fx = Math.sin(rp.heading);
      const fz = Math.cos(rp.heading);
      // over the middle of the avenue (no palms or poles in the lens), sinking toward the traffic as it flies on
      return {
        cam: {
          keys: [
            { t: 0, pos: [rp.x - fx * 30, 22, rp.z - fz * 30], look: [rp.x + fx * 160, 14, rp.z + fz * 160], fov: 50 },
            { t: 1, pos: [rp.x + fx * 8, 11, rp.z + fz * 8], look: [rp.x + fx * 170, 9, rp.z + fz * 170], fov: 48 },
          ],
          ease: 'linear',
          handheld: 0.25,
        },
      };
    },
  },
  // ------------------------------------------------------------------ the Keys
  {
    id: 'keys_bridge_drive',
    title: 'The Keys bridge drive at golden hour',
    dur: 5.5,
    time: 18.15,
    weather: 'partly',
    prestream: 0,
    async setup(R, game) {
      game.vehicles.trafficDebug.target = 6;
      await R.teleport(-3735, 6440, 0);
      R.hidePlayer(true);
      await R.sleep(8000);
      // the long bridge (road graph edge 3081), eastbound
      const t = 0.35;
      const v = game.vehicles.spawn('sports', { x: -4070 + 670 * t, y: 7, z: 6293 + 208 * t }, 1.27, { ai: true });
      try {
        game.vehicles.addDriver(v);
      } catch (e) {
        /* */
      }
      window.__shotCar = v;
      R.trackObject('car', v.mesh);
      await R.sleep(4500);
      return { speed: v.speed };
    },
    cam: {
      follow: 'car',
      keys: [
        { t: 0, pos: [-6.0, 1.1, 4.5], look: [0, 0.8, 0.5], fov: 34 },
        { t: 1, pos: [-5.2, 1.4, 0.5], look: [0, 0.85, 2.5], fov: 36 },
      ],
      ease: 'inOut',
      handheld: 0.35,
      streamR: 120,
    },
    teardown(R, game) {
      try {
        game.vehicles.remove?.(window.__shotCar);
      } catch (e) {
        /* */
      }
    },
  },
  {
    id: 'keys_bridge_aerial',
    title: 'The Keys bridge from the air, into the sun',
    dur: 4.5,
    time: 18.15,
    weather: 'partly',
    prestream: 0,
    async setup(R, game) {
      game.vehicles.trafficDebug.target = 6;
      await R.teleport(-3735, 6440, 0);
      R.hidePlayer(true);
      await R.sleep(8000);
      const t = 0.1;
      const v = game.vehicles.spawn('sports', { x: -4070 + 670 * t, y: 7, z: 6293 + 208 * t }, 1.27, { ai: true });
      try {
        game.vehicles.addDriver(v);
      } catch (e) {
        /* */
      }
      R.trackObject('car', v.mesh);
      await R.sleep(3000);
    },
    cam: {
      keys: [
        { t: 0, pos: [-4040, 30, 6262], look: [-3800, 2, 6382], fov: 42 },
        { t: 1, pos: [-3990, 26, 6280], look: [-3740, 2, 6400], fov: 40 },
      ],
      ease: 'linear',
      handheld: 0.2,
    },
  },
  // ------------------------------------------------------------------ the Everglades
  {
    id: 'everglades_airboat_tower',
    title: 'Airboat run past the lookout tower',
    dur: 4.5,
    time: 16.9,
    weather: 'partly',
    prestream: 0,
    async setup(R, game) {
      await R.teleport(-1677, -879, Math.PI);
      await R.waitFor(() => game.everglades?.parts?.tower?.spot, 40000);
      R.hidePlayer(true);
      await R.sleep(6000);
      // an airboat with a captain at the stick (the glades traffic pilot) on a line that runs past the tower's
      // south-east side and on into the low sun
      const AP = await import('/src/vehicles/boats/airboatPilot.js');
      const b = game.boatSystem.spawn('airboat', { x: -1824, z: -988 }, -2.05);
      const route = [
        { x: -1870, z: -1010 },
        { x: -1893, z: -1040 },
        { x: -1930, z: -1052 },
        { x: -1965, z: -1040 },
      ];
      const pilot = AP.createPilot(b, { route, isWater: (x, z) => game.city.isWater(x, z), cruise: 13 });
      try {
        AP.seatCaptain(game, b);
      } catch (e) {
        /* */
      }
      window.__pilotTick = (dt) => pilot.update(dt);
      game.updaters.push(window.__pilotTick);
      window.__shotBoat = b;
      await R.sleep(1200);
      return { ok: true };
    },
    cam: {
      keys: [
        // low on the water south of the tower, sun behind the lens: the boat comes at us past the tower legs
        { t: 0, pos: [-1889, 1.6, -1052], look: [-1878, 3.5, -990], fov: 52 },
        { t: 1, pos: [-1891, 1.9, -1054], look: [-1885, 4.5, -995], fov: 50 },
      ],
      ease: 'linear',
      handheld: 0.45,
      clampGround: false,
    },
    teardown(R, game) {
      const i = game.updaters.indexOf(window.__pilotTick);
      if (i >= 0) game.updaters.splice(i, 1);
    },
  },
  // ------------------------------------------------------------------ night, the law
  {
    id: 'police_chase_night',
    title: 'Police chase with lights at night',
    dur: 4.5,
    time: 22.5,
    weather: 'clear',
    prestream: 0,
    reload: true,
    async setup(R, game) {
      R.keepAlive();
      game.vehicles.trafficDebug.target = 0;
      const F = R.edgeFrame(1115); // NW 14th St, a straight kilometer
      const p0 = F.at(120, 0);
      await R.teleport(p0.x + 12, p0.z + 12, 0);
      R.hidePlayer(true);
      await R.sleep(6000);
      R.hidePlayer(false);
      // Nico in a muscle car on the autopilot down the right lane, two cruisers on his tail
      const s0 = F.at(120, 1.9);
      const v = await R.driveCar('muscle', s0.x, s0.z, { heading: s0.h, color: 0x7a0d12, exact: true });
      const A = R.autopilot(17);
      A.route = F.route(140, 1000, 1.9);
      A.i = 0;
      A.on = true;
      const cops = [];
      for (const [back, off] of [[16, 1.9], [30, -1.6]]) {
        const q = F.at(120 - back, off);
        const c = game.vehicles.spawn('police', { x: q.x, y: game.city.groundHeightAt(q.x, q.z) + 0.6, z: q.z }, q.h, { ai: true });
        try {
          game.vehicles.addDriver(c);
          c.siren(true);
          c.setChaseTarget(v);
        } catch (e) {
          /* */
        }
        cops.push(c);
      }
      window.__shotCops = cops;
      await R.sleep(3500);
      R.trackObject('car', v.mesh);
      return { speed: v.speed };
    },
    // ahead of his car, low, looking back down the road at him and the lights behind
    cam: {
      follow: 'car',
      keys: [
        { t: 0, pos: [1.8, 1.0, 9.5], look: [0, 1.1, -12], fov: 38 },
        { t: 1, pos: [-2.2, 1.4, 8.0], look: [0, 1.1, -14], fov: 40 },
      ],
      ease: 'linear',
      handheld: 0.6,
    },
    teardown(R, game) {
      if (R.ap) R.ap.on = false;
    },
  },
  {
    id: 'military_convoy',
    title: 'Five stars: the military convoy rolls in',
    dur: 4.5,
    time: 17.3,
    weather: 'partly',
    prestream: 0,
    reload: true,
    async setup(R, game) {
      game.vehicles.trafficDebug.target = 0;
      const F = R.edgeFrame(1115);
      const c = F.at(330, 0);
      await R.teleport(c.x + 12, c.z + 12, 0);
      R.hidePlayer(true);
      await R.sleep(6000);
      // three olive Humvees in a column, coming down the right lane
      const hv = [];
      for (let i = 0; i < 3; i++) {
        const p = F.at(230 - i * 17, 1.9);
        const v = game.vehicles.spawn('humvee1', { x: p.x, y: game.city.groundHeightAt(p.x, p.z) + 0.8, z: p.z }, p.h, {
          ai: true,
          color: 0x4b5320,
        });
        // no seated driver: the Humvee's seat anchor puts him on the hood (Nov 21)
        hv.push(v);
      }
      await R.sleep(8000);
      R.trackObject('lead', hv[0].mesh);
      const lead = hv[0].body.translation();
      const s = F.project(lead.x, lead.z);
      const c0 = F.at(s + 55, -0.9);
      const c1 = F.at(s + 50, -1.2);
      const l0 = F.at(s - 20, 2);
      return {
        cam: {
          keys: [
            { t: 0, pos: [c0.x, 0.8, c0.z], look: [l0.x, 1.8, l0.z], fov: 30 },
            { t: 1, pos: [c1.x, 1.1, c1.z], look: 'track:lead', lookUp: 1.6, fov: 36 },
          ],
          ease: 'inOut',
          handheld: 0.5,
        },
      };
    },
  },
  // ------------------------------------------------------------------ the beach
  {
    id: 'beach_aerial',
    title: 'South Beach from the air',
    dur: 4,
    time: 11.2,
    weather: 'clear',
    async setup(R, game) {
      await R.teleport(2350, 660, 0);
      R.hidePlayer(true);
      await R.sleep(3000);
      let xs = 2400;
      while (xs < 3200 && !game.city.isWater(xs, 660)) xs += 4;
      return {
        xs,
        cam: {
          keys: [
            { t: 0, pos: [xs + 110, 48, 520], look: [xs - 30, 0, 690], fov: 44 },
            { t: 1, pos: [xs + 95, 40, 640], look: [xs - 35, 0, 820], fov: 42 },
          ],
          ease: 'linear',
          handheld: 0.2,
        },
      };
    },
  },
  {
    id: 'beach_swim',
    title: 'Mari swims in toward South Beach',
    dur: 4,
    time: 11.4,
    weather: 'clear',
    prestream: 0,
    async setup(R, game) {
      try {
        if (game.characters) game.characters.locked = false;
        await game.characters?.switchTo?.('mari', { instant: true });
      } catch (e) {
        /* */
      }
      await R.teleport(2350, 660, 0);
      await R.sleep(2000);
      let xs = 2400;
      while (xs < 3200 && !game.city.isWater(xs, 660)) xs += 4;
      // deep water (the swim state needs more than 1.25 m), heading for the beach
      await R.teleport(xs + 70, 660, -Math.PI / 2, -0.12);
      game.cameraYaw = Math.PI / 2;
      await R.sleep(3000);
      const inp = game.input;
      const down0 = inp.down.bind(inp);
      inp.down = (k) => (k === 'KeyW' ? true : down0(k));
      window.__swimUndo = () => {
        inp.down = down0;
      };
      await R.sleep(2500);
      const P = game.player.position;
      R.track('swimmer', () => ({ x: P.x, y: P.y, z: P.z, heading: game.player.heading ?? -Math.PI / 2 }));
      return { swimming: !!game.player.swimming };
    },
    // low over the water beside her, swinging behind her shoulder onto the beach and the hotels ahead
    cam: {
      follow: 'swimmer',
      keys: [
        { t: 0, pos: [3.4, 1.7, 1.2], look: [0, 1.15, 1.0], fov: 38 },
        { t: 1, pos: [3.0, 1.9, -2.4], look: [-0.3, 1.2, 3.0], fov: 40 },
      ],
      ease: 'inOut',
      handheld: 0.6,
      clampGround: false,
    },
    teardown(R, game) {
      window.__swimUndo?.();
      try {
        game.characters?.switchTo?.('nico', { instant: true });
      } catch (e) {
        /* */
      }
    },
  },
  // ------------------------------------------------------------------ Miami Beach nights
  {
    id: 'casino_tower_night',
    title: 'The Golden Palm casino tower at night',
    dur: 4,
    time: 21.6,
    weather: 'clear',
    async setup(R) {
      await R.teleport(2240, -300, 0);
      R.hidePlayer(true);
      await R.sleep(4000);
    },
    // from over the ocean side: the tower in front, the downtown skyline across the bay behind it
    cam: {
      keys: [
        { t: 0, pos: [2400, 58, -250], look: [2183, 48, -372], fov: 36 },
        { t: 1, pos: [2335, 46, -290], look: [2183, 50, -372], fov: 33 },
      ],
      ease: 'linear',
      handheld: 0.2,
    },
  },
  {
    id: 'yacht_orbit_dusk',
    title: 'The yacht party at dusk',
    dur: 4.5,
    time: 19.55,
    weather: 'partly',
    async setup(R, game) {
      await R.teleport(2060, 330, 0);
      const Y = await R.waitFor(() => game.yachtParty?.state?.yacht, 40000);
      R.hidePlayer(true);
      await R.sleep(4000);
      const o = (a, r, y) => [Y.x + Math.sin(Y.heading + a) * r, y, Y.z + Math.cos(Y.heading + a) * r];
      return {
        cam: {
          keys: [
            { t: 0, pos: o(1.9, 34, 4.5), look: [Y.x, 4, Y.z], fov: 38 },
            { t: 0.5, pos: o(1.55, 30, 6), look: [Y.x, 4, Y.z], fov: 38 },
            { t: 1, pos: o(1.2, 28, 7.5), look: [Y.x, 4.5, Y.z], fov: 38 },
          ],
          ease: 'linear',
          handheld: 0.3,
          clampGround: false,
        },
      };
    },
  },
  {
    id: 'yacht_party_moment',
    title: 'Walking onto the yacht party (story moment)',
    time: 19.55,
    cam: 'cutscene',
    clock: CS_CLOCK,
    clips: [
      { id: 'yacht_party_a', at: 0.4, dur: 4 },
      { id: 'yacht_party_b', at: 4.6, dur: 4 },
    ],
    async setup(R, game) {
      await R.clearStory();
      await R.teleport(2060, 330, 0);
      await R.waitFor(() => game.yachtParty?.state?.yacht, 40000);
      await R.sleep(3000);
      try {
        game.story.state.set('moment.yachtJoin', false);
      } catch (e) {
        /* */
      }
      game.yachtParty.admit('list');
      const cs = await R.waitFor(() => {
        const c = game.story.cutscenes.active;
        return c && c.t > 0.05 ? c : null;
      }, 30000, 50);
      if (!cs) throw new Error('no yacht moment');
    },
  },
  // ------------------------------------------------------------------ the subway
  {
    id: 'subway_ride',
    title: 'Riding the subway under downtown',
    dur: 4.5,
    prestream: 0,
    async setup(R, game) {
      const M = game.metro;
      const L = M.landing(M.stations[2]);
      await R.teleport(L.x, L.z, 0);
      await R.waitFor(() => M.built?.has?.(2), 30000);
      const w = M.W(2, 30, 0.887, 9);
      game.player.body.setTranslation({ x: w.x, y: w.y + 0.9, z: w.z }, true);
      game.player.position.set(w.x, w.y, w.z);
      R.hidePlayer(true);
      // a train with its cars built, rolling (riders aboard), filmed from inside its second car
      const tr = await R.waitFor(() => {
        for (const t of M.trains) if (t.mesh && t.st.phase === 'run' && t.st.v > 8) return t;
        return null;
      }, 240000, 200);
      if (!tr) throw new Error('no train running');
      const car = tr.mesh.cars[Math.min(1, tr.mesh.cars.length - 1)].group;
      R.trackObject('car', car);
      window.__trainCar = car;
      return { v: tr.st.v };
    },
    cam: {
      follow: 'car',
      keys: [
        { t: 0, pos: [0.6, 1.75, -6.5], look: [-0.2, 1.45, 6], fov: 52 },
        { t: 1, pos: [0.4, 1.7, -4.5], look: [-0.3, 1.4, 8], fov: 50 },
      ],
      ease: 'linear',
      handheld: 0.5,
      clampGround: false,
    },
  },
  // ------------------------------------------------------------------ the story
  {
    id: 'opening',
    title: 'Nico and Mari meet in the rain; two years later, the cell block',
    reload: true,
    cam: 'cutscene',
    clock: CS_CLOCK,
    clips: [
      // the scene's shots run back to back with 0.4 s more than their dur each (src/story/cutscene.js)
      { id: 'meet_mari_close', at: 19.6, dur: 3.6 },
      { id: 'meet_nico_close', at: 31.0, dur: 3.6 },
      { id: 'meet_rain_crane', at: 35.6, dur: 4.5 },
      { id: 'prison_corridor', at: 45.6, dur: 3.6 },
      { id: 'prison_cell_window', at: 56.0, dur: 4.0 },
    ],
    async setup(R) {
      return { cs: await R.startScene('intro2.opening', 0, 'opening.meet') };
    },
  },
  {
    id: 'robbery',
    title: 'The MoneyShift robbery: Mari crosses to the payday store',
    reload: true,
    cam: 'cutscene',
    clock: CS_CLOCK,
    clips: [
      { id: 'robbery_awning', at: 0.4, dur: 4.2 },
      { id: 'robbery_mari_face', at: 5.8, dur: 3.6 },
      { id: 'robbery_neon', at: 10.8, dur: 4.2 },
    ],
    async setup(R) {
      return { cs: await R.startScene('intro2.robbery', 0, 'robbery.cafe') };
    },
    async teardown(R) {
      await R.clearStory();
    },
  },
  {
    id: 'arrest',
    title: 'Dye pack, lights, cuffs outside the cafe',
    reload: true,
    cam: 'cutscene',
    clock: CS_CLOCK,
    clips: [
      { id: 'arrest_a', at: 3.5, dur: 4 },
      { id: 'arrest_b', at: 9.0, dur: 4 },
    ],
    async setup(R) {
      return { cs: await R.startScene('intro2.arrest', 0, 'arrest.cafe') };
    },
    async teardown(R) {
      await R.clearStory();
    },
  },
  {
    id: 'swamp',
    title: 'The swamp camp: arrival',
    reload: true,
    cam: 'cutscene',
    clock: CS_CLOCK,
    clips: [
      { id: 'swamp_slough', at: 0.6, dur: 4 },
      { id: 'swamp_camp_armed', at: 6.8, dur: 4.2 },
      { id: 'swamp_nico_pistol', at: 13.5, dur: 3.4 },
    ],
    async setup(R) {
      return { cs: await R.startScene('intro2.swamp', 0, 'intro2.swamp.arrival') };
    },
  },
  {
    id: 'swamp_fight',
    title: 'The swamp fight: the camp opens fire',
    dur: 4.5,
    prestream: 0,
    reload: true,
    time: 18,
    async setup(R, game) {
      // the staging of tools/v2/story/intro2_camp_shots.mjs 'fight': Nico in the yard, the gang alerted
      const ok = await game.story.startMission('intro2.swamp', { checkpoint: 1 });
      if (!ok) throw new Error('swamp refused');
      await R.waitFor(() => {
        const cs = game.story.cutscenes.active;
        if (cs) cs.skipped = true;
        const r = game.story.active;
        return r && !r.starting && r.index >= 1 && r.ctx?.data?.camp?.spots;
      }, 120000, 500);
      const ctx = game.story.active.ctx;
      const sp = ctx.data.camp.spots;
      const P = game.player;
      window.__keepAliveT = setInterval(() => {
        P.health = 100;
      }, 100);
      const G = game.gameplay?.G;
      if (G) G.damagePlayer = () => {};
      try {
        game.weapons.give('pistol', 120);
        game.weapons.equip?.('pistol');
      } catch (e) {
        /* */
      }
      await R.teleport(sp.center.x + 3, sp.center.z + 8, Math.PI);
      ctx.data.crew?.alert('shots');
      await R.sleep(2500);
      const c = sp.center;
      return {
        cam: {
          keys: [
            { t: 0, pos: [c.x - 3.5, 1.6, c.z + 11.5], look: [c.x + 7, 1.5, c.z - 5], fov: 48 },
            { t: 1, pos: [c.x - 2.0, 1.8, c.z + 10.5], look: [c.x + 7, 1.6, c.z - 5], fov: 46 },
          ],
          ease: 'linear',
          handheld: 0.9,
        },
      };
    },
    onRoll(R, game) {
      // fire back like a player: aim held, a shot every third of a second (game.combatInput, src/gameplay/weapons.js)
      const vin = (game.combatInput = game.combatInput || {});
      vin.aim = true;
      let t = 0;
      window.__fireTick = (dt) => {
        t += dt;
        if (t > 0.33) {
          t = 0;
          vin.fireOnce = true;
        }
      };
      game.updaters.push(window.__fireTick);
      window.__fightUndo = () => {
        vin.aim = null;
        const i = game.updaters.indexOf(window.__fireTick);
        if (i >= 0) game.updaters.splice(i, 1);
      };
      return Promise.resolve();
    },
    async teardown(R) {
      window.__fightUndo?.();
      await R.clearStory();
    },
  },
  {
    id: 'seaplane_takeoff',
    title: 'Seaplane takeoff over the bay at sunset',
    dur: 4.5,
    time: 18.2,
    weather: 'partly',
    prestream: 0,
    async setup(R, game) {
      await R.clearStory();
      // a long open reach of Biscayne Bay (x 1150, z -800 .. -1500), heading north
      const x0 = 1150;
      const z0 = -820;
      await R.teleport(1000, -900, 0);
      await R.sleep(5000);
      R.hidePlayer(true);
      const A = await game.air.spawn('floatplane', { x: x0, y: -0.12, z: z0 }, Math.PI);
      A.active = true;
      A.locked = true;
      const S0 = { x: x0, z: z0, y: -0.1, h: Math.PI, v: 14, t: 0 };
      window.__plane = S0;
      A.ap = (AA, S, dt) => {
        S0.t += dt;
        S0.v = Math.min(42, S0.v + 7 * dt);
        if (S0.v > 30) S0.y += Math.min(6, (S0.v - 30) * 0.9) * dt;
        S0.x += Math.sin(S0.h) * S0.v * dt;
        S0.z += Math.cos(S0.h) * S0.v * dt;
        const pitch = S0.v > 30 ? Math.min(0.16, (S0.v - 30) * 0.03) : 0.02;
        S.pos.set(S0.x, S0.y, S0.z);
        const e = new S.q.constructor();
        S.q.setFromAxisAngle(S.pos.clone().set(0, 1, 0), S0.h);
        e.setFromAxisAngle(S.pos.clone().set(1, 0, 0), -pitch);
        S.q.multiply(e);
        S.vel.set(Math.sin(S0.h) * S0.v, 0, Math.cos(S0.h) * S0.v);
        if (S.w) S.w.set(0, 0, 0);
        if (S.ctl) {
          S.ctl.throttle = 1;
          S.ctl.brake = 0;
        }
      };
      R.track('plane', () => ({ x: S0.x, y: S0.y, z: S0.z, heading: S0.h }));
      // let it run up on the floats first
      await R.sleep(1500);
      return { ok: true };
    },
    cam: {
      follow: 'plane',
      keys: [
        { t: 0, pos: [-11, 1.2, 16], look: [0, 1.2, 0], fov: 36 },
        { t: 1, pos: [-16, 2.2, -1], look: [0, 1.6, 3], fov: 40 },
      ],
      ease: 'linear',
      handheld: 0.5,
      clampGround: false,
    },
  },
  {
    id: 'casino_floor',
    title: 'Inside the Golden Palm: the casino floor',
    dur: 4,
    prestream: 0,
    reload: true,
    async setup(R, game) {
      await R.clearStory();
      const ok = await game.story.startMission('story3.casino', { checkpoint: 2 });
      if (!ok) throw new Error('casino refused');
      const C = await R.waitFor(() => game.story.active?.ctx?.data?.C, 90000);
      if (!C) throw new Error('casino set not built');
      await R.waitFor(() => !game.story.cutscenes.active, 30000);
      await R.sleep(4000);
      R.hidePlayer(true);
      const a = C.spot('slots');
      const b = C.spot('cage');
      const y = (a.y ?? game.player.position.y) + 1.7;
      return {
        cam: {
          keys: [
            { t: 0, pos: [a.x - (b.x - a.x) * 0.25, y + 0.4, a.z - (b.z - a.z) * 0.25], look: [b.x, y - 0.4, b.z], fov: 50 },
            { t: 1, pos: [a.x + (b.x - a.x) * 0.1, y, a.z + (b.z - a.z) * 0.1], look: [b.x, y - 0.6, b.z], fov: 48 },
          ],
          ease: 'inOut',
          handheld: 0.4,
          clampGround: false,
        },
      };
    },
    async teardown(R) {
      await R.clearStory();
    },
  },
  {
    id: 'necklace',
    title: 'Nico gives Mari the necklace at golden hour',
    reload: true,
    cam: 'cutscene',
    clock: CS_CLOCK,
    clips: [
      { id: 'gift_wide', at: 0.4, dur: 3.2 },
      { id: 'gift_nico', at: 4.0, dur: 3.4 },
      { id: 'gift_mari', at: 10.6, dur: 3.6 },
    ],
    async setup(R) {
      return { cs: await R.startScene('story3.necklace', 6, 's3.necklace.give', 1) };
    },
    async teardown(R) {
      await R.clearStory();
    },
  },
];

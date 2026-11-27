// Story soundscapes (user, Nov 20: "real sound instead of generic background noise in cutscenes"). While an intro part
// runs, the city's zone beds (src/core/audio.js updateBeds: downtown rumble, the shop bed it played in the prison
// cell) are turned off and the part's own, motivated sound plays instead:
//   - loops: real recordings from public/assets/audio/<category>/ (rain, a shop's AC hum, rooftop wind, frogs...);
//   - spot sounds off to one side at a distance, at random intervals: sirens, slammed doors, a helicopter, gulls,
//     distant gunfire, a guard's boots walking past...;
//   - footsteps for the staged cast while they walk (the guard down the corridor), at their feet.
// The prison set picks the prison scene by itself while the player is inside it (the opening ends there).
// Sounds the library does not have yet are listed in docs/v2/briefs/WANTED_FROM_USER.md (the cell block's murmur);
// until they arrive the nearest real sound stands in. Since Nov 20 (night) the block's drone, the fire escape steps
// and the water lapping at the dock and the hull are real recordings too. The prison's own sounds (the
// door buzzer, the guard's keys, the lock, the steel doors) and the police radio are real recordings since Nov 20:
// the cell and office doors play them as they open (doorWatch), the guard's keys jingle on his belt as he walks.
//
//   const sc = createSoundscape(game); sc.setBase('prison'); sc.update(dt) every frame; sc.setBase(null)
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

// Each scene: loops [file, gain, { lp }] and spot sounds { key: 'category:key' (a bank key, variants from its
// index.json), every: [min s, max s], gain, dist: [min m, max m] (sets the muffling), rate: [min, max] }.
// Gains are linear on the ambience bus (beds there are normalized to about -23 LUFS).
const SCENES = {
  // panel 1: night, light rain on a palm street, police a block up
  street_rain: {
    loops: [
      ['ambience/bed_rain_01.ogg', 0.9],
      ['ambience/bed_night_crickets_01.ogg', 0.12],
      ['vehicles/v8_idle.ogg', 0.08], // the car idling at the curb
      // the cruiser up the block: its radio murmurs through the rain (the loop has the squelch gaps)
      ['vehicles/police_radio_01.ogg', 0.05, { lp: 2400 }],
    ],
    spots: [
      {
        key: 'ambience:distant_siren',
        every: [7, 15],
        gain: 0.55,
        dist: [90, 200],
      },
      {
        key: 'vehicles:siren_yelp',
        every: [16, 30],
        gain: 0.22,
        dist: [60, 120],
      },
      { key: 'ambience:thunder', every: [25, 50], gain: 0.4, dist: [300, 600] },
      { key: 'ambience:dog_bark', every: [20, 40], gain: 0.2, dist: [60, 140] },
    ],
  },
  // panels 2-3: a concrete cell block at six in the morning
  prison: {
    loops: [
      ['ambience/ac_hum_02.ogg', 0.35], // ventilation through the block
      ['venues/bed_bar_chatter_01.ogg', 0.05, { lp: 500 }], // the block murmuring behind steel doors
      ['ambience/bed_industrial_01.ogg', 0.4], // the building itself: a low drone through concrete and steel
    ],
    spots: [
      // steel doors slammed somewhere down the block, near and far
      {
        key: 'ambience:cell_door_slam',
        every: [10, 22],
        gain: 0.45,
        dist: [60, 240],
        rate: [0.88, 1.04],
      },
      { walk: 'step_boots_hard', every: [14, 26], gain: 0.3 }, // a guard's boots somewhere on the concrete
      // a door buzzer down the block, a guard's keys passing a corridor away
      {
        key: 'ambience:prison_buzzer',
        every: [35, 70],
        gain: 0.22,
        dist: [120, 220],
      },
      {
        key: 'ambience:keys_jingle',
        every: [25, 50],
        gain: 0.25,
        dist: [40, 90],
      },
      {
        key: 'ambience:distant_siren',
        every: [40, 80],
        gain: 0.15,
        dist: [300, 500],
      },
    ],
  },
  // panel 4: the counselor's office (quiet: an AC unit, the block beyond the door)
  office: {
    loops: [
      ['ambience/ac_hum_01.ogg', 0.4],
      ['venues/bed_bar_chatter_01.ogg', 0.025, { lp: 400 }],
      ['ambience/bed_industrial_01.ogg', 0.16, { lp: 400 }], // the block's drone beyond the door
    ],
    spots: [
      {
        key: 'ambience:cell_door_slam',
        every: [20, 40],
        gain: 0.28,
        dist: [200, 260],
        rate: [0.85, 0.95],
      },
    ],
  },
  // panel 5: the street by the cafe and the payday-loan shop at blue hour
  robbery: {
    loops: [
      ['ambience/bed_downtown_01.ogg', 0.45],
      ['ambience/ac_hum_03.ogg', 0.18], // the shops' wall units
      ['venues/fridge_hum_01.ogg', 0.12],
    ],
    spots: [
      {
        key: 'ambience:distant_horn',
        every: [10, 22],
        gain: 0.4,
        dist: [60, 150],
      },
      { key: 'venues:door_bell', every: [30, 60], gain: 0.3, dist: [6, 12] },
    ],
  },
  // panel 6: rooftops at dusk, a police helicopter
  rooftops: {
    loops: [
      ['ambience/bed_wind_coast_01.ogg', 0.7],
      ['ambience/bed_downtown_02.ogg', 0.35],
    ],
    spots: [
      {
        key: 'ambience:helicopter',
        every: [12, 24],
        gain: 0.7,
        dist: [80, 160],
      },
      {
        key: 'ambience:distant_siren',
        every: [6, 12],
        gain: 0.5,
        dist: [70, 180],
      },
      {
        key: 'footsteps:land_metal',
        every: [18, 35],
        gain: 0.25,
        dist: [8, 20],
      }, // fire escapes clank
      { walk: 'step_metal_stairs', every: [20, 40], gain: 0.22 }, // somebody on a fire escape a building over
    ],
  },
  // panel 7: the arrest outside the cafe
  arrest: {
    loops: [['ambience/bed_downtown_01.ogg', 0.5]],
    spots: [
      {
        key: 'vehicles:siren_wail',
        every: [12, 25],
        gain: 0.3,
        dist: [40, 90],
      },
      {
        key: 'ambience:helicopter',
        every: [25, 45],
        gain: 0.4,
        dist: [120, 220],
      },
    ],
  },
  // panels 8-9: the Keys, open water, the boat and the drop plane
  sea: {
    loops: [
      ['ambience/bed_wind_coast_01.ogg', 0.5],
      ['ambience/bed_beach_01.ogg', 0.15],
      ['ambience/water_lap_01.ogg', 0.35], // water slapping the hull
    ],
    spots: [
      { key: 'ambience:gull', every: [6, 14], gain: 0.4, dist: [20, 60] },
      // the drop plane has its own engine now (src/audio/craft.js); another light plane passes far off now and then
      {
        key: 'ambience:prop_flyby',
        every: [45, 90],
        gain: 0.3,
        dist: [300, 500],
      },
    ],
  },
  // Nico and his crew on the dock
  dock: {
    loops: [
      ['ambience/bed_port_01.ogg', 0.5],
      ['ambience/bed_beach_02.ogg', 0.12],
      ['ambience/water_lap_01.ogg', 0.4], // water lapping at the pilings under the dock
      ['vehicles/boat_diesel.ogg', 0.06, { lp: 1500 }], // a fishing boat idling a few slips down
    ],
    spots: [
      { key: 'ambience:gull', every: [5, 12], gain: 0.45, dist: [15, 50] },
      {
        key: 'ambience:ship_horn',
        every: [40, 80],
        gain: 0.3,
        dist: [300, 600],
      },
    ],
  },
  // panels 10-11: the swamp camp at night
  swamp: {
    loops: [
      ['ambience/bed_swamp_night_01.ogg', 0.85], // crickets and cicadas
      ['ambience/bed_swamp_frogs_01.ogg', 0.7], // frogs close by
      ['ambience/bed_frogs_01.ogg', 0.35], // and further off
    ],
    spots: [
      {
        key: 'combat:distant_gunfire',
        every: [25, 55],
        gain: 0.3,
        dist: [250, 500],
      },
      { key: 'ambience:dog_bark', every: [30, 60], gain: 0.2, dist: [80, 160] },
    ],
  },
  // panel 12: the floatplane over the islands
  seaplane: {
    loops: [['ambience/bed_wind_coast_01.ogg', 0.55]],
    spots: [
      { key: 'ambience:gull', every: [10, 20], gain: 0.3, dist: [30, 80] },
    ],
  },
};

// the set's doors as they move (door.t: 0 shut .. 1 open): what plays when one starts to open or slams shut
const DOOR_CUES = {
  cellDoor: {
    open: [
      ['ambience:prison_buzzer', 0, 0.3, 6],
      ['ambience:cell_door_unlatch', 0.25, 0.55, 3],
    ],
    shut: [['ambience:cell_door_slam', 0, 0.7, 3]],
  },
  officeDoor: {
    open: [
      ['ambience:keys_shake', 0, 0.35, 2],
      ['ambience:lock_turn', 0.45, 0.45, 2],
    ],
    shut: [['ambience:cell_door_slam', 0, 0.4, 4]],
  },
};

// which scene each intro part plays (the prison set overrides while the player is inside it)
export const MISSION_SCENES = {
  'intro2.opening': 'street_rain',
  'intro2.prisonCell': 'prison',
  'intro2.prisonWalk': 'prison',
  'intro2.counselor1': 'office',
  'intro2.robbery': 'robbery',
  'intro2.escape': 'rooftops',
  'intro2.arrest': 'arrest',
  'intro2.counselor2': 'office',
  'intro2.switchNico': 'dock',
  'intro2.smuggling': 'sea',
  'intro2.packages': 'sea',
  'intro2.swamp': 'swamp',
  'intro2.seaplane': 'seaplane',
  'intro2.home': null,
};

const rnd = (a, b) => a + Math.random() * (b - a);

export function createSoundscape(game) {
  const buffers = new Map(); // file -> Promise<AudioBuffer | null>
  const indexes = new Map(); // category -> Promise<index.json>
  const loops = new Map(); // file -> { src, g } (null while it loads)
  let scene = null;
  let name = null;
  let base = null; // the running mission's scene
  let spotT = [];
  const stepT = new WeakMap();
  const keysT = new WeakMap();
  const doorT = new WeakMap();

  const ctxOf = () => game.audio?.ctx || null;
  const bus = () => game.audio?.ambienceBus || null;

  function load(file) {
    if (!buffers.has(file)) {
      const ctx = ctxOf();
      const p = fetch(BASE + 'assets/audio/' + file)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab && ctx ? ctx.decodeAudioData(ab) : null))
        .catch(() => null);
      buffers.set(file, p);
    }
    return buffers.get(file);
  }

  // the files of a bank key ('ambience:distant_siren' -> its variants), from the category's index.json
  function filesOf(key) {
    const [cat, k] = key.split(':');
    if (!indexes.has(cat)) {
      const p = fetch(BASE + 'assets/audio/' + cat + '/index.json')
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
      indexes.set(cat, p);
    }
    return indexes
      .get(cat)
      .then((idx) => (idx[k]?.files || []).map((f) => cat + '/' + f));
  }

  // a looping bed, faded in; o.lp = a lowpass (heard through walls)
  async function startLoop(file, gain, o = {}) {
    const ctx = ctxOf();
    const out = bus();
    if (!ctx || !out || loops.has(file)) return;
    loops.set(file, null);
    const buf = await load(file);
    if (!buf || !loops.has(file)) {
      loops.delete(file);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0;
    let head = src;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      head.connect(f);
      head = f;
    }
    head.connect(g).connect(out);
    src.start(ctx.currentTime, Math.random() * buf.duration);
    g.gain.setTargetAtTime(gain, ctx.currentTime, 1.0);
    loops.set(file, { src, g });
  }

  function stopLoop(file) {
    const l = loops.get(file);
    loops.delete(file);
    // crash pass (Nov 21): the decoded bed (tens of MB each) is dropped from the cache; the fading source keeps it
    // until it stops, then it can be freed. A scene that wants it again loads it again.
    buffers.delete(file);
    const ctx = ctxOf();
    if (!l || !ctx) return;
    l.g.gain.setTargetAtTime(0, ctx.currentTime, 0.8);
    setTimeout(() => {
      try {
        l.src.stop();
        l.g.disconnect();
      } catch (e) {
        /* */
      }
    }, 4000);
  }

  // switch scenes; the city's zone beds are off while any story scene plays (core/audio.js reads audioBedOverride)
  function set(next) {
    if (next === name) return;
    name = next;
    scene = next ? SCENES[next] || null : null;
    const want = new Set((scene?.loops || []).map(([f]) => f));
    for (const f of [...loops.keys()]) if (!want.has(f)) stopLoop(f);
    // spot sounds of the last scene: decoded copies are dropped too (they load again on the next play)
    for (const f of [...buffers.keys()]) if (!want.has(f)) buffers.delete(f);
    for (const [f, g, o] of scene?.loops || []) startLoop(f, g, o);
    spotT = (scene?.spots || []).map((s) =>
      rnd(s.every[0] * 0.3, s.every[1] * 0.6),
    );
    game.audioBedOverride = scene ? {} : null;
  }

  // a spot sound off to one side at a distance: its own pitch, a lowpass that grows with the distance, a pan
  async function spot(s) {
    if (s.walk) return walkBy(s);
    const ctx = ctxOf();
    const out = bus();
    if (!ctx || !out) return;
    const files = await filesOf(s.key);
    if (!files.length) return;
    const buf = await load(files[Math.floor(Math.random() * files.length)]);
    if (!buf || !scene) return;
    const d = s.dist ? rnd(s.dist[0], s.dist[1]) : 10;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = s.rate
      ? rnd(s.rate[0], s.rate[1])
      : rnd(0.96, 1.04);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.max(700, 12000 - d * 45);
    const pan = ctx.createStereoPanner();
    pan.pan.value = s.pan ?? rnd(-0.8, 0.8);
    const g = ctx.createGain();
    g.gain.value = s.gain;
    src.connect(lp).connect(pan).connect(g).connect(out);
    src.start(ctx.currentTime + (s.delay || 0));
  }

  // a few steps passing at a distance (somebody walking the block), panned across
  async function walkBy(s) {
    const ctx = ctxOf();
    const out = bus();
    if (!ctx || !out) return;
    const files = await filesOf('footsteps:' + s.walk);
    if (!files.length) return;
    const n = 4 + Math.floor(Math.random() * 5);
    const from = rnd(-0.9, 0.9);
    const to = -from * 0.6;
    const t0 = ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const buf = await load(files[Math.floor(Math.random() * files.length)]);
      if (!buf || !scene) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rnd(0.94, 1.02);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      const pan = ctx.createStereoPanner();
      pan.pan.value = from + ((to - from) * i) / n;
      const g = ctx.createGain();
      g.gain.value = s.gain;
      src.connect(lp).connect(pan).connect(g).connect(out);
      src.start(Math.max(ctx.currentTime, t0 + i * 0.56));
    }
  }

  // footsteps for the staged cast while they walk (their speed is set by the mission: the guard's walker), at
  // their feet through the game's positional footstep sounds
  function castSteps(dt) {
    const h = game.story?.active?.ctx?.h;
    const A = game.audio;
    if (!h || !A?.play) return;
    for (const a of Object.values(h)) {
      if (!a?.root || !a.character || !(a.speed > 0.3)) continue;
      const t = (stepT.get(a) ?? 0) - dt;
      if (t > 0) {
        stepT.set(a, t);
        continue;
      }
      stepT.set(a, 0.5 / Math.min(2.5, a.speed));
      const p = a.root.position;
      const guard = a.wantPerson === 'p195';
      const kind = guard ? 'step_boots_hard' : 'step_concrete_walk';
      try {
        A.play('footsteps:' + kind, {
          position: { x: p.x, y: p.y, z: p.z },
          volume: 0.45,
        });
        // the guard's key ring swings on his belt: a jingle every few steps, never two at once
        const kt =
          (keysT.get(a) ?? rnd(0.5, 1.5)) - 0.5 / Math.min(2.5, a.speed);
        keysT.set(a, kt > 0 ? kt : rnd(2.2, 4.5));
        if (guard && kt <= 0) {
          A.play('ambience:keys_jingle', {
            position: { x: p.x, y: p.y + 0.9, z: p.z },
            volume: rnd(0.35, 0.5),
          });
        }
      } catch (e) {
        /* */
      }
    }
  }

  // the set's doors (src/story/sets/prison.js: door.t 0 shut .. 1 open): the buzzer and the latch as the cell door
  // starts to open, keys and the lock at the office door, a slam when one swings shut
  function doorWatch() {
    const set = game.story?.active?.ctx?.data?.set;
    if (!set || !scene) return;
    for (const [name, cues] of Object.entries(DOOR_CUES)) {
      const d = set[name];
      if (!d || typeof d.t !== 'number') continue;
      const prev = doorT.get(d);
      doorT.set(d, d.t);
      if (prev === undefined) continue;
      const list =
        prev < 0.02 && d.t >= 0.02
          ? cues.open
          : prev > 0.25 && d.t <= 0.02
            ? cues.shut
            : null;
      for (const [key, delay, gain, dist] of list || []) {
        spot({
          key,
          delay,
          gain,
          dist: [dist, dist],
          pan: rnd(-0.25, 0.25),
          rate: [0.98, 1.02],
        });
      }
    }
  }

  // the prison set floats 300 m over the Gulf west of Naples: inside it the prison scene wins (the opening cuts there)
  function insidePrison() {
    const p = game.player?.position;
    return !!p && p.y > 280 && p.y < 320 && p.x < -7000 && p.x > -7100;
  }

  function update(dt) {
    const inside = base && insidePrison();
    const want = inside ? (base === 'office' ? 'office' : 'prison') : base;
    if (want !== name) set(want);
    if (!scene || game.ui?.paused) return;
    (scene.spots || []).forEach((s, i) => {
      spotT[i] -= dt;
      if (spotT[i] > 0) return;
      spotT[i] = rnd(s.every[0], s.every[1]);
      spot(s);
    });
    castSteps(dt);
    doorWatch();
  }

  return {
    // the running mission's scene (null = back to the city's own beds)
    setBase(n) {
      base = n || null;
    },
    update,
    get scene() {
      return name;
    },
    scenes: () => Object.keys(SCENES),
  };
}

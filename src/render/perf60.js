// "60 FPS" performance mode (Nov 22 overnight; user: "Make sure it actually runs at 60 FPS").
// A graphics preset ('perf60' in src/render/quality.v2.js, "60 FPS" in the settings) that draws and simulates less, so
// the CPU-bound frame (render submission + logic) fits 16.7 ms on the target Mac. It is the default preset of the game;
// High and Extra High stay selectable in the settings.
//
// Two kinds of knobs:
//   - load-time (read once while the world builds): PERF60 below, used by the vegetation LOD bands;
//   - runtime (applyPerf60(game, on)), called by quality.v2.js on every preset change: city tile radii, LOD bias,
//     detail culling, shadow cascades and refresh rates, traffic density and the car physics radius.
// Switches: ?perf60=0 starts on the old default (High); ?benchpreset=<name> (benchmark) decides it for the run.
// Each runtime knob also has its own flag that keeps the High value inside the mode, for A/B runs:
//   ?p60tiles=0  ?p60lod=0  ?p60shadow=0  ?p60traffic=0  ?p60proxy=0  ?p60veg=0 (load-time)
export const PERF60_NAME = 'perf60';

const QUALITY_KEY = 'portsolana.v2.quality';

function query() {
  if (typeof location === 'undefined') {
    return new URLSearchParams();
  }
  return new URLSearchParams(location.search);
}

// whether the game starts in the 60 FPS mode (the same rule quality.v2.js uses to pick the first preset)
export function perf60AtStart() {
  const q = query();
  const bench = q.get('benchpreset');
  if (bench) {
    return bench === PERF60_NAME;
  }
  if (q.get('perf60') === '0') {
    return false;
  }
  try {
    const v = JSON.parse(localStorage.getItem(QUALITY_KEY) || 'null');
    // a manual choice made since the mode exists wins; older stored presets are moved to the new default once
    if (v && v.manual && v.rev4) {
      return v.name === PERF60_NAME;
    }
  } catch (e) {
    // private mode: default
  }
  return true;
}

export function knobOn(name) {
  return query().get(name) !== '0';
}

// load-time switch (vegetation bands are baked into the plant materials when the world builds)
export const PERF60 = perf60AtStart();
export const PERF60_VEG = PERF60 && knobOn('p60veg');

// runtime values; HIGH holds the values the High preset uses (restored when the mode is left)
const MODE = {
  nearR: 260,
  midR: 1150,
  lodBias: 1.3,
  shadowFar: 110,
  shadowPx: 14,
  mainPx: 2.1,
  trafficScale: 0.72,
  simR: 75,
  farOn: 420,
  farOff: 370,
  shadowTune: { nearCell: 16, nearMinT: 0.6, farMinT: 0.9, farCell: 30 },
};
const HIGH = {
  nearR: 350,
  midR: 1500,
  shadowFar: 180,
  shadowPx: 10,
  mainPx: 1.6,
  trafficScale: 1,
  simR: 95,
  farOn: 1200,
  farOff: 1100,
  shadowTune: { nearCell: 10, nearMinT: 0.3, farMinT: 0.4, farCell: 24 },
};

export function applyPerf60(game, on) {
  const tiles = on && knobOn('p60tiles');
  const lod = on && knobOn('p60lod');
  const shadow = on && knobOn('p60shadow');
  const traffic = on && knobOn('p60traffic');
  const proxy = on && knobOn('p60proxy');
  game.perf60 = { on, tiles, lod, shadow, traffic, proxy, MODE, HIGH };

  // set pieces (police station, hospital, Keys bar, fuel station, airport...) draw as one merged far proxy from 420 m
  // instead of 1.2 km (src/render/farProxy.v2.js); at that range they are 20-50 px tall
  try {
    const fp = game.farProxy;
    if (fp) {
      fp.farOn = proxy ? MODE.farOn : HIGH.farOn;
      fp.farOff = proxy ? MODE.farOff : HIGH.farOff;
    }
  } catch (e) {
    console.warn('[perf60] far proxy', e);
  }

  // city tiles: full-detail tiles within nearR, mid meshes within midR (far chunks keep the skyline out to 9 km)
  try {
    const src = tiles ? MODE : HIGH;
    game.city?.streamer?.setRadii?.({ nearR: src.nearR, midR: src.midR });
  } catch (e) {
    console.warn('[perf60] tiles', e);
  }

  // one LOD bias for cars, props, people and the screen-size cull (src/render/lodBias.v2.js)
  try {
    const B = game.lodBias;
    if (B) {
      B.on = lod || B.onByFlag === true;
      B.preset = lod ? MODE.lodBias : (B.PRESET_BIAS[game.quality?.name] ?? 1);
    }
  } catch (e) {
    console.warn('[perf60] lod', e);
  }

  // small props stop casting sooner, tiny far objects are not drawn (detailCull's base values; its frame-time governor
  // adds to them on slow frames)
  try {
    const dc = game.detailCull;
    const base = dc?.base || dc;
    if (base) {
      const src = shadow ? MODE : HIGH;
      base.shadowFar = src.shadowFar;
      base.shadowPx = src.shadowPx;
      base.mainPx = lod ? MODE.mainPx : HIGH.mainPx;
    }
  } catch (e) {
    console.warn('[perf60] detail cull', e);
  }

  // static shadow maps re-render less often while moving (src/world/environment.js shadowTune)
  try {
    if (game.env) {
      game.env.shadowTune = { ...(shadow ? MODE : HIGH).shadowTune };
    }
  } catch (e) {
    console.warn('[perf60] shadows', e);
  }

  // traffic: fewer cars, full wheel physics only close to the player (src/vehicles/vehicles.js)
  try {
    const td = game.vehicles?.trafficDebug;
    if (td) {
      td.scale = traffic ? MODE.trafficScale : HIGH.trafficScale;
      td.simR = traffic ? MODE.simR : HIGH.simR;
    }
  } catch (e) {
    console.warn('[perf60] traffic', e);
  }
}

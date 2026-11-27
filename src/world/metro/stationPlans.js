// Southline metro: what makes each station its own (user, Nov 20: "every station must be different, the way it is in
// real life"). The look comes from the style kit public/assets/models/metro/station_styles.json (turnstile model, tile,
// floor, signage, light, grime); the plan below picks a style per station on purpose (not by hash) and lays out its
// ticket concourse: the gate line (straight, angled, or split around a column), how many lanes, where the attendant
// booth and the accessible gate stand, how many ticket machines and where, which guards work there.
// Concourse (station frame, station.js CONC): x 77.3 .. 85.05 (the street stair comes in at x 85, z 7.3 .. 10.7),
// z 3.4 .. 14.6. The gate line runs across it at x = TURN_X (80.6); unpaid side +x. Positions along the line are `v`
// (metres from the concourse centre line z = 9, in the line's own frame when it is angled).

// machines: x, z, facing ('n' = back to the north wall, facing -z; 's' = back to the south wall; 'e' = back to the
// street-stair end wall, facing -x); broken = a taped-up OUT OF ORDER machine
export const STATION_PLANS = {
  // the newest station: airport line, glass-and-steel clean, five lanes, the booth at the north end
  airport: {
    style: 'modern_clean',
    line: {
      yaw: 0,
      items: [
        { t: 'gate', v: -3.4 },
        { t: 'bank', v: -2.45, lanes: 5 },
        { t: 'booth', v0: 2.95, v1: 5.2 },
      ],
    },
    machines: [
      { x: 84.5, z: 4.25, face: 'e' },
      { x: 84.5, z: 5.25, face: 'e' },
      { x: 84.5, z: 13.75, face: 'e' },
    ],
    guards: ['p201', 'p206'],
    flicker: false,
  },
  // the original line: Perey green cabinets on an angled line, cream tile, worn and warm, one machine out of order
  havana: {
    style: 'rustic_old',
    line: {
      yaw: 0.2,
      items: [
        { t: 'booth', v0: -5.3, v1: -3.1 },
        { t: 'bank', v: -1.6, lanes: 4 },
        { t: 'gate', v: 1.6 },
      ],
    },
    machines: [
      { x: 83.0, z: 14.6 - 0.33, face: 'n', broken: true },
      { x: 84.25, z: 14.6 - 0.33, face: 'n' },
    ],
    guards: ['p204', 'p202'],
    flicker: true,
  },
  // downtown: modern, a straight four-lane line with the booth at the south end (the first station built this way)
  downtown: {
    style: 'modern_clean',
    line: {
      yaw: 0,
      items: [
        { t: 'booth', v0: -5.3, v1: -2.9 },
        { t: 'bank', v: -1.9, lanes: 4 },
        { t: 'gate', v: 1.6 },
      ],
    },
    machines: [
      { x: 82.2, z: 14.6 - 0.33, face: 'n' },
      { x: 83.6, z: 14.6 - 0.33, face: 'n' },
    ],
    guards: ['p203', 'p207'],
    flicker: false,
  },
  // South Beach: an old station half refitted: new gates split around a structural column, no booth
  sobe: {
    style: 'mixed',
    line: {
      yaw: 0,
      items: [
        { t: 'bank', v: -4.1, lanes: 3 },
        { t: 'column', v: 0 },
        { t: 'bank', v: 1.2, lanes: 2 },
        { t: 'gate', v: 3.75 },
      ],
    },
    machines: [
      { x: 84.5, z: 4.3, face: 'e' },
      { x: 84.5, z: 13.7, face: 'e' },
    ],
    guards: ['p205', 'p201'],
    flicker: false,
  },
};

// kelvin -> a light colour multiplier (warm < 5000 K < cool), close enough for tube light
export function kelvinRGB(k) {
  const t = Math.max(0, Math.min(1, (k - 3000) / 3000));
  return [1, 0.74 + 0.24 * t, 0.52 + 0.43 * t];
}

let STYLES = null;
export async function loadStyles(base) {
  if (STYLES) return STYLES;
  try {
    const r = await fetch(base + 'assets/models/metro/station_styles.json');
    STYLES = (await r.json()).styles || {};
  } catch (e) {
    console.warn('[metro] station styles', e);
    STYLES = {};
  }
  return STYLES;
}
export function planFor(stationId) {
  const p = STATION_PLANS[stationId] || STATION_PLANS.downtown;
  return { ...p, styleData: STYLES?.[p.style] || null };
}

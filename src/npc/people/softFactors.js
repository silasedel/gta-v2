// Per-woman soft-tissue factors (user, Nov 20): chest and glutes scale separately per character,
//   by size: how far the chest and glutes stand out from the torso, measured on each body mesh at rest
//            (measureSoft, relative to the torso's depth at the waist): bigger moves more and a little slower;
//   by clothing: swimwear, loose tops, dresses and shorts keep the full motion; a tight / structured top or tight
//            trousers (jeans, leggings, uniform) keep 85-90% of it (the user: most of the motion stays).
// Kids and teens: always 0. A person's `jiggle: { chest, glutes }` in tools/v2/npcs/people.json (copied into
// index.json) multiplies the result. Mari: about 0.88 of an equal-size woman in a bikini, even in her tank top.
// Pure functions (no three.js): the factor table test runs them in node.

// typical adult values of measureSoft (median of the adult women, Nov 20): chest 0.12, glutes 0.33 of torso depth
const REF = { chest: 0.12, glutes: 0.33 };
const SIZE_MIN = 0.55;
const SIZE_MAX = 1.35;

// clothing: the first rule that matches the person's name / look sets the factor for that region
const CHEST_RULES = [
  [/armor|armour|plate carrier/i, 0.8],
  [/sports? (bra|top)|bodysuit|corset|ruched|tight/i, 0.85],
  [/blazer|pantsuit|uniform|vest|policewoman|paramedic|pilot|fatigues/i, 0.85],
  [/polo|tank|crop top/i, 0.9],
];
const GLUTE_RULES = [
  [
    /leggings|jeans|trousers|pantsuit|khakis|camo pants|fatigues|pencil skirt|ruched/i,
    0.85,
  ],
  [/uniform|policewoman|paramedic|tracksuit/i, 0.88],
];
// swimwear / bikinis: full motion whatever else the name says
const SWIM = /bikini|swimsuit|swim/i;

function clothing(text, rules) {
  if (SWIM.test(text)) return 1;
  for (const [re, f] of rules) {
    if (re.test(text)) return f;
  }
  return 1;
}

/** size factor from a measureSoft value: 1 at the typical adult, SIZE_MIN .. SIZE_MAX */
export function sizeFactor(v, region) {
  const f = 0.55 + (0.45 * v) / REF[region];
  return Math.min(SIZE_MAX, Math.max(SIZE_MIN, f));
}

/** frequency scale for a size factor: bigger tissue is a little slower (1.3x size -> ~0.96x hz) */
export function hzFactor(size) {
  return Math.pow(size, -0.15);
}

/**
 * Clothing (and override) part per region for a person's meta ({ gender, age, years, name, look, jiggle }), or
 * null for anyone who gets no soft-tissue motion (men, kids, teens).
 */
export function clothingFactors(meta) {
  if (!meta || meta.gender !== 'f') return null;
  if (
    meta.age === 'kid' ||
    meta.age === 'teen' ||
    (meta.years && meta.years < 18)
  )
    return null;
  const text = (meta.name || '') + ' ' + (meta.look === 'swim' ? 'swim' : '');
  const older = meta.age === 'older' || meta.age === 'elderly';
  const o = meta.jiggle || {};
  return {
    chest: clothing(text, CHEST_RULES) * (older ? 0.85 : 1) * (o.chest ?? 1),
    glutes: clothing(text, GLUTE_RULES) * (older ? 0.85 : 1) * (o.glutes ?? 1),
  };
}

/** final per-region factors: clothing x size, plus the frequency scale */
export function softFactors(cloth, size) {
  const sc = sizeFactor(size?.chest ?? REF.chest, 'chest');
  const sg = sizeFactor(size?.glutes ?? REF.glutes, 'glutes');
  return {
    chest: cloth.chest * sc,
    glutes: cloth.glutes * sg,
    chestHz: hzFactor(sc),
    glutesHz: hzFactor(sg),
  };
}

/**
 * Size measure of a body at rest. P: Float32Array of world positions (x, y up, z forward), n vertices.
 * Returns { chest, glutes }: bust over the under-bust fold and glutes over the small of the back, as fractions of
 * the torso's depth at the waist (front and back profiles in thin height slices near the body's center line).
 */
export function measureSoft(P, n) {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const H = maxY - minY;
  const B0 = 0.4;
  const STEP = 0.005;
  const NB = 84; // 0.40 .. 0.82 of the height
  const front = new Float64Array(NB).fill(-Infinity);
  const back = new Float64Array(NB).fill(Infinity);
  let wf = -Infinity;
  let wb = Infinity;
  for (let i = 0; i < n; i++) {
    if (Math.abs(P[i * 3]) > 0.07 * H) continue;
    const t = (P[i * 3 + 1] - minY) / H;
    const z = P[i * 3 + 2];
    if (t >= 0.58 && t <= 0.62) {
      wf = Math.max(wf, z);
      wb = Math.min(wb, z);
    }
    const k = Math.floor((t - B0) / STEP);
    if (k < 0 || k >= NB) continue;
    front[k] = Math.max(front[k], z);
    back[k] = Math.min(back[k], z);
  }
  const depth = Math.max(wf - wb, 1e-3);
  const at = (k) => B0 + k * STEP;
  let ip = -1;
  for (let k = 0; k < NB; k++) {
    if (at(k) >= 0.66 && at(k) <= 0.8 && (ip < 0 || front[k] > front[ip]))
      ip = k;
  }
  let under = Infinity;
  for (let k = 0; k < ip; k++) {
    if (at(k) >= 0.57 && Number.isFinite(front[k]))
      under = Math.min(under, front[k]);
  }
  let ig = -1;
  for (let k = 0; k < NB; k++) {
    if (at(k) >= 0.42 && at(k) <= 0.56 && (ig < 0 || back[k] < back[ig]))
      ig = k;
  }
  let lumbar = -Infinity;
  for (let k = ig + 1; k < NB; k++) {
    if (at(k) <= 0.68 && Number.isFinite(back[k]))
      lumbar = Math.max(lumbar, back[k]);
  }
  const chest =
    ip >= 0 && Number.isFinite(under) ? (front[ip] - under) / depth : REF.chest;
  const glutes =
    ig >= 0 && Number.isFinite(lumbar)
      ? (lumbar - back[ig]) / depth
      : REF.glutes;
  return { chest, glutes };
}

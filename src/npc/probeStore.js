// Remembered seat probes (Nov 20, frame hitches). Car seats (seat.js probeSeat) and bench / chair seats
// (furnitureSeat.js probeFurniture) are measured with three.js raycasts against the full-detail meshes, without a BVH:
// one new car model cost up to ~200 ms in a single frame, and the probes were the top source of garbage downtown
// (~11 MB/s in the allocation profile). The results only depend on the model or the place, so they are kept in
// localStorage: after the first time a seat is measured it is never measured again, in this session or the next.
// ?probestore=0 = in-memory only (old behavior).
const ON = !(
  typeof location !== 'undefined' && /[?&]probestore=0\b/.test(location.search)
);
const MAX = 6000;

function storage() {
  try {
    return ON && typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    return null;
  }
}

export function createProbeStore(name) {
  const key = 'ps.probe.' + name;
  const map = new Map();
  const ls = storage();
  if (ls) {
    try {
      const raw = JSON.parse(ls.getItem(key) || '[]');
      for (const [k, v] of raw) map.set(k, v);
    } catch (e) {
      // a broken entry: start over
    }
  }
  let timer = 0;
  function save() {
    timer = 0;
    if (!ls) return;
    try {
      const all = [...map];
      ls.setItem(key, JSON.stringify(all.slice(Math.max(0, all.length - MAX))));
    } catch (e) {
      // storage full or blocked: keep the in-memory copy
    }
  }
  return {
    has: (k) => map.has(k),
    get: (k) => map.get(k),
    // persist = false: remember for this session only (a result that may change once more of the world has loaded)
    set(k, v, persist = true) {
      map.set(k, v);
      if (persist && ls && !timer) timer = setTimeout(save, 5000);
    },
  };
}

// Strip-mall kit materials: shared by every strip mall (one set per game, made on first use). Surfaces come from the
// user's texture library, baked by tools/v2/strip/build_textures.py (stucco, soffit concrete, terracotta tile) and the
// road set (public/assets/textures/roads: sidewalk concrete, asphalt, road decals). userData.tex = [meters per texture
// in u, in v] for the world-mapped UVs of geo.js.
import * as THREE from 'three';

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'assets/textures/';
const loader = new THREE.TextureLoader();
const texCache = new Map();
function tex(path, srgb = true, o = {}) {
  const k = path + (srgb ? ':s' : ':l');
  let t = texCache.get(k);
  if (t) return t;
  t = loader.load(BASE + path);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = o.aniso ?? 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(k, t);
  return t;
}

function std(name, o, texM) {
  const m = new THREE.MeshStandardMaterial(o);
  m.name = name;
  m.userData.tex = texM || [1, 1];
  return m;
}

// a small canvas texture (worn paint masks, blinds, posters...)
export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = o.clamp
    ? THREE.ClampToEdgeWrapping
    : THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// deterministic random
export function rnd(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// chipped paint over metal / concrete: albedo with rust and bare spots
function chippedPaint(color, seed, under = '#6b5a48') {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rnd(seed);
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
    }
    for (let i = 0; i < 26; i++) {
      const x = r() * w,
        y = r() * h,
        s = 2 + r() * 9;
      g.fillStyle = under;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2,
          rr = s * (0.5 + r() * 0.7);
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7);
      }
      g.fill();
    }
    // grime toward the bottom (the texture's v runs up the object)
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(60,50,35,0.0)');
    gr.addColorStop(0.8, 'rgba(60,50,35,0.10)');
    gr.addColorStop(1, 'rgba(50,40,30,0.35)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
}

// worn traffic paint: white / yellow with gaps and tire-worn speckle (alpha in the green channel of an alphaMap)
function wornMask(seed, k = 1) {
  return canvasTex(
    512,
    64,
    (g, w, h) => {
      const r = rnd(seed);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500 * k; i++) {
        const a = r();
        g.fillStyle = `rgba(0,0,0,${a < 0.7 ? 0.35 : 0.9})`;
        g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
      }
      for (let i = 0; i < 3 * k; i++) {
        g.fillStyle = 'rgba(0,0,0,0.85)';
        g.fillRect(r() * w, 0, 4 + r() * 18, h);
      }
    },
    { srgb: false },
  );
}

let SET = null;
export function stripMaterials() {
  if (SET) return SET;
  const stucco = (c = '#ffffff') =>
    std(
      'stucco',
      {
        color: c,
        map: tex('stripmall/stucco_col.jpg'),
        normalMap: tex('stripmall/stucco_nrm.jpg', false),
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 0.93,
        metalness: 0,
      },
      [8, 4],
    );
  const roadArm = tex('roads/sidewalk_arm.jpg', false);
  const M = {
    stucco: stucco(),
    stuccoTrim: stucco('#efe6d6'), // a paler band color (fascia, column caps)
    soffit: std(
      'soffit',
      {
        map: tex('stripmall/soffit_col.jpg'),
        roughness: 0.96,
        metalness: 0,
        color: '#d9d4cb',
      },
      [4, 4],
    ),
    tile: std(
      'tile',
      {
        map: tex('stripmall/tile_col.jpg'),
        normalMap: tex('stripmall/tile_nrm.jpg', false),
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.78,
        metalness: 0,
      },
      [5.28, 2.64],
    ),
    concrete: std(
      'concrete',
      {
        map: tex('roads/sidewalk_col.jpg'),
        normalMap: tex('roads/sidewalk_nrm.jpg', false),
        roughnessMap: roadArm,
        aoMap: roadArm,
        roughness: 1,
        metalness: 0,
        color: '#e8e4dc',
      },
      [3, 3],
    ),
    asphalt: std(
      'asphalt',
      {
        map: tex('roads/asphalt_col.jpg'),
        normalMap: tex('roads/asphalt_nrm.jpg', false),
        roughnessMap: tex('roads/asphalt_arm.jpg', false),
        roughness: 1,
        metalness: 0,
        // old lot asphalt: sun-grayed, lighter than the street
        color: new THREE.Color(1.28, 1.25, 1.2),
        // streets pass (Nov 22, user: "the parking lines are getting removed and coming back"): the lot is a 18 mm skim
        // over the city's sidewalk slab, which the ground depth ladder pulls harder (-7 / -1.625); at range the slab won
        // and flickered through the asphalt and its paint. Now one rung over the junction (ground/depthLadder.js)
        polygonOffset: true,
        polygonOffsetFactor: -1.75,
        polygonOffsetUnits: -14,
      },
      [3.2, 3.2],
    ),
    paintWhite: std(
      'paintWhite',
      {
        color: '#e9e6dc',
        roughness: 0.8,
        alphaMap: wornMask(5),
        alphaTest: 0.5,
        // over the lot asphalt above and the city road (lines run out onto the street): the markings rung
        polygonOffset: true,
        polygonOffsetFactor: -2.25,
        polygonOffsetUnits: -21,
      },
      [6, 0.6],
    ),
    curbYellow: std(
      'curbYellow',
      {
        color: '#d9ae2c',
        roughness: 0.85,
        alphaMap: wornMask(9, 0.6),
        alphaTest: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -2.25,
        polygonOffsetUnits: -21,
      },
      [3, 0.4],
    ),
    yellowConcrete: std(
      'yellowConcrete',
      { color: '#e0b437', map: tex('roads/sidewalk_col.jpg'), roughness: 0.88 },
      [1.2, 1.2],
    ),
    bollard: std(
      'bollard',
      { map: chippedPaint('#e5b81e', 11), roughness: 0.55, metalness: 0.2 },
      [0.6, 1.1],
    ),
    rail: std(
      'rail',
      {
        map: chippedPaint('#2d5ea6', 12, '#7a6a58'),
        roughness: 0.5,
        metalness: 0.3,
      },
      [1.2, 1.2],
    ),
    darkMetal: std(
      'darkMetal',
      { color: '#1d1f22', roughness: 0.38, metalness: 0.65 },
      [1, 1],
    ),
    grayMetal: std(
      'grayMetal',
      {
        map: chippedPaint('#9a9c98', 13, '#6c5a44'),
        roughness: 0.5,
        metalness: 0.4,
      },
      [0.6, 0.6],
    ),
    conduit: std(
      'conduit',
      { color: '#a7a9a6', roughness: 0.4, metalness: 0.7 },
      [1, 1],
    ),
    wire: std(
      'wire',
      { color: '#151617', roughness: 0.6, metalness: 0.1 },
      [1, 1],
    ),
    doorPaint: std(
      'doorPaint',
      {
        map: chippedPaint('#d8d2c2', 14, '#8d8270'),
        roughness: 0.6,
        metalness: 0.15,
      },
      [1, 2.2],
    ),
    glass: std(
      'glass',
      {
        color: '#5f7176',
        roughness: 0.04,
        metalness: 0.0,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        envMapIntensity: 1.4,
      },
      [1, 1],
    ),
    tileDark: std('tileDark', { color: '#2a1a14', roughness: 0.9 }, [1, 1]),
    soil: std('soil', { color: '#3b2e22', roughness: 1 }, [1, 1]),
  };
  M.glass.userData.order = 2;
  SET = M;
  return M;
}

// the road decal atlas (4 x 4 cells: crack, crack network, pothole, patched pothole, manhole, water meter, drain grate,
// oil stains x2, arrows): a transparent decal material and the uv rect of a cell
let DEC = null;
export function decalMaterial() {
  if (DEC) return DEC;
  DEC = new THREE.MeshStandardMaterial({
    map: tex('roads/decals_col.png'),
    normalMap: tex('roads/decals_nrm.png', false),
    roughness: 0.9,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
  DEC.name = 'stripDecals';
  DEC.userData.tex = [1, 1];
  DEC.userData.shadow = false;
  DEC.userData.order = 1;
  return DEC;
}
export const decalCell = (i) => {
  const c = i % 4,
    r = (i / 4) | 0;
  return [c / 4, 1 - (r + 1) / 4, (c + 1) / 4, 1 - r / 4];
};

// time of day -> 0 (day) .. 1 (night), the same ramps as the city's sign glow
export function nightK(h) {
  if (h >= 19.4 || h < 5.4) return 1;
  if (h > 17.9) return (h - 17.9) / 1.5;
  if (h < 6.8) return (6.8 - h) / 1.4;
  return 0;
}

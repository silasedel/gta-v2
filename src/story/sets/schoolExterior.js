// Edgewater Senior High, the school of the mission "Hall Pass" (story3.school): the user's library campus (Models/Schools
// "School 1", cut to its U-shaped classroom block by tools/v2/story/build_school.sh -> public/assets/models/school/
// school*.glb) on the lot the map reserved for it (layout.json setpiece `school`, 179 m from the Edgewater police
// substation; docs/v2/plan/MISSION_SCHOOL_ABANDONED_CLASSROOM.md). Like the casino tower (casinoExterior.js) it streams
// in free roam too: the light LOD from 2 km, the full model inside 520 m, its collision mesh inside 220 m.
//
// Flush on the ground ("like the cement was actually poured"): the courtyard slab is set on the highest terrain point
// under the footprint, so the ground never shows through the paving, and a concrete footing runs down from the edge of
// the model's apron to below the lowest terrain point, so no gap shows where the lot falls away. The city's plants stay
// off the block (game.vegetation.block) and its library buildings stay off the lot (reserve.v2.js, the set piece).
//
//   installSchool(game)            idempotent; ?school=0 turns it off
//   awaitSchool(game, ms)          resolves once the full model and its collider stand
//   schoolAt(lx, lz, heading)      a school-local point -> world { x, y, z, heading }
//   floorAt(game, x, z, y0)        the walking surface under a world point (the school's collider, else the terrain)
//
// School-local frame: x across the front (+x = right when you face the school from the street), z out of the front
// (the open side of the U, toward NE 1st Ave), y = 0 on the courtyard slab. The block is 74 x 66 m: the west wing at
// x -35..-25, the back (north) block at z -31..-20, the east wing at x 24..34, the courtyard between them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lots } from '../../world/setpieces/houses/lots.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const SET = { x: 457.47, z: -1353.91, heading: 1.2916 }; // layout.json setpiece `school`
const SHIFT = { lx: 2.4, lz: 0.6 }; // the block centered on the lot (its lot polygon is lx -36..41, lz -41..34)
const HALF = { x: 37, z: 33 }; // the model's footprint half sizes
const NEAR = 520;
const FAR = 2000;
const COLLIDE = 220;
const OFF =
  typeof location !== 'undefined' && /[?&]school=0\b/.test(location.search);

export const SCHOOL_NAME = 'Edgewater Senior High';

const c0 = Math.cos(SET.heading);
const s0 = Math.sin(SET.heading);
export const SCHOOL = {
  x: SET.x + SHIFT.lx * c0 + SHIFT.lz * s0,
  z: SET.z - SHIFT.lx * s0 + SHIFT.lz * c0,
  y: 0, // set from the terrain on install
  ry: SET.heading,
  half: HALF,
};

// The city's own lot dressing (palms, benches, lamps, plaza props) stays off the block: the footprint is reserved in
// the lot API the tile builder checks, at import (the mission files load before the tiles near Edgewater build).
if (!OFF) {
  lots.reserve({
    x: SCHOOL.x,
    z: SCHOOL.z,
    hw: HALF.x + 1,
    hd: HALF.z + 1,
    ry: SCHOOL.ry,
  });
}

// school-local (x, z) -> world, heading local (0 = toward the street) -> world
export function schoolAt(lx, lz, heading = 0) {
  const c = Math.cos(SCHOOL.ry);
  const s = Math.sin(SCHOOL.ry);
  return {
    x: SCHOOL.x + lx * c + lz * s,
    y: SCHOOL.y,
    z: SCHOOL.z - lx * s + lz * c,
    heading: SCHOOL.ry + heading,
  };
}

// world (x, z) -> school-local { x, z }
export function schoolLocal(x, z) {
  const dx = x - SCHOOL.x;
  const dz = z - SCHOOL.z;
  const c = Math.cos(SCHOOL.ry);
  const s = Math.sin(SCHOOL.ry);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

// Cover on the public street behind the school, by the abandoned classroom's broken window (lead, Nov 21): the
// city's own library street props and shrubs (public/assets/models/street, .../vegetation). School-local [x, z, yaw].
const BACK = [
  ['street/dumpster', -23.8, -34.4, 0],
  ['street/bin_set', -15.6, -34.0, Math.PI],
  ['street/pallet', -25.9, -34.2, 0.3],
  ['vegetation/green_shrub', -18.0, -35.5, 0.4],
  ['vegetation/bush_round', -19.6, -35.7, 1.9],
  ['vegetation/green_shrub', -21.2, -35.4, 2.8],
  ['vegetation/bush_round', -16.6, -35.6, 0.9],
];

let installed = null;

// The slab height: the highest terrain sample under the block (the paving covers the ground everywhere), and the
// lowest one (how deep the footing must go). 2 m grid over the footprint.
function measureGround(game) {
  const city = game.city;
  let hi = -Infinity;
  let lo = Infinity;
  for (let lx = -HALF.x; lx <= HALF.x; lx += 2) {
    for (let lz = -HALF.z; lz <= HALF.z; lz += 2) {
      const p = schoolAt(lx, lz);
      const y = city?.groundHeightAt?.(p.x, p.z);
      if (!Number.isFinite(y)) continue;
      if (y > hi) hi = y;
      if (y < lo) lo = y;
    }
  }
  if (!Number.isFinite(hi)) return { hi: 0, lo: 0 };
  return { hi, lo };
}

// The footing: four concrete walls round the footprint from the apron edge down past the lowest ground. Real
// thickness (0.25 m), set 2 cm inside the apron edge so no face shares a plane with the model's own.
function makeFooting(depth) {
  const tex = new THREE.CanvasTexture(footingCanvas());
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xb9b4aa,
    roughness: 0.92,
  });
  const g = new THREE.Group();
  g.name = 'school:footing';
  const t = 0.25;
  const top = -0.06;
  const h = depth;
  const sides = [
    [HALF.x * 2, t, 0, HALF.z - t / 2 - 0.02],
    [HALF.x * 2, t, 0, -HALF.z + t / 2 + 0.02],
    [t, HALF.z * 2, HALF.x - t / 2 - 0.02, 0],
    [t, HALF.z * 2, -HALF.x + t / 2 + 0.02, 0],
  ];
  for (const [w, d, x, z] of sides) {
    const geo = new THREE.BoxGeometry(w, h, d);
    // world-scale UVs: one texture repeat per 2 m along the wall
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) * Math.max(w, d)) / 2, (uv.getY(i) * h) / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, top - h / 2, z);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

// poured concrete: a warm gray with board-form lines and a little grime toward the ground
function footingCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#a9a49a';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const v = 150 + Math.floor(Math.random() * 40);
    g.fillStyle = `rgba(${v},${v - 4},${v - 10},0.25)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  g.strokeStyle = 'rgba(80,76,70,0.25)';
  for (let y = 32; y < 256; y += 64) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  const grd = g.createLinearGradient(0, 128, 0, 256);
  grd.addColorStop(0, 'rgba(60,55,45,0)');
  grd.addColorStop(1, 'rgba(60,55,45,0.35)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return c;
}

export function installSchool(game) {
  if (OFF || installed || !game?.scene) return installed;
  const st = {
    lod: null,
    obj: null,
    loading: false,
    body: null,
    colLoading: false,
    cache: {},
    footing: null,
    ground: null,
  };
  installed = st;
  const loader = new GLTFLoader();
  const load = (file) => {
    if (!st.cache[file]) {
      st.cache[file] = loader
        .loadAsync(BASE + 'assets/models/school/' + file)
        .then((g) => g.scene);
    }
    return st.cache[file];
  };

  // the ground is measured once the city can answer (tiles near the lot are in)
  function settle() {
    if (st.ground) return true;
    if (!game.city?.groundHeightAt) return false;
    st.ground = measureGround(game);
    // 8 cm over the highest ground: the model's paving wins everywhere, the footing closes the edge
    SCHOOL.y = st.ground.hi + 0.08;
    try {
      game.vegetation?.block?.(SCHOOL.x, SCHOOL.z, 48);
    } catch (e) {
      /* plants are optional */
    }
    return true;
  }

  function place(obj) {
    obj.position.set(SCHOOL.x, SCHOOL.y, SCHOOL.z);
    obj.rotation.y = SCHOOL.ry;
    obj.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.noTileBatch = true;
    });
    obj.name = 'school:campus';
    obj.updateMatrixWorld(true);
  }

  // the street cover: placed on the ground, each with a box collider in the school's body (solid, and it blocks a
  // watcher's line of sight)
  function dressBack() {
    if (st.back) return st.back;
    const gl = new GLTFLoader();
    st.back = Promise.all(
      BACK.map(([name, lx, lz, yaw]) =>
        gl
          .loadAsync(BASE + 'assets/models/' + name + '.glb')
          .then((g) => {
            const o = g.scene;
            const p = schoolAt(lx, lz, yaw);
            const y = game.city?.groundHeightAt?.(p.x, p.z) ?? SCHOOL.y;
            // its own size first (unturned), then placed
            const size = new THREE.Vector3();
            new THREE.Box3().setFromObject(o).getSize(size);
            o.position.set(p.x, y, p.z);
            o.rotation.y = p.heading;
            o.traverse((m) => {
              if (!m.isMesh) return;
              m.castShadow = true;
              m.receiveShadow = true;
              m.userData.noTileBatch = true;
            });
            o.name = 'school:cover';
            game.scene.add(o);
            const solid = !name.startsWith('vegetation/');
            return { o, lx, lz, yaw, y, size, solid };
          })
          .catch((e) => {
            console.warn('[school] cover', name, e);
            return null;
          }),
      ),
    ).then((list) => list.filter(Boolean));
    return st.back;
  }

  function coverColliders(body) {
    const R = game.RAPIER;
    const W = game.world;
    return dressBack().then((list) => {
      if (st.body !== body) return;
      for (const it of list) {
        // shrubs: a trunk-sized box in the middle of the crown (you brush past the leaves, not through the stems)
        const hx =
          (it.solid ? it.size.x : Math.min(it.size.x, it.size.z) * 0.7) / 2;
        const hz =
          (it.solid ? it.size.z : Math.min(it.size.x, it.size.z) * 0.7) / 2;
        const hy = it.size.y / 2;
        const q = it.yaw / 2;
        W.createCollider(
          R.ColliderDesc.cuboid(hx, hy, hz)
            .setTranslation(it.lx, it.y - SCHOOL.y + hy, it.lz)
            .setRotation({ x: 0, y: Math.sin(q), z: 0, w: Math.cos(q) }),
          body,
        );
      }
    });
  }

  function addFooting() {
    if (st.footing) return;
    const depth = Math.max(0.8, st.ground.hi - st.ground.lo + 1.2);
    st.footing = makeFooting(depth);
    st.footing.position.set(SCHOOL.x, SCHOOL.y, SCHOOL.z);
    st.footing.rotation.y = SCHOOL.ry;
    game.scene.add(st.footing);
  }

  async function show(which) {
    if (st.loading || st.lod === which) return;
    st.loading = true;
    try {
      const src = await load(
        which === 'near' ? 'school.glb' : 'school_lod1.glb',
      );
      if (st.obj) game.scene.remove(st.obj);
      st.obj = src;
      place(src);
      game.scene.add(src);
      addFooting();
      dressBack();
      try {
        game.shaderWarmWrap?.(src);
      } catch (e) {
        /* warm-up is optional */
      }
      st.lod = which;
    } catch (e) {
      console.warn('[school] campus', which, e);
    }
    st.loading = false;
  }

  function hide() {
    if (st.obj) game.scene.remove(st.obj);
    st.obj = null;
    st.lod = null;
  }

  async function collide(on) {
    const R = game.RAPIER;
    const W = game.world;
    if (!R || !W) return;
    if (!on) {
      if (st.body) {
        try {
          W.removeRigidBody(st.body);
        } catch (e) {
          /* the world was reset */
        }
      }
      st.body = null;
      return;
    }
    if (st.body || st.colLoading) return;
    st.colLoading = true;
    try {
      const src = await load('school_col.glb');
      const verts = [];
      const idx = [];
      const v = new THREE.Vector3();
      src.updateMatrixWorld(true);
      src.traverse((m) => {
        if (!m.isMesh) return;
        const g = m.geometry;
        const p = g.attributes.position;
        const base = verts.length / 3;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
          verts.push(v.x, v.y, v.z);
        }
        if (g.index) {
          for (let i = 0; i < g.index.count; i++)
            idx.push(base + g.index.getX(i));
        } else {
          for (let i = 0; i < p.count; i++) idx.push(base + i);
        }
      });
      const h = SCHOOL.ry / 2;
      const body = W.createRigidBody(
        R.RigidBodyDesc.fixed()
          .setTranslation(SCHOOL.x, SCHOOL.y, SCHOOL.z)
          .setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }),
      );
      W.createCollider(
        R.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx)),
        body,
      );
      st.body = body;
      coverColliders(body);
    } catch (e) {
      console.warn('[school] collider', e);
    }
    st.colLoading = false;
  }

  let t = 0;
  game.updaters.push(function schoolTick(dt) {
    t += dt;
    if (t < 0.5) return;
    t = 0;
    const p = game.player?.position;
    if (!p) return;
    const d = Math.hypot(p.x - SCHOOL.x, p.z - SCHOOL.z);
    if (d > FAR) {
      hide();
      return;
    }
    if (!settle()) return;
    if (d < NEAR) show('near');
    else show('far');
    if (d < COLLIDE && !st.body) collide(true);
    if (d > COLLIDE + 60 && st.body) collide(false);
  });
  return st;
}

// Resolves once the full model and its collider stand near the player (or after `ms`)
export async function awaitSchool(game, ms = 15000) {
  installSchool(game);
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    if (installed?.obj && installed.lod === 'near' && installed.body)
      return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return !!installed?.obj;
}

export const schoolState = () => installed;

// The walking surface under a world point: a ray down onto the static colliders (the school's floors, its steps),
// else the terrain. y0 = where to start looking from (a little above the person).
const _ray = { o: { x: 0, y: 0, z: 0 }, d: { x: 0, y: -1, z: 0 } };
export function floorAt(game, x, z, y0) {
  const R = game.RAPIER;
  const W = game.world;
  const top = (y0 ?? SCHOOL.y) + 1.2;
  if (R && W) {
    try {
      _ray.o.x = x;
      _ray.o.y = top;
      _ray.o.z = z;
      const QF = R.QueryFilterFlags;
      const flags =
        QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS;
      const hit = W.castRay(new R.Ray(_ray.o, _ray.d), 4, true, flags);
      if (hit) return top - (hit.timeOfImpact ?? hit.toi ?? 0);
    } catch (e) {
      /* fall through to the terrain */
    }
  }
  return game.city?.groundHeightAt?.(x, z) ?? SCHOOL.y;
}

// the school stands in free roam too: installed once the game is up (the mission file imports this module)
if (typeof window !== 'undefined' && !OFF) {
  const wait = setInterval(() => {
    const g = window.game;
    if (!g?.ready || !g.scene || !g.updaters) return;
    clearInterval(wait);
    installSchool(g);
  }, 1500);
}

// The Golden Palm Casino tower on its Miami Beach block (the user's "Curved Spiral Casino Tower On Plaza",
// public/assets/models/buildings/casino_tower*.glb). The map build clears the block for it (tilebuild.js, CASINO in
// bldmodels.js), but the tower itself is not drawn in the current map build (Nov 20: an empty paved plaza), so the
// story3 casino job streams it here: the light LOD from 2.5 km, the full model inside 650 m, the collision mesh inside
// 260 m. Installed once per game (installCasinoTower, idempotent); ?casinotower=0 turns it off.
//
// Anchors (world meters) for the mission: the front doors on Collins Ave (west face), the loading dock on the south
// side and where the getaway car waits.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
// same site as bldmodels.js CASINO: the model's plaza sits 2.3 m below its lowest part
export const TOWER = { x: 2183, y: -2.3, z: -370, ry: -Math.PI / 2 };
const NEAR = 650;
const FAR = 2500;
const COLLIDE = 260;
const OFF =
  typeof location !== 'undefined' &&
  /[?&]casinotower=0\b/.test(location.search);

// tower-local [x, z] (x across the front, +z out of the front) -> world
function local(lx, lz, heading = 0) {
  const c = Math.cos(TOWER.ry);
  const s = Math.sin(TOWER.ry);
  return {
    x: TOWER.x + lx * c + lz * s,
    z: TOWER.z - lx * s + lz * c,
    heading: TOWER.ry + heading,
  };
}

// the glass front doors (tower-local x -7.7, facing in), the brief on the plaza strip, the dock and the car (checked
// from above, Nov 20: Collins Ave runs along x 2099, the plaza is open to the south down to z -307)
export const CASINO_SPOTS = {
  doors: local(-7.7, 70, Math.PI),
  brief: local(-12, 78, 0.75),
  briefLou: local(-10.8, 79.3, -2.4),
  // the loading dock on the south side of the plaza, the getaway car on the strip that runs out to Collins Ave
  dock: local(57, 23, Math.PI / 2),
  car: local(59, 43, 0),
};

let installed = null;

export function installCasinoTower(game) {
  if (OFF || installed || !game?.scene) return installed;
  const st = {
    lod: null, // 'far' | 'near' | null
    obj: null,
    loading: false,
    body: null,
    colLoading: false,
    cache: {},
  };
  installed = st;
  const loader = new GLTFLoader();
  const load = (file) => {
    if (!st.cache[file]) {
      st.cache[file] = loader
        .loadAsync(BASE + 'assets/models/buildings/' + file)
        .then((g) => g.scene);
    }
    return st.cache[file];
  };

  function place(obj) {
    obj.position.set(TOWER.x, TOWER.y, TOWER.z);
    obj.rotation.y = TOWER.ry;
    obj.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.noTileBatch = true;
    });
    obj.name = 'story3:casinoTower';
    obj.updateMatrixWorld(true);
  }

  async function show(which) {
    if (st.loading || st.lod === which) return;
    st.loading = true;
    try {
      const src = await load(
        which === 'near' ? 'casino_tower.glb' : 'casino_tower_lod1.glb',
      );
      if (st.obj) game.scene.remove(st.obj);
      st.obj = src;
      place(src);
      game.scene.add(src);
      try {
        game.shaderWarmWrap?.(src);
      } catch (e) {
        /* warm-up is optional */
      }
      st.lod = which;
    } catch (e) {
      console.warn('[casino] tower', which, e);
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
      const src = await load('casino_tower_col.glb');
      const verts = [];
      const idx = [];
      src.updateMatrixWorld(true);
      src.traverse((m) => {
        if (!m.isMesh) return;
        const g = m.geometry;
        const p = g.attributes.position;
        const base = verts.length / 3;
        const v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
          verts.push(v.x, v.y, v.z);
        }
        if (g.index)
          for (let i = 0; i < g.index.count; i++)
            idx.push(base + g.index.getX(i));
        else for (let i = 0; i < p.count; i++) idx.push(base + i);
      });
      const h = TOWER.ry / 2;
      const body = W.createRigidBody(
        R.RigidBodyDesc.fixed()
          .setTranslation(TOWER.x, TOWER.y, TOWER.z)
          .setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }),
      );
      W.createCollider(
        R.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx)),
        body,
      );
      st.body = body;
    } catch (e) {
      console.warn('[casino] tower collider', e);
    }
    st.colLoading = false;
  }

  let t = 0;
  game.updaters.push(function casinoTowerTick(dt) {
    t += dt;
    if (t < 0.5) return;
    t = 0;
    const p = game.player?.position;
    if (!p) return;
    const d = Math.hypot(p.x - TOWER.x, p.z - TOWER.z);
    if (d < NEAR) show('near');
    else if (d < FAR) show('far');
    else hide();
    if (d < COLLIDE && !st.body) collide(true);
    if (d > COLLIDE + 60 && st.body) collide(false);
  });
  return st;
}

// the model, once it stands (for cutscene look-ats)
export const towerReady = () => !!installed?.obj;

// Resolves once the tower stands (the full model when the player is near), or after `ms`
export async function awaitTower(game, ms = 12000) {
  installCasinoTower(game);
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    if (installed?.obj && installed.lod === 'near') return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return !!installed?.obj;
}

// the tower stands in free roam too: installed once the game is up (the casino mission file imports this module)
if (typeof window !== 'undefined' && !OFF) {
  const wait = setInterval(() => {
    const g = window.game;
    if (!g?.ready || !g.scene || !g.updaters) return;
    clearInterval(wait);
    installCasinoTower(g);
  }, 1500);
}

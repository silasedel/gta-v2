// Porch ceiling fans of the generated houses: the user's palm-leaf fan (src/world/props/ceilingFan.js 'tropical', its
// 2.5k-tri LOD)
// drawn instanced for every lot at full detail, blades turning slowly within FAR m of the camera.
//   porchFans(game).add(owner, [{ x, y, z, ry, rod, slope }])   y = the ceiling underside at the fan (world), rod = downrod
//   porchFans(game).remove(owner)                                 length (0 = flush), slope = [dy/dx, dy/dz] house-local
// houses.v2.js adds a lot's fans in startNear and removes them in dropNear (same life as the porch chairs). No collision:
// the fan is above head height under the porch roof.
import * as THREE from 'three';
import {
  FAN,
  loadFan,
  fanMount,
  canopyGeometry,
  rodGeometry,
  hashAngle,
  FAN_BRASS,
} from './ceilingFan.js';

const FAR = 60;
let inst = null;

function create(game) {
  const root = new THREE.Group();
  root.name = 'porch-fans';
  game.scene.add(root);
  const owners = new Map();
  let items = [];
  let pieces = null;
  // one InstancedMesh per (piece, material); kind 'body' follows the fan matrix, 'blades' adds the spin
  const pools = [];
  let cap = 0;
  const _m = new THREE.Matrix4(),
    _r = new THREE.Matrix4(),
    _s = new THREE.Matrix4(),
    _v = new THREE.Vector3();
  const brass = new THREE.MeshStandardMaterial({
    color: FAN_BRASS,
    metalness: 0.75,
    roughness: 0.38,
    name: 'fan_brass',
  });

  function makePools(n) {
    for (const p of pools) {
      root.remove(p.mesh);
      p.mesh.dispose();
    }
    pools.length = 0;
    const mk = (kind, geometry, material) => {
      const mesh = new THREE.InstancedMesh(geometry, material, n);
      mesh.count = 0;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name = 'porch-fan:' + kind;
      mesh.frustumCulled = false;
      root.add(mesh);
      pools.push({ kind, mesh });
    };
    for (const p of pieces.body) mk('body', p.geometry, p.material);
    for (const p of pieces.blades) mk('blades', p.geometry, p.material);
    mk('canopy', canopyGeometry(), brass);
    mk('rod', rodGeometry(), brass);
    cap = n;
  }
  // the fan's frame: position at the mount height, turned with the house
  function frame(it) {
    const mount = fanMount(it.y, 0, { rod: it.rod, chain: false }, pieces);
    it.oy = mount.y;
    it.base = new THREE.Matrix4()
      .makeRotationY(it.ry || 0)
      .setPosition(it.x, mount.y, it.z);
    const [sx, sz] = it.slope || [0, 0];
    it.cup = it.base
      .clone()
      .multiply(_m.makeTranslation(0, it.y - mount.y - FAN.canopyH, 0))
      .multiply(
        _r.makeRotationFromEuler(
          new THREE.Euler(Math.atan(-sz), 0, Math.atan(sx), 'XYZ'),
        ),
      );
    it.rodM = it.rod
      ? it.base
          .clone()
          .multiply(
            _m.makeTranslation(0, (mount.top ?? FAN.housingTop) - 0.01, 0),
          )
          .multiply(_s.makeScale(1, it.rod + 0.01, 1))
      : null;
    it.a = hashAngle(it.x, it.z);
  }
  function rebuild() {
    if (!pieces) return;
    if (items.length > cap) makePools(Math.max(32, items.length * 2));
    for (const p of pools) {
      // flush fans have no canopy or rod (the housing is against the ceiling)
      const list =
        p.kind === 'rod' || p.kind === 'canopy'
          ? items.filter((it) => it.rodM)
          : items;
      p.list = list;
      p.mesh.count = list.length;
      list.forEach((it, i) => {
        const m =
          p.kind === 'canopy'
            ? it.cup
            : p.kind === 'rod'
              ? it.rodM
              : p.kind === 'blades'
                ? spun(it)
                : it.base;
        p.mesh.setMatrixAt(i, m);
      });
      p.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  const spun = (it) => _m.copy(it.base).multiply(_r.makeRotationY(it.a));
  function add(owner, list) {
    remove(owner, true);
    const own = list.map((q) => ({ ...q }));
    for (const it of own) frame(it);
    owners.set(owner, own);
    items = [...owners.values()].flat();
    rebuild();
  }
  function remove(owner, quiet) {
    if (!owners.delete(owner)) return;
    items = [...owners.values()].flat();
    if (!quiet) rebuild();
  }
  loadFan(1, 'tropical').then((P) => {
    if (!P) return;
    pieces = P;
    makePools(64);
    for (const it of items) frame(it); // added before the model was in: mount at its real top
    rebuild();
  });
  game.updaters?.push(function porchFansTick(dt) {
    if (!pieces || !items.length) return;
    const cam = game.camera?.position;
    if (!cam) return;
    const bladePools = pools.filter((p) => p.kind === 'blades');
    let moved = false;
    items.forEach((it, i) => {
      _v.set(it.x, it.oy, it.z);
      if (_v.distanceToSquared(cam) > FAR * FAR) return;
      it.a -= dt * FAN.spin * 0.75;
      const m = spun(it);
      for (const p of bladePools) p.mesh.setMatrixAt(i, m);
      moved = true;
    });
    if (moved)
      for (const p of bladePools) p.mesh.instanceMatrix.needsUpdate = true;
  });
  return {
    add,
    remove,
    root,
    get count() {
      return items.length;
    },
  };
}

export function porchFans(game) {
  inst ||= create(game);
  return inst;
}

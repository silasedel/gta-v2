// Library-building batches (draw merge, Nov 22 night, 60 fps): the untextured parts of the user's library buildings
// (satellite dishes, roof tanks, fire escapes, grid towers ...) differ only by color, roughness and the night-window glow.
// They drew as one InstancedMesh per part (16 draws downtown, 11 of them one dish model). Here every such part of one
// shader variant goes into ONE BatchedMesh: the part's material color, roughness and glow are baked into the geometry as
// vertex attributes (color, aLibRG), the per-building tint is the batch's per-instance color, and the material's own
// shader (bldmodels.js variantMat: weathering, night windows) reads them instead of its uniforms. Same look, one draw
// per variant and shadow class. bldmodels.js decides which parts go here (?libbatch=0 = old: one InstancedMesh each).
import * as THREE from 'three';

const MAPS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'lightMap',
  'displacementMap',
  'envMap',
  'specularMap',
];

// can this part be drawn by a batch? (plain MeshStandardMaterial, no textures, opaque, no emissive, indexed or not)
export function batchable(geo, mat) {
  if (!mat || mat.type !== 'MeshStandardMaterial') return false;
  for (const k of MAPS) if (mat[k]) return false;
  if (mat.transparent || mat.alphaTest > 0 || mat.opacity < 1) return false;
  if (mat.vertexColors || mat.flatShading || mat.wireframe) return false;
  if (mat.emissive && mat.emissive.getHex() !== 0) return false;
  if (mat.side !== THREE.FrontSide) return false;
  if (!mat.userData.libVariant) return false;
  if (!geo?.attributes?.position || !geo.attributes.normal) return false;
  if (geo.morphAttributes?.position) return false;
  if (geo.groups && geo.groups.length > 1) return false;
  return true;
}

export function createLibBatcher(group) {
  const batches = new Map(); // variant key -> batch
  const geoIds = new WeakMap(); // batch -> Map(part geometry -> geometry id)
  const _c = new THREE.Color();

  // the batch's material: a clone of the first part's variant (same shader code), color / roughness / glow per vertex
  function batchMaterial(mat0) {
    const m = mat0.clone();
    m.color.set(0xffffff);
    m.roughness = 1;
    m.vertexColors = true;
    const prev = mat0.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.vertexShader = sh.vertexShader
        .replace(
          /#ifdef USE_INSTANCING(\s*)mat4 libIM = instanceMatrix;/,
          '#if defined( USE_BATCHING )$1mat4 libIM = batchingMatrix;$1#elif defined( USE_INSTANCING )$1mat4 libIM = instanceMatrix;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  vLibRG = aLibRG;',
        );
      sh.vertexShader =
        'attribute vec2 aLibRG; varying vec2 vLibRG;\n' + sh.vertexShader;
      sh.fragmentShader =
        'varying vec2 vLibRG;\n' +
        sh.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n  roughnessFactor = vLibRG.x;',
          )
          .replace('uLibNight * uLibGlow', 'uLibNight * vLibRG.y');
    };
    const key0 = mat0.customProgramCacheKey();
    m.customProgramCacheKey = () => key0 + '-batch';
    m.userData = { ...mat0.userData, libBatch: true };
    return m;
  }

  // a copy of the part geometry with only what the batch needs: position, normal, color, aLibRG, an index
  function batchGeometry(geo, mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', geo.attributes.position);
    g.setAttribute('normal', geo.attributes.normal);
    const n = geo.attributes.position.count;
    const col = new Float32Array(n * 3);
    const rg = new Float32Array(n * 2);
    const glow = mat.userData.libGlow ?? 1;
    for (let i = 0; i < n; i++) {
      col[i * 3] = mat.color.r;
      col[i * 3 + 1] = mat.color.g;
      col[i * 3 + 2] = mat.color.b;
      rg[i * 2] = mat.roughness;
      rg[i * 2 + 1] = glow;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aLibRG', new THREE.BufferAttribute(rg, 2));
    if (geo.index) g.setIndex(geo.index);
    else {
      const idx = new Uint32Array(n);
      for (let i = 0; i < n; i++) idx[i] = i;
      g.setIndex(new THREE.BufferAttribute(idx, 1));
    }
    return g;
  }

  function keyOf(mat, cast) {
    return (
      mat.customProgramCacheKey() +
      '|' +
      mat.metalness +
      '|' +
      mat.envMapIntensity +
      '|' +
      (cast ? 1 : 0)
    );
  }

  function batchFor(mat, cast) {
    const k = keyOf(mat, cast);
    let b = batches.get(k);
    if (!b) {
      const mesh = new THREE.BatchedMesh(
        256,
        65536,
        131072,
        batchMaterial(mat),
      );
      mesh.name = 'lib-batch';
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.userData.noDetailCull = true;
      mesh.sortObjects = false;
      group.add(mesh);
      b = { mesh, used: 0, n: 0, verts: 0, idx: 0, maxV: 65536, maxI: 131072 };
      geoIds.set(b, new Map());
      batches.set(k, b);
    }
    return b;
  }

  function geometryId(b, geo, mat) {
    const ids = geoIds.get(b);
    let id = ids.get(geo);
    if (id !== undefined) return id;
    const g = batchGeometry(geo, mat);
    const nv = g.attributes.position.count;
    const ni = g.index.count;
    if (b.verts + nv > b.maxV || b.idx + ni > b.maxI) {
      b.maxV = Math.max(b.maxV * 2, b.verts + nv);
      b.maxI = Math.max(b.maxI * 2, b.idx + ni);
      b.mesh.setGeometrySize(b.maxV, b.maxI);
    }
    id = b.mesh.addGeometry(g);
    b.verts += nv;
    b.idx += ni;
    ids.set(geo, id);
    return id;
  }

  // one tick: begin(), add() for every instance, end()
  function begin() {
    for (const b of batches.values()) b.used = 0;
  }
  function add(geo, mat, cast, matrix, tint) {
    const b = batchFor(mat, cast);
    const gid = geometryId(b, geo, mat);
    const m = b.mesh;
    if (b.used >= b.n) {
      if (b.n >= m.maxInstanceCount) m.setInstanceCount(m.maxInstanceCount * 2);
      m.addInstance(gid);
      b.n++;
    } else {
      m.setGeometryIdAt(b.used, gid);
      m.setVisibleAt(b.used, true);
    }
    m.setMatrixAt(b.used, matrix);
    _c.setRGB(tint[0], tint[1], tint[2]);
    m.setColorAt(b.used, _c);
    b.used++;
  }
  function end() {
    for (const b of batches.values()) {
      for (let i = b.used; i < b.n; i++) b.mesh.setVisibleAt(i, false);
      b.mesh.visible = b.used > 0;
      if (b.used > 0) b.mesh.computeBoundingSphere();
    }
  }
  return {
    begin,
    add,
    end,
    batches,
    get draws() {
      let n = 0;
      for (const b of batches.values()) if (b.used) n++;
      return n;
    },
  };
}

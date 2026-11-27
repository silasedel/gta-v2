// Southline V2 perf: never wait for a shader program to link inside a frame (perf track, Nov 19).
// The game has ~950 distinct shader programs and keeps creating about one a second while driving (new props, cars,
// people, interiors). three.js links a new program on its first draw and asks for its link status right away
// (getProgramParameter), which blocks until the GPU process has compiled it: 120 ms a second of main-thread stalls
// downtown in the in-app benchmark (tools/v2/bench-prof.mjs). Streamed city tiles were already warmed
// (perfGuards.v2.js); this covers everything else, the way shipped engines skip a draw until its pipeline is ready:
//   - a main-scene draw whose material has no program yet is skipped and the object is queued;
//   - before the next frame the queued objects' programs are created in one renderer.compile() call (no draw, no
//     status query: KHR_parallel_shader_compile links them in the background);
//   - a draw whose program is still linking is skipped; once program.isReady() it draws normally (usually 1-3 frames).
// Shadow / depth / override passes and other scenes are never gated. ?shadergate=0 = off (A/B).
import * as THREE from 'three';
import { compileForGame } from '../core/pace.js';

export const order = 941;

// Overnight Nov 22 (agent S): asking a program whether it has linked (program.isReady(), getProgramParameter) and
// reading its uniforms on first use are synchronous round trips to the GPU process. That process spends most of a frame
// waiting in SwapBuffers, so each round trip inside the frame waited up to 150 ms (app, downtown + chase, ?slowgl=1:
// 3.2 s in getUniforms on first draws, plus the per-draw isReady polls). Programs are now polled between frames by
// game.progPoll, only when the GPU has caught up (perf/gpuFence.v2.js) or a program waited over 250 ms; a linked
// program's uniforms and attributes are fetched there too, so its first draw needs no round trip. Draws skip until
// then (as before while linking). ?progpoll=0 = old (polled inside the draw).
const POLL = !(
  typeof location !== 'undefined' && /[?&]progpoll=0\b/.test(location.search)
);

// Same for textures (Nov 22): a texture's first upload inside the frame waited on the GPU process for 30-300 ms
// (?slowgl=1: 3.2 s of texSubImage2D / texSubImage3D in setTexture2D / setTexture2DArray over the drive). A main-scene
// object more than 25 m from the camera and the player whose material has a texture that was never uploaded skips its
// draw while the texture is uploaded between frames (when the GPU has caught up, or after 250 ms), at most 1 s; nearer
// objects, re-uploads (canvases that change, textures freed by the janitor) and anything that waited 1 s draw as before.
// ?texgate=0 = old.
const TEXGATE =
  POLL &&
  !(typeof location !== 'undefined' && /[?&]texgate=0\b/.test(location.search));

// off until same-camera shots are taken (?vergate=1 = on)
const VERGATE =
  POLL &&
  typeof location !== 'undefined' &&
  /[?&]vergate=1\b/.test(location.search);

// ?gatevariants=0: old behavior (a new variant of a known material links inside the draw)
const VARIANTS = !(
  typeof location !== 'undefined' &&
  /[?&]gatevariants=0\b/.test(location.search)
);
// one bit per kind of object a material's program is built for
function variantBit(o) {
  return (
    1 <<
    ((o.isInstancedMesh ? 1 : 0) +
      (o.isInstancedMesh && o.instanceColor ? 2 : 0) +
      (o.isSkinnedMesh ? 4 : 0) +
      (o.isBatchedMesh ? 8 : 0))
  );
}

export function initV2(game) {
  if (
    typeof location !== 'undefined' &&
    /[?&]shadergate=0\b/.test(location.search)
  )
    return;
  const r = game.renderer;
  const gl = r.getContext();
  if (!gl.getExtension('KHR_parallel_shader_compile')) return; // without it nothing can link in the background
  const orig = r.renderBufferDirect;
  const props = r.properties;
  const poll = createPoller(game);
  game.progPoll = POLL ? poll : null;
  const texGate = createTexGate(game);
  game.texGate = TEXGATE ? texGate.stats : null;
  const queue = [];
  const stats = (game.shaderGate = {
    skipped: 0,
    queued: 0,
    compiled: 0,
    empty: 0,
    variants: 0,
    on: true,
  });
  r.renderBufferDirect = function (
    camera,
    scene,
    geometry,
    material,
    object,
    group,
  ) {
    // perf (Nov 19): instanced pools with no live instances still cost a full draw setup (program, uniforms, VAO) every
    // pass: about half of the ~400 city prop pools are empty at any time (measured 968 main-pass draws downtown)
    if (object.isInstancedMesh && object.count === 0) {
      stats.empty++;
      return;
    }
    if (
      stats.on &&
      game.ready &&
      scene === game.scene &&
      material !== scene.overrideMaterial
    ) {
      const om = object.material;
      if (om === material || (Array.isArray(om) && om.includes(material))) {
        // a texture never uploaded yet: uploaded between frames first (see texGate below)
        if (TEXGATE && material.__psTexOk !== material.version) {
          if (texGate.hold(material, object)) {
            stats.texSkipped = (stats.texSkipped || 0) + 1;
            return;
          }
        }
        const mp = props.get(material);
        const prog = mp.currentProgram;
        if (!prog) {
          if (!object.__psGateQ) {
            object.__psGateQ = true;
            queue.push(object);
            stats.queued++;
          }
          stats.skipped++;
          return;
        }
        // a material whose version changed since its last draw (needsUpdate) gets its program rebuilt inside the
        // draw, and a new program links and fetches its uniforms right there (?slowgl=1: most of the remaining
        // first-use getUniforms waits). Compiled between frames first, like a new material (off for now: ?vergate=1).
        if (
          VERGATE &&
          mp.__version !== undefined &&
          material.version !== mp.__version &&
          !material.__psNoVer
        ) {
          const now = performance.now();
          if (material.__psVerSeen !== material.version) {
            material.__psVerSeen = material.version;
            material.__psVerT = now;
            material.__psVerN = (material.__psVerN || 0) + 1;
            // materials that change all the time draw as before
            if (material.__psVerN > 20) {
              material.__psNoVer = true;
            }
          }
          if (!material.__psNoVer && now - material.__psVerT < 1000) {
            if (material.__psCompiledVer !== material.version) {
              if (!object.__psGateQ) {
                object.__psGateQ = true;
                queue.push(object);
                stats.queued++;
              }
              stats.verSkipped = (stats.verSkipped || 0) + 1;
              return;
            }
            const p2 = mp.currentProgram;
            if (p2 && !p2.__psOk && POLL) {
              poll.add(p2);
              stats.verSkipped = (stats.verSkipped || 0) + 1;
              return;
            }
          }
        }
        if (!prog.__psOk) {
          if (POLL) {
            poll.add(prog);
            stats.skipped++;
            return;
          }
          if (!prog.isReady()) {
            stats.skipped++;
            return;
          }
          prog.__psOk = true;
        }
        // crash pass (Nov 21): the material has a program, but for another kind of object (plain / instanced /
        // instance colors / skinned / batched). three.js would link that variant inside this draw (a stall of a few
        // hundred ms on Metal); it is compiled in the background and drawn once linked, like a new material.
        if (VARIANTS) {
          const bit = variantBit(object);
          let mask = material.__psVar;
          if (mask === undefined)
            mask = material.__psVar = variantBit({
              isInstancedMesh: mp.instancing,
              instanceColor: mp.instancingColor,
              isSkinnedMesh: mp.skinning,
              isBatchedMesh: mp.batching,
            });
          if (!(mask & bit)) {
            const pend = material.__psVarPend?.[bit];
            if (pend && pend.every((p) => (POLL ? poll.ok(p) : p.isReady()))) {
              material.__psVar = mask | bit;
              delete material.__psVarPend[bit];
            } else {
              if (!pend && !object.__psGateQ) {
                object.__psGateQ = true;
                queue.push(object);
                stats.queued++;
                stats.variants++;
              }
              stats.skipped++;
              return;
            }
          }
        }
      }
    }
    return orig.call(this, camera, scene, geometry, material, object, group);
  };
  // Transparent double-sided materials: three.js draws them twice per frame, flipping material.side and setting
  // needsUpdate before each pass, so every such material re-ran getProgram (program parameters + cache-key string) twice a
  // frame (glass, decals: ~15 a frame measured), CPU time plus old-space garbage. Drawn in one pass instead (thin glass and
  // decals look the same). ?singlepass=0 = old.
  if (!/[?&]singlepass=0\b/.test(location.search)) {
    const MP = THREE.Material.prototype,
      obr = MP.onBeforeRender;
    MP.onBeforeRender = function (...a) {
      if (
        this.transparent &&
        this.side === THREE.DoubleSide &&
        !this.forceSinglePass
      )
        this.forceSinglePass = true;
      return obr.apply(this, a);
    };
    // Nov 25 (combat first-use stalls): the same switch before every compile. renderer.compile builds a transparent
    // double-sided material as two one-sided programs (the two-pass draw), but it is drawn in one pass (above): its real
    // program was never precompiled and linked inside the first frame that drew it (muzzle flash, tracers, shockwave,
    // glass, decals, beams: every warm-up of them missed).
    const comp0 = r.compile;
    const singlePass = (o) => {
      const ms = o.material;
      if (!ms) return;
      for (const m of Array.isArray(ms) ? ms : [ms]) {
        if (
          m &&
          m.transparent &&
          m.side === THREE.DoubleSide &&
          !m.forceSinglePass
        ) {
          m.forceSinglePass = true;
        }
      }
    };
    r.compile = function (sc, ...rest) {
      try {
        if (sc && sc.traverse) sc.traverse(singlePass);
      } catch (e) {
        // never break a compile
      }
      return comp0.call(this, sc, ...rest);
    };
  }
  // Shadow pass: three.js shares one depth material between all casters and rewrites its side / instancing / skinning per
  // object, so the shared material switched programs (program parameters + cache key) several times a frame. Each caster
  // class (side x instanced x skinned) gets its own depth material instead, assigned the first time it casts.
  // ?shadowdepth=0 = old.
  if (!/[?&]shadowdepth=0\b/.test(location.search)) {
    const DM = new Map();
    const SIDE = {
      [THREE.FrontSide]: THREE.BackSide,
      [THREE.BackSide]: THREE.FrontSide,
      [THREE.DoubleSide]: THREE.DoubleSide,
    };
    const OP = THREE.Object3D.prototype,
      obs = OP.onBeforeShadow;
    OP.onBeforeShadow = function (
      renderer,
      object,
      camera,
      shadowCamera,
      geometry,
      depthMaterial,
      group,
    ) {
      if (
        this.customDepthMaterial === undefined &&
        depthMaterial &&
        depthMaterial.isMeshDepthMaterial &&
        depthMaterial.depthPacking === THREE.RGBADepthPacking &&
        !Array.isArray(this.material) &&
        this.material
      ) {
        const m = this.material;
        const side =
          m.shadowSide !== null && m.shadowSide !== undefined
            ? m.shadowSide
            : SIDE[m.side];
        const k =
          side +
          '|' +
          (this.isInstancedMesh ? 1 : 0) +
          '|' +
          (this.isSkinnedMesh ? 1 : 0) +
          '|' +
          (this.isBatchedMesh ? 1 : 0);
        let d = DM.get(k);
        if (!d) {
          d = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
          });
          d.name = 'psShadowDepth ' + k;
          DM.set(k, d);
        }
        this.customDepthMaterial = d;
      }
      return obs.call(
        this,
        renderer,
        object,
        camera,
        shadowCamera,
        geometry,
        depthMaterial,
        group,
      );
    };
  }
  // the queued objects' programs, created between frames in one compile call (one light traversal for all of them)
  const batch = [];
  const fake = {
    traverse(cb) {
      for (let i = 0; i < batch.length; i++) cb(batch[i]);
    },
    traverseVisible() {
      /* the queued objects hold no lights */
    },
  };
  game.updaters.push(function shaderGateCompile() {
    if (!queue.length) return;
    batch.length = 0;
    for (let i = 0; i < queue.length && batch.length < 64; i++) {
      const o = queue[i];
      o.__psGateQ = false;
      if (o.material) batch.push(o);
    }
    queue.splice(0, Math.min(queue.length, 64));
    const n0 = r.info.programs.length;
    try {
      compileForGame(r, THREE, fake, game.camera, game.scene);
      stats.compiled += batch.length;
      for (let i = 0; i < batch.length; i++) {
        for (const m of [].concat(batch[i].material)) {
          if (m) {
            m.__psCompiledVer = m.version;
          }
        }
      }
    } catch (e) {
      console.warn('[shaderGate] compile', e);
    }
    // variant requests: drawn once the programs this compile created have linked
    const made = r.info.programs.slice(n0);
    for (let i = 0; i < batch.length; i++) {
      const o = batch[i];
      for (const m of [].concat(o.material)) {
        if (!m || m.__psVar === undefined) continue;
        const bit = variantBit(o);
        if (m.__psVar & bit) continue;
        (m.__psVarPend ||= {})[bit] = made;
      }
    }
    batch.length = 0;
  });
}

// Off-frame program readiness (see the header). poll.add(program) queues it; poll.ok(program) is true once it has linked
// and its uniforms are fetched (queues it otherwise). Never polls inside a frame.
function createPoller(game) {
  const pending = new Set();
  const since = new Map();
  const stats = { polls: 0, ready: 0, forced: 0 };
  function add(p) {
    if (!p || p.__psOk || pending.has(p)) {
      return;
    }
    pending.add(p);
    since.set(p, performance.now());
  }
  function ok(p) {
    if (p.__psOk) {
      return true;
    }
    add(p);
    return false;
  }
  function tick() {
    setTimeout(tick, pending.size ? 8 : 50);
    if (!pending.size) {
      return;
    }
    const now = performance.now();
    let oldest = Infinity;
    for (const t of since.values()) {
      oldest = Math.min(oldest, t);
    }
    const idle = !game.gpuFence || game.gpuFence.ready();
    if (!idle && now - oldest < 250) {
      return;
    }
    if (!idle) {
      stats.forced++;
    }
    let n = 0;
    for (const p of pending) {
      if (n++ >= 16) {
        break;
      }
      // released meanwhile (three.js clears program.program on destroy)
      if (!p.program) {
        pending.delete(p);
        since.delete(p);
        continue;
      }
      stats.polls++;
      let ready = false;
      try {
        ready = p.isReady();
        if (ready) {
          // first-use program info (uniform / attribute tables): one round trip, here instead of in the frame
          p.getUniforms();
          p.getAttributes();
        }
      } catch (e) {
        ready = true;
      }
      if (ready) {
        p.__psOk = true;
        stats.ready++;
        pending.delete(p);
        since.delete(p);
      }
    }
  }
  setTimeout(tick, 50);
  return { add, ok, stats, pending };
}

const TEX_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'lightMap',
  'displacementMap',
  'specularMap',
  'envMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'transmissionMap',
  'thicknessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularIntensityMap',
  'specularColorMap',
  'iridescenceMap',
  'anisotropyMap',
];
const NEAR_R = 25;
const _sph = new THREE.Sphere();

function createTexGate(game) {
  const r = game.renderer;
  const props = r.properties;
  const queue = new Set();
  const since = new Map();
  const stats = { held: 0, uploaded: 0, mb: 0, forced: 0, gaveUp: 0 };
  // first upload still to do: the texture has content but no WebGL texture yet
  function firstUpload(t) {
    if (!t || !t.isTexture || t.isRenderTargetTexture || t.isVideoTexture) {
      return false;
    }
    if (t.__psNoGate || !(t.version > 0)) {
      return false;
    }
    const tp = props.get(t);
    return !tp.__webglTexture && tp.__version !== t.version;
  }
  function pendingOf(m) {
    let list = null;
    for (let i = 0; i < TEX_KEYS.length; i++) {
      const t = m[TEX_KEYS[i]];
      if (t && firstUpload(t)) {
        (list ||= []).push(t);
      }
    }
    const u = m.uniforms;
    if (u) {
      for (const k in u) {
        const v = u[k] && u[k].value;
        if (v && v.isTexture && firstUpload(v)) {
          (list ||= []).push(v);
        }
      }
    }
    return list;
  }
  // bounds that already exist only (computing them here raised three.js warnings on odd geometry): none = near
  function near(o) {
    const bs =
      o.isInstancedMesh || o.isBatchedMesh
        ? o.boundingSphere
        : o.geometry && o.geometry.boundingSphere;
    if (!bs || !(bs.radius >= 0)) {
      return true;
    }
    _sph.copy(bs).applyMatrix4(o.matrixWorld);
    const cp = game.camera.position;
    const pp = game.player?.position;
    if (_sph.center.distanceTo(cp) - _sph.radius < NEAR_R) {
      return true;
    }
    return !!(pp && _sph.center.distanceTo(pp) - _sph.radius < NEAR_R);
  }
  // true: skip this draw (its textures upload between frames)
  function hold(m, o) {
    const list = pendingOf(m);
    if (!list) {
      m.__psTexOk = m.version;
      m.__psTexT = 0;
      return false;
    }
    const now = performance.now();
    if (!m.__psTexT) {
      m.__psTexT = now;
    }
    if (now - m.__psTexT > 1000 || near(o)) {
      return false;
    }
    for (const t of list) {
      if (!queue.has(t)) {
        queue.add(t);
        since.set(t, now);
      }
    }
    stats.held++;
    return true;
  }
  function bytesOf(t) {
    const img = t.image || {};
    const w = img.width || 0;
    const h = img.height || 0;
    const d = img.depth || 1;
    return w * h * d * 4;
  }
  function tick() {
    setTimeout(tick, queue.size ? 8 : 50);
    if (!queue.size || !game.camera) {
      return;
    }
    const now = performance.now();
    let oldest = Infinity;
    for (const t of since.values()) {
      oldest = Math.min(oldest, t);
    }
    const idle = !game.gpuFence || game.gpuFence.ready();
    if (!idle && now - oldest < 250) {
      return;
    }
    if (!idle) {
      stats.forced++;
    }
    let bytes = 0;
    for (const t of queue) {
      if (bytes > 0 && bytes + bytesOf(t) > 8 << 20) {
        break;
      }
      queue.delete(t);
      since.delete(t);
      if (!firstUpload(t)) {
        continue;
      }
      bytes += bytesOf(t);
      try {
        r.initTexture(t);
      } catch (e) {
        /* drawn (and uploaded) by three.js instead */
      }
      // an upload three.js could not do (image not complete...) is never held again
      if (firstUpload(t)) {
        t.__psNoGate = true;
        stats.gaveUp++;
      } else {
        stats.uploaded++;
      }
    }
    stats.mb += bytes / 1048576;
  }
  setTimeout(tick, 50);
  return { hold, stats };
}

// Shared water interaction (Nov 20, user: "an interactive water surface for everything"). One API for every system that
// touches the water: the GPU ripple field the ocean shader samples (src/fx/water/rippleSim.js), pooled splash particles
// sized by impact energy (game.fx), and generic buoyancy for dynamic Rapier bodies (src/fx/water/buoyancy.js).
//
//   game.water.surfaceAt(x, z)                    water surface y (sea level + the shared swell, game.waves)
//   game.water.isWater(x, z)                      map water (sea, bay, canals, lakes)
//   game.water.disturb(x0, z0, x1, z1, r, s)      raw capsule stamp into the ripple field (s: m/s, negative pushes down)
//   game.water.ripple(x, z, strength = 1, r)      a small ring (footsteps, drips, bobbing)
//   game.water.wake(x, z, vx, vz, width, s)       a moving body this frame (call every frame; the field makes the wake)
//   game.water.splash(x, y, z, energyJ, r, snd)   splash particles + a ring wave, size from the impact energy (joules)
//   game.water.bubbles(x, z, r)                   air escaping from something sinking
//   game.water.buoyancy                           add(body, opts) / exclude(body) / stats (see buoyancy.js)
//   game.water.ripples                            { texture, rect } for other water shaders (rect: cx, cz, 1 / size, on)
//
// Automatic sources (each frame, near the camera): the player (swimming, wading, sprint splashes, jumping in), cars in the
// water, boats (hull wake; a boat with `ownRipples = true` stamps its own), seaplane floats, people in the water.
// ?waterfx=0 = off (no ripple field, no buoyancy, the old fx rings).
import * as THREE from 'three';
import { createRippleSim } from './water/rippleSim.js';
import { createBuoyancy } from './water/buoyancy.js';

export const order = 60;

const OFF =
  typeof location !== 'undefined' && /[?&]waterfx=0\b/.test(location.search);
const PLAYER_MASS = 80;
const BOAT_RIPPLE_OLD =
  typeof location !== 'undefined' && /[?&]boatripple=1\b/.test(location.search);
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _w = new THREE.Vector3();

export async function initV2(game) {
  if (OFF || game.water) return;
  const city = () => game.city;
  const sea = () => city()?.seaLevel ?? -0.12;
  const stats = { splashes: 0, ms: 0 };
  const api = {
    get sea() {
      return sea();
    },
    surfaceAt(x, z) {
      const W = game.waves;
      return sea() + (W?.shaderOn ? W.heightAt(x, z) : 0);
    },
    isWater(x, z) {
      return !!city()?.isWater?.(x, z);
    },
    stats,
  };
  let sim = null;
  try {
    sim = createRippleSim(game.renderer);
  } catch (e) {
    console.warn('[water] ripple field off', e);
  }

  api.disturb = (x0, z0, x1, z1, r, s) => sim?.disturb(x0, z0, x1, z1, r, s);
  api.ripple = (x, z, strength = 1, r = 0.35) =>
    sim?.disturb(x, z, x, z, r, -0.9 * strength);
  api.wake = (x, z, vx, vz, width, strength = 1) => {
    const sp = Math.hypot(vx, vz);
    // a short capsule back along the motion (one frame of travel), pushing down by speed
    const back = Math.min(1.5, sp * 0.05 + 0.1);
    const ix = sp > 0.01 ? vx / sp : 0;
    const iz = sp > 0.01 ? vz / sp : 0;
    sim?.disturb(
      x - ix * back,
      z - iz * back,
      x,
      z,
      width,
      -(0.2 + sp * 0.45) * strength,
    );
  };
  api.splash = (x, y, z, energy, r = 0.5, sound = true) => {
    // ~0.35 for a crate dropped in, 0.7 for a running jump, 2 for a 10 m fall, 4 for a car
    const s = THREE.MathUtils.clamp(
      Math.sqrt(Math.max(0, energy) / 2000),
      0.15,
      4,
    );
    const sy = api.surfaceAt(x, z);
    game.fx?.splash?.(_v.set(x, sy, z), s);
    sim?.disturb(x, z, x, z, Math.max(r, 0.3 + s * 0.35), -(3 + s * 6));
    if (sound && s > 0.2)
      game.audio?.play?.('splash', {
        position: _v.set(x, sy, z),
        volume: Math.min(1, 0.25 + s * 0.3),
      });
    stats.splashes++;
  };
  api.bubbles = (x, z, r = 0.4) => {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * r;
    const bx = x + Math.cos(a) * d;
    const bz = z + Math.sin(a) * d;
    sim?.disturb(bx, bz, bx, bz, 0.18 + Math.random() * 0.12, -1.6);
    game.fx?.splash?.(_v.set(bx, api.surfaceAt(bx, bz), bz), 0.15);
  };
  Object.defineProperty(api, 'ripples', {
    get: () => (sim ? { texture: sim.texture, rect: sim.rect } : null),
  });
  api.ownsPlayer = true; // fx.js leaves the player's water effects to this module
  game.water = api;

  // ---- ocean shader hook: the ripple field adds surface normals and a little foam on steep crests. Patched at runtime like
  // the swell and the fresh water (waves.js): text is only inserted (before the shoreline block and the foam color), so the
  // other patches still find their anchors.
  const ripU = {
    tRip: { value: sim ? sim.texture : null },
    uRipRect: { value: sim ? sim.rect : new THREE.Vector4() },
  };
  const RIP_DECL = 'uniform sampler2D tRip; uniform vec4 uRipRect;\n';
  const RIP_A = '// ---- shoreline distance (0 at the coast';
  const RIP_B = 'vec3 foamC =';
  const RIP_N = /* glsl */ `float wRipFoam = 0.0;
        if ( uRipRect.w > 0.5 ) {
          vec2 ru = ( p - uRipRect.xy ) * uRipRect.z + 0.5;
          vec2 re = min( ru, 1.0 - ru );
          if ( min( re.x, re.y ) > 0.0 ) {
            float rt = 1.0 / ${sim ? sim.RES : 256}.0;
            float rh = texture2D( tRip, ru ).r;
            float rx = texture2D( tRip, ru + vec2( rt, 0.0 ) ).r - texture2D( tRip, ru - vec2( rt, 0.0 ) ).r;
            float rz = texture2D( tRip, ru + vec2( 0.0, rt ) ).r - texture2D( tRip, ru - vec2( 0.0, rt ) ).r;
            float rFade = smoothstep( 0.0, 0.06, min( re.x, re.y ) ) * ( 1.0 - smoothstep( 70.0, 150.0, dist ) );
            vec2 rg = vec2( rx, rz ) * uRipRect.z / ( 2.0 * rt ) * rFade; // surface slope (m / m)
            N = normalize( N + vec3( -rg.x, 0.0, -rg.y ) * 1.6 );
            wRipFoam = smoothstep( 0.22, 0.6, length( rg ) ) * smoothstep( 0.015, 0.05, abs( rh ) );
          }
        }
        `;
  function patchOceanMaterial(mat) {
    let fs = mat.fragmentShader;
    if (fs.includes('uRipRect') || !fs.includes(RIP_A) || !fs.includes(RIP_B))
      return false;
    fs = fs.replace('void main() {', RIP_DECL + '      void main() {');
    fs = fs.replace(RIP_A, RIP_N + RIP_A);
    fs = fs.replace(
      RIP_B,
      'fA = max( fA, wRipFoam * 0.55 );\n        ' + RIP_B,
    );
    mat.fragmentShader = fs;
    mat.uniforms.tRip = ripU.tRip;
    mat.uniforms.uRipRect = ripU.uRipRect;
    mat.needsUpdate = true;
    return true;
  }
  let oceanPatched = 0;
  function bindOcean() {
    if (!sim) return;
    if (!oceanPatched && game.env?.ocean?.mesh) {
      oceanPatched = -1;
      const mats = new Set();
      game.env.ocean.mesh.traverse((o) => {
        if (o.isMesh && o.material?.isShaderMaterial) mats.add(o.material);
      });
      for (const m of mats) if (patchOceanMaterial(m)) oceanPatched = 1;
      if (oceanPatched < 0)
        console.warn('[water] ocean ripple anchors not found');
    }
    ripU.tRip.value = sim.texture;
  }

  // ---- buoyancy for dynamic bodies
  const buoy = game.world ? createBuoyancy(game, api) : null;
  api.buoyancy = buoy;
  if (buoy) {
    game.fixedHooks?.push(function waterBuoyancy(dt) {
      buoy.fixed(dt);
    });
  }
  let scanT = 0;

  // ---- automatic sources
  const PL = {
    px: 0,
    pz: 0,
    has: false,
    airVy: 0,
    wasWet: false,
    strokeT: 0,
    strideT: 0,
    idleT: 0,
  };
  function playerSources(dt) {
    const P = game.player;
    if (!P?.position || P.state?.inVehicle) {
      PL.has = false;
      return;
    }
    const p = P.position;
    const surf = api.surfaceAt(p.x, p.z);
    const depth = P.waterDepth || 0;
    const wet = depth > 0.05 && p.y < surf + 0.05 && api.isWater(p.x, p.z);
    const vx = P.velocity?.x || 0;
    const vy = P.velocity?.y || 0;
    const vz = P.velocity?.z || 0;
    const sp = Math.hypot(vx, vz);
    if (!wet) {
      // falling toward the water: remember the fastest drop for the entry splash
      PL.airVy = P.state?.grounded ? 0 : Math.min(PL.airVy, vy);
    } else if (!PL.wasWet) {
      const vDown = Math.min(PL.airVy, vy);
      const e = 0.5 * PLAYER_MASS * (vDown * vDown + sp * sp);
      if (vDown < -2.5 || (sp > 3 && depth > 0.3))
        api.splash(p.x, surf, p.z, e, 0.6, false);
      PL.airVy = 0;
    }
    PL.wasWet = wet;
    if (!wet) {
      PL.has = false;
      return;
    }
    const x0 = PL.has ? PL.px : p.x;
    const z0 = PL.has ? PL.pz : p.z;
    PL.px = p.x;
    PL.pz = p.z;
    PL.has = true;
    const under = P.headUnderwater && p.y < surf - 1.6;
    if (under) return;
    const hx = Math.sin(P.heading || 0);
    const hz = Math.cos(P.heading || 0);
    if (P.swimming) {
      // the body at the surface: a trough that follows him (the field turns it into a wake / bow wave)
      sim?.disturb(x0, z0, p.x, p.z, 0.45, -(0.25 + sp * 0.55));
      PL.strokeT -= dt;
      if (sp > 0.4 && PL.strokeT <= 0) {
        // arm strokes: a push ahead to one side, alternating
        PL.strokeT = sp > 2.4 ? 0.38 : 0.55;
        PL.side = -(PL.side || 1);
        const sx = p.x + hx * 0.7 + hz * 0.3 * PL.side;
        const sz = p.z + hz * 0.7 - hx * 0.3 * PL.side;
        sim?.disturb(sx, sz, sx, sz, 0.25, -(2.2 + sp * 0.8));
        // a small splash at every hand entry (polish Nov 21: the crawl's strokes threw no water below sprint speed)
        if (sp > 1.0)
          game.fx?.splash?.(_v.set(sx, surf, sz), sp > 2.4 ? 0.16 : 0.1);
      }
      PL.idleT -= dt;
      if (sp <= 0.4 && PL.idleT <= 0) {
        // treading water: soft rings from the hands
        PL.idleT = 0.9;
        sim?.disturb(p.x, p.z, p.x, p.z, 0.6, -1.2);
      }
      return;
    }
    // wading: the legs cut the surface; sprinting through the shallows throws spray every stride
    if (sp > 0.2 || Math.random() < dt * 0.6) {
      sim?.disturb(
        x0,
        z0,
        p.x,
        p.z,
        0.3,
        -(0.25 + sp * 0.5) * Math.min(1, depth / 0.35 + 0.3),
      );
    }
    PL.strideT -= dt * sp;
    if (PL.strideT <= 0) {
      PL.strideT = 0.85;
      if (sp > 3.4 && depth > 0.06 && depth < 1.0) {
        const s = Math.min(0.55, 0.2 + (sp - 3.4) * 0.06 + depth * 0.2);
        game.fx?.splash?.(_v.set(p.x + hx * 0.25, surf, p.z + hz * 0.25), s);
        sim?.disturb(p.x, p.z, p.x, p.z, 0.4, -2.5);
      }
    }
  }

  // cars in the water (wading, floating, sinking): their bodies push the surface around
  function carSources() {
    const list = game.vehicles?.list;
    if (!list) return;
    const S = sea();
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (!v || v.isBoat) continue;
      const q = v.mesh?.position || v.group?.position;
      if (!q || q.y > S + 1.6) continue;
      if (!api.isWater(q.x, q.z)) continue;
      const lv = v.velocity;
      const vx = lv?.x || 0;
      const vz = lv?.z || 0;
      const w = (v.spec?.W || 1.9) * 0.55;
      api.wake(q.x, q.z, vx, vz, w, 0.8);
    }
  }

  // boats: a stamp along the hull at the waterline; the field makes the V wake (the boat wake ribbons stay boats.js')
  function boatSources() {
    const list = game.vehicles?.boats;
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b?.mesh || b.disposed || b.ownRipples) continue;
      const m = b.mesh;
      const L = b.spec?.L || 6;
      const W = b.spec?.W || 2.2;
      _w.set(0, 0, L * 0.45).applyQuaternion(m.quaternion);
      const sp = b.velocity
        ? Math.hypot(b.velocity.x, b.velocity.z)
        : Math.abs(b.speed || 0);
      if (sp < 0.3 && Math.random() > 0.05) continue;
      // an airboat skims on its flat bottom and pushes far less water than a displacement hull: full strength
      // drew a steep V whose crest foam and mirror-like slopes read as two flat white bands on the glassy springs
      const hull = b.isAirboat ? 0.3 : 1;
      // Nov 22 (boat fx): at speed the full stamp raised two steep walls whose sky reflection read as two solid white
      // bars behind every fast boat; the boat's own foam ribbons and Kelvin arms (boats/wakefx.js) now draw the wake, so
      // the field gets a gentler push that keeps the ripple / normal detail. ?boatripple=1 = old.
      const s = BOAT_RIPPLE_OLD
        ? -(0.3 + Math.min(sp, 25) * 0.22) * hull
        : -(0.3 + Math.min(sp, 5) * 0.12) *
          hull *
          Math.max(0.12, Math.min(1, 1 - (sp - 4) / 8)); // planing: the hull barely touches the field
      sim?.disturb(
        m.position.x + _w.x,
        m.position.z + _w.z,
        m.position.x - _w.x,
        m.position.z - _w.z,
        W * 0.45,
        s,
      );
    }
  }

  // seaplanes: each float in the water stamps its own wake; touching down hard throws a splash
  function aircraftSources() {
    const list = game.air?.list;
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const A = list[i];
      const S = A?.S;
      if (!S?.floats?.length || !S.onWater) {
        if (S) S._wfxWet = false;
        continue;
      }
      _q.copy(S.q);
      const sp = Math.hypot(S.vel.x, S.vel.z);
      for (let k = 0; k < S.floats.length; k++) {
        const fl = S.floats[k];
        if (!fl.contact) continue;
        _w.copy(fl.c).applyQuaternion(_q).add(S.pos);
        api.wake(
          _w.x,
          _w.z,
          S.vel.x,
          S.vel.z,
          0.5,
          0.6 + Math.min(1.5, fl.depth * 3),
        );
      }
      // touchdown (not a plane that spawned on its moorings): energy of the sink rate plus a share of the speed
      if (S._wfxWet === false && (S.vel.y < -0.8 || sp > 12)) {
        const e =
          0.5 * (S.T?.mass || 900) * (S.vel.y * S.vel.y * 4 + sp * sp * 0.05);
        api.splash(S.pos.x, sea(), S.pos.z, e, 1.2, true);
      }
      S._wfxWet = true;
    }
  }

  // people in the water (NPCs that walked or fell in): rings around them
  let pedI = 0;
  function pedSources() {
    const list = game.peds?.list;
    if (!list?.length) return;
    const S = sea();
    const cam = game.camera?.position;
    // a slice of the crowd per frame: cheap with hundreds of people
    const n = Math.min(list.length, 24);
    for (let k = 0; k < n; k++) {
      pedI = (pedI + 1) % list.length;
      const pd = list[pedI];
      const q = pd?.pos;
      if (!q || q.y > S - 0.05) continue;
      if (cam && Math.abs(q.x - cam.x) + Math.abs(q.z - cam.z) > 90) continue;
      if (!api.isWater(q.x, q.z)) continue;
      sim?.disturb(q.x, q.z, q.x, q.z, 0.4, -(0.6 + (pd.speed || 0) * 0.8));
    }
  }

  game.updaters.push(function waterInteract(dt) {
    if (!sim) return;
    const t0 = performance.now();
    try {
      playerSources(dt);
      carSources();
      boatSources();
      aircraftSources();
      pedSources();
      scanT -= dt;
      if (buoy && scanT <= 0) {
        scanT = 0.25;
        buoy.scan(0.25);
      }
      const c = game.camera?.position;
      const P = game.player?.position;
      // the field covers 80 m: center it between the camera and the player (the action is around him)
      const fx = c && P ? c.x * 0.4 + P.x * 0.6 : c?.x || 0;
      const fz = c && P ? c.z * 0.4 + P.z * 0.6 : c?.z || 0;
      sim.update(dt, fx, fz);
      bindOcean();
    } catch (e) {
      if (!api._warned) {
        api._warned = true;
        console.error('[water] update failed', e);
      }
    }
    stats.ms = performance.now() - t0;
  });
}

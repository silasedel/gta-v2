// Strip-mall kit (Nov 21, user's target style for storefronts going forward: "a slightly different style and look of a
// shopping center"): a worn two-story 1980s Florida strip mall / motel block with
//   - sun-faded beige stucco with rain streaks and splash dirt (materials.js, baked from the user's texture library)
//   - a second-floor exterior walkway on a deep slab whose front edge is the sign fascia, a blue steel railing on top,
//     chunky square columns at the corners, dirty concrete soffit with conduit, junction boxes and soffit lights
//   - numbered doors and windows upstairs (window AC units, a hanging plant, jelly-jar lights)
//   - a terracotta barrel-tile mansard on the front and both sides with a deep overhang (real ribs, hips and ridge caps)
//   - box signs on the fascia (signs.js), dark-framed storefront bays with blinds, posters, notices and an OPEN neon
//   - a poured lot: raised concrete walk with a curb-cut landing at the hosted store's door, ramp flares with blue
//     handrails, yellow pipe bollards, old asphalt with faded stalls running out over a concrete apron, yellow wheel
//     stops, cracks, oil stains, a puddle, weeds and litter
//   - the user's props: slatted metal bin, planter, coconut palm, crossarm utility poles with a lamp arm, window ACs,
//     potted plant; sagging wires and service drops between them
// One storefront interior (src/world/interiors) can be hosted in a bay: the kit leaves its opening free and the store's own
// facade (glass, door, interior) shows there, so the door leads straight into the interior.
// Everything is in the site's frame (u along the facade, v toward the street, y up; see sites.js) and merged per material.
//   buildStripMall(game, site) -> Promise<{ group, dispose(), update(dt), info() }>
import * as THREE from 'three';
import { createGeo } from './geo.js';
import {
  stripMaterials,
  decalMaterial,
  decalCell,
  nightK,
  rnd,
} from './materials.js';
import * as S from './signs.js';
import { preloadLib, libClone } from '../libprops.js';
import { buildOverpass } from './overpass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = import.meta.env?.BASE_URL ?? '/';
const gltf = new GLTFLoader();
const vegCache = new Map();
function loadVeg(name) {
  if (!vegCache.has(name))
    vegCache.set(
      name,
      gltf
        .loadAsync(BASE + 'assets/models/vegetation/' + name + '.glb')
        .then((g) => g.scene),
    );
  return vegCache.get(name);
}

const DEF = {
  floor2: 4.25, // second floor (walkway) level
  soffit: 3.85, // ground-floor soffit (underside of the walkway slab)
  glassTop: 3.1, // top of the storefront glazing
  wallTop: 7.15, // top of the upper wall = underside of the mansard overhang
  fascia: [3.55, 4.5], // sign band at the walkway's front edge
  walkwayV: 7.05, // front of the walkway slab (fascia face at walkwayV + 0.07)
  eaveV: 7.2, // mansard eave line (front)
  sideOver: 0.55, // mansard overhang on the sides
  run: 0.75, // mansard run (plan) and rise: steep, so the tile reads from the lot below the deep overhang
  rise: 1.5,
  pier: 0.7,
};

export async function buildStripMall(game, site) {
  const B = { ...DEF, ...site.building };
  const L = site.lot;
  const M = stripMaterials();
  const g = createGeo();
  const R = rnd(site.seed || 7);
  const group = new THREE.Group();
  group.name = 'stripMall:' + site.id;
  group.position.set(site.frame.x, 0, site.frame.z);
  group.rotation.y = site.frame.heading;
  group.updateMatrixWorld(true);
  const disposables = [];
  const nightMats = []; // [material, (k) => void]
  const { u0, u1, back, front: F } = B;
  const G0 = site.ground ?? 0.15; // sidewalk top around the lot
  const ROAD = site.road ?? 0.05;
  await S.fontsReady();

  // ---------------------------------------------------------------- physics
  const RAP = game.RAPIER;
  const q = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    site.frame.heading,
  );
  const body = game.world.createRigidBody(
    RAP.RigidBodyDesc.fixed()
      .setTranslation(site.frame.x, 0, site.frame.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
  );
  const colliders = [];
  try {
    const _e = new THREE.Euler(),
      _q = new THREE.Quaternion();
    function col(u0_, u1_, y0, y1, v0, v1, o = {}) {
      const d = RAP.ColliderDesc.cuboid(
        (u1_ - u0_) / 2,
        (y1 - y0) / 2,
        (v1 - v0) / 2,
      ).setTranslation((u0_ + u1_) / 2, (y0 + y1) / 2, (v0 + v1) / 2);
      if (o.roll || o.pitch) {
        _q.setFromEuler(_e.set(o.pitch || 0, 0, o.roll || 0));
        d.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
      }
      const c = game.world.createCollider(d, body);
      if (o.surface) game.footSurface?.tagCollider?.(c, o.surface);
      colliders.push(c);
      return c;
    }
    function colCyl(u, y0, v, r, h, o = {}) {
      const d = RAP.ColliderDesc.cylinder(h / 2, r).setTranslation(
        u,
        y0 + h / 2,
        v,
      );
      const c = game.world.createCollider(d, body);
      if (o.surface) game.footSurface?.tagCollider?.(c, o.surface);
      colliders.push(c);
    }

    // ---------------------------------------------------------------- envelope
    const sy0 = B.soffit - 4; // stucco texture origin, ground floor (streaks hang from the soffit, dirt at the foot)
    const sy1 = B.wallTop - 4; // upper floor (streaks hang from the eave)
    const host = site.host; // { u0, u1 } opening of the hosted store (between the inner pier faces)
    const bays = site.bays || [];
    const walkY = L.walkY;
    const lowY = L.lowY; // asphalt / landing top (a skim over the sidewalk)
    // ground floor front with the store opening and the bay openings
    const gHoles = [
      { u0: host.u0, u1: host.u1, y0: -1, y1: B.soffit + 0.01, noSill: true },
      ...bays.map((b) => ({
        u0: b.u0,
        u1: b.u1,
        y0: walkY - 0.02,
        y1: B.glassTop,
      })),
    ];
    g.wall(M.stucco, u0, u1, -0.05, B.soffit, F, gHoles, {
      yb: sy0,
      reveal: 0.12,
    });
    // upper floor front with doors and windows
    const units = [];
    {
      const n = site.units?.n || 6,
        W = (u1 - u0) / n;
      for (let i = 0; i < n; i++) {
        const a = u0 + i * W;
        units.push({
          i,
          a,
          W,
          num: (site.units?.first || 201) + i,
          door: {
            u0: a + 0.42,
            u1: a + 1.37,
            y0: B.floor2,
            y1: B.floor2 + 2.15,
            noSill: true,
          },
          win: {
            u0: a + 1.72,
            u1: a + W - 0.34,
            y0: B.floor2 + 0.85,
            y1: B.floor2 + 2.05,
          },
        });
      }
    }
    const uHoles = units.flatMap((un) => [un.door, un.win]);
    g.wall(M.stucco, u0, u1, B.floor2 - 0.06, B.wallTop, F, uHoles, {
      yb: sy1,
      reveal: 0.13,
    });
    // sides and back: ground strip, a floor band, upper strip (each with its own streak origin)
    for (const [side, uu, sgn] of [
      ['left', u0, -1],
      ['right', u1, 1],
    ]) {
      const P = (y0, y1) =>
        sgn < 0
          ? [
              [uu, y0, back],
              [uu, y0, F],
              [uu, y1, F],
              [uu, y1, back],
            ]
          : [
              [uu, y0, F],
              [uu, y0, back],
              [uu, y1, back],
              [uu, y1, F],
            ];
      g.quad(M.stucco, P(-0.05, B.floor2), null, { yb: sy0 + 0.4 });
      g.quad(M.stucco, P(B.floor2, B.wallTop), null, { yb: sy1 });
      // floor band
      if (sgn < 0)
        g.box(
          M.stuccoTrim,
          uu - 0.035,
          uu,
          B.floor2 - 0.12,
          B.floor2 + 0.1,
          back - 0.035,
          F,
          { skip: 'right' },
        );
      else
        g.box(
          M.stuccoTrim,
          uu,
          uu + 0.035,
          B.floor2 - 0.12,
          B.floor2 + 0.1,
          back - 0.035,
          F,
          { skip: 'left' },
        );
      void side;
    }
    g.quad(
      M.stucco,
      [
        [u1, -0.05, back],
        [u0, -0.05, back],
        [u0, B.floor2, back],
        [u1, B.floor2, back],
      ],
      null,
      { yb: sy0 + 0.4 },
    );
    g.quad(
      M.stucco,
      [
        [u1, B.floor2, back],
        [u0, B.floor2, back],
        [u0, B.wallTop + B.rise + 0.2, back],
        [u1, B.wallTop + B.rise + 0.2, back],
      ],
      null,
      { yb: sy1 },
    );
    g.box(
      M.stuccoTrim,
      u0,
      u1,
      B.floor2 - 0.12,
      B.floor2 + 0.1,
      back - 0.035,
      back,
      { skip: 'front' },
    );
    // piers: corners and either side of the hosted store (proud of the wall, a plinth at the foot)
    const piers = [
      [u0 - 0.03, u0 + 0.42],
      [u1 - 0.42, u1 + 0.03],
      [host.u0 - B.pier, host.u0],
      [host.u1, host.u1 + B.pier],
    ];
    for (const [a, b] of piers) {
      g.box(M.stucco, a, b, -0.05, B.soffit, F - 0.02, F + 0.2, {
        yb: sy0,
        skip: 'back,top',
      });
      g.box(
        M.stuccoTrim,
        a - 0.03,
        b + 0.03,
        walkY - 0.05,
        walkY + 0.32,
        F - 0.02,
        F + 0.24,
        { skip: 'back' },
      );
    }
    // header band over the bays (a molding just above the glass)
    for (const b of bays)
      g.box(
        M.stuccoTrim,
        b.u0 - 0.02,
        b.u1 + 0.02,
        B.glassTop + 0.02,
        B.glassTop + 0.13,
        F - 0.02,
        F + 0.08,
        { skip: 'back' },
      );
    // colliders of the body (the hosted store keeps its own walls in its opening)
    const room = host.room || [host.u0, host.u1];
    col(u0, room[0] - 0.02, 0, B.wallTop, back, F);
    col(room[1] + 0.02, u1, 0, B.wallTop, back, F);
    col(u0, u1, 4.22, B.wallTop + 0.2 + B.rise, back, F); // its top is the roof deck (walkable: the escape crosses it)

    // ---------------------------------------------------------------- storefront bays (dark-framed aluminum, blinds, paper)
    const paperMats = [];
    const paper = (tex, o = {}) => {
      const m = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.92,
        metalness: 0,
        ...o,
      });
      m.name = 'paper';
      m.userData.tex = [1, 1];
      m.userData.shadow = false;
      disposables.push(m, tex);
      paperMats.push(m);
      return m;
    };
    const card = (mat, uC, yC, v, w, h) =>
      g.quad(
        mat,
        [
          [uC - w / 2, yC - h / 2, v],
          [uC + w / 2, yC - h / 2, v],
          [uC + w / 2, yC + h / 2, v],
          [uC - w / 2, yC + h / 2, v],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
    const glassV = F - 0.1;
    bays.forEach((b, bi) => {
      const yb = walkY + 0.42,
        yt = B.glassTop;
      // bulkhead panel
      g.box(
        M.darkMetal,
        b.u0,
        b.u1,
        walkY - 0.05,
        yb,
        glassV - 0.06,
        glassV + 0.03,
      );
      // frame: sill, head, jambs, mullions, transom
      g.box(
        M.darkMetal,
        b.u0,
        b.u1,
        yb,
        yb + 0.05,
        glassV - 0.04,
        glassV + 0.06,
      );
      g.box(
        M.darkMetal,
        b.u0,
        b.u1,
        yt - 0.06,
        yt,
        glassV - 0.04,
        glassV + 0.06,
      );
      g.box(
        M.darkMetal,
        b.u0,
        b.u1,
        yt - 0.62,
        yt - 0.57,
        glassV - 0.03,
        glassV + 0.05,
      );
      const n = Math.max(2, Math.round((b.u1 - b.u0) / 1.35));
      for (let k = 0; k <= n; k++) {
        const x = b.u0 + ((b.u1 - b.u0) * k) / n;
        g.box(
          M.darkMetal,
          x - 0.035,
          x + 0.035,
          yb,
          yt,
          glassV - 0.04,
          glassV + 0.06,
        );
      }
      // glass
      g.quad(
        M.glass,
        [
          [b.u0, yb, glassV],
          [b.u1, yb, glassV],
          [b.u1, yt, glassV],
          [b.u0, yt, glassV],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
      // the room behind: vertical blinds most of the way, a dim ceiling strip above
      const bl = paper(S.blinds(31 + bi));
      g.quad(
        bl,
        [
          [b.u0, yb, F - 0.55],
          [b.u1, yb, F - 0.55],
          [b.u1, yt, F - 0.55],
          [b.u0, yt, F - 0.55],
        ],
        [
          [0, 0],
          [(b.u1 - b.u0) / 3.2, 0],
          [(b.u1 - b.u0) / 3.2, 1],
          [0, 1],
        ],
      );
      bl.map.wrapS = THREE.RepeatWrapping;
      g.box(M.soffit, b.u0, b.u1, yb - 0.4, yb, F - 0.56, glassV - 0.07, {
        skip: 'bottom,back',
      }); // sill shelf behind the glass
      // paper in the glass: posters, notices, an OPEN neon
      const pv = glassV - 0.012;
      for (const p of b.paper || []) {
        const tex =
          p.kind === 'notice'
            ? S.notice(p.seed || 1)
            : S.poster(p.kind, p.seed || 1);
        const w = p.kind === 'notice' ? 0.26 : 0.56,
          h = p.kind === 'notice' ? 0.33 : 0.74;
        // stuck to the inside of the glass: seen from outside through it (mirror-free: drawn facing +v)
        card(paper(tex), b.u0 + p.at, p.y, pv, w, h);
      }
      if (b.neon) {
        const nt = S.openNeon();
        const nm = new THREE.MeshBasicMaterial({
          map: nt,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        nm.name = 'neon';
        nm.userData.tex = [1, 1];
        nm.userData.shadow = false;
        nm.userData.order = 3;
        disposables.push(nm, nt);
        nightMats.push([nm, (k) => nm.color.setScalar(0.75 + 1.6 * k)]);
        card(nm, b.u0 + b.neon.at, b.neon.y, glassV - 0.03, 0.95, 0.41);
        // the hanging chain
        g.tube(
          M.darkMetal,
          [
            [b.u0 + b.neon.at - 0.3, b.neon.y + 0.2, glassV - 0.04],
            [b.u0 + b.neon.at - 0.3, yt - 0.6, glassV - 0.04],
          ],
          0.004,
          { seg: 4 },
        );
        g.tube(
          M.darkMetal,
          [
            [b.u0 + b.neon.at + 0.3, b.neon.y + 0.2, glassV - 0.04],
            [b.u0 + b.neon.at + 0.3, yt - 0.6, glassV - 0.04],
          ],
          0.004,
          { seg: 4 },
        );
      }
    });

    // ---------------------------------------------------------------- weathering decals (Nov 21 polish: ~2x the stain)
    // dark water / rust runs on a wall facing +v: a soft vertical gradient with ragged sides (transparent, no shadow)
    const stainMat = (rgb, a0) => {
      const t = S.stainTex(rgb, a0);
      const m = new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        roughness: 0.95,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      });
      m.name = 'stain';
      m.userData.tex = [1, 1];
      m.userData.shadow = false;
      m.userData.order = 1;
      disposables.push(m, t);
      return m;
    };
    const waterStain = stainMat([52, 46, 36], 0.75);
    const rustStain = stainMat([118, 62, 28], 0.8);
    const stain = (mat, u, yTop, v, w, h) =>
      g.quad(
        mat,
        [
          [u - w / 2, yTop - h, v],
          [u + w / 2, yTop - h, v],
          [u + w / 2, yTop, v],
          [u - w / 2, yTop, v],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
    const rust = new THREE.MeshStandardMaterial({
      map: S.rustTex(),
      roughness: 0.85,
      metalness: 0.3,
    });
    rust.name = 'rust';
    rust.userData.tex = [0.4, 0.4];
    disposables.push(rust, rust.map);
    const stairSide = site.stair?.side || 0;
    // ends of the walkway that open onto a stair: the side stair, and the roof stair at the east end
    const openW = stairSide < 0 || site.roofStair?.side < 0;
    const openE = stairSide > 0 || site.roofStair?.side > 0;

    // ---------------------------------------------------------------- walkway: slab, soffit, fascia, columns, railing
    const [fy0, fy1] = B.fascia;
    const WV = B.walkwayV;
    g.quad(M.soffit, [
      [u0, B.soffit, F - 0.02],
      [u1, B.soffit, F - 0.02],
      [u1, B.soffit, WV],
      [u0, B.soffit, WV],
    ]);
    g.quad(M.concrete, [
      [u0, B.floor2, WV - 0.1],
      [u1, B.floor2, WV - 0.1],
      [u1, B.floor2, F],
      [u0, B.floor2, F],
    ]);
    // fascia band + its returns at both ends
    g.box(M.stucco, u0 - 0.06, u1 + 0.06, fy0, fy1, WV - 0.2, WV + 0.07, {
      yb: fy1 - 4,
    });
    g.box(
      M.stucco,
      u0 - 0.06,
      u0 + 0.16,
      fy0,
      openW ? B.floor2 : fy1,
      F,
      WV - 0.2,
      {
        yb: fy1 - 4,
        skip: 'front,back',
      },
    );
    g.box(
      M.stucco,
      u1 - 0.16,
      u1 + 0.06,
      fy0,
      openE ? B.floor2 : fy1,
      F,
      WV - 0.2,
      {
        yb: fy1 - 4,
        skip: 'front,back',
      },
    );
    g.box(
      M.stuccoTrim,
      u0 - 0.09,
      u1 + 0.09,
      fy1,
      fy1 + 0.05,
      WV - 0.23,
      WV + 0.1,
    ); // cap
    col(u0, u1, B.soffit, B.floor2, F, WV + 0.07);
    col(u0, u1, fy0, B.soffit, WV - 0.2, WV + 0.07);
    col(u0, u1, B.floor2, fy1, WV - 0.2, WV + 0.07);
    // columns: chunky at the corners, slimmer under the store piers
    const cols = site.columns || [
      [u0 - 0.04, u0 + 0.56, 0.6],
      [u1 - 0.56, u1 + 0.04, 0.6],
    ];
    for (const [a, b] of cols) {
      const d = b - a;
      g.box(M.stucco, a, b, -0.05, fy0, WV + 0.05 - d, WV + 0.05, {
        yb: sy0,
        skip: 'top',
      });
      g.box(
        M.stuccoTrim,
        a - 0.04,
        b + 0.04,
        fy0 - 0.12,
        fy0,
        WV + 0.01 - d,
        WV + 0.09,
      ); // cap
      g.box(
        M.stuccoTrim,
        a - 0.03,
        b + 0.03,
        -0.05,
        walkY + 0.25,
        WV + 0.02 - d,
        WV + 0.08,
      ); // base
      col(a, b, 0, fy0, WV + 0.05 - d, WV + 0.05, { surface: 'concrete' });
    }
    // railing on the fascia: posts, rails, pickets (and returns at both ends)
    {
      const rv = WV - 0.08,
        ry0 = fy1 + 0.05,
        ry1 = B.floor2 + 1.05,
        span = u1 - u0 - 0.2,
        np = Math.ceil(span / 1.55);
      for (let k = 0; k <= np; k++) {
        const x = u0 + 0.1 + (span * k) / np;
        g.box(M.rail, x - 0.03, x + 0.03, ry0, ry1, rv - 0.03, rv + 0.03);
        // rusted foot plate and the rust it bleeds down the fascia
        g.box(
          rust,
          x - 0.055,
          x + 0.055,
          fy1 + 0.05,
          fy1 + 0.085,
          rv - 0.055,
          rv + 0.055,
        );
        g.box(
          rust,
          x - 0.034,
          x + 0.034,
          fy1 + 0.085,
          fy1 + 0.17,
          rv - 0.034,
          rv + 0.034,
        );
        if (R() < 0.75)
          stain(
            rustStain,
            x + (R() - 0.5) * 0.04,
            fy1 + 0.04,
            WV + 0.075,
            0.07 + R() * 0.05,
            0.25 + R() * 0.45,
          );
      }
      // grime runs down the fascia face between the signs and from the cap joints
      for (let x = u0 + 0.4; x < u1 - 0.2; x += 0.5 + R() * 0.9)
        stain(
          waterStain,
          x,
          fy1,
          WV + 0.073,
          0.12 + R() * 0.3,
          0.3 + R() * 0.6,
        );
      g.box(
        M.rail,
        u0 + 0.07,
        u1 - 0.07,
        ry1 - 0.05,
        ry1,
        rv - 0.03,
        rv + 0.03,
      );
      g.box(
        M.rail,
        u0 + 0.07,
        u1 - 0.07,
        ry0 + 0.06,
        ry0 + 0.1,
        rv - 0.02,
        rv + 0.02,
      );
      for (let x = u0 + 0.2; x < u1 - 0.12; x += 0.115)
        g.box(
          M.rail,
          x - 0.009,
          x + 0.009,
          ry0 + 0.1,
          ry1 - 0.05,
          rv - 0.009,
          rv + 0.009,
        );
      for (const ux of [
        openW ? null : u0 + 0.06,
        openE ? null : u1 - 0.06,
      ].filter((x) => x != null)) {
        g.box(M.rail, ux - 0.03, ux + 0.03, B.floor2, ry1, F + 0.05, F + 0.11);
        g.box(M.rail, ux - 0.03, ux + 0.03, ry1 - 0.05, ry1, F + 0.05, rv);
        g.box(
          M.rail,
          ux - 0.02,
          ux + 0.02,
          B.floor2 + 0.12,
          B.floor2 + 0.16,
          F + 0.05,
          rv,
        );
        for (let v = F + 0.2; v < rv - 0.05; v += 0.115)
          g.box(
            M.rail,
            ux - 0.009,
            ux + 0.009,
            B.floor2 + 0.16,
            ry1 - 0.05,
            v - 0.009,
            v + 0.009,
          );
        col(ux - 0.04, ux + 0.04, B.floor2, ry1, F, rv);
      }
      col(u0, u1, fy1, ry1, rv - 0.04, rv + 0.04);
    }
    // water runs under the walkway: from the soffit down the wall over the bays, down the piers and the columns
    for (let x = u0 + 0.3; x < u1 - 0.2; x += 0.35 + R() * 0.7) {
      if (x > host.u0 - 0.05 && x < host.u1 + 0.05) continue;
      stain(
        waterStain,
        x,
        B.soffit,
        F + 0.004,
        0.15 + R() * 0.35,
        0.35 + R() * 0.3,
      );
    }
    for (const [a, b] of piers)
      for (let k = 0; k < 2; k++)
        stain(
          waterStain,
          a + (b - a) * (0.25 + 0.5 * R()),
          B.soffit,
          F + 0.204,
          0.1 + R() * 0.15,
          1.2 + R() * 1.8,
        );
    for (const [a, b] of cols)
      stain(
        waterStain,
        a + (b - a) * (0.3 + 0.4 * R()),
        fy0 - 0.12,
        WV + 0.054,
        0.12 + R() * 0.15,
        0.8 + R() * 1.6,
      );

    // ---------------------------------------------------------------- stair: concrete treads on blue steel stringers up to the walkway's end
    if (site.stair) {
      const st = site.stair,
        side = st.side,
        w = st.w || 1.2,
        ea = side < 0 ? u0 - 0.05 - w : u1 + 0.05, // stair band along the side wall
        eb = ea + w,
        lv0 = F + 0.05,
        lv1 = WV - 0.1, // top landing (in front of the side wall, level with the walkway)
        rise = B.floor2 - G0,
        n = Math.round(rise / 0.178),
        r = rise / n,
        tread = 0.28,
        vTop = lv0, // the flight comes up toward +v and arrives at the landing's back edge
        vFoot = vTop - (n - 1) * tread;
      // landing slab and its posts
      g.box(M.concrete, ea, eb, B.floor2 - 0.18, B.floor2, lv0, lv1);
      g.box(M.rail, ea, eb, B.floor2 - 0.3, B.floor2 - 0.18, lv1 - 0.08, lv1);
      for (const [pu, pv] of [
        [side < 0 ? ea + 0.06 : eb - 0.06, lv1 - 0.06],
        [side < 0 ? ea + 0.06 : eb - 0.06, lv0 + 0.06],
      ]) {
        g.box(
          M.rail,
          pu - 0.05,
          pu + 0.05,
          G0 - 0.02,
          B.floor2 - 0.18,
          pv - 0.05,
          pv + 0.05,
        );
        g.box(
          rust,
          pu - 0.09,
          pu + 0.09,
          G0 - 0.01,
          G0 + 0.02,
          pv - 0.09,
          pv + 0.09,
        );
      }
      col(ea, eb, B.floor2 - 0.3, B.floor2, lv0, lv1, { surface: 'concrete' });
      // treads (precast concrete on steel pans) and risers left open
      for (let k = 1; k < n; k++) {
        const y = G0 + k * r,
          v1 = vTop - (n - 1 - k) * tread,
          v0 = v1 - tread - 0.02;
        g.box(M.concrete, ea + 0.08, eb - 0.08, y - 0.06, y, v0, v1, {
          ub: ea,
        });
        g.box(
          M.darkMetal,
          ea + 0.08,
          eb - 0.08,
          y - 0.09,
          y - 0.06,
          v0 + 0.02,
          v1 - 0.02,
        );
      }
      // stringers (channels) on both sides, following the slope
      const ang = Math.atan2(rise, (n - 1) * tread),
        len = Math.hypot(rise, (n - 1) * tread);
      for (const su of [ea + 0.05, eb - 0.05]) {
        const geo = new THREE.BoxGeometry(0.07, 0.28, len);
        const m = new THREE.Matrix4().makeRotationX(-ang);
        m.setPosition(su, G0 + rise / 2 - 0.12, (vFoot + vTop) / 2 - tread / 2);
        g.mesh(M.rail, geo, m);
      }
      // handrail on the open side (posts every few steps), the landing's guard on its open sides
      const ou = side < 0 ? ea + 0.04 : eb - 0.04;
      const hr = [];
      for (let k = 0; k <= n; k += 3) {
        const v = vTop - (n - 1 - Math.min(k, n - 1)) * tread - tread / 2,
          y = G0 + Math.min(k, n - 1) * r;
        g.box(
          M.rail,
          ou - 0.025,
          ou + 0.025,
          y,
          y + 0.95,
          v - 0.025,
          v + 0.025,
        );
        hr.push([ou, y + 0.95, v]);
      }
      g.tube(M.rail, hr, 0.024, { seg: 8, steps: hr.length * 2 });
      g.tube(
        M.rail,
        hr.map((p) => [p[0], p[1] - 0.45, p[2]]),
        0.015,
        { seg: 6, steps: hr.length * 2 },
      );
      const gy0 = B.floor2,
        gy1 = B.floor2 + 1.05;
      // guard along the open side and the front of the landing
      for (const [a0, a1, fixed, alongV] of [
        [lv0, lv1, ou, true],
        [ea, eb, lv1 - 0.03, false],
      ]) {
        const P = (t, y) => (alongV ? [fixed, y, t] : [t, y, fixed]);
        g.tube(M.rail, [P(a0, gy1), P(a1, gy1)], 0.024, { seg: 8, steps: 2 });
        g.tube(M.rail, [P(a0, gy0 + 0.12), P(a1, gy0 + 0.12)], 0.016, {
          seg: 6,
          steps: 2,
        });
        for (let t = a0 + 0.1; t < a1 - 0.05; t += 0.115)
          g.tube(M.rail, [P(t, gy0 + 0.12), P(t, gy1)], 0.009, {
            seg: 4,
            steps: 1,
          });
        if (alongV) col(fixed - 0.04, fixed + 0.04, gy0, gy1, a0, a1);
        else col(a0, a1, gy0, gy1, fixed - 0.04, fixed + 0.04);
      }
      // walkable slope (the treads are drawn; a ramp collider under their noses)
      {
        const d = RAP.ColliderDesc.cuboid(
          w / 2 - 0.05,
          0.05,
          len / 2 + 0.1,
        ).setTranslation(
          (ea + eb) / 2,
          G0 + rise / 2 - 0.05 - 0.01,
          (vFoot + vTop) / 2 - tread / 2,
        );
        _q.setFromEuler(_e.set(-ang, 0, 0));
        d.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
        colliders.push(game.world.createCollider(d, body));
      }
      // a rust run down the side wall under the landing's beam
      stain(
        rustStain,
        side < 0 ? ea + 0.3 : eb - 0.3,
        B.floor2 - 0.3,
        lv1 + 0.002,
        0.25,
        1.2,
      );
    }
    // ---------------------------------------------------------------- steel fire stairs (roof stair, back fire escape)
    // Straight flights along v (treads on stringers, a handrail, one ramp collider under the treads: 33-36 degrees, the
    // player climbs them) and grated landings with guard rails. Built from the same blue steel as the walkway railing.
    const Yroof = B.wallTop + 0.2 + B.rise;
    const grate = M.darkMetal;
    const flightV = (u, w, v0, y0, v1, y1, rails = [-1, 1]) => {
      const run = Math.abs(v1 - v0),
        rise = y1 - y0,
        dir = Math.sign(v1 - v0),
        n = Math.max(2, Math.round(Math.abs(rise) / 0.19)),
        len = Math.hypot(run, rise),
        ang = Math.atan2(rise, run) * dir; // rotation about u
      for (let i = 0; i < n; i++) {
        const t0 = i / n,
          t1 = (i + 1) / n,
          vy = y0 + rise * t1;
        const va = v0 + (v1 - v0) * t0,
          vb = v0 + (v1 - v0) * t1;
        g.box(
          grate,
          u - w / 2 + 0.06,
          u + w / 2 - 0.06,
          vy - 0.04,
          vy,
          Math.min(va, vb) - 0.02,
          Math.max(va, vb) + 0.02,
        );
      }
      const vm = (v0 + v1) / 2,
        ym = (y0 + y1) / 2;
      for (const sd of [-1, 1]) {
        const geo = new THREE.BoxGeometry(0.06, 0.24, len);
        const m = new THREE.Matrix4().makeRotationX(-ang);
        m.setPosition(u + sd * (w / 2 - 0.03), ym - 0.1, vm);
        g.mesh(M.rail, geo, m);
        if (rails.includes(sd)) {
          const hr = [];
          for (let k = 0; k <= 4; k++) {
            const t = k / 4,
              pv = v0 + (v1 - v0) * t,
              py = y0 + rise * t;
            g.box(
              M.rail,
              u + sd * (w / 2 - 0.03) - 0.02,
              u + sd * (w / 2 - 0.03) + 0.02,
              py,
              py + 0.95,
              pv - 0.02,
              pv + 0.02,
            );
            hr.push([u + sd * (w / 2 - 0.03), py + 0.95, pv]);
          }
          g.tube(M.rail, hr, 0.022, { seg: 6, steps: 8 });
          g.tube(
            M.rail,
            hr.map((q) => [q[0], q[1] - 0.47, q[2]]),
            0.014,
            { seg: 6, steps: 8 },
          );
        }
      }
      const d = RAP.ColliderDesc.cuboid(
        w / 2 - 0.05,
        0.06,
        len / 2 + 0.08,
      ).setTranslation(u, ym - 0.08, vm);
      _q.setFromEuler(_e.set(-ang, 0, 0));
      d.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
      colliders.push(game.world.createCollider(d, body));
    };
    const platform = (a0, a1, b0, b1, y, rails = []) => {
      g.box(grate, a0, a1, y - 0.05, y, b0, b1);
      g.box(M.rail, a0, a1, y - 0.2, y - 0.05, b0, b0 + 0.06);
      g.box(M.rail, a0, a1, y - 0.2, y - 0.05, b1 - 0.06, b1);
      col(a0, a1, y - 0.2, y, b0, b1, { surface: 'metal' });
      for (const e of rails) {
        const alongV = e === 'a0' || e === 'a1';
        const fx = e === 'a0' ? a0 + 0.03 : e === 'a1' ? a1 - 0.03 : null;
        const fz = e === 'b0' ? b0 + 0.03 : e === 'b1' ? b1 - 0.03 : null;
        const P = (t, yy) => (alongV ? [fx, yy, t] : [t, yy, fz]);
        const [t0, t1] = alongV ? [b0, b1] : [a0, a1];
        g.tube(M.rail, [P(t0, y + 1.05), P(t1, y + 1.05)], 0.022, {
          seg: 6,
          steps: 2,
        });
        g.tube(M.rail, [P(t0, y + 0.5), P(t1, y + 0.5)], 0.014, {
          seg: 6,
          steps: 2,
        });
        for (
          let t = t0;
          t <= t1 + 1e-3;
          t += Math.max(0.4, (t1 - t0) / Math.ceil((t1 - t0) / 1.2))
        )
          g.tube(M.rail, [P(t, y), P(t, y + 1.05)], 0.02, { seg: 6, steps: 1 });
        if (alongV) col(fx - 0.04, fx + 0.04, y, y + 1.05, b0, b1);
        else col(a0, a1, y, y + 1.05, fz - 0.04, fz + 0.04);
      }
    };
    const posts = (pts, y0, y1) => {
      for (const [pu, pv] of pts) {
        g.box(M.rail, pu - 0.05, pu + 0.05, y0, y1, pv - 0.05, pv + 0.05);
        g.box(rust, pu - 0.09, pu + 0.09, y0, y0 + 0.03, pv - 0.09, pv + 0.09);
        col(pu - 0.05, pu + 0.05, y0, y1, pv - 0.05, pv + 0.05);
      }
    };
    // roof stair at the east end of the walkway: out onto a landing, up the outside of the side wall to a top landing past
    // the eave, a grated catwalk over the side mansard onto the roof deck
    if (site.roofStair) {
      const ea = u1 + 0.05,
        eb = u1 + 1.95,
        fu = u1 + 1.3,
        lv0 = F + 0.05,
        lv1 = WV - 0.1,
        run = (Yroof - B.floor2) / Math.tan((34 * Math.PI) / 180),
        vt = lv0 - run;
      platform(ea, eb, lv0, lv1, B.floor2, ['a1', 'b1']);
      flightV(fu, 1.1, lv0, B.floor2, vt, Yroof, [1]);
      platform(u1 + 0.75, eb, vt - 1.25, vt, Yroof, ['a1', 'b0']);
      platform(u1 - 0.7, u1 + 0.75, vt - 1.05, vt - 0.15, Yroof + 0.01, [
        'b0',
        'b1',
      ]);
      posts(
        [
          [eb - 0.06, lv1 - 0.06],
          [eb - 0.06, lv0 + 0.06],
          [eb - 0.06, vt - 1.19],
          [eb - 0.06, vt - 0.06],
        ],
        G0 - 0.02,
        Yroof - 0.2,
      );
      stain(rustStain, eb - 0.3, B.floor2 - 0.25, lv1 + 0.002, 0.3, 1.4);
    }
    // side fire escape near the back: a grated catwalk from the roof deck over the side mansard to a landing past the
    // eave, then a scissor pair of flights down into the side yard (fe.v = the catwalk's front edge)
    if (site.fireEscape) {
      const fe = site.fireEscape,
        sd = fe.side || -1,
        ux = (d) => (sd < 0 ? u0 - d : u1 + d), // meters out from the side wall
        span = (d0, d1) => [Math.min(ux(d0), ux(d1)), Math.max(ux(d0), ux(d1))],
        fv = fe.v,
        mid = (Yroof + G0) / 2,
        run1 = (Yroof - mid) / Math.tan((35 * Math.PI) / 180),
        run2 = (mid - G0) / Math.tan((35 * Math.PI) / 180),
        v1 = fv - 1.3,
        vm = v1 - run1;
      const [c0, c1] = span(-0.7, 0.75);
      platform(c0, c1, fv - 0.9, fv, Yroof + 0.01, ['b0', 'b1']);
      const [l0, l1] = span(0.75, 3.25);
      platform(
        l0,
        l1,
        v1,
        fv + 0.1,
        Yroof,
        sd < 0 ? ['a0', 'b1'] : ['a1', 'b1'],
      );
      flightV(ux(1.4), 1.1, v1, Yroof, vm, mid, [sd < 0 ? 1 : -1]);
      platform(l0, l1, vm - 1.3, vm, mid, sd < 0 ? ['a0', 'b0'] : ['a1', 'b0']);
      flightV(ux(2.6), 1.1, vm, mid, vm + run2, G0, [sd < 0 ? -1 : 1]);
      posts(
        [
          [ux(3.19), vm - 1.24],
          [ux(0.81), vm - 1.24],
          [ux(3.19), fv + 0.04],
          [ux(0.81), fv + 0.04],
        ],
        G0 - 0.02,
        mid - 0.2,
      );
      posts(
        [
          [ux(3.19), v1 + 0.06],
          [ux(0.81), v1 + 0.06],
        ],
        mid,
        Yroof - 0.2,
      );
    }

    // soffit services: conduit with junction boxes, a drop down the corner column to a utility box, soffit lights
    {
      const cy = B.soffit - 0.035,
        cv = F + 0.35;
      g.tube(
        M.conduit,
        [
          [u0 + 0.5, cy, cv],
          [u1 - 0.7, cy, cv],
        ],
        0.016,
        { seg: 6, steps: 2 },
      );
      g.tube(
        M.conduit,
        [
          [u0 + 0.5, cy, cv + 0.08],
          [host.u0 - 0.3, cy, cv + 0.08],
        ],
        0.012,
        { seg: 6, steps: 2 },
      );
      for (let x = u0 + 1.2; x < u1 - 1; x += 3.7)
        g.box(
          M.grayMetal,
          x - 0.07,
          x + 0.07,
          cy - 0.06,
          B.soffit,
          cv - 0.07,
          cv + 0.07,
        );
      // utility boxes on the soffit near the west end
      g.box(
        M.grayMetal,
        u0 + 0.9,
        u0 + 1.45,
        B.soffit - 0.42,
        B.soffit,
        F + 0.02,
        F + 0.2,
      );
      g.box(
        M.grayMetal,
        u0 + 1.6,
        u0 + 1.95,
        B.soffit - 0.3,
        B.soffit,
        F + 0.02,
        F + 0.16,
      );
      g.tube(
        M.conduit,
        [
          [u0 + 1.18, B.soffit - 0.42, F + 0.11],
          [u0 + 1.18, 2.2, F + 0.11],
        ],
        0.016,
        { seg: 6, steps: 2 },
      );
      g.box(M.grayMetal, u0 + 0.92, u0 + 1.44, 1.45, 2.2, F + 0.02, F + 0.2);
      // a drop down the inside face of the west corner column
      const c0 = cols[0];
      g.tube(
        M.conduit,
        [
          [c0[1] + 0.03, cy, cv],
          [c0[1] + 0.03, cy, WV - 0.3],
          [c0[1] + 0.03, 1.2, WV - 0.3],
        ],
        0.014,
        { seg: 6 },
      );
      g.box(M.grayMetal, c0[1], c0[1] + 0.16, 0.95, 1.35, WV - 0.45, WV - 0.15);
      // lights
      const lm = new THREE.MeshStandardMaterial({
        color: '#efeee8',
        emissive: '#fff4dc',
        emissiveIntensity: 0.0,
        roughness: 0.3,
      });
      lm.name = 'soffitLight';
      lm.userData.tex = [1, 1];
      disposables.push(lm);
      nightMats.push([lm, (k) => (lm.emissiveIntensity = 0.05 + 2.6 * k)]);
      for (const x of site.soffitLights || [-6.6, -2.2, 2.2, 6.6]) {
        g.box(
          M.darkMetal,
          x - 0.2,
          x + 0.2,
          B.soffit - 0.03,
          B.soffit,
          F + 1.05,
          F + 1.45,
        );
        g.box(
          lm,
          x - 0.17,
          x + 0.17,
          B.soffit - 0.035,
          B.soffit - 0.03,
          F + 1.08,
          F + 1.42,
        );
      }
    }

    // ---------------------------------------------------------------- upper floor: doors, windows, AC units, lights
    const plaqueMats = [];
    const jarMat = new THREE.MeshStandardMaterial({
      color: '#f5efe0',
      emissive: '#ffd9a0',
      emissiveIntensity: 0,
      roughness: 0.2,
      transparent: true,
      opacity: 0.85,
    });
    jarMat.name = 'jar';
    jarMat.userData.tex = [1, 1];
    disposables.push(jarMat);
    nightMats.push([
      jarMat,
      (k) => (jarMat.emissiveIntensity = 0.02 + 2.2 * k),
    ]);
    for (const un of units) {
      const d = un.door,
        w = un.win;
      // door slab (painted steel), kick plate, knob, peephole, number plaque, frame
      const dv = F - 0.11;
      g.box(M.doorPaint, d.u0, d.u1, d.y0, d.y1, dv - 0.05, dv, {
        yb: d.y0,
        ub: d.u0,
      });
      g.box(
        M.grayMetal,
        d.u0 + 0.04,
        d.u1 - 0.04,
        d.y0 + 0.02,
        d.y0 + 0.26,
        dv,
        dv + 0.004,
      );
      g.cyl(M.conduit, d.u1 - 0.12, d.y0 + 0.98, dv + 0.03, 0.028, 0.06, {
        seg: 8,
      });
      g.box(
        M.darkMetal,
        d.u0 + 0.44,
        d.u0 + 0.51,
        d.y0 + 1.5,
        d.y0 + 1.53,
        dv,
        dv + 0.01,
      );
      const pt = S.plaque(un.num),
        pm = paper(pt, { roughness: 0.4, metalness: 0.6 });
      plaqueMats.push(pm);
      card(pm, (d.u0 + d.u1) / 2, d.y0 + 1.72, dv + 0.006, 0.2, 0.1);
      for (const [a, b, y0, y1] of [
        [d.u0 - 0.05, d.u0, d.y0, d.y1 + 0.05],
        [d.u1, d.u1 + 0.05, d.y0, d.y1 + 0.05],
        [d.u0 - 0.05, d.u1 + 0.05, d.y1, d.y1 + 0.05],
      ])
        g.box(M.stuccoTrim, a, b, y0, y1, F - 0.01, F + 0.025, {
          skip: 'back',
        });
      // window: frame, slider mullion, glass, mini blinds behind
      const wv = F - 0.1;
      g.box(M.darkMetal, w.u0, w.u1, w.y0, w.y0 + 0.05, wv - 0.03, wv + 0.05);
      g.box(M.darkMetal, w.u0, w.u1, w.y1 - 0.05, w.y1, wv - 0.03, wv + 0.05);
      g.box(M.darkMetal, w.u0, w.u0 + 0.05, w.y0, w.y1, wv - 0.03, wv + 0.05);
      g.box(M.darkMetal, w.u1 - 0.05, w.u1, w.y0, w.y1, wv - 0.03, wv + 0.05);
      g.box(
        M.darkMetal,
        (w.u0 + w.u1) / 2 - 0.025,
        (w.u0 + w.u1) / 2 + 0.025,
        w.y0,
        w.y1,
        wv - 0.05,
        wv + 0.03,
      );
      g.box(
        M.stuccoTrim,
        w.u0 - 0.06,
        w.u1 + 0.06,
        w.y0 - 0.06,
        w.y0,
        F - 0.02,
        F + 0.06,
        { skip: 'back' },
      ); // sill
      const bl = paper(S.miniBlinds(50 + un.i));
      g.quad(
        bl,
        [
          [w.u0, w.y0, F - 0.2],
          [w.u1, w.y0, F - 0.2],
          [w.u1, w.y1, F - 0.2],
          [w.u0, w.y1, F - 0.2],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
      g.quad(
        M.glass,
        [
          [w.u0, w.y0, wv],
          [w.u1, w.y0, wv],
          [w.u1, w.y1, wv],
          [w.u0, w.y1, wv],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
      // AC condensate: a dark run down the wall from the unit, a wet stain on the walkway
      if ((site.units?.ac || []).includes(un.i)) {
        const ax = (w.u0 + w.u1) / 2 - 0.25;
        stain(
          waterStain,
          ax + 0.12,
          w.y0 - 0.05,
          F + 0.004,
          0.22,
          w.y0 - B.floor2 - 0.05,
        );
        stain(
          waterStain,
          ax - 0.05,
          w.y0 - 0.05,
          F + 0.005,
          0.12,
          (w.y0 - B.floor2) * 0.7,
        );
      }
      // jelly-jar light beside the door
      const jx = d.u1 + 0.2,
        jy = d.y0 + 2.0;
      g.box(
        M.darkMetal,
        jx - 0.06,
        jx + 0.06,
        jy - 0.08,
        jy + 0.08,
        F,
        F + 0.03,
      );
      g.cyl(jarMat, jx, jy - 0.09, F + 0.1, 0.055, 0.15, { seg: 10 });
      g.cyl(M.darkMetal, jx, jy + 0.06, F + 0.1, 0.06, 0.03, { seg: 10 });
    }
    col(u0, u1, B.floor2, B.floor2 + 0.02, F, WV); // walkway floor

    // ---------------------------------------------------------------- mansard: tile slopes, hips, ridge caps, soffits
    {
      const so = B.sideOver,
        run = B.run,
        rise = B.rise,
        Ye = B.wallTop,
        Ye2 = Ye + 0.2,
        Yr = Ye2 + rise,
        Ve = B.eaveV,
        Vr = Ve - run,
        U0e = u0 - so,
        U1e = u1 + so,
        Bk = back - 0.02,
        Ls = Math.hypot(run, rise),
        tw = M.tile.userData.tex[0],
        th = M.tile.userData.tex[1],
        p = tw / 24; // one barrel column
      const sl = (dist) => dist / th; // slope distance -> tile v
      // front slope (trapezoid between the hips)
      g.quad(
        M.tile,
        [
          [U0e, Ye2, Ve],
          [U1e, Ye2, Ve],
          [U1e - run, Yr, Vr],
          [U0e + run, Yr, Vr],
        ],
        [
          [U0e / tw, 0],
          [U1e / tw, 0],
          [(U1e - run) / tw, sl(Ls)],
          [(U0e + run) / tw, sl(Ls)],
        ],
      );
      // side slopes
      g.quad(
        M.tile,
        [
          [U0e, Ye2, Bk],
          [U0e, Ye2, Ve],
          [U0e + run, Yr, Vr],
          [U0e + run, Yr, Bk],
        ],
        [
          [Bk / tw, 0],
          [Ve / tw, 0],
          [Vr / tw, sl(Ls)],
          [Bk / tw, sl(Ls)],
        ],
      );
      g.quad(
        M.tile,
        [
          [U1e, Ye2, Ve],
          [U1e, Ye2, Bk],
          [U1e - run, Yr, Bk],
          [U1e - run, Yr, Vr],
        ],
        [
          [-Ve / tw, 0],
          [-Bk / tw, 0],
          [-Bk / tw, sl(Ls)],
          [-Vr / tw, sl(Ls)],
        ],
      );
      // roof deck (flat, behind the ridge) and the back ends of the side slopes
      g.quad(M.soffit, [
        [U0e + run, Yr, Vr],
        [U1e - run, Yr, Vr],
        [U1e - run, Yr, Bk],
        [U0e + run, Yr, Bk],
      ]);
      g.tri(
        M.stucco,
        [U0e, Ye, Bk],
        [U0e + run, Yr, Bk],
        [U0e + run, Ye, Bk],
        [0, 0],
        [run / 8, rise / 4],
        [run / 8, 0],
      );
      g.tri(
        M.stucco,
        [U1e - run, Ye, Bk],
        [U1e - run, Yr, Bk],
        [U1e, Ye, Bk],
        [0, 0],
        [0, rise / 4],
        [run / 8, 0],
      );
      g.box(M.stucco, U0e, U0e + run, Ye, Ye2, Bk - 0.01, Bk + 0.01, {
        skip: 'front',
      });
      g.box(M.stucco, U1e - run, U1e, Ye, Ye2, Bk - 0.01, Bk + 0.01, {
        skip: 'front',
      });
      // soffits under the overhang (front, sides) and the fascia boards at the eaves
      g.quad(M.soffit, [
        [U0e, Ye, F],
        [U1e, Ye, F],
        [U1e, Ye, Ve],
        [U0e, Ye, Ve],
      ]);
      g.quad(M.soffit, [
        [U0e, Ye, Bk],
        [u0, Ye, Bk],
        [u0, Ye, F],
        [U0e, Ye, F],
      ]);
      g.quad(M.soffit, [
        [u1, Ye, Bk],
        [U1e, Ye, Bk],
        [U1e, Ye, F],
        [u1, Ye, F],
      ]);
      g.box(M.stuccoTrim, U0e, U1e, Ye - 0.02, Ye2, Ve - 0.05, Ve, {
        skip: 'back',
      });
      g.box(M.stuccoTrim, U0e, U0e + 0.05, Ye - 0.02, Ye2, Bk, Ve, {
        skip: 'right',
      });
      g.box(M.stuccoTrim, U1e - 0.05, U1e, Ye - 0.02, Ye2, Bk, Ve, {
        skip: 'left',
      });
      col(U0e, U1e, Ye, Yr, F, Ve);
      // barrel ribs: half tubes down the slope over the joints between pans, open mouths at the eave
      const rr = 0.072,
        SEG = 6;
      const rib = (a, b, side, mouth, uvU) => {
        // a, b: [u, y, v] on the slope surface (eave end, top end); side: unit vector across the rib in the slope plane
        const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const len = d.length();
        if (len < 0.05) return;
        d.normalize();
        const s = new THREE.Vector3(...side).normalize();
        const n = new THREE.Vector3().crossVectors(s, d).normalize();
        if (n.y < 0) n.negate();
        const ring = (P) => {
          const out = [];
          for (let k = 0; k <= SEG; k++) {
            const t = (k / SEG) * Math.PI;
            out.push([
              P[0] + s.x * Math.cos(t) * rr + n.x * Math.sin(t) * rr,
              P[1] + s.y * Math.cos(t) * rr + n.y * Math.sin(t) * rr,
              P[2] + s.z * Math.cos(t) * rr + n.z * Math.sin(t) * rr,
            ]);
          }
          return out;
        };
        const A = ring(a),
          Bq = ring(b);
        for (let k = 0; k < SEG; k++) {
          const ua = (uvU + (k / SEG - 0.5) * p * 0.9) / tw,
            ub = (uvU + ((k + 1) / SEG - 0.5) * p * 0.9) / tw;
          // winding so the outside of the tube faces out
          const P4 = [A[k + 1], A[k], Bq[k], Bq[k + 1]];
          const T4 = [
            [ub, 0.05],
            [ua, 0.05],
            [ua, 0.05 + sl(len)],
            [ub, 0.05 + sl(len)],
          ];
          // check orientation against the outward direction at mid segment
          const mid = ((k + 0.5) / SEG) * Math.PI;
          const out = new THREE.Vector3()
            .addScaledVector(s, Math.cos(mid))
            .addScaledVector(n, Math.sin(mid));
          const e1 = new THREE.Vector3(
            P4[1][0] - P4[0][0],
            P4[1][1] - P4[0][1],
            P4[1][2] - P4[0][2],
          );
          const e2 = new THREE.Vector3(
            P4[2][0] - P4[0][0],
            P4[2][1] - P4[0][1],
            P4[2][2] - P4[0][2],
          );
          if (new THREE.Vector3().crossVectors(e1, e2).dot(out) < 0) {
            P4.reverse();
            T4.reverse();
          }
          g.quad(M.tile, P4, T4);
        }
        if (mouth) {
          // the dark open end of the barrel at the eave
          for (let k = 0; k < SEG; k++) {
            const P3 = [a, A[k], A[k + 1]];
            const e1 = new THREE.Vector3(
              P3[1][0] - a[0],
              P3[1][1] - a[1],
              P3[1][2] - a[2],
            );
            const e2 = new THREE.Vector3(
              P3[2][0] - a[0],
              P3[2][1] - a[1],
              P3[2][2] - a[2],
            );
            if (new THREE.Vector3().crossVectors(e1, e2).dot(d) > 0)
              g.tri(M.tileDark, a, P3[2], P3[1], [0, 0], [0, 0], [0, 0]);
            else g.tri(M.tileDark, a, P3[1], P3[2], [0, 0], [0, 0], [0, 0]);
          }
        }
      };
      const yAtFront = (v) => Ye2 + ((Ve - v) * rise) / run; // on the front slope
      const yAtSide = (du) => Ye2 + (du * rise) / run; // du = distance in from the side eave
      // front ribs
      for (let k = Math.ceil(U0e / p); k * p < U1e; k++) {
        const u = k * p;
        const vEnd = Math.max(Vr, Ve - (u - U0e), Ve - (U1e - u));
        if (Ve - vEnd < 0.08) continue;
        rib(
          [u, Ye2 + 0.01, Ve],
          [u, yAtFront(vEnd) + 0.01, vEnd],
          [1, 0, 0],
          true,
          u + p / 2,
        );
      }
      // side ribs
      for (let k = Math.ceil(Bk / p); k * p < Ve; k++) {
        const v = k * p;
        const du = Math.min(run, Ve - v);
        if (du < 0.08) continue;
        rib(
          [U0e, Ye2 + 0.01, v],
          [U0e + du, yAtSide(du) + 0.01, v],
          [0, 0, 1],
          true,
          v + p / 2,
        );
        rib(
          [U1e, Ye2 + 0.01, v],
          [U1e - du, yAtSide(du) + 0.01, v],
          [0, 0, 1],
          true,
          -v + p / 2,
        );
      }
      // hips and ridges (bigger cap tiles)
      const cap = (a, b, side) => {
        const keep = rr;
        void keep;
        rib(a, b, side, true, 0.11);
      };
      cap([U0e, Ye2 + 0.03, Ve], [U0e + run, Yr + 0.03, Vr], [1, 0, 1]);
      cap([U1e, Ye2 + 0.03, Ve], [U1e - run, Yr + 0.03, Vr], [-1, 0, 1]);
      cap([U0e + run, Yr + 0.02, Vr], [U1e - run, Yr + 0.02, Vr], [0, 1, 1]);
      cap([U0e + run, Yr + 0.02, Bk], [U0e + run, Yr + 0.02, Vr], [1, 1, 0]);
      cap([U1e - run, Yr + 0.02, Bk], [U1e - run, Yr + 0.02, Vr], [-1, 1, 0]);
      // a low parapet round the flat roof behind the mansard (a 0.45 m curb, a 1 m collider: nobody walks off the tile),
      // open where the roof stair's and the fire escape's catwalks come in
      {
        const pa0 = U0e + run,
          pa1 = U1e - run,
          gaps = { [-1]: [], [1]: [] };
        if (site.roofStair) {
          const vt =
            F + 0.05 - (Yr - B.floor2) / Math.tan((34 * Math.PI) / 180);
          gaps[site.roofStair.side || 1].push([vt - 1.15, vt - 0.05]);
        }
        if (site.fireEscape)
          gaps[site.fireEscape.side || -1].push([
            site.fireEscape.v - 1.0,
            site.fireEscape.v + 0.1,
          ]);
        const curb = (a, b, alongV, fixed, inward) => {
          if (b - a < 0.05) return;
          const [c0, c1] =
            inward > 0 ? [fixed, fixed + 0.25] : [fixed - 0.25, fixed];
          if (alongV) {
            g.box(M.stuccoTrim, c0, c1, Yr, Yr + 0.45, a, b);
            col(c0, c1, Yr, Yr + 1.0, a, b);
          } else {
            g.box(M.stuccoTrim, a, b, Yr, Yr + 0.45, c0, c1);
            col(a, b, Yr, Yr + 1.0, c0, c1);
          }
        };
        const run2 = (a, b, alongV, fixed, inward, gs) => {
          let x = a;
          for (const [g0, g1] of gs.slice().sort((p, q) => p[0] - q[0])) {
            curb(x, Math.max(x, g0), alongV, fixed, inward);
            x = Math.max(x, g1);
          }
          curb(x, b, alongV, fixed, inward);
        };
        run2(Bk, Vr, true, pa0, 1, gaps[-1]);
        run2(Bk, Vr, true, pa1, -1, gaps[1]);
        curb(pa0, pa1, false, Vr, -1);
        curb(pa0, pa1, false, Bk, 1);
      }
      // conduit and porch-light boxes under the upper soffit
      g.tube(
        M.conduit,
        [
          [u0 + 0.4, Ye - 0.03, F + 0.25],
          [u1 - 0.4, Ye - 0.03, F + 0.25],
        ],
        0.014,
        { seg: 6, steps: 2 },
      );
      for (let x = u0 + 2; x < u1 - 1; x += 4.4)
        g.box(
          M.grayMetal,
          x - 0.06,
          x + 0.06,
          Ye - 0.1,
          Ye,
          F + 0.19,
          F + 0.31,
        );
    }

    // ---------------------------------------------------------------- the hosted store's opening
    // The interior engine builds a storefront's interior (and its glass front) only near the player (a few at a time), and
    // the city's shell storefront that used to fill the opening is gone with the replaced building. So the opening gets a
    // stand-in front (dark-framed glass, a door, a painted shop behind) that hides while the real interior is shown.
    // The header band over it stays: when the interior is shown, its own sign band covers it from in front.
    g.box(
      M.stucco,
      host.u0,
      host.u1,
      B.glassTop - 0.02,
      B.soffit,
      F - 0.08,
      F - 0.06,
      {
        yb: sy0,
        skip: 'back,bottom,left,right',
      },
    );
    const hg = createGeo();
    {
      const a = host.u0,
        b = host.u1,
        gv = F - 0.12,
        yb = walkY + 0.3,
        yt = B.glassTop,
        dx = host.door ?? (a + b) / 2,
        dw = 1.1,
        cardV = F - 2.2;
      hg.box(M.darkMetal, a, b, lowY - 0.02, yb, gv - 0.06, gv + 0.03);
      hg.box(M.darkMetal, a, b, yt - 0.07, yt, gv - 0.04, gv + 0.06);
      hg.box(M.darkMetal, a, b, yb, yb + 0.05, gv - 0.04, gv + 0.06);
      const mull = [a, dx - dw / 2 - 0.05, dx + dw / 2 + 0.05, b];
      for (const [p, q] of [
        [mull[0], mull[1]],
        [mull[2], mull[3]],
      ]) {
        const n = Math.max(1, Math.round((q - p) / 1.3));
        for (let k = 0; k <= n; k++) {
          const x = p + ((q - p) * k) / n;
          hg.box(
            M.darkMetal,
            x - 0.035,
            x + 0.035,
            yb,
            yt,
            gv - 0.04,
            gv + 0.06,
          );
        }
        hg.box(M.darkMetal, p, q, yt - 0.6, yt - 0.55, gv - 0.03, gv + 0.05);
      }
      // the door: frame, glass leaf with a push bar, transom over it
      hg.box(
        M.darkMetal,
        dx - dw / 2 - 0.05,
        dx + dw / 2 + 0.05,
        lowY,
        lowY + 0.02,
        gv - 0.05,
        gv + 0.06,
      );
      hg.box(
        M.darkMetal,
        dx - dw / 2,
        dx + dw / 2,
        lowY + 2.15,
        lowY + 2.22,
        gv - 0.04,
        gv + 0.06,
      );
      for (const x of [dx - dw / 2 + 0.04, dx + dw / 2 - 0.04])
        hg.box(
          M.darkMetal,
          x - 0.045,
          x + 0.045,
          lowY,
          lowY + 2.15,
          gv - 0.03,
          gv + 0.05,
        );
      hg.box(
        M.darkMetal,
        dx - dw / 2,
        dx + dw / 2,
        lowY,
        lowY + 0.22,
        gv - 0.02,
        gv + 0.03,
      );
      hg.box(
        M.conduit,
        dx - dw / 2 + 0.12,
        dx + dw / 2 - 0.12,
        lowY + 1.0,
        lowY + 1.05,
        gv + 0.04,
        gv + 0.08,
      );
      const glassQ = (u0_, u1_, y0, y1) =>
        hg.quad(
          M.glass,
          [
            [u0_, y0, gv],
            [u1_, y0, gv],
            [u1_, y1, gv],
            [u0_, y1, gv],
          ],
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ],
        );
      glassQ(a, dx - dw / 2, yb, yt);
      glassQ(dx + dw / 2, b, yb, yt);
      glassQ(dx - dw / 2, dx + dw / 2, lowY + 0.22, yt);
      // the shop behind, painted on a card two meters back, boxed in so it reads as a room
      const ct = S.shopCard(site.hostCard || {});
      const cm = new THREE.MeshStandardMaterial({
        map: ct,
        emissiveMap: ct,
        emissive: '#ffffff',
        emissiveIntensity: 0.55,
        roughness: 0.9,
      });
      cm.name = 'hostCard';
      cm.userData.tex = [1, 1];
      cm.userData.shadow = false;
      disposables.push(cm, ct);
      hg.quad(
        cm,
        [
          [a, lowY, cardV],
          [b, lowY, cardV],
          [b, yt + 0.2, cardV],
          [a, yt + 0.2, cardV],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
      const dim = new THREE.MeshStandardMaterial({
        color: '#8f8a7c',
        roughness: 0.95,
        emissive: '#3a3830',
        emissiveIntensity: 0.5,
      });
      dim.name = 'hostRoom';
      dim.userData.tex = [1, 1];
      disposables.push(dim);
      hg.quad(dim, [
        [a, yt + 0.2, cardV],
        [a, yt + 0.2, gv],
        [a, lowY, gv],
        [a, lowY, cardV],
      ]);
      hg.quad(dim, [
        [b, yt + 0.2, gv],
        [b, yt + 0.2, cardV],
        [b, lowY, cardV],
        [b, lowY, gv],
      ]);
      hg.quad(dim, [
        [a, yt + 0.2, cardV],
        [b, yt + 0.2, cardV],
        [b, yt + 0.2, gv],
        [a, yt + 0.2, gv],
      ]);
      hg.quad(M.concrete, [
        [a, lowY + 0.001, gv],
        [b, lowY + 0.001, gv],
        [b, lowY + 0.001, cardV],
        [a, lowY + 0.001, cardV],
      ]);
    }

    // ---------------------------------------------------------------- fascia box signs (lit at night)
    for (const sg of site.signs || []) {
      const tex = S.signFace(sg);
      const m = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: '#ffffff',
        emissiveIntensity: 0,
        roughness: 0.42,
        metalness: 0,
      });
      m.name = 'sign';
      m.userData.tex = [1, 1];
      disposables.push(m, tex);
      nightMats.push([m, (k) => (m.emissiveIntensity = 0.9 * k)]);
      const v0 = WV + 0.07,
        v1 = v0 + (sg.depth || 0.2),
        a = sg.u - sg.w / 2,
        b = sg.u + sg.w / 2,
        y0 = sg.y - sg.h / 2,
        y1 = sg.y + sg.h / 2;
      g.box(M.darkMetal, a - 0.04, b + 0.04, y0 - 0.04, y1 + 0.04, v0, v1, {
        skip: 'back',
      });
      g.quad(
        m,
        [
          [a, y0, v1 + 0.004],
          [b, y0, v1 + 0.004],
          [b, y1, v1 + 0.004],
          [a, y1, v1 + 0.004],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
      // retainer lips
      g.box(M.darkMetal, a - 0.04, b + 0.04, y1, y1 + 0.04, v1, v1 + 0.025);
      g.box(M.darkMetal, a - 0.04, b + 0.04, y0 - 0.04, y0, v1, v1 + 0.025);
    }

    // ---------------------------------------------------------------- the lot: walk, curb cut, asphalt, apron, paint
    const [la, lb] = L.landing; // curb-cut landing in front of the hosted store's door
    const fl = L.flare;
    const WV0 = F - 0.08,
      WV1 = L.walkV1;
    const walkH = (u) => {
      if (u >= la && u <= lb) return lowY + 0.004;
      if (u > la - fl && u < la) return lowY + ((la - u) / fl) * (walkY - lowY);
      if (u > lb && u < lb + fl) return lowY + ((u - lb) / fl) * (walkY - lowY);
      return walkY;
    };
    // walk top as strips between break points
    const brk = [u0, la - fl, la, lb, lb + fl, u1];
    for (let i = 0; i < brk.length - 1; i++) {
      const a = brk[i],
        b = brk[i + 1],
        ha = walkH(a + 1e-4),
        hb = walkH(b - 1e-4);
      g.quad(M.concrete, [
        [a, ha, WV1],
        [b, hb, WV1],
        [b, hb, WV0],
        [a, ha, WV0],
      ]);
      // curb face toward the lot (down to the asphalt)
      if (ha > lowY + 0.01 || hb > lowY + 0.01) {
        g.quad(M.concrete, [
          [a, lowY - 0.02, WV1],
          [b, lowY - 0.02, WV1],
          [b, hb, WV1],
          [a, ha, WV1],
        ]);
        // painted curb nose
        g.quad(
          M.curbYellow,
          [
            [a, lowY, WV1 + 0.003],
            [b, lowY, WV1 + 0.003],
            [b, hb, WV1 + 0.003],
            [a, ha, WV1 + 0.003],
          ],
          [
            [a / 3, 0],
            [b / 3, 0],
            [b / 3, 1],
            [a / 3, 1],
          ],
        );
        g.quad(
          M.curbYellow,
          [
            [a, ha + 0.002, WV1 - 0.1],
            [a, ha + 0.002, WV1],
            [b, hb + 0.002, WV1],
            [b, hb + 0.002, WV1 - 0.1],
          ],
          [
            [a / 3, 0.2],
            [a / 3, 0.5],
            [b / 3, 0.5],
            [b / 3, 0.2],
          ],
        );
      }
    }
    // walk ends (step down to the sidewalk) and colliders
    for (const [uu, sgn] of [
      [u0, -1],
      [u1, 1],
    ]) {
      const P = [
        [uu, G0 - 0.02, WV0],
        [uu, G0 - 0.02, WV1],
        [uu, walkY, WV1],
        [uu, walkY, WV0],
      ];
      g.quad(M.concrete, sgn < 0 ? P : P.slice().reverse());
    }
    col(u0, la - fl, G0 - 0.1, walkY, WV0, WV1, { surface: 'concrete' });
    col(lb + fl, u1, G0 - 0.1, walkY, WV0, WV1, { surface: 'concrete' });
    {
      const ang = Math.atan2(walkY - lowY, fl),
        len = Math.hypot(fl, walkY - lowY);
      for (const [c, sgn] of [
        [la - fl / 2, -1],
        [lb + fl / 2, 1],
      ]) {
        const d = RAP.ColliderDesc.cuboid(
          len / 2,
          0.05,
          (WV1 - WV0) / 2,
        ).setTranslation(c, (walkY + lowY) / 2 - 0.05, (WV0 + WV1) / 2);
        _q.setFromEuler(_e.set(0, 0, sgn * ang));
        d.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
        const cc = game.world.createCollider(d, body);
        game.footSurface?.tagCollider?.(cc, 'concrete');
        colliders.push(cc);
      }
    }
    // asphalt (skim over the old sidewalk), edges, and the concrete apron down to the street
    const CV = L.curbV,
      AV = L.apronV;
    g.quad(M.asphalt, [
      [u0, lowY, CV],
      [u1, lowY, CV],
      [u1, lowY, WV1],
      [u0, lowY, WV1],
    ]);
    for (const [uu, sgn] of [
      [u0, -1],
      [u1, 1],
    ]) {
      const P = [
        [uu, G0 - 0.02, WV1],
        [uu, G0 - 0.02, CV],
        [uu, lowY, CV],
        [uu, lowY, WV1],
      ];
      g.quad(M.asphalt, sgn < 0 ? P : P.slice().reverse());
    }
    const apronY = (v) => lowY + ((v - CV) / (AV - CV)) * (ROAD + 0.008 - lowY);
    g.quad(M.concrete, [
      [u0, apronY(AV), AV],
      [u1, apronY(AV), AV],
      [u1, lowY, CV],
      [u0, lowY, CV],
    ]);
    g.tri(
      M.concrete,
      [u0, ROAD - 0.02, AV],
      [u0, apronY(AV), AV],
      [u0, lowY, CV],
      [0, 0],
      [0, 0],
      [0, 0.1],
    );
    g.tri(
      M.concrete,
      [u1, ROAD - 0.02, AV],
      [u1, lowY, CV],
      [u1, apronY(AV), AV],
      [0, 0],
      [0, 0.1],
      [0, 0],
    );
    {
      const ang = Math.atan2(lowY - ROAD, AV - CV),
        len = Math.hypot(AV - CV, lowY - ROAD);
      const d = RAP.ColliderDesc.cuboid(
        (u1 - u0) / 2,
        0.06,
        len / 2,
      ).setTranslation((u0 + u1) / 2, (lowY + ROAD) / 2 - 0.06, (CV + AV) / 2);
      _q.setFromEuler(_e.set(ang, 0, 0));
      d.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
      const cc = game.world.createCollider(d, body);
      game.footSurface?.tagCollider?.(cc, 'concrete');
      colliders.push(cc);
    }
    col(u0, u1, G0 - 0.1, lowY, WV1, CV, { surface: 'asphalt' });
    // surface height over the lot (paint, decals, props)
    const lotY = (u, v) => {
      if (v < WV1) return walkH(u);
      if (v <= CV) return lowY;
      if (v <= AV) return apronY(v);
      return ROAD;
    };
    // paint: stall lines from the curb out over the apron onto the street, a hatched access aisle at the landing
    const paintLine = (ua, va, ub, vb, w = 0.1, mat = M.paintWhite) => {
      const len = Math.hypot(ub - ua, vb - va);
      const n = Math.max(1, Math.ceil(len / 0.35));
      const du = (ub - ua) / len,
        dv = (vb - va) / len,
        nu = -dv * (w / 2),
        nv = du * (w / 2);
      for (let i = 0; i < n; i++) {
        const t0 = (i / n) * len,
          t1 = ((i + 1) / n) * len;
        const p0 = [ua + du * t0, va + dv * t0],
          p1 = [ua + du * t1, va + dv * t1];
        const y = (p) => lotY(p[0], p[1]) + 0.004;
        const P = [
          [p0[0] - nu, y([p0[0] - nu, p0[1] - nv]), p0[1] - nv],
          [p0[0] + nu, y([p0[0] + nu, p0[1] + nv]), p0[1] + nv],
          [p1[0] + nu, y([p1[0] + nu, p1[1] + nv]), p1[1] + nv],
          [p1[0] - nu, y([p1[0] - nu, p1[1] - nv]), p1[1] - nv],
        ];
        // up-facing winding
        const e1 = [P[1][0] - P[0][0], P[1][2] - P[0][2]],
          e2 = [P[2][0] - P[0][0], P[2][2] - P[0][2]];
        const up = e1[1] * e2[0] - e1[0] * e2[1];
        const T = [
          [t0 / 6 + ua * 0.13, 0],
          [t0 / 6 + ua * 0.13, 1],
          [t1 / 6 + ua * 0.13, 1],
          [t1 / 6 + ua * 0.13, 0],
        ];
        if (up < 0) g.quad(mat, P.slice().reverse(), T.slice().reverse());
        else g.quad(mat, P, T);
      }
    };
    for (const x of L.stallLines) paintLine(x, WV1 + 0.08, x, L.stallEnd);
    {
      const [aa, ab] = L.aisle;
      paintLine(aa, WV1 + 0.08, aa, CV - 0.3);
      paintLine(ab, WV1 + 0.08, ab, CV - 0.3);
      paintLine(aa, CV - 0.3, ab, CV - 0.3);
      // 45 degree hatch, clipped to the aisle
      for (let c = aa - (CV - WV1); c < ab; c += 0.42) {
        // centerline u = c + (v - v0)
        const v0 = WV1 + 0.15,
          v1 = CV - 0.35;
        const vs = Math.max(v0, v0 + (aa + 0.06 - c)),
          ve = Math.min(v1, v0 + (ab - 0.06 - c));
        if (ve - vs > 0.1)
          paintLine(c + (vs - v0), vs, c + (ve - v0), ve, 0.09);
      }
    }
    // wheel stops (yellow precast), one per stall
    for (const x of L.stallCenters) {
      const v = WV1 + L.stopOff;
      g.prism(
        M.yellowConcrete,
        [
          [v - 0.1, lowY - 0.01],
          [v + 0.1, lowY - 0.01],
          [v + 0.065, lowY + 0.13],
          [v - 0.065, lowY + 0.13],
        ].map(([a, y]) => [a, y]),
        'u',
        x - 0.9 + R() * 0.06,
        x + 0.9 + R() * 0.06,
      );
      col(x - 0.9, x + 0.9, lowY - 0.01, lowY + 0.13, v - 0.1, v + 0.1, {
        surface: 'concrete',
      });
    }
    // yellow pipe bollards along the walk edge
    for (const x of L.bollards) {
      const v = WV1 - 0.2,
        y0 = walkH(x) - 0.05,
        h = 1.0;
      g.cyl(M.bollard, x, y0, v, 0.085, h, { seg: 14 });
      const dome = new THREE.SphereGeometry(
        0.085,
        14,
        6,
        0,
        Math.PI * 2,
        0,
        Math.PI / 2,
      );
      dome.translate(x, y0 + h, v);
      g.mesh(M.bollard, dome);
      colCyl(x, y0, v, 0.09, h + 0.08, { surface: 'metal' });
    }
    // ramp handrails along the flares' lot edge (blue steel, like the walkway railing)
    for (const [a, b] of [
      [la - fl, la],
      [lb, lb + fl],
    ]) {
      const v = WV1 - 0.1,
        hr = 0.86;
      for (const x of [a + 0.08, b - 0.08]) {
        const y0 = walkH(x);
        g.cyl(M.rail, x, y0 - 0.05, v, 0.024, hr + 0.05, { seg: 8 });
      }
      const pts = [];
      for (let k = 0; k <= 4; k++) {
        const x = a + 0.08 + ((b - a - 0.16) * k) / 4;
        pts.push([x, walkH(x) + hr, v]);
      }
      g.tube(M.rail, pts, 0.022, { seg: 8 });
      g.tube(
        M.rail,
        pts.map((p) => [p[0], p[1] - 0.45, p[2]]),
        0.016,
        { seg: 6 },
      );
    }

    // ---------------------------------------------------------------- decals: cracks, patches, oil, puddle, weeds, litter
    const DM = decalMaterial();
    const decal = (cell, u, v, w, h, rot) => {
      const c = Math.cos(rot),
        s = Math.sin(rot);
      const y = lotY(u, v) + 0.006;
      const P = [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ].map(([a, b]) => [u + a * c - b * s, y, v + a * s + b * c]);
      const [x0, y0, x1, y1] = decalCell(cell);
      g.quad(
        DM,
        P.slice().reverse(),
        [
          [x0, y1],
          [x1, y1],
          [x1, y0],
          [x0, y0],
        ].reverse(),
      );
    };
    for (const d of L.decals || [])
      decal(d[0], d[1], d[2], d[3], d[4], d[5] ?? R() * Math.PI);
    if (L.puddle) {
      const [pu, pv, pw, ph] = L.puddle;
      const pm = new THREE.MeshStandardMaterial({
        color: '#2a2d30',
        roughness: 0.03,
        metalness: 0.0,
        alphaMap: S.puddleMask(3),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        envMapIntensity: 1.6,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -10,
      });
      pm.name = 'puddle';
      pm.userData.tex = [1, 1];
      pm.userData.shadow = false;
      pm.userData.order = 2;
      disposables.push(pm, pm.alphaMap);
      const y = lowY + 0.007;
      g.quad(
        pm,
        [
          [pu - pw / 2, y, pv + ph / 2],
          [pu + pw / 2, y, pv + ph / 2],
          [pu + pw / 2, y, pv - ph / 2],
          [pu - pw / 2, y, pv - ph / 2],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
    }
    // weeds: crossed tufts in the joints (walk / asphalt, asphalt / apron, building foot, lot edges, cracks). Off since the
    // streets pass (Nov 22, user: "weird pieces of grass coming through the parking lot, really unrealistically"): flat
    // crossed cards on paving read as fake; ?lotweeds=1 brings them back
    if (
      typeof location !== 'undefined' &&
      /[?&]lotweeds=1\b/.test(location.search)
    ) {
      const wt = S.weeds(4);
      const wm = new THREE.MeshStandardMaterial({
        map: wt,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.9,
        color: '#d8e0c0',
      });
      wm.name = 'weeds';
      wm.userData.tex = [1, 1];
      wm.userData.shadow = false;
      disposables.push(wm, wt);
      const tuft = (u, v, s) => {
        const y = lotY(u, v) - 0.01,
          h = 0.2 * s,
          w = 0.32 * s;
        for (const a of [0.3 + R(), 1.9 + R()]) {
          const c = Math.cos(a) * (w / 2),
            sn = Math.sin(a) * (w / 2);
          g.quad(
            wm,
            [
              [u - c, y, v - sn],
              [u + c, y, v + sn],
              [u + c, y + h, v + sn],
              [u - c, y + h, v - sn],
            ],
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
          );
        }
      };
      for (let i = 0; i < 16; i++)
        tuft(u0 + R() * (u1 - u0), WV1 + 0.04, 0.6 + R() * 0.8);
      for (let i = 0; i < 9; i++)
        tuft(u0 + R() * (u1 - u0), CV + 0.03, 0.6 + R() * 0.7);
      for (let i = 0; i < 6; i++)
        tuft(u0 + 0.05, WV1 + R() * (CV - WV1), 0.7 + R() * 0.8);
      for (let i = 0; i < 6; i++)
        tuft(u1 - 0.05, WV1 + R() * (CV - WV1), 0.7 + R() * 0.8);
      for (const d of L.decals || [])
        if (d[0] <= 1 && R() < 0.8)
          tuft(
            d[1] + (R() - 0.5) * 0.6,
            d[2] + (R() - 0.5) * 0.4,
            0.5 + R() * 0.5,
          );
      for (const x of L.stallCenters)
        if (R() < 0.6) tuft(x + 0.95, WV1 + L.stopOff, 0.5 + R() * 0.5);
    }
    // paper litter
    for (let i = 0; i < 11; i++) {
      const st = S.scrap(i + 1);
      const pm = paper(st, { alphaTest: 0.5, side: THREE.DoubleSide });
      const u = u0 + R() * (u1 - u0),
        v = WV1 + 0.2 + R() * (L.stallEnd - WV1 - 0.2),
        s = 0.12 + R() * 0.16,
        a = R() * 6.28,
        y = lotY(u, v) + 0.012;
      const c = Math.cos(a) * s,
        sn = Math.sin(a) * s;
      g.quad(
        pm,
        [
          [u - c + sn, y, v - sn - c],
          [u + c + sn, y + 0.01, v + sn - c],
          [u + c - sn, y, v + sn + c],
          [u - c - sn, y + 0.008, v - sn + c],
        ].reverse(),
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ].reverse(),
      );
    }

    // ---------------------------------------------------------------- night: light pools under the soffit and the pole lamps
    const spill = S.spillTex();
    const spm = new THREE.MeshBasicMaterial({
      map: spill,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      color: 0x000000,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -12,
    });
    spm.name = 'spill';
    spm.userData.tex = [1, 1];
    spm.userData.shadow = false;
    spm.userData.order = 4;
    disposables.push(spm, spill);
    nightMats.push([
      spm,
      (k) => spm.color.setRGB(0.42 * k, 0.37 * k, 0.28 * k),
    ]);
    const pool = (u, v, r) => {
      const y = lotY(u, v) + 0.01;
      g.quad(
        spm,
        [
          [u - r, y, v + r],
          [u + r, y, v + r],
          [u + r, y, v - r],
          [u - r, y, v - r],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
    };
    for (const x of site.soffitLights || [-6.6, -2.2, 2.2, 6.6])
      pool(x, F + 1.4, 2.4);
    for (const pl of site.poles || []) if (pl.lamp) pool(pl.u, pl.v - 4.2, 5.5);

    // ---------------------------------------------------------------- merge
    const own = g.build(group);
    // the site's elevated highway (overpass.js): scenery deck, colliding columns
    if (site.overpass) {
      const op = buildOverpass(
        game,
        site.frame,
        { ground: G0, ...site.overpass },
        R,
      );
      group.add(op.group);
      op.group.traverse((m) => m.isMesh && own.push(m));
      for (const c of op.colliders) {
        const d = RAP.ColliderDesc.cuboid(
          c.w / 2,
          (c.y1 - c.y0) / 2,
          c.d / 2,
        ).setTranslation(c.at[0], (c.y0 + c.y1) / 2, c.at[1]);
        _q.setFromEuler(_e.set(0, c.yaw, 0));
        d.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
        const cc = game.world.createCollider(d, body);
        game.footSurface?.tagCollider?.(cc, 'concrete');
        colliders.push(cc);
      }
    }
    const hostGroup = new THREE.Group();
    hostGroup.name = 'stripMall:hostFront';
    group.add(hostGroup);
    own.push(...hg.build(hostGroup));
    let hostStore = null;

    // ---------------------------------------------------------------- library props
    const names = [
      'bin_metal',
      'window_ac',
      'upole_cross',
      'upole_gear',
      'lamp_arm',
      'planter_box',
      'palm_pot',
      'can',
      'cup',
    ];
    await preloadLib(names).catch(() => false);
    const place = (name, u, y, v, ry = 0, s = 1) => {
      const o = libClone(name);
      if (!o) return null;
      o.position.set(u, y, v);
      o.rotation.y = ry;
      o.scale.setScalar(s);
      group.add(o);
      return o;
    };
    const sizeOf = (o) => {
      o.updateMatrixWorld(true);
      const b = new THREE.Box3();
      o.traverse((m) => {
        if (m.isMesh) {
          m.geometry.computeBoundingBox();
          b.union(m.geometry.boundingBox);
        }
      });
      return b;
    };
    // trash can by the door
    if (site.bin) {
      const o = place('bin_metal', site.bin[0], walkY, site.bin[1], R() * 6);
      if (o) {
        const b = sizeOf(o);
        const s = 0.95 / Math.max(0.1, b.max.y - b.min.y);
        o.scale.setScalar(s);
        colCyl(site.bin[0], walkY, site.bin[1], 0.3, 0.95, {
          surface: 'metal',
        });
      }
    }
    // window AC units
    for (const i of site.units?.ac || []) {
      const un = units[i];
      if (!un) continue;
      const w = un.win;
      const o = place(
        'window_ac',
        (w.u0 + w.u1) / 2 - 0.25,
        w.y0 + 0.02,
        F - 0.25,
        0,
      );
      if (o) {
        const b = sizeOf(o);
        const s = 0.62 / Math.max(0.1, b.max.x - b.min.x);
        o.scale.setScalar(s);
        // sit its back 0.25 m inside the window, the rest outside
        o.position.z = F - 0.22 - b.min.z * s;
        o.position.y = w.y0 + 0.03 - b.min.y * s;
        // filler panels either side in the lower sash
        const pw = (w.u1 - w.u0) / 2 - 0.31;
        const ac = (w.u0 + w.u1) / 2 - 0.25;
        const geo = createGeo();
        geo.box(
          M.doorPaint,
          w.u0 + 0.05,
          ac - 0.31,
          w.y0 + 0.05,
          w.y0 + 0.5,
          F - 0.16,
          F - 0.13,
        );
        geo.box(
          M.doorPaint,
          ac + 0.31,
          ac + 0.31 + Math.max(0.05, pw),
          w.y0 + 0.05,
          w.y0 + 0.5,
          F - 0.16,
          F - 0.13,
        );
        // a drip stain under it
        own.push(...geo.build(group));
      }
    }
    // hanging plant under the upper soffit
    if (site.units?.plant != null) {
      const un = units[site.units.plant];
      const x = un.a + un.W - 0.1,
        v = F + 1.25,
        yTop = B.wallTop - 0.02,
        yPot = B.wallTop - 1.0;
      const o = place('palm_pot', x, yPot, v, R() * 6);
      if (o) {
        const b = sizeOf(o);
        const s = 0.62 / Math.max(0.1, b.max.y - b.min.y);
        o.scale.setScalar(s);
        const r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * s * 0.32;
        const geo = createGeo();
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2;
          geo.tube(
            M.darkMetal,
            [
              [x + Math.cos(a) * r, yPot + 0.24, v + Math.sin(a) * r],
              [x, yTop, v],
            ],
            0.004,
            { seg: 4, steps: 2 },
          );
        }
        geo.box(
          M.grayMetal,
          x - 0.04,
          x + 0.04,
          yTop - 0.02,
          yTop,
          v - 0.04,
          v + 0.04,
        );
        own.push(...geo.build(group));
      }
    }
    // palm in a planter on the corner
    if (site.palm) {
      const [pu, pv] = site.palm;
      const o = place('planter_box', pu, G0 - 0.02, pv, 0.1);
      let top = G0 + 0.6;
      if (o) {
        const b = sizeOf(o);
        // weathered concrete, not fresh white (own material copy: the model's is shared)
        o.traverse((m) => {
          if (m.isMesh && m.material) {
            m.material = m.material.clone();
            m.material.color?.multiplyScalar(0.62);
            disposables.push(m.material);
          }
        });
        const s = 1.5 / Math.max(0.1, b.max.x - b.min.x),
          sy = 0.62 / Math.max(0.1, b.max.y - b.min.y);
        o.scale.set(s, sy, s);
        top = G0 - 0.02 + (b.max.y - b.min.y) * sy * 0.92;
        col(pu - 0.75, pu + 0.75, G0, top + 0.05, pv - 0.75, pv + 0.75, {
          surface: 'concrete',
        });
      }
      try {
        const sc = await loadVeg(site.palmModel || 'coconut_palm');
        const tree = sc.clone(true);
        const b = new THREE.Box3().setFromObject(tree);
        const s = (site.palmH || 8.5) / Math.max(1, b.max.y - b.min.y);
        tree.scale.setScalar(s);
        tree.position.set(pu, top - 0.15 - b.min.y * s, pv);
        tree.rotation.y = R() * 6.28;
        tree.traverse((m) => {
          if (m.isMesh) {
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        group.add(tree);
        colCyl(pu, top, pv, 0.2, 4, { surface: 'wood' });
      } catch (e) {
        console.warn('[stripmall] palm', e);
      }
    }
    // litter cans and cups
    for (let i = 0; i < 5; i++) {
      const u = u0 + R() * (u1 - u0),
        v = WV1 + 0.3 + R() * (CV - WV1 - 0.4);
      const o = place(i % 2 ? 'cup' : 'can', u, lotY(u, v), v, R() * 6);
      if (o) {
        const b = sizeOf(o);
        // on its side
        o.rotation.z = Math.PI / 2;
        o.position.y = lotY(u, v) + (b.max.x - b.min.x) * 0.5;
      }
    }
    // utility poles with crossarms, a lamp arm over the lot, wires between them, service drops to the building
    const polesOut = [];
    for (const pl of site.poles || []) {
      const o = place(
        pl.model || 'upole_cross',
        pl.u,
        (pl.v > CV ? ROAD : G0) - 0.05,
        pl.v,
        0,
      );
      if (!o) continue;
      const b = sizeOf(o);
      const sx = b.max.x - b.min.x,
        sz = b.max.z - b.min.z;
      // crossarm across the street (along v): turn the model if its arm runs along its x
      if (sx > sz) o.rotation.y = Math.PI / 2;
      const H = b.max.y - b.min.y;
      const s = (pl.h || 10.5) / H;
      o.scale.setScalar(s);
      const arm = Math.max(sx, sz) * s;
      const top = o.position.y + b.max.y * s;
      colCyl(pl.u, G0, pl.v, 0.15, 6, { surface: 'wood' });
      const P = { u: pl.u, v: pl.v, top, arm, lamp: pl.lamp };
      polesOut.push(P);
      if (pl.lamp) {
        const la2 = place('lamp_arm', pl.u, top - 2.6, pl.v - 0.12, Math.PI);
        if (la2) {
          const bb = sizeOf(la2);
          const ss =
            2.4 /
            Math.max(0.3, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z));
          la2.scale.setScalar(ss);
          // the lamp head is at the far end of the arm: put an emissive lens under it
          const hx = pl.u,
            hv = pl.v - 0.12 - Math.max(bb.max.z, -bb.min.z) * ss * 0.95,
            hy = top - 2.6 + bb.min.y * ss + 0.06;
          const lens = new THREE.MeshStandardMaterial({
            color: '#d8d4c8',
            emissive: '#ffd59a',
            emissiveIntensity: 0,
            roughness: 0.3,
          });
          lens.name = 'lampLens';
          lens.userData.tex = [1, 1];
          disposables.push(lens);
          nightMats.push([lens, (k) => (lens.emissiveIntensity = 3.2 * k)]);
          const geo = createGeo();
          geo.box(
            lens,
            hx - 0.14,
            hx + 0.14,
            hy - 0.02,
            hy,
            hv - 0.22,
            hv + 0.22,
          );
          own.push(...geo.build(group));
        }
      }
    }
    // wires
    {
      const geo = createGeo();
      const span = (a, b, ya, yb, oa, ob, sag) => {
        const pts = [];
        for (let k = 0; k <= 12; k++) {
          const t = k / 12;
          pts.push([
            a.u + (b.u - a.u) * t,
            ya + (yb - ya) * t - sag * 4 * t * (1 - t),
            a.v + oa + (b.v + ob - a.v - oa) * t,
          ]);
        }
        geo.tube(M.wire, pts, 0.011, { seg: 5, steps: 24 });
      };
      for (let i = 0; i < polesOut.length - 1; i++) {
        const a = polesOut[i],
          b = polesOut[i + 1];
        const L2 = Math.abs(b.u - a.u);
        for (const off of [-0.85, 0, 0.85])
          span(
            a,
            b,
            a.top - 0.18,
            b.top - 0.18,
            off * Math.min(1, a.arm / 2),
            off * Math.min(1, b.arm / 2),
            0.012 * L2 + 0.25,
          );
        span(a, b, a.top - 2.1, b.top - 2.1, 0.12, 0.12, 0.016 * L2 + 0.3); // cable / phone line
      }
      // guys at the end poles
      for (const [p, dir] of [
        [polesOut[0], -1],
        [polesOut[polesOut.length - 1], 1],
      ]) {
        if (!p) continue;
        const gu = p.u + dir * 4.5;
        geo.tube(
          M.wire,
          [
            [p.u, p.top - 0.4, p.v],
            [gu, lotY(gu, p.v) + 0.02, p.v],
          ],
          0.008,
          { seg: 4, steps: 2 },
        );
        geo.cyl(M.wire, gu, lotY(gu, p.v) - 0.02, p.v, 0.05, 0.12, { seg: 6 });
      }
      // service drops: pole -> weatherhead on the side wall, mast down to the meter
      for (const sd of site.drops || []) {
        const p = polesOut[sd.pole];
        if (!p) continue;
        const wx = sd.side < 0 ? u0 - 0.06 : u1 + 0.06,
          wv = sd.v,
          wy = B.wallTop - 0.45;
        const pts = [];
        for (let k = 0; k <= 10; k++) {
          const t = k / 10;
          pts.push([
            p.u + (wx - p.u) * t,
            p.top - 2.6 + (wy - (p.top - 2.6)) * t - 0.45 * 4 * t * (1 - t),
            p.v + (wv - p.v) * t,
          ]);
        }
        geo.tube(M.wire, pts, 0.01, { seg: 5, steps: 20 });
        geo.tube(
          M.conduit,
          [
            [wx, 1.75, wv],
            [wx, wy, wv],
            [wx + sd.side * 0.12, wy + 0.08, wv],
          ],
          0.028,
          { seg: 8 },
        );
        geo.box(
          M.grayMetal,
          wx - 0.08,
          wx + 0.08,
          1.1,
          1.75,
          wv - 0.18,
          wv + 0.18,
        );
        geo.cyl(M.glass, wx + sd.side * 0.09, 1.38, wv, 0.075, 0.04, {
          seg: 12,
        });
      }
      own.push(...geo.build(group));
    }

    game.scene.add(group);

    // ---------------------------------------------------------------- per frame: night glow, distance culling
    let lastK = -1;
    const center = new THREE.Vector3(site.frame.x, 0, site.frame.z);
    function update() {
      const k = nightK(game.timeOfDay ?? 12);
      if (Math.abs(k - lastK) > 0.01) {
        lastK = k;
        for (const [, f] of nightMats) f(k);
      }
      // the stand-in front hides while the hosted interior (with its own glass front) is shown
      hostStore ||=
        (game.interiorsV2?.list || []).find(
          (st) => st.sf?.id === site.storefront,
        ) || null;
      hostGroup.visible = !(
        hostStore?.built?.visible && !hostStore.built.revealQ
      );
      const cam = game.camera?.position;
      if (cam)
        group.visible =
          Math.hypot(cam.x - center.x, cam.z - center.z) <
          (site.drawDist || 900);
    }
    update();
    return {
      group,
      update,
      units,
      body,
      colliders,
      info: () => ({
        id: site.id,
        meshes: group.children.length,
        colliders: colliders.length,
        tris: (() => {
          let t = 0;
          group.traverse((m) => {
            if (m.isMesh)
              t +=
                (m.geometry.index
                  ? m.geometry.index.count
                  : m.geometry.attributes.position.count) / 3;
          });
          return Math.round(t);
        })(),
        night: lastK,
      }),
      dispose() {
        game.scene.remove(group);
        for (const m of own) m.geometry?.dispose?.();
        for (const d of disposables) d.dispose?.();
        for (const c of colliders)
          try {
            game.world.removeCollider(c, false);
          } catch (e) {
            /* gone */
          }
        try {
          game.world.removeRigidBody(body);
        } catch (e) {
          /* */
        }
      },
    };
  } catch (e) {
    // a failed build leaves no colliders behind (invisible walls over an empty lot)
    for (const c of colliders)
      try {
        game.world.removeCollider(c, false);
      } catch (e2) {
        /* gone */
      }
    try {
      game.world.removeRigidBody(body);
    } catch (e2) {
      /* */
    }
    throw e;
  }
}

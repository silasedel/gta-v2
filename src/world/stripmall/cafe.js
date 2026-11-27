// Strip-mall kit: a small one-story Cuban cafe (CAFE CUBANO) hosting a storefront interior, for the street across from a
// strip mall (the concept image's cafe with the red awning and tables outside). Same stucco, weathering and stand-in
// front as kit.js: the city building on the lot is replaced (src/world/reserve.js mode 'replace'), the hosted interior's
// own glass front shows in the opening once it is built near the player, a painted stand-in until then.
//   buildCafe(game, spec, store?) -> Promise<{ group, update(), dispose(), info() }>
//   spec: { id, storefront, frame { x, z, heading } (the storefront's: v toward its street), W, D (the hosted store's
//           size), wide (half width of the building), back, ground, name, sub, tables: [[u, v]...] }
import * as THREE from 'three';
import { createGeo } from './geo.js';
import { stripMaterials, nightK, rnd } from './materials.js';
import * as S from './signs.js';
import { preloadLib, libClone } from '../libprops.js';

export async function buildCafe(game, spec) {
  const M = stripMaterials();
  const g = createGeo();
  const R = rnd(spec.seed || 5);
  await S.fontsReady();
  const W = spec.W ?? 8.5,
    D = spec.D ?? 9.75,
    F = D / 2 + 0.065,
    G0 = spec.ground ?? 0.15,
    u0 = -(spec.wide ?? 6.2),
    u1 = spec.wide ?? 6.2,
    back = spec.back ?? -D / 2 - 0.35,
    H = 4.35, // wall top (roof deck)
    P = 5.05, // parapet top
    hu0 = -W / 2 + 0.3,
    hu1 = W / 2 - 0.3,
    glassTop = 3.1;
  const group = new THREE.Group();
  group.name = 'stripMall:cafe:' + spec.id;
  group.position.set(spec.frame.x, 0, spec.frame.z);
  group.rotation.y = spec.frame.heading;
  const disposables = [];
  const nightMats = [];
  // ---------------------------------------------------------------- physics
  const RAP = game.RAPIER;
  const q = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    spec.frame.heading,
  );
  const body = game.world.createRigidBody(
    RAP.RigidBodyDesc.fixed()
      .setTranslation(spec.frame.x, 0, spec.frame.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
  );
  const colliders = [];
  const col = (a, b, y0, y1, v0, v1) =>
    colliders.push(
      game.world.createCollider(
        RAP.ColliderDesc.cuboid(
          (b - a) / 2,
          (y1 - y0) / 2,
          (v1 - v0) / 2,
        ).setTranslation((a + b) / 2, (y0 + y1) / 2, (v0 + v1) / 2),
        body,
      ),
    );
  try {
    // ---------------------------------------------------------------- envelope
    const yb = glassTop + 0.9 - 4;
    g.wall(
      M.stucco,
      u0,
      u1,
      -0.05,
      P,
      F,
      [{ u0: hu0, u1: hu1, y0: -1, y1: glassTop + 0.01, noSill: true }],
      { yb, reveal: 0.12 },
    );
    g.quad(
      M.stucco,
      [
        [u0, -0.05, back],
        [u0, -0.05, F],
        [u0, P, F],
        [u0, P, back],
      ],
      null,
      { yb },
    );
    g.quad(
      M.stucco,
      [
        [u1, -0.05, F],
        [u1, -0.05, back],
        [u1, P, back],
        [u1, P, F],
      ],
      null,
      { yb },
    );
    g.quad(
      M.stucco,
      [
        [u1, -0.05, back],
        [u0, -0.05, back],
        [u0, P, back],
        [u1, P, back],
      ],
      null,
      { yb },
    );
    g.quad(M.soffit, [
      [u0, H, F],
      [u1, H, F],
      [u1, H, back],
      [u0, H, back],
    ]);
    // parapet coping and a terracotta tile eyebrow along the front
    g.box(
      M.stuccoTrim,
      u0 - 0.06,
      u1 + 0.06,
      P,
      P + 0.08,
      back - 0.06,
      F + 0.08,
    );
    g.quad(
      M.tile,
      [
        [u0 - 0.3, H - 0.05, F + 0.75],
        [u1 + 0.3, H - 0.05, F + 0.75],
        [u1 + 0.3, H + 0.45, F + 0.02],
        [u0 - 0.3, H + 0.45, F + 0.02],
      ],
      [
        [u0 / 5.28, 0],
        [u1 / 5.28, 0],
        [u1 / 5.28, 0.33],
        [u0 / 5.28, 0.33],
      ],
    );
    g.quad(M.soffit, [
      [u0 - 0.3, H - 0.05, F],
      [u1 + 0.3, H - 0.05, F],
      [u1 + 0.3, H - 0.05, F + 0.75],
      [u0 - 0.3, H - 0.05, F + 0.75],
    ]);
    for (const x of [hu0 - 0.55, hu1 + 0.55])
      g.box(M.stucco, x - 0.35, x + 0.35, -0.05, H - 0.05, F - 0.02, F + 0.16, {
        yb,
        skip: 'back,top',
      });
    col(u0, -W / 2 - 0.02, 0, P, back, F);
    col(W / 2 + 0.02, u1, 0, P, back, F);
    col(u0, u1, 4.2, P, back, F);
    // weathering: water runs from the coping, the eyebrow and the sign
    const wt = S.stainTex([52, 46, 36], 0.8);
    const wm = new THREE.MeshStandardMaterial({
      map: wt,
      transparent: true,
      depthWrite: false,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    wm.userData.tex = [1, 1];
    wm.userData.shadow = false;
    disposables.push(wm, wt);
    for (let x = u0 + 0.3; x < u1 - 0.2; x += 0.4 + R() * 0.7) {
      if (x > hu0 && x < hu1) continue;
      const h = 0.8 + R() * 2.4;
      g.quad(
        wm,
        [
          [x - 0.15, H - h, F + 0.004],
          [x + 0.15, H - h, F + 0.004],
          [x + 0.15, H, F + 0.004],
          [x - 0.15, H, F + 0.004],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
    }
    // ---------------------------------------------------------------- sign on the parapet (lit at night)
    {
      const st = S.signFace({
        w: 5.4,
        h: 0.78,
        bg: '#f7efe0',
        border: '#a3161f',
        lines: [
          {
            t: spec.name || 'CAFE CUBANO',
            c: '#b3202a',
            font: S.FONT.block,
            size: 1.5,
          },
          {
            t: spec.sub || 'CAFÉ · PASTELITOS · CROQUETAS',
            c: '#2a211a',
            font: S.FONT.cond,
            weight: '700',
            size: 0.8,
            width: 0.7,
          },
        ],
        seed: 12,
        wear: 2,
      });
      const sm = new THREE.MeshStandardMaterial({
        map: st,
        emissiveMap: st,
        emissive: '#ffffff',
        emissiveIntensity: 0,
        roughness: 0.45,
      });
      sm.userData.tex = [1, 1];
      disposables.push(sm, st);
      nightMats.push((k) => (sm.emissiveIntensity = 0.9 * k));
      const sy = (H + 0.45 + P) / 2 + 0.06;
      g.box(M.darkMetal, -2.76, 2.76, sy - 0.43, sy + 0.43, F + 0.02, F + 0.2, {
        skip: 'back',
      });
      g.quad(
        sm,
        [
          [-2.7, sy - 0.39, F + 0.205],
          [2.7, sy - 0.39, F + 0.205],
          [2.7, sy + 0.39, F + 0.205],
          [-2.7, sy + 0.39, F + 0.205],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
    }
    // ---------------------------------------------------------------- the red awning: sloped canvas, lettered valance
    {
      const red = '#a3161f';
      const canvas = (w, h, draw) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        draw(c.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        return t;
      };
      const fabric = canvas(512, 256, (cx, w, h) => {
        cx.fillStyle = red;
        cx.fillRect(0, 0, w, h);
        for (let i = 0; i < 120; i++) {
          cx.fillStyle = `rgba(0,0,0,${0.03 + R() * 0.05})`;
          cx.fillRect(0, R() * h, w, 1 + R() * 2);
        }
        const gr = cx.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, 'rgba(255,240,220,0.12)');
        gr.addColorStop(1, 'rgba(40,20,10,0.18)');
        cx.fillStyle = gr;
        cx.fillRect(0, 0, w, h);
      });
      const val = canvas(1024, 128, (cx, w, h) => {
        cx.fillStyle = red;
        cx.fillRect(0, 0, w, h);
        cx.fillStyle = '#fbf3e2';
        cx.textAlign = 'center';
        cx.textBaseline = 'middle';
        cx.font = `400 ${Math.round(h * 0.62)}px ${S.FONT.block}`;
        cx.fillText(spec.name || 'CAFE CUBANO', w / 2, h * 0.52);
      });
      const mf = new THREE.MeshStandardMaterial({
        map: fabric,
        roughness: 0.9,
        side: THREE.DoubleSide,
      });
      const mv = new THREE.MeshStandardMaterial({
        map: val,
        roughness: 0.9,
        side: THREE.DoubleSide,
      });
      mf.userData.tex = [1, 1];
      mv.userData.tex = [1, 1];
      disposables.push(mf, mv, fabric, val);
      const a0 = hu0 - 0.3,
        a1 = hu1 + 0.3,
        yT = glassTop + 0.35,
        out = 1.9,
        yL = yT - 0.75;
      const T = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
      g.quad(
        mf,
        [
          [a0, yL, F + out],
          [a1, yL, F + out],
          [a1, yT, F + 0.02],
          [a0, yT, F + 0.02],
        ],
        T,
      );
      g.quad(
        mv,
        [
          [a0, yL - 0.32, F + out],
          [a1, yL - 0.32, F + out],
          [a1, yL, F + out],
          [a0, yL, F + out],
        ],
        T,
      );
      for (const x of [a0, a1])
        g.tri(
          mf,
          [x, yL - 0.32, F + out],
          [x, yT, F + 0.02],
          [x, yL, F + out],
          [0, 0],
          [1, 1],
          [0, 1],
        );
      for (const x of [a0 + 0.05, a1 - 0.05, 0])
        g.tube(
          M.darkMetal,
          [
            [x, yT - 0.9, F + 0.02],
            [x, yL - 0.02, F + out - 0.05],
          ],
          0.014,
          { seg: 6, steps: 2 },
        );
    }
    // ---------------------------------------------------------------- stand-in front until the interior is built
    const hg = createGeo();
    {
      const gv = F - 0.12,
        yb0 = G0 + 0.45,
        dw = 1.1,
        cardV = F - 2.2;
      hg.box(M.darkMetal, hu0, hu1, G0, yb0, gv - 0.06, gv + 0.03);
      hg.box(
        M.darkMetal,
        hu0,
        hu1,
        glassTop - 0.07,
        glassTop,
        gv - 0.04,
        gv + 0.06,
      );
      for (const x of [
        hu0,
        -dw / 2 - 0.05,
        dw / 2 + 0.05,
        hu1,
        (hu0 - dw / 2) / 2,
        (hu1 + dw / 2) / 2,
      ])
        hg.box(
          M.darkMetal,
          x - 0.035,
          x + 0.035,
          G0,
          glassTop,
          gv - 0.04,
          gv + 0.06,
        );
      hg.quad(
        M.glass,
        [
          [hu0, yb0, gv],
          [hu1, yb0, gv],
          [hu1, glassTop, gv],
          [hu0, glassTop, gv],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
      const ct = S.shopCard({
        wall: '#efe2c4',
        band: '#a3161f',
        text: 'CAFE · CAFÉ CUBANO',
        counter: '#6b3a22',
      });
      const cm = new THREE.MeshStandardMaterial({
        map: ct,
        emissiveMap: ct,
        emissive: '#ffffff',
        emissiveIntensity: 0.55,
        roughness: 0.9,
      });
      cm.userData.tex = [1, 1];
      disposables.push(cm, ct);
      hg.quad(
        cm,
        [
          [hu0, G0, cardV],
          [hu1, G0, cardV],
          [hu1, glassTop + 0.2, cardV],
          [hu0, glassTop + 0.2, cardV],
        ],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      );
      hg.box(M.soffit, hu0, hu1, G0 - 0.05, G0, cardV, gv, { skip: 'bottom' });
    }
    g.box(M.stucco, hu0, hu1, glassTop - 0.02, H, F - 0.08, F - 0.06, {
      yb,
      skip: 'back,bottom,left,right',
    });

    const own = g.build(group);
    const hostGroup = new THREE.Group();
    group.add(hostGroup);
    own.push(...hg.build(hostGroup));
    // ---------------------------------------------------------------- tables and chairs outside, a potted palm
    await preloadLib([
      'patio_table',
      'umbrella_cafe',
      'chair',
      'palm_pot',
      'bin_metal',
    ]).catch(() => false);
    const place = (n, u, v, ry, y = G0) => {
      const o = libClone(n);
      if (!o) return null;
      o.position.set(u, y, v);
      o.rotation.y = ry;
      group.add(o);
      return o;
    };
    for (const [u, v] of spec.tables || [
      [-3.4, F + 2.7],
      [3.4, F + 2.7],
    ]) {
      const k = (R() - 0.5) * 0.6;
      place('patio_table', u, v, k);
      place('umbrella_cafe', u, v, k);
      for (const a of [0.5, 0.5 + Math.PI])
        place(
          'chair',
          u + Math.sin(a + k) * 0.78,
          v + Math.cos(a + k) * 0.78,
          a + k + Math.PI,
        );
      colliders.push(
        game.world.createCollider(
          RAP.ColliderDesc.cylinder(0.4, 0.45).setTranslation(u, G0 + 0.4, v),
          body,
        ),
      );
    }
    place('palm_pot', u1 - 0.55, F + 0.6, R() * 6);
    place('palm_pot', u0 + 0.55, F + 0.6, R() * 6);
    place('bin_metal', hu1 + 0.4, F + 0.9, R() * 6);
    game.scene.add(group);

    let lastK = -1,
      hostStore = null;
    function update() {
      const k = nightK(game.timeOfDay ?? 12);
      if (Math.abs(k - lastK) > 0.01) {
        lastK = k;
        for (const f of nightMats) f(k);
      }
      hostStore ||=
        (game.interiorsV2?.list || []).find(
          (st) => st.sf?.id === spec.storefront,
        ) || null;
      hostGroup.visible = !(
        hostStore?.built?.visible && !hostStore.built.revealQ
      );
      const cam = game.camera?.position;
      if (cam)
        group.visible =
          Math.hypot(cam.x - spec.frame.x, cam.z - spec.frame.z) < 900;
    }
    update();
    return {
      group,
      update,
      body,
      colliders,
      info: () => ({ id: spec.id, colliders: colliders.length }),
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

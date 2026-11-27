// The Midnight Tide's private pier, dressed (Nov 24, user: "the dock and water and concrete things kinda look weird,
// make sure EVERYTHING is perfect"). Built by yachtParty.v2.js on top of its plain pier (deck slab, T-head, piles,
// colliders), all in the pier's frame (+z out to sea, +x = the site's side direction):
//   - a concrete seawall with a landing at the pier foot: the beach there dips under sea level and the flat ocean
//     plane showed through it as grey slabs lying on the sand; the coping covers that strip, its face drops into the
//     water with a wet line and a foam line along its foot
//   - steps from the landing up to the deck, the deck as separate boards (each a little different, gaps between)
//     with fascia boards along the edges
//   - rope stanchions along both sides, low dock lamps (warm, lit at night) and two lamp posts at the landing
// Everything here is local to the site and goes with its root group; dispose() frees the geometry and textures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex } from '../common.js';

// seawall: along the shore (pier-local x), from the coping's back edge to its water face (pier-local z, from the shore
// point), the coping's top
const WALL_HALF = 21;
const WALL_BACK = -3.0;
const WALL_FACE = 0.6;
const WALL_TOP = 0.3;
// the landing in front of the pier foot, back from the coping
const LAND_HALF = 2.6;
const LAND_BACK = -5.4;

function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// poured concrete: mottled grey, form-board seams, rust and water stains
function concreteTex(seed, w = 512, h = 256, wetLine = -1) {
  const r = rand(seed);
  const t = canvasTex(w, h, (g) => {
    g.fillStyle = '#86847d';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = 120 + r() * 60;
      g.fillStyle = `rgba(${v},${v},${v - 6},${0.05 + r() * 0.08})`;
      const s = 1 + r() * 5;
      g.fillRect(r() * w, r() * h, s, s);
    }
    // blotches of darker, older concrete
    for (let i = 0; i < 18; i++) {
      g.fillStyle = `rgba(70,68,60,${0.05 + r() * 0.08})`;
      g.beginPath();
      g.ellipse(
        r() * w,
        r() * h,
        20 + r() * 60,
        10 + r() * 30,
        r() * 3,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    for (let i = 0; i < 14; i++) {
      const x = r() * w;
      const grad = g.createLinearGradient(x, 0, x, h);
      grad.addColorStop(0, 'rgba(60,55,45,0)');
      grad.addColorStop(1, `rgba(60,55,45,${0.08 + r() * 0.1})`);
      g.fillStyle = grad;
      g.fillRect(x, 0, 6 + r() * 20, h);
    }
    g.strokeStyle = 'rgba(40,40,38,0.35)';
    g.lineWidth = 2;
    // expansion joints every 3 m (the tile is 6 m)
    for (let x = w / 2; x < w; x += w / 2) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    // the face of the seawall: dark and green below the tide line
    if (wetLine >= 0) {
      const y = h * wetLine;
      const grad = g.createLinearGradient(0, y - 24, 0, y + 10);
      grad.addColorStop(0, 'rgba(40,52,40,0)');
      grad.addColorStop(1, 'rgba(34,46,34,0.85)');
      g.fillStyle = grad;
      g.fillRect(0, y - 24, w, h - y + 24);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// one weathered deck board: grain lines along it, darker ends
function boardTex() {
  const r = rand(11);
  const t = canvasTex(512, 32, (g, w, h) => {
    g.fillStyle = '#8a6a4a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const y = r() * h;
      const v = r() < 0.5 ? 'rgba(60,40,24,' : 'rgba(170,140,105,';
      g.strokeStyle = v + (0.12 + r() * 0.2) + ')';
      g.lineWidth = 0.6 + r() * 1.4;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32)
        g.lineTo(x, y + Math.sin(x * 0.02 + i) * 1.5);
      g.stroke();
    }
    for (let i = 0; i < 3; i++) {
      g.fillStyle = 'rgba(45,30,18,0.5)';
      g.beginPath();
      g.ellipse(r() * w, r() * h, 3 + r() * 4, 2, 0, 0, Math.PI * 2);
      g.fill();
    }
    const end = g.createLinearGradient(0, 0, w, 0);
    end.addColorStop(0, 'rgba(40,28,18,0.45)');
    end.addColorStop(0.06, 'rgba(40,28,18,0)');
    end.addColorStop(0.94, 'rgba(40,28,18,0)');
    end.addColorStop(1, 'rgba(40,28,18,0.45)');
    g.fillStyle = end;
    g.fillRect(0, 0, w, h);
  });
  return t;
}

// broken foam along the seawall's foot: soft white streaks, transparent between them
function foamTex() {
  const r = rand(5);
  const t = canvasTex(512, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const y = Math.pow(r(), 1.8) * h;
      const a = (1 - y / h) * (0.25 + r() * 0.5);
      g.fillStyle = `rgba(235,245,248,${a})`;
      g.beginPath();
      g.ellipse(r() * w, y, 4 + r() * 14, 1 + r() * 2.5, 0, 0, Math.PI * 2);
      g.fill();
    }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * Dress the pier. o: { game, root (the site group), G (yachtParty geo: shore, out, heading, base, end, len),
 * pierY, sea, body (the pier's fixed rigid body), q (the pier's rotation) }.
 * Returns { dispose(), tick(dt, night) } (tick: the lamps on at night, the foam drifting).
 */
export function dressPier(o) {
  const { game, root, G, pierY, sea, body, q } = o;
  const { world, RAPIER } = game;
  const owned = [];
  const own = (x) => {
    owned.push(x);
    return x;
  };
  // the frame at the shore point: +z out to sea, +x along the shore
  const frame = new THREE.Group();
  frame.position.set(G.shore.x, 0, G.shore.z);
  frame.quaternion.copy(q);
  root.add(frame);
  frame.updateMatrixWorld(true);
  const _v = new THREE.Vector3();
  // a fixed cuboid collider in the frame
  const collide = (cx, cy, cz, hx, hy, hz, rotX = 0) => {
    _v.set(cx, cy, cz).applyMatrix4(frame.matrixWorld);
    const r = rotX
      ? q
          .clone()
          .multiply(
            new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(1, 0, 0),
              rotX,
            ),
          )
      : q;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(_v.x, _v.y, _v.z)
        .setRotation({ x: r.x, y: r.y, z: r.z, w: r.w }),
      body,
    );
  };
  const mesh = (geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(own(geo), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    frame.add(m);
    return m;
  };

  // ---------------------------------------------------------------- seawall and landing
  const capTex = own(concreteTex(3));
  capTex.repeat.set((WALL_HALF * 2) / 6, 1);
  const capMat = own(
    new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.92 }),
  );
  const faceTex = own(concreteTex(9, 512, 256, 0.42));
  faceTex.repeat.set((WALL_HALF * 2) / 6, 1);
  const faceMat = own(
    new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.95 }),
  );
  const depth = WALL_FACE - WALL_BACK;
  // the coping slab (its sea edge a separate raised lip with the wall face under it)
  mesh(
    new THREE.BoxGeometry(WALL_HALF * 2, 0.5, depth - 0.35),
    capMat,
    0,
    WALL_TOP - 0.25,
    WALL_BACK + (depth - 0.35) / 2,
  );
  collide(
    0,
    WALL_TOP - 0.25,
    WALL_BACK + depth / 2,
    WALL_HALF,
    0.25,
    depth / 2,
  );
  mesh(
    new THREE.BoxGeometry(WALL_HALF * 2, 0.12, 0.4),
    capMat,
    0,
    WALL_TOP + 0.01,
    WALL_FACE - 0.2,
  );
  // the wall face, down into the water (its texture darkens under the tide line)
  const faceH = 1.7;
  mesh(
    new THREE.BoxGeometry(WALL_HALF * 2, faceH, 0.3),
    faceMat,
    0,
    WALL_TOP - faceH / 2,
    WALL_FACE - 0.12,
  );
  // returned ends: the wall turns inland at both ends, so it reads as built, not cut off
  for (const sx of [-1, 1]) {
    mesh(
      new THREE.BoxGeometry(0.35, 0.62, depth + 0.1),
      faceMat,
      sx * (WALL_HALF + 0.12),
      WALL_TOP - 0.21,
      WALL_BACK + depth / 2,
    );
  }
  // the landing at the pier foot, a step up from the sand onto the coping, its own curb
  const landD = WALL_BACK - LAND_BACK;
  const landTex = own(concreteTex(21));
  landTex.repeat.set(1, 1);
  const landMat = own(
    new THREE.MeshStandardMaterial({ map: landTex, roughness: 0.9 }),
  );
  mesh(
    new THREE.BoxGeometry(LAND_HALF * 2, 0.5, landD + 0.02),
    landMat,
    0,
    WALL_TOP - 0.25,
    LAND_BACK + landD / 2,
  );
  collide(
    0,
    WALL_TOP - 0.25,
    LAND_BACK + landD / 2,
    LAND_HALF,
    0.25,
    landD / 2,
  );
  // a half step at the landing's sand edge (a 0.3 m curb all at once looked like a box on the beach)
  mesh(
    new THREE.BoxGeometry(LAND_HALF * 2, 0.15, 0.35),
    landMat,
    0,
    0.075,
    LAND_BACK - 0.17,
  );
  collide(0, 0.075, LAND_BACK - 0.17, LAND_HALF, 0.075, 0.175);

  // ---------------------------------------------------------------- the deck as boards
  // the pier runs from G.base (3 m inland of the shore point) out to G.end; its deck top is pierY
  const z0 = -3.0;
  const zEnd = G.len - 3.0;
  const zHead = zEnd - 3.4;
  const bTex = own(boardTex());
  const boardMat = own(
    new THREE.MeshStandardMaterial({
      map: bTex,
      roughness: 0.82,
      color: 0xffffff,
    }),
  );
  const boards = [];
  for (let z = z0 + 0.08; z < zHead; z += 0.155) boards.push([0, z, 2.62]);
  for (let z = zHead + 0.08; z < zEnd - 0.05; z += 0.155)
    boards.push([0, z, 7.02]);
  const bGeo = own(new THREE.BoxGeometry(1, 0.05, 0.142));
  const inst = new THREE.InstancedMesh(bGeo, boardMat, boards.length);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const rb = rand(41);
  boards.forEach(([x, z, w], i) => {
    // each board a little different: a hair of height, a slight skew, its own tone
    m4.compose(
      _v.set(x, pierY - 0.022 + (rb() - 0.5) * 0.006, z),
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        (rb() - 0.5) * 0.008,
      ),
      new THREE.Vector3(w, 1, 1),
    );
    inst.setMatrixAt(i, m4);
    const k = 0.78 + rb() * 0.3;
    col.setRGB(k, k * (0.94 + rb() * 0.06), k * (0.86 + rb() * 0.1));
    inst.setColorAt(i, col);
  });
  inst.castShadow = true;
  inst.receiveShadow = true;
  frame.add(inst);
  // fascia boards along the deck edges and around the T-head
  const fasciaMat = own(
    new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.9 }),
  );
  for (const sx of [-1, 1]) {
    mesh(
      new THREE.BoxGeometry(0.05, 0.24, zHead - z0),
      fasciaMat,
      sx * 1.33,
      pierY - 0.1,
      (z0 + zHead) / 2,
    );
    mesh(
      new THREE.BoxGeometry(0.05, 0.24, 3.4),
      fasciaMat,
      sx * 3.53,
      pierY - 0.1,
      zHead + 1.7,
    );
  }
  mesh(
    new THREE.BoxGeometry(7.1, 0.24, 0.05),
    fasciaMat,
    0,
    pierY - 0.1,
    zEnd + 0.02,
  );
  // steps from the landing up to the deck (three risers of ~0.15 m), with a collider ramp under them
  const stepMat = boardMat;
  const rise = (pierY - WALL_TOP) / 3;
  for (let i = 0; i < 3; i++) {
    mesh(
      new THREE.BoxGeometry(2.4, rise * (i + 1), 0.32),
      stepMat,
      0,
      WALL_TOP + (rise * (i + 1)) / 2,
      z0 - 0.96 + i * 0.32,
    );
  }
  {
    const run = 0.96;
    const ang = Math.atan2(pierY - WALL_TOP, run);
    const len = Math.hypot(pierY - WALL_TOP, run);
    collide(
      0,
      (pierY + WALL_TOP) / 2 - 0.03,
      z0 - run / 2 - 0.02,
      1.2,
      0.03,
      len / 2,
      -ang,
    );
  }

  // ---------------------------------------------------------------- rope stanchions along both sides
  const postMat = own(
    new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.85 }),
  );
  const ropeMat = own(
    new THREE.MeshStandardMaterial({ color: 0xcdb48c, roughness: 0.95 }),
  );
  const capBrass = own(
    new THREE.MeshStandardMaterial({
      color: 0xc9a14a,
      roughness: 0.35,
      metalness: 1,
    }),
  );
  // the neck by the gangway is the bouncer's (velvet rope there): the rope line stops short of it
  const railEnd = zEnd - 6.0;
  const posts = [];
  for (let z = z0 + 0.3; z <= railEnd + 0.01; z += (railEnd - z0 - 0.3) / 5)
    posts.push(z);
  const postGeo = own(new THREE.BoxGeometry(0.12, 0.95, 0.12));
  const capGeo = own(new THREE.SphereGeometry(0.06, 10, 8));
  const ropes = [];
  for (const sx of [-1, 1]) {
    for (const z of posts) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(sx * 1.2, pierY + 0.45, z);
      p.castShadow = true;
      frame.add(p);
      const c = new THREE.Mesh(capGeo, capBrass);
      c.position.set(sx * 1.2, pierY + 0.95, z);
      frame.add(c);
    }
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i];
      const b = posts[i + 1];
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        pts.push(
          new THREE.Vector3(
            sx * 1.2,
            pierY + 0.86 - Math.sin(t * Math.PI) * 0.14,
            a + (b - a) * t,
          ),
        );
      }
      ropes.push(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.018, 5),
      );
    }
    // the rail stops people walking off the side: one thin collider per side along the rope line
    collide(
      sx * 1.2,
      pierY + 0.5,
      (posts[0] + railEnd) / 2,
      0.05,
      0.5,
      (railEnd - posts[0]) / 2,
    );
  }
  const ropeGeo = own(mergeGeometries(ropes));
  for (const g of ropes) g.dispose();
  const rope = new THREE.Mesh(ropeGeo, ropeMat);
  rope.castShadow = true;
  frame.add(rope);

  // ---------------------------------------------------------------- lamps
  const lampOn = own(
    new THREE.MeshStandardMaterial({
      color: 0x2a2620,
      emissive: 0xffc27a,
      emissiveIntensity: 0,
      roughness: 0.4,
    }),
  );
  const ironMat = own(
    new THREE.MeshStandardMaterial({
      color: 0x1d1f22,
      roughness: 0.5,
      metalness: 0.6,
    }),
  );
  // low dock lamps on every other stanchion: a lantern on the post top
  const lanternGeo = own(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10));
  posts.forEach((z, i) => {
    if (i % 2) return;
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(lanternGeo, lampOn);
      l.position.set(sx * 1.2, pierY + 1.06, z);
      frame.add(l);
    }
  });
  // two lamp posts at the landing, either side of the steps
  const poleGeo = own(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 10));
  const headGeo = own(new THREE.CylinderGeometry(0.16, 0.11, 0.34, 8));
  const baseGeo = own(new THREE.CylinderGeometry(0.14, 0.16, 0.3, 10));
  for (const sx of [-1, 1]) {
    const x = sx * (LAND_HALF - 0.35);
    const z = z0 - 0.6;
    mesh(baseGeo, ironMat, x, WALL_TOP + 0.15, z);
    mesh(poleGeo, ironMat, x, WALL_TOP + 1.6, z);
    const h = mesh(headGeo, lampOn, x, WALL_TOP + 3.32, z, false);
    h.castShadow = false;
    mesh(new THREE.ConeGeometry(0.24, 0.16, 8), ironMat, x, WALL_TOP + 3.56, z);
  }
  // one real light for the pier (the lanterns are emissive): over the steps, warm, no shadows
  const light = new THREE.PointLight(0xffb870, 0, 15, 1.6);
  light.position.set(0, WALL_TOP + 3.0, z0 + 0.8);
  frame.add(light);

  // ---------------------------------------------------------------- foam along the seawall's foot
  const fTex = own(foamTex());
  fTex.repeat.set((WALL_HALF * 2) / 8, 1);
  const foamMat = own(
    new THREE.MeshStandardMaterial({
      map: fTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.9,
      color: 0xdfe9ec,
    }),
  );
  const foam = new THREE.Mesh(
    own(new THREE.PlaneGeometry(WALL_HALF * 2, 1.1)),
    foamMat,
  );
  foam.rotation.x = -Math.PI / 2;
  // texture v = 1 at the wall (dense), fading out to sea
  foam.rotation.z = Math.PI;
  foam.position.set(0, sea + 0.015, WALL_FACE + 0.55);
  foam.renderOrder = 2;
  frame.add(foam);

  let t = 0;
  return {
    tick(dt, night) {
      t += dt;
      lampOn.emissiveIntensity = night ? 2.4 : 0;
      light.intensity = night ? 9 : 0;
      fTex.offset.x = Math.sin(t * 0.15) * 0.04;
      foamMat.opacity = 0.75 + Math.sin(t * 0.7) * 0.15;
    },
    dispose() {
      for (const x of owned) x.dispose?.();
      inst.dispose?.();
    },
  };
}

/**
 * Deeper water under the yacht. The bay's seabed is a shallow sand ramp here (about 1.3 m at the stern, 2.4 m
 * amidships) and the ocean is clear, so from the shore the whole hull showed through the water over bright sand
 * and the yacht looked like it floated on top. A soft dark tint just under the surface over the berth reads as a
 * dredged, deeper basin and lets the hull sink into it. Returns the material and geometry to dispose.
 */
export function berthShade(root, at, heading, sea) {
  const tex = canvasTex(256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
  const mat = new THREE.MeshBasicMaterial({
    color: 0x06222c,
    alphaMap: tex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  // stretched along the hull (yacht frame +z), a little wider than the beam
  const geo = new THREE.PlaneGeometry(14, 34);
  const m = new THREE.Mesh(geo, mat);
  m.rotation.order = 'YXZ';
  m.rotation.y = heading;
  m.rotation.x = -Math.PI / 2;
  m.position.set(at.x, sea - 0.08, at.z);
  m.renderOrder = 1;
  root.add(m);
  return {
    dispose() {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

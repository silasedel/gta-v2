// Jewelry for Mari's errand (story3.necklace): the three necklaces Coral Coast Jewelers shows in its counter, each in a
// solid and a plated finish, built from curves (a chain is a tube along a hanging curve, pearls are beads along it, the
// pendants are turned / faceted shapes), and the little gift box it leaves the shop in. The user's library has no
// jewelry (REQUESTS: a necklace set would replace these).
//
//   makeNecklace('pearl' | 'emerald' | 'shell', { solid: true }) -> THREE.Group (about 0.2 m across, hangs from y 0)
//   makeGiftBox() -> THREE.Group (the closed box with a ribbon; .userData.lid to open it)
import * as THREE from 'three';

export const NECKLACES = {
  pearl: {
    label: 'Freshwater pearl strand',
    hint: 'Classic. She’d wear it every day.',
    price: { solid: 1850, plated: 260 },
  },
  emerald: {
    label: 'Emerald drop pendant',
    hint: 'The one that stops a room.',
    price: { solid: 6400, plated: 480 },
  },
  shell: {
    label: 'Sand-dollar charm on a fine chain',
    hint: 'Very Keys. Very her.',
    price: { solid: 980, plated: 90 },
  },
};

function metalMat(solid) {
  return new THREE.MeshStandardMaterial({
    color: solid ? 0xe8c46a : 0xd9b867,
    roughness: solid ? 0.18 : 0.32,
    metalness: 1,
    envMapIntensity: 1.6,
  });
}

// the hanging chain: a U through the back of the neck (y 0) down to the pendant point
function chainCurve(depth = 0.16, width = 0.11) {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = Math.PI * t;
    pts.push(
      new THREE.Vector3(
        -Math.cos(a) * width,
        -Math.sin(a) * depth,
        Math.sin(a) * 0.02,
      ),
    );
  }
  return new THREE.CatmullRomCurve3(pts);
}

export function makeNecklace(kind, o = {}) {
  const solid = o.solid !== false;
  const g = new THREE.Group();
  g.name = 'story3:necklace:' + kind;
  const metal = metalMat(solid);
  const curve = chainCurve();
  if (kind === 'pearl') {
    const pearl = new THREE.MeshStandardMaterial({
      color: solid ? 0xf6efe4 : 0xf2f0ea,
      roughness: solid ? 0.12 : 0.3,
      metalness: solid ? 0.15 : 0.05,
      envMapIntensity: 1.4,
    });
    const bead = new THREE.SphereGeometry(0.0055, 12, 8);
    const n = 46;
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n);
      const m = new THREE.Mesh(bead, pearl);
      m.position.copy(p);
      g.add(m);
    }
    const clasp = new THREE.Mesh(
      new THREE.TorusGeometry(0.006, 0.0014, 6, 14),
      metal,
    );
    clasp.position.copy(curve.getPointAt(0));
    g.add(clasp);
  } else {
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(curve, 64, 0.0011, 5, false),
        metal,
      ),
    );
    const tip = curve.getPointAt(0.5);
    if (kind === 'emerald') {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.011, 0),
        new THREE.MeshPhysicalMaterial({
          color: solid ? 0x0f8a4a : 0x2aa86a,
          roughness: 0.05,
          metalness: 0,
          transmission: solid ? 0.5 : 0.2,
          thickness: 0.01,
          ior: 1.58,
          envMapIntensity: 2,
        }),
      );
      gem.scale.set(0.8, 1.35, 0.55);
      gem.position.set(tip.x, tip.y - 0.017, tip.z + 0.002);
      g.add(gem);
      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.0095, 0.0013, 6, 20),
        metal,
      );
      bezel.scale.set(0.85, 1.35, 1);
      bezel.position.copy(gem.position);
      g.add(bezel);
      const bail = new THREE.Mesh(
        new THREE.TorusGeometry(0.003, 0.0009, 6, 12),
        metal,
      );
      bail.position.set(tip.x, tip.y - 0.003, tip.z);
      g.add(bail);
    } else {
      // a sand dollar: a flat turned disc with the five-petal mark pressed in
      const disc = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0, 0.0016),
            new THREE.Vector2(0.008, 0.0014),
            new THREE.Vector2(0.0125, 0.0006),
            new THREE.Vector2(0.013, -0.0006),
            new THREE.Vector2(0, -0.0012),
          ],
          28,
        ),
        metal,
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.set(tip.x, tip.y - 0.016, tip.z + 0.002);
      g.add(disc);
      const petal = new THREE.MeshStandardMaterial({
        color: 0x8a6a2a,
        roughness: 0.5,
        metalness: 0.7,
      });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), petal);
        m.scale.set(0.45, 1, 0.3);
        m.position.set(
          disc.position.x + Math.sin(a) * 0.0045,
          disc.position.y + Math.cos(a) * 0.0045,
          disc.position.z + 0.0015,
        );
        m.rotation.z = -a;
        g.add(m);
      }
    }
  }
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  return g;
}

// the gift box: dark teal leatherette with a gold ribbon, the lid hinged at the back (userData.lid.rotation.x opens it)
export function makeGiftBox() {
  const g = new THREE.Group();
  g.name = 'story3:giftBox';
  const shell = new THREE.MeshStandardMaterial({
    color: 0x0f4a4f,
    roughness: 0.55,
  });
  const satin = new THREE.MeshStandardMaterial({
    color: 0xf1ead8,
    roughness: 0.6,
  });
  const ribbon = new THREE.MeshStandardMaterial({
    color: 0xd7b061,
    roughness: 0.35,
    metalness: 0.4,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.11), shell);
  base.position.y = 0.016;
  g.add(base);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.002, 0.1), satin);
  inner.position.y = 0.0325;
  g.add(inner);
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.032, -0.055);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.018, 0.114), shell);
  lid.position.set(0, 0.009, 0.055);
  hinge.add(lid);
  for (const [w, d] of [
    [0.116, 0.012],
    [0.012, 0.116],
  ]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0195, d), ribbon);
    band.position.set(0, 0.009, 0.055);
    hinge.add(band);
  }
  const bow = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.012, 0.003, 32, 6, 2, 3),
    ribbon,
  );
  bow.position.set(0, 0.022, 0.055);
  bow.scale.set(1, 0.45, 1);
  hinge.add(bow);
  g.add(hinge);
  g.userData.lid = hinge;
  return g;
}

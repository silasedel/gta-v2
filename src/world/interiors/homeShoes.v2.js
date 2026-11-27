// The shoe shelf at Nico's house (BIG_UPDATE_PLAN §6c "safe houses: change clothes and store items"; audit item 6: "a
// shelf at home for bought or stolen shoes"). A small version of the shoe store's rack (the user's rustic wood-and-metal
// shelf, Models/Shelves/Shelf 3) stands next to the clothes rack in the bedroom; every pair you own sits on it (the pair
// you wear leaves a gap), and E there opens the shoe shelf menu to change shoes. Placed from game.nicoHouse.anchors, so
// the house file is untouched.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { openShopMenu } from './shopMenu.js';
import { sneakerPair } from './items/sneaker.js';
import { shoeColors } from './counters.js';

export const order = 130;
const RACK = new URL('./models/shoe_rack.glb', import.meta.url).href;
const SCALE = 0.42; // the 2.17 m store rack -> a 0.91 m home shelf
const BOARDS = [0.31, 0.68, 1.03, 1.39, 1.75].map((y) => y * SCALE);

export async function initV2(game) {
  const P = game.player;
  let shelf = null;
  let helpOn = false;

  // where: between the clothes rack and the floor fan, backed against the same wall (the wardrobe anchor stands 0.9 m in front of the rack)
  function placeFrom(a) {
    const f = new THREE.Vector3(Math.sin(a.heading), 0, Math.cos(a.heading));
    const along = new THREE.Vector3(f.z, 0, -f.x);
    const rack = a.pos.clone().addScaledVector(f, -0.9);
    return {
      pos: rack.addScaledVector(along, 0.6).addScaledVector(f, -0.12),
      ry: Math.atan2(f.x, f.z),
    };
  }
  async function build() {
    const a = game.nicoHouse?.anchors?.wardrobe;
    if (!a || shelf) return;
    const at = placeFrom(a);
    const root = new THREE.Group();
    root.name = 'home-shoe-shelf';
    root.position.copy(at.pos);
    root.rotation.y = at.ry;
    game.scene.add(root);
    shelf = { root, at, shoes: new THREE.Group() };
    root.add(shelf.shoes);
    try {
      const g = (await new GLTFLoader().loadAsync(RACK)).scene;
      g.scale.setScalar(SCALE);
      g.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      root.add(g);
    } catch (e) {
      console.warn('[homeShoes] rack model', e);
    }
    fill();
  }
  // one pair per owned shoe piece except the pair on your feet, three to a board from the second board up
  function fill() {
    if (!shelf || !game.wardrobe?.list) return;
    for (const c of [...shelf.shoes.children]) shelf.shoes.remove(c);
    const pieces = new Map((game.wardrobe.catalog || []).map((p) => [p.id, p]));
    const wearing = game.wardrobe.current?.().shoes;
    const owned = game.wardrobe
      .list('shoes', { ownedOnly: true })
      .filter((p) => p.id !== wearing);
    owned.slice(0, 12).forEach((p, i) => {
      const board = BOARDS[1 + Math.floor(i / 3)];
      const col = i % 3;
      const pair = sneakerPair(shoeColors(pieces.get(p.id)));
      pair.scale.setScalar(0.92);
      // toes out of the shelf (+z), heel at the back
      pair.rotation.y = -Math.PI / 2;
      pair.position.set(-0.28 + col * 0.28, board + 0.004, 0.0);
      shelf.shoes.add(pair);
    });
  }
  function openShelf() {
    const W = game.wardrobe;
    if (!W?.list || game.ui?.shopOpen) return;
    const pieces = new Map((W.catalog || []).map((p) => [p.id, p]));
    const items = () => {
      const cur = W.current?.().shoes;
      return W.list('shoes', { ownedOnly: true }).map((p) => ({
        id: p.id,
        name: p.name,
        owned: true,
        equipped: cur === p.id,
        action: cur === p.id ? 'Wearing' : 'Wear',
        desc: 'Your shoes. Buy more at the shoe store on Flagler Street.',
        preview: async () => sneakerPair(shoeColors(pieces.get(p.id))),
      }));
    };
    const cats = [{ id: 'shoes', name: 'Shoes', items: items() }];
    openShopMenu(game, {
      title: 'Shoe shelf',
      subtitle: "Nico's house",
      accent: '#6b4a2e',
      categories: cats,
      onBuy(item) {
        W.wear(item.id);
        cats[0].items = items();
        fill();
        return { ok: true, msg: `Wearing: ${item.name}` };
      },
      onClose: fill,
    });
  }
  // the floor safe's hatch is beside the shelf: whichever is nearer owns the E prompt (and the key)
  function safeCloser(d) {
    const it = game.nicoHouse?.house?.interact?.find(
      (i) => i.id === 'floorSafe' && i.enabled !== false,
    );
    const p = it?.anchor?.();
    return !!p && P.position.distanceTo(p) < d;
  }
  game.updaters?.push(() => {
    if (!shelf) {
      if (game.nicoHouse?.anchors?.wardrobe) build();
      return;
    }
    const d = P.position.distanceTo(shelf.at.pos);
    const near =
      d < 1.4 &&
      Math.abs(P.position.y - shelf.at.pos.y) < 1.5 &&
      !P.state?.inVehicle &&
      !safeCloser(d);
    if (near && !game.ui?.shopOpen) {
      // world prompt on the shelf, re-sent every frame (the HUD's help line is shared)
      const sp = shelf.at.pos;
      game.hud?.help?.('E  Shoe shelf (change shoes)', {
        x: sp.x,
        y: sp.y + 1.0,
        z: sp.z,
      });
      helpOn = true;
      if (game.input?.pressed?.('KeyE')) openShelf();
    } else if (helpOn) {
      helpOn = false;
      game.hud?.help?.(null);
    }
  });
  game.on?.('outfit:changed', () => fill());
  game.homeShoes = {
    open: openShelf,
    get shelf() {
      return shelf;
    },
  };
}

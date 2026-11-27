// Southline — Mari, the second protagonist (the user's Tripo model, Nov 19). Built by tools/v2/player/build_mari.sh onto
// Nico's Mixamo-named skeleton, so every clip, the seat solver, hand / foot IK and the ragdoll work on her unchanged.
// Her name lives only in MARI.name (the user may rename her). Switching, the save slice and the follower are in
// ../characters.v2.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { addJiggle, JIGGLE_DIST } from './jiggle.js';
import { createShoulderCorrective } from './shoulders.js';
import { addHairDetail } from './hair.js';
import { loadHeroAlbedo, loadHeroMap } from '../nicoTripo/index.js';

// The scan's rig left ~100 vertices of a lock by her left ear on 'neutral_bone', a bone outside the skeleton's hips
// chain that no clip moves: whenever her body leaves the rest height (sitting) that lock stretched into a straight rod
// up to where her head would be standing. Those weights belong to the head.
function fixStrayWeights(character) {
  character.root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.skeleton) return;
    const bones = m.skeleton.bones;
    const stray = bones.findIndex((b) => /neutral_bone/i.test(b.name));
    // 'mixamorigHead' (also 'mixamorig:Head' / 'Head'), not HeadTop_End
    const head = bones.findIndex((b) => /Head$/.test(b.name));
    if (stray < 0 || head < 0 || stray === head) return;
    const si = m.geometry.attributes.skinIndex;
    let n = 0;
    for (let v = 0; v < si.count; v++) {
      for (let k = 0; k < si.itemSize; k++) {
        if (si.getComponent(v, k) === stray) {
          si.setComponent(v, k, head);
          n++;
        }
      }
    }
    if (n) si.needsUpdate = true;
  });
}

// the near-camera extras on her material: strand detail in the hair (hair.js), then the jiggle (jiggle.js)
async function addNearDetail(character, o) {
  try {
    fixStrayWeights(character);
    addHairDetail(character, o);
  } catch (e) {
    console.warn('[mari] hair detail', e);
  }
  return addJiggle(character, o);
}

export const MARI = {
  id: 'mari',
  name: 'Mari',
  // phone contact line under her name
  role: 'Partner',
  // Her start: her small apartment above the dive shop on the Overseas Highway in Key Largo (storefront 'scuba_diving'
  // at -1170, 5469, door facing the highway), about 330 m up the island from Nico's house and 380 m from the marina
  // where the story crew works. She stands on the sidewalk 7 m out from the shop's door point (the storefront point
  // itself is inside the walk-in shop), facing the street.
  // Also where she goes back to when a new game starts.
  home: { x: -1164.4, z: 5472.8, heading: 0.93, place: 'Key Largo dive shop' },
};

const DIR = '/assets/characters/mari/';
let ASSETS = null;

function loadWebp(file, srgb) {
  return new THREE.TextureLoader().loadAsync(DIR + file).then((t) => {
    t.flipY = false; // glTF UV convention (the GLB comes from Blender's glTF exporter)
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    return t;
  });
}
// the compressed .ktx2 map when there is one (Nov 25, see HERO_KTX2 in ../nicoTripo/index.js), else the WebP file
function loadTex(file, srgb) {
  return loadHeroMap(DIR, file, srgb, loadWebp);
}

// GLB + meta + hero textures (4K albedo, normal, matte roughness). No wardrobe region mask: her outfit is the baked one.
export function preloadMari() {
  if (ASSETS) return ASSETS;
  ASSETS = (async () => {
    const [gltf, meta, map, normalMap, orm] = await Promise.all([
      new GLTFLoader().loadAsync(DIR + 'mari.glb'),
      fetch(DIR + 'mari.json').then((r) => r.json()),
      loadHeroAlbedo(loadTex),
      loadTex('normal.webp', false),
      loadTex('orm.webp', false),
    ]);
    return {
      gltf,
      meta,
      tex: { map, normalMap, orm, mask: null },
      // her idle arms hang closer than Nico's (0.36): narrower lats. Nov 21 (user: "her shoulders are a little too
      // low ... you made them dip way too much"): clavicles raised from 0.1 to 0.27 rad (collarbones level to a few
      // degrees up, neck-to-shoulder slope 20 -> 13 degrees, the same as the women of the crowd), the upper arms a
      // touch further out (0.17 -> 0.3) so the deltoids no longer sit pressed down against her sides, and the
      // clavicles no longer pulled back (0.1 -> 0.02): that squeezed the back of the armpits into a dark crease
      pose: {
        // Nov 22 (user: "why is Mari standing weird?"): 0.3 held her arms out from her sides like a bodybuilder at rest
        armOut: 0.2,
        shoulderLift: 0.27,
        shoulderBack: 0.02,
        shoulderWide: 1.03,
        fingerCurl: 0,
        // Nov 22 (user: "when she's just walking her arms are way too wide and rounded out ... bent in the middle
        // weirdly"): the walk / run clips held her upper arms 28 - 40 degrees out with the elbows bowed sideways.
        // The arms-in layer (nico/pose.js armsIn) keeps them within 10 degrees of her sides, elbows pointing back,
        // hands clear of her thighs.
        armsIn: { maxOut: 10, elbowBack: 0.8, handClear: 0.1 },
      },
      // gun hold extras (gunHold.js). Her hands have finger bones since the Nov 21 rebuild (rig_nico.py mitten
      // fallback: four chains across her fused fingers), so the shared fitted grip curls them around the gun and the
      // old mitten workarounds (hand-axis roll, special grip seats) are gone; the stance stays for her armpits.
      hands: {
        // her four fingers are one fused block: they curl together (the index wraps the grip with the others)
        fused: true,
        // grip seats in her hand frame, on top of the shared ones (gunHold.js gripFor): [along the hand, out of the
        // palm, toward the index side, pitch] (m, rad). Nov 25 (user: "she's holding the gun really, really weird"):
        // the shared seat put the grip's axis 2 cm inside her palm (her fused finger block is about 4.5 cm thick, the
        // bone line runs through its middle), so the block clawed shut through the gun. The grip now lies on the
        // palm's skin, a centimeter nearer her knuckles so the block wraps its front strap.
        grip: {
          pistol: [0.01, 0.019, 0, 0],
          long: [0.01, 0.019, 0, 0],
          melee: [0, 0.019, 0, 0],
        },
        // handgun stance (gunHold.js pistolStance): elbows down and the gun a little further out, so the upper arm
        // no longer crosses the chest level with the shoulder and fold the back of the armpit (Nov 21)
        stance: {
          inward: 0.13,
          drop: 0.11,
          reach: 0.48,
          poleDown: 1.1,
          poleOut: 0.12,
          supportDown: 1.1,
          longSupportDown: 1.3,
          longSupportIn: 0.45,
        },
      },
      // arms-down shoulder shapes (shoulders.js), hooked in by decorateHero
      corrective: createShoulderCorrective,
      // soft-tissue / ponytail secondary motion (jiggle.js), hooked in by decorateHero
      jiggle: {
        add: addNearDetail,
        albedoUrl: DIR + 'albedo_1k.webp',
        dist: JIGGLE_DIST,
        // a little above the women of the crowd: the player is seen up close all game (user, Nov 21: "I don't see
        // any jiggle physics on her at all")
        strength: 1.25,
      },
    };
  })();
  // a failed fetch is not cached: the next load tries again (characters.v2.js retries)
  ASSETS.catch(() => {
    ASSETS = null;
  });
  return ASSETS;
}

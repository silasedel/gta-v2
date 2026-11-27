// Nico's kneel at the floor safe (lead review, Nov 21): the captured Quaternius 'Fixing_Kneeling' take (one knee down,
// hands working in front of him at floor level; tools/v2/library/bake_kneel.mjs -> floorSafeKneel.data.js), bound to
// the player's own rig at run time and laid over his animation as one more mixer action. The procedural 'kneel' idle
// style read as a bent, half-T-posed stand on the scanned Nico.
//   const k = kneelLayer(character); k.set(true | false); k.update(dt)   (fades in / out over BLEND seconds)
// The other actions keep their own weights (the safe holds him in the 'kneel' idle style, so locomotion and the idle
// are already faded out); the mixer averages by weight, so this action's weight is chosen for the wanted share.
import * as THREE from 'three';
import { canonicalClips, makeFrames, bindClip } from '../../npc/arch/anim.js';
import { KNEEL_TAKE } from './floorSafeKneel.data.js';

export const KNEEL_BLEND = 0.3; // s, in and out

let canon = null;
// the baked take in the canonical key form bindClip reads (as anim.js mocapKeys builds it), relaxed hands from the
// captured crouch idle (the bake leaves fingers out)
function canonicalKneel() {
  if (canon) return canon;
  const M = KNEEL_TAKE.ual_fix_kneel;
  const hands = {};
  try {
    const b0 = canonicalClips().crouch_idle?.keys?.[0]?.b || {};
    for (const n in b0)
      if (/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(n)) hands[n] = b0[n];
  } catch (e) {
    /* fingers stay in their rest pose */
  }
  const nb = M.bones.length;
  const keys = [];
  for (let i = 0; i < M.t.length; i++) {
    const b = { ...hands };
    let hipsRot = null;
    for (let bi = 0; bi < nb; bi++) {
      const j = (i * nb + bi) * 4;
      const ops = [['q', [M.q[j], M.q[j + 1], M.q[j + 2], M.q[j + 3]]]];
      if (M.bones[bi] === 'Hips') hipsRot = ops;
      else b[M.bones[bi]] = ops;
    }
    keys.push({
      t: M.t[i],
      b,
      hips: [M.hips[i * 3], M.hips[i * 3 + 1], M.hips[i * 3 + 2]],
      hipsRot,
    });
  }
  canon = { name: 'floorSafeKneel', dur: M.dur, keys, ground: false };
  return canon;
}

// bind to this character: its bones are put in their rest (T) pose for the frames, then given back
function bindKneel(character) {
  const c = canonicalKneel();
  const names = new Set(Object.keys(c.keys[0].b).concat(['Hips']));
  const bones = {};
  for (const n of names) {
    const b = character.getBone?.(n);
    if (b && character.getRest?.(n)) bones[n] = b;
  }
  if (!bones.Hips) return null;
  const saved = [];
  for (const n in bones) {
    const b = bones[n];
    const r = character.getRest(n);
    saved.push([b, b.quaternion.clone(), b.position.clone()]);
    b.quaternion.copy(r.q);
    b.position.copy(r.p);
  }
  let clip = null;
  try {
    const root = character.model || character.root;
    root.updateMatrixWorld(true);
    const feet = character.root.getWorldPosition(new THREE.Vector3()).y;
    const hipH = bones.Hips.getWorldPosition(new THREE.Vector3()).y - feet;
    const rig = { bones, root };
    clip = bindClip(rig, makeFrames(rig), c, hipH);
  } finally {
    for (const [b, q, p] of saved) {
      b.quaternion.copy(q);
      b.position.copy(p);
    }
    (character.model || character.root).updateMatrixWorld(true);
  }
  return clip;
}

const layers = new WeakMap();
export function kneelLayer(character) {
  if (!character?.mixer) return null;
  if (layers.has(character)) return layers.get(character);
  let L = null;
  try {
    const clip = bindKneel(character);
    if (clip) {
      const action = character.mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.timeScale = 0; // time is driven here (the character model sets its own actions' times by hand)
      action.setEffectiveWeight(0);
      action.play();
      let f = 0;
      let target = 0;
      L = {
        action,
        set(on) {
          target = on ? 1 : 0;
          // start the take a little in, where the knee is already down and the hands are at work
          if (on && f === 0) action.time = clip.duration * 0.12;
        },
        cut() {
          target = 0;
          f = 0;
          action.setEffectiveWeight(0);
        },
        get share() {
          return f;
        },
        update(dt) {
          const step = dt / KNEEL_BLEND;
          f =
            target > f
              ? Math.min(target, f + step)
              : Math.max(target, f - step);
          const e = f * f * (3 - 2 * f);
          // the other actions sum to about 1: weight w gives this take the share w / (1 + w)
          action.setEffectiveWeight(e >= 0.995 ? 200 : e / (1 - e));
          if (f > 0) action.time = (action.time + dt) % clip.duration;
        },
      };
    }
  } catch (e) {
    console.warn('[floorSafe] kneel bind failed', e);
  }
  layers.set(character, L);
  return L;
}

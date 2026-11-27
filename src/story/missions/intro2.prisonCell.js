// Intro v2, step 2a (storyboard panel 2, PRISON CELL): playable as Mari in her cell. Talk to the cellmate, Dolores; a guard
// opens the cell door and calls her out for the counselor. Ends when she steps out into the corridor (intro2.prisonWalk
// follows). The set: src/story/sets/prison.js.
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import { PRISON, prisonSpot } from '../sets/prison.js';
import {
  CAST2,
  CELLMATE,
  GUARD,
  MARI_NUMBER,
  enterPrison,
  loadPeople,
  playAsMari,
  prisonActor,
  castActor,
  leavePrisonOnQuit,
} from './lib/intro2Prison.js';

const C = PRISON.cell;
const S = PRISON.site;
// set frame -> world array for cutscene cameras
const W = (x, y, z) => [S.x + x, S.y + y, S.z + z];
// inside the cell (Nov 20: the cell grew to four beds, all along the east wall; Dolores sits on the back lower bunk):
// the shots were framed for her old place on the west wall, mirrored about her to the new one
const Wc = (x, y, z) => W(4.6 - x, y, z + 1.15);

// where Mari stands while they talk: a step from the bunk, facing Dolores
const TALK_SPOT = { x: 2.5, z: 4.75, heading: 1.12 };
const OUTSIDE = { x: 2.4, z: 0.55 };

// ---------------------------------------------------------------- the two on the east bunks
// Keisha on the front lower bunk, Rosa on the back upper one, lying on their backs and talking low while Mari is up.
// Their lines run as quiet subtitles.
const BUNKMATES = ['Keisha', 'Rosa'];
const CHATTER = [
  [0, 'You hear the yard’s shut again?'],
  [1, 'Heard. Rain or a fight?'],
  [0, 'Both, probably.'],
  [1, 'Wake me up for chow.'],
  [0, 'You were never asleep.'],
  [1, 'Mm. My sister’s coming Sunday. Bringing the baby.'],
  [0, 'Bet he’s big now.'],
  [1, 'Walking. She sent a picture. He walks like my dad.'],
  [0, 'Poor kid.'],
  [1, 'Shh. Count’s coming.'],
];
// Lying on their backs, arms folded on the chest, one knee up, heads on the pillows: the standing 'cross_arms' pose
// laid down a quarter turn about the hips' axis and settled from the rig every frame (restPose) (the crowd's only lying clip is the face-down beach one, which read as a
// contorted body rolled over). The root is at the feet; the back sits 12 cm under it, so the root stands this far
// over the bunk's base for the back to rest on the mattress (top 0.43 m).
const LIE_ROOT_Y = 0.55;
const LIE_POSE = 'cross_arms';
// Nov 21 pm (animation round): the captured lying take with a hand behind the head ('lie_back_head', anim.js, CMU
// motion capture) is already on its back, head toward -z at heading 0, its root at the hips; the root then stands on
// the mattress top, this far from the feet toward the head. '?bunkclip=0' = the laid-down cross-arms pose above.
const BUNK_CLIP = !/[?&]bunkclip=0\b/.test(globalThis.location?.search || '');
const LIE_CLIP = 'lie_back_head';
const LIE_CLIP_Y = 0.4; // (the hips bone ~11 cm over the mattress top at 0.42: the back on the bedding)
const LIE_CLIP_HIPS = 0.92;

function bunkmates(ctx) {
  const S = PRISON.site;
  C.lying.forEach((b, i) => {
    const at = BUNK_CLIP
      ? {
          x: S.x + b.x - Math.sin(b.heading) * LIE_CLIP_HIPS,
          y: S.y + b.y + LIE_CLIP_Y,
          z: S.z + b.z - Math.cos(b.heading) * LIE_CLIP_HIPS,
          heading: b.heading,
        }
      : {
          x: S.x + b.x,
          y: S.y + b.y + LIE_ROOT_Y,
          z: S.z + b.z,
          heading: b.heading,
        };
    onBack(
      castActor(ctx, 'bunk' + i, b.person, at, BUNK_CLIP ? LIE_CLIP : LIE_POSE),
    );
  });
  ctx.data.chat = { i: 0, t: 2.5, speaker: -1 };
  restPose(ctx);
}

// ---------------------------------------------------------------- the lying pose, settled from the rig
// Laid down, the standing cross-arms pose keeps its breathing (the clip still plays: the chest rises and falls) but
// its legs were two straight posts. Every frame, after the clip has posed them (this updater runs after the crowd's),
// the bones are turned in world space, whatever the rig's local axes:
//   - one knee bent up, the foot flat on the mattress (the thigh turned up off the body line, the shin back down);
//   - the head rolled toward the room, more while she talks, easing back between lines.
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

// The clip does not write every bone every frame (the cross-arms pose leaves the legs alone), so each bone's pose
// before our turn is kept: when the bone still holds what we wrote last frame, that kept pose is put back first
// (else the turn would pile up frame after frame); when the clip wrote it anew, the new pose is kept instead.
const restQ = new WeakMap();
function basePose(bone) {
  let r = restQ.get(bone);
  if (!r) {
    r = {
      base: bone.quaternion.clone(),
      wrote: new THREE.Quaternion(2, 2, 2, 2),
    };
    restQ.set(bone, r);
  } else if (bone.quaternion.equals(r.wrote)) {
    bone.quaternion.copy(r.base);
  } else {
    r.base.copy(bone.quaternion);
  }
  return r;
}

// turn a bone by a world-space rotation (axis, angle) on top of its pose from the clip
function turnBone(bone, axis, angle) {
  if (!bone?.parent) return;
  const r = basePose(bone);
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_qp);
  _qa.setFromAxisAngle(axis, angle);
  // local' = parent^-1 * delta * parent * local
  _qb.copy(_qp).invert().multiply(_qa).multiply(_qp);
  bone.quaternion.premultiply(_qb);
  r.wrote.copy(bone.quaternion);
  bone.updateWorldMatrix(false, true);
}

function bonesOf(a) {
  if (a.restBones) return a.restBones;
  const B = {};
  a.root.traverse((o) => {
    if (!o.isBone) return;
    const n = o.name.replace(/^mixamorig:?/, '');
    if (/^(LeftUpLeg|LeftLeg|LeftFoot|Head|Neck|Hips)$/.test(n)) B[n] = o;
  });
  a.restBones = B.LeftUpLeg && B.LeftLeg && B.Head && B.Hips ? B : null;
  return a.restBones;
}

function restPose(ctx) {
  const game = ctx.game;
  const st = { head: [0, 0] };
  ctx.data.rest = st;
  const tick = function cellmatesRest(dt) {
    [ctx.h.bunk0, ctx.h.bunk1].forEach((a, i) => {
      if (!a?.root || a.removed) return;
      const B = bonesOf(a);
      if (!B) return;
      a.root.updateWorldMatrix(true, true);
      // the body line (feet -> head) and the axis across the hips
      B.Head.getWorldPosition(_v1);
      B.Hips.getWorldPosition(_v2);
      const toHead = _v1.sub(_v2).normalize();
      const across = new THREE.Vector3().crossVectors(toHead, _up).normalize();
      // knee up: the thigh off the body line toward the ceiling, the shin back down to the mattress
      const knee = i === 0 ? 0.62 : 0.5;
      // (turning the hips -> feet line about `across` by a negative angle lifts it toward the ceiling)
      // (the captured lying take has its knees up already)
      if (!BUNK_CLIP) {
        turnBone(B.LeftUpLeg, across, -knee);
        turnBone(B.LeftLeg, across, knee * 1.9);
        if (B.LeftFoot) turnBone(B.LeftFoot, across, -knee * 0.9);
      }
      // the head rolls about the body line toward the room (-x: the wall is at +x), more while she speaks
      const want = st.speaker === i ? 0.55 : st.speaker >= 0 ? 0.3 : 0.12;
      st.head[i] += (want - st.head[i]) * Math.min(1, dt * 2.5);
      const roll = toHead.clone();
      const sign =
        -Math.sign(new THREE.Vector3().crossVectors(roll, _up).x) || -1;
      turnBone(B.Head, roll, st.head[i] * sign);
    });
  };
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const k = game.updaters.indexOf(tick);
    if (k >= 0) game.updaters.splice(k, 1);
  });
}

// on their backs (see LIE_ROOT_Y): head toward -z for heading 0, toward +z for heading PI; kept every frame, a
// stand-in swapped for the real person comes in upright
function onBack(a) {
  if (!a?.root) return;
  const r = a.root.rotation;
  // the captured lying take lies down by itself
  const want = BUNK_CLIP ? 0 : Math.abs(r.y) < 1 ? -Math.PI / 2 : Math.PI / 2;
  if (r.x !== want) r.x = want;
  if (r.z !== 0) r.z = 0;
  a.lookAt = null;
}

function chatter(ctx, dt) {
  const st = ctx.data.chat;
  const A = [ctx.h.bunk0, ctx.h.bunk1];
  onBack(A[0]);
  onBack(A[1]);
  if (!st || !A[0] || !A[1]) return;
  st.t -= dt;
  if (st.t > 0) return;
  const [who, text] = CHATTER[st.i % CHATTER.length];
  st.i++;
  ctx.say(BUNKMATES[who], text, 2600);
  if (ctx.data.rest) {
    ctx.data.rest.speaker = who;
    clearTimeout(ctx.data.rest.quiet);
    ctx.data.rest.quiet = setTimeout(() => {
      ctx.data.rest.speaker = -1;
    }, 2600);
  }
  st.t = 3.2 + Math.random() * 2.2;
}

function talkCutscene(ctx) {
  const door = ctx.data.set?.cellDoor;
  return {
    id: 'prisonCell.dolores',
    player: { at: prisonSpot(TALK_SPOT) },
    shots: [
      // panel 2: over Mari's back into the cell, Dolores on the lower bunk, the barred window high up
      {
        dur: 5.2,
        mm: 30,
        from: { pos: Wc(2.78, 1.62, 2.95), look: Wc(1.0, 1.25, 4.7) },
        to: { pos: Wc(2.7, 1.6, 3.05) },
        focus: Wc(0.98, 1.12, 4.12),
        aperture: 1.4,
      },
      // Dolores, close, from Mari's side
      {
        dur: 6.4,
        mm: 55,
        from: { pos: Wc(1.85, 1.4, 3.72), look: Wc(0.98, 1.12, 4.12) },
        focus: Wc(0.98, 1.12, 4.12),
        aperture: 2.2,
      },
      // reverse: past Dolores' shoulder onto Mari
      {
        dur: 5.6,
        mm: 45,
        from: { pos: Wc(1.02, 1.32, 4.62), look: Wc(2.1, 1.55, 3.6) },
        focus: Wc(2.1, 1.55, 3.6),
        aperture: 2.2,
      },
      // the door, past Mari's shoulder: the steel door swings open, the officer stands there
      {
        dur: 7.2,
        mm: 35,
        from: { pos: Wc(1.35, 1.6, 4.6), look: W(2.4, 1.4, 1.5) },
        to: { pos: Wc(1.45, 1.58, 4.4) },
        focus: W(2.4, 1.4, 1.2),
        aperture: 1.2,
      },
    ],
    lines: [
      { at: 0.6, who: CELLMATE, text: 'You’re pacing again.', ms: 2000 },
      { at: 2.7, who: 'Mari', text: 'Couldn’t sleep.', ms: 1800 },
      {
        at: 5.4,
        who: CELLMATE,
        text: 'Big day. Counselor’s seeing people for the board.',
        ms: 2900,
      },
      {
        at: 8.5,
        who: 'Mari',
        text: 'She’ll want the robbery again. Every detail.',
        ms: 2800,
      },
      {
        at: 11.6,
        who: CELLMATE,
        text: 'Then give it to her. Sorry, learned my lesson, got a plan.',
        ms: 3300,
      },
      { at: 15.2, who: 'Mari', text: 'And if I don’t have a plan?', ms: 2200 },
      {
        at: 17.1,
        who: CELLMATE,
        text: 'Baby, nobody does. You just say it like you mean it.',
        ms: 2900,
      },
      { at: 20.0, who: GUARD, text: `${MARI_NUMBER}. On your feet.`, ms: 2300 },
      {
        at: 22.3,
        who: GUARD,
        text: 'Counselor’s waiting. Let’s go.',
        ms: 2100,
      },
    ],
    events: [
      // the officer walks up while she talks; the door swings open on his call
      {
        at: 17.4,
        always: true,
        run: () => {
          if (!ctx.h.guard) {
            prisonActor(ctx, 'guard', CAST2.guard, C.guardDoor, 'idle');
          }
        },
      },
      { at: 19.7, run: () => door?.animate(1, 1.6) },
    ],
    onEnd() {
      door?.set(1);
      if (!ctx.h.guard)
        prisonActor(ctx, 'guard', CAST2.guard, C.guardDoor, 'idle');
    },
  };
}

export default defineMission({
  id: 'intro2.prisonCell',
  title: 'Count Time',
  giver: 'Mari',
  intro: true,
  async setup(ctx) {
    leavePrisonOnQuit(ctx.game, [
      'intro2.prisonCell',
      'intro2.prisonWalk',
      'intro2.counselor1',
    ]);
    await loadPeople([
      CAST2.cellmate,
      CAST2.guard,
      ...C.lying.map((b) => b.person),
    ]);
    await playAsMari(ctx);
    const set = await enterPrison(ctx, C.mariStart);
    set.cellDoor?.set(0);
    set.officeDoor?.set(0);
    prisonActor(ctx, 'cellmate', CAST2.cellmate, C.cellmate, 'sit');
    bunkmates(ctx);
  },
  steps: [
    {
      // GTA style: walk up to her and they talk (her name floats over her head until then)
      id: 'talk',
      text: `Walk over to ${CELLMATE}.`,
      trigger: { talk: { at: 'cellmate', name: CELLMATE, r: 1.7 } },
      onTick: chatter,
    },
    { id: 'dolores', cutscene: talkCutscene },
    {
      id: 'out',
      text: 'Step out of the cell.',
      enter(ctx) {
        const g = ctx.h.guard;
        if (g) g.lookAt = ctx.game.player.position;
        ctx.say(CELLMATE, 'Go on. Don’t keep the lady waiting.', 2600);
      },
      trigger: { reach: { at: prisonSpot(OUTSIDE), r: 1.1 } },
    },
  ],
});

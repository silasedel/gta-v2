// Intro v2, step 3a (storyboard panel 5, PAYDAY LOAN ROBBERY), the flashback Mari tells the counselor: dusk on 21st St,
// Miami Beach. Cutscene: she comes out of Cafe Colada and looks across at MoneyShift Payday Loans. Playable: walk in,
// aim the gun at the cashier behind the glass: he puts his hands up and passes the cash through the deal tray, stack by
// stack, while she keeps him covered; E takes each stack (lib/robberyCash.js). Then a customer grabs her (mash Space),
// she runs out as the police pull up. Then intro2.escape.
// The shop interior is the V2 store type 'payday' (src/world/interiors/types/payday.js), streamed in and out like every
// interior; the cafe is types/robberyCafe.js. Shared bits: ./lib/intro2Robbery.js.
import { defineMission } from '../runner.js';
import { pill } from '../../activities/common.js';
import { findStore, storePoint, SHOP_LOT, FACE } from '../sets/robberyBlock.js';
import {
  poseBones,
  BEAR_HUG,
  HANDS_UP,
  holdInHand,
} from '../sets/robberyFx.js';
import { createHandover, aimingAt, STACKS } from './lib/robberyCash.js';
import { loadMissionProp } from '../props.js';
import { castActor } from './lib/intro2Prison.js';
import {
  CAST3,
  CASHIER,
  CUSTOMER,
  flashbackSetup,
  dressBlock,
  arm,
  giveBag,
  policeCar,
  stepActor,
  spot,
  P,
} from './lib/intro2Robbery.js';

// the payday shop's staging points (store-local, from types/payday.js) as world points
function shopPoint(ctx, name, y = 0) {
  const s = findStore(ctx.game, SHOP_LOT);
  const h = s?.heist;
  if (!s || !h?.[name]) {
    // the interior is not built (should not happen: setup waits for it): fall back to the sidewalk
    return spot('shopDoorOut');
  }
  return storePoint(s, h[name], y);
}

// ---------------------------------------------------------------- cutscenes
// Mari leaves the coffee shop at dusk and looks across 21st St at the payday-loan neon. Frame: her spot on the cafe's
// sidewalk facing the street (right = east, forward = north, toward the payday shop).
function cafeCutscene(ctx) {
  const door = spot('cafeDoor');
  const sign = P(0, 4.2);
  return {
    id: 'robbery.cafe',
    frame: { x: door.x, z: door.z, heading: FACE.north },
    player: { at: [0, 0, 0.7, 0] },
    shots: [
      // across the street, low: the red CAFE awning, the door, Mari stepping out under it
      {
        dur: 5.2,
        mm: 30,
        from: { pos: [-4.5, 1.1, 9.5], look: [0.2, 1.9, -0.8] },
        to: { pos: [-3.6, 1.2, 8.2] },
        focus: 'player',
        aperture: 1.4,
      },
      // her face in the last of the sun (key from the west, the cafe's warm light behind her)
      {
        dur: 4.6,
        mm: 65,
        from: { pos: [1.15, 1.62, 2.9], look: 'player' },
        to: { pos: [0.95, 1.6, 2.6] },
        focus: 'player',
        aperture: 2.6,
        handheld: 0.35,
      },
      // over her shoulder: the payday shop across the street, the neon on
      {
        dur: 5.0,
        mm: 40,
        // (world points: a frame-local array here aimed the camera along the cafe's own glass)
        from: { pos: [0.5, 1.68, -0.25], look: { x: sign.x, z: sign.z } },
        to: { pos: [0.42, 1.66, 0.05] },
        focus: { x: sign.x, z: sign.z },
        aperture: 1.6,
      },
      // close: the decision
      {
        dur: 4.2,
        mm: 90,
        from: { pos: [-0.7, 1.6, 2.45], look: 'player' },
        focus: 'player',
        aperture: 3.2,
        handheld: 0.25,
      },
    ],
    lines: [
      {
        at: 1.2,
        who: 'Mari',
        text: 'Rent was due Monday. Twelve hundred, and the car note on top.',
        ms: 3400,
      },
      {
        at: 5.6,
        who: 'Mari',
        text: 'Eleven dollars in my account. I just spent four on coffee.',
        ms: 3200,
      },
      {
        at: 10.4,
        who: 'Mari',
        text: 'MoneyShift. Three hundred percent interest.',
        ms: 3000,
      },
      {
        at: 13.6,
        who: 'Mari',
        text: 'They rob people every day over there.',
        ms: 2400,
      },
      { at: 16.0, who: 'Mari', text: 'Fair’s fair.', ms: 2000 },
    ],
    // her cafecito in her right hand while she makes up her mind; she drops it in the bin at the end
    setup() {
      if (ctx.data.cup)
        ctx.data.dropCup = holdInHand(
          ctx.game,
          ctx.data.cup,
          [0.02, -0.07, 0.05],
          [0, 0, 1.4],
        );
    },
    onEnd() {
      ctx.data.dropCup?.();
    },
    end: { player: { at: [0, 0, 1.2, 0] } },
  };
}

// She bursts out of the door with the bag; the first patrol car slews in, lights on.
function sirensCutscene(ctx) {
  const out = shopPoint(ctx, 'outside');
  return {
    id: 'robbery.police',
    frame: { x: out.x, z: out.z, heading: FACE.south },
    player: { at: [0, 0, -0.6, 0] },
    shots: [
      {
        dur: 2.6,
        mm: 24,
        from: { pos: [3.6, 0.6, 5.2], look: [0, 1.4, -1.2] },
        to: { pos: [3.2, 0.7, 4.6] },
        focus: 'player',
        aperture: 1.2,
        handheld: 0.7,
      },
      {
        dur: 2.8,
        mm: 45,
        from: { pos: [-1.4, 1.5, 2.8], look: 'vehicle:cop1' },
        focus: 'vehicle:cop1',
        aperture: 1.6,
        handheld: 0.8,
      },
    ],
    lines: [
      { at: 0.4, who: 'Police', text: 'Police! Drop the bag!', ms: 2000 },
      { at: 2.8, who: 'Mari', text: 'Not today.', ms: 1600 },
    ],
    end: { player: { at: [0, 0, 0.2, 0] } },
  };
}

// ---------------------------------------------------------------- playable bits
// dev auto-play: hold the scripted aim and turn the camera (and so the crosshair) onto a point
function aimAt(ctx, p) {
  const { game } = ctx;
  const P0 = game.player;
  game.combatInput = game.combatInput || {
    aim: null,
    fire: null,
    fireOnce: false,
  };
  if (!ctx.data.autoAim) {
    // a quit or fail before the grab must not leave the aim held
    const ci = game.combatInput;
    ctx.track(ci, () => {
      if (ci.aim === true) ci.aim = null;
    });
  }
  game.combatInput.aim = true;
  ctx.data.autoAim = true;
  game.cameraYaw =
    Math.atan2(p.x - P0.position.x, p.z - P0.position.z) + Math.PI;
  game.cameraPitch = 0.05;
}

// the customer's grab: mash Space (pad A) to break free. Progress fills with every press and drains on its own.
function grabStep() {
  return {
    id: 'grab',
    text: 'Break free!',
    waypoint: false,
    enter(ctx) {
      const P0 = ctx.game.player;
      const cust = ctx.h.customer;
      ctx.data.qte = 0.15;
      ctx.data.grabT = 0;
      ctx.data.prevScript = P0.script;
      P0.script = {
        lock: true,
        fixed() {},
        anim: { speed: 0, grounded: true },
        grabbed: true,
      };
      ctx.say(CUSTOMER, 'Oh no you don’t! Somebody call 911!', 2600);
      if (cust?.root) {
        // he steps in behind her and wraps his arms round her
        const h = P0.heading;
        cust.root.position.set(
          P0.position.x - Math.sin(h) * 0.42,
          cust.root.position.y,
          P0.position.z - Math.cos(h) * 0.42,
        );
        cust.root.rotation.y = h;
        cust.speed = 0;
        ctx.data.custHands?.();
        ctx.data.custHands = null;
        cust.setPose?.('idle');
        ctx.data.hug = poseBones(ctx.game, cust.root, BEAR_HUG);
        ctx.track(ctx.data.hug, () => ctx.data.hug());
      }
      // a quit / fail in the middle of the grab: no prompt left on screen, the player not held
      ctx.track(P0, () => {
        pill('story-qte', null);
        qtePrompt(ctx.game, null);
        removeEventListener('keydown', ctx.data.onKey);
        if (P0.script?.grabbed) P0.script = null;
      });
      ctx.data.onKey = (e) => {
        if (e.code === 'Space' && !e.repeat) ctx.data.qte += 0.11;
      };
      addEventListener('keydown', ctx.data.onKey);
    },
    onTick(ctx, dt) {
      const pad = ctx.game.bindings?.padPressed?.('A');
      if (pad) ctx.data.qte += 0.11;
      ctx.data.grabT += dt;
      ctx.data.qte = Math.max(0, ctx.data.qte - dt * 0.2);
      const pct = Math.round(Math.min(1, ctx.data.qte) * 100);
      const bar =
        '<span style="display:inline-block;width:120px;height:9px;margin-left:10px;border-radius:5px;' +
        'background:rgba(255,255,255,.18);vertical-align:middle;overflow:hidden">' +
        `<span style="display:block;height:100%;width:${pct}%;background:#ff5a4a"></span></span>`;
      // world prompt on Mari with the mash ring (src/ui/worldPrompt.js); the pill only without that layer
      if (!qtePrompt(ctx.game, Math.min(1, ctx.data.qte)))
        pill('story-qte', `Mash <b>[Space]</b> to break free${bar}`, true);
      // the shake: he drags her a little side to side
      const cust = ctx.h.customer;
      if (cust?.root)
        cust.root.rotation.y += Math.sin(ctx.data.grabT * 9) * 0.004;
    },
    until: (ctx) => ctx.data.qte >= 1,
    // dev auto-play (tools/v2/story/intro2_play.mjs): mash Space the way a player would, a burst of presses per call
    auto(ctx) {
      for (let k = 0; k < 6; k++) {
        dispatchEvent(
          new KeyboardEvent('keydown', { code: 'Space', key: ' ' }),
        );
        dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
      }
    },
    exit(ctx) {
      removeEventListener('keydown', ctx.data.onKey);
      // the auto-play's held aim (see the aim step) ends with the grab
      if (ctx.data.autoAim) {
        ctx.game.combatInput.aim = null;
        ctx.data.autoAim = false;
      }
      pill('story-qte', null);
      qtePrompt(ctx.game, null);
      ctx.data.hug?.();
      const P0 = ctx.game.player;
      if (P0.script?.grabbed) P0.script = null;
      ctx.say('Mari', 'Get off me!', 1600);
      // she throws him off: he stumbles back and goes down
      const cust = ctx.h.customer;
      if (cust?.root) {
        const h = P0.heading;
        cust.root.position.x -= Math.sin(h) * 1.1;
        cust.root.position.z -= Math.cos(h) * 1.1;
        // he scrambles back to the teller window and cowers there, out of the doorway (the 'out' step walks him)
        ctx.data.custFlee = shopPoint(ctx, 'window2');
      }
    },
  };
}

// the break-free QTE as a world prompt on the player: Space with a ring that fills (null clears)
function qtePrompt(game, k) {
  if (!game.prompts) return false;
  game.prompts.set(
    'storyQte',
    k == null
      ? null
      : {
          // at her shoulders: the default knee-high player anchor put it on the subtitle line (QA Nov 22)
          at: () => {
            const P = game.player.position;
            return { x: P.x, y: P.y + 1.55, z: P.z };
          },
          rows: [{ key: 'Space', label: 'Mash to break free', hold: k }],
          priority: 15,
          offset: [34, -24],
          occlude: false,
        },
  );
  return true;
}

export default defineMission({
  id: 'intro2.robbery',
  title: 'Payday',
  giver: 'Mari',
  intro: true,
  start: { marker: false, teleport: true, at: () => spot('cafeDoor') },
  end: { at: () => spot('shopDoorOut') },
  fail: {
    leftArea: { at: () => spot('street'), r: 140, text: 'You left the block.' },
    caught: { into: 'intro2.arrest' },
    died: false,
  },
  async setup(ctx) {
    await flashbackSetup(ctx, { people: [CAST3.cashier, CAST3.customer] });
    arm(ctx, false);
    await dressBlock(ctx, { cafe: true, shop: true });
    try {
      ctx.data.cup = await loadMissionProp('coffee_cup');
    } catch (e) {
      ctx.data.cup = null;
    }
  },
  steps: [
    { id: 'cafe', cutscene: cafeCutscene },
    {
      id: 'enter',
      text: 'Go into MoneyShift.',
      enter(ctx) {
        // out of the cafe with the pistol already in her hand (user, Nov 22: "have the gun perfectly in her hands the
        // whole time"); it goes away when the cash goes in the bag
        arm(ctx, true);
        // TODO(intro2): p200 is the user's cashier (Models/_Incoming_nov19_intro 009b7435); if it is missing the cast
        // falls back to a street stand-in.
        castActor(
          ctx,
          'cashier',
          CAST3.cashier,
          shopPoint(ctx, 'teller'),
          'idle',
        );
        castActor(
          ctx,
          'customer',
          CAST3.customer,
          shopPoint(ctx, 'window2'),
          'idle',
        );
      },
      trigger: (ctx) => ctx.dist(shopPoint(ctx, 'lobby')) < 1.8,
      waypoint: (ctx) => shopPoint(ctx, 'lobby'),
    },
    {
      id: 'aim',
      text: 'Aim at the cashier.',
      checkpoint: { at: () => spot('shopDoorOut') },
      enter(ctx) {
        arm(ctx, true);
        ctx.help('Hold <b>[Right Mouse]</b> to aim');
        ctx.say(CASHIER, 'Evening. Cashing a check?', 2200);
        // a retry from here: the cast is gone with the cleanup
        if (!ctx.h.cashier) {
          castActor(
            ctx,
            'cashier',
            CAST3.cashier,
            shopPoint(ctx, 'teller'),
            'idle',
          );
        }
        if (!ctx.h.customer) {
          castActor(
            ctx,
            'customer',
            CAST3.customer,
            shopPoint(ctx, 'window2'),
            'idle',
          );
        }
      },
      trigger: (ctx) => aimingAt(ctx, ctx.h.cashier),
      waypoint: 'cashier',
      // dev auto-play: hold the aim (scripted right mouse) with the camera turned onto the cashier
      auto(ctx) {
        const c = ctx.h.cashier?.root;
        if (!c) return;
        aimAt(ctx, c.position);
      },
      exit(ctx) {
        ctx.help(null);
        // his hands go up at once; the hand-over (next step) takes them over
        const stop = poseBones(ctx.game, ctx.h.cashier?.root, HANDS_UP);
        ctx.data.handsUp = stop;
        ctx.track(stop, () => stop());
        // the customer drops to one knee with his hands up, face to the room (the crouched 'cower' clip read as
        // a dark lump on the floor, story polish Nov 21)
        const cust = ctx.h.customer;
        if (cust?.root) {
          // turned toward her, so his face reads from behind her shoulder
          const pp = ctx.game.player.position;
          const r = cust.root.position;
          cust.root.rotation.y = Math.atan2(pp.x - r.x, pp.z - r.z);
          cust.setPose?.('kneel');
          // hands up, chest and chin lifted so his face reads (the kneel clip looks at the floor)
          ctx.data.custHands = poseBones(ctx.game, cust.root, {
            ...HANDS_UP,
            Head: [-0.6, 0, 0],
            Spine2: [-0.2, 0, 0],
          });
          ctx.track(ctx.data.custHands, () => ctx.data.custHands?.());
        }
        ctx.say(CASHIER, 'Whoa, whoa! Easy! Easy!', 2000);
      },
    },
    {
      // keep him covered; he passes the stacks through the tray, E takes each one (lib/robberyCash.js)
      id: 'take',
      text: `Grab the cash (0/${STACKS})`,
      waypoint: false,
      async enter(ctx) {
        ctx.say(
          'Mari',
          'Everything in the drawer. Through the tray. Slow. Now!',
          3000,
        );
        ctx.data.handsUp?.();
        ctx.data.handsUp = null;
        ctx.data.handover = await createHandover(ctx, {
          onGrab(n, of) {
            ctx.objective(`Grab the cash (${n}/${of})`);
            if (n === 2)
              ctx.say(CASHIER, 'Okay! Okay! It’s all there, please.', 2400);
          },
          // each said once (Nov 25, user: "the lines keep getting spammed by her and the guy": every dip of the aim
          // played the pair again)
          onHesitate() {
            if (ctx.data.saidHesitate) return;
            ctx.data.saidHesitate = true;
            ctx.say(CASHIER, 'You… you’re not gonna shoot me.', 2200);
          },
          onResume() {
            if (!ctx.data.saidHesitate || ctx.data.saidResume) return;
            ctx.data.saidResume = true;
            ctx.say('Mari', 'Try me. Keep it coming.', 1800);
          },
        });
      },
      onTick(ctx, dt) {
        ctx.data.handover?.tick(dt);
      },
      until: (ctx) => !!ctx.data.handover?.done,
      // dev auto-play: keep the aim on him and take each stack as it lands
      auto(ctx) {
        const c = ctx.h.cashier?.root;
        if (c) aimAt(ctx, c.position);
        ctx.data.handover?.autoGrab();
      },
      exit(ctx) {
        ctx.help(null);
        // the gun goes away, the cash goes in the bag (pistol and bag never share her right hand)
        arm(ctx, false);
        giveBag(ctx);
      },
    },
    grabStep(),
    {
      id: 'out',
      text: 'Get out before the police come!',
      async enter(ctx) {
        // no live police yet (Nov 25, user: "I immediately got shot"): the units only take over on the roofs
        // (intro2.escape); here the cruisers pull up in the cutscene at the door
        ctx.say(CASHIER, 'Help! She’s got the money!', 2200);
        await policeCar(ctx, 'cop1', -6, 12.2, Math.PI / 2 - 0.25);
        await policeCar(ctx, 'cop2', 15, 13.8, -Math.PI / 2);
      },
      onTick(ctx, dt) {
        const cust = ctx.h.customer;
        const to = ctx.data.custFlee;
        if (!cust?.root || !to) return;
        if (stepActor(cust, to, 2.6, dt)) {
          ctx.data.custFlee = null;
          // down on one knee, hands up, turned to the room
          const pp = ctx.game.player.position;
          const r = cust.root.position;
          cust.root.rotation.y = Math.atan2(pp.x - r.x, pp.z - r.z);
          cust.setPose?.('kneel');
          const stop = poseBones(ctx.game, cust.root, HANDS_UP);
          ctx.track(stop, () => stop());
        }
      },
      trigger: {
        reach: { at: (ctx) => shopPoint(ctx, 'outside'), r: 2.4, onFoot: true },
      },
    },
    { id: 'police', cutscene: sirensCutscene },
  ],
});

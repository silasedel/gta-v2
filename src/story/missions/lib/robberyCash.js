// The payday robbery's hand-over (intro2.robbery, user Nov 21): Mari keeps the gun on the cashier, he stands with
// his hands up and passes the cash stacks through the deal tray one by one; each press of E (pad X) takes one stack
// off the counter. Lower the gun for more than HESITATE_S and he stops handing over until she aims at him again.
// Not a mission file: intro2.robbery's 'take' step drives it (tick / done) and the mission's cleanup removes it.
import * as THREE from 'three';
import { loadMissionProp } from '../../props.js';
import { poseBones, onPoseFrame, HANDS_UP } from '../../sets/robberyFx.js';
import { findStore, SHOP_LOT } from '../../sets/robberyBlock.js';
import { reachIK } from '../../../world/interiors/interact.js';
import { sfx } from '../../../activities/common.js';
import { worldHint } from '../../ui.js';

export const STACKS = 5;
export const STACK_VALUE = 400; // five stacks of $400: rent and the car note, with a little over
const HESITATE_S = 1.5; // the gun off him this long and he stops
const PLACE_GAP_S = 0.55; // a beat between two stacks while she covers him
const REACH_S = 1.3; // drawer -> tray -> under the glass -> her side of the counter
const GRAB_R = 2.4; // E reaches the stacks from this far (counter front)
const TOP = 1.02; // payday counter top (types/payday.js `top`)

const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();

// E taps latched for 0.4 s (a tap shorter than a frame still counts), like the runner's interact trigger
let ePressedAt = -1e9;
if (typeof addEventListener === 'function') {
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && !e.repeat) ePressedAt = performance.now();
  });
}
function grabPressed(game) {
  if (game.input?.pressed?.('KeyE') || performance.now() - ePressedAt < 400) {
    ePressedAt = -1e9;
    return true;
  }
  return false;
}

function findBone(root, name) {
  let hit = null;
  const re = new RegExp(`(^|:|mixamorig)${name}$`);
  root?.traverse((o) => {
    if (!hit && o.isBone && re.test(o.name)) hit = o;
  });
  return hit;
}

// an object whose lowest point sits exactly on height y (no float, no sinking into the surface)
export function sitOn(obj, y) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (!Number.isFinite(box.min.y)) return;
  obj.position.y += y - box.min.y;
}

// Is the crosshair on him? The camera ray passes within ~0.6 m of his chest, he is in front of her and within
// 10 m. Mouse aim and the pad both move the camera, so this follows whatever the player aims with.
export function aimingAt(ctx, actor) {
  const game = ctx.game;
  const P0 = game.player;
  const r = actor?.root;
  if (!P0.aiming || !r) return false;
  const dx = r.position.x - P0.position.x;
  const dz = r.position.z - P0.position.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d > 10) return false;
  const cam = game.camera;
  if (cam) {
    cam.getWorldDirection(_d);
    _c.set(r.position.x, r.position.y + 1.25, r.position.z).sub(cam.position);
    const t = _c.dot(_d);
    if (t > 0) {
      const miss = _c.addScaledVector(_d, -t);
      // tall and narrow: his head and his belt count, a wall beside him does not
      const side = Math.sqrt(miss.x * miss.x + miss.z * miss.z);
      if (side < 0.6 && Math.abs(miss.y) < 0.8) return true;
    }
  }
  // the camera's yaw (scripted aim in the auto-play turns only that)
  const yaw = game.cameraYaw ?? P0.heading;
  return (-Math.sin(yaw) * dx + -Math.cos(yaw) * dz) / d > 0.97;
}

// store-local point -> world point (y above the shop floor)
function local(store, x, z, y) {
  const w = store.toWorld(x, z);
  return new THREE.Vector3(w.x, store.baseY + y, w.z);
}

// createHandover(ctx): the stacks, the cashier's arm, the prompt. h.tick(dt) every frame of the step; h.done when
// all the stacks are hers. Everything is removed with the mission's cleanup.
export async function createHandover(ctx, o = {}) {
  const game = ctx.game;
  const store = findStore(game, SHOP_LOT);
  const H = store?.heist;
  const n = o.stacks || STACKS;
  const tpl = await loadMissionProp('cash_100').catch(() => null);
  const group = new THREE.Group();
  group.name = 'intro2:handover';
  game.scene.add(group);
  const tag = worldHint();
  const st = {
    placed: 0, // stacks on her side of the counter (or on the way)
    taken: 0,
    lowT: 0, // seconds the gun has been off him
    paused: false,
    reach: null, // { t, stack } while his arm is passing one through
    gapT: 0.4,
    stacks: [], // { obj, slot: Vector3, ready }
    handsStop: null,
    reachStop: null,
    said: {},
    money: 0,
  };
  ctx.track(group, () => {
    game.scene.remove(group);
    tag.remove();
    st.handsStop?.();
    st.reachStop?.();
    ctx.help(null);
  });
  // a pass that never comes (fail / retry / quit): the cash goes back, so a retry pays it only once
  ctx.track(
    st,
    () => {
      const w = game.wallet;
      if (st.money > 0 && w?.setCashDirect)
        w.setCashDirect(Math.max(0, w.cash - st.money), 'Robbery undone');
      st.money = 0;
    },
    { keepOnPass: true },
  );

  // the layout (store-local): his drawer, the tray behind and in front of the glass, five slots on her side
  const lz = H.room.lz;
  const tx = H.tray.x;
  const gz = lz + 0.02;
  const drawer = local(store, tx - 0.2, lz - 0.32, 0.86);
  const trayIn = local(store, tx, gz - 0.13, TOP);
  const trayOut = local(store, tx, gz + 0.12, TOP);
  const slots = [];
  for (let i = 0; i < n; i++) {
    const x = tx + (i - (n - 1) / 2) * 0.125;
    slots.push(local(store, x, lz + 0.2, TOP));
  }
  const reachAt = local(store, tx, lz + 0.2, TOP);

  function makeStack() {
    const s = tpl ? tpl.clone(true) : fallbackStack();
    // long side across the counter, toward her
    s.rotation.y = store.facing + Math.PI / 2 + (Math.random() - 0.5) * 0.12;
    s.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    group.add(s);
    return s;
  }

  // hands up while he is covered; down (hesitating) when she lowers the gun; free while his arm passes a stack
  function setHands(up) {
    const cashier = ctx.h.cashier;
    if (up && !st.handsStop && cashier?.root) {
      st.handsStop = poseBones(game, cashier.root, HANDS_UP);
    } else if (!up && st.handsStop) {
      st.handsStop();
      st.handsStop = null;
    }
  }

  // his right hand follows the stack from the drawer to the tray (onPoseFrame: after his animation)
  function armFollow(target) {
    st.reachStop?.();
    const root = ctx.h.cashier?.root;
    if (!root) {
      st.reachStop = null;
      return;
    }
    const arm = findBone(root, 'RightArm');
    const fore = findBone(root, 'RightForeArm');
    const hand = findBone(root, 'RightHand');
    st.reachStop = onPoseFrame(game, () =>
      reachIK(arm, fore, hand, target, 0.9),
    );
  }

  const handTarget = new THREE.Vector3();
  function startReach() {
    const obj = makeStack();
    obj.position.copy(drawer);
    sitOn(obj, drawer.y);
    setHands(false);
    handTarget.copy(drawer);
    armFollow(handTarget);
    st.reach = { t: 0, obj, slot: slots[st.placed] };
    st.placed++;
  }

  // drawer -> his side of the tray -> down under the glass -> up on her side -> slid to its slot
  function tickReach(dt) {
    const r = st.reach;
    r.t += dt;
    const u = Math.min(1, r.t / REACH_S);
    const obj = r.obj;
    if (u < 0.35) {
      const k = u / 0.35;
      _v.lerpVectors(drawer, trayIn, k * k * (3 - 2 * k));
      _v.y += Math.sin(k * Math.PI) * 0.12;
    } else if (u < 0.55) {
      // the dip of the deal tray: below the counter top, out of sight under the glass
      const k = (u - 0.35) / 0.2;
      _v.lerpVectors(trayIn, trayOut, k);
      _v.y -= Math.sin(k * Math.PI) * 0.05 + 0.002;
    } else {
      const k = (u - 0.55) / 0.45;
      _v.lerpVectors(trayOut, r.slot, k * k * (3 - 2 * k));
    }
    obj.position.x = _v.x;
    obj.position.z = _v.z;
    obj.position.y = _v.y;
    obj.updateMatrixWorld(true);
    // the box of a lying stack: lift so its bottom rides on the path point
    const box = new THREE.Box3().setFromObject(obj);
    obj.position.y += _v.y - box.min.y;
    // his hand stays with it as far as the tray, then goes back up
    if (u < 0.45) handTarget.copy(obj.position).setY(obj.position.y + 0.03);
    else if (st.reachStop) {
      st.reachStop();
      st.reachStop = null;
      setHands(true);
    }
    if (u >= 1) {
      st.stacks.push({ obj, ready: true });
      st.reach = null;
      st.gapT = PLACE_GAP_S;
    }
  }

  function grabOne() {
    const s = st.stacks.shift();
    if (!s) return;
    st.taken++;
    // into her jacket: the stack flies to her hip and is gone
    const from = s.obj.position.clone();
    const t0 = performance.now();
    const fly = () => {
      const k = Math.min(1, (performance.now() - t0) / 220);
      const pp = game.player.position;
      _a.set(pp.x, pp.y + 1.0, pp.z);
      s.obj.position.lerpVectors(from, _a, k * k);
      s.obj.scale.setScalar(1 - k * 0.6);
      if (k < 1) requestAnimationFrame(fly);
      else group.remove(s.obj);
    };
    requestAnimationFrame(fly);
    sfx(game, 'cash', game.player.position, 0.85);
    const w = game.wallet;
    if (w?.earn) {
      w.earn(STACK_VALUE, {
        category: 'crime',
        memo: 'MoneyShift Payday Loans',
        hot: true,
      });
      st.money += STACK_VALUE;
    } else {
      game.player.money = (game.player.money || 0) + STACK_VALUE;
    }
    o.onGrab?.(st.taken, n);
  }

  let lastHelp = '';
  function help(text) {
    if (text === lastHelp) return;
    lastHelp = text;
    ctx.help(text || null);
  }

  return {
    get placed() {
      return st.placed;
    },
    get taken() {
      return st.taken;
    },
    get onCounter() {
      return st.stacks.length;
    },
    get paused() {
      return st.paused;
    },
    get done() {
      return st.taken >= n;
    },
    near() {
      return ctx.dist(reachAt) < GRAB_R;
    },
    tick(dt) {
      const cashier = ctx.h.cashier;
      const covered = aimingAt(ctx, cashier);
      st.lowT = covered ? 0 : st.lowT + dt;
      const wasPaused = st.paused;
      st.paused = st.lowT > HESITATE_S;
      if (st.paused !== wasPaused) {
        if (st.paused) {
          setHands(false);
          o.onHesitate?.();
        } else {
          setHands(true);
          o.onResume?.();
        }
      } else if (!st.paused && !st.reach) setHands(true);
      // the next stack: only while she covers him
      if (st.reach) tickReach(dt);
      else if (!st.paused && st.placed < n) {
        st.gapT -= dt;
        if (st.gapT <= 0) startReach();
      }
      // E: one stack per press, from the counter front
      const near = ctx.dist(reachAt) < GRAB_R;
      const ready = st.stacks.length > 0;
      if (ready && near && grabPressed(game)) grabOne();
      const count = `(${st.taken}/${n})`;
      const key = game.bindings?.codeGlyph?.('KeyE') || 'E';
      if (ready && near) {
        tag.set(`<kbd>${key}</kbd>Grab cash ${count}`);
        tag.update(game, { x: reachAt.x, y: reachAt.y + 0.18, z: reachAt.z });
      } else tag.set('');
      if (st.paused && !ready) help('Aim at the cashier');
      else if (ready && near)
        help(null); // the world tag on the counter carries the E prompt
      else if (ready) help('Step up to the counter');
      else if (!covered) help('Aim at the cashier');
      else help(null);
      if (st.taken >= n) {
        tag.set('');
        help(null);
      }
    },
    // dev auto-play: press E whenever a stack is ready (she is at the counter)
    autoGrab() {
      // step up to the counter first (from the lobby the stacks are out of reach)
      if (ctx.dist(reachAt) >= GRAB_R - 0.4) {
        const p = local(store, tx, lz + 1.1, 0);
        game.teleport(p.x, p.y, p.z, game.player.heading);
      }
      if (st.stacks.length) ePressedAt = performance.now();
    },
  };
}

// a plain banded bundle when the library model is missing
function fallbackStack() {
  const g = new THREE.Group();
  const bill = new THREE.Mesh(
    new THREE.BoxGeometry(0.156, 0.03, 0.068),
    new THREE.MeshStandardMaterial({ color: 0x7f9a6e, roughness: 0.85 }),
  );
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.032, 0.07),
    new THREE.MeshStandardMaterial({ color: 0xe8dcb8, roughness: 0.8 }),
  );
  g.add(bill, band);
  return g;
}

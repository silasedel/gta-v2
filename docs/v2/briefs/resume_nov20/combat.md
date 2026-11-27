# Combat / gun hold: resume brief (Nov 21, late)

Committed and working: the Hand joints sit at the real wrist on the Tripo rigs (`src/player/wristFix.js`), so the
pistol grip is inside the closed fist and the wrists bend at the wrist. Half of the hand's roll goes into the forearm
(`gunHold.js wristAnatomy`). Wrist bend limits are opt-in (`?wristclamp=1`). The default rifle's support socket is now
on the real vertical foregrip (`gunModels.js SUPPORT_SOCKET.r4_modern = [0, 0.03, 0.305]`). The frag grenade weapon
loads the user's `public/assets/models/mission/grenade_frag.glb` (`LIB.grenade`, `LIB_EXTRA`), with the code-built
grenade as the stand-in and the fallback. Hands that share finger skin (police, some people) close all four fingers
together (`gunHold.js fingerBlend`), so the spikes are gone.

Tools:
- `tools/v2/weapons/hands.mjs --tag final`: hero close-ups.
- `tools/v2/weapons/wrists.mjs --tag final`: wrist side / top / support views for Nico, Mari, a cop and a person.
- Annotated close-ups with the gun's frame drawn on (z ticks every 5 cm at y = 0 / -0.05 / -0.1):
  `scratchpad/combat/annot.mjs <hero> <gun>:<view>,... <tag>`. Copy it into tools/ if you need it; trust the
  picture over socket numbers.

Honor `scratchpad/BENCH_LOCK` before every browser session.

## Open, in order, with next steps

1. **Re-shoot `hands_final_{nico,mari}.jpg`.** The committed sheets predate the foregrip socket fix and the new
   library shotgun (`shotgun1`). Run `node tools/v2/weapons/hands.mjs --tag final`.
2. **Shotgun trigger hand (Nico).** The shotgun is now the library `shotgun1`, whose origin is the stock's wrist,
   so the old offset is gone. Re-check the trigger view. If the fist is still forward of the wrist, add a per-model
   seat. The cleanest way: move the grip point in `wristFor` / `gunFromHand` through `ud.holdPoint`, set from the
   model's JSON, as `PROC_GRIP` does for code-built models. Then move `GRIP_PARTS.long` (the finger capsule) by the
   same amount.
3. **Rifle foregrip (Nico).** The socket moved from z 0.235 (that was the magazine) to [0, 0.03, 0.305]. In
   `wrists_final.jpg` the support view shows the post inside the fist. Verify in the `hands.mjs` support view. If the
   fist rides high, lower `y` by 0.01 to 0.015.
4. **Mari's rifle.** With the new socket her support fist lands near the foregrip (annotated shot `an_b_mari_*`), and
   her trigger hand sits at the gun's origin. Re-shoot and check:
   - If the trigger hand still reads as behind the grip, tune her `gripAdjust.long` seat in `assets.hands` (the
     `decorateHero` path in `nicoTripo/index.js`, where her `pistolAim` seat also lives) by +0.01 to 0.02 m along F.
   - Her left arm is short. If the support fist stops short of the post, raise the clavicle reach limit in
     `reachWithClavicle` from 0.35 rad.
5. **Cops.**
   - The spikes are gone: about 23% of their finger vertices are weighted to two fingers, and `fingerBlend` now curls
     the four fingers together.
   - Their fingers still look open (straight) around the grip in `wrists_final.jpg`. The fix to average the absolute
     angle with the majority closing sign landed after that shot. Re-shoot to check.
   - If the fingers are still open, apply the `MIN_WRAP` floor after the averaging in `gripFit` (it currently runs
     before it).
6. **Cop uniform shards in the rifle pose.** These were there before the wrist work (`wrists_before_cop.jpg`) and
   were not seen in the last two cop runs (the cop body differs per spawn). If they come back: they are torso
   vertices stretching when the right elbow rises to shoulder the rifle. Try:
   - a lower right elbow for people rigs (the `poleDown` in `PISTOL_STANCE` for `kind === 'long'`), or
   - excluding the chest-turn spine split for NPCs.
7. **New library weapons need grip checks.** Run the annotated close-ups on `sawnoff1`, `revolver1` and
   `switchblade1` (inbox agent, commit b9132cb62), and on bottle / molotov when they arrive. All have their origin at
   the grip, so the defaults should hold. Check the sawnoff's support hand on `lgrip` [0, -0.005, 0.28].
8. **Frag grenade hand grip.** The model is mapped, but it is held like any melee item (bat-handle finger capsule).
   Next step:
   - give it `ud.holdPoint` [0, -0.03, 0] so the body sits 3 cm out of the palm, and
   - a ball grip part (capsule a = b = center, r 0.033) through a per-model `gripPart` that `gunHold` uses in place
     of `GRIP_PARTS[kind]`.
   This was drafted and then reverted, because it was not verified in a shot.

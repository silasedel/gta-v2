# NPC behavior, casting, groups: resume notes (Nov 20, paused 08:35)

## Animation round (Nov 21 pm): web-sourced captured takes
- Sources: CMU mocap BVH (git-ignored `Models/_Incoming_nov21_anims/web/cmu_bvh/`, `tools/v2/npcs/bvh.mjs` reader,
  `bake_cmu.mjs` -> `src/npc/arch/mocap_cmu.data.js`; jobs cut windows, loops are pose-matched and cross-faded,
  facing by travel / hips / end head, floor from the take) and 11 more UAL takes (`bake_ual.mjs`). Mixamo: browser
  pane not signed in, skipped. The data file must exist before a bake (anim.js imports it): stub
  `export const MOCAP_CMU = {};` if it is ever deleted.
- Clips (anim.js addCapturedNov21): swim_crawl, swim_breast, swim_under, ladder_climb, grab_pull, struggle, break_free,
  shoved_cap, thrown, dive_tackle, duck, box_stance, kicks, kick_high, punch_jab, punch_cross, hook, laugh_cap,
  argue_cap, wave_hello, smoke_cap, phone_answer, shrug, idle_wait, shake_no, nod_yes, crouch_idle, sit_cross,
  sit_ground_relax, lie_back, lie_back_head; gaits walk_limp, walk_drunk, walk_sneak, walk_wade, crouch_walk,
  walk_carry, jog_ual, sprint_ual. character.js: `opts.walk`, `setWalk(name)`, `clips`.
- Wired: grapple base shoved / tackle / tackled = captured (`?capgrapple=0` = hand-made), held street people play
  'struggle'; a third of swimmers breaststroke; idle pools + idle_wait / smoke_cap; late-night nightlife walkers 12 %
  drunk; hurt peds (health < 55) limp; prison bunkmates lie_back_head (`?bunkclip=0` = before); the player: tread
  when still, breaststroke under water, crouch (C / Ctrl / pad B, P.state.crouch, 1.5 m/s, schoolWatch / campCrew
  read it), wading walk > 0.4 m, limp on a broken leg (`?capanim=0` = off).
- Review tools: `tools/v2/npcs/anim-nov21.mjs` (pose rows, walk foot-slide), `anim-nov21-player.mjs`. Planted-foot
  speed at each gait's own pace: limp 18, drunk 11, sneak 15, wade 31, crouch 19, carry 8 cm/s vs the shipped walk 56.
- Not wired: break_free, grab_pull, kicks / punches (no NPC caller picks clips by name), ladder_climb (no ladder
  code), walk_carry (no box prop), sit_cross (no seat caller).

## Overnight round 3 (Nov 21, to 04:00)
- All 209 people re-weighted (p193 with rigid_hands re-run). Reports docs/v2/reports/deform/.
- Swimmers: captured crawl by default (?ualswim=0 = before); player swim change written in CONVENTIONS for the
  player / combat agent. Strong blows / blasts: captured knockback -> LayToIdle (?ualknock=0).
- Women stand with the fitted hand-made cross_arms; the captured fold_arms only for men (it clips into a bust and
  could not be fitted). Formal walk and phone_talk checked in game.
- Not done: police tackle on busted (no hook in arrest.js for a fleeing player within reach: cops tase at 1-2 stars,
  cuff only compliant suspects; the tackle would need game.grapple.npcGrab(u, player, { takedown: true }) from the
  arrest tick plus the player's fall, which is police / player code).

## Overnight round 2 (Nov 21, to 03:00)
- Re-weighted: 130 of 209 people (passes 1-5); next ids from docs/v2/reports/deform/before_*.json minus fix_*.json.
- Quaternius UAL 1 / 2 baked (tools/v2/npcs/bake_ual.mjs -> src/npc/arch/mocap_ual.data.js). Wired: idle repertoire
  (fold_arms, phone_talk) for people without their own, bench stand-up = sit_exit, hits = hit_chest / hit_head,
  face-up get-up = lay_to_idle (checked), formal walk for business men, dance_ual (story agent uses it on the yacht).
  Not wired: climb_up (the vault is player code), push / knockback (no caller yet), swim_ual (opt-in ?ualswim=1: no
  swimmer found for a water-line check). Street bench data is empty in this map build (city.benches), so the bench
  stand-up could not be filmed on a street bench.
- Grapple base clips (hand-made): shove / shoved / grab / tackle / tackled; wired: shoved peds, station guards' grab
  and stagger. The player's own clip set (src/player) is not wired.
- Nico on the train: lean through sit-down / stand-up, stand-up 0.9 s (rideSeat.js).

## Overnight Nov 20-21 (rigging, contact, animation; brief docs/v2/briefs/OVERNIGHT_NOV20.md item 1)
- Rig audit + fix: `tools/v2/npcs/deform_fix.py` (audit / fix one person from its rig blend), `deform_batch.sh`
  (many; re-runs the hand pass where the GLB came from it), `deform_shots.py` + `deform_sheet.py` (bend sheets).
  Reports docs/v2/reports/deform/{before,fix}_<id>.json. Done: the 7 guards + the 40 worst (median -37 % defects);
  pass 3 (next 60) was started at 00:30. Skirts at the knee and the wrist twist stay: no twist bones, cloth bunching.
- Arm fit to each body: `src/npc/arch/armFit.js` (?armfit=0). Guards' idle set: cross_arms / clasp_belt /
  radio_check, used by src/world/metro/guards.js. Sheets docs/v2/shots/rig_nov20/guards_*.jpg.
- Body contact: peds.js limbContact (?limbs=0), audit tools/v2/npcs/contact-audit.mjs. Left: a head under a low
  overhang on the Key Largo strip (-1116, 5492), sideways push cannot clear it; walkers routed through colliders
  (383, -148 downtown; -1147, 5521 Keys) are pushed out but the route itself is wrong.
- Animations: sit_down / stand_up one-shots (not yet wired into the subway seats or benches: those modules belong to
  the metro / seating work; call setPose('sit_down') then 'sit'). Downloading CC0 libraries (Quaternius Universal
  Animation Library) needs the user's own OK in chat: not done.

## Round 3 (Nov 20 evening; commit a65c83fa + the foot-slide follow-up)
Measured on a heavily loaded machine (9 agents, headless at 7-15 fps): cost numbers are noisy.
- Keys road walking: lane targets on a carriageway step out from the curb (up to 3 m, `nav.push`) or turn back.
  Key Largo road share (tools/v2/npcs/keys-road-diag.mjs --towns 1): 0.45 / 0.28 / 0 % (strip / Nico's street / town).
  Marathon and Key West had **no walkers at all** in the run (teleport fixed; worth a look: sidewalks / spawn there).
- Smart peds on by default (`?pedsmart=0` = off). smart-ab.mjs: downtown inside-building walking 0.83 -> 0 %.
- Daily schedules: `mind.js scheduleMix / scheduleAct` (`?sched=0`), schedule-shots.mjs. The near tier does not cull
  when the target drops (people already out stay until they leave range), so a jump in game time shows on the crowd
  first.
- Per-frame garbage: see the commit message; tools/v2/npcs/alloc-prof.mjs (now counts collected objects; --settle).
  Person spawns (bake, jiggle weights, createNpc) dominate the sampled garbage now, not per-frame code. The car-seat
  probe (src/npc/seat.js measureSeat) allocates ~50 MB/s in a fresh profile while new traffic models are probed (the
  probe store is empty in test browsers); a one-time cost per model, not per frame.
- Foot slide: FOOTSYNC (stride from the measured clip speed); probe tools/v2/npcs/slideProbe.mjs + foot-slide.mjs.
  Before (?footsync=0): planted foot 0.19-0.29 m/s, 22-25 % of body speed, cadence ratio 0.90-0.94 (cycle slow).
  After: 0.225 m/s, 16 %, ratio 0.966 (npc-footslide-after.json, 6 walkers). Samples are thin (1-6 walkers per run);
  some runs sample nobody downtown although walkers are in range: unexplained, check the probe hook before trusting
  a run with n = 0. `?r4gaitfb=1` (planted-foot cadence feedback) is still off; one run read ratio 1.04.

Task: user feedback `docs/v2/plan/feedback_nov20/npc_group_keys.webp` (mismatched Keys group, identical stiff gesture
loops). Goals: natural conversations, same-type groups, strict area casting, Everglades people, smart behavior, numbers.

## Done (committed)
- `tools/v2/npcs/npc-nov20.mjs`: the audit. Per site (downtown, brickell, keys, beach, everglades): look-class census
  and misfits, group stats (size, mixed social types, spacing, facing, all-talking), walk audit (road / field %,
  overlaps), foot slide (near tier: planted-foot speed; crowd tier: needs `footSpeed` from the uncommitted farCrowd
  change), ped cost ms and JS heap bytes per update call (`--enable-precise-memory-info`), group shot + 4-frame walker
  sequence into `docs/v2/shots/npcs_nov20/`. Run:
  `perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/npcs/npc-nov20.mjs --tag before --q "&npc20=0"` then `--tag after`.
- this file.

## Done (round 2, browser-verified: boots, no console errors)
Commits f1f83c45 (casting + groups), 8dee7aac (conversation clips), 329ea04b (behavior), dd70469c (audit glades
site), plus the bank-finder fix and reports below. Reports: docs/v2/reports/npcs-nov20-{before,after,after2,after3}.json,
shots: docs/v2/shots/npcs_nov20/.
- Mixed-type groups: before 29 / 20 / 40 / 75 % (downtown / Brickell / Keys / beach), after 0 / 0 / 0 / 0 % (after2
  Keys 40 % = family groups with kids, which the audit counts as mixed).
- Group spacing 1.19-1.28 m (was 1.32-1.38), all facing in, never all talking at once.
- Everglades (Big Cypress): before 0 people, after 7-8 (fishermen, guide, ranger, rednecks on canal banks).
- Rednecks: 0 outside rural except 1-3 in the Keys (outsider share). Business: 64-75 downtown / Brickell, 1-3
  outsiders in the Keys and on the beach (one person, p44).
- Crowd foot sync: 1.6-2.4 % mean, 8 % worst (unchanged). Near-tier slide metric is unreliable (reads 0.6-1.0 of body
  speed even before), needs a better probe.

## Open
- Keys town road share varies 1.4-12.7 % by spot (street walkers where a side has no sidewalk): not caused by this
  change, not fixed.
- Ped cost noisy in headless (peds 1.5-2.8 ms, people 0.3-0.9 ms; heap 100-250 KB per update before and after):
  no clear regression or gain; the old per-frame allocations remain (look at peds.update hot spots next).
- Smart peds default: not decided (no A/B run this round).
- Near-tier foot-slide probe.

## Older notes
## In progress (UNCOMMITTED, written but never booted in a browser: the test slot was busy the whole time)
All gated by `?npc20=0` (= old behavior) via `NPC20` exported from `src/npc/people/casting.js`.
- `src/npc/people/casting.js`: new ALLOW table as percent shares (old kept as ALLOW_OLD); `redneck` look class
  (rugged + role hunter / farmer / poacher), rural 40 %, Keys 1 %, never in the city; business rare in Keys (1 %);
  `rollLook()` helper.
- `src/npc/people/cast.js`: pickStrict + farPerson roll the look class by its share first, then the person.
- `src/npc/people/groups.js`: social families (smart / easy / beach / rural / work / street), strict same-family mates,
  new themes `locals`, `beach`, area-aware `pickTheme(zone, night, h, area)`, groups max 4.
- `src/npc/arch/anim.js`: new clips `talk_b` (two-handed), `listen_nod`, `laugh`, `look_around` (+ mirrored).
- `src/npc/arch/character.js`: styles talk2 / listen / laugh / look; per-person fractional style phase.
- `src/npc/peds.js`: ring spacing 1.1-1.35 m, per-member talk style + listen pool, group laughs, no near group beside a
  crowd group, acquaintance chats (`meetUp`, groupStats.meet), pooled separation cell arrays.
- `src/npc/people.v2.js`: crowd groups with speaker rotation / listen poses (only switched when 22 m+ away or out of
  view: far tier has no blend), cross-tier spacing, `spawnBank`: rural locals on canal banks near roads.
- `src/npc/people/farCrowd.js` (shared with characters agent: bake list only): bake slots talk2 / listen / laugh /
  look, POSE 30-33, `footSpeed(i)` audit accessor. `src/npc/crowd.js`: POSE 30-33 mapped to own poses.
Syntax checks and module imports pass; prettier run. No browser verification yet.

## Next steps
1. Boot `http://127.0.0.1:5200/?mute=1`, check console for errors (esp. farCrowd bake with the new clips, peds meetUp).
2. Run the audit before (`&npc20=0`) and after; compare census misfits, mixed-group %, spacing, road %, slide, cost,
   heap bytes per call (must not regress).
3. Look at the group / walker shots in all five sites; tune clip amplitudes (laugh, listen nods) if they read stiff.
4. Everglades: check `game.people.life.stats().bank` > 0; crowd `want` may be tiny in rural districts (density), may
   need a floor for bank spawns.
5. Smart peds (`?pedsmart=1`): quick A/B on downtown + keys (cost, road %) before deciding the default.
6. Commit per file group with pathspecs; tell the characters agent about the farCrowd bake-list edit.

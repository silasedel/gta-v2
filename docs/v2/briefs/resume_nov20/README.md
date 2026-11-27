# Resume index (paused Nov 20, ~08:40, user left for work)

The lead paused 13 agents. Each area has its own note in this folder, listing what's done (with commits), what's uncommitted and the exact next steps.

**Read this first: the working tree has a lot of uncommitted, untested code from several agents** (`git status`): NPC behavior, the cutscene ready gate and talk changes, shops, seating, water, Everglades tuning, car work and the new metro (parked as `metro.next.js`). `npx vite build` passes on the working tree (checked 08:30). The shop files `robbery.js`, `counters.js`, `shopMenu.js` and `items/sneaker.js` are UNTRACKED, so never run `git clean` or `stash -u`. Commit them together with `interact.js`, or a build from HEAD plus only some of the shops changes will fail (see `shops.md`).

**Biggest lesson:** 13 agents shared ONE test-browser slot, so most of them never got to test anything. On resume, run at most 3–4 agents at a time, in this order, and raise `SLOTS` only if the user isn't using the Mac.

| Area | Note | State |
|---|---|---|
| Stutters / GC | gc.md | **Done and committed.** p50 25.0 ms, p99 75 ms, 32 frames over 100 ms (the rest is GPU waits and shader compiles). The 20-minute drive is still unproven. |
| Cutscene ready gate, prison, Dolores | cutscene_prison.md | Cell rebuild with the user's models is committed. The gate and walk-up talk are uncommitted and untested. |
| Hero silhouette, night, streets, sharpness | render.md | Diagnosis only: Nico's base color goes black, most likely texture eviction or texture drop. Fix: exempt hero textures. |
| Characters | characters.md | Elbow DQ skinning and jiggle are committed. Mari's arms-down rebind is built but unverified (her armpits are still not fixed in the game). |
| NPC behavior | npcs.md | All uncommitted and untested (`?npc20=0` turns it off). |
| Subway | subway.md | Textures and train model are committed. The new code is parked in `metro.next.js`, untested. |
| Cars, grille | cars.md | See the note. |
| Everglades, airboats, tour | everglades.md | Look and airboats are committed. The tour is untested. Frame cost there is too high (~36 ms). |
| Seating | seating.md (+ seating_wip.patch) | Audit tool is committed. The fix is uncommitted and untested. |
| Water, swimming, buoyancy | water.md | Ripple, splash and buoyancy system is committed. The waist-deep bug is caused by the seabed shelf slope (`seabed.js`) and isn't fixed. |
| Post-intro missions (8) | missions.md | Written and committed, gated behind `?story2=1`, and never played. |
| Robbery, masks, shoe and gun stores, death sound | shops.md | Uncommitted and untested; this is what breaks the build. |
| Fish Audio voices | voice.md | Ready and NOT wired in, on purpose: the user will film the integration. Keys go in `~/.config/southline/`. |

Open user question: "extend the whole dock". Which dock wasn't confirmed; Nico's house dock is likely.

## Added by the user (Nov 20, ~08:35) for when work continues
- **Nico's driveway:** make it match `docs/v2/plan/nico_house/front_door_south_view_TARGET.webp` more exactly. Latest round: `docs/v2/shots/house_front_nov19/f22_sheet.jpg`. Key points: packed pale gravel with grass tufts through it, soft ruts, a rock border on the right, and the drive in sun.
- **The orange car** parked by the house (visible in the f22 top view): move it to the side spot, off the drive, like the target.
- **Jiggle:** the user wants all adult women NPCs to have realistic chest and glute secondary motion when running, jumping and taking impacts. A demo video is being made (`docs/v2/shots/characters_nov20/jiggle_demo.mp4`) so the user can judge the amount.
- **Jiggle per woman (user, Nov 20 ~08:50; tuning commit 24655226 is the new baseline):** scale chest and glute motion separately per character, for ALL adult women NPCs and Mari:
  - **by size:** measure how far the chest and glutes stick out (from each mesh at build or load time, relative to the torso); bigger means more motion and a slightly lower frequency;
  - **by clothing:** bikini or swimwear, loose tops, dresses and shorts mean full motion; tight jeans, leggings or a tight top reduce it by ONLY 10-20% (user: most of the motion stays).
  - **Mari stays close to the other women** even in her tank top (about 0.85–0.9× of an equal-size woman in a bikini).
  - Implement in `strengthFor()` in `src/npc/people/jiggle.js` (per region, not one strength), with per-person overrides in the people list. Kids and teens are always excluded. Verify with a short full-body clip.

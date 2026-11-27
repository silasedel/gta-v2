# Resume: intro flow, ready gate, sound, prison cell (Nov 20, end of day)

## Done and committed
- **Ready gate:** `src/story/ready.js`, used by every cutscene and mission start.
  - It compiles like the boot does (`compileSliced`), each scene-root object only once.
  - Caps: streaming 7 s, compile 4 s, close-up textures 1.5 s, smooth frames 1.5 s; hard cap 14 s.
  - Commits: `5c6e6e5a`, `465b20fd`, `f6e42e83`.
- **One continuous intro:** no Mission Passed card inside the intro; the next part starts 150 ms after a pass,
  still under black. Play goes from black straight into the opening; Free Roam keeps its pan-in (`d308640b`).
- **Sound:** story soundscapes, with real per-scene recordings instead of the zone beds. The missing sounds are
  requested in `REQUESTS.md` (`6a762046`).
- **Prison cell:** four beds on the left wall as you look in. Two cellmates lie and talk; Dolores sits on her bunk.
  The shots are re-framed (`a14db3d4`).
- **Escape:** the search gives up 45 s after she is clear of the shop (`465b20fd`).
- **Chain check:** 14/14 parts pass, in three sessions, with 0 console errors (reports `intro2-play-ready-{b,c,d}.json`).

## Open
- **Swamp start:**
  - The first compile in a fresh session at the swamp still holds about 10-13 s on the test machine.
  - The first 2 s of Nico's scenes show 200-900 ms frames on the software-GL test browser.
  - Both need checking on the real Mac.
- **Voices:** not wired; another agent owns them.
- **Lying cellmates:** they use the crowd's beach clip rolled onto its back. A real "lying on back, relaxed" clip
  would be better.

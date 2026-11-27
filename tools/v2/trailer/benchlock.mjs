// Lead rule (Nov 21): before a headless browser session, a Blender run, an ffmpeg encode or a build, wait while the
// perf benchmark lock exists (poll every 30 s, up to 15 minutes). A session that is already running may finish.
import fs from 'node:fs';

export const BENCH_LOCK =
  process.env.BENCH_LOCK ||
  '/private/tmp/claude-501/-Users-silasedel-Downloads-Apps-Games-GTA-6-Southline/175a3732-61ea-4adf-ba85-8f007fd1e722/scratchpad/BENCH_LOCK';

export async function waitBenchLock(what = 'work') {
  const t0 = Date.now();
  let told = false;
  while (fs.existsSync(BENCH_LOCK)) {
    if (Date.now() - t0 > 15 * 60e3) {
      console.error(`[bench lock] still there after 15 min; going ahead with ${what}`);
      return false;
    }
    if (!told) console.error(`[bench lock] ${BENCH_LOCK} exists: waiting before ${what}...`);
    told = true;
    await new Promise((r) => setTimeout(r, 30000));
  }
  return true;
}

// Southline desktop: save files in the app's user data folder (<userData>/saves/<key>.sav).
// The game keeps its saves in IndexedDB (src/systems/storage.js); in the desktop app every save record is also
// written here through the preload bridge (window.southlineSaves), so a lost or reset browser profile never loses
// the story. On start the game copies these files back into its store when they are missing there.
// Only keys that start with "save." are accepted (records, backups and the slot index); values are the record text.
const fs = require('node:fs');
const path = require('node:path');

const KEY_RE = /^save\.[A-Za-z0-9._-]{1,120}$/;
const MAX_BYTES = 8 * 1024 * 1024;

function install({ ipcMain, app, log }) {
  const dir = path.join(app.getPath('userData'), 'saves');
  const fileOf = (key) => path.join(dir, encodeURIComponent(key) + '.sav');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch (e) {
    log?.info?.('saves: cannot create ' + dir + ': ' + e.message);
  }

  // every save file: { key: text }
  ipcMain.handle('southline-saves:readAll', () => {
    const out = {};
    let names = [];
    try {
      names = fs.readdirSync(dir);
    } catch (e) {
      return out;
    }
    for (const name of names) {
      if (!name.endsWith('.sav')) continue;
      const key = decodeURIComponent(name.slice(0, -4));
      if (!KEY_RE.test(key)) continue;
      try {
        out[key] = fs.readFileSync(path.join(dir, name), 'utf8');
      } catch (e) {
        // a file being replaced right now: skip it this time
      }
    }
    return out;
  });

  // { key: text | null } -> written atomically (temp file + rename); null deletes
  ipcMain.handle('southline-saves:write', (_e, batch) => {
    if (!batch || typeof batch !== 'object') return false;
    for (const [key, value] of Object.entries(batch)) {
      if (!KEY_RE.test(key)) continue;
      const file = fileOf(key);
      try {
        if (value === null || value === undefined) {
          fs.rmSync(file, { force: true });
          continue;
        }
        const text = String(value);
        if (text.length > MAX_BYTES) continue;
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, text, 'utf8');
        fs.renameSync(tmp, file);
      } catch (e) {
        log?.info?.('saves: write ' + key + ' failed: ' + e.message);
      }
    }
    return true;
  });

  return { dir };
}

module.exports = { install };

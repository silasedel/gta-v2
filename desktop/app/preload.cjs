// Southline desktop preload: tells the game it runs inside the desktop app, bridges smart mode (live NPC talk,
// desktop/app/voice/smart.cjs) and the save files (desktop/app/saves.cjs). Nothing else is exposed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('portSolanaDesktop', {
  isDesktop: true,
  platform: process.platform,
  electron: process.versions.electron,
  chrome: process.versions.chrome,
});

// smart mode: the page sends what the player said; audio and text stream back as events. No keys cross this bridge.
contextBridge.exposeInMainWorld('southlineVoice', {
  status: () => ipcRenderer.invoke('southline-voice:status'),
  ask: (req) => ipcRenderer.invoke('southline-voice:ask', req),
  cancel: (id) => ipcRenderer.invoke('southline-voice:cancel', id),
  onEvent: (cb) => {
    const f = (_e, ev) => cb(ev);
    ipcRenderer.on('southline-voice:event', f);
    return () => ipcRenderer.removeListener('southline-voice:event', f);
  },
});

// save files in the app's user data folder (desktop/app/saves.cjs): only save.* records cross this bridge
contextBridge.exposeInMainWorld('southlineSaves', {
  readAll: () => ipcRenderer.invoke('southline-saves:readAll'),
  write: (batch) => ipcRenderer.invoke('southline-saves:write', batch),
});

// Ask Chromium to keep this origin's storage (saves) even under disk pressure.
try {
  navigator.storage.persist().catch(() => {});
} catch (e) {
  // not fatal
}

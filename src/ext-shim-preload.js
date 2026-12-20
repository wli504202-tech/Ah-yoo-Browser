'use strict';
// Preload for extension popup windows (contextIsolation off so the shim
// patches the same chrome object the extension page scripts will use).
try { require('./ext-compat-shim.js'); } catch (e) { console.warn('[ahyoo] shim preload failed', e); }
try {
  const { ipcRenderer } = require('electron');
  window.__ahyooHostFetch = (url, init) => ipcRenderer.invoke('ext-bridge-fetch', { url, ...(init || {}) });
} catch {}

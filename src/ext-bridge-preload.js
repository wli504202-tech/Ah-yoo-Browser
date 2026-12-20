'use strict';
// Preload for the hidden per-extension bridge window. The compat shim in
// that page receives runtime messages from the extension service worker
// (tabs.create / sidePanel.open requests) and postMessages them here;
// we forward to the main process, which opens a real tab / side panel.
try { require('./ext-compat-shim.js'); } catch {}
try {
  const { ipcRenderer } = require('electron');
  window.__ahyooHostFetch = (url, init) => ipcRenderer.invoke('ext-bridge-fetch', { url, ...(init || {}) });
  window.addEventListener('message', e => {
    const d = e && e.data;
    if (!d) return;
    if (d.__ahyooOpenSidePanel) ipcRenderer.send('ext-bridge-sidepanel', d.extId || '');
    if (d.__ahyooTabsCreate) ipcRenderer.send('ext-bridge-open-tab', d.url || '');
  });
} catch {}

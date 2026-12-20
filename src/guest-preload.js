'use strict';
// Guest (webview tab) preload: bridges extension requests from the
// page/content-script world to the host renderer, and forces a uniform
// black layout on search engines BEFORE first paint (document_start), so
// results never flash white and never show half-white gradient blocks.
try {
  const { ipcRenderer } = require('electron');
  window.addEventListener('message', e => {
    const d = e && e.data;
    if (!d) return;
    if (d.__ahyooOpenSidePanel) ipcRenderer.sendToHost('ahyoo-open-sidepanel', d.extId || '');
    if (d.__ahyooCloseTab) ipcRenderer.sendToHost('ahyoo-close-tab');
    if (d.__ahyooActivateTab) ipcRenderer.sendToHost('ahyoo-activate-tab');
  });
} catch {}

(function darkSearch() {
  const host = location.hostname;
  const isSearch =
    (/(^|\.)google\.[a-z.]+$/.test(host) && location.pathname.startsWith('/search')) ||
    (host.endsWith('bing.com') && location.pathname.startsWith('/search')) ||
    host.endsWith('duckduckgo.com');
  if (!isSearch) return;
  const CSS = `
    html{background:#05050a!important;color-scheme:dark!important}
    body{background:#05050a!important;color:#e9e4ff!important}
    *:not(img):not(video):not(canvas):not(svg):not(path){
      background-color:transparent!important;background-image:none!important;
      box-shadow:none!important;text-shadow:none!important;border-color:rgba(168,85,247,.28)!important}
    div,span,p,li,td,th,h1,h2,h3,h4,label,strong,em{color:#e9e4ff!important}
    a{color:#c4b5fd!important}a:visited{color:#f0abfc!important}
    a h3,h3 a{color:#d8ccff!important}
    cite{color:#6ee7b7!important}
    input,textarea,select,button{
      background:#161130!important;color:#ffffff!important;
      border:1px solid rgba(168,85,247,.5)!important;border-radius:10px!important}
    input::placeholder,textarea::placeholder{color:#9d94c9!important}
    [role="listbox"],[role="menu"],[role="dialog"],ul[role="listbox"]{
      background:#100c26!important;border:1px solid rgba(168,85,247,.45)!important;border-radius:14px!important}
    [role="option"]:hover,[role="menuitem"]:hover{background:#241a4d!important}
    header,footer,nav,form[role="search"]{background:#0a0718!important}
    hr{border-color:rgba(168,85,247,.3)!important}
    ::-webkit-scrollbar{width:10px}::-webkit-scrollbar-thumb{background:#3b2a6e!important;border-radius:6px}
    ::-webkit-scrollbar-track{background:#05050a!important}
  `;
  const inject = () => {
    const root = document.head || document.documentElement;
    if (!root) return;
    if (!document.getElementById('ahyoo-dark-search')) {
      const style = document.createElement('style');
      style.id = 'ahyoo-dark-search';
      style.textContent = CSS;
      root.appendChild(style);
    }
    if (document.documentElement) document.documentElement.style.setProperty('background', '#05050a', 'important');
  };
  inject();
  // Re-assert after DOM ready and when the SPA swaps nodes (Google does).
  document.addEventListener('DOMContentLoaded', inject);
  try {
    new MutationObserver(() => inject()).observe(document.documentElement, { childList: true });
  } catch {}
})();

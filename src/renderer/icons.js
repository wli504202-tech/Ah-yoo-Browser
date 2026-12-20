'use strict';
// Self-drawn vector icon set (hand-authored SVG paths, bundled locally).
// No emoji / symbol-font glyphs are used as UI icons anywhere in the app;
// brand logos remain the real brand images in assets/icons.
(function () {
  const P = {
    music: '<path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>',
    download: '<path d="M12 4v11m0 0 4.5-4.5M12 15 7.5 10.5"/><path d="M4.5 19.5h15"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    dots: '<circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/>',
    minus: '<path d="M5 12h14"/>',
    square: '<rect x="5.5" y="5.5" width="13" height="13" rx="2"/>',
    restore: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6.5A1.5 1.5 0 0 0 14.5 5h-8A1.5 1.5 0 0 0 5 6.5v8A1.5 1.5 0 0 0 6.5 16H8"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    back: '<path d="M19 12H5m0 0 6-6m-6 6 6 6"/>',
    forward: '<path d="M5 12h14m0 0-6-6m6 6-6 6"/>',
    reload: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3.5V8h-4.5"/>',
    home: '<path d="m4 11 8-7 8 7"/><path d="M6.5 9.5V20h11V9.5"/><path d="M10 20v-5h4v5"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><circle cx="12" cy="15.2" r="1.5" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    'chev-up': '<path d="m5 15 7-7 7 7"/>',
    'chev-down': '<path d="m5 9 7 7 7-7"/>',
    'chev-left': '<path d="m15 5-7 7 7 7"/>',
    'chev-right': '<path d="m9 5 7 7-7 7"/>',
    prev: '<path d="M6 5v14"/><path d="M18.5 6.5v11L9 12z" fill="currentColor" stroke="none"/>',
    next: '<path d="M18 5v14"/><path d="M5.5 6.5v11L15 12z" fill="currentColor" stroke="none"/>',
    play: '<path d="M7.5 5v14L19 12z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
    spark: '<path d="M12 3.5 13.8 10 20.5 12 13.8 14 12 20.5 10.2 14 3.5 12 10.2 10z" fill="currentColor" stroke="none"/>',
    send: '<path d="M4.5 12 20 4.5 13.5 20l-2.3-5.7z"/><path d="M11.2 14.3 20 4.5"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.8"/>',
    external: '<path d="M9 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19h11A1.5 1.5 0 0 0 19 17.5V15"/><path d="M14 5h5v5"/><path d="M19 5l-7.5 7.5"/>',
    history: '<path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3"/><path d="M4.5 12H3m1.5 0L6 9.5"/><path d="M12 8v4.5l3 1.8"/>',
    puzzle: '<path d="M10 4.5a2 2 0 1 1 4 0c0 .6.4 1 1 1h3.5v4c-.6 0-1 .4-1 1a2 2 0 1 0 0 4c.6 0 1 .4 1 1v3.5H15c0-.6-.4-1-1-1a2 2 0 1 0-4 0c0 .6-.4 1-1 1H5.5V15c.6 0 1-.4 1-1a2 2 0 1 0 0-4c-.6 0-1-.4-1-1V5.5H9c.6 0 1-.4 1-1z"/>',
    studio: '<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h4l2 2.5h7A1.5 1.5 0 0 1 20 10v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><path d="m10 11 4.5 2.8L10 16.5z"/>',
    key: '<circle cx="8" cy="15.5" r="4.5"/><path d="m11.2 12.3 8-8"/><path d="M16.5 7l3 3M13.8 9.7l2.4 2.4"/>',
    bolt: '<path d="M13 3 5 13.5h5L9.5 21 18 10h-5.2z"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v2.6M12 17.9v2.6M3.5 12h2.6M17.9 12h2.6M6 6l1.8 1.8M16.2 16.2 18 18M18 6l-1.8 1.8M7.8 16.2 6 18"/>',
    check: '<path d="m4.5 12.5 5 5L19.5 7"/>',
    volume: '<path d="M4 10v4h3.5L12 18V6l-4.5 4z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2m-7.5 0 1 13h9l1-13"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5z"/>',
    shield: '<path d="M12 3.5 5 6v5.5c0 4.4 3 7.4 7 9 4-1.6 7-4.6 7-9V6z"/><path d="m9 11.5 2.2 2.2L15.5 9.5"/>',
    chat: '<path d="M5 5.5h14A1.5 1.5 0 0 1 20.5 7v8A1.5 1.5 0 0 1 19 16.5H9l-4.5 3.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8.5 10h7M8.5 13h4.5"/>',
    cpu: '<rect x="7" y="7" width="10" height="10" rx="2"/><rect x="10.2" y="10.2" width="3.6" height="3.6" rx="1"/><path d="M9.5 7V4M14.5 7V4M9.5 20v-3M14.5 20v-3M7 9.5H4M7 14.5H4M20 9.5h-3M20 14.5h-3"/>',
    backspace: '<path d="M9.5 5.5H19a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 18.5H9.5L4 12z"/><path d="m11.5 9.5 5 5m0-5-5 5"/>',
    wave: '<path d="M3 12c2.5-5 5-5 7.5 0s5 5 7.5 0 2.2-3.4 3-2.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M4 4l16 16"/><path d="M9.9 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17.6 17.6 0 0 1-3.3 3.9M6 8.5A16.9 16.9 0 0 0 2.5 12S6 18 12 18c1.2 0 2.3-.2 3.3-.6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/>',
    expand: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  store: '<path d="M4.5 9.5 6 4h12l1.5 5.5"/><path d="M4.5 9.5a2.8 2.8 0 0 0 5.6 0 2.8 2.8 0 0 0 3.8 0 2.8 2.8 0 0 0 5.6 0"/><path d="M5.5 12.5V20h13v-7.5"/><path d="M9.5 20v-4.5h5V20"/>',
    'star-filled': '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="currentColor" stroke="none"/>',
    chart: '<path d="M4.5 4.5v15h15"/><path d="M8 16v-5M12 16V8M16 16v-8"/>',
    gamepad: '<path d="M7.5 8h9a5 5 0 0 1 4.9 6.1l-.7 2.7a2.4 2.4 0 0 1-4.1 1L15 16H9l-1.6 1.8a2.4 2.4 0 0 1-4.1-1l-.7-2.7A5 5 0 0 1 7.5 8z"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="16" cy="11.5" r="1" fill="currentColor" stroke="none"/><circle cx="18" cy="13.5" r="1" fill="currentColor" stroke="none"/>',
    tool: '<path d="M14.5 6.5a4.2 4.2 0 0 1 5.6-4L17.5 5l2.5 2.5 2.5-2.6a4.2 4.2 0 0 1-5.5 4L8 18a2.1 2.1 0 0 1-3-3z"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3.5V8h-4.5"/>',
  };
  function svg(name, size) {
    const body = P[name] || P.spark;
    const s = size || 20;
    return `<svg class="ui-icon" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }
  window.AhyooIcons = {
    svg,
    has: name => !!P[name],
    // Fill every [data-icon] placeholder under root (default: document).
    hydrate(root) {
      (root || document).querySelectorAll('[data-icon]').forEach(el => {
        if (el.dataset.iconDone) return;
        el.dataset.iconDone = '1';
        el.innerHTML = svg(el.dataset.icon, Number(el.dataset.iconSize) || 20);
      });
    },
    set(el, name, size) { if (el) el.innerHTML = svg(name, size); },
  };
  document.addEventListener('DOMContentLoaded', () => window.AhyooIcons.hydrate());
})();

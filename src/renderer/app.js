'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const PROVIDERS = {
  google: ['Google', 'google', q => `https://www.google.com/search?q=${encodeURIComponent(q)}`],
  bing: ['Bing', 'bing', q => `https://www.bing.com/search?q=${encodeURIComponent(q)}`],
  chatgpt: ['ChatGPT', 'chatgpt', q => `https://chatgpt.com/?q=${encodeURIComponent(q)}`],
  gemini: ['Gemini', 'gemini', q => `https://gemini.google.com/app?q=${encodeURIComponent(q)}`],
  grok: ['Grok', 'grok', q => `https://grok.com/?q=${encodeURIComponent(q)}`],
  claude: ['Claude', 'claude', q => `https://claude.ai/new?q=${encodeURIComponent(q)}`],
  perplexity: ['Perplexity', 'perplexity', q => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`],
  youtube: ['YouTube', 'youtube', q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`],
  bilibili: ['Bilibili', 'bilibili', q => `https://search.bilibili.com/all?keyword=${encodeURIComponent(q)}`],
};
const PNG_ICONS = new Set(['ahyoo', 'canva', 'chatgpt', 'copilot', 'grok', 'minecraft', 'slack', 'vscode']);
const iconUrl = name => `../../assets/icons/${name}.${PNG_ICONS.has(name) ? 'png' : 'svg'}`;
function iconImg(name, cls) {
  const img = document.createElement('img');
  if (cls) img.className = cls;
  img.src = iconUrl(name);
  img.onerror = () => { if (!img.dataset.alt) { img.dataset.alt = 1; img.src = `../../assets/icons/${name}.${PNG_ICONS.has(name) ? 'svg' : 'png'}`; } };
  return img;
}
const isUrl = t => !/\s/.test(t) && (/^https?:\/\//i.test(t) || /^localhost(:\d+)?/.test(t) || /^[^\s.]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(t));
const resolveInput = (t, p) => isUrl(t.trim()) ? (/^https?:\/\//i.test(t.trim()) ? t.trim() : 'https://' + t.trim()) : PROVIDERS[p || state.settings.provider][2](t.trim());

const state = {
  settings: {}, tabs: [], activeId: null, nextTabId: 1, extensions: [],
  history: [], bookmarks: [], downloads: [], info: {},
  sitePerms: {},
  music: { list: [
    { name: 'Game On!（Ah yoo~ 主題曲 1）', url: '../../assets/game-on-1.ogg', builtin: true },
    { name: 'Game On!（Ah yoo~ 主題曲 2）', url: '../../assets/game-on-2.ogg', builtin: true },
    { name: 'Close To Me 一點點', url: '../../assets/startup-music.m4a', builtin: true },
  ], index: 0, playing: false, mode: 'all', ducked: false },
};
let toastTimer = 0;
function toast(msg, kind) {
  const el = $('#toast');
  el.textContent = msg; el.className = kind || '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 4200);
}

// ================= tabs =================
function createTab(url, opts = {}) {
  const tab = { id: state.nextTabId++, url: url || 'about:home', title: '新分頁', favicon: null, view: null, sleeping: false, zoom: 1, internal: null };
  state.tabs.push(tab);
  if (tab.url.startsWith('ahyoo://')) tab.internal = tab.url.slice(8);
  else if (tab.url !== 'about:home') attachView(tab, tab.url);
  renderTabs();
  if (!opts.background) activateTab(tab.id);
  saveSession();
  return tab;
}
function attachView(tab, url) {
  const view = document.createElement('webview');
  view.setAttribute('partition', 'persist:ahyoo');
  view.setAttribute('allowpopups', '');
  try { view.setAttribute('preload', new URL('../guest-preload.js', location.href).href); } catch {}
  view.addEventListener('ipc-message', e => {
    if (e.channel === 'ahyoo-open-sidepanel') openExtensionSidePanel(e.args && e.args[0]);
    if (e.channel === 'ahyoo-close-tab') closeTab(tab.id);
    if (e.channel === 'ahyoo-activate-tab') activateTab(tab.id);
  });
  try { view.setMaxListeners && view.setMaxListeners(30); } catch {}
  view.src = url;
  tab.view = view; tab.sleeping = false;
  $('#webviews').appendChild(view);
  const started = performance.now();
  view.addEventListener('page-title-updated', e => { tab.title = e.title; renderTabs(); });
  view.addEventListener('page-favicon-updated', e => { if (e.favicons && e.favicons[0]) { tab.favicon = e.favicons[0]; renderTabs(); } });
  view.addEventListener('did-navigate', e => onNavigate(tab, e.url));
  view.addEventListener('did-navigate-in-page', e => { if (e.isMainFrame) onNavigate(tab, e.url, true); });
  view.addEventListener('dom-ready', () => { injectDark(tab); applyTabSound(tab); });
  view.addEventListener('did-start-loading', () => { tab.loading = true; injectDark(tab); if (tab.id === state.activeId) AhyooIcons.set($('#nav-reload'),'x',17); });
  view.addEventListener('did-stop-loading', () => {
    tab.loading = false;
    if (tab.id === state.activeId) AhyooIcons.set($('#nav-reload'),'reload',19);
    const secs = ((performance.now() - started) / 1000).toFixed(2);
    if (tab.searchStarted) { showSearchStats(secs); tab.searchStarted = false; }
    injectDark(tab);
    updateNavButtons();
  });
  view.addEventListener('did-fail-load', e => {
    if (e.errorCode !== -3 && e.isMainFrame) toast('載入失敗：' + e.errorDescription, 'error');
  });
  return view;
}
function onNavigate(tab, url, inPage) {
  tab.url = url;
  applyTabSound(tab);
  if (tab.id === state.activeId) { $('#url-input').value = url; updateNavButtons(); updateBookmarkStar(); updateSiteLock(); }
  if (!inPage && /^https?:/.test(url)) {
    state.history.unshift({ url, title: tab.title, time: Date.now() });
    state.history = state.history.slice(0, 500);
    clearTimeout(onNavigate._t); onNavigate._t = setTimeout(() => window.ahyoo.storeSet('history', state.history), 600);
  }
  saveSession();
}
function injectDark(tab) {
  if (!state.settings.darkWeb || !tab.view) return;
  // Black search layout: force dark on search engines, never white
  if (!/(google\.[^/]+\/search|bing\.com\/search|duckduckgo\.com)/.test(tab.url)) return;
  if (tab._darkInjectedFor === tab.url) return;
  tab._darkInjectedFor = tab.url;
  tab.view.insertCSS(`
    html{background:#05050a!important;color-scheme:dark!important}
    body{background:#05050a!important;color:#e9e4ff!important}
    *:not(img):not(video):not(canvas):not(svg):not(path){background-color:transparent!important;background-image:none!important;box-shadow:none!important;text-shadow:none!important;border-color:rgba(168,85,247,.28)!important}
    div,span,p,li,td,th,h1,h2,h3,h4,label,strong,em{color:#e9e4ff!important}
    a{color:#c4b5fd!important}a:visited{color:#f0abfc!important}cite{color:#6ee7b7!important}
    input,textarea,select,button{background:#161130!important;color:#fff!important;border:1px solid rgba(168,85,247,.5)!important;border-radius:10px!important}
    [role="listbox"],[role="menu"],[role="dialog"]{background:#100c26!important}
    header,footer,nav,form[role="search"]{background:#0a0718!important}
  `).catch(() => {});
}
function activeTab() { return state.tabs.find(t => t.id === state.activeId); }
function activateTab(id) {
  state.activeId = id;
  const tab = activeTab();
  for (const t of state.tabs) if (t.view) t.view.classList.toggle('hidden-view', t.id !== id);
  const home = tab.url === 'about:home';
  $('#home').classList.toggle('hidden', !home);
  $('#webviews').classList.toggle('hidden', home || !!tab.internal);
  $('#internal').classList.toggle('hidden', !tab.internal);
  $('#addressbar').classList.toggle('hidden', home);
  if (home) { AhyooWave.start(); } else { AhyooWave.stop(); }
  setMusicScene(home || tab.internal === 'music');
  if (tab.internal) renderInternal(tab.internal);
  if (!home && !tab.internal) $('#url-input').value = tab.url;
  if (tab.sleeping && tab.url !== 'about:home' && !tab.internal) { attachView(tab, tab.url); tab.view.classList.remove('hidden-view'); }
  renderTabs(); updateNavButtons(); renderBookmarksBar(); updateBookmarkStar(); updateSiteLock();
  document.title = tab.title + ' — Ah yoo~ Browser';
}
function closeTab(id) {
  const i = state.tabs.findIndex(t => t.id === id);
  if (i < 0) return;
  const tab = state.tabs[i];
  if (tab.view) tab.view.remove();
  state.tabs.splice(i, 1);
  if (!state.tabs.length) { createTab('about:home'); return; }
  if (state.activeId === id) activateTab(state.tabs[Math.min(i, state.tabs.length - 1)].id);
  else renderTabs();
  saveSession();
}
function sleepTab(tab) {
  if (!tab.view || tab.id === state.activeId) return;
  tab.view.remove(); tab.view = null; tab.sleeping = true; renderTabs();
}
function navigate(tab, url) {
  tab.internal = null;
  if (url === 'about:home') { tab.url = url; tab.title = '新分頁'; if (tab.view) { tab.view.remove(); tab.view = null; } }
  else if (url.startsWith('ahyoo://')) { tab.url = url; tab.internal = url.slice(8); if (tab.view) { tab.view.remove(); tab.view = null; } }
  else {
    tab.url = url;
    if (!tab.view) attachView(tab, url);
    else tab.view.loadURL(url);
  }
  if (tab.id === state.activeId) activateTab(tab.id); else renderTabs();
  saveSession();
}
function renderTabs() {
  const wrap = $('#tabs'); wrap.innerHTML = '';
  for (const tab of state.tabs) {
    const el = document.createElement('div');
    el.className = 'tab' + (tab.id === state.activeId ? ' active' : '') + (tab.sleeping ? ' sleeping' : '');
    const fav = document.createElement('img'); fav.className = 'fav';
    fav.src = tab.favicon || '../../assets/icon-512.png';
    fav.onerror = () => fav.src = '../../assets/icon-512.png';
    const title = document.createElement('span'); title.className = 't-title';
    title.textContent = tab.url === 'about:home' ? '阿柚 ah yoo~ · 起始頁' : tab.title;
    const close = document.createElement('button'); close.className = 't-close'; close.innerHTML = AhyooIcons.svg('x',12);
    close.onclick = e => { e.stopPropagation(); closeTab(tab.id); };
    el.append(fav, title, close);
    el.onclick = () => activateTab(tab.id);
    el.onauxclick = e => { if (e.button === 1) closeTab(tab.id); };
    wrap.appendChild(el);
  }
}
function updateNavButtons() {
  const tab = activeTab();
  const v = tab && tab.view;
  let back = false, fwd = false;
  try { if (v && v.isConnected && v.getWebContentsId()) { back = v.canGoBack(); fwd = v.canGoForward(); } } catch {}
  $('#nav-back').disabled = !back;
  $('#nav-forward').disabled = !fwd;
  $('#zoom-label').textContent = Math.round((tab ? tab.zoom : 1) * 100) + '%';
}
let saveSessionTimer = 0;
function saveSession() {
  clearTimeout(saveSessionTimer);
  saveSessionTimer = setTimeout(() => {
    window.ahyoo.storeSet('session', state.tabs.map(t => ({ url: t.url, title: t.title })));
  }, 400);
}

// ================= search wave transition =================
let searchAnim = 0;
function doSearch(text, providerId) {
  const q = String(text || '').trim();
  if (!q) return;
  const url = resolveInput(q, providerId);
  const tab = activeTab();
  $('#side-panel').classList.remove('open'); // AI panel must not cover results
  window.__suppressEdgePanelUntil = Date.now() + 2500;
  duckMusic(true);
  const started = performance.now();
  const finish = () => {
    tab.searchStarted = true; tab.searchT0 = started;
    navigate(tab, url);
    setTimeout(() => { // stats even if page keeps loading in background
      if (tab.searchStarted) { tab.searchStarted = false; showSearchStats(((performance.now() - started) / 1000).toFixed(2)); }
    }, 4000);
    setTimeout(() => duckMusic(false), 2600);
  };
  if (!state.settings.searchFx || tab.url !== 'about:home') { finish(); return; }
  // Black ocean wave sweeps left -> right; results revealed behind the wave front
  const overlay = $('#search-wave');
  if (overlay.parentElement !== document.body) document.body.appendChild(overlay);
  const canvas = $('#search-wave-canvas');
  overlay.classList.remove('hidden');
  const dpr = Math.min(1.5, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = innerWidth, H = innerHeight, t0 = performance.now(), DUR = 1150;
  let navigated = false;
  cancelAnimationFrame(searchAnim);
  const step = now => {
    const p = Math.min(1, (now - t0) / DUR);
    const ease = 1 - Math.pow(1 - p, 3);
    const front = ease * (W + 260) - 130;
    ctx.clearRect(0, 0, W, H);
    // black sea AHEAD of the wave front (right side); results are revealed
    // behind the front (left side) as it sweeps left -> right
    ctx.beginPath();
    ctx.moveTo(W, 0);
    for (let y = 0; y <= H; y += 16) {
      const x = front + Math.sin(y / H * 7 - now / 160) * 46 + Math.sin(y / H * 15 - now / 110) * 18;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath();
    const g = ctx.createLinearGradient(front, 0, W, 0);
    g.addColorStop(0, 'rgba(16,10,36,0.97)'); g.addColorStop(1, 'rgba(3,3,10,0.99)');
    ctx.fillStyle = g; ctx.fill();
    // neon crest
    for (const [hue, off, alpha] of [['168,85,247', 0, .95], ['34,211,238', 26, .6], ['236,72,153', 52, .45]]) {
      ctx.strokeStyle = `rgba(${hue},${alpha})`; ctx.lineWidth = off === 0 ? 4 : 2.4;
      ctx.shadowColor = `rgba(${hue},.95)`; ctx.shadowBlur = 26;
      ctx.beginPath();
      for (let y = 0; y <= H; y += 12) {
        const x = front + off + Math.sin(y / H * 7 - now / 160) * 46 + Math.sin(y / H * 15 - now / 110) * 18;
        y === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    if (p > 0.18 && !navigated) { navigated = true; finish(); }
    if (p < 1) searchAnim = requestAnimationFrame(step);
    else overlay.classList.add('hidden');
  };
  searchAnim = requestAnimationFrame(step);
}
async function showSearchStats(secs) {
  let mbps = null, rtt = null;
  try {
    const t0 = performance.now();
    await fetch('https://www.google.com/generate_204', { mode: 'no-cors', cache: 'no-store' });
    rtt = Math.round(performance.now() - t0);
    mbps = rtt > 0 ? Math.max(1, Math.round(1400 / rtt)) : 100;
  } catch {}
  const loadSecs = parseFloat(secs) || 9;
  const grade = mbps ? (mbps >= 50 && rtt <= 40 ? '優' : mbps >= 20 && rtt <= 90 ? '好' : mbps >= 5 && rtt <= 180 ? '普通' : mbps >= 1.5 ? '有點爛' : '爛')
    : (loadSecs < 0.8 ? '優' : loadSecs < 1.8 ? '好' : loadSecs < 3.5 ? '普通' : loadSecs < 6 ? '有點爛' : '爛');
  $('#search-stats').textContent = `${secs}s · ${mbps ? mbps + ' Mbps' : '網速以載入時間估計'} · 訊號${grade}`;
}

// ================= music =================
const audio = $('#music-audio');
let audioCtx = null, analyserNode = null;
function ensureAudioGraph() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = audioCtx.createMediaElementSource(audio);
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 512; analyserNode.smoothingTimeConstant = 0.82;
    src.connect(analyserNode); analyserNode.connect(audioCtx.destination);
    AhyooWave.setAnalyser(analyserNode);
  } catch (e) { console.warn('audio graph', e); }
}
// Smooth music fade: full on home / music center, fades to silence on web
// tabs, fades back in when returning home or opening a new home tab.
// Search ducking is a separate, gentler multiplier. Never instant-cut.
const musicFade = { scene: 1, sceneTarget: 1, duck: 1, duckTarget: 1, raf: 0 };
function applyMusicVolume() {
  const base = state.settings.musicVolume ?? 0.8;
  audio.volume = Math.max(0, Math.min(1, base * musicFade.scene * musicFade.duck));
}
function rampMusic() {
  cancelAnimationFrame(musicFade.raf);
  const fromScene = musicFade.scene, fromDuck = musicFade.duck;
  const toScene = musicFade.sceneTarget, toDuck = musicFade.duckTarget;
  const t0 = performance.now(), DUR = 1800;
  const step = now => {
    const p = Math.min(1, (now - t0) / DUR);
    const e = p * p * (3 - 2 * p); // smoothstep
    musicFade.scene = fromScene + (toScene - fromScene) * e;
    musicFade.duck = fromDuck + (toDuck - fromDuck) * e;
    applyMusicVolume();
    if (p < 1) musicFade.raf = requestAnimationFrame(step);
  };
  musicFade.raf = requestAnimationFrame(step);
}
function setMusicScene(onHome) {
  const target = onHome ? 1 : 0;
  if (musicFade.sceneTarget === target) return;
  musicFade.sceneTarget = target;
  rampMusic();
}
function duckMusic(on) {
  state.music.ducked = on;
  musicFade.duckTarget = on ? 0.22 : 1;
  rampMusic();
}
// A track saved by an older build may carry a dead Windows file URL
// (file://C%3A/...). Repair from the stored path when we have one, and
// fall back to the file name when metadata cannot be read.
function fileUrlFromPath(p) {
  const norm = String(p).replace(/\\/g, '/');
  if (norm.startsWith('//')) // UNC \\server\share\file
    return 'file://' + norm.slice(2).split('/').map(encodeURIComponent).join('/');
  const parts = norm.split('/');
  const enc = parts.map((seg, i) => (i === 0 && /^[A-Za-z]:$/.test(seg)) ? seg : encodeURIComponent(seg)).join('/');
  return 'file://' + (enc.startsWith('/') ? '' : '/') + enc;
}
function repairTrackUrl(track) {
  if (track.path) return fileUrlFromPath(track.path);
  if (typeof track.url === 'string')
    return track.url.replace(/^file:\/\/([A-Za-z])%3A\//i, 'file:///$1:/');
  return track.url;
}
function trackDisplayName(track) {
  if (track.name) return track.name;
  const src = track.path || track.url || '';
  try { return decodeURIComponent(src.split(/[\\/]/).pop().replace(/\.[^.]+$/, '')) || '未命名音樂'; }
  catch { return '未命名音樂'; }
}
let musicPlaySeq = 0;
let musicAnnounceSeq = 0;
function playTrack(index, announce) {
  const list = state.music.list;
  if (!list.length) return;
  state.music.index = ((index % list.length) + list.length) % list.length;
  const track = list[state.music.index];
  track.name = trackDisplayName(track);
  const seq = ++musicPlaySeq;
  if (announce) musicAnnounceSeq = seq;
  state.music.error = null;
  state.music.loading = true;
  ensureAudioGraph();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  audio.src = repairTrackUrl(track);
  audio.load();
  applyMusicVolume();
  updateNowPlaying(); // shows 載入中, never a fake 正在播放
  const p = audio.play();
  if (p) p.catch(err => handlePlayError(track, err, seq));
  analyzeTrack(track);
}
function handlePlayError(track, err, seq) {
  if (seq !== musicPlaySeq) return; // a newer track already took over
  state.music.loading = false;
  if (err && err.name === 'NotAllowedError') {
    state.music.error = null;
    updateNowPlaying();
    if (!handlePlayError._warned) {
      handlePlayError._warned = true;
      toast('音樂被自動播放政策擋下，點一下畫面或播放鍵就會開始（只擋這一次）', 'error');
    }
    const unlock = () => { ensureAudioGraph(); if (audioCtx) audioCtx.resume(); audio.play().catch(e => handlePlayError(track, e, seq)); };
    addEventListener('pointerdown', unlock, { once: true });
    addEventListener('keydown', unlock, { once: true });
    return;
  }
  const reason = (err && (err.message || err.name)) || '未知錯誤';
  state.music.error = reason;
  track._error = reason;
  updateNowPlaying();
  toast(`播不出來：${trackDisplayName(track)}（${reason}）。檔案可能不存在或格式不支援，UI 不會假裝播放中`, 'error');
}
function toggleMusic() {
  ensureAudioGraph();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  if (!audio.paused) { audio.pause(); return; }
  if (state.music.error || !audio.src) { playTrack(state.music.index, true); return; }
  const seq = musicPlaySeq;
  audio.play().catch(err => handlePlayError(state.music.list[state.music.index], err, seq));
}
function nextTrack(manual) {
  const { list, index, mode } = state.music;
  if (list.length < 2) { audio.currentTime = 0; toggleMusic(); if (manual) toast('播放清單只有一首，已從頭播放'); return; }
  let n;
  if (mode === 'one' && !manual) n = index;
  else if (mode === 'shuffle') { do { n = Math.floor(Math.random() * list.length); } while (n === index); }
  else n = (index + 1) % list.length;
  playTrack(n, manual);
}
function updateNowPlaying() {
  const track = state.music.list[state.music.index];
  const reallyPlaying = !audio.paused && !state.music.error;
  $('#np-title').textContent = track ? trackDisplayName(track) : '—';
  const label = $('#np-label');
  if (label) label.textContent = state.music.error ? '播放失敗'
    : state.music.loading && audio.paused ? '載入中'
    : reallyPlaying ? '正在播放' : '已暫停';
  AhyooIcons.set($('#np-toggle'), reallyPlaying ? 'pause' : 'play', 17);
  $$('#np-bars i').forEach(b => b.style.height = reallyPlaying ? (35 + Math.random() * 65) + '%' : '22%');
  const el = $('#music-now-title'); if (el) el.textContent = track ? trackDisplayName(track) : '—';
  const head = $('#music-now-head');
  if (head) head.textContent = state.music.error ? '播放失敗' : reallyPlaying ? '正在播放' : state.music.loading && audio.paused ? '載入中' : '已暫停';
  const tgl = $('#music-toggle-btn');
  if (tgl) tgl.innerHTML = reallyPlaying ? AhyooIcons.svg('pause',16) + ' 暫停' : AhyooIcons.svg('play',16) + ' 播放';
  $$('.track-row').forEach((r, i) => {
    r.classList.toggle('playing', i === state.music.index && reallyPlaying);
    r.classList.toggle('error', !!(state.music.list[i] && state.music.list[i]._error));
  });
}
setInterval(() => { if (!audio.paused && !state.music.error) $$('#np-bars i').forEach(b => b.style.height = (25 + Math.random() * 75) + '%'); }, 180);
audio.addEventListener('ended', () => nextTrack(false));
audio.addEventListener('playing', () => {
  state.music.loading = false; state.music.error = null;
  const track = state.music.list[state.music.index];
  if (track) track._error = null;
  updateNowPlaying();
  if (musicAnnounceSeq === musicPlaySeq && track) { musicAnnounceSeq = 0; toast('正在播放：' + trackDisplayName(track), 'success'); }
});
audio.addEventListener('waiting', () => { state.music.loading = true; updateNowPlaying(); });
audio.addEventListener('pause', updateNowPlaying);
audio.addEventListener('error', () => {
  if (!audio.src) return;
  const track = state.music.list[state.music.index];
  const code = audio.error && audio.error.code;
  const reason = { 1: '載入被中止', 2: '網路/檔案讀取錯誤', 3: '解碼失敗（格式可能不支援）', 4: '找不到檔案或格式不支援' }[code] || ('媒體錯誤 ' + code);
  // play() rejection reports the same failure; only toast once per track try
  if (state.music.error) { updateNowPlaying(); return; }
  state.music.loading = false; state.music.error = reason;
  if (track) track._error = reason;
  updateNowPlaying();
  toast(`播不出來：${track ? trackDisplayName(track) : ''}（${reason}）`, 'error');
});
const analysisCache = JSON.parse(localStorage.getItem('ahyoo-analysis-v2') || '{}');
const analysisStatus = {}; // key -> status text
const analysisFailedAt = {};
function analysisKey(track) { return (track.path || repairTrackUrl(track)) + '|' + trackDisplayName(track); }
function fmtDur(sec) {
  if (!isFinite(sec) || sec == null) return '長度未知';
  return Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
}
function setAnalysisStatus(track, text) {
  analysisStatus[analysisKey(track)] = text;
  const el = document.getElementById('analysis-status');
  if (el && state.music.list[state.music.index] === track) el.textContent = text;
  $$('.track-analysis').forEach(el2 => {
    if (el2.dataset.key === analysisKey(track)) el2.textContent = text;
  });
}
// Real analysis: read the bytes through the main process (renderer fetch
// cannot read file://), decode, compute duration / RMS / 64-bin peaks.
// Metadata failure never kills the track: name falls back to the file
// name and playback state comes from the audio element, not analysis.
let analysisQueue = Promise.resolve();
function analyzeTrack(track) {
  // Serialize decodes: boot analysis of a 3MB builtin + an imported track
  // decoding at once can stall a low-end machine (and the UI with it).
  const run = () => {
    if (state.music.list[state.music.index] !== track
        && !(analysisCache[analysisKey(track)] && analysisCache[analysisKey(track)].peaks)) {
      setAnalysisStatus(track, '尚未分析');
      return null;
    }
    return analyzeTrackInner(track);
  };
  const result = analysisQueue.then(run, run);
  analysisQueue = result.catch(() => {});
  return result;
}
async function analyzeTrackInner(track) {
  const key = analysisKey(track);
  if (analysisCache[key] && analysisCache[key].peaks) { setAnalysisStatus(track, `已分析（快取）：${fmtDur(analysisCache[key].duration)} · 波形 ${analysisCache[key].peaks.length} 段`); return analysisCache[key]; }
  if (analyzeTrack._inflight && analyzeTrack._inflight[key]) return analyzeTrack._inflight[key];
  if (analysisFailedAt[key] && Date.now() - analysisFailedAt[key] < 60000) return null;
  setAnalysisStatus(track, '分析中…');
  analyzeTrack._inflight = analyzeTrack._inflight || {};
  let resolveInflight;
  analyzeTrack._inflight[key] = new Promise(r => { resolveInflight = r; });
  const done = result => { delete analyzeTrack._inflight[key]; resolveInflight(result); return result; };
  try {
    let buf;
    if (/^https?:/i.test(track.url || '') && !track.path) {
      const res = await fetch(track.url);
      if (!res.ok) throw new Error('讀不到音訊檔 HTTP ' + res.status);
      buf = await res.arrayBuffer();
    } else {
      const r = await window.ahyoo.musicRead({ path: track.path || null, url: repairTrackUrl(track) });
      if (!r.ok) throw new Error(r.error || '讀不到音訊檔');
      buf = r.data instanceof ArrayBuffer ? r.data
        : r.data.buffer.slice(r.data.byteOffset, r.data.byteOffset + r.data.byteLength);
    }
    // Decode offline: the live AudioContext may be suspended (autoplay
    // policy / no audio device) and decodeAudioData on it can stall.
    const ctx = new OfflineAudioContext(2, 1, 44100);
    const decoded = await Promise.race([
      ctx.decodeAudioData(buf.slice(0)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('解碼逾時')), 20000)),
    ]);
    const bins = 64, peaks = [];
    let sumSq = 0, counted = 0;
    const chans = [decoded.getChannelData(0)];
    if (decoded.numberOfChannels > 1) chans.push(decoded.getChannelData(1));
    const per = Math.max(1, Math.floor(chans[0].length / bins));
    const step = Math.max(1, Math.floor(per / 512));
    for (let b = 0; b < bins; b++) {
      let peak = 0;
      const start = b * per;
      for (let i = start; i < Math.min(start + per, chans[0].length); i += step) {
        for (const ch of chans) {
          const v = Math.abs(ch[i]);
          if (v > peak) peak = v;
        }
        sumSq += chans[0][i] * chans[0][i]; counted++;
      }
      peaks.push(Math.round(peak * 1000) / 1000);
    }
    const rms = Math.sqrt(sumSq / Math.max(1, counted));
    const result = {
      duration: decoded.duration, sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels, peaks,
      rms: Math.round(rms * 10000) / 10000,
      loudnessDb: rms > 0 ? Math.round(20 * Math.log10(rms) * 10) / 10 : -60,
      at: Date.now(),
    };
    analysisCache[key] = result;
    try { localStorage.setItem('ahyoo-analysis-v2', JSON.stringify(analysisCache)); } catch {}
    setAnalysisStatus(track, `已分析：${fmtDur(result.duration)} · 響度 ${result.loudnessDb} dB · 波形 ${bins} 段（快取）`);
    return done(result);
  } catch (e) {
    // Fallback: metadata duration only. Playback continues regardless.
    try {
      const dur = await new Promise((resolve, reject) => {
        const probe = new Audio();
        const to = setTimeout(() => reject(new Error('metadata 逾時')), 6000);
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => { clearTimeout(to); resolve(probe.duration); };
        probe.onerror = () => { clearTimeout(to); reject(new Error('metadata 讀取失敗')); };
        probe.src = repairTrackUrl(track);
      });
      const result = { duration: dur, peaks: null, at: Date.now(), partial: true };
      setAnalysisStatus(track, `部分分析：長度 ${fmtDur(dur)}（完整解碼失敗：${e.message}，播放不受影響）`);
      return done(result);
    } catch (e2) {
      analysisFailedAt[key] = Date.now();
      setAnalysisStatus(track, `metadata 讀取失敗，已用檔名顯示「${trackDisplayName(track)}」（${e2.message}；能不能播以實際播放狀態為準）`);
      return done(null);
    }
  }
}

// ================= extensions UI =================
function renderExtToolbar() {
  const wrap = $('#ext-toolbar'); wrap.innerHTML = '';
  for (const ext of state.extensions.filter(e => e.enabled)) {
    const btn = document.createElement('button');
    btn.className = 'ext-btn'; btn.title = ext.name;
    const img = document.createElement('img');
    img.src = ext.iconData || iconUrl('extensions');
    img.onerror = () => img.src = '../../assets/icon-512.png';
    btn.appendChild(img);
    btn.onclick = () => activateExtension(ext.id, btn);
    wrap.appendChild(btn);
  }
}
async function activateExtension(id, anchorEl) {
  let anchor = null;
  if (anchorEl) { const r = anchorEl.getBoundingClientRect(); anchor = { x: r.right, y: r.bottom }; }
  const r = await window.ahyoo.extensionsActivate(id, anchor);
  if (!r.ok) { toast(r.error || '擴充功能開啟失敗', 'error'); return; }
  if (r.kind === 'sidePanel') openSidePanel(r.name, r.url);
  if (r.kind === 'options') createTab(r.url);
  // popup: native window at extension's own size, nothing else to render
}
async function openExtensionSidePanel(id) {
  let ext = state.extensions.find(e => e.id === id && e.sidePanelPage)
    || state.extensions.find(e => e.enabled && e.sidePanelPage);
  if (!ext) return;
  const r = await window.ahyoo.extensionsOpenSidepanel(ext.id);
  if (r.ok) openSidePanel(r.name, r.url);
  else toast(r.error || '側邊欄開啟失敗', 'error');
}
async function installExtensionPath(p) {
  const r = await window.ahyoo.extensionsInstallPath(p);
  if (r.ok) toast(`擴充功能安裝成功：${r.info.name} v${r.info.version}`, 'success');
  else toast('擴充功能安裝失敗：' + r.error, 'error');
  return r;
}

// ================= side panel / AI =================
function openSidePanel(title, extUrl) {
  $('#side-panel').classList.add('open');
  $('#side-panel').classList.toggle('ext-mode', !!extUrl);
  $('#side-panel-title').textContent = title || 'AI 助手';
  const view = $('#side-panel-view');
  if (extUrl) { view.classList.remove('hidden'); view.src = extUrl; }
}
function renderAiChips() { if (window.AhyooAI) AhyooAI.renderProviders(); }

// ================= bookmarks bar =================
function updateBookmarkStar() {
  const t = activeTab();
  const marked = !!(t && state.bookmarks.some(b => b.url === t.url));
  for (const id of ['#url-bookmark-star', '#btn-bookmark-star']) {
    const el = $(id);
    if (el) { el.classList.toggle('marked', marked); el.title = marked ? '移除書籤 (Ctrl+D)' : '加入書籤 (Ctrl+D)'; }
  }
  const inner = $('#url-bookmark-star [data-icon]');
  if (inner) AhyooIcons.set(inner, marked ? 'star-filled' : 'star', 18);
}
function renderBookmarksBar() {
  const bar = $('#bookmarks-bar');
  const tab = activeTab();
  const show = state.bookmarks.length && tab && tab.url !== 'about:home';
  bar.classList.toggle('hidden', !show);
  bar.innerHTML = '';
  for (const bm of state.bookmarks) {
    const b = document.createElement('button');
    b.innerHTML = AhyooIcons.svg('star',13) + '<span></span>'; b.querySelector('span').textContent = bm.title; b.style.display='inline-flex'; b.style.gap='6px'; b.style.alignItems='center';
    b.onclick = () => navigate(activeTab(), bm.url);
    bar.appendChild(b);
  }
}

// ================= downloads shelf =================
function renderDownloads() {
  const shelf = $('#download-shelf');
  shelf.classList.toggle('hidden', !state.downloads.length);
  const wrap = $('#download-items'); wrap.innerHTML = '';
  for (const d of state.downloads.slice(0, 4)) {
    const el = document.createElement('div'); el.className = 'dl-item';
    const pct = d.total ? Math.round(d.received / d.total * 100) : 0;
    el.innerHTML = `<div class="dl-name"></div><div class="dl-bar"><i style="width:${pct}%"></i></div><div class="dl-state"></div>`;
    el.querySelector('.dl-name').textContent = d.filename;
    el.querySelector('.dl-state').textContent =
      d.state === 'completed' ? '下載完成' : d.state === 'cancelled' ? '已取消' : d.state === 'interrupted' ? '下載中斷' : `下載中 ${pct}%`;
    if (d.state === 'completed' && d.savePath) {
      const open = document.createElement('button'); open.textContent = '開啟資料夾';
      open.onclick = () => window.ahyoo.showItem(d.savePath);
      el.appendChild(open);
    }
    wrap.appendChild(el);
  }
}

// ================= home build =================
function buildHome() {
  const sel = $('#provider-select');
  for (const [id, [name, icon]] of Object.entries(PROVIDERS)) {
    const o = document.createElement('option'); o.value = id; o.textContent = name; sel.appendChild(o);
  }
  sel.value = state.settings.provider || 'google';
  const syncIcon = () => {
    const img = $('#provider-icon');
    img.onerror = () => { img.onerror = null; img.src = '../../assets/icon-512.png'; };
    img.src = iconUrl(PROVIDERS[sel.value][1]);
  };
  sel.onchange = () => { syncIcon(); state.settings.provider = sel.value; window.ahyoo.settingsSet({ provider: sel.value }); };
  syncIcon();
  const input = $('#home-search-input');
  input.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(input.value, sel.value); });
  $('#home-search-go').onclick = () => doSearch(input.value, sel.value);
  const sc = $('#shortcuts'); sc.innerHTML = '';
  for (const s of window.AHYOO_SHORTCUTS) {
    const b = document.createElement('button'); b.className = 'shortcut';
    const box = document.createElement('span'); box.className = 'sc-icon'; box.appendChild(iconImg(s.icon));
    b.append(box, document.createTextNode(s.name));
    b.onclick = () => { duckMusic(true); navigate(activeTab(), s.url); setTimeout(() => duckMusic(false), 2000); };
    sc.appendChild(b);
  }
  // App Grid
  const cats = ['全部', 'Google', 'Microsoft / Edge', 'AI', '工具', '生產力', '開發', '媒體', '社群 / 其他'];
  let activeCat = '全部';
  const catWrap = $('#appgrid-cats');
  const renderGrid = () => {
    const q = $('#appgrid-search').value.trim().toLowerCase();
    const grid = $('#appgrid-grid'); grid.innerHTML = '';
    for (const app of window.AHYOO_APPS) {
      if (activeCat !== '全部' && app.cat !== activeCat) continue;
      if (q && !(app.name.toLowerCase().includes(q) || app.cat.toLowerCase().includes(q))) continue;
      const tile = document.createElement('button'); tile.className = 'app-tile';
      const box = document.createElement('span'); box.className = 'at-icon'; box.appendChild(iconImg(app.icon));
      const label = document.createElement('span'); label.textContent = app.name;
      const cat = document.createElement('small'); cat.textContent = app.cat;
      tile.append(box, label, cat);
      tile.onclick = () => { $('#appgrid').classList.add('hidden'); if (app.url.startsWith('ahyoo://')) openFloatWindow(app.url.slice(8)); else navigate(activeTab(), app.url); };
      grid.appendChild(tile);
    }
    if (!grid.children.length) grid.innerHTML = '<div style="color:var(--muted);padding:26px">找不到符合的工具</div>';
  };
  for (const c of cats) {
    const pill = document.createElement('button');
    pill.className = 'cat-pill' + (c === '全部' ? ' active' : ''); pill.textContent = c;
    pill.onclick = () => { activeCat = c; $$('.cat-pill').forEach(p => p.classList.toggle('active', p === pill)); renderGrid(); };
    catWrap.appendChild(pill);
  }
  $('#appgrid-search').addEventListener('input', renderGrid);
  $('#appgrid-arrow').onclick = () => { $('#appgrid').classList.remove('hidden'); renderGrid(); $('#appgrid-search').focus(); };
  $('#appgrid-close').onclick = () => $('#appgrid').classList.add('hidden');
  renderGrid();
  // clock + location
  const tick = () => {
    const d = new Date();
    $('#clock-time').textContent = d.toTimeString().slice(0, 8);
    $('#clock-date').textContent = `${d.getMonth() + 1}月${d.getDate()}日 星期${'日一二三四五六'[d.getDay()]}`;
  };
  tick(); setInterval(tick, 1000);
  window.ahyoo.netInfo().then(n => { $('#clock-loc').textContent = `IP ${n.ip} · ${n.hostname}`; });
  fetch('https://ipapi.co/json/').then(r => r.json()).then(j => {
    if (j && j.city) $('#clock-loc').textContent = `${j.city} · ${j.ip}`;
  }).catch(() => {});
  $('#home-official').onclick = e => { e.preventDefault(); navigate(activeTab(), 'https://ahyoo-gamer-v3.pages.dev/'); };
  $('#shelf-official').onclick = e => { e.preventDefault(); createTab('https://ahyoo-gamer-v3.pages.dev/'); };
  // music controls
  $('#np-next').onclick = () => nextTrack(true);
  $('#np-prev').onclick = () => playTrack(state.music.index - 1, true);
  $('#np-toggle').onclick = toggleMusic;
}

// ================= splash + onboarding =================
function runSplash(done) {
  if (state.info.testMode || !state.settings.animations) { done(); return; }
  const splash = $('#splash');
  splash.classList.remove('hidden');
  const status = $('#splash-status'), bar = $('#splash-bar i');
  setTimeout(() => { $('#splash-avatar').classList.add('slide-left'); $('#splash-brand').classList.add('show'); }, 900);
  setTimeout(() => { status.textContent = '準備優化中…'; bar.style.width = '55%'; }, 1500);
  setTimeout(() => { status.textContent = '已優化成功'; bar.style.width = '100%'; }, 2400);
  setTimeout(() => { splash.style.opacity = '0'; }, 2900);
  setTimeout(() => { splash.classList.add('hidden'); splash.style.opacity = ''; done(); }, 3600);
}

// ================= wiring =================
function wire() {
  $('#tab-new').onclick = () => createTab('about:home');
  $('#win-min').onclick = () => window.ahyoo.windowControl('minimize');
  $('#win-max').onclick = () => window.ahyoo.windowControl('maximize');
  $('#win-close').onclick = () => {
    if (state.settings.restoreOnClose === 'ask' && state.tabs.some(t => t.url !== 'about:home')) {
      if (confirm('下次開啟時要顯示之前的紀錄嗎？\n按「確定」還原分頁；按「取消」開啟新分頁。')) {
        state.settings.restoreOnClose = 'restore';
      } else state.settings.restoreOnClose = 'new';
      window.ahyoo.settingsSet({ restoreOnClose: state.settings.restoreOnClose });
    }
    window.ahyoo.windowControl('close');
    toast('已縮到系統匣背景駐留，點系統匣圖示可打開');
  };
  $('#nav-back').onclick = () => activeTab().view && activeTab().view.goBack();
  $('#nav-forward').onclick = () => activeTab().view && activeTab().view.goForward();
  $('#nav-reload').onclick = () => { const t = activeTab(); if (t.view) t.loading ? t.view.stop() : t.view.reload(); };
  $('#nav-home').onclick = () => navigate(activeTab(), 'about:home');
  const urlInput = $('#url-input');
  urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(urlInput.value); });
  urlInput.addEventListener('focus', () => urlInput.select());
  $('#nav-zoom-in').onclick = () => setZoom(0.1);
  $('#nav-zoom-out').onclick = () => setZoom(-0.1);
  $('#nav-find').onclick = () => { $('#findbar').classList.toggle('hidden'); $('#find-input').focus(); };
  $('#find-close').onclick = () => { $('#findbar').classList.add('hidden'); const t = activeTab(); if (t.view) t.view.stopFindInPage('clearSelection'); };
  const doFind = forward => { const t = activeTab(); if (t.view && $('#find-input').value) t.view.findInPage($('#find-input').value, { forward }); };
  $('#find-input').addEventListener('keydown', e => { if (e.key === 'Enter') doFind(!e.shiftKey); });
  $('#find-next').onclick = () => doFind(true);
  $('#find-prev').onclick = () => doFind(false);
  $('#btn-extensions').onclick = () => openFloatWindow('extensions');
  $('#btn-music').onclick = () => openFloatWindow('music');
  $('#btn-downloads').onclick = () => openFloatWindow('downloads');
  const toggleBookmark = () => {
    const t = activeTab();
    if (!t || !/^https?:/.test(t.url)) return toast('首頁不用加入書籤');
    const i = state.bookmarks.findIndex(b => b.url === t.url);
    if (i >= 0) { state.bookmarks.splice(i, 1); toast('已移除書籤：' + t.title); }
    else { state.bookmarks.push({ url: t.url, title: t.title }); toast('已加入書籤：' + t.title, 'success'); }
    window.ahyoo.storeSet('bookmarks', state.bookmarks);
    renderBookmarksBar(); updateBookmarkStar();
  };
  $('#btn-bookmark-star').onclick = toggleBookmark;
  const urlStar = $('#url-bookmark-star');
  if (urlStar) urlStar.onclick = toggleBookmark;
  $('#btn-menu').onclick = () => openFloatWindow('settings');
  $('#url-lock').onclick = e => { e.stopPropagation(); openSiteInfoPanel(); };
  document.addEventListener('pointerdown', e => {
    const panel = $('#site-info-panel');
    if (!panel.classList.contains('hidden') && !panel.contains(e.target) && !$('#url-lock').contains(e.target))
      closeSiteInfoPanel();
  });
  $('#account-btn').onclick = () => $('#account-modal').classList.remove('hidden');
  $('#account-guest').onclick = () => { $('#account-modal').classList.add('hidden'); toast('以訪客（本機個人檔案）使用中'); };
  $('#account-add').onclick = () => toast('登入系統尚未開啟：Google 綁定 ID 尚未提供', 'error');
  $$('[data-close-modal]').forEach(b => b.onclick = () => b.closest('.modal').classList.add('hidden'));
  $('#download-shelf-close').onclick = () => { state.downloads = []; renderDownloads(); };
  $('#side-panel-close').onclick = () => $('#side-panel').classList.remove('open');
  // edge sidebars (v1 style: hover edge to slide out)
  const sidebar = $('#sidebar-left');
  let hideTimer = 0;
  const showSide = () => { clearTimeout(hideTimer); sidebar.classList.add('open'); };
  const hideSide = () => { hideTimer = setTimeout(() => { if (window.__ahyooFan && window.__ahyooFan.isOpen()) return; sidebar.classList.remove('open'); }, 350); };
  $('#edge-left').addEventListener('mouseenter', showSide);
  sidebar.addEventListener('mouseenter', showSide);
  sidebar.addEventListener('mouseleave', hideSide);
  $('#edge-right').addEventListener('mouseenter', () => { if (Date.now() > (window.__suppressEdgePanelUntil || 0)) openSidePanel('AI 助手'); });
  $$('#sidebar-left [data-nav]').forEach(b => b.onclick = () => {
    const nav = b.dataset.nav;
    if (nav === 'home') navigate(activeTab(), 'about:home');
    else if (nav === 'store') navigate(activeTab(), 'ahyoo://store');
    else openFloatWindow(nav);
    sidebar.classList.remove('open');
  });
  $('#ai-fab').onclick = () => {
    const fab = $('#ai-fab');
    fab.classList.remove('spin'); void fab.offsetWidth; fab.classList.add('spin');
    const panel = $('#side-panel');
    const willOpen = !panel.classList.contains('open');
    if (willOpen) { openSidePanel('AI 助手'); if (window.__ahyooFan) window.__ahyooFan.setOpen(true); showSide(); }
    else { panel.classList.remove('open'); if (window.__ahyooFan) window.__ahyooFan.setOpen(false); }
  };
  // cursor glow
  let glowRaf = 0;
  addEventListener('mousemove', e => {
    if (glowRaf) return;
    glowRaf = requestAnimationFrame(() => {
      glowRaf = 0;
      $('#cursor-glow').style.transform = `translate(${e.clientX - 170}px,${e.clientY - 170}px)`;
    });
  });
  // Drag & drop: extension .zip/.crx/folder anywhere in the window shows a
  // full-window drop overlay; links/text dragged to the top open/search.
  // (Electron >=32 removed File.path — use webUtils.getPathForFile, or the
  // drop silently does nothing and Windows shows the forbidden cursor.)
  let dragDepth = 0;
  const hasFiles = e => !!(e.dataTransfer && [...e.dataTransfer.types].includes('Files'));
  const showDropUi = e => {
    if (hasFiles(e)) {
      $('#drop-overlay').classList.remove('hidden');
      $('#drop-top').classList.add('hidden');
      $$('.ext-dropzone').forEach(z => z.classList.add('dragging'));
    } else if (e.clientY < 130) $('#drop-top').classList.remove('hidden');
  };
  const hideDropUi = () => {
    $('#drop-overlay').classList.add('hidden');
    $('#drop-top').classList.add('hidden');
    $$('.ext-dropzone').forEach(z => z.classList.remove('dragging'));
  };
  addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; showDropUi(e); });
  addEventListener('dragover', e => {
    e.preventDefault(); // required, or the OS shows "forbidden" and drop never fires
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    showDropUi(e);
  });
  addEventListener('dragleave', e => {
    if (--dragDepth <= 0) { dragDepth = 0; hideDropUi(); }
  });
  addEventListener('drop', async e => {
    e.preventDefault(); dragDepth = 0; hideDropUi();
    const files = [...(e.dataTransfer ? e.dataTransfer.files : [])];
    const filePath = f => (window.ahyoo.getPathForFile ? window.ahyoo.getPathForFile(f) : '') || f.path || '';
    // .zip/.crx file, or a folder (no extension / directory entry)
    const extFile = files.find(f => /\.(zip|crx)$/i.test(f.name));
    if (extFile) {
      const p = filePath(extFile);
      if (p) { await installExtensionPath(p); if (activeTab() && activeTab().internal === 'extensions') renderInternal('extensions'); }
      else toast('擴充功能安裝失敗：拿不到檔案路徑，請改用「匯入 .zip/.crx 檔案」按鈕', 'error');
      return;
    }
    const folder = files.find(f => !/\.[a-z0-9]+$/i.test(f.name));
    if (folder && activeTab() && activeTab().internal === 'extensions') {
      const p = filePath(folder);
      if (p) { await installExtensionPath(p); renderInternal('extensions'); return; }
    }
    if (files.length && window.__studioDrop) { window.__studioDrop(files); return; }
    if (files.length) { toast('這不是 .zip/.crx 擴充功能檔案；資料夾請拖到擴充功能頁，或用匯入按鈕', 'error'); return; }
    const text = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (text) doSearch(text.split('\n')[0]);
  });
  // keyboard
  addEventListener('keydown', e => {
    // Extension command shortcuts (Alt+A/W/I/S...) when focus is in our UI:
    // forward into the active page so the content-script shim can dispatch.
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key && e.key.length === 1) {
      const shortcut = 'Alt+' + e.key.toUpperCase();
      for (const ext of state.extensions.filter(x => x.enabled)) {
        const cmd = (ext.commands || []).find(c => c.shortcut.toLowerCase() === shortcut.toLowerCase());
        if (!cmd) continue;
        e.preventDefault();
        if (/sidepanel/i.test(cmd.name) && ext.sidePanelPage) { openExtensionSidePanel(ext.id); return; }
        const t = activeTab();
        if (t && t.view) {
          t.view.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(e.key.toLowerCase())},altKey:true,bubbles:true}))`).catch(() => {});
        }
        return;
      }
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 't') { e.preventDefault(); createTab('about:home'); }
    if (mod && e.key.toLowerCase() === 'w') { e.preventDefault(); closeTab(state.activeId); }
    if (mod && e.key.toLowerCase() === 'l') { e.preventDefault(); const t = activeTab(); if (t.url === 'about:home') $('#home-search-input').focus(); else { urlInput.focus(); urlInput.select(); } }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); const s = $('#url-bookmark-star'); if (s) s.click(); }
    if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#findbar').classList.remove('hidden'); $('#find-input').focus(); }
    if (mod && e.key.toLowerCase() === 'r') { e.preventDefault(); const t = activeTab(); if (t.view) t.view.reload(); }
    if (e.key === 'Escape') { $('#appgrid').classList.add('hidden'); $('#side-panel').classList.remove('open'); }
  });
  // ambient light for video pages
  setInterval(async () => {
    const t = activeTab();
    if (!state.settings.ambient || !t || !t.view || t.url === 'about:home') {
      const glow = $('#ambient-glow'); if (glow) glow.style.boxShadow = '';
      return;
    }
    try {
      const col = await t.view.executeJavaScript(`(() => { const v = document.querySelector('video'); if (!v || v.paused) return null;
        const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d');
        try { x.drawImage(v, 0, 0, 8, 8); const d = x.getImageData(0,0,8,8).data; let r=0,g=0,b=0;
        for (let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];} const n=d.length/4;
        return 'rgb(' + (r/n|0) + ',' + (g/n|0) + ',' + (b/n|0) + ')'; } catch { return null; } })()`);
      const glow = $('#ambient-glow');
      if (glow) glow.style.boxShadow = col ? `inset 0 0 160px 42px ${col}` : '';
    } catch {}
  }, 1600);
  // tab sleeping: freeze inactive tabs after 5 min (game mode: 30s)
  setInterval(() => {
    const limit = state.settings.gameMode ? 30e3 : 5 * 60e3;
    for (const t of state.tabs) if (t.id !== state.activeId && t.view && Date.now() - (t.lastActive || 0) > limit) sleepTab(t);
    const a = activeTab(); if (a) a.lastActive = Date.now();
  }, 20000);
  // IPC events
  window.ahyoo.on('open-tab', url => createTab(url === 'about:home' ? 'about:home' : url));
  window.ahyoo.on('extensions-changed', list => { state.extensions = list; renderExtToolbar(); if (floatRoute === 'extensions' || (activeTab() && activeTab().internal === 'extensions')) renderInternal('extensions'); });
  window.ahyoo.on('extension-activate', id => activateExtension(id, null));
  window.ahyoo.on('open-extension-sidepanel', id => openExtensionSidePanel(id));
  window.ahyoo.on('ai-ask', text => { openSidePanel('AI 助手'); if (text) $('#api-ask').value = text; });
  window.ahyoo.on('download', d => {
    const i = state.downloads.findIndex(x => x.id === d.id);
    if (i >= 0) state.downloads[i] = d; else state.downloads.unshift(d);
    renderDownloads();
    if (d.state === 'completed') toast('下載完成：' + d.filename, 'success');
  });
  window.ahyoo.on('popup-ask', showPopupAsk);
  window.ahyoo.on('popup-blocked', ({ origin }) => toast(`已封鎖 ${origin} 的彈出視窗（點網址列鎖頭可改）`, 'error'));
  window.ahyoo.on('site-permissions-changed', perms => {
    state.sitePerms = perms || {};
    state.tabs.forEach(applyTabSound);
    const panel = $('#site-info-panel');
    if (!panel.classList.contains('hidden')) {
      const tab = activeTab(); const origin = tab && originOfUrl(tab.url);
      if (origin) renderPermRows(panel.querySelector('.si-rows'), origin);
    }
  });
  window.ahyoo.on('window-state', s => { AhyooIcons.set($('#win-max'), s.maximized ? 'restore' : 'square', 14); });
}
function setZoom(delta) {
  const t = activeTab(); if (!t) return;
  t.zoom = Math.min(3, Math.max(0.3, t.zoom + delta));
  if (t.view) t.view.setZoomFactor(t.zoom);
  updateNavButtons();
}



// ================= site info / permissions =================
const SITE_PERMS = [
  ['popups', '彈出視窗', '封鎖＝全部擋下（含開新分頁的連結）；詢問＝一般連結照常、腳本彈窗先問你'],
  ['notifications', '通知', '網站推播通知'],
  ['geolocation', '位置資訊', '網站讀取你的位置'],
  ['camera', '相機', '網站使用相機'],
  ['microphone', '麥克風', '網站使用麥克風'],
  ['cookies', 'Cookie', '封鎖＝不送出也不接受 Cookie；詢問＝預設允許（無逐次詢問）'],
  ['javascript', 'JavaScript', '改了會重新載入分頁套用'],
  ['images', '圖片', '封鎖＝在網路層擋下圖片；詢問＝預設顯示'],
  ['sound', '聲音', '封鎖＝這個網站靜音'],
  ['autoplay', '自動播放', '封鎖＝影音要手動按播放（重新載入套用）；詢問＝預設允許'],
];
function originOfUrl(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.origin : null; } catch { return null; }
}
function sitePermValue(origin, key) {
  const v = origin && state.sitePerms[origin] && state.sitePerms[origin][key];
  return ['allow', 'block', 'ask'].includes(v) ? v : 'ask';
}
function applyTabSound(tab) {
  if (!tab || !tab.view) return;
  try { tab.view.setAudioMuted(sitePermValue(originOfUrl(tab.url), 'sound') === 'block'); } catch {}
}
function reattachTab(tab) {
  // JavaScript / autoplay are attach-time webPreferences: rebuild the guest.
  if (!tab.view) return;
  tab.view.remove(); tab.view = null;
  attachView(tab, tab.url);
  if (tab.id === state.activeId) activateTab(tab.id);
  else tab.view.classList.add('hidden-view');
}
async function setSitePerm(origin, key, value) {
  const r = await window.ahyoo.sitePermissionsSet(origin, key, value);
  if (r && r.perms) state.sitePerms = r.perms;
  const matching = state.tabs.filter(t => originOfUrl(t.url) === origin);
  if (key === 'sound') matching.forEach(applyTabSound);
  if (key === 'javascript' || key === 'autoplay') {
    matching.forEach(reattachTab);
    if (matching.length) toast('已重新載入分頁套用' + (key === 'javascript' ? ' JavaScript' : '自動播放') + '設定', 'success');
  }
  if (key === 'images' || key === 'cookies') {
    matching.forEach(t => { if (t.view) t.view.reload(); });
    if (matching.length) toast('已重新整理分頁套用設定', 'success');
  }
  return r;
}
function renderPermRows(container, origin) {
  container.innerHTML = '';
  for (const [key, label, desc] of SITE_PERMS) {
    const row = document.createElement('div'); row.className = 'perm-row';
    row.dataset.perm = key;
    const grow = document.createElement('div'); grow.className = 'grow';
    grow.innerHTML = `${label}<small>${desc}</small>`;
    const seg = document.createElement('div'); seg.className = 'perm-seg';
    for (const [value, text] of [['allow', '允許'], ['block', '封鎖'], ['ask', '詢問']]) {
      const b = document.createElement('button');
      b.textContent = text; b.dataset.value = value;
      if (sitePermValue(origin, key) === value) b.className = 'sel-' + value;
      b.onclick = async () => {
        seg.querySelectorAll('button').forEach(x => x.className = x.dataset.value === value ? 'sel-' + value : '');
        await setSitePerm(origin, key, value);
      };
      seg.appendChild(b);
    }
    row.append(grow, seg);
    container.appendChild(row);
  }
}
function updateSiteLock() {
  const lock = $('#url-lock'); if (!lock) return;
  const tab = activeTab();
  const url = tab ? tab.url : '';
  const secure = /^https:/i.test(url);
  const insecure = /^http:/i.test(url);
  lock.classList.toggle('insecure', insecure);
  const icon = lock.querySelector('[data-icon]') || lock;
  AhyooIcons.set(icon, secure ? 'lock' : 'globe', 15);
  lock.title = secure ? '連線安全 — 點開網站資訊與權限'
    : insecure ? '連線不安全（HTTP）— 點開網站資訊與權限' : '網站資訊與權限';
}
function closeSiteInfoPanel() { $('#site-info-panel').classList.add('hidden'); }
function openSiteInfoPanel() {
  const panel = $('#site-info-panel');
  if (!panel.classList.contains('hidden')) { closeSiteInfoPanel(); return; }
  const tab = activeTab();
  const origin = tab && originOfUrl(tab.url);
  if (!origin) { toast('這個頁面（首頁／內部頁／本機檔案）沒有網站權限可設定', 'error'); return; }
  const secure = origin.startsWith('https:');
  panel.innerHTML = `
    <h3>${AhyooIcons.svg(secure ? 'lock' : 'globe', 17)} 網站資訊與權限</h3>
    <div class="si-origin"></div>
    <div class="si-conn">${secure
      ? '<b>連線安全</b>：HTTPS 加密連線，你在這個網站輸入的資料在傳輸中受保護。'
      : '<b class="bad">連線不安全</b>：HTTP 未加密，不要在這個網站輸入密碼或付款資料。'}
      <br>權限只套用到這個網站（origin），「詢問」是預設值，網站第一次要求通知／位置／相機／麥克風／彈窗時會先問你。</div>
    <div class="si-rows"></div>
    <div class="si-foot">
      <button class="ghost-btn" id="si-reset">重設此網站權限</button>
      <button class="primary-btn" id="si-close">完成</button>
    </div>`;
  panel.querySelector('.si-origin').textContent = origin;
  renderPermRows(panel.querySelector('.si-rows'), origin);
  panel.querySelector('#si-close').onclick = closeSiteInfoPanel;
  panel.querySelector('#si-reset').onclick = async () => {
    const r = await window.ahyoo.sitePermissionsDelete(origin);
    if (r && r.perms) state.sitePerms = r.perms;
    state.tabs.filter(t => originOfUrl(t.url) === origin).forEach(applyTabSound);
    renderPermRows(panel.querySelector('.si-rows'), origin);
    toast('已重設 ' + origin + ' 的權限（回到詢問）', 'success');
  };
  const lockRect = $('#url-lock').getBoundingClientRect();
  panel.style.left = Math.max(10, Math.min(lockRect.left - 12, innerWidth - 450)) + 'px';
  panel.classList.remove('hidden');
}
function showPopupAsk({ origin, url }) {
  const bar = $('#popup-infobar');
  bar.innerHTML = `<div class="pi-text"><b></b> 想要開啟彈出視窗<small></small></div>`;
  bar.querySelector('b').textContent = origin;
  bar.querySelector('small').textContent = url;
  const mk = (label, fn, primary) => {
    const b = document.createElement('button');
    b.className = primary ? 'primary-btn' : 'ghost-btn'; b.textContent = label;
    b.onclick = async () => { bar.classList.add('hidden'); await fn(); };
    bar.appendChild(b); return b;
  };
  mk('允許這次', () => createTab(url), true);
  mk('永遠允許', async () => { await setSitePerm(origin, 'popups', 'allow'); createTab(url); });
  mk('封鎖', async () => { await setSitePerm(origin, 'popups', 'block'); toast('已封鎖 ' + origin + ' 的彈出視窗'); });
  const x = document.createElement('button'); x.className = 'ghost-btn'; x.innerHTML = AhyooIcons.svg('x', 14);
  x.onclick = () => bar.classList.add('hidden');
  bar.appendChild(x);
  bar.classList.remove('hidden');
  clearTimeout(showPopupAsk._t);
  showPopupAsk._t = setTimeout(() => bar.classList.add('hidden'), 20000);
}

// ================= floating internal windows =================
// Settings/extensions/music/etc. open as floating windows (like the
// GlassFlow reference): title bar, X to close, draggable, resizable.
// They never cover/replace the page underneath, so there is no
// "can't go back" state.
const FLOAT_TITLES = { extensions: '擴充功能', settings: '設定', history: '歷史紀錄', bookmarks: '書籤', downloads: '下載', music: '音樂中心', vault: '密碼保管庫', performance: '效能中心', studio: '檔案工作室', about: '關於 Ah yoo~ Browser', tool: '工具' };
function openFloatWindow(route) {
  closeFloatWindow(true);
  floatRoute = route;
  const layer = $('#float-layer');
  const backdrop = document.createElement('div');
  backdrop.className = 'float-backdrop';
  backdrop.onclick = () => closeFloatWindow();
  layer.appendChild(backdrop);
  const win = document.createElement('div');
  win.id = 'float-window';
  const page = route.split('/')[0];
  win.innerHTML = `
    <div class="float-head">
      <span class="float-title"></span>
      <button class="float-close" title="關閉"><span data-icon="x" data-icon-size="16"></span></button>
    </div>
    <div class="float-body"></div>
    <div class="float-resize" title="拖曳縮放"></div>`;
  win.querySelector('.float-title').textContent = FLOAT_TITLES[page] || 'Ah yoo~';
  layer.appendChild(win);
  AhyooIcons.hydrate(win);
  win.querySelector('.float-close').onclick = () => closeFloatWindow();
  // drag by title bar
  const head = win.querySelector('.float-head');
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('.float-close')) return;
    const r = win.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    win.style.left = r.left + 'px'; win.style.top = r.top + 'px';
    win.style.transform = 'none'; win.style.margin = '0';
    const move = ev => {
      win.style.left = Math.max(0, Math.min(innerWidth - 120, ev.clientX - dx)) + 'px';
      win.style.top = Math.max(46, Math.min(innerHeight - 60, ev.clientY - dy)) + 'px';
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  // resize from bottom-right corner
  const grip = win.querySelector('.float-resize');
  grip.addEventListener('pointerdown', e => {
    e.preventDefault();
    const r = win.getBoundingClientRect();
    win.style.left = r.left + 'px'; win.style.top = r.top + 'px'; win.style.transform = 'none';
    const move = ev => {
      win.style.width = Math.max(420, ev.clientX - r.left) + 'px';
      win.style.height = Math.max(320, ev.clientY - r.top) + 'px';
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  renderInternal(route, win.querySelector('.float-body'));
  return win;
}
function closeFloatWindow(immediate) {
  const win = $('#float-window');
  const backdrop = document.querySelector('.float-backdrop');
  floatRoute = null;
  if (backdrop) { if (immediate) backdrop.remove(); else { backdrop.classList.add('closing'); setTimeout(() => backdrop.remove(), 220); } }
  if (!win) return;
  if (immediate) { win.remove(); return; }
  win.classList.add('closing');
  setTimeout(() => win.remove(), 220);
}

// ================= boot =================
(async function boot() {
  state.info = await window.ahyoo.info();
  state.settings = await window.ahyoo.settingsGet();
  state.history = (await window.ahyoo.storeGet('history')) || [];
  state.bookmarks = (await window.ahyoo.storeGet('bookmarks')) || [];
  state.extensions = await window.ahyoo.extensionsList();
  try { state.sitePerms = (await window.ahyoo.sitePermissionsGet()) || {}; } catch { state.sitePerms = {}; }
  const savedMusic = await window.ahyoo.storeGet('music');
  if (savedMusic && savedMusic.list && savedMusic.list.length) {
    const builtinUrls = new Set(state.music.list.map(x => x.url));
    const saved = savedMusic.list.filter(x => !builtinUrls.has(x.url))
      .map(t => ({ ...t, name: trackDisplayName(t), url: repairTrackUrl(t) }));
    state.music.list = [...state.music.list, ...saved];
  }
  try { $('#side-panel-view').setAttribute('preload', new URL('../guest-preload.js', location.href).href); } catch {}
  window.__ahyooProfileName = state.settings.profileName || '訪客';
  window.__ahyooProfilePrompt = state.settings.profilePrompt || '';
  buildHome(); wire(); if (window.AhyooAI) AhyooAI.init(); renderExtToolbar();
  AhyooWave.setOptions({ intensity: state.settings.waveIntensity ?? 1, shake: state.settings.shake !== false });
  const sessionTabs = (await window.ahyoo.storeGet('session')) || [];
  if (state.settings.restoreOnClose === 'restore' && sessionTabs.length && !state.info.testMode) {
    sessionTabs.forEach((t, i) => createTab(t.url, { background: i > 0 }));
  } else createTab('about:home');
  updateNowPlaying();
  if (state.settings.musicAutoplay) playTrack(state.music.index, false); // start now, splash runs over it
  runSplash(() => {
    if (!state.settings.onboarded && !state.info.testMode) showOnboarding();
  });
  window.__ahyooTest = { state, createTab, navigate, doSearch, playTrack, nextTrack, activateExtension, installExtensionPath, toast, activateTab, closeTab, audio, musicFade, openSidePanel, openFloatWindow, closeFloatWindow, analyzeTrack, updateBookmarkStar, openSiteInfoPanel, closeSiteInfoPanel, setSitePerm, sitePermValue, toggleMusic, repairTrackUrl, trackDisplayName, renderPermRows };
})();

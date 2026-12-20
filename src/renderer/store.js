'use strict';
// 阿柚 Ah yoo~ 商店: apps / utilities / games / extensions.
// Visuals follow the approved concept-A artwork: cover art is bundled
// locally in assets/store-covers/ (cropped from the concept image, plus
// two programmatically drawn covers; see scripts/make-store-covers.py).
// No GitHub opengraph preview images, no invented ratings.
// Version / size / date / download counts are fetched live from GitHub
// Releases (host fetch proxy); a repo with no releases shows 「尚未發佈」.
(function () {
  const OWNER = 'wli504202-tech';
  const MAKER = 'Meta Muse AI ＆ 阿柚 Ah yoo~ gamer';
  const CATALOG = [
    { id: 'launcher', cat: '應用程式', name: '阿柚 Ah yoo~ gamer 啟動器', short: '阿柚 Ah yoo~ gamer 啟動器', en: 'Launcher', repo: 'Ah-yoo-Game',
      filter: r => !/_AI_CITY$/i.test(r.tag_name), featured: true, gold: true, icon: 'ahyoo', cover: 'launcher.jpg',
      theme: ['#f59e0b', '#f97316'], desc: 'AHYOO GAMER 官方啟動器：自動抓取最新版本、多連線分段下載顯示速度、Google 登入、遊戲更新管理，一個啟動器搞定所有阿柚遊戲。' },
    { id: 'browser', cat: '應用程式', name: '阿柚 Ah yoo~ 瀏覽器', short: '阿柚 Ah yoo~ 瀏覽器 Browser', en: 'Browser', repo: 'Ah-yoo-Browser',
      featured: true, gold: true, icon: 'ahyoo', cover: 'browser.jpg',
      theme: ['#a855f7', '#ec4899'], desc: '音樂反應波浪首頁、黑色海浪搜尋過場、App Grid 應用中心、擴充功能原生 popup、商店與遊戲模式。為玩遊戲與普通電腦而做的開源優化瀏覽器。目前版本 v0.3.3（GitHub 尚未建立 Release，下載請用官網/臨時連結）。' },
    { id: 'aicity', cat: '遊戲', name: 'AI_CITY', short: 'AI_CITY', en: 'AI CITY', repo: 'Ah-yoo-Game',
      filter: r => /_AI_CITY$/i.test(r.tag_name), featured: true, gold: true, icon: 'gamepad', cover: 'aicity.jpg',
      theme: ['#22d3ee', '#e879f9'], desc: '阿柚的 AI 城市遊戲：雲端背景音樂（白天/夜晚主題曲輪替）、3D 按壓感按鈕、version.json 版本辨識，由啟動器管理更新。' },
    { id: 'backup', cat: '實用性', name: '阿柚自動影片備份工具', short: '影音備份 Video Backup', repo: 'automatic-video-backup-tool', icon: 'check', cover: 'backup.jpg',
      theme: ['#22c55e', '#16a34a'], desc: '控制中心＋安裝版客戶端（Desktop App + Chrome/Edge 擴充 + Native Messaging），Windows 10/11 x64，三步驟一鍵打包安裝，自動備份你的影片。' },
    { id: 'deepfetch', cat: '實用性', name: 'DeepFetch — 多線程高速下載器（僅限中文）', short: 'DeepFetch 極速下載器', repo: '-DeepFetch-Multi-threaded-High-speed-Downloader-CHINESE-only-', icon: 'download', cover: 'deepfetch.jpg',
      theme: ['#38bdf8', '#2563eb'], desc: 'Python 圖形化多線程下載工具：分段加速、令牌桶限速、歷史紀錄保存、自訂儲存路徑、CustomTkinter 深色 GUI、自動重試。' },
    { id: 'bgplayer', cat: '實用性', name: 'video+music-YT 中文版（輕量背景媒體播放器）', short: '阿柚播放器 Media Player', repo: 'Lightweight-Background-Media-Player-Chinese', icon: 'play', cover: 'bgplayer.jpg',
      theme: ['#f472b6', '#db2777'], desc: 'WinForms 輕量背景媒體播放器：本地 MP3/OGG、YouTube 音訊與最高 480p 影片、系統匣常駐、進度控制、開機自動啟動。注意安裝包約 409MB。' },
    { id: 'cli-zh', cat: '實用性', name: 'Computer-good-CLI-CHINESE', short: '阿柚 Terminal CLI（中文版）', repo: 'Computer-good-CLI-CHINESE', icon: 'tool', cover: 'cli-zh.jpg',
      theme: ['#4ade80', '#16a34a'], desc: '中文原版輕量 CLI 工具，內建互動教學，整合常用電腦管理工具。' },
    { id: 'cli-en', cat: '實用性', name: 'Computer-good-CLI-ENGLISH', short: '阿柚 Terminal CLI (English)', repo: 'Computer-good-CLI-ENGLISH', icon: 'tool', cover: 'cli-en.png',
      theme: ['#60a5fa', '#2563eb'], desc: 'English edition of the lightweight CLI toolbox with interactive tutorials.' },
    { id: 'stock-zh', cat: '實用性', name: '台股虛擬交易與 Gemini AI 分析 Discord 機器人', short: '阿柚 Trading Bot 台股機器人', repo: 'DC-TWSTOCK-TRADER-Chinese-', icon: 'chart', cover: 'stock-zh.jpg',
      theme: ['#4ade80', '#059669'], desc: 'Discord 台股虛擬交易（$1,000,000 起始資金）＋ Gemini AI 趨勢分析、Yahoo Finance 即時行情、SQLite。' },
    { id: 'stock-en', cat: '實用性', name: 'Taiwan Stock Virtual Trading & AI Analysis Bot', short: 'Taiwan Stock Trading Bot', repo: 'DC-TWSTOCK-TRADER-ENGLISH-', icon: 'chart', cover: 'stock-en.png',
      theme: ['#2dd4bf', '#0d9488'], desc: 'Discord Taiwan stock virtual trading with Gemini AI analysis, Yahoo Finance quotes and SQLite.' },
    { id: 'glassflow', cat: '擴充功能', name: 'GlassFlow — 玻璃質感新分頁 + 搜尋頁增強', short: 'GlassFlow 新分頁', repo: 'beautiful-web-for-All', icon: 'spark', cover: 'glassflow.jpg',
      extInstall: true,
      theme: ['#818cf8', '#c084fc'], desc: 'Chrome / Edge MV3 擴充功能：新分頁儀表板、SERP 注入增強、右側 SVG 桌寵、AI 對話（本地 API Key）、九宮格 App Center、13 類設定中心、五套主題。按安裝會真的下載並匯入本瀏覽器。' },
  ];
  const CATS = ['全部', '應用程式', '實用性', '遊戲', '擴充功能'];
  const cache = {}; // repo -> {at, releases, error}

  async function fetchReleases(repo) {
    const hit = cache[repo];
    if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit;
    try {
      const r = await window.ahyoo.hostFetch(`https://api.github.com/repos/${OWNER}/${repo}/releases?per_page=30`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!r.ok) throw new Error(r.error || 'fetch failed');
      if (r.status !== 200) throw new Error('GitHub HTTP ' + r.status);
      const releases = JSON.parse(r.body);
      cache[repo] = { at: Date.now(), releases, error: null };
    } catch (e) {
      cache[repo] = { at: Date.now(), releases: null, error: e.message };
    }
    return cache[repo];
  }
  const fmtSize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? (n / 1024).toFixed(1) + ' KB' : n + ' B';
  const fmtDate = iso => iso ? new Date(iso).toLocaleString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
  const esc2 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const coverUrl = item => `../../assets/store-covers/${item.cover}`;
  const themeStyle = item => `--store-a:${(item.theme || [])[0] || '#a855f7'};--store-b:${(item.theme || [])[1] || '#ec4899'}`;

  function itemIcon(item, size) {
    if (item.icon && AhyooIcons.has(item.icon)) return AhyooIcons.svg(item.icon, size || 40);
    const img = iconImg(item.icon || 'ahyoo');
    img.style.width = (size || 40) + 'px'; img.style.height = (size || 40) + 'px';
    img.style.objectFit = 'contain'; img.style.borderRadius = '10px';
    return img.outerHTML;
  }
  // Real release facts only: latest tag, largest asset size, total
  // asset download_count across the (filtered) releases.
  function releaseFacts(item, releases) {
    const list = releases ? releases.filter(item.filter || (() => true)) : [];
    const latest = list[0] || null;
    const size = latest && latest.assets && latest.assets.length
      ? Math.max(...latest.assets.map(a => a.size || 0)) : 0;
    const downloads = list.reduce((sum, r) =>
      sum + (r.assets || []).reduce((s, a) => s + (a.download_count || 0), 0), 0);
    return { list, latest, size, downloads };
  }

  // ---- injected stylesheet (concept-A layout; styles.css untouched) ----
  function injectStyle() {
    if (document.getElementById('store-v033-style')) return;
    const st = document.createElement('style');
    st.id = 'store-v033-style';
    st.textContent = `
.store-wrap{max-width:1240px;margin:0 auto;color:#f4f1ff}
.store-wrap .store-topbar{display:flex;align-items:center;gap:14px;margin:2px 0 20px;flex-wrap:nowrap}
.store-wrap .store-logo{width:54px;height:54px;border-radius:50%;flex:none;display:grid;place-items:center;overflow:hidden;background:radial-gradient(circle at 35% 30%,rgba(245,158,11,.45),rgba(20,12,40,.95));border:2px solid rgba(245,158,11,.75);box-shadow:0 0 22px rgba(245,158,11,.35)}
.store-wrap .store-logo img{width:100%;height:100%;object-fit:cover}
.store-wrap .store-topbar-title{font-size:22px;font-weight:900;line-height:1.15;display:flex;flex-direction:column;white-space:nowrap}
.store-wrap .store-topbar-title small{font-size:9.5px;letter-spacing:4.5px;color:#9d94c4;font-weight:600;margin-top:3px}
.store-wrap .store-cats{display:flex;gap:4px;margin-left:26px;flex:none}
.store-wrap .store-tab{padding:10px 15px;font-size:15.5px;font-weight:700;color:#d8d2f2;border-bottom:3px solid transparent;border-radius:10px 10px 0 0;background:none}
.store-wrap .store-tab:hover{color:#fff;background:rgba(168,85,247,.14)}
.store-wrap .store-tab.active{color:#fff;border-bottom-color:#e879f9;background:linear-gradient(180deg,rgba(168,85,247,.22),transparent)}
.store-wrap .store-search{margin-left:auto;display:flex;align-items:center;gap:9px;flex:0 1 340px;min-width:180px;padding:10px 14px;border-radius:12px;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.14);color:#9d94c4}
.store-wrap .store-search:focus-within{border-color:rgba(232,121,249,.65);box-shadow:0 0 0 3px rgba(232,121,249,.15)}
.store-wrap .store-search input{flex:1;min-width:0;background:none;border:none;outline:none;color:#fff;font-size:13.5px;user-select:text}
.store-wrap .store-search input::placeholder{color:#8b83b3}
.store-wrap .store-search kbd{font-size:11px;color:#b7aedd;border:1px solid rgba(255,255,255,.18);border-radius:6px;padding:2px 6px;background:rgba(255,255,255,.06)}
.store-wrap .store-account{flex:none;display:flex;align-items:center;gap:9px;padding:6px 14px 6px 7px;border-radius:99px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.16);font-size:14px;font-weight:700;color:#fff}
.store-wrap .store-account img{width:30px;height:30px;border-radius:50%;object-fit:cover}
.store-wrap .store-hero-banner{position:relative;border-radius:20px;overflow:hidden;min-height:356px;border:1px solid rgba(251,191,36,.4);background:#0a0603;box-shadow:0 26px 70px rgba(0,0,0,.65),0 0 54px rgba(245,158,11,.22);margin-bottom:30px}
.store-wrap .store-hero-img{position:absolute;top:0;right:0;width:74%;height:100%;object-fit:cover;object-position:center}
.store-wrap .store-hero-shade{position:absolute;inset:0;background:linear-gradient(90deg,#070403 26%,rgba(7,4,3,.88) 42%,rgba(7,4,3,.25) 62%,transparent 78%),linear-gradient(0deg,rgba(7,4,3,.55),transparent 34%)}
.store-wrap .store-hero-content{position:relative;z-index:2;padding:34px 42px 30px;max-width:660px}
.store-wrap .store-hero-badges{display:flex;gap:10px;margin-bottom:16px}
.store-wrap .badge-gold,.store-wrap .badge-hot{display:inline-flex;align-items:center;gap:6px;padding:5px 15px;border-radius:99px;font-size:13px;font-weight:900}
.store-wrap .badge-gold{color:#3a2403;background:linear-gradient(90deg,#fde68a,#f59e0b)}
.store-wrap .badge-hot{color:#fdba74;border:1.5px solid rgba(249,115,22,.8);background:rgba(67,20,7,.45)}
.store-wrap .store-hero-content h1{font-size:46px;line-height:1.24;font-style:italic;font-weight:900;letter-spacing:.5px;text-shadow:0 6px 30px rgba(0,0,0,.75)}
.store-wrap .store-hero-content h1 span{background:linear-gradient(90deg,#fde68a,#f59e0b,#f97316);-webkit-background-clip:text;background-clip:text;color:transparent}
.store-wrap .store-hero-content p{color:#efe6d2;line-height:1.8;margin:14px 0 18px;font-size:14.5px;text-shadow:0 2px 12px rgba(0,0,0,.8)}
.store-wrap .store-hero-features{display:flex;gap:30px;margin-bottom:24px}
.store-wrap .store-hero-features span{display:flex;align-items:center;gap:9px;color:#fde68a}
.store-wrap .store-hero-features b{display:flex;flex-direction:column;font-size:13.5px;line-height:1.3;color:#fff}
.store-wrap .store-hero-features small{font-size:11px;color:#cbbfa3;font-weight:500}
.store-wrap .store-hero-actions{display:flex;gap:14px;align-items:center}
.store-wrap .store-hero-install{display:inline-flex;align-items:center;gap:10px;padding:14px 34px;border-radius:99px;font-size:16.5px;font-weight:900;color:#3a2403;background:linear-gradient(90deg,#fde68a,#f59e0b,#f97316);box-shadow:0 14px 36px rgba(245,158,11,.5);transition:transform .18s}
.store-wrap .store-hero-install:hover{transform:translateY(-2px) scale(1.02)}
.store-wrap .store-hero-install small{font-size:13px;font-weight:800;opacity:.75}
.store-wrap .store-hero-more{width:48px;height:48px;border-radius:50%;border:1.5px solid rgba(255,255,255,.45);color:#fff;font-size:20px;background:rgba(0,0,0,.3);display:grid;place-items:center}
.store-wrap .store-hero-meta{margin-top:20px;color:#d6c9a8;font-size:13px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.store-wrap .store-hero-meta img{width:18px;height:18px;border-radius:50%;object-fit:cover}
.store-wrap .store-section-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px}
.store-wrap .store-section-title{font-size:21px;font-weight:900;border-left:5px solid #e879f9;padding-left:13px;margin:0}
.store-wrap .store-view-all{color:#b7aedd;font-size:13.5px;display:inline-flex;align-items:center;gap:4px;background:none}
.store-wrap .store-view-all:hover{color:#fff}
.store-wrap .store-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}
@media(max-width:1180px){.store-wrap .store-grid{grid-template-columns:repeat(3,1fr)}.store-wrap .store-cats{margin-left:8px}}
@media(max-width:880px){.store-wrap .store-grid{grid-template-columns:repeat(2,1fr)}.store-wrap .store-topbar{flex-wrap:wrap}.store-wrap .store-hero-content h1{font-size:34px}}
@media(max-width:560px){.store-wrap .store-grid{grid-template-columns:1fr}}
.store-wrap .store-card{position:relative;text-align:left;display:flex;flex-direction:column;padding:0;border-radius:16px;overflow:hidden;background:linear-gradient(180deg,#12101e,#0a0914);border:1px solid color-mix(in srgb,var(--store-a) 38%,transparent);transition:transform .22s,box-shadow .22s;color:#f4f1ff}
.store-wrap .store-card:hover{transform:translateY(-5px);box-shadow:0 22px 54px rgba(0,0,0,.6),0 0 34px color-mix(in srgb,var(--store-a) 45%,transparent)}
.store-wrap .store-card.gold{border-color:rgba(251,191,36,.55)}
.store-wrap .store-cover{position:relative;display:block;margin:0;height:auto;width:100%;aspect-ratio:16/6.95;overflow:hidden;background:linear-gradient(135deg,var(--store-a),var(--store-b))}
.store-wrap .store-cover img{width:100%;height:100%;object-fit:cover;display:block}
.store-wrap .store-badge{position:absolute;top:10px;left:10px;right:auto;padding:4px 12px;border-radius:99px;font-size:11.5px;font-weight:900;color:#3a2403;background:linear-gradient(90deg,#fde68a,#f59e0b,#f97316);box-shadow:0 6px 18px rgba(0,0,0,.45)}
.store-wrap .store-card-body{display:flex;flex-direction:column;gap:7px;padding:13px 15px 15px}
.store-wrap .store-card-name{display:flex;align-items:center;gap:8px;font-size:15.5px;font-weight:800;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.store-wrap .store-card-name .chip{flex:none;width:22px;height:22px;border-radius:7px;display:grid;place-items:center;color:#fff;background:linear-gradient(140deg,var(--store-a),var(--store-b))}
.store-wrap .store-card-foot{display:flex;align-items:center;gap:10px}
.store-wrap .store-card-meta{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.store-wrap .store-card-maker{display:flex;align-items:center;gap:5px;font-size:11.5px;color:#a79fd0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.store-wrap .store-card-maker img{width:16px;height:16px;border-radius:50%;object-fit:cover;flex:none}
.store-wrap .store-card-ver{flex:1;min-width:0;font-size:11.5px;color:#8f87b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.store-wrap .store-card-install{flex:none;display:inline-flex;align-items:center;gap:6px;padding:8px 16px;border-radius:99px;font-weight:800;font-size:13.5px;color:#fff;background:linear-gradient(90deg,var(--store-a),var(--store-b));box-shadow:0 8px 22px color-mix(in srgb,var(--store-a) 45%,transparent);cursor:pointer;transition:transform .15s}
.store-wrap .store-card-install:hover{transform:scale(1.06)}
.store-wrap .store-empty{grid-column:1/-1;text-align:center;color:#a79fd0;padding:56px 20px;border:1px dashed rgba(255,255,255,.18);border-radius:16px;line-height:1.9}
.store-wrap .store-footer{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:34px;padding-top:18px;border-top:1px solid rgba(255,255,255,.09);color:#7e76a8;font-size:12.5px}
.store-wrap .store-detail{border-radius:20px;transform-origin:top left}
.store-wrap .store-detail-head{position:relative;display:flex;align-items:center;gap:20px;padding:30px;border-radius:20px;overflow:hidden;border:1px solid color-mix(in srgb,var(--store-a) 50%,transparent);margin-bottom:18px;background:#0b0916}
.store-wrap .store-detail-cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:78% center}
.store-wrap .store-detail-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,4,12,.9) 24%,rgba(5,4,12,.48) 58%,rgba(5,4,12,.12))}
.store-wrap .store-detail-head>*:not(.store-detail-cover):not(.store-detail-shade){position:relative;z-index:2}
.store-wrap .store-back,.store-wrap .store-close{width:42px;height:42px;border-radius:50%;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.25);display:grid;place-items:center;flex:none;color:#fff}
.store-wrap .store-back:hover{background:rgba(168,85,247,.55)}
.store-wrap .store-close:hover{background:#e11d48}
.store-wrap .store-detail-icon{width:92px;height:92px;border-radius:24px;display:grid;place-items:center;color:#fff;background:linear-gradient(140deg,var(--store-a),var(--store-b));border:2px solid rgba(255,255,255,.35);flex:none;box-shadow:0 16px 40px rgba(0,0,0,.5)}
.store-wrap .store-detail-titles{flex:1;min-width:0;text-shadow:0 2px 14px rgba(0,0,0,.8)}
.store-wrap .store-detail-titles h2{font-size:27px;margin-bottom:6px;line-height:1.35}
.store-wrap .store-maker{color:#fde68a;font-weight:700;margin-bottom:4px}
.store-wrap .store-detail-cat{color:#cfc8f5;font-size:13px}
.store-wrap .store-install{font-size:16px;padding:14px 36px;border-radius:99px;flex:none;font-weight:900;color:#fff;background:linear-gradient(90deg,var(--store-a),var(--store-b));box-shadow:0 12px 32px color-mix(in srgb,var(--store-a) 50%,transparent)}
.store-wrap .store-detail-desc{line-height:1.9;color:#e6e0ff;margin-bottom:20px;font-size:15px}
.store-wrap .store-release-body{white-space:pre-wrap;user-select:text;line-height:1.8;color:#d8d2ff;font-size:13.5px;max-height:340px;overflow-y:auto;background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:16px;margin-bottom:14px}
.store-wrap .store-assets{display:flex;gap:10px;flex-wrap:wrap}
.store-wrap .store-asset-btn{display:inline-flex;align-items:center;gap:8px}
.store-wrap .store-others-btn{margin:6px 0 14px}
.store-wrap .store-version-row{border:1px solid rgba(255,255,255,.12);border-radius:15px;margin-bottom:10px;overflow:hidden;background:rgba(20,16,38,.7)}
.store-wrap .store-version-head{width:100%;display:flex;align-items:center;gap:14px;padding:15px 18px;font-size:15px;font-weight:700;text-align:left;color:#f4f1ff;background:none}
.store-wrap .store-version-head small{color:#a79fd0;font-weight:400;flex:1}
.store-wrap .store-version-head:hover{background:rgba(168,85,247,.18)}
.store-wrap .store-version-body{padding:0 18px 18px}`;
    document.head.appendChild(st);
  }

  let rootEl = null, activeCat = '全部', detailItem = null, searchQuery = '';

  async function render(host) {
    injectStyle();
    rootEl = host;
    host.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'store-wrap';
    const launcher = CATALOG[0];
    const accountName = (document.querySelector('#account-name') || {}).textContent || '訪客';
    wrap.innerHTML = `
      <div class="store-topbar">
        <span class="store-logo"><img src="../../assets/avatar.png" alt="阿柚"></span>
        <span class="store-topbar-title">阿柚 Ah yoo~ 商店<small>AH YOO~ STORE</small></span>
        <nav class="store-cats"></nav>
        <label class="store-search">${AhyooIcons.svg('search', 17)}<input type="text" placeholder="搜尋應用程式、遊戲、擴充功能…" value="${esc2(searchQuery)}"><kbd>⌘K</kbd></label>
        <span class="store-account"><img src="../../assets/avatar.png" alt="">${esc2(accountName)}${AhyooIcons.svg('chev-down', 15)}</span>
      </div>
      <section class="store-hero-banner">
        <img class="store-hero-img" src="../../assets/store-covers/hero-launcher.jpg" alt="">
        <div class="store-hero-shade"></div>
        <div class="store-hero-content">
          <div class="store-hero-badges">
            <span class="badge-gold">${AhyooIcons.svg('star-filled', 14)}推薦</span>
            <span class="badge-hot">${AhyooIcons.svg('bolt', 14)}熱門</span>
          </div>
          <h1>阿柚 Ah yoo~ gamer<br>啟動器 <span>Launcher</span></h1>
          <p>一鍵管理你的遊戲庫，極速啟動、智能分類、雲端同步。為玩家打造的下一代啟動器。<br>Launch. Play. Beyond.</p>
          <div class="store-hero-features">
            <span>${AhyooIcons.svg('bolt', 21)}<b>極速啟動<small>Fast Launch</small></b></span>
            <span>${AhyooIcons.svg('grid', 21)}<b>智能管理<small>Smart Library</small></b></span>
            <span>${AhyooIcons.svg('globe', 21)}<b>雲端同步<small>Cloud Sync</small></b></span>
          </div>
          <div class="store-hero-actions">
            <button class="store-hero-install">${AhyooIcons.svg('download', 19)}安裝<small>免費下載</small>${AhyooIcons.svg('chev-right', 16)}</button>
            <button class="store-hero-more" title="查看詳情">…</button>
          </div>
          <div class="store-hero-meta">載入版本中…</div>
        </div>
      </section>
      <div class="store-section-head">
        <h2 class="store-section-title">精選應用程式</h2>
        <button class="store-view-all">查看全部${AhyooIcons.svg('chev-right', 15)}</button>
      </div>
      <div class="store-grid"></div>
      <div class="store-detail hidden"></div>
      <div class="store-footer">
        <span>© 阿柚 Ah yoo~ 商店 · Meta Muse AI</span>
        <span>版本、大小與下載數直接從 GitHub Releases 抓取，不編造評分</span>
      </div>`;
    host.appendChild(wrap);
    const cats = wrap.querySelector('.store-cats');
    for (const c of CATS) {
      const b = document.createElement('button');
      b.className = 'store-tab' + (c === activeCat ? ' active' : '');
      b.textContent = c === '實用性' ? '實用工具' : c;
      b.dataset.cat = c;
      b.onclick = () => {
        activeCat = c;
        cats.querySelectorAll('.store-tab').forEach(x => x.classList.toggle('active', x === b));
        renderGrid();
      };
      cats.appendChild(b);
    }
    const searchInput = wrap.querySelector('.store-search input');
    searchInput.addEventListener('input', () => { searchQuery = searchInput.value.trim(); renderGrid(); });
    wrap.querySelector('.store-view-all').onclick = () => {
      activeCat = '全部'; searchQuery = ''; searchInput.value = '';
      cats.querySelectorAll('.store-tab').forEach(x => x.classList.toggle('active', x.dataset.cat === '全部'));
      renderGrid();
    };
    wrap.querySelector('.store-hero-install').onclick = async () => {
      const { releases, error } = await fetchReleases(launcher.repo);
      showInstallPopup(launcher, releaseFacts(launcher, releases).list, error);
    };
    wrap.querySelector('.store-hero-more').onclick = e => openDetail(launcher, e.currentTarget.closest('.store-hero-banner'));
    fetchReleases(launcher.repo).then(({ releases, error }) => {
      const el = wrap.querySelector('.store-hero-meta');
      if (!el) return;
      const { latest, size, downloads } = releaseFacts(launcher, releases);
      const ver = error ? '版本抓取失敗（網路）'
        : latest ? `版本 ${latest.tag_name}${size ? ' · ' + fmtSize(size) : ''} · 遊戲工具${downloads ? ' · 下載 ' + downloads.toLocaleString() + ' 次' : ''}`
        : '尚未發佈';
      el.innerHTML = `${esc2(ver)}<img src="../../assets/avatar.png" alt=""><span>${MAKER}</span>`;
    });
    renderGrid();
    [...new Set(CATALOG.map(i => i.repo))].forEach(fetchReleases);
  }

  function renderGrid() {
    const grid = rootEl.querySelector('.store-grid');
    const detail = rootEl.querySelector('.store-detail');
    detail.classList.add('hidden');
    rootEl.querySelector('.store-hero-banner').classList.remove('hidden');
    rootEl.querySelector('.store-section-head').classList.remove('hidden');
    grid.classList.remove('hidden');
    grid.innerHTML = '';
    const q = searchQuery.toLowerCase();
    const items = CATALOG.filter(i =>
      (activeCat === '全部' || i.cat === activeCat) &&
      (!q || [i.name, i.short, i.en || '', i.cat, i.repo, i.desc].join(' ').toLowerCase().includes(q)));
    // featured first (launcher is store #1 in 應用程式 / 全部)
    items.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    if (!items.length) {
      grid.innerHTML = `<div class="store-empty">找不到符合「${esc2(searchQuery)}」的應用程式。<br>換個關鍵字，或點右上「查看全部」回到完整清單。</div>`;
      return;
    }
    for (const item of items) {
      const card = document.createElement('button');
      card.className = 'store-card' + (item.gold ? ' gold' : '');
      card.dataset.id = item.id;
      card.style.cssText = themeStyle(item);
      card.innerHTML = `
        <span class="store-cover"><img src="${coverUrl(item)}" alt="${esc2(item.short)}" loading="lazy">${item.id === 'launcher' ? '<span class="store-badge">推薦 · 熱門</span>' : ''}</span>
        <span class="store-card-body">
          <span class="store-card-name"><span class="chip">${itemIcon(item, 14)}</span>${esc2(item.short)}</span>
          <span class="store-card-maker"><img src="../../assets/avatar.png" alt="">${MAKER}</span>
          <span class="store-card-foot">
            <span class="store-card-ver">載入版本中…</span>
            <span class="store-card-install" role="button" title="安裝 ${esc2(item.short)}">${AhyooIcons.svg('download', 15)}安裝</span>
          </span>
        </span>`;
      card.onclick = () => openDetail(item, card);
      card.querySelector('.store-card-install').onclick = async e => {
        e.stopPropagation();
        const { releases, error } = await fetchReleases(item.repo);
        showInstallPopup(item, releaseFacts(item, releases).list, error);
      };
      grid.appendChild(card);
      fetchReleases(item.repo).then(({ releases, error }) => {
        const el = card.querySelector('.store-card-ver');
        if (!el) return;
        const { latest, size, downloads } = releaseFacts(item, releases);
        el.textContent = error ? '版本抓取失敗（網路）'
          : latest ? `版本 ${latest.tag_name}${size ? ' · ' + fmtSize(size) : ''}${downloads ? ' · 下載 ' + downloads.toLocaleString() : ''}`
          : '尚未發佈（GitHub 無 Release）';
      });
    }
  }

  async function openDetail(item, cardEl) {
    detailItem = item;
    const grid = rootEl.querySelector('.store-grid');
    const detail = rootEl.querySelector('.store-detail');
    const fromRect = cardEl ? cardEl.getBoundingClientRect() : null;
    detail.innerHTML = `
      <div class="store-detail-head ${item.gold ? 'gold' : ''}" style="${themeStyle(item)}">
        <img class="store-detail-cover" src="${coverUrl(item)}" alt="">
        <div class="store-detail-shade"></div>
        <button class="store-back" title="返回">${AhyooIcons.svg('back', 20)}</button>
        <span class="store-detail-icon">${itemIcon(item, 64)}</span>
        <div class="store-detail-titles">
          <h2>${esc2(item.name)}</h2>
          <div class="store-maker">製作人：${MAKER}</div>
          <div class="store-detail-cat">${esc2(item.cat === '實用性' ? '實用工具' : item.cat)}${item.en ? ' · ' + esc2(item.en) : ''} · GitHub：${OWNER}/${esc2(item.repo)}</div>
        </div>
        <button class="store-install">安裝</button>
        <button class="store-close" title="關閉">${AhyooIcons.svg('x', 17)}</button>
      </div>
      <p class="store-detail-desc">${esc2(item.desc)}</p>
      <div class="store-versions"><div class="ai-status">正在從 GitHub 抓取版本…</div></div>`;
    grid.classList.add('hidden');
    detail.classList.remove('hidden');
    rootEl.querySelector('.store-hero-banner').classList.add('hidden');
    rootEl.querySelector('.store-section-head').classList.add('hidden');
    const scroller = rootEl.closest('#internal');
    if (scroller) scroller.scrollTop = 0;
    // shared-element style expand: animate from the card rect to full page
    if (fromRect && detail.animate) {
      const to = detail.getBoundingClientRect();
      const sx = Math.max(.08, fromRect.width / to.width);
      const sy = Math.max(.08, fromRect.height / to.height);
      detail.animate([
        { transform: `translate(${fromRect.left - to.left}px, ${fromRect.top - to.top}px) scale(${sx}, ${sy})`, opacity: .35, borderRadius: '20px' },
        { transform: 'none', opacity: 1, borderRadius: '20px' },
      ], { duration: 480, easing: 'cubic-bezier(.2,.9,.25,1)' });
    }
    detail.querySelector('.store-back').onclick = () => closeDetail(item, true);
    detail.querySelector('.store-close').onclick = () => closeDetail(item, false);
    const { releases, error } = await fetchReleases(item.repo);
    if (detailItem !== item) return;
    const list = releaseFacts(item, releases).list;
    renderVersions(item, list, error);
    const installBtn = detail.querySelector('.store-install');
    installBtn.onclick = () => showInstallPopup(item, list, error);
    if (!list.length) installBtn.textContent = error ? '安裝（抓取失敗）' : '尚未發佈';
  }

  function closeDetail(item, shrink) {
    const grid = rootEl.querySelector('.store-grid');
    const detail = rootEl.querySelector('.store-detail');
    const finish = () => { detailItem = null; renderGrid(); };
    if (!shrink || !detail.animate) { finish(); return; }
    // shrink back toward where the card will be (top-left area), others slide in
    const anim = detail.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translate(-32%, -38%) scale(.24, .18)', opacity: .25 },
    ], { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' });
    anim.onfinish = () => {
      finish();
      grid.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }],
        { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1)' });
    };
  }

  function assetButtons(item, release) {
    const wrap = document.createElement('div');
    wrap.className = 'store-assets';
    if (!release.assets || !release.assets.length) {
      wrap.innerHTML = '<span class="ai-status">這個版本沒有下載檔案</span>';
      return wrap;
    }
    for (const asset of release.assets) {
      const b = document.createElement('button');
      b.className = 'ghost-btn store-asset-btn';
      b.innerHTML = AhyooIcons.svg('download', 15) + `<span>${esc2(asset.name)}（${fmtSize(asset.size)}）</span>`;
      b.onclick = () => installAsset(item, asset, b);
      wrap.appendChild(b);
    }
    return wrap;
  }

  async function installAsset(item, asset, btn) {
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '下載中… ' + esc2(asset.name);
    const r = await window.ahyoo.downloadFile(asset.browser_download_url, asset.name);
    if (!r.ok) {
      btn.disabled = false; btn.innerHTML = old;
      toast('下載失敗：' + r.error, 'error');
      return;
    }
    toast(`下載完成：${asset.name}（${fmtSize(r.bytes)}）已存到下載資料夾`, 'success');
    if (item.extInstall && /\.(zip|crx)$/i.test(asset.name)) {
      btn.innerHTML = '正在匯入擴充功能…';
      const ir = await window.ahyoo.extensionsInstallPath(r.path);
      if (ir.ok) toast(`擴充功能安裝成功：${ir.info.name} v${ir.info.version}，工具列圖示已出現`, 'success');
      else toast('擴充功能匯入失敗：' + ir.error, 'error');
    }
    btn.disabled = false; btn.innerHTML = old;
  }

  function renderVersions(item, list, error) {
    const host = rootEl.querySelector('.store-versions');
    if (!host) return;
    host.innerHTML = '';
    if (error) {
      host.innerHTML = `<div class="card"><h3>版本抓取失敗</h3><p style="color:var(--muted);line-height:1.8">無法連線 GitHub（${esc2(error)}）。商店不編造版本，請檢查網路後重新開啟商店。</p></div>`;
      return;
    }
    if (!list.length) {
      host.innerHTML = `<div class="card"><h3>尚未發佈</h3><p style="color:var(--muted);line-height:1.8">GitHub repo ${OWNER}/${esc2(item.repo)} 目前沒有任何 Release。發佈後這裡會自動顯示版本、說明與下載。</p></div>`;
      return;
    }
    const latest = list[0];
    const latestCard = document.createElement('div');
    latestCard.className = 'card store-latest';
    latestCard.innerHTML = `<h3>最新版本 ${esc2(latest.tag_name)} <small style="color:var(--muted)">${esc2(latest.name || '')} · ${fmtDate(latest.published_at)}</small></h3>
      <div class="store-release-body">${esc2((latest.body || '（無說明）').slice(0, 4000))}</div>`;
    latestCard.appendChild(assetButtons(item, latest));
    host.appendChild(latestCard);
    if (list.length > 1) {
      const othersBtn = document.createElement('button');
      othersBtn.className = 'ghost-btn store-others-btn';
      othersBtn.textContent = `其他版本（共 ${list.length} 個，點開展開）`;
      const others = document.createElement('div');
      others.className = 'store-others hidden';
      othersBtn.onclick = () => {
        others.classList.toggle('hidden');
        othersBtn.textContent = others.classList.contains('hidden')
          ? `其他版本（共 ${list.length} 個，點開展開）` : '收起其他版本';
      };
      // accordion: opening one version closes the others (incl. latest body)
      for (const rel of list) {
        const row = document.createElement('div');
        row.className = 'store-version-row';
        const head = document.createElement('button');
        head.className = 'store-version-head';
        head.innerHTML = `<span>${esc2(rel.tag_name)}${rel === latest ? '（最新）' : ''}</span><small>${fmtDate(rel.published_at)}</small>${AhyooIcons.svg('chev-down', 16)}`;
        const body = document.createElement('div');
        body.className = 'store-version-body hidden';
        body.innerHTML = `<div class="store-release-body">${esc2((rel.body || '（無說明）').slice(0, 4000))}</div>`;
        body.appendChild(assetButtons(item, rel));
        head.onclick = () => {
          const willOpen = body.classList.contains('hidden');
          others.querySelectorAll('.store-version-body').forEach(x => x.classList.add('hidden'));
          if (willOpen) body.classList.remove('hidden');
        };
        row.append(head, body);
        others.appendChild(row);
      }
      host.append(othersBtn, others);
    }
  }

  function showInstallPopup(item, list, error) {
    const old = document.getElementById('store-install-popup');
    if (old) old.remove();
    const pop = document.createElement('div');
    pop.id = 'store-install-popup';
    pop.className = 'modal';
    const latest = list && list[0];
    pop.innerHTML = `
      <div class="modal-card wide">
        <div class="ai-login-head"><span>安裝 ${esc2(item.name)}</span>
        <button class="ghost-btn" id="store-install-close">關閉</button></div>
        ${error ? `<p style="color:#fda4af;line-height:1.8">GitHub 版本抓取失敗：${esc2(error)}</p>`
          : !latest ? `<p style="color:var(--muted);line-height:1.8">尚未發佈：GitHub 上還沒有 Release，發佈後這裡會顯示最新版本與下載。</p>`
          : `<h3 style="margin-bottom:8px">最新版本 ${esc2(latest.tag_name)} <small style="color:var(--muted)">${fmtDate(latest.published_at)}</small></h3>
             <div class="store-release-body">${esc2((latest.body || '（無說明）').slice(0, 3000))}</div>
             <div class="store-install-assets"></div>
             <p class="modal-note">其他版本請在詳情頁「其他版本」展開查看與下載。</p>`}
      </div>`;
    document.body.appendChild(pop);
    pop.querySelector('#store-install-close').onclick = () => pop.remove();
    pop.addEventListener('click', e => { if (e.target === pop) pop.remove(); });
    if (latest) pop.querySelector('.store-install-assets').appendChild(assetButtons(item, latest));
  }

  window.AhyooStore = { render, CATALOG, fetchReleases, openDetail };
})();

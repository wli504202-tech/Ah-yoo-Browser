'use strict';
// Internal pages: extensions manager, settings, history, bookmarks, downloads,
// music center, vault, performance, file studio, tools, about. + onboarding.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function switchEl(on, onchange) {
  const b = document.createElement('button');
  b.className = 'switch' + (on ? ' on' : '');
  b.onclick = () => { b.classList.toggle('on'); onchange(b.classList.contains('on')); };
  return b;
}
function setSetting(key, value) {
  state.settings[key] = value;
  window.ahyoo.settingsSet({ [key]: value });
}
function pageShell(title, sub) {
  const wrap = document.createElement('div'); wrap.className = 'page';
  wrap.innerHTML = `<h1>${esc(title)}</h1><div class="sub">${sub}</div>`;
  return wrap;
}

let floatRoute = null; // route currently shown in the floating window
async function renderInternal(route, hostEl) {
  // Internal pages open as floating windows; re-renders from inside a page
  // (renderInternal('extensions') after install etc.) stay in that window.
  if (!hostEl && floatRoute && route.split('/')[0] === floatRoute.split('/')[0]) {
    hostEl = document.querySelector('#float-window .float-body');
  }
  const host = hostEl || $('#internal'); host.innerHTML = '';
  try { return await renderInternalInner(route, host); }
  catch (e) {
    console.error('internal page failed', route, e);
    host.innerHTML = '';
    const wrap = pageShell('頁面載入失敗', '這個頁面出錯了，但瀏覽器沒有當掉。');
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = '<p style="color:#fda4af;line-height:1.8">錯誤：' + esc(e.message || e) + '</p>';
    const retry = document.createElement('button'); retry.className = 'primary-btn'; retry.textContent = '重新載入';
    retry.onclick = () => renderInternal(route, host);
    card.appendChild(retry); wrap.appendChild(card); host.appendChild(wrap);
  }
}
async function renderInternalInner(route, host) {
  const [page, arg] = route.split('/');
  const tab = activeTab();
  const titles = { store: '阿柚 Ah yoo~ 商店', extensions: '擴充功能', settings: '設定', history: '歷史紀錄', bookmarks: '書籤', downloads: '下載', music: '音樂中心', vault: '密碼保管庫', performance: '效能中心', studio: '檔案工作室', about: '關於 Ah yoo~ Browser', tool: '工具' };
  if (tab) { tab.title = titles[page] || 'Ah yoo~'; renderTabs(); }
  if (page === 'store') return window.AhyooStore.render(host);
  if (page === 'extensions') return pageExtensions(host);
  if (page === 'settings') return pageSettings(host);
  if (page === 'history') return pageHistory(host);
  if (page === 'bookmarks') return pageBookmarks(host);
  if (page === 'downloads') return pageDownloads(host);
  if (page === 'music') return pageMusic(host);
  if (page === 'vault') return pageVault(host);
  if (page === 'performance') return pagePerformance(host);
  if (page === 'studio') return pageStudio(host);
  if (page === 'about') return pageAbout(host);
  if (page === 'tool') return pageTool(host, arg);
  host.appendChild(pageShell('找不到頁面', '這個內部頁面不存在。'));
}

// ---------- extensions manager (ID/description/permissions live HERE only) ----------
async function pageExtensions(host) {
  state.extensions = await window.ahyoo.extensionsList();
  const wrap = pageShell('擴充功能', '支援 Chrome 擴充功能（資料夾 / .zip / .crx）。點工具列圖示會直接開啟擴充自己的 popup（自家大小）；宣告 sidePanel 的開側邊欄。Firefox / Edge 專屬 API 尚不相容，會誠實顯示載入失敗原因。');
  const bar = document.createElement('div'); bar.className = 'card';
  bar.innerHTML = `<h3>匯入擴充功能</h3><p style="color:var(--muted);line-height:1.7;margin-bottom:14px">.zip/.crx 檔案和資料夾是兩個不同的選擇器（Windows 上混在一起會選不到檔案）。也可以直接把 .zip/.crx 或資料夾拖進這個視窗。manifest.json 在根目錄或包一層資料夾都可以，成功或失敗都會跳提示，絕不默默跳過。</p>`;
  const btnRow = document.createElement('div');
  btnRow.style.display = 'flex'; btnRow.style.gap = '12px'; btnRow.style.flexWrap = 'wrap';
  const mkImportBtn = (label, fn, primary) => {
    const b = document.createElement('button');
    b.className = primary ? 'primary-btn' : 'ghost-btn'; b.textContent = label;
    b.onclick = async () => {
      const r = await fn();
      if (r.cancelled) return;
      if (r.ok) { toast(`擴充功能安裝成功：${r.info.name} v${r.info.version}`, 'success'); renderInternal('extensions'); }
      else toast('擴充功能安裝失敗：' + r.error, 'error');
    };
    btnRow.appendChild(b);
    return b;
  };
  mkImportBtn('匯入 .zip/.crx 檔案', () => window.ahyoo.extensionsInstallFileDialog(), true).id = 'ext-import-file-btn';
  mkImportBtn('匯入資料夾（未封裝）', () => window.ahyoo.extensionsInstallFolderDialog(), false).id = 'ext-import-folder-btn';
  bar.appendChild(btnRow);
  const dropzone = document.createElement('div');
  dropzone.className = 'ext-dropzone'; dropzone.id = 'ext-dropzone';
  dropzone.innerHTML = AhyooIcons.svg('puzzle',34) + '<br><strong>把 .zip / .crx 檔案或擴充功能資料夾拖到這裡放開</strong><br><small>拖進視窗任何位置都可以，放開就會匯入</small>';
  bar.appendChild(dropzone);
  wrap.appendChild(bar);
  if (!state.extensions.length) {
    const empty = document.createElement('div'); empty.className = 'card';
    empty.innerHTML = '<h3>尚未安裝任何擴充功能</h3><p style="color:var(--muted)">匯入後工具列會出現擴充自己的圖示按鈕。</p>';
    wrap.appendChild(empty);
  }
  for (const ext of state.extensions) {
    const card = document.createElement('div'); card.className = 'card ext-card';
    const img = document.createElement('img');
    img.src = ext.iconData || iconUrl('extensions');
    img.onerror = () => img.src = '../../assets/icon-512.png';
    const main = document.createElement('div'); main.style.flex = '1';
    main.innerHTML = `<h3>${esc(ext.name)} <small style="color:var(--muted)">v${esc(ext.version)} · MV${ext.manifestVersion || '?'}</small></h3>
      <div class="ext-meta">${esc(ext.description || '（無說明）')}<br>擴充 ID：${esc(ext.id)}<br>開啟方式：${ext.action.kind === 'popup' ? 'Popup（自家大小）' : ext.action.kind === 'sidePanel' ? '側邊欄' : ext.action.kind === 'options' ? '設定頁' : '無'}${ext.sidePanelPage ? '＋側邊欄' : ''}<br>
      ${(ext.commands && ext.commands.some(c => c.shortcut)) ? '快捷鍵：' + ext.commands.filter(c => c.shortcut).map(c => `<span class="perm">${esc(c.shortcut)} ${esc(c.description || c.name)}</span>`).join('') + '<br>' : ''}
      權限：${ext.permissions.length ? ext.permissions.map(p => `<span class="perm">${esc(p)}</span>`).join('') : '無'}</div>`;
    const actions = document.createElement('div');
    actions.style.display = 'flex'; actions.style.flexDirection = 'column'; actions.style.gap = '9px'; actions.style.alignItems = 'flex-end';
    const openBtn = document.createElement('button'); openBtn.className = 'primary-btn'; openBtn.textContent = '開啟';
    openBtn.onclick = () => activateExtension(ext.id, openBtn);
    const removeBtn = document.createElement('button'); removeBtn.className = 'ghost-btn'; removeBtn.textContent = '移除';
    removeBtn.onclick = async () => { await window.ahyoo.extensionsRemove(ext.id); toast('已移除：' + ext.name); renderInternal('extensions'); };
    const sw = switchEl(ext.enabled, async on => {
      await window.ahyoo.extensionsSetEnabled(ext.id, on);
      toast(on ? '已啟用：' + ext.name : '已停用：' + ext.name);
    });
    actions.append(sw, openBtn);
    if (ext.sidePanelPage) {
      const sideBtn = document.createElement('button'); sideBtn.className = 'ghost-btn'; sideBtn.textContent = '開啟側邊欄';
      sideBtn.onclick = () => openExtensionSidePanel(ext.id);
      actions.appendChild(sideBtn);
    }
    if (ext.optionsPage) {
      const optBtn = document.createElement('button'); optBtn.className = 'ghost-btn'; optBtn.textContent = '擴充設定';
      optBtn.onclick = () => createTab(`chrome-extension://${ext.id}/${ext.optionsPage}`);
      actions.appendChild(optBtn);
    }
    actions.appendChild(removeBtn);
    card.append(img, main, actions);
    wrap.appendChild(card);
  }
  host.appendChild(wrap);
}

// ---------- settings ----------
function pageSettings(host) {
  const s = state.settings;
  const wrap = pageShell('設定', '所有設定即時生效並存在本機。Google 登入綁定 ID 尚未提供，登入系統尚未開啟。');
  const mk = (title, rows) => {
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<h3>${title}</h3>`;
    for (const [label, desc, control] of rows) {
      const row = document.createElement('div'); row.className = 'row';
      row.innerHTML = `<div class="grow">${label}<small>${desc}</small></div>`;
      row.appendChild(control); card.appendChild(row);
    }
    wrap.appendChild(card);
  };
  const sw = (key, after) => switchEl(!!s[key], on => { setSetting(key, on); if (after) after(on); });
  mk('外觀與動畫', [
    ['搜尋海浪過場', '按 Enter 時黑色海浪左到右、結果跟在波浪後出現', sw('searchFx')],
    ['開場動畫', '頭像進場、優化中、黑屏亮起', sw('animations')],
    ['音樂波浪強度', '首頁光環與海浪的跳動幅度', (() => { const r = document.createElement('input'); r.type = 'range'; r.min = 0.2; r.max = 2; r.step = 0.1; r.value = s.waveIntensity ?? 1; r.oninput = () => { setSetting('waveIntensity', +r.value); AhyooWave.setOptions({ intensity: +r.value }); }; return r; })()],
    ['高潮震動', '音樂高潮時畫面跟著震動', sw('shake', on => AhyooWave.setOptions({ shake: on }))],
    ['搜尋結果黑色版面', 'Google / Bing 搜尋強制深色，不變白色', sw('darkWeb')],
    ['影音 Ambient Light', '影片顏色渲染到畫面邊緣', sw('ambient')],
  ]);
  mk('音樂', [
    ['啟動自動播放', '開啟瀏覽器就播放初始音樂', sw('musicAutoplay')],
    ['音樂音量', '搜尋時會自動降音', (() => { const r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 1; r.step = 0.05; r.value = s.musicVolume ?? 0.8; r.oninput = () => { setSetting('musicVolume', +r.value); duckMusic(state.music.ducked); }; return r; })()],
  ]);
  mk('瀏覽器行為', [
    ['關閉縮到系統匣', '預設開啟：關閉視窗後背景駐留，點系統匣圖示打開', sw('trayOnClose')],
    ['開機自動啟動', '登入 Windows / Linux 時自動駐留後台', sw('autoLaunch')],
    ['遊戲模式', '非作用分頁 30 秒休眠、降低渲染，把資源留給遊戲', sw('gameMode')],
    ['關閉時分頁處理', '下次開啟還原紀錄或開新分頁', (() => {
      const sel = document.createElement('select');
      sel.innerHTML = '<option value="ask">每次詢問</option><option value="restore">還原之前的紀錄</option><option value="new">開啟新分頁</option>';
      sel.value = s.restoreOnClose || 'ask';
      sel.onchange = () => setSetting('restoreOnClose', sel.value);
      return sel;
    })()],
    ['預設搜尋平台', '首頁搜尋框左側選單的預設值', (() => {
      const sel = document.createElement('select');
      for (const [id, [name]] of Object.entries(PROVIDERS)) sel.innerHTML += `<option value="${id}">${name}</option>`;
      sel.value = s.provider || 'google';
      sel.onchange = () => { setSetting('provider', sel.value); $('#provider-select').value = sel.value; $('#provider-select').dispatchEvent(new Event('change')); };
      return sel;
    })()],
  ]);
  // Website permissions manager: every origin with a non-default setting.
  const permCard = document.createElement('div'); permCard.className = 'card';
  permCard.id = 'site-perm-manager';
  permCard.innerHTML = '<h3>網站權限管理</h3><p style="color:var(--muted);line-height:1.7;margin-bottom:8px">逐網站設定彈出視窗／通知／位置／相機／麥克風／Cookie／JavaScript／圖片／聲音／自動播放（允許／封鎖／詢問）。在網頁上點網址列左邊的鎖頭也能改目前網站；這裡列出所有已設定過的網站，可改可刪。</p><div class="site-perm-list">載入中…</div>';
  wrap.appendChild(permCard);
  (async () => {
    try { state.sitePerms = (await window.ahyoo.sitePermissionsGet()) || {}; } catch {}
    const listEl = permCard.querySelector('.site-perm-list');
    const origins = Object.keys(state.sitePerms).sort();
    if (!origins.length) {
      listEl.innerHTML = '<p style="color:var(--muted)">尚未設定任何網站（全部是預設「詢問」）。到任一網站點網址列鎖頭即可設定。</p>';
      return;
    }
    listEl.innerHTML = '';
    for (const origin of origins) {
      const box = document.createElement('div'); box.className = 'site-perm-origin';
      const head = document.createElement('div'); head.className = 'site-perm-head';
      const grow = document.createElement('div'); grow.className = 'grow'; grow.textContent = origin;
      const del = document.createElement('button'); del.className = 'ghost-btn'; del.textContent = '刪除此網站設定';
      del.onclick = async () => {
        const r = await window.ahyoo.sitePermissionsDelete(origin);
        if (r && r.perms) state.sitePerms = r.perms;
        state.tabs.filter(t => originOfUrl(t.url) === origin).forEach(applyTabSound);
        toast('已刪除 ' + origin + ' 的權限設定（回到詢問）', 'success');
        renderInternal('settings');
      };
      head.append(grow, del);
      const rows = document.createElement('div');
      renderPermRows(rows, origin);
      box.append(head, rows);
      listEl.appendChild(box);
    }
  })();
  const profile = document.createElement('div'); profile.className = 'card';
  profile.innerHTML = `<h3>個人檔案</h3>
    <div class="row"><div class="grow">用戶名<small>AI 回答會以此名稱開頭（個人檔案指令）</small></div></div>`;
  const nameInput = document.createElement('input'); nameInput.type = 'text'; nameInput.value = s.profileName || '訪客'; nameInput.placeholder = '用戶名';
  const promptInput = document.createElement('textarea');
  promptInput.style.width = '100%'; promptInput.rows = 3;
  promptInput.placeholder = '個人檔案指令，例如：每次回答請以「阿柚」開頭';
  promptInput.value = s.profilePrompt || '';
  const saveBtn = document.createElement('button'); saveBtn.className = 'primary-btn'; saveBtn.textContent = '套用設定';
  saveBtn.onclick = () => {
    setSetting('profileName', nameInput.value || '訪客');
    setSetting('profilePrompt', promptInput.value);
    $('#account-name').textContent = nameInput.value || '訪客';
    toast('套用設定中…完成', 'success');
  };
  profile.append(nameInput, promptInput, saveBtn);
  wrap.appendChild(profile);
  const misc = document.createElement('div'); misc.className = 'card';
  misc.innerHTML = '<h3>其他</h3>';
  const vpnRow = document.createElement('div'); vpnRow.className = 'row';
  vpnRow.innerHTML = '<div class="grow">VPN<small>尚未整合 VPN 供應商，未設定（不做假連線）</small></div>';
  const vpnBtn = document.createElement('button'); vpnBtn.className = 'ghost-btn'; vpnBtn.textContent = '未設定';
  vpnBtn.onclick = () => toast('VPN 尚未提供：需要先訂閱 VPN 供應商才能選最低延遲節點', 'error');
  vpnRow.appendChild(vpnBtn); misc.appendChild(vpnRow);
  const updRow = document.createElement('div'); updRow.className = 'row';
  updRow.innerHTML = `<div class="grow">檢查更新<small>目前版本 v0.3.3，更新來源 GitHub Releases</small></div>`;
  const updBtn = document.createElement('button'); updBtn.className = 'ghost-btn'; updBtn.textContent = '檢查更新';
  updBtn.onclick = async () => {
    updBtn.textContent = '檢查中…';
    const r = await window.ahyoo.updateCheck();
    updBtn.textContent = '檢查更新';
    if (r.available) toast('有新版本 v' + r.version + '，是否現在更新請到 GitHub Releases 下載', 'success');
    else toast(r.ok ? '已是最新版本 v0.3.3' : r.error, r.ok ? 'success' : 'error');
  };
  updRow.appendChild(updBtn); misc.appendChild(updRow);
  const aboutBtn = document.createElement('button'); aboutBtn.className = 'ghost-btn'; aboutBtn.textContent = '關於 Ah yoo~ Browser v0.3.3';
  aboutBtn.onclick = () => openFloatWindow('about');
  misc.appendChild(aboutBtn);
  wrap.appendChild(misc);
  host.appendChild(wrap);
}

function pageHistory(host) {
  const wrap = pageShell('歷史紀錄', '只存在本機。');
  const card = document.createElement('div'); card.className = 'card';
  if (!state.history.length) card.innerHTML = '<p style="color:var(--muted)">尚無歷史紀錄</p>';
  for (const h of state.history.slice(0, 200)) {
    const item = document.createElement('div'); item.className = 'list-item';
    item.innerHTML = `<div class="li-main"><div class="li-title">${esc(h.title || h.url)}</div><div class="li-url">${esc(h.url)} · ${new Date(h.time).toLocaleString('zh-TW')}</div></div>`;
    item.onclick = () => { closeFloatWindow(); navigate(activeTab(), h.url); };
    card.appendChild(item);
  }
  const clear = document.createElement('button'); clear.className = 'ghost-btn'; clear.textContent = '清除全部歷史';
  clear.onclick = () => { state.history = []; window.ahyoo.storeSet('history', []); renderInternal('history'); toast('歷史已清除'); };
  wrap.append(card, clear); host.appendChild(wrap);
}
function pageBookmarks(host) {
  const wrap = pageShell('書籤', '在網頁上點工具列星號圖示加入。');
  const card = document.createElement('div'); card.className = 'card';
  if (!state.bookmarks.length) card.innerHTML = '<p style="color:var(--muted)">尚無書籤</p>';
  state.bookmarks.forEach((bm, i) => {
    const item = document.createElement('div'); item.className = 'list-item';
    item.innerHTML = `<span>${AhyooIcons.svg('star',17)}</span><div class="li-main"><div class="li-title">${esc(bm.title)}</div><div class="li-url">${esc(bm.url)}</div></div>`;
    const del = document.createElement('button'); del.className = 'ghost-btn'; del.textContent = '刪除';
    del.onclick = e => { e.stopPropagation(); state.bookmarks.splice(i, 1); window.ahyoo.storeSet('bookmarks', state.bookmarks); renderBookmarksBar(); renderInternal('bookmarks'); };
    item.appendChild(del);
    item.onclick = () => { closeFloatWindow(); navigate(activeTab(), bm.url); };
    card.appendChild(item);
  });
  wrap.appendChild(card); host.appendChild(wrap);
}
function pageDownloads(host) {
  const wrap = pageShell('下載', '下載區左下角固定顯示版本與前往官網。');
  const card = document.createElement('div'); card.className = 'card';
  if (!state.downloads.length) card.innerHTML = '<p style="color:var(--muted)">尚無下載項目</p>';
  for (const d of state.downloads) {
    const item = document.createElement('div'); item.className = 'list-item';
    item.innerHTML = `<span>${AhyooIcons.svg('download',17)}</span><div class="li-main"><div class="li-title">${esc(d.filename)}</div><div class="li-url">${esc(d.state)} · ${esc(d.url)}</div></div>`;
    if (d.savePath) {
      const b = document.createElement('button'); b.className = 'ghost-btn'; b.textContent = '開啟資料夾';
      b.onclick = () => window.ahyoo.showItem(d.savePath); item.appendChild(b);
    }
    card.appendChild(item);
  }
  wrap.appendChild(card); host.appendChild(wrap);
}

// ---------- music center ----------
function pageMusic(host) {
  const wrap = pageShell('音樂中心', '匯入檔案或資料夾後循環輪播，播完真的換下一首；分析結果有快取，不重複分析。');
  const now = document.createElement('div'); now.className = 'card';
  const cur0 = state.music.list[state.music.index];
  now.innerHTML = `<h3><span id="music-now-head">${state.music.error ? '播放失敗' : audio.paused ? '已暫停' : '正在播放'}</span>：<span id="music-now-title">${esc(cur0 ? trackDisplayName(cur0) : '—')}</span></h3>
    <div id="analysis-status" style="color:var(--cyan);font-size:13px;margin-bottom:12px">分析狀態：尚未分析</div>
    <canvas id="analysis-wave" width="860" height="72" style="width:100%;height:72px;border-radius:12px;background:rgba(0,0,0,.35);margin-bottom:12px"></canvas>`;
  const controls = document.createElement('div');
  controls.style.display = 'flex'; controls.style.gap = '10px'; controls.style.flexWrap = 'wrap';
  const mkBtn = (label, fn, primary) => { const b = document.createElement('button'); b.className = (primary ? 'primary-btn' : 'ghost-btn') + ' icon-btn'; b.innerHTML = label; b.onclick = fn; controls.appendChild(b); return b; };
  mkBtn(AhyooIcons.svg('prev',16) + ' 上一首', () => playTrack(state.music.index - 1, true));
  mkBtn((audio.paused ? AhyooIcons.svg('play',16) + ' 播放' : AhyooIcons.svg('pause',16) + ' 暫停'), () => { toggleMusic(); setTimeout(updateNowPlaying, 200); }, true).id = 'music-toggle-btn';
  mkBtn(AhyooIcons.svg('next',16) + ' 下一首（真的換歌）', () => nextTrack(true));
  mkBtn('模式：' + ({ all: '全部循環', one: '單曲循環', shuffle: '隨機' })[state.music.mode], () => {
    state.music.mode = { all: 'one', one: 'shuffle', shuffle: 'all' }[state.music.mode];
    renderInternal('music');
  });
  mkBtn('匯入音樂檔案', async () => {
    const files = await window.ahyoo.musicPick('files');
    if (files.length) {
      const startAt = state.music.list.length;
      state.music.list.push(...files.map(t => ({ ...t, name: trackDisplayName(t), url: repairTrackUrl(t) })));
      saveMusic();
      toast(`已加入 ${files.length} 首，開始播放第一首匯入的歌`, 'success');
      playTrack(startAt, true); // prove it really plays (or show the real error)
      renderInternal('music');
    }
  });
  mkBtn('匯入音樂資料夾（循環播放）', async () => {
    const files = await window.ahyoo.musicPick('folder');
    if (files.length) { state.music.list = files; saveMusic(); playTrack(0, true); renderInternal('music'); }
    else toast('資料夾裡沒有音樂檔案', 'error');
  });
  now.appendChild(controls); wrap.appendChild(now);
  const list = document.createElement('div'); list.className = 'card';
  list.innerHTML = '<h3>播放清單（點歌名立即切換）</h3>';
  state.music.list.forEach((track, i) => {
    const row = document.createElement('div');
    row.className = 'track-row' + (i === state.music.index && !audio.paused && !state.music.error ? ' playing' : '') + (track._error ? ' error' : '');
    const cached = analysisCache[analysisKey(track)];
    const status = track._error ? '播放失敗：' + track._error
      : cached && cached.peaks ? fmtDur(cached.duration) + ' · 已分析快取'
      : analysisStatus[analysisKey(track)] || '尚未分析';
    row.innerHTML = `<span>${i === state.music.index ? AhyooIcons.svg('music',16) : i + 1}</span><span style="flex:1">${esc(trackDisplayName(track))}</span><small class="track-analysis" data-key="${esc(analysisKey(track))}" style="color:var(--muted)">${esc(status)}</small>`;
    row.onclick = () => playTrack(i, true);
    list.appendChild(row);
  });
  wrap.appendChild(list); host.appendChild(wrap);
  const cur = state.music.list[state.music.index];
  if (cur) analyzeTrack(cur).then(drawAnalysisWave);
}
function drawAnalysisWave(result) {
  const canvas = document.getElementById('analysis-wave');
  if (!canvas || !result || !result.peaks) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const bw = W / result.peaks.length;
  result.peaks.forEach((peak, i) => {
    const h = Math.max(3, peak * (H - 8));
    const g = ctx.createLinearGradient(0, H - h, 0, H);
    g.addColorStop(0, '#ec4899'); g.addColorStop(.55, '#a855f7'); g.addColorStop(1, '#22d3ee');
    ctx.fillStyle = g;
    ctx.fillRect(i * bw + 1, H - h, bw - 2, h);
  });
}
function saveMusic() { window.ahyoo.storeSet('music', { list: state.music.list.filter(t => !t.builtin).map(({ _error, ...t }) => t) }); }

// ---------- vault ----------
async function pageVault(host) {
  const wrap = pageShell('密碼保管庫', '本地加密儲存（系統安全儲存），AI 讀不到密碼。遇到登入頁時會停下來等你操作，密碼不外洩。');
  const entries = await Promise.race([window.ahyoo.vaultGet(), new Promise(r => setTimeout(() => r([]), 4000))]);
  const card = document.createElement('div'); card.className = 'card';
  card.innerHTML = '<h3>已儲存帳號</h3>';
  if (!entries.length) card.innerHTML += '<p style="color:var(--muted)">尚無儲存的帳號</p>';
  entries.forEach((en, i) => {
    const row = document.createElement('div'); row.className = 'row';
    row.innerHTML = `<div class="grow">${esc(en.site)}<small>${esc(en.username)} · 密碼 ••••••••</small></div>`;
    const fill = document.createElement('button'); fill.className = 'ghost-btn'; fill.textContent = '前往登入';
    fill.onclick = () => { toast('已開啟登入頁，等待你操作（密碼不會自動外洩）'); createTab(en.site.startsWith('http') ? en.site : 'https://' + en.site); };
    const del = document.createElement('button'); del.className = 'ghost-btn'; del.textContent = '刪除';
    del.onclick = async () => { entries.splice(i, 1); await window.ahyoo.vaultSet(entries); renderInternal('vault'); };
    row.append(fill, del); card.appendChild(row);
  });
  wrap.appendChild(card);
  const add = document.createElement('div'); add.className = 'card';
  add.innerHTML = '<h3>新增帳號</h3>';
  const site = document.createElement('input'); site.type = 'text'; site.placeholder = '網站（例如 github.com）'; site.style.marginRight = '8px';
  const user = document.createElement('input'); user.type = 'text'; user.placeholder = '帳號'; user.style.marginRight = '8px';
  const pass = document.createElement('input'); pass.type = 'password'; pass.placeholder = '密碼'; pass.style.marginRight = '8px';
  const btn = document.createElement('button'); btn.className = 'primary-btn'; btn.textContent = '加密儲存';
  btn.onclick = async () => {
    if (!site.value || !user.value || !pass.value) return toast('三個欄位都要填', 'error');
    entries.push({ site: site.value, username: user.value, password: pass.value });
    const r = await window.ahyoo.vaultSet(entries);
    toast(r.encrypted ? '已用系統安全儲存加密' : '已儲存（此系統無安全儲存，使用本機編碼）', 'success');
    renderInternal('vault');
  };
  add.append(site, user, pass, btn);
  wrap.appendChild(add); host.appendChild(wrap);
}

// ---------- performance ----------
async function pagePerformance(host) {
  const wrap = pageShell('效能中心', '為低階電腦與遊戲優化：非作用分頁休眠凍結、不渲染，影片切走留聲音停渲染。');
  const info = await window.ahyoo.netInfo();
  const card = document.createElement('div'); card.className = 'card';
  card.innerHTML = `<h3>裝置</h3>
    <div class="row"><div class="grow">CPU 核心<small>${info.cpus} 核心</small></div></div>
    <div class="row"><div class="grow">記憶體<small>${info.memGB} GB</small></div></div>
    <div class="row"><div class="grow">建議設定<small>${info.memGB <= 8 ? '低階模式：開啟遊戲模式、波浪強度 0.7' : '高階模式：全部特效開啟'}</small></div></div>`;
  const gameRow = document.createElement('div'); gameRow.className = 'row';
  gameRow.innerHTML = '<div class="grow">遊戲模式<small>非作用分頁 30 秒休眠、無痕式快速搜尋、降低渲染</small></div>';
  gameRow.appendChild(switchEl(!!state.settings.gameMode, on => { setSetting('gameMode', on); toast(on ? '遊戲模式開啟' : '遊戲模式關閉'); }));
  card.appendChild(gameRow);
  const sleepBtn = document.createElement('button'); sleepBtn.className = 'primary-btn'; sleepBtn.textContent = '立即休眠所有非作用分頁';
  sleepBtn.onclick = () => {
    let n = 0;
    for (const t of state.tabs) if (t.id !== state.activeId && t.view) { sleepTab(t); n++; }
    toast(`已休眠 ${n} 個分頁，點回去會自動重新載入`, 'success');
  };
  card.appendChild(sleepBtn);
  wrap.appendChild(card);
  const tabsCard = document.createElement('div'); tabsCard.className = 'card';
  tabsCard.innerHTML = '<h3>分頁狀態</h3>' + state.tabs.map(t =>
    `<div class="row"><div class="grow">${esc(t.title)}<small>${esc(t.url)}</small></div><span>${t.sleeping ? '休眠中' : t.id === state.activeId ? '作用中' : '背景'}</span></div>`).join('');
  wrap.appendChild(tabsCard); host.appendChild(wrap);
}

// ---------- file studio ----------
let studioFiles = [];
function pageStudio(host) {
  const wrap = pageShell('檔案工作室', '拖入檔案或資料夾：多格式解碼檢視、編輯模式、HTML/JS/CSS/JSON 綠色執行沙箱；二進位只解碼不執行，不執行可能的病毒代碼。');
  const bar = document.createElement('div'); bar.className = 'card';
  const pick = document.createElement('button'); pick.className = 'primary-btn'; pick.textContent = '開啟檔案';
  pick.onclick = async () => {
    const paths = await window.ahyoo.filesPick();
    for (const p of paths) studioFiles.push(await window.ahyoo.fileRead(p));
    renderInternal('studio');
  };
  bar.append(pick, document.createTextNode('　或把檔案直接拖進視窗'));
  wrap.appendChild(bar);
  const grid = document.createElement('div'); grid.id = 'studio-wrap';
  const listCard = document.createElement('div'); listCard.className = 'card'; listCard.id = 'studio-files';
  listCard.innerHTML = '<h3>檔案</h3>' + (studioFiles.length ? '' : '<p style="color:var(--muted)">尚無檔案</p>');
  const mainCard = document.createElement('div'); mainCard.className = 'card';
  mainCard.innerHTML = '<h3>檢視 / 編輯</h3><p style="color:var(--muted)">選左邊檔案開始。HTML 會自動偵測並顯示，右上角綠色「執行」在沙箱跑，左邊代碼、右邊輸出。</p>';
  studioFiles.forEach((f, i) => {
    const item = document.createElement('div'); item.className = 'list-item';
    item.innerHTML = `<div class="li-main"><div class="li-title">${esc(f.name)}</div><div class="li-url">${(f.size / 1024).toFixed(1)} KB</div></div>`;
    item.onclick = () => openStudioFile(f, mainCard);
    listCard.appendChild(item);
  });
  grid.append(listCard, mainCard);
  wrap.appendChild(grid); host.appendChild(wrap);
  window.__studioDrop = async files => {
    for (const f of files) { const p = (window.ahyoo.getPathForFile ? window.ahyoo.getPathForFile(f) : '') || f.path; if (p) studioFiles.push(await window.ahyoo.fileRead(p)); }
    renderInternal('studio');
  };
}
function openStudioFile(f, card) {
  const ext = f.name.split('.').pop().toLowerCase();
  const binary = ['exe', 'dll', 'bin', 'zip', 'crx', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'mp3', 'm4a', 'mp4', 'pdf'].includes(ext);
  card.innerHTML = `<h3>${esc(f.name)}</h3>`;
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
    card.innerHTML += `<img style="max-width:100%;border-radius:14px" src="data:image/${ext};base64,${f.base64}">`;
    return;
  }
  if (binary) {
    const hex = atob(f.base64.slice(0, 4000)).split('').map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join(' ');
    card.innerHTML += `<p style="color:var(--muted);margin-bottom:10px">二進位檔案：只解碼檢視，不執行。</p><pre style="white-space:pre-wrap;word-break:break-all;font-size:12px;line-height:1.7">${esc(hex)}…</pre>`;
    return;
  }
  const text = decodeURIComponent(escape(atob(f.base64)));
  const editor = document.createElement('textarea'); editor.id = 'studio-editor'; editor.value = text; editor.spellcheck = false;
  const row = document.createElement('div');
  row.style.display = 'flex'; row.style.gap = '10px'; row.style.margin = '12px 0';
  const run = document.createElement('button'); run.className = 'run-btn'; run.innerHTML = AhyooIcons.svg('play',15) + ' 執行';
  const save = document.createElement('button'); save.className = 'ghost-btn'; save.textContent = '儲存編輯';
  save.onclick = async () => { await window.ahyoo.fileWrite(f.path, editor.value); toast('已儲存 ' + f.name, 'success'); };
  const output = document.createElement('iframe'); output.id = 'studio-output';
  output.setAttribute('sandbox', 'allow-scripts');
  run.onclick = () => {
    const code = editor.value;
    if (ext === 'html' || ext === 'htm') output.srcdoc = code;
    else if (ext === 'js') output.srcdoc = `<body style="font-family:monospace;background:#0a0a12;color:#a7f3d0;padding:16px"><script>const log=(...a)=>document.body.innerHTML+=a.join(' ')+'<br>';console.log=log;try{${code.replace(/<\/script>/gi, '<\\/script>')}}catch(e){log('錯誤: '+e.message)}<\/script></body>`;
    else if (ext === 'css') output.srcdoc = `<style>${code}</style><body><h1>CSS 預覽</h1><p>這是套用你的 CSS 後的樣子。</p><button>按鈕</button></body>`;
    else if (ext === 'json') { try { output.srcdoc = `<pre style="font-family:monospace;padding:16px">${esc(JSON.stringify(JSON.parse(code), null, 2))}</pre>`; } catch (e) { output.srcdoc = `<pre style="color:red;padding:16px">JSON 錯誤: ${esc(e.message)}</pre>`; } }
    else output.srcdoc = `<pre style="font-family:monospace;padding:16px;white-space:pre-wrap">${esc(code)}</pre>`;
    toast('已在沙箱執行（與瀏覽器隔離）', 'success');
  };
  row.append(run, save);
  card.append(editor, row, output);
  if (ext === 'html' || ext === 'htm') run.click();
}

// ---------- tools ----------
function pageTool(host, tool) {
  const wrap = pageShell({ calculator: '計算機', clock: '時鐘', stopwatch: '碼錶', qrcode: 'QR Code', colorpicker: '取色器', converter: '單位換算' }[tool] || '工具', 'App Grid 內建工具，真的能用。');
  const card = document.createElement('div'); card.className = 'card';
  if (tool === 'calculator') {
    let expr = '';
    const disp = document.createElement('div'); disp.className = 'big-num'; disp.style.textAlign = 'right'; disp.textContent = '0';
    const grid = document.createElement('div'); grid.className = 'calc-grid';
    for (const k of ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '=', '⌫']) {
      const b = document.createElement('button'); if (k === '⌫') { b.innerHTML = AhyooIcons.svg('backspace',20); b.style.display='grid'; b.style.placeItems='center'; } else b.textContent = k;
      b.onclick = () => {
        if (k === 'C') expr = '';
        else if (k === '⌫') expr = expr.slice(0, -1);
        else if (k === '=') { try { expr = String(Function('"use strict";return(' + expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-') + ')')()); } catch { expr = '錯誤'; } }
        else expr += k;
        disp.textContent = expr || '0';
      };
      grid.appendChild(b);
    }
    card.append(disp, grid);
  } else if (tool === 'clock' || tool === 'stopwatch') {
    const disp = document.createElement('div'); disp.className = 'big-num'; disp.style.textAlign = 'center';
    card.appendChild(disp);
    if (tool === 'clock') {
      const tick = () => disp.textContent = new Date().toTimeString().slice(0, 8);
      tick(); const iv = setInterval(() => { if (!document.body.contains(disp)) clearInterval(iv); else tick(); }, 500);
    } else {
      let t0 = 0, acc = 0, iv = 0;
      const fmt = ms => { const s = ms / 1000; return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor(ms % 1000 / 10)}`; };
      disp.textContent = fmt(0);
      const row = document.createElement('div'); row.style.display = 'flex'; row.style.gap = '10px'; row.style.justifyContent = 'center'; row.style.marginTop = '16px';
      const start = document.createElement('button'); start.className = 'primary-btn'; start.textContent = '開始 / 暫停';
      start.onclick = () => { if (iv) { acc += Date.now() - t0; clearInterval(iv); iv = 0; } else { t0 = Date.now(); iv = setInterval(() => disp.textContent = fmt(acc + Date.now() - t0), 31); } };
      const reset = document.createElement('button'); reset.className = 'ghost-btn'; reset.textContent = '歸零';
      reset.onclick = () => { acc = 0; clearInterval(iv); iv = 0; disp.textContent = fmt(0); };
      row.append(start, reset); card.appendChild(row);
    }
  } else if (tool === 'qrcode') {
    const input = document.createElement('input'); input.type = 'text'; input.placeholder = '輸入網址或文字'; input.style.width = '100%';
    const box = document.createElement('div'); box.className = 'qr-box'; box.style.marginTop = '16px'; box.textContent = '輸入後自動產生';
    input.oninput = () => {
      box.innerHTML = input.value ? `<img width="220" height="220" src="https://api.qrserver.com/v1/create-qr-code/?size=440x440&data=${encodeURIComponent(input.value)}">` : '輸入後自動產生';
    };
    card.append(input, box);
  } else if (tool === 'colorpicker') {
    const input = document.createElement('input'); input.type = 'color'; input.value = '#a855f7'; input.style.width = '120px'; input.style.height = '70px';
    const out = document.createElement('div'); out.className = 'big-num'; out.textContent = '#A855F7';
    input.oninput = () => out.textContent = input.value.toUpperCase();
    const copy = document.createElement('button'); copy.className = 'primary-btn'; copy.textContent = '複製色碼';
    copy.onclick = () => { navigator.clipboard.writeText(out.textContent); toast('已複製 ' + out.textContent, 'success'); };
    card.append(input, out, copy);
  } else if (tool === 'converter') {
    const units = { '公尺→英尺': 3.28084, '公里→英里': 0.621371, '公斤→磅': 2.20462, '攝氏→華氏': null, 'MB→GB': 1 / 1024 };
    const sel = document.createElement('select');
    for (const u of Object.keys(units)) sel.innerHTML += `<option>${u}</option>`;
    const input = document.createElement('input'); input.type = 'text'; input.placeholder = '數值'; input.style.margin = '0 10px';
    const out = document.createElement('div'); out.className = 'big-num'; out.style.marginTop = '16px';
    const calc = () => {
      const v = parseFloat(input.value); if (isNaN(v)) { out.textContent = '—'; return; }
      out.textContent = sel.value === '攝氏→華氏' ? (v * 9 / 5 + 32).toFixed(2) + ' °F' : (v * units[sel.value]).toFixed(4);
    };
    input.oninput = calc; sel.onchange = calc;
    card.append(sel, input, out);
  } else card.innerHTML = '<p style="color:var(--muted)">這個工具尚未提供。</p>';
  wrap.appendChild(card); host.appendChild(wrap);
}

function pageAbout(host) {
  const wrap = pageShell('Ah yoo~ Browser', '阿柚 AHYOO GAMER 的自製瀏覽器，第 3 版綜合版。');
  const card = document.createElement('div'); card.className = 'card';
  card.innerHTML = `
    <div style="display:flex;gap:20px;align-items:center">
      <img src="../../assets/icon-512.png" style="width:96px;height:96px;border-radius:24px;box-shadow:0 0 34px rgba(168,85,247,.6)">
      <div><h3 style="font-size:24px">Ah yoo~ Browser（第3版）</h3>
      <div class="ext-meta">版本 v0.3.3<br>appId：com.ahyoo.browser.v3<br>平台：${esc(state.info.platform || '')}<br>
      官網：<a href="#" id="about-official" style="color:#f0abfc">https://ahyoo-gamer-v3.pages.dev/</a></div></div>
    </div>
    <p style="line-height:1.9;margin-top:18px;color:#d8d2ff">音樂反應波浪首頁（頻譜光環＋極光＋四邊黑色海浪）、黑色海浪搜尋過場、App Grid 應用中心、左右邊緣側欄、擴充功能原生 popup（自家大小）、分頁休眠、檔案工作室、密碼保管庫、遊戲模式與系統匣駐留。為玩遊戲與普通電腦而做的開源優化瀏覽器。</p>
    <p style="line-height:1.9;color:var(--muted)">Google 登入綁定 ID 尚未提供，登入系統尚未開啟；VPN 尚未整合供應商；Firefox / Edge 專屬擴充 API 不相容。未完成的功能會誠實標示，不假裝成功。</p>`;
  wrap.appendChild(card); host.appendChild(wrap);
  const link = card.querySelector('#about-official');
  if (link) link.onclick = e => { e.preventDefault(); createTab('https://ahyoo-gamer-v3.pages.dev/'); };
}

// ---------- onboarding: tutorial + terms + personalization wizard ----------
function showOnboarding() {
  const modal = $('#onboarding'), card = $('#onboarding-card');
  modal.classList.remove('hidden');
  let step = 0;
  const choices = {};
  const steps = [
    () => `<div class="tutorial-art"><div class="orb"></div><div class="wave-lines">${AhyooIcons.svg('wave',54)}</div><img src="../../assets/avatar.png" style="width:92px;height:92px;border-radius:50%;object-fit:cover;box-shadow:0 0 34px rgba(34,211,238,.8)"></div>
      <h2>歡迎來到 Ah yoo~ Browser</h2>
      <p style="line-height:1.9;color:#d8d2ff">首頁的波浪會跟著音樂跳：中間是頻譜光環，極光從左往右流，四邊是黑色海浪。搜尋時按 <span class="kbd">Enter</span>，黑色海浪會從左邊掃過去，結果跟在波浪後面出現，而且是黑色版面。下方箭頭點下去是 App Grid 應用中心；滑鼠移到左右邊緣會滑出側欄；擴充功能點圖示直接開它自己的 popup。</p>`,
    () => `<h2>使用同意條款</h2><div class="terms">
      <p>本瀏覽器為自製版，不含任何責任。</p>
      <p>本專案為開源優化，目的是為了玩遊戲、為了普通與低階電腦、以及電競玩家有一個更好用的瀏覽器。</p>
      <p>使用本軟體所造成的一切損失，概不負責。</p>
      <p>擴充功能、網站與 AI 服務由第三方提供，其內容與行為由各提供者負責。密碼只加密存在本機，AI 無法讀取。VPN 與 Google 登入尚未提供時會明確標示，不會假裝連線或同步。</p></div>
      <label style="display:flex;gap:10px;align-items:center;margin-top:16px"><input type="checkbox" id="agree-terms"> 我已閱讀並同意以上條款（自製版不含任何責任、開源優化、所有損失概不負責）</label>`,
    () => `<h2>個人化服務</h2><p style="color:var(--muted);line-height:1.8">要依照原版設定，還是自訂義？</p>
      <div class="choice-row">
        <button class="choice" data-choice="mode:default">依照原版設定</button>
        <button class="choice" data-choice="mode:custom">自訂義</button>
      </div>`,
    () => `<h2>自訂義設定</h2>
      <p style="color:var(--muted)">0. 使用別人的設定？匯入 .json 或沒有</p>
      <div class="choice-row"><button class="choice" id="import-json">匯入檔案 (.json)</button><button class="choice sel" data-choice="import:none">沒有</button></div>
      <p style="color:var(--muted)">1. UI 版面</p><div class="choice-row">${['預設（黑色）', '白色', '自訂義'].map(x => `<button class="choice" data-choice="ui:${x}">${x}</button>`).join('')}</div>
      <p style="color:var(--muted)">2. 桌布</p><div class="choice-row">${['預設波浪', '自訂義圖片', '自訂義動態圖片'].map(x => `<button class="choice" data-choice="wall:${x}">${x}</button>`).join('')}</div>
      <p style="color:var(--muted)">3. 搜尋特效</p><div class="choice-row">${['預設海浪', '無特效', '關'].map(x => `<button class="choice" data-choice="fx:${x}">${x}</button>`).join('')}</div>
      <p style="color:var(--muted)">4. 動畫</p><div class="choice-row">${['預設', '關'].map(x => `<button class="choice" data-choice="anim:${x}">${x}</button>`).join('')}</div>
      <p style="color:var(--muted)">5. 優化</p><div class="choice-row">${['預設', '關'].map(x => `<button class="choice" data-choice="opt:${x}">${x}</button>`).join('')}</div>
      <p style="color:var(--muted)">6. 個人用戶檔案（非常重要：AI 每次回答會以你的用戶名開頭）</p>
      <input type="text" id="wizard-name" placeholder="用戶名" style="width:100%;margin-top:8px">`,
  ];
  const render = () => {
    card.innerHTML = steps[step]() + `
      <div style="display:flex;justify-content:space-between;margin-top:24px">
        <button class="ghost-btn" id="wiz-back" ${step === 0 ? 'disabled style="opacity:.35"' : ''}>上一步</button>
        <span style="color:var(--muted)">${step + 1} / ${steps.length}</span>
        <button class="primary-btn" id="wiz-next">${step === steps.length - 1 ? '完成' : '下一步'}</button>
      </div>`;
    $$('#onboarding-card .choice[data-choice]').forEach(b => b.onclick = () => {
      const [k, v] = b.dataset.choice.split(':'); choices[k] = v;
      b.parentElement.querySelectorAll('.choice').forEach(x => x.classList.toggle('sel', x === b));
    });
    const importBtn = $('#import-json');
    if (importBtn) importBtn.onclick = () => {
      const input = document.createElement('input'); input.type = 'file'; input.accept = '.json';
      input.onchange = async () => {
        try {
          const imported = JSON.parse(await input.files[0].text());
          Object.assign(state.settings, imported);
          await window.ahyoo.settingsSet(imported);
          toast('已匯入設定', 'success');
        } catch { toast('匯入失敗：不是有效的 .json 設定檔', 'error'); }
      };
      input.click();
    };
    $('#wiz-back').onclick = () => { if (step > 0) { step--; render(); } };
    $('#wiz-next').onclick = async () => {
      if (step === 1 && !$('#agree-terms').checked) return toast('要先勾選同意條款才能繼續', 'error');
      if (step === 2 && choices.mode === 'default') return finish();
      if (step < steps.length - 1) { step++; render(); return; }
      finish();
    };
  };
  const finish = async () => {
    const nameEl = $('#wizard-name');
    const patch = { onboarded: true };
    if (choices.fx) patch.searchFx = choices.fx === '預設海浪';
    if (choices.anim) patch.animations = choices.anim === '預設';
    if (choices.opt) patch.gameMode = choices.opt === '預設';
    if (nameEl && nameEl.value) {
      patch.profileName = nameEl.value;
      patch.profilePrompt = `每次回答請以「${nameEl.value}」開頭`;
      $('#account-name').textContent = nameEl.value;
    }
    Object.assign(state.settings, patch);
    await window.ahyoo.settingsSet(patch);
    card.innerHTML = '<h2>套用設定中…</h2><p style="color:var(--muted)">正在把你的個人化設定套用到瀏覽器</p>';
    setTimeout(() => { modal.classList.add('hidden'); toast('個人化完成，歡迎使用 Ah yoo~ Browser', 'success'); }, 900);
  };
  render();
}

// AI panel lives in ai.js; computer-control demo keeps its confirm gate.
document.addEventListener('DOMContentLoaded', () => {
  $('#ai-control-demo').onclick = async () => {
    const decision = await window.ahyoo.aiConfirm('AI 想要開啟 AHYOO 官網分頁（示範操作）');
    if (decision === 'deny') toast('已拒絕 AI 操作', 'error');
    else { toast('已允許（' + (decision === 'once' ? '這次任務' : '允許') + '），執行中'); createTab('https://ahyoo-gamer-v3.pages.dev/'); }
  };
});

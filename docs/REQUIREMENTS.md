# 需求追蹤表（第3版）

| # | 需求 | 實作位置 | 測試 |
|---|---|---|---|
| 1 | 無白色條、整合深色標題/分頁列、app 圖示左上/工作列/安裝檔 | src/main.js frameless+icon；styles.css #titlebar；build/icon.ico/png | e2e: app icon、dark titlebar；截圖 01 |
| 2 | 首頁照最終概念圖、Canvas 音樂波浪、時鐘/IP、正在播放、搜尋框 | src/renderer/wave.js、index.html #home、app.js buildHome | e2e: wave painted、clock；截圖 01 |
| 3 | 搜尋黑海浪左→右、結果跟波後、黑版面、降音、耗時/網速/訊號 | app.js doSearch/injectDark/showSearchStats | e2e: wave、stats；截圖 09/10（VM IP 被 Google 擋、Bing 極慢，DDG/官網渲染驗證） |
| 4 | 捷徑真實 logo＋名稱 | apps.js AHYOO_SHORTCUTS、assets/icons | e2e: 7 distinct logos loaded |
| 5 | App Grid 分類/搜尋/真實 logo | apps.js AHYOO_APPS (68)、app.js renderGrid | e2e: 68/68 icons；截圖 02 |
| 6 | 左右邊緣側欄、AI 扇出、右 AI 聊天/API/操作確認 | index.html sidebar、app.js wire、pages.js AI API、main ai-confirm | e2e: sidebar+fan；截圖 03 |
| 7 | 擴充匯入 zip/crx/資料夾、原生 popup 自家大小、sidePanel、管理頁 ID | main.js installExtensionFromPath/openExtensionPopup、pages.js pageExtensions | e2e: bad zip、wrapped zip、小 popup 300×380、大 popup 760×560、sidePanel、manager；截圖 04-08 |
| 8 | 音樂自動播放、匯入、快取、真的換歌 | app.js music、pages.js pageMusic | e2e: next changes + wraps |
| 9 | 下載左下版本+官網、關於頁版本 | index.html download-shelf、pages.js pageAbout | e2e: shelf、about；截圖 11 |
| 10 | 開場動畫、教學、條款、個人化精靈 | app.js runSplash、pages.js showOnboarding | 程式碼 + 條款原文；test mode 跳過 |
| 11 | 分頁休眠、歷史書籤下載、右鍵、拖曳頂部、尋找縮放、系統匣、保管庫、遊戲模式、Ambient、檔案工作室、更新檢查 | main.js、app.js、pages.js | e2e: tabs、internal pages；截圖 12/13 |
| 12 | 高級暗色玻璃擬態、紫色滑鼠光暈、真實 logo | styles.css | 截圖 01/02/03 |

## 已知限制
- Google 登入 ID 未給：訪客模式，登入系統尚未開啟。
- VPN 未整合供應商：標示未設定。
- Firefox/Edge 專屬擴充 API 不相容；Chrome 擴充以 Electron 相容層為準（sidePanel 權限會警告但可開啟面板頁）。
- Windows 安裝檔 Linux 交叉打包、未簽章（SmartScreen）、未在實體 Windows 實測。
- 本 VM 出口 IP 被 Google 搜尋擋（sorry 頁）、Bing 載入極慢；DuckDuckGo 與官網渲染正常。搜尋黑版面注入對 Google/Bing/DDG 生效。
- 初始音樂自動播放受 Chromium autoplay 政策影響時會跳提示一鍵播放。

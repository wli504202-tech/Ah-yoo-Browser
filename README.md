# Ah yoo~ Browser（第3版）v0.3.3

阿柚 AHYOO GAMER 的自製桌面瀏覽器。第 3 版綜合三份規格與原始需求、版面與程式碼全部重新編輯，首頁照使用者選定的最終概念圖（頻譜光環為主＋極光波浪橫貫＋四邊黑色海浪）。

## 功能

- **無邊框整合式深色標題/分頁列**：上方沒有白色條，應用程式圖示在視窗左上角、工作列、安裝檔與捷徑都看得到。
- **音樂波浪首頁**：Canvas 即時反應真實音樂頻譜（圓形頻譜光環＋左到右極光＋四邊黑色海浪彩色描邊，高潮可震動）；左上時鐘（時/分/秒、IP/位置）、右上正在播放（歌名＋小頻譜柱＋上一首/播放/下一首）。
- **黑色海浪搜尋過場**：Enter 或點箭頭，黑色海浪由左往右移動，搜尋結果跟在波浪後面由左往右出現，搜尋版面黑色，音樂自動降音，右上顯示搜尋耗時/網速/訊號等級（優/好/普通/有點爛/爛）。搜尋框左側可選 Google/Bing/ChatGPT/Gemini/Grok/Claude/Perplexity/YouTube/Bilibili。
- **真實 logo 捷徑與 App Grid**：搜尋框下方 Google/YouTube/Bilibili/Instagram/TikTok/ChatGPT/Gemini 名稱＋真實圖示；下方箭頭滑出 App Grid 應用中心（分類、搜尋、68 個工具各自真實 logo）。
- **左右邊緣側欄**：滑鼠移到邊緣才滑出（transform 動畫）；左邊功能列＋左下 AI 助手（點擊轉一圈扇出各 AI 平台）；右邊 AI 聊天室分兩種：網頁 AI 聊天（免費，彈官方登入頁、登入 session 存本機個人檔案、自動關閉登入頁、檢測模型可用/鎖定）與 API 聊天（需自行付費，抓真實模型清單後直接聊天），AI 操作電腦前彈確認。
- **圖示**：全 app UI 圖示為自繪 SVG 向量圖示集（本地打包），不用表情符號；品牌 logo 用真實 logo。
- **音樂淡入淡出**：離開主畫面切到網頁分頁時音樂平滑淡出到無聲，回主頁/開新主頁分頁平滑淡回。
- **擴充功能**：資料夾/.zip/.crx 匯入（「匯入 .zip/.crx 檔案」與「匯入資料夾」兩個選擇器、全視窗拖放提示框、自動找 manifest、防路徑穿越），成功/失敗都跳提示；名稱做 locale 解析（不顯示 __MSG_ 字面）；相容層補 storage.sync/session、commands 快捷鍵、sidePanel、tabs.create（官方手冊分頁）、fetch 代理、declarativeNetRequest/scripting/userScripts/cookies 等 Electron 缺口（解壓副本注入 shim，使用者原始檔不修改）；工具列圖示點下去直接開擴充自己的 popup、用自家大小（Chrome 式上限 800×600），沒有寫 ID 的載入包裝 UI；sidePanel 擴充開側邊欄；ID/版本/權限/說明只在管理頁；重啟自動載入；MV3 service worker 喚醒。
- **音樂中心**：初始音樂《Close To Me 一點點》自動播放（被擋會明說、一鍵播放）；匯入檔案/資料夾、分析快取、全部循環/單曲/隨機、播完真的換下一首、手動下一首真的換。
- **下載區左下角**顯示版本 v0.3.3＋前往官網（https://ahyoo-gamer-v3.pages.dev/），關於頁也顯示版本。
- **開場動畫＋首次教學/條款/個人化精靈**（含「自製版不含任何責任、開源優化、所有損失概不負責」）。
- **瀏覽器核心**：分頁/休眠、網址列、歷史、書籤、下載、完整右鍵選單、拖曳到最上層開啟/搜尋、尋找、縮放、DevTools、關閉詢問還原、系統匣駐留（預設關閉縮到系統匣）、密碼保管庫（本地加密）、效能/遊戲模式、Ambient Light、檔案工作室（解碼/編輯/綠色執行沙箱）、自動更新檢查（GitHub Releases）。

## 誠實限制

- Google 登入綁定 ID 尚未提供：帳號只有訪客，點 + 顯示「登入系統尚未開啟」，不假裝雲端同步。
- VPN 尚未整合供應商：標示未設定，不做假連線。
- Firefox/Edge 專屬擴充 API 不相容；Chrome MV2/MV3 擴充以 Electron 相容層為準，個別擴充可能有 API 缺口（例如 declarativeNetRequest 規則引擎、cookies 讀寫是降級 stub，不假裝完整支援）。
- 網頁 AI 登入 session 保存在本機瀏覽器個人檔案，不讀取/外傳各平台 token；模型可用性由官方頁面 DOM 檢測，付費鎖定以官方頁面標示為準。
- 安裝檔未簽章：Windows SmartScreen 會提醒，點「其他資訊 → 仍要執行」。
- Windows 版在 Linux 交叉打包並驗證 PE 結構，尚未在實體 Windows 安裝實測；Linux 版已實測。

## 開發

```bash
npm install
npm start          # 啟動
npm test           # 單元測試
npm run test:e2e   # 自動化實測 + 截圖（需 xvfb）
npm run dist:all   # Windows NSIS + Linux deb/AppImage
```

appId `com.ahyoo.browser.v3`，與第 1/2 版並存、userData 分開。


## v0.3.2 / v0.3.3 更新

- 阿柚 Ah yoo~ 商店（大橫幅＋卡片格、專屬封面、GitHub Releases 真實版本、詳情展開/版本手風琴/安裝）。
- AI 助手弧形扇出（大圓 orbs、發光線、長按拖曳物理彩蛋），點廠商開官方網站新分頁；AI 聊天室球體選模型＋波浪玻璃聊天雙狀態，API（建議使用）/網頁（免費）切換，第三方 API 供應商自動抓模型。
- Chrome 式網站權限面板（彈窗/通知/位置/相機/麥克風/Cookie/JavaScript/圖片/聲音/自動播放）。
- 初始音樂 Game On 1/2 輪播，音樂分析與匯入播放修復，設定等改玻璃彈出視窗，書籤星號。
- 完整功能清單見 [docs/FEATURES-v0.3.3.md](docs/FEATURES-v0.3.3.md)。

> 二進位資產（音樂、封面、圖示、截圖）在 GitHub 上以 `.b64` 文字保存，`npm install` 後自動還原。

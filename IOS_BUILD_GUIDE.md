# Nuclear iOS (iPad / iPhone) 建置與 IPA 打包指南

本專案已完成相容 iOS 與行動裝置的架構改造：
1. **Rust 後端隔離**：將桌面專用依賴（`discord-rich-presence`、`souvlaki`、`tauri-plugin-window-state`、`tauri-plugin-updater`）進行條件編譯隔離，使後端可順利編譯至 `aarch64-apple-ios`。
2. **音源解析雙軌支援**：桌面端保留 `yt-dlp`，行動端自動切換至遠端串流解析備案（Piped / 遠端 API），繞過 iOS 沙盒禁止執行子行程 CLI 的限制。
3. **系統媒體控制**：加入 HTML5 `navigator.mediaSession` 整合，支援 iOS 控制中心、動態島（Dynamic Island）與鎖定畫面切歌/播放控制。
4. **介面與安全區域適配**：加入 `viewport-fit=cover` 與 CSS `env(safe-area-inset-*)` 邊距，防止瀏海與 Home 橫條遮擋。

---

## 🛠️ 事前環境準備（需在 macOS 環境執行）

由於打包 iOS 應用程式（`.ipa`）需要 Apple 專有的 SDK 與工具鏈，建置工作必須在一台裝有 **macOS** 的電腦上進行。

### 1. 安裝 Xcode 與 Command Line Tools
從 Mac App Store 安裝 Xcode，並在終端機安裝命令列工具：
```bash
xcode-select --install
```

### 2. 安裝 Rust iOS 目標架構
```bash
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
```

### 3. 安裝依賴套件
在專案根目錄安裝專案 Node 依賴：
```bash
corepack enable
pnpm install
```

---

## 🚀 初始化與建置 iOS 專案

### 步驟 1：初始化 Tauri iOS 專案
進入 `packages/player` 目錄執行初始化指令：
```bash
cd packages/player
pnpm tauri ios init
```
此步驟會在 `packages/player/src-tauri/gen/apple` 生成 Xcode 專案。

### 步驟 2：設定 iOS 權限與背景播放（Background Audio）
1. 使用 Xcode 打開專案：
   ```bash
   pnpm tauri ios open
   ```
2. 在 Xcode 導航樹中選擇主專案（Target -> `nuclear_iOS`）。
3. 切換到 **Signing & Capabilities** 標籤頁：
   - **Team**：選擇你的 Apple 開發者帳號（免費個人 Apple ID 亦可）。
   - **Bundle Identifier**：設定為你的唯一識別碼（如 `com.yourname.nuclear`）。
   - 點擊 **+ Capability**，添加 **Background Modes**。
   - 在 Background Modes 清單中勾選：
     -  **Audio, AirPlay, and Picture in Picture**（*關鍵：確保背景與螢幕鎖定時音樂不中斷*）。

---

## 📱 測試與導出 IPA

### 在 iOS 模擬器或連接的實體裝置上運行
```bash
# 開發模式除錯
pnpm tauri ios dev
```

### 打包 Release 導出 IPA

#### 方式 A：透過 Tauri CLI 打包
```bash
pnpm tauri ios build --export-method development
```
打包完成後，`.ipa` 檔案會產生於 `src-tauri/gen/apple/build/` 目錄中。

#### 方式 B：透過 Xcode 手動導出
1. 在 Xcode 頂部選單選擇目標為 **Any iOS Device (arm64)**。
2. 點選功能表 **Product** -> **Archive**。
3. 封存完成後，在 Organizer 視窗點擊 **Distribute App**。
4. 選擇發布方式（**Development**、**Ad Hoc** 或 **TestFlight**）。
5. 依照精靈指示導出 `.ipa` 檔案。

---

## 📲 如何安裝到 iPad / iPhone

* **開發者自簽**：直接用 Xcode 連接手機並按 Run（Cmd + R）安裝。
* **側載工具（Sideloading）**：將產出的 `.ipa` 透過 **AltStore**、**SideStore**、**Sideloadly** 或 **TrollStore** 側載至裝置。

## GitHub Actions 自動產生 IPA

在 **Actions → Build iOS IPA → Run workflow** 選擇工作分支，或推送至 `arena/**`／`master` 即會啟動。成功後下載該次執行的 **nuclear-ios-ipa** artifact，內含 `nuclear-ios.ipa` 與 SHA-256 校驗檔。

- 使用 `macos-15-intel` 避開目前 macOS ARM runner 的容量阻塞；仍然交叉編譯成實機 **arm64**，不是模擬器版本。
- 使用 lockfile 內的 Tauri CLI 與官方 `ios build --ci --target aarch64 --no-sign`，不需要 Apple 憑證或虛構 Team ID。
- 只建置播放器前端及其依賴，快取 pnpm、Turbo 和 Rust，不建置網站／Storybook／模擬器。
- 不跳過 Xcode 的 Rust 編譯階段、不忽略編譯失敗，也不搜尋整個 workspace 猜測產物。
- 下載遇到暫時性網路錯誤會自動重試一次並沿用快取；程式碼／編譯錯誤會直接失敗，保留 **ios-build-diagnostics** 日誌供修復，並不會自動修改原始碼。
- 上傳前驗證 ZIP 完整性、Payload 結構、實機平台、arm64 Mach-O 與執行權限。

**注意：Actions 產出的是未簽名 IPA**，不能直接點擊安裝，也不是 TestFlight 發佈包。須使用支援的側載工具，以自己的 Apple 帳號重新簽名。實機背景播放與功能仍需另外測試。

本機可先執行不需要 macOS 的打包測試：

```bash
python3 -m unittest discover -s scripts/tests -v
```

## iOS 找不到 YouTube 音源時

iOS 不執行 yt-dlp 子行程，必須透過遠端解析 API 取得搜尋結果與音訊網址。新版將 API 請求改走 Rust 原生 HTTP，避免 WebView CORS 限制；每次請求有 6 秒原生逾時及 7 秒前端保護。公共站台並行嘗試，音樂搜尋無結果會再查一般影片，音訊會先依裝置能力篩選並優先使用 MP4/AAC。

在 **Preferences → Playback → Remote YouTube API (Piped)** 可選填你信任且可用的 **Piped API 基底 HTTPS 網址**，不是 Piped 網頁前端、YouTube 網址或任意 yt-dlp 服務。設定後優先使用該服務，失敗時再嘗試內建公共站台。搜尋文字與影片 ID 會傳送給解析服務，請勿填入不信任的網址。

公共服務可能停機、限流，或因 YouTube 的限制無法解析。程式端的修正不能保證公共服務持續可用，也不能繞過私人影片、登入或地區／年齡限制。若服務全部失效，需要維護一個可用且符合 Piped API 格式的解析後端，不能只靠反覆重新打包 IPA 解決。模擬 API 的自動測試通過不代表已完成真實裝置與 YouTube 的連線驗證。

回報問題時請附歌曲／影片連結、iOS 版本及 App 串流日誌；不要提供 Apple、Google 密碼、登入 Cookie 或其他憑證。

Actions 也會用固定公開查詢檢查內建 API 是否能搜尋，結果列在執行摘要與 `ios-resolvers.json`，不會把你的歌曲或個人資料拿去做這項檢查。若全部失敗，Actions 會顯示警告，但仍可下載 IPA；搜尋檢查成功也不等於已驗證串流播放。

## 自動配對不代播其他歌曲

跨來源自動選取 YouTube 音源時，會核對完整歌名與歌手資訊；可取得原始搜尋結果時，也會使用影片原名和上傳者，而不是只信任外掛顯示的標題。已知雙方時長時，差異超過 10 秒或曲長的 5%（取較大者）會排除。未指定的翻唱、現場、混音、伴奏等版本不會因為標題包含部分相同文字而被接受。舊的候選快取同樣會受檢查，沒有可信配對就顯示找不到音源，不以其他歌曲替代。

直接選取的 YouTube 影片以相同影片 ID 為準，使用者明確驗證過的音源則保留其選擇；單純的公共投票不會繞過自動配對檢查。這是保守的中繼資料比對，不是音訊指紋辨識；影片本身若標錯資訊，仍需要人工確認。資訊不足或歌曲使用不同語言譯名時，可能寧可不播放。

## iOS 與桌面使用相同應用程式圖標

`tauri ios init` 會產生含範本圖標的 Apple 資產目錄；桌面的 `bundle.icon` 不會自動把這些範本全部換掉。Actions 現在會在初始化後，以桌面版 `packages/player/src-tauri/icons/icon.png` 為唯一原圖，透過固定於 lockfile 的 Tauri CLI 重新產生所有 iOS 圖標，並驗證資產清單中的尺寸與 1024px 圖標。透明處以黑色填底，圖案維持桌面版本；iOS 外框遮罩由系統處理。

下載產物中的 `ios-app-icon.png` 是該次建置所用的 1024px 圖標預覽，不是另外設計的版本。

# 加利利傳道會網站 — 專案說明與歷史

這份文件記錄本網站的架構、維護方式與重要決定，讓任何人（或任何 AI 助理）在任何電腦上都能快速接上進度。搬移資料夾或換電腦都不影響——真正的來源是 GitHub repo。

## 一、基本資料

- 正式網址：https://galilee.org.tw （已啟用 HTTPS；www 會自動轉址）
- GitHub 帳號：galilee7989
- 原始碼 repo：https://github.com/galilee7989/galilee7989.github.io
- 技術：Astro（純靜態網站產生器）→ 建置後部署到 GitHub Pages
- 網域 DNS：在 TWNIC「主機模式」設定，galilee.org.tw 四筆 A（185.199.108–111.153）+ www CNAME → galilee7989.github.io

## 二、換電腦 / 搬資料夾怎麼辦

網站掛在 GitHub 上，跟本機資料夾無關，隨時都在線上。要在新電腦上繼續維護：

1. 安裝 Git 與 Node.js（22 版以上）。
2. `git clone --depth 1 https://github.com/galilee7989/galilee7989.github.io.git`（因含 90MB+ 歷史 PDF，淺層抓取較快）
3. 進資料夾 `npm install`。
4. 之後改內容 → `npm run verify` 確認通過 → `git add <改過的檔案> && git commit -m "說明" && git push`，GitHub 會自動重建上線。

看歷史：`git log --oneline`。

## 三、如何更新內容（新增禱告信 / 照片）

有兩種方式，擇一即可：

### A. 客製雲端後台（推薦）
- 正式網址：https://admin-cloud-six.vercel.app/
- 程式在 `admin-cloud/`，部署到 Vercel 專案 `admin-cloud`。
- 本機預覽：`npm run admin-cloud`，開 `http://127.0.0.1:8787/`。
- 上雲後透過 GitHub API 寫入 `src/data/prayletters/<YYYY-MM>.json` 與 `public/prayletters/<YYYY>/<YYYYMM>.pdf`。
- 需要在部署平台設定 `ADMIN_PASSWORD`、`ADMIN_SESSION_SECRET`、`GITHUB_TOKEN` 等環境變數；不得寫入 repo。
- 網站選單的「登入」按鈕即連到此後台。

### B. Pages CMS 網頁後台（備用）
- 到 https://app.pagescms.org ，用 GitHub 帳號 galilee7989 登入，開啟 repo `galilee7989.github.io`。
- 左側「禱告信」「照片」→ 新增項目 → 填欄位、上傳 PDF/圖片 → Save。
- 存檔即自動 commit 到 repo，GitHub Actions 約 1–2 分鐘重建上線。
- 設定檔為 repo 根目錄的 `.pages.yml`；CMS 上傳的檔案存到 `public/uploads/`。

### C. 本機後台
- 雙擊 `後台管理.bat`（或 `npm run admin`）→ 瀏覽器開 http://127.0.0.1:4330/ → 密碼在 `scripts/admin-config.json`。
- 新增禱告信／照片後，`git commit` + `git push` 讓網站更新。

> ⚠️ **上傳大小限制**：雲端後台的 PDF 上限為 3MB，選檔時就會擋下並提示原因；Pages CMS 約 4–5MB。大檔請先壓縮 PDF（如 iLovePDF「壓縮 PDF」），或改用本機後台（上限 30MB，走 git push）。教會禱告信通常約 1MB。

## 四、本機預覽與啟動檔

- `一鍵啟動.bat`：建置並同時開「前站」＋「本機後台」。
- `start-galilee.bat`：只開前站（http://127.0.0.1:48732/）。
- `後台管理.bat`：只開本機後台。

## 五、資料與重要檔案

- 禱告信資料：`src/data/prayletters/`（一篇一個 JSON，每筆有 title / slug / date / pdf / 選填 summary）。PDF 檔在 `public/prayletters/<年>/<年月>.pdf` 或 Pages CMS 上傳選定的位置。
- 照片資料：`src/data/gallery.json`（陣列，每筆 src / alt / width / height）。圖片在 `public/images/`（已全面轉為 WebP）。
- 報名活動：`src/data/events.json`（空陣列時顯示引導文案與聯絡同工按鈕）。
- 首頁與禱告信列表會依月份代碼（`slug`，即檔名 `YYYY-MM`）由新到舊自動排序，所以新增的內容會排到最前面。`date` 只供後台顯示（慣例為該月 1 日）。
- 建置時會驗證每篇的檔名、`slug` 與 PDF 是否存在，有問題就建置失敗，壞資料不會上線。改完必跑 `npm run verify`（GitHub Actions 亦會在部署前執行）。
- 網站樣式：`src/styles/global.css`（由 `BaseLayout.astro` 匯入打包與加內容雜湊，避免快取）。版面元件在 `src/layouts`、`src/components`、`src/pages`（含 `404.astro`、`rss.xml.ts` 與 `public/robots.txt`）。
- 圖片：`public/images/logo.webp`（頁首標誌，278×224）、`public/images/hero.webp`（英雄區與事工方框背景）、`public/images/og-cover.jpg`（分享預覽用，1200×630）。原本的 `logo.png`、`hero.png` 共 2.8MB，2026-11 轉成 WebP 後約 160KB，可在 git 歷史取回。
- 部署設定：`.github/workflows/deploy.yml`（GitHub Actions；**必須 `node-version: 22`**，Astro 7 不支援 Node 20）。

## 六、禱告信 PDF 檢視方式

禱告信內頁（`src/pages/prayletter/[slug].astro`）用 PDF.js（由 cdnjs 載入）把 PDF 直接畫在頁面上，桌機與手機皆可內嵌觀看；載入失敗時顯示「點此開啟 PDF」備援連結。

## 七、容量與費用

- 全部免費（GitHub Pages）。網站容量上限約 1 GB、單檔上限 100 MB、每月流量約 100 GB——以教會用量遠遠用不到。

## 八、變更歷史摘要（2026-07 上線）

- 網站整體美化改版（橙金配色、襯線／黑體標題、英雄區、卡片與動效）。
- 首頁：軍福簡介分行；照片移到「異象與事工」三方框下方；三方框以 hero.png 局部暗底襯托文字。
- 加入本機後台（禱告信 / 照片 / 改密碼）。
- 推上 GitHub Pages、接自訂網域 galilee.org.tw 並啟用 HTTPS。
- 禱告信改用 PDF.js 內嵌檢視，修正手機無法觀看。
- 加入 Pages CMS 網頁後台（.pages.yml），可從任何瀏覽器登入管理。
- 加入客製雲端後台 `admin-cloud/` 並部署到 Vercel；「登入」鈕改連客製後台。

## 九、變更歷史摘要（2026-11）

- 雲端後台安全強化：登入失敗節流、常數時間密碼比對、session secret 缺值時拒絕服務、移除程式與文件中的預設密碼。
- 本機後台修補未登入即可讀取專案內任意檔案的問題。
- 雲端後台上傳：選檔時即檢查 3MB 上限、平台層錯誤顯示可讀原因、驗證 PDF 檔頭。
- 禱告信排序改依 `slug`，不再依賴人工填寫的 `date`（2026-11-01 曾有 46 篇因日期填錯而排序錯位）。
- 建置時驗證禱告信資料，新增 `npm run verify`；後台的日期改由伺服器從月份代碼自動產生。
- 導正各文件互相矛盾之處（日期規則、`git add .`、預覽埠、專案路徑、部署方式）。

## 十、變更歷史摘要（2026-11 之後）

- 相依套件弱點歸零；首頁圖片轉 WebP（2.8MB → 約 160KB）；全站加入 canonical／OG／Twitter 分享標籤與 og-cover.jpg；PDF.js 加完整性驗證；內容動畫改為無 JS 時也可見。
- `.gitattributes` 定義換行政策（index LF、`.bat` CRLF）；`package.json` 加 `engines`（Node ≥22）；GitHub Actions 升級到最新版並消除 Node 20 棄用警告。
- 本機後台登入權杖改為帶 12 小時過期的簽章，改密碼後舊權杖立即失效；啟動器先檢查 port，占用時不再重複啟動。
- 雲端後台清單改用 1 個 GraphQL 請求取回（原為 107 個請求）；fine-grained token 不支援 GraphQL，失敗時自動退回原 REST 流程。

## 十一、變更歷史摘要（2026-12）

- 前站修補與 UX 升級：修復首頁按鈕 hover 樣式、修正全站 `<h1>`/`<h2>`/`<h3>` 標題語意階層、照片轉 WebP 並加入原生 `<dialog>` 燈箱檢視原圖、禱告信列表加年份篩選與即時搜尋、禱告信內頁補上下期切換／下載鈕／載入進度與自適應寬度、奉獻帳號加一鍵複製與電話／地圖連結、「同工登入」移至頁尾並於頁首改放「奉獻支持」與頁面高亮、報名區改由 `events.json` 驅動。
- SEO 與效能：樣式搬至 `src/styles/global.css` 走 Astro 打包雜湊並清除死碼、補齊 `robots.txt`、`404.astro`、`rss.xml.ts`、首頁 `NGO` JSON-LD 與 hero 預載、精簡 Google Fonts 字重。
- 雲端後台與 CI：修正線上 PDF 連結指向正式網域、移除 80 篇清單截斷、支援 `summary` 代禱摘要供 LINE 分享卡片預覽；未登入不外洩 `env`、`/api/logout` 限 POST、補同源檢查與 Vercel 安全／`noindex` 標頭；GitHub Actions 部署前自動執行 `npm run verify`。

# 插圖：先問老師用什麼方式，再省額度地生

## 1. 選內容時一起問（流程第 3 步）

列出四種方式讓老師選（可以混用，例如先用 A，額度用完換 C）：

| 方式 | 需要什麼 | 特色 |
|---|---|---|
| A. Antigravity CLI（`agy`） | Google 帳號 | 指令直接叫 Gemini 生圖，實測每張約 1 分鐘，可同時跑多張 |
| B. Codex CLI（`codex`） | ChatGPT 帳號（訂閱額度） | 內建 `$imagegen` 生圖技能；生圖比一般對話更快用完額度 |
| C. Google Flow CLI | Google 帳號、Chrome 或 Edge | 非官方工具，透過登入好的專用瀏覽器送 Google Flow；送出前會查價 |
| D. 不用生圖工具 | 不需要 | AI 直接用 emoji＋SVG 畫簡單示意圖，最快、零額度，但比較陽春 |

先查電腦裡有哪些已經裝好（有版本號就是裝好了）：

```bash
agy --version
codex --version
# Google Flow CLI（Windows）：%USERPROFILE%\.google-flow-cli\cli\google-flow-cli.cmd --version
# Google Flow CLI（Mac/Linux）：~/.google-flow-cli/cli/google-flow-cli --version
```

## 2. 沒裝的話帶老師安裝

安裝前先跟老師說要裝什麼、從哪裡下載，老師同意才執行。**登入一律由老師本人在瀏覽器完成**，不要代填帳號密碼或驗證碼。指令以官方頁面為準，若官方改版就照官方的做。

**A. Antigravity CLI**（官方說明：https://antigravity.google/docs/cli/install ）
- Windows PowerShell：`irm https://antigravity.google/cli/install.ps1 | iex`
- macOS／Linux：`curl -fsSL https://antigravity.google/cli/install.sh | bash`
- 登入：`agy login`（開瀏覽器選 Continue with Google）；確認：`agy login --status`
- 生圖指令（在一個空資料夾裡執行，圖片會存在那裡）：
  `agy -p "請生成一張圖片並存成 <檔名>.png（<比例>）：<提示詞>" --output-format json --print-timeout 4m`
  可加 `--model <模型>`（`agy models` 列出可用模型，選便宜快速的）。生圖不能用 `--mode plan`（plan 模式只寫計畫）；**不要**加 `--dangerously-skip-permissions`。回傳 JSON 的 `response` 是空的或有 `denied_actions` 就是失敗。資料夾裡沒有圖時，先到 `~/.gemini/antigravity-cli/brain/<對話編號>/` 找（常是 `.jpg`），有就直接拿來用，不要重生浪費額度。

**B. Codex CLI**（官方說明：https://developers.openai.com/codex/cli ）
- 安裝：`npm install -g @openai/codex`（官方頁另有 macOS／Linux 安裝腳本與 Homebrew）
- 登入：執行 `codex`，選 Sign in with ChatGPT
- 生圖：在 Codex 裡描述要的圖並加上 `$imagegen`，請它存到指定路徑；不互動時用 `codex exec --sandbox workspace-write '$imagegen <提示詞，並說明存檔路徑>'`（預設沙盒是唯讀，不加會存不了檔；要用單引號，免得 `$imagegen` 被當成變數；參數以 `codex exec --help` 為準）。

**C. Google Flow CLI**（說明頁：https://toolsai.github.io/Google-Flow-CLI/ ，原始碼 https://github.com/Toolsai/Google-Flow-CLI ）
- 照倉庫的 `docs/INSTALL.md` 下載完整 ZIP 並解壓，執行 `Install-Windows.bat`／`Install-Mac.command`／`Install-Linux.sh`。
- 安裝後會一起裝好它自己的 skill（`google-flow-cli`），生圖、登入、查價都照那份 skill 做；送出前先查價，非 0 點要老師同意。

**D. emoji＋SVG**：不用安裝，見第 4 節。

## 3. 省額度：一次生一整格，再裁切

**不要一張一張生。** 同一種畫風的圖合併成一張「多格拼圖」一次生，再用 `scripts/split_grid.mjs` 裁開：

| 教材 | 一次生 | 版面 | 裁切 |
|---|---|---|---|
| 詞彙圖卡 | 6 個詞 | 3 欄 × 2 列、橫式 3:2 | `--cols 3 --rows 2 --square` |
| 形近字小圖 | 6 個字（剛好一張學習單） | 3 欄 × 2 列、橫式 3:2 | `--cols 3 --rows 2 --square` |
| 字族文故事圖 | 4 篇故事 | 2 欄 × 2 列、橫式 4:3 | `--cols 2 --rows 2` |
| 課文漫畫 | 連續 4 格 | 2 欄 × 2 列、橫式 4:3 | `--cols 2 --rows 2` |

一張大圖通常只有 1200 像素上下寬，格數越多每格越小：3 欄裁完每格約 400 像素，印圖卡（約 4 公分）很清楚；漫畫每格印出來約 9 公分寬，所以只合 4 格，不要一次塞 6 格。漫畫合生時，同一張圖裡的人物造型比較容易一致；下一張的提示詞要重複同一段人物描述。

拼圖提示詞範本（把風格換成 content-rules.md 各教材的風格）：

```
請生成一張圖片並存成 grid.png（橫式 3:2）：一張 3 欄 × 2 列的拼圖，共 6 格大小相同的正方形插圖，
格與格之間用寬白色間隔分開，每格是獨立的一張插圖，主體置中、白色乾淨背景。
風格：<風格>。由左到右、由上往下：1. <畫面一>；2. <畫面二>；…；6. <畫面六>。
所有格子絕對不要出現任何中文字、英文字母、數字或編號。
```

裁切：

```bash
node scripts/split_grid.mjs grid.png _data/img --cols 3 --rows 2 --square --names 熹微,啟蒙,駐足,長工,黃梅天,萬國旗
```

名稱照「由左到右、由上往下」的順序。裁完一定要逐張看：順序對不對、有沒有被切到、有沒有字。哪一格不好就只把那一格單獨重生。不滿 6 個就補別的詞或留空格（提示詞寫「第 6 格空白」）。

## 4. 不生圖：AI 用 emoji＋SVG 畫

- 每張一個 `.svg` 檔，JSON 的 `image` 直接寫 `.svg` 路徑；排版腳本會自動轉成同名 `.png` 放進 Word（需要 Chrome 或 Edge）。
- 畫法：`viewBox` 寫清楚尺寸（詞彙、形近字用正方形 `0 0 400 400`，字族文用 `0 0 640 400`），白底或淡色漸層背景，用 1～4 個 emoji（`<text>`，`font-family="Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji"`）加簡單形狀（圓、矩形、路徑）組成畫面。
- 不放文字（emoji 以外），主體大、置中，學生一眼看得懂和詞義的關係。
- 形近字的 68px 小圖用一個大 emoji 就夠（例：腕 → ⌚、碗 → 🍚）。
- 漫畫不建議用 SVG（格數多、要連貫），沒有生圖工具時先跳過漫畫，或請老師提供圖片。

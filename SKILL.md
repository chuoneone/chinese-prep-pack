---
name: chinese-prep-pack
description: 國文備課包：把一課國文課文（備課用書、課本、生字表或注釋）一次做成四樣紙本教材——字族文學習單（Word）、形近字心智圖（A4 橫式 PDF）、詞彙教材（Word：圖卡、選詞、配對、填空、解答）、課文漫畫（A4 PNG＋PDF）。使用者說「做備課包」「國文備課包」「做第 X 課的字族文／形近字／詞彙教材／課文漫畫」「生字做成字族文」「把注釋做成詞彙教材」時使用；只要其中一樣也用這個。
---

# 國文備課包

一課國文 → 四樣固定紙本教材：

| 教材 | 腳本 | 輸出 |
|---|---|---|
| 字族文學習單 | `scripts/build_zizu.mjs` | `字族文_<核心字>.docx`（一字一份） |
| 形近字心智圖 | `scripts/build_xingjin.mjs` | `形近字_<字群>.pdf`（一組一張，A4 橫式） |
| 詞彙教材 | `scripts/build_vocab.mjs` | `<課名>_詞彙教材.docx` |
| 課文漫畫 | `scripts/build_comic.mjs` | `<課名>-第n張.png`＋`<課名>-課文漫畫.pdf` |

分工：**AI 依 [references/content-rules.md](references/content-rules.md) 寫內容 JSON，腳本負責排版**。版面是固定的，不要改腳本來「美化」；要改內容就改 JSON 重跑。

## 第一次使用

```bash
cd <skill 資料夾>/scripts
npm install
```

需要：Node.js 18 以上、Chrome 或 Edge（形近字與漫畫轉 PDF 用，找不到時設環境變數 `CHROME_PATH`）、字型「注音芫荽 Bpmf Iansui」與「芫荽 Iansui」（Google Fonts 免費下載，安裝到系統或放進 `assets/fonts/`）。

## 流程

**怎麼問**：能跳選項對話框就用對話框（例如 Claude Code 的 AskUserQuestion），不能就列編號讓老師回數字。
- 一次最多 4 題、每題最多 4 個選項，可以一起做的用複選，建議的放第一個。候選超過 4 個就分組成選項，完整清單寫在選項說明裡。
- 每個選項用一句話說明做出來是什麼，讓第一次用的老師也看得懂。
- 老師已經說過的不再問；老師說「直接做」「你決定」就照建議做，交付時說明選了什麼。
- 只說「做備課包」不等於全部都要，一定要先問要備哪些。沒勾的不做，也不問它的細節。

1. **問老師這次要備哪些**（複選，做任何東西之前先問）：
   - 字族文學習單（Word）：同一個字根的字放在一起學，有故事和練習題
   - 形近字心智圖（PDF）：把容易寫錯、看錯的字放在一張圖上比較
   - 詞彙教材（Word）：課文語詞的圖卡、選詞、配對和填空
   - 課文漫畫（PNG＋PDF）：把課文照順序畫成一格一格
   還沒給課文就同時請老師提供。
2. **讀課文**：讀使用者給的備課用書、課本或貼上的課文，找出生字表、注釋與全文（Windows 的 .doc 可用 `scripts/tools/doc2txt.ps1` 轉成文字）。沒有課文就先問，不要憑記憶寫課文。只讀出勾選項目需要的部分。
3. **依課文列出候選，請老師選內容**（只問有勾的）：
   - 字族文：做哪幾個核心字（選項寫出各配哪些家族字）
   - 形近字：做哪幾組（選項寫出字群）
   - 詞彙：收哪些詞（例如「重點 10～14 個」「全部注釋」，說明裡列出詞語）
   - 漫畫：分成幾格（說明裡寫每格大約放哪段原文）
   - 插圖用哪種方式（有勾到要插圖的教材才問；先查電腦裝了哪些，見 images.md）

   題目超過 4 題，就接著再跳一次，不要省略。
4. **寫 JSON**：在輸出資料夾建 `_data/`，每份教材一個 JSON（格式見 content-rules.md，範例在 `scripts/examples/`）。
5. **插圖**：照 [references/images.md](references/images.md) 做。
   - **用老師在第 3 步選的方式**：Antigravity CLI（agy）、Codex CLI、Google Flow CLI，或都不用、由 AI 直接用 emoji＋SVG 畫。老師選的還沒裝，就帶老師安裝（同意才裝，登入由老師本人做）。
   - **不要一格一張地生**：詞彙和形近字一次生 6 格、字族文故事和漫畫一次生 4 格的拼圖，再用 `scripts/split_grid.mjs` 裁開。開始前先報總共要生幾張拼圖。
   - 畫面提示照 content-rules.md，不放學生姓名或個資；圖存在 `_data/img/`，路徑寫進 JSON（可直接寫 `.svg`）。裁完逐張看，不好的只補生那一格。
   - 老師完全不要圖就留 `null`：字族文和形近字會空著圖位，詞彙教材會改成無圖版並略過圖卡配對；漫畫一定要有圖。
6. **排版**：
   ```bash
   node scripts/build_zizu.mjs   _data/zizu_喜.json   <輸出資料夾> [--teacher]
   node scripts/build_xingjin.mjs _data/xj_宛.json    <輸出資料夾> [--practice] [--answers]
   node scripts/build_vocab.mjs  _data/vocab.json    <輸出資料夾>
   node scripts/build_comic.mjs  _data/comic.json    <輸出資料夾>
   ```
7. **檢查**：腳本印出的 `⚠` 一定要處理（故事漏用家族字、例句沒挖空、空格數和答案數不符、正解唯一最長…），改 JSON 重跑。再把成品轉成圖片看一次：Windows 用 `scripts/tools/docx2pdf.ps1` 叫 Word 轉 PDF（其他系統用 LibreOffice），PDF 用 PyMuPDF 轉 PNG。核對注音、破音字讀音（`vs`）、圖文是否對應。
8. **交付**：列出每個檔案的路徑與內容摘要（幾個字、幾題、幾頁）。`_data/` 留著，之後要改題目可以直接改 JSON 重跑。

## 注意

- 字族文、形近字的注音靠「注音芫荽」字型：字族表的大字會先畫成圖片再放進 Word，所以 Word 端不用裝字型；形近字 PDF 已把字型嵌進去。
- 破音字：字型預設讀音不對時，在該字的 JSON 加 `"vs": 1`（第二個讀音）、`2`…，重跑後看圖確認。
- 一份字族文控制在 2～3 頁、形近字一張 A4 橫式；字太多就拆成兩份。
- 教材檔案只在本機產生，不會上傳。用 agy、Codex 或 Flow 生圖時，提示詞會送到該服務，所以提示詞只寫畫面描述。

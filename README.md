# 國文備課包 chinese-prep-pack

給國中小國文老師（特教、資源班、一般班都可以）的 AI Agent Skill：把一課課文一次做成四樣紙本教材。

| 教材 | 長什麼樣子 |
|---|---|
| 字族文學習單（Word） | 家族字表（字＋注音圖、字義、田字格）→ 字族文故事 → 選擇題、選字填空、文本填字、造句 |
| 形近字心智圖（PDF） | A4 橫式，中間字根、四周比較字，每字有部首提示、構字拆解、挖空例句與小插圖 |
| 詞彙教材（Word） | 生字與造句圖卡、看注釋選詞語、詞語注釋配對、詞彙填空測驗、圖卡詞語配對、解答 |
| 課文漫畫（PNG＋PDF） | A4 直式，每頁 6 格，依原文順序排，格號＋課文 |

適用 Claude Code、Codex、Gemini CLI 等能讀 `SKILL.md` 並執行指令的 Agent。內容由 AI 依 `references/content-rules.md` 出題，排版交給 `scripts/` 的 Node 腳本，所以每次做出來的版面都一樣。

## 安裝

1. 把整個資料夾放進 Agent 的 skills 資料夾（Claude Code：`~/.claude/skills/chinese-prep-pack`）。
2. 安裝排版套件：
   ```bash
   cd chinese-prep-pack/scripts
   npm install
   ```
3. 安裝字型（免費）：[注音芫荽 Bpmf Iansui](https://fonts.google.com/specimen/Bpmf+Iansui)、[芫荽 Iansui](https://fonts.google.com/specimen/Iansui)。也可以把 ttf 放進 `assets/fonts/`。
4. 電腦要有 Chrome 或 Edge（轉 PDF 用）。

## 使用

對 Agent 說：

> 用國文備課包做〈下雨天，真好〉，課文和注釋在附件

Agent 會分兩次讓你選，選完才產生檔案：

1. **這次要備哪些**：字族文學習單、形近字心智圖、詞彙教材、課文漫畫，可以複選，沒勾的不做。
2. **內容要放什麼**：讀完課文後列出建議的核心字、形近字組、詞語和漫畫格數，只問你有勾的。

不想一題一題選，就說「你決定」。只要其中一樣也可以：「幫我把『喜』做成字族文學習單」。

## 插圖怎麼來

Agent 會先問你要用哪一種，沒裝的話會帶你安裝：

| 方式 | 需要 |
|---|---|
| Antigravity CLI（agy） | Google 帳號 |
| Codex CLI | ChatGPT 帳號 |
| Google Flow CLI（非官方工具） | Google 帳號、Chrome 或 Edge |
| 都不用：AI 用 emoji＋SVG 畫 | 不用安裝、不花額度，圖比較簡單 |

為了省額度，詞彙圖會一次生 6 格拼圖再自動裁開，12 個詞只要生 2 張。詳細做法見 [references/images.md](references/images.md)。完全不要圖也可以（漫畫除外）。

## 自己跑腳本

範例資料在 `scripts/examples/`：

```bash
node scripts/build_zizu.mjs scripts/examples/zizu_喜.json out --teacher
node scripts/build_xingjin.mjs scripts/examples/xingjin_宛.json out
```

## 做出來的教材怎麼用

備課包本身的授權看 [LICENSE](LICENSE)；用它做出來的教材，照下面的說明：

**平常使用**

- 可以上課用、印給學生、自己修改，不用問，也不用標出處（歡迎註明「米克師」）。
- 可以分享給同事或放在班網；補習班、家教上課也可以用。
- 不可以把做出來的教材拿去賣。
- 用到課文、注釋的，請留在自己的課堂使用，不要公開；那是出版社的著作，課文漫畫尤其要注意。
- 有學生姓名或弱點紀錄的，不要公開。
- 內容由 AI 產生，注音、解釋和答案，使用前請老師自己看過。

**拿去比賽**

可以參加教案、教材比賽，比賽獎金不算商用，但請做到：

- 在作品說明註明：「教材使用米克師的『國文備課包』（AI 工具）製作」，並寫出自己設計和修改的部分。
- 不可以把備課包本身、版型或程式當成自己的原創作品參賽。
- 自己確認比賽能不能用 AI、要不要揭露。
- 比賽要求著作權歸主辦單位時，只能交出自己寫的內容，不包含版型和程式；有這種情況請先聯絡米克師。
- 用到課本內容的，要另外取得出版社同意。

## 授權

見 [LICENSE](LICENSE)。版面設計源自作者自製的 Gemini Canvas 教材產生器。

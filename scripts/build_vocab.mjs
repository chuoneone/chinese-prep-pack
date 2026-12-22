#!/usr/bin/env node
// 詞彙教材：JSON → Word（版面沿用「詞彙教材一鍵通」）
// 用法：node build_vocab.mjs <資料.json> [輸出資料夾]
// 預設大題：生字與造句圖卡、看注釋選詞語、詞語注釋配對、詞彙填空測驗、圖卡詞語配對，最後附解答頁
import fs from 'node:fs';
import path from 'node:path';
import { Document, Packer, Paragraph, Table, TableRow, TableCell, WidthType, TextRun, ImageRun, VerticalAlign, AlignmentType, BorderStyle } from 'docx';
import { readJson, resolveFrom, ensureRaster, safeName, imageSize, tianGridPng, seededShuffle, seedOf, balancedSlots, charLen, correctIsUniqueLongest } from './lib/common.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const [jsonPath, outDirArg] = args;
if (!jsonPath) {
  console.error('用法：node build_vocab.mjs <資料.json> [輸出資料夾]');
  process.exit(1);
}
const data = readJson(jsonPath);
const outDir = outDirArg || path.dirname(path.resolve(jsonPath));
const warnings = [];
const LABELS = ['A', 'B', 'C', 'D'];
const SECTIONS = data.sections || ['flashcard', 'defChoice', 'vocabMatch', 'vocabQuiz', 'pictureMatch'];
const cards = (data.words || []).filter((w) => w && w.text).map((w, i) => ({ ...w, id: i }));
if (cards.length < 4) throw new Error('詞彙至少要 4 個（填空測驗需要 4 個選項）');
const seed = seedOf((data.title || '') + cards.map((c) => c.text).join(''));

// 圖片
const imageOf = (c) => {
  const p = ensureRaster(resolveFrom(jsonPath, c.image));
  if (p && fs.existsSync(p)) return fs.readFileSync(p);
  if (c.image) warnings.push(`找不到「${c.text}」的圖片：${c.image}`);
  return null;
};
const withImages = data.withImages !== false && cards.some((c) => c.image);

// 選干擾項：正解不能是唯一最長（盡量挑至少一個字數 ≥ 正解的干擾項）
function pickDistractors(correct, pool, k, s) {
  const shuffled = seededShuffle(pool, s);
  const L = charLen(correct);
  const longer = shuffled.filter((t) => charLen(t) >= L);
  const picked = [];
  if (longer.length) picked.push(longer[0]);
  for (const t of shuffled) { if (picked.length >= k) break; if (!picked.includes(t)) picked.push(t); }
  return picked.slice(0, k);
}
function placeAt(correct, distractors, slot, s) {
  const others = seededShuffle(distractors, s);
  others.splice(slot, 0, correct);
  return others;
}

// ---------- 題目資料 ----------
const matchDefs = seededShuffle(cards, seed + 1).map((c, i) => ({ letter: String.fromCharCode(65 + i), text: c.definition, id: c.id }));
const matchAnswers = cards.map((c) => matchDefs.find((d) => d.id === c.id).letter);

const defOrder = seededShuffle(cards, seed + 400);
const defSlots = balancedSlots(defOrder.length, 3, seed + 450);
const defChoice = defOrder.map((c, i) => {
  const pool = cards.filter((o) => o.id !== c.id && o.text !== c.text).map((o) => o.text);
  const options = placeAt(c.text, pickDistractors(c.text, pool, 2, seed + 500 + i), defSlots[i], seed + 600 + i);
  if (correctIsUniqueLongest(options, defSlots[i])) warnings.push(`看注釋選詞語：「${c.text}」是唯一最長的選項（詞彙字數差太多，可以接受或換詞）`);
  return { definition: c.definition, options, answerLabel: LABELS[defSlots[i]] };
});

const BLANK = ' ________ ';
const quizOrder = seededShuffle(cards, seed + 700);
const quizSlots = balancedSlots(quizOrder.length, 4, seed + 750);
const quizQuestions = quizOrder.map((card, k) => {
  const word = card.text;
  let src = (card.quizSentence || '').includes(word) ? card.quizSentence.trim() : (card.sentence || '').includes(word) ? card.sentence.trim() : null;
  if (!src) warnings.push(`「${word}」的填空句沒有包含這個詞`);
  const stem = src ? src.split(word).join(BLANK).trim() : `${BLANK.trim()}：${card.definition}`;
  const others = cards.some((o) => o.text !== word && !word.includes(o.text) && (src || '').includes(o.text));
  if (others) warnings.push(`「${word}」的填空句裡出現其他目標詞，學生會被干擾`);
  const pool = cards.filter((c) => c.text !== word).map((c) => c.text);
  const options = placeAt(word, pickDistractors(word, pool, 3, seed + 100 + k), quizSlots[k], seed + 200 + k);
  if (correctIsUniqueLongest(options, quizSlots[k])) warnings.push(`詞彙填空：「${word}」是唯一最長的選項（詞彙字數差太多，可以接受或換詞）`);
  return { num: k + 1, stem, options, answerLabel: LABELS[quizSlots[k]] };
});
const wordBank = seededShuffle(cards, seed + 2).map((c) => c.text);
// 破音字："vs": { "度": 1 } → 該字改用注音字型的第 2 個讀音
const withReading = (c) => Array.from(c.text).map((ch) => (c.vs && c.vs[ch] ? ch + String.fromCodePoint(0xE01E0 + c.vs[ch]) : ch)).join('');
const clozeOf = (c) => String(c.sentence || '').split(c.text).join('_'.repeat(charLen(c.text) * 5));
for (const c of cards) if (!(c.sentence || '').includes(c.text)) warnings.push(`「${c.text}」的例句沒有包含這個詞，圖卡造句挖不了空`);

// ---------- Word ----------
const FONT = '標楷體';
const WORD_FONT = data.wordFont || 'ㄅ字嗨注音標楷 Regular';
const THEME = '2563EB';
const t = (text, o = {}) => new TextRun({ text, font: FONT, ...o });

const header = (title, nameSize = 24) => [
  new Paragraph({ children: [t(title, { size: 32, bold: true, color: THEME })], alignment: AlignmentType.CENTER, spacing: { before: 200, after: 300 } }),
  new Paragraph({ children: [t('姓名：______________   班級：______________   座號：______', { size: nameSize })], alignment: AlignmentType.RIGHT, spacing: { after: 600 } }),
];

function flashcard() {
  const thick = { style: BorderStyle.THICK, size: 18, color: THEME };
  const thin = { style: BorderStyle.SINGLE, size: 4, color: '93C5FD' };
  const grid = tianGridPng();
  const head = (text, pct) => new TableCell({ shading: { fill: 'DBEAFE' }, children: [new Paragraph({ children: [t(text, { bold: true, size: 28 })], alignment: AlignmentType.CENTER })], width: { size: pct, type: WidthType.PERCENTAGE }, verticalAlign: VerticalAlign.CENTER });
  const rows = [new TableRow({ tableHeader: true, children: withImages ? [head('圖片', 30), head('生字', 30), head('造句', 40)] : [head('生字', 40), head('造句', 60)] })];
  const m = { top: 200, bottom: 200, left: 200, right: 200 };
  for (const c of cards) {
    const buf = withImages ? imageOf(c) : null;
    const img = buf
      ? new Paragraph({ children: [new ImageRun({ type: imageSize(buf).type, data: buf, transformation: { width: 140, height: 140 } })], alignment: AlignmentType.CENTER })
      : new Paragraph({ children: [t('[圖]', { size: 28, color: '999999' })], alignment: AlignmentType.CENTER });
    const wordP = new Paragraph({ children: [new TextRun({ text: withReading(c), size: 36, font: WORD_FONT, bold: true })], alignment: AlignmentType.CENTER, border: { bottom: { color: '000000', space: 15, size: 6, style: BorderStyle.SINGLE } }, spacing: { before: 200, after: 200 } });
    const gridRuns = [];
    Array.from(c.text).forEach((_, i, arr) => { gridRuns.push(new ImageRun({ type: 'png', data: grid, transformation: { width: 68, height: 50 } })); if (i < arr.length - 1) gridRuns.push(new TextRun({ text: ' ' })); });
    const wordCell = new TableCell({ children: [wordP, new Paragraph({ children: gridRuns, alignment: AlignmentType.CENTER, spacing: { before: 300, after: 200 } })], width: { size: withImages ? 30 : 40, type: WidthType.PERCENTAGE }, verticalAlign: VerticalAlign.CENTER, margins: m });
    const sentCell = new TableCell({ children: [new Paragraph({ children: [t(clozeOf(c), { size: 28 })], spacing: { line: 400 } })], width: { size: withImages ? 40 : 60, type: WidthType.PERCENTAGE }, verticalAlign: VerticalAlign.CENTER, margins: { ...m, left: 300 } });
    rows.push(new TableRow({ children: withImages ? [new TableCell({ children: [img], width: { size: 30, type: WidthType.PERCENTAGE }, verticalAlign: VerticalAlign.CENTER, margins: m }), wordCell, sentCell] : [wordCell, sentCell] }));
  }
  return [...header(withImages ? '🖼️ 生字與造句圖卡' : '✏️ 生字與造句卡', 28), new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: thick, bottom: thick, left: thick, right: thick, insideHorizontal: thin, insideVertical: thin } })];
}

function defChoiceSection() {
  const out = [...header('🔍 看注釋選詞語', 28), new Paragraph({ children: [t('說明：請讀一讀注釋，把正確詞語的代號寫在括號裡。', { size: 28 })], spacing: { after: 600 } })];
  defChoice.forEach((q, i) => {
    out.push(new Paragraph({ children: [t(`${i + 1}. (　　) ${q.definition}`, { size: 28, bold: true })], spacing: { after: 200 }, keepNext: true }));
    out.push(new Paragraph({ children: [t(q.options.map((o, k) => `(${LABELS[k]}) ${o}`).join('　　　'), { size: 28 })], spacing: { after: 500 }, indent: { left: 720 } }));
  });
  return out;
}

function vocabMatch() {
  const out = [...header('🔗 詞語注釋配對'), new Paragraph({ children: [t('說明：請把右邊正確注釋的「代號(A、B、C...)」填入左邊對應的括號中。', { size: 24 })], spacing: { after: 600 } })];
  const none = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const nb = { top: none, bottom: none, left: none, right: none };
  out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: cards.map((c, i) => new TableRow({ children: [
    new TableCell({ children: [new Paragraph({ children: [t(`${i + 1}. (　　) ${c.text}`, { size: 28 })], spacing: { after: 400 } })], width: { size: 40, type: WidthType.PERCENTAGE }, borders: nb }),
    new TableCell({ children: [new Paragraph({ children: [t(`${matchDefs[i].letter}. ${matchDefs[i].text}`, { size: 28 })], spacing: { after: 400 } })], width: { size: 60, type: WidthType.PERCENTAGE }, borders: nb }),
  ] })) }));
  return out;
}

function vocabQuiz() {
  const out = [...header('📝 詞彙填空測驗'), new Paragraph({ children: [t('說明：請讀一讀句子，選出最適合填入空格的詞語。', { size: 24 })], spacing: { after: 600 } })];
  for (const q of quizQuestions) {
    out.push(new Paragraph({ children: [t(`${q.num}. (　　) ${q.stem}`, { size: 24, bold: true })], spacing: { after: 200 }, keepNext: true }));
    LABELS.forEach((l, i) => out.push(new Paragraph({ children: [t(`(${l}) ${q.options[i] || ''}`, { size: 24 })], spacing: { after: i === 3 ? 600 : 200 }, indent: { left: 720 }, keepNext: i < 3 })));
  }
  return out;
}

function pictureMatch() {
  const out = [...header('🧩 圖卡詞語配對'), new Paragraph({ children: [t('說明：請看圖片，從上方參考詞語中選出正確的答案寫在括號裡。', { size: 24 })], spacing: { after: 400 } })];
  const box = { style: BorderStyle.SINGLE, size: 6, space: 10 };
  out.push(new Paragraph({ children: [t('【參考詞語】', { size: 24, bold: true, color: THEME }), new TextRun({ break: 1 }), t(wordBank.join('　　'), { size: 28, bold: true })], spacing: { after: 600 }, border: { top: box, bottom: box, left: box, right: box } }));
  const imgCell = (c) => {
    if (!c) return new TableCell({ children: [new Paragraph('')], width: { size: 50, type: WidthType.PERCENTAGE } });
    const buf = imageOf(c);
    const p = buf ? new Paragraph({ children: [new ImageRun({ type: imageSize(buf).type, data: buf, transformation: { width: 200, height: 200 } })], alignment: AlignmentType.CENTER }) : new Paragraph({ children: [t('[圖]', { size: 28, color: '999999' })], alignment: AlignmentType.CENTER });
    return new TableCell({ children: [p], width: { size: 50, type: WidthType.PERCENTAGE }, verticalAlign: VerticalAlign.CENTER, margins: { top: 200, bottom: 200, left: 200, right: 200 } });
  };
  const bracket = (c) => new TableCell({ children: [new Paragraph({ children: [t(c ? '(　　　　　　)' : '', { size: 40 })], alignment: AlignmentType.CENTER })], width: { size: 50, type: WidthType.PERCENTAGE }, verticalAlign: VerticalAlign.CENTER, margins: { top: 400, bottom: 400 } });
  const rows = [];
  for (let i = 0; i < cards.length; i += 2) {
    rows.push(new TableRow({ cantSplit: true, children: [imgCell(cards[i]), imgCell(cards[i + 1])] }));
    rows.push(new TableRow({ cantSplit: true, children: [bracket(cards[i]), bracket(cards[i + 1])] }));
  }
  const line = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  out.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line } }));
  return out;
}

function answerKey() {
  const heading = (s) => new Paragraph({ children: [t(s, { size: 24, bold: true })], spacing: { after: 200 } });
  const line = (s) => new Paragraph({ children: [t(s, { size: 24 })], spacing: { after: 600 } });
  const out = [new Paragraph({ children: [t('🔑 解答與解析參考 (教師專用)', { size: 32, bold: true, color: THEME })], alignment: AlignmentType.CENTER, spacing: { after: 600 } })];
  if (SECTIONS.includes('defChoice')) out.push(heading('【看注釋選詞語 解答】'), line(defChoice.map((q, i) => `${i + 1}. ${q.answerLabel}`).join('   ')));
  if (SECTIONS.includes('vocabMatch')) out.push(heading('【詞語注釋配對 解答】'), line(matchAnswers.map((l, i) => `${i + 1}. ${l}`).join('   ')));
  if (SECTIONS.includes('vocabQuiz')) out.push(heading('【詞彙填空測驗 解答】'), line(quizQuestions.map((q) => `${q.num}. ${q.answerLabel}`).join('   ')));
  if (SECTIONS.includes('pictureMatch') && withImages) out.push(heading('【圖卡詞語配對 解答】'), line(cards.map((c, i) => `${i + 1}. ${c.text}`).join('   ')));
  return out;
}

const builders = { flashcard, defChoice: defChoiceSection, vocabMatch, vocabQuiz, pictureMatch };
const margin = { top: 720, right: 720, bottom: 720, left: 720 };
const parts = SECTIONS.filter((k) => builders[k] && !(k === 'pictureMatch' && !withImages)).map((k) => builders[k]());
if (data.answerKey !== false) parts.push(answerKey());
const sections = parts.map((children, i) => ({
  properties: { ...(i ? { type: 'nextPage' } : {}), page: { margin } },
  children,
}));

fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, safeName(data.fileName || `${data.title || '詞彙'}_詞彙教材`) + '.docx');
fs.writeFileSync(file, await Packer.toBuffer(new Document({ styles: { default: { document: { run: { font: FONT } } } }, sections })));
console.log('✓ ' + file + `（${cards.length} 個詞${withImages ? '，有圖' : '，無圖'}）`);
for (const w of [...new Set(warnings)]) console.log('⚠ ' + w);

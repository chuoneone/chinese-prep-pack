#!/usr/bin/env node
// 字族文學習單：JSON → Word（版面沿用「字族文學習單生成系統」）
// 用法：node build_zizu.mjs <資料.json> [輸出資料夾] [--teacher]
import fs from 'node:fs';
import path from 'node:path';
import {
  Document, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, Footer, PageNumber, Packer,
  WidthType, BorderStyle, AlignmentType, HeadingLevel, TableLayoutType, VerticalAlign, HeightRule,
} from 'docx';
import { readJson, resolveFrom, ensureRaster, safeName, imageSize, bpmfGlyphPng, balancedSlots, seedOf, seededShuffle, correctIsUniqueLongest } from './lib/common.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const [jsonPath, outDirArg] = args.filter((a) => !a.startsWith('--'));
if (!jsonPath) {
  console.error('用法：node build_zizu.mjs <資料.json> [輸出資料夾] [--teacher]');
  process.exit(1);
}
const data = readJson(jsonPath);
const outDir = outDirArg || path.dirname(path.resolve(jsonPath));
const BLANK = '____';
const OPTION_CHARS = ['(A)', '(B)', '(C)', '(D)'];
const CH_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const TYPES = {
  choice: { family: 'mc', label: '選擇題：選出正確的答案' },
  fill: { family: 'fill', label: '選字填空：從字庫選出正確的字，填入句子' },
  cloze: { family: 'cloze', label: '文本填字：讀短文，在空格裡填入正確的字' },
  sentence: { family: 'qa', label: '造句練習：用指定的字詞造一個句子' },
};

// ---------- 檢查與整理 ----------
const warnings = [];
const root = data.root;
const familyWords = data.familyWords || [];
if (!root || !familyWords.length) throw new Error('JSON 需要 root 與 familyWords');
const seed = seedOf(root + (data.storyTitle || ''));
const bank = data.bank || seededShuffle([...new Set([root, ...familyWords.map((w) => w.word)])], seed);
const normBlanks = (s) => String(s ?? '').replace(/_{2,}|＿{2,}|[（(]\s*[)）]/g, BLANK);

const sections = (data.sections || []).map((s, si) => {
  const type = TYPES[s.type];
  if (!type) throw new Error(`未知題型 ${s.type}（可用 choice / fill / cloze / sentence）`);
  const questions = (s.questions || []).map((q) => ({ ...q }));
  if (type.family === 'mc') {
    // 正解平均分到 A～D，其他選項打亂
    const slots = balancedSlots(questions.length, 4, seed + si);
    questions.forEach((q, i) => {
      const right = q.options[q.answer];
      const others = seededShuffle(q.options.filter((_, k) => k !== q.answer), seed + 31 * i);
      others.splice(slots[i], 0, right);
      q.options = others;
      q.answer = slots[i];
      if (correctIsUniqueLongest(q.options, q.answer)) warnings.push(`選擇題第 ${i + 1} 題：正解「${right}」是唯一最長的選項，請把干擾選項寫長一點`);
    });
  }
  if (type.family === 'fill') questions.forEach((q, i) => {
    q.question = normBlanks(q.question);
    if (!q.question.includes(BLANK)) warnings.push(`選字填空第 ${i + 1} 題沒有空格（____）`);
  });
  if (type.family === 'cloze') questions.forEach((q, i) => {
    q.passage = normBlanks(q.passage);
    const n = q.passage.split(BLANK).length - 1;
    if (n !== (q.answers || []).length) warnings.push(`文本填字第 ${i + 1} 篇：空格 ${n} 個，答案 ${(q.answers || []).length} 個`);
  });
  return { ...s, type, questions };
});

// 故事裡有沒有用到每個家族字
for (const w of familyWords) if (!String(data.story || '').includes(w.word)) warnings.push(`字族文沒有用到「${w.word}」`);

// ---------- Word ----------
function build(teacher) {
  const COLOR = { brand: 'C2610C', dark: '92400E', hint: '555555', answer: 'A12A1C', line: '333333', hl: 'B91C1C' };
  const PAGE = { width: 11906, height: 16838, margin: 850 };
  const CW = PAGE.width - PAGE.margin * 2;
  const INDENT = 420;
  const FONT = { ascii: '標楷體', hAnsi: '標楷體', cs: '標楷體', eastAsia: '標楷體' };
  const SIZE = { title: 40, part: 27, body: 26, story: 28, sub: 23, hint: 21 };
  const NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };
  const NO_CELL = { top: NONE, bottom: NONE, left: NONE, right: NONE };
  const LINE = { style: BorderStyle.SINGLE, size: 6, color: 'E6C9A0' };
  const hlSet = new Set([root, ...familyWords.map((w) => w.word)]);

  const run = (text, o = {}) => new TextRun({ text, ...o });
  const answerRun = (text, size = SIZE.body, extra = {}) => run(text, { size, color: COLOR.answer, bold: true, ...extra });
  const para = (children, o = {}) => new Paragraph({ children, keepLines: true, spacing: { before: 20, after: 20 }, ...o });
  const hangPara = (children, hanging) => para(children, { indent: { left: hanging, hanging } });
  const bodyPara = (children, o = {}) => para(children, { indent: { left: INDENT }, ...o });
  const writingLine = () => new Paragraph({ children: [run(' ', { size: SIZE.body })], indent: { left: INDENT }, spacing: { before: 170, after: 40 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR.line, space: 1 } } });
  const plainCell = (children, width) => new TableCell({ width: { size: width, type: WidthType.DXA }, borders: NO_CELL, margins: { top: 60, bottom: 60, left: 0, right: 80 }, children });
  const itemsTable = (rows) => new Table({ width: { size: CW, type: WidthType.DXA }, columnWidths: [CW], layout: TableLayoutType.FIXED, borders: NO_BORDERS, rows: rows.map((children) => new TableRow({ cantSplit: true, children: [plainCell(children, CW)] })) });

  function metaTable() {
    const widths = [700, 2400, 700, 1800, 700, CW - 6300];
    const labels = ['班級', '', '座號', '', '姓名', ''];
    return new Table({
      width: { size: CW, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, borders: NO_BORDERS,
      rows: [new TableRow({ children: labels.map((text, i) => new TableCell({ width: { size: widths[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.BOTTOM, margins: { top: 40, bottom: 20, left: 40, right: 40 }, borders: i % 2 ? { ...NO_CELL, bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR.line } } : NO_CELL, children: [new Paragraph({ children: [run(text || ' ', { size: 24 })] })] })) })],
    });
  }

  let partIndex = 0;
  const partHeading = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 240, after: 80 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR.brand, space: 3 } }, children: [run(`${CH_NUM[partIndex++]}、`, { color: COLOR.brand, bold: true, size: SIZE.part }), run(text, { bold: true, color: '1A1A1A', size: SIZE.part })] });

  function tianTable() {
    const SIDE = 460;
    const outer = { style: BorderStyle.SINGLE, size: 10, color: COLOR.brand };
    const inner = { style: BorderStyle.DASHED, size: 4, color: 'E0A96D' };
    const tiny = () => new Paragraph({ spacing: { before: 0, after: 0, line: 240 }, children: [run(' ', { size: 4 })] });
    return new Table({
      width: { size: SIDE * 2, type: WidthType.DXA }, columnWidths: [SIDE, SIDE], layout: TableLayoutType.FIXED, alignment: AlignmentType.CENTER,
      borders: { top: outer, bottom: outer, left: outer, right: outer, insideHorizontal: inner, insideVertical: inner },
      rows: [0, 1].map(() => new TableRow({ height: { value: SIDE, rule: HeightRule.EXACT }, children: [0, 1].map(() => new TableCell({ width: { size: SIDE, type: WidthType.DXA }, margins: { top: 0, bottom: 0, left: 0, right: 0 }, children: [tiny()] })) })),
    });
  }

  function familyTable() {
    const widths = [1700, CW - 3100, 1400];
    const cell = (children, width, shade) => new TableCell({ width: { size: width, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 100, right: 100 }, borders: { top: LINE, bottom: LINE, left: LINE, right: LINE }, ...(shade ? { shading: { fill: 'FDEFD6' } } : {}), children });
    const head = new TableRow({ tableHeader: true, children: ['字', '字義說明', '寫一寫'].map((t, i) => cell([new Paragraph({ alignment: AlignmentType.CENTER, children: [run(t, { bold: true, size: SIZE.sub, color: COLOR.dark })] })], widths[i], true)) });
    const rows = familyWords.map((w) => {
      let charRun;
      try {
        const g = bpmfGlyphPng(w.word, { vs: w.vs || 0 });
        charRun = new ImageRun({ type: 'png', data: g.data, transformation: { width: Math.round(52 * g.w / g.h), height: 52 } });
      } catch (e) {
        warnings.push(e.message);
        charRun = run(w.word, { size: 40, bold: true, color: COLOR.dark });
      }
      return new TableRow({ cantSplit: true, children: [
        cell([new Paragraph({ alignment: AlignmentType.CENTER, children: [charRun] })], widths[0]),
        cell([new Paragraph({ children: [run(w.meaning || ' ', { size: SIZE.sub })] })], widths[1]),
        cell([tianTable(), new Paragraph({ spacing: { before: 0, after: 0, line: 240 }, children: [run(' ', { size: 4 })] })], widths[2]),
      ] });
    });
    return new Table({ width: { size: CW, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, rows: [head, ...rows] });
  }

  function storyBlocks() {
    const blocks = [partHeading(`字族文：讀一讀，找出「${root}」家族的字`)];
    const imgPath = ensureRaster(resolveFrom(jsonPath, data.image));
    if (imgPath && fs.existsSync(imgPath)) {
      const buf = fs.readFileSync(imgPath);
      const { w, h, type } = imageSize(buf);
      const maxH = 215; // 圖太高會把題目擠到第 4 頁
      const width = Math.min(400, Math.round(maxH * w / h));
      blocks.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 60, after: 120 }, children: [new ImageRun({ type, data: buf, transformation: { width, height: Math.round(width * h / w) } })] }));
    } else if (data.image) warnings.push('找不到故事插圖：' + data.image);
    blocks.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 60, after: 100 }, children: [run(data.storyTitle || `${root}的故事`, { bold: true, size: 30 })] }));
    const lines = String(data.story || '').split('\n');
    lines.forEach((line, li) => {
      const runs = data.highlight
        ? Array.from(line).reduce((acc, ch) => { const hl = hlSet.has(ch); const last = acc[acc.length - 1]; if (last && last.hl === hl) last.text += ch; else acc.push({ hl, text: ch }); return acc; }, [])
          .map((p) => run(p.text, p.hl ? { bold: true, color: COLOR.hl, size: SIZE.story } : { size: SIZE.story }))
        : [run(line, { size: SIZE.story })];
      blocks.push(new Paragraph({ keepNext: li < lines.length - 1, keepLines: true, spacing: { line: 480, before: 0, after: 0 }, children: runs.length ? runs : [run(' ', { size: SIZE.story })] }));
    });
    return blocks;
  }

  const bankPara = () => {
    const dash = { style: BorderStyle.DASHED, size: 8, color: COLOR.brand, space: 4 };
    return new Paragraph({ keepNext: true, spacing: { before: 80, after: 100 }, border: { top: dash, bottom: dash, left: dash, right: dash }, children: [run('字庫　', { bold: true, color: COLOR.brand }), run(bank.join('　　'), { size: 30 })] });
  };
  const blankRuns = (text, render) => String(text).split(BLANK).flatMap((seg, i, arr) => [...(seg ? [run(seg)] : []), ...(i < arr.length - 1 ? render(i) : [])]);
  const blankRun = (ans) => (ans ? answerRun(` ${ans} `, SIZE.body, { underline: {} }) : run('＿＿＿＿'));
  const mcBlank = (ans) => (ans ? [run('( '), answerRun(ans), run(' ) ')] : [run('(　　) ')]);

  function questionRows(section, q, no) {
    const f = section.type.family;
    const num = run(`${no}. `, { bold: true });
    if (f === 'mc') {
      const rows = [hangPara([...mcBlank(teacher ? 'ABCD'[q.answer] : ''), num, run(q.question)], 1000)];
      q.options.forEach((o, i) => rows.push(para([run(`${OPTION_CHARS[i]} ${o}`, teacher && i === q.answer ? { color: COLOR.answer, bold: true } : {})], { indent: { left: 1420, hanging: 420 } })));
      if (teacher && q.explanation) rows.push(para([run('解析  ', { size: SIZE.hint, bold: true, color: COLOR.hint }), run(q.explanation, { size: SIZE.hint, color: COLOR.hint })], { indent: { left: 1000 } }));
      return rows;
    }
    if (f === 'fill') return [hangPara([num, ...blankRuns(q.question, () => [blankRun(teacher ? q.answer : '')])], INDENT)];
    if (f === 'cloze') {
      let bi = 0;
      return String(q.passage).split('\n').map((line, li) => {
        const runs = blankRuns(line, () => { const i = bi++; return [run(`(${i + 1})`, { size: 20, color: COLOR.dark }), blankRun(teacher ? (q.answers || [])[i] || '？' : '')]; });
        return new Paragraph({ children: li === 0 ? [num, ...runs] : runs.length ? runs : [run(' ')], indent: { left: INDENT, ...(li === 0 ? { hanging: INDENT } : {}) }, spacing: { line: 440, before: 20, after: 20 } });
      });
    }
    return [hangPara([num, run(q.question)], INDENT), ...(teacher ? [bodyPara([answerRun(`參考例句：${q.answer || ''}`, SIZE.sub)])] : [writingLine(), writingLine()])];
  }

  const title = `「${root}」字族文學習單`;
  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [run(title, { size: SIZE.title, bold: true })] }),
    ...(teacher ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [run('教師版（含解答）', { size: SIZE.hint, bold: true, color: COLOR.answer })] })] : []),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [run(`適用程度：${data.grade || '國中一年級'}`, { size: SIZE.hint, color: COLOR.hint })] }),
    metaTable(),
    partHeading(`本課字族：「${root}」的家族字`),
    familyTable(),
    ...storyBlocks(),
    ...sections.filter((s) => s.questions.length).flatMap((s) => [
      partHeading(s.label || s.type.label),
      ...(['fill', 'cloze'].includes(s.type.family) ? [bankPara()] : []),
      itemsTable(s.questions.map((q, i) => questionRows(s, q, i + 1))),
    ]),
  ];

  return new Document({
    title,
    styles: {
      default: { document: { run: { font: FONT, size: SIZE.body, color: '1A1A1A' }, paragraph: { spacing: { line: 320 } } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: SIZE.title, bold: true }, paragraph: { alignment: AlignmentType.CENTER, spacing: { after: 60 } } },
        { id: 'Heading2', name: 'heading 2', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: SIZE.part, bold: true }, paragraph: { outlineLevel: 1 } },
      ],
    },
    sections: [{
      properties: { page: { size: { width: PAGE.width, height: PAGE.height }, margin: { top: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin, right: PAGE.margin, footer: 400 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ['第 ', PageNumber.CURRENT, ' 頁，共 ', PageNumber.TOTAL_PAGES, ' 頁'], size: 18, color: '888888' })] })] }) },
      children,
    }],
  });
}

fs.mkdirSync(outDir, { recursive: true });
const base = path.join(outDir, safeName(data.fileName || `字族文_${root}`));
const outputs = [[`${base}.docx`, false], ...(flags.has('--teacher') ? [[`${base}_教師版.docx`, true]] : [])];
for (const [file, teacher] of outputs) {
  fs.writeFileSync(file, await Packer.toBuffer(build(teacher)));
  console.log('✓ ' + file);
}
for (const w of [...new Set(warnings)]) console.log('⚠ ' + w);

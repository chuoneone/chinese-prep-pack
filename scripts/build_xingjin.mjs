#!/usr/bin/env node
// 形近字／字族心智圖學習單：JSON → A4 橫式 PDF（版面沿用「形近字心智圖學習單產生器」）
// 用法：node build_xingjin.mjs <資料.json> [輸出資料夾] [--practice] [--answers] [--html]
//   --practice  練習版：大字與拆解裡的目標字挖空，上方加字庫
//   --answers   教師版：填空格用淡灰色印出答案
//   --html      保留中間的 HTML（除錯用）
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readJson, resolveFrom, safeName, esc, fontUrl, htmlToPdf, seededShuffle, seedOf } from './lib/common.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const [jsonPath, outDirArg] = args.filter((a) => !a.startsWith('--'));
if (!jsonPath) {
  console.error('用法：node build_xingjin.mjs <資料.json> [輸出資料夾] [--practice] [--answers] [--html]');
  process.exit(1);
}
const data = readJson(jsonPath);
const outDir = outDirArg || path.dirname(path.resolve(jsonPath));
const warnings = [];
const VS_BASE = 0xE01E0;

const center = data.center;
const words = (data.words || []).slice(0, 6);
if (!center || words.length < 2) throw new Error('JSON 需要 center 與至少 2 個 words（最多 6 個）');
if ((data.words || []).length > 6) warnings.push('超過 6 個字，只用前 6 個');
// 全部含有字根才叫「字族」，否則叫「形近字」（字根本身不列入判斷）
const mode = data.mode || (words.filter((w) => w.word !== center).every((w) => w.hasCenter !== false) ? 'root' : 'char');
const sentenceBpmf = data.sentenceBpmf !== false;

const withVs = (text, vs) => esc(text) + (vs ? String.fromCodePoint(VS_BASE + vs) : '');
const blank = (w) => `<span class="blank">${withVs(w.word, w.vs)}</span>`;
function sentenceHTML(w) {
  const RE = /（\s*）|\(\s*\)|＿+|_+/;
  let s = String(w.sentence ?? '');
  if (!RE.test(s) && s.includes(w.word)) s = s.replace(w.word, '（）');
  if (!RE.test(s)) warnings.push(`「${w.word}」的例句沒有挖空`);
  return s.split(/（\s*）|\(\s*\)|＿+|_+/).map(esc).join(blank(w));
}
const decoHTML = (w) => String(w.decomposition ?? '').split(w.word).map(esc).join(`<span class="pv-hide">${esc(w.word)}</span>`);

function imgTag(w) {
  const p = resolveFrom(jsonPath, w.image);
  if (p && fs.existsSync(p)) return `<img src="${pathToFileURL(p).href}" alt="">`;
  if (w.image) warnings.push(`找不到「${w.word}」的插圖：${w.image}`);
  return '';
}

const node = (w, side) => `
  <div class="node" data-side="${side}">
    <div class="node-left">
      <div class="word-box bpmf"><span class="ch">${withVs(w.word, w.vs)}</span></div>
      <div class="img-slot">${imgTag(w)}</div>
    </div>
    <div class="node-right">
      <p class="hint"><span class="tag">提示</span>${esc(w.radicalHint)}</p>
      <p class="hint"><span class="tag">${w.hasCenter === false ? '比較' : '拆解'}</span>${decoHTML(w)}</p>
      <p class="sentence${sentenceBpmf ? ' bpmf' : ''}">${sentenceHTML(w)}</p>
    </div>
  </div>`;

const n = words.length;
const perSide = Math.floor(n / 2);
const left = words.slice(0, perSide);
const right = words.slice(perSide, perSide * 2);
const bottom = n % 2 ? words[n - 1] : null;
const titleWord = `<span class="bpmf">${withVs(center, data.centerVs)}</span>`;
const title = mode === 'root' ? `「${titleWord}」字族` : `「${titleWord}」形近字`;
const bank = seededShuffle(words.map((w) => w.word), seedOf(center + words.map((w) => w.word).join('')));
const classes = [flags.has('--practice') ? 'practice' : '', flags.has('--answers') ? 'show-answers' : ''].join(' ');

const html = `<!DOCTYPE html>
<html lang="zh-TW"><head><meta charset="UTF-8"><title>語文學習單－${esc(center)}</title>
<style>
@font-face { font-family: 'Bpmf Iansui'; src: url('${fontUrl('BpmfIansui-Regular.ttf')}'); }
@font-face { font-family: 'Iansui'; src: url('${fontUrl('Iansui-Regular.ttf')}'); }
* { box-sizing: border-box; margin: 0; padding: 0; }
@page { size: A4 landscape; margin: 0; }
html, body { width: 297mm; height: 209mm; overflow: hidden; background: #fff; }
body { display: flex; align-items: center; justify-content: center; font-family: 'Iansui', 'Microsoft JhengHei', sans-serif; color: #24312C; }
#ws { width: 1000px; height: 750px; zoom: .95; border: 2px solid #000; border-radius: 12px; padding: 32px; display: flex; flex-direction: column; background: #fff; }
.head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 12px; }
.head h1 { font-size: 30px; font-weight: 400; letter-spacing: .1em; }
.head .meta { font-size: 18px; }
.head .meta span + span { margin-left: 24px; }
.bpmf { font-family: 'Bpmf Iansui', serif; font-weight: 400; }
.word-bank { display: none; align-items: center; gap: 16px; margin-bottom: 12px; font-size: 24px; }
.word-bank .lbl { font-size: 18px; padding: 2px 8px; border: 2px solid #000; border-radius: 6px; }
.practice .word-bank { display: flex; }
#area { position: relative; flex: 1; }
#lines { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }
#nodes { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 12px; z-index: 1; }
.row { flex: 1; min-height: 0; display: flex; align-items: stretch; justify-content: space-between; gap: 8px; }
.col { width: 372px; flex-shrink: 0; display: flex; flex-direction: column; justify-content: space-around; gap: 8px; }
.mid { flex: 1; display: flex; align-items: center; justify-content: center; }
#center { width: 160px; height: 160px; border-radius: 50%; border: 4px solid #1e293b; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; }
#center .big { font-size: 60px; line-height: 1.1; }
#center .name { font-size: 14px; color: #475569; margin-top: 2px; }
.bottom { display: flex; justify-content: center; flex-shrink: 0; }
.bottom .node { width: 372px; }
.node { display: flex; gap: 12px; align-items: center; background: #fff; padding: 10px 12px; border-radius: 16px; border: 2px solid #cbd5e1; }
.node-left { display: flex; flex-direction: column; align-items: center; gap: 4px; flex-shrink: 0; }
.word-box { font-size: 36px; line-height: 1.2; background: #f8fafc; border: 2px solid #cbd5e1; border-radius: 12px; padding: 2px 8px; }
.img-slot { width: 68px; height: 68px; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.img-slot img { width: 100%; height: 100%; object-fit: contain; }
.node-right { flex: 1; min-width: 0; }
.hint { font-size: 14px; line-height: 1.4; margin-bottom: 2px; }
.tag { font-size: 12px; background: #e2e8f0; border-radius: 4px; padding: 0 4px; margin-right: 4px; }
.sentence { font-size: 18px; line-height: 1.7; padding-top: 4px; }
.blank { display: inline-block; min-width: 2.4em; margin: 0 .15em; border-bottom: 2px solid #000; text-align: center; color: transparent; }
.show-answers .blank { color: #94a3b8; }
.practice .word-box .ch, .practice .pv-hide { color: transparent; }
.practice.show-answers .word-box .ch, .practice.show-answers .pv-hide { color: #94a3b8; }
.practice .pv-hide { display: inline-block; min-width: 1.6em; border-bottom: 2px solid #000; text-align: center; margin: 0 .1em; }
.practice .word-box { background: #fff linear-gradient(to right, transparent calc(50% - .5px), #cbd5e1 calc(50% - .5px), #cbd5e1 calc(50% + .5px), transparent calc(50% + .5px)), linear-gradient(to bottom, transparent calc(50% - .5px), #cbd5e1 calc(50% - .5px), #cbd5e1 calc(50% + .5px), transparent calc(50% + .5px)); }
</style></head>
<body><div id="ws" class="${classes}">
  <div class="head"><h1>語文學習單：${title}</h1><div class="meta"><span>班級：_______</span><span>姓名：___________</span></div></div>
  <div class="word-bank"><span class="lbl">字庫</span>${bank.map((w) => `<span class="bpmf">${esc(w)}</span>`).join('')}</div>
  <div id="area"><svg id="lines"></svg>
    <div id="nodes">
      <div class="row">
        <div class="col">${left.map((w) => node(w, 'left')).join('')}</div>
        <div class="mid"><div id="center"><span class="big bpmf">${withVs(center, data.centerVs)}</span>${data.centerName ? `<span class="name">${esc(data.centerName)}</span>` : ''}</div></div>
        <div class="col">${right.map((w) => node(w, 'right')).join('')}</div>
      </div>
      ${bottom ? `<div class="bottom">${node(bottom, 'bottom')}</div>` : ''}
    </div>
  </div>
</div>
<script>
// 從圓周畫虛線曲線到卡片內側（座標換回未縮放尺寸）
function draw() {
  const area = document.getElementById('area').getBoundingClientRect();
  const s = area.width / document.getElementById('area').offsetWidth || 1;
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: (r.left - area.left) / s, r: (r.right - area.left) / s, t: (r.top - area.top) / s, b: (r.bottom - area.top) / s }; };
  const c = box(document.getElementById('center'));
  const cx = (c.l + c.r) / 2, cy = (c.t + c.b) / 2, R = (c.r - c.l) / 2;
  document.getElementById('lines').innerHTML = [...document.querySelectorAll('.node')].map((n) => {
    const b = box(n), side = n.dataset.side;
    const tx = side === 'left' ? b.r : side === 'right' ? b.l : (b.l + b.r) / 2;
    const ty = side === 'bottom' ? b.t : (b.t + b.b) / 2;
    const a = Math.atan2(ty - cy, tx - cx);
    const sx = cx + R * Math.cos(a), sy = cy + R * Math.sin(a);
    const d = side === 'bottom' ? 'M' + sx + ',' + sy + ' C' + sx + ',' + (sy + ty) / 2 + ' ' + tx + ',' + (sy + ty) / 2 + ' ' + tx + ',' + ty
      : 'M' + sx + ',' + sy + ' C' + (sx + tx) / 2 + ',' + sy + ' ' + (sx + tx) / 2 + ',' + ty + ' ' + tx + ',' + ty;
    return '<path d="' + d + '" fill="none" stroke="#94a3b8" stroke-width="3" stroke-dasharray="9,7" stroke-linecap="round"/>';
  }).join('');
}
document.fonts.ready.then(draw);
draw();
</script>
</body></html>`;

fs.mkdirSync(outDir, { recursive: true });
const suffix = (flags.has('--practice') ? '_練習版' : '') + (flags.has('--answers') ? '_教師版' : '');
const base = path.join(outDir, safeName(data.fileName || `形近字_${words.map((w) => w.word).join('')}`) + suffix);
const htmlFile = base + '.html';
fs.writeFileSync(htmlFile, html, 'utf8');
htmlToPdf(htmlFile, base + '.pdf');
if (!flags.has('--html')) fs.rmSync(htmlFile);
console.log('✓ ' + base + '.pdf' + (mode === 'root' ? '（字族）' : '（形近字：有字不含字根）'));
for (const w of [...new Set(warnings)]) console.log('⚠ ' + w);

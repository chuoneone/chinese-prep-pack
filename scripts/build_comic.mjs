#!/usr/bin/env node
// 課文漫畫：每格插圖＋課文 → A4 直式漫畫頁（每頁 PNG ＋ 合併 PDF）
// 用法：node build_comic.mjs <資料.json> [輸出資料夾]
// JSON：{ title, author, panels: [{ image, text }], perPage: 6, footerLeft, footerRight, fileName }
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readJson, resolveFrom, safeName, esc, findFont, htmlToPdf, htmlToPng } from './lib/common.mjs';

const [jsonPath, outDirArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!jsonPath) {
  console.error('用法：node build_comic.mjs <資料.json> [輸出資料夾]');
  process.exit(1);
}
const data = readJson(jsonPath);
const outDir = outDirArg || path.dirname(path.resolve(jsonPath));
const panels = data.panels || [];
if (!panels.length) throw new Error('JSON 需要 panels');
const perPage = data.perPage || 6;
const pages = [];
for (let i = 0; i < panels.length; i += perPage) pages.push(panels.slice(i, i + perPage));
const warnings = [];
const iansui = findFont('Iansui-Regular.ttf');
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';

const css = `
${iansui ? `@font-face { font-family: 'Iansui'; src: url('${pathToFileURL(iansui).href}'); }` : ''}
* { box-sizing: border-box; margin: 0; padding: 0; }
@page { size: A4 portrait; margin: 0; }
html, body { background: #fff; }
body { font-family: 'Noto Sans TC', 'Microsoft JhengHei', sans-serif; color: #1f2a37; }
.page { width: 210mm; height: 297mm; padding: 12mm 11mm 9mm; display: flex; flex-direction: column; page-break-after: always; overflow: hidden; }
.page:last-child { page-break-after: auto; }
.head { display: flex; align-items: flex-end; justify-content: space-between; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 3mm; margin-bottom: 4mm; }
.head h1 { font-family: 'Iansui', serif; font-weight: 400; font-size: 30px; letter-spacing: .08em; color: #1e3a5f; }
.head h1 small { font-size: 14px; color: #64748b; margin-left: 10px; letter-spacing: 0; }
.head .no { font-size: 14px; font-weight: 700; color: #334155; }
.grid { flex: 1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: 1fr; gap: 4mm; min-height: 0; }
.panel { display: flex; flex-direction: column; border: 1.5px solid #334155; border-radius: 3px; overflow: hidden; min-height: 0; }
.pic { position: relative; flex: 1; min-height: 0; background: #f1f5f9; }
.pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.num { position: absolute; top: 7px; left: 7px; width: 26px; height: 26px; border-radius: 50%; background: #1e3a5f; color: #fff; font-size: 14px; font-weight: 700; display: flex; align-items: center; justify-content: center; border: 2px solid #fff; }
.cap { background: #fbf7ee; border-top: 1.5px solid #334155; padding: 2.5mm 3.5mm; font-size: 13.5px; line-height: 1.65; min-height: 17mm; display: flex; align-items: center; white-space: pre-line; }
.foot { display: flex; justify-content: space-between; font-size: 10px; color: #64748b; margin-top: 3mm; }`;

const total = pages.length;
const pageHTML = (list, p) => `
<section class="page">
  <div class="head"><h1>${esc(data.title)}${data.author ? `<small>${esc(data.author)}</small>` : ''}</h1><span class="no">第 ${p + 1} 張／共 ${total} 張</span></div>
  <div class="grid" style="grid-template-rows: repeat(${Math.ceil(perPage / 2)}, 1fr)">
    ${list.map((pn, k) => {
      const idx = p * perPage + k;
      const img = resolveFrom(jsonPath, pn.image);
      if (pn.image && !(img && fs.existsSync(img))) warnings.push(`第 ${idx + 1} 格找不到圖：${pn.image}`);
      return `<div class="panel"><div class="pic">${img && fs.existsSync(img) ? `<img src="${pathToFileURL(img).href}" alt="">` : ''}<span class="num">${idx + 1}</span></div><div class="cap">${esc(pn.text)}</div></div>`;
    }).join('')}
  </div>
  <div class="foot"><span>${esc(data.footerLeft ?? '依格號閱讀，從左到右、由上往下。')}</span><span>${esc(data.footerRight ?? `${CIRCLED[p * perPage] || ''} 至 ${CIRCLED[Math.min((p + 1) * perPage, panels.length) - 1] || ''} 對照課文`)}</span></div>
</section>`;
const doc = (body) => `<!DOCTYPE html><html lang="zh-TW"><head><meta charset="UTF-8"><style>${css}</style></head><body>${body}</body></html>`;

fs.mkdirSync(outDir, { recursive: true });
const name = safeName(data.fileName || data.title);
const tmp = [];
pages.forEach((list, p) => {
  const h = path.join(outDir, `${name}-第${p + 1}張.html`);
  fs.writeFileSync(h, doc(pageHTML(list, p)), 'utf8');
  tmp.push(h);
  htmlToPng(h, path.join(outDir, `${name}-第${p + 1}張.png`), 794, 1123);
});
const all = path.join(outDir, `${name}-漫畫.html`);
fs.writeFileSync(all, doc(pages.map(pageHTML).join('')), 'utf8');
tmp.push(all);
const pdf = path.join(outDir, `${name}-${data.pdfSuffix || '課文漫畫'}.pdf`);
htmlToPdf(all, pdf);
tmp.forEach((f) => fs.rmSync(f));
console.log(`✓ ${pdf}（${panels.length} 格，${total} 張）`);
for (const w of [...new Set(warnings)]) console.log('⚠ ' + w);

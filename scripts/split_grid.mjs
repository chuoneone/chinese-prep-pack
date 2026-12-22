#!/usr/bin/env node
// 一張「多格插圖」裁成單張：一次生 6 張（3 欄 × 2 列）再裁，比一張一張生省很多額度
// 用法：node split_grid.mjs <大圖.png> <輸出資料夾> --cols 3 --rows 2 --names 熹微,啟蒙,駐足,長工,黃梅天,萬國旗 [--square] [--inset 0.02]
//   順序：由左到右、由上往下
//   --square  裁好後補白邊成正方形（詞彙圖卡、形近字小圖用）
//   --inset   每格四邊先往內縮的比例（去掉格線），預設 0.02
//   會自動修掉每格四周的白邊或格線
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const VALUE_FLAGS = ['--cols', '--rows', '--names', '--inset'];
const pos = argv.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(argv[i - 1]));
const [src, outDir] = pos;
if (!src || !outDir) {
  console.error('用法：node split_grid.mjs <大圖> <輸出資料夾> --cols 3 --rows 2 --names a,b,c,d,e,f [--square] [--inset 0.02]');
  process.exit(1);
}
const cols = Number(opt('cols', 3));
const rows = Number(opt('rows', 2));
const inset = Number(opt('inset', 0.02));
const square = argv.includes('--square');
const names = String(opt('names', '')).split(/[,，]/).map((s) => s.trim()).filter(Boolean);
if (names.length && names.length !== cols * rows) console.warn(`⚠ 名稱 ${names.length} 個，格子 ${cols * rows} 格；多的格子用編號命名`);

const img = await loadImage(fs.readFileSync(src));
const W = img.width, H = img.height;
const cw = W / cols, ch = H / rows;
fs.mkdirSync(outDir, { recursive: true });

// 修白邊：找出不是近白色的範圍
function trimBox(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  const ink = (x, y) => { const i = (y * w + x) * 4; return d[i + 3] > 20 && (d[i] < 238 || d[i + 1] < 238 || d[i + 2] < 238); };
  const rowHas = (y) => { let n = 0; for (let x = 0; x < w; x += 2) if (ink(x, y)) n++; return n > w * 0.01; };
  const colHas = (x) => { let n = 0; for (let y = 0; y < h; y += 2) if (ink(x, y)) n++; return n > h * 0.01; };
  let t = 0, b = h - 1, l = 0, r = w - 1;
  while (t < b && !rowHas(t)) t++;
  while (b > t && !rowHas(b)) b--;
  while (l < r && !colHas(l)) l++;
  while (r > l && !colHas(r)) r--;
  return { x: l, y: t, w: r - l + 1, h: b - t + 1 };
}

let k = 0;
for (let ry = 0; ry < rows; ry++) {
  for (let cx = 0; cx < cols; cx++) {
    const sx = Math.round(cx * cw + cw * inset), sy = Math.round(ry * ch + ch * inset);
    const sw = Math.round(cw * (1 - 2 * inset)), sh = Math.round(ch * (1 - 2 * inset));
    const tile = createCanvas(sw, sh);
    const tctx = tile.getContext('2d');
    tctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const bx = trimBox(tctx, sw, sh);
    const pad = square ? Math.round(Math.max(bx.w, bx.h) * 0.04) : 0;
    let ow = bx.w + pad * 2, oh = bx.h + pad * 2;
    if (square) ow = oh = Math.max(ow, oh);
    const out = createCanvas(ow, oh);
    const octx = out.getContext('2d');
    octx.fillStyle = '#fff';
    octx.fillRect(0, 0, ow, oh);
    octx.drawImage(tile, bx.x, bx.y, bx.w, bx.h, Math.round((ow - bx.w) / 2), Math.round((oh - bx.h) / 2), bx.w, bx.h);
    const name = (names[k] || String(k + 1).padStart(2, '0')).replace(/[\\/:*?"<>|]/g, '_');
    const file = path.join(outDir, `${name}.png`);
    fs.writeFileSync(file, out.toBuffer('image/png'));
    console.log(`✓ ${file}（${ow}×${oh}）`);
    k++;
  }
}

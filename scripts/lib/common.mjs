// 共用工具：找字型、畫「字＋注音」圖、田字格圖、亂數、HTML 轉 PDF
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SKILL_ROOT = path.resolve(HERE, '..', '..');

// ---------- 字型 ----------
// 依序找：skill 的 assets/fonts → Windows 使用者字型 → Windows 系統字型 → macOS → Linux
function fontDirs() {
  const dirs = [path.join(SKILL_ROOT, 'assets', 'fonts')];
  if (process.env.LOCALAPPDATA) dirs.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts'));
  if (process.env.WINDIR) dirs.push(path.join(process.env.WINDIR, 'Fonts'));
  dirs.push(path.join(os.homedir(), 'Library', 'Fonts'), '/Library/Fonts', path.join(os.homedir(), '.fonts'), path.join(os.homedir(), '.local', 'share', 'fonts'), '/usr/share/fonts/truetype');
  return dirs;
}

export function findFont(fileName) {
  for (const d of fontDirs()) {
    const p = path.join(d, fileName);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const FONT_HELP = {
  'BpmfIansui-Regular.ttf': '注音芫荽 Bpmf Iansui：https://fonts.google.com/specimen/Bpmf+Iansui',
  'Iansui-Regular.ttf': '芫荽 Iansui：https://fonts.google.com/specimen/Iansui',
};

export function requireFont(fileName) {
  const p = findFont(fileName);
  if (!p) {
    throw new Error(`找不到字型 ${fileName}。請安裝 ${FONT_HELP[fileName] || fileName}，或把 ttf 放進 ${path.join(SKILL_ROOT, 'assets', 'fonts')}`);
  }
  return p;
}

let bpmfRegistered = false;
function ensureBpmf() {
  if (bpmfRegistered) return;
  GlobalFonts.registerFromPath(requireFont('BpmfIansui-Regular.ttf'), 'Bpmf Iansui');
  bpmfRegistered = true;
}

// 字＋直式注音（注音芫荽字型內建）畫成 PNG，Word 沒裝這個字型也看得到注音
// vs：破音字第幾個讀音（0＝預設；1 起用 Unicode 異體字選擇器 U+E01E0＋vs）
export function bpmfGlyphPng(text, { color = '#92400e', px = 120, vs = 0 } = {}) {
  ensureBpmf();
  const t = vs ? text + String.fromCodePoint(0xE01E0 + vs) : text;
  const probe = createCanvas(10, 10).getContext('2d');
  probe.font = `${px}px "Bpmf Iansui"`;
  const width = Math.ceil(probe.measureText(t).width) + 16;
  const height = Math.ceil(px * 1.25);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.font = `${px}px "Bpmf Iansui"`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(t, 8, height / 2);
  return { data: canvas.toBuffer('image/png'), w: width, h: height };
}

// 生字格：左邊正方形田字格（虛線十字）＋右邊注音格，135×100
export function tianGridPng() {
  const canvas = createCanvas(135, 100);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 135, 100);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 131, 96);
  ctx.beginPath(); ctx.moveTo(100, 0); ctx.lineTo(100, 100); ctx.stroke();
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 50); ctx.lineTo(100, 50);
  ctx.moveTo(50, 0); ctx.lineTo(50, 100);
  ctx.stroke();
  return canvas.toBuffer('image/png');
}

// ---------- 亂數（固定種子：同一份資料每次排出來都一樣） ----------
export const mulberry32 = (a) => () => {
  a |= 0; a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export function seededShuffle(arr, seed) {
  const rnd = mulberry32(seed);
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function seedOf(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// 選擇題答案代號平均分配：n 題 → 位置 0..k-1 輪流，再打亂，避免連續三題同代號
export function balancedSlots(n, k, seed) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const slots = seededShuffle(Array.from({ length: n }, (_, i) => i % k), seed + attempt);
    let ok = true;
    for (let i = 2; i < n; i++) if (slots[i] === slots[i - 1] && slots[i] === slots[i - 2]) ok = false;
    for (let i = 3; i < n && ok; i++) if (slots[i] === slots[i - 2] && slots[i - 1] === slots[i - 3] && slots[i] !== slots[i - 1]) ok = false;
    if (ok) return slots;
  }
  return seededShuffle(Array.from({ length: n }, (_, i) => i % k), seed);
}

// 正確答案不能是「唯一最長」的選項
export const charLen = (s) => Array.from(String(s ?? '')).length;
export function correctIsUniqueLongest(options, answerIndex) {
  const L = options.map(charLen);
  const max = Math.max(...L);
  return L[answerIndex] === max && L.filter((x) => x === max).length === 1;
}

// ---------- 檔案 ----------
export function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}
export function resolveFrom(baseFile, p) {
  if (!p) return null;
  return path.isAbsolute(p) ? p : path.resolve(path.dirname(baseFile), p);
}
export const safeName = (s) => String(s).replace(/[\\/:*?"<>|]/g, '_');

export function imageSize(buf) {
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: 'png' };
  // JPEG：找 SOF 標記
  if (buf[0] === 0xFF && buf[1] === 0xD8) {
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xFF) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), type: 'jpg' };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return { w: 1, h: 1, type: 'png' };
}

// ---------- HTML → PDF（Chrome 或 Edge 無頭模式） ----------
export function findBrowser() {
  const c = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const hit = c.find((p) => fs.existsSync(p));
  if (!hit) throw new Error('找不到 Chrome 或 Edge，請設定環境變數 CHROME_PATH 指向瀏覽器執行檔。');
  return hit;
}

function headless(args) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'prep-pack-'));
  try {
    execFileSync(findBrowser(), ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--virtual-time-budget=8000', ...args], { stdio: 'pipe', timeout: 120000 });
  } finally {
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}

export function htmlToPdf(htmlFile, pdfFile) {
  headless(['--no-pdf-header-footer', `--print-to-pdf=${path.resolve(pdfFile)}`, pathToFileURL(path.resolve(htmlFile)).href]);
  if (!fs.existsSync(pdfFile)) throw new Error('PDF 沒有產生：' + pdfFile);
}

export function htmlToPng(htmlFile, pngFile, width, height) {
  headless([`--window-size=${width},${height}`, '--hide-scrollbars', '--force-device-scale-factor=2', `--screenshot=${path.resolve(pngFile)}`, pathToFileURL(path.resolve(htmlFile)).href]);
  if (!fs.existsSync(pngFile)) throw new Error('PNG 沒有產生：' + pngFile);
}

// SVG 插圖（AI 用 emoji＋SVG 畫的）→ 同名 PNG，Word 才能放；已轉過且比 SVG 新就直接用
export function ensureRaster(p) {
  if (!p || !/\.svg$/i.test(p) || !fs.existsSync(p)) return p;
  const png = p.replace(/\.svg$/i, '.png');
  if (fs.existsSync(png) && fs.statSync(png).mtimeMs >= fs.statSync(p).mtimeMs) return png;
  const svg = fs.readFileSync(p, 'utf8');
  const vb = svg.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  const w = Math.round(Number(vb?.[1] || svg.match(/\swidth\s*=\s*["']([\d.]+)/i)?.[1] || 512));
  const h = Math.round(Number(vb?.[2] || svg.match(/\sheight\s*=\s*["']([\d.]+)/i)?.[1] || 512));
  const html = p.replace(/\.svg$/i, '.__render.html');
  fs.writeFileSync(html, `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:#fff}img{display:block;width:${w}px;height:${h}px}</style></head><body><img src="${pathToFileURL(p).href}"></body></html>`, 'utf8');
  try { htmlToPng(html, png, w, h); } finally { fs.rmSync(html, { force: true }); }
  return png;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fontUrl = (file) => pathToFileURL(requireFont(file)).href;

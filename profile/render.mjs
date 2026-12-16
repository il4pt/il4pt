// Draws every profile card (light + dark) into profile/cards/ and writes README.md.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as si from 'simple-icons';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const require = createRequire(import.meta.url);
const config = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));

// ---------- theme ----------
const THEMES = {
  light: { bg: '#F7F3FC', border: '#DFD3EF', text: '#160B22', sub: '#6E5E82', sq: ['#ECE3F5', '#D8C4F7', '#B18AF0', '#8B2FE6', '#5A0BA8'] },
  dark: { bg: '#0F0A16', border: '#251A32', text: '#F5F0FC', sub: '#A493BA', sq: ['#1A1124', '#3B1466', '#6420A8', '#8B2FE6', '#B68CFF'] },
};
const T = 12; // loop length in seconds
const FULL = 1280, HALF = 630;

// ---------- data ----------
let data, sample = false;
try {
  data = JSON.parse(await readFile(path.join(here, 'data', 'github.json'), 'utf8'));
} catch {
  sample = true;
  data = sampleData();
}

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function sampleData() {
  const r = rng(42), days = [];
  const end = new Date(); end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end); start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay());
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const v = r();
    days.push({ date: d.toISOString().slice(0, 10), count: v < 0.45 ? 0 : Math.floor(v * v * 14) });
  }
  return {
    stats: { commits: 312, prs: 18, issues: 9, stars: 24, repos: 6, followers: 12 },
    totalContributions: days.reduce((a, d) => a + d.count, 0),
    days,
    languages: [{ name: 'Python', size: 97868 }, { name: 'JavaScript', size: 21000 }, { name: 'Lua', size: 12000 }, { name: 'Shell', size: 3883 }],
  };
}

// ---------- helpers ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = n => Math.round(n * 100) / 100;
const fmt = n => n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n);
const charW = size => size * 0.6;
const delay = d => `style="animation-delay:${r2(d)}s"`;

function text(x, y, str, { size = 16, fill, weight = 400, anchor = 'start', cls = 'p', d = 0, extra = '' } = {}) {
  return `<text x="${r2(x)}" y="${r2(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" class="${cls}" ${delay(d)} ${extra}>${esc(str)}</text>`;
}

function wrap(str, max) {
  const out = []; let line = '';
  for (const w of str.split(/\s+/)) {
    if ((line + ' ' + w).trim().length > max) { if (line) out.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

const fontFiles = {
  400: require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'),
  700: require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'),
};
const fontBufs = { 400: await readFile(fontFiles[400]), 700: await readFile(fontFiles[700]) };

async function fontCss(body) {
  const chars = new Set(' ');
  for (const m of body.matchAll(/<text[^>]*>([^<]*)<\/text>/g)) for (const c of m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')) chars.add(c);
  const s = [...chars].join('');
  let css = '';
  for (const w of [400, 700]) {
    const sub = await subsetFont(fontBufs[w], s, { targetFormat: 'woff2' });
    css += `@font-face{font-family:'JBM';font-weight:${w};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
  }
  return css;
}

const ANIM = `
text{font-family:'JBM',ui-monospace,monospace}
.p,.f,.dr,.rn,.fd{transform-box:fill-box;transform-origin:center;animation-duration:${T}s;animation-iteration-count:infinite;animation-fill-mode:backwards;animation-timing-function:cubic-bezier(.2,.8,.2,1)}
.p{animation-name:pop}.f{animation-name:flip}.dr{animation-name:drop}.fd{animation-name:fade}
.rn{animation-name:rnd;opacity:0}
.ln{animation:draw ${T}s ease-out infinite backwards;stroke-dasharray:1;stroke-dashoffset:0}
.sw{animation:sweep ${T}s ease-in-out infinite backwards;opacity:0}
@keyframes pop{0%{opacity:0;transform:scale(.2)}4%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}91%,100%{opacity:0;transform:scale(.2)}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}5%{opacity:1;transform:scaleX(1)}86%{opacity:1;transform:scaleX(1)}91%,100%{opacity:0;transform:scaleX(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-70px)}5%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}91%,100%{opacity:0;transform:translateY(0)}}
@keyframes fade{0%{opacity:0}5%{opacity:1}86%{opacity:1}91%,100%{opacity:0}}
@keyframes rnd{0%{opacity:0}3%{opacity:1}22%{opacity:1}30%,100%{opacity:0}}
@keyframes draw{0%{stroke-dashoffset:1;opacity:1}18%{stroke-dashoffset:0;opacity:1}86%{stroke-dashoffset:0;opacity:1}91%,100%{stroke-dashoffset:0;opacity:0}}
@keyframes sweep{0%,26%{opacity:0;transform:translateX(-400px)}30%{opacity:1}44%{opacity:1;transform:translateX(900px)}46%,100%{opacity:0;transform:translateX(900px)}}
@media (prefers-reduced-motion:reduce){.p,.f,.dr,.fd,.ln{animation:none!important}.rn,.sw{animation:none!important;opacity:0}}`;

async function card(w, h, th, body, { title, label = false, alt } = {}) {
  let head = '';
  if (title) head += text(32, 46, title, { size: 15, fill: th.sub, cls: 'fd' });
  if (label) {
    const lw = 110;
    head += `<g class="fd"><rect x="${w - lw - 24}" y="26" width="${lw}" height="26" rx="6" fill="none" stroke="${th.sq[3]}" stroke-width="1.5"/>${text(w - 24 - lw / 2, 44, 'Sample data', { size: 13, fill: th.sq[3], anchor: 'middle', cls: '' })}</g>`;
  }
  const inner = head + body;
  const css = await fontCss(inner);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${esc(alt ?? title ?? '')}</title><style>${css}${ANIM}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${th.bg}" stroke="${th.border}" stroke-width="2"/>${inner}</svg>`;
}

function sq(x, y, s, fill, cls, d, rx = 3) {
  return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(s)}" height="${r2(s)}" rx="${rx}" fill="${fill}" class="${cls}" ${delay(d)}/>`;
}

function icon(slug, x, y, size, fill) {
  const ic = slug && si['si' + slug[0].toUpperCase() + slug.slice(1)];
  const k = size / 24;
  if (ic) return `<path transform="translate(${r2(x)} ${r2(y)}) scale(${r2(k)})" d="${ic.path}" fill="${fill}"/>`;
  // simple line icon: a terminal window with a prompt
  return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${r2(k)})" fill="none" stroke="${fill}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 10l3 2-3 2M12 15h5"/></g>`;
}

// ---------- 5x7 pixel font ----------
const GLYPHS = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14],
  4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12], ' ': [0, 0, 0, 0, 0, 0, 0], '-': [0, 0, 0, 31, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12],
};

// ---------- logo grid ----------
const LOGO_COLS = 52, LOGO_ROWS = 24;
async function logoLevels() {
  const file = path.join(here, config.logo || 'logo.png');
  const trimmed = await sharp(file).trim().toBuffer();
  const { data: px } = await sharp(trimmed)
    .resize(LOGO_COLS - 4, LOGO_ROWS - 4, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .extend({ top: 2, bottom: 2, left: 2, right: 2, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const lv = [];
  for (let i = 0; i < LOGO_COLS * LOGO_ROWS; i++) {
    const a = px[i * 4 + 3] / 255;
    lv.push(a < 0.1 ? 0 : a < 0.35 ? 2 : a < 0.7 ? 3 : 4);
  }
  return lv;
}
const LOGO = await logoLevels();

// ---------- cards ----------
async function header(th) {
  const w = FULL, h = 360;
  let b = aurora(th, w, h, 'hd', th === THEMES.dark);
  // logo
  const cell = 11, gx = 36, gy = (h - LOGO_ROWS * cell) / 2;
  const r = rng(7);
  for (let y = 0; y < LOGO_ROWS; y++) for (let x = 0; x < LOGO_COLS; x++) {
    const lv = LOGO[y * LOGO_COLS + x];
    b += sq(gx + x * cell, gy + y * cell, cell - 2, th.sq[lv], 'p', x * 0.035 + r() * 0.25, 2);
  }
  // name
  const name = (config.name || config.username).toUpperCase().slice(0, 8);
  const cols = name.length * 6 - 1 + 6, rows = 11;
  const areaX = 640, areaW = FULL - areaX - 36;
  const c = Math.min(22, Math.floor(areaW / cols));
  const nx = areaX + (areaW - cols * c) / 2, ny = 50;
  const lit = new Set();
  [...name].forEach((ch, i) => (GLYPHS[ch] || GLYPHS[' ']).forEach((row, ry) => {
    for (let rx = 0; rx < 5; rx++) if (row & (16 >> rx)) lit.add(`${3 + i * 6 + rx},${2 + ry}`);
  }));
  const rr = rng(11);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    b += sq(nx + x * c, ny + y * c, c - 3, th.sq[0], '', 0, 3);
    const v = rr();
    const lvl = 1 + Math.floor(rr() * 3.99);
    if (v > 0.45) b += sq(nx + x * c, ny + y * c, c - 3, th.sq[lvl], 'rn', x * 0.02 + rr() * 0.3, 3);
    if (lit.has(`${x},${y}`)) b += sq(nx + x * c, ny + y * c, c - 3, th.sq[4], 'p', 2.9 + x * 0.06, 3);
  }
  b += `<defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="nc"><rect x="${nx}" y="${ny}" width="${cols * c}" height="${rows * c}" rx="4"/></clipPath></defs>`;
  b += `<g clip-path="url(#nc)"><rect x="${nx}" y="${ny}" width="160" height="${rows * c}" fill="url(#sw)" class="sw" style="animation-delay:0s"/></g>`;
  const ty = ny + rows * c + 48;
  b += text(nx, ty, config.role, { size: 22, fill: th.text, weight: 700, cls: 'fd', d: 3.4 });
  if (config.location) b += text(nx, ty + 34, config.location, { size: 17, fill: th.sub, cls: 'fd', d: 3.6 });
  else b += text(nx, ty + 34, '@' + config.username, { size: 17, fill: th.sub, cls: 'fd', d: 3.6 });
  return card(w, h, th, b, { alt: `${config.name}: ${config.role}` });
}

async function about(th) {
  const items = config.about.slice(0, 6);
  const rowH = 54, top = 92, w = FULL, h = top + items.length * rowH + 12;
  let b = '';
  const x0 = 56;
  b += `<path d="M${x0} ${top - 8} V${top + (items.length - 1) * rowH}" stroke="${th.sq[2]}" stroke-width="3" fill="none" pathLength="1" class="ln" style="animation-delay:.2s"/>`;
  items.forEach((it, i) => {
    const y = top + i * rowH, d = 0.4 + i * 0.45;
    const hash = createHash('sha1').update(it.message).digest('hex').slice(0, 7);
    b += sq(x0 - 9, y - 9, 18, i === 0 ? th.sq[4] : th.sq[3], 'p', d, 4);
    let x = x0 + 34;
    b += text(x, y + 6, hash, { size: 18, fill: th.sq[3], cls: 'fd', d });
    x += charW(18) * 8;
    if (i === 0) { b += text(x, y + 6, '(HEAD -> main)', { size: 18, fill: th.sq[4], weight: 700, cls: 'fd', d }); x += charW(18) * 15; }
    const maxChars = Math.floor((w - 230 - x) / charW(18));
    const msg = it.message.length > maxChars ? it.message.slice(0, maxChars - 1) + '…' : it.message;
    b += text(x, y + 6, msg, { size: 18, fill: th.text, cls: 'fd', d });
    b += text(w - 40, y + 6, it.date, { size: 16, fill: th.sub, anchor: 'end', cls: 'fd', d });
  });
  return card(w, h, th, b, { title: `~/${config.username} $ git log --graph --oneline`, alt: 'About me as a git log: ' + items.map(i => i.message).join('; ') });
}

// Aurora glow: six radial-gradient blobs along the bottom edge, each floating on its own loop
// (slow / medium / fast / diagonal / wave / pulse). Self-contained: returns markup with its own <style>.
function aurora(th, w, h, id, dark) {
  const k = w / 860, kh = Math.min(h / 168, 1.6), a = dark ? 1 : 0.55;
  const cols = [
    [[128, 40, 230, 0.68], [96, 24, 190, 0.30]],
    [[90, 60, 255, 0.55], [70, 45, 215, 0.22]],
    [[150, 90, 255, 0.42], [120, 70, 225, 0.16]],
    [[190, 140, 255, 0.32]],
    [[110, 30, 210, 0.42]],
    [[140, 90, 255, 0.35]],
  ];
  const rgba = ([r, g, b, o], m = 1) => `rgba(${r},${g},${b},${r2(o * a * m)})`;
  const grads = cols.map((c, i) => {
    const [c0, c1] = c;
    return `<radialGradient id="${id}g${i}" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${rgba(c0)}"/>` +
      (c1 ? `<stop offset="45%" stop-color="${rgba(c1)}"/>` : '') +
      `<stop offset="70%" stop-color="${rgba(c1 || c0, 0)}"/></radialGradient>`;
  }).join('');
  const blobs = [
    [170, 168, 260, 170], [320, 178, 220, 140], [460, 178, 190, 130],
    [590, 188, 160, 110], [750, 188, 140, 100], [420, 138, 100, 80],
  ];
  const els = blobs.map(([cx, cy, rx, ry], i) =>
    `<ellipse class="${id}e${i}" cx="${r2(cx * k)}" cy="${r2(h - (168 - cy) * kh)}" rx="${r2(rx * k)}" ry="${r2(ry * kh)}" fill="url(#${id}g${i})"/>`).join('');
  const px = n => r2(n * k) + 'px';
  const css = `<style>
@keyframes ${id}s{0%,100%{transform:translateX(0);opacity:.8}50%{transform:translateX(${px(350)});opacity:1}}
@keyframes ${id}m{0%,100%{transform:translateX(0);opacity:.7}50%{transform:translateX(${px(-250)});opacity:1}}
@keyframes ${id}f{0%,100%{transform:translateX(0);opacity:.9}50%{transform:translateX(${px(200)});opacity:.6}}
@keyframes ${id}d{0%,100%{transform:translate(0,0);opacity:.75}50%{transform:translate(${px(120)},${r2(30 * kh)}px);opacity:1}}
@keyframes ${id}w{0%,100%{transform:translateX(0);opacity:.65}33%{transform:translateX(${px(-160)});opacity:.9}66%{transform:translateX(${px(80)});opacity:1}}
@keyframes ${id}p{0%,100%{transform:scale(1);opacity:.8}50%{transform:scale(1.3);opacity:.4}}
.${id}e0{animation:${id}s 9s ease-in-out infinite}.${id}e1{animation:${id}m 12s ease-in-out infinite}
.${id}e2{animation:${id}f 8s ease-in-out infinite}.${id}e3{animation:${id}d 11s ease-in-out infinite reverse}
.${id}e4{animation:${id}w 14s ease-in-out infinite reverse}.${id}e5{transform-box:fill-box;transform-origin:center;animation:${id}p 6s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){[class^="${id}e"]{animation:none!important}}
</style>`;
  return `<defs>${grads}<clipPath id="${id}c"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="13"/></clipPath></defs>${css}<g clip-path="url(#${id}c)">${els}</g>`;
}

function stackIcon(name) {
  return config.stack.find(s => s.name.toLowerCase() === name.toLowerCase())?.icon || '';
}

async function stack(th) {
  const groups = Object.entries(config.techStack || { stack: config.stack.map(s => s.name) });
  const w = FULL, rowH = 58, top = 84, h = top + groups.length * rowH + 34;
  const dark = th === THEMES.dark;
  let b = aurora(th, w, h, 'ts', dark);
  b += text(40, 52, 'TECH STACK', { size: 13, fill: th.sub, weight: 700, cls: 'fd', d: 0, extra: 'letter-spacing="4"' });
  let k = 0;
  groups.forEach(([label, items], gi) => {
    const y = top + gi * rowH;
    b += text(40, y + 23, label.toUpperCase(), { size: 12, fill: th.sq[3], weight: 700, cls: 'fd', d: 0.1 + gi * 0.15, extra: 'letter-spacing="2.5"' });
    let x = 250;
    for (const name of items) {
      const slug = stackIcon(name);
      const cw = 16 + 18 + 9 + charW(15) * name.length + 16;
      if (x + cw > w - 32) break;
      const ic = slug ? icon(slug, x + 16, y + 9, 18, th.sq[3]) : `<rect x="${r2(x + 19)}" y="${y + 12}" width="12" height="12" rx="3" fill="${th.sq[3]}"/>`;
      b += `<g class="p" ${delay(0.3 + k++ * 0.09)}><rect x="${r2(x)}" y="${y}" width="${r2(cw)}" height="36" rx="9" fill="${th.bg}" fill-opacity="0.75" stroke="${th.border}" stroke-width="1.5"/>${ic}${text(x + 43, y + 23, name, { size: 15, fill: th.text, weight: 700, cls: '' })}</g>`;
      x += cw + 10;
    }
  });
  return card(w, h, th, b, { alt: 'Tech stack: ' + groups.map(([l, i]) => `${l}: ${i.join(', ')}`).join('; ') });
}

async function stats(th) {
  const s = data.stats;
  const list = [s.contributions != null ? ['contribs', s.contributions] : ['commits', s.commits], ['PRs', s.prs], ['issues', s.issues], ['stars', s.stars], ['repos', s.repos]];
  const w = HALF, h = 400, base = 330, bw = 70, bh = 18, gap = 4;
  const max = Math.max(...list.map(l => l[1]), 1);
  let b = '';
  list.forEach(([label, n], i) => {
    const blocks = Math.max(1, Math.round((Math.log10(n + 1) / Math.log10(max + 1)) * 10));
    const x = 40 + i * ((w - 80 - bw) / 4);
    for (let k = 0; k < blocks; k++) {
      const lv = 1 + Math.min(3, Math.floor((k / 10) * 4));
      b += `<rect x="${r2(x)}" y="${base - (k + 1) * (bh + gap)}" width="${bw}" height="${bh}" rx="3" fill="${th.sq[lv]}" class="dr" ${delay(0.2 + i * 0.3 + k * 0.08)}/>`;
    }
    const topY = base - blocks * (bh + gap) - 12;
    b += text(x + bw / 2, topY, fmt(n), { size: 22, fill: th.text, weight: 700, anchor: 'middle', cls: 'fd', d: 0.3 + i * 0.3 + blocks * 0.08 });
    b += text(x + bw / 2, base + 30, label, { size: 15, fill: th.sub, anchor: 'middle', cls: 'fd', d: 0.2 });
  });
  return card(w, h, th, b, { title: 'stats', label: sample, alt: `Stats: ${list[0][1]} ${list[0][0] === 'contribs' ? 'contributions' : 'commits'}, ${s.prs} pull requests, ${s.issues} issues, ${s.stars} stars, ${s.repos} repos` });
}

function percents(langs) {
  const top = langs.slice(0, 4), rest = langs.slice(4).reduce((a, l) => a + l.size, 0);
  const list = rest > 0 ? [...top, { name: 'Other', size: rest }] : top;
  const total = list.reduce((a, l) => a + l.size, 0) || 1;
  const raw = list.map(l => (l.size / total) * 100);
  const fl = raw.map(Math.floor);
  let left = 100 - fl.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
  return list.map((l, i) => ({ name: l.name, pct: fl[i] })).filter(l => l.pct > 0);
}

async function languages(th) {
  const w = HALF, h = 400;
  const list = percents(data.languages.length ? data.languages : [{ name: 'None yet', size: 1 }]);
  const colors = [th.sq[4], th.sq[3], th.sq[2], th.sq[1], th.sub];
  const cells = [];
  list.forEach((l, i) => { for (let k = 0; k < l.pct; k++) cells.push(colors[i]); });
  let b = '';
  const c = 26, gx = 40, gy = 78;
  cells.forEach((col, i) => { b += sq(gx + (i % 10) * c, gy + Math.floor(i / 10) * c, c - 4, col, 'p', 0.2 + i * 0.03, 3); });
  list.forEach((l, i) => {
    const y = gy + 20 + i * 44, x = 340, d = 0.4 + i * 0.3;
    b += sq(x, y - 15, 18, colors[i], 'p', d, 3);
    b += text(x + 30, y, l.name, { size: 17, fill: th.text, cls: 'fd', d });
    b += text(w - 36, y, l.pct + '%', { size: 17, fill: th.sub, weight: 700, anchor: 'end', cls: 'fd', d });
  });
  return card(w, h, th, b, { title: 'languages', label: sample, alt: 'Languages: ' + list.map(l => `${l.name} ${l.pct}%`).join(', ') });
}

function streaks(days) {
  let longest = { len: 0, start: null, end: null }, run = 0, runStart = null;
  days.forEach(d => {
    if (d.count > 0) { if (!run) runStart = d.date; run++; if (run > longest.len) longest = { len: run, start: runStart, end: d.date }; }
    else run = 0;
  });
  // current streak: today may still be empty, so count back from yesterday in that case
  let cur = 0, i = days.length - 1, curEnd = null, curStart = null;
  if (i >= 0 && days[i].count === 0) i--;
  for (; i >= 0 && days[i].count > 0; i--) { cur++; curStart = days[i].date; curEnd ??= days[i].date; }
  return { longest, current: { len: cur, start: curStart, end: curEnd } };
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sd = s => { if (!s) return '—'; const d = new Date(s + 'T00:00:00Z'); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };

async function streak(th) {
  const w = FULL, h = 300;
  const days = data.days.slice(-371);
  const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  const max = Math.max(...days.map(d => d.count), 1);
  const { longest, current } = streaks(days);
  const inLongest = new Set();
  if (longest.len) { let on = false; for (const d of days) { if (d.date === longest.start) on = true; if (on) inLongest.add(d.date); if (d.date === longest.end) break; } }
  const c = 16, gx = 40, gy = 96;
  let b = '', lastMonth = -1, k = 0;
  const step = Math.min(0.09, 3 / Math.max(longest.len, 1));
  days.forEach((d, idx) => {
    const pos = idx + firstDow, col = Math.floor(pos / 7), row = pos % 7;
    const lv = d.count === 0 ? 0 : Math.min(4, Math.ceil((d.count / max) * 4));
    const x = gx + col * c, y = gy + row * c;
    b += sq(x, y, c - 3, th.sq[lv], 'p', col * 0.025, 2);
    const m = new Date(d.date + 'T00:00:00Z').getUTCMonth();
    if (row === 0 && m !== lastMonth) { if (col < 52) b += text(x, gy - 12, MONTHS[m], { size: 12, fill: th.sub, cls: 'fd', d: 0.1 }); lastMonth = m; }
    if (inLongest.has(d.date)) b += `<rect x="${x - 1}" y="${y - 1}" width="${c - 1}" height="${c - 1}" rx="3" fill="${th.sq[4]}" stroke="${th.text}" stroke-width="1.2" class="p" ${delay(2 + k++ * step)}/>`;
  });
  const px = gx + 54 * c + 40;
  b += text(px, 110, fmt(data.totalContributions), { size: 40, fill: th.text, weight: 700, cls: 'fd', d: 0.6 });
  b += text(px, 136, 'contributions in the last year', { size: 14, fill: th.sub, cls: 'fd', d: 0.6 });
  b += text(px, 186, `${current.len} day${current.len === 1 ? '' : 's'}`, { size: 22, fill: th.text, weight: 700, cls: 'fd', d: 0.9 });
  b += text(px, 208, `current streak · ${current.len ? sd(current.start) + ' – ' + sd(current.end) : 'start one today'}`, { size: 13, fill: th.sub, cls: 'fd', d: 0.9 });
  b += text(px, 250, `${longest.len} day${longest.len === 1 ? '' : 's'}`, { size: 22, fill: th.sq[4], weight: 700, cls: 'fd', d: 2 });
  b += text(px, 272, `longest streak · ${longest.len ? sd(longest.start) + ' – ' + sd(longest.end) : '—'}`, { size: 13, fill: th.sub, cls: 'fd', d: 2 });
  return card(w, h, th, b, { title: 'streak', label: sample, alt: `Streak: ${data.totalContributions} contributions in the last year, current streak ${current.len} days, longest streak ${longest.len} days` });
}

async function projectsHead(th) {
  let b = '';
  for (let i = 0; i < 6; i++) b += sq(FULL - 56 - i * 22, 40, 16, th.sq[4 - Math.min(i, 4)] ?? th.sq[1], 'p', 0.1 + i * 0.1, 3);
  b += text(32, 70, 'projects', { size: 28, fill: th.text, weight: 700, cls: 'fd', d: 0.1 });
  b += text(220, 70, `~/${config.username}/repos`, { size: 16, fill: th.sub, cls: 'fd', d: 0.3 });
  return card(FULL, 110, th, b, { alt: 'Projects' });
}

async function project(th, p, w) {
  const h = 226;
  let b = '';
  b += text(32, 58, p.name, { size: 26, fill: th.text, weight: 700, cls: 'fd', d: 0.2 });
  b += sq(w - 52, 34, 20, th.sq[4], 'p', 0.1, 4) + sq(w - 78, 34, 20, th.sq[3], 'p', 0.2, 4) + sq(w - 104, 34, 20, th.sq[2], 'p', 0.3, 4);
  wrap(p.description, Math.floor((w - 64) / charW(16))).slice(0, 3).forEach((l, i) => {
    b += text(32, 96 + i * 24, l, { size: 16, fill: th.sub, cls: 'fd', d: 0.4 + i * 0.1 });
  });
  let x = 32;
  b += sq(x, 184, 14, th.sq[3], 'p', 0.8, 3);
  b += text(x + 22, 196, p.language, { size: 15, fill: th.text, cls: 'fd', d: 0.8 });
  x += 22 + charW(15) * p.language.length + 24;
  (p.tags || []).slice(0, 3).forEach((t, i) => {
    const tw = charW(13) * t.length + 20;
    b += `<g class="p" ${delay(1 + i * 0.15)}><rect x="${r2(x)}" y="177" width="${r2(tw)}" height="26" rx="13" fill="${th.sq[0]}" stroke="${th.border}"/>${text(x + tw / 2, 195, t, { size: 13, fill: th.sq[3], anchor: 'middle', cls: '' })}</g>`;
    x += tw + 10;
  });
  return card(w, h, th, b, { alt: `${p.name}: ${p.description}` });
}

const LINE_ICONS = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
  box: '<path d="M12 2.8l8 4.4v9.6l-8 4.4-8-4.4V7.2z"/><path d="M4 7.2l8 4.4 8-4.4M12 11.6v9.6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6l8.5 7 8.5-7"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7.2v.1M12 17v-6.5M12 13.5c0-1.8 1-3 2.5-3s2.5 1 2.5 3V17"/>',
};
const LINKS = {
  github: { label: 'GitHub', icon: 'github', href: v => v },
  website: { label: 'Website', line: 'globe', href: v => v },
  hyperbox: { label: 'HyperBox', line: 'box', href: v => v },
  instagram: { label: 'Instagram', icon: 'instagram', href: v => v },
  linkedin: { label: 'LinkedIn', line: 'linkedin', href: v => v },
  email: { label: 'Email', line: 'mail', href: v => 'mailto:' + v },
};
const PILL_H = 48;
const pillW = key => Math.round(22 + 22 + 10 + charW(16) * LINKS[key].label.length + 24);

// Animated pill button: a gradient border that flows around it, a soft pulsing glow and a hover-free shine.
async function linkBtn(th, key) {
  const L = LINKS[key], w = pillW(key), h = PILL_H, r = h / 2;
  const dark = th === THEMES.dark;
  const ic = L.icon
    ? icon(L.icon, 22, (h - 22) / 2, 22, th.text)
    : `<g transform="translate(22 ${(h - 22) / 2}) scale(${r2(22 / 24)})" fill="none" stroke="${th.text}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LINE_ICONS[L.line]}</g>`;
  const body =
    `<defs>
      <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="0" spreadMethod="repeat">
        <stop offset="0" stop-color="${th.sq[4]}"/><stop offset=".33" stop-color="${th.sq[2]}"/><stop offset=".66" stop-color="${th.sq[3]}"/><stop offset="1" stop-color="${th.sq[4]}"/>
      </linearGradient>
      <linearGradient id="sh" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${dark ? 0.16 : 0.4}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="ring"><rect x="0" y="0" width="${w}" height="${h}" rx="${r}" fill="#fff"/><rect x="2.5" y="2.5" width="${w - 5}" height="${h - 5}" rx="${r - 2.5}" fill="#000"/></mask>
      <clipPath id="in"><rect x="2.5" y="2.5" width="${w - 5}" height="${h - 5}" rx="${r - 2.5}"/></clipPath>
    </defs>
    <rect x="2.5" y="2.5" width="${w - 5}" height="${h - 5}" rx="${r - 2.5}" fill="${dark ? '#0B0712' : th.bg}"/>
    <g clip-path="url(#in)"><rect x="0" y="0" width="${w}" height="${h}" fill="${th.sq[3]}" class="gl"/><rect x="${-w}" y="0" width="${w * 0.6}" height="${h}" fill="url(#sh)" class="sh"/></g>
    <g mask="url(#ring)"><rect x="${-w}" y="0" width="${w * 3}" height="${h}" fill="url(#g)" class="fl"/></g>
    ${ic}
    <text x="54" y="${h / 2 + 5.5}" font-size="16" font-weight="700" fill="${th.text}">${esc(L.label)}</text>`;
  const css = await fontCss(body.replace(/<text([^>]*)>/, '<text$1>'));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${esc(L.label)}</title><style>${css}
text{font-family:'JBM',ui-monospace,monospace}
.fl{animation:fl 3s linear infinite}.gl{opacity:.08;animation:gl 3s ease-in-out infinite alternate}.sh{animation:sh 4.5s ease-in-out infinite}
@keyframes fl{to{transform:translateX(${w}px)}}
@keyframes gl{from{opacity:.05}to{opacity:${dark ? 0.2 : 0.14}}}
@keyframes sh{0%,55%{transform:translateX(0)}100%{transform:translateX(${w * 2.6}px)}}
@media (prefers-reduced-motion:reduce){.fl,.gl,.sh{animation:none!important}}
</style>${body}</svg>`;
}

async function footer(th) {
  const w = FULL, h = 200, n = 40, c = (w - 64) / n;
  let b = aurora(th, w, h, 'ft', th === THEMES.dark);
  b += text(32, 58, `$ git push origin main`, { size: 20, fill: th.text, weight: 700, cls: 'fd', d: 0.1 });
  for (let i = 0; i < n; i++) b += sq(32 + i * c, 84, c - 5, th.sq[Math.min(4, 1 + Math.floor(i / 10))], 'p', 0.6 + i * 0.06, 3);
  b += text(32, 150, `Writing objects: 100% (${n}/${n}), done.`, { size: 15, fill: th.sub, cls: 'fd', d: 3.1 });
  b += text(32, 178, 'Everything up-to-date', { size: 17, fill: th.sq[4], weight: 700, cls: 'fd', d: 3.4 });
  return card(w, h, th, b, { alt: 'git push origin main: Everything up-to-date' });
}

// ---------- write ----------
// File names carry a short content hash, so GitHub's image cache always gets a fresh URL after a change.
const outDir = path.join(here, 'cards');
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
const written = [];
const files = {};
async function both(name, fn) {
  for (const [mode, th] of Object.entries(THEMES)) {
    const svg = await fn(th);
    const hash = createHash('sha1').update(svg).digest('hex').slice(0, 8);
    const file = `${name}-${mode}-${hash}.svg`;
    await writeFile(path.join(outDir, file), svg);
    files[`${name}-${mode}`] = file;
  }
  written.push(name);
}

await both('header', header);
await both('about', about);
await both('stack', stack);
await both('stats', stats);
await both('languages', languages);
await both('streak', streak);
await both('projects', projectsHead);
const projs = config.projects.slice(0, 4);
const projW = projs.length === 1 ? FULL : HALF;
for (const [i, p] of projs.entries()) await both(`project-${i + 1}`, th => project(th, p, projW));
const linkKeys = Object.keys(LINKS).filter(k => config.links?.[k]);
for (const k of linkKeys) await both(`link-${k}`, th => linkBtn(th, k));
await both('footer', footer);

const alt = s => esc(s);
const pic = (name, width, altText) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${files[name + '-dark']}"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${files[name + '-light']}"><img src="profile/cards/${files[name + '-dark']}" width="${width}" alt="${alt(altText)}"></picture>`;

const lines = [
  '<div align="center">',
  '',
  pic('header', '100%', `${config.name}: ${config.role}`),
  pic('about', '100%', 'About me'),
  pic('stack', '100%', 'Tech stack: ' + Object.values(config.techStack || {}).flat().join(', ')),
  pic('stats', '49%', 'GitHub stats') + ' ' + pic('languages', '49%', 'Languages I use'),
  pic('streak', '100%', 'Contribution streak'),
  pic('projects', '100%', 'Projects'),
  projs.map((p, i) => `<a href="${esc(p.link)}">${pic(`project-${i + 1}`, projW === FULL ? '100%' : '49%', `${p.name}: ${p.description}`)}</a>`).join(' '),
  '',
  '<p align="center">' + linkKeys.map(k => `<a href="${esc(LINKS[k].href(config.links[k]))}">${pic(`link-${k}`, String(pillW(k)), LINKS[k].label)}</a>`).join('&nbsp;') + '</p>',
  '',
  pic('footer', '100%', 'git push origin main: Everything up-to-date'),
  '',
  '</div>',
  '',
];
await writeFile(path.join(root, 'README.md'), lines.join('\n'));
console.log(`Rendered ${written.length} cards (x2 themes)${sample ? ' with SAMPLE data' : ''} and wrote README.md.`);

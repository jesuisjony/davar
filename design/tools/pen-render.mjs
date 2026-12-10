#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const [penPath, outDir] = args;
if (!penPath || !outDir) { console.error('usage: pen-render.mjs <file.pen> <outDir> [--match RE] [--ids a,b] [--mode light|dark] [--scale 2] [--rtl]'); process.exit(2); }
const match = opt('--match') ? new RegExp(opt('--match')) : null;
const ids = opt('--ids') ? opt('--ids').split(',') : null;
const forcedMode = opt('--mode');
const scale = Number(opt('--scale', '2'));
const rtl = args.includes('--rtl');
const doc = JSON.parse(fs.readFileSync(penPath, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

const byId = new Map();
(function idx(list) { for (const n of list || []) { byId.set(n.id, n); idx(n.children); } })(doc.children);

const lucideDir = path.join(path.dirname(require.resolve('lucide-static/package.json')), 'icons');
const iconCache = new Map();
function iconSvg(name) {
  if (!iconCache.has(name)) {
    const p = path.join(lucideDir, `${name}.svg`);
    iconCache.set(name, fs.existsSync(p) ? fs.readFileSync(p, 'utf8').replace(/<!--[\s\S]*?-->/g, '') : null);
  }
  return iconCache.get(name);
}

function resolveVar(v, mode) {
  if (typeof v !== 'string' || !v.startsWith('$')) return v;
  const def = doc.variables?.[v.slice(1)];
  if (!def) return v;
  if (Array.isArray(def.value)) {
    const hit = def.value.find(e => e.theme?.mode === mode) || def.value[0];
    return resolveVar(hit.value, mode);
  }
  return resolveVar(def.value, mode);
}
const px = v => (typeof v === 'number' ? `${v}px` : v);
function color(v, mode) {
  if (v == null) return null;
  if (Array.isArray(v)) return color(v[v.length - 1], mode);
  if (typeof v === 'object') {
    if (v.type === 'gradient' && v.enabled !== false) {
      const stops = (v.colors || []).map(c => `${color(c.color, mode)} ${(c.position ?? 0) * 100}%`).join(', ');
      return v.gradientType === 'radial' ? `radial-gradient(${stops})` : `linear-gradient(${(v.rotation ?? 180)}deg, ${stops})`;
    }
    if (v.color) return color(v.color, mode);
    return null;
  }
  return resolveVar(v, mode);
}
function padding(p, mode) {
  if (p == null) return null;
  const r = x => px(resolveVar(x, mode));
  if (!Array.isArray(p)) return r(p);
  return p.map(r).join(' ');
}

function expand(node) {
  if (node.type !== 'ref') return node;
  const comp = byId.get(node.ref);
  if (!comp) return { ...node, type: 'frame', name: `missing ref ${node.ref}` };
  const clone = JSON.parse(JSON.stringify(expand(comp)));
  const { type, ref, id, descendants, x, y, reusable, ...own } = node;
  Object.assign(clone, own, { id: node.id, reusable: false });
  if (x !== undefined) clone.x = x; if (y !== undefined) clone.y = y;
  if (descendants) {
    (function apply(n) {
      for (let i = 0; i < (n.children || []).length; i++) {
        let c = n.children[i];
        if (c.type === 'ref') { c = expand(c); n.children[i] = c; }
        const ov = descendants[c.id];
        if (ov) { if (ov.type && ov.type !== c.type) n.children[i] = c = { ...ov }; else Object.assign(c, ov); }
        apply(c);
      }
    })(clone);
  }
  return clone;
}

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const JUST = { start: 'flex-start', center: 'center', end: 'flex-end', space_between: 'space-between', space_around: 'space-around' };
const ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end' };

function sizeCss(n, parentDir, s, isText) {
  for (const [dim, axis] of [['width', 'row'], ['height', 'column']]) {
    let v = n[dim];
    if (typeof v === 'string' && v.startsWith('$')) v = resolveVar(v);
    if (typeof v === 'number') { s.push(`${dim}:${v}px`, `flex-shrink:0`); continue; }
    if (typeof v === 'string' && v.startsWith('fill_container')) {
      if (parentDir === axis) s.push('flex:1 1 0', `min-${dim}:0`);
      else if (parentDir) s.push('align-self:stretch'); else s.push(`${dim}:100%`);
    }
  }
}

function render(raw, mode, parentDir) {
  const n = expand(raw);
  if (n.enabled === false) return '';
  if (n.theme?.mode) mode = forcedMode && !n.reusable ? mode : n.theme.mode;
  const s = ['box-sizing:border-box', 'position:relative'];
  if (n.layoutPosition === 'absolute' || parentDir === 'none') s.push('position:absolute', `left:${n.x || 0}px`, `top:${n.y || 0}px`);
  if (n.opacity != null) s.push(`opacity:${n.opacity}`);
  sizeCss(n, parentDir === 'none' ? null : parentDir, s, n.type === 'text');
  const attrs = `data-pen-id="${n.id}" data-pen-name="${esc(n.name || '')}"`;
  if (n.type === 'text') {
    const ff = resolveVar(n.fontFamily, mode) || 'Inter';
    const fs_ = resolveVar(n.fontSize, mode) || 14;
    s.push(`font-family:'${ff}'`, `font-size:${fs_}px`, `font-weight:${n.fontWeight === 'normal' ? 400 : n.fontWeight || 400}`, `color:${color(n.fill, mode) || '#000'}`);
    if (n.lineHeight) s.push(`line-height:${n.lineHeight}`); else s.push('line-height:1.2');
    if (n.letterSpacing) s.push(`letter-spacing:${n.letterSpacing}px`);
    if (n.textAlign) s.push(`text-align:${n.textAlign}`);
    s.push(n.textGrowth === 'fixed-width' || n.textGrowth === 'fixed-width-height' ? 'white-space:pre-wrap;overflow-wrap:break-word' : 'white-space:pre');
    const content = typeof n.content === 'string' ? n.content : Array.isArray(n.content) ? n.content.map(r => r.content ?? r.text ?? '').join('') : '';
    return `<div ${attrs} dir="auto" style="${s.join(';')}">${esc(content)}</div>`;
  }
  if (n.type === 'icon') {
    const svg = iconSvg(n.icon) || '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" fill="none" stroke="currentColor"/></svg>';
    s.push(`color:${color(n.fill, mode)}`, 'display:flex');
    return `<div ${attrs} style="${s.join(';')}">${svg.replace('<svg', `<svg style="width:100%;height:100%"`).replace(/width="24" height="24"/, '')}</div>`;
  }
  const bg = color(n.fill, mode);
  if (bg) s.push(`background:${bg}`);
  if (n.type === 'ellipse') s.push('border-radius:50%');
  if (n.cornerRadius != null) {
    const cr = Array.isArray(n.cornerRadius) ? n.cornerRadius.map(v => px(resolveVar(v, mode))).join(' ') : px(resolveVar(n.cornerRadius, mode));
    s.push(`border-radius:${cr}`);
  }
  if (n.stroke && n.strokeWidth) {
    const sc = color(n.stroke, mode);
    if (typeof n.strokeWidth === 'object') for (const [side, w] of Object.entries(n.strokeWidth)) s.push(`border-${side}:${w}px solid ${sc}`);
    else s.push(`border:${n.strokeWidth}px solid ${sc}`);
  }
  const effects = n.effect ? (Array.isArray(n.effect) ? n.effect : [n.effect]) : [];
  const shadows = effects.filter(e => e.type === 'shadow' && e.enabled !== false).map(e => `${e.shadowType === 'inner' ? 'inset ' : ''}${e.offset?.x || 0}px ${e.offset?.y || 0}px ${e.blur || 0}px ${e.spread || 0}px ${color(e.color, mode)}`);
  if (shadows.length) s.push(`box-shadow:${shadows.join(',')}`);
  const blur = effects.find(e => e.type === 'background_blur');
  if (blur) s.push(`backdrop-filter:blur(${blur.radius}px)`);
  if (n.clip) s.push('overflow:hidden');
  let dir = null;
  if (n.type === 'frame') {
    dir = n.layout === 'vertical' ? 'column' : n.layout === 'none' ? 'none' : 'row';
    if (dir !== 'none') {
      s.push('display:flex', `flex-direction:${dir}`);
      if (n.gap != null) s.push(`gap:${px(resolveVar(n.gap, mode))}`);
      if (n.justifyContent) s.push(`justify-content:${JUST[n.justifyContent] || n.justifyContent}`);
      s.push(`align-items:${ALIGN[n.alignItems] || 'flex-start'}`);
    }
    const p = padding(n.padding, mode); if (p) s.push(`padding:${p}`);
  }
  const kids = (n.children || []).map(c => render(c, mode, dir)).join('');
  return `<div ${attrs} style="${s.join(';')}">${kids}</div>`;
}

function collectFrames() {
  const out = [];
  (function walk(list) {
    for (const n of list || []) {
      if (n.type === 'frame' && ((ids && ids.includes(n.id)) || (match && match.test(n.name || '')))) out.push(n);
      else walk(n.children);
    }
  })(doc.children);
  return out;
}

const { chromium } = require('playwright-core');
const frames = collectFrames();
if (!frames.length) { console.error('no frames matched'); process.exit(1); }
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const page = await browser.newPage({ deviceScaleFactor: scale, viewport: { width: 1600, height: 1200 } });
const index = [];
for (const f of frames) {
  const mode = forcedMode || 'light';
  const html = `<!doctype html><html dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>body{margin:0;background:#fff;display:inline-block}*{-webkit-font-smoothing:antialiased} svg{display:block}</style></head><body><div id="root" style="display:inline-flex;flex-direction:column">${render(f, mode, null)}</div></body></html>`;
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const slug = (f.name || f.id).replace(/[^\w.-]+/g, '_');
  const suffix = `${forcedMode ? '.' + forcedMode : ''}${rtl ? '.rtl' : ''}`;
  const el = await page.$('#root');
  await el.screenshot({ path: path.join(outDir, `${slug}${suffix}.png`) });
  const boxes = await page.evaluate(() => {
    const root = document.querySelector('#root > div').getBoundingClientRect();
    return [...document.querySelectorAll('[data-pen-id]')].map(e => {
      const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
      const depth = (() => { let d = 0, p = e; while ((p = p.parentElement) && p.id !== 'root') d++; return d; })();
      const isText = !e.children.length && e.textContent.trim();
      return { depth, id: e.dataset.penId, name: e.dataset.penName, x: Math.round(r.x - root.x), y: Math.round(r.y - root.y), w: Math.round(r.width), h: Math.round(r.height),
        ...(isText ? { text: e.textContent.slice(0, 80), font: `${cs.fontFamily.replace(/"/g, '')} ${cs.fontSize} ${cs.fontWeight}`, color: cs.color } : {}),
        ...(cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? { bg: cs.backgroundColor } : {}),
        ...(cs.borderRadius !== '0px' ? { radius: cs.borderRadius } : {}),
        ...(cs.gap !== 'normal' && cs.gap !== '0px' ? { gap: cs.gap } : {}),
        ...(cs.padding !== '0px' ? { padding: cs.padding } : {}) };
    });
  });
  const lines = boxes.map(b => `${'  '.repeat(b.depth)}${b.name || b.id} [${b.x},${b.y} ${b.w}x${b.h}]` +
    ['text', 'font', 'color', 'bg', 'radius', 'gap', 'padding'].filter(k => b[k]).map(k => ` ${k}=${k === 'text' ? JSON.stringify(b[k]) : b[k]}`).join(''));
  fs.writeFileSync(path.join(outDir, `${slug}${suffix}.layout.txt`), `# ${f.name} (${f.id}) mode=${mode}${rtl ? ' rtl' : ''}\n` + lines.join('\n') + '\n');
  index.push({ id: f.id, name: f.name, png: `${slug}${suffix}.png` });
  console.log('rendered', f.name);
}
fs.writeFileSync(path.join(outDir, `index${forcedMode ? '.' + forcedMode : ''}.json`), JSON.stringify(index, null, 2));
const tok = Object.entries(doc.variables).map(([k, v]) => `${k}: ${Array.isArray(v.value) ? v.value.map(e => `${e.theme?.mode || 'default'}=${e.value}`).join(' | ') : v.value}`);
fs.writeFileSync(path.join(outDir, 'tokens.txt'), tok.join('\n') + '\n');
await browser.close();

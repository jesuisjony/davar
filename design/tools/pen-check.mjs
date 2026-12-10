#!/usr/bin/env node
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const penPath = args.find(a => !a.startsWith('--') && a !== opt('--base'));
if (!penPath) { console.error('usage: pen-check.mjs <file.pen> [--base <git-rev>]'); process.exit(2); }
const baseRev = opt('--base', 'HEAD');

const errors = [];
let doc, base;
try { doc = JSON.parse(fs.readFileSync(penPath, 'utf8')); } catch (e) { console.error(`invalid JSON: ${e.message}`); process.exit(1); }
try { base = JSON.parse(execFileSync('git', ['show', `${baseRev}:${penPath}`], { encoding: 'utf8', maxBuffer: 1 << 28 })); } catch { base = null; }

const nodes = [];
(function walk(list, path) { for (const n of list || []) { nodes.push([n, path]); walk(n.children, `${path}/${n.name || n.id}`); } })(doc.children, '');
const byId = new Map();
for (const [n, p] of nodes) {
  if (typeof n.id !== 'string' || !/^[A-Za-z0-9]{5,6}$/.test(n.id)) errors.push(`bad id ${JSON.stringify(n.id)} at ${p}`);
  if (byId.has(n.id)) errors.push(`duplicate id ${n.id} at ${p}`);
  byId.set(n.id, n);
}

const subtreeIds = new Map();
function idsOf(compId, seen = new Set()) {
  if (subtreeIds.has(compId)) return subtreeIds.get(compId);
  const out = new Set();
  if (seen.has(compId)) return out;
  seen.add(compId);
  (function walk(n) {
    for (const c of n.children || []) { out.add(c.id); if (c.type === 'ref') for (const i of idsOf(c.ref, seen)) out.add(i); walk(c); }
  })(byId.get(compId) || {});
  subtreeIds.set(compId, out);
  return out;
}
for (const [n, p] of nodes) {
  if (n.type !== 'ref') continue;
  const target = byId.get(n.ref);
  if (!target) { errors.push(`ref ${n.id} at ${p} points at missing ${n.ref}`); continue; }
  if (!target.reusable) errors.push(`ref ${n.id} at ${p} points at non-reusable ${n.ref}`);
  const known = idsOf(n.ref);
  for (const k of Object.keys(n.descendants || {})) if (!known.has(k)) errors.push(`ref ${n.id} at ${p} overrides ${k}, not in ${target.name}`);
}

const props = list => { const s = new Set(); (function walk(l) { for (const n of l || []) { Object.keys(n).forEach(k => s.add(k)); for (const o of Object.values(n.descendants || {})) Object.keys(o).forEach(k => s.add(k)); walk(n.children); } })(list); return s; };
const colors = list => { const s = new Set(); (function walk(v) { if (typeof v === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(v)) s.add(v.toUpperCase()); else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(list); return s; };
if (base) {
  const allowed = props(base.children);
  for (const [n, p] of nodes) {
    for (const k of Object.keys(n)) if (!allowed.has(k)) errors.push(`unknown property ${k} on ${n.id} at ${p}`);
    for (const o of Object.values(n.descendants || {})) for (const k of Object.keys(o)) if (!allowed.has(k)) errors.push(`unknown override property ${k} on ${n.id} at ${p}`);
  }
  const baseColors = colors(base.children);
  for (const c of colors(doc.children)) if (!baseColors.has(c)) errors.push(`new literal color ${c} (use a $variable)`);
  if (doc.version !== base.version) errors.push(`version changed ${base.version} -> ${doc.version}`);
  if (JSON.stringify(doc.themes) !== JSON.stringify(base.themes)) errors.push('themes changed');
  for (const [k, v] of Object.entries(base.variables || {})) if (JSON.stringify(doc.variables?.[k]) !== JSON.stringify(v)) errors.push(`variable ${k} changed or removed`);
} else console.warn(`warning: no ${baseRev}:${penPath}; skipped property, color and variable checks`);

(function walk(v, p) {
  if (typeof v === 'string' && v.startsWith('$') && !(v.slice(1) in (doc.variables || {}))) errors.push(`unknown variable ${v} at ${p}`);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k === 'children' ? p : `${p}.${k}`);
})(doc.children, '');

if (errors.length) { console.error(errors.slice(0, 50).join('\n')); console.error(`${errors.length} error(s)`); process.exit(1); }
console.log(`ok: ${nodes.length} nodes, ${byId.size} unique ids, refs resolve${base ? `, schema matches ${baseRev}` : ''}`);

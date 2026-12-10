#!/usr/bin/env node
import fs from 'node:fs';
import crypto from 'node:crypto';

const penPath = process.argv[2] || 'design/davar.pen';
const doc = JSON.parse(fs.readFileSync(penPath, 'utf8'));
const SECTION = '08b — Assemblies / Qahal · Redesign v2';
const SECTION_Y = 38000;
const COMP_X = 8200;

const COMP = {
  row: 'Row/List v2', rowRtl: 'Row/List v2 · RTL',
  fact: 'Fact/Line v2', factRtl: 'Fact/Line v2 · RTL',
  tabOn: 'Tab/Quiet On v2', tabOff: 'Tab/Quiet Off v2',
  back: 'Header/Back v2', backRtl: 'Header/Back v2 · RTL',
  inputRtl: 'Input v2 · RTL',
};
const owned = new Set(Object.values(COMP));
doc.children = doc.children.filter(n => n.name !== SECTION && !(n.reusable && owned.has(n.name)));
doc.variables['accent-deep'] = { type: 'color', value: [{ value: '#4C72A8', theme: { mode: 'light' } }, { value: '#92B5E8', theme: { mode: 'dark' } }] };

const byId = new Map();
(function idx(list) { for (const n of list || []) { byId.set(n.id, n); idx(n.children); } })(doc.children);
const taken = new Set(byId.keys());
const A62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
let seq = 0;
function nid() {
  for (;;) {
    const h = crypto.createHash('sha1').update(`qahal-v2:${seq++}`).digest();
    let s = A62[h[0] % 52];
    for (let i = 1; i < 6; i++) s += A62[h[i] % 62];
    if (!taken.has(s)) { taken.add(s); return s; }
  }
}

const REF = {
  status: 'Dv0Ob', nav: 'YTMEK', navItem: 'hsyEm', navItemOn: 'dCbWe', desktop: 'k1nmfo',
  primary: 'zQiQh', quiet: 'XaHgK', input: 'G4Jogc', code: 'RdyEB', toggleOn: 'DPYm8', toggleOff: 'e4wMhp',
  empty: 'K9iMi', error: 'X0JgbL', skeleton: 'lHkMF', arrow: 'YPsb4',
};
const DESKTOP_SELECTED = byId.get('Y9rITi').descendants;

const ui = c => (c.he ? '$font-hebrew-ui' : 'Inter');
const display = c => (c.he ? '$font-hebrew-ui' : '$font-display');
const T = (c, en, he) => (c.he && he != null ? he : en);

function text(c, content, o = {}) {
  const n = { type: 'text', id: nid(), name: o.name || 'Text', fill: o.fill || '$text-primary' };
  if (o.w) { n.textGrowth = 'fixed-width'; n.width = o.w; }
  n.content = content;
  if (o.lh) n.lineHeight = o.lh;
  const align = o.align || (c.he && o.w ? 'right' : null);
  if (align) n.textAlign = align;
  n.fontFamily = o.font || ui(c);
  n.fontSize = o.size || 15;
  n.fontWeight = o.weight || 'normal';
  if (o.ls) n.letterSpacing = o.ls;
  return n;
}
const icon = (name, icn, size, fill) => ({ type: 'icon', id: nid(), name, width: size, height: size, icon: icn, library: 'lucide', fill });
function frame(name, props, children) {
  const n = { type: 'frame', id: nid(), name, ...props };
  if (children) n.children = children.filter(Boolean);
  return n;
}
const row = (c, name, props, kids) => frame(name, c.he ? { ...props, ...(props.justifyContent === 'start' ? { justifyContent: 'end' } : {}) } : props, c.he ? kids.filter(Boolean).reverse() : kids);
const col = (c, name, props, kids) => frame(name, { layout: 'vertical', ...props, ...(c.he && (!props.alignItems || props.alignItems === 'start') ? { alignItems: 'end' } : {}) }, kids);
const spacer = () => frame('Spacer', { width: 'fill_container', height: 'fill_container' });
const ref = (r, name, props = {}, descendants) => ({ id: nid(), type: 'ref', ref: r, name, ...props, ...(descendants ? { descendants } : {}) });

const C = {};
function component(key, node, y) {
  node.x = COMP_X; node.y = y; node.reusable = true;
  const ordered = { type: node.type, id: node.id, x: node.x, y: node.y, name: COMP[key], reusable: true };
  for (const [k, v] of Object.entries(node)) if (!(k in ordered)) ordered[k] = v;
  C[key] = ordered;
  return ordered;
}
function buildComponents() {
  const out = [];
  for (const rtl of [false, true]) {
    const c = { he: rtl };
    const lead = icon('Leading', 'users', 22, '$accent-deep');
    const title = text(c, rtl ? 'קהל פלרמו' : 'Qahal Palermo', { name: 'Title', w: 'fill_container', size: '$type-h3', weight: '500' });
    const meta = text(c, rtl ? 'בואנוס איירס · 2.4 ק״מ' : 'Buenos Aires · 2.4 km', { name: 'Meta', w: 'fill_container', fill: '$text-secondary', size: '$type-label' });
    const trail = icon('Trailing', rtl ? 'chevron-left' : 'chevron-right', 16, '$text-secondary');
    const meta2 = col(c, 'Copy', { width: 'fill_container', gap: 4 }, [title, meta]);
    const n = row(c, 'Row', { width: 342, stroke: '$border-subtle', strokeWidth: { bottom: 1 }, gap: 16, padding: [16, 0], alignItems: 'center' }, [lead, meta2, trail]);
    out.push(component(rtl ? 'rowRtl' : 'row', n, rtl ? 120 : 0));
    C[rtl ? 'rowRtlIds' : 'rowIds'] = { lead: lead.id, title: title.id, meta: meta.id, trail: trail.id };
  }
  for (const rtl of [false, true]) {
    const c = { he: rtl };
    const label = text(c, rtl ? 'מקום' : 'Place', { name: 'Label', fill: '$text-secondary', size: '$type-body' });
    const value = text(c, rtl ? 'בואנוס איירס' : 'Buenos Aires', { name: 'Value', size: 15 });
    const n = row(c, 'Fact', { width: 342, stroke: '$border-subtle', strokeWidth: { bottom: 1 }, gap: 16, padding: [14, 0], justifyContent: 'space_between', alignItems: 'center' }, [label, value]);
    out.push(component(rtl ? 'factRtl' : 'fact', n, rtl ? 300 : 240));
    C[rtl ? 'factRtlIds' : 'factIds'] = { label: label.id, value: value.id };
  }
  {
    const c = {};
    const on = text(c, 'Local', { name: 'Label', size: 15, weight: '600' });
    out.push(component('tabOn', frame('Tab', { stroke: '$accent-primary', strokeWidth: { bottom: 2 }, padding: [10, 0] }, [on]), 360));
    const off = text(c, 'Online', { name: 'Label', fill: '$text-secondary', size: 15 });
    out.push(component('tabOff', frame('Tab', { stroke: '#00000000', strokeWidth: { bottom: 2 }, padding: [10, 0] }, [off]), 420));
    C.tabOnIds = { label: on.id }; C.tabOffIds = { label: off.id };
  }
  for (const rtl of [false, true]) {
    const c = { he: rtl };
    const g = icon('Glyph', rtl ? 'chevron-right' : 'chevron-left', 18, '$accent-deep');
    const l = text(c, rtl ? 'קהילות' : 'Assemblies', { name: 'Label', fill: '$accent-deep', size: 15, weight: '500' });
    out.push(component(rtl ? 'backRtl' : 'back', row(c, 'Back', { gap: 4, padding: [4, 0], alignItems: 'center' }, [g, l]), rtl ? 540 : 480));
    C[rtl ? 'backRtlIds' : 'backIds'] = { label: l.id };
  }
  {
    const c = { he: true };
    const v = text(c, 'חיפוש לפי שם או עיר', { name: 'Value', fill: '$text-secondary', size: 14 });
    const g = icon('Leading', 'search', 16, '$text-secondary');
    out.push(component('inputRtl', frame('Input', { width: 280, fill: '$surface-secondary', cornerRadius: 12, stroke: '$border-subtle', strokeWidth: 1, gap: 10, padding: [12, 14], justifyContent: 'end', alignItems: 'center' }, [v, g]), 600));
    C.inputRtlIds = { lead: g.id, value: v.id };
  }
  return out;
}

const font = c => (c.he ? { fontFamily: '$font-hebrew-ui' } : {});
function listRow(c, { icn = 'users', title, meta, trail, trailFill, noTrail, props = {} }) {
  const ids = c.he ? C.rowRtlIds : C.rowIds;
  const d = { [ids.title]: { content: title, ...font(c) }, [ids.meta]: { content: meta, ...font(c) } };
  if (icn !== 'users') d[ids.lead] = { icon: icn };
  if (noTrail) d[ids.trail] = { enabled: false };
  else if (trail) d[ids.trail] = { icon: trail, ...(trailFill ? { fill: trailFill } : {}) };
  return ref((c.he ? C.rowRtl : C.row).id, 'Row', { width: 'fill_container', ...props }, d);
}
function fact(c, label, value, valueFill) {
  const ids = c.he ? C.factRtlIds : C.factIds;
  return ref((c.he ? C.factRtl : C.fact).id, 'Fact', { width: 'fill_container' }, {
    [ids.label]: { content: label, ...font(c) }, [ids.value]: { content: value, ...font(c), ...(valueFill ? { fill: valueFill } : {}) },
  });
}
function tabs(c, items, on) {
  return row(c, 'Tabs', { width: 'fill_container', stroke: '$border-subtle', strokeWidth: { bottom: 1 }, gap: 24, justifyContent: 'start' },
    items.map((l, i) => (i === on
      ? ref(C.tabOn.id, `Tab ${i}`, {}, { [C.tabOnIds.label]: { content: l, ...font(c) } })
      : ref(C.tabOff.id, `Tab ${i}`, {}, { [C.tabOffIds.label]: { content: l, ...font(c) } }))));
}
function back(c, label) {
  return ref((c.he ? C.backRtl : C.back).id, 'Back', {}, { [(c.he ? C.backRtlIds : C.backIds).label]: { content: label, ...font(c) } });
}
function input(c, value, icn = 'search', filled = false, props = {}) {
  if (c.he) return ref(C.inputRtl.id, 'Field', { width: 'fill_container', ...props }, { [C.inputRtlIds.value]: { content: value, ...(filled ? { fill: '$text-primary' } : {}) }, [C.inputRtlIds.lead]: { icon: icn } });
  return ref(REF.input, 'Field', { width: 'fill_container', ...props }, { d7w1M: { icon: icn }, S1MfU: { content: value, ...(filled ? { fill: '$text-primary' } : {}) } });
}
const primary = (c, label, props = {}) => ref(REF.primary, 'Primary action', { width: 'fill_container', ...props }, { f8cF5q: { content: label, ...font(c) } });
const quiet = (c, label, props = {}) => ref(REF.quiet, 'Quiet action', props, { tqY6C: { content: label, ...font(c) } });
const label = (c, s) => text(c, s, { name: 'Section label', fill: '$text-secondary', size: '$type-label', weight: '600' });
const caption = (c, s, icn) => row(c, 'Caption', { width: 'fill_container', gap: 8 }, [
  icn && icon('Glyph', icn, 14, '$text-secondary'),
  text(c, s, { name: 'Caption', w: 'fill_container', fill: '$text-secondary', size: '$type-label', lh: 1.45 }),
]);
const field = (c, l, value, icn) => col(c, 'Field', { width: 'fill_container', gap: 8 }, [text(c, l, { name: 'Field label', fill: '$text-secondary', size: '$type-label' }), input(c, value, icn, true)]);
function option(c, title, desc, on) {
  const radio = on
    ? frame('Radio on', { width: 22, height: 22, fill: '$accent-primary', cornerRadius: 999, justifyContent: 'center', alignItems: 'center' }, [icon('Check', 'check', 14, '$text-on-accent')])
    : frame('Radio off', { width: 22, height: 22, cornerRadius: 999, stroke: '$border-glass', strokeWidth: 1.5 });
  return row(c, 'Option', { width: 'fill_container', stroke: '$border-subtle', strokeWidth: { bottom: 1 }, gap: 16, padding: [16, 0], alignItems: 'center' }, [
    col(c, 'Copy', { width: 'fill_container', gap: 4 }, [
      text(c, title, { name: 'Title', w: 'fill_container', size: 16, weight: '500' }),
      desc && text(c, desc, { name: 'Description', w: 'fill_container', fill: '$text-secondary', size: '$type-label', lh: 1.4 }),
    ]),
    radio,
  ]);
}
function toggleRow(c, title, desc, on) {
  return row(c, 'Toggle row', { width: 'fill_container', stroke: '$border-subtle', strokeWidth: { bottom: 1 }, gap: 16, padding: [16, 0], alignItems: 'center' }, [
    col(c, 'Copy', { width: 'fill_container', gap: 4 }, [
      text(c, title, { name: 'Title', w: 'fill_container', size: 15, weight: '500' }),
      text(c, desc, { name: 'Description', w: 'fill_container', fill: '$text-secondary', size: '$type-label', lh: 1.4 }),
    ]),
    ref(on ? REF.toggleOn : REF.toggleOff, 'Toggle', c.he ? { justifyContent: on ? 'start' : 'end' } : {}),
  ]);
}
const skeletonRow = c => row(c, 'Skeleton row', { width: 'fill_container', stroke: '$border-subtle', strokeWidth: { bottom: 1 }, gap: 16, padding: [16, 0], alignItems: 'center' }, [
  frame('Lead', { width: 22, height: 22, fill: '$skeleton', cornerRadius: 999 }),
  col(c, 'Lines', { width: 'fill_container', gap: 8 }, [
    { type: 'rectangle', cornerRadius: 6, id: nid(), name: 'Line1', fill: '$skeleton', width: 160, height: 12 },
    { type: 'rectangle', cornerRadius: 6, id: nid(), name: 'Line2', fill: '$skeleton', width: 100, height: 10 },
  ]),
]);
const dots = active => frame('Dots', { gap: 6, alignItems: 'center' }, [0, 1, 2].map(i => (i === active
  ? frame('Dot on', { width: 18, height: 6, fill: '$accent-primary', cornerRadius: 999 })
  : frame('Dot', { width: 6, height: 6, fill: '$skeleton', cornerRadius: 999 }))));

function header(c, title, sub, { hero, glyph, size } = {}) {
  const align = hero ? 'center' : null;
  return col(c, 'Header', { width: 'fill_container', gap: 8, ...(hero ? { alignItems: 'center' } : {}) }, [
    glyph && icon('Glyph', glyph, 28, '$accent-deep'),
    glyph && frame('Gap', { width: 1, height: 8 }),
    text(c, title, { name: 'Title', w: 'fill_container', size: size || '$type-h1', weight: '600', font: display(c), lh: 1.15, align }),
    sub && text(c, sub, { name: 'Subtitle', w: 'fill_container', fill: '$text-secondary', size: 15, lh: 1.5, align }),
  ]);
}
const sheet = (c, name, title, y, kids) => col(c, name, { layoutPosition: 'absolute', x: 0, y, width: 390, height: 844 - y, fill: '$surface-primary', cornerRadius: [32, 32, 0, 0],
  effect: { type: 'shadow', shadowType: 'outer', color: '$neomorph-dark', offset: { x: 0, y: -8 }, blur: 32 }, gap: 20, padding: [12, 24, 32, 24], alignItems: 'center' }, [
  frame('Handle', { width: 44, height: 5, fill: '$border-glass', cornerRadius: 999 }),
  row(c, 'Sheet heading', { width: 'fill_container', gap: 12, alignItems: 'center' }, [
    text(c, title, { name: 'Title', w: 'fill_container', size: '$type-h2', weight: '600', font: display(c) }),
    icon('Close', 'x', 20, '$text-secondary'),
  ]),
  ...kids,
]);
const withSheet = sheetNode => [{ type: 'rectangle', layoutPosition: 'absolute', x: 0, y: 0, id: nid(), name: 'Modal backdrop', fill: '#00000033', width: 390, height: 844 }, sheetNode];
const actions = (c, kids) => frame('Actions', { width: 'fill_container', layout: 'vertical', gap: 8, alignItems: 'center' }, kids);

const HE_NAV = { Assemblies: 'קהילות', Commentary: 'פירוש', Scripture: 'כתובים', Calendar: 'לוח שנה', Settings: 'הגדרות' };
function navBar(c) {
  if (!c.he) return ref(REF.nav, 'Nav');
  const base = byId.get(REF.nav);
  const { type, id, x, y, name, reusable, children, ...props } = base;
  const items = [['Assemblies', 'users'], ['Commentary', 'scroll-text'], ['Scripture', 'book-open'], ['Calendar', 'calendar'], ['Settings', 'settings']].map(([l, g], i) => (i === 0
    ? ref(REF.navItemOn, `Item ${l}`, {}, { p5ML8: { icon: g }, zyRT4: { content: HE_NAV[l], fontFamily: '$font-hebrew-ui' } })
    : ref(REF.navItem, `Item ${l}`, {}, { D15By: { icon: g }, TpfPO: { content: HE_NAV[l], fontFamily: '$font-hebrew-ui' } })));
  return frame('Nav · RTL', JSON.parse(JSON.stringify(props)), items.reverse());
}
function desktopNav(c) {
  if (!c.he) return ref(REF.desktop, 'Top', { width: 'fit_content' }, DESKTOP_SELECTED);
  const clone = n => {
    const { id, x, y, reusable, children, ...rest } = n;
    const out = { ...JSON.parse(JSON.stringify(rest)), id: nid() };
    if (children) out.children = children.map(clone);
    return out;
  };
  const nav = clone(byId.get(REF.desktop));
  nav.name = 'Top · RTL';
  nav.width = 'fit_content';
  const areas = nav.children.find(n => n.name === 'Areas');
  for (const a of areas.children) {
    const t = a.children[0];
    const key = a.name;
    t.content = HE_NAV[key];
    t.fontFamily = '$font-hebrew-ui';
    const on = key === 'Assemblies';
    a.fill = on ? '$accent-glow' : '#00000000';
    t.fill = on ? '$accent-deep' : '$text-secondary';
    t.fontWeight = on ? '600' : 'normal';
  }
  areas.children.reverse();
  const loc = nav.children.find(n => n.name === 'Read loc');
  loc.children[0].content = 'בראשית  1  ·  1';
  loc.children[0].fontFamily = '$font-hebrew-ui';
  nav.children.reverse();
  return nav;
}

function mobile(c, { back: b, title, sub, hero, glyph, content = [], acts = [], nav = true, center, overlay, top = [] }) {
  const body = [];
  if (b) body.push(back(c, b));
  body.push(...top);
  if (hero || center) body.push(spacer());
  if (title) body.push(header(c, title, sub, { hero, glyph }));
  body.push(...content);
  body.push(spacer());
  if (acts.length) body.push(actions(c, acts));
  const kids = [
    ref(REF.status, 'SB'),
    col(c, 'Body', { width: 'fill_container', height: 'fill_container', gap: 24, padding: [16, 24, 24, 24] }, body),
    nav && frame('Nav pad', { width: 'fill_container', padding: [8, 16, 16, 16], justifyContent: 'center' }, [navBar(c)]),
  ];
  if (overlay) kids.push(...overlay);
  return frame('screen', { ...(c.dark ? { theme: { mode: 'dark' } } : {}), clip: true, width: 390, height: 844, fill: '$surface-primary', layout: 'vertical' }, kids);
}
function web(c, body) {
  return frame('screen', { ...(c.dark ? { theme: { mode: 'dark' } } : {}), clip: true, width: 1280, height: 800, fill: '$surface-primary', layout: 'vertical', gap: 16, padding: [16, 20] }, [
    frame('Top bar', { width: 'fill_container', padding: [8, 24], justifyContent: 'center', alignItems: 'center' }, [desktopNav(c)]),
    body,
  ]);
}

const S = {};
const he = (en, h) => c => T(c, en, h);

S['01'] = c => mobile(c, { nav: false, content: [
  frame('Splash', { width: 'fill_container', height: 'fill_container', layout: 'vertical', gap: 12, justifyContent: 'center', alignItems: 'center' }, [
    text(c, 'דבר', { name: 'Davar mark', size: 44, weight: '700', font: '$font-ui' }),
    text(c, 'ASSEMBLIES', { name: 'Eyebrow', fill: '$text-secondary', size: 11, weight: '600', ls: 2 }),
  ])] });
const access = (c, err) => mobile(c, { nav: false, hero: true, title: 'Welcome', sub: 'Enter the code from your congregation leader.', content: [
  ref(REF.code, 'Access code', { width: 'fill_container', ...(err ? { stroke: '$status-error' } : {}) }),
  err && text(c, 'This code could not be verified. Confirm it with your leader.', { name: 'Error', w: 'fill_container', fill: '$status-error', size: '$type-label', lh: 1.45, align: 'center' }),
].filter(Boolean), acts: [primary(c, err ? 'Try again' : 'Continue')] });
S['02'] = c => access(c, false);
S['03'] = c => access(c, true);
const carousel = (c, glyph, title, sub, i, cta) => mobile(c, { nav: false, hero: true, glyph, title, sub, content: [frame('Dots row', { width: 'fill_container', justifyContent: 'center' }, [dots(i)])], acts: [primary(c, cta)] });
S['04'] = c => carousel(c, 'users', 'Find your community', 'Find believers and assemblies near you.', 0, 'Let’s begin');
S['34'] = c => carousel(c, 'heart-handshake', 'Belong together', 'Find an assembly. Request to join.', 1, 'Continue');
S['35'] = c => carousel(c, 'badge-check', 'Serve with trust', 'Known leaders help verify those who serve.', 2, 'Continue');
S['05'] = c => mobile(c, { nav: false, back: 'Back', title: 'Your path', sub: 'Choose the path that best describes you today.', content: [
  col(c, 'Options', { width: 'fill_container' }, [
    option(c, 'Starting', 'Learning. Cannot request to join yet.', false),
    option(c, 'Experienced', 'Ready to belong to a congregation.', true),
    option(c, 'Congregation leader', 'Serving one assembly. Requires endorsement.', false),
  ])], acts: [primary(c, 'Continue')] });
S['06'] = c => mobile(c, { nav: false, back: 'Your path', title: 'Endorsement', sub: 'Choose two verified leaders who know you.', content: [
  input(c, 'Search by name'),
  col(c, 'Leaders', { width: 'fill_container' }, [
    listRow(c, { icn: 'user-round', title: 'Yosef Ben-David', meta: 'Qahal Or · Buenos Aires', trail: 'badge-check', trailFill: '$accent-deep' }),
    listRow(c, { icn: 'user-plus', title: 'Add a second leader', meta: 'Required before submitting', noTrail: true }),
  ])], acts: [primary(c, 'Send request')] });
S['07'] = c => mobile(c, { nav: false, back: 'Back', title: 'Is Yeshua the Messiah of Israel?', sub: 'Yeshayahu 53 · Yohanan 20:31', content: [
  col(c, 'Options', { width: 'fill_container' }, [option(c, 'Yes', 'I confess this faith', true), option(c, 'No', 'I’m not ready to affirm this', false)])],
acts: [primary(c, 'Continue')] });
S['08'] = c => mobile(c, { nav: false, back: 'Back', title: 'Your name', content: [input(c, 'Hannah', 'user-round', true)], acts: [primary(c, 'Continue')] });
S['08B'] = c => mobile(c, { nav: false, back: 'Back', title: 'Your gender', content: [
  col(c, 'Options', { width: 'fill_container' }, [option(c, 'Male', null, true), option(c, 'Female', null, false)]),
  caption(c, 'Used only when an assembly applies a gender-specific leadership role.'),
], acts: [primary(c, 'Continue')] });
S['09'] = c => mobile(c, { nav: false, back: 'Back', title: 'Your city', sub: 'Choose your city or use your location.', content: [
  input(c, 'Buenos Aires', 'search', true),
  col(c, 'Results', { width: 'fill_container' }, [listRow(c, { icn: 'map-pin', title: 'Buenos Aires', meta: 'Argentina', trail: 'check', trailFill: '$accent-deep' })]),
], acts: [primary(c, 'Continue'), quiet(c, 'Use my location')] });
S['10'] = c => mobile(c, { nav: false, back: 'Back', title: 'Hidden by default', sub: 'Choose when nearby people can find you.', content: [
  toggleRow(c, 'Visible nearby', 'Allow nearby believers to find and contact you.', false)], acts: [primary(c, 'Continue to Assemblies')] });

const area = c => row(c, 'Area', { gap: 6, alignItems: 'center' }, [icon('Glyph', 'map-pin', 14, '$text-secondary'), text(c, T(c, 'Buenos Aires · 25 km', 'בואנוס איירס · 25 ק״מ'), { name: 'Area', fill: '$text-secondary', size: '$type-label' })]);
const localRows = (c, third = 'online') => [
  listRow(c, { title: T(c, 'Qahal Palermo', 'קהל פלרמו'), meta: T(c, 'Buenos Aires · 2.4 km', 'בואנוס איירס · 2.4 ק״מ') }),
  listRow(c, { title: T(c, 'Qahal Recoleta', 'קהל רקולטה'), meta: T(c, 'Buenos Aires · 4.1 km', 'בואנוס איירס · 4.1 ק״מ') }),
  third === 'online'
    ? listRow(c, { icn: 'globe', title: T(c, 'Qahal Online Sur', 'קהל אונליין סור'), meta: T(c, 'Online', 'מקוון') })
    : listRow(c, { title: T(c, 'Qahal Belgrano', 'קהל בלגרנו'), meta: T(c, 'Buenos Aires · 6.2 km', 'בואנוס איירס · 6.2 ק״מ') }),
];
const tabsLO = (c, on) => tabs(c, [T(c, 'Local', 'מקומי'), T(c, 'Online', 'מקוון')], on);
const list = (c, rows) => col(c, 'List', { width: 'fill_container' }, rows);
const home = (c, top, rows) => mobile(c, { title: T(c, 'Assemblies', 'קהילות'), content: [col(c, 'Discover', { width: 'fill_container', gap: 16 }, top), list(c, rows)] });
S['11'] = c => home(c, [tabsLO(c, 0), area(c)], localRows(c));
S['28'] = c => home(c, [tabsLO(c, 0), area(c)], [localRows(c)[0]]);
S['12'] = c => mobile(c, { title: 'Assemblies', content: [
  col(c, 'Discover', { width: 'fill_container', gap: 16 }, [tabsLO(c, 0), area(c)]),
  col(c, 'Empty', { width: 'fill_container', gap: 8, padding: [8, 0] }, [
    text(c, 'Try a wider area', { name: 'Title', size: 16, weight: '600' }),
    text(c, 'No assemblies are within your selected radius.', { name: 'Body', w: 'fill_container', fill: '$text-secondary', size: '$type-body', lh: 1.45 }),
    frame('Quiet wrap', {}, [ref(REF.quiet, 'Quiet action', { padding: [10, 0] }, { tqY6C: { content: 'Change area' } })]),
  ]),
  col(c, 'People', { width: 'fill_container', gap: 4 }, [label(c, 'People nearby'), listRow(c, { icn: 'user-round', title: 'Marta', meta: 'CABA · Visible nearby', trail: 'message-circle' })]),
] });
S['13'] = c => mobile(c, { title: 'Set your area', sub: 'Local discovery uses a city and radius. Your precise location is never shown.', content: [
  col(c, 'City', { width: 'fill_container', gap: 8 }, [text(c, 'City', { name: 'Field label', fill: '$text-secondary', size: '$type-label' }), input(c, 'Search city'), ref(REF.quiet, 'Quiet action', { padding: [10, 0] }, { tqY6C: { content: 'Use my location' } })]),
  col(c, 'Radius', { width: 'fill_container', gap: 8 }, [
    row(c, 'Radius head', { width: 'fill_container', justifyContent: 'space_between', alignItems: 'center' }, [text(c, 'Search radius', { name: 'Field label', fill: '$text-secondary', size: '$type-label' }), text(c, '25 km', { name: 'Value', size: '$type-h3', weight: '600' })]),
    frame('Slider', { width: 'fill_container', height: 24, layout: 'none' }, [
      frame('Track', { x: 0, y: 10, width: 342, height: 4, fill: '$muted', cornerRadius: 999 }),
      frame('Fill', { x: 0, y: 10, width: 86, height: 4, fill: '$accent-primary', cornerRadius: 999 }),
      { type: 'ellipse', id: nid(), x: 74, y: 0, name: 'Thumb', width: 24, height: 24, fill: '$surface-elevated', stroke: '$accent-primary', strokeWidth: 2,
        effect: { type: 'shadow', shadowType: 'outer', color: '$neomorph-dark', offset: { x: 1, y: 2 }, blur: 6 } },
    ]),
  ]),
], acts: [primary(c, 'Save area')] });
S['14'] = c => mobile(c, { title: 'Assemblies', content: [col(c, 'Discover', { width: 'fill_container', gap: 16 }, [tabsLO(c, 0)]), list(c, [skeletonRow(c), skeletonRow(c), skeletonRow(c)])] });
const stateError = (c, t, b, glyph, glyphFill) => ref(REF.error, 'Error', { width: 'fill_container' }, {
  D2Jcgg: { content: t }, ...(b ? { kWPtq: { content: b } } : {}), ...(glyph ? { SgxY2: { icon: glyph, fill: glyphFill } } : {}),
});
const stateEmpty = (c, glyph, t, b) => ref(REF.empty, 'Empty', { width: 'fill_container' }, { dOuKO: { icon: glyph }, OHuov: { content: t }, mnrmq: { content: b } });
S['15'] = c => mobile(c, { title: 'Assemblies', content: [spacer(), stateError(c, 'Discovery failed')] });
S['16'] = c => mobile(c, { title: 'Assemblies', content: [tabsLO(c, 1), list(c, [listRow(c, { icn: 'globe', title: 'Qahal Español', meta: 'Online' })])] });
S['38'] = c => mobile(c, { title: 'Assemblies', content: [tabsLO(c, 1), spacer(), stateEmpty(c, 'globe', 'No online assemblies yet', 'Create one, or try again later.'), frame('Center', { width: 'fill_container', justifyContent: 'center' }, [quiet(c, 'Refresh')])] });

S['17'] = c => mobile(c, { back: T(c, 'Assemblies', 'קהילות'), title: T(c, 'Qahal Palermo', 'קהל פלרמו'), sub: T(c, 'Local assembly · Buenos Aires', 'קהילה מקומית · בואנוס איירס'), content: [
  list(c, [
    fact(c, T(c, 'Leader', 'מנהיג'), T(c, 'David · verified', 'דוד · מאומת')),
    fact(c, T(c, 'Established', 'נוסדה'), '2019'),
    fact(c, T(c, 'Place', 'מקום'), T(c, 'Buenos Aires', 'בואנוס איירס')),
    fact(c, T(c, 'Members', 'חברים'), T(c, '38 people', '38 אנשים')),
  ]),
  caption(c, T(c, 'The meeting link is private. Accepted members see the weekly details.', 'קישור המפגש פרטי. חברים שהתקבלו רואים את פרטי המפגש השבועי.'), 'lock-keyhole'),
], acts: [primary(c, T(c, 'Request to join', 'בקשה להצטרף'))] });
const pending = (c, overlay) => mobile(c, { back: 'Qahal Palermo', title: 'Request pending', sub: 'We’ll let you know when the leaders respond.', content: [
  list(c, [fact(c, 'Assembly', 'Qahal Palermo'), fact(c, 'Status', 'Under review', '$status-warning'), fact(c, 'Submitted', 'Today')]),
  caption(c, 'You can belong to one assembly at a time.'),
], acts: [quiet(c, 'Withdraw request')], overlay });
S['18'] = c => pending(c);
S['18B'] = c => pending(c, withSheet(sheet(c, 'Withdraw sheet', 'Withdraw request?', 520, [
  text(c, 'The leaders of Qahal Palermo will no longer see your request. You can ask to join again later.', { name: 'Body', w: 'fill_container', fill: '$text-secondary', size: 15, lh: 1.5 }),
  spacer(),
  actions(c, [primary(c, 'Withdraw', { fill: '$destructive' }), quiet(c, 'Cancel')]),
])));
S['37'] = c => mobile(c, { back: T(c, 'Assemblies', 'קהילות'), title: T(c, 'Qahal Palermo', 'קהל פלרמו'), sub: T(c, 'Member · Buenos Aires', 'חבר · בואנוס איירס'), content: [
  list(c, [
    fact(c, T(c, 'Weekly gathering', 'מפגש שבועי'), T(c, 'Friday · 19:30', 'שישי · 19:30')),
    fact(c, T(c, 'Meeting link', 'קישור למפגש'), 'meet.example/qahal-palermo', '$accent-deep'),
  ]),
  caption(c, T(c, 'Only accepted members see this link.', 'רק חברים שהתקבלו רואים קישור זה.'), 'lock-keyhole'),
], acts: [primary(c, T(c, 'Copy meeting link', 'העתקת קישור המפגש'))] });
S['36'] = c => mobile(c, { title: 'Assemblies', content: [
  col(c, 'Restriction', { width: 'fill_container', gap: 8 }, [
    text(c, 'Path · Starting', { name: 'Eyebrow', fill: '$text-secondary', size: '$type-label', weight: '600' }),
    text(c, 'Keep learning before joining', { name: 'Title', w: 'fill_container', size: '$type-h2', weight: '600', font: display(c), lh: 1.2 }),
    text(c, 'Join requests and people contact stay closed until the remaining questions are complete.', { name: 'Body', w: 'fill_container', fill: '$text-secondary', size: 15, lh: 1.5 }),
  ]),
], acts: [primary(c, 'Continue onboarding'), quiet(c, 'Explore assemblies')] });

S['30'] = c => mobile(c, { title: 'Your assembly', sub: 'Start a gathering or find an existing assembly.', acts: [primary(c, 'Create assembly'), quiet(c, 'Search assemblies')] });
const search41 = c => [input(c, T(c, 'Search name or city', 'חיפוש לפי שם או עיר')), col(c, 'Discover', { width: 'fill_container', gap: 16 }, [tabsLO(c, 0), area(c)]), list(c, localRows(c, 'belgrano'))];
S['41'] = c => mobile(c, { title: 'Assemblies', content: search41(c), acts: [quiet(c, 'Create assembly')] });
S['19'] = c => {
  const create = sheet(c, 'Create assembly sheet', T(c, 'Create assembly', 'יצירת קהילה'), 330, [
    tabsLO(c, 0),
    field(c, T(c, 'Assembly name', 'שם הקהילה'), T(c, 'Qahal Palermo', 'קהל פלרמו'), 'users'),
    field(c, T(c, 'City', 'עיר'), T(c, 'Buenos Aires', 'בואנוס איירס'), 'map-pin'),
    caption(c, T(c, 'Meeting links stay private.', 'קישורי מפגש נשארים פרטיים.'), 'lock-keyhole'),
    spacer(),
    primary(c, T(c, 'Create assembly', 'יצירת קהילה')),
  ]);
  return mobile(c, { title: T(c, 'Assemblies', 'קהילות'), content: search41(c), overlay: withSheet(create) });
};
const manageTabs = (c, on) => tabs(c, [T(c, 'Qahal', 'קהל'), T(c, 'People', 'אנשים'), T(c, 'Requests · 2', 'בקשות · 2')], on);
const manage = (c, on, content, acts = [], overlay) => mobile(c, { title: T(c, 'Manage', 'ניהול'), sub: T(c, 'Qahal Palermo · Buenos Aires', 'קהל פלרמו · בואנוס איירס'), content: [manageTabs(c, on), ...content], acts, overlay });
S['20'] = c => manage(c, 0, [
  field(c, T(c, 'Name', 'שם'), T(c, 'Qahal Palermo', 'קהל פלרמו'), 'users'),
  field(c, T(c, 'Established', 'נוסדה'), '2019', 'calendar'),
  list(c, [
    fact(c, T(c, 'Meeting time', 'שעת מפגש'), T(c, 'Friday · 19:30', 'שישי · 19:30')),
    fact(c, T(c, 'Meeting link', 'קישור למפגש'), T(c, 'Members only', 'חברים בלבד')),
  ]),
], [primary(c, T(c, 'Save changes', 'שמירת שינויים'))]);
const people = (c, overlay) => manage(c, 1, [
  list(c, [
    listRow(c, { icn: 'user-round', title: T(c, 'David', 'דוד'), meta: T(c, 'Leader · verified', 'מנהיג · מאומת'), trail: 'badge-check', trailFill: '$accent-deep' }),
    listRow(c, { icn: 'user-round', title: T(c, 'Rut', 'רות'), meta: T(c, 'Member', 'חברה') }),
    listRow(c, { icn: 'user-round', title: T(c, 'Miriam', 'מרים'), meta: T(c, 'Member', 'חברה') }),
  ]),
  quiet(c, T(c, 'Add person', 'הוספת אדם'), { padding: [10, 0] }),
], [], overlay);
S['21'] = c => people(c);
S['21B'] = c => people(c, withSheet(sheet(c, 'Add person sheet', T(c, 'Add person', 'הוספת אדם'), 520, [
  field(c, T(c, 'Username', 'שם משתמש'), '@', 'user-plus'),
  caption(c, T(c, 'They join Qahal Palermo as a member.', 'הם מצטרפים לקהל פלרמו כחברים.')),
  spacer(),
  primary(c, T(c, 'Add person', 'הוספת אדם')),
])));
S['22'] = c => manage(c, 2, [
  list(c, [
    listRow(c, { icn: 'user-round', title: T(c, 'Lea', 'לאה'), meta: T(c, 'Age 29 · Contact available', 'גיל 29 · ניתן ליצור קשר') }),
    listRow(c, { icn: 'user-round', title: T(c, 'Yonatan', 'יונתן'), meta: T(c, 'Age 34 · Contact available', 'גיל 34 · ניתן ליצור קשר') }),
  ]),
]);
S['31'] = c => mobile(c, { title: 'Manage', content: [spacer(), stateError(c, 'Could not load')] });
S['23'] = c => mobile(c, { back: 'Requests', title: 'Lea', sub: 'Requested to join Qahal Palermo.', content: [
  list(c, [fact(c, 'Sex', 'Female'), fact(c, 'Age', '29'), fact(c, 'Location', 'Buenos Aires'), fact(c, 'Contact', 'Telegram', '$accent-deep')]),
], acts: [primary(c, 'Accept'), quiet(c, 'Decline')] });
S['24'] = c => mobile(c, { title: 'Endorsement', sub: 'Ariel asks to be verified as a congregation leader.', content: [
  list(c, [fact(c, 'Assembly', 'Qahal Shalom'), fact(c, 'Submitted', 'Today')]),
  caption(c, 'Your response is private. Another verified leader must also endorse Ariel.', 'lock-keyhole'),
], acts: [primary(c, 'Review request')] });
S['25'] = c => mobile(c, { back: 'Endorsement', title: 'Ariel', sub: 'Confirm whether Ariel is known to serve as a congregation leader.', content: [
  list(c, [fact(c, 'Assembly', 'Qahal Shalom'), fact(c, 'City', 'Rosario'), fact(c, 'Second endorser', 'Yosef Ben-David')]),
  caption(c, 'If an endorser declines, the applicant can contact support.'),
], acts: [primary(c, 'Endorse'), quiet(c, 'Decline')] });
S['26'] = c => mobile(c, { title: 'Profile', sub: 'Choose what you share.', content: [
  field(c, 'Name', 'Marta', 'user-round'),
  col(c, 'Settings', { width: 'fill_container' }, [
    fact(c, 'Path in the Emunah', 'Emunah · Kehilah'),
    toggleRow(c, 'Visible nearby', 'Let nearby people discover this profile.', false),
    toggleRow(c, 'Telegram contact', 'Share contact with nearby people.', true),
  ]),
] });
S['27'] = c => S['26']({ ...c, dark: true });
S['29'] = c => access({ ...c, dark: true }, false);
S['32'] = c => mobile(c, { nav: false, center: true, content: [frame('Center', { width: 'fill_container', justifyContent: 'center' }, [ref(REF.skeleton, 'Skeleton')])] });
S['33'] = c => mobile(c, { nav: false, center: true, content: [stateError(c, 'Telegram required', 'Open Assemblies from Telegram to continue.', 'send', '$accent-deep')] });

function webBody(c, rail, main, railW) {
  return row(c, 'Desk body', { width: 'fill_container', height: 'fill_container', padding: [40, 64, 32, 64] }, [
    col(c, 'Rail', { width: railW, height: 'fill_container', gap: 24, padding: c.he ? [0, 0, 0, 40] : [0, 40, 0, 0] }, rail),
    frame('Divider', { width: 1, height: 'fill_container', fill: '$border-subtle' }),
    col(c, 'Main', { width: 'fill_container', height: 'fill_container', gap: 32, padding: c.he ? [0, 56, 0, 0] : [0, 0, 0, 56] }, main),
  ]);
}
const webTitle = (c, t, s) => header(c, t, s, { size: '$type-assembly-title' });
S['39'] = c => web(c, webBody(c, [
  webTitle(c, T(c, 'Assemblies', 'קהילות'), T(c, 'Find a local or online gathering.', 'מצאו קהילה מקומית או מקוונת.')),
  input(c, T(c, 'Search by name or city', 'חיפוש לפי שם או עיר')),
  col(c, 'Discover', { width: 'fill_container', gap: 16 }, [tabsLO(c, 0), area(c)]),
  list(c, localRows(c).map((r, i) => Object.assign(r, { padding: [16, 12], ...(i === 0 ? { fill: '$muted', cornerRadius: 12, stroke: '#00000000' } : {}) }))),
], [
  webTitle(c, T(c, 'Qahal Palermo', 'קהל פלרמו'), T(c, 'Local assembly · Buenos Aires', 'קהילה מקומית · בואנוס איירס')),
  row(c, 'Columns', { width: 'fill_container', gap: 56 }, [
    col(c, 'Facts', { width: 'fill_container' }, [
      fact(c, T(c, 'Leader', 'מנהיג'), T(c, 'David · verified', 'דוד · מאומת')),
      fact(c, T(c, 'Established', 'נוסדה'), '2019'),
      fact(c, T(c, 'Place', 'מקום'), T(c, 'Buenos Aires', 'בואנוס איירס')),
      fact(c, T(c, 'Members', 'חברים'), T(c, '38 people', '38 אנשים')),
    ]),
    col(c, 'Gathering', { width: 300, gap: 12 }, [
      label(c, T(c, 'Next gathering', 'המפגש הבא')),
      text(c, T(c, 'Friday · 19:30', 'שישי · 19:30'), { name: 'Time', size: '$type-h2', weight: '600', font: display(c) }),
      text(c, T(c, 'The meeting link becomes visible after a join request is accepted.', 'קישור המפגש נחשף לאחר שבקשת ההצטרפות מתקבלת.'), { name: 'Body', w: 'fill_container', fill: '$text-secondary', size: '$type-body', lh: 1.5 }),
      frame('Gap', { width: 1, height: 8 }),
      primary(c, T(c, 'Request to join', 'בקשה להצטרף')),
      frame('Center', { width: 'fill_container', justifyContent: 'center' }, [quiet(c, T(c, 'View privacy policy', 'צפייה במדיניות הפרטיות'))]),
    ]),
  ]),
  caption(c, T(c, 'Leaders review requests privately. One congregation membership at a time.', 'המנהיגים בוחנים בקשות באופן פרטי. חברות בקהילה אחת בכל פעם.'), 'lock-keyhole'),
], 400));
S['40'] = c => {
  const item = (icn, l, on, count) => row(c, 'Menu item', { width: 'fill_container', ...(on ? { fill: '$muted' } : {}), cornerRadius: 12, gap: 12, padding: [10, 12], alignItems: 'center' }, [
    icon('Glyph', icn, 18, on ? '$accent-deep' : '$text-secondary'),
    text(c, l, { name: 'Label', w: 'fill_container', fill: on ? '$text-primary' : '$text-secondary', size: 15, weight: on ? '600' : 'normal' }),
    count && text(c, count, { name: 'Count', fill: '$accent-deep', size: '$type-label', weight: '600' }),
  ]);
  return web(c, webBody(c, [
    webTitle(c, T(c, 'Manage', 'ניהול'), T(c, 'Qahal Palermo', 'קהל פלרמו')),
    col(c, 'Menu', { width: 'fill_container', gap: 4 }, [
      item('house', T(c, 'Assembly', 'קהילה'), true),
      item('users', T(c, 'People', 'אנשים'), false),
      item('inbox', T(c, 'Requests', 'בקשות'), false, '2'),
    ]),
  ], [
    row(c, 'Main head', { width: 'fill_container', justifyContent: 'space_between', alignItems: 'center' }, [
      webTitle(c, T(c, 'Qahal Palermo', 'קהל פלרמו'), T(c, 'Local assembly · Buenos Aires', 'קהילה מקומית · בואנוס איירס')),
      primary(c, T(c, 'Save changes', 'שמירת שינויים'), { width: 200 }),
    ]),
    row(c, 'Top sections', { width: 'fill_container', gap: 56 }, [
      col(c, 'Identity', { width: 'fill_container', gap: 16 }, [
        label(c, T(c, 'Identity', 'זהות')),
        input(c, T(c, 'Qahal Palermo', 'קהל פלרמו'), 'users', true),
        input(c, T(c, 'Buenos Aires', 'בואנוס איירס'), 'map-pin', true),
        input(c, '2019', 'calendar', true),
      ]),
      col(c, 'Membership', { width: 'fill_container', gap: 16 }, [
        label(c, T(c, 'Membership', 'חברות')),
        list(c, [fact(c, T(c, 'Accepted members', 'חברים שהתקבלו'), '38')]),
        frame('Quiet wrap', {}, [ref(REF.quiet, 'Quiet action', { padding: [4, 0] }, { tqY6C: { content: T(c, 'Manage people', 'ניהול אנשים'), ...font(c) } })]),
      ]),
    ]),
    row(c, 'Bottom sections', { width: 'fill_container', gap: 56 }, [
      col(c, 'Gathering', { width: 'fill_container', gap: 8 }, [
        label(c, T(c, 'Gathering', 'מפגש')),
        list(c, [fact(c, T(c, 'Meeting time', 'שעת מפגש'), T(c, 'Friday · 19:30', 'שישי · 19:30')), fact(c, T(c, 'Meeting link', 'קישור למפגש'), T(c, 'Members only', 'חברים בלבד'))]),
      ]),
      col(c, 'Visibility', { width: 'fill_container', gap: 8 }, [
        label(c, T(c, 'Visibility', 'נראוּת')),
        list(c, [
          toggleRow(c, T(c, 'Visible in local discovery', 'גלויה בגילוי מקומי'), T(c, 'People within the selected radius may request to join.', 'אנשים בטווח שנבחר יכולים לבקש להצטרף.'), true),
          toggleRow(c, T(c, 'Meeting link privacy', 'פרטיות קישור המפגש'), T(c, 'Keep the gathering URL limited to accepted members.', 'קישור המפגש נשאר זמין רק לחברים שהתקבלו.'), true),
        ]),
      ]),
    ]),
  ], 300));
};

const DESC = {
  '01': 'Splash', '02': 'Access invitation', '03': 'Access invalid', '04': 'Carousel 1', '05': 'Emunah state', '06': 'Leader endorsement', '07': 'Questions',
  '08': 'Name', '08B': 'Gender', '09': 'City', '10': 'Visibility', '11': 'Home Local populated', '12': 'Empty + people', '13': 'No area', '14': 'Loading',
  '15': 'Error', '16': 'Home Online', '17': 'Congregation detail', '18': 'Request pending', '18B': 'Withdraw request · confirm', '19': 'Create assembly · Bottom sheet', '20': 'Manage · Qahal',
  '21': 'Manage · People', '21B': 'Manage · Add person', '22': 'Manage · Requests', '23': 'Request detail', '24': 'Endorsement on Home', '25': 'Endorse or decline', '26': 'Profile',
  '27': 'Profile · dark', '28': 'Home Local · dark', '29': 'Access · dark', '30': 'Leader · Create or search', '31': 'Manage error', '32': 'Access loading',
  '33': 'Access error', '34': 'Carousel 2', '35': 'Carousel 3', '36': 'Starting restriction', '37': 'Member meeting link', '38': 'Online empty',
  '39': 'Desktop · directory + detail', '40': 'Desktop · manage', '41': 'Leader · Search assemblies',
};
function screenFrame(key, variant) {
  const c = { dark: variant === 'dark' || key === '28', he: variant === 'he' };
  const label = `DAVAR-ASSEMBLIES-${key} v2${variant ? ` · ${variant}` : ''}`;
  const desc = `${DESC[key]}${variant === 'dark' ? ' · dark' : variant === 'he' ? ' · Hebrew RTL' : ''}`;
  const screen = S[key](c);
  screen.name = `${label} screen`;
  return frame(label, { layout: 'vertical', gap: 8 }, [
    text({}, label, { name: `${label} id`, fill: '$accent-deep', size: 11, weight: '600', ls: 0.4 }),
    text({}, desc, { name: `${label} t`, fill: '$text-secondary', size: 13 }),
    screen,
  ]);
}
function lane(name, laneLabel, items, arrows = true) {
  const kids = [];
  items.forEach(([k, v], i) => {
    if (i && arrows) kids.push(ref(REF.arrow, 'to'));
    kids.push(screenFrame(k, v));
  });
  return frame(name, { layout: 'vertical', gap: 12 }, [
    text({}, laneLabel, { name: 'Lane', fill: '$accent-deep', size: 12, weight: '600', ls: 1.2 }),
    frame('Screens', { gap: 40 }, kids),
  ]);
}

const components = buildComponents();
const KEY = ['11', '17', '37', '19', '20', '21', '22'];
const L = ks => ks.map(k => [k]);
const section = {
  type: 'frame', id: nid(), x: 0, y: SECTION_Y, name: SECTION, width: 5600, fill: '$canvas', layout: 'vertical', gap: 32, padding: 48,
  children: [
    text({}, '08b — ASSEMBLIES / QAHAL · REDESIGN V2', { name: 'A eyebrow', fill: '$accent-deep', size: 12, weight: '600', ls: 1.4 }),
    text({}, 'Qahal UX · calmer v2 (approved Dec 10, 2026; implementation reference)', { name: 'A title', font: '$font-display', size: 32 }),
    text({}, 'Same flows and information as 08, with fewer boxes. One row pattern (Row/List v2) for assemblies, people and requests. One key-value line (Fact/Line v2) for details. Quiet underline tabs (Tab/Quiet v2). One back link (Header/Back v2). Titles are Manrope 600 on the existing title scale: left-aligned on task screens, centered on hero screens (splash, welcome, carousel). Exactly one primary button per screen, anchored above the navigation; secondary actions are quiet text buttons. Neumorph stays on the primary button and access code; glass stays on the navigation. Dark and Hebrew RTL variants of the key screens sit in the last three lanes.', { name: 'A intro', w: 'fill_container', fill: '$text-secondary', size: 15, lh: 1.5 }),
    lane('FLOW — First-time entry · Mobile · v2', 'Mobile · 390×844', L(['01', '02', '03', '04', '05', '06', '07', '08', '08B', '09', '10'])),
    lane('FLOW — Discover · Mobile · v2', 'Mobile · 390×844', L(['11', '12', '13', '14', '15', '16', '17', '18', '18B'])),
    lane('FLOW — Lead and manage · Mobile · v2', 'Mobile · 390×844', L(['30', '41', '19', '20', '21', '21B', '22', '23', '24', '25'])),
    lane('FLOW — Profile and themes · Mobile · v2', 'Mobile · 390×844', L(['26', '27', '28', '29', '31'])),
    lane('FLOW — Shell states · Mobile · v2', 'Mobile · 390×844', L(['32', '33', '34', '35', '36', '37', '38'])),
    lane('FLOW — Discover · Web · v2', 'Web · 1280×800', L(['39', '40'])),
    lane('VARIANTS — Key screens · dark · v2', 'Mobile · 390×844 · dark', KEY.map(k => [k, 'dark']), false),
    lane('VARIANTS — Key screens · Hebrew RTL · v2', 'Mobile · 390×844 · עברית', KEY.map(k => [k, 'he']), false),
    lane('VARIANTS — Web · dark and Hebrew RTL · v2', 'Web · 1280×800 · dark · עברית', [['39', 'dark'], ['40', 'dark'], ['39', 'he'], ['40', 'he']], false),
  ],
};
doc.children.push(...components, section);
fs.writeFileSync(penPath, JSON.stringify(doc, null, 2));
console.log(`wrote ${components.length} components and section ${section.id} (${seq} id draws)`);

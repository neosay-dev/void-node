// Viewport, node/edge rendering, pointer interactions, node operations.
import { doc, view, sel, snap, emit, uid } from './store';
import { get, put, save } from './storage';
import { esc } from './ui';
import type { N, Kind } from './types';

const $ = (id: string) => document.getElementById(id)!;
export const stage = $('stage'), world = $('world'), nodesEl = $('nodes'), box = $('box');
const svg = $('edges') as unknown as SVGSVGElement;
const NS = 'http://www.w3.org/2000/svg';
export const st = { focus: false, selEdge: null as string | null, editing: false, editingId: null as string | null };
const els = new Map<string, HTMLElement>(), edgeEls = new Map<string, SVGGElement>();
const byId = (id: string) => doc.nodes.find(n => n.id === id);
const SZ: Record<Kind, [number, number]> = { text: [220, 110], sticky: [180, 150], link: [240, 64], group: [420, 300], image: [280, 200] };

export const toWorld = (cx: number, cy: number) => { const r = stage.getBoundingClientRect(); return { x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k }; };
export const center = () => { const r = stage.getBoundingClientRect(); return toWorld(r.left + r.width / 2, r.top + r.height / 2); };
export function zoomAt(cx: number, cy: number, k: number) {
  const r = stage.getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
  const wx = (px - view.x) / view.k, wy = (py - view.y) / view.k;
  view.k = Math.min(3, Math.max(.1, k)); view.x = px - wx * view.k; view.y = py - wy * view.k;
}

// ---------- images ----------
export const urls = new Map<string, Promise<string>>();
const urlOf = (id: string) => { let p = urls.get(id); if (!p) { p = get<Blob>('blob:' + id).then(b => b ? URL.createObjectURL(b) : ''); urls.set(id, p); } return p; };
export async function addImage(f: Blob, at: { x: number; y: number }) {
  const id = uid(); await put('blob:' + id, f);
  const u = URL.createObjectURL(f); urls.set(id, Promise.resolve(u));
  const im = new Image(); im.src = u; await im.decode().catch(() => { });
  const s = Math.min(1, 320 / (im.naturalWidth || 320));
  addNode('image', at, { blob: id, w: Math.round((im.naturalWidth || 320) * s), h: Math.round((im.naturalHeight || 200) * s) + 28 });
}

// ---------- node ops ----------
export function addNode(kind: Kind, at: { x: number; y: number }, extra: Partial<N> = {}) {
  snap();
  const n: N = { id: uid(), kind, x: 0, y: 0, w: SZ[kind][0], h: SZ[kind][1], text: '', ...extra };
  n.x = at.x - n.w / 2; n.y = at.y - n.h / 2;
  doc.nodes.push(n); sel.clear(); sel.add(n.id); st.selEdge = null; emit();
  if (kind !== 'image') edit(n.id);
}
export function del() {
  if (st.selEdge) { snap(); doc.edges = doc.edges.filter(e => e.id !== st.selEdge); st.selEdge = null; emit(); return; }
  if (!sel.size) return;
  snap(); doc.nodes = doc.nodes.filter(n => !sel.has(n.id)); doc.edges = doc.edges.filter(e => !sel.has(e.a) && !sel.has(e.b)); sel.clear(); emit();
}
export function dup() {
  if (!sel.size) return; snap();
  const m = new Map<string, string>(), ns = doc.nodes.filter(n => sel.has(n.id)); sel.clear();
  for (const n of ns) { const c = { ...n, id: uid(), x: n.x + 24, y: n.y + 24 }; m.set(n.id, c.id); doc.nodes.push(c); sel.add(c.id); }
  for (const e of [...doc.edges]) if (m.has(e.a) && m.has(e.b)) doc.edges.push({ ...e, id: uid(), a: m.get(e.a)!, b: m.get(e.b)! });
  emit();
}
export function align(axis: 'x' | 'y') {
  const ns = doc.nodes.filter(n => sel.has(n.id)); if (ns.length < 2) return;
  snap(); const v = Math.min(...ns.map(n => n[axis])); ns.forEach(n => n[axis] = v); emit();
}
export function nudge(dx: number, dy: number) { if (!sel.size) return; snap(); doc.nodes.forEach(n => { if (sel.has(n.id)) { n.x += dx * 10; n.y += dy * 10; } }); emit(); }
export function navigate(dx: number, dy: number) {
  const cur = doc.nodes.find(n => sel.has(n.id));
  if (!cur) { const f = doc.nodes[0]; if (f) { sel.add(f.id); reveal(f); } return; }
  let best: N | undefined, bs = 1e9;
  for (const n of doc.nodes) {
    if (n === cur || n.kind === 'group') continue;
    const vx = n.x - cur.x, vy = n.y - cur.y, along = vx * dx + vy * dy; if (along <= 0) continue;
    const s = along + Math.abs(vx * dy - vy * dx) * 2; if (s < bs) { bs = s; best = n; }
  }
  if (best) { sel.clear(); sel.add(best.id); reveal(best); }
}
export function reveal(n: N) {
  const r = stage.getBoundingClientRect(), sx = n.x * view.k + view.x, sy = n.y * view.k + view.y;
  if (sx < 60 || sy < 60 || sx + n.w * view.k > r.width - 60 || sy + n.h * view.k > r.height - 60) {
    view.x = r.width / 2 - (n.x + n.w / 2) * view.k; view.y = r.height / 2 - (n.y + n.h / 2) * view.k;
  }
  draw();
}
export function fit() {
  const r = stage.getBoundingClientRect(), ns = doc.nodes;
  if (!ns.length) { view.x = view.y = 0; view.k = 1; draw(); save(); return; }
  const x1 = Math.min(...ns.map(n => n.x)), y1 = Math.min(...ns.map(n => n.y)), x2 = Math.max(...ns.map(n => n.x + n.w)), y2 = Math.max(...ns.map(n => n.y + n.h));
  view.k = Math.min(2, .85 * Math.min(r.width / (x2 - x1), r.height / (y2 - y1)));
  view.x = r.width / 2 - (x1 + x2) / 2 * view.k; view.y = r.height / 2 - (y1 + y2) / 2 * view.k; draw(); save();
}

// ---------- editing ----------
export function edit(id: string) {
  if (st.editing) return;
  const n = byId(id); if (!n) return; paint();
  const e = els.get(id); if (!e) return;
  const body = e.querySelector('.body') as HTMLElement, ta = document.createElement('textarea');
  ta.value = n.text; ta.placeholder = n.kind === 'link' ? 'https://' : n.kind === 'group' ? 'group name' : n.kind === 'image' ? 'caption' : 'write';
  body.replaceChildren(ta); st.editing = true; st.editingId = id; ta.focus();
  const one = n.kind === 'link' || n.kind === 'group' || n.kind === 'image';
  const done = (ok: boolean) => {
    if (!st.editing) return; st.editing = false; st.editingId = null;
    if (ok && ta.value !== n.text) { snap(); n.text = ta.value; emit(); }
    delete e.dataset.t; draw();
  };
  ta.onblur = () => done(true);
  ta.onkeydown = ev => {
    ev.stopPropagation();
    if (ev.key === 'Escape') done(false);
    else if (ev.key === 'Enter' && ((one && !ev.shiftKey) || ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); ta.blur(); }
  };
}

// ---------- rendering ----------
const md = (s: string) => esc(s).split('\n').map(l =>
  /^# /.test(l) ? `<h3>${l.slice(2)}</h3>` : /^- /.test(l) ? `<li>${l.slice(2)}</li>` : `<p>${l || '&nbsp;'}</p>`).join('')
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/_(.+?)_/g, '<i>$1</i>');
function inner(n: N) {
  if (n.kind === 'link') {
    if (!n.text) return '<span class="ph">double-click to set url</span>';
    const u = /^https?:\/\//.test(n.text) ? n.text : 'https://' + n.text; let h = n.text; try { h = new URL(u).host; } catch { }
    return `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(h)} ↗</a>`;
  }
  if (n.kind === 'group' || n.kind === 'image') return n.text ? esc(n.text) : `<span class="ph">${n.kind === 'group' ? 'untitled' : 'caption'}</span>`;
  return n.text ? md(n.text) : '<span class="ph">empty</span>';
}
function make(n: N) {
  const e = document.createElement('div'); e.className = 'node ' + n.kind; e.dataset.id = n.id;
  e.dataset.kind = n.kind; e.dataset.blob = n.blob || '';
  e.innerHTML = `<span class="tag">${n.kind}</span><div class="body"></div><i class="port"></i><i class="rz"></i>`;
  if (n.kind === 'image') { const img = document.createElement('img'); img.draggable = false; e.prepend(img); urlOf(n.blob!).then(u => img.src = u); }
  nodesEl.append(e); els.set(n.id, e); return e;
}
function anchors(a: N, b: N) {
  const r = b.x + b.w / 2 > a.x + a.w / 2;
  return { p1: { x: r ? a.x + a.w : a.x, y: a.y + a.h / 2 }, p2: { x: r ? b.x : b.x + b.w, y: b.y + b.h / 2 }, d: r ? 1 : -1 };
}
const curve = (p1: { x: number; y: number }, p2: { x: number; y: number }, d: number) => {
  const o = Math.max(40, Math.abs(p2.x - p1.x) / 2);
  return `M${p1.x} ${p1.y}C${p1.x + d * o} ${p1.y} ${p2.x - d * o} ${p2.y} ${p2.x} ${p2.y}`;
};
let raf = 0;
export const draw = () => { raf ||= requestAnimationFrame(() => { raf = 0; paint(); }); };
function paint() {
  world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`;
  stage.style.setProperty('--gs', 24 * view.k + 'px'); stage.style.setProperty('--gx', view.x + 'px'); stage.style.setProperty('--gy', view.y + 'px');
  const r = stage.getBoundingClientRect(), m = 200, vx = -view.x / view.k, vy = -view.y / view.k, vw = r.width / view.k, vh = r.height / view.k;
  const idx = new Map(doc.nodes.map(n => [n.id, n])), near = new Set<string>(sel);
  if (st.focus) for (const e of doc.edges) { if (sel.has(e.a)) near.add(e.b); if (sel.has(e.b)) near.add(e.a); }
  for (const n of doc.nodes) {
    const old = els.get(n.id);
    if (old && (old.dataset.kind !== n.kind || old.dataset.blob !== (n.blob || ''))) { old.remove(); els.delete(n.id); }
    const e = els.get(n.id) || make(n);
    const vis = sel.has(n.id) || (n.x + n.w > vx - m && n.x < vx + vw + m && n.y + n.h > vy - m && n.y < vy + vh + m);
    e.style.display = vis ? '' : 'none'; if (!vis) continue;
    e.style.transform = `translate(${n.x}px,${n.y}px)`; e.style.width = n.w + 'px'; e.style.height = n.h + 'px';
    e.classList.toggle('sel', sel.has(n.id)); e.classList.toggle('dim', st.focus && !near.has(n.id));
    if (st.editingId !== n.id && e.dataset.t !== n.text) { e.dataset.t = n.text; (e.querySelector('.body') as HTMLElement).innerHTML = inner(n); }
  }
  for (const [id, e] of els) if (!idx.has(id)) { e.remove(); els.delete(id); }
  for (const ed of doc.edges) {
    const a = idx.get(ed.a), b = idx.get(ed.b); if (!a || !b) continue;
    let g = edgeEls.get(ed.id);
    if (!g) {
      const id = ed.id; g = document.createElementNS(NS, 'g');
      g.innerHTML = '<path class="hit"/><path class="ln new" pathLength="1"/><text></text>'; svg.append(g); edgeEls.set(id, g);
      const gg = g; setTimeout(() => gg.querySelector('.ln')!.classList.remove('new'), 400);
      g.onpointerdown = ev => { ev.stopPropagation(); st.selEdge = id; sel.clear(); draw(); };
      g.ondblclick = ev => { ev.stopPropagation(); const e2 = doc.edges.find(x => x.id === id); if (!e2) return; const v = prompt('label', e2.label); if (v !== null && v !== e2.label) { snap(); e2.label = v; emit(); } };
    }
    const { p1, p2, d } = anchors(a, b), dd = curve(p1, p2, d);
    g.querySelectorAll('path').forEach(p => p.setAttribute('d', dd));
    const t = g.querySelector('text')!; t.setAttribute('x', String((p1.x + p2.x) / 2)); t.setAttribute('y', String((p1.y + p2.y) / 2 - 6)); t.textContent = ed.label;
    g.classList.toggle('on', st.selEdge === ed.id);
  }
  const live = new Set(doc.edges.map(e => e.id));
  for (const [id, g] of edgeEls) if (!live.has(id)) { g.remove(); edgeEls.delete(id); }
  $('empty').hidden = doc.nodes.length > 0;
  const zoom = document.getElementById('zoom-level');
  if (zoom) zoom.textContent = Math.round(view.k * 100) + '%';
  const count = document.getElementById('node-count');
  if (count) count.textContent = `${doc.nodes.length} nodes · ${doc.edges.length} connections`;
}

// ---------- pointer ----------
const pts = new Map<number, { x: number; y: number }>();
let mode: any = null, space = false;
const tmp = document.createElementNS(NS, 'path'); tmp.setAttribute('class', 'tmp'); svg.append(tmp);

stage.addEventListener('pointerdown', e => {
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const t = e.target as HTMLElement;
  if (pts.size === 2) { mode = { t: 'pinch' }; return; }
  if (t.tagName === 'TEXTAREA') return;
  st.selEdge = null;
  const nd = t.closest('.node') as HTMLElement | null;
  if (e.button === 1 || space || (e.pointerType === 'touch' && !nd)) { mode = { t: 'pan', x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; e.preventDefault(); return; }
  if (e.button !== 0) return;
  if (nd && t.classList.contains('port')) { mode = { t: 'link', id: nd.dataset.id }; stage.classList.add('linking'); return; }
  if (nd && t.classList.contains('rz')) { const n = byId(nd.dataset.id!)!; mode = { t: 'rz', n, sx: e.clientX, sy: e.clientY, w: n.w, h: n.h, s: false }; return; }
  if (nd) {
    const id = nd.dataset.id!;
    if (e.shiftKey) sel.has(id) ? sel.delete(id) : sel.add(id); else if (!sel.has(id)) { sel.clear(); sel.add(id); }
    const ids = new Set(sel);
    for (const g of doc.nodes) if (g.kind === 'group' && sel.has(g.id))   // groups carry what they contain
      for (const n of doc.nodes) if (n.kind !== 'group' && n.x >= g.x && n.y >= g.y && n.x + n.w <= g.x + g.w && n.y + n.h <= g.y + g.h) ids.add(n.id);
    mode = { t: 'drag', sx: e.clientX, sy: e.clientY, s: false, o: [...ids].map(i => { const n = byId(i)!; return [n, n.x, n.y]; }) };
    draw(); return;
  }
  if (!e.shiftKey) sel.clear();
  mode = { t: 'box', x: e.clientX, y: e.clientY, base: new Set(sel) }; draw();
});
addEventListener('pointermove', e => {
  if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!mode) return;
  const m = mode;
  if (m.t === 'pinch') {
    if (pts.size < 2) return;
    const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (m.d) { zoomAt(mx, my, view.k * d / m.d); view.x += mx - m.mx; view.y += my - m.my; }
    m.d = d; m.mx = mx; m.my = my;
  } else if (m.t === 'pan') { view.x = m.vx + e.clientX - m.x; view.y = m.vy + e.clientY - m.y; }
  else if (m.t === 'drag') {
    const dx = (e.clientX - m.sx) / view.k, dy = (e.clientY - m.sy) / view.k;
    if (!m.s && Math.hypot(dx, dy) * view.k > 3) { snap(); m.s = true; }
    if (m.s) for (const [n, x, y] of m.o) { n.x = x + dx; n.y = y + dy; }
  } else if (m.t === 'rz') {
    if (!m.s) { snap(); m.s = true; }
    m.n.w = Math.max(60, m.w + (e.clientX - m.sx) / view.k); m.n.h = Math.max(40, m.h + (e.clientY - m.sy) / view.k);
  } else if (m.t === 'link') {
    const a = byId(m.id)!, p = toWorld(e.clientX, e.clientY), s = { x: a.x + a.w, y: a.y + a.h / 2 };
    tmp.setAttribute('d', curve(s, p, p.x >= s.x ? 1 : -1));
  } else if (m.t === 'box') {
    const r = stage.getBoundingClientRect(), x1 = Math.min(m.x, e.clientX), y1 = Math.min(m.y, e.clientY), x2 = Math.max(m.x, e.clientX), y2 = Math.max(m.y, e.clientY);
    box.hidden = false; box.style.cssText = `left:${x1 - r.left}px;top:${y1 - r.top}px;width:${x2 - x1}px;height:${y2 - y1}px`;
    const a = toWorld(x1, y1), b = toWorld(x2, y2); sel.clear(); m.base.forEach((i: string) => sel.add(i));
    for (const n of doc.nodes) if (n.x < b.x && n.x + n.w > a.x && n.y < b.y && n.y + n.h > a.y) sel.add(n.id);
  }
  draw();
});
const up = (e: PointerEvent) => {
  pts.delete(e.pointerId);
  const m = mode; if (!m) return;
  if (m.t === 'pinch' && pts.size >= 2) return;
  if (m.t === 'link') {
    const to = (document.elementFromPoint(e.clientX, e.clientY)?.closest('.node') as HTMLElement | null)?.dataset.id;
    if (e.type !== 'pointercancel' && to && to !== m.id && !doc.edges.some(x => (x.a === m.id && x.b === to) || (x.a === to && x.b === m.id))) { snap(); doc.edges.push({ id: uid(), a: m.id, b: to, label: '' }); emit(); }
    tmp.removeAttribute('d'); stage.classList.remove('linking');
  }
  if (m.t === 'drag' && m.s || m.t === 'rz' && m.s) emit(); else save();
  box.hidden = true; mode = null; draw();
};
addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('blur', () => { space = false; stage.classList.remove('pan'); });

stage.addEventListener('wheel', e => {
  e.preventDefault();
  const mouse = e.deltaMode === 1 || (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 40);
  if (e.ctrlKey || mouse) zoomAt(e.clientX, e.clientY, view.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)));
  else { view.x -= e.deltaX; view.y -= e.deltaY; }
  draw(); save();
}, { passive: false });
stage.addEventListener('dblclick', e => {
  const nd = (e.target as HTMLElement).closest('.node') as HTMLElement | null;
  if (nd) edit(nd.dataset.id!); else addNode('text', toWorld(e.clientX, e.clientY));
});
addEventListener('keydown', e => { if (e.code === 'Space' && !st.editing && !(e.target instanceof HTMLInputElement)) { space = true; stage.classList.add('pan'); e.preventDefault(); } });
addEventListener('keyup', e => { if (e.code === 'Space') { space = false; stage.classList.remove('pan'); } });

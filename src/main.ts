import './style.css';
// Wiring: commands, shortcuts, toolbar, paste/drop, import/export, boot.
import { doc, view, sel, snap, undo, redo, load, on, uid } from './store';
import { get, put, save } from './storage';
import { stage, st, draw, toWorld, center, zoomAt, addNode, addImage, edit, del, dup, align, navigate, nudge, fit, reveal } from './canvas';
import { icons, openPalette, openMenu, type Cmd } from './ui';
import type { Doc, View } from './types';
import { parseProject } from './project';

on(() => { if (st.selEdge && !doc.edges.some(e => e.id === st.selEdge)) st.selEdge = null; draw(); save(); });
const $ = (id: string) => document.getElementById(id)!;
const ic = (k: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square">${icons[k]}</svg>`;
$('brand').innerHTML = `<svg viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="9" cy="12" r="6.5"/><path d="M15.5 12H24"/><rect x="23" y="10.5" width="3" height="3"/></svg><span>VOID NODE</span>`;

const report = (message: string) => { $('operation-status').textContent = message; };
const run = (action: () => void | Promise<void>) => { report(''); Promise.resolve().then(action).catch(e => report(e instanceof Error ? e.message : 'Operation failed')); };
function pick(accept: string, cb: (f: File) => void | Promise<void>) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => { const f = i.files?.[0]; if (f) run(() => cb(f)); }; i.click(); }
const toggleFocus = () => { st.focus = !st.focus; draw(); };
const theme = () => { const d = document.documentElement; d.dataset.theme = d.dataset.theme === 'paper' ? 'void' : 'paper'; try { localStorage.setItem('vn-theme', d.dataset.theme); } catch { report('Theme could not be saved'); } };
async function exportJSON() {
  const snapshot = structuredClone(doc);
  const blobs: Record<string, string> = {};
  for (const n of snapshot.nodes) if (n.blob && !blobs[n.blob]) {
    const b = await get<Blob>('blob:' + n.blob);
    if (!b) throw new Error('An image is missing; backup could not be created');
    blobs[n.blob] = await new Promise<string>((resolve, reject) => { const f = new FileReader(); f.onload = () => resolve(f.result as string); f.onerror = () => reject(f.error); f.readAsDataURL(b); });
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ doc: snapshot, blobs })], { type: 'application/json' })); a.download = 'void-node.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importJSON(f: File) {
  const j = parseProject(JSON.parse(await f.text()));
  const images = new Map<string, string>();
  for (const [id, u] of Object.entries(j.blobs)) {
    const next = uid();
    await put('blob:' + next, await (await fetch(u)).blob());
    images.set(id, next);
  }
  for (const n of j.doc.nodes) if (n.blob) n.blob = images.get(n.blob)!;
  snap(); st.selEdge = null; load(j.doc); fit();
}
const zoom = (factor: number) => { const r = stage.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, view.k * factor); draw(); save(); };
addEventListener('save-status', e => { $('save-status').textContent = (e as CustomEvent<string>).detail; });
$('board-actions').onclick = e => {
  const action = (e.target as HTMLElement).closest('button')?.dataset.action;
  if (action === 'in') zoom(1.2); else if (action === 'out') zoom(1 / 1.2);
  else if (action === 'fit') fit(); else if (action === 'theme') theme();
  else if (action === 'export') run(exportJSON); else if (action === 'import') pick('.json', importJSON);
};

const cmds: Cmd[] = [
  { name: 'New text', run: () => addNode('text', center()) }, { name: 'New sticky', run: () => addNode('sticky', center()) },
  { name: 'New link', run: () => addNode('link', center()) }, { name: 'New group', run: () => addNode('group', center()) },
  { name: 'Add image', run: () => pick('image/*', f => addImage(f, center())) },
  { name: 'Undo', key: 'Ctrl Z', run: undo }, { name: 'Redo', key: 'Ctrl Shift Z', run: redo },
  { name: 'Duplicate', key: 'Ctrl D', run: dup }, { name: 'Delete', key: 'Del', run: del },
  { name: 'Align left', run: () => align('x') }, { name: 'Align top', run: () => align('y') },
  { name: 'Focus mode', key: 'F', run: toggleFocus }, { name: 'Fit view', run: fit }, { name: 'Toggle paper theme', run: theme },
  { name: 'Zoom in', run: () => zoom(1.2) }, { name: 'Zoom out', run: () => zoom(1 / 1.2) },
  { name: 'Export JSON', run: () => run(exportJSON) }, { name: 'Import JSON', run: () => pick('.json', importJSON) },
];
const palette = () => openPalette(cmds, () => doc.nodes, id => { const n = doc.nodes.find(x => x.id === id); if (n) { sel.clear(); sel.add(id); reveal(n); } });

$('tools').innerHTML = [['text', 'Text'], ['sticky', 'Sticky'], ['image', 'Image'], ['link', 'Link'], ['group', 'Group'], ['', ''], ['undo', 'Undo'], ['redo', 'Redo'], ['focus', 'Focus mode (F)'], ['search', 'Search (Ctrl K)']]
  .map(([k, t]) => k ? `<button data-k="${k}" title="${t}" aria-label="${t}">${ic(k)}</button>` : '<hr>').join('');
$('tools').onclick = e => {
  const k = (e.target as HTMLElement).closest('button')?.dataset.k, c = center();
  if (k === 'image') pick('image/*', f => addImage(f, c)); else if (k === 'undo') undo(); else if (k === 'redo') redo();
  else if (k === 'focus') toggleFocus(); else if (k === 'search') palette(); else if (k) addNode(k as any, c);
};

addEventListener('keydown', e => {
  if (st.editing || (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable="true"]'))) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'k') { e.preventDefault(); palette(); }
  else if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && k === 'y') { e.preventDefault(); redo(); }
  else if (mod && k === 'd') { e.preventDefault(); dup(); }
  else if (mod && k === 'a') { e.preventDefault(); doc.nodes.forEach(n => sel.add(n.id)); draw(); }
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); del(); }
  else if (k === 'enter' && sel.size === 1) { e.preventDefault(); edit([...sel][0]); }
  else if (k === 'escape') { sel.clear(); st.selEdge = null; draw(); }
  else if (k === 'f' && !mod) toggleFocus();
  else if (k.startsWith('arrow')) {
    e.preventDefault();
    const d = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, number[]>)[k];
    e.shiftKey ? nudge(d[0], d[1]) : navigate(d[0], d[1]); draw();
  }
});
stage.addEventListener('contextmenu', e => {
  e.preventDefault();
  const at = toWorld(e.clientX, e.clientY), nd = (e.target as HTMLElement).closest('.node') as HTMLElement | null;
  if (nd) {
    const id = nd.dataset.id!; if (!sel.has(id)) { sel.clear(); sel.add(id); draw(); }
    openMenu(e.clientX, e.clientY, [['Edit', () => edit(id)], ['Duplicate', dup], ['Align left', () => align('x')], ['Align top', () => align('y')], ['Delete', del]]);
  } else openMenu(e.clientX, e.clientY, [['Text', () => addNode('text', at)], ['Sticky', () => addNode('sticky', at)], ['Link', () => addNode('link', at)], ['Group', () => addNode('group', at)], ['Image', () => pick('image/*', f => addImage(f, at))]]);
});
addEventListener('paste', e => { if (st.editing || (e.target instanceof Element && e.target.closest('input, textarea'))) return; const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); run(() => addImage(f, center())); } });
stage.addEventListener('dragover', e => e.preventDefault());
stage.addEventListener('drop', e => {
  e.preventDefault(); let at = toWorld(e.clientX, e.clientY);
  for (const f of e.dataTransfer?.files || []) if (f.type.startsWith('image/')) { const position = at; run(() => addImage(f, position)); at = { x: at.x + 30, y: at.y + 30 }; }
});

(async () => {
  try { document.documentElement.dataset.theme = localStorage.getItem('vn-theme') === 'paper' ? 'paper' : 'void'; } catch { /* Use the default theme when storage is unavailable. */ }
  const s = await get<{ doc: Doc; view: View }>('doc').catch(() => undefined);
  if (s) { Object.assign(view, s.view); load(s.doc); } else draw();
})();

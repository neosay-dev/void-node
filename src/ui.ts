// Icons (Lucide paths, 24 grid, 1.5 stroke), command palette, context menu.
export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const icons: Record<string, string> = {
  text: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>',
  sticky: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  group: '<path d="M5 3a2 2 0 0 0-2 2"/><path d="M19 3a2 2 0 0 1 2 2"/><path d="M21 19a2 2 0 0 1-2 2"/><path d="M5 21a2 2 0 0 1-2-2"/><path d="M9 3h1M9 21h1M14 3h1M14 21h1M3 9v1M21 9v1M3 14v1M21 14v1"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  focus: '<circle cx="12" cy="12" r="3"/><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
};
export interface Cmd { name: string; key?: string; run: () => void }
const $ = (id: string) => document.getElementById(id)!;

export function openPalette(cmds: Cmd[], nodes: () => { text: string; kind: string; id: string }[], jump: (id: string) => void) {
  const el = $('pal'), inp = el.querySelector('input')!, ul = el.querySelector('ul')!;
  let items: Cmd[] = [], i = 0;
  el.hidden = false; inp.value = '';
  const render = () => {
    const q = inp.value.toLowerCase();
    const hits = q ? nodes().filter(n => n.text.toLowerCase().includes(q)).slice(0, 8).map(n => ({ name: n.text.split('\n')[0].slice(0, 40), key: n.kind, run: () => jump(n.id) })) : [];
    items = [...cmds.filter(c => c.name.toLowerCase().includes(q)), ...hits];
    i = Math.max(0, Math.min(i, items.length - 1));
    ul.innerHTML = items.map((it, k) => `<li class="${k === i ? 'on' : ''}" data-k="${k}"><span>${esc(it.name)}</span><kbd>${it.key ?? ''}</kbd></li>`).join('');
  };
  const close = () => { el.hidden = true; };
  const run = (it?: Cmd) => { close(); it?.run(); };
  inp.oninput = () => { i = 0; render(); };
  inp.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') { i = Math.min(items.length - 1, i + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { i = Math.max(0, i - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter') run(items[i]);
  };
  ul.onclick = e => { const k = (e.target as HTMLElement).closest('li')?.dataset.k; if (k != null) run(items[+k]); };
  el.onpointerdown = e => { if (e.target === el) close(); };
  render(); inp.focus();
}

export function openMenu(x: number, y: number, items: [string, () => void][]) {
  const m = $('menu');
  m.innerHTML = items.map(([l], k) => `<button data-k="${k}">${l}</button>`).join('');
  m.style.left = Math.min(x, innerWidth - 170) + 'px'; m.style.top = Math.min(y, innerHeight - items.length * 28 - 10) + 'px'; m.hidden = false;
  m.onclick = e => { const k = (e.target as HTMLElement).dataset.k; m.hidden = true; if (k != null) items[+k][1](); };
  const off = (e: Event) => { if (!m.contains(e.target as Node)) { m.hidden = true; removeEventListener('pointerdown', off, true); } };
  setTimeout(() => addEventListener('pointerdown', off, true), 0);
}

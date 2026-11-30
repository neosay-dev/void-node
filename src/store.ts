// State + undo/redo. Mutators call snap() BEFORE changing doc, then emit().
import type { Doc, View } from './types';
export const doc: Doc = { nodes: [], edges: [] };
export const view: View = { x: 0, y: 0, k: 1 };
export const sel = new Set<string>();
const past: string[] = [], future: string[] = [];
const subs = new Set<() => void>();
export const on = (f: () => void) => subs.add(f);
export const emit = () => subs.forEach(f => f());
export const uid = () => Math.random().toString(36).slice(2, 9);
export function snap() { past.push(JSON.stringify(doc)); if (past.length > 200) past.shift(); future.length = 0; }
export function load(d: Doc) { doc.nodes = d.nodes; doc.edges = d.edges; sel.clear(); emit(); }
export function undo() { const s = past.pop(); if (!s) return; future.push(JSON.stringify(doc)); load(JSON.parse(s)); }
export function redo() { const s = future.pop(); if (!s) return; past.push(JSON.stringify(doc)); load(JSON.parse(s)); }

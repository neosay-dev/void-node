import type { Doc, N } from './types';

const kinds = new Set(['text', 'sticky', 'image', 'link', 'group']);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

// Validate before touching the current board or writing imported image data.
export function parseProject(value: unknown): { doc: Doc; blobs: Record<string, string> } {
  if (!record(value) || !record(value.doc) || !Array.isArray(value.doc.nodes) || !Array.isArray(value.doc.edges)) throw new Error('Invalid project structure');
  const ids = new Set<string>();
  const nodes = value.doc.nodes.map((n: unknown) => {
    if (!record(n) || typeof n.id !== 'string' || !n.id || ids.has(n.id) || !kinds.has(n.kind as string) || typeof n.text !== 'string' ||
      !['x', 'y', 'w', 'h'].every(k => typeof n[k] === 'number' && Number.isFinite(n[k])) || (n.w as number) <= 0 || (n.h as number) <= 0 ||
      (n.blob !== undefined && (typeof n.blob !== 'string' || !n.blob)) || (n.kind === 'image' && !n.blob)) throw new Error('Invalid or duplicate node');
    ids.add(n.id);
    return { id: n.id, kind: n.kind, text: n.text, x: n.x, y: n.y, w: n.w, h: n.h, ...(n.blob ? { blob: n.blob } : {}) } as N;
  });
  const edgeIds = new Set<string>();
  const edges = value.doc.edges.map((e: unknown) => {
    if (!record(e) || typeof e.id !== 'string' || !e.id || edgeIds.has(e.id) || typeof e.a !== 'string' || typeof e.b !== 'string' ||
      !ids.has(e.a) || !ids.has(e.b) || e.a === e.b || typeof e.label !== 'string') throw new Error('Invalid connection');
    edgeIds.add(e.id);
    return { id: e.id, a: e.a, b: e.b, label: e.label };
  });
  if (value.blobs !== undefined && !record(value.blobs)) throw new Error('Invalid images');
  const blobs: Record<string, string> = Object.create(null);
  for (const [id, data] of Object.entries(value.blobs || {})) {
    if (typeof data !== 'string' || !/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i.test(data)) throw new Error('Invalid image data');
    blobs[id] = data;
  }
  for (const n of nodes) if (n.blob && !blobs[n.blob]) throw new Error('Missing image data');
  return { doc: { nodes, edges }, blobs };
}

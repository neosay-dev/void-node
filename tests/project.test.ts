import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProject } from '../src/project.ts';

const node = { id: 'a', kind: 'text', x: 0, y: -20, w: 220, h: 110, text: 'Hello' };
const project = () => ({ doc: { nodes: [{ ...node }], edges: [] }, blobs: {} });

test('accepts empty and populated exported boards without retaining input references', () => {
  assert.deepEqual(parseProject({ doc: { nodes: [], edges: [] } }).doc, { nodes: [], edges: [] });
  const input = project();
  const output = parseProject(input);
  input.doc.nodes[0].text = 'changed';
  assert.equal(output.doc.nodes[0].text, 'Hello');
});

test('rejects malformed documents, duplicate IDs and invalid geometry', () => {
  for (const input of [null, {}, { doc: {} }, { doc: { nodes: 'bad', edges: [] } }]) assert.throws(() => parseProject(input));
  for (const patch of [{ kind: 'unknown' }, { id: '' }, { text: null }, { x: Infinity }, { y: NaN }, { w: 0 }, { h: -1 }]) {
    assert.throws(() => parseProject({ doc: { nodes: [{ ...node, ...patch }], edges: [] } }));
  }
  assert.throws(() => parseProject({ doc: { nodes: [node, node], edges: [] } }));
});

test('checks connection endpoints, labels, and duplicate IDs', () => {
  const nodes = [node, { ...node, id: 'b' }];
  const edge = { id: 'e', a: 'a', b: 'b', label: 'related' };
  assert.equal(parseProject({ doc: { nodes, edges: [edge] } }).doc.edges.length, 1);
  for (const edges of [[{ ...edge, b: 'missing' }], [{ ...edge, b: 'a' }], [{ ...edge, label: 3 }], [edge, edge]]) {
    assert.throws(() => parseProject({ doc: { nodes, edges } }));
  }
});

test('requires bundled images and rejects remote URLs before fetching', () => {
  const doc = { nodes: [{ ...node, kind: 'image', blob: 'picture' }], edges: [] };
  assert.throws(() => parseProject({ doc }));
  assert.throws(() => parseProject({ doc, blobs: { picture: 'https://example.com/image.png' } }));
  assert.throws(() => parseProject({ doc, blobs: [] }));
  const data = 'data:image/png;base64,aGVsbG8=';
  assert.equal(parseProject({ doc, blobs: { picture: data } }).blobs.picture, data);
});

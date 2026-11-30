// IndexedDB: one 'kv' store. Key 'doc' = project, 'blob:<id>' = image blobs.
import { doc, view } from './store';
const open = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('voidnode', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const transaction = db.transaction('kv', mode);
    const r = f(transaction.objectStore('kv'));
    transaction.oncomplete = () => { db.close(); res(r.result); };
    transaction.onabort = transaction.onerror = () => { db.close(); rej(transaction.error || r.error || new Error('Storage failed')); };
  });
}
export const put = (k: string, v: unknown) => tx('readwrite', s => s.put(v, k));
export const get = <T>(k: string) => tx<T>('readonly', s => s.get(k));
let t = 0;
export function flushSave() {
  clearTimeout(t);
  return put('doc', { doc, view }).then(() => {
    window.dispatchEvent(new CustomEvent('save-status', { detail: 'Saved locally' }));
  }).catch(() => {
    window.dispatchEvent(new CustomEvent('save-status', { detail: 'Save failed — export a backup' }));
  });
}
export const save = () => { clearTimeout(t); t = window.setTimeout(flushSave, 400); };
document.addEventListener('visibilitychange', () => { if (document.hidden) void flushSave(); });

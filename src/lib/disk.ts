// A copy of the last numbers on this device, so the app opens at once and still shows them with no internet.
let opening: Promise<IDBDatabase> | null = null;
const open = () => (opening ??= new Promise((ok, no) => {
  const r = indexedDB.open('books', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
}));
const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> =>
  open().then((db) => new Promise<T>((ok, no) => { const r = fn(db.transaction('kv', mode).objectStore('kv')); r.onsuccess = () => ok(r.result as T); r.onerror = () => no(r.error); })).catch(() => undefined);
export const load = <T>(key: string) => run<T>('readonly', (s) => s.get(key));
export const keep = (key: string, value: unknown) => run('readwrite', (s) => s.put(value, key));
export const wipe = () => run('readwrite', (s) => s.clear());

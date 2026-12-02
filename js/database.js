// Couche IndexedDB. Chaque écriture "normale" incrémente la révision locale
// (meta/revision) et marque les données comme non sauvegardées (meta/dirty) :
// github-backup.js et restore-manager.js s'appuieront dessus (lot 3).
const DB_NAME = 'facturation', VERSION = 1;
export const STORES = ['entrepreneurs','clients','groups','invoices','counters','settings','backupLog','restoreLog','meta'];
const KEYED = new Set(['settings','meta','counters']); // keyPath "key", sinon "id"
const NO_TOUCH = new Set(['meta','backupLog','restoreLog']);
let dbp;

export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, VERSION);
    r.onupgradeneeded = () => {
      for (const s of STORES)
        if (!r.result.objectStoreNames.contains(s))
          r.result.createObjectStore(s, { keyPath: KEYED.has(s) ? 'key' : 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return openDB().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && req.result);
    t.onerror = t.onabort = () => rej(t.error);
  }));
}

export const getAll = s => tx(s, 'readonly', o => o.getAll());
export const get = (s, k) => tx(s, 'readonly', o => o.get(k));

async function touch() {
  const cur = (await get('meta', 'revision')) || { value: 0 };
  await tx('meta', 'readwrite', o => o.put({ key: 'revision', value: cur.value + 1, modifiedAt: new Date().toISOString() }));
  await tx('meta', 'readwrite', o => o.put({ key: 'dirty', value: true }));
  window.dispatchEvent(new CustomEvent('data-changed'));
}

export async function put(store, rec, { silent = false } = {}) {
  if (!KEYED.has(store) && !rec.id) { rec.id = crypto.randomUUID(); rec.createdAt = new Date().toISOString(); }
  rec.updatedAt = new Date().toISOString();
  await tx(store, 'readwrite', o => o.put(rec));
  if (!silent && !NO_TOUCH.has(store)) await touch();
  return rec;
}

export async function del(store, id, { silent = false } = {}) {
  await tx(store, 'readwrite', o => o.delete(id));
  if (!silent && !NO_TOUCH.has(store)) await touch();
}

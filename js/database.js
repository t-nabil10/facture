// Couche IndexedDB. Chaque écriture "normale" incrémente la révision locale
// (meta/revision) et marque les données comme non sauvegardées (meta/dirty) :
// github-backup.js et restore-manager.js s'appuieront dessus (lot 3).
const DB_NAME = 'facturation', VERSION = 3;
export const STORES = ['entrepreneurs','clients','groups','invoices','counters','settings','backupLog','restoreLog','meta','articles','stockMoves','bl'];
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

// ---- Lot 3 : export/restauration atomiques et métadonnées ----
export const DATA_STORES = ['entrepreneurs','clients','groups','invoices','counters','settings','articles','stockMoves','bl'];
const ID = r => r.id ?? r.key;

// Lecture cohérente (une seule transaction). La config GitHub (token) n'est JAMAIS exportée.
export async function exportAll() {
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction(DATA_STORES, 'readonly'), reqs = DATA_STORES.map(s => [s, t.objectStore(s).getAll()]);
    t.oncomplete = () => { const out = {}; for (const [s, r] of reqs) out[s] = r.result.sort((a, b) => String(ID(a)).localeCompare(String(ID(b)))); out.settings = out.settings.filter(x => x.key !== 'github'); res(out); };
    t.onerror = t.onabort = () => rej(t.error);
  });
}

// Remplacement ATOMIQUE : tout ou rien (une seule transaction). La config GitHub locale est conservée.
export async function replaceAll(data) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction(DATA_STORES, 'readwrite');
    for (const s of DATA_STORES) {
      const o = t.objectStore(s);
      if (s === 'settings') { const kr = o.getAllKeys(); kr.onsuccess = () => { for (const k of kr.result) if (k !== 'github') o.delete(k); for (const r of data.settings) if (r.key !== 'github') o.put(r); }; }
      else { o.clear(); for (const r of (data[s] || [])) o.put(r); }
    }
    t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new Error('Transaction annulée'));
  });
}

// Suppression groupée : une seule transaction et une seule révision (rapide même pour des centaines de documents).
export async function delMany(store, ids) { await tx(store, 'readwrite', o => { for (const id of ids) o.delete(id); }); await touch(); }

export const getMeta = async k => (await get('meta', k))?.value;
export const setMeta = (k, value) => put('meta', { key: k, value }, { silent: true });
export async function deviceId() { let d = await getMeta('deviceId'); if (!d) { d = crypto.randomUUID(); await setMeta('deviceId', d); } return d; }

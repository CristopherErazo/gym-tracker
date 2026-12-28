// Thin IndexedDB wrapper. The IndexedDB version here describes the *stores*;
// the data format version is `schemaVersion` in the meta store (data rule 3).
const DB_NAME = 'gym-tracker';
const DB_VERSION = 3; // 2: added the feedback store (developer notes); 3: added the plans store (cycles)
export const DATA_STORES = ['settings', 'exercises', 'workouts', 'body', 'feedback', 'plans'];

let dbp = null;

export function openDb() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      for (const s of [...DATA_STORES, 'backups']) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('The database is open in another tab with an older version. Close other tabs and reload.'));
  });
  return dbp;
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
});

const reqP = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export async function getAll(store) {
  const db = await openDb();
  return reqP(db.transaction(store).objectStore(store).getAll());
}

export async function put(store, record) {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(record);
  return done(tx);
}

// Writes several stores in one transaction: { workouts: [...], body: [...] }
export async function putMany(byStore) {
  const names = Object.keys(byStore).filter((k) => byStore[k]?.length);
  if (!names.length) return;
  const db = await openDb();
  const tx = db.transaction(names, 'readwrite');
  for (const n of names) for (const r of byStore[n]) tx.objectStore(n).put(r);
  return done(tx);
}

export async function getMeta() {
  const rows = await getAll('meta');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function setMeta(key, value) {
  const db = await openDb();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key, value });
  return done(tx);
}

export async function readAllData() {
  const out = {};
  for (const s of DATA_STORES) out[s] = await getAll(s);
  return out;
}

// Replace the content of the data stores and set the schema version, atomically.
export async function replaceAllData(data, schemaVersion) {
  const db = await openDb();
  const tx = db.transaction([...DATA_STORES, 'meta'], 'readwrite');
  for (const s of DATA_STORES) {
    const os = tx.objectStore(s);
    os.clear();
    for (const r of data[s] || []) os.put(r);
  }
  tx.objectStore('meta').put({ key: 'schemaVersion', value: schemaVersion });
  return done(tx);
}

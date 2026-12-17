/**
 * Saves finished embedding indexes in IndexedDB, so reopening the same chat
 * is instant instead of re-reading it.
 *
 * PRIVACY: we store only vectors (lists of numbers) under a SHA-256
 * fingerprint. No message text, no names. Entries expire after 30 days and
 * the user can clear them from the Ask section at any time.
 */

const DB_NAME = 'chat-analyzer-ask'
const STORE = 'indexes'
const MAX_AGE_MS = 30 * 86_400_000

export interface SavedIndex {
  key: string
  model: string
  dims: number
  count: number
  vectors: ArrayBuffer
  savedAt: number
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no_indexeddb'))
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'key' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('idb_open_failed'))
  })
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode)
        const req = fn(t.objectStore(STORE))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error ?? new Error('idb_failed'))
        t.oncomplete = () => db.close()
      }),
  )
}

export async function loadIndex(key: string, model: string, count: number): Promise<Float32Array | null> {
  try {
    const row = (await tx('readonly', (s) => s.get(key))) as SavedIndex | undefined
    if (!row || row.model !== model || row.count !== count) return null
    if (Date.now() - row.savedAt > MAX_AGE_MS) return null
    return new Float32Array(row.vectors)
  } catch {
    return null
  }
}

export async function saveIndex(row: Omit<SavedIndex, 'savedAt'>): Promise<void> {
  try {
    await tx('readwrite', (s) => s.put({ ...row, savedAt: Date.now() }))
  } catch {
    /* storage full or blocked (private mode): the index just won't persist */
  }
}

export async function clearAllIndexes(): Promise<void> {
  try {
    await tx('readwrite', (s) => s.clear())
  } catch {
    /* nothing to clear */
  }
}

/** Drop entries older than 30 days. Called once per session. */
export async function pruneIndexes(): Promise<void> {
  try {
    const rows = (await tx('readonly', (s) => s.getAll())) as SavedIndex[]
    const stale = rows.filter((r) => Date.now() - r.savedAt > MAX_AGE_MS)
    for (const r of stale) await tx('readwrite', (s) => s.delete(r.key))
  } catch {
    /* ignore */
  }
}

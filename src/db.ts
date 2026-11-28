/**
 * Local storage for Logger. Everything lives in IndexedDB on this device:
 * one "state" record (profile, homes, vehicles, schedules, log entries)
 * and a "files" store for receipt photos and PDFs.
 *
 * If IndexedDB is unavailable (some private modes, sandboxed previews),
 * it falls back to memory and `persistent` is false so the UI can say so.
 */
import type { AppState } from './types';

const DB_NAME = 'logger';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memState: { value: AppState | null } = { value: null };
const memFiles = new Map<string, Blob>();
export let persistent = true;

function open(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') throw new Error('no idb');
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { persistent = false; resolve(null); };
      req.onblocked = () => { persistent = false; resolve(null); };
    } catch {
      persistent = false;
      resolve(null);
    }
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(db => new Promise<T | undefined>((resolve, reject) => {
    if (!db) return resolve(undefined);
    try {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      const req = fn(s);
      t.oncomplete = () => resolve(req ? (req as IDBRequest<T>).result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    } catch (e) {
      reject(e);
    }
  }));
}

export async function loadState(): Promise<AppState | null> {
  const db = await open();
  if (!db) return memState.value;
  try {
    return ((await tx<AppState>('kv', 'readonly', s => s.get('state'))) as AppState) ?? null;
  } catch {
    persistent = false;
    return memState.value;
  }
}

export async function saveState(state: AppState): Promise<void> {
  memState.value = state;
  const db = await open();
  if (!db) return;
  try {
    await tx('kv', 'readwrite', s => s.put(state, 'state'));
  } catch {
    persistent = false;
  }
}

export async function putFile(id: string, blob: Blob): Promise<void> {
  memFiles.set(id, blob);
  const db = await open();
  if (!db) return;
  try {
    await tx('files', 'readwrite', s => s.put(blob, id));
    memFiles.delete(id);
  } catch {
    persistent = false;
  }
}

export async function getFile(id: string): Promise<Blob | undefined> {
  if (memFiles.has(id)) return memFiles.get(id);
  const db = await open();
  if (!db) return undefined;
  try {
    return (await tx<Blob>('files', 'readonly', s => s.get(id))) as Blob | undefined;
  } catch {
    return undefined;
  }
}

export async function deleteFile(id: string): Promise<void> {
  memFiles.delete(id);
  const db = await open();
  if (!db) return;
  try { await tx('files', 'readwrite', s => s.delete(id)); } catch { /* ignore */ }
}

export async function clearAll(): Promise<void> {
  memFiles.clear();
  memState.value = null;
  const db = await open();
  if (!db) return;
  try {
    await tx('kv', 'readwrite', s => s.clear());
    await tx('files', 'readwrite', s => s.clear());
  } catch { /* ignore */ }
}

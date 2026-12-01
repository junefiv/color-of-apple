"use client";

// Sites hold every page and their images, which outgrows localStorage quickly, so they live in
// IndexedDB (localStorage remains the fallback where IndexedDB is unavailable).
const DB = "coa-builder", STORE = "sites";

function open(): Promise<IDBDatabase> | null {
  if (typeof indexedDB === "undefined") return null;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSite(key: string): Promise<unknown> {
  const db = await open()?.catch(() => null);
  if (db) {
    const value = await new Promise<unknown>(resolve => {
      const req = db.transaction(STORE).objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result ?? null); req.onerror = () => resolve(null);
    });
    db.close();
    if (value) return value;
  }
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export async function saveSite(key: string, value: unknown): Promise<"idb" | "local"> {
  const db = await open()?.catch(() => null);
  if (db) {
    const ok = await new Promise<boolean>(resolve => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false); tx.onabort = () => resolve(false);
    });
    db.close();
    if (ok) return "idb";
  }
  localStorage.setItem(key, JSON.stringify(value));
  return "local";
}

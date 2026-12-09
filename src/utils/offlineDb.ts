// Versioned IndexedDB helper that guarantees all required object stores
// exist, and self-heals if an older app version created the DB with a
// different schema (which caused "object store was not found" errors).
//
// Returns idb-keyval-compatible `UseStore` functions, so we can keep using
// idb-keyval's get/set/del/entries/keys helpers unchanged.

import type { UseStore } from "idb-keyval";

const DB_NAME = "propspect-offline-v2";
const DB_VERSION = 1;
const STORES = ["reports", "upload-queue"] as const;
export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const missing = STORES.some((s) => !db.objectStoreNames.contains(s));
      if (missing) {
        db.close();
        reject(new Error("missing-store"));
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
  });
}

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function getDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    throw new Error("Offline storage is not available in this browser.");
  }
  if (!dbPromise) {
    dbPromise = openDb().catch(async () => {
      // Self-heal: drop legacy/broken DBs, then recreate fresh.
      await deleteDb(DB_NAME);
      await deleteDb("propspect-offline");
      await deleteDb("propspect-offline-queue");
      return openDb();
    });
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

export function createOfflineStore(storeName: StoreName): UseStore {
  return <T>(
    txMode: IDBTransactionMode,
    callback: (store: IDBObjectStore) => T | PromiseLike<T>,
  ): Promise<T> =>
    getDb().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(storeName, txMode);
          const store = tx.objectStore(storeName);
          let result: T;
          Promise.resolve(callback(store)).then(
            (r) => {
              result = r;
            },
            reject,
          );
          tx.oncomplete = () => resolve(result);
          tx.onabort = tx.onerror = () => reject(tx.error);
        }),
    );
}

/* IndexedDB layer for SiteReport.
   Stores: projects, visits, photos (blobs), defects, tasks. */

const DB = (() => {
  const DB_NAME = "sitereport";
  const DB_VERSION = 2;
  let _db = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        const upTx = e.target.transaction;
        if (!db.objectStoreNames.contains("projects")) {
          db.createObjectStore("projects", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("visits")) {
          const s = db.createObjectStore("visits", { keyPath: "id" });
          s.createIndex("projectId", "projectId");
        }
        if (!db.objectStoreNames.contains("photos")) {
          const s = db.createObjectStore("photos", { keyPath: "id" });
          s.createIndex("visitId", "visitId");
        }
        if (!db.objectStoreNames.contains("defects")) {
          const s = db.createObjectStore("defects", { keyPath: "id" });
          s.createIndex("visitId", "visitId");
        }
        if (!db.objectStoreNames.contains("tasks")) {
          const s = db.createObjectStore("tasks", { keyPath: "id" });
          s.createIndex("projectId", "projectId");
        }
        if (!db.objectStoreNames.contains("remarks")) {
          const s = db.createObjectStore("remarks", { keyPath: "id" });
          s.createIndex("visitId", "visitId");
        }
        // photos.remarkId index — must use the upgrade transaction
        if (db.objectStoreNames.contains("photos")) {
          const ps = upTx.objectStore("photos");
          if (!ps.indexNames.contains("remarkId")) {
            ps.createIndex("remarkId", "remarkId");
          }
        }
      };
      req.onsuccess = () => { _db = req.result; resolve(_db); };
      req.onerror = () => reject(req.error);
    });
  }

  function tx(store, mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    }));
  }

  function req(r) {
    return new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }

  return {
    open,
    put: (store, obj) => tx(store, "readwrite", s => s.put(obj)),
    get: (store, id) => open().then(db => req(db.transaction(store).objectStore(store).get(id))),
    del: (store, id) => tx(store, "readwrite", s => s.delete(id)),
    all: store => open().then(db => req(db.transaction(store).objectStore(store).getAll())),
    byIndex: (store, index, value) => open().then(db =>
      req(db.transaction(store).objectStore(store).index(index).getAll(value))),
    clear: store => tx(store, "readwrite", s => s.clear())
  };
})();

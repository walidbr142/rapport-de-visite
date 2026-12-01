/* IndexedDB layer for SiteReport / Rapport de Visite.
   Stores: projects, visits, photos (blobs), defects, tasks, remarks.

   DATA-SAFETY RULES — never break these:
   1. DB_NAME must NEVER change ("sitereport") — a rename orphans all user data.
   2. Migrations are ADDITIVE ONLY: never deleteObjectStore(), never clear or
      rewrite user data. Schema changes only add stores/indexes/fields.
   3. Inside onupgradeneeded, always use e.target.transaction — calling
      db.transaction() there crashes on Safari/iOS and bricks the DB open.
   4. If an upgrade throws, the versionchange transaction aborts automatically
      and the database stays at the OLD version, fully intact (built-in rollback).
   5. Before any migration runs, a full snapshot is copied into the separate
      "sitereport_backup" database (see backupBeforeUpgrade) as a second safety net. */

const DB = (() => {
  const DB_NAME = "sitereport";
  const DB_VERSION = 2;
  const BACKUP_NAME = "sitereport_backup";
  const BACKUP_VERSION = 1;
  const STORE_NAMES = ["projects", "visits", "photos", "defects", "tasks", "remarks"];
  const MAX_SNAPSHOTS = 3;
  let _db = null;

  /* ----- stepwise migration chain: add one block per future version ----- */
  function migrate(db, upTx, oldVersion) {
    // v1 — base schema (also covers fresh installs, where oldVersion is 0)
    if (oldVersion < 2) {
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
    }
    // v2 — remarks store + photos.remarkId index
    if (oldVersion < 2) {
      if (!db.objectStoreNames.contains("remarks")) {
        const s = db.createObjectStore("remarks", { keyPath: "id" });
        s.createIndex("visitId", "visitId");
      }
      if (db.objectStoreNames.contains("photos")) {
        const ps = upTx.objectStore("photos");
        if (!ps.indexNames.contains("remarkId")) {
          ps.createIndex("remarkId", "remarkId");
        }
      }
    }
    // Future versions: add `if (oldVersion < 3) { ...additive changes only... }`
  }

  /* ----- snapshot backup into separate DB before any migration ----- */
  function openBackupDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(BACKUP_NAME, BACKUP_VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("snapshots")) {
          db.createObjectStore("snapshots", { keyPath: "ts" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function reqPromise(r) {
    return new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }

  async function dumpAll(db) {
    const data = {};
    for (const name of STORE_NAMES) {
      if (db.objectStoreNames.contains(name)) {
        data[name] = await reqPromise(db.transaction(name).objectStore(name).getAll());
      }
    }
    return data;
  }

  async function backupBeforeUpgrade() {
    // Probe the CURRENT database version without triggering any upgrade.
    let probe;
    try {
      probe = await new Promise((resolve, reject) => {
        const r = indexedDB.open(DB_NAME);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } catch (e) { return; } // no readable DB — nothing to back up
    const version = probe.version;
    if (!version || version >= DB_VERSION) { probe.close(); return; }
    try {
      const data = await dumpAll(probe);
      probe.close();
      // Skip useless snapshots of an empty database (e.g. probe-created v1).
      const total = Object.values(data).reduce((n, rows) => n + (rows ? rows.length : 0), 0);
      if (!total) return;
      const bdb = await openBackupDb();
      const ts = Date.now();
      await new Promise((resolve, reject) => {
        const t = bdb.transaction("snapshots", "readwrite");
        t.objectStore("snapshots").put({ ts, version, data });
        t.oncomplete = resolve;
        t.onerror = () => reject(t.error);
      });
      // prune old snapshots, keep the newest MAX_SNAPSHOTS
      const keys = await reqPromise(bdb.transaction("snapshots").objectStore("snapshots").getAllKeys());
      keys.sort((a, b) => b - a);
      for (const k of keys.slice(MAX_SNAPSHOTS)) {
        await new Promise((resolve, reject) => {
          const t = bdb.transaction("snapshots", "readwrite");
          t.objectStore("snapshots").delete(k);
          t.oncomplete = resolve;
          t.onerror = () => reject(t.error);
        });
      }
      bdb.close();
    } catch (e) {
      probe.close();
      console.warn("pre-upgrade backup failed (continuing):", e);
    }
  }

  function open() {
    if (_db) return Promise.resolve(_db);
    return backupBeforeUpgrade().then(() => new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        // If anything throws here, the whole versionchange transaction aborts
        // and the existing database is left untouched at its old version.
        migrate(e.target.result, e.target.transaction, e.oldVersion);
      };
      req.onsuccess = () => {
        _db = req.result;
        // Never let an unexpected versionchange close wipe our handle silently.
        _db.onversionchange = () => { _db.close(); _db = null; };
        resolve(_db);
      };
      req.onerror = () => reject(req.error);
    }));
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

  /* ----- emergency restore from the newest snapshot (user-initiated) ----- */
  async function snapshots() {
    try {
      const bdb = await openBackupDb();
      const rows = await reqPromise(bdb.transaction("snapshots").objectStore("snapshots").getAll());
      bdb.close();
      rows.sort((a, b) => b.ts - a.ts);
      return rows.map(r => ({ ts: r.ts, version: r.version,
        counts: Object.fromEntries(Object.entries(r.data).map(([k, v]) => [k, v.length])) }));
    } catch (e) { return []; }
  }

  async function restore(ts) {
    const bdb = await openBackupDb();
    const snap = await reqPromise(bdb.transaction("snapshots").objectStore("snapshots").get(ts));
    bdb.close();
    if (!snap) throw new Error("snapshot not found");
    const db = await open();
    for (const name of Object.keys(snap.data)) {
      if (!db.objectStoreNames.contains(name)) continue;
      await new Promise((resolve, reject) => {
        const t = db.transaction(name, "readwrite");
        const s = t.objectStore(name);
        s.clear();
        snap.data[name].forEach(row => s.put(row));
        t.oncomplete = resolve;
        t.onerror = () => reject(t.error);
      });
    }
  }

  return {
    open,
    put: (store, obj) => tx(store, "readwrite", s => s.put(obj)),
    get: (store, id) => open().then(db => req(db.transaction(store).objectStore(store).get(id))),
    del: (store, id) => tx(store, "readwrite", s => s.delete(id)),
    all: store => open().then(db => req(db.transaction(store).objectStore(store).getAll())),
    byIndex: (store, index, value) => open().then(db =>
      req(db.transaction(store).objectStore(store).index(index).getAll(value))),
    clear: store => tx(store, "readwrite", s => s.clear()),
    snapshots,
    restore
  };
})();

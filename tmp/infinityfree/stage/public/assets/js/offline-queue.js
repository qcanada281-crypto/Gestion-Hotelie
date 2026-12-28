(() => {
  const DB_NAME = 'mia_offline_db';
  const STORE = 'sync_queue';

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'client_uuid' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function enqueue(entry) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(entry);
      tx.oncomplete = () => resolve(entry);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function listAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function removeByUuids(uuids) {
    if (!uuids || !uuids.length) return;
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      uuids.forEach(u => store.delete(u));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function flush(csrfToken) {
    if (!navigator.onLine) return { synced: 0 };
    const items = await listAll();
    if (!items.length) return { synced: 0 };
    const headers = { 'Content-Type': 'application/json' };
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
    const res = await fetch('api/mia_compliance.php', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'sync_offline', items })
    });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.error || 'Sync failed');
    await removeByUuids(json.data.synced_uuids || []);
    return { synced: json.data.count || 0 };
  }

  window.MiaOfflineQueue = { enqueue, listAll, removeByUuids, flush };
})();

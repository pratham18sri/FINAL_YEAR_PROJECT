import { newSession, prepare, change, doctors } from "./queue.js";

const ready = new Promise((resolve, reject) => {
  const request = indexedDB.open("smartqueue-workspace", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("clinic");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function initial() {
  try {
    const old = JSON.parse(sessionStorage.getItem("smartqueue-demo-v1"));
    if (
      old &&
      doctors.every((d) => Array.isArray(old.rooms?.[d.code]?.waiting))
    )
      return prepare(old);
  } catch {
    /* First visit or unavailable legacy storage. */
  }
  return newSession();
}

// One read/write transaction serializes changes from different clinic tabs.
export async function transact(action) {
  const db = await ready;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clinic", "readwrite");
    const table = tx.objectStore("clinic");
    const read = table.get("session");
    let state, event, error;
    read.onsuccess = () => {
      state = read.result || initial();
      try {
        if (action) event = change(state, action);
        if (action || !read.result) table.put(state, "session");
      } catch (e) {
        error = e;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve({ state, event });
    tx.onabort = () =>
      reject(error || tx.error || Error("Could not save the clinic session."));
  });
}

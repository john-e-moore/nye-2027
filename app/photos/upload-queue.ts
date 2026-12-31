import { openDB, type DBSchema } from "idb";
import { PhotoRequestError } from "./request";
import { uploadPhoto, type UploadItem, type Report } from "./upload";

interface QueueDatabase extends DBSchema {
  photos: { key: string; value: UploadItem };
  started: { key: string; value: string | { status: number; message: string } };
}

const lifetime = 24 * 60 * 60 * 1000;

async function openQueue() {
  return openDB<QueueDatabase>("nye-2027-uploads", 1, {
    upgrade(db) {
      db.createObjectStore("photos", { keyPath: "id" });
      // Update the path without making a second copy of a large file.
      db.createObjectStore("started");
    },
  });
}

export async function saveBatch(items: UploadItem[]) {
  const db = await openQueue();
  try {
    const tx = db.transaction("photos", "readwrite");
    if (await tx.store.count()) return false; // Another tab started a batch.
    const writes = items.map((item) => tx.store.add(item));
    await Promise.all([tx.done, ...writes]);
    return true;
  } finally {
    db.close();
  }
}

export async function loadBatch() {
  const db = await openQueue();
  try {
    const tx = db.transaction(["photos", "started"], "readwrite");
    const photos = tx.objectStore("photos");
    const started = tx.objectStore("started");
    const items = await photos.getAll();
    const active: UploadItem[] = [];
    for (const item of items) {
      if (Date.now() - item.createdAt >= lifetime) {
        await photos.delete(item.id);
        await started.delete(item.id);
      } else {
        active.push(item);
      }
    }
    await tx.done;
    return active.sort((a, b) => a.order - b.order);
  } finally {
    db.close();
  }
}

export async function forgetUploads(items: UploadItem[]) {
  const db = await openQueue();
  try {
    const tx = db.transaction(["photos", "started"], "readwrite");
    await Promise.all([tx.done, ...items.flatMap(({ id }) => [
      tx.objectStore("photos").delete(id), tx.objectStore("started").delete(id),
    ])]);
  } finally {
    db.close();
  }
}

export function permanentFailure(error: unknown): error is PhotoRequestError {
  return error instanceof PhotoRequestError && [400, 410, 413, 415, 422].includes(error.status);
}

// A visible tab, another tab and the service worker can all see the same batch.
// Look up the latest status inside the lock before starting any transfer.
export async function processSaved(item: UploadItem, report: Report, mode: "page" | "background" | "wait" = "page") {
  async function run() {
    const db = await openQueue();
    try {
      if (!await db.getKey("photos", item.id)) return;
      const state = await db.get("started", item.id);
      try {
        if (typeof state === "object") throw new PhotoRequestError(state.message, state.status);
        item.pathname = state;
        await uploadPhoto(item, report, (path) => db.put("started", path, item.id));
      } catch (error) {
        if (permanentFailure(error)) {
          // Let the guest see a rejection even if it occurred while away.
          if (mode === "page") await forgetUploads([item]);
          else await db.put("started", { status: error.status, message: error.message }, item.id);
        }
        throw error;
      }
      await forgetUploads([item]);
    } finally {
      db.close();
    }
  }
  if (!navigator.locks) return run();
  return navigator.locks.request("nye-photo-" + item.id, { ifAvailable: mode === "background" }, async (lock) => {
    if (!lock) return "busy" as const;
    await run();
  });
}

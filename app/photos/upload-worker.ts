import { PhotoRequestError } from "./request";
import { loadBatch, permanentFailure, processSaved } from "./upload-queue";

// No fetch handler or page caching. The browser can stop a worker at any time.
type WorkerEvent = Event & { waitUntil(promise: Promise<unknown>): void; tag?: string; data?: unknown };

async function drain() {
  const items = await loadBatch();
  // A closing tab may still hold locks. Finish unclaimed photos first, then
  // revisit those that were in flight when the worker started.
  const initialCount = items.length;
  for (const [index, item] of items.entries()) {
    try {
      const mode = index < initialCount ? "background" : "wait";
      if (await processSaved(item, () => {}, mode) === "busy") items.push(item);
    } catch (error) {
      if (error instanceof PhotoRequestError && error.status === 401) return;
      if (!permanentFailure(error)) throw error;
    }
  }
}

let running: Promise<void> | undefined;
function resume(event: Event) {
  const task = event as WorkerEvent;
  if (task.tag !== "resume-photos" && task.data !== "resume-photos") return;
  running ??= drain().finally(() => { running = undefined; });
  task.waitUntil(running);
}

globalThis.addEventListener("sync", resume);
globalThis.addEventListener("message", resume);

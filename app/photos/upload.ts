import { put } from "@vercel/blob/client";
import { isPhotoExtension, maxPhotoBytes, photoTypes } from "./formats";
import { PhotoRequestError, photoRequest } from "./request";

type Ticket = { id: string; pathname: string; token: string };
export type UploadItem = {
  id: string;
  file: File;
  name: string;
  createdAt: number;
  order: number;
  pathname?: string;
};
export type Report = (message: string, showForBatch?: boolean) => void;

const attempts = 4;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitForConnection(report: Report) {
  report("Waiting for your connection to return…", true);
  await new Promise<void>((resolve) => {
    function resume() {
      clearTimeout(timer);
      globalThis.removeEventListener("online", resume);
      resolve();
    }
    const timer = setTimeout(resume, 60_000);
    globalThis.addEventListener("online", resume);
  });
  if (!navigator.onLine) throw new PhotoRequestError("You’re offline. Reconnect and try again.", 0);
}

async function retry<T>(run: () => Promise<T>, report: Report): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    if (!navigator.onLine) await waitForConnection(report);
    try {
      return await run();
    } catch (error) {
      const status = error instanceof PhotoRequestError ? error.status : 0;
      if (attempt >= attempts || (status && status < 500 && ![408, 429].includes(status))) throw error;
      const retryAfter = error instanceof PhotoRequestError ? error.retryAfterMs : 0;
      const delay = Math.max(retryAfter, 1000 * 2 ** (attempt - 1) + Math.random() * 500);
      if (delay > 60_000) throw error;
      report(`Retrying automatically (attempt ${attempt + 1} of ${attempts})…`, true);
      await wait(delay);
    }
  }
}

// Abort the underlying request and also stop waiting if the SDK is between retries.
async function timed<T>(ms: number, run: (signal: AbortSignal, progress: () => void) => Promise<T>) {
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), ms);
  const timeout = new Promise<never>((_, reject) => {
    controller.signal.onabort = () => reject(new PhotoRequestError("The connection timed out.", 408));
  });
  function reset() {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), ms);
  }
  try {
    return await Promise.race([run(controller.signal, reset), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function post<T>(endpoint: string, body: object) {
  return timed(endpoint === "upload/complete" ? 60_000 : 15_000,
    (signal) => photoRequest<T>(endpoint, body, signal));
}

export function startSession(code: string, report: Report) {
  return retry(() => post("session", { role: "guest", value: code }), report);
}

export function uploadMessage(error: unknown) {
  if (!navigator.onLine) return "You’re offline. Reconnect and try again.";
  if (error instanceof PhotoRequestError) {
    if (error.status === 429) return "The photo service is busy. Try again in a minute.";
    return error.message;
  }
  return "The connection was interrupted. Check your Wi-Fi or mobile data and try again.";
}

export function photoExtension(file: File) {
  const extension = file.name.includes(".") ? file.name.split(".").at(-1)!.toLowerCase()
    : Object.entries(photoTypes).find(([, type]) => type === file.type)?.[0] ?? "";
  if (!file.size) throw new PhotoRequestError("This file is empty. Choose the original photo.", 400);
  if (file.size > maxPhotoBytes) {
    throw new PhotoRequestError(`This file is ${(file.size / 1024 / 1024).toFixed(1)} MB. Choose a copy under 20 MB.`, 413);
  }
  if (!isPhotoExtension(extension)) {
    throw new PhotoRequestError("Unsupported file type. Choose a JPEG, PNG, WebP, AVIF or HEIC/HEIF photo.", 415);
  }

  return extension;
}

export async function uploadPhoto(
  item: UploadItem, report: Report, onStart?: (path: string) => Promise<unknown>,
) {
  const { file, name } = item;
  const extension = photoExtension(file);
  let sendFile = !item.pathname;

  await retry(async () => {
    let transferError: unknown;
    if (!item.pathname || sendFile) {
      report("Starting upload…");
      const resending = Boolean(item.pathname);
      const { pathname, token } = await post<Ticket>("upload", { extension, name, retryId: item.id });
      // Commit the destination before sending any bytes, even on the first attempt.
      await onStart?.(pathname);
      item.pathname = pathname;
      sendFile = false;
      let transferring = true;
      try {
        // A plain File body also works on connections that block streaming requests.
        await timed(resending ? 180_000 : 45_000, (signal, progress) => put(pathname, file, {
          access: "private", token, contentType: photoTypes[extension], abortSignal: signal,
          onUploadProgress: resending ? undefined : ({ percentage }) => {
            if (!transferring || signal.aborted) return;
            progress();
            report(`Uploading · ${Math.round(percentage)}%`);
          },
        }));
      } catch (error) {
        // Storage may have received the entire file even if its response was lost.
        transferError = error;
      } finally {
        transferring = false;
      }
    }

    report(transferError ? "Checking upload…" : "Preparing photo…");
    try {
      await post("upload/complete", { pathname: item.pathname });
    } catch (error) {
      if (error instanceof PhotoRequestError && error.status === 404) {
        // Only resend bytes if the server couldn't find either the original or the JPEG.
        sendFile = true;
        throw transferError ?? new PhotoRequestError("The upload didn’t reach storage. Please try again.", 502);
      }
      throw error;
    }
  }, report);
}

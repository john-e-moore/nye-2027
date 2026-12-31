"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { maxBatchPhotos, photoTypes } from "./formats";
import { maxUploaderLength, uploaderName } from "./photo";
import { PhotoRequestError } from "./request";
import { photoExtension, startSession, uploadMessage, uploadPhoto, type UploadItem } from "./upload";
import { forgetUploads, loadBatch, permanentFailure, processSaved, saveBatch } from "./upload-queue";

const extensions = Object.keys(photoTypes);
const accept = [...extensions.map((extension) => `.${extension}`), ...new Set(Object.values(photoTypes))].join(",");

function useUploadWakeLock(busy: boolean) {
  useEffect(() => {
    if (!busy) return;
    let done = false;
    let lock: WakeLockSentinel | undefined;
    async function keepAwake() {
      if (document.hidden || !navigator.wakeLock || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (done) await next.release();
        else lock = next;
      } catch { /* Battery saver or the browser may deny the request. */ }
    }
    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release().catch(() => {});
    };
  }, [busy]);
}

export default function UploadForm() {
  const [files, setFiles] = useState<File[]>([]);
  const [inputKey, setInputKey] = useState(0);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [verified, setVerified] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [issues, setIssues] = useState(new Map<File, string>());
  const [pending, setPending] = useState<UploadItem[]>([]);
  const [saved, setSaved] = useState(false);
  const [storageWarning, setStorageWarning] = useState("");
  const running = useRef(false);
  const mounted = useRef(false);
  const needsCode = useRef(false);
  const workerRegistration = useRef<ServiceWorkerRegistration | undefined>(undefined);
  useUploadWakeLock(busy);

  async function runBatch(items: UploadItem[], persistent: boolean, failures = new Map<File, string>()) {
    const single = items.length === 1;
    const remaining = new Set<UploadItem>();
    let paused = "";
    let finished = 0;
    let sent = 0;
    const queue = items.values();
    const worker = async () => {
      for (const item of queue) {
        if (!mounted.current) return;
        if (paused) {
          failures.set(item.file, paused);
          remaining.add(item);
          continue;
        }
        const report = (status: string, showForBatch?: boolean) => {
          if (single) setProgress(status);
          else if (showForBatch) setProgress(`${finished} of ${items.length} processed. ${status}`);
        };
        try {
          if (persistent) await processSaved(item, report);
          else await uploadPhoto(item, report);
          sent++;
        } catch (error) {
          if (error instanceof PhotoRequestError && error.status === 401) {
            paused = "Enter the party code again to finish uploading.";
            needsCode.current = true;
            setVerified(false);
          }
          if (!navigator.onLine) paused = uploadMessage(error);
          if (!permanentFailure(error)) remaining.add(item);
          failures.set(item.file, paused || uploadMessage(error));
        }
        finished++;
        if (!single) setProgress(`${finished} of ${items.length} photos processed`);
      }
    };
    const mobile = window.matchMedia("(pointer: coarse), (max-width: 768px)").matches;
    setProgress(single ? "Uploading photo…" : `Uploading ${items.length} photos…`);
    await Promise.all(Array.from({ length: Math.min(mobile ? 2 : 4, items.length) }, worker));

    if (!mounted.current) return;
    setPending(items.filter((item) => remaining.has(item)));
    setSaved(persistent && remaining.size > 0);
    setFiles([...failures.keys()]);
    setIssues(failures);
    setInputKey((value) => value + 1);
    if (sent) setMessage(`${sent} ${sent === 1 ? "photo" : "photos"} added to the slideshow. Thank you!`);
    if (failures.size) setError(paused || `${failures.size} couldn’t be added. See the details beside each file.`);
  }

  function finish() {
    running.current = false;
    setProgress("");
    setBusy(false);
  }

  const resume = useEffectEvent(async (initial: boolean) => {
    if (running.current || needsCode.current || (!initial && !saved)) return;
    running.current = true;
    try {
      const items = await loadBatch();
      if (!mounted.current) return;
      if (!items.length) {
        if (saved) {
          setPending([]);
          setSaved(false);
          setFiles([]);
          setIssues(new Map());
          setError("");
          setMessage("No uploads left on this device.");
        }
        return;
      }
      setBusy(true);
      setVerified(true);
      setName(items[0].name);
      setFiles(items.map((item) => item.file));
      setPending(items);
      setSaved(true);
      setIssues(new Map());
      setMessage("");
      setError("");
      await runBatch(items, true);
    } catch {
      setStorageWarning("This browser couldn’t open saved uploads. Keep this page open while uploading.");
    } finally {
      setChecking(false);
      finish();
    }
  });

  const background = useEffectEvent(() => {
    const registration = workerRegistration.current;
    if (!saved || needsCode.current || !registration?.active) return;
    registration.active.postMessage("resume-photos");
    if ("sync" in registration) {
      const sync = registration.sync as { register(tag: string): Promise<void> };
      void sync.register("resume-photos").catch(() => {});
    }
  });

  useEffect(() => {
    mounted.current = true;
    let active = true;
    if ("serviceWorker" in navigator && navigator.locks) {
      void navigator.serviceWorker.register("/upload-worker.js", {
        scope: "/photos", updateViaCache: "none",
      }).then((result) => {
        if (active) {
          workerRegistration.current = result;
          if (document.hidden) background();
        }
      }).catch(() => {});
    }
    // Let the development Strict Mode cleanup finish before reading the queue.
    queueMicrotask(() => { if (active) void resume(true); });
    const show = () => { if (!document.hidden) void resume(false); };
    const hide = () => background();
    const visibility = () => document.hidden ? hide() : show();
    window.addEventListener("online", show);
    window.addEventListener("pageshow", show);
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      mounted.current = active = false;
      window.removeEventListener("online", show);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  useEffect(() => {
    // The guest can switch apps while the browser is still saving the files.
    if (saved && document.hidden) background();
  }, [saved]);

  async function uploadPhotos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files.length || running.current || checking) return;
    setMessage("");
    setError("");
    if (files.length > maxBatchPhotos) {
      setError(`Choose up to ${maxBatchPhotos} photos at a time.`);
      return;
    }
    const uploader = uploaderName(name);
    if (!uploader) {
      setError("Enter the name you’d like shown on the slideshow.");
      return;
    }
    running.current = true;
    setBusy(true);
    try {
      if (!verified) {
        setProgress("Checking party code…");
        await startSession(code.trim(), setProgress);
        needsCode.current = false;
        setVerified(true);
        setCode("");
      }
      setIssues(new Map());
      if (pending.length) {
        await runBatch(pending, saved);
        return;
      }
      const failures = new Map<File, string>();
      const items: UploadItem[] = [];
      files.forEach((file, order) => {
        try {
          photoExtension(file);
          items.push({ file, order, name: uploader, id: crypto.randomUUID(), createdAt: Date.now() });
        } catch (error) {
          failures.set(file, uploadMessage(error));
        }
      });
      let persistent = false;
      if (items.length) {
        setProgress("Saving photos on this device…");
        try {
          persistent = await saveBatch(items);
          if (!persistent) {
            setError("Another upload is saved in this browser. Reload to resume it first.");
            return;
          }
          setStorageWarning("");
        } catch {
          setStorageWarning("This device couldn’t save the queue. Keep this page open until uploads finish.");
        }
        setSaved(persistent);
        setPending(items);
      }
      await runBatch(items, persistent, failures);
    } catch (error) {
      setError(uploadMessage(error));
    } finally {
      finish();
    }
  }

  async function clearPending() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      if (saved) await forgetUploads(pending);
      setFiles([]);
      setPending([]);
      setSaved(false);
      setIssues(new Map());
      setInputKey((value) => value + 1);
      setError("");
      setMessage("Cleared remaining uploads from this device.");
    } catch {
      setError("Couldn’t clear the saved photos. Please try again.");
    } finally {
      finish();
    }
  }

  return (
    <form className="photo-panel photo-form" onSubmit={uploadPhotos}>
      {!verified && (
        <label>
          Party code
          <input type="password" value={code} onChange={(event) => setCode(event.target.value)}
            maxLength={256} required disabled={busy || checking} autoComplete="off" />
        </label>
      )}
      <label>
        Your name
        <input type="text" value={name} onChange={(event) => setName(event.target.value)}
          maxLength={maxUploaderLength} required disabled={busy || checking || !!pending.length} autoComplete="name" aria-describedby="uploader-name-hint" />
      </label>
      <p className="photo-hint" id="uploader-name-hint">This name will appear with your photos on the TV.</p>
      <label>
        Choose photos
        <input key={inputKey} type="file" multiple accept={accept} disabled={busy || checking || !!pending.length} aria-describedby="photo-formats photo-limit"
          onChange={(event) => {
            setFiles(Array.from(event.target.files ?? []));
            setIssues(new Map());
            setMessage("");
            setError("");
          }} />
      </label>
      <p className="photo-hint" id="photo-formats">
        JPEG, PNG, WebP, AVIF, and HEIC/HEIF. Up to 20 MB each.
      </p>
      {!!files.length && (
        <ul className="photo-files">
          {files.map((file, index) => (
            <li key={index}>
              {file.name}
              {issues.has(file) && <div className="photo-error">{issues.get(file)}</div>}
            </li>
          ))}
        </ul>
      )}
      <button className="photo-button" disabled={busy || checking || !files.length || (!!issues.size && !pending.length)}>
        {busy ? "Uploading…" : pending.length ? "Retry remaining photos" : "Add photos"}
      </button>
      {!!pending.length && !busy && (
        <button type="button" className="photo-button photo-secondary" onClick={clearPending}>
          Clear remaining uploads
        </button>
      )}
      <p className="photo-hint" id="photo-limit">
        Up to {maxBatchPhotos} photos at a time. This browser saves unfinished uploads for up to 24 hours.
      </p>
      {saved && <p className="photo-hint">Saved on this device. Return to this page in the same browser to resume.</p>}
      {storageWarning && <p className="photo-hint">{storageWarning}</p>}
      <p role="status">{progress || message}</p>
      {error && <p role="alert" className="photo-error">{error}</p>}
    </form>
  );
}

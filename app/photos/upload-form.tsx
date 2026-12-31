"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { maxBatchPhotos, photoTypes } from "./formats";
import { maxUploaderLength, uploaderName } from "./photo";
import { PhotoRequestError } from "./request";
import { startSession, uploadMessage, uploadPhoto, type StagedUpload } from "./upload";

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
  const staged = useRef(new WeakMap<File, StagedUpload>());
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [issues, setIssues] = useState(new Map<File, string>());
  useUploadWakeLock(busy);

  async function uploadPhotos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files.length || busy) return;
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

    setBusy(true);
    setIssues(new Map());
    const failures = new Map<File, string>();
    const single = files.length === 1;
    let paused = "";
    try {
      if (!verified) {
        setProgress("Checking party code…");
        await startSession(code.trim(), setProgress);
        setVerified(true);
        setCode("");
      }

      const pending = files.values();
      let finished = 0;
      const worker = async () => {
        for (const file of pending) {
          if (paused) {
            failures.set(file, paused);
            continue;
          }
          try {
            await uploadPhoto(file, uploader, staged.current, (status, showForBatch) => {
              if (single) setProgress(status);
              else if (showForBatch) setProgress(`${finished} of ${files.length} processed. ${status}`);
            });
          } catch (error) {
            if (error instanceof PhotoRequestError && error.status === 401) {
              paused = "Enter the party code again to finish uploading.";
              setVerified(false);
            }
            if (!navigator.onLine) paused = uploadMessage(error);
            failures.set(file, uploadMessage(error));
          }
          finished++;
          if (!single) setProgress(`${finished} of ${files.length} photos processed`);
        }
      };
      const mobile = window.matchMedia("(pointer: coarse), (max-width: 768px)").matches;
      const workers = Math.min(mobile ? 2 : 4, files.length);
      setProgress(single ? "Uploading photo…" : `Uploading ${files.length} photos…`);
      await Promise.all(Array.from({ length: workers }, worker));

      const failed = files.filter((file) => failures.has(file));
      const sent = files.length - failed.length;
      setFiles(failed);
      setIssues(failures);
      setInputKey((value) => value + 1);
      if (sent) setMessage(`${sent} ${sent === 1 ? "photo" : "photos"} added to the slideshow. Thank you!`);
      if (failed.length) setError(`${failed.length} couldn’t be added. See the details beside each file.`);
    } catch (error) {
      setError(uploadMessage(error));
    } finally {
      setProgress("");
      setBusy(false);
    }
  }

  return (
    <form className="photo-panel photo-form" onSubmit={uploadPhotos}>
      {!verified && (
        <label>
          Party code
          <input type="password" value={code} onChange={(event) => setCode(event.target.value)}
            maxLength={256} required disabled={busy} autoComplete="off" />
        </label>
      )}
      <label>
        Your name
        <input type="text" value={name} onChange={(event) => setName(event.target.value)}
          maxLength={maxUploaderLength} required disabled={busy} autoComplete="name" aria-describedby="uploader-name-hint" />
      </label>
      <p className="photo-hint" id="uploader-name-hint">This name will appear with your photos on the TV.</p>
      <label>
        Choose photos
        <input key={inputKey} type="file" multiple accept={accept} disabled={busy} aria-describedby="photo-formats photo-limit"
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
      <button className="photo-button" disabled={busy || !files.length}>
        {busy ? "Uploading…" : issues.size ? "Retry remaining photos" : "Add photos"}
      </button>
      <p className="photo-hint" id="photo-limit">Up to {maxBatchPhotos} photos at a time.</p>
      {busy && <p className="photo-hint">Keep this page open until your photos are added.</p>}
      <p role="status">{progress || message}</p>
      {error && <p role="alert" className="photo-error">{error}</p>}
    </form>
  );
}

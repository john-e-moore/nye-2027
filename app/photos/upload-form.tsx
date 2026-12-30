"use client";

import { useRef, useState, type FormEvent } from "react";
import { put } from "@vercel/blob/client";
import { isPhotoExtension, maxBatchPhotos, maxPhotoBytes, photoTypes } from "./formats";
import { maxUploaderLength, uploaderName } from "./photo";
import { PhotoRequestError, photoRequest } from "./request";

const extensions = Object.keys(photoTypes);
const accept = [...extensions.map((extension) => `.${extension}`), ...new Set(Object.values(photoTypes))].join(",");

function fileExtension(file: File) {
  return file.name.includes(".") ? file.name.split(".").at(-1)!.toLowerCase() : "";
}

export default function UploadForm() {
  const [files, setFiles] = useState<File[]>([]);
  const [inputKey, setInputKey] = useState(0);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const staged = useRef(new WeakMap<File, { name: string; pathname: string }>());
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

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
    const failed: File[] = [];
    let firstFailure = "";

    try {
      if (!verified) {
        await photoRequest("session", { role: "guest", value: code.trim() });
        setVerified(true);
        setCode("");
      }
      for (const [index, file] of files.entries()) {
        const extension = fileExtension(file);
        if (!isPhotoExtension(extension) || !file.size || file.size > maxPhotoBytes) {
          failed.push(file);
          continue;
        }
        const label = `Uploading photo ${index + 1} of ${files.length}`;
        setProgress(label);
        try {
          let upload = staged.current.get(file);
          if (upload?.name !== uploader) {
            const { pathname, token } = await photoRequest<{ pathname: string; token: string }>("upload", {
              extension, name: uploader,
            });
            await put(pathname, file, {
              access: "private",
              token,
              contentType: photoTypes[extension],
              onUploadProgress: ({ percentage }) => setProgress(`${label} · ${Math.round(percentage)}%`),
            });
            upload = { name: uploader, pathname };
            staged.current.set(file, upload);
          }
          setProgress(`Preparing photo ${index + 1} of ${files.length}…`);
          await photoRequest("upload/complete", { pathname: upload.pathname });
          staged.current.delete(file);
        } catch (error) {
          if (error instanceof PhotoRequestError) {
            if (error.status === 401) setVerified(false);
            if ([404, 422].includes(error.status)) staged.current.delete(file);
          }
          if (!firstFailure && error instanceof Error) firstFailure = error.message;
          failed.push(file);
        }
      }
      const sent = files.length - failed.length;
      setFiles(failed);
      setInputKey((value) => value + 1);
      if (sent) setMessage(`${sent} ${sent === 1 ? "photo" : "photos"} added to the slideshow. Thank you!`);
      if (failed.length) setError(`${failed.length} couldn’t be added. ${firstFailure || "Check the format and size, then retry or choose new photos."}`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t start the upload.");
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
            setMessage("");
            setError("");
          }} />
      </label>
      <p className="photo-hint" id="photo-formats">
        JPEG, PNG, WebP, AVIF, and HEIC/HEIF. Up to 20 MB each.
      </p>
      {!!files.length && <ul className="photo-files">{files.map((file, index) => <li key={index}>{file.name}</li>)}</ul>}
      <button className="photo-button" disabled={busy || !files.length}>
        {busy ? "Uploading…" : "Add photos"}
      </button>
      <p className="photo-hint" id="photo-limit">Up to {maxBatchPhotos} photos at a time.</p>
      <p role="status">{progress || message}</p>
      {error && <p role="alert" className="photo-error">{error}</p>}
    </form>
  );
}

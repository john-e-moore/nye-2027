"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { photoRequest } from "../request";

import { photoSource, type ManagedPhoto } from "../photo";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/New_York",
});

function PhotoPreview({ photoKey }: { photoKey: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="review-preview">Preview unavailable</p>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- The photo endpoint needs the host's session cookie.
    <img className="review-preview" src={photoSource(photoKey)}
      alt="Guest submission" loading="lazy" onError={() => setFailed(true)} />
  );
}

export default function ManagePhotos() {
  const [photos, setPhotos] = useState<ManagedPhoto[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    photoRequest<{ photos: ManagedPhoto[] }>("manage").then(
      ({ photos }) => { if (active) setPhotos(photos); },
      (error: Error) => { if (active) setError(error.message); },
    );
    return () => { active = false; };
  }, []);

  async function update(body?: { key: string }) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await photoRequest<{ photos: ManagedPhoto[] }>("manage", body);
      setPhotos(result.photos);
      setMessage(body ? "Photo removed." : "Photos refreshed.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t update the photos.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Uploaded photos">
      <div className="photo-actions">
        <Link href="/slideshow" className="photo-button">Open slideshow</Link>
        <button className="photo-button photo-secondary" onClick={() => update()} disabled={busy || (!photos && !error)}>Refresh photos</button>
      </div>
      <p role="status">{message || (!photos && !error ? "Loading photos…" : "")}</p>
      {error && <p className="photo-error" role="alert">{error}</p>}
      {photos?.length === 0 && <p className="photo-panel">No photos have been uploaded yet.</p>}
      <ul className="review-grid">
        {photos?.map(({ key, uploader, uploadedAt, earlierUpload }) => (
          <li className="photo-panel review-card" key={key}>
            <PhotoPreview photoKey={key} />
            {uploader && <p className="photo-uploader"><bdi>{uploader}</bdi></p>}
            {earlierUpload && <p className="photo-hint">Earlier upload · off the slideshow</p>}
            <time dateTime={uploadedAt}>{dateFormat.format(new Date(uploadedAt))}</time>
            <div className="photo-actions">
              <button className="photo-button photo-secondary" disabled={busy} onClick={() => update({ key })}>
                Remove photo
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

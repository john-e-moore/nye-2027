"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { photoRequest } from "../request";

type Photo = { filename: string; uploadedAt: string };
const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/New_York",
});

function ReviewPreview({ filename }: { filename: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="review-preview">Preview unavailable</p>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- The photo endpoint needs the host's session cookie.
    <img className="review-preview" src={`/api/photos/image?pending=${encodeURIComponent(filename)}`}
      alt="Guest submission" loading="lazy" onError={() => setFailed(true)} />
  );
}

export default function ReviewQueue() {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    photoRequest<{ photos: Photo[] }>("review").then(
      ({ photos }) => { if (active) setPhotos(photos); },
      (error: Error) => { if (active) setError(error.message); },
    );
    return () => { active = false; };
  }, []);

  async function update(body?: { filename: string; action: "approve" | "remove" }) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await photoRequest<{ photos: Photo[] }>("review", body);
      setPhotos(result.photos);
      setMessage(body ? "Review saved." : "Queue refreshed.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t update the queue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Pending photos">
      <div className="photo-actions">
        <Link href="/slideshow" className="photo-button">Open slideshow</Link>
        <button className="photo-button photo-secondary" onClick={() => update()} disabled={busy}>Refresh queue</button>
      </div>
      <p role="status">{message || (!photos && !error ? "Loading queue…" : "")}</p>
      {error && <p className="photo-error" role="alert">{error}</p>}
      {photos?.length === 0 && <p className="photo-panel">No photos waiting for review.</p>}
      <ul className="review-grid">
        {photos?.map(({ filename, uploadedAt }) => (
          <li className="photo-panel review-card" key={filename}>
            <ReviewPreview filename={filename} />
            <time dateTime={uploadedAt}>{dateFormat.format(new Date(uploadedAt))}</time>
            <div className="photo-actions">
              <button className="photo-button" disabled={busy} onClick={() => update({ filename, action: "approve" })}>
                Approve
              </button>
              <button className="photo-button photo-secondary" disabled={busy} onClick={() => update({ filename, action: "remove" })}>
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

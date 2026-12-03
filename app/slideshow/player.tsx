"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { photoRequest } from "../photos/request";

const slideInterval = 5000;
const idleRefresh = 10000;
const source = (id: string) => `/api/photos/image?approved=${id}`;

export default function Player() {
  const stage = useRef<HTMLElement>(null);
  const [photos, setPhotos] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const current = photos?.[index];
  const next = photos?.[index + 1] ?? photos?.[0];

  const refresh = useCallback(async (signal: AbortSignal) => {
    try {
      const { photos } = await photoRequest<{ photos: string[] }>("slides");
      if (signal.aborted) return;
      setPhotos(photos);
      setIndex(0);
      setError("");
    } catch (error) {
      if (signal.aborted) return;
      setError(error instanceof Error ? error.message : "Couldn’t load the slideshow.");
      setPhotos((previous) => previous ? [...previous] : []);
      setIndex(0);
    }
  }, []);

  useEffect(() => {
    if (current && !playing) return;
    const controller = new AbortController();
    const delay = current ? slideInterval : photos === null ? 0 : idleRefresh;
    const timer = window.setTimeout(() => {
      if (current && index + 1 < (photos?.length ?? 0)) {
        setIndex(index + 1);
      } else {
        void refresh(controller.signal);
      }
    }, delay);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [current, index, photos, playing, refresh]);

  useEffect(() => {
    if (!next || next === current) return;
    const image = new Image();
    image.src = source(next);
  }, [current, next]);

  async function playFullscreen() {
    const element = stage.current;
    if (!element) return;
    setPlaying(true);
    try {
      if (!element.requestFullscreen) throw new Error("Fullscreen unavailable");
      await element.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  }

  useEffect(() => {
    if (!expanded) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setExpanded(false);
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [expanded]);

  return (
    <section ref={stage} aria-label="Slideshow player" className={expanded ? "slideshow-stage expanded" : "slideshow-stage"}>
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element -- The photo endpoint needs the host's session cookie.
        <img className="slideshow-photo" src={source(current)} alt={`Approved photo ${index + 1} of ${photos?.length}`} />
      ) : (
        <p className="slideshow-empty" role="status">{error || (photos ? "Approved photos will appear here." : "Loading photos…")}</p>
      )}
      <div className="slideshow-controls">
        <button className="photo-button play-fullscreen" disabled={!current} onClick={playFullscreen}>Play fullscreen</button>
        <button className="photo-button" disabled={!current} onClick={() => setPlaying((active) => !active)}>
          {playing ? "Pause" : "Play"}
        </button>
        <button className="photo-button exit-fullscreen" onClick={() => {
          if (expanded) setExpanded(false);
          else if (document.fullscreenElement) void document.exitFullscreen();
        }}>Exit fullscreen</button>
      </div>
      {current && error && <p className="slideshow-error" role="status">{error}</p>}
    </section>
  );
}

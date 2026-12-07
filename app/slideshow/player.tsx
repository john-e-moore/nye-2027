"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { photoRequest } from "../photos/request";
import { advanceSlide, syncApprovals, type Playback } from "./queue";

const slideInterval = 10_000;
const approvalRefresh = 3_000;
const source = (id: string) => `/api/photos/image?approved=${id}`;

// The QR code uses the same origin as the player, including its Preview deployment.
const subscribeToOrigin = () => () => {};
const uploadUrl = () => new URL("/photos", window.location.origin).href;

export default function Player() {
  const stage = useRef<HTMLElement>(null);
  const [playback, setPlayback] = useState<Playback>({ approved: [], queue: null, playing: false });
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const guestUpload = useSyncExternalStore(subscribeToOrigin, uploadUrl, () => "");
  const { queue, playing } = playback;
  const current = queue?.[0];
  const next = queue?.[1];
  const canAdvance = Boolean(next) || playback.approved.length > 1;

  useEffect(() => {
    let active = true;
    let timer: number;

    async function refresh() {
      try {
        const { photos } = await photoRequest<{ photos: string[] }>("slides");
        if (!active) return;
        setPlayback((previous) => syncApprovals(previous, photos));
        setError("");
      } catch (error) {
        if (active) setError(error instanceof Error ? error.message : "Couldn’t load the slideshow.");
      } finally {
        if (active) timer = window.setTimeout(refresh, approvalRefresh);
      }
    }

    timer = window.setTimeout(refresh, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!playing || !current || !canAdvance) return;
    const timer = window.setTimeout(() => {
      setPlayback((previous) => advanceSlide(previous, current));
    }, slideInterval);
    return () => window.clearTimeout(timer);
  }, [current, playing, canAdvance]);

  useEffect(() => {
    if (!next || next === current) return;
    const image = new Image();
    image.src = source(next);
  }, [current, next]);

  async function playFullscreen() {
    const element = stage.current;
    if (!element) return;
    setPlayback((previous) => ({ ...previous, playing: true }));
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
      <div className="slideshow-content">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element -- The photo endpoint needs the host's session cookie.
          <img className="slideshow-photo" src={source(current)} alt="Approved guest photo" />
        ) : (
          <p className="slideshow-empty" role="status">{error || (queue ? "Approved photos will appear here." : "Loading photos…")}</p>
        )}
        <a className="slideshow-qr" href="/photos" target="_blank" rel="noreferrer">
          {guestUpload && <QRCodeSVG value={guestUpload} title="Scan to add your photos" marginSize={4} level="M" />}
          <span>Add your photos</span>
        </a>
      </div>
      <div className="slideshow-controls">
        <button className="photo-button play-fullscreen" onClick={playFullscreen}>Play fullscreen</button>
        <button className="photo-button" onClick={() =>
          setPlayback((previous) => ({ ...previous, playing: !previous.playing }))}>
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

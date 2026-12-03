import Link from "next/link";
import { notFound } from "next/navigation";
import { photosEnabled } from "../photos/config";
import HostGate from "../photos/host-gate";
import Player from "./player";
import "../photos/photos.css";

export const metadata = { title: "2026 flashback · Stoop Years Eve", robots: { index: false } };

export default function SlideshowPage() {
  if (!photosEnabled()) notFound();
  return (
    <main className="frame photo-page slideshow-page">
      <Link href="/photos/host">← Review photos</Link>
      <header>
        <p className="label">Stoop Years Eve</p>
        <h1>2026 flashback</h1>
      </header>
      <HostGate>
        <Player />
      </HostGate>
    </main>
  );
}

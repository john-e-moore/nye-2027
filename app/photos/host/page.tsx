import Link from "next/link";
import { notFound } from "next/navigation";
import { photosEnabled } from "../config";
import HostGate from "../host-gate";
import ReviewQueue from "./review-queue";
import "../photos.css";

export const metadata = { title: "Review photos · Stoop Years Eve", robots: { index: false } };

export default function ReviewPage() {
  if (!photosEnabled()) notFound();
  return (
    <main className="frame photo-page">
      <Link href="/">← Invitation</Link>
      <header>
        <p className="label">2026 flashback slideshow</p>
        <h1>Review photos</h1>
        <p>Approve the photos you want to show on the TV.</p>
      </header>
      <HostGate>
        <ReviewQueue />
      </HostGate>
    </main>
  );
}

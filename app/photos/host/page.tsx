import Link from "next/link";
import { notFound } from "next/navigation";
import { photosEnabled } from "../config";
import HostGate from "../host-gate";
import ManagePhotos from "./manage-photos";
import "../photos.css";

export const metadata = { title: "Manage photos · Stoop Years Eve", robots: { index: false } };

export default function ManagePhotosPage() {
  if (!photosEnabled()) notFound();
  return (
    <main className="frame photo-page">
      <Link href="/">← Invitation</Link>
      <header>
        <p className="label">2026 flashback slideshow</p>
        <h1>Manage photos</h1>
        <p>Remove any photo you don’t want to show on the TV.</p>
      </header>
      <HostGate>
        <ManagePhotos />
      </HostGate>
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { photosEnabled } from "./config";
import UploadForm from "./upload-form";
import "./photos.css";

export const metadata = { title: "Add photos · Stoop Years Eve", robots: { index: false } };

export default function UploadPage() {
  if (!photosEnabled()) notFound();
  return (
    <main className="frame photo-page">
      <Link href="/#activities">← Back to the invitation</Link>
      <header>
        <p className="label">2026 flashback slideshow</p>
        <h1>Add your photos</h1>
        <p>Share your favorite moments from 2026. The host will review your photos before they go on the TV.</p>
      </header>
      <UploadForm />
    </main>
  );
}

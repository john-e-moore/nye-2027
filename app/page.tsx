import Link from "next/link";
import { photosEnabled } from "./photos/config";
import { maxBatchPhotos } from "./photos/formats";
import "./photos/photos.css";
import DiscoBall from "./disco-ball";
import Countdown from "./countdown";

const partyStart = "2026-12-31T20:00:00-05:00";

const menu = {
  Food: [
    "Deviled eggs",
    "Everything pigs in blankets",
    "Rice crispy treats",
    "Pistachio brownies",
  ],
  Drinks: ["Champagne", "Espresso martinis", "Spindrift", "Water"],
};

function StoopIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
      <path
        d="M2 20v-3l3-3v-3l3-3V5l3-3 10 3v9l-9 9-10-3 M12 23v-3l3-3v-3l3-3V8l3-3 M2 17l10 3 M5 14l10 3 M5 11l10 3 M8 8l10 3 M8 5l10 3"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Home() {
  const showPhotos = photosEnabled();
  return (
    <>
      <main className="frame invitation-page" id="top">
        <section className="hero" aria-labelledby="party-title">
          <div className="hero-copy">
            <p className="label invitation"><StoopIcon className="invitation-stoop" /> You’re invited</p>
            <h1 id="party-title">Stoop<br /><em>Years Eve</em></h1>
            <p className="welcome">
              Come dressed up, get cozy, and ring in 2027 with us.
            </p>
            <Countdown startsAt={partyStart} />
            <a className="details-link label" href="#details">Party details</a>
          </div>
          <DiscoBall />
        </section>

        <section id="details" className="details" aria-label="Party details">
          <dl>
            <div>
              <dt className="label">When</dt>
              <dd>
                <time dateTime={partyStart}>
                  Thursday, December 31
                  <span className="detail-note">2026 · 8:00 PM</span>
                </time>
              </dd>
            </div>
            <div>
              <dt className="label">Where</dt>
              <dd>The Moore Household</dd>
            </div>
            <div>
              <dt className="label">Dress code</dt>
              <dd>Dress to impress</dd>
            </div>
          </dl>
        </section>

        <section id="menu" className="section section-grid" aria-labelledby="menu-title">
          <div className="section-intro">
            <StoopIcon className="section-stoop" />
            <h2 id="menu-title">On the <em>table</em></h2>
          </div>
          <div className="menu-columns">
            {Object.entries(menu).map(([course, items]) => (
              <div key={course}>
                <h3 className="label">{course}</h3>
                <ul>
                  {items.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            ))}
            <div className="bring">
              <h3 className="label">What to bring</h3>
              <p>A drink or easy to eat food.</p>
            </div>
          </div>
        </section>

        <section id="activities" className="section section-grid" aria-labelledby="activities-title">
          <div className="section-intro">
            <StoopIcon className="section-stoop" />
            <h2 id="activities-title">At the <em>party</em></h2>
          </div>
          <div className="activities">
            <div className="activity">
              <h3>Custom lighter/magnet station</h3>
              <p>Make your own magnet or decorate a lighter with comic or magazine clippings.</p>
            </div>
            <div className="activity">
              {!showPhotos && <p className="label coming-soon">Coming soon</p>}
              <h3>2026 flashback slideshow</h3>
              {showPhotos ? (
                <>
                  <p>Share your favorite photos from 2026 for the party slideshow.</p>
                  <Link className="photo-button invitation-photos" href="/photos">Add photos</Link>
                  <p className="photo-hint">Up to {maxBatchPhotos} photos at a time.</p>
                </>
              ) : (
                <p>You’ll be able to upload your favorite photos from 2026 right here.</p>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer frame">
        <StoopIcon className="footer-stoop" />
        <p>See you on the stoop.</p>
        <div className="footer-links">
          <a className="label" href="https://partiful.com/">
            RSVP on Partiful
          </a>
          <a className="label" href="#top">Back to top</a>
        </div>
      </footer>
    </>
  );
}

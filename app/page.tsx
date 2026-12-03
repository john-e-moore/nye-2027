import DiscoBall from "./disco-ball";

const menu = {
  Food: [
    "Deviled eggs",
    "Everything pigs in blankets",
    "Rice crispy treats",
    "Pistachio brownies",
  ],
  Drinks: ["Champagne", "Espresso martinis", "Spindrift", "Water"],
};

function Sparkle({ className }: { className?: string }) {
  return <span aria-hidden="true" className={className}>✦</span>;
}

export default function Home() {
  return (
    <>
      <header className="site-header frame" id="top">
        <a className="wordmark" href="#top">
          <Sparkle />
          Stoop Years Eve
        </a>
        <nav aria-label="Invitation">
          <a href="#details">Details</a>
          <a href="#menu">Menu</a>
          <a href="#activities">Activities</a>
        </nav>
      </header>

      <main className="frame">
        <section className="hero" aria-labelledby="party-title">
          <div className="hero-copy">
            <p className="label invitation"><span /> You’re invited</p>
            <h1 id="party-title">Stoop<br /><em>Years Eve</em></h1>
            <p className="welcome">
              Come dressed up, get cozy, and ring in 2027 with us.
              We’ll have a drink waiting for you.
            </p>
            <a className="details-link label" href="#details">Party details</a>
          </div>
          <DiscoBall />
        </section>

        <section id="details" className="details" aria-label="Party details">
          <dl>
            <div>
              <dt className="label">When</dt>
              <dd>
                <time dateTime="2026-12-31T20:00">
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
            <Sparkle className="section-sparkle" />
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
              <p>A drink or a food you can eat with your hands.</p>
            </div>
          </div>
        </section>

        <section id="activities" className="section section-grid" aria-labelledby="activities-title">
          <div className="section-intro">
            <Sparkle className="section-sparkle" />
            <h2 id="activities-title">Before <em>midnight</em></h2>
          </div>
          <div className="activities">
            <div className="activity">
              <h3>Lighter wrapping station</h3>
              <p>Give a lighter a little party outfit of its own.</p>
            </div>
            <div className="activity">
              <p className="label coming-soon">Coming soon</p>
              <h3>2026 flashback slideshow</h3>
              <p>You’ll be able to upload your favorite photos from 2026 right here.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer frame">
        <Sparkle className="footer-sparkle" />
        <p>See you on the stoop.</p>
        <a className="label" href="#top">Back to top</a>
      </footer>
    </>
  );
}

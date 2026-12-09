import Link from 'next/link';
import { AuthNav } from '@/components/auth-nav';
import { ServiceHealth } from '@/components/service-health';
export default function Home() {
  return (
    <>
      <header>
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            a
          </span>{' '}
          AnnaConnect<span className="brand-dot">.</span>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/discover">Discover food</Link>
          <a href="#mission">Our mission</a>
          <a href="#foundation">Project status</a>
          <Link href="/api-status">Service health</Link>
          <AuthNav />
        </nav>
      </header>
      <main>
        <section className="hero" id="mission">
          <div className="hero-copy">
            <p className="eyebrow">
              <span /> COMMUNITY. CARE. CONNECTION.
            </p>
            <h1>
              A little closer to
              <br />a <em>fuller plate.</em>
            </h1>
            <p className="intro">Find Free Food Near You</p>
            <p className="description">
              Discover Bhandaras, Langars and community food services happening
              around you.
            </p>
            <div className="hero-actions">
              <Link href="/discover" className="primary">
                Find free food near you <span aria-hidden="true">↗</span>
              </Link>
              <Link href="/events/new" className="nav-cta">
                Host a Bhandara / meal <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <p className="quiet">Free to discover. Built for everyone.</p>
          </div>
          <div
            className="table-art"
            role="img"
            aria-label="An illustrated plate shared around a community table"
          >
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <span className="art-label">THERE’S ALWAYS ROOM FOR ONE MORE</span>
            <div className="plate">
              <div className="food rice" />
              <div className="food curry" />
              <div className="food greens" />
              <div className="bread" />
              <div className="bread second" />
            </div>
            <div className="art-note">
              <span>♥</span>
              <div>
                A place at the table.
                <small>That’s where community begins.</small>
              </div>
            </div>
          </div>
        </section>
        <section className="promise">
          <span>One shared purpose</span>
          <p>
            Nobody should have to search endlessly
            <br />
            for a place offering free food.
          </p>
          <span className="promise-icon" aria-hidden="true">
            ✳
          </span>
        </section>
        <section id="foundation" className="foundation">
          <div className="section-heading">
            <div>
              <p className="eyebrow">BUILDING WITH PURPOSE</p>
              <h2>
                A strong foundation.
                <br />A meaningful journey ahead.
              </h2>
            </div>
            <p>
              Foundation, authentication, event management, discovery,
              real-time availability, and organiser/admin dashboards are active.
              Notifications and deployment automation are next.
            </p>
          </div>
          <div className="cards">
            <article>
              <span className="card-number">01 / EXPERIENCE</span>
              <h3>Made for everyone</h3>
              <p>
                A responsive Next.js foundation for simple, accessible food
                discovery without a mandatory account.
              </p>
              <span className="tag">Web foundation</span>
            </article>
            <article>
              <span className="card-number">02 / TRUST</span>
              <h3>Designed with care</h3>
              <p>
                Separate organiser updates and community reports. A data model
                built to preserve history and accountability.
              </p>
              <span className="tag">21 database entities</span>
            </article>
            <article>
              <span className="card-number">03 / INFRASTRUCTURE</span>
              <h3>Connected at the core</h3>
              <p>
                PostgreSQL with PostGIS, Redis, and private S3-compatible
                storage, connected through an Express API.
              </p>
              <span className="tag">Container-ready services</span>
            </article>
          </div>
          <ServiceHealth />
        </section>
      </main>
      <footer>
        <Link href="/" className="brand">
          AnnaConnect.
        </Link>
        <p>Good food. Shared freely. Found easily.</p>
        <span>Phase 6 · Dashboards</span>
      </footer>
    </>
  );
}

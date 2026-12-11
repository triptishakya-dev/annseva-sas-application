import Link from 'next/link';
import Image from 'next/image';
import { AuthNav } from '@/components/auth-nav';
import { FoodGallery } from '@/components/food-gallery';
import { CommunityReviews } from '@/components/community-reviews';

const steps = [
  {
    number: '01',
    icon: '⌖',
    title: 'Find your community',
    text: 'Explore Bhandaras, Langars, and community kitchens near you. A warm meal could be just around the corner.',
  },
  {
    number: '02',
    icon: '◷',
    title: 'Know before you go',
    text: 'Check the menu, timings, directions, and the latest food availability. Find a meal that works for you.',
  },
  {
    number: '03',
    icon: '♡',
    title: 'Come as you are',
    text: 'No account needed to discover. No judgement. Just good food and a place where you belong.',
  },
];

export default function Home() {
  return (
    <div className="home-page">
      <div className="announcement">
        A little kindness. A shared meal. A stronger community.{' '}
        <span aria-hidden="true">✳</span>
      </div>
      <header className="home-header">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            a
          </span>
          AnnaConnect<span className="brand-dot">.</span>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/discover">Find a meal</Link>
          <a href="#how-it-works">How it works</a>
          <a href="#food-gallery">Food gallery</a>
          <a href="#reviews">Reviews</a>
          <AuthNav />
        </nav>
      </header>
      <main>
        <section className="home-hero">
          <div className="home-hero-copy">
            <p className="eyebrow">
              <span /> GOOD FOOD. FOR EVERYONE.
            </p>
            <h1>
              A full plate.
              <br />A little hope.
              <br />
              <em>For every person.</em>
            </h1>
            <p className="home-description">
              Good food is a right we all deserve. We connect you with free
              community meals, and the people who make room for one more.
            </p>
            <div className="hero-actions">
              <Link href="/discover" className="primary">
                Find a meal near me <span aria-hidden="true">↗</span>
              </Link>
              <Link href="/events/new" className="home-secondary">
                Share a meal <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <div className="hero-reassurance">
              <span className="community-avatars" aria-hidden="true">
                <i>☺</i>
                <i>☺</i>
                <i>☺</i>
              </span>
              <p>
                Made of kindness.
                <br />
                <strong>Open to everyone.</strong>
              </p>
            </div>
          </div>
          <div className="meal-scene photo-scene">
            <Image
              className="hero-food-photo"
              src="https://images.unsplash.com/photo-1680993032090-1ef7ea9b51e5?auto=format&fit=max&w=1400&q=85"
              alt="A full Indian thali with golden puri, rice, dal, sabzi, chutney, and a sweet served on a steel plate"
              fill
              sizes="(max-width: 600px) 90vw, (max-width: 1000px) 45vw, 620px"
              preload
            />
            <span className="scene-word">made to be shared</span>
            <div className="scene-caption">
              <span className="caption-heart" aria-hidden="true">
                ♡
              </span>
              <div>
                A seat at the table.
                <small>There&apos;s always room for you.</small>
              </div>
              <span aria-hidden="true">↗</span>
            </div>
            <a
              className="scene-footnote photo-credit"
              href="https://unsplash.com/photos/a-silver-plate-topped-with-rice-and-different-types-of-food-dncjnYtmWHo"
              target="_blank"
              rel="noopener noreferrer"
            >
              Photo by Zoshua Colah / Unsplash ↗
            </a>
          </div>
        </section>
        <div className="values-strip">
          <span>Free meals, full hearts</span>
          <i aria-hidden="true">✳</i>
          <span>Everyone belongs</span>
          <i aria-hidden="true">✳</i>
          <span>Rooted in community</span>
          <i aria-hidden="true">✳</i>
          <span>Served with dignity</span>
        </div>
        <section className="belief-section" id="our-belief">
          <div>
            <p className="eyebrow">OUR SHARED BELIEF</p>
            <span className="belief-flower" aria-hidden="true">
              ✳
            </span>
          </div>
          <div>
            <h2>
              “Good food is a fundamental right. <br />
              <em>So is being treated with dignity.</em>”
            </h2>
            <p>
              This is the belief that brings us together. Across every kitchen,
              every community, and every shared plate — nobody should have to
              face hunger alone.
            </p>
            <span className="belief-signature">The heart of AnnaConnect</span>
          </div>
        </section>
        <section className="how-section" id="how-it-works">
          <div className="section-heading">
            <div>
              <p className="eyebrow">A LITTLE CLOSER TO A GOOD MEAL</p>
              <h2>Find food. Feel welcome.</h2>
            </div>
            <Link href="/discover" className="text-link">
              Explore community meals <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className="how-grid">
            {steps.map((step) => (
              <article key={step.number}>
                <div className="step-top">
                  <span className="step-icon" aria-hidden="true">
                    {step.icon}
                  </span>
                  <span>{step.number}</span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>
        <FoodGallery />
        <CommunityReviews />
        <section className="community-section">
          <div>
            <p className="eyebrow">FROM ONE KITCHEN TO MANY HEARTS</p>
            <h2>
              Have a little extra?
              <br />
              <em>Make someone&apos;s day.</em>
            </h2>
            <p>
              Whether you&apos;re a neighbourhood kitchen, a place of worship,
              or simply people who care — help your next meal reach the people
              around you.
            </p>
            <Link href="/events/new" className="primary">
              Host a community meal <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className="community-note">
            <span aria-hidden="true">❋</span>
            <p>
              “A shared meal doesn&apos;t just fill a plate.
              <br />
              It reminds us we&apos;re
              <br />
              <em>not alone.</em>”
            </p>
            <small>A little act. A lasting connection.</small>
          </div>
        </section>
      </main>
      <footer className="home-footer">
        <div>
          <Link href="/" className="brand">
            AnnaConnect<span className="brand-dot">.</span>
          </Link>
          <p>Good food. Shared freely. Found easily.</p>
        </div>
        <div className="footer-links">
          <Link href="/discover">Find a meal</Link>
          <Link href="/events/new">Share a meal</Link>
          <Link href="/api-status">Service status</Link>
        </div>
        <span>Built around kindness. ♡</span>
      </footer>
    </div>
  );
}

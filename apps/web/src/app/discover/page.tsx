import Link from 'next/link';
import { AuthNav } from '@/components/auth-nav';
import { DiscoverPanel } from '@/components/discover-panel';

export default function DiscoverPage() {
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
          <Link href="/discover">Discover</Link>
          <Link href="/api-status">Service health</Link>
          <AuthNav />
        </nav>
      </header>
      <main className="status-page discover-page">
        <p className="eyebrow">
          <span /> A GOOD MEAL IS CLOSER THAN YOU THINK
        </p>
        <h1>Find free meals nearby.</h1>
        <p className="auth-lead">
          Search published Bhandaras, Langars, and community kitchens by
          location, radius, diet, and availability.
        </p>
        <DiscoverPanel />
      </main>
    </>
  );
}

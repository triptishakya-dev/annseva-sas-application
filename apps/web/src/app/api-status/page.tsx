import Link from 'next/link';
import { ServiceHealth } from '@/components/service-health';
export default function StatusPage() {
  return (
    <main className="status-page">
      <Link href="/">← Back to AnnaConnect</Link>
      <p className="eyebrow">PHASE 1 / OPERATIONS</p>
      <h1>Connected services.</h1>
      <p>
        This checks the API, PostGIS database, Redis, and private storage
        bucket.
      </p>
      <ServiceHealth />
    </main>
  );
}

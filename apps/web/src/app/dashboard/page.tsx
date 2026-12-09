import Link from 'next/link';
import { OrganiserDashboardPanel } from '@/components/organiser-dashboard-panel';

export default function OrganiserDashboardPage() {
  return (
    <main className="status-page discover-page">
      <div className="wizard-top-links">
        <Link href="/">← Back to AnnaConnect</Link>
        <Link href="/events/manage">Manage events →</Link>
      </div>
      <p className="eyebrow">
        <span /> PHASE 6 / ORGANISER ANALYTICS
      </p>
      <h1>Organiser dashboard.</h1>
      <p className="auth-lead">
        Track views, saves, live updates, visitor check-ins, and organiser
        verification status.
      </p>
      <OrganiserDashboardPanel />
    </main>
  );
}

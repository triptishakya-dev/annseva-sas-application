import Link from 'next/link';
import { AdminDashboardPanel } from '@/components/admin-dashboard-panel';

export default function AdminDashboardPage() {
  return (
    <main className="status-page discover-page">
      <div className="wizard-top-links">
        <Link href="/">← Back to AnnaConnect</Link>
        <Link href="/account">Account →</Link>
      </div>
      <p className="eyebrow">
        <span /> PHASE 6 / ADMIN MODERATION
      </p>
      <h1>Admin moderation console.</h1>
      <p className="auth-lead">
        Review organiser verifications, moderate community reports, manage
        accounts, and inspect audit logs.
      </p>
      <AdminDashboardPanel />
    </main>
  );
}

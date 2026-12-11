import Link from 'next/link';
import { NotificationsPanel } from '@/components/notifications-panel';

export default function NotificationsPage() {
  return (
    <main className="status-page wizard-page">
      <div className="wizard-top-links">
        <Link href="/">← Back to AnnaConnect</Link>
        <Link href="/account">Account →</Link>
      </div>
      <p className="eyebrow">
        <span /> STAY CLOSE TO YOUR COMMUNITY
      </p>
      <h1>Alerts & preferences.</h1>
      <p className="auth-lead">
        Manage in-app alerts, email notifications, city meal subscriptions, and
        registered devices.
      </p>
      <NotificationsPanel />
    </main>
  );
}

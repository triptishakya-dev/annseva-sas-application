import Link from 'next/link';
import { ManageEventsPanel } from '@/components/manage-events-panel';

export default function ManageEventsPage() {
  return (
    <main className="status-page wizard-page">
      <div className="wizard-top-links">
        <Link href="/">← Back to AnnaConnect</Link>
        <Link href="/account">Account →</Link>
      </div>
      <p className="eyebrow">
        <span /> THE MEALS YOU MAKE POSSIBLE
      </p>
      <h1>Manage events.</h1>
      <p className="auth-lead">
        Review drafts, publish upcoming meals, update menus, and manage event
        photos.
      </p>
      <ManageEventsPanel />
    </main>
  );
}

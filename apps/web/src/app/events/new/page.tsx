import Link from 'next/link';
import { EventWizard } from '@/components/event-wizard';

export default function NewEventPage() {
  return (
    <main className="status-page wizard-page">
      <div className="wizard-top-links">
        <Link href="/">← Back to AnnaConnect</Link>
        <Link href="/events/manage">My events →</Link>
      </div>
      <p className="eyebrow">
        <span /> PHASE 3 / EVENT MANAGEMENT
      </p>
      <h1>Host a meal.</h1>
      <p className="auth-lead">
        Create a Bhandara, Langar, or community meal listing with menu items and
        photos.
      </p>
      <EventWizard mode="create" />
    </main>
  );
}

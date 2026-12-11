import { Suspense } from 'react';
import Link from 'next/link';
import { EventWizard } from '@/components/event-wizard';

async function EditEventContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EventWizard mode="edit" eventId={id} />;
}

export default function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="status-page wizard-page">
      <div className="wizard-top-links">
        <Link href="/events/manage">← Back to my events</Link>
        <Link href="/events/new">+ Host new event</Link>
      </div>
      <p className="eyebrow">
        <span /> A LITTLE CARE IN EVERY DETAIL
      </p>
      <h1>Update event.</h1>
      <p className="auth-lead">
        Edit schedule, servings, food menu, photos, or publish status.
      </p>
      <Suspense fallback={<p>Loading event editor…</p>}>
        <EditEventContent params={params} />
      </Suspense>
    </main>
  );
}

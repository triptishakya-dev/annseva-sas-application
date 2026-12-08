import { Suspense } from 'react';
import Link from 'next/link';
import { EventDetailPanel } from '@/components/event-detail-panel';

async function EventDetailContentLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EventDetailPanel eventId={id} />;
}

export default function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="status-page wizard-page">
      <div className="wizard-top-links">
        <Link href="/discover">← Back to discovery</Link>
        <Link href="/">Home</Link>
      </div>
      <Suspense fallback={<p>Loading event details…</p>}>
        <EventDetailContentLoader params={params} />
      </Suspense>
    </main>
  );
}

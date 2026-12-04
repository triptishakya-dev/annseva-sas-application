'use client';
import { useState } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { healthSchema } from '@annaconnect/shared';
export function ServiceHealth() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <HealthPanel />
    </QueryClientProvider>
  );
}
function HealthPanel() {
  const query = useQuery({
    queryKey: ['infrastructure-health'],
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const response = await fetch('/api/health', {
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      const body = await response.json();
      return healthSchema.parse(body.data);
    },
  });
  const health = query.data;
  return (
    <section
      className="health"
      aria-label="Infrastructure health"
      aria-busy={query.isFetching}
    >
      <div aria-live="polite">
        <h3>Infrastructure status</h3>
        <p>
          {query.isFetching
            ? 'Checking connected services…'
            : query.isError
              ? 'API unavailable. Start the services and retry.'
              : health?.status === 'ok'
                ? 'All required services are responding.'
                : 'Some services need attention.'}
        </p>
      </div>
      {health && !query.isFetching && !query.isError && (
        <div className="checks">
          {Object.entries(health.checks).map(([name, ok]) => (
            <span key={name} className={`check ${ok ? 'ok' : 'fail'}`}>
              {name}: {ok ? 'ready' : 'unavailable'}
            </span>
          ))}
        </div>
      )}
      <button
        type="button"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {query.isFetching ? 'Checking…' : 'Check again'}
      </button>
    </section>
  );
}

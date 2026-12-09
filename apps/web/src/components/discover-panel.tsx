'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  isEventAvailabilityLive,
  type Diet,
  type DiscoverEventsQuery,
} from '@annaconnect/shared';
import { fetchCurrentUser } from '@/lib/auth-client';
import {
  discoverEventsRequest,
  fetchEventCategories,
  setEventFavouriteRequest,
} from '@/lib/events-client';
import { useDiscoverRealtime } from '@/lib/realtime-client';
import { EventMap } from '@/components/event-map';

export function DiscoverPanel() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <DiscoverContent />
    </QueryClientProvider>
  );
}

function DiscoverContent() {
  const queryClient = useQueryClient();

  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [diet, setDiet] = useState<Diet | ''>('');
  const [availability, setAvailability] = useState<
    'AVAILABLE' | 'LIMITED' | ''
  >('');
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [radiusKm, setRadiusKm] = useState(25);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [onlyFavourites, setOnlyFavourites] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [favBusyId, setFavBusyId] = useState<string | null>(null);

  const [appliedQuery, setAppliedQuery] = useState<Partial<DiscoverEventsQuery>>({
    radiusKm: 25,
    includeDemo: false,
  });

  const handleRealtimeRefresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['discover-events'] });
  }, [queryClient]);

  const realtimeConnected = useDiscoverRealtime(handleRealtimeRefresh);

  const userQuery = useQuery({
    queryKey: ['discover-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const categoriesQuery = useQuery({
    queryKey: ['discover-categories'],
    queryFn: fetchEventCategories,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const eventsQuery = useQuery({
    queryKey: ['discover-events', appliedQuery],
    queryFn: () => discoverEventsRequest(appliedQuery),
    retry: false,
    refetchOnWindowFocus: false,
  });

  function applyFilters(nextCoords = coords, nextDemo = includeDemo) {
    setAppliedQuery({
      ...(q.trim() ? { q: q.trim() } : {}),
      ...(city.trim() ? { city: city.trim() } : {}),
      ...(categorySlug ? { categorySlug } : {}),
      ...(diet ? { diet } : {}),
      ...(availability ? { availability } : {}),
      ...(nextCoords
        ? {
            latitude: nextCoords.latitude,
            longitude: nextCoords.longitude,
            radiusKm,
          }
        : {}),
      includeDemo: nextDemo,
      includeCompleted: nextDemo,
    });
  }

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    applyFilters();
  }

  function handleUseNearMe() {
    if (!navigator.geolocation) {
      setGeoMessage('Browser geolocation is unavailable.');
      return;
    }
    setGeoMessage('Locating…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = {
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
        };
        setCoords(nextCoords);
        setGeoMessage(
          `Searching within ${radiusKm} km of (${nextCoords.latitude}, ${nextCoords.longitude})`,
        );
        applyFilters(nextCoords);
      },
      () => {
        setGeoMessage('Location permission denied. Filter by city instead.');
      },
    );
  }

  function handleClearNearMe() {
    setCoords(null);
    setGeoMessage(null);
    applyFilters(null);
  }

  async function handleToggleFavourite(eventId: string, currentlyFav: boolean) {
    if (!userQuery.data) {
      setGeoMessage('Sign in to save favourite events.');
      return;
    }
    setFavBusyId(eventId);
    try {
      await setEventFavouriteRequest(eventId, !currentlyFav);
      await queryClient.invalidateQueries({ queryKey: ['discover-events'] });
    } catch (err) {
      setGeoMessage(
        err instanceof Error ? err.message : 'Unable to update favourite.',
      );
    } finally {
      setFavBusyId(null);
    }
  }

  const allEvents = eventsQuery.data ?? [];
  const visibleEvents = onlyFavourites
    ? allEvents.filter((ev) => ev.isFavourited)
    : allEvents;
  const categories = categoriesQuery.data ?? [];

  return (
    <div className="discover-layout">
      <form className="auth-card discover-filters" onSubmit={handleSearchSubmit}>
        <div className="wizard-grid-3">
          <label>
            <span>Search</span>
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Bhandara, temple, area…"
            />
          </label>
          <label>
            <span>City</span>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="New Delhi"
            />
          </label>
          <label>
            <span>Category</span>
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="wizard-grid-3">
          <label>
            <span>Diet</span>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value as Diet | '')}
            >
              <option value="">Any diet</option>
              <option value="VEGETARIAN">Vegetarian</option>
              <option value="VEGAN">Vegan</option>
              <option value="NON_VEGETARIAN">Non-Vegetarian</option>
            </select>
          </label>
          <label>
            <span>Availability</span>
            <select
              value={availability}
              onChange={(e) =>
                setAvailability(
                  e.target.value as 'AVAILABLE' | 'LIMITED' | '',
                )
              }
            >
              <option value="">Any status</option>
              <option value="AVAILABLE">Available</option>
              <option value="LIMITED">Limited servings</option>
            </select>
          </label>
          <label>
            <span>Search radius</span>
            <select
              value={String(radiusKm)}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
            >
              <option value="5">Within 5 km</option>
              <option value="15">Within 15 km</option>
              <option value="25">Within 25 km</option>
              <option value="50">Within 50 km</option>
              <option value="100">Within 100 km</option>
            </select>
          </label>
        </div>

        <div className="discover-controls">
          <div className="wizard-submit-buttons">
            <button type="submit" className="auth-submit">
              Apply filters
            </button>
            <button
              type="button"
              className="nav-cta"
              onClick={handleUseNearMe}
            >
              Use my location
            </button>
            {coords && (
              <button
                type="button"
                className="nav-cta"
                onClick={handleClearNearMe}
              >
                Clear location
              </button>
            )}
          </div>

          <div className="discover-toggles">
            {userQuery.data && (
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={onlyFavourites}
                  onChange={(e) => setOnlyFavourites(e.target.checked)}
                />
                <span>Saved favourites only</span>
              </label>
            )}
            <label className="inline-check">
              <input
                type="checkbox"
                checked={includeDemo}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIncludeDemo(checked);
                  applyFilters(coords, checked);
                }}
              />
              <span>Show demo/completed</span>
            </label>
          </div>
        </div>

        {geoMessage && <p className="quiet">{geoMessage}</p>}
        {realtimeConnected && (
          <p className="quiet">
            <span className="live-pill">● Live updates connected</span>
          </p>
        )}
      </form>

      <EventMap events={visibleEvents} center={coords} height={380} />

      {eventsQuery.isPending ? (
        <section className="auth-card" aria-busy="true">
          <p>Searching nearby community meals…</p>
        </section>
      ) : eventsQuery.isError ? (
        <section className="auth-card">
          <p className="auth-error" role="alert">
            {eventsQuery.error instanceof Error
              ? eventsQuery.error.message
              : 'Unable to load events.'}
          </p>
        </section>
      ) : visibleEvents.length === 0 ? (
        <section className="auth-card">
          <h2>No matching meals found</h2>
          <p>
            Try widening the search radius, clearing filters, or toggling
            demo/completed events.
          </p>
        </section>
      ) : (
        <div className="discover-grid">
          {visibleEvents.map((ev) => {
            const liveFresh = isEventAvailabilityLive({
              status: ev.status,
              endsAt: new Date(ev.endsAt),
              updatedAt: ev.availabilityUpdatedAt
                ? new Date(ev.availabilityUpdatedAt)
                : null,
            });
            return (
              <article key={ev.id} className="auth-card event-card">
                {ev.images[0] && (
                  <div className="event-card-media">
                    <Image
                      src={ev.images[0].url}
                      alt={ev.images[0].altText}
                      width={600}
                      height={320}
                      unoptimized
                    />
                  </div>
                )}

                <div className="account-header">
                  <p className="eyebrow">
                    <span /> {ev.category.name.toUpperCase()} · {ev.diet}
                  </p>
                  <div className="wizard-submit-buttons">
                    <span className="role-badge">{ev.availability}</span>
                    {liveFresh && <span className="live-pill">Live &lt;30m</span>}
                  </div>
                </div>

                <h2>
                  <Link href={`/events/${ev.id}`}>{ev.title}</Link>
                </h2>

                <p className="description">
                  {ev.address}, {ev.city}, {ev.state}
                </p>

                <p className="quiet">
                  {new Date(ev.startsAt).toLocaleString()} ·{' '}
                  {ev.remainingServings} servings left
                  {ev.distanceKm !== null ? ` · ${ev.distanceKm} km away` : ''}
                </p>

                <div className="role-list">
                  {ev.foodItems.slice(0, 4).map((fi) => (
                    <span key={fi.id} className="role-badge">
                      {fi.name}
                    </span>
                  ))}
                </div>

                <div className="wizard-actions">
                  <Link href={`/events/${ev.id}`} className="nav-cta">
                    View details →
                  </Link>
                  <button
                    type="button"
                    className={ev.isFavourited ? 'auth-submit' : 'nav-cta'}
                    disabled={favBusyId === ev.id}
                    onClick={() =>
                      void handleToggleFavourite(ev.id, ev.isFavourited)
                    }
                  >
                    {ev.isFavourited ? '★ Saved' : '☆ Save'} (
                    {ev.favouriteCount})
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

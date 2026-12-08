'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import {
  ALLOWED_EVENT_IMAGE_MIME_TYPES,
  createEventSchema,
  MAX_EVENT_IMAGE_BYTES,
  MAX_EVENT_IMAGES,
  type Diet,
  type EventCategory,
  type EventRecord,
} from '@annaconnect/shared';
import { fetchCurrentUser } from '@/lib/auth-client';
import {
  cancelEventRequest,
  createEventRequest,
  deleteEventImageRequest,
  fetchEventById,
  fetchEventCategories,
  publishEventRequest,
  updateEventRequest,
  uploadEventImageRequest,
} from '@/lib/events-client';

type EventWizardProps = {
  mode: 'create' | 'edit';
  eventId?: string;
};

type MenuDraftItem = {
  name: string;
  diet: Diet;
  notes: string;
};

type PendingImage = {
  file: File;
  altText: string;
  previewUrl: string;
};

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultStartLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return toLocalDateTimeInput(d);
}

function defaultEndLocal(): string {
  const d = new Date(Date.now() + 4 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return toLocalDateTimeInput(d);
}

export function EventWizard({ mode, eventId }: EventWizardProps) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <EventWizardInner mode={mode} eventId={eventId} />
    </QueryClientProvider>
  );
}

function EventWizardInner({ mode, eventId }: EventWizardProps) {
  const isEdit = mode === 'edit' && Boolean(eventId);

  const userQuery = useQuery({
    queryKey: ['wizard-me'],
    queryFn: fetchCurrentUser,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const categoriesQuery = useQuery({
    queryKey: ['event-categories'],
    queryFn: fetchEventCategories,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const eventQuery = useQuery({
    queryKey: ['event-detail', eventId],
    queryFn: () => fetchEventById(eventId!),
    enabled: isEdit,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (
    userQuery.isPending ||
    categoriesQuery.isPending ||
    (isEdit && eventQuery.isPending)
  ) {
    return (
      <section className="auth-card" aria-busy="true">
        <p>Loading event workspace…</p>
      </section>
    );
  }

  const user = userQuery.data;
  if (!user) {
    return (
      <section className="auth-card">
        <h2>Sign in required</h2>
        <p>Sign in with an Organiser account to create or manage events.</p>
        <Link href="/login?next=/events/new" className="primary auth-submit">
          Sign in
        </Link>
      </section>
    );
  }

  const isOrganiser =
    user.roles.includes('ORGANISER') || user.roles.includes('ADMIN');
  if (!isOrganiser) {
    return (
      <section className="auth-card">
        <h2>Organiser role required</h2>
        <p>
          Your current account only has the Community Member (<code>USER</code>)
          role. Register an Organiser account to publish Bhandaras or Langars.
        </p>
        <Link href="/register" className="primary auth-submit">
          Create organiser account
        </Link>
      </section>
    );
  }

  if (isEdit && (eventQuery.isError || !eventQuery.data)) {
    return (
      <section className="auth-card">
        <p className="auth-error" role="alert">
          {eventQuery.error instanceof Error
            ? eventQuery.error.message
            : 'Unable to load event.'}
        </p>
        <Link href="/events/manage" className="nav-cta">
          Back to my events
        </Link>
      </section>
    );
  }

  return (
    <EventWizardForm
      key={eventQuery.data?.id ?? 'new'}
      isEdit={isEdit}
      categories={categoriesQuery.data ?? []}
      initialEvent={eventQuery.data ?? null}
    />
  );
}

function EventWizardForm({
  isEdit,
  categories,
  initialEvent,
}: {
  isEdit: boolean;
  categories: EventCategory[];
  initialEvent: EventRecord | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [title, setTitle] = useState(initialEvent?.title ?? '');
  const [categorySlug, setCategorySlug] = useState(
    initialEvent?.category.slug ?? categories[0]?.slug ?? 'bhandara',
  );
  const [diet, setDiet] = useState<Diet>(initialEvent?.diet ?? 'VEGETARIAN');
  const [description, setDescription] = useState(
    initialEvent?.description ?? '',
  );
  const [contactPhone, setContactPhone] = useState(
    initialEvent?.contactPhone ?? '',
  );

  const [address, setAddress] = useState(initialEvent?.address ?? '');
  const [city, setCity] = useState(initialEvent?.city ?? '');
  const [stateName, setStateName] = useState(initialEvent?.state ?? '');
  const [postalCode, setPostalCode] = useState(initialEvent?.postalCode ?? '');
  const [latitude, setLatitude] = useState(
    initialEvent ? String(initialEvent.latitude) : '28.6139',
  );
  const [longitude, setLongitude] = useState(
    initialEvent ? String(initialEvent.longitude) : '77.2090',
  );
  const [startsAtLocal, setStartsAtLocal] = useState(() =>
    initialEvent
      ? toLocalDateTimeInput(new Date(initialEvent.startsAt))
      : defaultStartLocal(),
  );
  const [endsAtLocal, setEndsAtLocal] = useState(() =>
    initialEvent
      ? toLocalDateTimeInput(new Date(initialEvent.endsAt))
      : defaultEndLocal(),
  );
  const [timezone, setTimezone] = useState(
    initialEvent?.timezone ?? 'Asia/Kolkata',
  );
  const [estimatedServings, setEstimatedServings] = useState(
    initialEvent ? String(initialEvent.estimatedServings) : '200',
  );
  const [remainingServings, setRemainingServings] = useState(
    initialEvent ? String(initialEvent.remainingServings) : '200',
  );

  const [foodItems, setFoodItems] = useState<MenuDraftItem[]>(() =>
    initialEvent && initialEvent.foodItems.length > 0
      ? initialEvent.foodItems.map((fi) => ({
          name: fi.name,
          diet: fi.diet,
          notes: fi.notes ?? '',
        }))
      : [{ name: 'Dal & Rice', diet: 'VEGETARIAN', notes: '' }],
  );
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [existingEvent, setExistingEvent] = useState<EventRecord | null>(
    initialEvent,
  );
  const [altTextInput, setAltTextInput] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      for (const item of pendingImages) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [pendingImages]);

  const isLocked =
    existingEvent?.status === 'CANCELLED' ||
    existingEvent?.status === 'COMPLETED';

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setNotice('Coordinates updated from your browser location.');
      },
      () => {
        setError('Could not retrieve browser location. Enter coordinates manually.');
      },
    );
  }

  function addMenuRow() {
    if (foodItems.length >= 30) return;
    setFoodItems((prev) => [
      ...prev,
      { name: '', diet, notes: '' },
    ]);
  }

  function removeMenuRow(index: number) {
    if (foodItems.length <= 1) return;
    setFoodItems((prev) => prev.filter((_, i) => i !== index));
  }

  function updateMenuRow(
    index: number,
    patch: Partial<MenuDraftItem>,
  ) {
    setFoodItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setNotice(null);

    if (
      !ALLOWED_EVENT_IMAGE_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_EVENT_IMAGE_MIME_TYPES)[number],
      )
    ) {
      setError('Only JPEG, PNG, and WebP images are supported.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_EVENT_IMAGE_BYTES) {
      setError('Image must be smaller than 5 MB.');
      return;
    }

    const currentCount =
      (existingEvent?.images.length ?? 0) + pendingImages.length;
    if (currentCount >= MAX_EVENT_IMAGES) {
      setError(`Maximum ${MAX_EVENT_IMAGES} photos allowed per event.`);
      return;
    }

    if (isEdit && existingEvent) {
      setSubmitting(true);
      try {
        const uploaded = await uploadEventImageRequest(
          existingEvent.id,
          file,
          altTextInput,
        );
        setExistingEvent((prev) =>
          prev ? { ...prev, images: [...prev.images, uploaded] } : prev,
        );
        setAltTextInput('');
        setNotice('Photo uploaded to private storage.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Photo upload failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setPendingImages((prev) => [
      ...prev,
      {
        file,
        altText: altTextInput.trim() || `${title.trim() || 'Event'} photo`,
        previewUrl: URL.createObjectURL(file),
      },
    ]);
    setAltTextInput('');
  }

  async function handleDeleteExistingImage(imageId: string) {
    if (!existingEvent) return;
    setError(null);
    setSubmitting(true);
    try {
      await deleteEventImageRequest(existingEvent.id, imageId);
      setExistingEvent((prev) =>
        prev
          ? {
              ...prev,
              images: prev.images.filter((img) => img.id !== imageId),
            }
          : prev,
      );
      setNotice('Photo removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove photo.');
    } finally {
      setSubmitting(false);
    }
  }

  function removePendingImage(index: number) {
    setPendingImages((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  }

  function buildValidatedPayload(publishNow: boolean) {
    const startIso = startsAtLocal
      ? new Date(startsAtLocal).toISOString()
      : '';
    const endIso = endsAtLocal ? new Date(endsAtLocal).toISOString() : '';

    const cleanedMenu = foodItems
      .map((item) => ({
        name: item.name.trim(),
        diet: item.diet,
        ...(item.notes.trim() ? { notes: item.notes.trim() } : {}),
      }))
      .filter((item) => item.name.length > 0);

    const candidate = {
      title: title.trim(),
      description: description.trim(),
      categorySlug,
      address: address.trim(),
      city: city.trim(),
      state: stateName.trim(),
      postalCode: postalCode.trim(),
      latitude: Number(latitude),
      longitude: Number(longitude),
      startsAt: startIso,
      endsAt: endIso,
      timezone: timezone.trim() || 'Asia/Kolkata',
      diet,
      estimatedServings: Number(estimatedServings),
      remainingServings: Number(remainingServings),
      ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}),
      foodItems: cleanedMenu,
      publishNow,
    };

    const parsed = createEventSchema.safeParse(candidate);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new Error(issue?.message ?? 'Please review the highlighted event fields.');
    }
    return parsed.data;
  }

  async function handleSave(publishNow: boolean) {
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const payload = buildValidatedPayload(publishNow);

      if (isEdit && existingEvent) {
        const { publishNow: _ignored, ...updateBody } = payload;
        void _ignored;
        const updated = await updateEventRequest(existingEvent.id, {
          ...updateBody,
          contactPhone: contactPhone.trim() || null,
        });
        setExistingEvent(updated);
        setNotice('Event details saved.');
        return;
      }

      const created = await createEventRequest(payload);
      for (const item of pendingImages) {
        await uploadEventImageRequest(created.id, item.file, item.altText);
      }
      router.push('/events/manage');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save event.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePublishExisting() {
    if (!existingEvent) return;
    setError(null);
    setSubmitting(true);
    try {
      const published = await publishEventRequest(existingEvent.id);
      setExistingEvent(published);
      setNotice('Event is now published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish event.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelExisting() {
    if (!existingEvent) return;
    setError(null);
    setSubmitting(true);
    try {
      const cancelled = await cancelEventRequest(existingEvent.id);
      setExistingEvent(cancelled);
      setNotice('Event has been cancelled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel event.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void handleSave(false);
  }

  return (
    <form className="auth-card wizard-card" onSubmit={handleFormSubmit} noValidate>
      {existingEvent && (
        <div className="wizard-status-bar">
          <span>
            Status: <strong className="role-badge">{existingEvent.status}</strong>
          </span>
          <span>
            Availability:{' '}
            <strong className="role-badge">{existingEvent.availability}</strong>
          </span>
        </div>
      )}

      <div className="wizard-steps" role="tablist" aria-label="Event steps">
        <button
          type="button"
          className={step === 1 ? 'wizard-step active' : 'wizard-step'}
          onClick={() => setStep(1)}
        >
          1. Basics & Category
        </button>
        <button
          type="button"
          className={step === 2 ? 'wizard-step active' : 'wizard-step'}
          onClick={() => setStep(2)}
        >
          2. Location & Timing
        </button>
        <button
          type="button"
          className={step === 3 ? 'wizard-step active' : 'wizard-step'}
          onClick={() => setStep(3)}
        >
          3. Food Menu & Photos
        </button>
      </div>

      {step === 1 && (
        <div className="auth-fields">
          <label>
            <span>Event title</span>
            <input
              type="text"
              required
              disabled={isLocked}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Sunday Community Bhandara"
            />
          </label>

          <div className="wizard-grid-2">
            <label>
              <span>Category</span>
              <select
                disabled={isLocked}
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Primary diet</span>
              <select
                disabled={isLocked}
                value={diet}
                onChange={(e) => setDiet(e.target.value as Diet)}
              >
                <option value="VEGETARIAN">Vegetarian</option>
                <option value="VEGAN">Vegan</option>
                <option value="NON_VEGETARIAN">Non-Vegetarian</option>
              </select>
            </label>
          </div>

          <label>
            <span>Description</span>
            <textarea
              rows={4}
              required
              disabled={isLocked}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share seating instructions, entry gates, or special meal notes for visitors."
            />
          </label>

          <label>
            <span>Contact phone (optional)</span>
            <input
              type="tel"
              disabled={isLocked}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </label>
        </div>
      )}

      {step === 2 && (
        <div className="auth-fields">
          <label>
            <span>Street address / landmark</span>
            <input
              type="text"
              required
              disabled={isLocked}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="14 Mandir Marg, near Metro Gate 2"
            />
          </label>

          <div className="wizard-grid-3">
            <label>
              <span>City</span>
              <input
                type="text"
                required
                disabled={isLocked}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="New Delhi"
              />
            </label>
            <label>
              <span>State</span>
              <input
                type="text"
                required
                disabled={isLocked}
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="Delhi"
              />
            </label>
            <label>
              <span>Postal code</span>
              <input
                type="text"
                required
                disabled={isLocked}
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="110001"
              />
            </label>
          </div>

          <div className="wizard-grid-2">
            <label>
              <span>Latitude</span>
              <input
                type="number"
                step="0.000001"
                disabled={isLocked}
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </label>
            <label>
              <span>Longitude</span>
              <input
                type="number"
                step="0.000001"
                disabled={isLocked}
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </label>
          </div>

          {!isLocked && (
            <div>
              <button
                type="button"
                className="nav-cta"
                onClick={handleUseCurrentLocation}
              >
                Use my current location
              </button>
            </div>
          )}

          <div className="wizard-grid-2">
            <label>
              <span>Starts at</span>
              <input
                type="datetime-local"
                required
                disabled={isLocked}
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
              />
            </label>
            <label>
              <span>Ends at</span>
              <input
                type="datetime-local"
                required
                disabled={isLocked}
                value={endsAtLocal}
                onChange={(e) => setEndsAtLocal(e.target.value)}
              />
            </label>
          </div>

          <div className="wizard-grid-3">
            <label>
              <span>Timezone</span>
              <input
                type="text"
                disabled={isLocked}
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </label>
            <label>
              <span>Estimated servings</span>
              <input
                type="number"
                min={1}
                disabled={isLocked}
                value={estimatedServings}
                onChange={(e) => {
                  const val = e.target.value;
                  setEstimatedServings(val);
                  if (!isEdit) setRemainingServings(val);
                }}
              />
            </label>
            <label>
              <span>Remaining servings</span>
              <input
                type="number"
                min={0}
                disabled={isLocked}
                value={remainingServings}
                onChange={(e) => setRemainingServings(e.target.value)}
              />
            </label>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="auth-fields">
          <div className="wizard-section-header">
            <h3>Food menu items</h3>
            {!isLocked && (
              <button type="button" className="nav-cta" onClick={addMenuRow}>
                + Add dish
              </button>
            )}
          </div>

          <div className="menu-rows">
            {foodItems.map((item, idx) => (
              <div key={idx} className="menu-row">
                <input
                  type="text"
                  disabled={isLocked}
                  placeholder="Dish name (e.g. Puri, Dal)"
                  value={item.name}
                  onChange={(e) =>
                    updateMenuRow(idx, { name: e.target.value })
                  }
                />
                <select
                  disabled={isLocked}
                  value={item.diet}
                  onChange={(e) =>
                    updateMenuRow(idx, { diet: e.target.value as Diet })
                  }
                >
                  <option value="VEGETARIAN">Vegetarian</option>
                  <option value="VEGAN">Vegan</option>
                  <option value="NON_VEGETARIAN">Non-Veg</option>
                </select>
                <input
                  type="text"
                  disabled={isLocked}
                  placeholder="Notes (optional)"
                  value={item.notes}
                  onChange={(e) =>
                    updateMenuRow(idx, { notes: e.target.value })
                  }
                />
                {!isLocked && foodItems.length > 1 && (
                  <button
                    type="button"
                    className="wizard-remove"
                    onClick={() => removeMenuRow(idx)}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="wizard-section-header">
            <h3>Event photos (JPEG, PNG, WebP · max 5 MB)</h3>
          </div>

          {!isLocked && (
            <div className="wizard-grid-2">
              <label>
                <span>Photo description (alt text)</span>
                <input
                  type="text"
                  value={altTextInput}
                  onChange={(e) => setAltTextInput(e.target.value)}
                  placeholder="Serving counter and dining hall"
                />
              </label>
              <label>
                <span>Upload image</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileSelect(e)}
                />
              </label>
            </div>
          )}

          {existingEvent && existingEvent.images.length > 0 && (
            <div className="image-grid">
              {existingEvent.images.map((img) => (
                <figure key={img.id} className="image-tile">
                  <Image
                    src={img.url}
                    alt={img.altText}
                    width={300}
                    height={220}
                    unoptimized
                  />
                  <figcaption>{img.altText}</figcaption>
                  {!isLocked && (
                    <button
                      type="button"
                      className="wizard-remove"
                      onClick={() => void handleDeleteExistingImage(img.id)}
                    >
                      Delete
                    </button>
                  )}
                </figure>
              ))}
            </div>
          )}

          {pendingImages.length > 0 && (
            <div className="image-grid">
              {pendingImages.map((img, idx) => (
                <figure key={img.previewUrl} className="image-tile">
                  <Image
                    src={img.previewUrl}
                    alt={img.altText}
                    width={300}
                    height={220}
                    unoptimized
                  />
                  <figcaption>{img.altText}</figcaption>
                  <button
                    type="button"
                    className="wizard-remove"
                    onClick={() => removePendingImage(idx)}
                  >
                    Remove
                  </button>
                </figure>
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="auth-notice" role="status">
          {notice}
        </p>
      )}

      <div className="wizard-actions">
        <div className="wizard-nav-buttons">
          {step > 1 && (
            <button
              type="button"
              className="nav-cta"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            >
              ← Previous
            </button>
          )}
          {step < 3 && (
            <button
              type="button"
              className="nav-cta"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
            >
              Next →
            </button>
          )}
        </div>

        {!isLocked && (
          <div className="wizard-submit-buttons">
            <button
              type="submit"
              className="nav-cta"
              disabled={submitting}
            >
              {submitting
                ? 'Saving…'
                : isEdit
                  ? 'Save changes'
                  : 'Save as draft'}
            </button>

            {!isEdit && (
              <button
                type="button"
                className="auth-submit"
                disabled={submitting}
                onClick={() => void handleSave(true)}
              >
                {submitting ? 'Publishing…' : 'Publish event now'}
              </button>
            )}

            {isEdit && existingEvent?.status === 'DRAFT' && (
              <button
                type="button"
                className="auth-submit"
                disabled={submitting}
                onClick={() => void handlePublishExisting()}
              >
                Publish draft
              </button>
            )}

            {isEdit &&
              (existingEvent?.status === 'DRAFT' ||
                existingEvent?.status === 'PUBLISHED') && (
                <button
                  type="button"
                  className="wizard-danger"
                  disabled={submitting}
                  onClick={() => void handleCancelExisting()}
                >
                  Cancel event
                </button>
              )}
          </div>
        )}
      </div>
    </form>
  );
}

import { describe, expect, it } from 'vitest';
import {
  coordinatesSchema,
  createEventReportSchema,
  createEventSchema,
  discoverEventsQuerySchema,
  isAvailabilityFresh,
  isEventAvailabilityLive,
  loginSchema,
  moderateReportSchema,
  registerDeviceTokenSchema,
  registerSchema,
  reviewVerificationSchema,
  submitVerificationSchema,
  updateAvailabilitySchema,
  updateEventSchema,
  updateNotificationPreferenceSchema,
  updateUserStatusSchema,
  visitorConfirmationSchema,
} from './index';

describe('location and availability contracts', () => {
  it('rejects coordinates outside geographic bounds', () => {
    expect(
      coordinatesSchema.safeParse({ latitude: 91, longitude: 77 }).success,
    ).toBe(false);
    expect(
      coordinatesSchema.safeParse({ latitude: 28.6, longitude: 77.2 }).success,
    ).toBe(true);
  });
  it('does not label stale, invalid or future confirmations as fresh', () => {
    const now = new Date('2026-01-01T12:00:00Z');
    expect(isAvailabilityFresh(new Date('2026-01-01T11:45:00Z'), now)).toBe(
      true,
    );
    expect(isAvailabilityFresh(new Date('2026-01-01T11:00:00Z'), now)).toBe(
      false,
    );
    expect(isAvailabilityFresh(new Date('2026-01-01T13:00:00Z'), now)).toBe(
      false,
    );
    expect(isAvailabilityFresh(new Date('invalid'), now)).toBe(false);
  });
});

describe('auth contracts', () => {
  it('validates registration payloads and rejects admin self-registration', () => {
    const userResult = registerSchema.safeParse({
      email: 'Seeker@Example.com ',
      password: 'strong-password-123',
      displayName: 'Asha',
    });
    expect(userResult.success).toBe(true);
    if (userResult.success) {
      expect(userResult.data.email).toBe('seeker@example.com');
      expect(userResult.data.role).toBe('USER');
    }

    expect(
      registerSchema.safeParse({
        email: 'admin@example.com',
        password: 'strong-password-123',
        displayName: 'Root',
        role: 'ADMIN',
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        email: 'org@example.com',
        password: 'strong-password-123',
        displayName: 'Org Lead',
        role: 'ORGANISER',
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        email: 'org@example.com',
        password: 'strong-password-123',
        displayName: 'Org Lead',
        role: 'ORGANISER',
        organisationName: 'Seva Rasoi',
      }).success,
    ).toBe(true);
  });

  it('normalizes login email and rejects empty password', () => {
    const res = loginSchema.safeParse({
      email: ' USER@Example.com ',
      password: 'secret',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.email).toBe('user@example.com');
    }
    expect(
      loginSchema.safeParse({ email: 'user@example.com', password: '' }).success,
    ).toBe(false);
  });
});

describe('event management contracts', () => {
  const validPayload = {
    title: 'Sunday Morning Bhandara',
    description: 'Freshly cooked vegetarian prasad served to all community visitors.',
    categorySlug: 'bhandara',
    address: '14 Temple Road, Karol Bagh',
    city: 'New Delhi',
    state: 'Delhi',
    postalCode: '110005',
    latitude: 28.6519,
    longitude: 77.1909,
    startsAt: '2026-12-20T06:30:00.000Z',
    endsAt: '2026-12-20T10:30:00.000Z',
    estimatedServings: 300,
    foodItems: [{ name: 'Puri', diet: 'VEGETARIAN' as const }],
  };

  it('validates valid event creation payloads with defaults', () => {
    const parsed = createEventSchema.safeParse(validPayload);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.timezone).toBe('Asia/Kolkata');
      expect(parsed.data.diet).toBe('VEGETARIAN');
      expect(parsed.data.publishNow).toBe(false);
    }
  });

  it('rejects end times before start times and remaining servings above estimate', () => {
    expect(
      createEventSchema.safeParse({
        ...validPayload,
        endsAt: '2026-12-20T05:30:00.000Z',
      }).success,
    ).toBe(false);

    expect(
      createEventSchema.safeParse({
        ...validPayload,
        remainingServings: 350,
      }).success,
    ).toBe(false);

    expect(
      updateEventSchema.safeParse({
        estimatedServings: 100,
        remainingServings: 120,
      }).success,
    ).toBe(false);
  });

  it('validates discovery radius queries and requires paired coordinates', () => {
    const valid = discoverEventsQuerySchema.safeParse({
      latitude: '28.6139',
      longitude: '77.2090',
      radiusKm: '10',
      diet: 'VEGETARIAN',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.radiusKm).toBe(10);
      expect(valid.data.limit).toBe(30);
    }

    expect(
      discoverEventsQuerySchema.safeParse({ latitude: '28.6139' }).success,
    ).toBe(false);
  });

  it('validates availability updates, visitor confirmations, and live freshness combining status/timing', () => {
    expect(
      updateAvailabilitySchema.safeParse({
        availability: 'LIMITED',
        remainingServings: 25,
      }).success,
    ).toBe(true);
    expect(
      updateAvailabilitySchema.safeParse({
        availability: 'AVAILABLE',
        remainingServings: -1,
      }).success,
    ).toBe(false);

    expect(
      visitorConfirmationSchema.safeParse({ availability: 'FINISHED' }).success,
    ).toBe(true);
    expect(
      visitorConfirmationSchema.safeParse({ availability: 'COMPLETED' })
        .success,
    ).toBe(false);

    const now = new Date('2026-12-20T10:00:00Z');
    expect(
      isEventAvailabilityLive({
        status: 'PUBLISHED',
        endsAt: new Date('2026-12-20T12:00:00Z'),
        updatedAt: new Date('2026-12-20T09:45:00Z'),
        now,
      }),
    ).toBe(true);
    expect(
      isEventAvailabilityLive({
        status: 'CANCELLED',
        endsAt: new Date('2026-12-20T12:00:00Z'),
        updatedAt: new Date('2026-12-20T09:45:00Z'),
        now,
      }),
    ).toBe(false);
    expect(
      isEventAvailabilityLive({
        status: 'PUBLISHED',
        endsAt: new Date('2026-12-20T09:55:00Z'),
        updatedAt: new Date('2026-12-20T09:45:00Z'),
        now,
      }),
    ).toBe(false);
  });

  it('validates Phase 6 moderation, verification, and report payloads', () => {
    expect(
      createEventReportSchema.safeParse({
        reason: 'Location appears closed earlier than posted schedule.',
      }).success,
    ).toBe(true);
    expect(
      createEventReportSchema.safeParse({ reason: 'short' }).success,
    ).toBe(false);

    expect(
      submitVerificationSchema.safeParse({
        evidenceNote: 'Registered trust certificate #12345.',
      }).success,
    ).toBe(true);

    expect(
      reviewVerificationSchema.safeParse({
        status: 'APPROVED',
        reviewNote: 'Verified registration details.',
      }).success,
    ).toBe(true);

    expect(
      moderateReportSchema.safeParse({
        status: 'RESOLVED',
        resolution: 'Cancelled duplicate event listing.',
        cancelEvent: true,
      }).success,
    ).toBe(true);

    expect(
      updateUserStatusSchema.safeParse({ status: 'SUSPENDED' }).success,
    ).toBe(true);
  });

  it('validates Phase 7 notification preference and device token payloads', () => {
    const pref = updateNotificationPreferenceSchema.safeParse({
      inApp: true,
      email: true,
      nearbyEvents: true,
      city: ' New Delhi ',
    });
    expect(pref.success).toBe(true);
    if (pref.success) {
      expect(pref.data.city).toBe('New Delhi');
    }

    expect(
      registerDeviceTokenSchema.safeParse({
        token: 'web-push-subscription-token-12345',
        platform: 'web',
      }).success,
    ).toBe(true);
    expect(
      registerDeviceTokenSchema.safeParse({ token: 'short' }).success,
    ).toBe(false);
  });
});

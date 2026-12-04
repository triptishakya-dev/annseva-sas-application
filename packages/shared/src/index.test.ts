import { describe, expect, it } from 'vitest';
import {
  coordinatesSchema,
  isAvailabilityFresh,
  loginSchema,
  registerSchema,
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

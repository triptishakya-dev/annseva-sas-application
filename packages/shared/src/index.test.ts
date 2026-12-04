import { describe, expect, it } from 'vitest';
import { coordinatesSchema, isAvailabilityFresh } from './index';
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

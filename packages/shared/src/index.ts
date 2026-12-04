import { z } from 'zod';
export const coordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export const availabilitySchema = z.enum([
  'AVAILABLE',
  'LIMITED',
  'FINISHED',
  'COMPLETED',
]);
export const roleSchema = z.enum(['USER', 'ORGANISER', 'ADMIN']);
export const healthSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.literal('annaconnect-api'),
  checks: z.object({
    database: z.boolean(),
    redis: z.boolean(),
    storage: z.boolean(),
  }),
});
export type Health = z.infer<typeof healthSchema>;
export type ApiResponse<T> = { data: T; requestId: string };
export function isAvailabilityFresh(
  updatedAt: Date,
  now = new Date(),
  ttlMinutes = 30,
): boolean {
  const age = now.getTime() - updatedAt.getTime();
  return Number.isFinite(age) && age >= 0 && age <= ttlMinutes * 60_000;
}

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
export type RoleName = z.infer<typeof roleSchema>;

export const registerRoleSchema = z.enum(['USER', 'ORGANISER']);

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(8).max(128),
    displayName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(5).max(30).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    role: registerRoleSchema.default('USER'),
    organisationName: z.string().trim().min(2).max(160).optional(),
    organisationDescription: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'ORGANISER' && !data.organisationName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['organisationName'],
        message: 'Organisation name is required when registering as an organiser.',
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20).max(512),
});

export const authUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  emailVerifiedAt: z.string().nullable(),
  roles: z.array(roleSchema),
  profile: z
    .object({
      displayName: z.string(),
      phone: z.string().nullable(),
      city: z.string().nullable(),
    })
    .nullable(),
  organiser: z
    .object({
      id: z.string().uuid(),
      organisationName: z.string(),
      verifiedAt: z.string().nullable(),
    })
    .nullable(),
});

export const authSessionSchema = z.object({
  user: authUserSchema,
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type AuthUser = z.infer<typeof authUserSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;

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

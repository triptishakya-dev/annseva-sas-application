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
        message:
          'Organisation name is required when registering as an organiser.',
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

export const dietSchema = z.enum(['VEGETARIAN', 'VEGAN', 'NON_VEGETARIAN']);
export type Diet = z.infer<typeof dietSchema>;

export const eventStatusSchema = z.enum([
  'DRAFT',
  'PUBLISHED',
  'CANCELLED',
  'COMPLETED',
]);
export type EventStatus = z.infer<typeof eventStatusSchema>;

export const verificationStatusSchema = z.enum([
  'PENDING',
  'APPROVED',
  'REJECTED',
]);
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

export const ALLOWED_EVENT_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_EVENT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_EVENT_IMAGES = 6;

export const eventFoodItemInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  diet: dietSchema.default('VEGETARIAN'),
  notes: z.string().trim().max(300).optional(),
});

const eventBaseFields = {
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10).max(3000),
  categorySlug: z.string().trim().min(1).max(80),
  address: z.string().trim().min(5).max(400),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(12),
  latitude: coordinatesSchema.shape.latitude,
  longitude: coordinatesSchema.shape.longitude,
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  diet: dietSchema.default('VEGETARIAN'),
  estimatedServings: z.number().int().min(1).max(100_000),
  remainingServings: z.number().int().min(0).max(100_000).optional(),
  contactPhone: z.string().trim().min(5).max(30).optional(),
  foodItems: z.array(eventFoodItemInputSchema).min(1).max(30),
};

export const createEventSchema = z
  .object({
    ...eventBaseFields,
    publishNow: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const startMs = Date.parse(data.startsAt);
    const endMs = Date.parse(data.endsAt);
    if (
      !Number.isFinite(startMs) ||
      !Number.isFinite(endMs) ||
      endMs <= startMs
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endsAt'],
        message: 'End time must be after start time.',
      });
    }
    if (
      data.remainingServings !== undefined &&
      data.remainingServings > data.estimatedServings
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['remainingServings'],
        message: 'Remaining servings cannot exceed estimated servings.',
      });
    }
  });

export const updateEventSchema = z
  .object({
    title: eventBaseFields.title.optional(),
    description: eventBaseFields.description.optional(),
    categorySlug: eventBaseFields.categorySlug.optional(),
    address: eventBaseFields.address.optional(),
    city: eventBaseFields.city.optional(),
    state: eventBaseFields.state.optional(),
    postalCode: eventBaseFields.postalCode.optional(),
    latitude: eventBaseFields.latitude.optional(),
    longitude: eventBaseFields.longitude.optional(),
    startsAt: eventBaseFields.startsAt.optional(),
    endsAt: eventBaseFields.endsAt.optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    diet: dietSchema.optional(),
    estimatedServings: eventBaseFields.estimatedServings.optional(),
    remainingServings: z.number().int().min(0).max(100_000).optional(),
    contactPhone: z.string().trim().min(5).max(30).nullable().optional(),
    foodItems: eventBaseFields.foodItems.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startsAt && data.endsAt) {
      if (Date.parse(data.endsAt) <= Date.parse(data.startsAt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endsAt'],
          message: 'End time must be after start time.',
        });
      }
    }
    if (
      data.remainingServings !== undefined &&
      data.estimatedServings !== undefined &&
      data.remainingServings > data.estimatedServings
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['remainingServings'],
        message: 'Remaining servings cannot exceed estimated servings.',
      });
    }
  });

export const eventCategorySchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
});

export const eventFoodItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  diet: dietSchema,
  notes: z.string().nullable(),
});

export const eventImageSchema = z.object({
  id: z.string().uuid(),
  altText: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
  sortOrder: z.number().int().nonnegative(),
  url: z.string(),
});

export const eventRecordSchema = z.object({
  id: z.string().uuid(),
  organiserId: z.string().uuid(),
  organiserName: z.string(),
  organiserVerified: z.boolean(),
  category: eventCategorySchema,
  title: z.string(),
  description: z.string(),
  address: z.string(),
  city: z.string(),
  state: z.string(),
  postalCode: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  startsAt: z.string(),
  endsAt: z.string(),
  timezone: z.string(),
  diet: dietSchema,
  estimatedServings: z.number().int(),
  remainingServings: z.number().int(),
  availability: availabilitySchema,
  availabilityUpdatedAt: z.string().nullable(),
  status: eventStatusSchema,
  verificationStatus: verificationStatusSchema,
  contactPhone: z.string().nullable(),
  isDemo: z.boolean(),
  foodItems: z.array(eventFoodItemSchema),
  images: z.array(eventImageSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type EventFoodItemInput = z.infer<typeof eventFoodItemInputSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type EventCategory = z.infer<typeof eventCategorySchema>;
export type EventImage = z.infer<typeof eventImageSchema>;
export type EventRecord = z.infer<typeof eventRecordSchema>;

export const discoverEventsQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    city: z.string().trim().max(100).optional(),
    categorySlug: z.string().trim().max(80).optional(),
    diet: dietSchema.optional(),
    availability: availabilitySchema.optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().min(0.5).max(200).default(25),
    includeDemo: z.coerce.boolean().default(false),
    includeCompleted: z.coerce.boolean().default(false),
    limit: z.coerce.number().int().min(1).max(100).default(30),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.latitude !== undefined;
    const hasLon = data.longitude !== undefined;
    if (hasLat !== hasLon) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['latitude'],
        message:
          'Latitude and longitude must both be provided for radius search.',
      });
    }
  });

export const discoveredEventSchema = eventRecordSchema.extend({
  distanceKm: z.number().nonnegative().nullable(),
  isFavourited: z.boolean().default(false),
  favouriteCount: z.number().int().nonnegative().default(0),
});

export type DiscoverEventsQuery = z.infer<typeof discoverEventsQuerySchema>;
export type DiscoveredEvent = z.infer<typeof discoveredEventSchema>;

export const updateAvailabilitySchema = z.object({
  availability: availabilitySchema,
  remainingServings: z.number().int().min(0).max(100_000),
});

export const visitorConfirmationSchema = z.object({
  availability: z.enum(['AVAILABLE', 'LIMITED', 'FINISHED']),
});

export const availabilityUpdateRecordSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  actorId: z.string().uuid(),
  actorName: z.string(),
  availability: availabilitySchema,
  remainingServings: z.number().int().nonnegative(),
  createdAt: z.string(),
});

export const visitorReportRecordSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  userId: z.string().uuid(),
  reporterName: z.string(),
  availability: availabilitySchema,
  createdAt: z.string(),
});

export const eventAvailabilityFeedSchema = z.object({
  eventId: z.string().uuid(),
  availability: availabilitySchema,
  remainingServings: z.number().int().nonnegative(),
  estimatedServings: z.number().int().nonnegative(),
  availabilityUpdatedAt: z.string().nullable(),
  isFresh: z.boolean(),
  updates: z.array(availabilityUpdateRecordSchema),
  visitorReports: z.array(visitorReportRecordSchema),
  recentVisitorSummary: z.object({
    available: z.number().int().nonnegative(),
    limited: z.number().int().nonnegative(),
    finished: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
});

export const AVAILABILITY_SOCKET_EVENTS = {
  joinDiscover: 'discover:join',
  leaveDiscover: 'discover:leave',
  joinEvent: 'event:join',
  leaveEvent: 'event:leave',
  availabilityUpdated: 'availability:updated',
  visitorReportAdded: 'availability:visitor-report',
} as const;

export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;
export type VisitorConfirmationInput = z.infer<
  typeof visitorConfirmationSchema
>;
export type AvailabilityUpdateRecord = z.infer<
  typeof availabilityUpdateRecordSchema
>;
export type VisitorReportRecord = z.infer<typeof visitorReportRecordSchema>;
export type EventAvailabilityFeed = z.infer<typeof eventAvailabilityFeedSchema>;

export const reportStatusSchema = z.enum(['OPEN', 'RESOLVED', 'DISMISSED']);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

export const createEventReportSchema = z.object({
  reason: z.string().trim().min(10).max(1000),
});

export const submitVerificationSchema = z.object({
  evidenceNote: z.string().trim().min(5).max(500),
});

export const reviewVerificationSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  reviewNote: z.string().trim().max(500).optional(),
});

export const moderateReportSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED']),
  resolution: z.string().trim().min(5).max(1000),
  cancelEvent: z.boolean().default(false),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

export const organiserEventMetricSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  status: eventStatusSchema,
  availability: availabilitySchema,
  city: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  estimatedServings: z.number().int().nonnegative(),
  remainingServings: z.number().int().nonnegative(),
  viewsCount: z.number().int().nonnegative(),
  favouritesCount: z.number().int().nonnegative(),
  availabilityUpdatesCount: z.number().int().nonnegative(),
  visitorReportsCount: z.number().int().nonnegative(),
  openReportsCount: z.number().int().nonnegative(),
});

export const organiserVerificationRecordSchema = z.object({
  id: z.string().uuid(),
  organiserId: z.string().uuid(),
  organiserName: z.string(),
  organiserEmail: z.string().email(),
  status: verificationStatusSchema,
  evidenceKey: z.string(),
  reviewNote: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
});

export const organiserDashboardSchema = z.object({
  organiser: z.object({
    id: z.string().uuid(),
    organisationName: z.string(),
    verifiedAt: z.string().nullable(),
  }),
  latestVerification: organiserVerificationRecordSchema.nullable(),
  totals: z.object({
    totalEvents: z.number().int().nonnegative(),
    draftEvents: z.number().int().nonnegative(),
    publishedEvents: z.number().int().nonnegative(),
    cancelledEvents: z.number().int().nonnegative(),
    completedEvents: z.number().int().nonnegative(),
    totalViews: z.number().int().nonnegative(),
    totalFavourites: z.number().int().nonnegative(),
    totalAvailabilityUpdates: z.number().int().nonnegative(),
    totalVisitorReports: z.number().int().nonnegative(),
    activeRemainingServings: z.number().int().nonnegative(),
  }),
  events: z.array(organiserEventMetricSchema),
});

export const eventReportRecordSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  eventTitle: z.string(),
  eventCity: z.string(),
  eventStatus: eventStatusSchema,
  reporterId: z.string().uuid(),
  reporterName: z.string(),
  reason: z.string(),
  status: reportStatusSchema,
  resolution: z.string().nullable(),
  resolvedAt: z.string().nullable(),
  createdAt: z.string(),
});

export const adminUserSummarySchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string(),
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  roles: z.array(roleSchema),
  organisationName: z.string().nullable(),
  organiserVerified: z.boolean(),
  createdAt: z.string(),
});

export const adminAuditLogRecordSchema = z.object({
  id: z.string().uuid(),
  actorId: z.string().uuid(),
  actorEmail: z.string().email(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().uuid(),
  metadata: z.record(z.unknown()),
  createdAt: z.string(),
});

export const adminOverviewSchema = z.object({
  totals: z.object({
    totalUsers: z.number().int().nonnegative(),
    activeUsers: z.number().int().nonnegative(),
    suspendedUsers: z.number().int().nonnegative(),
    totalOrganisers: z.number().int().nonnegative(),
    verifiedOrganisers: z.number().int().nonnegative(),
    pendingVerifications: z.number().int().nonnegative(),
    totalEvents: z.number().int().nonnegative(),
    publishedEvents: z.number().int().nonnegative(),
    openReports: z.number().int().nonnegative(),
    totalViews: z.number().int().nonnegative(),
    totalFavourites: z.number().int().nonnegative(),
  }),
  recentAuditLogs: z.array(adminAuditLogRecordSchema),
});

export type CreateEventReportInput = z.infer<typeof createEventReportSchema>;
export type SubmitVerificationInput = z.infer<typeof submitVerificationSchema>;
export type ReviewVerificationInput = z.infer<typeof reviewVerificationSchema>;
export type ModerateReportInput = z.infer<typeof moderateReportSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type OrganiserDashboard = z.infer<typeof organiserDashboardSchema>;
export type OrganiserVerificationRecord = z.infer<
  typeof organiserVerificationRecordSchema
>;
export type EventReportRecord = z.infer<typeof eventReportRecordSchema>;
export type AdminUserSummary = z.infer<typeof adminUserSummarySchema>;
export type AdminAuditLogRecord = z.infer<typeof adminAuditLogRecordSchema>;
export type AdminOverview = z.infer<typeof adminOverviewSchema>;

export const notificationTypeSchema = z.enum([
  'NEARBY_EVENT',
  'AVAILABILITY_CHANGED',
  'EVENT_CANCELLED',
  'TIMING_CHANGED',
  'VERIFICATION_APPROVED',
  'REPORT_UPDATED',
]);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const notificationRecordSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  eventId: z.string().uuid().nullable(),
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});

export const notificationPreferenceSchema = z.object({
  inApp: z.boolean(),
  email: z.boolean(),
  nearbyEvents: z.boolean(),
  availabilityChanges: z.boolean(),
  city: z.string().nullable(),
  updatedAt: z.string(),
});

export const updateNotificationPreferenceSchema = z.object({
  inApp: z.boolean().optional(),
  email: z.boolean().optional(),
  nearbyEvents: z.boolean().optional(),
  availabilityChanges: z.boolean().optional(),
  city: z.string().trim().max(100).nullable().optional(),
});

export const registerDeviceTokenSchema = z.object({
  token: z.string().trim().min(10).max(512),
  platform: z.enum(['web', 'android', 'ios']).default('web'),
});

export const deviceTokenRecordSchema = z.object({
  id: z.string().uuid(),
  token: z.string(),
  platform: z.string(),
  createdAt: z.string(),
});

export type NotificationRecord = z.infer<typeof notificationRecordSchema>;
export type NotificationPreference = z.infer<
  typeof notificationPreferenceSchema
>;
export type UpdateNotificationPreferenceInput = z.infer<
  typeof updateNotificationPreferenceSchema
>;
export type RegisterDeviceTokenInput = z.infer<
  typeof registerDeviceTokenSchema
>;
export type DeviceTokenRecord = z.infer<typeof deviceTokenRecordSchema>;

export function isEventAvailabilityLive(options: {
  status: EventStatus;
  endsAt: Date;
  updatedAt: Date | null;
  now?: Date;
  ttlMinutes?: number;
}): boolean {
  const now = options.now ?? new Date();
  if (options.status !== 'PUBLISHED') return false;
  if (!Number.isFinite(options.endsAt.getTime()) || options.endsAt <= now) {
    return false;
  }
  if (!options.updatedAt) return false;
  return isAvailabilityFresh(options.updatedAt, now, options.ttlMinutes);
}

export function isAvailabilityFresh(
  updatedAt: Date,
  now = new Date(),
  ttlMinutes = 30,
): boolean {
  const age = now.getTime() - updatedAt.getTime();
  return Number.isFinite(age) && age >= 0 && age <= ttlMinutes * 60_000;
}

export const communityReviewInputSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: z
      .string()
      .trim()
      .min(10, 'Please write at least 10 characters.')
      .max(1000),
  })
  .strict();
export const communityReviewSchema = z.object({
  id: z.string().uuid(),
  author: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string(),
  createdAt: z.string(),
});
export const communityReviewsResponseSchema = z.object({
  reviews: z.array(communityReviewSchema),
  total: z.number().int().nonnegative(),
  averageRating: z.number().nullable(),
});
export type CommunityReview = z.infer<typeof communityReviewSchema>;
export type CommunityReviewInput = z.infer<typeof communityReviewInputSchema>;
export type CommunityReviewsResponse = z.infer<
  typeof communityReviewsResponseSchema
>;

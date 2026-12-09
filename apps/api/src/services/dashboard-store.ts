import { database, Prisma } from '@annaconnect/database';
import type {
  AdminAuditLogRecord,
  AdminOverview,
  AdminUserSummary,
  EventReportRecord,
  EventStatus,
  OrganiserDashboard,
  OrganiserVerificationRecord,
  ReportStatus,
  RoleName,
  VerificationStatus,
} from '@annaconnect/shared';

export interface DashboardStore {
  getOrganiserDashboard(userId: string): Promise<OrganiserDashboard | null>;
  findOrganiserByUserId(userId: string): Promise<{
    id: string;
    organisationName: string;
    verifiedAt: Date | null;
  } | null>;
  findPendingVerificationByOrganiser(
    organiserId: string,
  ): Promise<{ id: string } | null>;
  createVerificationRequest(input: {
    organiserId: string;
    evidenceKey: string;
  }): Promise<OrganiserVerificationRecord>;
  findEventForReport(
    eventId: string,
  ): Promise<{ id: string; status: EventStatus } | null>;
  findOpenEventReport(
    eventId: string,
    reporterId: string,
  ): Promise<{ id: string } | null>;
  createEventReport(input: {
    eventId: string;
    reporterId: string;
    reason: string;
  }): Promise<EventReportRecord>;
  getAdminOverview(): Promise<AdminOverview>;
  listVerifications(
    status?: VerificationStatus,
  ): Promise<OrganiserVerificationRecord[]>;
  findVerificationById(
    verificationId: string,
  ): Promise<{ id: string; status: VerificationStatus } | null>;
  reviewVerification(input: {
    verificationId: string;
    reviewerId: string;
    status: 'APPROVED' | 'REJECTED';
    reviewNote: string | null;
  }): Promise<OrganiserVerificationRecord | null>;
  listReports(status?: ReportStatus): Promise<EventReportRecord[]>;
  findReportById(
    reportId: string,
  ): Promise<{ id: string; status: ReportStatus } | null>;
  moderateReport(input: {
    reportId: string;
    moderatorId: string;
    status: 'RESOLVED' | 'DISMISSED';
    resolution: string;
    cancelEvent: boolean;
  }): Promise<EventReportRecord | null>;
  listUsers(): Promise<AdminUserSummary[]>;
  updateUserStatus(input: {
    targetUserId: string;
    actorId: string;
    status: 'ACTIVE' | 'SUSPENDED';
  }): Promise<AdminUserSummary | null>;
}

function mapVerificationRow(row: {
  id: string;
  organiserId: string;
  status: VerificationStatus;
  evidenceKey: string;
  reviewNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  organiser: {
    organisationName: string;
    user: { email: string };
  };
}): OrganiserVerificationRecord {
  return {
    id: row.id,
    organiserId: row.organiserId,
    organiserName: row.organiser.organisationName,
    organiserEmail: row.organiser.user.email,
    status: row.status,
    evidenceKey: row.evidenceKey,
    reviewNote: row.reviewNote,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapReportRow(row: {
  id: string;
  eventId: string;
  reporterId: string;
  reason: string;
  status: ReportStatus;
  resolution: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  event: {
    title: string;
    city: string;
    status: EventStatus;
  };
  reporter: {
    profile: { displayName: string } | null;
  };
}): EventReportRecord {
  return {
    id: row.id,
    eventId: row.eventId,
    eventTitle: row.event.title,
    eventCity: row.event.city,
    eventStatus: row.event.status,
    reporterId: row.reporterId,
    reporterName: row.reporter.profile?.displayName ?? 'Community member',
    reason: row.reason,
    status: row.status,
    resolution: row.resolution,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapAuditRow(row: {
  id: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Prisma.JsonValue;
  createdAt: Date;
  actor: { email: string };
}): AdminAuditLogRecord {
  const metadata =
    row.metadata &&
    typeof row.metadata === 'object' &&
    !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};
  return {
    id: row.id,
    actorId: row.actorId,
    actorEmail: row.actor.email,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapUserSummary(row: {
  id: string;
  email: string;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: Date;
  profile: { displayName: string } | null;
  roles: { role: { name: RoleName } }[];
  organiser: { organisationName: string; verifiedAt: Date | null } | null;
}): AdminUserSummary {
  return {
    id: row.id,
    email: row.email,
    displayName: row.profile?.displayName ?? row.email,
    status: row.status,
    roles: row.roles.map((r) => r.role.name),
    organisationName: row.organiser?.organisationName ?? null,
    organiserVerified: Boolean(row.organiser?.verifiedAt),
    createdAt: row.createdAt.toISOString(),
  };
}

/** Create a Prisma-backed DashboardStore for organiser analytics and admin moderation. */
export function createPrismaDashboardStore(): DashboardStore {
  return {
    async findOrganiserByUserId(userId) {
      return database.organiserProfile.findUnique({
        where: { userId },
        select: { id: true, organisationName: true, verifiedAt: true },
      });
    },

    async getOrganiserDashboard(userId) {
      const organiser = await database.organiserProfile.findUnique({
        where: { userId },
        include: {
          verifications: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: {
              organiser: {
                select: {
                  organisationName: true,
                  user: { select: { email: true } },
                },
              },
            },
          },
          events: {
            orderBy: { createdAt: 'desc' },
            include: {
              _count: {
                select: {
                  views: true,
                  favourites: true,
                  availabilityUpdates: true,
                  visitorReports: true,
                },
              },
              reports: {
                where: { status: 'OPEN' },
                select: { id: true },
              },
            },
          },
        },
      });
      if (!organiser) return null;

      const totals = {
        totalEvents: organiser.events.length,
        draftEvents: 0,
        publishedEvents: 0,
        cancelledEvents: 0,
        completedEvents: 0,
        totalViews: 0,
        totalFavourites: 0,
        totalAvailabilityUpdates: 0,
        totalVisitorReports: 0,
        activeRemainingServings: 0,
      };

      const events = organiser.events.map((ev) => {
        if (ev.status === 'DRAFT') totals.draftEvents += 1;
        else if (ev.status === 'PUBLISHED') {
          totals.publishedEvents += 1;
          totals.activeRemainingServings += ev.remainingServings;
        } else if (ev.status === 'CANCELLED') totals.cancelledEvents += 1;
        else if (ev.status === 'COMPLETED') totals.completedEvents += 1;

        totals.totalViews += ev._count.views;
        totals.totalFavourites += ev._count.favourites;
        totals.totalAvailabilityUpdates += ev._count.availabilityUpdates;
        totals.totalVisitorReports += ev._count.visitorReports;

        return {
          id: ev.id,
          title: ev.title,
          status: ev.status,
          availability: ev.availability,
          city: ev.city,
          startsAt: ev.startsAt.toISOString(),
          endsAt: ev.endsAt.toISOString(),
          estimatedServings: ev.estimatedServings,
          remainingServings: ev.remainingServings,
          viewsCount: ev._count.views,
          favouritesCount: ev._count.favourites,
          availabilityUpdatesCount: ev._count.availabilityUpdates,
          visitorReportsCount: ev._count.visitorReports,
          openReportsCount: ev.reports.length,
        };
      });

      const latest = organiser.verifications[0]
        ? mapVerificationRow(organiser.verifications[0])
        : null;

      return {
        organiser: {
          id: organiser.id,
          organisationName: organiser.organisationName,
          verifiedAt: organiser.verifiedAt
            ? organiser.verifiedAt.toISOString()
            : null,
        },
        latestVerification: latest,
        totals,
        events,
      };
    },

    async findPendingVerificationByOrganiser(organiserId) {
      return database.organiserVerification.findFirst({
        where: { organiserId, status: 'PENDING' },
        select: { id: true },
      });
    },

    async createVerificationRequest(input) {
      const created = await database.organiserVerification.create({
        data: {
          organiserId: input.organiserId,
          evidenceKey: input.evidenceKey,
        },
        include: {
          organiser: {
            select: {
              organisationName: true,
              user: { select: { email: true } },
            },
          },
        },
      });
      return mapVerificationRow(created);
    },

    async findEventForReport(eventId) {
      return database.event.findUnique({
        where: { id: eventId },
        select: { id: true, status: true },
      });
    },

    async findOpenEventReport(eventId, reporterId) {
      return database.eventReport.findFirst({
        where: { eventId, reporterId, status: 'OPEN' },
        select: { id: true },
      });
    },

    async createEventReport(input) {
      const created = await database.eventReport.create({
        data: {
          eventId: input.eventId,
          reporterId: input.reporterId,
          reason: input.reason,
        },
        include: {
          event: { select: { title: true, city: true, status: true } },
          reporter: { include: { profile: { select: { displayName: true } } } },
        },
      });
      return mapReportRow(created);
    },

    async getAdminOverview() {
      const [
        totalUsers,
        activeUsers,
        suspendedUsers,
        totalOrganisers,
        verifiedOrganisers,
        pendingVerifications,
        totalEvents,
        publishedEvents,
        openReports,
        totalViews,
        totalFavourites,
        auditLogs,
      ] = await Promise.all([
        database.user.count(),
        database.user.count({ where: { status: 'ACTIVE' } }),
        database.user.count({ where: { status: 'SUSPENDED' } }),
        database.organiserProfile.count(),
        database.organiserProfile.count({
          where: { verifiedAt: { not: null } },
        }),
        database.organiserVerification.count({ where: { status: 'PENDING' } }),
        database.event.count(),
        database.event.count({ where: { status: 'PUBLISHED' } }),
        database.eventReport.count({ where: { status: 'OPEN' } }),
        database.eventView.count(),
        database.eventFavourite.count(),
        database.adminAuditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { actor: { select: { email: true } } },
        }),
      ]);

      return {
        totals: {
          totalUsers,
          activeUsers,
          suspendedUsers,
          totalOrganisers,
          verifiedOrganisers,
          pendingVerifications,
          totalEvents,
          publishedEvents,
          openReports,
          totalViews,
          totalFavourites,
        },
        recentAuditLogs: auditLogs.map(mapAuditRow),
      };
    },

    async listVerifications(status) {
      const rows = await database.organiserVerification.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          organiser: {
            select: {
              organisationName: true,
              user: { select: { email: true } },
            },
          },
        },
      });
      return rows.map(mapVerificationRow);
    },

    async findVerificationById(verificationId) {
      return database.organiserVerification.findUnique({
        where: { id: verificationId },
        select: { id: true, status: true },
      });
    },

    async reviewVerification(input) {
      return database.$transaction(async (tx) => {
        const existing = await tx.organiserVerification.findUnique({
          where: { id: input.verificationId },
        });
        if (!existing) return null;

        const now = new Date();
        const updated = await tx.organiserVerification.update({
          where: { id: input.verificationId },
          data: {
            status: input.status,
            reviewedById: input.reviewerId,
            reviewedAt: now,
            reviewNote: input.reviewNote,
          },
          include: {
            organiser: {
              select: {
                organisationName: true,
                user: { select: { email: true } },
              },
            },
          },
        });

        if (input.status === 'APPROVED') {
          await tx.organiserProfile.update({
            where: { id: existing.organiserId },
            data: { verifiedAt: now },
          });
          await tx.event.updateMany({
            where: {
              organiserId: existing.organiserId,
              verificationStatus: 'PENDING',
            },
            data: { verificationStatus: 'APPROVED' },
          });
        }

        await tx.adminAuditLog.create({
          data: {
            actorId: input.reviewerId,
            action: 'ORGANISER_VERIFICATION_REVIEWED',
            entityType: 'OrganiserVerification',
            entityId: existing.id,
            metadata: {
              organiserId: existing.organiserId,
              status: input.status,
            },
          },
        });

        return mapVerificationRow(updated);
      });
    },

    async listReports(status) {
      const rows = await database.eventReport.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          event: { select: { title: true, city: true, status: true } },
          reporter: { include: { profile: { select: { displayName: true } } } },
        },
      });
      return rows.map(mapReportRow);
    },

    async findReportById(reportId) {
      return database.eventReport.findUnique({
        where: { id: reportId },
        select: { id: true, status: true },
      });
    },

    async moderateReport(input) {
      return database.$transaction(async (tx) => {
        const existing = await tx.eventReport.findUnique({
          where: { id: input.reportId },
        });
        if (!existing) return null;

        const now = new Date();
        const updated = await tx.eventReport.update({
          where: { id: input.reportId },
          data: {
            status: input.status,
            moderatedById: input.moderatorId,
            resolution: input.resolution,
            resolvedAt: now,
          },
          include: {
            event: { select: { title: true, city: true, status: true } },
            reporter: {
              include: { profile: { select: { displayName: true } } },
            },
          },
        });

        if (input.cancelEvent && existing.eventId) {
          await tx.event.update({
            where: { id: existing.eventId },
            data: { status: 'CANCELLED', availability: 'COMPLETED' },
          });
          updated.event.status = 'CANCELLED';
        }

        await tx.adminAuditLog.create({
          data: {
            actorId: input.moderatorId,
            action: 'EVENT_REPORT_MODERATED',
            entityType: 'EventReport',
            entityId: existing.id,
            metadata: {
              eventId: existing.eventId,
              status: input.status,
              cancelEvent: input.cancelEvent,
            },
          },
        });

        return mapReportRow(updated);
      });
    },

    async listUsers() {
      const rows = await database.user.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          profile: { select: { displayName: true } },
          roles: { include: { role: true } },
          organiser: {
            select: { organisationName: true, verifiedAt: true },
          },
        },
      });
      return rows.map(mapUserSummary);
    },

    async updateUserStatus(input) {
      return database.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({
          where: { id: input.targetUserId },
          select: { id: true },
        });
        if (!existing) return null;

        const updated = await tx.user.update({
          where: { id: input.targetUserId },
          data: { status: input.status },
          include: {
            profile: { select: { displayName: true } },
            roles: { include: { role: true } },
            organiser: {
              select: { organisationName: true, verifiedAt: true },
            },
          },
        });

        if (input.status === 'SUSPENDED') {
          await tx.refreshToken.updateMany({
            where: { userId: input.targetUserId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }

        await tx.adminAuditLog.create({
          data: {
            actorId: input.actorId,
            action: 'USER_STATUS_UPDATED',
            entityType: 'User',
            entityId: input.targetUserId,
            metadata: { status: input.status },
          },
        });

        return mapUserSummary(updated);
      });
    },
  };
}

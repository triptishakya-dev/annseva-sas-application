import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type {
  AdminAuditLogRecord,
  AdminUserSummary,
  EventReportRecord,
  EventStatus,
  OrganiserVerificationRecord,
  ReportStatus,
  VerificationStatus,
} from '@annaconnect/shared';
import { createApp } from '../src/app';
import { createDashboardService } from '../src/services/dashboard';
import type { DashboardStore } from '../src/services/dashboard-store';
import { signAccessToken } from '../src/services/tokens';

const JWT_SECRET = 'phase6-dashboard-moderation-test-secret-32-chars';

function createMemoryDashboardStore() {
  const adminId = randomUUID();
  const orgUserId = randomUUID();
  const orgId = randomUUID();
  const regularUserId = randomUUID();
  const eventId = randomUUID();

  const users = new Map<string, AdminUserSummary>([
    [
      adminId,
      {
        id: adminId,
        email: 'admin@example.com',
        displayName: 'Platform Admin',
        status: 'ACTIVE',
        roles: ['USER', 'ADMIN'],
        organisationName: null,
        organiserVerified: false,
        createdAt: new Date().toISOString(),
      },
    ],
    [
      orgUserId,
      {
        id: orgUserId,
        email: 'org@example.com',
        displayName: 'Seva Organiser',
        status: 'ACTIVE',
        roles: ['USER', 'ORGANISER'],
        organisationName: 'Seva Rasoi Trust',
        organiserVerified: false,
        createdAt: new Date().toISOString(),
      },
    ],
    [
      regularUserId,
      {
        id: regularUserId,
        email: 'user@example.com',
        displayName: 'Community Visitor',
        status: 'ACTIVE',
        roles: ['USER'],
        organisationName: null,
        organiserVerified: false,
        createdAt: new Date().toISOString(),
      },
    ],
  ]);

  let organiserVerifiedAt: Date | null = null;
  let eventStatus: EventStatus = 'PUBLISHED';
  const verifications = new Map<string, OrganiserVerificationRecord>();
  const reports = new Map<string, EventReportRecord>();
  const auditLogs: AdminAuditLogRecord[] = [];

  const store: DashboardStore = {
    async findOrganiserByUserId(userId) {
      if (userId !== orgUserId) return null;
      return {
        id: orgId,
        organisationName: 'Seva Rasoi Trust',
        verifiedAt: organiserVerifiedAt,
      };
    },
    async getOrganiserDashboard(userId) {
      if (userId !== orgUserId) return null;
      const openReportsCount = [...reports.values()].filter(
        (r) => r.eventId === eventId && r.status === 'OPEN',
      ).length;
      const latestVerification =
        [...verifications.values()].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        )[0] ?? null;

      return {
        organiser: {
          id: orgId,
          organisationName: 'Seva Rasoi Trust',
          verifiedAt: organiserVerifiedAt
            ? organiserVerifiedAt.toISOString()
            : null,
        },
        latestVerification,
        totals: {
          totalEvents: 1,
          draftEvents: 0,
          publishedEvents: eventStatus === 'PUBLISHED' ? 1 : 0,
          cancelledEvents: eventStatus === 'CANCELLED' ? 1 : 0,
          completedEvents: 0,
          totalViews: 14,
          totalFavourites: 5,
          totalAvailabilityUpdates: 2,
          totalVisitorReports: 3,
          activeRemainingServings: eventStatus === 'PUBLISHED' ? 80 : 0,
        },
        events: [
          {
            id: eventId,
            title: 'Evening Langar',
            status: eventStatus,
            availability: 'AVAILABLE',
            city: 'New Delhi',
            startsAt: '2026-12-20T12:00:00.000Z',
            endsAt: '2026-12-20T16:00:00.000Z',
            estimatedServings: 120,
            remainingServings: 80,
            viewsCount: 14,
            favouritesCount: 5,
            availabilityUpdatesCount: 2,
            visitorReportsCount: 3,
            openReportsCount,
          },
        ],
      };
    },
    async findPendingVerificationByOrganiser(targetOrgId) {
      for (const v of verifications.values()) {
        if (v.organiserId === targetOrgId && v.status === 'PENDING') {
          return { id: v.id };
        }
      }
      return null;
    },
    async createVerificationRequest(input) {
      const rec: OrganiserVerificationRecord = {
        id: randomUUID(),
        organiserId: input.organiserId,
        organiserName: 'Seva Rasoi Trust',
        organiserEmail: 'org@example.com',
        status: 'PENDING',
        evidenceKey: input.evidenceKey,
        reviewNote: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
      };
      verifications.set(rec.id, rec);
      return rec;
    },
    async findEventForReport(id) {
      if (id !== eventId) return null;
      return { id: eventId, status: eventStatus };
    },
    async findOpenEventReport(targetEventId, reporterId) {
      for (const r of reports.values()) {
        if (
          r.eventId === targetEventId &&
          r.reporterId === reporterId &&
          r.status === 'OPEN'
        ) {
          return { id: r.id };
        }
      }
      return null;
    },
    async createEventReport(input) {
      const rec: EventReportRecord = {
        id: randomUUID(),
        eventId: input.eventId,
        eventTitle: 'Evening Langar',
        eventCity: 'New Delhi',
        eventStatus,
        reporterId: input.reporterId,
        reporterName:
          users.get(input.reporterId)?.displayName ?? 'Community Visitor',
        reason: input.reason,
        status: 'OPEN',
        resolution: null,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      };
      reports.set(rec.id, rec);
      return rec;
    },
    async getAdminOverview() {
      const allUsers = [...users.values()];
      return {
        totals: {
          totalUsers: allUsers.length,
          activeUsers: allUsers.filter((u) => u.status === 'ACTIVE').length,
          suspendedUsers: allUsers.filter((u) => u.status === 'SUSPENDED')
            .length,
          totalOrganisers: 1,
          verifiedOrganisers: organiserVerifiedAt ? 1 : 0,
          pendingVerifications: [...verifications.values()].filter(
            (v) => v.status === 'PENDING',
          ).length,
          totalEvents: 1,
          publishedEvents: eventStatus === 'PUBLISHED' ? 1 : 0,
          openReports: [...reports.values()].filter((r) => r.status === 'OPEN')
            .length,
          totalViews: 14,
          totalFavourites: 5,
        },
        recentAuditLogs: [...auditLogs],
      };
    },
    async listVerifications(status?: VerificationStatus) {
      return [...verifications.values()].filter(
        (v) => !status || v.status === status,
      );
    },
    async findVerificationById(id) {
      const v = verifications.get(id);
      return v ? { id: v.id, status: v.status } : null;
    },
    async reviewVerification(input) {
      const existing = verifications.get(input.verificationId);
      if (!existing) return null;
      const now = new Date();
      const updated: OrganiserVerificationRecord = {
        ...existing,
        status: input.status,
        reviewNote: input.reviewNote,
        reviewedAt: now.toISOString(),
      };
      verifications.set(existing.id, updated);
      if (input.status === 'APPROVED') {
        organiserVerifiedAt = now;
        const orgUser = users.get(orgUserId)!;
        users.set(orgUserId, { ...orgUser, organiserVerified: true });
      }
      auditLogs.unshift({
        id: randomUUID(),
        actorId: input.reviewerId,
        actorEmail: 'admin@example.com',
        action: 'ORGANISER_VERIFICATION_REVIEWED',
        entityType: 'OrganiserVerification',
        entityId: existing.id,
        metadata: { status: input.status },
        createdAt: now.toISOString(),
      });
      return updated;
    },
    async listReports(status?: ReportStatus) {
      return [...reports.values()].filter(
        (r) => !status || r.status === status,
      );
    },
    async findReportById(id) {
      const r = reports.get(id);
      return r ? { id: r.id, status: r.status } : null;
    },
    async moderateReport(input) {
      const existing = reports.get(input.reportId);
      if (!existing) return null;
      const now = new Date();
      if (input.cancelEvent) {
        eventStatus = 'CANCELLED';
      }
      const updated: EventReportRecord = {
        ...existing,
        eventStatus,
        status: input.status,
        resolution: input.resolution,
        resolvedAt: now.toISOString(),
      };
      reports.set(existing.id, updated);
      auditLogs.unshift({
        id: randomUUID(),
        actorId: input.moderatorId,
        actorEmail: 'admin@example.com',
        action: 'EVENT_REPORT_MODERATED',
        entityType: 'EventReport',
        entityId: existing.id,
        metadata: { status: input.status, cancelEvent: input.cancelEvent },
        createdAt: now.toISOString(),
      });
      return updated;
    },
    async listUsers() {
      return [...users.values()];
    },
    async updateUserStatus(input) {
      const existing = users.get(input.targetUserId);
      if (!existing) return null;
      const updated: AdminUserSummary = { ...existing, status: input.status };
      users.set(existing.id, updated);
      auditLogs.unshift({
        id: randomUUID(),
        actorId: input.actorId,
        actorEmail: 'admin@example.com',
        action: 'USER_STATUS_UPDATED',
        entityType: 'User',
        entityId: existing.id,
        metadata: { status: input.status },
        createdAt: new Date().toISOString(),
      });
      return updated;
    },
  };

  const service = createDashboardService(store);
  const app = createApp({
    origin: 'http://localhost:3200',
    health: async () => ({
      status: 'ok',
      service: 'annaconnect-api',
      checks: { database: true, redis: true, storage: true },
    }),
    dashboard: { service, jwtSecret: JWT_SECRET },
  });

  return {
    app,
    eventId,
    adminId,
    regularUserId,
    adminToken: signAccessToken(
      { sub: adminId, roles: ['USER', 'ADMIN'] },
      JWT_SECRET,
      900,
    ),
    orgToken: signAccessToken(
      { sub: orgUserId, roles: ['USER', 'ORGANISER'] },
      JWT_SECRET,
      900,
    ),
    userToken: signAccessToken(
      { sub: regularUserId, roles: ['USER'] },
      JWT_SECRET,
      900,
    ),
  };
}

describe('Phase 6 organiser and admin dashboards', () => {
  it('enforces RBAC on organiser and admin endpoints', async () => {
    const { app, userToken, orgToken } = createMemoryDashboardStore();

    expect((await request(app).get('/api/v1/dashboard/organiser')).status).toBe(
      401,
    );
    expect(
      (
        await request(app)
          .get('/api/v1/dashboard/organiser')
          .set('Authorization', `Bearer ${userToken}`)
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .get('/api/v1/admin/overview')
          .set('Authorization', `Bearer ${orgToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/v1/admin/users')
          .set('Authorization', `Bearer ${userToken}`)
      ).status,
    ).toBe(403);
  });

  it('supports organiser analytics, verification approval, report moderation, and user suspension with audit logs', async () => {
    const { app, eventId, adminId, regularUserId, adminToken, orgToken, userToken } =
      createMemoryDashboardStore();

    // Organiser views analytics
    const orgDash = await request(app)
      .get('/api/v1/dashboard/organiser')
      .set('Authorization', `Bearer ${orgToken}`);
    expect(orgDash.status).toBe(200);
    expect(orgDash.body.data.totals.totalViews).toBe(14);
    expect(orgDash.body.data.totals.totalFavourites).toBe(5);

    // Organiser submits verification once; duplicate pending rejected with 409
    const verReq = await request(app)
      .post('/api/v1/dashboard/organiser/verification')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ evidenceNote: 'Trust registration certificate #9910' });
    expect(verReq.status).toBe(201);
    const verificationId = verReq.body.data.verification.id as string;

    const dupVer = await request(app)
      .post('/api/v1/dashboard/organiser/verification')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ evidenceNote: 'Duplicate submission attempt' });
    expect(dupVer.status).toBe(409);

    // Community user reports an event; duplicate open report rejected
    const repReq = await request(app)
      .post(`/api/v1/events/${eventId}/reports`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ reason: 'Venue gate was closed 90 minutes early today.' });
    expect(repReq.status).toBe(201);
    const reportId = repReq.body.data.report.id as string;

    const dupRep = await request(app)
      .post(`/api/v1/events/${eventId}/reports`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ reason: 'Reporting the exact same issue again.' });
    expect(dupRep.status).toBe(409);

    // Admin approves organiser verification
    const approveRes = await request(app)
      .post(`/api/v1/admin/verifications/${verificationId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED', reviewNote: 'Documents verified' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.verification.status).toBe('APPROVED');

    // Admin moderates report and cancels the reported event
    const modRes = await request(app)
      .post(`/api/v1/admin/reports/${reportId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        resolution: 'Confirmed early closure; event cancelled.',
        cancelEvent: true,
      });
    expect(modRes.status).toBe(200);
    expect(modRes.body.data.report.eventStatus).toBe('CANCELLED');

    // Admin cannot suspend self, can suspend other user
    const selfSuspend = await request(app)
      .patch(`/api/v1/admin/users/${adminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' });
    expect(selfSuspend.status).toBe(400);

    const suspendUser = await request(app)
      .patch(`/api/v1/admin/users/${regularUserId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' });
    expect(suspendUser.status).toBe(200);
    expect(suspendUser.body.data.user.status).toBe('SUSPENDED');

    // Admin overview reflects totals and all 3 audit log entries
    const overview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.totals.verifiedOrganisers).toBe(1);
    expect(overview.body.data.totals.suspendedUsers).toBe(1);
    expect(overview.body.data.totals.openReports).toBe(0);
    expect(overview.body.data.recentAuditLogs).toHaveLength(3);
  });
});

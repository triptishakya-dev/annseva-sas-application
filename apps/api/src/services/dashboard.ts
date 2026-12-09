import type {
  AdminOverview,
  AdminUserSummary,
  CreateEventReportInput,
  EventReportRecord,
  ModerateReportInput,
  OrganiserDashboard,
  OrganiserVerificationRecord,
  ReportStatus,
  ReviewVerificationInput,
  SubmitVerificationInput,
  UpdateUserStatusInput,
  VerificationStatus,
} from '@annaconnect/shared';
import { AppError } from '../errors';
import type { DashboardStore } from './dashboard-store';

export class DashboardError extends AppError {}

export type DashboardNotificationHooks = {
  notifyVerificationApproved(input: {
    organiserId: string;
    organisationName: string;
  }): Promise<void>;
  notifyReportUpdated(input: {
    reporterId: string;
    eventId: string;
    eventTitle: string;
    status: string;
  }): Promise<void>;
  notifyEventCancelled(input: {
    eventId: string;
    title: string;
  }): Promise<void>;
};

export type DashboardService = ReturnType<typeof createDashboardService>;

/** Create organiser analytics, community reporting, and admin moderation service. */
export function createDashboardService(
  store: DashboardStore,
  notifications?: DashboardNotificationHooks,
) {
  async function getOrganiserDashboard(
    userId: string,
  ): Promise<OrganiserDashboard> {
    const dashboard = await store.getOrganiserDashboard(userId);
    if (!dashboard) {
      throw new DashboardError(
        403,
        'ORGANISER_REQUIRED',
        'An organiser profile is required to view the organiser dashboard.',
      );
    }
    return dashboard;
  }

  async function submitVerification(
    userId: string,
    input: SubmitVerificationInput,
  ): Promise<OrganiserVerificationRecord> {
    const organiser = await store.findOrganiserByUserId(userId);
    if (!organiser) {
      throw new DashboardError(
        403,
        'ORGANISER_REQUIRED',
        'An organiser profile is required to request verification.',
      );
    }
    if (organiser.verifiedAt) {
      throw new DashboardError(
        409,
        'ALREADY_VERIFIED',
        'Your organiser profile is already verified.',
      );
    }
    const pending = await store.findPendingVerificationByOrganiser(organiser.id);
    if (pending) {
      throw new DashboardError(
        409,
        'VERIFICATION_PENDING',
        'A verification request is already pending review.',
      );
    }
    return store.createVerificationRequest({
      organiserId: organiser.id,
      evidenceKey: `note:${input.evidenceNote}`,
    });
  }

  async function reportEvent(
    eventId: string,
    reporterId: string,
    input: CreateEventReportInput,
  ): Promise<EventReportRecord> {
    const event = await store.findEventForReport(eventId);
    if (
      !event ||
      (event.status !== 'PUBLISHED' && event.status !== 'COMPLETED')
    ) {
      throw new DashboardError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }
    const existingOpen = await store.findOpenEventReport(eventId, reporterId);
    if (existingOpen) {
      throw new DashboardError(
        409,
        'REPORT_ALREADY_OPEN',
        'You already have an open report for this event.',
      );
    }
    return store.createEventReport({
      eventId,
      reporterId,
      reason: input.reason,
    });
  }

  async function getAdminOverview(): Promise<AdminOverview> {
    return store.getAdminOverview();
  }

  async function listVerifications(
    status?: VerificationStatus,
  ): Promise<OrganiserVerificationRecord[]> {
    return store.listVerifications(status);
  }

  async function reviewVerification(
    verificationId: string,
    reviewerId: string,
    input: ReviewVerificationInput,
  ): Promise<OrganiserVerificationRecord> {
    const existing = await store.findVerificationById(verificationId);
    if (!existing) {
      throw new DashboardError(
        404,
        'VERIFICATION_NOT_FOUND',
        'Verification request not found.',
      );
    }
    if (existing.status !== 'PENDING') {
      throw new DashboardError(
        409,
        'VERIFICATION_ALREADY_REVIEWED',
        'This verification request has already been reviewed.',
      );
    }
    const updated = await store.reviewVerification({
      verificationId,
      reviewerId,
      status: input.status,
      reviewNote: input.reviewNote?.trim() || null,
    });
    if (!updated) {
      throw new DashboardError(
        404,
        'VERIFICATION_NOT_FOUND',
        'Verification request not found.',
      );
    }
    if (updated.status === 'APPROVED') {
      void notifications
        ?.notifyVerificationApproved({
          organiserId: updated.organiserId,
          organisationName: updated.organiserName,
        })
        .catch(() => undefined);
    }
    return updated;
  }

  async function listReports(
    status?: ReportStatus,
  ): Promise<EventReportRecord[]> {
    return store.listReports(status);
  }

  async function moderateReport(
    reportId: string,
    moderatorId: string,
    input: ModerateReportInput,
  ): Promise<EventReportRecord> {
    const existing = await store.findReportById(reportId);
    if (!existing) {
      throw new DashboardError(
        404,
        'REPORT_NOT_FOUND',
        'Event report not found.',
      );
    }
    if (existing.status !== 'OPEN') {
      throw new DashboardError(
        409,
        'REPORT_ALREADY_MODERATED',
        'This report has already been moderated.',
      );
    }
    const updated = await store.moderateReport({
      reportId,
      moderatorId,
      status: input.status,
      resolution: input.resolution,
      cancelEvent: input.cancelEvent,
    });
    if (!updated) {
      throw new DashboardError(
        404,
        'REPORT_NOT_FOUND',
        'Event report not found.',
      );
    }
    void notifications
      ?.notifyReportUpdated({
        reporterId: updated.reporterId,
        eventId: updated.eventId,
        eventTitle: updated.eventTitle,
        status: updated.status,
      })
      .catch(() => undefined);
    if (input.cancelEvent) {
      void notifications
        ?.notifyEventCancelled({
          eventId: updated.eventId,
          title: updated.eventTitle,
        })
        .catch(() => undefined);
    }
    return updated;
  }

  async function listUsers(): Promise<AdminUserSummary[]> {
    return store.listUsers();
  }

  async function updateUserStatus(
    targetUserId: string,
    actorId: string,
    input: UpdateUserStatusInput,
  ): Promise<AdminUserSummary> {
    if (targetUserId === actorId && input.status === 'SUSPENDED') {
      throw new DashboardError(
        400,
        'CANNOT_SUSPEND_SELF',
        'Administrators cannot suspend their own account.',
      );
    }
    const updated = await store.updateUserStatus({
      targetUserId,
      actorId,
      status: input.status,
    });
    if (!updated) {
      throw new DashboardError(404, 'USER_NOT_FOUND', 'User not found.');
    }
    return updated;
  }

  return {
    getOrganiserDashboard,
    submitVerification,
    reportEvent,
    getAdminOverview,
    listVerifications,
    reviewVerification,
    listReports,
    moderateReport,
    listUsers,
    updateUserStatus,
  };
}

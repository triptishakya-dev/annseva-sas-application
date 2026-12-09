import type {
  DeviceTokenRecord,
  NotificationPreference,
  NotificationRecord,
  RegisterDeviceTokenInput,
  UpdateNotificationPreferenceInput,
} from '@annaconnect/shared';
import { AppError } from '../errors';
import type { EmailAdapter } from './email';
import {
  createInlineNotificationDispatcher,
  type NotificationDispatcher,
  type NotificationJobPayload,
} from './notification-queue';
import type { NotificationStore } from './notification-store';

export class NotificationError extends AppError {}

export type NotificationService = ReturnType<typeof createNotificationService>;

/** Create notification preferences, in-app inbox, and background job dispatcher service. */
export function createNotificationService(options: {
  store: NotificationStore;
  email: EmailAdapter;
  dispatcher?: NotificationDispatcher;
}) {
  async function processJob(job: NotificationJobPayload): Promise<void> {
    const targets = await options.store.findDeliveryTargets(job.userIds);
    const inAppBatch = targets
      .filter((t) => t.inApp)
      .map((t) => ({
        userId: t.userId,
        eventId: job.eventId,
        type: job.type,
        title: job.title.slice(0, 180),
        body: job.body,
      }));

    if (inAppBatch.length > 0) {
      await options.store.createNotifications(inAppBatch);
    }

    const emailTargets = targets.filter((t) => t.emailEnabled);
    await Promise.allSettled(
      emailTargets.map((t) =>
        options.email.send({
          to: t.email,
          subject: job.title,
          text: job.body,
        }),
      ),
    );
  }

  const dispatcher =
    options.dispatcher ?? createInlineNotificationDispatcher(processJob);

  async function listNotifications(
    userId: string,
    unreadOnly = false,
  ): Promise<{ notifications: NotificationRecord[]; unreadCount: number }> {
    return options.store.listNotifications(userId, unreadOnly);
  }

  async function markRead(
    notificationId: string,
    userId: string,
  ): Promise<NotificationRecord> {
    const updated = await options.store.markRead(notificationId, userId);
    if (!updated) {
      throw new NotificationError(
        404,
        'NOTIFICATION_NOT_FOUND',
        'Notification not found.',
      );
    }
    return updated;
  }

  async function markAllRead(userId: string): Promise<{ markedCount: number }> {
    const markedCount = await options.store.markAllRead(userId);
    return { markedCount };
  }

  async function getPreferences(
    userId: string,
  ): Promise<NotificationPreference> {
    return options.store.getOrCreatePreferences(userId);
  }

  async function updatePreferences(
    userId: string,
    input: UpdateNotificationPreferenceInput,
  ): Promise<NotificationPreference> {
    return options.store.updatePreferences(userId, input);
  }

  async function listDeviceTokens(
    userId: string,
  ): Promise<DeviceTokenRecord[]> {
    return options.store.listDeviceTokens(userId);
  }

  async function registerDeviceToken(
    userId: string,
    input: RegisterDeviceTokenInput,
  ): Promise<DeviceTokenRecord> {
    return options.store.upsertDeviceToken(userId, input);
  }

  async function removeDeviceToken(id: string, userId: string): Promise<void> {
    const deleted = await options.store.deleteDeviceToken(id, userId);
    if (!deleted) {
      throw new NotificationError(
        404,
        'DEVICE_NOT_FOUND',
        'Device token not found.',
      );
    }
  }

  async function notifyNearbyEvent(input: {
    eventId: string;
    title: string;
    city: string;
  }): Promise<void> {
    const userIds = await options.store.findNearbySubscriberIds(input.city);
    if (userIds.length === 0) return;
    await dispatcher.enqueue({
      userIds,
      eventId: input.eventId,
      type: 'NEARBY_EVENT',
      title: `New meal in ${input.city}: ${input.title}`,
      body: `A community meal "${input.title}" was just published in ${input.city}.`,
    });
  }

  async function notifyAvailabilityChanged(input: {
    eventId: string;
    title: string;
    availability: string;
    remainingServings: number;
  }): Promise<void> {
    const userIds = await options.store.findFavouriteWatcherIds(
      input.eventId,
      true,
    );
    if (userIds.length === 0) return;
    await dispatcher.enqueue({
      userIds,
      eventId: input.eventId,
      type: 'AVAILABILITY_CHANGED',
      title: `Availability update: ${input.title}`,
      body: `${input.title} is now ${input.availability} (${input.remainingServings} servings remaining).`,
    });
  }

  async function notifyEventCancelled(input: {
    eventId: string;
    title: string;
  }): Promise<void> {
    const userIds = await options.store.findFavouriteWatcherIds(
      input.eventId,
      false,
    );
    if (userIds.length === 0) return;
    await dispatcher.enqueue({
      userIds,
      eventId: input.eventId,
      type: 'EVENT_CANCELLED',
      title: `Event cancelled: ${input.title}`,
      body: `The community meal "${input.title}" has been cancelled.`,
    });
  }

  async function notifyVerificationApproved(input: {
    organiserId: string;
    organisationName: string;
  }): Promise<void> {
    const userId = await options.store.findOrganiserUserId(input.organiserId);
    if (!userId) return;
    await dispatcher.enqueue({
      userIds: [userId],
      eventId: null,
      type: 'VERIFICATION_APPROVED',
      title: 'Organiser verification approved',
      body: `${input.organisationName} is now a verified AnnaConnect organiser.`,
    });
  }

  async function notifyReportUpdated(input: {
    reporterId: string;
    eventId: string;
    eventTitle: string;
    status: string;
  }): Promise<void> {
    await dispatcher.enqueue({
      userIds: [input.reporterId],
      eventId: input.eventId,
      type: 'REPORT_UPDATED',
      title: `Moderation update for ${input.eventTitle}`,
      body: `Your report on "${input.eventTitle}" was marked ${input.status}.`,
    });
  }

  return {
    processJob,
    listNotifications,
    markRead,
    markAllRead,
    getPreferences,
    updatePreferences,
    listDeviceTokens,
    registerDeviceToken,
    removeDeviceToken,
    notifyNearbyEvent,
    notifyAvailabilityChanged,
    notifyEventCancelled,
    notifyVerificationApproved,
    notifyReportUpdated,
  };
}

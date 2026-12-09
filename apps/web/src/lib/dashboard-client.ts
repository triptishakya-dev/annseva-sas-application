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

async function readData<T>(response: Response): Promise<T> {
  const body = (await response.json()) as {
    data?: T;
    error?: { message?: string };
  };
  if (!response.ok || body.data === undefined) {
    throw new Error(body.error?.message || 'Request failed.');
  }
  return body.data;
}

export async function fetchOrganiserDashboard(): Promise<OrganiserDashboard> {
  const res = await fetch('/api/dashboard/organiser', { cache: 'no-store' });
  return readData<OrganiserDashboard>(res);
}

export async function submitOrganiserVerification(
  input: SubmitVerificationInput,
): Promise<OrganiserVerificationRecord> {
  const res = await fetch('/api/dashboard/organiser/verification', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readData<{ verification: OrganiserVerificationRecord }>(res);
  return data.verification;
}

export async function reportEventRequest(
  eventId: string,
  input: CreateEventReportInput,
): Promise<EventReportRecord> {
  const res = await fetch(`/api/events/${eventId}/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readData<{ report: EventReportRecord }>(res);
  return data.report;
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const res = await fetch('/api/admin/overview', { cache: 'no-store' });
  return readData<AdminOverview>(res);
}

export async function fetchAdminVerifications(
  status?: VerificationStatus,
): Promise<OrganiserVerificationRecord[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetch(`/api/admin/verifications${qs}`, {
    cache: 'no-store',
  });
  const data = await readData<{ verifications: OrganiserVerificationRecord[] }>(
    res,
  );
  return data.verifications;
}

export async function reviewVerificationRequest(
  verificationId: string,
  input: ReviewVerificationInput,
): Promise<OrganiserVerificationRecord> {
  const res = await fetch(`/api/admin/verifications/${verificationId}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readData<{ verification: OrganiserVerificationRecord }>(res);
  return data.verification;
}

export async function fetchAdminReports(
  status?: ReportStatus,
): Promise<EventReportRecord[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetch(`/api/admin/reports${qs}`, { cache: 'no-store' });
  const data = await readData<{ reports: EventReportRecord[] }>(res);
  return data.reports;
}

export async function moderateReportRequest(
  reportId: string,
  input: ModerateReportInput,
): Promise<EventReportRecord> {
  const res = await fetch(`/api/admin/reports/${reportId}/moderate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readData<{ report: EventReportRecord }>(res);
  return data.report;
}

export async function fetchAdminUsers(): Promise<AdminUserSummary[]> {
  const res = await fetch('/api/admin/users', { cache: 'no-store' });
  const data = await readData<{ users: AdminUserSummary[] }>(res);
  return data.users;
}

export async function updateUserStatusRequest(
  userId: string,
  input: UpdateUserStatusInput,
): Promise<AdminUserSummary> {
  const res = await fetch(`/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readData<{ user: AdminUserSummary }>(res);
  return data.user;
}

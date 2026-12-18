import type { AppointmentSummary } from "./appointmentSummary.ts";
import { isAppointmentPeriod } from "./appointmentSummary.ts";
import { isMissingRelationError } from "./guidedSessionStore.ts";

export const APPOINTMENT_SUMMARY_STORAGE_KEY = "phoenix_companion_appointment_summaries";

export interface AppointmentSummaryStore {
  load(): Promise<AppointmentSummary[]>;
  save(summaries: AppointmentSummary[]): Promise<void>;
  clear(): Promise<void>;
}

export function createMemoryAppointmentStore(
  initial: AppointmentSummary[] = [],
): AppointmentSummaryStore {
  let current = initial.map((item) => ({ ...item }));
  return {
    async load() {
      return current.map((item) => ({ ...item }));
    },
    async save(summaries) {
      current = summaries.map((item) => ({ ...item }));
    },
    async clear() {
      current = [];
    },
  };
}

export function createFallbackAppointmentStore(
  primary: AppointmentSummaryStore,
  fallback: AppointmentSummaryStore,
): AppointmentSummaryStore {
  return {
    async load() {
      try {
        const value = await primary.load();
        if (value.length > 0) return value;
      } catch {
        /* table missing or network fallback */
      }
      return fallback.load();
    },
    async save(summaries) {
      try {
        await primary.save(summaries);
      } catch {
        /* keep going with fallback */
      }
      await fallback.save(summaries);
    },
    async clear() {
      try {
        await primary.clear();
      } catch {
        /* keep going with fallback */
      }
      await fallback.clear();
    },
  };
}

export function serializeAppointmentSummaries(summaries: AppointmentSummary[]): string {
  return JSON.stringify(summaries);
}

export function parseAppointmentSummaries(raw: string | null | undefined): AppointmentSummary[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as AppointmentSummary[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item?.id && item.summaryMarkdown && isAppointmentPeriod(item.periodDays));
  } catch {
    return [];
  }
}

export function appointmentSummaryFromRow(row: Record<string, unknown>): AppointmentSummary | null {
  if (!row?.id || !row.summary_markdown || !row.title) return null;
  const period = Number(row.period_days);
  if (!isAppointmentPeriod(period)) return null;
  return {
    id: String(row.id),
    userId: String(row.user_id || ""),
    periodDays: period,
    title: String(row.title),
    summaryMarkdown: String(row.summary_markdown),
    editedByUser: Boolean(row.edited_by_user),
    reviewedAt: (row.reviewed_at as string | null) ?? null,
    sharedWithClinicianId: (row.shared_with_clinician_id as string | null) ?? null,
    sharedAt: (row.shared_at as string | null) ?? null,
    revokedAt: (row.revoked_at as string | null) ?? null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function appointmentSummaryToRow(summary: AppointmentSummary): {
  id: string;
  user_id: string;
  period_days: number;
  title: string;
  summary_markdown: string;
  edited_by_user: boolean;
  reviewed_at: string | null;
  shared_with_clinician_id: string | null;
  shared_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
} {
  return {
    id: summary.id,
    user_id: summary.userId,
    period_days: summary.periodDays,
    title: summary.title,
    summary_markdown: summary.summaryMarkdown,
    edited_by_user: summary.editedByUser,
    reviewed_at: summary.reviewedAt,
    shared_with_clinician_id: summary.sharedWithClinicianId,
    shared_at: summary.sharedAt,
    revoked_at: summary.revokedAt,
    created_at: summary.createdAt,
    updated_at: summary.updatedAt,
  };
}

export { isMissingRelationError };

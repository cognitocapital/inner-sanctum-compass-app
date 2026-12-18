import type { CompanionReminder, ReminderDelivery } from "./reminders.ts";
import { isMissingRelationError } from "./guidedSessionStore.ts";

export const REMINDER_STORAGE_KEY = "phoenix_companion_reminders";

export interface ReminderStoreState {
  reminders: CompanionReminder[];
  deliveries: ReminderDelivery[];
  droppedMemoryIds: string[];
  lastFollowUpAt: string | null;
}

export interface ReminderStore {
  load(): Promise<ReminderStoreState>;
  save(state: ReminderStoreState): Promise<void>;
  clear(): Promise<void>;
}

export function emptyReminderState(): ReminderStoreState {
  return {
    reminders: [],
    deliveries: [],
    droppedMemoryIds: [],
    lastFollowUpAt: null,
  };
}

export function createMemoryReminderStore(
  initial: ReminderStoreState = emptyReminderState(),
): ReminderStore {
  let current = cloneState(initial);
  return {
    async load() {
      return cloneState(current);
    },
    async save(state) {
      current = cloneState(state);
    },
    async clear() {
      current = emptyReminderState();
    },
  };
}

export function createFallbackReminderStore(
  primary: ReminderStore,
  fallback: ReminderStore,
): ReminderStore {
  return {
    async load() {
      try {
        const value = await primary.load();
        if (value.reminders.length > 0 || value.deliveries.length > 0) return value;
      } catch {
        /* table missing or network fallback */
      }
      return fallback.load();
    },
    async save(state) {
      try {
        await primary.save(state);
      } catch {
        /* keep going with fallback */
      }
      await fallback.save(state);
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

export function serializeReminderState(state: ReminderStoreState): string {
  return JSON.stringify(state);
}

export function parseReminderState(raw: string | null | undefined): ReminderStoreState {
  if (!raw) return emptyReminderState();
  try {
    const parsed = JSON.parse(raw) as Partial<ReminderStoreState>;
    return {
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
      droppedMemoryIds: Array.isArray(parsed.droppedMemoryIds) ? parsed.droppedMemoryIds : [],
      lastFollowUpAt: parsed.lastFollowUpAt ?? null,
    };
  } catch {
    return emptyReminderState();
  }
}

export function reminderFromRow(row: Record<string, unknown>): CompanionReminder | null {
  if (!row?.id || !row.kind || !row.label || !row.time_of_day) return null;
  return {
    id: String(row.id),
    userId: String(row.user_id || ""),
    kind: row.kind as CompanionReminder["kind"],
    label: String(row.label),
    sessionId: (row.session_id as string | null) ?? null,
    memoryId: (row.memory_id as string | null) ?? null,
    timeOfDay: String(row.time_of_day),
    timezone: String(row.timezone || "Australia/Brisbane"),
    daysOfWeek: Array.isArray(row.days_of_week)
      ? (row.days_of_week as number[]).map(Number)
      : [0, 1, 2, 3, 4, 5, 6],
    channel: row.channel === "email" ? "email" : "in_app",
    optedIn: Boolean(row.opted_in),
    pausedUntil: (row.paused_until as string | null) ?? null,
    lastTriggeredAt: (row.last_triggered_at as string | null) ?? null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function reminderToRow(reminder: CompanionReminder): {
  id: string;
  user_id: string;
  kind: string;
  label: string;
  session_id: string | null;
  memory_id: string | null;
  time_of_day: string;
  timezone: string;
  days_of_week: number[];
  channel: string;
  opted_in: boolean;
  paused_until: string | null;
  last_triggered_at: string | null;
  created_at: string;
  updated_at: string;
} {
  return {
    id: reminder.id,
    user_id: reminder.userId,
    kind: reminder.kind,
    label: reminder.label,
    session_id: reminder.sessionId,
    memory_id: reminder.memoryId,
    time_of_day: reminder.timeOfDay,
    timezone: reminder.timezone,
    days_of_week: reminder.daysOfWeek,
    channel: reminder.channel,
    opted_in: reminder.optedIn,
    paused_until: reminder.pausedUntil,
    last_triggered_at: reminder.lastTriggeredAt,
    created_at: reminder.createdAt,
    updated_at: reminder.updatedAt,
  };
}

export function deliveryFromRow(row: Record<string, unknown>): ReminderDelivery | null {
  if (!row?.id || !row.reminder_id || !row.status) return null;
  return {
    id: String(row.id),
    reminderId: String(row.reminder_id),
    userId: String(row.user_id || ""),
    channel: row.channel === "email" ? "email" : "in_app",
    status: row.status as ReminderDelivery["status"],
    deliveredAt: String(row.delivered_at || new Date().toISOString()),
    actedAt: (row.acted_at as string | null) ?? null,
    snoozedUntil: (row.snoozed_until as string | null) ?? null,
  };
}

export function deliveryToRow(delivery: ReminderDelivery): {
  id: string;
  reminder_id: string;
  user_id: string;
  channel: string;
  status: string;
  delivered_at: string;
  acted_at: string | null;
  snoozed_until: string | null;
} {
  return {
    id: delivery.id,
    reminder_id: delivery.reminderId,
    user_id: delivery.userId,
    channel: delivery.channel,
    status: delivery.status,
    delivered_at: delivery.deliveredAt,
    acted_at: delivery.actedAt,
    snoozed_until: delivery.snoozedUntil,
  };
}

export { isMissingRelationError };

function cloneState(state: ReminderStoreState): ReminderStoreState {
  return {
    reminders: state.reminders.map((item) => ({ ...item, daysOfWeek: item.daysOfWeek.slice() })),
    deliveries: state.deliveries.map((item) => ({ ...item })),
    droppedMemoryIds: state.droppedMemoryIds.slice(),
    lastFollowUpAt: state.lastFollowUpAt,
  };
}

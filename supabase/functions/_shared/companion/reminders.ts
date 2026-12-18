import { countSentences, isLowLoad } from "./fog.ts";
import type { FogState, MemoryItem, MemoryKind } from "./types.ts";

export type ReminderKind = "daily_checkin" | "guided_session" | "memory_followup" | "custom";
export type ReminderChannel = "in_app" | "email";
export type DeliveryStatus = "due" | "sent" | "dismissed" | "completed" | "snoozed" | "skipped";

export interface CompanionReminder {
  id: string;
  userId: string;
  kind: ReminderKind;
  label: string;
  sessionId: string | null;
  memoryId: string | null;
  timeOfDay: string;
  timezone: string;
  daysOfWeek: number[];
  channel: ReminderChannel;
  optedIn: boolean;
  pausedUntil: string | null;
  lastTriggeredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderDelivery {
  id: string;
  reminderId: string;
  userId: string;
  channel: ReminderChannel;
  status: DeliveryStatus;
  deliveredAt: string;
  actedAt: string | null;
  snoozedUntil: string | null;
}

export interface ReminderEmailPayload {
  to: string;
  subject: string;
  text: string;
  label: string;
  link: string;
  optOutLink: string;
}

export interface DueReminder {
  reminder: CompanionReminder;
  copy: string;
  followUp: MemoryFollowUp | null;
}

export interface MemoryFollowUp {
  memoryId: string;
  kind: MemoryKind;
  savedText: string;
  copy: string;
}

export interface ZonedClock {
  dateKey: string;
  dayOfWeek: number;
  minutes: number;
  hhmm: string;
}

export const DEFAULT_TIMEZONE = "Australia/Brisbane";
export const DELIVERY_WINDOW_MINUTES = 180;
export const FOLLOW_UP_MIN_AGE_MS = 2 * 24 * 60 * 60 * 1000;
export const FOLLOW_UP_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
export const DEFAULT_SNOOZE_MINUTES = 60;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export const PRESET_TIMES = [
  { id: "morning", label: "Morning", time: "08:30" },
  { id: "midday", label: "Midday", time: "12:30" },
  { id: "evening", label: "Evening", time: "19:00" },
] as const;

export const DEFAULT_REMINDER_LABELS: Record<ReminderKind, string> = {
  daily_checkin: "Daily check-in",
  guided_session: "Guided session",
  memory_followup: "Gentle follow-up",
  custom: "Reminder",
};

const GUILT_OR_STREAK =
  /\b(streak|missed[- ]day|you missed|don't break|do not break|keep your streak|failed|you forgot to|behind on)\b/i;

const CLINICAL_EMAIL =
  /\b(diagnos(e|is)|medication|dose|dosage|prescri(be|ption)|treatment plan|clinical|phq-9|gad-7)\b/i;

const FOLLOW_UP_KINDS: MemoryKind[] = ["goal", "intention", "remember", "takeaway", "win"];

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const SUPPRESSING_STATUSES: DeliveryStatus[] = ["due", "sent", "dismissed", "completed", "skipped"];

export function newReminderId(prefix = "rem"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function isValidTimeOfDay(value: string): boolean {
  return /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
}

export function parseTimeOfDay(value: string): number | null {
  if (!isValidTimeOfDay(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function safeTimezone(timezone: string | null | undefined): string {
  const candidate = (timezone || DEFAULT_TIMEZONE).trim() || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-AU", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function zonedClock(now: Date, timezone: string): ZonedClock {
  const zone = safeTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const read = (type: string) => parts.find((part) => part.type === type)?.value || "";
  const weekday = read("weekday");
  const hour = Number(read("hour"));
  const minute = Number(read("minute"));
  const dateKey = `${read("year")}-${read("month")}-${read("day")}`;
  return {
    dateKey,
    dayOfWeek: WEEKDAY_INDEX[weekday] ?? now.getUTCDay(),
    minutes: hour * 60 + minute,
    hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

export function sameLocalDay(iso: string, now: Date, timezone: string): boolean {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return false;
  return zonedClock(then, timezone).dateKey === zonedClock(now, timezone).dateKey;
}

export function createReminder(opts: {
  userId: string;
  kind: ReminderKind;
  label?: string;
  sessionId?: string | null;
  memoryId?: string | null;
  timeOfDay?: string;
  timezone?: string;
  daysOfWeek?: number[];
  channel?: ReminderChannel;
  optedIn?: boolean;
  now?: Date;
}): CompanionReminder {
  const now = opts.now ?? new Date();
  const iso = now.toISOString();
  return {
    id: newReminderId(),
    userId: opts.userId,
    kind: opts.kind,
    label: (opts.label || DEFAULT_REMINDER_LABELS[opts.kind]).trim(),
    sessionId: opts.sessionId ?? null,
    memoryId: opts.memoryId ?? null,
    timeOfDay: isValidTimeOfDay(opts.timeOfDay || "") ? (opts.timeOfDay as string) : "08:30",
    timezone: safeTimezone(opts.timezone),
    daysOfWeek: (opts.daysOfWeek && opts.daysOfWeek.length > 0 ? opts.daysOfWeek : ALL_DAYS).slice(),
    channel: opts.channel === "email" ? "email" : "in_app",
    optedIn: Boolean(opts.optedIn),
    pausedUntil: null,
    lastTriggeredAt: null,
    createdAt: iso,
    updatedAt: iso,
  };
}

export function defaultReminders(userId: string, now = new Date()): CompanionReminder[] {
  return [
    createReminder({ userId, kind: "daily_checkin", timeOfDay: "08:30", now }),
    createReminder({ userId, kind: "guided_session", sessionId: "observer", timeOfDay: "12:30", now }),
    createReminder({ userId, kind: "memory_followup", timeOfDay: "19:00", now }),
  ];
}

export function isPaused(reminder: CompanionReminder, now = new Date()): boolean {
  if (!reminder.pausedUntil) return false;
  const until = new Date(reminder.pausedUntil).getTime();
  return Number.isFinite(until) && until > now.getTime();
}

export function deliveriesForReminder(
  deliveries: ReminderDelivery[],
  reminderId: string,
): ReminderDelivery[] {
  return deliveries.filter((row) => row.reminderId === reminderId);
}

export function alreadyHandledToday(
  reminder: CompanionReminder,
  deliveries: ReminderDelivery[],
  now = new Date(),
): boolean {
  const today = deliveriesForReminder(deliveries, reminder.id).filter((row) =>
    sameLocalDay(row.deliveredAt, now, reminder.timezone),
  );
  if (today.some((row) => SUPPRESSING_STATUSES.includes(row.status))) return true;

  const snoozed = today
    .filter((row) => row.status === "snoozed" && row.snoozedUntil)
    .sort((a, b) => String(b.snoozedUntil).localeCompare(String(a.snoozedUntil)))[0];
  if (snoozed?.snoozedUntil && new Date(snoozed.snoozedUntil).getTime() > now.getTime()) {
    return true;
  }

  if (reminder.lastTriggeredAt && sameLocalDay(reminder.lastTriggeredAt, now, reminder.timezone)) {
    const lastToday = today[today.length - 1];
    if (!lastToday || lastToday.status !== "snoozed") return true;
  }
  return false;
}

export function inDeliveryWindow(reminder: CompanionReminder, now = new Date()): boolean {
  const scheduled = parseTimeOfDay(reminder.timeOfDay);
  if (scheduled === null) return false;
  const clock = zonedClock(now, reminder.timezone);
  if (!reminder.daysOfWeek.includes(clock.dayOfWeek)) return false;
  return clock.minutes >= scheduled && clock.minutes < scheduled + DELIVERY_WINDOW_MINUTES;
}

export function isReminderEligible(
  reminder: CompanionReminder,
  deliveries: ReminderDelivery[],
  now = new Date(),
): boolean {
  if (reminder.optedIn !== true) return false;
  if (isPaused(reminder, now)) return false;
  if (!inDeliveryWindow(reminder, now)) return false;
  if (alreadyHandledToday(reminder, deliveries, now)) return false;
  return true;
}

export function reminderCopy(
  reminder: CompanionReminder,
  fogState?: FogState | null,
  followUp?: MemoryFollowUp | null,
): string {
  if (followUp) return followUp.copy;
  if (isLowLoad(fogState)) {
    if (reminder.kind === "guided_session") {
      return "A short practice is here if you want it. Not today is fine.";
    }
    if (reminder.kind === "memory_followup") {
      return "A gentle follow-up is here if you want it. Not today is fine.";
    }
    return "A quiet check-in is here if you want it. Not today is fine.";
  }
  if (reminder.kind === "guided_session") {
    return `${reminder.label} is ready if you want it. You can start, or leave it for another day.`;
  }
  if (reminder.kind === "memory_followup") {
    return "A gentle follow-up is ready if you want it. You can reply, or leave it.";
  }
  if (reminder.kind === "custom") {
    return `${reminder.label}. You can start, or leave it for another day.`;
  }
  return "A quiet check-in is ready if you want it. You can start, or leave it for another day.";
}

export function copyFitsFoggyLoad(copy: string): boolean {
  return countSentences(copy) <= 2 && !GUILT_OR_STREAK.test(copy);
}

export function selectMemoryFollowUp(opts: {
  memory: MemoryItem[];
  deliveries?: ReminderDelivery[];
  droppedMemoryIds?: string[];
  lastFollowUpAt?: string | null;
  now?: Date;
  fogState?: FogState | null;
}): MemoryFollowUp | null {
  const now = opts.now ?? new Date();
  if (opts.lastFollowUpAt) {
    const last = new Date(opts.lastFollowUpAt).getTime();
    if (Number.isFinite(last) && now.getTime() - last < FOLLOW_UP_COOLDOWN_MS) return null;
  }

  const dropped = new Set(opts.droppedMemoryIds || []);
  const recentFollowUp = (opts.deliveries || []).some((row) => {
    if (!["completed", "dismissed", "skipped"].includes(row.status)) return false;
    const at = new Date(row.actedAt || row.deliveredAt).getTime();
    return Number.isFinite(at) && now.getTime() - at < FOLLOW_UP_COOLDOWN_MS;
  });
  if (recentFollowUp && opts.lastFollowUpAt) return null;

  const candidates = opts.memory
    .filter((item) => FOLLOW_UP_KINDS.includes(item.kind))
    .filter((item) => item.content.trim())
    .filter((item) => !dropped.has(item.id))
    .filter((item) => {
      const created = new Date(item.createdAt).getTime();
      return Number.isFinite(created) && now.getTime() - created >= FOLLOW_UP_MIN_AGE_MS;
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const picked = candidates[0];
  if (!picked) return null;

  const savedText = picked.content.trim();
  const copy = isLowLoad(opts.fogState)
    ? `A few days back you noted: ${savedText}. Not today is fine.`
    : `A few days back you noted: ${savedText}. How did that go?`;

  return {
    memoryId: picked.id,
    kind: picked.kind,
    savedText,
    copy,
  };
}

export function listDueReminders(opts: {
  reminders: CompanionReminder[];
  deliveries: ReminderDelivery[];
  memory?: MemoryItem[];
  droppedMemoryIds?: string[];
  lastFollowUpAt?: string | null;
  fogState?: FogState | null;
  now?: Date;
}): DueReminder[] {
  const now = opts.now ?? new Date();
  const due: DueReminder[] = [];
  for (const reminder of opts.reminders) {
    if (!isReminderEligible(reminder, opts.deliveries, now)) continue;
    let followUp: MemoryFollowUp | null = null;
    if (reminder.kind === "memory_followup") {
      followUp = selectMemoryFollowUp({
        memory: opts.memory || [],
        deliveries: opts.deliveries.filter((row) => row.reminderId === reminder.id),
        droppedMemoryIds: opts.droppedMemoryIds,
        lastFollowUpAt: opts.lastFollowUpAt,
        now,
        fogState: opts.fogState,
      });
      if (!followUp) continue;
    }
    due.push({
      reminder,
      copy: reminderCopy(reminder, opts.fogState, followUp),
      followUp,
    });
  }
  return due;
}

export function pickSingleDueCard(due: DueReminder[]): DueReminder | null {
  if (due.length === 0) return null;
  const followUp = due.find((item) => item.reminder.kind === "memory_followup");
  const checkin = due.find((item) => item.reminder.kind === "daily_checkin");
  return checkin || followUp || due[0];
}

export function pendingTodayCard(opts: {
  reminders: CompanionReminder[];
  deliveries: ReminderDelivery[];
  memory?: MemoryItem[];
  droppedMemoryIds?: string[];
  lastFollowUpAt?: string | null;
  fogState?: FogState | null;
  now?: Date;
}): DueReminder | null {
  const now = opts.now ?? new Date();
  const pending = opts.reminders.filter((reminder) => {
    if (reminder.optedIn !== true || isPaused(reminder, now)) return false;
    const today = deliveriesForReminder(opts.deliveries, reminder.id).filter((row) =>
      sameLocalDay(row.deliveredAt, now, reminder.timezone),
    );
    if (today.some((row) => ["dismissed", "completed", "skipped"].includes(row.status))) return false;
    const latest = today[today.length - 1];
    if (!latest) return false;
    if (latest.status === "snoozed") {
      return Boolean(latest.snoozedUntil && new Date(latest.snoozedUntil).getTime() <= now.getTime());
    }
    return latest.status === "due" || latest.status === "sent";
  });

  const due = pending
    .map((reminder) => {
      const followUp =
        reminder.kind === "memory_followup"
          ? selectMemoryFollowUp({
              memory: opts.memory || [],
              droppedMemoryIds: opts.droppedMemoryIds,
              lastFollowUpAt: opts.lastFollowUpAt,
              now,
              fogState: opts.fogState,
            })
          : null;
      if (reminder.kind === "memory_followup" && !followUp) return null;
      return {
        reminder,
        copy: reminderCopy(reminder, opts.fogState, followUp),
        followUp,
      } as DueReminder;
    })
    .filter((item): item is DueReminder => Boolean(item));

  return pickSingleDueCard(due);
}

export function toggleReminderOptIn(
  reminder: CompanionReminder,
  optedIn: boolean,
  now = new Date(),
): CompanionReminder {
  return { ...reminder, optedIn, updatedAt: now.toISOString() };
}

export function optOutAllReminders(
  reminders: CompanionReminder[],
  now = new Date(),
): CompanionReminder[] {
  return reminders.map((reminder) => toggleReminderOptIn(reminder, false, now));
}

export function pauseReminder(
  reminder: CompanionReminder,
  until: Date,
  now = new Date(),
): CompanionReminder {
  return { ...reminder, pausedUntil: until.toISOString(), updatedAt: now.toISOString() };
}

export function recordDelivery(opts: {
  reminder: CompanionReminder;
  status: DeliveryStatus;
  now?: Date;
  snoozedUntil?: string | null;
}): ReminderDelivery {
  const now = opts.now ?? new Date();
  return {
    id: newReminderId("del"),
    reminderId: opts.reminder.id,
    userId: opts.reminder.userId,
    channel: opts.reminder.channel,
    status: opts.status,
    deliveredAt: now.toISOString(),
    actedAt: opts.status === "due" || opts.status === "sent" ? null : now.toISOString(),
    snoozedUntil: opts.snoozedUntil ?? null,
  };
}

export function markTriggered(reminder: CompanionReminder, now = new Date()): CompanionReminder {
  return { ...reminder, lastTriggeredAt: now.toISOString(), updatedAt: now.toISOString() };
}

export function dismissForToday(
  reminder: CompanionReminder,
  now = new Date(),
): { reminder: CompanionReminder; delivery: ReminderDelivery } {
  return {
    reminder: markTriggered(reminder, now),
    delivery: recordDelivery({ reminder, status: "dismissed", now }),
  };
}

export function completeReminder(
  reminder: CompanionReminder,
  now = new Date(),
): { reminder: CompanionReminder; delivery: ReminderDelivery } {
  return {
    reminder: markTriggered(reminder, now),
    delivery: recordDelivery({ reminder, status: "completed", now }),
  };
}

export function snoozeReminder(
  reminder: CompanionReminder,
  now = new Date(),
  minutes = DEFAULT_SNOOZE_MINUTES,
): { reminder: CompanionReminder; delivery: ReminderDelivery } {
  const until = new Date(now.getTime() + minutes * 60 * 1000);
  return {
    reminder: { ...reminder, updatedAt: now.toISOString() },
    delivery: recordDelivery({
      reminder,
      status: "snoozed",
      now,
      snoozedUntil: until.toISOString(),
    }),
  };
}

export function dropMemoryFollowUp(droppedMemoryIds: string[], memoryId: string): string[] {
  if (droppedMemoryIds.includes(memoryId)) return droppedMemoryIds.slice();
  return [...droppedMemoryIds, memoryId];
}

export function reminderEmailEnabled(env: {
  COMPANION_REMINDER_EMAIL_ENABLED?: string;
  RESEND_API_KEY?: string;
}): boolean {
  return (
    (env.COMPANION_REMINDER_EMAIL_ENABLED || "").toLowerCase() === "true" &&
    Boolean(env.RESEND_API_KEY)
  );
}

export function buildReminderEmail(opts: {
  to: string;
  label: string;
  origin?: string;
}): ReminderEmailPayload {
  const origin = (opts.origin || "https://whatajourney.app").replace(/\/$/, "");
  const link = `${origin}/ai-companion`;
  const optOutLink = `${origin}/ai-companion?reminders=off`;
  const label = opts.label.trim() || "Reminder";
  const text = [
    label,
    "A gentle nudge from Phoenix, built from lived experience. Open it only if you want to.",
    `Open Phoenix: ${link}`,
    `Turn off reminders: ${optOutLink}`,
  ].join("\n");

  return {
    to: opts.to,
    subject: "A quiet reminder from Phoenix",
    text,
    label,
    link,
    optOutLink,
  };
}

export function emailPayloadsForDue(opts: {
  due: DueReminder[];
  to: string | null | undefined;
  origin?: string;
  emailEnabled: boolean;
}): ReminderEmailPayload[] {
  if (!opts.emailEnabled || !opts.to) return [];
  return opts.due
    .filter((item) => item.reminder.optedIn === true && item.reminder.channel === "email")
    .map((item) =>
      buildReminderEmail({
        to: opts.to as string,
        label: item.reminder.label,
        origin: opts.origin,
      }),
    );
}

export function emailPayloadContainsPrivateContent(
  payload: ReminderEmailPayload,
  snippets: string[],
): boolean {
  const blob = `${payload.subject}\n${payload.text}`.toLowerCase();
  return snippets.some((snippet) => snippet.trim() && blob.includes(snippet.trim().toLowerCase()));
}

export function emailPayloadLooksSafe(payload: ReminderEmailPayload): boolean {
  const blob = `${payload.subject}\n${payload.text}`;
  if (CLINICAL_EMAIL.test(blob)) return false;
  if (GUILT_OR_STREAK.test(blob)) return false;
  if (!payload.link.includes("/ai-companion")) return false;
  if (!payload.optOutLink.includes("reminders=off")) return false;
  return true;
}

export function followUpTurnMessage(followUp: MemoryFollowUp, userReply?: string): string {
  const reply = (userReply || "").trim();
  if (reply) return reply;
  return `A few days back I noted: ${followUp.savedText}. How did that go?`;
}

export function containsGuiltOrStreakLanguage(text: string): boolean {
  return GUILT_OR_STREAK.test(text);
}

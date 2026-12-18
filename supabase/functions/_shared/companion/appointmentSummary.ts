import type { CheckInRecord, ClinicianLink, FogState, MemoryItem } from "./types.ts";

export const APPOINTMENT_PERIODS = [7, 14, 30] as const;
export type AppointmentPeriodDays = (typeof APPOINTMENT_PERIODS)[number];

export const APPOINTMENT_SUMMARY_DISCLAIMER =
  "Personal recovery notes prepared by the user from lived-experience tracking — not a clinical diagnosis or medical record.";

export const FOG_LABELS: Record<FogState, string> = {
  good: "Good",
  okay: "Okay",
  foggy: "Foggy",
  wiped: "Wiped",
};

export interface AppointmentNoteItem {
  id: string;
  kind: "memory" | "takeaway";
  content: string;
  attribution: string;
}

export interface AppointmentSummaryDraft {
  periodDays: AppointmentPeriodDays;
  title: string;
  checkInCounts: Record<FogState, number>;
  checkInTotal: number;
  notes: AppointmentNoteItem[];
  questions: string[];
}

export interface AppointmentSummary {
  id: string;
  userId: string;
  periodDays: AppointmentPeriodDays;
  title: string;
  summaryMarkdown: string;
  editedByUser: boolean;
  reviewedAt: string | null;
  sharedWithClinicianId: string | null;
  sharedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompileAppointmentSummaryInput {
  userId: string;
  periodDays: AppointmentPeriodDays;
  checkIns: CheckInRecord[];
  memory: MemoryItem[];
  takeaways?: Array<{ id?: string; content: string; createdAt?: string }>;
  questions?: string[];
  excludedNoteIds?: string[];
  now?: Date;
}

const CLINICAL_DRIFT =
  /\b(diagnos(?:e|is|ed)|clinical assessment|treatment plan|you (?:have|likely have)|prescri(?:be|ption)|phq-9|gad-7)\b/i;

export function isAppointmentPeriod(value: unknown): value is AppointmentPeriodDays {
  return value === 7 || value === 14 || value === 30;
}

export function defaultAppointmentTitle(periodDays: AppointmentPeriodDays): string {
  return `Appointment notes — last ${periodDays} days`;
}

export function newAppointmentSummaryId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `appt_${Math.random().toString(36).slice(2, 12)}`;
}

function dateKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function inWindow(date: string, periodDays: AppointmentPeriodDays, now: Date): boolean {
  const end = dateKey(now);
  const startDate = new Date(now);
  startDate.setUTCDate(startDate.getUTCDate() - (periodDays - 1));
  const start = dateKey(startDate);
  return date >= start && date <= end;
}

function emptyCounts(): Record<FogState, number> {
  return { good: 0, okay: 0, foggy: 0, wiped: 0 };
}

export function countCheckIns(
  checkIns: CheckInRecord[],
  periodDays: AppointmentPeriodDays,
  now = new Date(),
): { counts: Record<FogState, number>; total: number } {
  const counts = emptyCounts();
  let total = 0;
  for (const row of checkIns) {
    if (!inWindow(row.date, periodDays, now)) continue;
    if (!FOG_LABELS[row.fogState]) continue;
    counts[row.fogState] += 1;
    total += 1;
  }
  return { counts, total };
}

function ownWords(content: string): string {
  return content.trim().replace(/\s+/g, " ");
}

export function collectAppointmentNotes(opts: {
  memory: MemoryItem[];
  takeaways?: Array<{ id?: string; content: string; createdAt?: string }>;
  periodDays: AppointmentPeriodDays;
  excludedNoteIds?: string[];
  now?: Date;
}): AppointmentNoteItem[] {
  const now = opts.now ?? new Date();
  const excluded = new Set(opts.excludedNoteIds || []);
  const notes: AppointmentNoteItem[] = [];
  const seen = new Set<string>();

  for (const item of opts.memory) {
    if (item.kind === "recap") continue;
    if (!item.content.trim()) continue;
    if (!inWindow(item.createdAt.slice(0, 10), opts.periodDays, now) && item.kind !== "takeaway") {
      continue;
    }
    const id = item.id;
    if (excluded.has(id)) continue;
    const content = ownWords(item.content);
    const key = `${item.kind}:${content.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push({
      id,
      kind: item.kind === "takeaway" ? "takeaway" : "memory",
      content,
      attribution: "Your own words",
    });
  }

  for (const takeaway of opts.takeaways || []) {
    const content = ownWords(takeaway.content || "");
    if (!content) continue;
    const id = takeaway.id || `takeaway_${content.slice(0, 24)}`;
    if (excluded.has(id)) continue;
    const key = `takeaway:${content.toLowerCase()}`;
    if (seen.has(key) || seen.has(`memory:${content.toLowerCase()}`)) continue;
    seen.add(key);
    notes.push({
      id,
      kind: "takeaway",
      content,
      attribution: "Your own words",
    });
  }

  return notes;
}

export function buildAppointmentDraft(input: CompileAppointmentSummaryInput): AppointmentSummaryDraft {
  const now = input.now ?? new Date();
  const periodDays = isAppointmentPeriod(input.periodDays) ? input.periodDays : 14;
  const { counts, total } = countCheckIns(input.checkIns, periodDays, now);
  const notes = collectAppointmentNotes({
    memory: input.memory,
    takeaways: input.takeaways,
    periodDays,
    excludedNoteIds: input.excludedNoteIds,
    now,
  });
  const questions = (input.questions || []).map((item) => item.trim()).filter(Boolean);

  return {
    periodDays,
    title: defaultAppointmentTitle(periodDays),
    checkInCounts: counts,
    checkInTotal: total,
    notes,
    questions,
  };
}

export function renderAppointmentMarkdown(draft: AppointmentSummaryDraft): string {
  const lines: string[] = [
    `# ${draft.title}`,
    "",
    "These are personal notes for your own appointment. They are plain facts from what you saved.",
    "",
    "## How the head has been",
  ];

  if (draft.checkInTotal === 0) {
    lines.push("No check-ins saved in this window.");
  } else {
    lines.push(`Check-ins saved: ${draft.checkInTotal}`);
    (Object.keys(FOG_LABELS) as FogState[]).forEach((state) => {
      lines.push(`- ${FOG_LABELS[state]}: ${draft.checkInCounts[state]} ${draft.checkInCounts[state] === 1 ? "day" : "days"}`);
    });
  }

  lines.push("", "## Saved notes");
  if (draft.notes.length === 0) {
    lines.push("No saved notes in this window.");
  } else {
    for (const note of draft.notes) {
      const label = note.kind === "takeaway" ? "Session takeaway" : "Saved note";
      lines.push(`- ${label} (${note.attribution}): ${note.content}`);
    }
  }

  lines.push("", "## Things to bring up");
  if (draft.questions.length === 0) {
    lines.push("- Add anything you want to ask or mention.");
  } else {
    for (const question of draft.questions) {
      lines.push(`- ${question}`);
    }
  }

  lines.push("", "---", APPOINTMENT_SUMMARY_DISCLAIMER);
  return lines.join("\n");
}

export function compileAppointmentSummary(input: CompileAppointmentSummaryInput): {
  draft: AppointmentSummaryDraft;
  summary: AppointmentSummary;
} {
  const now = input.now ?? new Date();
  const draft = buildAppointmentDraft(input);
  const iso = now.toISOString();
  return {
    draft,
    summary: {
      id: newAppointmentSummaryId(),
      userId: input.userId,
      periodDays: draft.periodDays,
      title: draft.title,
      summaryMarkdown: renderAppointmentMarkdown(draft),
      editedByUser: false,
      reviewedAt: null,
      sharedWithClinicianId: null,
      sharedAt: null,
      revokedAt: null,
      createdAt: iso,
      updatedAt: iso,
    },
  };
}

export function summaryLooksNonClinical(markdown: string): boolean {
  const withoutDisclaimer = markdown.replace(APPOINTMENT_SUMMARY_DISCLAIMER, "");
  return !CLINICAL_DRIFT.test(withoutDisclaimer);
}

export function summaryContainsDisclaimer(markdown: string): boolean {
  return markdown.includes(APPOINTMENT_SUMMARY_DISCLAIMER);
}

export function editAppointmentSummary(
  summary: AppointmentSummary,
  markdown: string,
  now = new Date(),
): AppointmentSummary {
  const nextMarkdown = markdown.trim() ? markdown : summary.summaryMarkdown;
  const withDisclaimer = summaryContainsDisclaimer(nextMarkdown)
    ? nextMarkdown
    : `${nextMarkdown.trim()}\n\n---\n${APPOINTMENT_SUMMARY_DISCLAIMER}`;
  return {
    ...summary,
    summaryMarkdown: withDisclaimer,
    editedByUser: true,
    reviewedAt: null,
    updatedAt: now.toISOString(),
  };
}

export function ensureDisclaimerAtEnd(markdown: string): string {
  const stripped = markdown.replace(APPOINTMENT_SUMMARY_DISCLAIMER, "").replace(/\n---\s*$/g, "").trim();
  return `${stripped}\n\n---\n${APPOINTMENT_SUMMARY_DISCLAIMER}`;
}

export function confirmAppointmentReview(
  summary: AppointmentSummary,
  now = new Date(),
): AppointmentSummary {
  return {
    ...summary,
    summaryMarkdown: ensureDisclaimerAtEnd(summary.summaryMarkdown),
    reviewedAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export function isVerifiedShareTarget(clinician: ClinicianLink | null | undefined): boolean {
  return Boolean(clinician?.clinicianId && clinician.verified && clinician.linked);
}

export function shareAppointmentSummary(opts: {
  summary: AppointmentSummary;
  clinician: ClinicianLink | null | undefined;
  now?: Date;
}): { ok: true; summary: AppointmentSummary } | { ok: false; reason: string; summary: AppointmentSummary } {
  const now = opts.now ?? new Date();
  if (!opts.summary.reviewedAt) {
    return {
      ok: false,
      reason: "Review the notes before sharing.",
      summary: opts.summary,
    };
  }
  if (!isVerifiedShareTarget(opts.clinician)) {
    return {
      ok: false,
      reason: "Only a verified linked clinician can receive these notes.",
      summary: opts.summary,
    };
  }
  return {
    ok: true,
    summary: {
      ...opts.summary,
      sharedWithClinicianId: opts.clinician!.clinicianId,
      sharedAt: now.toISOString(),
      revokedAt: null,
      updatedAt: now.toISOString(),
    },
  };
}

export function revokeAppointmentSummary(
  summary: AppointmentSummary,
  now = new Date(),
): AppointmentSummary {
  return {
    ...summary,
    revokedAt: now.toISOString(),
    reviewedAt: null,
    updatedAt: now.toISOString(),
  };
}

export function canClinicianReadSummary(
  summary: AppointmentSummary,
  clinician: ClinicianLink | null | undefined,
): boolean {
  if (!isVerifiedShareTarget(clinician)) return false;
  if (summary.sharedWithClinicianId !== clinician!.clinicianId) return false;
  if (!summary.reviewedAt || !summary.sharedAt) return false;
  if (summary.revokedAt) return false;
  return true;
}

export function summaryToPlainText(markdown: string): string {
  return markdown
    .replace(/^#+\s+/gm, "")
    .replace(/\*\*/g, "")
    .trim();
}

export function appointmentDownloadName(periodDays: AppointmentPeriodDays, now = new Date()): string {
  return `phoenix-appointment-notes-${periodDays}d-${now.toISOString().slice(0, 10)}.md`;
}

export function removeNoteFromDraft(
  draft: AppointmentSummaryDraft,
  noteId: string,
): AppointmentSummaryDraft {
  return {
    ...draft,
    notes: draft.notes.filter((note) => note.id !== noteId),
  };
}

export function updateDraftNote(
  draft: AppointmentSummaryDraft,
  noteId: string,
  content: string,
): AppointmentSummaryDraft {
  return {
    ...draft,
    notes: draft.notes.map((note) =>
      note.id === noteId ? { ...note, content: ownWords(content) } : note,
    ),
  };
}

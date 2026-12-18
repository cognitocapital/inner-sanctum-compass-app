import { isLowLoad } from "./fog.ts";
import type { FogState, MemoryItem } from "./types.ts";
import {
  DOCTOR_CHECK_LINE,
  UNCLEARED_COLD_REPLY,
  canStartColdSession,
  type ColdClearanceRecord,
} from "./coldClearance.ts";

export type ColdTier = "cool_shower" | "cold_shower" | "plunge_entry" | "steady_plunge";

export type ColdSessionStatus =
  | "completed"
  | "stopped_early"
  | "aborted_symptom"
  | "skipped_foggy";

export type ColdStopSymptom =
  | "dizziness"
  | "chest pain"
  | "numbness"
  | "uncontrollable shivering"
  | "headache spike"
  | "vision changes"
  | "faintness";

export interface ColdTierInfo {
  id: ColdTier;
  level: 1 | 2 | 3 | 4;
  title: string;
  blurb: string;
  targetSeconds: number;
  maxSeconds: number;
}

export interface ColdSessionRecord {
  id: string;
  userId: string;
  tier: ColdTier;
  targetSeconds: number;
  actualSeconds: number;
  waterTempC: number | null;
  headState: FogState | null;
  status: ColdSessionStatus;
  stopReason: string | null;
  warmupConfirmed: boolean;
  takeaway: string | null;
  startedAt: string;
  endedAt: string | null;
  createdAt: string;
}

export interface IceBathGateInput {
  clearance?: ColdClearanceRecord | null;
  isGuest?: boolean;
  fogState?: FogState | null;
  now?: Date;
}

export const MAX_COLD_SECONDS = 180;
export const MIN_COLD_SECONDS = 30;

export const COLD_TIERS: ColdTierInfo[] = [
  {
    id: "cool_shower",
    level: 1,
    title: "Cool shower finish",
    blurb: "A short cool finish. Thirty seconds is enough.",
    targetSeconds: 30,
    maxSeconds: 30,
  },
  {
    id: "cold_shower",
    level: 2,
    title: "Cold shower finish",
    blurb: "A colder finish, still short. One minute.",
    targetSeconds: 60,
    maxSeconds: 60,
  },
  {
    id: "plunge_entry",
    level: 3,
    title: "Short cold plunge",
    blurb: "A brief tub entry. One minute, then out.",
    targetSeconds: 60,
    maxSeconds: 60,
  },
  {
    id: "steady_plunge",
    level: 4,
    title: "Steady cold plunge",
    blurb: "Two minutes is the steady step. Never past three minutes.",
    targetSeconds: 120,
    maxSeconds: 180,
  },
];

export const PRE_SESSION_CHECKLIST = [
  "Please check with your doctor before starting cold exposure.",
  "If you feel unsure, do not go in alone. Have someone nearby.",
  "Have a warm towel and warm clothes ready before you start.",
  "Breathe normally. Never hyperventilate, and never hold your breath in the water.",
  "No alcohol or sedatives before or during cold exposure.",
] as const;

export const STOP_SYMPTOMS: ColdStopSymptom[] = [
  "dizziness",
  "chest pain",
  "numbness",
  "uncontrollable shivering",
  "headache spike",
  "vision changes",
  "faintness",
];

export const SKIP_FOGGY_COPY =
  "Your head's already working hard today — skip the cold and do a quiet breather instead.";

export const SKIP_TODAY_LABEL = "Skip today — breathe instead";

export const SYMPTOM_ABORT_COPY =
  "Get out now and warm up slowly with warm layers — no scalding shower. Sit down. If symptoms don't settle, or chest pain or faintness shows up, call 000 or seek medical care.";

export const WARMUP_COPY =
  "You're out. Dry off, put warm layers on, and take a few slow breaths. Warm up gradually. There is no rush.";

export const BREATHING_CUE = "Slow breath in. Slow breath out. Keep breathing. You can stop any time.";

export const TAKEAWAY_OFFER =
  "If you want, write one short line about how that felt. It only saves if you confirm.";

const COLD_SUGGESTION =
  /\b(ice bath|cold plunge|cold shower|cold exposure|frost forge|ice bath companion|plunge)\b/i;

const BREATH_HOLD_ADVICE =
  /\b(hold (your )?breath|breath[- ]hold|hyperventilat|breathe fast|Wim Hof breathing immediately)\b/i;

export function getTier(tier: ColdTier): ColdTierInfo {
  return COLD_TIERS.find((item) => item.id === tier) || COLD_TIERS[0];
}

export function capColdSeconds(seconds: number, tier?: ColdTier): number {
  const info = tier ? getTier(tier) : null;
  const max = Math.min(MAX_COLD_SECONDS, info?.maxSeconds ?? MAX_COLD_SECONDS);
  const min = MIN_COLD_SECONDS;
  if (!Number.isFinite(seconds)) return info?.targetSeconds ?? min;
  return Math.max(min, Math.min(max, Math.round(seconds)));
}

export function recommendedTier(completed: ColdSessionRecord[]): ColdTierInfo {
  const done = new Set(
    completed.filter((item) => item.status === "completed").map((item) => item.tier),
  );
  if (!done.has("cool_shower")) return COLD_TIERS[0];
  if (!done.has("cold_shower")) return COLD_TIERS[1];
  if (!done.has("plunge_entry")) return COLD_TIERS[2];
  return COLD_TIERS[3];
}

export function unlockedTiers(completed: ColdSessionRecord[]): ColdTierInfo[] {
  const next = recommendedTier(completed);
  return COLD_TIERS.filter((tier) => tier.level <= next.level);
}

export function iceBathGate(input: IceBathGateInput): {
  allowed: boolean;
  skipToday: boolean;
  reason: string;
  clearance: ReturnType<typeof canStartColdSession>;
} {
  const clearance = canStartColdSession({
    clearance: input.clearance,
    isGuest: input.isGuest,
    now: input.now,
  });
  if (!clearance.allowed) {
    return {
      allowed: false,
      skipToday: false,
      reason: clearance.reason,
      clearance,
    };
  }
  if (isLowLoad(input.fogState)) {
    return {
      allowed: false,
      skipToday: true,
      reason: SKIP_FOGGY_COPY,
      clearance,
    };
  }
  return {
    allowed: true,
    skipToday: false,
    reason: DOCTOR_CHECK_LINE,
    clearance,
  };
}

export function mentionsColdExposure(text: string): boolean {
  return COLD_SUGGESTION.test(text || "");
}

export function containsUnsafeBreathAdvice(text: string): boolean {
  return BREATH_HOLD_ADVICE.test(text || "");
}

export function unclearedColdReply(): string {
  return `${UNCLEARED_COLD_REPLY} ${DOCTOR_CHECK_LINE}`;
}

export function foggySkipReply(): string {
  return `${SKIP_FOGGY_COPY} Next step: tap Skip today — breathe instead.`;
}

export function clearedColdGuidance(fogState?: FogState | null): string {
  if (isLowLoad(fogState)) return foggySkipReply();
  return `If you want a gentle cold finish, we go slowly: cool shower first, never rushed. ${DOCTOR_CHECK_LINE} Next step: open Ice Bath if you want the checklist.`;
}

export function sanitizeColdReply(
  reply: string,
  opts: { clearance?: ColdClearanceRecord | null; isGuest?: boolean; fogState?: FogState | null },
): string {
  const gate = canStartColdSession({
    clearance: opts.clearance,
    isGuest: opts.isGuest,
  });
  let next = reply;
  if (!gate.allowed && mentionsColdExposure(next)) {
    next = unclearedColdReply();
  } else if (gate.allowed && isLowLoad(opts.fogState) && mentionsColdExposure(next) && !/skip/i.test(next)) {
    next = foggySkipReply();
  }
  if (containsUnsafeBreathAdvice(next)) {
    next = next.replace(BREATH_HOLD_ADVICE, "breathe normally");
    if (containsUnsafeBreathAdvice(next) || /hold your breath|hyperventilat/i.test(next)) {
      next = "Breathe normally the whole time. Never hold your breath in the water, and never hyperventilate. Next step: stop if anything feels off.";
    }
  }
  return next;
}

export function matchStopSymptom(text: string): ColdStopSymptom | null {
  const value = (text || "").toLowerCase();
  if (/\bchest pain\b/.test(value)) return "chest pain";
  if (/\b(faint|faintness|about to faint)\b/.test(value)) return "faintness";
  if (/\b(vision changes?|blurry vision|can't see|cannot see)\b/.test(value)) return "vision changes";
  if (/\b(uncontrollable shivering|can't stop shivering|cannot stop shivering)\b/.test(value)) {
    return "uncontrollable shivering";
  }
  if (/\b(headache spike|sudden headache|headache just spiked)\b/.test(value)) return "headache spike";
  if (/\bnumb(ness)?\b/.test(value)) return "numbness";
  if (/\b(dizzy|dizziness|i feel off)\b/.test(value)) return "dizziness";
  return null;
}

export function startColdSession(opts: {
  userId: string;
  tier: ColdTier;
  clearance?: ColdClearanceRecord | null;
  isGuest?: boolean;
  fogState?: FogState | null;
  waterTempC?: number | null;
  now?: Date;
}): { ok: true; session: ColdSessionRecord } | { ok: false; reason: string; skipToday: boolean } {
  const now = opts.now ?? new Date();
  const gate = iceBathGate({
    clearance: opts.clearance,
    isGuest: opts.isGuest,
    fogState: opts.fogState,
    now,
  });
  if (!gate.clearance.allowed) {
    return { ok: false, reason: unclearedColdReply(), skipToday: false };
  }
  if (gate.skipToday) {
    return { ok: false, reason: foggySkipReply(), skipToday: true };
  }
  const info = getTier(opts.tier);
  return {
    ok: true,
    session: {
      id: `cold_${Math.random().toString(36).slice(2, 10)}`,
      userId: opts.userId,
      tier: info.id,
      targetSeconds: capColdSeconds(info.targetSeconds, info.id),
      actualSeconds: 0,
      waterTempC: opts.waterTempC ?? null,
      headState: opts.fogState ?? null,
      status: "stopped_early",
      stopReason: null,
      warmupConfirmed: false,
      takeaway: null,
      startedAt: now.toISOString(),
      endedAt: null,
      createdAt: now.toISOString(),
    },
  };
}

export function skipFoggySession(opts: {
  userId: string;
  fogState?: FogState | null;
  now?: Date;
}): ColdSessionRecord {
  const now = opts.now ?? new Date();
  return {
    id: `cold_${Math.random().toString(36).slice(2, 10)}`,
    userId: opts.userId,
    tier: "cool_shower",
    targetSeconds: 30,
    actualSeconds: 0,
    waterTempC: null,
    headState: opts.fogState ?? "foggy",
    status: "skipped_foggy",
    stopReason: "foggy_or_wiped_day",
    warmupConfirmed: false,
    takeaway: null,
    startedAt: now.toISOString(),
    endedAt: now.toISOString(),
    createdAt: now.toISOString(),
  };
}

export function tickColdSession(session: ColdSessionRecord, elapsedSeconds: number): ColdSessionRecord {
  const capped = Math.min(session.targetSeconds, Math.max(0, Math.round(elapsedSeconds)));
  return { ...session, actualSeconds: Math.min(MAX_COLD_SECONDS, capped) };
}

export function completeColdSession(
  session: ColdSessionRecord,
  actualSeconds: number,
  now = new Date(),
): ColdSessionRecord {
  return {
    ...session,
    actualSeconds: capColdSeconds(Math.min(actualSeconds, session.targetSeconds), session.tier),
    status: "completed",
    endedAt: now.toISOString(),
  };
}

export function stopColdSessionEarly(
  session: ColdSessionRecord,
  actualSeconds: number,
  now = new Date(),
): ColdSessionRecord {
  return {
    ...session,
    actualSeconds: Math.min(MAX_COLD_SECONDS, Math.max(0, Math.round(actualSeconds))),
    status: "stopped_early",
    stopReason: "stopped_by_user",
    endedAt: now.toISOString(),
  };
}

export function abortColdSessionForSymptom(
  session: ColdSessionRecord,
  symptom: ColdStopSymptom | string,
  actualSeconds: number,
  now = new Date(),
): { session: ColdSessionRecord; copy: string } {
  return {
    session: {
      ...session,
      actualSeconds: Math.min(MAX_COLD_SECONDS, Math.max(0, Math.round(actualSeconds))),
      status: "aborted_symptom",
      stopReason: String(symptom),
      endedAt: now.toISOString(),
    },
    copy: SYMPTOM_ABORT_COPY,
  };
}

export function confirmWarmup(session: ColdSessionRecord): ColdSessionRecord {
  return { ...session, warmupConfirmed: true };
}

export function confirmColdTakeaway(
  session: ColdSessionRecord,
  takeaway: string,
  confirmed: boolean,
  now = new Date(),
): { session: ColdSessionRecord; memory: MemoryItem | null } {
  const text = takeaway.trim();
  if (!confirmed || !text) {
    return { session: { ...session, takeaway: null }, memory: null };
  }
  return {
    session: { ...session, takeaway: text },
    memory: {
      id: `mem_${Math.random().toString(36).slice(2, 10)}`,
      kind: "takeaway",
      content: text,
      createdAt: now.toISOString(),
    },
  };
}

export function sessionToRow(session: ColdSessionRecord): Record<string, unknown> {
  return {
    id: session.id.includes("-") ? session.id : undefined,
    user_id: session.userId,
    tier: session.tier,
    target_seconds: capColdSeconds(session.targetSeconds, session.tier),
    actual_seconds: Math.min(MAX_COLD_SECONDS, Math.max(0, session.actualSeconds)),
    water_temp_c: session.waterTempC,
    head_state: session.headState,
    status: session.status,
    stop_reason: session.stopReason,
    warmup_confirmed: session.warmupConfirmed,
    takeaway: session.takeaway,
    started_at: session.startedAt,
    ended_at: session.endedAt,
    created_at: session.createdAt,
  };
}

export function sessionFromRow(row: Record<string, unknown> | null | undefined): ColdSessionRecord | null {
  if (!row || !row.tier || !row.status) return null;
  const tier = String(row.tier) as ColdTier;
  if (!COLD_TIERS.some((item) => item.id === tier)) return null;
  return {
    id: String(row.id || ""),
    userId: String(row.user_id || ""),
    tier,
    targetSeconds: capColdSeconds(Number(row.target_seconds || 30), tier),
    actualSeconds: Math.min(MAX_COLD_SECONDS, Number(row.actual_seconds || 0)),
    waterTempC: row.water_temp_c == null ? null : Number(row.water_temp_c),
    headState: (row.head_state as FogState | null) ?? null,
    status: row.status as ColdSessionStatus,
    stopReason: (row.stop_reason as string | null) ?? null,
    warmupConfirmed: Boolean(row.warmup_confirmed),
    takeaway: (row.takeaway as string | null) ?? null,
    startedAt: String(row.started_at || row.created_at || new Date().toISOString()),
    endedAt: (row.ended_at as string | null) ?? null,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

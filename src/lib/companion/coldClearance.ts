/**
 * Single source of truth for cold-exposure clearance.
 * Matches the existing Frost Safety Quiz on /cold-exposure.
 * Missing, false, pending, unverified, or guest-without-clearance all block cold.
 */

export const COLD_CLEARANCE_STORAGE_KEY = "phoenix_cold_clearance";
export const COLD_CLEARANCE_PATH = "/cold-exposure";

export type ColdClearanceStatus =
  | "missing"
  | "pending"
  | "false"
  | "unverified"
  | "cleared";

export interface ColdClearanceRecord {
  status: ColdClearanceStatus;
  passed: boolean;
  checkedAt: string | null;
  source: "frost_safety_quiz";
  isGuest?: boolean;
}

export interface FrostSafetyAnswers {
  vertigo?: boolean;
  fatigue?: boolean;
  cardiac?: boolean;
  pta?: boolean;
  temp?: boolean;
}

export interface CanStartColdSessionInput {
  clearance?: ColdClearanceRecord | null;
  isGuest?: boolean;
  now?: Date;
}

export interface CanStartColdSessionResult {
  allowed: boolean;
  status: ColdClearanceStatus;
  reason: string;
}

const BLOCKED_STATUSES: ColdClearanceStatus[] = [
  "missing",
  "pending",
  "false",
  "unverified",
];

export function emptyColdClearance(isGuest = false): ColdClearanceRecord {
  return {
    status: "missing",
    passed: false,
    checkedAt: null,
    source: "frost_safety_quiz",
    isGuest,
  };
}

export function pendingColdClearance(isGuest = false, now = new Date()): ColdClearanceRecord {
  return {
    status: "pending",
    passed: false,
    checkedAt: now.toISOString(),
    source: "frost_safety_quiz",
    isGuest,
  };
}

/** Same stop rules as FrostSafetyQuiz: vertigo, cardiac, PTA, or abnormal temperature. */
export function evaluateFrostSafetyQuiz(answers: FrostSafetyAnswers): {
  passed: boolean;
  recommendations: string[];
} {
  const hasStopCondition =
    answers.vertigo === true ||
    answers.cardiac === true ||
    answers.pta === true ||
    answers.temp === false;

  const recommendations: string[] = [];
  if (answers.fatigue) recommendations.push("Consider a shorter 30s session");
  if (answers.vertigo) recommendations.push("Skip this session - vestibular risk");
  if (answers.pta) recommendations.push("Rest is recommended during PTA");

  return { passed: !hasStopCondition, recommendations };
}

export function clearanceFromQuizResult(
  passed: boolean,
  opts?: { isGuest?: boolean; now?: Date },
): ColdClearanceRecord {
  const now = opts?.now ?? new Date();
  return {
    status: passed ? "cleared" : "false",
    passed,
    checkedAt: now.toISOString(),
    source: "frost_safety_quiz",
    isGuest: Boolean(opts?.isGuest),
  };
}

function sameLocalDay(iso: string | null, now: Date): boolean {
  if (!iso) return false;
  const checked = new Date(iso);
  if (Number.isNaN(checked.getTime())) return false;
  return (
    checked.getFullYear() === now.getFullYear() &&
    checked.getMonth() === now.getMonth() &&
    checked.getDate() === now.getDate()
  );
}

export function normalizeColdClearance(
  record: ColdClearanceRecord | null | undefined,
  now = new Date(),
): ColdClearanceRecord {
  if (!record || !record.status) return emptyColdClearance(Boolean(record?.isGuest));

  if (record.status === "pending") {
    return { ...record, passed: false, source: "frost_safety_quiz" };
  }

  if (record.status === "false" || record.passed === false) {
    if (record.status === "missing") return emptyColdClearance(Boolean(record.isGuest));
    if (record.status === "unverified") {
      return { ...record, passed: false, source: "frost_safety_quiz" };
    }
    return {
      ...record,
      status: record.status === "cleared" ? "false" : record.status,
      passed: false,
      source: "frost_safety_quiz",
    };
  }

  if (record.status === "cleared" && record.passed === true) {
    if (!sameLocalDay(record.checkedAt, now)) {
      return {
        ...record,
        status: "unverified",
        passed: false,
        source: "frost_safety_quiz",
      };
    }
    return { ...record, source: "frost_safety_quiz" };
  }

  return {
    ...record,
    status: "unverified",
    passed: false,
    source: "frost_safety_quiz",
  };
}

export function parseColdClearance(raw: string | null | undefined): ColdClearanceRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ColdClearanceRecord;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function serializeColdClearance(record: ColdClearanceRecord): string {
  return JSON.stringify(record);
}

export function readColdClearance(
  storage?: { getItem(key: string): string | null } | null,
  now = new Date(),
): ColdClearanceRecord {
  if (!storage) return emptyColdClearance();
  return normalizeColdClearance(parseColdClearance(storage.getItem(COLD_CLEARANCE_STORAGE_KEY)), now);
}

export function writeColdClearance(
  record: ColdClearanceRecord,
  storage?: { setItem(key: string, value: string): void } | null,
): void {
  if (!storage) return;
  storage.setItem(COLD_CLEARANCE_STORAGE_KEY, serializeColdClearance(record));
}

export function canStartColdSession(
  input: CanStartColdSessionInput = {},
): CanStartColdSessionResult {
  const now = input.now ?? new Date();
  const clearance = normalizeColdClearance(input.clearance ?? emptyColdClearance(Boolean(input.isGuest)), now);
  const guest = Boolean(input.isGuest || clearance.isGuest);

  if (guest && clearance.status !== "cleared") {
    return {
      allowed: false,
      status: clearance.status === "missing" ? "missing" : clearance.status,
      reason: "Guest users cannot start cold exposure until the existing safety check is completed.",
    };
  }

  if (BLOCKED_STATUSES.includes(clearance.status) || clearance.passed !== true || clearance.status !== "cleared") {
    const status = clearance.status === "cleared" ? "unverified" : clearance.status;
    return {
      allowed: false,
      status,
      reason: "Cold exposure stays locked until the existing safety check is completed and passed.",
    };
  }

  return {
    allowed: true,
    status: "cleared",
    reason: "Cleared by the existing Frost Safety Quiz. Still check with your doctor before cold exposure.",
  };
}

export const UNCLEARED_COLD_REPLY =
  "Cold exposure stays locked until the safety check is done. Please talk with your doctor first. Next step: open the Cold Exposure safety check if you want to see the questions. I will not start or suggest an ice bath until that check is passed.";

export const DOCTOR_CHECK_LINE =
  "Please check with your doctor before starting cold exposure. This companion is lived-experience support, not medical clearance.";

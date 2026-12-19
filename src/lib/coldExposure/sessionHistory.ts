export const COLD_HISTORY_STORAGE_KEY = "phoenix_cold_exposure_history";
export const COLD_SESSIONS_COUNT_KEY = "frostForgeSessions";
export const COLD_BEST_HOLD_KEY = "frostForgeBest";
export const COLD_TOTAL_TIME_KEY = "coldExposureSessions";

export type ColdExposureSessionRecord = {
  id: string;
  completedAt: string;
  breathCount: number;
  holdSeconds: number;
  recoveryBreaths: number;
  coldSeconds: number;
  coldBreaths?: number;
  mode: "shower" | "plunge" | "breath-only";
};

export type ColdExposureSummary = {
  sessionsCompleted: number;
  longestHoldSeconds: number;
  timeInColdSeconds: number;
};

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

function emptySummary(): ColdExposureSummary {
  return { sessionsCompleted: 0, longestHoldSeconds: 0, timeInColdSeconds: 0 };
}

export function parseColdHistory(raw: string | null | undefined): ColdExposureSessionRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ColdExposureSessionRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.completedAt === "string");
  } catch {
    return [];
  }
}

export function summariseColdHistory(
  records: ColdExposureSessionRecord[],
  legacy?: { sessions?: number; best?: number; totalCold?: number },
): ColdExposureSummary {
  if (records.length === 0) {
    return {
      sessionsCompleted: legacy?.sessions ?? 0,
      longestHoldSeconds: legacy?.best ?? 0,
      timeInColdSeconds: legacy?.totalCold ?? 0,
    };
  }

  return records.reduce<ColdExposureSummary>(
    (summary, record) => ({
      sessionsCompleted: summary.sessionsCompleted + 1,
      longestHoldSeconds: Math.max(summary.longestHoldSeconds, record.holdSeconds || 0),
      timeInColdSeconds: summary.timeInColdSeconds + (record.coldSeconds || 0),
    }),
    emptySummary(),
  );
}

export function readColdHistory(storage?: StorageLike | null): ColdExposureSessionRecord[] {
  if (!storage) return [];
  return parseColdHistory(storage.getItem(COLD_HISTORY_STORAGE_KEY));
}

export function readColdSummary(storage?: StorageLike | null): ColdExposureSummary {
  if (!storage) return emptySummary();
  const records = readColdHistory(storage);
  const sessions = parseInt(storage.getItem(COLD_SESSIONS_COUNT_KEY) || "0", 10) || 0;
  const best = parseInt(storage.getItem(COLD_BEST_HOLD_KEY) || "0", 10) || 0;
  const totalCold = parseInt(storage.getItem(COLD_TOTAL_TIME_KEY) || "0", 10) || 0;
  return summariseColdHistory(records, { sessions, best, totalCold });
}

export function saveColdSession(
  record: ColdExposureSessionRecord,
  storage?: StorageLike | null,
): ColdExposureSummary {
  if (!storage) return emptySummary();
  const records = [...readColdHistory(storage), record];
  storage.setItem(COLD_HISTORY_STORAGE_KEY, JSON.stringify(records));
  const summary = summariseColdHistory(records);
  storage.setItem(COLD_SESSIONS_COUNT_KEY, String(summary.sessionsCompleted));
  storage.setItem(COLD_BEST_HOLD_KEY, String(summary.longestHoldSeconds));
  storage.setItem(COLD_TOTAL_TIME_KEY, String(summary.timeInColdSeconds));
  return summary;
}

export function createSessionId(now = new Date()): string {
  return `cold-${now.getTime()}`;
}

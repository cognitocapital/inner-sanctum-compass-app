import type { FogState } from "@/lib/companion/types";

/** Same key the companion uses, so Today and Phoenix share one check-in. */
export const TODAY_CHECKIN_STORAGE_KEY = "phoenix_companion_checkin";
export const TODAY_CHECKIN_PROMPT = "How's the head today?";

export const TODAY_FOG_OPTIONS: { id: FogState; label: string }[] = [
  { id: "good", label: "Good" },
  { id: "okay", label: "Okay" },
  { id: "foggy", label: "Foggy" },
  { id: "wiped", label: "Wiped" },
];

export interface TodayCheckInRecord {
  date: string;
  fogState: FogState | null;
}

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function todayDateStamp(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function parseTodayCheckIn(raw: string | null | undefined): TodayCheckInRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as TodayCheckInRecord;
    if (!parsed || typeof parsed !== "object" || !parsed.date) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readTodayCheckIn(
  storage?: StorageLike | null,
  now = new Date(),
): TodayCheckInRecord | null {
  if (!storage) return null;
  const parsed = parseTodayCheckIn(storage.getItem(TODAY_CHECKIN_STORAGE_KEY));
  if (!parsed || parsed.date !== todayDateStamp(now)) return null;
  return parsed;
}

export function saveTodayCheckIn(
  fogState: FogState | null,
  storage?: StorageLike | null,
  now = new Date(),
): TodayCheckInRecord {
  const record: TodayCheckInRecord = {
    date: todayDateStamp(now),
    fogState,
  };
  storage?.setItem(TODAY_CHECKIN_STORAGE_KEY, JSON.stringify(record));
  return record;
}

export function foggyNextStepCopy(fogState: FogState | null): string {
  if (fogState === "foggy" || fogState === "wiped") {
    return "Fog happens. Rest is allowed. Next step: one quiet breath.";
  }
  return "Thanks for checking in. One small step is enough.";
}

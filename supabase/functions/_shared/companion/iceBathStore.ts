import type { ColdSessionRecord } from "./iceBath.ts";

export const ICE_BATH_STORAGE_KEY = "phoenix_cold_sessions";

export interface IceBathStore {
  load(): Promise<ColdSessionRecord[]>;
  save(sessions: ColdSessionRecord[]): Promise<void>;
  clear(): Promise<void>;
}

export function createMemoryIceBathStore(
  initial: ColdSessionRecord[] = [],
): IceBathStore {
  let current = [...initial];
  return {
    async load() {
      return [...current];
    },
    async save(sessions) {
      current = [...sessions];
    },
    async clear() {
      current = [];
    },
  };
}

export function createFallbackIceBathStore(
  primary: IceBathStore,
  fallback: IceBathStore,
): IceBathStore {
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
    async save(sessions) {
      try {
        await primary.save(sessions);
      } catch {
        /* keep going with fallback */
      }
      await fallback.save(sessions);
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

export function serializeColdSessions(sessions: ColdSessionRecord[]): string {
  return JSON.stringify(sessions);
}

export function parseColdSessions(raw: string | null | undefined): ColdSessionRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ColdSessionRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && item.tier && item.status);
  } catch {
    return [];
  }
}

export function isMissingRelationError(error: unknown): boolean {
  const message =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
  return /relation .* does not exist|could not find the table|schema cache/i.test(message);
}

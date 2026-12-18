import type { GuidedSessionState } from "./guidedSessions.ts";

export const GUIDED_SESSION_STORAGE_KEY = "phoenix_guided_session";

export interface GuidedSessionStore {
  load(): Promise<GuidedSessionState | null>;
  save(state: GuidedSessionState): Promise<void>;
  clear(): Promise<void>;
}

export function createMemorySessionStore(
  initial: GuidedSessionState | null = null,
): GuidedSessionStore {
  let current = initial;
  return {
    async load() {
      return current;
    },
    async save(state) {
      current = state;
    },
    async clear() {
      current = null;
    },
  };
}

export function createFallbackSessionStore(
  primary: GuidedSessionStore,
  fallback: GuidedSessionStore,
): GuidedSessionStore {
  return {
    async load() {
      try {
        const value = await primary.load();
        if (value) return value;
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

export function serializeSession(state: GuidedSessionState): string {
  return JSON.stringify(state);
}

export function parseSession(raw: string | null | undefined): GuidedSessionState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as GuidedSessionState;
    if (!parsed?.sessionType || !parsed.status) return null;
    return parsed;
  } catch {
    return null;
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

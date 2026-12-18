/** Single home for Phoenix. Old /dashboard URLs resolve here. */
export const HOME_PATH = "/today";
export const ARCHIVE_PATH = "/phoenix-path";
export const GUEST_STORAGE_KEY = "phoenix_guest_mode";

const HOME_ALIASES = new Set(["/", "/auth", "/dashboard", "/today"]);

export function resolvePostAuthPath(from?: string | null): string {
  if (!from || HOME_ALIASES.has(from)) return HOME_PATH;
  return from;
}

export function persistGuestFlag(
  storage: { setItem(key: string, value: string): void; removeItem(key: string): void } | null | undefined,
  isGuest: boolean,
): void {
  if (!storage) return;
  if (isGuest) storage.setItem(GUEST_STORAGE_KEY, "1");
  else storage.removeItem(GUEST_STORAGE_KEY);
}

export function readGuestFlag(
  storage: { getItem(key: string): string | null } | null | undefined,
): boolean {
  if (!storage) return false;
  return storage.getItem(GUEST_STORAGE_KEY) === "1";
}

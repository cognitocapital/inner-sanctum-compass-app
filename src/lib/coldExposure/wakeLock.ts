type WakeLockSentinelLike = {
  release: () => Promise<void>;
};

let sentinel: WakeLockSentinelLike | null = null;

export async function requestScreenWakeLock(): Promise<void> {
  if (typeof navigator === "undefined") return;
  const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } }).wakeLock;
  if (!wakeLock?.request) return;
  try {
    sentinel = await wakeLock.request("screen");
  } catch {
    sentinel = null;
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  if (!sentinel) return;
  try {
    await sentinel.release();
  } catch {
    /* already released */
  } finally {
    sentinel = null;
  }
}

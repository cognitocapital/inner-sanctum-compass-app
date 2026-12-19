type WakeLockSentinelLike = {
  release: () => Promise<void>;
};

let sentinel: WakeLockSentinelLike | null = null;
let sessionWantsLock = false;
let visibilityBound = false;

function wakeLockApi(): { request: (type: "screen") => Promise<WakeLockSentinelLike> } | null {
  if (typeof navigator === "undefined") return null;
  const wakeLock = (navigator as Navigator & {
    wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
  }).wakeLock;
  return wakeLock?.request ? wakeLock : null;
}

async function acquireWakeLock(): Promise<void> {
  const wakeLock = wakeLockApi();
  if (!wakeLock) return;
  try {
    sentinel = await wakeLock.request("screen");
  } catch {
    sentinel = null;
  }
}

function onVisibilityChange(): void {
  if (typeof document === "undefined") return;
  if (document.visibilityState === "visible" && sessionWantsLock) {
    void acquireWakeLock();
  }
}

function bindVisibilityListener(): void {
  if (visibilityBound || typeof document === "undefined") return;
  document.addEventListener("visibilitychange", onVisibilityChange);
  visibilityBound = true;
}

export function unbindWakeLockVisibility(): void {
  if (!visibilityBound || typeof document === "undefined") return;
  document.removeEventListener("visibilitychange", onVisibilityChange);
  visibilityBound = false;
}

export async function requestScreenWakeLock(): Promise<void> {
  sessionWantsLock = true;
  bindVisibilityListener();
  await acquireWakeLock();
}

export async function reacquireScreenWakeLock(): Promise<void> {
  if (!sessionWantsLock) return;
  await acquireWakeLock();
}

export async function releaseScreenWakeLock(): Promise<void> {
  sessionWantsLock = false;
  if (!sentinel) return;
  try {
    await sentinel.release();
  } catch {
    /* already released */
  } finally {
    sentinel = null;
  }
}

export function wakeLockSessionActive(): boolean {
  return sessionWantsLock;
}

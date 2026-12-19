import { DEMO_VIDEO_SRC } from "./protocol";

export async function localDemoVideoAvailable(
  src = DEMO_VIDEO_SRC,
  fetcher: typeof fetch | undefined = typeof fetch === "function" ? fetch : undefined,
): Promise<boolean> {
  if (!fetcher) return false;
  try {
    const response = await fetcher(src, { method: "HEAD" });
    if (!response.ok) return false;
    const type = (response.headers.get("content-type") || "").toLowerCase();
    if (type.includes("text/html")) return false;
    return type.includes("video") || type.includes("octet-stream") || type === "";
  } catch {
    return false;
  }
}

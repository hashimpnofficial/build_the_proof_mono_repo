function isLoopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function resolveLoginNext(fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const raw = new URLSearchParams(window.location.search).get("next");
  if (!raw) return fallback;
  if (raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\")) return raw;

  try {
    const target = new URL(raw);
    if (target.protocol !== "http:" && target.protocol !== "https:") return fallback;
    const allowed = new Set([window.location.origin]);
    const publicAppUrl = process.env.NEXT_PUBLIC_PUBLIC_APP_URL;
    if (publicAppUrl) {
      try {
        allowed.add(new URL(publicAppUrl).origin);
      } catch {
        return fallback;
      }
    }
    if (allowed.has(target.origin)) return target.href;
    if (isLoopback(window.location.hostname) && isLoopback(target.hostname)) return target.href;
  } catch {
    return fallback;
  }

  return fallback;
}

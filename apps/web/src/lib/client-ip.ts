/**
 * Address of the visitor as seen by our own proxy. A visitor can send any
 * `x-forwarded-for` they like, but the proxy in front adds the real address at the end.
 * `cf-connecting-ip` is set by Cloudflare in tunnel mode; Caddy removes it otherwise.
 */
export function extractClientIp(requestHeaders: Headers): string {
  const cloudflare = requestHeaders.get("cf-connecting-ip")?.trim();
  if (cloudflare) return cloudflare;
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  if (forwarded) return forwarded;
  return requestHeaders.get("x-real-ip")?.trim() || "unknown-ip";
}

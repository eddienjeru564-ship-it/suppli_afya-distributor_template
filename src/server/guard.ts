/**
 * First checks on the storefront's public endpoints, before any work is done:
 * - a body bigger than any real request is refused (413);
 * - a request sent from another website is refused (403): the browser sends Origin on every
 *   cross-site POST, and only this site's own pages call these endpoints;
 * - one connection can't flood the endpoint (429). Counts are kept in memory, per server
 *   instance, so this is a speed bump against scripts; the firewall rule in docs/SECURITY.md
 *   is the hard limit across all instances.
 */
type Hits = { n: number; reset: number };
const buckets = new Map<string, Map<string, Hits>>();

export function clientIp(req: Request): string {
  const h = req.headers;
  return (h.get("x-vercel-forwarded-for") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for") ?? "unknown").split(",")[0].trim() || "unknown";
}

export function sameSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Not a browser cross-site request (curl, server to server): the other checks still apply.
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

/** Counts a hit; true when this key is over `max` in the current window. */
export function overLimit(name: string, key: string, max: number, windowMs: number, now = Date.now()): boolean {
  let b = buckets.get(name);
  if (!b) buckets.set(name, (b = new Map()));
  if (b.size > 5000) for (const [k, v] of b) if (v.reset <= now) b.delete(k); // keep memory bounded
  const hit = b.get(key);
  if (!hit || hit.reset <= now) {
    b.set(key, { n: 1, reset: now + windowMs });
    return false;
  }
  hit.n += 1;
  return hit.n > max;
}

/** A Response to send back straight away, or null to carry on. */
export function guard(req: Request, o: { name: string; max: number; windowMs: number; maxBytes: number }): Response | null {
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > o.maxBytes) return Response.json({ ok: false, error: "Too large" }, { status: 413 });
  if (!sameSite(req)) return Response.json({ ok: false, error: "Forbidden" }, { status: 403 });
  if (overLimit(o.name, clientIp(req), o.max, o.windowMs))
    return Response.json({ ok: false, error: "Too many requests. Try again in a few minutes." }, { status: 429, headers: { "Retry-After": "600" } });
  return null;
}

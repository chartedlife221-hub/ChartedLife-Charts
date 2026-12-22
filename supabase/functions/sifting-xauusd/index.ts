/**
 * sifting-xauusd proxy (v0.36.0, PERSONAL-USE ONLY).
 * Founder Free Sifting key = individual/internal use, NOT public
 * display. Every request must pass ALL gates, in order, before any
 * cached or upstream data is returned:
 *   1. SIFTING_PERSONAL_USE_CONFIRMED=true + SIFTING_API_KEY set
 *      (Edge secrets only; key never leaves the server).
 *   2. Valid Supabase JWT (Authorization: Bearer <access_token>),
 *      verified against Supabase Auth /auth/v1/user.
 *   3. Verified identity (user id or email) on the owner allowlist
 *      secret XAUUSD_OWNER_ALLOWLIST (comma-separated, no hardcoded
 *      identity in code).
 * Guests / non-owners / flag-off get setup_required or forbidden —
 * never spot data. In-memory cache + per-owner/IP rate limit
 * protect the Free plan quota (60/min, 10k/month).
 */
// @ts-ignore Deno global
const env = (k: string) => Deno.env.get(k) ?? "";
const cache = new Map<string, { at: number; body: string; status: number }>();
const hits = new Map<string, number[]>();
const TTL = { bars: 60_000, quote: 5_000 };
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, OPTIONS",
};
function json(body: unknown, status: number, extra: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...CORS, ...extra } });
}
function limited(key: string) {
  const now = Date.now();
  const a = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  a.push(now);
  hits.set(key, a);
  return a.length > 120;
}
function parseAllowlist(raw: string): Set<string> {
  return new Set(raw.split(/[\s,;]+/).map((v) => v.trim().toLowerCase()).filter(Boolean));
}
interface VerifiedUser { id?: string; email?: string }
async function verifySupabaseJwt(req: Request): Promise<VerifiedUser | null> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const supabaseUrl = env("SUPABASE_URL");
  const anonKey = env("SUPABASE_ANON_KEY");
  if (!token || !supabaseUrl || !anonKey) return null;
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: anonKey },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as VerifiedUser;
    return user && (user.id || user.email) ? user : null;
  } catch {
    return null;
  }
}
function isAllowlistedOwner(user: VerifiedUser): boolean {
  const allowed = parseAllowlist(env("XAUUSD_OWNER_ALLOWLIST"));
  if (!allowed.size) return false;
  return [user.id, user.email].some(
    (v) => typeof v === "string" && allowed.has(v.trim().toLowerCase()));
}
// @ts-ignore Deno global
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const url = new URL(req.url);
  const kind = url.pathname.endsWith("/quote") ? "quote" : "bars";
  // Gate 1: personal-use confirmation + server-side key.
  if (env("SIFTING_PERSONAL_USE_CONFIRMED") !== "true" || !env("SIFTING_API_KEY"))
    return json({ error: "setup_required", message: "XAUUSD spot personal use only — not enabled" }, 503);
  // Gate 2: signed-in identity, verified server-side.
  const user = await verifySupabaseJwt(req);
  if (!user) return json({ error: "setup_required", message: "XAUUSD spot personal use only — owner sign-in required" }, 401);
  // Gate 3: owner allowlist secret.
  if (!isAllowlistedOwner(user))
    return json({ error: "forbidden", message: "XAUUSD spot personal use only — not public display" }, 403);
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  if (limited(`${user.id ?? user.email}:${ip}`))
    return json({ error: "rate_limited" }, 429, { "Retry-After": "60" });
  const interval = (url.searchParams.get("interval") ?? "15m").replace("1M", "1mo");
  if (!["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w", "1mo"].includes(interval))
    return json({ error: "bad_interval" }, 400);
  const key = `${kind}:${interval}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL[kind])
    return new Response(hit.body, { status: hit.status, headers: { ...CORS, "content-type": "application/json", "x-cache": "hit" } });
  const start = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10);
  const upstream = kind === "quote"
    ? "https://api.sifting.io/v1/last/quote/commodities/XAUUSD"
    : `https://api.sifting.io/v1/hist/commodities/XAUUSD/bars?start=${start}&interval=${interval}&limit=1000`;
  const res = await fetch(upstream, { headers: { "X-API-Key": env("SIFTING_API_KEY"), "Accept-Encoding": "gzip" } });
  const body = await res.text();
  if (res.ok) cache.set(key, { at: Date.now(), body, status: res.status });
  return new Response(body, { status: res.status, headers: { ...CORS, "content-type": "application/json", "x-cache": "miss" } });
});

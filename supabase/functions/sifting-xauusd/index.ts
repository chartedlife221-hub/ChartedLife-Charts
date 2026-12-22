/**
 * sifting-xauusd proxy (v0.36.7, PERSONAL-USE ONLY).
 * Founder Free Sifting key = individual/internal use, NOT public
 * display. Contract (deployed shape — client depends on it exactly):
 *   GET /candles?tf=M15&limit=1000
 *     -> { symbol:"XAUUSD", tf:"M15", candles:[{t,o,h,l,c,v}] }
 *        tf: M1 M5 M15 M30 H1 H4 D1 W1 MN1; candles ascending, t ms.
 *        limit capped at 12000 base bars (client aggregates
 *        3m/2h/6h/12h from base tf; H4 aggregates server-side).
 *   GET /quote -> { symbol:"XAUUSD", bid, ask, mid, ts } (ts ms)
 *   other paths -> 404 { error:"unknown path /<path>" }
 * verify_jwt must stay ON for this function (platform verifies the
 * Supabase JWT); the function additionally resolves the identity
 * via Supabase Auth /auth/v1/user for the allowlist check.
 * Every request must pass ALL gates, in order, before any cached or
 * upstream data is returned:
 *   1. SIFTING_PERSONAL_USE_CONFIRMED=true + SIFTING_API_KEY set
 *      (Edge secrets only; key never leaves the server).
 *   2. Valid Supabase JWT (Authorization: Bearer <access_token>).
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
const TTL = { candles: 60_000, quote: 5_000 };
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
// tf code -> upstream Sifting bar size. Upstream has no 4h size:
// H4 fetches 1h and aggregates server-side into UTC 4h buckets.
const TF_UPSTREAM: Record<string, { interval: string; ms: number; factor: number }> = {
  M1: { interval: "1m", ms: 60_000, factor: 1 },
  M5: { interval: "5m", ms: 300_000, factor: 1 },
  M15: { interval: "15m", ms: 900_000, factor: 1 },
  M30: { interval: "30m", ms: 1_800_000, factor: 1 },
  H1: { interval: "1h", ms: 3_600_000, factor: 1 },
  H4: { interval: "1h", ms: 3_600_000, factor: 4 },
  D1: { interval: "1d", ms: 86_400_000, factor: 1 },
  W1: { interval: "1w", ms: 604_800_000, factor: 1 },
  MN1: { interval: "1mo", ms: 2_592_000_000, factor: 1 },
};
interface Bar { t: number; o: number; h: number; l: number; c: number; v: number }
function normalizeBars(rows: unknown): Bar[] {
  if (!Array.isArray(rows)) return [];
  const byTime = new Map<number, Bar>();
  for (const r of rows as Array<Record<string, unknown>>) {
    const t = Number(r?.t), o = Number(r?.o), h = Number(r?.h),
      l = Number(r?.l), c = Number(r?.c), v = Number(r?.v ?? 0);
    if ([t, o, h, l, c].every(Number.isFinite) && t > 0
      && h >= Math.max(o, c) && l <= Math.min(o, c))
      byTime.set(t, { t, o, h, l, c, v: Number.isFinite(v) ? v : 0 });
  }
  return [...byTime.values()].sort((a, b) => a.t - b.t);
}
function aggregate(bars: Bar[], bucketMs: number): Bar[] {
  const out: Bar[] = [];
  for (const b of bars) {
    const bucket = Math.floor(b.t / bucketMs) * bucketMs;
    const last = out[out.length - 1];
    if (last && last.t === bucket) {
      last.h = Math.max(last.h, b.h);
      last.l = Math.min(last.l, b.l);
      last.c = b.c;
      last.v += b.v;
    } else out.push({ ...b, t: bucket });
  }
  return out;
}
// @ts-ignore Deno global
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const url = new URL(req.url);
  const path = url.pathname.split("/sifting-xauusd").pop() || "/";
  const kind = path === "/quote" ? "quote" : path === "/candles" ? "candles" : null;
  if (!kind) return json({ error: `unknown path ${path}` }, 404);
  // Gate 1: personal-use confirmation + server-side key.
  if (env("SIFTING_PERSONAL_USE_CONFIRMED") !== "true" || !env("SIFTING_API_KEY"))
    return json({ error: "setup_required", message: "XAUUSD spot personal use only — not enabled" }, 503);
  // Gate 2: signed-in identity, verified server-side (verify_jwt ON).
  const user = await verifySupabaseJwt(req);
  if (!user) return json({ error: "setup_required", message: "XAUUSD spot personal use only — owner sign-in required" }, 401);
  // Gate 3: owner allowlist secret.
  if (!isAllowlistedOwner(user))
    return json({ error: "forbidden", message: "XAUUSD spot personal use only — not public display" }, 403);
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  if (limited(`${user.id ?? user.email}:${ip}`))
    return json({ error: "rate_limited" }, 429, { "Retry-After": "60" });
  const tf = (url.searchParams.get("tf") ?? "M15").toUpperCase();
  const plan = TF_UPSTREAM[tf];
  if (kind === "candles" && !plan) return json({ error: "bad_tf" }, 400);
  const limitRaw = Number(url.searchParams.get("limit") ?? 1000);
  const limit = Number.isFinite(limitRaw)
    ? Math.min(12_000, Math.max(1, Math.floor(limitRaw))) : 1000;
  const key = kind === "quote" ? "quote" : `candles:${tf}:${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL[kind])
    return new Response(hit.body, { status: hit.status, headers: { ...CORS, "content-type": "application/json", "x-cache": "hit" } });
  // Recent window sized to the requested bars (start is required
  // upstream) + order=desc so the page returns the NEWEST bars.
  // Calendar window x2 trading bars: gold closures (daily break +
  // weekend) mean 1000 trading bars span ~1.45x calendar time;
  // the old 1x window returned only ~752 of 1000 requested.
  const start = kind === "candles"
    ? new Date(Date.now() - plan!.ms * (limit * plan!.factor + 100) * 2)
      .toISOString().slice(0, 10)
    : "";
  const upstream = kind === "quote"
    ? "https://api.sifting.io/v1/last/quote/commodities/XAUUSD"
    : `https://api.sifting.io/v1/hist/commodities/XAUUSD/bars?start=${start}&interval=${plan!.interval}&limit=${limit * plan!.factor + 100}&order=desc`;
  // No manual Accept-Encoding: setting it can stop the runtime
  // auto-decoding gzip, leaving garbled bytes res.text() cannot parse.
  const res = await fetch(upstream, { headers: { "X-API-Key": env("SIFTING_API_KEY") } });
  const raw = await res.text();
  // Safe diagnostic meta for the owner only (all gates already
  // passed): upstream status + bar count. Never the key, never
  // upstream error bodies.
  const diag: Record<string, unknown> = {
    upstream_status: res.status, tf, bar_count: 0,
    first_time: null, last_time: null,
  };
  let payload: unknown = null;
  try { payload = JSON.parse(raw); } catch { /* handled below */ }
  if (!payload || typeof payload !== "object")
    return json({ error: res.ok ? "upstream_bad_body" : "upstream_error", diag },
      res.ok ? 502 : res.status);
  if (!res.ok) return json({ error: "upstream_error", diag }, res.status);
  let body: string;
  if (kind === "quote") {
    const d = ((payload as { data?: unknown }).data ?? payload) as Record<string, unknown>;
    const bid = Number(d?.bid ?? d?.b), ask = Number(d?.ask ?? d?.a);
    const midRaw = Number(d?.mid ?? d?.p ?? d?.price ?? d?.last ?? d?.c);
    const mid = Number.isFinite(midRaw) && midRaw > 0 ? midRaw
      : (Number.isFinite(bid) && Number.isFinite(ask) ? (bid + ask) / 2 : NaN);
    if (!Number.isFinite(mid))
      return json({ error: "upstream_bad_body", diag }, 502);
    const tsRaw = Number(d?.ts ?? d?.t ?? d?.timestamp);
    const ts = tsRaw > 0 ? (tsRaw < 1e12 ? tsRaw * 1000 : tsRaw) : Date.now();
    body = JSON.stringify({ symbol: "XAUUSD", bid, ask, mid, ts });
  } else {
    let candles = normalizeBars((payload as { data?: unknown }).data);
    if (plan!.factor > 1) candles = aggregate(candles, plan!.ms * plan!.factor);
    candles = candles.slice(-limit);
    diag.bar_count = candles.length;
    if (candles.length) {
      diag.first_time = candles[0]!.t;
      diag.last_time = candles[candles.length - 1]!.t;
    }
    body = JSON.stringify({ symbol: "XAUUSD", tf, candles });
  }
  if (cache.size >= 32) cache.clear(); // bound memory on deep limits
  cache.set(key, { at: Date.now(), body, status: 200 });
  return new Response(body, { status: 200, headers: { ...CORS, "content-type": "application/json", "x-cache": "miss" } });
});

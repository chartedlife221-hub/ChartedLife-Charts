/**
 * v0.36.7 XAUUSD spot (Sifting) — PERSONAL-USE ONLY mode.
 * Founder Free key: individual/internal use, NOT public display.
 * Client gate is UX only: spot loads only when the personal flag is
 * on AND the signed-in identity matches the configured owner
 * allowlist env (no hardcoded email/id). The server proxy re-verifies
 * the Supabase JWT + its own allowlist secret before any data, and
 * holds the Sifting key server-side; client never sees it.
 * Everyone else (guest, non-owner, flag off) gets setup-required.
 * GOLD (XAUUSDT perp) is unchanged and distinct from XAUUSD spot.
 */
import { INTERVAL_MS, type Candle, type Interval } from "@chartedlife/chart-engine";
export const XAUUSD_SPOT_SYMBOL = "XAUUSD";
export const XAUUSD_PROXY_URL: string =
  (import.meta.env.VITE_SIFTING_PROXY_URL as string | undefined)?.trim() ?? "";
export const xauusdPersonalFlag =
  (import.meta.env.VITE_XAUUSD_PERSONAL_ENABLED as string | undefined)?.trim() === "true";
export const XAUUSD_OWNER_ALLOWLIST: string =
  (import.meta.env.VITE_XAUUSD_OWNER_ALLOWLIST as string | undefined)?.trim() ?? "";
export interface XauusdIdentity { id?: string | null; email?: string | null }
export interface XauusdPersonalConfig {
  personalFlag?: boolean; proxyUrl?: string; allowlist?: string;
}
export function parseOwnerAllowlist(raw: string): Set<string> {
  return new Set(raw.split(/[\s,;]+/).map((v) => v.trim().toLowerCase()).filter(Boolean));
}
export function isAllowlistedOwner(
  user: XauusdIdentity | null | undefined, allowlist = XAUUSD_OWNER_ALLOWLIST,
): boolean {
  if (!user) return false;
  const allowed = parseOwnerAllowlist(allowlist);
  if (!allowed.size) return false;
  return [user.id, user.email].some(
    (v) => typeof v === "string" && allowed.has(v.trim().toLowerCase()));
}
/** Personal spot access: flag + proxy + signed-in allowlisted owner. */
export function canAccessXauusdPersonal(
  user: XauusdIdentity | null | undefined,
  config: XauusdPersonalConfig = {},
): boolean {
  const flag = config.personalFlag ?? xauusdPersonalFlag;
  const proxyUrl = config.proxyUrl ?? XAUUSD_PROXY_URL;
  return flag && proxyUrl.length > 0
    && isAllowlistedOwner(user, config.allowlist ?? XAUUSD_OWNER_ALLOWLIST);
}
export type XauusdUiState = "setup-required" | "personal-ready";
export const xauusdUiState = (
  user: XauusdIdentity | null | undefined, config: XauusdPersonalConfig = {},
): XauusdUiState => canAccessXauusdPersonal(user, config) ? "personal-ready" : "setup-required";
// Proxy contract (v0.36.7): GET /candles?tf=M15&limit=1000
// -> {symbol,tf,candles:[{t,o,h,l,c,v}]}; GET /quote ->
// {symbol,bid,ask,mid,ts}. tf codes are M1/M5/M15/M30/H1/H4/D1/W1/
// MN1; intervals without a tf code fetch the base tf and aggregate
// client-side. History depth matches Binance INITIAL_HISTORY_BARS
// (1000 display bars) so CLATS marks + Replay "100 bars back" have
// real depth; aggregate intervals request 1000*factor base bars,
// capped at the proxy MAX_LIMIT (12000 = 12h worst case).
const AGGREGATE: Partial<Record<Interval, { base: string; factor: number }>> = {
  "3m": { base: "1m", factor: 3 },
  "2h": { base: "1h", factor: 2 },
  "6h": { base: "1h", factor: 6 },
  "12h": { base: "1h", factor: 12 },
};
const TF: Partial<Record<Interval, string>> = {
  "1m": "M1", "5m": "M5", "15m": "M15", "30m": "M30",
  "1h": "H1", "4h": "H4", "1d": "D1", "1w": "W1", "1M": "MN1",
};
export function siftingTf(interval: Interval): string {
  const base = AGGREGATE[interval]?.base as Interval | undefined;
  return TF[base ?? interval] ?? "M15";
}
/** @deprecated upstream interval name; proxy contract uses siftingTf. */
export function siftingInterval(interval: Interval): string {
  if (interval === "1M") return "1mo";
  return AGGREGATE[interval]?.base ?? interval;
}
/** Aggregate ascending candles into UTC time buckets of factor hours/
 *  minutes (bucket = floor(time / bucketMs)); partial last bucket kept. */
export function aggregateSiftingBars(candles: Candle[], interval: Interval): Candle[] {
  const plan = AGGREGATE[interval];
  if (!plan || !candles.length) return candles;
  const baseMs = plan.base === "1m" ? 60_000 : 3_600_000;
  const bucketMs = baseMs * plan.factor;
  const out: Candle[] = [];
  for (const c of candles) {
    const bucket = Math.floor(c.time / bucketMs) * bucketMs;
    const last = out[out.length - 1];
    if (last && last.time === bucket) {
      last.high = Math.max(last.high, c.high);
      last.low = Math.min(last.low, c.low);
      last.close = c.close;
      last.volume += c.volume;
    } else {
      out.push({ time: bucket, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume });
    }
  }
  return out;
}
export interface XauusdDiag {
  upstream_status?: number; bar_count?: number;
  first_time?: number | null; last_time?: number | null;
  interval?: string; upstream_interval?: string;
}
/** Owner-feed failure with a safe diagnostic code (no key, no data). */
export class XauusdFeedError extends Error {
  code: string; diag?: XauusdDiag | undefined;
  constructor(code: string, diag?: XauusdDiag) {
    super([code,
      diag?.upstream_status != null ? `upstream ${diag.upstream_status}` : "",
      diag?.bar_count != null ? `bars ${diag.bar_count}` : "",
    ].filter(Boolean).join(" · "));
    this.code = code; this.diag = diag;
  }
}
export interface SiftingBar { t:number;o:number;h:number;l:number;c:number;v?:number }
const normMs = (t: number) => (t > 0 && t < 1e12 ? t * 1000 : t);
export function parseSiftingBars(payload: unknown): Candle[] {
  const rows = (payload as {candles?:unknown})?.candles
    ?? (payload as {data?:unknown})?.data ?? payload;
  if (!Array.isArray(rows)) return [];
  const byTime = new Map<number, Candle>();
  for (const r of rows as SiftingBar[]) {
    const t=normMs(Number(r?.t)),o=Number(r?.o),h=Number(r?.h),l=Number(r?.l),c=Number(r?.c),v=Number(r?.v??0);
    if ([t,o,h,l,c].every(Number.isFinite) && t>0 && h>=Math.max(o,c) && l<=Math.min(o,c))
      byTime.set(t, {time:t,open:o,high:h,low:l,close:c,volume:Number.isFinite(v)?v:0} as Candle);
  }
  // Upstream order=desc (newest first); chart needs ascending.
  return [...byTime.values()].sort((a,b)=>(a as any).time-(b as any).time);
}
export function parseSiftingQuote(payload: unknown): {price:number;bid?:number|undefined;ask?:number|undefined;time?:number|undefined}|null {
  const raw:any=(payload as any)?.data ?? payload;
  const d:any=Array.isArray(raw) ? raw[0] : raw;
  // Proxy quote contract: {symbol,bid,ask,mid,ts} (legacy b/a kept).
  const bid=Number(d?.bid??d?.b),ask=Number(d?.ask??d?.a);
  const last=Number(d?.mid??d?.p??d?.price??d?.last??d?.c);
  const price=Number.isFinite(last)&&last>0?last:(Number.isFinite(bid)&&Number.isFinite(ask)?(bid+ask)/2:NaN);
  if(!Number.isFinite(price)||price<=0) return null;
  const t=Number(d?.ts??d?.t??d?.timestamp);
  return {price,bid:Number.isFinite(bid)?bid:undefined,ask:Number.isFinite(ask)?ask:undefined,time:t>0?normMs(t):undefined};
}
export interface XauusdFetchOptions {
  accessToken?: string | null;
  user?: XauusdIdentity | null;
  fetcher?: typeof fetch;
  config?: XauusdPersonalConfig;
}
async function proxy(path: string, opts: XauusdFetchOptions = {}): Promise<unknown> {
  // Deny before any network call: guest/non-owner/flag-off/no-token.
  if (!canAccessXauusdPersonal(opts.user, opts.config) || !opts.accessToken)
    throw new Error("XAUUSD spot setup required");
  const fetcher = opts.fetcher ?? fetch;
  const proxyUrl = opts.config?.proxyUrl ?? XAUUSD_PROXY_URL;
  const res = await fetcher(`${proxyUrl}${path}`, {
    headers: { Authorization: `Bearer ${opts.accessToken}` },
  });
  const payload: any = await res.json().catch(() => null);
  if (!res.ok)
    throw new XauusdFeedError(
      typeof payload?.error === "string" ? payload.error : `proxy_${res.status}`,
      payload?.diag);
  if (!payload) throw new XauusdFeedError("proxy_bad_body", { upstream_status: res.status });
  return payload;
}
/** Display bars loaded per interval (parity with Binance history). */
export const XAUUSD_HISTORY_BARS = 1000;
/** Proxy cap on returned base bars (12h aggregate worst case). */
export const XAUUSD_PROXY_MAX_LIMIT = 12_000;
/** Base bars to request so aggregation still yields ~1000 display bars. */
export function xauusdRequestLimit(interval: Interval): number {
  return Math.min(XAUUSD_PROXY_MAX_LIMIT,
    XAUUSD_HISTORY_BARS * (AGGREGATE[interval]?.factor ?? 1));
}
// Perf/quota guard: switching intervals back and forth reuses the
// last history for 30s instead of burning Free-plan requests; the
// quote poll keeps the last bar live on top of the cached series.
const HISTORY_CACHE_TTL_MS = 30_000;
const historyCache = new Map<string, { at: number; bars: Candle[] }>();
export function clearXauusdHistoryCache(): void { historyCache.clear(); }
export async function fetchXauusdHistory(
  interval: Interval, opts: XauusdFetchOptions = {},
): Promise<Candle[]> {
  // Deny before cache too: guest/non-owner never sees cached bars.
  if (!canAccessXauusdPersonal(opts.user, opts.config) || !opts.accessToken)
    throw new Error("XAUUSD spot setup required");
  const hit = historyCache.get(interval);
  if (hit && Date.now() - hit.at < HISTORY_CACHE_TTL_MS)
    return [...hit.bars];
  const payload: any = await proxy(
    `/candles?tf=${siftingTf(interval)}&limit=${xauusdRequestLimit(interval)}`, opts);
  const bars = parseSiftingBars(payload);
  if (!bars.length) throw new XauusdFeedError("no_bars",
    payload?.diag ?? { bar_count: 0 });
  // CLATS only consumes closed candles; Sifting bars carry no flag,
  // so mark closed by bucket end (last forming bar stays unclosed).
  const now = Date.now();
  const out = aggregateSiftingBars(bars, interval)
    .slice(-XAUUSD_HISTORY_BARS)
    .map((c) => ({ ...c, closed: c.time + INTERVAL_MS[interval] <= now }));
  if (historyCache.size >= 16) historyCache.clear();
  historyCache.set(interval, { at: Date.now(), bars: out });
  return [...out];
}
export interface XauusdRetryOptions {
  attempts?: number;
  delaysMs?: number[];
  sleep?: (ms: number) => Promise<void>;
}
/**
 * v0.36.18: first-open history retries transient proxy/upstream
 * failures (cold start, key rotation propagation) with backoff, so
 * the UI can stay in a calm loading state and only surface the
 * error panel after retries are exhausted. Gate denial
 * (guest/non-owner/flag-off/no-token) is never retried and never
 * reaches the network.
 */
export async function fetchXauusdHistoryWithRetry(
  interval: Interval, opts: XauusdFetchOptions = {},
  retry: XauusdRetryOptions = {},
): Promise<Candle[]> {
  const attempts = Math.max(1, retry.attempts ?? 3);
  const delays = retry.delaysMs ?? [700, 1800];
  const sleep = retry.sleep
    ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fetchXauusdHistory(interval, opts);
    } catch (e) {
      lastError = e;
      if (e instanceof Error && /setup required/.test(e.message)) throw e;
      if (attempt < attempts - 1)
        await sleep(delays[Math.min(attempt, delays.length - 1)] ?? 1000);
    }
  }
  throw lastError;
}
/**
 * v0.36.18: Pulse price cell while spot has no bar yet. Loading
 * (including history retries) reads as loading — never the error
 * text; error only after sustained failure; setup for non-owners.
 */
export function xauusdPulsePriceKey(
  statusView: string, personalAccess: boolean,
): "loading" | "xauusdError" | "pulseSetup" {
  if (!personalAccess) return "pulseSetup";
  return statusView === "error" ? "xauusdError" : "loading";
}
/**
 * v0.36.18: footer copy follows the displayed symbol. GOLD perp
 * wording only on GOLD; spot carries personal-use wording; every
 * other symbol gets the generic charting-only line.
 */
export function footerCopyKey(
  symbol: string,
): "footerCopy" | "footerCopySpot" | "footerCopyGeneric" {
  if (symbol === "XAUUSD") return "footerCopySpot";
  if (symbol === "XAUUSDT") return "footerCopy";
  return "footerCopyGeneric";
}
export async function fetchXauusdQuote(opts: XauusdFetchOptions = {}) {
  return parseSiftingQuote(await proxy(`/quote`, opts));
}
/** Polling fallback (WS stays server-side; key never in browser). */
export function pollXauusdQuote(
  onQuote: (q: NonNullable<ReturnType<typeof parseSiftingQuote>>) => void,
  opts: XauusdFetchOptions = {}, ms = 5000,
  onLive?: (ok: boolean) => void,
) {
  if (!canAccessXauusdPersonal(opts.user, opts.config) || !opts.accessToken) return () => {};
  let stop = false;
  // v0.36.8: spot liveness comes from this poll, never Binance ticker.
  const tick = async () => {
    try {
      const q = await fetchXauusdQuote(opts);
      if (stop) return;
      onLive?.(Boolean(q));
      if (q) onQuote(q);
    } catch { if (!stop) onLive?.(false); }
  };
  void tick(); const id=setInterval(tick,Math.max(2000,ms));
  return ()=>{stop=true;clearInterval(id);};
}

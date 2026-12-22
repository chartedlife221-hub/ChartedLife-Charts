/**
 * v0.36.2 XAUUSD spot (Sifting) — PERSONAL-USE ONLY mode.
 * Founder Free key: individual/internal use, NOT public display.
 * Client gate is UX only: spot loads only when the personal flag is
 * on AND the signed-in identity matches the configured owner
 * allowlist env (no hardcoded email/id). The server proxy re-verifies
 * the Supabase JWT + its own allowlist secret before any data, and
 * holds the Sifting key server-side; client never sees it.
 * Everyone else (guest, non-owner, flag off) gets setup-required.
 * GOLD (XAUUSDT perp) is unchanged and distinct from XAUUSD spot.
 */
import type { Candle, Interval } from "@chartedlife/chart-engine";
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
const SUPPORTED = new Set(["1m","5m","15m","30m","1h","4h","1d","1w","1M"]);
export function siftingInterval(interval: Interval): string {
  if (interval === "1M") return "1mo";
  if (SUPPORTED.has(interval)) return interval;
  // Custom/other intervals aggregate client-side from 1m in future;
  // for now request nearest supported base and label via caller.
  return "15m";
}
export interface SiftingBar { t:number;o:number;h:number;l:number;c:number;v?:number }
const normMs = (t: number) => (t > 0 && t < 1e12 ? t * 1000 : t);
export function parseSiftingBars(payload: unknown): Candle[] {
  const rows = (payload as {data?:unknown})?.data ?? payload;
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
  // Sifting quote fields: s=symbol, b=bid, a=ask, t=time (long names kept).
  const bid=Number(d?.b??d?.bid),ask=Number(d?.a??d?.ask),last=Number(d?.p??d?.price??d?.last??d?.c);
  const price=Number.isFinite(last)&&last>0?last:(Number.isFinite(bid)&&Number.isFinite(ask)?(bid+ask)/2:NaN);
  if(!Number.isFinite(price)||price<=0) return null;
  const t=Number(d?.t??d?.timestamp);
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
  if (!res.ok) throw new Error(`XAUUSD proxy ${res.status}`);
  return res.json();
}
export async function fetchXauusdHistory(
  interval: Interval, opts: XauusdFetchOptions = {},
): Promise<Candle[]> {
  return parseSiftingBars(await proxy(
    `/bars?symbol=XAUUSD&interval=${siftingInterval(interval)}&limit=1000`, opts));
}
export async function fetchXauusdQuote(opts: XauusdFetchOptions = {}) {
  return parseSiftingQuote(await proxy(`/quote?symbol=XAUUSD`, opts));
}
/** Polling fallback (WS stays server-side; key never in browser). */
export function pollXauusdQuote(
  onQuote: (q: NonNullable<ReturnType<typeof parseSiftingQuote>>) => void,
  opts: XauusdFetchOptions = {}, ms = 5000,
) {
  if (!canAccessXauusdPersonal(opts.user, opts.config) || !opts.accessToken) return () => {};
  let stop = false;
  const tick = async () => { try { const q = await fetchXauusdQuote(opts); if (q && !stop) onQuote(q); } catch {} };
  void tick(); const id=setInterval(tick,Math.max(2000,ms));
  return ()=>{stop=true;clearInterval(id);};
}

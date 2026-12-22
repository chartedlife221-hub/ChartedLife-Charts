/**
 * v0.35.0 XAUUSD spot (Sifting) — feature-flagged OFF by default.
 * Rights gate: Sifting Free forbids customer-facing display; Pro or
 * written permission required. Client never sees the API key:
 * it calls only our server proxy (Supabase Edge Function) which
 * holds the key in env secrets and enforces the rights gate.
 * GOLD (XAUUSDT perp) is unchanged and distinct from XAUUSD spot.
 */
import type { Candle, Interval } from "@chartedlife/chart-engine";
export const XAUUSD_SPOT_SYMBOL = "XAUUSD";
export const XAUUSD_PROXY_URL: string =
  (import.meta.env.VITE_SIFTING_PROXY_URL as string | undefined)?.trim() ?? "";
export const xauusdSpotEnabled =
  ((import.meta.env.VITE_XAUUSD_SPOT_ENABLED as string | undefined)?.trim() === "true")
  && XAUUSD_PROXY_URL.length > 0;
export type XauusdUiState = "setup-required" | "ready";
export const xauusdUiState = (enabled = xauusdSpotEnabled): XauusdUiState =>
  enabled ? "ready" : "setup-required";
const SUPPORTED = new Set(["1m","5m","15m","30m","1h","4h","1d","1w","1M"]);
export function siftingInterval(interval: Interval): string {
  if (interval === "1M") return "1mo";
  if (SUPPORTED.has(interval)) return interval;
  // Custom/other intervals aggregate client-side from 1m in future;
  // for now request nearest supported base and label via caller.
  return "15m";
}
export interface SiftingBar { t:number;o:number;h:number;l:number;c:number;v?:number }
export function parseSiftingBars(payload: unknown): Candle[] {
  const rows = (payload as {data?:unknown})?.data;
  if (!Array.isArray(rows)) return [];
  const out: Candle[] = [];
  for (const r of rows as SiftingBar[]) {
    const t=Number(r?.t),o=Number(r?.o),h=Number(r?.h),l=Number(r?.l),c=Number(r?.c),v=Number(r?.v??0);
    if ([t,o,h,l,c].every(Number.isFinite) && h>=Math.max(o,c) && l<=Math.min(o,c))
      out.push({time:t,open:o,high:h,low:l,close:c,volume:Number.isFinite(v)?v:0} as Candle);
  }
  return out.sort((a,b)=>(a as any).time-(b as any).time);
}
export function parseSiftingQuote(payload: unknown): {price:number;bid?:number|undefined;ask?:number|undefined;time?:number|undefined}|null {
  const d:any=(payload as any)?.data ?? payload;
  const bid=Number(d?.bid),ask=Number(d?.ask),last=Number(d?.price??d?.last??d?.c);
  const price=Number.isFinite(last)?last:(Number.isFinite(bid)&&Number.isFinite(ask)?(bid+ask)/2:NaN);
  if(!Number.isFinite(price)) return null;
  return {price,bid:Number.isFinite(bid)?bid:undefined,ask:Number.isFinite(ask)?ask:undefined,time:Number(d?.t??d?.timestamp)||undefined};
}
async function proxy(path:string, fetcher:typeof fetch=fetch):Promise<unknown>{
  if(!xauusdSpotEnabled) throw new Error("XAUUSD spot setup required");
  const res=await fetcher(`${XAUUSD_PROXY_URL}${path}`);
  if(!res.ok) throw new Error(`XAUUSD proxy ${res.status}`);
  return res.json();
}
export async function fetchXauusdHistory(interval:Interval, fetcher:typeof fetch=fetch):Promise<Candle[]>{
  return parseSiftingBars(await proxy(`/bars?symbol=XAUUSD&interval=${siftingInterval(interval)}&limit=1000`,fetcher));
}
export async function fetchXauusdQuote(fetcher:typeof fetch=fetch){
  return parseSiftingQuote(await proxy(`/quote?symbol=XAUUSD`,fetcher));
}
/** Polling fallback (WS stays server-side; key never in browser). */
export function pollXauusdQuote(onQuote:(q:NonNullable<ReturnType<typeof parseSiftingQuote>>)=>void, ms=5000){
  if(!xauusdSpotEnabled) return ()=>{};
  let stop=false; const tick=async()=>{try{const q=await fetchXauusdQuote(); if(q&&!stop)onQuote(q);}catch{}};
  void tick(); const id=setInterval(tick,Math.max(2000,ms));
  return ()=>{stop=true;clearInterval(id);};
}

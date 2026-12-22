/**
 * sifting-xauusd proxy (v0.35.0, flag-off until rights confirmed).
 * Secrets ONLY in Supabase Edge env: SIFTING_API_KEY,
 * SIFTING_DISPLAY_RIGHTS_CONFIRMED=true (set only with Pro plan or
 * written permission — Free forbids customer-facing display).
 * Client calls /bars and /quote; key never leaves server.
 * In-memory cache + per-IP rate limit protect plan quota.
 */
// @ts-ignore Deno global
const env=(k:string)=>Deno.env.get(k)??"";
const cache=new Map<string,{at:number;body:string;status:number}>();
const hits=new Map<string,number[]>();
const TTL={bars:60_000,quote:5_000};
function limited(ip:string){const now=Date.now();const a=(hits.get(ip)??[]).filter(t=>now-t<60_000);a.push(now);hits.set(ip,a);return a.length>120;}
// @ts-ignore Deno global
Deno.serve(async(req:Request)=>{
  const url=new URL(req.url);
  const kind=url.pathname.endsWith("/quote")?"quote":"bars";
  if(env("SIFTING_DISPLAY_RIGHTS_CONFIRMED")!=="true"||!env("SIFTING_API_KEY"))
    return Response.json({error:"setup_required",message:"XAUUSD spot not enabled: display rights + key required"},{status:503});
  const ip=req.headers.get("x-forwarded-for")??"unknown";
  if(limited(ip)) return Response.json({error:"rate_limited"},{status:429,headers:{"Retry-After":"60"}});
  const interval=(url.searchParams.get("interval")??"15m").replace("1M","1mo");
  if(!["1m","5m","15m","30m","1h","4h","1d","1w","1mo"].includes(interval))
    return Response.json({error:"bad_interval"},{status:400});
  const key=`${kind}:${interval}`;
  const hit=cache.get(key);
  if(hit&&Date.now()-hit.at<TTL[kind]) return new Response(hit.body,{status:hit.status,headers:{"content-type":"application/json","x-cache":"hit"}});
  const start=new Date(Date.now()-90*86400_000).toISOString().slice(0,10);
  const upstream=kind==="quote"
    ?"https://api.sifting.io/v1/last/quote/commodities/XAUUSD"
    :`https://api.sifting.io/v1/hist/commodities/XAUUSD/bars?start=${start}&interval=${interval}&limit=1000`;
  const res=await fetch(upstream,{headers:{"X-API-Key":env("SIFTING_API_KEY"),"Accept-Encoding":"gzip"}});
  const body=await res.text();
  if(res.ok) cache.set(key,{at:Date.now(),body,status:res.status});
  return new Response(body,{status:res.status,headers:{"content-type":"application/json","x-cache":"miss"}});
});

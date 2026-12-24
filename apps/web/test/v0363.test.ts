import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  aggregateSiftingBars, fetchXauusdHistory, parseSiftingBars,
  siftingInterval, XauusdFeedError,
} from "../src/feed/sifting.js";
import { makeT } from "../src/i18n.js";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
const owner={accessToken:"t",user:{email:"owner@example.com"},
  config:{personalFlag:true,proxyUrl:"https://proxy.example",allowlist:"owner@example.com"}};
describe("v0.36.14 XAUUSD no usable bars",()=>{
 it("version",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.15");
   expect(makeT("ar")("appVersion")).toContain("v0.36.15");
   expect(read("../../../CHANGELOG.md")).toContain("## v0.36.15");});
 it("proxy: no manual gzip, 4h maps 1h, safe diag only",()=>{
   const edge=read("../../../supabase/functions/sifting-xauusd/index.ts");
   expect(edge).not.toContain('"Accept-Encoding"');
   expect(edge).toContain('H4: { interval: "1h"');
   expect(edge).toContain("upstream_status");
   expect(edge).toContain("bar_count");
   expect(edge).toContain("first_time");
   expect(edge).toContain("upstream_bad_body");
   // diag computed after all gates; key never in response construction
   expect(edge.indexOf("isAllowlistedOwner(user)"))
     .toBeLessThan(edge.indexOf("const diag"));});
 it("2h aggregates H1 buckets; 4h is direct tf=H4",async()=>{
   expect(siftingInterval("4h")).toBe("4h");
   const h=3_600_000, t0=Math.floor(Date.UTC(2026,0,1)/ (2*h))*(2*h);
   const rows=[0,1,2,3,4].map(i=>({t:t0+i*h,o:10+i,h:12+i,l:9+i,c:11+i,v:1}));
   const agg=aggregateSiftingBars(parseSiftingBars({candles:rows}),"2h");
   expect(agg).toHaveLength(3);
   expect(agg[0]).toMatchObject({time:t0,open:10,high:13,low:9,close:12,volume:2});
   let url="";
   const fetcher=(async(u:string)=>{url=u;return{ok:true,status:200,
     json:async()=>({symbol:"XAUUSD",tf:"H4",candles:rows})};}) as any;
   const hist=await fetchXauusdHistory("4h",{...owner,fetcher});
   expect(url).toContain("/candles?tf=H4&limit=1000");
   expect(hist).toHaveLength(5);});
 it("empty bars throw no_bars with diag code",async()=>{
   const fetcher=(async()=>({ok:true,status:200,json:async()=>(
     {symbol:"XAUUSD",tf:"M15",candles:[]})})) as any;
   await expect(fetchXauusdHistory("15m",{...owner,fetcher}))
     .rejects.toMatchObject({code:"no_bars"});
   await fetchXauusdHistory("15m",{...owner,fetcher}).catch((e)=>{
     expect(e).toBeInstanceOf(XauusdFeedError);
     expect(e.message).toBe("no_bars \u00b7 bars 0");});});
 it("proxy error surfaces code, app shows it",async()=>{
   const fetcher=(async()=>({ok:false,status:502,json:async()=>(
     {error:"upstream_bad_body",diag:{upstream_status:200,bar_count:0}})})) as any;
   await expect(fetchXauusdHistory("15m",{...owner,fetcher}))
     .rejects.toMatchObject({code:"upstream_bad_body"});
   const app=read("../src/App.tsx");
   expect(app).toContain("<code dir=\"ltr\">{error}</code>");});
});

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
describe("v0.36.3 XAUUSD no usable bars",()=>{
 it("version",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.3");
   expect(makeT("ar")("appVersion")).toContain("v0.36.3");
   expect(read("../../../CHANGELOG.md")).toContain("## v0.36.3");});
 it("proxy: no manual gzip, 4h maps 1h, safe diag only",()=>{
   const edge=read("../../../supabase/functions/sifting-xauusd/index.ts");
   expect(edge).not.toContain('"Accept-Encoding"');
   expect(edge).toContain('interval === "4h" ? "1h"');
   expect(edge).toContain("upstream_status");
   expect(edge).toContain("bar_count");
   expect(edge).toContain("first_time");
   expect(edge).toContain("upstream_bad_body");
   // diag computed after all gates; key never in response construction
   expect(edge.indexOf("isAllowlistedOwner(user)"))
     .toBeLessThan(edge.indexOf("const diag"));});
 it("4h fetches 1h and aggregates UTC buckets",async()=>{
   expect(siftingInterval("4h")).toBe("1h");
   const h=3_600_000, t0=Math.floor(Date.UTC(2026,0,1)/ (4*h))*(4*h);
   const rows=[0,1,2,3,4].map(i=>({t:t0+i*h,o:10+i,h:12+i,l:9+i,c:11+i,v:1}));
   const agg=aggregateSiftingBars(parseSiftingBars({data:rows}),"4h");
   expect(agg).toHaveLength(2);
   expect(agg[0]).toMatchObject({time:t0,open:10,high:15,low:9,close:14,volume:4});
   let url="";
   const fetcher=(async(u:string)=>{url=u;return{ok:true,status:200,
     json:async()=>({data:rows,diag:{upstream_status:200,bar_count:5}})};}) as any;
   const hist=await fetchXauusdHistory("4h",{...owner,fetcher});
   expect(url).toContain("interval=1h");
   expect(hist).toHaveLength(2);});
 it("empty bars throw no_bars with diag code",async()=>{
   const fetcher=(async()=>({ok:true,status:200,json:async()=>(
     {data:[],diag:{upstream_status:200,bar_count:0,first_time:null,last_time:null}})})) as any;
   await expect(fetchXauusdHistory("15m",{...owner,fetcher}))
     .rejects.toMatchObject({code:"no_bars"});
   await fetchXauusdHistory("15m",{...owner,fetcher}).catch((e)=>{
     expect(e).toBeInstanceOf(XauusdFeedError);
     expect(e.message).toBe("no_bars \u00b7 upstream 200 \u00b7 bars 0");});});
 it("proxy error surfaces code, app shows it",async()=>{
   const fetcher=(async()=>({ok:false,status:502,json:async()=>(
     {error:"upstream_bad_body",diag:{upstream_status:200,bar_count:0}})})) as any;
   await expect(fetchXauusdHistory("15m",{...owner,fetcher}))
     .rejects.toMatchObject({code:"upstream_bad_body"});
   const app=read("../src/App.tsx");
   expect(app).toContain("<code dir=\"ltr\">{error}</code>");});
});

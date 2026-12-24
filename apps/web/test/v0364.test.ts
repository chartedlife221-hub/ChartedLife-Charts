import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  fetchXauusdHistory, fetchXauusdQuote, parseSiftingBars,
  parseSiftingQuote, siftingTf,
} from "../src/feed/sifting.js";
import { makeT } from "../src/i18n.js";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
const owner={accessToken:"t",user:{email:"owner@example.com"},
  config:{personalFlag:true,proxyUrl:"https://proxy.example/sifting-xauusd",allowlist:"owner@example.com"}};
describe("v0.36.14 XAUUSD deployed contract alignment",()=>{
 it("version",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.18");
   expect(makeT("ar")("appVersion")).toContain("v0.36.18");
   expect(read("../../../CHANGELOG.md")).toContain("## v0.36.18");});
 it("tf mapping exact",()=>{
   expect(["1m","5m","15m","30m","1h","4h","1d","1w","1M"].map(i=>siftingTf(i as any)))
     .toEqual(["M1","M5","M15","M30","H1","H4","D1","W1","MN1"]);
   expect(siftingTf("3m")).toBe("M1");expect(siftingTf("2h")).toBe("H1");
   expect(siftingTf("12h")).toBe("H1");});
 it("candles request + shape",async()=>{
   let url="",init:any;
   const fetcher=(async(u:string,i:any)=>{url=u;init=i;return{ok:true,status:200,
     json:async()=>({symbol:"XAUUSD",tf:"M15",candles:[
       {t:2000,o:2,h:3,l:1,c:2.5,v:1},{t:1000,o:1,h:2,l:.5,c:1.5,v:2}]})};}) as any;
   const hist=await fetchXauusdHistory("15m",{...owner,fetcher});
   expect(url).toBe("https://proxy.example/sifting-xauusd/candles?tf=M15&limit=1000");
   expect(init.headers.Authorization).toBe("Bearer t");
   expect(hist.map(b=>b.time)).toEqual([1000000,2000000]);
   expect(parseSiftingBars({symbol:"XAUUSD",tf:"M15",candles:[]})).toEqual([]);});
 it("quote request + shape mid/ts",async()=>{
   let url="";
   const fetcher=(async(u:string)=>{url=u;return{ok:true,status:200,
     json:async()=>({symbol:"XAUUSD",bid:3600,ask:3602,mid:3601,ts:1700000000000})};}) as any;
   await expect(fetchXauusdQuote({...owner,fetcher}))
     .resolves.toMatchObject({price:3601,bid:3600,ask:3602,time:1700000000000});
   expect(url).toBe("https://proxy.example/sifting-xauusd/quote");
   expect(parseSiftingQuote({symbol:"XAUUSD",bid:10,ask:12,mid:11,ts:1700000000}))
     .toMatchObject({price:11,time:1700000000000});});
 it("function source contract, verify_jwt ON, secrets",()=>{
   const edge=read("../../../supabase/functions/sifting-xauusd/index.ts");
   expect(edge).toContain('path === "/candles"');
   expect(edge).toContain('path === "/quote"');
   expect(edge).toContain("unknown path ${path}");
   expect(edge).toContain('url.searchParams.get("tf")');
   expect(edge).toContain('url.searchParams.get("limit")');
   expect(edge).toContain('JSON.stringify({ symbol: "XAUUSD", tf, candles })');
   expect(edge).toContain('JSON.stringify({ symbol: "XAUUSD", bid, ask, mid, ts })');
   expect(edge).toContain("verify_jwt must stay ON");
   for(const k of ["SIFTING_API_KEY","SIFTING_PERSONAL_USE_CONFIRMED","XAUUSD_OWNER_ALLOWLIST"])
     expect(edge).toContain(k);
   expect(edge).not.toContain("/bars?symbol");
   const readme=read("../../../supabase/README-sifting-xauusd.md");
   expect(readme).toContain("verify_jwt ON");
   expect(readme).not.toContain("deploy sifting-xauusd --no-verify-jwt");
   const client=read("../src/feed/sifting.ts");
   expect(client).not.toContain("/bars?");
   expect(client).toContain("/candles?tf=");});
});

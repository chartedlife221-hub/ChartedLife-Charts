import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {makeT} from "../src/i18n.js";
import {clearXauusdHistoryCache,fetchXauusdHistory,xauusdRequestLimit,
  XAUUSD_HISTORY_BARS,XAUUSD_PROXY_MAX_LIMIT} from "../src/feed/sifting.js";
import {createReplay,replayRemaining} from "@chartedlife/chart-engine";
import {analyzeChart} from "@chartedlife/clats-core";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
const owner={accessToken:"t",user:{email:"owner@example.com"},
  config:{personalFlag:true,proxyUrl:"https://proxy.example/sifting-xauusd",allowlist:"owner@example.com"}};
const bars=(n:number,stepMs:number)=>Array.from({length:n},(_,i)=>{
  const base=3600+Math.sin(i/9)*25+(i%37);const t=1700000000000+i*stepMs;
  return {t,o:base,h:base+3,l:base-3,c:base+1,v:10};});
describe("v0.36.6 XAUUSD history depth",()=>{
 it("version",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.18");
  expect(makeT("ar")("appVersion")).toContain("v0.36.18");});
 it("request limits: 1000 direct, aggregates scaled, capped",()=>{
  expect(XAUUSD_HISTORY_BARS).toBe(1000);
  for(const i of ["1m","5m","15m","30m","1h","4h","1d","1w","1M"] as const)
    expect(xauusdRequestLimit(i)).toBe(1000);
  expect(xauusdRequestLimit("3m")).toBe(3000);
  expect(xauusdRequestLimit("2h")).toBe(2000);
  expect(xauusdRequestLimit("6h")).toBe(6000);
  expect(xauusdRequestLimit("12h")).toBe(XAUUSD_PROXY_MAX_LIMIT);});
 it("1000 bars loaded, sliced, cached; guest denied despite cache",async()=>{
  clearXauusdHistoryCache();let calls=0,url="";
  const fetcher=(async(u:string)=>{calls++;url=u;return{ok:true,status:200,
    json:async()=>({symbol:"XAUUSD",tf:"M15",candles:bars(1500,900000)})};}) as any;
  const hist=await fetchXauusdHistory("15m",{...owner,fetcher});
  expect(url).toContain("limit=1000");expect(hist).toHaveLength(1000);
  expect(hist[0]!.time).toBe(1700000000000+500*900000);
  expect(hist.every(c=>c.closed)).toBe(true); // CLATS-consumable
  const again=await fetchXauusdHistory("15m",{...owner,fetcher});
  expect(calls).toBe(1);expect(again).toHaveLength(1000);
  await expect(fetchXauusdHistory("15m",{user:null,accessToken:"t",fetcher,config:owner.config}))
    .rejects.toThrow("setup required");expect(calls).toBe(1);});
 it("12h aggregate: 12000 base -> 1000 display bars",async()=>{
  clearXauusdHistoryCache();let url="";
  const fetcher=(async(u:string)=>{url=u;return{ok:true,status:200,
    json:async()=>({symbol:"XAUUSD",tf:"H1",candles:bars(12000,3600000)})};}) as any;
  const hist=await fetchXauusdHistory("12h",{...owner,fetcher});
  expect(url).toContain("tf=H1&limit=12000");
  expect(hist.length).toBeGreaterThan(990);expect(hist.length).toBeLessThanOrEqual(1000);});
 it("replay 100 back + CLATS full depth on 1000 bars",async()=>{
  clearXauusdHistoryCache();
  const fetcher=(async()=>({ok:true,status:200,
    json:async()=>({symbol:"XAUUSD",tf:"M15",candles:bars(1000,900000)})})) as any;
  const hist=await fetchXauusdHistory("15m",{...owner,fetcher});
  const replay=createReplay(hist.length);
  expect(replay.index).toBe(899);expect(replayRemaining(replay)).toBe(100);
  const clats=analyzeChart(hist as any,900000);
  expect(clats).toBeTruthy();expect(clats.marks.length).toBeGreaterThan(0);});
 it("proxy cap + no H4 truncation + cache bound",()=>{
  const edge=read("../../../supabase/functions/sifting-xauusd/index.ts");
  expect(edge).toContain("Math.min(12_000");
  expect(edge).toContain("limit * plan!.factor + 100");
  expect(edge).not.toContain("Math.min(2000");
  expect(edge).toContain("cache.size >= 32");
  expect(read("../src/App.tsx")).toContain("prev.slice(-999)");
  expect(read("../src/App.tsx")).toContain("closed: true");});
});

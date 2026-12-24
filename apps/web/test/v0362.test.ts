import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseSiftingBars, parseSiftingQuote } from "../src/feed/sifting.js";
import { makeT } from "../src/i18n.js";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
describe("v0.36.13 XAUUSD personal repair",()=>{
 it("version",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.13");expect(read("../../../CHANGELOG.md")).toContain("## v0.36.13");});
 it("desc bars sorted asc, deduped, sec normalized",()=>{
  const bars=parseSiftingBars({data:[{t:3000,o:3,h:4,l:2,c:3.5,v:1},{t:1000,o:1,h:2,l:.5,c:1.5},{t:1000,o:1,h:2,l:.5,c:1.6}]});
  expect(bars.map(b=>b.time)).toEqual([1000000,3000000]);expect(bars[0]!.close).toBe(1.6);});
 it("quote b/a fields",()=>{expect(parseSiftingQuote({data:{s:"XAUUSD",b:3600,a:3602,t:1700000000}})).toMatchObject({price:3601,bid:3600,ask:3602,time:1700000000000});});
 it("proxy desc recent, canvas renders owner, error distinct",()=>{
  const edge=read("../../../supabase/functions/sifting-xauusd/index.ts");
  expect(edge).toContain("order=desc");expect(edge).toContain("TF_UPSTREAM");
  const app=read("../src/App.tsx");
  expect(app).toContain('symbol === "XAUUSD" && xauusdPersonalAccess && status !== "error"');
  expect(app).toContain('xauusdPersonalAccess ? "xauusdError"');
  expect(app).toContain("if (!history.length)");
  expect(makeT("ar")("xauusdError")).toContain("خطأ");});
});

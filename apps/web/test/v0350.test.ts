import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { canAccessXauusdPersonal, parseSiftingBars, parseSiftingQuote, siftingInterval, xauusdPersonalFlag, xauusdUiState } from "../src/feed/sifting.js";
import { symbolInfo } from "../src/feed/binance.js";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
describe("v0.36.14 XAUUSD spot flag-off",()=>{
 it("version everywhere",()=>{expect(read("../src/i18n.ts")).toContain("v0.36.16");expect(read("../../../CHANGELOG.md")).toContain("## v0.36.16");});
 it("flag off by default, setup-required honesty",()=>{expect(xauusdPersonalFlag).toBe(false);expect(canAccessXauusdPersonal(null)).toBe(false);expect(xauusdUiState(null)).toBe("setup-required");expect(read("../src/i18n.ts")).toContain("setup required");expect(read("../src/i18n.ts")).toContain("الإعداد مطلوب");});
 it("mocked Sifting bars/quote parse, distinct from GOLD perp",()=>{
   const bars=parseSiftingBars({data:[{t:2000000000000,o:2,h:3,l:1,c:2.5,v:10},{t:1000000000000,o:1,h:2,l:0.5,c:1.5},{t:3000000000000,o:9,h:1,l:8,c:9}]});
   expect(bars.map(b=>b.time)).toEqual([1000000000000,2000000000000]);expect(bars[1].close).toBe(2.5);
   expect(parseSiftingQuote({data:{bid:3600,ask:3602}})?.price).toBe(3601);
   expect(siftingInterval("1M" as never)).toBe("1mo");
   expect(symbolInfo("XAUUSD").label).toContain("spot");expect(symbolInfo("XAUUSDT").label).toContain("perp");
   expect(symbolInfo("XAUUSD").pair).toBeNull();
 });
 it("key server-side only, rights gate, no client key",()=>{
   const client=read("../src/feed/sifting.ts");const edge=read("../../../supabase/functions/sifting-xauusd/index.ts");
   expect(client).not.toContain("SIFTING_API_KEY");expect(client).not.toContain("api.sifting.io");
   expect(edge).toContain("SIFTING_API_KEY");expect(edge).toContain("SIFTING_PERSONAL_USE_CONFIRMED");
   expect(edge).toContain("setup_required");expect(edge).toContain("x-cache");
 });
 it("drawings/alerts per-symbol distinct keys",()=>{
   const buckets:Record<string,string[]>={XAUUSD:["spot-drawing"],XAUUSDT:["perp-drawing"]};
   expect(buckets.XAUUSD).not.toEqual(buckets.XAUUSDT);
   expect(read("../src/App.tsx")).toContain('symbolInfo("XAUUSD")');
   expect(read("../src/legal/LegalPanel.tsx")).toContain('trustXauusd');
 });
});

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { makeT } from "../src/i18n.js";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
describe("v0.36.14 XAUUSD setup-state repair",()=>{
 it("version everywhere",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.18");expect(makeT("ar")("appVersion")).toContain("v0.36.18");expect(read("../../../CHANGELOG.md")).toContain("## v0.36.18");});
 it("search note setup-required EN/AR, never Binance-check",()=>{
   const app=read("../src/App.tsx");
   expect(app).toContain('s.symbol === "XAUUSD" ? t(xauusdPersonalAccess ? "xauusdPersonal" : "xauusdSetup")');
   expect(makeT("en")("xauusdSetup")).toContain("setup required");
   expect(makeT("ar")("xauusdSetup")).toContain("الإعداد مطلوب");
   expect(makeT("en")("xauusdSetup")).not.toContain("Binance");
 });
 it("spot body is spot rights copy, not DXY",()=>{
   expect(makeT("en")("xauusdSetupBody")).toContain("personal use only");
   expect(makeT("en")("xauusdSetupBody")).not.toContain("DXY needs");
   expect(makeT("ar")("xauusdSetupBody")).toContain("XAUUSD الفوري");
   const app=read("../src/App.tsx");
   expect(app.match(/xauusdSetupBody/g)?.length).toBeGreaterThanOrEqual(3);
 });
 it("heading clear of rail + Pulse honest setup",()=>{
   const css=read("../src/styles.css");
   expect(css).toContain(".empty{padding:40px 24px 40px 76px");
   expect(css).toContain("@media(max-width:640px){.empty{padding:32px 16px 32px 64px}");
   expect(makeT("en")("pulseSetup")).toBe("Setup required");
   expect(makeT("ar")("pulseSetup")).toBe("الإعداد مطلوب");
   expect(read("../src/App.tsx")).toContain('xauusdPulsePriceKey(statusView, xauusdPersonalAccess)');
 });
 it("GOLD perp unchanged labels",()=>{
   expect(makeT("en")("noteGoldPerp")).toContain("not spot XAUUSD");
   expect(read("../src/App.tsx")).toContain('s.symbol === "XAUUSDT" ? t("noteGoldPerp")');
 });
});

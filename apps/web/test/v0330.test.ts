import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
describe("v0.36.14 R2-B guards",()=>{
 it("version + grid6 + links + screener + tools wired",()=>{
  const app=read("../src/App.tsx"), css=read("../src/styles.css"), i18n=read("../src/i18n.ts");
  expect(i18n).toContain("v0.36.15");
  expect(app).toContain("[1, 2, 4, 6]");
  expect(app).toContain("applyLinkedSymbol");
  expect(app).toContain("ScreenerPanel");
  expect(app).toContain("fetchScreenerTickers");
  expect(app).toContain('kind === "unsupported"');
  expect(app).toContain("pitchfork");
  expect(app).toContain("fibchannel");
  expect(css).toContain("grid-6");
  expect(css).toContain("screener-table");
 });
});

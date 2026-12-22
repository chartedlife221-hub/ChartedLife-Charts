import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { makeT } from "../src/i18n";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");

describe("v0.30.11 symbol/timeframe persistence", () => {
  it("version guards EN/AR", () => {
    expect(makeT("en")("appVersion")).toContain("v0.30.11");
    expect(makeT("ar")("appVersion")).toContain("v0.30.11");
  });
  it("restores last symbol (GOLD=XAUUSDT) after refresh, share link wins", () => {
    expect(app).toContain('loadStored("chartedlife.symbol")');
    expect(app).toContain("if (INITIAL_SHARE) return initialSymbol");
  });
  it("restores last timeframe after refresh", () => {
    expect(app).toContain('loadStored("chartedlife.interval")');
  });
  it("saves symbol+interval on every change", () => {
    expect(app).toContain('saveJson("chartedlife.symbol", symbol)');
    expect(app).toContain('saveJson("chartedlife.interval", interval)');
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isTickStale, TICK_STALE_MS } from "../src/feed/binance.js";
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const sync = readFileSync(new URL("../src/auth/sync.ts", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
describe("v0.21.0 batched quiet pack", () => {
  it("Pulse collapsed one row, tap expand, distance only near", () => {
    expect(app).toContain("pulseExpanded");
    expect(app).toContain("nearestNear");
    expect(css).toContain(".pulse-strip.collapsed{min-height:44px");
    expect(css).toContain(".pulse-strip.collapsed .pulse-fx{display:none}");
  });
  it("smaller zoom/cursor, OHLC ellipsis, Arabic footer wraps", () => {
    expect(css).toContain(".chart-controls button{width:38px;height:38px");
    expect(css).toContain('[dir="rtl"] .footer-copy{white-space:normal');
  });
  it("timezone label + labelled countdown", () => {
    expect(canvas).toContain("Kuwait GMT+3");
    expect(canvas).toContain("◷ ${countdown}");
  });
  it("sync revision guard + storage surface", () => {
    expect(sync).toContain("SyncConflictError");
    expect(sync).toContain("currentRev !== expectedRev");
    expect(app).toContain("chartedlife:storage-error");
    expect(app).toContain("cloudRevRef");
  });
  it("tick watchdog stale logic", () => {
    expect(isTickStale(1000, 1000 + TICK_STALE_MS + 1)).toBe(true);
    expect(isTickStale(1000, 2000)).toBe(false);
    expect(isTickStale(0, 999999)).toBe(false);
  });
  it("README honest current claims", () => {
    expect(readme).toContain("v0.30.11 beta");
    expect(readme).toContain("never claim unlimited");
    expect(readme).not.toContain("per symbol+timeframe");
  });
});

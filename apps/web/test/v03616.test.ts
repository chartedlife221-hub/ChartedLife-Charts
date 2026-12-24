import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";
import {
  findIdenticalActiveAlert, quickAlertPrefill, quickAlertTargetFor,
  validQuickAlertTarget,
} from "../src/alerts/quickAlert.js";
import type { PriceAlert } from "@chartedlife/chart-engine";

const read = (r: string) => readFileSync(new URL(r, import.meta.url), "utf8");
const app = read("../src/App.tsx");
const css = read("../src/styles.css");
const legal = read("../src/legal/LegalPanel.tsx");

// v0.36.18: alert-from-watchlist-row polish (bell existed since
// v0.32; this batch adds dedupe, disabled no-price bell, 44px
// target, Escape cancel), Trust comparison refresh to dated
// 2026-12-24 facts, and a measured performance section. Rendered
// pixels are NOT proven here — live audit after Founder-approved
// push/deploy decides.
describe("v0.36.18 watchlist-row alert + trust + perf", () => {
  it("version everywhere EN/AR", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.18");
    expect(makeT("ar")("appVersion")).toContain("v0.36.18");
    expect(PWA_VERSION).toBe("v0.36.18");
    expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.18"');
    expect(read("../../../README.md")).toContain("v0.36.18 beta");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.18");
  });

  it("prefill: row symbol + live price, +0.5% above, no symbol switch", () => {
    const draft = quickAlertPrefill("ETHUSDT", "ETH/USDT", 200);
    expect(draft).toMatchObject({ sym: "ETHUSDT", label: "ETH/USDT", current: 200, direction: "above", done: false });
    expect(Number(draft!.target)).toBeCloseTo(201);
    expect(Number(quickAlertTargetFor(200, "below"))).toBeCloseTo(199);
    // Bell opens the sheet for the row only; switching stays on the
    // row's main button.
    expect(app).toContain("quickAlertPrefill(sym, s2.label, tick?.price, s2.tickSize ? Number(s2.tickSize) : undefined)");
    expect(app).toContain("symbol: quickAlert.sym");
  });

  it("no live price (DXY): no draft, bell disabled with honest reason", () => {
    expect(quickAlertPrefill("DXY", "DXY", null)).toBeNull();
    expect(quickAlertPrefill("DXY", "DXY", undefined)).toBeNull();
    expect(quickAlertPrefill("DXY", "DXY", 0)).toBeNull();
    expect(app).toContain("disabled={!tick || !(tick.price > 0)}");
    expect(app).toContain('t("alertQuickNoPrice", { label: s2.label })');
    expect(makeT("en")("alertQuickNoPrice", { label: "DXY" })).toContain("No live price");
    expect(makeT("ar")("alertQuickNoPrice", { label: "DXY" })).toContain("لا سعر حي");
  });

  it("target validation: editable, must sit on the chosen side", () => {
    expect(validQuickAlertTarget(200, "above", "210")).toBe(210);
    expect(validQuickAlertTarget(200, "above", "200")).toBeNull();
    expect(validQuickAlertTarget(200, "above", "190")).toBeNull();
    expect(validQuickAlertTarget(200, "below", "190")).toBe(190);
    expect(validQuickAlertTarget(200, "below", "210")).toBeNull();
    expect(validQuickAlertTarget(200, "above", "")).toBeNull();
    expect(validQuickAlertTarget(200, "above", "abc")).toBeNull();
  });

  it("dedupe: identical active alert blocks, paused/triggered do not", () => {
    const base: PriceAlert = {
      id: "a1", symbol: "ETHUSDT", condition: "above", price: 210,
      state: "active", createdAt: 1,
    };
    expect(findIdenticalActiveAlert([base], "ETHUSDT", "above", 210)?.id).toBe("a1");
    expect(findIdenticalActiveAlert([base], "ETHUSDT", "below", 210)).toBeUndefined();
    expect(findIdenticalActiveAlert([base], "BTCUSDT", "above", 210)).toBeUndefined();
    expect(findIdenticalActiveAlert([base], "ETHUSDT", "above", 211)).toBeUndefined();
    expect(findIdenticalActiveAlert([{ ...base, state: "paused" }], "ETHUSDT", "above", 210)).toBeUndefined();
    expect(findIdenticalActiveAlert([{ ...base, state: "triggered" }], "ETHUSDT", "above", 210)).toBeUndefined();
    // Sheet says so and disables create; functional guard keeps a
    // double-tap at exactly one alert.
    expect(app).toContain('t("alertQuickDuplicate"');
    expect(app).toContain("disabled={target === null || Boolean(duplicate)}");
    expect(makeT("en")("alertQuickDuplicate", { label: "ETH", price: "210" }))
      .toContain("no duplicate created");
    expect(makeT("ar")("alertQuickDuplicate", { label: "ETH", price: "210" }))
      .toContain("لم يُنشأ تكرار");
  });

  it("cancel clean (button, backdrop, Escape) + honest tab-open copy", () => {
    expect(app).toContain("if (quickAlert) {");
    expect(app).toContain('onClick={() => setQuickAlert(null)}>{t("cancel")}');
    expect(makeT("en")("alertQuickCurrent", { price: "1" })).toContain("tab is open");
    expect(makeT("en")("alertQuickTabOpen")).toContain("no server push yet");
    expect(makeT("ar")("alertQuickTabOpen")).toContain("لا دفع من الخادم");
    expect(makeT("ar")("alertFromRow", { label: "ETH" })).toContain("تنبيه");
  });

  it("bell is a 44px target phone + desktop dock; columns kept whole", () => {
    const tail = css.slice(css.lastIndexOf("v0.36.18 alert-from-watchlist-row"));
    expect(tail).toContain(".watch-row .watch-alert-btn{width:44px;min-width:44px;height:44px;min-height:44px}");
    expect(tail).toContain(".app.dock-open .watch-row .watch-alert-btn{width:44px");
    expect(tail).toContain(".watch-row .watch-alert-btn:disabled{opacity:.38");
    // Phone price/% stack nowrap; volume/sparkline yield by design.
    expect(css).toContain(".watch-row .watch-last,.watch-row .watch-chg{white-space:nowrap");
    expect(css).toContain(".watch-row .watch-vol{display:none}");
    // Zones/footer/GOLD-subtitle protections untouched.
    expect(css).toContain(".watch-scroll{flex:1 1 auto");
    expect(css).toContain(".watch-row .search-main>.proxy-note{grid-column:1/-1;");
  });

  it("trust comparison: dated caps both ways, TV wins named, no overclaim", () => {
    const en = makeT("en");
    const ar = makeT("ar");
    expect(en("trustCompareNote")).toContain("checked 2026-12-24");
    expect(en("trustCompareNote")).toContain("not a complete TradingView replacement");
    expect(en("trustRowDrawings")).toContain("30 per chart");
    expect(en("trustRowDrawings")).toContain("500 per symbol");
    expect(en("trustRowTools")).toContain("19 drawing tools");
    expect(en("trustRowIndicators")).toContain("2 per chart");
    expect(en("trustRowIndicators")).toContain("12 instances from 20 kinds");
    expect(en("trustRowLayout")).toContain("1 chart, 1 layout");
    expect(en("trustRowLayout")).toContain("6 panes");
    expect(en("trustRowWatchlist")).toContain("30 symbols");
    expect(en("trustRowWatchlist")).toContain("10 lists, 50 symbols per list");
    expect(en("trustRowWatchlist")).toContain("vendor-claimed, checked 2026-12-24");
    expect(en("trustRowAlerts")).toContain("TradingView wins server alerts");
    expect(en("trustRowAlerts")).toContain("3 server price alerts, expiring after 1 month");
    expect(en("trustRowAlerts")).toContain("tab-open alerts only");
    expect(en("trustRowAds")).toContain("Ads and upgrade prompts");
    expect(en("trustRowData")).toContain("TradingView wins data breadth");
    expect(en("trustRowData")).toContain("Binance XAUUSDT perpetual, not spot");
    expect(en("trustRowData")).toContain("DXY not connected");
    expect(en("trustRowPine")).toContain("TradingView wins");
    expect(en("trustRowPhone")).toContain("Arabic RTL interface (audited)");
    expect(en("trustRowPhone")).toContain("legal body and CLATS analysis stay English");
    for (const key of ["trustRowDrawings", "trustRowTools", "trustRowIndicators",
      "trustRowLayout", "trustRowWatchlist", "trustRowAlerts", "trustRowAds",
      "trustRowPhone", "trustRowData", "trustRowPine"] as const) {
      expect(en(key).split(" | ")).toHaveLength(3);
      expect(ar(key).split(" | ")).toHaveLength(3);
      expect(ar(key)).not.toBe(en(key));
      expect(en(key).toLowerCase()).not.toContain("unlimited");
    }
    expect(ar("trustCompareNote")).toContain("2026-12-24");
    expect(ar("trustRowWatchlist")).toContain("حسب ادعاء المورّد");
    expect(legal).toContain('"trustRowLayout", "trustRowWatchlist"');
  });

  it("trust perf: measured numbers + method, no FPS/memory/competitor claim", () => {
    const en = makeT("en");
    const ar = makeT("ar");
    expect(en("trustPerfH")).toContain("2026-12-24");
    expect(legal).toContain("TRUST_PERF");
    expect(legal).toContain('t("trustPerf", TRUST_PERF)');
    const perf = en("trustPerf", { js: "287", css: "24", total: "311", ms500: "0.3", ms5000: "0.8" });
    expect(perf).toContain("287 KB gzip");
    expect(perf).toContain("EMA20+RSI14+MACD+VWAP");
    expect(perf).toContain("500 candles");
    expect(perf).toContain("5,000 candles");
    expect(en("trustPerfMethod")).toContain("production build measured 2026-12-24");
    expect(en("trustPerfMethod")).toContain("synthetic-candle benchmark in Node");
    expect(en("trustPerfMethod")).toContain("No browser FPS or memory claim");
    expect(ar("trustPerfH")).toContain("2026-12-24");
    expect(ar("trustPerfMethod")).toContain("npm run perf");
    expect(ar("trustPerfMethod")).not.toBe(en("trustPerfMethod"));
    // Stated rounded numbers are the measured ones (exact bytes in
    // PERFORMANCE.json / changelog), never competitor numbers.
    const m = legal.match(/TRUST_PERF = \{ js: "(\d+)", css: "(\d+)", total: "(\d+)", ms500: "([\d.]+)", ms5000: "([\d.]+)" \}/);
    expect(m).not.toBeNull();
    expect(Number(m![1]) + Number(m![2])).toBeGreaterThanOrEqual(Number(m![3]) - 1);
    expect(en("trustPerfMethod")).not.toContain("TradingView");
  });
});

import { describe, expect, it } from "vitest";
import {
  buildDrawingsExport, createLayout, gridFeedKeys,
  measureLabelLayout, measurePillHitBox, mergeImportedDrawings,
  mergeWatchlistSymbols, normalizeGridPanes, paneCrosshairTimes,
  parseImportText, setGridPane, validateLayouts, validatePaneCount,
  visiblePaneCount, type Drawing,
} from "../src/index.js";

const drawing = (id: string): Drawing => ({
  id, kind: "trendline",
  a: { time: 1_700_000_000_000, price: 100 },
  b: { time: 1_700_003_600_000, price: 110 },
  color: "#f0b90b", width: 2, lineStyle: "solid",
});
const KNOWN = new Set([
  "BTCUSDT", "ETHUSDT", "SOLUSDT", "XAUUSDT", "PAXGUSDT", "DXY",
]);

describe("v0.29 grid state", () => {
  it("pane count validates + migrates legacy split", () => {
    expect(validatePaneCount(4)).toBe(4);
    expect(validatePaneCount(2)).toBe(2);
    expect(validatePaneCount(3)).toBe(1);
    expect(validatePaneCount(undefined, true)).toBe(2);
    expect(validatePaneCount("4", false)).toBe(1);
  });

  it("phone stays single, desktop shows the grid", () => {
    expect(visiblePaneCount(4, 540)).toBe(1);
    expect(visiblePaneCount(4, 899)).toBe(1);
    expect(visiblePaneCount(4, 900)).toBe(4);
    expect(visiblePaneCount(2, 1920)).toBe(2);
    expect(visiblePaneCount(1, 1920)).toBe(1);
  });

  it("panes normalise to 6 slots, setGridPane patches one", () => {
    const panes = normalizeGridPanes([
      { symbol: "btcusdt", interval: "5m" }, { symbol: "bad symbol!" },
      null, { symbol: "SOLUSDT", interval: "bogus" },
    ]);
    expect(panes).toHaveLength(6);
    expect(panes[0]).toEqual({ symbol: "BTCUSDT", interval: "5m" });
    expect(panes[1]!.symbol).toBe("ETHUSDT");
    expect(panes[3]).toEqual({ symbol: "SOLUSDT", interval: "15m" });
    const next = setGridPane(panes, 2, { symbol: "ETHUSDT", interval: "4h" });
    expect(next[2]).toEqual({ symbol: "ETHUSDT", interval: "4h" });
    expect(setGridPane(panes, 9, { symbol: "ETHUSDT" })).toEqual(panes);
  });

  it("feed keys dedupe identical panes", () => {
    expect(gridFeedKeys([
      { symbol: "BTCUSDT", interval: "15m" },
      { symbol: "BTCUSDT", interval: "15m" },
      { symbol: "BTCUSDT", interval: "1h" },
      { symbol: "ETHUSDT", interval: "15m" },
    ])).toEqual(["BTCUSDT|15m", "BTCUSDT|1h", "ETHUSDT|15m"]);
  });

  it("crosshair mirrors only when sync is on", () => {
    expect(paneCrosshairTimes(4, 1, 123, true))
      .toEqual([123, 123, 123, 123]);
    expect(paneCrosshairTimes(4, 1, 123, false))
      .toEqual([null, 123, null, null]);
    expect(paneCrosshairTimes(2, 0, null, true)).toEqual([null, null]);
  });

  it("layouts keep 4 panes + sync flag, old layouts still load", () => {
    const capture = {
      name: "Grid", chartType: "candles" as const, indicators: [],
      showClats: false, drawingsVisible: true, syncCrosshair: true,
      panes: [
        { symbol: "BTCUSDT", interval: "15m" as const },
        { symbol: "ETHUSDT", interval: "1h" as const },
        { symbol: "XAUUSDT", interval: "15m" as const },
        { symbol: "SOLUSDT", interval: "4h" as const },
        { symbol: "DOGEUSDT", interval: "1d" as const },
      ],
    };
    const made = createLayout([], capture, "g1", 100)!;
    expect(made[0]!.panes).toHaveLength(5);
    expect(made[0]!.syncCrosshair).toBe(true);
    const round = validateLayouts(JSON.parse(JSON.stringify(made)));
    expect(round[0]!.panes).toHaveLength(5);
    expect(round[0]!.syncCrosshair).toBe(true);
    const legacy = validateLayouts([{
      id: "old", name: "Old", chartType: "candles", indicators: [],
      showClats: false, drawingsVisible: true, updatedAt: 1,
      panes: [{ symbol: "BTCUSDT", interval: "15m" },
        { symbol: "ETHUSDT", interval: "1h" }],
    }]);
    expect(legacy[0]!.panes).toHaveLength(2);
    expect(legacy[0]!.syncCrosshair).toBeUndefined();
  });
});

describe("v0.29 import parse/map", () => {
  it("TradingView comma list maps, unmapped reported honestly", () => {
    const preview = parseImportText(
      "###Crypto\nBINANCE:BTCUSDT,BINANCE:ETHUSDT,NASDAQ:AAPL,FX:EURUSD",
      KNOWN);
    expect(preview?.kind).toBe("watchlist");
    if (preview?.kind !== "watchlist") throw new Error("kind");
    expect(preview.mapped.map((m) => m.symbol))
      .toEqual(["BTCUSDT", "ETHUSDT"]);
    expect(preview.unmapped).toEqual(["NASDAQ:AAPL", "FX:EURUSD"]);
  });

  it("quote variants + bare base map; spot gold never maps to perp", () => {
    const preview = parseImportText(
      "BINANCE:BTCUSD, SOL, BTC/USDT, OANDA:XAUUSD, BINANCE:ETHUSDT.P",
      KNOWN);
    if (preview?.kind !== "watchlist") throw new Error("kind");
    expect(preview.mapped.map((m) => m.symbol))
      .toEqual(["BTCUSDT", "SOLUSDT", "ETHUSDT"]);
    expect(preview.unmapped).toEqual(["OANDA:XAUUSD"]);
  });

  it("CSV with Symbol header reads first column only", () => {
    const preview = parseImportText(
      "Symbol,Description,Price\nBINANCE:BTCUSDT,Bitcoin USD,100\nNASDAQ:AAPL,Apple Inc,200",
      KNOWN);
    if (preview?.kind !== "watchlist") throw new Error("kind");
    expect(preview.mapped.map((m) => m.symbol)).toEqual(["BTCUSDT"]);
    expect(preview.unmapped).toEqual(["NASDAQ:AAPL"]);
  });

  it("own export round-trips drawings/watchlist/layouts", () => {
    const exported = JSON.stringify({
      app: "ChartedLife Charts", exportedAt: "2026-12-21T00:00:00Z",
      watchlist: ["BTCUSDT", "SOLUSDT"],
      drawings: {
        "chartedlife.drawings.BTCUSDT": [drawing("d1"), drawing("d2")],
        "chartedlife.drawings.ETHUSDT": [drawing("d3")],
        "chartedlife.drawings.bad symbol": [drawing("d4")],
      },
      alerts: [], layouts: [{
        id: "l1", name: "G", chartType: "candles", indicators: [],
        showClats: false, drawingsVisible: true, updatedAt: 1,
        panes: [{ symbol: "BTCUSDT", interval: "15m" }],
      }],
      settings: { chartType: "heikin", indicatorInstances: [] },
    });
    const preview = parseImportText(exported, KNOWN);
    expect(preview?.kind).toBe("charts-export");
    if (preview?.kind !== "charts-export") throw new Error("kind");
    expect(preview.drawingCount).toBe(3);
    expect(Object.keys(preview.drawingsBySymbol).sort())
      .toEqual(["BTCUSDT", "ETHUSDT"]);
    expect(preview.watchlist).toEqual(["BTCUSDT", "SOLUSDT"]);
    expect(preview.layouts).toHaveLength(1);
    expect(preview.chartType).toBe("heikin");
  });

  it("per-symbol drawings export round-trips", () => {
    const text = JSON.stringify(buildDrawingsExport(
      "BTCUSDT", [drawing("x1")], "2026-12-21T00:00:00Z"));
    const preview = parseImportText(text, KNOWN);
    expect(preview?.kind).toBe("drawings");
    if (preview?.kind !== "drawings") throw new Error("kind");
    expect(preview.symbol).toBe("BTCUSDT");
    expect(preview.drawingCount).toBe(1);
    expect(preview.drawingsBySymbol.BTCUSDT![0]!.id).toBe("x1");
  });

  it("garbage imports parse to null, merge never overwrites", () => {
    expect(parseImportText("", KNOWN)).toBeNull();
    expect(parseImportText("{not json", KNOWN)?.kind).toBe("watchlist");
    const existing = [drawing("keep")];
    const merged = mergeImportedDrawings(
      existing, [drawing("keep"), drawing("new")]);
    expect(merged.added).toBe(1);
    expect(merged.skipped).toBe(1);
    expect(merged.drawings.map((d) => d.id)).toEqual(["keep", "new"]);
    const watch = mergeWatchlistSymbols(["BTCUSDT"], ["BTCUSDT", "SOLUSDT"]);
    expect(watch).toEqual({
      watchlist: ["BTCUSDT", "SOLUSDT"], added: 1, skipped: 1,
    });
  });
});

describe("v0.29 measure pill clamp", () => {
  it("pill box stays inside plot even when B is past the edge", () => {
    // Phone plot 468px, B released over the price axis at x=500.
    const at = measureLabelLayout(500, 170, 468);
    const textRight = at.align === "right" ? at.x
      : at.align === "center" ? at.x + 85 : at.x + 170;
    expect(textRight + 6).toBeLessThanOrEqual(468 - 4);
    const box = measurePillHitBox(500, 200, 170, 468);
    expect(box.right - 10).toBeLessThanOrEqual(468 - 4);
    expect(box.left + 10).toBeGreaterThanOrEqual(54);
  });

  it("left-edge and centre pills clamp clear of the rail", () => {
    const at = measureLabelLayout(20, 260, 296);
    const textLeft = at.align === "center" ? at.x - 130 : at.x;
    expect(textLeft - 6).toBeGreaterThanOrEqual(54);
    const box = measurePillHitBox(280, 200, 170, 296);
    // Flipped-left pill is tappable where it actually renders.
    expect(box.left).toBeLessThan(280 - 170);
    expect(box.right).toBeGreaterThan(280 - 20);
    expect(box.top).toBeLessThan(200 - 14);
    expect(box.bottom).toBeGreaterThan(200 - 14);
  });
});

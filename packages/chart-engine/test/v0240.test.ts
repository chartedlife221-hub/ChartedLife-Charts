import { describe, expect, it } from "vitest";
import {
  MAX_LAYOUTS, createLayout, deleteLayout, groupWatchRows, renameLayout,
  shortcutAction, sortWatchRows, sparklinePoints, splitFits,
  validateLayouts, validateWatchSort, watchSection,
} from "../src/workspace.js";
import { decodeShareHash, encodeShareHash, shareFooterLines } from "../src/share.js";

const capture = {
  name: "Gold + BTC", chartType: "candles" as const, indicators: [],
  showClats: true, drawingsVisible: true,
  panes: [
    { symbol: "XAUUSDT", interval: "15m" as const },
    { symbol: "BTCUSDT", interval: "1h" as const },
  ],
};

describe("v0.24 layouts", () => {
  it("create/rename/delete + cap", () => {
    const one = createLayout([], capture, "l1", 100)!;
    expect(one[0]).toMatchObject({ name: "Gold + BTC", panes: capture.panes });
    expect(renameLayout(one, "l1", "  Renamed  ", 200)[0]!.name).toBe("Renamed");
    expect(renameLayout(one, "l1", "   ", 200)[0]!.name).toBe("Gold + BTC");
    expect(deleteLayout(one, "l1")).toEqual([]);
    const full = Array.from({ length: MAX_LAYOUTS }, (_, i) => ({ ...one[0]!, id: `l${i}` }));
    expect(createLayout(full, capture, "over", 1)).toBeNull();
    expect(MAX_LAYOUTS).toBe(20);
  });
  it("validate untrusted synced layouts per item", () => {
    const out = validateLayouts([
      { id: "a", name: "x".repeat(80), panes: [{ symbol: "btcusdt", interval: "bogus" }, { symbol: "ETHUSDT", interval: "4h" }, { symbol: "SOLUSDT", interval: "1d" }], chartType: "nope", indicators: [{ id: "i", kind: "rsi", visible: true, params: { period: 9999 }, color: "#fff" }], showClats: "yes" },
      { id: "a", panes: [{ symbol: "BTCUSDT", interval: "15m" }] },
      { panes: [{ symbol: "!!", interval: "15m" }] },
      "junk", null,
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.name).toHaveLength(40);
    expect(out[0]!.panes).toEqual([
      { symbol: "BTCUSDT", interval: "15m" },
      { symbol: "ETHUSDT", interval: "4h" },
      { symbol: "SOLUSDT", interval: "1d" },
    ]);
    expect(out[0]!.chartType).toBe("candles");
    expect(out[0]!.showClats).toBe(false);
    expect(out[0]!.drawingsVisible).toBe(true);
    expect(validateLayouts("nope")).toEqual([]);
    expect(validateLayouts(undefined)).toEqual([]);
  });
  it("split fits desktop/landscape only", () => {
    expect(splitFits(1920)).toBe(true);
    expect(splitFits(900)).toBe(true);
    expect(splitFits(540)).toBe(false);
  });
});

describe("v0.24 shortcuts", () => {
  it("maps search/help/intervals/tools/delete/undo", () => {
    expect(shortcutAction({ key: "/" })).toEqual({ type: "search" });
    expect(shortcutAction({ key: "?" })).toEqual({ type: "help" });
    expect(shortcutAction({ key: "1" })).toEqual({ type: "interval", interval: "1m" });
    expect(shortcutAction({ key: "9" })).toEqual({ type: "interval", interval: "6h" });
    expect(shortcutAction({ key: "t" })).toEqual({ type: "tool", tool: "trendline" });
    expect(shortcutAction({ key: "L" })).toEqual({ type: "tool", tool: "longposition" });
    expect(shortcutAction({ key: "Delete" })).toEqual({ type: "delete" });
    expect(shortcutAction({ key: "z", ctrlKey: true })).toEqual({ type: "undo" });
    expect(shortcutAction({ key: "d", metaKey: true })).toEqual({ type: "duplicate" });
    expect(shortcutAction({ key: "Escape" })).toEqual({ type: "escape" });
  });
  it("never fires while typing or on browser combos", () => {
    expect(shortcutAction({ key: "/", targetTag: "INPUT" })).toBeNull();
    expect(shortcutAction({ key: "t", targetTag: "TEXTAREA" })).toBeNull();
    expect(shortcutAction({ key: "1", targetTag: "SELECT" })).toBeNull();
    expect(shortcutAction({ key: "t", targetEditable: true })).toBeNull();
    expect(shortcutAction({ key: "r", ctrlKey: true })).toBeNull();
    expect(shortcutAction({ key: "t", altKey: true })).toBeNull();
    expect(shortcutAction({ key: "0" })).toBeNull();
  });
});

describe("v0.24 watchlist", () => {
  it("sections gold/crypto/other", () => {
    expect(watchSection("XAUUSDT")).toBe("gold");
    expect(watchSection("DXY")).toBe("gold");
    expect(watchSection("BTCUSDT")).toBe("crypto");
    expect(watchSection("SOLUSDC")).toBe("crypto");
    expect(watchSection("AAPL")).toBe("other");
    const groups = groupWatchRows([
      { symbol: "BTCUSDT" }, { symbol: "XAUUSDT" }, { symbol: "ETHUSDT" },
    ]);
    expect(groups.map((g) => g.section)).toEqual(["gold", "crypto"]);
  });
  it("sort by change keeps missing tickers last, stable", () => {
    const rows = [
      { symbol: "A", changePct: 1 }, { symbol: "B" },
      { symbol: "C", changePct: 5 }, { symbol: "D", changePct: -2 },
    ];
    expect(sortWatchRows(rows, "changeDesc").map((r) => r.symbol)).toEqual(["C", "A", "D", "B"]);
    expect(sortWatchRows(rows, "changeAsc").map((r) => r.symbol)).toEqual(["D", "A", "C", "B"]);
    expect(sortWatchRows(rows, "name").map((r) => r.symbol)).toEqual(["A", "B", "C", "D"]);
    expect(validateWatchSort("bogus")).toBe("default");
  });
  it("sparkline from real closes only", () => {
    expect(sparklinePoints([])).toBe("");
    expect(sparklinePoints([5])).toBe("");
    expect(sparklinePoints([1, Number.NaN])).toBe("");
    const pts = sparklinePoints([1, 2, 3], 56, 18).split(" ");
    expect(pts).toHaveLength(3);
    expect(pts[0]).toContain(",16.5");
    expect(pts[2]).toContain(",1.5");
    expect(sparklinePoints([7, 7])).toContain(",9.0");
  });
});

describe("v0.24 share split/layout", () => {
  it("round-trips second pane + layout name, old links still decode", () => {
    const hash = encodeShareHash({
      symbol: "XAUUSDT", interval: "15m", clats: true,
      symbol2: "BTCUSDT", interval2: "1h", layoutName: "Gold + BTC",
    });
    expect(decodeShareHash(hash)).toEqual({
      symbol: "XAUUSDT", interval: "15m", clats: true,
      symbol2: "BTCUSDT", interval2: "1h", layoutName: "Gold + BTC",
    });
    expect(decodeShareHash("#s=BTCUSDT&tf=15m&clats=0")).toEqual({
      symbol: "BTCUSDT", interval: "15m", clats: false,
    });
    expect(decodeShareHash("#s=BTCUSDT&tf=15m&s2=bad!!")).toEqual({
      symbol: "BTCUSDT", interval: "15m", clats: false,
    });
  });
  it("footer stamps layout + GOLD perp honesty", () => {
    const lines = shareFooterLines({
      symbolLabel: "GOLD (XAUUSDT perp)", symbol: "XAUUSDT", interval: "15m",
      price: 2650, capturedAt: 0, layoutName: "Gold + BTC", siteUrl: "example.test",
    });
    expect(lines.join("\n")).toContain("Layout: Gold + BTC");
    expect(lines.join("\n")).toContain("not spot XAUUSD");
  });
});

import { describe, expect, it } from "vitest";
import {
  buildDrawingsExport, parseImportText, type Drawing,
} from "../src/index.js";

/**
 * R2-B: TradingView-style chart/layout/drawings JSON must return an
 * explicit unsupported preview (no documented export format), never
 * a silent null, an empty own-export, or a watchlist text misparse.
 * All payloads below are synthetic shapes invented for detection
 * tests — not copied TradingView payloads or schemas.
 */
const KNOWN = new Set(["BTCUSDT", "ETHUSDT", "SOLUSDT", "XAUUSDT"]);

const drawing = (id: string): Drawing => ({
  id, kind: "trendline",
  a: { time: 1_700_000_000_000, price: 100 },
  b: { time: 1_700_003_600_000, price: 110 },
  color: "#f0b90b", width: 2, lineStyle: "solid",
});

describe("R2-B unsupported foreign JSON", () => {
  it("layout-shaped JSON (charts/panes/sources) is unsupported", () => {
    const preview = parseImportText(JSON.stringify({
      name: "My layout",
      charts: [{
        symbol: "BINANCE:BTCUSDT", resolution: "15",
        panes: [{ sources: [{ type: "trendline", points: [1, 2] }] }],
      }],
    }), KNOWN);
    expect(preview?.kind).toBe("unsupported");
    if (preview?.kind !== "unsupported") throw new Error("kind");
    expect(preview.reason).toBe("tradingview-layout-json-undocumented");
    expect(preview.message).toContain("nothing was imported");
    expect(preview.drawingCount).toBe(0);
    expect(preview.drawingsBySymbol).toEqual({});
    expect(preview.symbolHints).toEqual(["BINANCE:BTCUSDT"]);
  });

  it("drawings-shaped JSON is unsupported, hints stay raw/unmapped", () => {
    const preview = parseImportText(JSON.stringify({
      symbol: "OANDA:XAUUSD",
      drawings: [{
        type: "horizontal_line", state: { price: 2400 },
        points: [{ time: 1, price: 2400 }],
        text: "BINANCE:ETHUSDT in a note must not become a hint",
      }],
    }), KNOWN);
    if (preview?.kind !== "unsupported") throw new Error("kind");
    expect(preview.reason).toBe("tradingview-drawings-json-undocumented");
    // Spot gold hint is reported raw only — never mapped to XAUUSDT,
    // and arbitrary text values never become symbol hints.
    expect(preview.symbolHints).toEqual(["OANDA:XAUUSD"]);
  });

  it("chart-shaped and library-envelope JSON are unsupported", () => {
    const chart = parseImportText(JSON.stringify({
      symbol: "BINANCE:ETHUSDT", resolution: "60",
      studies: [{ name: "RSI" }],
    }), KNOWN);
    if (chart?.kind !== "unsupported") throw new Error("kind");
    expect(chart.reason).toBe("tradingview-chart-json-undocumented");
    expect(chart.symbolHints).toEqual(["BINANCE:ETHUSDT"]);

    const envelope = parseImportText(JSON.stringify({
      name: "Saved", content: "{\"opaque\":true}",
      symbol: "BTCUSDT", resolution: "1D",
    }), KNOWN);
    if (envelope?.kind !== "unsupported") throw new Error("kind");
    expect(envelope.reason).toBe("tradingview-chart-json-undocumented");
  });

  it("foreign shape wins over a coincidental watchlist field", () => {
    const preview = parseImportText(JSON.stringify({
      watchlist: ["BTCUSDT"],
      charts: [{ symbol: "BINANCE:SOLUSDT", panes: [] }],
    }), KNOWN);
    expect(preview?.kind).toBe("unsupported");
  });

  it("unrecognised JSON is explicit, never watchlist-text misparsed", () => {
    const preview = parseImportText(
      JSON.stringify({ symbol: "BINANCE:BTCUSDT", note: "hello" }), KNOWN);
    if (preview?.kind !== "unsupported") throw new Error("kind");
    expect(preview.reason).toBe("unrecognized-json");
    expect(preview.symbolHints).toEqual(["BINANCE:BTCUSDT"]);
    const arrayOfObjects = parseImportText(
      JSON.stringify([{ symbol: "BINANCE:ETHUSDT" }]), KNOWN);
    expect(arrayOfObjects?.kind).toBe("unsupported");
  });

  it("symbol hints are deduped and capped", () => {
    const items = Array.from({ length: 80 }, (_, i) => ({
      symbol: `EX:SYM${i}`, studies: [],
    }));
    items.push({ symbol: "EX:SYM0", studies: [] });
    const preview = parseImportText(JSON.stringify({ charts: items }), KNOWN);
    if (preview?.kind !== "unsupported") throw new Error("kind");
    expect(preview.symbolHints).toHaveLength(50);
    expect(new Set(preview.symbolHints).size).toBe(50);
  });
});

describe("R2-B existing imports still work", () => {
  it("own charts export round-trips (app marker wins)", () => {
    const preview = parseImportText(JSON.stringify({
      app: "ChartedLife Charts",
      watchlist: ["BTCUSDT"],
      drawings: { "chartedlife.drawings.BTCUSDT": [drawing("d1")] },
      layouts: [{
        id: "l1", name: "G", chartType: "candles", indicators: [],
        showClats: false, drawingsVisible: true, updatedAt: 1,
        panes: [{ symbol: "BTCUSDT", interval: "15m" }],
      }],
      alerts: [], settings: {},
    }), KNOWN);
    if (preview?.kind !== "charts-export") throw new Error("kind");
    expect(preview.drawingCount).toBe(1);
    expect(preview.watchlist).toEqual(["BTCUSDT"]);
    expect(preview.layouts).toHaveLength(1);
  });

  it("legacy own export without app marker still parses", () => {
    const preview = parseImportText(JSON.stringify({
      watchlist: ["ETHUSDT"],
      drawings: { "chartedlife.drawings.ETHUSDT": [drawing("d2")] },
      layouts: [{
        id: "l2", name: "G", chartType: "candles", indicators: [],
        showClats: false, drawingsVisible: true, updatedAt: 1,
        panes: [{ symbol: "ETHUSDT", interval: "1h" }],
      }],
    }), KNOWN);
    if (preview?.kind !== "charts-export") throw new Error("kind");
    expect(preview.drawingCount).toBe(1);
    expect(preview.layouts).toHaveLength(1);
  });

  it("per-symbol drawings export and bare JSON symbol list work", () => {
    const own = parseImportText(JSON.stringify(buildDrawingsExport(
      "BTCUSDT", [drawing("x1")], "2026-12-22T00:00:00Z")), KNOWN);
    expect(own?.kind).toBe("drawings");
    const bare = parseImportText(
      JSON.stringify(["BINANCE:BTCUSDT", "NASDAQ:AAPL"]), KNOWN);
    if (bare?.kind !== "watchlist") throw new Error("kind");
    expect(bare.mapped.map((m) => m.symbol)).toEqual(["BTCUSDT"]);
    expect(bare.unmapped).toEqual(["NASDAQ:AAPL"]);
  });

  it("TradingView watchlist TXT still maps with honest unmapped", () => {
    const preview = parseImportText(
      "###Crypto\nBINANCE:BTCUSDT,BINANCE:ETHUSDT,OANDA:XAUUSD", KNOWN);
    if (preview?.kind !== "watchlist") throw new Error("kind");
    expect(preview.mapped.map((m) => m.symbol))
      .toEqual(["BTCUSDT", "ETHUSDT"]);
    expect(preview.unmapped).toEqual(["OANDA:XAUUSD"]);
  });

  it("empty/garbage behaviour unchanged", () => {
    expect(parseImportText("", KNOWN)).toBeNull();
    expect(parseImportText("[]", KNOWN)).toBeNull();
    expect(parseImportText("{not json", KNOWN)?.kind).toBe("watchlist");
    expect(parseImportText("!!! ???", KNOWN)).toBeNull();
  });
});

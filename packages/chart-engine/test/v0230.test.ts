import { describe, expect, it } from "vitest";
import {
  cloneDrawing, defaultPositionStop, emaSeries, evaluateAlerts, isDegenerateDrawing,
  labelAnchor, patchIndicatorInstance, placementOnRelease, positionMath,
  resetIndicatorParams, rsiSeries, smaSeries, sourceValue, trendlineValueAt,
  validateAlerts, validateDrawings, validateFavourites, validateIndicatorInstances,
  type Candle, type PriceAlert,
} from "../src/index.js";

const candle = (i: number, close: number): Candle => ({
  time: i * 900_000, open: close - 1, high: close + 2, low: close - 3,
  close, volume: 10, closed: true,
});

describe("v0.23 position tool math", () => {
  it("long: reward/risk/R:R and signed percents", () => {
    const m = positionMath("longposition", 100, 110, 95);
    expect(m.reward).toBe(10);
    expect(m.risk).toBe(5);
    expect(m.rr).toBe(2);
    expect(m.targetPct).toBeCloseTo(10);
    expect(m.stopPct).toBeCloseTo(-5);
    expect(m.valid).toBe(true);
  });
  it("short mirrors long", () => {
    const m = positionMath("shortposition", 100, 90, 105);
    expect(m.reward).toBe(10);
    expect(m.risk).toBe(5);
    expect(m.rr).toBe(2);
    expect(m.valid).toBe(true);
  });
  it("wrong-side target/stop is invalid; zero risk gives null R:R", () => {
    expect(positionMath("longposition", 100, 90, 95).valid).toBe(false);
    expect(positionMath("longposition", 100, 110, 100).rr).toBeNull();
    expect(positionMath("shortposition", 100, 110, 95).valid).toBe(false);
  });
  it("default stop starts at R:R 2 on the losing side", () => {
    expect(defaultPositionStop("longposition", 100, 110)).toBe(95);
    expect(defaultPositionStop("shortposition", 100, 90)).toBe(105);
    expect(positionMath("longposition", 100, 110,
      defaultPositionStop("longposition", 100, 110)).rr).toBe(2);
  });
  it("two-point placement + degenerate guard include positions", () => {
    expect(placementOnRelease("longposition", 3)).toBe("await-end");
    expect(placementOnRelease("shortposition", 40)).toBe("place");
    const a = { time: 1, price: 100 };
    expect(isDegenerateDrawing({ kind: "longposition", a, b: a })).toBe(true);
  });
  it("label anchor moves exactly with the drawing (zero displacement)", () => {
    const A = { x: 100, y: 200 }; const B = { x: 300, y: 100 };
    const before = labelAnchor("longposition", "center", A, B, 600);
    const after = labelAnchor("longposition", "center",
      { x: A.x + 37, y: A.y - 21 }, { x: B.x + 37, y: B.y - 21 }, 600);
    expect(after.x - before.x).toBe(37);
    expect(after.y - before.y).toBe(-21);
  });
  it("validation keeps position, derives missing stop, clone shifts stop", () => {
    const [d] = validateDrawings([{
      id: "p1", kind: "longposition",
      a: { time: 1, price: 100 }, b: { time: 2, price: 110 }, color: "#f0b90b",
    }]);
    expect(d?.kind).toBe("longposition");
    expect(d?.c).toEqual({ time: 1, price: 95 });
    const copy = cloneDrawing(d!, "p2", "15m");
    expect(copy.c!.price).toBeCloseTo(95.5);
    expect(copy.a.price).toBeCloseTo(100.5);
    // Counts as one drawing: 500 cap applies per drawing, not per leg.
    const many = validateDrawings(Array.from({ length: 600 }, (_, i) => ({
      id: `p${i}`, kind: "shortposition",
      a: { time: 1, price: 100 }, b: { time: 2, price: 90 },
      c: { time: 1, price: 105 }, color: "#f0b90b",
    })));
    expect(many).toHaveLength(500);
  });
  it("favourites accept position tools", () => {
    expect(validateFavourites({ tools: ["longposition", "bogus"] }).tools)
      .toEqual(["longposition"]);
  });
});

const baseAlert = (patch: Partial<PriceAlert>): PriceAlert => ({
  id: "a1", symbol: "BTCUSDT", condition: "above", price: 100,
  state: "active", createdAt: 1, ...patch,
});

describe("v0.23 trendline-touch alert (follows the line)", () => {
  const tl = { drawingId: "d1", a: { time: 0, price: 100 }, b: { time: 1000, price: 110 } };
  it("line value interpolates and extrapolates; vertical is null", () => {
    expect(trendlineValueAt(tl.a, tl.b, 500)).toBe(105);
    expect(trendlineValueAt(tl.a, tl.b, 2000)).toBe(120);
    expect(trendlineValueAt(tl.a, { time: 0, price: 90 }, 500)).toBeNull();
  });
  it("fires on sign change vs moving line, baseline never fires", () => {
    const alert = baseAlert({ condition: "trendline", trendline: tl, price: 100 });
    // t=0 line=100, price 99: baseline diff -1, no fire.
    const r1 = evaluateAlerts([alert], { BTCUSDT: 99 }, new Map(), 0);
    expect(r1.triggered).toHaveLength(0);
    // t=500 line=105, price still 104: diff -1, no fire (line moved away).
    const r2 = evaluateAlerts([alert], { BTCUSDT: 104 }, r1.prevPrices, 500);
    expect(r2.triggered).toHaveLength(0);
    // price 106 crosses the line value 105: fires, price field updated.
    const r3 = evaluateAlerts([alert], { BTCUSDT: 106 }, r2.prevPrices, 500);
    expect(r3.triggered).toHaveLength(1);
    expect(r3.triggered[0]!.price).toBe(105);
    expect(r3.triggered[0]!.state).toBe("triggered");
  });
  it("repeat trendline alert needs a fresh touch to re-fire", () => {
    const alert = baseAlert({ condition: "trendline", trendline: tl, repeat: true });
    const r1 = evaluateAlerts([alert], { BTCUSDT: 99 }, new Map(), 0);
    const r2 = evaluateAlerts([alert], { BTCUSDT: 101 }, r1.prevPrices, 0);
    expect(r2.triggered).toHaveLength(1);
    expect(r2.alerts[0]!.state).toBe("active");
    const r3 = evaluateAlerts(r2.alerts, { BTCUSDT: 102 }, r2.prevPrices, 0);
    expect(r3.triggered).toHaveLength(0);
  });
  it("validation drops degenerate trendline, keeps good one + old alerts", () => {
    const out = validateAlerts([
      { id: "old", symbol: "BTCUSDT", condition: "above", price: 100, state: "active", createdAt: 1 },
      { id: "bad", symbol: "BTCUSDT", condition: "trendline", price: 100, state: "active", createdAt: 1,
        trendline: { a: { time: 5, price: 100 }, b: { time: 5, price: 110 } } },
      { id: "good", symbol: "BTCUSDT", condition: "trendline", price: 100, state: "active", createdAt: 1,
        trendline: tl },
    ]);
    expect(out.map((a) => a.id)).toEqual(["old", "good"]);
    expect(out[1]!.trendline?.drawingId).toBe("d1");
  });
});

describe("v0.23 RSI-cross alert", () => {
  const rsiAlert = (patch: Partial<PriceAlert> = {}) => baseAlert({
    condition: "rsi", rsiPeriod: 14, rsiThreshold: 70, rsiDirection: "above", ...patch,
  });
  it("fires crossing above threshold; baseline and absent value never fire", () => {
    const alert = rsiAlert();
    const r1 = evaluateAlerts([alert], { BTCUSDT: 100 }, new Map(), 10,
      { rsiByAlertId: { a1: 65 } });
    expect(r1.triggered).toHaveLength(0); // baseline
    const r2 = evaluateAlerts([alert], { BTCUSDT: 101 }, r1.prevPrices, 11,
      { rsiByAlertId: { a1: 71 } });
    expect(r2.triggered).toHaveLength(1);
    expect(r2.triggered[0]!.triggerPrice).toBe(101);
    // No RSI value (other symbol open): never fires, baseline kept.
    const r3 = evaluateAlerts([alert], { BTCUSDT: 102 }, r1.prevPrices, 12, {});
    expect(r3.triggered).toHaveLength(0);
    expect(r3.prevPrices.get("a1")).toBe(65);
  });
  it("below direction fires crossing down through 30", () => {
    const alert = rsiAlert({ rsiThreshold: 30, rsiDirection: "below" });
    const r1 = evaluateAlerts([alert], { BTCUSDT: 100 }, new Map(), 10,
      { rsiByAlertId: { a1: 35 } });
    const r2 = evaluateAlerts([alert], { BTCUSDT: 99 }, r1.prevPrices, 11,
      { rsiByAlertId: { a1: 29 } });
    expect(r2.triggered).toHaveLength(1);
  });
  it("validation clamps period, defaults direction, drops bad threshold", () => {
    const out = validateAlerts([
      { id: "r1", symbol: "BTCUSDT", condition: "rsi", price: 100, state: "active",
        createdAt: 1, rsiThreshold: 70, rsiPeriod: 999 },
      { id: "r2", symbol: "BTCUSDT", condition: "rsi", price: 100, state: "active",
        createdAt: 1, rsiThreshold: 150 },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.rsiPeriod).toBe(100);
    expect(out[0]!.rsiDirection).toBe("above");
  });
});

describe("v0.23 indicator settings depth (source)", () => {
  const candles = Array.from({ length: 30 }, (_, i) => candle(i, 100 + i));
  it("sourceValue hl2/hlc3", () => {
    const c = candle(0, 100); // open 99 high 102 low 97 close 100
    expect(sourceValue(c, "hl2")).toBe(99.5);
    expect(sourceValue(c, "hlc3")).toBeCloseTo(99.667, 2);
    expect(sourceValue(c)).toBe(100);
  });
  it("EMA/SMA/RSI honour source; close default unchanged", () => {
    expect(emaSeries(candles, 5).at(-1)).toBeCloseTo(emaSeries(candles, 5, "close").at(-1)!);
    expect(smaSeries(candles, 5, "high").at(-1)! - smaSeries(candles, 5).at(-1)!).toBeCloseTo(2);
    expect(rsiSeries(candles, 14, "high").at(-1)).toBe(100);
  });
  it("params sanitize source, patch + reset round-trip", () => {
    const [inst] = validateIndicatorInstances([
      { id: "e1", kind: "ema", visible: true, params: { period: 9999, source: "bogus" }, color: "#5aa7e8" },
    ])!;
    expect(inst!.params).toEqual({ period: 500, source: "close" });
    const patched = patchIndicatorInstance([inst!], "e1", { params: { period: 50, source: "hlc3" } });
    expect(patched[0]!.params).toEqual({ period: 50, source: "hlc3" });
    const reset = resetIndicatorParams(patched, "e1");
    expect(reset[0]!.params).toEqual({ period: 20, source: "close" });
  });
});

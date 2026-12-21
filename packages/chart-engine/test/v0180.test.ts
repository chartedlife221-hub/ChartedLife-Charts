import { describe, expect, it } from "vitest";
import {
  INTERVALS, INTERVAL_MS, MAX_HISTORY_BARS, REPLAY_SPEEDS,
  addIndicatorInstance, adxSeries, alertLevel, bollingerSeries,
  createReplay, decodeShareHash, encodeShareHash, evaluateAlerts,
  heikinAshi, isInterval, mergeHistory, needsBackfill, replayIndexForTime,
  replaySetSpeed, smaSeries, stochasticSeries, toggleFavourite,
  validateAlerts, validateChartType, validateFavourites,
  validateIndicatorInstances, type Candle, type PriceAlert,
} from "../src/index.js";

const mk = (o: number, h: number, l: number, c: number, i: number): Candle =>
  ({ time: i * 60_000, open: o, high: h, low: l, close: c, volume: 1, closed: true });
const ramp = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19].map((c, i) => mk(c, c + 1, c - 1, c, i));

describe("v0.18 timeframes", () => {
  it("all 13 Binance intervals have ms + share round-trip", () => {
    expect(INTERVALS).toHaveLength(13); // +1M monthly (v0.28)
    for (const i of INTERVALS) {
      expect(INTERVAL_MS[i]).toBeGreaterThan(0);
      expect(isInterval(i)).toBe(true);
      const view = decodeShareHash(encodeShareHash({ symbol: "BTCUSDT", interval: i, clats: false }));
      expect(view?.interval).toBe(i);
    }
    expect(INTERVAL_MS["1w"]).toBe(604_800_000);
    expect(isInterval("7m")).toBe(false);
  });
});

describe("v0.18 indicators (golden values)", () => {
  it("SMA(5) of 10..14 is 12, null before", () => {
    const s = smaSeries(ramp, 5);
    expect(s[3]).toBeNull();
    expect(s[4]).toBe(12);
  });
  it("Bollinger(5,2): sd of 10..14 is sqrt(2)", () => {
    const b = bollingerSeries(ramp, 5, 2);
    expect(b.middle[4]).toBe(12);
    expect(b.upper[4]).toBeCloseTo(12 + 2 * Math.SQRT2, 10);
    expect(b.lower[4]).toBeCloseTo(12 - 2 * Math.SQRT2, 10);
  });
  it("Stochastic(5,3) on a ramp: %K 83.33, %D same", () => {
    const s = stochasticSeries(ramp, 5, 3);
    expect(s.k[4]).toBeCloseTo(250 / 3, 10);
    expect(s.d[6]).toBeCloseTo(250 / 3, 10);
    expect(s.d[5]).toBeNull();
  });
  it("ADX on a clean uptrend: +DI 33.33, -DI 0, ADX 100", () => {
    const up = Array.from({ length: 40 }, (_, i) => mk(100 + i, 102 + i, 99 + i, 101 + i, i));
    const a = adxSeries(up, 14);
    expect(a.plusDi.at(-1)).toBeCloseTo(100 / 3, 8);
    expect(a.minusDi.at(-1)).toBe(0);
    expect(a.adx.at(-1)).toBeCloseTo(100, 8);
    expect(a.adx.findIndex((v) => v != null)).toBe(27);
  });
  it("catalog instances validate + pane cap still enforced", () => {
    const list = validateIndicatorInstances([
      { id: "a", kind: "bollinger", visible: true, params: { period: 20, mult: 99 }, color: "#5aa7e8" },
      { id: "b", kind: "adx", visible: true, params: { period: 14 }, color: "#5aa7e8" },
      { id: "c", kind: "nope", visible: true, params: {}, color: "#5aa7e8" },
    ])!;
    expect(list.map((i) => i.kind)).toEqual(["bollinger", "adx"]);
    expect(list[0]!.params.mult).toBe(5); // clamped
    let panes = addIndicatorInstance([], "atr", "1");
    panes = addIndicatorInstance(panes, "stochastic", "2");
    panes = addIndicatorInstance(panes, "adx", "3");
    expect(addIndicatorInstance(panes, "rsi", "4")).toHaveLength(3); // 3-pane cap
    expect(addIndicatorInstance(panes, "sma", "5")).toHaveLength(4); // overlay ok
  });
  it("old stored instances still validate (backward compatible)", () => {
    const old = validateIndicatorInstances([
      { id: "ema-fast", kind: "ema", visible: true, params: { period: 20 }, color: "#5aa7e8" },
    ]);
    expect(old).toHaveLength(1);
  });
});

describe("v0.18 history + chart types", () => {
  it("mergeHistory dedupes, sorts, bounds to newest max", () => {
    const prev = Array.from({ length: 10 }, (_, i) => mk(1, 1, 1, 1, i + 5));
    const older = Array.from({ length: 10 }, (_, i) => mk(2, 2, 2, 2, i));
    const merged = mergeHistory(prev, older, 60_000, 12);
    expect(merged.candles).toHaveLength(12);
    expect(merged.candles[0]!.time).toBe(3 * 60_000);
    expect(merged.candles.at(-1)!.time).toBe(14 * 60_000);
    expect(new Set(merged.candles.map((c) => c.time)).size).toBe(12);
    expect(MAX_HISTORY_BARS).toBe(5000);
  });
  it("needsBackfill only near the oldest bar and under the bound", () => {
    expect(needsBackfill(1000, 10)).toBe(true);
    expect(needsBackfill(1000, 500)).toBe(false);
    expect(needsBackfill(5000, 0)).toBe(false);
    expect(needsBackfill(0, 0)).toBe(false);
  });
  it("heikin-ashi golden + slice-only", () => {
    const ha = heikinAshi([mk(10, 12, 9, 11, 0), mk(11, 13, 10, 12, 1)]);
    expect(ha[0]).toMatchObject({ open: 10.5, close: 10.5, high: 12, low: 9 });
    expect(ha[1]).toMatchObject({ open: 10.5, close: 11.5, high: 13, low: 10 });
  });
  it("chart type validation falls back to candles", () => {
    expect(validateChartType("heikin")).toBe("heikin");
    expect(validateChartType("renko")).toBe("renko"); // v0.30
    expect(validateChartType(undefined)).toBe("candles");
  });
});

describe("v0.18 alert operators", () => {
  const base: PriceAlert = {
    id: "a1", symbol: "BTCUSDT", condition: "cross", price: 100,
    state: "active", createdAt: 1,
  };
  const run = (alerts: PriceAlert[], prices: number[], now = 1000) => {
    let prev = new Map<string, number>();
    let cur = alerts;
    const fired: PriceAlert[] = [];
    for (const p of prices) {
      const r = evaluateAlerts(cur, { BTCUSDT: p }, prev, now);
      cur = r.alerts; prev = r.prevPrices; fired.push(...r.triggered);
    }
    return { cur, fired };
  };
  it("cross fires either direction, baseline never fires", () => {
    expect(run([base], [100]).fired).toHaveLength(0); // baseline on level
    expect(run([base], [99, 100]).fired).toHaveLength(1); // up cross
    expect(run([base], [101, 99]).fired).toHaveLength(1); // down cross
    expect(run([base], [99, 98]).fired).toHaveLength(0);
  });
  it("pct fires at signed % from creation price only that way", () => {
    const up: PriceAlert = { ...base, condition: "pct", pct: 5 };
    expect(alertLevel(up)).toBe(105);
    expect(run([up], [104, 105]).fired).toHaveLength(1);
    expect(run([up], [106, 104]).fired).toHaveLength(0); // down through level: no
    const down: PriceAlert = { ...base, condition: "pct", pct: -5 };
    expect(alertLevel(down)).toBe(95);
    expect(run([down], [96, 95]).fired).toHaveLength(1);
  });
  it("repeat stays active and needs a fresh cross to re-fire", () => {
    const rep: PriceAlert = { ...base, condition: "above", repeat: true };
    const { cur, fired } = run([rep], [99, 101, 102, 99, 101]);
    expect(fired).toHaveLength(2);
    expect(cur[0]!.state).toBe("active");
  });
  it("expiry pauses itself and never fires after", () => {
    const exp: PriceAlert = { ...base, condition: "above", expiresAt: 500 };
    const r = evaluateAlerts([exp], { BTCUSDT: 101 }, new Map([["a1", 99]]), 600);
    expect(r.triggered).toHaveLength(0);
    expect(r.alerts[0]).toMatchObject({ state: "paused", expired: true });
  });
  it("validator: old alerts pass, bad pct dropped, new fields kept", () => {
    const out = validateAlerts([
      { id: "old", symbol: "BTCUSDT", condition: "above", price: 1, state: "active", createdAt: 1 },
      { id: "bad", symbol: "BTCUSDT", condition: "pct", price: 1, pct: 0, state: "active", createdAt: 1 },
      { id: "new", symbol: "BTCUSDT", condition: "pct", price: 100, pct: -2.5, repeat: true, expiresAt: 999, state: "active", createdAt: 1 },
    ]);
    expect(out.map((a) => a.id)).toEqual(["old", "new"]);
    expect(out[1]).toMatchObject({ pct: -2.5, repeat: true, expiresAt: 999 });
  });
});

describe("v0.18 replay + favourites", () => {
  it("speeds span 0.25x-10x, invalid speed falls back", () => {
    expect(REPLAY_SPEEDS[0]).toBe(0.25);
    expect(REPLAY_SPEEDS.at(-1)).toBe(10);
    const s = createReplay(100);
    expect(replaySetSpeed(s, 10).speed).toBe(10);
    expect(replaySetSpeed(s, 3 as never).speed).toBe(1);
  });
  it("jump-to-date finds last bar at/before time", () => {
    const cs = Array.from({ length: 10 }, (_, i) => mk(1, 1, 1, 1, i));
    expect(replayIndexForTime(cs, 5 * 60_000)).toBe(5);
    expect(replayIndexForTime(cs, 5 * 60_000 + 30_000)).toBe(5);
    expect(replayIndexForTime(cs, -1)).toBe(0);
    expect(replayIndexForTime(cs, 999 * 60_000)).toBe(9);
  });
  it("favourites validate against known values only", () => {
    const f = validateFavourites({
      tools: ["hline", "bogus", "hline"], intervals: ["30m", "7m", "30m"],
      indicators: ["adx", "nope"],
    });
    expect(f).toEqual({ tools: ["hline"], intervals: ["30m"], indicators: ["adx"] });
    expect(validateFavourites(null)).toEqual({ tools: [], intervals: [], indicators: [] });
    expect(toggleFavourite(["a"], "a")).toEqual([]);
    expect(toggleFavourite(["a"], "b")).toEqual(["a", "b"]);
  });
});

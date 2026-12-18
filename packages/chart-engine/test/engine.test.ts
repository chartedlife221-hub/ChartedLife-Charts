import { describe, expect, it } from "vitest";
import {
  arrowHeadPoints, atrSeries, candleTimeRemaining, channelParallel,
  axisWidthPx, cloneDrawing, defaultVisibleBars, distanceToSegment, fitMarksRange, extendSegmentToRight, drawingStyle, ellipseParams, emaSeries, fibPrices,
  formatCountdown, hexToRgba, indexToTime, normalizeSymbolInput, priceToY,
  panPriceRange, panView, decayVelocity, nextToolSelection, rsiSeries, timeToIndex, triangleVertices, yToPrice, zoomView, type Candle,
} from "../src/index.js";

function candles(closes: number[]): Candle[] {
  return closes.map((close, i) => ({
    time: i * 300_000, open: close, high: close + 1, low: close - 1, close, volume: 10,
  }));
}

describe("indicators", () => {
  it("EMA seeds with SMA then smooths", () => {
    const ema = emaSeries(candles([1, 2, 3, 4, 5]), 3);
    expect(ema[0]).toBeNull();
    expect(ema[2]).toBeCloseTo(2);
    expect(ema[3]).toBeCloseTo(3);
    expect(ema[4]).toBeCloseTo(4);
  });

  it("RSI is 100 for a strictly rising series and 0 for falling", () => {
    const up = Array.from({ length: 30 }, (_, i) => i + 1);
    const down = [...up].reverse();
    expect(rsiSeries(candles(up))[20]).toBe(100);
    expect(rsiSeries(candles(down))[20]).toBeCloseTo(0);
  });

  it("ATR matches constant true range", () => {
    const flat = candles(new Array(30).fill(100));
    expect(atrSeries(flat)[20]).toBeCloseTo(2);
  });
});

describe("geometry / drawing anchors", () => {
  it("time <-> index round-trips", () => {
    const cs = candles([1, 2, 3]);
    const idx = timeToIndex(cs, "5m", 7 * 300_000);
    expect(idx).toBe(7);
    expect(indexToTime(cs, "5m", idx)).toBe(7 * 300_000);
  });

  it("price <-> y round-trips", () => {
    const scale = { min: 90, max: 110, top: 10, height: 200 };
    expect(yToPrice(scale, priceToY(scale, 104))).toBeCloseTo(104);
  });

  it("fib levels span both anchors", () => {
    const fib = fibPrices({ time: 0, price: 100 }, { time: 1, price: 200 });
    expect(fib[0]!.price).toBe(100);
    expect(fib.at(-1)!.price).toBe(200);
    expect(fib.find((f) => f.level === 0.5)!.price).toBe(150);
  });

  it("distance to segment is zero on the line", () => {
    expect(distanceToSegment(5, 5, 0, 0, 10, 10)).toBeCloseTo(0);
    expect(distanceToSegment(5, 0, 0, 0, 10, 0)).toBeCloseTo(0);
    expect(distanceToSegment(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
  });
});

describe("candle countdown", () => {
  it("counts down to candle close", () => {
    expect(candleTimeRemaining(0, "15m", 60_000)).toBe(840_000);
    expect(candleTimeRemaining(0, "15m", 999_999_999)).toBe(0);
  });
  it("formats mm:ss and h:mm:ss", () => {
    expect(formatCountdown(299_000)).toBe("04:59");
    expect(formatCountdown(59_500)).toBe("01:00");
    expect(formatCountdown(3_723_000)).toBe("1:02:03");
    expect(formatCountdown(0)).toBe("00:00");
  });
});

describe("zoomView anchor", () => {
  it("keeps the anchored candle stationary", () => {
    const view = { visible: 100, endOffset: 0 };
    const total = 500;
    const frac = 0.8;
    const anchorBefore = total - view.endOffset - view.visible + frac * view.visible;
    const zoomed = zoomView(view, 0.5, frac, total);
    const anchorAfter = total - zoomed.endOffset - zoomed.visible + frac * zoomed.visible;
    expect(zoomed.visible).toBe(50);
    expect(anchorAfter).toBeCloseTo(anchorBefore);
  });
  it("clamps visible range", () => {
    expect(zoomView({ visible: 20, endOffset: 0 }, 0.1, 0.5, 500).visible).toBe(10);
    expect(zoomView({ visible: 400, endOffset: 0 }, 5, 0.5, 500).visible).toBe(500);
  });
});

describe("free 2D pan (v0.14.1 chart view)", () => {
  it("horizontal pan follows the finger and clamps both ends", () => {
    const v = { visible: 60, endOffset: 0 };
    expect(panView(v, 50, 5, 500).endOffset).toBe(10); // drag right: older
    expect(panView(v, -50, 5, 500).endOffset).toBe(-10); // future space
    expect(panView(v, -5000, 5, 500).endOffset).toBe(-15); // -visible/4
    expect(panView(v, 50000, 5, 500).endOffset).toBe(490);
    expect(panView(v, 50, 5, 500).visible).toBe(60);
  });
  it("vertical pan shifts the window, preserves span, floors at zero", () => {
    // Drag down half the plot: window moves up half its span.
    expect(panPriceRange({ min: 100, max: 200 }, 250, 500)).toEqual({ min: 150, max: 250 });
    expect(panPriceRange({ min: 100, max: 200 }, -250, 500)).toEqual({ min: 50, max: 150 });
    const floored = panPriceRange({ min: 100, max: 200 }, -5000, 500);
    expect(floored.min).toBe(0);
    expect(floored.max - floored.min).toBe(100);
    expect(panPriceRange({ min: 5, max: 5 }, 100, 500)).toEqual({ min: 5, max: 5 });
  });
  it("inertia velocity decays exponentially", () => {
    expect(decayVelocity(1, 0)).toBe(1);
    expect(decayVelocity(1, 180)).toBeCloseTo(Math.exp(-1));
    expect(decayVelocity(-2, 360)).toBeCloseTo(-2 * Math.exp(-2));
  });
});

describe("v0.3 shapes / style / symbols", () => {
  it("ellipse params from bounding box", () => {
    expect(ellipseParams({ x: 0, y: 0 }, { x: 100, y: 60 }))
      .toEqual({ cx: 50, cy: 30, rx: 50, ry: 30 });
  });
  it("triangle apex top-center, base bottom corners", () => {
    expect(triangleVertices({ x: 10, y: 50 }, { x: 110, y: 10 })).toEqual([
      { x: 60, y: 10 }, { x: 10, y: 50 }, { x: 110, y: 50 },
    ]);
  });
  it("arrowhead wings point back from tip", () => {
    const [w1, w2] = arrowHeadPoints({ x: 0, y: 0 }, { x: 100, y: 0 }, 12);
    expect(w1.x).toBeLessThan(100);
    expect(w2.x).toBeLessThan(100);
    expect(Math.sign(w1.y)).not.toBe(Math.sign(w2.y));
  });
  it("channel parallel offsets both endpoints", () => {
    const { a2, b2 } = channelParallel(
      { time: 0, price: 100 }, { time: 10, price: 120 }, { time: 0, price: 90 });
    expect(a2).toEqual({ time: 0, price: 90 });
    expect(b2).toEqual({ time: 10, price: 110 });
  });
  it("legacy drawing style defaults; explicit style preserved", () => {
    const legacy = { id: "1", kind: "trendline" as const, a: { time: 0, price: 1 }, b: { time: 1, price: 2 }, color: "#00e5ff" };
    expect(drawingStyle(legacy)).toEqual({ color: "#00e5ff", width: 2, lineStyle: "solid" });
    expect(drawingStyle({ ...legacy, width: 3, lineStyle: "dashed" }).width).toBe(3);
  });
  it("hexToRgba and symbol normalization", () => {
    expect(hexToRgba("#f0b90b", 0.14)).toBe("rgba(240, 185, 11, 0.14)");
    expect(normalizeSymbolInput("sol")).toBe("SOLUSDT");
    expect(normalizeSymbolInput("sol/usdt")).toBe("SOLUSDT");
    expect(normalizeSymbolInput(" XRPUSDT ")).toBe("XRPUSDT");
    expect(normalizeSymbolInput("")).toBeNull();
    expect(normalizeSymbolInput("!!!")).toBeNull();
  });
});

import {
  findGaps, mergeCandles, mergeDrawingBuckets, validateDrawings, validateDrawingStyle,
  validateWatchlist, DEFAULT_DRAWING_STYLE,
} from "../src/index.js";

describe("mergeCandles / gaps (M3)", () => {
  const M = 300_000;
  const c = (i: number, close: number, closed = true): Candle => ({
    time: i * M, open: close, high: close + 1, low: close - 1, close, volume: 10, closed,
  });

  it("updates the same candle in place", () => {
    const { candles, gaps } = mergeCandles([c(0, 100, false)], [c(0, 101, false)], M);
    expect(candles).toHaveLength(1);
    expect(candles[0]!.close).toBe(101);
    expect(gaps).toEqual([]);
  });

  it("appends the next candle", () => {
    const { candles, gaps } = mergeCandles([c(0, 100)], [c(1, 102, false)], M);
    expect(candles.map((x) => x.time)).toEqual([0, M]);
    expect(gaps).toEqual([]);
  });

  it("backfills a gap", () => {
    const { candles, gaps } = mergeCandles([c(0, 100), c(3, 103)], [c(1, 101), c(2, 102)], M);
    expect(candles).toHaveLength(4);
    expect(gaps).toEqual([]);
  });

  it("reports a gap that remains", () => {
    const { gaps } = mergeCandles([c(0, 100)], [c(3, 103, false)], M);
    expect(gaps).toEqual([M, 2 * M]);
    expect(findGaps([c(0, 100), c(2, 102)], M)).toEqual([M]);
  });

  it("never overwrites a closed candle with a later partial", () => {
    const { candles } = mergeCandles([c(0, 100, true)], [c(0, 999, false)], M);
    expect(candles[0]!.close).toBe(100);
    expect(candles[0]!.closed).toBe(true);
    // A closed replacement for a partial is accepted.
    const closed = mergeCandles([c(0, 100, false)], [c(0, 101, true)], M);
    expect(closed.candles[0]!.close).toBe(101);
    expect(closed.candles[0]!.closed).toBe(true);
  });
});

describe("local-storage validators (m3)", () => {
  const fallback = ["BTCUSDT", "ETHUSDT"];

  it("watchlist keeps valid symbols, drops junk and duplicates", () => {
    expect(validateWatchlist(["SOLUSDT", "solusdt", 42, "!!", null, "DXY"], fallback))
      .toEqual(["SOLUSDT", "DXY"]);
  });

  it("watchlist falls back on non-array or all-invalid, keeps deliberate empty", () => {
    expect(validateWatchlist("BTCUSDT", fallback)).toEqual(fallback);
    expect(validateWatchlist([42, null, "!!"], fallback)).toEqual(fallback);
    expect(validateWatchlist([], fallback)).toEqual([]);
    expect(validateWatchlist(undefined, fallback)).toEqual(fallback);
  });

  it("drawing style falls back per field", () => {
    expect(validateDrawingStyle({ color: "#00e5ff", width: 3, lineStyle: "dashed" }))
      .toEqual({ color: "#00e5ff", width: 3, lineStyle: "dashed" });
    expect(validateDrawingStyle({ color: "red", width: 9, lineStyle: "wavy" }))
      .toEqual(DEFAULT_DRAWING_STYLE);
    expect(validateDrawingStyle({ color: "#ff40ff" }))
      .toEqual({ ...DEFAULT_DRAWING_STYLE, color: "#ff40ff" });
    expect(validateDrawingStyle("junk")).toEqual(DEFAULT_DRAWING_STYLE);
    expect(validateDrawingStyle(null)).toEqual(DEFAULT_DRAWING_STYLE);
  });

  it("drawings keep valid items, drop corrupt ones, default legacy style", () => {
    const good = {
      id: "1", kind: "trendline",
      a: { time: 0, price: 100 }, b: { time: 10, price: 110 }, color: "#00e5ff",
    };
    const out = validateDrawings([
      good,
      { id: "2", kind: "spaceship", a: { time: 0, price: 1 }, b: { time: 1, price: 2 } },
      { id: "3", kind: "hline", a: { time: "x", price: 1 }, b: { time: 1, price: 2 } },
      { ...good }, // duplicate id
      "garbage",
      null,
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "1", color: "#00e5ff", width: 2, lineStyle: "solid" });
  });

  it("stored drawings stay user drawings: CLATS dropped, lock/hide restored", () => {
    const base = { kind: "rectangle", a: { time: 0, price: 100 }, b: { time: 10, price: 90 }, color: "#26a69a" };
    const out = validateDrawings([
      { ...base, id: "u", extendRight: true },
      { ...base, id: "legacy" },
      { ...base, id: "u2", source: "user", locked: true, hidden: true },
      { ...base, id: "c", source: "clats" },
      { ...base, id: "x", source: "robot" },
    ]);
    expect(out.map((d) => d.id)).toEqual(["u", "legacy", "u2"]);
    expect(out[0]!.extendRight).toBe(true);
    expect(out[1]!.extendRight).toBeUndefined();
    expect(out[2]!.locked).toBe(true);
    expect(out[2]!.hidden).toBe(true);
    expect(out[2]!.source).toBeUndefined();
  });

  it("clone offsets time/price, drops lock/hide, hline/vline single-axis", () => {
    const base = { id: "a", kind: "trendline" as const, a: { time: 0, price: 100 }, b: { time: 900_000, price: 110 }, color: "#fff", locked: true, hidden: true };
    const c = cloneDrawing(base, "b", "15m");
    expect(c.id).toBe("b");
    expect(c.a).toEqual({ time: 5 * 900_000, price: 100.5 });
    expect(c.locked).toBeUndefined();
    expect(c.hidden).toBeUndefined();
    const h = cloneDrawing({ ...base, kind: "hline" as const }, "h", "15m");
    expect(h.a.time).toBe(0);
    const v = cloneDrawing({ ...base, kind: "vline" as const }, "v", "15m");
    expect(v.a.price).toBe(100);
  });

  it("extend to right edge works whichever endpoint was drawn first", () => {
    expect(extendSegmentToRight({ x: 10, y: 100 }, { x: 110, y: 50 }, 310)).toEqual({ x: 310, y: -50 });
    // Right-to-left drawing: extension continues past the right handle.
    expect(extendSegmentToRight({ x: 110, y: 50 }, { x: 10, y: 100 }, 310)).toEqual({ x: 310, y: -50 });
    expect(extendSegmentToRight({ x: 310, y: 50 }, { x: 10, y: 100 }, 310)).toEqual({ x: 310, y: 50 });
    expect(extendSegmentToRight({ x: 50, y: 50 }, { x: 50, y: 90 }, 310)).toEqual({ x: 310, y: 50 });
  });

  it("drawings validator never throws on corrupt input", () => {
    expect(validateDrawings(undefined)).toEqual([]);
    expect(validateDrawings({ drawings: [] })).toEqual([]);
    expect(validateDrawings([42, [], { id: 7 }])).toEqual([]);
  });
});

describe("fitMarksRange (v0.13.0 blocker)", () => {
  it("clamps far/stale marks and never returns a negative floor", () => {
    // BTC candles ~44k-46k, stale SOL mark at 57 and far mark at 200k.
    const r = fitMarksRange(44000, 46000, [57.36, 200000, 43500, 46800]);
    expect(r).not.toBeNull();
    expect(r!.min).toBeGreaterThan(40000);
    expect(r!.max).toBeLessThan(50000);
  });
  it("returns null when every mark is outside the sane window", () => {
    expect(fitMarksRange(44000, 46000, [57, 0, -10])).toBeNull();
  });
  it("floor stays >= 0 for positive markets even with a near-zero mark", () => {
    const r = fitMarksRange(10, 20, [1]);
    expect(r!.min).toBeGreaterThanOrEqual(0);
  });
});

describe("responsive canvas defaults", () => {
  it("visible bars and axis width scale with width", () => {
    expect(defaultVisibleBars(360)).toBe(52);
    expect(defaultVisibleBars(412)).toBe(60);
    expect(defaultVisibleBars(1200)).toBe(96);
    expect(axisWidthPx(360)).toBe(64);
    expect(axisWidthPx(412)).toBe(72);
  });
});

describe("drawing placement + fib/fill settings (v0.14.0 audit)", () => {
  it("tap on two-point tools arms end point, never places degenerate", async () => {
    const { placementOnRelease, isDegenerateDrawing } = await import("../src/geometry.js");
    for (const k of ["trendline","fib","rectangle","ellipse","triangle","arrow","channel"] as const) {
      expect(placementOnRelease(k, 0)).toBe("await-end");
      expect(placementOnRelease(k, 40)).toBe("place");
    }
    expect(placementOnRelease("hline", 0)).toBe("place");
    expect(placementOnRelease("vline", 0)).toBe("place");
    expect(isDegenerateDrawing({ kind: "fib", a: { time: 1, price: 2 }, b: { time: 1, price: 2 } })).toBe(true);
    expect(isDegenerateDrawing({ kind: "hline", a: { time: 1, price: 2 }, b: { time: 1, price: 2 } })).toBe(false);
  });
  it("fib levels have distinct colours and honour visibility/custom colour", async () => {
    const { fibLevelLines } = await import("../src/geometry.js");
    const { DEFAULT_FIB_SETTINGS, cloneFibSettings } = await import("../src/types.js");
    const lines = fibLevelLines({ time: 0, price: 100 }, { time: 1, price: 200 });
    expect(lines).toHaveLength(7);
    expect(new Set(lines.map((l) => l.color)).size).toBe(7);
    expect(lines.find((l) => l.level === 0.618)?.price).toBeCloseTo(161.8);
    const custom = cloneFibSettings(DEFAULT_FIB_SETTINGS);
    custom.levels = custom.levels.map((l) =>
      l.level === 0.5 ? { ...l, visible: false } : l.level === 1.618 ? { ...l, visible: true, color: "#123456" } : l);
    const out = fibLevelLines({ time: 0, price: 100 }, { time: 1, price: 200 }, custom);
    expect(out.some((l) => l.level === 0.5)).toBe(false);
    expect(out.find((l) => l.level === 1.618)?.color).toBe("#123456");
  });
  it("validate drops degenerate junk, keeps fib/fill, clamps opacity", async () => {
    const { validateDrawings } = await import("../src/validate.js");
    const out = validateDrawings([
      { id: "junk", kind: "trendline", a: { time: 1, price: 2 }, b: { time: 1, price: 2 }, color: "#ffffff" },
      { id: "h", kind: "hline", a: { time: 1, price: 2 }, b: { time: 1, price: 2 }, color: "#ffffff" },
      { id: "r", kind: "rectangle", a: { time: 1, price: 2 }, b: { time: 3, price: 4 },
        color: "#ffffff", fillColor: "#26a69a", fillOpacity: 9 },
      { id: "f", kind: "fib", a: { time: 1, price: 2 }, b: { time: 3, price: 4 }, color: "#ffffff",
        fib: { showLabels: false, extend: true, levels: [{ level: 0.618, color: "#42a5f5", visible: true }, { level: 0.5, color: "bad", visible: false }] } },
    ]);
    expect(out.map((d) => d.id)).toEqual(["h", "r", "f"]);
    expect(out[1]?.fillOpacity).toBe(0.6);
    expect(out[2]?.fib?.extend).toBe(true);
    expect(out[2]?.fib?.levels.find((l) => l.level === 0.5)?.visible).toBe(false);
    expect(out[2]?.fib?.levels).toHaveLength(9);
  });
  it("triangle/quad picking geometry", async () => {
    const { pointInTriangle, pointInQuad, triangleVertices } = await import("../src/geometry.js");
    const v = triangleVertices({ x: 0, y: 0 }, { x: 100, y: 100 });
    expect(pointInTriangle(50, 80, v)).toBe(true);
    expect(pointInTriangle(5, 5, v)).toBe(false); // bbox corner is outside
    expect(pointInQuad(50, 50, [{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}])).toBe(true);
    expect(pointInQuad(150, 50, [{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}])).toBe(false);
  });
  it("drawings merge across legacy timeframe buckets, dedupe by id", () => {
    const d = (id: string) => ({ id, kind: "trendline", a: { time: 1, price: 2 }, b: { time: 3, price: 4 }, color: "#ffffff" });
    const out = mergeDrawingBuckets([[d("a")], [d("b"), d("a")], [d("c")], "junk"]);
    expect(out.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
});

describe("v0.14.3 audit fixes", () => {
  it("toolbar placement clears rail, price axis and pill row on phone", async () => {
    const { floatingBarPlacement } = await import("../src/geometry.js");
    for (const centerX of [0, 60, 195, 390]) {
      const r = floatingBarPlacement({
        wrapW: 390, wrapH: 700, centerX, anchorTop: 300, anchorBottom: 420, barH: 118,
      });
      expect(r.left).toBeGreaterThanOrEqual(56); // 48px rail + gap
      expect(r.left + r.width).toBeLessThanOrEqual(390 - 76); // axis/LIVE reserve
      expect(r.top).toBeGreaterThanOrEqual(52); // pill row
    }
    const desk = floatingBarPlacement({
      wrapW: 1440, wrapH: 800, centerX: 720, anchorTop: 300, anchorBottom: 420, barH: 118,
    });
    expect(desk.width).toBe(372);
    expect(desk.left).toBeGreaterThanOrEqual(56);
  });
  it("thin-line pick radius and fib label clamp", async () => {
    const { pickThresholdPx, clampLabelX } = await import("../src/geometry.js");
    expect(pickThresholdPx("trendline")).toBe(24);
    expect(pickThresholdPx("fib")).toBe(24);
    expect(pickThresholdPx("hline")).toBe(20);
    expect(pickThresholdPx("rectangle")).toBe(14);
    // Label starting near right edge of a 318px plot, 110px of text:
    expect(clampLabelX(300, 110, 318)).toBe(200);
    expect(clampLabelX(62, 110, 318)).toBe(62);
    expect(clampLabelX(10, 110, 318)).toBe(58);
  });
});

describe("tool selection toggle", () => {
  it("tapping the active tool again deselects to cursor", () => {
    expect(nextToolSelection("trendline", "trendline")).toBe("cursor");
    expect(nextToolSelection("fib", "fib")).toBe("cursor");
    expect(nextToolSelection("hline", "hline")).toBe("cursor");
  });
  it("tapping cursor always cancels the armed tool", () => {
    expect(nextToolSelection("trendline", "cursor")).toBe("cursor");
    expect(nextToolSelection("cursor", "cursor")).toBe("cursor");
  });
  it("tapping another tool switches directly", () => {
    expect(nextToolSelection("trendline", "hline")).toBe("hline");
    expect(nextToolSelection("fib", "trendline")).toBe("trendline");
    expect(nextToolSelection("cursor", "fib")).toBe("fib");
  });
});

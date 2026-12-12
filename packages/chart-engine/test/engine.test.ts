import { describe, expect, it } from "vitest";
import {
  atrSeries, candleTimeRemaining, distanceToSegment, emaSeries, fibPrices,
  formatCountdown, indexToTime, priceToY, rsiSeries, timeToIndex, yToPrice,
  zoomView, type Candle,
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

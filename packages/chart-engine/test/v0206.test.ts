import { describe, expect, it } from "vitest";
import {
  hlineLabelAnchor, hlineSpanPx, labelAnchor, timeToIndex, type Candle,
} from "../src/index.js";

describe("v0.20.6 hline label anchored to anchor time", () => {
  const candles: Candle[] = Array.from({ length: 100 }, (_, i) => ({
    time: i * 900_000, open: 1, high: 1, low: 1, close: 1, volume: 1,
  }));
  // Same transform as ChartCanvas xyOf: xForIndex(timeToIndex(time)).
  const xOf = (time: number, startF: number, step: number) =>
    (timeToIndex(candles, "15m", time) - startF + 0.5) * step;

  it("centre label x follows anchor time through time pan (not screen centre)", () => {
    const anchorTime = candles[60]!.time;
    for (const startF of [0, 20, 45]) {
      const ax = xOf(anchorTime, startF, 8);
      const span = hlineSpanPx("both", { x: ax, y: 100 }, { x: ax, y: 100 }, 400);
      const label = hlineLabelAnchor("center", span, 100, 400, ax, "both");
      expect(label.x).toBe(ax);
      expect(label.align).toBe("center");
    }
    // Panning time by 20 candles moves the label by exactly 20 steps.
    const before = xOf(anchorTime, 20, 8);
    const after = xOf(anchorTime, 40, 8);
    expect(after - before).toBe(-160);
  });

  it("left/right are alignment around anchor, pan-invariant offset", () => {
    for (const extent of ["both", "left", "right"] as const) {
      for (const startF of [0, 30]) {
        const ax = xOf(candles[50]!.time, startF, 10);
        const span = hlineSpanPx(extent, { x: ax, y: 80 }, { x: ax, y: 80 }, 500);
        expect(hlineLabelAnchor("left", span, 80, 500, ax, extent))
          .toEqual({ x: ax - 6, y: 66, align: "right" });
        expect(hlineLabelAnchor("right", span, 80, 500, ax, extent))
          .toEqual({ x: ax + 6, y: 66, align: "left" });
        expect(labelAnchor("hline", "center", { x: ax, y: 80 }, { x: ax, y: 80 }, 500, span, extent).x)
          .toBe(ax);
      }
    }
  });

  it("segment label stays span-relative", () => {
    const span = { x1: 200, x2: 320 };
    expect(hlineLabelAnchor("center", span, 100, 400, 200, "segment").x).toBe(260);
    expect(hlineLabelAnchor("left", span, 100, 400, 200, "segment").x).toBe(206);
    expect(hlineLabelAnchor("right", span, 100, 400, 200, "segment").x).toBe(314);
  });
});

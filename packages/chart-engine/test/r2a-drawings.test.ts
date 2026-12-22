import { describe, expect, it } from "vitest";
import {
  TWO_POINT_KINDS, arcPoints, defaultArcControl, deleteDrawings,
  distanceToArc, drawingsInBox, magnetSnapAnchor, moveDrawings,
  pickThresholdPx, placementOnRelease, toggleSelectedId,
  validateDrawings, validateFavourites,
  type Candle, type Drawing,
} from "../src/index.js";

const candle = (time: number, o: number, h: number, l: number, c: number): Candle =>
  ({ time, open: o, high: h, low: l, close: c, volume: 1 });

const drawing = (id: string, patch: Partial<Drawing> = {}): Drawing => ({
  id, kind: "trendline",
  a: { time: 0, price: 100 }, b: { time: 10, price: 110 },
  color: "#f0b90b", ...patch,
});

describe("arc kind registration", () => {
  it("is a two-point kind with a fat pick threshold", () => {
    expect(TWO_POINT_KINDS.has("arc")).toBe(true);
    expect(placementOnRelease("arc", 2)).toBe("await-end");
    expect(placementOnRelease("arc", 40)).toBe("place");
    expect(pickThresholdPx("arc")).toBe(24);
  });

  it("validateDrawings accepts arc and keeps a stored control point", () => {
    const out = validateDrawings([{
      id: "a1", kind: "arc",
      a: { time: 0, price: 100 }, b: { time: 10, price: 100 },
      c: { time: 5, price: 120 }, color: "#f0b90b",
    }]);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe("arc");
    expect(out[0]!.c).toEqual({ time: 5, price: 120 });
  });

  it("validateDrawings defaults a missing arc c to midpoint + offset", () => {
    const [d] = validateDrawings([{
      id: "a1", kind: "arc",
      a: { time: 0, price: 100 }, b: { time: 10, price: 110 },
      color: "#f0b90b",
    }]);
    // Midpoint (5, 105); offset = max(10 * 0.5, 105 * 0.01) = 5.
    expect(d!.c).toEqual({ time: 5, price: 110 });
    expect(d!.c).toEqual(defaultArcControl(d!.a, d!.b));
  });

  it("horizontal arc still curves (1%-of-price offset floor)", () => {
    expect(defaultArcControl({ time: 0, price: 200 }, { time: 10, price: 200 }))
      .toEqual({ time: 5, price: 202 });
    expect(defaultArcControl({ time: 0, price: 0 }, { time: 10, price: 0 }))
      .toEqual({ time: 5, price: 1 });
  });

  it("degenerate arc (a == b) is dropped like other two-point kinds", () => {
    expect(validateDrawings([{
      id: "a1", kind: "arc",
      a: { time: 0, price: 100 }, b: { time: 0, price: 100 },
      color: "#f0b90b",
    }])).toEqual([]);
  });

  it("arc is a valid favourite tool", () => {
    expect(validateFavourites({ tools: ["arc", "nope", "arc"] }).tools)
      .toEqual(["arc"]);
  });
});

describe("arcPoints / distanceToArc", () => {
  const A = { x: 0, y: 0 }, B = { x: 100, y: 0 }, C = { x: 50, y: -100 };

  it("returns segments+1 points with exact endpoints", () => {
    const pts = arcPoints(A, B, C, 4);
    expect(pts).toHaveLength(5);
    expect(pts[0]).toEqual(A);
    expect(pts[4]).toEqual(B);
    expect(arcPoints(A, B, C)).toHaveLength(33); // default 32 segments
  });

  it("midpoint is the quadratic Bézier point, halfway to the control", () => {
    // t=0.5: 0.25A + 0.5C + 0.25B = (50, -50), not the control (50,-100).
    expect(arcPoints(A, B, C, 2)[1]).toEqual({ x: 50, y: -50 });
  });

  it("clamps segment counts", () => {
    expect(arcPoints(A, B, C, 0)).toHaveLength(2);
    expect(arcPoints(A, B, C, 10_000)).toHaveLength(257);
    expect(arcPoints(A, B, C, NaN)).toHaveLength(33);
  });

  it("distance is ~0 on the curve and grows away from it", () => {
    expect(distanceToArc(50, -50, A, B, C)).toBeLessThan(0.5);
    expect(distanceToArc(0, 0, A, B, C)).toBe(0);
    // Chord midpoint (50, 0) is 50px below the apex.
    expect(distanceToArc(50, 0, A, B, C)).toBeGreaterThan(40);
    expect(distanceToArc(50, 0, A, B, C)).toBeLessThan(51);
  });
});

describe("magnetSnapAnchor", () => {
  const candles = [
    candle(0, 100, 110, 90, 105),
    candle(60_000, 200, 210, 190, 205),
  ];

  it("snaps price to nearest OHLC of the nearest-time candle, time kept", () => {
    const r = magnetSnapAnchor({ time: 55_000, price: 208 }, candles, 5);
    expect(r).toEqual({
      anchor: { time: 55_000, price: 210 }, snapped: true, field: "high",
    });
    expect(magnetSnapAnchor({ time: 1_000, price: 91 }, candles, 5))
      .toEqual({ anchor: { time: 1_000, price: 90 }, snapped: true, field: "low" });
    expect(magnetSnapAnchor({ time: 1_000, price: 104 }, candles, 5).field)
      .toBe("close");
    expect(magnetSnapAnchor({ time: 1_000, price: 99 }, candles, 5).field)
      .toBe("open");
  });

  it("does not snap beyond the threshold; boundary is inclusive", () => {
    expect(magnetSnapAnchor({ time: 0, price: 116 }, candles, 5))
      .toEqual({ anchor: { time: 0, price: 116 }, snapped: false });
    expect(magnetSnapAnchor({ time: 0, price: 115 }, candles, 5).snapped)
      .toBe(true);
  });

  it("omitted threshold snaps unconditionally; bad threshold never does", () => {
    expect(magnetSnapAnchor({ time: 0, price: 500 }, candles))
      .toEqual({ anchor: { time: 0, price: 110 }, snapped: true, field: "high" });
    expect(magnetSnapAnchor({ time: 0, price: 109 }, candles, -1).snapped).toBe(false);
    expect(magnetSnapAnchor({ time: 0, price: 109 }, candles, NaN).snapped).toBe(false);
  });

  it("empty candles / non-finite anchor stay unsnapped, input not mutated", () => {
    const anchor = { time: 0, price: 109 };
    expect(magnetSnapAnchor(anchor, [], 5).snapped).toBe(false);
    expect(magnetSnapAnchor({ time: 0, price: NaN }, candles, 5).snapped).toBe(false);
    magnetSnapAnchor(anchor, candles, 5);
    expect(anchor).toEqual({ time: 0, price: 109 });
  });

  it("exact OHLC price reports snapped with its field", () => {
    expect(magnetSnapAnchor({ time: 0, price: 105 }, candles, 0))
      .toEqual({ anchor: { time: 0, price: 105 }, snapped: true, field: "close" });
  });
});

describe("multi-select helpers", () => {
  it("toggleSelectedId adds last, removes when present, pure", () => {
    const ids = ["a", "b"];
    expect(toggleSelectedId(ids, "c")).toEqual(["a", "b", "c"]);
    expect(toggleSelectedId(ids, "a")).toEqual(["b"]);
    expect(toggleSelectedId(["a", "a"], "a")).toEqual([]);
    expect(ids).toEqual(["a", "b"]);
  });

  it("drawingsInBox: any anchor in box, inclusive, reversed bounds ok", () => {
    const inside = drawing("in");
    const clipped = drawing("clip", {
      a: { time: -50, price: 50 }, b: { time: 5, price: 105 },
    });
    const viaC = drawing("viac", {
      kind: "arc",
      a: { time: -50, price: 50 }, b: { time: 60, price: 50 },
      c: { time: 5, price: 105 },
    });
    const outside = drawing("out", {
      a: { time: 100, price: 100 }, b: { time: 110, price: 110 },
    });
    const box = { timeMin: 10, timeMax: 0, priceMin: 110, priceMax: 100 };
    expect(drawingsInBox([inside, clipped, viaC, outside], box).map((d) => d.id))
      .toEqual(["in", "clip", "viac"]);
  });

  it("drawingsInBox skips hidden, includes locked, bad bounds select none", () => {
    const hidden = drawing("h", { hidden: true });
    const locked = drawing("l", { locked: true });
    const box = { timeMin: -1, timeMax: 20, priceMin: 90, priceMax: 120 };
    expect(drawingsInBox([hidden, locked], box).map((d) => d.id)).toEqual(["l"]);
    expect(drawingsInBox([locked], { ...box, timeMax: NaN })).toEqual([]);
  });

  it("moveDrawings shifts a/b/c of selected only; locked/hidden stay", () => {
    const free = drawing("free", { kind: "arc", c: { time: 5, price: 120 } });
    const locked = drawing("locked", { locked: true });
    const hidden = drawing("hidden", { hidden: true });
    const other = drawing("other");
    const out = moveDrawings(
      [free, locked, hidden, other], ["free", "locked", "hidden"], 100, -5);
    expect(out[0]!.a).toEqual({ time: 100, price: 95 });
    expect(out[0]!.b).toEqual({ time: 110, price: 105 });
    expect(out[0]!.c).toEqual({ time: 105, price: 115 });
    expect(out[1]).toBe(locked);
    expect(out[2]).toBe(hidden);
    expect(out[3]).toBe(other);
    // Input untouched.
    expect(free.a).toEqual({ time: 0, price: 100 });
    // Set ids work too; non-finite / zero delta moves nothing.
    expect(moveDrawings([free], new Set(["free"]), 1, 1)[0]!.a.time).toBe(1);
    expect(moveDrawings([free], ["free"], NaN, 1)[0]).toBe(free);
    expect(moveDrawings([free], ["free"], 0, 0)[0]).toBe(free);
  });

  it("deleteDrawings removes selected, keeps locked (and unselected)", () => {
    const free = drawing("free");
    const locked = drawing("locked", { locked: true });
    const hidden = drawing("hidden", { hidden: true });
    const other = drawing("other");
    expect(deleteDrawings(
      [free, locked, hidden, other], ["free", "locked", "hidden"],
    ).map((d) => d.id)).toEqual(["locked", "other"]);
    expect(deleteDrawings([free, other], new Set(["other"])).map((d) => d.id))
      .toEqual(["free"]);
    expect(deleteDrawings([free], [])).toEqual([free]);
  });
});

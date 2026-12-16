import { describe, expect, it } from "vitest";
import {
  analyzeChart, findStructure, findSwings, mergeNearLevels, usableCandles,
  type ClatsCandle, type ClatsMark,
} from "../src/index.js";

const MIN = 60_000;

/** Linear legs between turning points; each candle opens at the previous close. */
function path(points: number[], steps: number, wick = 0.2): ClatsCandle[] {
  const closes: number[] = [points[0]!];
  for (let p = 1; p < points.length; p++) {
    const from = points[p - 1]!;
    const to = points[p]!;
    for (let s = 1; s <= steps; s++) closes.push(from + ((to - from) * s) / steps);
  }
  return closes.map((close, i) => {
    const open = i === 0 ? close : closes[i - 1]!;
    return {
      time: i * MIN,
      open,
      close,
      high: Math.max(open, close) + wick,
      low: Math.min(open, close) - wick,
      closed: true,
    };
  });
}

function flat(n: number, price: number, start = 0): ClatsCandle[] {
  return Array.from({ length: n }, (_, i) => ({
    time: (start + i) * MIN, open: price, high: price + 0.5, low: price - 0.5, close: price, closed: true,
  }));
}

const ADVICE_WORDS = /\b(buy|sell|long|short|entry|enter|stop loss|take profit|target)\b/i;

describe("S0 facts", () => {
  it("finds a confirmed swing high and low at turning points", () => {
    const c = path([100, 110, 100], 5);
    const swings = findSwings(c, 3);
    expect(swings).toEqual([
      expect.objectContaining({ kind: "high", index: 5, price: 110.2 }),
    ]);
  });

  it("never confirms a swing inside the last `bars` candles", () => {
    const c = path([100, 110], 10);
    expect(findSwings(c, 3)).toEqual([]);
  });

  it("uses only closed candles after the latest gap", () => {
    const c = path([100, 110, 100], 5);
    const withLive = [...c, { ...c.at(-1)!, time: c.length * MIN, closed: false }];
    expect(usableCandles(withLive, MIN)).toHaveLength(c.length);
    const gapped = [...c.slice(0, 4), ...c.slice(6)];
    expect(usableCandles(gapped, MIN)[0]!.time).toBe(6 * MIN);
  });
});

describe("S1 structure", () => {
  it("labels continuation as BOS and a flip as CHoCH", () => {
    // Up: HL, HH, HL, HH, then a drop through the last higher low.
    const c = path([100, 110, 104, 116, 108, 122, 112, 120, 100], 6);
    const swings = findSwings(c, 3);
    const { events, state } = findStructure(c, swings, 3);
    const ups = events.filter((e) => e.dir === "up");
    expect(ups.length).toBeGreaterThan(0);
    expect(ups.every((e) => e.type === "BOS")).toBe(true);
    const flip = events.find((e) => e.dir === "down");
    expect(flip?.type).toBe("CHOCH");
    expect(state).toBe("down");
  });
});

describe("analyzeChart", () => {
  const series = path([100, 110, 104, 116, 108, 122, 112, 120, 110, 125], 6);

  it("needs enough closed candles and says why", () => {
    const r = analyzeChart(series.slice(0, 20), MIN);
    expect(r.marks).toEqual([]);
    expect(r.notes[0]).toMatch(/at least 50 closed candles/);
  });

  it("marks structure, order blocks and gaps on a trending series", () => {
    const r = analyzeChart(series, MIN);
    const types = new Set(r.marks.map((m) => m.type));
    expect(types.has("BOS")).toBe(true);
    expect(types.has("ORDER_BLOCK")).toBe(true);
    expect(types.has("FVG")).toBe(true);
    expect(r.structure).toBe("up");
  });

  it("is deterministic: same candles give the same marks and ids", () => {
    expect(analyzeChart(series, MIN)).toEqual(analyzeChart(series, MIN));
  });

  it("ignores the live candle: a partial candle never changes the marks", () => {
    const live = { ...series.at(-1)!, time: series.length * MIN, close: 90, low: 89, closed: false };
    expect(analyzeChart([...series, live], MIN).marks).toEqual(analyzeChart(series, MIN).marks);
  });

  it("stays advice-only: no trade words in any label or reason", () => {
    for (const m of analyzeChart(series, MIN).marks) {
      expect(m.label).not.toMatch(ADVICE_WORDS);
      expect(m.reason).not.toMatch(ADVICE_WORDS);
      expect(m.reason.length).toBeGreaterThan(20);
    }
  });

  it("keeps active zones extended right and drops long-broken ones", () => {
    const r = analyzeChart(series, MIN);
    for (const m of r.marks.filter((x) => x.type === "ORDER_BLOCK" || x.type === "FVG")) {
      expect(m.extendRight).toBe(m.status !== "broken");
    }
  });
});

describe("liquidity", () => {
  it("marks resting equal highs and drops them once swept", () => {
    // Two peaks at the same price, then price stays below.
    const base = path([100, 110, 102, 110, 103], 6);
    const resting = [...flat(40, 100), ...base.map((c) => ({ ...c, time: c.time + 40 * MIN }))];
    const eqh = analyzeChart(resting, MIN).marks.filter((m) => m.type === "LIQUIDITY" && m.label === "EQH");
    expect(eqh).toHaveLength(1);
    expect(eqh[0]!.a.price).toBeCloseTo(110.2);

    const swept = path([103, 114, 106], 6).map((c) => ({ ...c, time: c.time + resting.length * MIN }));
    const after = analyzeChart([...resting, ...swept.slice(1)], MIN).marks.filter((m) => m.label === "EQH" && m.a.price < 111);
    expect(after).toHaveLength(0);
  });
});

describe("levels", () => {
  it("clusters swing turns into support and resistance with touch counts", () => {
    const range = path([100, 110, 100, 110, 100, 110, 105], 6);
    const r = analyzeChart([...flat(30, 105), ...range.map((c) => ({ ...c, time: c.time + 30 * MIN }))], MIN);
    const lv = r.marks.filter((m) => m.type === "LEVEL");
    const res = lv.find((m) => m.label.startsWith("R"));
    const sup = lv.find((m) => m.label.startsWith("S"));
    expect(res?.a.price).toBeCloseTo(110.2);
    expect(sup?.a.price).toBeCloseTo(99.8);
    expect(res?.label).toBe("R ×3");
  });
});

describe("mergeNearLevels", () => {
  const level = (id: string, price: number, side: ClatsMark["side"]): ClatsMark => ({
    id, type: "LEVEL", shape: "hline", side,
    a: { time: 0, price }, b: { time: 0, price },
    extendRight: true, status: "tested", label: side === "supply" ? "R ×2" : "S ×2",
    reason: "turns", strength: 2,
  });
  it("merges same-side levels within 0.15% into one zone, keeps far/opposite", () => {
    const out = mergeNearLevels([
      level("a", 44570, "supply"), level("b", 44627, "supply"),
      level("c", 45220, "supply"), level("d", 44600, "demand"),
    ]);
    const zones = out.filter((m) => m.label.includes("zone"));
    expect(zones).toHaveLength(1);
    expect(zones[0]!.label).toBe("R zone ×2");
    expect(out).toHaveLength(3);
  });
});

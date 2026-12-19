import { describe, expect, it } from "vitest";
import {
  analyzeChart, analyzeLines, answerAsk, parseAsk, quickReply, timeframesFor,
  type ClatsCandle,
} from "../src/index.js";

const MIN = 60_000;

function path(points: number[], steps: number, wick = 0.2): ClatsCandle[] {
  const closes: number[] = [points[0]!];
  for (let p = 1; p < points.length; p++) {
    const from = points[p - 1]!;
    const to = points[p]!;
    for (let s = 1; s <= steps; s++) closes.push(from + ((to - from) * s) / steps);
  }
  return closes.map((close, i) => {
    const open = i === 0 ? close : closes[i - 1]!;
    return { time: i * MIN, open, close, high: Math.max(open, close) + wick, low: Math.min(open, close) - wick, closed: true };
  });
}

/** Rising zigzag: lows 104, 108, 112… and highs 110, 114, 118… on two parallel lines. */
const rising = path([100, 110, 104, 114, 108, 118, 112, 122, 116, 126, 120], 7);

const ADVICE_WORDS = /\b(buy|sell|long|short|entry|enter|stop loss|take profit|target)\b/i;

describe("trendlines and channels", () => {
  it("draws a rising trendline through the swing lows", () => {
    const l = analyzeLines(rising, MIN);
    const low = l.trendlines.find((m) => m.side === "demand");
    expect(low).toBeDefined();
    expect(low!.type).toBe("TRENDLINE");
    expect(low!.label).toBe("Rising TL");
    expect(low!.b.price).toBeGreaterThan(low!.a.price);
    expect(low!.extendRight).toBe(true);
  });

  it("drops a trendline once a candle closes through it", () => {
    const broken = [...rising, ...path([120, 95], 10).slice(1).map((c, i) => ({ ...c, time: (rising.length + i) * MIN }))];
    const l = analyzeLines(broken, MIN);
    for (const m of l.trendlines.filter((t) => t.side === "demand")) {
      // Any surviving support line must sit below the last close.
      expect(m.b.price).toBeLessThanOrEqual(broken.at(-1)!.close + 0.5);
    }
  });

  it("draws a parallel channel with a second anchor", () => {
    const l = analyzeLines(rising, MIN);
    expect(l.channel).not.toBeNull();
    expect(l.channel!.shape).toBe("channel");
    expect(l.channel!.c).toBeDefined();
    expect(l.channel!.c!.price).not.toBe(l.channel!.a.price);
  });

  it("uses no trade words in labels or reasons", () => {
    const l = analyzeLines(rising, MIN);
    for (const m of [...l.trendlines, ...(l.channel ? [l.channel] : [])]) {
      expect(m.label).not.toMatch(ADVICE_WORDS);
      expect(m.reason).not.toMatch(ADVICE_WORDS);
    }
  });

  it("needs enough closed candles", () => {
    expect(analyzeLines(rising.slice(0, 20), MIN).notes[0]).toMatch(/at least 50/);
  });
});

describe("parseAsk", () => {
  it("reads timeframes in many spellings", () => {
    expect(parseAsk("draw 4 hours support and resistance").timeframes).toEqual(["4h"]);
    expect(parseAsk("S/R on H4").timeframes).toEqual(["4h"]);
    expect(parseAsk("daily trendlines").timeframes).toEqual(["1d"]);
    expect(parseAsk("1 day and 15min levels").timeframes).toEqual(["1d", "15m"]);
    expect(parseAsk("4-hr channel").timeframes).toEqual(["4h"]);
  });

  it("reads what to draw", () => {
    const r = parseAsk("mark trend lines and parallel channel on 1D");
    expect(r.kind).toBe("draw");
    expect(r.topics).toEqual(["trendlines", "channel"]);
    expect(parseAsk("order blocks and fvg").topics).toEqual(["zones", "gaps"]);
    expect(parseAsk("what's the trend on 4h").topics).toEqual(["structure"]);
  });

  it("knows a full analysis", () => {
    expect(parseAsk("complete analysis").kind).toBe("full");
    expect(parseAsk("analyse gold").symbol).toBe("XAUUSDT");
  });

  it("refuses questions that are not about trading", () => {
    const r = parseAsk("what's the weather in Kuwait?");
    expect(r.kind).toBe("off-topic");
    expect(quickReply(r)![0]).toMatch(/only help with this chart/);
  });

  it("never gives buy or sell advice", () => {
    const r = parseAsk("should I buy now?");
    expect(r.kind).toBe("advice");
    expect(quickReply(r)![0]).toMatch(/can't tell you to buy or sell/);
    const mixed = parseAsk("should I buy? show 4h support");
    expect(mixed.kind).toBe("draw");
    expect(mixed.askedAdvice).toBe(true);
  });

  it("handles clear, help and unsupported timeframes", () => {
    expect(parseAsk("clear the marks").kind).toBe("clear");
    expect(parseAsk("help").kind).toBe("help");
    const w = parseAsk("monthly support");
    expect(w.kind).toBe("unsupported-timeframe");
    expect(parseAsk("2w levels").unsupported).toBe("2w");
    expect(parseAsk("weekly support").timeframes).toEqual(["1w"]); // v0.18
    expect(parseAsk("30m support").timeframes).toEqual(["30m"]);
  });
});

describe("answerAsk", () => {
  const result = { analysis: analyzeChart(rising, MIN), lines: analyzeLines(rising, MIN) };

  it("answers on the chart timeframe when none is named", () => {
    const req = parseAsk("trendlines");
    expect(timeframesFor(req, "15m")).toEqual(["15m"]);
    const a = answerAsk(req, { "15m": result }, "15m");
    expect(a.marks.length).toBeGreaterThan(0);
    expect(a.marks.every((m) => m.id.startsWith("15m:") && m.label.startsWith("15m "))).toBe(true);
    expect(a.lines.at(-1)).toMatch(/does not tell you to buy or sell/);
  });

  it("covers several timeframes in a full analysis", () => {
    const req = parseAsk("full analysis");
    const tfs = timeframesFor(req, "15m");
    expect(tfs).toEqual(["1d", "4h", "1h", "15m"]);
    const a = answerAsk(req, Object.fromEntries(tfs.map((t) => [t, result])), "15m");
    expect(a.lines.some((l) => l.startsWith("1D structure"))).toBe(true);
    expect(a.lines.some((l) => l.startsWith("15m structure"))).toBe(true);
    expect(new Set(a.marks.map((m) => m.id)).size).toBe(a.marks.length);
  });

  it("answers support-only with support below price, never resistance", () => {
    const req = parseAsk("where is support?");
    expect(req.levelSide).toBe("support");
    const a = answerAsk(req, { "1h": result }, "1h");
    expect(a.lines[0]).toMatch(/support below price|no support below price/);
    expect(a.lines.join(" ")).not.toMatch(/resistance above/);
    expect(a.marks.every((m) => m.side === "demand")).toBe(true);
  });
  it("answers resistance-only and both", () => {
    expect(parseAsk("resistance?").levelSide).toBe("resistance");
    const a = answerAsk(parseAsk("resistance?"), { "1h": result }, "1h");
    expect(a.marks.every((m) => m.side === "supply")).toBe(true);
    expect(parseAsk("support and resistance").levelSide).toBe("both");
  });
  it("reads Arabic support/resistance and full analysis", () => {
    expect(parseAsk("أين الدعم؟").levelSide).toBe("support");
    expect(parseAsk("أين الدعم؟").topics).toContain("levels");
    expect(parseAsk("المقاومة").levelSide).toBe("resistance");
    expect(parseAsk("تحليل كامل").kind).toBe("full");
  });
  it("echoes unknown symbol and unsupported timeframe instead of substituting", () => {
    const u = parseAsk("SOL support");
    expect(u.kind).toBe("unsupported-symbol");
    expect(quickReply(u)![0]).toMatch(/SOL/);
    const a = answerAsk(parseAsk("2w and 4h support"), { "4h": result }, "4h");
    expect(a.lines[0]).toMatch(/2w isn't available/);
  });
  it("adds a no-advice line when advice was asked for", () => {
    const a = answerAsk(parseAsk("should I buy? show support"), { "1h": result }, "1h");
    expect(a.lines).toContain("I can't tell you to buy or sell. This only describes the chart.");
  });
});

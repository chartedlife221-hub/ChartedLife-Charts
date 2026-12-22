import { describe, expect, it } from "vitest";
import {
  SCREENER_DEFAULT_LIMIT, SCREENER_MAX_LIMIT, computeRsi14, screenRows,
  sanitizeScreenerQuery, type ScreenerInputRow,
} from "../src/index.js";

const row = (over: Partial<ScreenerInputRow> & { symbol: string }): ScreenerInputRow => ({
  label: over.symbol, price: 100, changePct: 0, volumeQuote: 1_000_000, ...over,
});
const rising = (n: number, start = 100) =>
  Array.from({ length: n }, (_, i) => start + i);
const falling = (n: number, start = 200) =>
  Array.from({ length: n }, (_, i) => start - i);
const symbols = (r: ReturnType<typeof screenRows>) => r.rows.map((x) => x.symbol);

describe("R2b screener RSI14", () => {
  it("needs 15 closes; rising = 100, falling = 0, flat = 50", () => {
    expect(computeRsi14(rising(14))).toBeNull();
    expect(computeRsi14(rising(15))).toBe(100);
    expect(computeRsi14(falling(30))).toBe(0);
    expect(computeRsi14(Array(20).fill(100))).toBe(50);
    expect(computeRsi14(undefined)).toBeNull();
    expect(computeRsi14(null)).toBeNull();
    expect(computeRsi14([])).toBeNull();
  });

  it("matches Wilder smoothing on a mixed series", () => {
    // 14 seed changes: +2 x7, -1 x7 -> avgGain 1, avgLoss 0.5 -> RSI 66.67.
    const closes = [100];
    for (let i = 0; i < 7; i++) closes.push(closes.at(-1)! + 2);
    for (let i = 0; i < 7; i++) closes.push(closes.at(-1)! - 1);
    expect(computeRsi14(closes)).toBeCloseTo(100 - 100 / (1 + 2), 10);
    // One more +3 close: gain (13+3)/14, loss 6.5/14.
    const next = [...closes, closes.at(-1)! + 3];
    const gain = (1 * 13 + 3) / 14;
    const loss = (0.5 * 13) / 14;
    expect(computeRsi14(next)).toBeCloseTo(100 - 100 / (1 + gain / loss), 10);
  });

  it("non-finite / non-positive closes yield null, never a shifted window", () => {
    expect(computeRsi14([...rising(20), NaN])).toBeNull();
    expect(computeRsi14([0, ...rising(20)])).toBeNull();
    expect(computeRsi14([...rising(20), Infinity])).toBeNull();
  });

  it("provided RSI wins; invalid provided RSI falls back to closes", () => {
    const provided = screenRows([row({ symbol: "AAA", rsi: 42, closes: rising(30) })]);
    expect(provided.rows[0]).toMatchObject({ rsi: 42, rsiSource: "provided" });
    const fallback = screenRows([row({ symbol: "AAA", rsi: 140, closes: rising(30) })]);
    expect(fallback.rows[0]).toMatchObject({ rsi: 100, rsiSource: "computed" });
    const none = screenRows([row({ symbol: "AAA", rsi: NaN, closes: rising(5) })]);
    expect(none.rows[0]).toMatchObject({ rsi: null, rsiSource: "none" });
  });
});

describe("R2b screener validation / honesty meta", () => {
  it("dedupes by symbol (first wins), drops empty, uppercases, label fallback", () => {
    const r = screenRows([
      row({ symbol: " btcusdt ", label: "Bitcoin", price: 1 }),
      row({ symbol: "BTCUSDT", price: 2 }),
      row({ symbol: "  " }),
      { symbol: "ETHUSDT", label: " ", price: 3 },
    ]);
    expect(symbols(r).sort()).toEqual(["BTCUSDT", "ETHUSDT"]);
    expect(r.rows.find((x) => x.symbol === "BTCUSDT")!.price).toBe(1);
    expect(r.rows.find((x) => x.symbol === "ETHUSDT")!.label).toBe("ETHUSDT");
    expect(r.meta).toMatchObject({ inputCount: 4, validCount: 2, droppedCount: 2 });
  });

  it("unknown values stay null: bad price/volume/change never invented", () => {
    const r = screenRows([row({
      symbol: "AAA", price: -5, changePct: NaN, volumeQuote: -1,
    }), row({ symbol: "BBB", price: null, volumeQuote: undefined })]);
    for (const x of r.rows) {
      expect(x.price).toBeNull();
      expect(x.volumeQuote).toBeNull();
    }
    expect(r.rows.find((x) => x.symbol === "AAA")!.changePct).toBeNull();
  });

  it("meta always carries snapshot/catalog/delayed note keys", () => {
    const r = screenRows([row({ symbol: "AAA", rsi: 50 })]);
    expect(r.meta.noteKeys).toEqual([
      "screener.note.clientSnapshot",
      "screener.note.catalogLimited",
      "screener.note.delayedSnapshot",
    ]);
    const missing = screenRows([row({ symbol: "AAA" })]);
    expect(missing.meta.noteKeys).toContain("screener.note.rsiMissing");
    expect(missing.meta).toMatchObject({ missingRsiCount: 1, computedRsiCount: 0 });
    const computed = screenRows([row({ symbol: "AAA", closes: rising(20) })]);
    expect(computed.meta.computedRsiCount).toBe(1);
    expect(screenRows(null).meta).toMatchObject({
      inputCount: 0, validCount: 0, matchedCount: 0, returnedCount: 0,
    });
    expect(screenRows(undefined).rows).toEqual([]);
  });

  it("does not mutate input rows or order", () => {
    const input = [row({ symbol: "BBB", changePct: 1 }), row({ symbol: "AAA", changePct: 9 })];
    const before = JSON.stringify(input);
    screenRows(input);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe("R2b screener filters", () => {
  const data = [
    row({ symbol: "BTCUSDT", label: "Bitcoin", changePct: 5, volumeQuote: 9e9, rsi: 72 }),
    row({ symbol: "ETHUSDT", label: "Ethereum", changePct: -2, volumeQuote: 4e9, rsi: 38 }),
    row({ symbol: "SOLUSDT", label: "Solana", changePct: 12, volumeQuote: 5e8, rsi: 81 }),
    row({ symbol: "PEPEUSDT", label: "Pepe", changePct: 30, volumeQuote: 2e7 }),
  ];

  it("search matches symbol or label, case-insensitive", () => {
    expect(symbols(screenRows(data, { search: "bit" }))).toEqual(["BTCUSDT"]);
    expect(symbols(screenRows(data, { search: "usdt" }))).toHaveLength(4);
    expect(symbols(screenRows(data, { search: "  SOL " }))).toEqual(["SOLUSDT"]);
    expect(symbols(screenRows(data, { search: "zzz" }))).toEqual([]);
  });

  it("min/max RSI, min change, min volume combine (AND)", () => {
    expect(symbols(screenRows(data, { minRsi: 70 }))).toEqual(["SOLUSDT", "BTCUSDT"]);
    expect(symbols(screenRows(data, { maxRsi: 40 }))).toEqual(["ETHUSDT"]);
    expect(symbols(screenRows(data, { minRsi: 40, maxRsi: 80 }))).toEqual(["BTCUSDT"]);
    expect(symbols(screenRows(data, { minChangePct: 10 }))).toEqual(["PEPEUSDT", "SOLUSDT"]);
    expect(symbols(screenRows(data, { minVolumeQuote: 1e9 }))).toEqual(["BTCUSDT", "ETHUSDT"]);
    expect(symbols(screenRows(data, {
      minRsi: 70, minChangePct: 10, minVolumeQuote: 1e8,
    }))).toEqual(["SOLUSDT"]);
  });

  it("unknown field never passes a filter on that field", () => {
    // PEPE has no RSI: excluded by any RSI bound, kept otherwise.
    expect(symbols(screenRows(data, { minRsi: 0 }))).not.toContain("PEPEUSDT");
    expect(symbols(screenRows(data, { maxRsi: 100 }))).not.toContain("PEPEUSDT");
    const sparse = [row({ symbol: "AAA", changePct: null, volumeQuote: null, rsi: 50 })];
    expect(screenRows(sparse, { minChangePct: -100 }).rows).toEqual([]);
    expect(screenRows(sparse, { minVolumeQuote: 0 }).rows).toEqual([]);
    expect(screenRows(sparse).rows).toHaveLength(1);
  });

  it("boundary values pass (>= / <=)", () => {
    const r = screenRows(data, { minRsi: 72, maxRsi: 72, minChangePct: 5, minVolumeQuote: 9e9 });
    expect(symbols(r)).toEqual(["BTCUSDT"]);
  });
});

describe("R2b screener sort + limit", () => {
  const data = [
    row({ symbol: "AAA", price: 30, changePct: 1, volumeQuote: 300, rsi: 60 }),
    row({ symbol: "BBB", price: 10, changePct: 3, volumeQuote: 100, rsi: 20 }),
    row({ symbol: "CCC", price: 20, changePct: 2, volumeQuote: 200, rsi: 40 }),
    row({ symbol: "DDD", price: null, changePct: null, volumeQuote: null }),
  ];

  it("defaults to change desc; every field sorts asc and desc", () => {
    expect(symbols(screenRows(data))).toEqual(["BBB", "CCC", "AAA", "DDD"]);
    expect(symbols(screenRows(data, { sortBy: "change", sortDir: "asc" })))
      .toEqual(["AAA", "CCC", "BBB", "DDD"]);
    expect(symbols(screenRows(data, { sortBy: "volume", sortDir: "desc" })))
      .toEqual(["AAA", "CCC", "BBB", "DDD"]);
    expect(symbols(screenRows(data, { sortBy: "volume", sortDir: "asc" })))
      .toEqual(["BBB", "CCC", "AAA", "DDD"]);
    expect(symbols(screenRows(data, { sortBy: "rsi", sortDir: "desc" })))
      .toEqual(["AAA", "CCC", "BBB", "DDD"]);
    expect(symbols(screenRows(data, { sortBy: "rsi", sortDir: "asc" })))
      .toEqual(["BBB", "CCC", "AAA", "DDD"]);
    expect(symbols(screenRows(data, { sortBy: "price", sortDir: "desc" })))
      .toEqual(["AAA", "CCC", "BBB", "DDD"]);
    expect(symbols(screenRows(data, { sortBy: "price", sortDir: "asc" })))
      .toEqual(["BBB", "CCC", "AAA", "DDD"]);
  });

  it("unknowns sort last in both directions; ties break by symbol", () => {
    const tied = [
      row({ symbol: "ZZZ", changePct: 1 }), row({ symbol: "AAA", changePct: 1 }),
      row({ symbol: "MMM", changePct: null }),
    ];
    expect(symbols(screenRows(tied, { sortDir: "asc" }))).toEqual(["AAA", "ZZZ", "MMM"]);
    expect(symbols(screenRows(tied, { sortDir: "desc" }))).toEqual(["AAA", "ZZZ", "MMM"]);
  });

  it("limit cuts after sort and meta reports truncation", () => {
    const r = screenRows(data, { limit: 2 });
    expect(symbols(r)).toEqual(["BBB", "CCC"]);
    expect(r.meta).toMatchObject({
      matchedCount: 4, returnedCount: 2, truncated: true,
    });
    expect(screenRows(data, { limit: 0 }).rows).toEqual([]);
    expect(screenRows(data, { limit: 0 }).meta.truncated).toBe(true);
    expect(screenRows(data, { limit: 99 }).meta.truncated).toBe(false);
  });
});

describe("R2b screener query sanitisation", () => {
  it("defaults, clamps and swaps inverted RSI bounds", () => {
    expect(sanitizeScreenerQuery(undefined)).toEqual({
      sortBy: "change", sortDir: "desc", limit: SCREENER_DEFAULT_LIMIT,
    });
    expect(sanitizeScreenerQuery({ minRsi: 80, maxRsi: 20 }))
      .toMatchObject({ minRsi: 20, maxRsi: 80 });
    expect(sanitizeScreenerQuery({ minRsi: -10, maxRsi: 250 }))
      .toMatchObject({ minRsi: 0, maxRsi: 100 });
    expect(sanitizeScreenerQuery({ limit: 10_000 }).limit).toBe(SCREENER_MAX_LIMIT);
    expect(sanitizeScreenerQuery({ limit: -3 }).limit).toBe(0);
    expect(sanitizeScreenerQuery({ limit: 2.9 }).limit).toBe(2);
    expect(sanitizeScreenerQuery({ minVolumeQuote: -5 }).minVolumeQuote).toBe(0);
  });

  it("non-finite filters are dropped, bad sort values default", () => {
    const q = sanitizeScreenerQuery({
      minRsi: NaN, minChangePct: Infinity, search: "   ",
      sortBy: "bogus" as never, sortDir: "sideways" as never,
    });
    expect(q).toEqual({ sortBy: "change", sortDir: "desc", limit: SCREENER_DEFAULT_LIMIT });
    // Result echoes the applied query.
    expect(screenRows([], { minRsi: 30 }).query.minRsi).toBe(30);
  });
});

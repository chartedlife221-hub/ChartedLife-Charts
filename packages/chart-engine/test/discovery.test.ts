import { describe, expect, it } from "vitest";
import {
  SEARCH_ALIASES, alertPriceForLevel, formatDistance, nearestLevel,
  nearestZoneEdge, normalizeSearchQuery, resolveSearchAlias,
  trendlinePriceAtTime, type LevelRef,
} from "../src/discovery.js";

describe("normalizeSearchQuery", () => {
  it("trims, lowercases and collapses whitespace", () => {
    expect(normalizeSearchQuery("  GOLD ")).toBe("gold");
    expect(normalizeSearchQuery("  Gold   Price ")).toBe("gold price");
    expect(normalizeSearchQuery("")).toBe("");
    expect(normalizeSearchQuery("   ")).toBe("");
  });

  it("strips Arabic diacritics and tatweel", () => {
    expect(normalizeSearchQuery("الذَّهَب")).toBe("الذهب");
    expect(normalizeSearchQuery("ذهبٌ")).toBe("ذهب");
    expect(normalizeSearchQuery("الذهـــب")).toBe("الذهب");
  });

  it("unifies إ/أ/آ -> ا, ة -> ه, ى -> ي", () => {
    expect(normalizeSearchQuery("إيثيريوم")).toBe("ايثيريوم");
    expect(normalizeSearchQuery("أآإ")).toBe("ااا");
    expect(normalizeSearchQuery("جلسة")).toBe("جلسه");
    expect(normalizeSearchQuery("موسى")).toBe("موسي");
  });
});

describe("SEARCH_ALIASES / resolveSearchAlias", () => {
  it("every alias key is already normalized", () => {
    for (const key of Object.keys(SEARCH_ALIASES)) {
      expect(normalizeSearchQuery(key), key).toBe(key);
    }
  });

  it("resolves English aliases", () => {
    expect(resolveSearchAlias("gold")).toBe("GOLD");
    expect(resolveSearchAlias("XAU")).toBe("GOLD");
    expect(resolveSearchAlias("bitcoin")).toBe("BTCUSDT");
    expect(resolveSearchAlias("ethereum")).toBe("ETHUSDT");
    expect(resolveSearchAlias("solana")).toBe("SOLUSDT");
    expect(resolveSearchAlias("xrp")).toBe("XRPUSDT");
    expect(resolveSearchAlias("ripple")).toBe("XRPUSDT");
    expect(resolveSearchAlias("dogecoin")).toBe("DOGEUSDT");
    // Unlisted instruments must not resolve until listed (Sentinel).
    for (const q of ["silver", "xag", "xagusd", "oil", "crude", "crude oil"]) {
      expect(resolveSearchAlias(q), q).toBeNull();
    }
  });

  it("resolves Arabic aliases, with ة/ه and إ/ا variants", () => {
    expect(resolveSearchAlias("الذهب")).toBe("GOLD");
    expect(resolveSearchAlias("ذهب")).toBe("GOLD");
    expect(resolveSearchAlias("بيتكوين")).toBe("BTCUSDT");
    expect(resolveSearchAlias("ايثريوم")).toBe("ETHUSDT");
    expect(resolveSearchAlias("إيثيريوم")).toBe("ETHUSDT");
    expect(resolveSearchAlias("ايثيريوم")).toBe("ETHUSDT");
    expect(resolveSearchAlias("سولانا")).toBe("SOLUSDT");
    expect(resolveSearchAlias("ريبل")).toBe("XRPUSDT");
    expect(resolveSearchAlias("دوجكوين")).toBe("DOGEUSDT");
    for (const q of ["الفضة", "فضة", "النفط", "نفط", "البترول"]) {
      expect(resolveSearchAlias(q), q).toBeNull();
    }
  });

  it("resolves ال (definite-article) variants of the new Arabic aliases", () => {
    const pairs: [string, string][] = [
      ["الكاردانو", "ADAUSDT"], ["الترون", "TRXUSDT"],
      ["الأفالانش", "AVAXUSDT"], ["التشين لينك", "LINKUSDT"],
      ["البولكادوت", "DOTUSDT"], ["اللايتكوين", "LTCUSDT"],
      ["البيبي", "PEPEUSDT"], ["الشيبا", "SHIBUSDT"],
      ["الدهب", "GOLD"], ["البتكوين", "BTCUSDT"], ["الدوج", "DOGEUSDT"],
    ];
    for (const [q, sym] of pairs) expect(resolveSearchAlias(q), q).toBe(sym);
    // Bare forms still resolve to the same symbols.
    expect(resolveSearchAlias("كاردانو")).toBe("ADAUSDT");
    expect(resolveSearchAlias("شيبا")).toBe("SHIBUSDT");
  });

  it("resolves Arabic queries carrying diacritics or tatweel", () => {
    expect(resolveSearchAlias("الذَّهَب")).toBe("GOLD");
    expect(resolveSearchAlias("الذهــب")).toBe("GOLD");
  });

  it("latin prefix match needs >= 3 chars and one symbol", () => {
    expect(resolveSearchAlias("gol")).toBe("GOLD");
    expect(resolveSearchAlias("bit")).toBe("BTCUSDT");
    expect(resolveSearchAlias("sil")).toBeNull();
    expect(resolveSearchAlias("dog")).toBe("DOGEUSDT"); // doge + dogecoin agree
    expect(resolveSearchAlias("go")).toBeNull();
    expect(resolveSearchAlias("bt")).toBeNull();
  });

  it("no match: empty, unknown, Arabic partial, symbol-like", () => {
    expect(resolveSearchAlias("")).toBeNull();
    expect(resolveSearchAlias("  ")).toBeNull();
    expect(resolveSearchAlias("nasdaq")).toBeNull();
    expect(resolveSearchAlias("الذه")).toBeNull(); // Arabic: exact only
    expect(resolveSearchAlias("btcusdt")).toBeNull(); // caller symbol search
  });
});

describe("nearestLevel", () => {
  const levels: LevelRef[] = [
    { price: 2700, label: "resistance", source: "drawing" },
    { price: 2600, label: "support", source: "clats" },
    { price: 2900, source: "drawing" },
  ];

  it("picks nearest above with signed distance", () => {
    const n = nearestLevel(2680, levels);
    expect(n?.level.price).toBe(2700);
    expect(n?.distance).toBe(20);
    expect(n?.absDistance).toBe(20);
    expect(n?.direction).toBe("above");
  });

  it("picks nearest below with signed distance", () => {
    const n = nearestLevel(2620, levels);
    expect(n?.level.price).toBe(2600);
    expect(n?.distance).toBe(-20);
    expect(n?.absDistance).toBe(20);
    expect(n?.direction).toBe("below");
    expect(n?.level.source).toBe("clats");
  });

  it("exact price is 'at' with zero distance", () => {
    const n = nearestLevel(2700, levels);
    expect(n?.distance).toBe(0);
    expect(n?.direction).toBe("at");
  });

  it("equidistant tie keeps earliest level in input order", () => {
    const tied: LevelRef[] = [
      { price: 110, source: "drawing" },
      { price: 90, source: "clats" },
    ];
    expect(nearestLevel(100, tied)?.level.price).toBe(110);
    expect(nearestLevel(100, [...tied].reverse())?.level.price).toBe(90);
  });

  it("empty list and invalid levels give null / are ignored", () => {
    expect(nearestLevel(100, [])).toBeNull();
    const invalid: LevelRef[] = [
      { price: Number.NaN, source: "drawing" },
      { price: Number.POSITIVE_INFINITY, source: "clats" },
      { price: 0, source: "drawing" },
      { price: -50, source: "clats" },
    ];
    expect(nearestLevel(100, invalid)).toBeNull();
    expect(nearestLevel(100, [...invalid, { price: 101, source: "drawing" }])
      ?.level.price).toBe(101);
  });

  it("invalid current price gives null", () => {
    expect(nearestLevel(Number.NaN, levels)).toBeNull();
    expect(nearestLevel(Number.POSITIVE_INFINITY, levels)).toBeNull();
    expect(nearestLevel(0, levels)).toBeNull();
    expect(nearestLevel(-1, levels)).toBeNull();
  });
});

describe("formatDistance", () => {
  it(">= 10: one decimal, trailing .0 trimmed", () => {
    expect(formatDistance(12.44)).toBe("12.4");
    expect(formatDistance(12.46)).toBe("12.5");
    expect(formatDistance(100)).toBe("100");
    expect(formatDistance(10)).toBe("10");
    expect(formatDistance(1234.56)).toBe("1234.6");
  });

  it("< 10: two decimals, trailing zeros trimmed", () => {
    expect(formatDistance(0.5)).toBe("0.5");
    expect(formatDistance(0.05)).toBe("0.05");
    expect(formatDistance(1.2)).toBe("1.2");
    expect(formatDistance(1)).toBe("1");
    expect(formatDistance(9.99)).toBe("9.99");
    expect(formatDistance(0)).toBe("0");
  });

  it("tiny non-zero never reads as zero; non-finite is a dash", () => {
    expect(formatDistance(0.001)).toBe("<0.01");
    expect(formatDistance(Number.NaN)).toBe("—");
    expect(formatDistance(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("alertPriceForLevel", () => {
  it("rounds by price magnitude: >=100 2dp, >=1 4dp, <1 6dp", () => {
    expect(alertPriceForLevel(2650.123)).toBe(2650.12);
    expect(alertPriceForLevel(2650.126)).toBe(2650.13);
    expect(alertPriceForLevel(100)).toBe(100);
    expect(alertPriceForLevel(1.23456)).toBe(1.2346);
    expect(alertPriceForLevel(99.123456)).toBe(99.1235);
    expect(alertPriceForLevel(0.5234567)).toBe(0.523457);
  });

  it("rejects non-finite, zero, negative and rounds-to-zero", () => {
    expect(alertPriceForLevel(Number.NaN)).toBeNull();
    expect(alertPriceForLevel(Number.POSITIVE_INFINITY)).toBeNull();
    expect(alertPriceForLevel(0)).toBeNull();
    expect(alertPriceForLevel(-5)).toBeNull();
    expect(alertPriceForLevel(0.0000001)).toBeNull();
  });
});

describe("trendlinePriceAtTime", () => {
  const a = { time: 0, price: 100 };
  const b = { time: 10_000, price: 110 };
  it("interpolates between anchors and hits endpoints exactly", () => {
    expect(trendlinePriceAtTime(a, b, 0)).toBe(100);
    expect(trendlinePriceAtTime(a, b, 5_000)).toBe(105);
    expect(trendlinePriceAtTime(a, b, 10_000)).toBe(110);
  });
  it("extrapolates beyond either end (latest candle past b)", () => {
    expect(trendlinePriceAtTime(a, b, 20_000)).toBe(120);
    expect(trendlinePriceAtTime(a, b, -10_000)).toBe(90);
    // Falling line extrapolated down to/below zero is rejected.
    expect(trendlinePriceAtTime({ time: 0, price: 110 }, { time: 10_000, price: 100 }, 200_000)).toBeNull();
  });
  it("rejects vertical, invalid and non-positive input", () => {
    expect(trendlinePriceAtTime(a, { time: 0, price: 110 }, 0)).toBeNull();
    expect(trendlinePriceAtTime(a, { time: 0, price: 100 }, 5)).toBe(100);
    expect(trendlinePriceAtTime(a, b, Number.NaN)).toBeNull();
    expect(trendlinePriceAtTime({ time: 0, price: 0 }, b, 0)).toBeNull();
  });
});

describe("nearestZoneEdge", () => {
  it("picks top/bottom edge nearest current price, either anchor order", () => {
    expect(nearestZoneEdge(100, 110, 108)).toEqual({ price: 110, edge: "top" });
    expect(nearestZoneEdge(110, 100, 102)).toEqual({ price: 100, edge: "bottom" });
    expect(nearestZoneEdge(100, 110, 105)).toEqual({ price: 110, edge: "top" }); // tie -> top
  });
  it("equal edges are a level; invalid prices are null", () => {
    expect(nearestZoneEdge(100, 100, 90)).toEqual({ price: 100, edge: "level" });
    expect(nearestZoneEdge(0, 110, 100)).toBeNull();
    expect(nearestZoneEdge(100, 110, Number.NaN)).toBeNull();
  });
});

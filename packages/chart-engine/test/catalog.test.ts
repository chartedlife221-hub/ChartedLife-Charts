import { describe, expect, it } from "vitest";
import {
  CATALOG_CACHE_TTL_MS, LOW_LIQUIDITY_QUOTE_VOLUME, catalogCacheIsFresh,
  formatPriceWithTick, isLowLiquidity, mergeQuoteVolumes,
  parseExchangeInfo, parseTickerQuoteVolumes, searchCatalog,
  tickSizeDecimals, validateCatalogCache, type CatalogEntry,
} from "../src/catalog.js";
import { resolveSearchAlias } from "../src/discovery.js";
import { shareFooterLines } from "../src/share.js";

const sym = (over: Record<string, unknown>) => ({
  symbol: "SOLUSDT", baseAsset: "SOL", quoteAsset: "USDT", status: "TRADING",
  isSpotTradingAllowed: true,
  filters: [{ filterType: "PRICE_FILTER", tickSize: "0.01000000" }],
  ...over,
});

describe("parseExchangeInfo", () => {
  it("keeps TRADING USDT/USDC spot pairs with tickSize", () => {
    const out = parseExchangeInfo({ symbols: [
      sym({}),
      sym({ symbol: "SOLUSDC", quoteAsset: "USDC",
        filters: [{ filterType: "PRICE_FILTER", tickSize: "0.00100000" }] }),
      sym({ symbol: "PEPEUSDT", baseAsset: "PEPE",
        filters: [{ filterType: "PRICE_FILTER", tickSize: "0.00000010" }] }),
    ] });
    expect(out.map((e) => e.symbol)).toEqual(["SOLUSDT", "SOLUSDC", "PEPEUSDT"]);
    expect(out[0]).toMatchObject({ base: "SOL", quote: "USDT", tickSize: "0.01000000", lowLiquidity: false });
    expect(out[2]!.tickSize).toBe("0.00000010");
  });

  it("filters non-TRADING, non-spot, other quotes, mismatched and dupes", () => {
    const out = parseExchangeInfo({ symbols: [
      sym({}),
      sym({}), // dupe
      sym({ symbol: "DEADUSDT", baseAsset: "DEAD", status: "BREAK" }),
      sym({ symbol: "HALTUSDT", baseAsset: "HALT", status: "HALT" }),
      sym({ symbol: "MARGUSDT", baseAsset: "MARG", isSpotTradingAllowed: false }),
      sym({ symbol: "ETHBTC", baseAsset: "ETH", quoteAsset: "BTC" }),
      sym({ symbol: "SOLFDUSD", quoteAsset: "FDUSD" }),
      sym({ symbol: "WRONGUSDT", baseAsset: "SOL" }), // symbol != base+quote
      sym({ symbol: "lowerusdt", baseAsset: "lower" }),
      null, "junk", {},
    ] });
    expect(out.map((e) => e.symbol)).toEqual(["SOLUSDT"]);
  });

  it("absent isSpotTradingAllowed is allowed; missing filters = no tickSize", () => {
    const raw = sym({}); delete (raw as Record<string, unknown>).isSpotTradingAllowed;
    delete (raw as Record<string, unknown>).filters;
    const out = parseExchangeInfo({ symbols: [raw] });
    expect(out).toHaveLength(1);
    expect(out[0]!.tickSize).toBeUndefined();
  });

  it("malformed payloads give [] never throw", () => {
    for (const bad of [null, undefined, 42, "x", [], {}, { symbols: "no" }]) {
      expect(parseExchangeInfo(bad)).toEqual([]);
    }
  });
});

describe("liquidity: ticker volumes + low-liquidity flag", () => {
  it("parses quoteVolume, skips junk, first wins", () => {
    const vols = parseTickerQuoteVolumes([
      { symbol: "SOLUSDT", quoteVolume: "1234567.89" },
      { symbol: "SOLUSDT", quoteVolume: "1" },
      { symbol: "BADUSDT", quoteVolume: "NaN" },
      { symbol: "NEGUSDT", quoteVolume: "-5" },
      null, {},
    ]);
    expect(vols.get("SOLUSDT")).toBeCloseTo(1234567.89);
    expect(vols.has("BADUSDT")).toBe(false);
    expect(parseTickerQuoteVolumes("junk").size).toBe(0);
  });

  it("unknown volume is never low; known below threshold is", () => {
    expect(isLowLiquidity(undefined)).toBe(false);
    expect(isLowLiquidity(LOW_LIQUIDITY_QUOTE_VOLUME - 1)).toBe(true);
    expect(isLowLiquidity(LOW_LIQUIDITY_QUOTE_VOLUME)).toBe(false);
    const entries = parseExchangeInfo({ symbols: [sym({}),
      sym({ symbol: "THINUSDT", baseAsset: "THIN" })] });
    const merged = mergeQuoteVolumes(entries, new Map([["THINUSDT", 5_000]]));
    expect(merged[0]!.lowLiquidity).toBe(false); // unknown, not labelled
    expect(merged[0]!.quoteVolume).toBeUndefined();
    expect(merged[1]).toMatchObject({ quoteVolume: 5_000, lowLiquidity: true });
  });
});

describe("tickSizeDecimals / formatPriceWithTick", () => {
  it("decimals from exchangeInfo tickSize strings", () => {
    expect(tickSizeDecimals("0.01000000")).toBe(2);
    expect(tickSizeDecimals("0.00100000")).toBe(3);
    expect(tickSizeDecimals("0.00000100")).toBe(6);
    expect(tickSizeDecimals("0.00000010")).toBe(7);
    expect(tickSizeDecimals("1.00000000")).toBe(0);
    expect(tickSizeDecimals("10.00000000")).toBe(0);
    expect(tickSizeDecimals("1e-8")).toBe(8);
    expect(tickSizeDecimals(0.01)).toBe(2);
    for (const bad of [undefined, null, "", "0", "-0.01", "abc", Number.NaN]) {
      expect(tickSizeDecimals(bad as never)).toBeUndefined();
    }
  });

  it("formats at tick precision, magnitude fallback without tick", () => {
    expect(formatPriceWithTick(97123.456, "0.01000000", "en")).toBe("97,123.46");
    expect(formatPriceWithTick(0.000012345, "0.00000010", "en")).toBe("0.0000123");
    expect(formatPriceWithTick(2650.1, "0.01000000", "en")).toBe("2,650.10");
    expect(formatPriceWithTick(1234.567, undefined, "en")).toBe("1,234.57");
    expect(formatPriceWithTick(0.523456789, undefined, "en")).toBe("0.52345679");
    expect(formatPriceWithTick(Number.NaN, "0.01")).toBe("—");
  });
});

const entry = (symbol: string, quoteVolume?: number): CatalogEntry => {
  const quote = symbol.endsWith("USDC") ? "USDC" : "USDT";
  return {
    symbol, base: symbol.slice(0, -4), quote,
    ...(quoteVolume !== undefined ? { quoteVolume } : {}),
    lowLiquidity: isLowLiquidity(quoteVolume),
  };
};

describe("searchCatalog ranking + liquidity filter", () => {
  const catalog = [
    entry("SOLUSDC", 50_000_000), entry("SOLUSDT", 900_000_000),
    entry("SOLXUSDT", 200_000), entry("WUSDT", 5_000_000),
    entry("THINUSDT", 5_000), entry("THIN2USDT", 500),
  ];
  it("exact base first, USDT before USDC, then prefix by volume", () => {
    expect(searchCatalog(catalog, "sol").map((e) => e.symbol))
      .toEqual(["SOLUSDT", "SOLUSDC", "SOLXUSDT"]);
    expect(searchCatalog(catalog, "SOLUSDT")[0]!.symbol).toBe("SOLUSDT");
    expect(searchCatalog(catalog, "sol/usdt")[0]!.symbol).toBe("SOLUSDT");
  });
  it("known volume <10k filtered from fuzzy, exact still shows badged", () => {
    // THIN2 (500) hidden on prefix; THIN (5k) also fuzzy-hidden.
    expect(searchCatalog(catalog, "thi").map((e) => e.symbol)).toEqual([]);
    const exact = searchCatalog(catalog, "THIN");
    expect(exact.map((e) => e.symbol)).toEqual(["THINUSDT"]);
    expect(exact[0]!.lowLiquidity).toBe(true);
  });
  it("unknown volume stays searchable; empty/junk query = []", () => {
    expect(searchCatalog([entry("NEWUSDT")], "new")).toHaveLength(1);
    expect(searchCatalog(catalog, "")).toEqual([]);
    expect(searchCatalog(catalog, "الذهب")).toEqual([]); // aliases upstream
    expect(searchCatalog(catalog, "zzz")).toEqual([]);
  });
  it("limit respected", () => {
    expect(searchCatalog(catalog, "s", 2)).toHaveLength(2);
  });
});

describe("catalog cache validation + freshness", () => {
  const good = { fetchedAt: 1_000, entries: [
    { symbol: "SOLUSDT", base: "SOL", quote: "USDT", tickSize: "0.01", quoteVolume: 42 },
    { symbol: "SOLUSDT", base: "SOL", quote: "USDT" }, // dupe dropped
    { symbol: "BAD", base: "B", quote: "BTC" },
    { symbol: "XRPUSDC", base: "XRP", quote: "USDC", tickSize: "junk", quoteVolume: -1 },
    "junk",
  ] };
  it("sanitizes per item, recomputes lowLiquidity", () => {
    const cache = validateCatalogCache(good)!;
    expect(cache.entries.map((e) => e.symbol)).toEqual(["SOLUSDT", "XRPUSDC"]);
    expect(cache.entries[0]!.lowLiquidity).toBe(true); // 42 < 100k
    expect(cache.entries[1]!.tickSize).toBeUndefined();
    expect(cache.entries[1]!.quoteVolume).toBeUndefined();
  });
  it("corrupt cache = null; TTL freshness", () => {
    for (const bad of [null, {}, { fetchedAt: 0, entries: [] },
      { fetchedAt: "x", entries: [{}] }]) {
      expect(validateCatalogCache(bad)).toBeNull();
    }
    const cache = validateCatalogCache(good)!;
    expect(catalogCacheIsFresh(cache, 1_000 + CATALOG_CACHE_TTL_MS - 1)).toBe(true);
    expect(catalogCacheIsFresh(cache, 1_000 + CATALOG_CACHE_TTL_MS)).toBe(false);
    expect(catalogCacheIsFresh(null, 1_000)).toBe(false);
  });
});

describe("v0.22.0 aliases preserved + curated names", () => {
  it("Arabic gold/bitcoin/ethereum/solana still resolve", () => {
    expect(resolveSearchAlias("الذهب")).toBe("GOLD");
    expect(resolveSearchAlias("بيتكوين")).toBe("BTCUSDT");
    expect(resolveSearchAlias("إيثيريوم")).toBe("ETHUSDT");
    expect(resolveSearchAlias("سولانا")).toBe("SOLUSDT");
    expect(resolveSearchAlias("ريبل")).toBe("XRPUSDT");
    expect(resolveSearchAlias("دوجكوين")).toBe("DOGEUSDT");
  });
  it("new curated EN/AR aliases resolve; unlisted still null", () => {
    expect(resolveSearchAlias("cardano")).toBe("ADAUSDT");
    expect(resolveSearchAlias("كاردانو")).toBe("ADAUSDT");
    expect(resolveSearchAlias("لايتكوين")).toBe("LTCUSDT");
    expect(resolveSearchAlias("xaut")).toBe("XAUTUSDT");
    expect(resolveSearchAlias("paxg")).toBe("PAXGUSDT");
    expect(resolveSearchAlias("silver")).toBeNull();
    expect(resolveSearchAlias("الفضة")).toBeNull();
  });
  it("XAUT share footer is token-not-spot", () => {
    const lines = shareFooterLines({
      symbolLabel: "XAUT token", symbol: "XAUTUSDT", interval: "15m",
      price: 2650, capturedAt: 0, siteUrl: "example",
    });
    expect(lines.join("\n")).toContain("XAUT token — not spot XAUUSD");
  });
});

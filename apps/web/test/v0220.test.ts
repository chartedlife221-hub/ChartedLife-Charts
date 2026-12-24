import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  CURATED_BASES, EXCHANGE_INFO_URL, GOLD_PROXY_SYMBOLS, POPULAR_COUNT, SYMBOLS,
  TICKER_24H_URL, fetchSpotCatalog, isGoldProxySymbol, needsValidation,
  symbolInfo, symbolSearchError,
} from "../src/feed/binance.js";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.22.2 crypto breadth: curated builtins", () => {
  it("30-50 builtins, unique, popular slice sane", () => {
    expect(SYMBOLS.length).toBeGreaterThanOrEqual(30);
    expect(SYMBOLS.length).toBeLessThanOrEqual(50);
    expect(new Set(SYMBOLS.map((s) => s.symbol)).size).toBe(SYMBOLS.length);
    expect(CURATED_BASES.length).toBeGreaterThanOrEqual(30);
    expect(POPULAR_COUNT).toBeLessThan(SYMBOLS.length);
    for (const base of ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LINK"]) {
      expect(SYMBOLS.some((s) => s.symbol === `${base}USDT`), base).toBe(true);
    }
  });

  it("XAUT present, token-not-spot, deliberately unverified in code", () => {
    const xaut = SYMBOLS.find((s) => s.symbol === "XAUTUSDT")!;
    expect(xaut.label).toContain("token");
    expect(xaut.note).toContain("not spot XAUUSD");
    // No live claim: first tap must validate against Binance klines.
    expect(xaut.verified).toBe(false);
    expect(app).toContain("target.verified === false");
    for (const lang of ["en", "ar"] as const) {
      expect(makeT(lang)("noteXaut")).toContain("XAUT");
    }
    expect(makeT("en")("noteXaut")).toContain("not spot XAUUSD");
  });

  it("GOLD alias trio + DXY honesty preserved", () => {
    expect(app).toContain('["XAUUSDT", "PAXGUSDT", "XAUTUSDT"]');
    expect(SYMBOLS.find((s) => s.symbol === "DXY")!.pair).toBeNull();
    expect(SYMBOLS.find((s) => s.symbol === "XAUUSDT")!.market).toBe("futures");
  });

  it("symbolInfo: catalog enriches, USDC typed label, XAUT stays unverified", () => {
    const entry = {
      symbol: "XAUTUSDT", base: "XAUT", quote: "USDT" as const,
      tickSize: "0.01000000", quoteVolume: 5_000, lowLiquidity: true,
    };
    const enriched = symbolInfo("XAUTUSDT", entry);
    expect(enriched.tickSize).toBe("0.01000000");
    expect(enriched.lowLiquidity).toBe(true);
    expect(enriched.verified).toBe(false); // catalog never flips XAUT
    expect(symbolInfo("SOLUSDC").label).toBe("SOL / USDC");
    expect(symbolSearchError("SOLUSDC")).toContain("SOL/USDC");
  });
});

describe("v0.22.2 catalog fetch (browser-direct, cached)", () => {
  const infoJson = { symbols: [
    { symbol: "SOLUSDT", baseAsset: "SOL", quoteAsset: "USDT", status: "TRADING",
      isSpotTradingAllowed: true,
      filters: [{ filterType: "PRICE_FILTER", tickSize: "0.01000000" }] },
    { symbol: "DEADUSDT", baseAsset: "DEAD", quoteAsset: "USDT", status: "BREAK" },
  ] };
  const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json });

  it("exchangeInfo + 24h ticker merge; URLs are the public data mirror", async () => {
    expect(EXCHANGE_INFO_URL).toContain("data-api.binance.vision/api/v3/exchangeInfo");
    expect(TICKER_24H_URL).toContain("/api/v3/ticker/24hr");
    const fetchFn = vi.fn(async (url: string) =>
      url.includes("exchangeInfo") ? ok(infoJson)
        : ok([{ symbol: "SOLUSDT", quoteVolume: "5000" }]));
    const entries = await fetchSpotCatalog(fetchFn as never);
    expect(entries.map((e) => e.symbol)).toEqual(["SOLUSDT"]); // BREAK filtered
    expect(entries[0]).toMatchObject({ tickSize: "0.01000000", lowLiquidity: true });
  });

  it("ticker failure keeps catalog with unknown liquidity", async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (url.includes("exchangeInfo")) return ok(infoJson);
      throw new Error("offline");
    });
    const entries = await fetchSpotCatalog(fetchFn as never);
    expect(entries[0]!.quoteVolume).toBeUndefined();
    expect(entries[0]!.lowLiquidity).toBe(false);
  });

  it("exchangeInfo failure throws (caller keeps builtins + says so)", async () => {
    const fetchFn = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    await expect(fetchSpotCatalog(fetchFn as never)).rejects.toThrow(/catalog/);
    expect(app).toContain('t("catalogOffline")');
    expect(app).toContain("chartedlife.catalog.v1");
    expect(app).toContain("catalogCacheIsFresh");
  });
});

describe("v0.22.2 search UI reuse + badge + tick formatting", () => {
  it("existing search sheet, badge, no new chrome on chart", () => {
    expect(app).toContain('className="search-results"');
    expect(app).toContain("searchCatalog(catalog, query, 30)");
    expect(app).toContain("low-liq-badge");
    expect(css).toContain(".low-liq-badge{");
    expect(canvas).not.toContain("low-liq-badge");
  });
  it("tick decimals reach canvas axis/OHLC and header/pulse prices", () => {
    expect(app).toContain("priceDecimals={tickSizeDecimals(info.tickSize)}");
    expect(app).toContain("formatPriceWithTick");
    expect(canvas).toContain("priceDecimals?: number");
    expect(canvas).toContain("p.priceDecimals");
  });
  it("EN/AR parity for new keys + version v0.22.2", () => {
    for (const key of ["lowLiquidity:", "lowLiquidityTitle:", "noteXaut:", "catalogOffline:"]) {
      expect(i18n.match(new RegExp(key, "g")), key).toHaveLength(2);
    }
    expect(i18n.match(/v0\.36.18/g)).toHaveLength(2);
    expect(makeT("en")("appVersion")).toContain("v0.36.18");
    expect(makeT("ar")("lowLiquidity")).not.toBe(makeT("en")("lowLiquidity"));
  });
  it("README/changelog honest v0.22.2", () => {
    expect(readme).toContain("v0.36.18 beta");
    expect(readme).toContain("XAUT");
    expect(readme).toContain("not spot XAUUSD");
    expect(changelog).toContain("## v0.22.2");
  });
});

describe("v0.22.2 Sentinel blockers", () => {
  const legal = readFileSync(new URL("../src/legal/LegalPanel.tsx", import.meta.url), "utf8");

  it("1: gold-proxy not-spot note persists after validation/price, EN/AR", () => {
    expect(GOLD_PROXY_SYMBOLS).toEqual(["XAUUSDT", "PAXGUSDT", "XAUTUSDT"]);
    for (const sym of GOLD_PROXY_SYMBOLS) expect(isGoldProxySymbol(sym)).toBe(true);
    expect(isGoldProxySymbol("BTCUSDT")).toBe(false);
    // Checked XAUT still says token-not-spot in both languages.
    expect(makeT("en")("noteXautChecked")).toContain("not spot XAUUSD");
    expect(makeT("ar")("noteXautChecked")).toContain("XAUT");
    expect(makeT("ar")("noteXautChecked")).toContain("ليس XAUUSD");
    // symbolNote is validation-aware; price rows keep the note line.
    expect(app).toContain('t(validated.has(s.symbol) ? "noteXautChecked" : "noteXaut")');
    expect(app).toContain("rowSubline(s, tick)");
    expect(app).toContain('className="proxy-note">{symbolNote(s)}');
    expect(css).toContain(".search-main small.proxy-note{white-space:normal");
    // Symbol line no longer swaps the note for a plain checked label.
    expect(app).toContain('<span className="note">{symbolNote(info)}</span>');
    expect(app).not.toContain('validated.has(symbol) ? t("binanceChecked")');
    expect(app).not.toContain('validated.has(s.symbol) ? t("verifiedBinance")');
  });

  it("2: share-link landing validates unverified/XAUT; add gated until pass", () => {
    const none = new Set<string>();
    expect(needsValidation(symbolInfo("XAUTUSDT"), none)).toBe(true);
    expect(needsValidation(symbolInfo("FOOUSDT"), none)).toBe(true);
    expect(needsValidation(symbolInfo("XAUTUSDT"), new Set(["XAUTUSDT"]))).toBe(false);
    expect(needsValidation(symbolInfo("BTCUSDT"), none)).toBe(false);
    expect(needsValidation(symbolInfo("DXY"), none)).toBe(false); // no pair
    // Landing effect runs the Binance check; failure clears for retry.
    expect(app).toContain("landingValidationRef");
    expect(app).toContain("if (!needsValidation(info, validated)) return;");
    expect(app).toContain("landingValidationRef.current.delete(target.symbol)");
    // Symbol-line add is disabled while unverified (search star already was).
    expect(app).toContain("disabled={needsValidation(info, validated)}");
    // README tells the same truth.
    expect(readme).toContain("share link landing");
    expect(readme).toContain("watchlist add stays gated until it passes");
  });

  it("3: low-liquidity badge on header/symbol-line/Pulse; stale + retry", () => {
    expect(app).toContain('lowLiqBadge(activePaneInfo)'); // header
    expect(app).toContain("{symbolNote(info)}</span>{lowLiqBadge(info)}"); // symbol line
    expect(app).toContain('fmtTick(last.close, info.tickSize) : symbol === "XAUUSD" ? t(xauusdPulsePriceKey(statusView, xauusdPersonalAccess)) : "—"}</strong>{lowLiqBadge(info)}'); // Pulse
    expect(app).toContain("</b>{lowLiqBadge(pulseBest.info)}");
    expect(app).toContain("</b>{lowLiqBadge(pulseWorst.info)}");
    expect(css).toContain("header .symbol-btn span.low-liq-badge{display:inline-block}");
    // Stale saved catalog is labelled in the sheet, EN/AR.
    expect(app).toContain("catalogStale");
    expect(app).toContain('t("catalogStale")');
    expect(makeT("en")("catalogStale")).toContain("out of date");
    expect(makeT("ar")("catalogStale")).not.toBe(makeT("en")("catalogStale"));
    // Failed fetch clears the in-flight guard: reopening search retries.
    expect(app).toContain(".finally(() => { catalogFetchRef.current = false; })");
    expect(app).toContain("setCatalogCache({ fetchedAt, entries })");
  });

  it("LegalPanel discloses tokens, catalog cache and low liquidity", () => {
    expect(legal).toContain("PAXG and XAUT are gold-backed tokens");
    expect(legal).toContain("cached on your device for up to 6 hours");
    expect(legal).toContain("low-liquidity badge");
    expect(legal).toContain("checked against Binance on landing");
    expect(makeT("en")("legalUpdated")).toContain("20 December 2026");
  });
});

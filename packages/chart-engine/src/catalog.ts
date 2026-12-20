// Binance spot catalog: pure parsing / filtering / ranking / price
// formatting for the searchable symbol catalog (v0.22.0). No deps, no
// fetch here — the web app fetches exchangeInfo + 24h tickers
// browser-direct and caches the parsed result; everything untrusted
// (network JSON, localStorage cache) is validated per item so a bad
// payload can never blank the app or invent a market.
//
// Honesty rules:
// - Only status TRADING, spot-allowed, USDT/USDC-quoted pairs enter.
// - Liquidity is the 24h quoteVolume (in the quote asset, ~USD for
//   USDT/USDC). Unknown volume is unknown — never labelled liquid or
//   low. Known volume below LOW_LIQUIDITY_QUOTE_VOLUME gets a
//   low-liquidity badge; known volume below MIN_SEARCH_QUOTE_VOLUME
//   is filtered out of fuzzy search results but an exact symbol/base
//   match still shows (with the badge), so nothing is silently hidden
//   from a user who typed it exactly.

export type CatalogQuote = "USDT" | "USDC";
export const CATALOG_QUOTES: readonly CatalogQuote[] = ["USDT", "USDC"];

/** 24h quote volume (~USD) below this = low-liquidity badge. */
export const LOW_LIQUIDITY_QUOTE_VOLUME = 100_000;
/** Known 24h quote volume below this is filtered from fuzzy search. */
export const MIN_SEARCH_QUOTE_VOLUME = 10_000;
/** Catalog cache lifetime: exchangeInfo/tickers refetched after this. */
export const CATALOG_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface CatalogEntry {
  symbol: string; // e.g. "SOLUSDT"
  base: string; // e.g. "SOL"
  quote: CatalogQuote;
  /** PRICE_FILTER tickSize as reported, e.g. "0.01000000". */
  tickSize?: string;
  /** 24h quote volume in quote asset; absent when unknown. */
  quoteVolume?: number;
  /** True only when quoteVolume is known and below the threshold. */
  lowLiquidity: boolean;
}

const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function finiteNonNegative(v: unknown): number | undefined {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function isLowLiquidity(quoteVolume: number | undefined): boolean {
  return quoteVolume !== undefined && quoteVolume < LOW_LIQUIDITY_QUOTE_VOLUME;
}

function makeEntry(
  symbol: string, base: string, quote: CatalogQuote,
  tickSize?: string, quoteVolume?: number,
): CatalogEntry {
  const entry: CatalogEntry = { symbol, base, quote, lowLiquidity: isLowLiquidity(quoteVolume) };
  if (tickSize !== undefined) entry.tickSize = tickSize;
  if (quoteVolume !== undefined) entry.quoteVolume = quoteVolume;
  return entry;
}

/**
 * Parse Binance spot exchangeInfo JSON into catalog entries.
 * Keeps only status TRADING + isSpotTradingAllowed (absent = allowed,
 * explicit false = excluded) + USDT/USDC quotes. Dedupes by symbol,
 * first occurrence wins. Malformed input -> [] (caller falls back to
 * builtins + typed-pair validation, never a crash).
 */
export function parseExchangeInfo(input: unknown): CatalogEntry[] {
  if (!isRecord(input) || !Array.isArray(input.symbols)) return [];
  const seen = new Set<string>();
  const out: CatalogEntry[] = [];
  for (const raw of input.symbols) {
    if (!isRecord(raw)) continue;
    const { symbol, baseAsset, quoteAsset, status } = raw;
    if (typeof symbol !== "string" || !SYMBOL_RE.test(symbol)) continue;
    if (status !== "TRADING") continue;
    if (raw.isSpotTradingAllowed === false) continue;
    if (quoteAsset !== "USDT" && quoteAsset !== "USDC") continue;
    if (typeof baseAsset !== "string" || !SYMBOL_RE.test(baseAsset)) continue;
    if (symbol !== `${baseAsset}${quoteAsset}`) continue;
    if (seen.has(symbol)) continue;
    seen.add(symbol);
    let tickSize: string | undefined;
    if (Array.isArray(raw.filters)) {
      for (const f of raw.filters) {
        if (isRecord(f) && f.filterType === "PRICE_FILTER" &&
            typeof f.tickSize === "string" && Number(f.tickSize) > 0) {
          tickSize = f.tickSize;
          break;
        }
      }
    }
    out.push(makeEntry(symbol, baseAsset, quoteAsset, tickSize));
  }
  return out;
}

/** Parse Binance 24h ticker array JSON into symbol -> quoteVolume. */
export function parseTickerQuoteVolumes(input: unknown): Map<string, number> {
  const out = new Map<string, number>();
  if (!Array.isArray(input)) return out;
  for (const raw of input) {
    if (!isRecord(raw) || typeof raw.symbol !== "string") continue;
    const qv = finiteNonNegative(raw.quoteVolume);
    if (qv !== undefined && !out.has(raw.symbol)) out.set(raw.symbol, qv);
  }
  return out;
}

/** Attach 24h quote volumes (and the low-liquidity flag) to entries. */
export function mergeQuoteVolumes(
  entries: readonly CatalogEntry[],
  volumes: ReadonlyMap<string, number>,
): CatalogEntry[] {
  return entries.map((e) => {
    const qv = volumes.get(e.symbol);
    return qv === undefined ? e : makeEntry(e.symbol, e.base, e.quote, e.tickSize, qv);
  });
}

export interface CatalogCache {
  fetchedAt: number;
  entries: CatalogEntry[];
}

/** Validate a cached catalog from storage; corrupt -> null. */
export function validateCatalogCache(input: unknown): CatalogCache | null {
  if (!isRecord(input) || !Array.isArray(input.entries)) return null;
  const fetchedAt = finiteNonNegative(input.fetchedAt);
  if (fetchedAt === undefined || fetchedAt === 0) return null;
  const seen = new Set<string>();
  const entries: CatalogEntry[] = [];
  for (const raw of input.entries) {
    if (!isRecord(raw)) continue;
    const { symbol, base, quote } = raw;
    if (typeof symbol !== "string" || !SYMBOL_RE.test(symbol) || seen.has(symbol)) continue;
    if (quote !== "USDT" && quote !== "USDC") continue;
    if (typeof base !== "string" || symbol !== `${base}${quote}`) continue;
    seen.add(symbol);
    const tickSize = typeof raw.tickSize === "string" && Number(raw.tickSize) > 0
      ? raw.tickSize : undefined;
    entries.push(makeEntry(symbol, base, quote, tickSize, finiteNonNegative(raw.quoteVolume)));
  }
  return entries.length > 0 ? { fetchedAt, entries } : null;
}

export function catalogCacheIsFresh(cache: CatalogCache | null, now: number): boolean {
  return cache !== null && now - cache.fetchedAt < CATALOG_CACHE_TTL_MS && now >= cache.fetchedAt;
}

/**
 * Decimal places implied by a tickSize: "0.01000000" -> 2,
 * "0.00000100" -> 6, "1.00000000" -> 0, "10" -> 0, "1e-8" -> 8.
 * Capped at 8 (Binance spot price precision). Invalid -> undefined.
 */
export function tickSizeDecimals(tickSize: string | number | undefined | null): number | undefined {
  if (tickSize === undefined || tickSize === null) return undefined;
  const n = typeof tickSize === "string" ? Number(tickSize) : tickSize;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  if (n >= 1) return 0;
  // Count decimals from the plain string form when available so
  // trailing zeros in exchangeInfo ("0.01000000") don't inflate it,
  // and float noise (0.000001 -> "1e-6") stays exact.
  const s = typeof tickSize === "string" ? tickSize.trim() : String(tickSize);
  const plain = /^0\.(\d+)$/.exec(s);
  if (plain) {
    const frac = plain[1]!.replace(/0+$/, "");
    return Math.min(8, frac.length);
  }
  const decimals = Math.round(-Math.log10(n));
  return Math.min(8, Math.max(0, decimals));
}

/**
 * Format a price at the pair's tickSize precision when known
 * (PEPE 0.00001234, BTC 97,123.45), else magnitude fallback
 * (>= 100: 2dp, >= 1: 4dp, < 1: up to 8dp trimmed by Intl).
 * Non-finite -> "—".
 */
export function formatPriceWithTick(
  value: number,
  tickSize: string | number | undefined | null,
  locale?: string,
): string {
  if (!Number.isFinite(value)) return "—";
  const decimals = tickSizeDecimals(tickSize);
  if (decimals !== undefined) {
    return value.toLocaleString(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  const abs = Math.abs(value);
  return value.toLocaleString(locale, {
    maximumFractionDigits: abs >= 100 ? 2 : abs >= 1 ? 4 : 8,
  });
}

/**
 * Rank catalog entries for a search query. Latin/digit queries only
 * (Arabic aliases resolve in discovery.ts before this is consulted).
 * Order: exact symbol, exact base, base prefix, symbol prefix,
 * contains; ties by quote (USDT before USDC), then 24h quote volume
 * descending (unknown last), then symbol. Known volume below
 * MIN_SEARCH_QUOTE_VOLUME is filtered unless the match is exact.
 */
export function searchCatalog(
  entries: readonly CatalogEntry[],
  query: string,
  limit = 30,
): CatalogEntry[] {
  const q = query.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!q || limit <= 0) return [];
  const scored: { entry: CatalogEntry; rank: number }[] = [];
  for (const entry of entries) {
    let rank: number;
    if (entry.symbol === q) rank = 0;
    else if (entry.base === q) rank = 1;
    else if (entry.base.startsWith(q)) rank = 2;
    else if (entry.symbol.startsWith(q)) rank = 3;
    else if (entry.symbol.includes(q)) rank = 4;
    else continue;
    if (rank > 1 && entry.quoteVolume !== undefined &&
        entry.quoteVolume < MIN_SEARCH_QUOTE_VOLUME) continue;
    scored.push({ entry, rank });
  }
  scored.sort((a, b) =>
    a.rank - b.rank ||
    (a.entry.quote === b.entry.quote ? 0 : a.entry.quote === "USDT" ? -1 : 1) ||
    (b.entry.quoteVolume ?? -1) - (a.entry.quoteVolume ?? -1) ||
    a.entry.symbol.localeCompare(b.entry.symbol));
  return scored.slice(0, limit).map((s) => s.entry);
}

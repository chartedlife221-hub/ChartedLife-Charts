import {
  INITIAL_HISTORY_BARS, INTERVALS as ENGINE_INTERVALS,
  mergeQuoteVolumes, parseExchangeInfo, parseTickerQuoteVolumes,
  type Candle, type CatalogEntry, type Interval,
} from "@chartedlife/chart-engine";

export interface SymbolInfo {
  symbol: string;
  label: string;
  /** Binance pair, or null when no feed is connected (DXY). */
  pair: string | null;
  note: string;
  /** False for typed pairs not yet checked against Binance. */
  verified?: boolean;
  /** Which Binance market the pair lives on. Absent means spot. */
  market?: Market;
  /** Catalog PRICE_FILTER tickSize, when the catalog has loaded. */
  tickSize?: string;
  /** Known 24h quote volume below the low-liquidity threshold. */
  lowLiquidity?: boolean;
}

export type Market = "spot" | "futures";

/**
 * Curated spot majors (v0.22.0): always searchable even before the
 * live catalog loads or if it fails. The full Binance spot catalog
 * (USDT/USDC, TRADING) is fetched browser-direct on first search and
 * cached 6h — see fetchSpotCatalog. Order = Popular list order.
 */
export const CURATED_BASES = [
  "BTC", "ETH", "SOL", "XRP", "BNB", "DOGE", "ADA", "TRX", "LINK",
  "AVAX", "DOT", "LTC", "BCH", "NEAR", "UNI", "ATOM", "FIL", "APT",
  "ARB", "OP", "INJ", "SUI", "PEPE", "SHIB", "XLM", "HBAR", "ICP",
  "ETC", "VET", "ALGO", "AAVE", "GRT", "SAND", "MANA", "AXS", "LDO",
] as const;

const curated = (base: string): SymbolInfo => ({
  symbol: `${base}USDT`, label: `${base} / USDT`, pair: `${base}USDT`,
  note: "Binance live", verified: true,
});

export const SYMBOLS: SymbolInfo[] = [
  curated("BTC"),
  curated("ETH"),
  {
    symbol: "XAUUSDT",
    label: "GOLD perp",
    pair: "XAUUSDT",
    market: "futures",
    note: "Binance gold perpetual — tracks gold closely, not spot XAUUSD; trades 24/7",
  },
  {
    symbol: "PAXGUSDT",
    label: "PAXG token",
    pair: "PAXGUSDT",
    note: "PAXG token — tracks gold, not spot XAUUSD",
  },
  {
    // XAUT (Tether Gold token): listed as a builtin for discovery but
    // deliberately NOT verified in code — first tap validates the
    // pair against Binance klines before switching, and the star
    // stays disabled until then. Token, never spot XAUUSD.
    symbol: "XAUTUSDT",
    label: "XAUT token",
    pair: "XAUTUSDT",
    note: "XAUT token — tracks gold, not spot XAUUSD; tap to check on Binance",
    verified: false,
  },
  { symbol: "DXY", label: "US Dollar Index", pair: null, note: "Feed not connected yet" },
  ...CURATED_BASES.filter((b) => b !== "BTC" && b !== "ETH").map(curated),
];

/** How many builtins the empty-query Popular list shows. */
export const POPULAR_COUNT = 14;

/** Real asset names for palette NAME column — never feed notes. */
const BASE_NAMES: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", XRP: "XRP", BNB: "BNB",
  DOGE: "Dogecoin", ADA: "Cardano", TRX: "TRON", LINK: "Chainlink",
  AVAX: "Avalanche", DOT: "Polkadot", LTC: "Litecoin", BCH: "Bitcoin Cash",
  NEAR: "NEAR Protocol", UNI: "Uniswap", ATOM: "Cosmos", FIL: "Filecoin",
  APT: "Aptos", ARB: "Arbitrum", OP: "Optimism", INJ: "Injective",
  SUI: "Sui", PEPE: "Pepe", SHIB: "Shiba Inu", XLM: "Stellar",
  HBAR: "Hedera", ICP: "Internet Computer", ETC: "Ethereum Classic",
  VET: "VeChain", ALGO: "Algorand", AAVE: "Aave", GRT: "The Graph",
  SAND: "The Sandbox", MANA: "Decentraland", AXS: "Axie Infinity",
  LDO: "Lido DAO", EUR: "Euro", GBP: "British Pound", JPY: "Japanese Yen",
  USDT: "Tether", USDC: "USD Coin",
};
export function symbolDisplayName(info: SymbolInfo): string {
  if (info.symbol === "XAUUSDT") return "Gold perpetual — not spot";
  if (info.symbol === "PAXGUSDT") return "PAXG gold token — not spot";
  if (info.symbol === "XAUTUSDT") return "XAUT gold token — not spot";
  if (info.symbol === "XAUUSD") return "Gold spot — setup required";
  if (info.symbol === "DXY") return "US Dollar Index";
  const base = info.symbol.replace(/(USDT|USDC)$/, "");
  return BASE_NAMES[base] ?? base;
}

/** Catalog entry -> display info (verified: it came from exchangeInfo). */
export function catalogSymbolInfo(entry: CatalogEntry): SymbolInfo {
  return {
    symbol: entry.symbol,
    label: `${entry.base} / ${entry.quote}`,
    pair: entry.symbol,
    note: "Binance live",
    verified: true,
    ...(entry.tickSize !== undefined ? { tickSize: entry.tickSize } : {}),
    ...(entry.lowLiquidity ? { lowLiquidity: true } : {}),
  };
}

/**
 * Built-in info, a catalog pair, or a dynamic typed pair. A catalog
 * entry enriches a builtin with tickSize / low-liquidity; it never
 * flips XAUT to verified (that takes a live klines check on tap).
 */
export const XAUUSD_SPOT_INFO: SymbolInfo = {
  symbol: "XAUUSD", label: "XAUUSD spot", pair: null,
  note: "Gold spot — setup required (display rights)", verified: false,
};
export function symbolInfo(symbol: string, entry?: CatalogEntry): SymbolInfo {
  if (symbol === "XAUUSD") return XAUUSD_SPOT_INFO;
  const builtin = SYMBOLS.find((s) => s.symbol === symbol);
  if (builtin) {
    if (!entry || entry.symbol !== symbol) return builtin;
    return {
      ...builtin,
      ...(entry.tickSize !== undefined ? { tickSize: entry.tickSize } : {}),
      ...(entry.lowLiquidity ? { lowLiquidity: true } : {}),
    };
  }
  if (entry && entry.symbol === symbol) return catalogSymbolInfo(entry);
  const quote = symbol.endsWith("USDC") ? "USDC" : "USDT";
  const base = symbol.endsWith(quote) ? symbol.slice(0, -4) : symbol;
  return {
    symbol, label: `${base} / ${quote}`, pair: symbol,
    note: "Not verified — tap to check on Binance", verified: false,
  };
}

/**
 * Gold proxies that must always carry their not-spot-XAUUSD note —
 * after validation and beside a live price, in search, watchlist and
 * the chart symbol line (Sentinel blocker, v0.22.0). A price or a
 * "checked" state never replaces the disclosure.
 */
export const GOLD_PROXY_SYMBOLS: readonly string[] = ["XAUUSDT", "PAXGUSDT", "XAUTUSDT"];
export function isGoldProxySymbol(symbol: string): boolean {
  return GOLD_PROXY_SYMBOLS.includes(symbol);
}

/**
 * True when a symbol still needs a live Binance klines check before
 * it may be watchlisted: typed pairs and XAUT (verified === false)
 * that have not passed validation on this device. Catalog pairs and
 * curated builtins are verified; DXY has no pair to check. Share-link
 * landings run this check automatically (see App), and the watchlist
 * add stays gated until it passes.
 */
export function needsValidation(
  info: SymbolInfo,
  validated: ReadonlySet<string>,
): boolean {
  return info.pair !== null && info.verified === false && !validated.has(info.symbol);
}

export const INTERVALS: Interval[] = [...ENGINE_INTERVALS];

const REST = "https://data-api.binance.vision/api/v3/klines";
const WS = "wss://data-stream.binance.vision/ws";
// USD-M futures (gold perpetual). Klines and mini-tickers are "market"
// streams, which must use the /market routed path (Binance 2026 split).
const FUTURES_REST = "https://fapi.binance.com/fapi/v1/klines";
const FUTURES_WS = "wss://fstream.binance.com/market/ws";
const FUTURES_STREAM = "wss://fstream.binance.com/market/stream";

/** Market for a pair: built-in futures pairs, everything else spot. */
export function marketOf(pair: string): Market {
  return SYMBOLS.find((s) => s.pair === pair)?.market ?? "spot";
}

export interface KlineWindow { startTime?: number; endTime?: number; limit?: number }

/** In-flight REST dedupe (v0.29 grid): panes asking for the same
 *  pair+interval+window share one request instead of four. */
const klinesInFlight = new Map<string, Promise<Candle[]>>();
export function fetchKlines(
  pair: string,
  interval: Interval,
  window: number | KlineWindow = {},
): Promise<Candle[]> {
  const key = `${pair}|${interval}|${JSON.stringify(window)}`;
  const existing = klinesInFlight.get(key);
  if (existing) return existing;
  const request = fetchKlinesOnce(pair, interval, window)
    .finally(() => { klinesInFlight.delete(key); });
  klinesInFlight.set(key, request);
  return request;
}

async function fetchKlinesOnce(
  pair: string,
  interval: Interval,
  window: number | KlineWindow = {},
): Promise<Candle[]> {
  // Legacy callers passed a bare startTime number.
  const w: KlineWindow = typeof window === "number" ? { startTime: window } : window;
  const limit = Math.min(1000, Math.max(1, w.limit ?? INITIAL_HISTORY_BARS));
  const start = w.startTime !== undefined ? `&startTime=${w.startTime}` : "";
  const end = w.endTime !== undefined ? `&endTime=${w.endTime}` : "";
  const base = marketOf(pair) === "futures" ? FUTURES_REST : REST;
  const res = await fetch(`${base}?symbol=${pair}&interval=${interval}&limit=${limit}${start}${end}`);
  if (!res.ok) {
    throw new Error(
      res.status === 451
        ? "Binance market data is unavailable in this region (HTTP 451)."
        : res.status === 400 && marketOf(pair) === "futures"
          ? `Binance futures returned no data for ${pair}.`
          : res.status === 400
          ? `Symbol ${pair} was not found on Binance spot. Check the ticker and try again.`
          : `Market data request failed (HTTP ${res.status}).`,
    );
  }
  const rows = (await res.json()) as unknown[][];
  const now = Date.now();
  return rows.map((r, i) => ({
    time: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
    // r[6] is the candle close time. A REST candle is closed once its
    // close time is in the past; the final candle may still be forming.
    closed: Number.isFinite(Number(r[6])) ? Number(r[6]) < now : i < rows.length - 1,
  }));
}

export type FeedStatus = "loading" | "live" | "reconnecting" | "error" | "not-connected";

/** No tick for this long on an open socket = frozen LIVE; reconnect. */
export const TICK_STALE_MS = 20_000;
export function isTickStale(lastTickAt: number, now: number): boolean {
  return lastTickAt > 0 && now - lastTickAt > TICK_STALE_MS;
}

interface KlineSubscriber {
  onCandle: (c: Candle) => void;
  onStatus: (s: FeedStatus) => void;
  onReconnect?: (() => void) | undefined;
}
interface SharedKlineStream {
  subscribers: Set<KlineSubscriber>;
  close: () => void;
  lastStatus: FeedStatus;
}
/** Shared live streams (v0.29 grid): identical pair+interval panes
 *  subscribe to ONE WebSocket; the socket closes with its last
 *  subscriber. Status/reconnect fan out to every subscriber. */
const sharedKlineStreams = new Map<string, SharedKlineStream>();
export function connectKlines(
  pair: string,
  interval: Interval,
  onCandle: (c: Candle) => void,
  onStatus: (s: FeedStatus) => void,
  onReconnect?: () => void,
): () => void {
  const key = `${pair}|${interval}`;
  const subscriber: KlineSubscriber = { onCandle, onStatus, onReconnect };
  let shared = sharedKlineStreams.get(key);
  if (!shared) {
    const entry: SharedKlineStream = {
      subscribers: new Set(), close: () => undefined, lastStatus: "loading",
    };
    entry.close = connectKlinesOnce(pair, interval,
      (c) => { for (const sub of entry.subscribers) sub.onCandle(c); },
      (st) => {
        entry.lastStatus = st;
        for (const sub of entry.subscribers) sub.onStatus(st);
      },
      () => { for (const sub of entry.subscribers) sub.onReconnect?.(); });
    sharedKlineStreams.set(key, entry);
    shared = entry;
  }
  shared.subscribers.add(subscriber);
  if (shared.subscribers.size > 1) onStatus(shared.lastStatus);
  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    shared.subscribers.delete(subscriber);
    if (shared.subscribers.size === 0) {
      sharedKlineStreams.delete(key);
      shared.close();
    }
  };
}

/** Live kline stream with exponential-backoff reconnect. Returns a closer. */
function connectKlinesOnce(
  pair: string,
  interval: Interval,
  onCandle: (c: Candle) => void,
  onStatus: (s: FeedStatus) => void,
  onReconnect?: () => void,
): () => void {
  let closed = false;
  let ws: WebSocket | null = null;
  let retry = 0;
  let connectedOnce = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastTickAt = 0;
  // Watchdog: half-open socket must not show LIVE with frozen price.
  const watchdog = setInterval(() => {
    if (!closed && ws && ws.readyState === WebSocket.OPEN && isTickStale(lastTickAt, Date.now())) {
      onStatus("reconnecting");
      ws.close(); // onclose schedules reconnect with backoff
    }
  }, 5_000);

  const open = () => {
    const wsBase = marketOf(pair) === "futures" ? FUTURES_WS : WS;
    ws = new WebSocket(`${wsBase}/${pair.toLowerCase()}@kline_${interval}`);
    ws.onopen = () => {
      retry = 0;
      lastTickAt = Date.now();
      onStatus("live");
      // Candles may have been missed while disconnected; the caller
      // backfills from REST and merges (gaps are surfaced, not hidden).
      if (connectedOnce) onReconnect?.();
      connectedOnce = true;
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          k?: Record<string, string | boolean>;
        };
        if (!msg.k) return;
        lastTickAt = Date.now();
        onCandle({
          time: Number(msg.k.t),
          open: Number(msg.k.o),
          high: Number(msg.k.h),
          low: Number(msg.k.l),
          close: Number(msg.k.c),
          volume: Number(msg.k.v),
          closed: msg.k.x === true,
        });
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onclose = () => {
      if (closed) return;
      onStatus("reconnecting");
      retry += 1;
      timer = setTimeout(open, Math.min(15_000, 1000 * 2 ** retry));
    };
    ws.onerror = () => ws?.close();
  };
  open();
  return () => {
    closed = true;
    clearInterval(watchdog);
    if (timer) clearTimeout(timer);
    ws?.close();
  };
}

export interface Ticker {
  price: number;
  changePct: number;
  /** 24h quote volume when the feed provides it (v0.30 columns). */
  volume?: number;
}

/**
 * Validate a searched pair against Binance before switching to it, so an
 * invalid ticker shows an honest error instead of a broken chart.
 */
/** Human search error: never surface a raw fetch failure. */
export function symbolSearchError(pair: string): string {
  const quote = pair.endsWith("USDC") ? "USDC" : "USDT";
  const base = pair.endsWith(quote) ? pair.slice(0, -4) : pair;
  return `No Binance pair ${base}/${quote} found. Check the ticker and try again.`;
}

export const EXCHANGE_INFO_URL = "https://data-api.binance.vision/api/v3/exchangeInfo";
export const TICKER_24H_URL = "https://data-api.binance.vision/api/v3/ticker/24hr";

/**
 * Full Binance spot catalog, browser-direct (same public data mirror
 * as klines; no key, no proxy). exchangeInfo is required — failure
 * throws so the caller keeps builtins + typed-pair fallback and says
 * so. The 24h ticker (quoteVolume liquidity) is best-effort: if it
 * fails, entries return with unknown liquidity, never a fake badge.
 * Caller caches the result (6h TTL in chart-engine catalog.ts).
 */
export async function fetchSpotCatalog(
  fetchFn: typeof fetch = fetch,
): Promise<CatalogEntry[]> {
  const [infoRes, tickerRes] = await Promise.all([
    fetchFn(EXCHANGE_INFO_URL),
    fetchFn(TICKER_24H_URL).catch(() => null),
  ]);
  if (!infoRes.ok) {
    throw new Error(
      infoRes.status === 451
        ? "Binance market data is unavailable in this region (HTTP 451)."
        : `Binance catalog request failed (HTTP ${infoRes.status}).`,
    );
  }
  const entries = parseExchangeInfo(await infoRes.json() as unknown);
  if (entries.length === 0) throw new Error("Binance catalog was empty.");
  if (!tickerRes?.ok) return entries;
  try {
    return mergeQuoteVolumes(entries, parseTickerQuoteVolumes(await tickerRes.json() as unknown));
  } catch {
    return entries; // malformed ticker: liquidity unknown, catalog still usable
  }
}

export async function validateSymbol(pair: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${REST}?symbol=${pair}&interval=1m&limit=1`);
  } catch {
    throw new Error(symbolSearchError(pair));
  }
  if (!res.ok) {
    throw new Error(
      res.status === 451
        ? "Binance market data is unavailable in this region (HTTP 451)."
        : symbolSearchError(pair),
    );
  }
  const rows = (await res.json()) as unknown[];
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(symbolSearchError(pair));
  }
}

/** Parse Binance 24hr ticker rows (spot or futures) into Tickers.
 *  Malformed rows are skipped — never invented values. */
export function parseTickerSnapshots(rows: unknown): Record<string, Ticker> {
  const out: Record<string, Ticker> = {};
  if (!Array.isArray(rows)) return out;
  for (const r of rows as Record<string, unknown>[]) {
    const sym = typeof r?.symbol === "string" ? r.symbol : null;
    const price = Number(r?.lastPrice);
    const changePct = Number(r?.priceChangePercent);
    if (sym && Number.isFinite(price) && price > 0 && Number.isFinite(changePct)) {
      const volume = Number(r?.quoteVolume);
      out[sym] = { price, changePct, ...(Number.isFinite(volume) && volume >= 0 ? { volume } : {}) };
    }
  }
  return out;
}

/**
 * One-shot 24h ticker snapshots for palette LAST/% columns (v0.26.1).
 * The miniTicker WS only pushes on change and reconnects whenever the
 * visible set changes, so columns sat at "—" in the live audit; a REST
 * snapshot populates them immediately and the WS keeps them live.
 * Best-effort: failures return {} and columns stay honestly "—".
 */
export async function fetchTickerSnapshots(
  pairsIn: string[], fetchFn: typeof fetch = fetch,
): Promise<Record<string, Ticker>> {
  const unique = [...new Set(pairsIn)].slice(0, 40);
  const spot = unique.filter((p) => marketOf(p) === "spot");
  const futures = unique.filter((p) => marketOf(p) === "futures");
  const jobs: Promise<Record<string, Ticker>>[] = [];
  if (spot.length) {
    const q = encodeURIComponent(JSON.stringify(spot));
    jobs.push(fetchFn(`${TICKER_24H_URL}?symbols=${q}`)
      .then(async (r) => (r.ok ? parseTickerSnapshots(await r.json() as unknown) : {}))
      .catch(() => ({})));
  }
  for (const pair of futures) {
    jobs.push(fetchFn(`https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=${pair}`)
      .then(async (r) => (r.ok ? parseTickerSnapshots([await r.json() as unknown]) : {}))
      .catch(() => ({})));
  }
  const parts = await Promise.all(jobs);
  return Object.assign({}, ...parts);
}

/** Bulk 24h snapshot for screener-lite (one public call, no key).
 *  Best-effort: failure returns {} and screener says so. */
export async function fetchScreenerTickers(
  fetchFn: typeof fetch = fetch,
): Promise<Record<string, Ticker>> {
  try {
    const r = await fetchFn(TICKER_24H_URL);
    return r.ok ? parseTickerSnapshots(await r.json() as unknown) : {};
  } catch { return {}; }
}

/** Watchlist mini-tickers for the given Binance pairs. Returns a closer.
 *  v0.36.8: status is reported per market (spot/futures separately)
 *  and a disposed connection can never report again — previously the
 *  old socket's async onclose fired after the replacement stream had
 *  opened and latched tickerLive=false forever (persistent STALE +
 *  paused alerts while prices kept updating). */
export function connectWatchlist(
  pairsIn: string[],
  onTick: (pair: string, t: Ticker) => void,
  onStatus?: (connected: boolean, market: Market) => void,
): () => void {
  const unique = [...new Set(pairsIn)];
  const groups = (["spot", "futures"] as const)
    .map((market) => ({ market, pairs: unique.filter((p) => marketOf(p) === market) }))
    .filter((g) => g.pairs.length > 0);
  if (groups.length === 0) {
    onStatus?.(true, "spot"); onStatus?.(true, "futures");
    return () => {};
  }
  let disposed = false;
  const closers = groups.map(({ market, pairs }) => openTickerStream(
    pairs,
    market === "futures" ? FUTURES_STREAM : "wss://data-stream.binance.vision/stream",
    (pair, t) => { if (!disposed) onTick(pair, t); },
    (open) => { if (!disposed) onStatus?.(open, market); },
  ));
  return () => { disposed = true; closers.forEach((close) => close()); };
}

function openTickerStream(
  pairsIn: string[],
  baseUrl: string,
  onTick: (pair: string, t: Ticker) => void,
  onStatus?: (open: boolean) => void,
): () => void {
  const pairs = pairsIn.map((p) => p.toLowerCase());
  if (pairs.length === 0) return () => {};
  const streams = pairs.map((p) => `${p}@miniTicker`).join("/");
  let closed = false;
  let ws: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const open = () => {
    ws = new WebSocket(`${baseUrl}?streams=${streams}`);
    ws.onopen = () => { if (!closed) onStatus?.(true); };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          data?: { s: string; c: string; o: string; q?: string };
        };
        if (!msg.data) return;
        const price = Number(msg.data.c);
        const openPrice = Number(msg.data.o);
        const volume = Number(msg.data.q);
        onTick(msg.data.s, {
          price,
          changePct: openPrice ? ((price - openPrice) / openPrice) * 100 : 0,
          ...(Number.isFinite(volume) && volume >= 0 ? { volume } : {}),
        });
      } catch {
        /* ignore */
      }
    };
    ws.onclose = () => {
      if (closed) return; // intentional close: never report stale
      onStatus?.(false);
      timer = setTimeout(open, 3000);
    };
    ws.onerror = () => ws?.close();
  };
  open();
  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    ws?.close();
  };
}

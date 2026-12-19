import { INITIAL_HISTORY_BARS, INTERVALS as ENGINE_INTERVALS, type Candle, type Interval } from "@chartedlife/chart-engine";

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
}

export type Market = "spot" | "futures";

export const SYMBOLS: SymbolInfo[] = [
  { symbol: "BTCUSDT", label: "BTC / USDT", pair: "BTCUSDT", note: "Binance live", verified: true },
  { symbol: "ETHUSDT", label: "ETH / USDT", pair: "ETHUSDT", note: "Binance live", verified: true },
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
  { symbol: "DXY", label: "US Dollar Index", pair: null, note: "Feed not connected yet" },
];

/** Built-in info, or a dynamic Binance pair discovered via search. */
export function symbolInfo(symbol: string): SymbolInfo {
  const builtin = SYMBOLS.find((s) => s.symbol === symbol);
  if (builtin) return builtin;
  const base = symbol.endsWith("USDT") ? symbol.slice(0, -4) : symbol;
  return { symbol, label: `${base} / USDT`, pair: symbol, note: "Not verified — tap to check on Binance", verified: false };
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

export async function fetchKlines(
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

/** Live kline stream with exponential-backoff reconnect. Returns a closer. */
export function connectKlines(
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
}

/**
 * Validate a searched pair against Binance before switching to it, so an
 * invalid ticker shows an honest error instead of a broken chart.
 */
/** Human search error: never surface a raw fetch failure. */
export function symbolSearchError(pair: string): string {
  const base = pair.endsWith("USDT") ? pair.slice(0, -4) : pair;
  return `No Binance pair ${base}/USDT found. Check the ticker and try again.`;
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

/** Watchlist mini-tickers for the given Binance pairs. Returns a closer. */
export function connectWatchlist(
  pairsIn: string[],
  onTick: (pair: string, t: Ticker) => void,
  onStatus?: (connected: boolean) => void,
): () => void {
  const unique = [...new Set(pairsIn)];
  // Connected only when every non-empty stream is open, so the alerts
  // panel can honestly say checking is paused while reconnecting.
  const groups = [
    unique.filter((p) => marketOf(p) === "spot"),
    unique.filter((p) => marketOf(p) === "futures"),
  ].filter((g) => g.length > 0);
  if (groups.length === 0) { onStatus?.(true); return () => {}; }
  const openState = groups.map(() => false);
  const report = () => onStatus?.(openState.every(Boolean));
  const closers = groups.map((group, i) => openTickerStream(
    group,
    marketOf(group[0]!) === "futures" ? FUTURES_STREAM : "wss://data-stream.binance.vision/stream",
    onTick,
    (open) => { openState[i] = open; report(); },
  ));
  return () => closers.forEach((close) => close());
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
    ws.onopen = () => onStatus?.(true);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          data?: { s: string; c: string; o: string };
        };
        if (!msg.data) return;
        const price = Number(msg.data.c);
        const openPrice = Number(msg.data.o);
        onTick(msg.data.s, {
          price,
          changePct: openPrice ? ((price - openPrice) / openPrice) * 100 : 0,
        });
      } catch {
        /* ignore */
      }
    };
    ws.onclose = () => {
      onStatus?.(false);
      if (!closed) timer = setTimeout(open, 3000);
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

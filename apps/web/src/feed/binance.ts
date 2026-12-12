import type { Candle, Interval } from "@chartedlife/chart-engine";

export interface SymbolInfo {
  symbol: string;
  label: string;
  /** Binance pair, or null when no feed is connected (DXY). */
  pair: string | null;
  note: string;
}

export const SYMBOLS: SymbolInfo[] = [
  { symbol: "BTCUSDT", label: "BTC / USDT", pair: "BTCUSDT", note: "Binance live" },
  { symbol: "ETHUSDT", label: "ETH / USDT", pair: "ETHUSDT", note: "Binance live" },
  {
    symbol: "PAXGUSDT",
    label: "GOLD (PAXG proxy)",
    pair: "PAXGUSDT",
    note: "PAXG token proxy — not spot XAUUSD",
  },
  { symbol: "DXY", label: "US Dollar Index", pair: null, note: "Feed not connected yet" },
];

export const INTERVALS: Interval[] = ["1m", "5m", "15m", "1h", "4h", "1d"];

const REST = "https://data-api.binance.vision/api/v3/klines";
const WS = "wss://data-stream.binance.vision/ws";

export async function fetchKlines(pair: string, interval: Interval): Promise<Candle[]> {
  const res = await fetch(`${REST}?symbol=${pair}&interval=${interval}&limit=500`);
  if (!res.ok) {
    throw new Error(
      res.status === 451
        ? "Binance market data is unavailable in this region (HTTP 451)."
        : `Market data request failed (HTTP ${res.status}).`,
    );
  }
  const rows = (await res.json()) as unknown[][];
  return rows.map((r) => ({
    time: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }));
}

export type FeedStatus = "loading" | "live" | "reconnecting" | "error" | "not-connected";

/** Live kline stream with exponential-backoff reconnect. Returns a closer. */
export function connectKlines(
  pair: string,
  interval: Interval,
  onCandle: (c: Candle) => void,
  onStatus: (s: FeedStatus) => void,
): () => void {
  let closed = false;
  let ws: WebSocket | null = null;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const open = () => {
    ws = new WebSocket(`${WS}/${pair.toLowerCase()}@kline_${interval}`);
    ws.onopen = () => {
      retry = 0;
      onStatus("live");
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { k?: Record<string, string> };
        if (!msg.k) return;
        onCandle({
          time: Number(msg.k.t),
          open: Number(msg.k.o),
          high: Number(msg.k.h),
          low: Number(msg.k.l),
          close: Number(msg.k.c),
          volume: Number(msg.k.v),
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
    if (timer) clearTimeout(timer);
    ws?.close();
  };
}

export interface Ticker {
  price: number;
  changePct: number;
}

/** Watchlist mini-tickers for all Binance symbols. Returns a closer. */
export function connectWatchlist(onTick: (pair: string, t: Ticker) => void): () => void {
  const pairs = SYMBOLS.filter((s) => s.pair).map((s) => s.pair!.toLowerCase());
  const streams = pairs.map((p) => `${p}@miniTicker`).join("/");
  let closed = false;
  let ws: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const open = () => {
    ws = new WebSocket(`wss://data-stream.binance.vision/stream?streams=${streams}`);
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

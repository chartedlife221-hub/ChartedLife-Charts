export interface Candle {
  /** Open time, ms since epoch (UTC). */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type Interval = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";

export const INTERVAL_MS: Record<Interval, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
};

/** A point anchored to market coordinates, never to pixels. */
export interface Anchor {
  time: number;
  price: number;
}

export type DrawingKind = "trendline" | "hline" | "vline" | "rectangle" | "fib" | "text";

export interface Drawing {
  id: string;
  kind: DrawingKind;
  a: Anchor;
  /** Second anchor; for hline/text this mirrors `a`. */
  b: Anchor;
  text?: string;
  color: string;
}

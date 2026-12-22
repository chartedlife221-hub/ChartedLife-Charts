import { INTERVAL_MS, isExpectedGoldMissing, type Candle, type Interval } from "@chartedlife/chart-engine";
import {
  analyzeChart,
  analyzeLines,
  answerAsk,
  parseAsk,
  quickReply,
  timeframesFor,
  type AskTimeframe,
  type ClatsMark,
  type TimeframeResult,
} from "@chartedlife/clats-core";
import { fetchKlines, symbolInfo } from "../feed/binance.js";

/** Candles fetched for other timeframes, reused until a new candle closes. */
const cache = new Map<string, { candles: Candle[]; fetchedAt: number }>();

async function candlesFor(pair: string, tf: Interval): Promise<Candle[]> {
  const key = `${pair}|${tf}`;
  const hit = cache.get(key);
  const now = Date.now();
  const lastOpen = hit?.candles.at(-1)?.time ?? 0;
  // Still fresh while the newest candle we hold has not closed yet.
  if (hit && now < lastOpen + INTERVAL_MS[tf] && now - hit.fetchedAt < 60_000) return hit.candles;
  const candles = await fetchKlines(pair, tf);
  cache.set(key, { candles, fetchedAt: now });
  return candles;
}

export interface AskReply {
  lines: string[];
  /** Marks to add to the chart. Empty for text-only replies. */
  marks: ClatsMark[];
  /** True when the user asked to clear what CLATS drew. */
  clear?: boolean;
  /** Provenance of drawn marks, e.g. "BTC / USDT · 15M/4H · as of 02:48 PM". */
  meta?: string;
}

/**
 * Answer a typed request for the chart the user is looking at. The chart's
 * own candles are used for its timeframe; other timeframes are fetched.
 */
export async function askClats(
  text: string,
  chart: { symbol: string; pair: string | null; interval: Interval; candles: readonly Candle[] },
): Promise<AskReply> {
  const req = parseAsk(text);
  if (req.kind === "clear") return { lines: ["Cleared what I drew."], marks: [], clear: true };
  const quick = quickReply(req);
  if (quick) return { lines: quick, marks: [] };
  // Owner XAUUSD spot has no Binance pair but real loaded candles:
  // read those; other timeframes cannot be fetched for it.
  if (!chart.pair && chart.symbol !== "XAUUSD")
    return { lines: ["This chart has no live data yet, so there is nothing to read."], marks: [] };
  if (req.symbol && req.symbol !== chart.symbol) {
    return {
      lines: [`This chart is ${symbolInfo(chart.symbol).label}. Switch to ${symbolInfo(req.symbol).label} first, then ask again.`],
      marks: [],
    };
  }
  const chartTf = chart.interval as AskTimeframe;
  const tfs = timeframesFor(req, chartTf);
  const results: Partial<Record<AskTimeframe, TimeframeResult>> = {};
  const failed: string[] = [];
  await Promise.all(
    tfs.map(async (tf) => {
      try {
        if (tf !== chartTf && !chart.pair) { failed.push(tf); return; }
        const candles = tf === chartTf ? chart.candles : await candlesFor(chart.pair!, tf);
        const ms = INTERVAL_MS[tf];
        const opts = chart.symbol === "XAUUSD"
          ? { isExpectedMissing: isExpectedGoldMissing } : {};
        results[tf] = { analysis: analyzeChart(candles, ms, opts), lines: analyzeLines(candles, ms, opts) };
      } catch {
        failed.push(tf);
      }
    }),
  );
  const answer = answerAsk(req, results, chartTf);
  const asOf = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const lines = [`Reading ${symbolInfo(chart.symbol).label} ${tfs.map((t) => t.toUpperCase()).join("/")} · as of ${asOf}`, ...answer.lines];
  if (failed.length > 0) lines.unshift(`I couldn't load ${failed.join(", ")} candles just now.`);
  if (lines.length === 0) lines.push("I couldn't read the chart just now. Try again in a moment.");
  return answer.marks.length
    ? { lines, marks: answer.marks, meta: `${symbolInfo(chart.symbol).label} · ${tfs.map((t) => t.toUpperCase()).join("/")} · as of ${asOf}` }
    : { lines, marks: answer.marks };
}

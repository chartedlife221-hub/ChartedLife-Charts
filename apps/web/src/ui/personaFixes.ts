// v0.30.3 persona-repair pure helpers (unit-tested, no DOM).
export type PhonePanel =
  | "watchlist" | "layouts" | "alerts" | "profile" | "share" | "help" | "panel";

/** Single-active phone panels: toggling one closes every other. */
export function nextPhonePanels(
  current: ReadonlySet<PhonePanel>, toggle: PhonePanel,
): Set<PhonePanel> {
  return current.has(toggle) ? new Set() : new Set([toggle]);
}

const FSI = "⁨"; // first-strong isolate
const PDI = "⁩"; // pop directional isolate

/**
 * Date-time that keeps visual order inside LTR or RTL containers.
 * Arabic: "21 ديسمبر، 05:00 م" wrapped in a bidi isolate so an
 * LTR parent (status strip, OHLC line) cannot scramble it.
 */
export function formatBidiDateTime(time: number, locale: string, timeZone?: string): string {
  const d = new Date(time);
  if (locale.startsWith("ar")) {
    const parts = new Intl.DateTimeFormat(locale, {
      day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone,
    }).formatToParts(d);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const dayPeriod = get("dayPeriod");
    return `${FSI}${get("day")} ${get("month")}، ${get("hour")}:${get("minute")}${dayPeriod ? ` ${dayPeriod}` : ""}${PDI}`;
  }
  return d.toLocaleString(locale, {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone,
  });
}

export type FeedStatusView = "live" | "loading" | "reconnecting" | "error" | "not-connected";

/**
 * Single status source: the LIVE pill, pulse and alerts panel all
 * read this. A dead ticker stream can never show LIVE anywhere.
 */
export function feedStatusView(status: FeedStatusView, tickerLive: boolean): FeedStatusView {
  if (!tickerLive && status === "live") return "reconnecting";
  return status;
}
export function priceIsStale(status: FeedStatusView, tickerLive: boolean): boolean {
  return feedStatusView(status, tickerLive) === "reconnecting";
}

/** v0.36.8: ticker liveness is per Binance market, never global.
 *  A dead futures mini-ticker stream must not stale a live spot
 *  chart (BTC) and vice versa; a non-Binance feed (owner XAUUSD
 *  spot, market null) is governed by its own poll status only. */
export interface TickerMarketState { spot: boolean; futures: boolean }
export function tickerLiveForMarket(
  market: "spot" | "futures" | null, state: TickerMarketState,
): boolean {
  return market === null ? true : state[market];
}

/** Compare helper copy must match the active mode. */
export function compareHelperKey(mode: "percent" | "ratio"): "compareNote" | "compareNoteRatio" {
  return mode === "ratio" ? "compareNoteRatio" : "compareNote";
}

/**
 * v0.30.4 STALE anti-flicker: a brief socket drop/reconnect must not
 * flash STALE. The stale label shows only after a sustained
 * disconnect; alert pausing stays immediate (priceIsStale above).
 */
export const STALE_SHOW_AFTER_MS = 8_000;
export function shouldShowStale(
  disconnectedSince: number | null, now: number,
  thresholdMs: number = STALE_SHOW_AFTER_MS,
): boolean {
  return disconnectedSince !== null && now - disconnectedSince >= thresholdMs;
}
/**
 * Display status for pill/pulse/strip. During the grace window after
 * a drop from live, keep showing live (no flicker); once sustained,
 * show reconnecting/STALE. Error/not-connected/loading pass through.
 */
export function displayStatusView(
  status: FeedStatusView, tickerLive: boolean,
  disconnectedSince: number | null, now: number,
): FeedStatusView {
  const view = feedStatusView(status, tickerLive);
  if (view !== "reconnecting") return view;
  // No grace without a live origin: a feed that never connected
  // shows reconnecting immediately, never a fake live label.
  if (disconnectedSince === null) return "reconnecting";
  return shouldShowStale(disconnectedSince, now) ? "reconnecting" : "live";
}

/**
 * v0.30.4 label lanes. Compare own-scale ticks reserve a top lane so
 * the top tick pill never sits under the EMA/overlay legend row
 * (legend occupies roughly y 10-34 at the left).
 */
export const COMPARE_TICK_TOP_LANE_PX = 44;
export function compareScaleY(
  value: number, mn: number, mx: number, priceH: number,
): number {
  const span = mx - mn || 1;
  const usable = Math.max(1, priceH - COMPARE_TICK_TOP_LANE_PX - 12);
  return priceH - 12 - ((value - mn) / span) * usable;
}
/** Baseline "0%" pill lane vs the Baseline % label lane: disjoint. */
export const BASELINE_ZERO_PILL = { x: 72, w: 30 } as const; // v0.30.5 clear of drawing rail
export const BASELINE_LABEL_X = BASELINE_ZERO_PILL.x + BASELINE_ZERO_PILL.w + 8;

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

/** Compare helper copy must match the active mode. */
export function compareHelperKey(mode: "percent" | "ratio"): "compareNote" | "compareNoteRatio" {
  return mode === "ratio" ? "compareNoteRatio" : "compareNote";
}

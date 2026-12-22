/**
 * Economic calendar + news lite (v0.34.0) — honest by construction.
 *
 * Rights check (2026-12-22): no free source grants public display /
 * redistribution rights for a full economic calendar or news headlines
 * at $0. FRED's API is free but key-gated, its terms require the data
 * owner's permission for third-party series beyond personal use and
 * restrict caching/redistribution; commercial calendar/news APIs gate
 * display rights behind paid plans. Scraping calendar/news sites
 * would breach their terms and republish copyrighted headlines.
 *
 * So this module NEVER fetches or republishes third-party calendar or
 * news content. It only computes *indicative* recurring-pattern dates
 * from long-standing public release conventions (e.g. US jobless
 * claims on Thursdays, Employment Situation usually the first Friday,
 * CPI/PPI usually mid-month) and links out to the official agency
 * calendars / press-release pages, where the authoritative dates and
 * headlines live. Every computed item is flagged `indicative: true`:
 * holidays, shutdowns and agency rescheduling move real releases, and
 * the UI must say so in EN/AR. Nothing here is live data.
 */

export type MacroRuleId =
  | "us-jobless-claims"
  | "us-employment-situation"
  | "us-cpi-window"
  | "us-ppi-window";

export interface MacroEvent {
  ruleId: MacroRuleId;
  /** Indicative occurrence (window start for window rules), epoch ms. */
  atMs: number;
  /** Window rules only: indicative window end, epoch ms. */
  windowEndMs?: number;
  /** Always true — pattern-derived, never an official scheduled date. */
  indicative: true;
  /** Publishing agency whose official calendar is authoritative. */
  agency: "BLS" | "DOL";
  /** Usual Eastern-Time release clock, for display ("08:30 ET"). */
  usualTimeEt: string;
}

export interface OfficialMacroLink {
  id: "bls-calendar" | "bea-schedule" | "fomc-calendar" | "fed-press" | "bls-releases" | "bea-news";
  agency: string;
  url: string;
  kind: "calendar" | "news";
}

/** Link-out only: headlines/dates stay at the official source. */
export const OFFICIAL_MACRO_LINKS: readonly OfficialMacroLink[] = [
  { id: "bls-calendar", agency: "U.S. Bureau of Labor Statistics (BLS)", kind: "calendar",
    url: "https://www.bls.gov/schedule/news_release/" },
  { id: "bea-schedule", agency: "U.S. Bureau of Economic Analysis (BEA)", kind: "calendar",
    url: "https://www.bea.gov/news/schedule" },
  { id: "fomc-calendar", agency: "Federal Reserve (FOMC)", kind: "calendar",
    url: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" },
  { id: "fed-press", agency: "Federal Reserve", kind: "news",
    url: "https://www.federalreserve.gov/newsevents/pressreleases.htm" },
  { id: "bls-releases", agency: "U.S. Bureau of Labor Statistics (BLS)", kind: "news",
    url: "https://www.bls.gov/news.release/" },
  { id: "bea-news", agency: "U.S. Bureau of Economic Analysis (BEA)", kind: "news",
    url: "https://www.bea.gov/news" },
];

const ET = "America/New_York";

/** UTC offset (ms) of America/New_York at an instant, via Intl. */
function etOffsetMs(atMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ET, hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(atMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"),
    get("hour") % 24, get("minute"), get("second"));
  return asUtc - Math.floor(atMs / 1000) * 1000;
}

/** Epoch ms for a wall-clock time in America/New_York (DST-aware). */
export function etWallToMs(
  year: number, month1: number, day: number, hour: number, minute: number,
): number {
  const guess = Date.UTC(year, month1 - 1, day, hour, minute);
  // Two passes settle the offset on DST transition days.
  let ms = guess - etOffsetMs(guess);
  ms = guess - etOffsetMs(ms);
  return ms;
}

/** Calendar date (y/m/d) in America/New_York at an instant. */
function etDate(atMs: number): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ET, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(atMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** Next Thursday 08:30 ET strictly after fromMs (weekly claims pattern). */
function nextClaims(fromMs: number, skip: number): number {
  const { y, m, d } = etDate(fromMs);
  // Weekday of the ET calendar date (UTC noon avoids DST edges).
  const dow = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay(); // 4 = Thu
  let add = (4 - dow + 7) % 7;
  let at = etWallToMs(y, m, d + add, 8, 30);
  if (at <= fromMs) { add += 7; at = etWallToMs(y, m, d + add, 8, 30); }
  for (let i = 0; i < skip; i++) at = etWallToMs(y, m, d + add + 7 * (i + 1), 8, 30);
  return at;
}

/** First-Friday 08:30 ET of the month `monthOffset` months after fromMs's ET month. */
function firstFriday(fromMs: number, monthOffset: number): number {
  const { y, m } = etDate(fromMs);
  const base = new Date(Date.UTC(y, m - 1 + monthOffset, 1, 12));
  const yy = base.getUTCFullYear(); const mm = base.getUTCMonth() + 1;
  const dow1 = new Date(Date.UTC(yy, mm - 1, 1, 12)).getUTCDay(); // 5 = Fri
  const day = 1 + ((5 - dow1 + 7) % 7);
  return etWallToMs(yy, mm, day, 8, 30);
}

/** Mid-month indicative window (CPI ~10th–15th, PPI ~11th–16th, 08:30 ET). */
function monthWindow(
  fromMs: number, monthOffset: number, startDay: number, endDay: number,
): { start: number; end: number } {
  const { y, m } = etDate(fromMs);
  const base = new Date(Date.UTC(y, m - 1 + monthOffset, 1, 12));
  const yy = base.getUTCFullYear(); const mm = base.getUTCMonth() + 1;
  return {
    start: etWallToMs(yy, mm, startDay, 8, 30),
    end: etWallToMs(yy, mm, endDay, 8, 30),
  };
}

/**
 * Next indicative macro-pattern events after `fromMs`, soonest first.
 * Generates enough candidates per rule, drops past ones (a window is
 * kept while its end is still ahead), sorts, and caps at `limit`.
 */
export function upcomingMacroEvents(fromMs: number, limit = 12): MacroEvent[] {
  if (!Number.isFinite(fromMs)) return [];
  const cap = Math.max(1, Math.min(40, Math.floor(limit) || 12));
  const out: MacroEvent[] = [];
  for (let i = 0; i < 8; i++) {
    out.push({
      ruleId: "us-jobless-claims", atMs: nextClaims(fromMs, i),
      indicative: true, agency: "DOL", usualTimeEt: "08:30 ET",
    });
  }
  for (let i = 0; i < 4; i++) {
    out.push({
      ruleId: "us-employment-situation", atMs: firstFriday(fromMs, i),
      indicative: true, agency: "BLS", usualTimeEt: "08:30 ET",
    });
    const cpi = monthWindow(fromMs, i, 10, 15);
    out.push({
      ruleId: "us-cpi-window", atMs: cpi.start, windowEndMs: cpi.end,
      indicative: true, agency: "BLS", usualTimeEt: "08:30 ET",
    });
    const ppi = monthWindow(fromMs, i, 11, 16);
    out.push({
      ruleId: "us-ppi-window", atMs: ppi.start, windowEndMs: ppi.end,
      indicative: true, agency: "BLS", usualTimeEt: "08:30 ET",
    });
  }
  return out
    .filter((e) => (e.windowEndMs ?? e.atMs) > fromMs)
    .sort((a, b) => a.atMs - b.atMs || a.ruleId.localeCompare(b.ruleId))
    .slice(0, cap);
}

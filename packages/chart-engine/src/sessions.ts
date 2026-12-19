// London / New York trading-session bands, DST-aware via Intl (no deps).
//
// Session hours are the conventional local market hours:
//   London   08:00-16:30 Europe/London
//   New York 09:30-16:00 America/New_York
// Sessions are closed on Saturday/Sunday in their own local timezone.
// NOTE: public holidays / early closes are NOT modelled — weekends only.

export type SessionKind = "london" | "newyork";

export interface SessionBand {
  kind: SessionKind;
  /** Inclusive open instant, epoch ms. */
  start: number;
  /** Exclusive close instant, epoch ms. */
  end: number;
}

export interface SessionStatus {
  /** Sessions open at `nowMs`, in London-then-New-York order. */
  active: SessionKind[];
  /** Next session opening strictly after `nowMs` (even if one is active). */
  next: { kind: SessionKind; opensAt: number; inMs: number } | null;
  /** `next.opensAt` as HH:MM (24h) in Asia/Kuwait, or null if no next. */
  kuwaitTimeForNext: string | null;
}

interface SessionDef {
  kind: SessionKind;
  tz: string;
  openH: number;
  openMi: number;
  closeH: number;
  closeMi: number;
}

const SESSIONS: readonly SessionDef[] = [
  { kind: "london", tz: "Europe/London", openH: 8, openMi: 0, closeH: 16, closeMi: 30 },
  { kind: "newyork", tz: "America/New_York", openH: 9, openMi: 30, closeH: 16, closeMi: 0 },
];

const DAY_MS = 24 * 60 * 60 * 1000;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function zonedFormatter(tz: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatterCache.set(tz, fmt);
  }
  return fmt;
}

interface ZonedParts {
  y: number;
  mo: number; // 1-12
  d: number;
  h: number;
  mi: number;
  s: number;
}

function zonedParts(tz: string, utcMs: number): ZonedParts {
  const parts = zonedFormatter(tz).formatToParts(new Date(utcMs));
  const get = (type: string): number => {
    const part = parts.find((p) => p.type === type);
    return part ? Number(part.value) : NaN;
  };
  return {
    y: get("year"),
    mo: get("month"),
    d: get("day"),
    h: get("hour") % 24,
    mi: get("minute"),
    s: get("second"),
  };
}

/** Offset of `tz` from UTC at instant `utcMs`, in ms (local = utc + offset). */
function tzOffsetMs(tz: string, utcMs: number): number {
  const p = zonedParts(tz, utcMs);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * Epoch ms for a wall-clock time in `tz` (`mo` is 1-12), DST-correct.
 * Iterates the Intl-derived offset so the offset in force at the
 * resulting instant — not at the naive UTC guess — is the one applied.
 * (Session open/close times never fall in a DST gap/overlap hour.)
 */
export function zonedTimeToUtcMs(
  tz: string,
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let utc = guess - tzOffsetMs(tz, guess);
  const refinedOffset = tzOffsetMs(tz, utc);
  if (guess - refinedOffset !== utc) {
    utc = guess - refinedOffset;
  }
  return utc;
}

/**
 * All session bands overlapping [startMs, endMs), sorted by start
 * (then kind). Bands are returned at full extent, not clipped to the
 * range. A band that merely touches a range boundary does not overlap.
 */
export function sessionBandsForRange(startMs: number, endMs: number): SessionBand[] {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [];
  }
  const bands: SessionBand[] = [];
  for (const def of SESSIONS) {
    // Local calendar dates that could produce an overlapping band,
    // padded by a day each side for timezone offset differences.
    const first = zonedParts(def.tz, startMs);
    const last = zonedParts(def.tz, endMs);
    const firstDay = Date.UTC(first.y, first.mo - 1, first.d) - DAY_MS;
    const lastDay = Date.UTC(last.y, last.mo - 1, last.d) + DAY_MS;
    for (let day = firstDay; day <= lastDay; day += DAY_MS) {
      const date = new Date(day);
      const weekday = date.getUTCDay(); // weekday of this local calendar date
      if (weekday === 0 || weekday === 6) continue; // Sat/Sun closed
      const y = date.getUTCFullYear();
      const mo = date.getUTCMonth() + 1;
      const d = date.getUTCDate();
      const start = zonedTimeToUtcMs(def.tz, y, mo, d, def.openH, def.openMi);
      const end = zonedTimeToUtcMs(def.tz, y, mo, d, def.closeH, def.closeMi);
      if (start < endMs && end > startMs) {
        bands.push({ kind: def.kind, start, end });
      }
    }
  }
  bands.sort((a, b) => a.start - b.start || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  return bands;
}

const kuwaitTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kuwait",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Which sessions are open at `nowMs`, and when the next one opens. */
export function sessionStatus(nowMs: number): SessionStatus {
  if (!Number.isFinite(nowMs)) {
    return { active: [], next: null, kuwaitTimeForNext: null };
  }
  // 8 days always spans a weekend, so a next opening is always found.
  const bands = sessionBandsForRange(nowMs, nowMs + 8 * DAY_MS);
  const active = bands
    .filter((b) => b.start <= nowMs && nowMs < b.end)
    .map((b) => b.kind);
  const upcoming = bands.find((b) => b.start > nowMs);
  if (!upcoming) {
    return { active, next: null, kuwaitTimeForNext: null };
  }
  return {
    active,
    next: { kind: upcoming.kind, opensAt: upcoming.start, inMs: upcoming.start - nowMs },
    kuwaitTimeForNext: kuwaitTimeFormatter.format(new Date(upcoming.start)),
  };
}

/**
 * Compact countdown: "<1m" under a minute (including <= 0), "45m",
 * "1h 20m" ("1h" on the hour), "2d 3h" ("2d" on the day). Minutes
 * are floored, so it never overstates the time remaining.
 */
export function formatSessionCountdown(inMs: number): string {
  if (!Number.isFinite(inMs) || inMs < 60_000) return "<1m";
  const totalMinutes = Math.floor(inMs / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

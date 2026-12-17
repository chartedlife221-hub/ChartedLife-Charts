// Frankfurter daily FX reference (blended rates, no key).
// Honesty rules: daily reference, never "live"; the USD Basket is our
// own equal-weight geometric proxy — it is NOT DXY (no ICE weights).

export const FX_QUOTES = ["KWD", "EUR", "JPY", "GBP", "CAD", "SEK", "CHF"] as const;
export const BASKET_QUOTES = ["EUR", "JPY", "GBP", "CAD", "SEK", "CHF"] as const;
export const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface FxReference {
  /** Latest fixing date, YYYY-MM-DD. */
  date: string;
  /** Previous distinct fixing date (weekend-safe), YYYY-MM-DD. */
  prevDate: string;
  /** 1 USD = usdKwd KWD, daily reference. */
  usdKwd: number;
  /** Geometric mean of basket rates (foreign units per USD). */
  basketRaw: number;
  /** Basket change vs previous fixing, percent. */
  basketChangePct: number;
}

export interface FxCache {
  fetchedAt: number;
  reference: FxReference;
  /** Basket raw value on first fetch; level is rebased to 100 there. */
  basketBaseRaw: number;
  basketBaseDate: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(s: unknown): s is string {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function basketRaw(rates: Map<string, number>): number | null {
  let sum = 0;
  for (const q of BASKET_QUOTES) {
    const r = rates.get(q);
    if (r === undefined || !Number.isFinite(r) || r <= 0) return null;
    sum += Math.log(r);
  }
  return Math.exp(sum / BASKET_QUOTES.length);
}

/**
 * Parse a Frankfurter v2 /rates response: an array of
 * {date, base:"USD", quote, rate} rows. Strict: any malformed row,
 * missing quote, or fewer than two complete fixing dates → null
 * (caller hides the FX group; never invent rates).
 */
export function parseFrankfurterRates(payload: unknown): FxReference | null {
  if (!Array.isArray(payload) || payload.length === 0) return null;
  const byDate = new Map<string, Map<string, number>>();
  for (const row of payload) {
    if (typeof row !== "object" || row === null) return null;
    const { date, base, quote, rate } = row as Record<string, unknown>;
    if (!isValidDate(date) || base !== "USD") return null;
    if (typeof quote !== "string" || !(FX_QUOTES as readonly string[]).includes(quote)) return null;
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return null;
    let day = byDate.get(date);
    if (!day) { day = new Map(); byDate.set(date, day); }
    if (day.has(quote)) return null; // duplicate row = malformed
    day.set(quote, rate);
  }
  const complete = [...byDate.entries()]
    .filter(([, rates]) => FX_QUOTES.every((q) => rates.has(q)))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  if (complete.length < 2) return null;
  const [prevDate, prevRates] = complete[complete.length - 2]!;
  const [date, rates] = complete[complete.length - 1]!;
  const raw = basketRaw(rates);
  const prevRaw = basketRaw(prevRates);
  const usdKwd = rates.get("KWD");
  if (raw === null || prevRaw === null || usdKwd === undefined) return null;
  return {
    date,
    prevDate,
    usdKwd,
    basketRaw: raw,
    basketChangePct: (raw / prevRaw - 1) * 100,
  };
}

/** Validate an untrusted cached value (localStorage). */
export function validateFxCache(value: unknown): FxCache | null {
  if (typeof value !== "object" || value === null) return null;
  const c = value as Record<string, unknown>;
  const r = c.reference as Record<string, unknown> | null;
  if (typeof c.fetchedAt !== "number" || !Number.isFinite(c.fetchedAt) || c.fetchedAt <= 0) return null;
  if (typeof c.basketBaseRaw !== "number" || !Number.isFinite(c.basketBaseRaw) || c.basketBaseRaw <= 0) return null;
  if (!isValidDate(c.basketBaseDate)) return null;
  if (typeof r !== "object" || r === null) return null;
  if (!isValidDate(r.date) || !isValidDate(r.prevDate) || r.prevDate >= r.date) return null;
  for (const k of ["usdKwd", "basketRaw"] as const) {
    if (typeof r[k] !== "number" || !Number.isFinite(r[k]) || (r[k] as number) <= 0) return null;
  }
  if (typeof r.basketChangePct !== "number" || !Number.isFinite(r.basketChangePct)) return null;
  return {
    fetchedAt: c.fetchedAt,
    basketBaseRaw: c.basketBaseRaw,
    basketBaseDate: c.basketBaseDate,
    reference: {
      date: r.date, prevDate: r.prevDate,
      usdKwd: r.usdKwd as number, basketRaw: r.basketRaw as number,
      basketChangePct: r.basketChangePct,
    },
  };
}

export function fxCacheIsFresh(cache: FxCache, now: number): boolean {
  return now - cache.fetchedAt < FX_CACHE_TTL_MS;
}

/** Basket level rebased to 100 on the first-fetch fixing. */
export function basketLevel(cache: FxCache): number {
  return (cache.reference.basketRaw / cache.basketBaseRaw) * 100;
}

/** Merge a fresh reference into cache, preserving the rebase anchor. */
export function mergeFxCache(prev: FxCache | null, reference: FxReference, now: number): FxCache {
  return {
    fetchedAt: now,
    reference,
    basketBaseRaw: prev?.basketBaseRaw ?? reference.basketRaw,
    basketBaseDate: prev?.basketBaseDate ?? reference.date,
  };
}

export function frankfurterUrl(now: Date): string {
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return `https://api.frankfurter.dev/v2/rates?base=USD&quotes=${FX_QUOTES.join(",")}&from=${from}&to=${to}`;
}

// Screener-lite (R2-B v0.33.0): pure client-side filtering/sorting over
// a snapshot of rows the caller already holds (catalog + 24h tickers,
// optionally closes for RSI). No fetch, no deps, no live stream here.
//
// Honesty rules:
// - This is NOT a live, whole-market screener. It can only see the rows
//   passed in (the app's catalog snapshot, which may be cached/delayed
//   and excludes markets outside that catalog). `meta.noteKeys` carries
//   that limitation on every result so the UI cannot quietly drop it.
// - Unknown values stay unknown: non-finite/missing price, change,
//   volume or RSI become null, render as "—", sort last in BOTH
//   directions, and never pass a filter on that field (unknown is not
//   ">= 0"). Nothing is invented to fill a cell.
// - RSI is Wilder RSI(14). A caller-provided `rsi` (0..100) wins;
//   otherwise it is computed from `closes` when at least 15 finite,
//   positive closes exist. Fewer closes -> null, never a short-window
//   estimate labelled RSI14. A perfectly flat close series is 50
//   (gain = loss = 0 is undefined, not overbought).

export interface ScreenerInputRow {
  symbol: string;
  label: string;
  price?: number | null | undefined;
  changePct?: number | null | undefined;
  /** 24h quote-asset volume (~USD for USDT/USDC); absent = unknown. */
  volumeQuote?: number | null | undefined;
  /** Precomputed RSI(14), 0..100. Wins over `closes` when valid. */
  rsi?: number | null | undefined;
  /** Recent closes, oldest -> newest, for computing RSI(14). */
  closes?: readonly number[] | null | undefined;
}

export type ScreenerRsiSource = "provided" | "computed" | "none";

export interface ScreenerRow {
  symbol: string;
  label: string;
  price: number | null;
  changePct: number | null;
  volumeQuote: number | null;
  rsi: number | null;
  rsiSource: ScreenerRsiSource;
}

export type ScreenerSortField = "change" | "volume" | "rsi" | "price";
export type ScreenerSortDir = "asc" | "desc";
export const SCREENER_SORT_FIELDS: readonly ScreenerSortField[] =
  ["change", "volume", "rsi", "price"];

export interface ScreenerQuery {
  /** Case-insensitive substring match on symbol or label. */
  search?: string | undefined;
  minRsi?: number | undefined;
  maxRsi?: number | undefined;
  /** Minimum 24h change, in percent (e.g. 2 = +2% or better). */
  minChangePct?: number | undefined;
  /** Minimum 24h quote volume. */
  minVolumeQuote?: number | undefined;
  sortBy?: ScreenerSortField | undefined;
  sortDir?: ScreenerSortDir | undefined;
  /** Max rows returned after filtering/sorting. Default 50, cap 500. */
  limit?: number | undefined;
}

export const SCREENER_DEFAULT_LIMIT = 50;
export const SCREENER_MAX_LIMIT = 500;
export const SCREENER_RSI_PERIOD = 14;

export const DEFAULT_SCREENER_QUERY: {
  sortBy: ScreenerSortField; sortDir: ScreenerSortDir; limit: number;
} = { sortBy: "change", sortDir: "desc", limit: SCREENER_DEFAULT_LIMIT };

/**
 * Limitation notes every result carries, as keys the UI localises.
 * The first three are always present; `rsiMissing` is added when any
 * valid input row has no RSI (no provided value, too few closes).
 */
export type ScreenerNoteKey =
  | "screener.note.clientSnapshot"
  | "screener.note.catalogLimited"
  | "screener.note.delayedSnapshot"
  | "screener.note.rsiMissing";

export interface ScreenerMeta {
  /** Rows handed in, before validation/dedupe. */
  inputCount: number;
  /** Rows that survived validation/dedupe and were screened. */
  validCount: number;
  /** Input rows dropped (empty/duplicate symbol). */
  droppedCount: number;
  /** Valid rows passing every filter, before `limit`. */
  matchedCount: number;
  returnedCount: number;
  /** True when matchedCount > returnedCount (limit cut rows off). */
  truncated: boolean;
  /** Among valid rows: RSI computed from closes / RSI unknown. */
  computedRsiCount: number;
  missingRsiCount: number;
  noteKeys: ScreenerNoteKey[];
}

/** Sanitised query actually applied, defaults filled. */
export interface ScreenerAppliedQuery {
  search?: string;
  minRsi?: number;
  maxRsi?: number;
  minChangePct?: number;
  minVolumeQuote?: number;
  sortBy: ScreenerSortField;
  sortDir: ScreenerSortDir;
  limit: number;
}

export interface ScreenerResult {
  rows: ScreenerRow[];
  meta: ScreenerMeta;
  query: ScreenerAppliedQuery;
}

const finiteOrNull = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

/**
 * Wilder RSI(period) of the last close. Null unless at least
 * period + 1 finite, positive closes exist — a non-finite or
 * non-positive close anywhere in the series also yields null rather
 * than silently dropping a bar and shifting the window.
 */
export function computeRsi(
  closes: readonly number[] | null | undefined,
  period: number = SCREENER_RSI_PERIOD,
): number | null {
  if (!closes || !Number.isInteger(period) || period < 1) return null;
  if (closes.length <= period) return null;
  for (const c of closes) {
    if (!Number.isFinite(c) || c <= 0) return null;
  }
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i]! - closes[i - 1]!;
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  const value = (): number =>
    gain === 0 && loss === 0 ? 50
      : loss === 0 ? 100
        : 100 - 100 / (1 + gain / loss);
  let rsi = value();
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i]! - closes[i - 1]!;
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    rsi = value();
  }
  return rsi;
}

/** Convenience wrapper: RSI(14) or null. */
export function computeRsi14(
  closes: readonly number[] | null | undefined,
): number | null {
  return computeRsi(closes, SCREENER_RSI_PERIOD);
}

function normalizeRow(raw: ScreenerInputRow): ScreenerRow | null {
  if (!raw || typeof raw.symbol !== "string") return null;
  const symbol = raw.symbol.trim().toUpperCase();
  if (!symbol) return null;
  const label = typeof raw.label === "string" && raw.label.trim()
    ? raw.label.trim() : symbol;
  const price = finiteOrNull(raw.price);
  const volume = finiteOrNull(raw.volumeQuote);
  const provided = finiteOrNull(raw.rsi);
  let rsi: number | null = null;
  let rsiSource: ScreenerRsiSource = "none";
  if (provided !== null && provided >= 0 && provided <= 100) {
    rsi = provided;
    rsiSource = "provided";
  } else {
    const computed = computeRsi14(raw.closes);
    if (computed !== null) {
      rsi = computed;
      rsiSource = "computed";
    }
  }
  return {
    symbol,
    label,
    price: price !== null && price > 0 ? price : null,
    changePct: finiteOrNull(raw.changePct),
    volumeQuote: volume !== null && volume >= 0 ? volume : null,
    rsi,
    rsiSource,
  };
}

/**
 * Untrusted/partial query -> safe query with defaults filled.
 * RSI bounds clamp to 0..100 and swap when inverted (min > max can
 * only be a UI slip; an always-empty result would look like no
 * matches). Negative min-volume clamps to 0. Non-finite filter
 * values are dropped, never treated as 0.
 */
export function sanitizeScreenerQuery(
  query: ScreenerQuery | null | undefined,
): ScreenerResult["query"] {
  const q = query ?? {};
  const out: ScreenerResult["query"] = {
    sortBy: q.sortBy && SCREENER_SORT_FIELDS.includes(q.sortBy)
      ? q.sortBy : DEFAULT_SCREENER_QUERY.sortBy,
    sortDir: q.sortDir === "asc" || q.sortDir === "desc"
      ? q.sortDir : DEFAULT_SCREENER_QUERY.sortDir,
    limit: typeof q.limit === "number" && Number.isFinite(q.limit)
      ? clamp(Math.floor(q.limit), 0, SCREENER_MAX_LIMIT)
      : SCREENER_DEFAULT_LIMIT,
  };
  if (typeof q.search === "string" && q.search.trim()) {
    out.search = q.search.trim();
  }
  let minRsi = finiteOrNull(q.minRsi);
  let maxRsi = finiteOrNull(q.maxRsi);
  if (minRsi !== null) minRsi = clamp(minRsi, 0, 100);
  if (maxRsi !== null) maxRsi = clamp(maxRsi, 0, 100);
  if (minRsi !== null && maxRsi !== null && minRsi > maxRsi) {
    [minRsi, maxRsi] = [maxRsi, minRsi];
  }
  if (minRsi !== null) out.minRsi = minRsi;
  if (maxRsi !== null) out.maxRsi = maxRsi;
  const minChange = finiteOrNull(q.minChangePct);
  if (minChange !== null) out.minChangePct = minChange;
  const minVolume = finiteOrNull(q.minVolumeQuote);
  if (minVolume !== null) out.minVolumeQuote = Math.max(0, minVolume);
  return out;
}

const SORT_VALUE: Record<ScreenerSortField, (r: ScreenerRow) => number | null> = {
  change: (r) => r.changePct,
  volume: (r) => r.volumeQuote,
  rsi: (r) => r.rsi,
  price: (r) => r.price,
};

/**
 * Screen a snapshot: validate/dedupe (first symbol wins), filter,
 * sort (unknowns last in both directions, symbol A->Z tie-break so
 * ordering is deterministic), then limit. Input is never mutated.
 */
export function screenRows(
  input: readonly ScreenerInputRow[] | null | undefined,
  query?: ScreenerQuery | null | undefined,
): ScreenerResult {
  const q = sanitizeScreenerQuery(query);
  const raw = input ?? [];
  const seen = new Set<string>();
  const valid: ScreenerRow[] = [];
  for (const item of raw) {
    const row = normalizeRow(item);
    if (!row || seen.has(row.symbol)) continue;
    seen.add(row.symbol);
    valid.push(row);
  }

  const needle = q.search?.toLowerCase();
  const matched = valid.filter((row) => {
    if (needle
      && !row.symbol.toLowerCase().includes(needle)
      && !row.label.toLowerCase().includes(needle)) return false;
    if (q.minRsi !== undefined && (row.rsi === null || row.rsi < q.minRsi)) return false;
    if (q.maxRsi !== undefined && (row.rsi === null || row.rsi > q.maxRsi)) return false;
    if (q.minChangePct !== undefined
      && (row.changePct === null || row.changePct < q.minChangePct)) return false;
    if (q.minVolumeQuote !== undefined
      && (row.volumeQuote === null || row.volumeQuote < q.minVolumeQuote)) return false;
    return true;
  });

  const valueOf = SORT_VALUE[q.sortBy];
  const dir = q.sortDir === "asc" ? 1 : -1;
  const sorted = [...matched].sort((a, b) => {
    const av = valueOf(a);
    const bv = valueOf(b);
    if (av === null && bv === null) return a.symbol.localeCompare(b.symbol);
    if (av === null) return 1; // unknown last, whichever direction
    if (bv === null) return -1;
    return (av - bv) * dir || a.symbol.localeCompare(b.symbol);
  });

  const rows = sorted.slice(0, q.limit);
  const missingRsiCount = valid.filter((r) => r.rsi === null).length;
  const noteKeys: ScreenerNoteKey[] = [
    "screener.note.clientSnapshot",
    "screener.note.catalogLimited",
    "screener.note.delayedSnapshot",
  ];
  if (missingRsiCount > 0) noteKeys.push("screener.note.rsiMissing");

  return {
    rows,
    query: q,
    meta: {
      inputCount: raw.length,
      validCount: valid.length,
      droppedCount: raw.length - valid.length,
      matchedCount: matched.length,
      returnedCount: rows.length,
      truncated: matched.length > rows.length,
      computedRsiCount: valid.filter((r) => r.rsiSource === "computed").length,
      missingRsiCount,
      noteKeys,
    },
  };
}

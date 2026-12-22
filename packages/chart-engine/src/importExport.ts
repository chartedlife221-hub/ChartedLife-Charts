/**
 * v0.29 import/export: own Charts export round-trip + TradingView
 * watchlist symbols. Pure parsing/validation — the UI previews the
 * result and only applies on explicit confirm; drawings are merged
 * by default and replaced only after a separate confirmation.
 * Unmapped symbols are reported, never silently dropped or guessed
 * (e.g. spot XAUUSD is NOT mapped to the gold perpetual).
 */
import { validateAlerts, type PriceAlert } from "./alerts.js";
import {
  validateIndicatorInstances, type IndicatorInstance,
} from "./indicators.js";
import { validateChartType, type ChartType, type Drawing } from "./types.js";
import { validateDrawings, validateWatchlist } from "./validate.js";
import { validateLayouts, type ChartLayout } from "./workspace.js";

const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;
export const MAX_IMPORT_WATCHLIST = 50;

export interface ChartsImportPreview {
  kind: "charts-export";
  drawingsBySymbol: Record<string, Drawing[]>;
  drawingCount: number;
  watchlist: string[];
  layouts: ChartLayout[];
  alerts: PriceAlert[];
  indicators: IndicatorInstance[] | null;
  chartType: ChartType | null;
}
export interface DrawingsImportPreview {
  kind: "drawings";
  symbol: string;
  drawingsBySymbol: Record<string, Drawing[]>;
  drawingCount: number;
}
export interface WatchlistImportPreview {
  kind: "watchlist";
  mapped: { raw: string; symbol: string }[];
  unmapped: string[];
}
/**
 * R2-B: JSON that looks like a TradingView-style chart/layout/
 * drawings payload, or JSON we simply do not recognise. There is
 * no documented TradingView file export for layouts/drawings (see
 * docs/import-research-r2b.md, local research note), so we never
 * guess-convert such payloads and never let them fall through to
 * watchlist text parsing, where JSON keys/values could be misread
 * as symbols. This preview is information only: nothing in it may
 * be applied. `symbolHints` are raw strings copied from explicit
 * symbol/ticker fields for display in the preview only — they are
 * NOT catalog-mapped (spot XAUUSD stays XAUUSD, never the gold
 * perpetual) and must not be added to a watchlist without going
 * through the normal watchlist mapping/unmapped reporting.
 * `drawingsBySymbol`/`drawingCount` are always empty/0 so existing
 * non-watchlist UI branches stay type-safe until the UI renders
 * this kind explicitly (required before shipping: no apply button).
 */
export type UnsupportedImportReason =
  | "tradingview-layout-json-undocumented"
  | "tradingview-drawings-json-undocumented"
  | "tradingview-chart-json-undocumented"
  | "unrecognized-json";
export interface UnsupportedImportPreview {
  kind: "unsupported";
  reason: UnsupportedImportReason;
  /** Plain-English explanation; UI should localise by `reason`. */
  message: string;
  /** Preview-only raw symbol strings; never applied or mapped. */
  symbolHints: string[];
  drawingsBySymbol: Record<string, Drawing[]>;
  drawingCount: 0;
}
export type ImportPreview =
  | ChartsImportPreview | DrawingsImportPreview | WatchlistImportPreview
  | UnsupportedImportPreview;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Per-symbol drawings export (round-trips through parseImportText). */
export function buildDrawingsExport(
  symbol: string, drawings: readonly Drawing[], exportedAt: string,
): { app: string; kind: string; version: number; symbol: string;
  exportedAt: string; drawings: Drawing[] } {
  return {
    app: "ChartedLife Charts", kind: "drawings", version: 1,
    symbol: symbol.toUpperCase(), exportedAt,
    drawings: validateDrawings(drawings),
  };
}

function drawingsRecord(raw: unknown): Record<string, Drawing[]> {
  const out: Record<string, Drawing[]> = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const symbol = key.replace(/^chartedlife\.drawings\./, "").toUpperCase();
    if (!SYMBOL_RE.test(symbol)) continue;
    const drawings = validateDrawings(value);
    if (drawings.length > 0) out[symbol] = drawings;
  }
  return out;
}

const UNSUPPORTED_MESSAGES: Record<UnsupportedImportReason, string> = {
  "tradingview-layout-json-undocumented":
    "This looks like TradingView-style layout JSON. TradingView does "
    + "not document a layout/drawings file export, so nothing was "
    + "imported. Export a watchlist as TXT instead, or use a "
    + "ChartedLife Charts export.",
  "tradingview-drawings-json-undocumented":
    "This looks like TradingView-style drawings JSON. TradingView "
    + "does not document a drawings file export, so nothing was "
    + "imported. Export a watchlist as TXT instead, or use a "
    + "ChartedLife Charts export.",
  "tradingview-chart-json-undocumented":
    "This looks like TradingView-style chart JSON. TradingView does "
    + "not document a chart/layout file export, so nothing was "
    + "imported. Export a watchlist as TXT instead, or use a "
    + "ChartedLife Charts export.",
  "unrecognized-json":
    "This JSON is not a ChartedLife Charts export, so nothing was "
    + "imported.",
};

function unsupported(
  reason: UnsupportedImportReason, symbolHints: string[],
): UnsupportedImportPreview {
  return {
    kind: "unsupported", reason,
    message: UNSUPPORTED_MESSAGES[reason],
    symbolHints, drawingsBySymbol: {}, drawingCount: 0,
  };
}

const HINT_KEYS = new Set(["symbol", "ticker", "short_symbol"]);
const HINT_RE = /^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,39}$/;

/**
 * Bounded structural scan of untrusted JSON. Collects lower-cased
 * key names and raw strings from explicit symbol/ticker fields
 * only (never arbitrary text values, so drawing notes cannot leak
 * in as fake symbols). Heuristic shape detection only — this does
 * not implement or claim any TradingView schema.
 */
function scanJsonShape(root: unknown): {
  keys: Set<string>; symbolHints: string[]; drawingLike: boolean;
} {
  const keys = new Set<string>();
  const symbolHints: string[] = [];
  const seenHints = new Set<string>();
  let drawingLike = false;
  let budget = 2000;
  const walk = (value: unknown, depth: number): void => {
    if (budget-- <= 0 || depth > 8) return;
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 200)) walk(item, depth + 1);
      return;
    }
    if (!isRecord(value)) return;
    const lower = Object.keys(value).map((k) => k.toLowerCase());
    for (const k of lower) keys.add(k);
    // A record carrying anchor points plus a type/state is
    // drawing-shaped in every charting payload we know of; our own
    // drawings use a/b anchors and are handled before this scan.
    if (lower.includes("points")
      && (lower.includes("state") || lower.includes("type")
        || lower.includes("tool"))) drawingLike = true;
    for (const [key, v] of Object.entries(value)) {
      if (HINT_KEYS.has(key.toLowerCase()) && typeof v === "string") {
        const hint = v.trim();
        if (HINT_RE.test(hint) && /[A-Za-z]/.test(hint)
          && !seenHints.has(hint.toUpperCase())
          && symbolHints.length < MAX_IMPORT_WATCHLIST) {
          seenHints.add(hint.toUpperCase());
          symbolHints.push(hint);
        }
      }
      walk(v, depth + 1);
    }
  };
  walk(root, 0);
  return { keys, symbolHints, drawingLike };
}

/** Classify a non-ours JSON payload; null = no foreign shape seen. */
function foreignJsonReason(
  parsed: Record<string, unknown>,
): UnsupportedImportReason | null {
  const { keys, drawingLike } = scanJsonShape(parsed);
  const has = (...names: string[]) => names.some((n) => keys.has(n));
  const chartsArray = Array.isArray(parsed.charts)
    && parsed.charts.some(isRecord);
  // Documented Charting Library save envelope (outer fields only:
  // name/content/symbol/resolution) — a library storage payload,
  // not a tradingview.com export; inner content stays opaque.
  const libraryEnvelope = typeof parsed.content === "string"
    && typeof parsed.symbol === "string"
    && typeof parsed.resolution === "string";
  if (chartsArray || has("charts", "layout_id", "layoutid")
    || (Array.isArray(parsed.layouts) && parsed.layouts.length > 0
      && validateLayouts(parsed.layouts).length === 0)) {
    return "tradingview-layout-json-undocumented";
  }
  if (drawingLike || has("linetools", "line_tools", "sources")
    || (Array.isArray(parsed.drawings) && parsed.drawings.some(isRecord))) {
    return "tradingview-drawings-json-undocumented";
  }
  if (libraryEnvelope || has("studies", "chart_id", "chartid")
    || (has("symbol") && has("resolution"))) {
    return "tradingview-chart-json-undocumented";
  }
  return null;
}

function parseJsonImport(parsed: unknown): ImportPreview | null {
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return null;
    // Bare symbol list JSON: treat as watchlist text.
    const strings = parsed.filter((x): x is string => typeof x === "string");
    if (strings.length > 0 && strings.length === parsed.length) {
      return { kind: "watchlist", mapped: [], unmapped: strings };
    }
    // Array of objects (or mixed): never text-parse JSON tokens.
    const { symbolHints } = scanJsonShape(parsed);
    const wrapped = { items: parsed };
    return unsupported(
      foreignJsonReason(wrapped) ?? "unrecognized-json", symbolHints);
  }
  if (!isRecord(parsed)) return unsupported("unrecognized-json", []);
  if (parsed.kind === "drawings" && typeof parsed.symbol === "string") {
    const symbol = parsed.symbol.trim().toUpperCase();
    if (!SYMBOL_RE.test(symbol)) return null;
    const drawings = validateDrawings(parsed.drawings);
    return {
      kind: "drawings", symbol,
      drawingsBySymbol: drawings.length ? { [symbol]: drawings } : {},
      drawingCount: drawings.length,
    };
  }
  const isOurs = parsed.app === "ChartedLife Charts";
  if (!isOurs) {
    // Foreign chart/layout/drawings shapes win over coincidental
    // own-format fields (e.g. a stray watchlist array), so a
    // TradingView-style payload is never partially misparsed.
    const reason = foreignJsonReason(parsed);
    if (reason) return unsupported(reason, scanJsonShape(parsed).symbolHints);
  }
  const looksOurs = isOurs
    || isRecord(parsed.drawings) || Array.isArray(parsed.watchlist)
    || Array.isArray(parsed.layouts);
  if (!looksOurs) {
    return unsupported("unrecognized-json", scanJsonShape(parsed).symbolHints);
  }
  const bySymbol = drawingsRecord(parsed.drawings);
  const settings = isRecord(parsed.settings) ? parsed.settings : {};
  return {
    kind: "charts-export",
    drawingsBySymbol: bySymbol,
    drawingCount: Object.values(bySymbol)
      .reduce((n, d) => n + d.length, 0),
    watchlist: validateWatchlist(parsed.watchlist, []),
    layouts: validateLayouts(parsed.layouts),
    alerts: validateAlerts(parsed.alerts),
    indicators: validateIndicatorInstances(settings.indicatorInstances),
    chartType: settings.chartType !== undefined
      ? validateChartType(settings.chartType) : null,
  };
}

/** One raw token -> catalog symbol, or null (honest unmapped). */
export function mapImportedSymbol(
  rawToken: string, knownSymbols: ReadonlySet<string>,
): string | null {
  let token = rawToken.trim().toUpperCase()
    .replace(/^["']|["']$/g, "").replace(/\s+/g, "");
  if (!token || token.startsWith("#")) return null;
  // EXCHANGE:SYMBOL (BINANCE:BTCUSDT, NASDAQ:AAPL, FX:EURUSD)
  const colon = token.lastIndexOf(":");
  if (colon >= 0) token = token.slice(colon + 1);
  // Perpetual/contract suffixes TradingView appends.
  token = token.replace(/\.P$/, "").replace(/_PERP$/, "");
  if (token.endsWith("PERP") && token.length > 10) token = token.slice(0, -4);
  // BTC/USDT, BTC-USDT, BTC_USDT forms.
  token = token.replace(/[/_-]/g, "");
  if (!SYMBOL_RE.test(token)) return null;
  if (knownSymbols.has(token)) return token;
  // Quote variants: BTCUSD -> BTCUSDT/BTCUSDC only when the catalog
  // really lists that pair. Spot gold (XAUUSD) never maps to the
  // perpetual — it stays unmapped and is reported as such.
  if (token.endsWith("USD") && !token.endsWith("USDT")
      && !token.endsWith("USDC")) {
    const base = token.slice(0, -3);
    if (base !== "XAU" && base !== "XAG") {
      if (knownSymbols.has(`${base}USDT`)) return `${base}USDT`;
      if (knownSymbols.has(`${base}USDC`)) return `${base}USDC`;
    }
  }
  // Bare base (BTC) -> USDT pair when catalogued.
  if (knownSymbols.has(`${token}USDT`)) return `${token}USDT`;
  return null;
}

const HEADER_WORDS = new Set([
  "SYMBOL", "TICKER", "NAME", "DESCRIPTION", "EXCHANGE", "PRICE",
  "CHANGE", "SECTION", "WATCHLIST",
]);
const CANDIDATE_RE = /^[A-Za-z0-9._:\/-]+$/;

/** Candidate symbol tokens from CSV/text. TradingView exports are
 *  comma lists (BINANCE:BTCUSDT,...) with ###Section lines; CSV
 *  exports carry a Symbol header + description columns — only the
 *  first column is a symbol there, descriptions never become
 *  fake unmapped entries. */
export function watchlistTokens(text: string): string[] {
  const out: string[] = [];
  const lines = text.split(/\r?\n/);
  const firstData = lines.find((l) => l.trim().length > 0) ?? "";
  const csvWithHeader = /(^|,)\s*"?symbol"?\s*(,|$)/i.test(firstData)
    && firstData.includes(",");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("###")) continue;
    const cells = csvWithHeader
      ? [trimmed.split(",")[0] ?? ""]
      : trimmed.split(/[,;\t]+/);
    for (const cell of cells) {
      for (const token of cell.trim().split(/\s+/)) {
        const clean = token.replace(/^["']|["']$/g, "");
        if (!clean || HEADER_WORDS.has(clean.toUpperCase())) continue;
        if (!CANDIDATE_RE.test(clean)) continue;
        // Plain words (descriptions) are not symbol candidates
        // unless they look like a pair/exchange form or a ticker.
        const upper = clean.toUpperCase();
        const looksSymbol = upper.includes(":") || upper.includes("/")
          || /(USDT|USDC|USD)$/.test(upper) || /^[A-Z]{1,6}$/.test(upper);
        if (looksSymbol) out.push(clean);
      }
    }
  }
  return out;
}

export function parseWatchlistImport(
  text: string, knownSymbols: ReadonlySet<string>,
): WatchlistImportPreview {
  const mapped: { raw: string; symbol: string }[] = [];
  const unmapped: string[] = [];
  const seenMapped = new Set<string>();
  const seenUnmapped = new Set<string>();
  for (const raw of watchlistTokens(text)) {
    const symbol = mapImportedSymbol(raw, knownSymbols);
    if (symbol) {
      if (!seenMapped.has(symbol)) {
        seenMapped.add(symbol);
        mapped.push({ raw, symbol });
      }
    } else if (!seenUnmapped.has(raw.toUpperCase())) {
      seenUnmapped.add(raw.toUpperCase());
      unmapped.push(raw);
    }
  }
  return { kind: "watchlist", mapped, unmapped };
}

/**
 * Parse any import payload. JSON first (own export / drawings /
 * symbol list; TradingView-style or unrecognised JSON returns an
 * explicit unsupported preview, never a text-parse fallback),
 * else TradingView-style watchlist text/CSV.
 * Returns null when nothing recognisable is present.
 */
export function parseImportText(
  text: string, knownSymbols: ReadonlySet<string>,
): ImportPreview | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const preview = parseJsonImport(JSON.parse(trimmed) as unknown);
      if (preview?.kind === "watchlist") {
        // Bare JSON symbol list: still map against the catalog.
        return parseWatchlistImport(preview.unmapped.join(","), knownSymbols);
      }
      if (preview) return preview;
    } catch { /* not JSON: fall through to text parsing */ }
  }
  const watch = parseWatchlistImport(trimmed, knownSymbols);
  return watch.mapped.length > 0 || watch.unmapped.length > 0
    ? watch : null;
}

/** Merge imported drawings into existing (default, non-destructive):
 *  existing ids win, cap 500/symbol honoured, counts reported. */
export function mergeImportedDrawings(
  existing: readonly Drawing[], imported: readonly Drawing[],
): { drawings: Drawing[]; added: number; skipped: number } {
  const seen = new Set(existing.map((d) => d.id));
  const out = [...existing];
  let added = 0; let skipped = 0;
  for (const d of imported) {
    if (seen.has(d.id) || out.length >= 500) { skipped += 1; continue; }
    seen.add(d.id); out.push(d); added += 1;
  }
  return { drawings: out, added, skipped };
}

/** Merge mapped symbols into the watchlist (cap 50, deduped). */
/** Split mapped import symbols into fresh vs already-in-watchlist
 *  so the preview can flag duplicates before apply (v0.29.1). */
export function splitAlreadyWatched(
  mapped: readonly string[], watchlist: readonly string[],
): { fresh: string[]; already: string[] } {
  const have = new Set(watchlist.map((x) => x.toUpperCase()));
  const fresh: string[] = []; const already: string[] = [];
  for (const sym of mapped) {
    (have.has(sym.toUpperCase()) ? already : fresh).push(sym);
  }
  return { fresh, already };
}

export function mergeWatchlistSymbols(
  existing: readonly string[], symbols: readonly string[],
): { watchlist: string[]; added: number; skipped: number } {
  const out = [...existing];
  let added = 0; let skipped = 0;
  for (const s of symbols) {
    if (out.includes(s) || out.length >= MAX_IMPORT_WATCHLIST) {
      skipped += 1; continue;
    }
    out.push(s); added += 1;
  }
  return { watchlist: out, added, skipped };
}

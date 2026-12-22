/**
 * v0.24.0 workspace logic: saved layouts, keyboard shortcuts,
 * watchlist sections/sort/sparklines. Pure + validated: stored and
 * synced values are untrusted, every validator falls back per item.
 */
import { validateIndicatorInstances, type IndicatorInstance } from "./indicators.js";
import {
  INTERVALS, INTERVAL_MS, validateChartType,
  type ChartType, type Interval, type Tool,
} from "./types.js";

/** Colour link group (R2-B): panes sharing a non-"none" group
 *  follow each other's symbol changes (symbol only — intervals
 *  stay per-pane). Absent = "none" (pre-R2-B stored panes). */
export type LinkGroup = "none" | "red" | "blue" | "green" | "gold";
export const LINK_GROUPS: readonly LinkGroup[] = ["none", "red", "blue", "green", "gold"];
export function validateLinkGroup(v: unknown): LinkGroup {
  return (LINK_GROUPS as readonly string[]).includes(v as string)
    ? (v as LinkGroup) : "none";
}
export interface LayoutPane {
  symbol: string; interval: Interval;
  /** Colour link group; absent = unlinked ("none"). */
  linkGroup?: LinkGroup;
}
export interface ChartLayout {
  id: string;
  name: string;
  /** 1 pane = single, 2 = split, 4 = 2x2, 6 = 3x2/2x3 grid (desktop >=900px). */
  panes: LayoutPane[];
  /** Crosshair time mirrored across panes (v0.29, additive). */
  syncCrosshair?: boolean;
  chartType: ChartType;
  indicators: IndicatorInstance[];
  showClats: boolean;
  /** Drawings are per-symbol and always kept; this only toggles
   *  whether they render (never deletes, never a paywall). */
  drawingsVisible: boolean;
  updatedAt: number;
}
/** Generous vs Basic's 1 layout; a sane storage cap, stated honestly. */
export const MAX_LAYOUTS = 20;
/** Grid/layout pane cap (R2-B: up to 6 panes). */
export const MAX_GRID_PANES = 6;
export const MAX_LAYOUT_NAME = 40;
const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function validPane(v: unknown): LayoutPane | null {
  if (!isRecord(v)) return null;
  const symbol = typeof v.symbol === "string" ? v.symbol.trim().toUpperCase() : "";
  if (!SYMBOL_RE.test(symbol)) return null;
  const interval = (INTERVALS as readonly string[]).includes(v.interval as string)
    ? (v.interval as Interval) : "15m";
  // Preserve a valid stored link group (incl. explicit "none");
  // absent/invalid stays absent so legacy panes round-trip exactly.
  return (LINK_GROUPS as readonly string[]).includes(v.linkGroup as string)
    ? { symbol, interval, linkGroup: v.linkGroup as LinkGroup }
    : { symbol, interval };
}

export function validateLayouts(value: unknown): ChartLayout[] {
  if (!Array.isArray(value)) return [];
  const out: ChartLayout[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= MAX_LAYOUTS) break;
    if (!isRecord(raw)) continue;
    const panesRaw = Array.isArray(raw.panes) ? raw.panes : [];
    const panes = panesRaw.map(validPane).filter((p): p is LayoutPane => p !== null).slice(0, MAX_GRID_PANES);
    if (panes.length === 0) continue;
    const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.slice(0, 80) : `layout-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const name = typeof raw.name === "string" && raw.name.trim()
      ? raw.name.trim().slice(0, MAX_LAYOUT_NAME) : panes.map((p) => p.symbol).join(" + ");
    out.push({
      id, name, panes,
      chartType: validateChartType(raw.chartType),
      indicators: validateIndicatorInstances(raw.indicators) ?? [],
      showClats: raw.showClats === true,
      drawingsVisible: raw.drawingsVisible !== false,
      ...(typeof raw.syncCrosshair === "boolean"
        ? { syncCrosshair: raw.syncCrosshair } : {}),
      updatedAt: typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
    });
  }
  return out;
}

export interface LayoutCapture {
  name: string;
  panes: LayoutPane[];
  chartType: ChartType;
  indicators: IndicatorInstance[];
  showClats: boolean;
  drawingsVisible: boolean;
  syncCrosshair?: boolean;
}

/** Build a layout from current state; null when the cap is reached
 *  (UI surfaces the cap instead of silently dropping). */
export function createLayout(
  existing: readonly ChartLayout[], capture: LayoutCapture, id: string, now: number,
): ChartLayout[] | null {
  if (existing.length >= MAX_LAYOUTS) return null;
  const panes = capture.panes.map(validPane).filter((p): p is LayoutPane => p !== null).slice(0, MAX_GRID_PANES);
  if (panes.length === 0) return null;
  const name = capture.name.trim().slice(0, MAX_LAYOUT_NAME) ||
    panes.map((p) => p.symbol).join(" + ");
  return [...existing, {
    id, name, panes,
    chartType: capture.chartType,
    indicators: validateIndicatorInstances(capture.indicators) ?? [],
    showClats: capture.showClats,
    drawingsVisible: capture.drawingsVisible,
    ...(typeof capture.syncCrosshair === "boolean"
      ? { syncCrosshair: capture.syncCrosshair } : {}),
    updatedAt: now,
  }];
}

export function renameLayout(
  layouts: readonly ChartLayout[], id: string, name: string, now: number,
): ChartLayout[] {
  const clean = name.trim().slice(0, MAX_LAYOUT_NAME);
  if (!clean) return [...layouts];
  return layouts.map((l) => (l.id === id ? { ...l, name: clean, updatedAt: now } : l));
}

export function deleteLayout(layouts: readonly ChartLayout[], id: string): ChartLayout[] {
  return layouts.filter((l) => l.id !== id);
}

/** Split only renders side-by-side where it fits; phone portrait
 *  shows the primary pane (layout still applies). */
export const splitFits = (widthPx: number): boolean => widthPx >= 900;

/* ---- Keyboard shortcuts (desktop) ---------------------------------- */
export type ShortcutAction =
  | { type: "search" } | { type: "help" } | { type: "escape" } | { type: "focus" }
  | { type: "interval"; interval: Interval }
  | { type: "tool"; tool: Tool }
  | { type: "delete" } | { type: "undo" } | { type: "duplicate" };

export interface ShortcutEvent {
  key: string;
  ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean;
  /** Tag name of the event target, e.g. INPUT/TEXTAREA/SELECT. */
  targetTag?: string | null;
  targetEditable?: boolean;
}

const TOOL_KEYS: Record<string, Tool> = {
  c: "cursor", t: "trendline", h: "hline", v: "vline", r: "rectangle",
  e: "ellipse", a: "arrow", f: "fib", x: "text",
  l: "longposition", s: "shortposition", y: "ray", m: "measure",
};

/**
 * Map a keydown to an action, or null. Never fires while typing in
 * an input/textarea/select/contentEditable. Ctrl/Cmd combos are only
 * undo/duplicate; other modified keys pass through to the browser.
 */
export function shortcutAction(e: ShortcutEvent): ShortcutAction | null {
  const tag = (e.targetTag ?? "").toUpperCase();
  const key = e.key;
  // Command palette (Ctrl/⌘+K) opens even from a field — it IS the
  // search field switch. Every other shortcut stays typing-guarded.
  if ((e.ctrlKey || e.metaKey) && key.toLowerCase() === "k") return { type: "search" };
  // Escape is the one key that must reach the app while typing
  // (v0.29.2): the app closes the topmost dialog if one is open
  // and otherwise leaves typing/tool untouched.
  if (key === "Escape") return { type: "escape" };
  if (e.targetEditable || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return null;
  if (e.ctrlKey || e.metaKey) {
    const k = key.toLowerCase();
    if (k === "z") return { type: "undo" };
    if (k === "d") return { type: "duplicate" };
    return null;
  }
  if (e.altKey) return null;
  if (key === "/") return { type: "search" };
  if (key === "?") return { type: "help" };
  if (key === "Delete" || key === "Backspace") return { type: "delete" };
  if (/^[1-9]$/.test(key)) {
    const interval = INTERVALS[Number(key) - 1];
    return interval ? { type: "interval", interval } : null;
  }
  // Focus mode is Shift+F and takes precedence over Fibonacci.
  // Some browsers/automation report key "f" with shiftKey set rather
  // than "F", so honour the modifier explicitly (v0.26.1 repair:
  // live audit saw Shift+F select Fibonacci). Plain f stays Fib;
  // other Shift+letter combos are not tool shortcuts.
  if (key === "F" || (e.shiftKey && key.toLowerCase() === "f")) {
    return { type: "focus" };
  }
  if (e.shiftKey) return null;
  const tool = TOOL_KEYS[key.toLowerCase()];
  return tool ? { type: "tool", tool } : null;
}

/* ---- Command palette navigation (v0.25.0 D1) --------------------- */
/** Clamp a palette selection into [0, count-1]; 0 when empty. */
export function clampPaletteIndex(index: number, count: number): number {
  if (!Number.isFinite(index) || count <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.trunc(index)));
}
/** Arrow-key move with wrap-around; empty list stays 0. */
export function movePaletteIndex(current: number, count: number, delta: number): number {
  if (count <= 0) return 0;
  const cur = clampPaletteIndex(current, count);
  return ((cur + delta) % count + count) % count;
}
/** Venue label for palette columns: honest market, never invented. */
export function paletteVenue(pair: string | null, market?: string): string {
  if (!pair) return "—";
  return market === "futures" ? "Binance Futures" : "Binance Spot";
}

export const SHORTCUT_HELP: readonly { keys: string; action: string }[] = [
  { keys: "Ctrl/⌘ K or /", action: "search" },
  { keys: "1–9", action: "interval" },
  { keys: "C T H V R E A F X L S Y M", action: "tool" },
  { keys: "Delete", action: "delete" },
  { keys: "Ctrl/⌘ Z", action: "undo" },
  { keys: "Ctrl/⌘ D", action: "duplicate" },
  { keys: "Esc", action: "escape" },
  { keys: "Shift+F", action: "focus" },
  { keys: "?", action: "help" },
];

/* ---- Watchlist sections / sort / sparklines ------------------------ */
export type WatchSection = "gold" | "crypto" | "other";
const GOLD_SYMBOLS = new Set(["XAUUSDT", "PAXGUSDT", "XAUTUSDT", "DXY"]);
/** Crypto majors (curated catalog bases + other large caps). Anything
 *  else — fiat bases like EUR, stablecoins, unknown catalog pairs —
 *  is honestly "Other", never silently labelled Crypto. */
const CRYPTO_MAJOR_BASES = new Set([
  "BTC", "ETH", "SOL", "XRP", "BNB", "DOGE", "ADA", "TRX", "LINK",
  "AVAX", "DOT", "LTC", "BCH", "NEAR", "UNI", "ATOM", "FIL", "APT",
  "ARB", "OP", "INJ", "SUI", "PEPE", "SHIB", "XLM", "HBAR", "ICP",
  "ETC", "VET", "ALGO", "AAVE", "GRT", "SAND", "MANA", "AXS", "LDO",
  "TON", "XMR", "EOS", "XTZ", "THETA", "FTM", "EGLD", "FLOW", "KAVA",
  "CRV", "MKR", "SNX", "COMP", "ZEC", "DASH", "NEO", "IOTA", "WAVES",
  "RENDER", "FET", "TAO", "SEI", "TIA", "ORDI", "STX", "IMX", "RUNE",
  "BONK", "WIF", "FLOKI", "ENA", "ONDO", "JUP", "PYTH", "WLD", "STRK",
]);
export function watchSection(symbol: string): WatchSection {
  const s = symbol.toUpperCase();
  if (GOLD_SYMBOLS.has(s)) return "gold";
  const base = s.endsWith("USDT") || s.endsWith("USDC") ? s.slice(0, -4) : s;
  return CRYPTO_MAJOR_BASES.has(base) ? "crypto" : "other";
}

export type WatchSort = "default" | "changeDesc" | "changeAsc" | "name" | "priceDesc" | "priceAsc";
export const WATCH_SORTS: readonly WatchSort[] = ["default", "changeDesc", "changeAsc", "name", "priceDesc", "priceAsc"];
export const validateWatchSort = (v: unknown): WatchSort =>
  (WATCH_SORTS as readonly string[]).includes(v as string) ? (v as WatchSort) : "default";

export interface WatchRow { symbol: string; changePct?: number | undefined; price?: number | undefined }

/** Stable sort; rows without a ticker keep relative order at the end
 *  of change sorts (never invented values). */
export function sortWatchRows<T extends WatchRow>(rows: readonly T[], sort: WatchSort): T[] {
  const out = [...rows];
  if (sort === "name") out.sort((a, b) => a.symbol.localeCompare(b.symbol));
  else if (sort === "changeDesc" || sort === "changeAsc" || sort === "priceDesc" || sort === "priceAsc") {
    const key = sort.startsWith("price") ? "price" as const : "changePct" as const;
    const dir = sort.endsWith("Desc") ? -1 : 1;
    out.sort((a, b) => {
      if (a[key] === undefined && b[key] === undefined) return 0;
      if (a[key] === undefined) return 1;
      if (b[key] === undefined) return -1;
      return dir * (a[key]! - b[key]!);
    });
  }
  return out;
}

/** Group sorted rows into sections, preserving section order. */
export function groupWatchRows<T extends WatchRow>(
  rows: readonly T[],
): { section: WatchSection; rows: T[] }[] {
  const order: WatchSection[] = ["gold", "crypto", "other"];
  return order
    .map((section) => ({ section, rows: rows.filter((r) => watchSection(r.symbol) === section) }))
    .filter((g) => g.rows.length > 0);
}

/**
 * Sparkline polyline points from real closes. Flat/short series stay
 * honest: <2 finite points returns "" (UI shows nothing, never a
 * fabricated line).
 */
export function sparklinePoints(
  closes: readonly number[], width = 56, height = 18, pad = 1.5,
): string {
  const pts = closes.filter((v) => Number.isFinite(v));
  if (pts.length < 2) return "";
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min;
  const stepX = (width - pad * 2) / (pts.length - 1);
  return pts.map((v, i) => {
    const x = pad + i * stepX;
    const y = span === 0 ? height / 2 : pad + (1 - (v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

/* ---- Desktop dock tabs (v0.26.0 D2) ------------------------------ */
export type DockTab = "watch" | "alerts" | "layouts" | "clats" | "objects";
export const DOCK_TABS: readonly DockTab[] = ["watch", "alerts", "layouts", "objects", "clats"];
/** Stored dock choice: a tab, "closed", or undefined (never chosen). */
export function validateDockTab(v: unknown): DockTab | "closed" | undefined {
  if (v === "closed") return "closed";
  return DOCK_TABS.includes(v as DockTab) ? (v as DockTab) : undefined;
}
/** Default open (watchlist) only on wide desktops; a stored choice
 *  always wins over the width default. */
export function defaultDockTab(
  widthPx: number, stored: DockTab | "closed" | undefined,
): DockTab | null {
  if (stored === "closed") return null;
  if (stored) return stored;
  return widthPx >= 1600 ? "watch" : null;
}

/* ---- Dock geometry + single-active logic (v0.26.1 D2.1) -------- */
/** The one dock width. Chart margin, tab bar and panel width all
 *  derive from this constant — never reserve it twice. */
export const DOCK_WIDTH_PX = 300;
/** Watchlist dock row column budget inside the 300px dock:
 *  padding 8+8, symbol flexible (min 72), last 70, % 50, spark 34,
 *  remove 24, gaps 6x3. Fixed sum 212, leaving 88px for symbol.
 *  v0.27.1: last widened 58->70 (BTC "46,037.12" ellipsised at
 *  13px semibold tabular ≈65px), spark narrowed 40->34. */
export const DOCK_WATCH_COLUMNS = {
  padding: 8, symbolMin: 72, last: 70, change: 50, spark: 34,
  remove: 24, gap: 6,
} as const;
export function dockWatchSymbolPx(dockWidthPx: number = DOCK_WIDTH_PX): number {
  const c = DOCK_WATCH_COLUMNS;
  return dockWidthPx - c.padding * 2 - c.last - c.change - c.spark
    - c.remove - c.gap * 3;
}
/** Exactly one dock panel visible for a tab; none when closed. */
export function dockPanelsVisible(
  tab: DockTab | null,
): Record<DockTab, boolean> {
  return {
    watch: tab === "watch", alerts: tab === "alerts",
    layouts: tab === "layouts", clats: tab === "clats",
    objects: tab === "objects",
  };
}
/** Palette: popular rows never duplicate the recent section. */
export function dedupePalettePopular<T extends { symbol: string }>(
  recentSymbols: readonly string[], popular: readonly T[],
): T[] {
  const recent = new Set(recentSymbols);
  return popular.filter((r) => !recent.has(r.symbol));
}

/* ---- D3 feel polish (v0.27.0) ------------------------------------ */
/** Dock tab budget inside the 300px dock: padding 8+8, collapse 28,
 *  gaps 2x4. Tabs total 248px; Watchlist gets the widest share so
 *  its full label fits at 12.5px (audit: "Watch…" truncation). */
export const DOCK_TAB_WIDTHS: Record<DockTab, number> = {
  watch: 46, alerts: 48, layouts: 54, objects: 54, clats: 46,
};
export function dockTabBudgetPx(dockWidthPx: number = DOCK_WIDTH_PX): number {
  const tabs = Object.values(DOCK_TAB_WIDTHS).reduce((a, b) => a + b, 0);
  // padding 6+6, collapse 24, gaps 2x5 (v0.28 five tabs incl Objects;
  // labels shorten to Watch/Alerts/Layouts/Objects/CLATS at 11.5px).
  return dockWidthPx - 12 - 24 - 10 - tabs;
}

/** Crosshair price tag: centred exactly on the crosshair y (zero
 *  displacement), clamped only at the plot edges so the tag never
 *  leaves the price pane. Returns the tag's top y. */
export function crosshairPriceTagY(
  hoverY: number, priceH: number, tagH = 20,
): number {
  const half = tagH / 2;
  return Math.max(0, Math.min(Math.max(0, priceH - tagH), hoverY - half));
}
/** Crosshair time tag: centred exactly on the crosshair x, clamped
 *  only so the tag stays inside the plot (never under the axis). */
export function crosshairTimeTagX(
  hoverX: number, plotW: number, tagW: number,
): number {
  return Math.max(0, Math.min(Math.max(0, plotW - tagW), hoverX - tagW / 2));
}

/** Nice price-grid lines at ~targetPx spacing (desktop D3: ~60px,
 *  was 6 fixed divisions ≈155px apart at 959px). Step is a
 *  1/2/5×10^n value whose pixel spacing is closest to the target;
 *  lines are exact multiples of the step inside [min, max]. */
export function priceGridLines(
  min: number, max: number, priceH: number, targetPx = 60,
): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min || priceH <= 0) {
    return [];
  }
  const range = max - min;
  const rawStep = (range * targetPx) / priceH;
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  let step = mag;
  let bestErr = Infinity;
  // 1.5 included (v0.27.1): with only 1/2/2.5/5 the audit range
  // (1700 over ~800px) forced 100-steps at ~40px spacing; a 150
  // step lands ~60-70px, closest to target without sparse 200s.
  for (const m of [1, 1.5, 2, 2.5, 5, 10]) {
    const candidate = m * mag;
    const spacing = (candidate / range) * priceH;
    const err = Math.abs(spacing - targetPx);
    if (err < bestErr) { bestErr = err; step = candidate; }
  }
  const lines: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) {
    // Kill float dust (0.30000000004) without moving the line.
    lines.push(Number(v.toPrecision(12)));
    if (lines.length > 64) break;
  }
  return lines;
}

/** Chart context-menu actions in display order. Alert/hline carry
 *  the exact crosshair price; snapshot/reset are view actions. */
export type ChartContextAction =
  | "alert" | "hline" | "copyPrice" | "reset" | "snapshot";
export function chartContextActions(price: number): ChartContextAction[] {
  return Number.isFinite(price) && price > 0
    ? ["alert", "hline", "copyPrice", "reset", "snapshot"]
    : ["reset", "snapshot"];
}
/** Context-menu placement: anchored at the click, flipped left/up
 *  on overflow, and its right edge never enters the price axis
 *  (live edge) when the plot is wide enough to hold it. */
export function contextMenuPlacement(
  x: number, y: number, wrapW: number, wrapH: number,
  menuW: number, menuH: number, axisW: number,
): { x: number; y: number } {
  const plotRight = Math.max(menuW + 8, wrapW - axisW - 8);
  let left = x;
  if (left + menuW > plotRight) left = x - menuW;
  left = Math.max(8, Math.min(left, Math.max(8, plotRight - menuW)));
  let top = y;
  if (top + menuH > wrapH - 8) top = y - menuH;
  top = Math.max(8, Math.min(top, Math.max(8, wrapH - menuH - 8)));
  return { x: left, y: top };
}

/* ---- D3.1 polish (v0.27.1) --------------------------------------- */
/**
 * Time-axis label indices on a regular cadence aligned to epoch
 * multiples of intervalMs*labelEvery, so panning never changes the
 * rhythm and edge labels are skipped (not clamped into a displaced
 * first/last label that then eats its neighbour — audit defect).
 */
export function alignedTimeLabelIndices(
  times: readonly number[], intervalMs: number, labelEvery: number,
  start: number, end: number,
): number[] {
  const every = Math.max(1, Math.trunc(labelEvery));
  const span = intervalMs * every;
  if (!(span > 0)) return [];
  const out: number[] = [];
  const from = Math.max(0, start);
  // Seed with the bucket before the window so the first label is
  // bucket-aligned, never the (unaligned) window start itself.
  let lastBucket = from > 0 ? Math.floor(times[from - 1]! / span)
    : Math.floor(times[from]! / span) - (times[from]! % span === 0 ? 1 : 0);
  for (let i = from; i < Math.min(times.length, end); i++) {
    const bucket = Math.floor(times[i]! / span);
    if (bucket !== lastBucket) {
      out.push(i);
      lastBucket = bucket;
    }
  }
  return out;
}

/* ---- Range presets + go-to-date (v0.28) -------------------------- */
export const RANGE_PRESETS = [
  { id: "1D", days: 1 }, { id: "5D", days: 5 }, { id: "1M", days: 30 },
  { id: "3M", days: 90 }, { id: "1Y", days: 365 }, { id: "All", days: 0 },
] as const;
export type RangePresetId = (typeof RANGE_PRESETS)[number]["id"];
/** Visible bars for a range preset on this interval, clamped to the
 *  loaded history (honest: All = everything loaded, never invented). */
export function visibleBarsForRange(
  preset: RangePresetId, intervalMs: number, totalCandles: number,
): number {
  const total = Math.max(1, Math.trunc(totalCandles));
  const found = RANGE_PRESETS.find((r) => r.id === preset);
  if (!found || found.days === 0 || intervalMs <= 0) return total;
  const bars = Math.round((found.days * 86_400_000) / intervalMs);
  return Math.max(10, Math.min(total, bars));
}
/** endOffset that centres the candle nearest `timeMs` in a view of
 *  `visible` bars; clamped so the window stays on loaded data. */
export function endOffsetForTime(
  times: readonly number[], timeMs: number, visible: number,
): number {
  const total = times.length;
  if (total === 0) return 0;
  let idx = 0; let best = Infinity;
  for (let i = 0; i < total; i++) {
    const d = Math.abs(times[i]! - timeMs);
    if (d < best) { best = d; idx = i; }
  }
  const end = idx + visible / 2;
  return Math.max(0, Math.min(Math.max(0, total - 10), total - end));
}

/* ---- v0.28.1 monthly/range polish ------------------------------- */
/** How time-axis + crosshair labels read per timeframe: monthly
 *  shows month+year (never a repeated clock time), weekly/daily
 *  show dates, intraday shows clock time (date on day change). */
export type TimeAxisLabelKind = "month" | "date" | "time";
export function timeAxisLabelKind(interval: Interval): TimeAxisLabelKind {
  if (interval === "1M") return "month";
  if (interval === "1w" || interval === "1d") return "date";
  return "time";
}

/** Bars a preset needs on an interval (All = unbounded -> Infinity). */
export function rangeBarsNeeded(preset: RangePresetId, interval: Interval): number {
  const found = RANGE_PRESETS.find((r) => r.id === preset);
  if (!found || found.days === 0) return Infinity;
  return Math.max(10, Math.round((found.days * 86_400_000) / INTERVAL_MS[interval]));
}

/** Interval a range preset should view on: keep the user's interval
 *  while the preset is readable there (30-650 bars); otherwise move
 *  to the nearest interval that is — so 3M/1Y/All never collapse to
 *  the identical loaded-history view at 15m. All views weekly. */
export function rangeIntervalForPreset(
  preset: RangePresetId, current: Interval,
): Interval {
  if (preset === "All") return "1w";
  const bars = rangeBarsNeeded(preset, current);
  if (bars >= 30 && bars <= 650) return current;
  let best: Interval = current; let bestScore = Infinity;
  for (const iv of INTERVALS) {
    const b = rangeBarsNeeded(preset, iv);
    const score = Math.abs(Math.log(b / 300));
    if (score < bestScore) { bestScore = score; best = iv; }
  }
  return best;
}

export interface RangePresetState {
  /** Visible bars to show (clamped to loaded). */
  bars: number;
  /** True when loaded history cannot cover the preset span. */
  capped: boolean;
  /** Oldest loaded candle time (for the honest capped note). */
  oldestTime: number | null;
}
/** Honest range state: capped when the preset needs more bars than
 *  are loaded (All is capped only at the history bound). */
export function rangePresetState(
  preset: RangePresetId, interval: Interval,
  loadedBars: number, oldestTime: number | null, historyBound = 5000,
): RangePresetState {
  const needed = rangeBarsNeeded(preset, interval);
  const bars = visibleBarsForRange(preset, INTERVAL_MS[interval], loadedBars);
  const capped = preset === "All"
    ? loadedBars >= historyBound
    : needed > loadedBars;
  return { bars, capped, oldestTime };
}

/** Measure readout placement: full delta/%/bars text anchored at B,
 *  flipping to the fitting side, then clamped so the whole pill
 *  (text + 5px padding each side + border) stays inside the plot —
 *  v0.29 right-edge defect: B itself can sit past the plot edge
 *  (drag released over the price axis), which the flip alone missed. */
export const MEASURE_PILL_PAD = 6;
export const MEASURE_PILL_MARGIN = 4;
export function measureLabelLayout(
  bx: number, textWidth: number, plotW: number, visibleLeft = 54,
): { x: number; align: "left" | "right" | "center" } {
  const pad = MEASURE_PILL_PAD;
  const rightLimit = plotW - MEASURE_PILL_MARGIN - pad;
  const leftLimit = visibleLeft + pad;
  if (bx + 8 + textWidth <= rightLimit) {
    return { x: Math.max(leftLimit, bx + 8), align: "left" };
  }
  if (bx - 8 - textWidth >= leftLimit) {
    return { x: Math.min(rightLimit, bx - 8), align: "right" };
  }
  const cx = Math.max(leftLimit + textWidth / 2,
    Math.min(rightLimit - textWidth / 2, bx));
  return { x: cx, align: "center" };
}
/** Pill hit box (expanded for touch) matching measureLabelLayout:
 *  tapping the readout itself reselects reliably on both surfaces,
 *  even when the pill flipped left of a short measure. */
export function measurePillHitBox(
  bx: number, by: number, textWidth: number, plotW: number,
  visibleLeft = 54, expand = 10,
): { left: number; right: number; top: number; bottom: number } {
  const at = measureLabelLayout(bx, textWidth, plotW, visibleLeft);
  const textLeft = at.align === "right" ? at.x - textWidth
    : at.align === "center" ? at.x - textWidth / 2 : at.x;
  // Baseline sits at by-6; pill spans roughly by-23..by-2.
  return {
    left: textLeft - MEASURE_PILL_PAD - expand,
    right: textLeft + textWidth + MEASURE_PILL_PAD + expand,
    top: by - 23 - expand,
    bottom: by - 2 + expand,
  };
}

/* ---- v0.29 grid, extended to 6 panes + colour links (R2-B) ------ */
export type PaneCount = 1 | 2 | 4 | 6;
export const PANE_COUNTS: readonly PaneCount[] = [1, 2, 4, 6];
export function validatePaneCount(v: unknown, legacySplitOn?: unknown): PaneCount {
  if (v === 1 || v === 2 || v === 4 || v === 6) return v;
  return legacySplitOn === true ? 2 : 1;
}
export interface GridOrientation {
  cols: number; rows: number;
  /** "cols x rows", e.g. "3x2" = 3 columns, 2 rows. */
  label: string;
}
/**
 * Grid shape for a pane count in a width x height box. 6 panes go
 * 3 cols x 2 rows on a wide box and 2 cols x 3 rows on a tall box
 * (aspect >= 1 is wide; unknown/non-finite dims default wide, the
 * desktop grid case). 2 panes split side-by-side wide, stacked
 * tall; 4 is always 2x2; 1 is 1x1. cols*rows always == count.
 */
export function gridOrientation(
  count: PaneCount, widthPx: number, heightPx: number,
): GridOrientation {
  const wide = !(Number.isFinite(widthPx) && Number.isFinite(heightPx)
    && widthPx > 0 && heightPx > 0) || widthPx >= heightPx;
  const [cols, rows] = count === 6 ? (wide ? [3, 2] : [2, 3])
    : count === 4 ? [2, 2]
    : count === 2 ? (wide ? [2, 1] : [1, 2])
    : [1, 1];
  return { cols: cols!, rows: rows!, label: `${cols}x${rows}` };
}
/** Grid renders only where it fits (>=900px); phone stays single
 *  honestly — the chosen count is remembered, never faked. */
export function visiblePaneCount(count: PaneCount, widthPx: number): PaneCount {
  return splitFits(widthPx) ? count : 1;
}
export const DEFAULT_GRID_PANES: readonly LayoutPane[] = [
  { symbol: "BTCUSDT", interval: "15m" },
  { symbol: "ETHUSDT", interval: "1h" },
  { symbol: "XAUUSDT", interval: "15m" },
  { symbol: "SOLUSDT", interval: "1h" },
  { symbol: "BNBUSDT", interval: "1h" },
  { symbol: "XRPUSDT", interval: "4h" },
];
/** Normalise stored panes to exactly MAX_GRID_PANES (6) slots
 *  (valid kept in order, missing/invalid filled from defaults,
 *  link groups preserved) so grid state never holes. Callers
 *  showing fewer panes slice the first N. */
export function normalizeGridPanes(value: unknown): LayoutPane[] {
  const raw = Array.isArray(value) ? value : [];
  return DEFAULT_GRID_PANES.map((def, i) => validPane(raw[i]) ?? { ...def });
}
export function setGridPane(
  panes: readonly LayoutPane[], index: number, patch: Partial<LayoutPane>,
): LayoutPane[] {
  const base = normalizeGridPanes(panes);
  if (index < 0 || index >= MAX_GRID_PANES) return base;
  const next = validPane({ ...base[index], ...patch });
  if (next) base[index] = next;
  return base;
}
/**
 * Apply a symbol change from pane `index` to its colour link
 * group: the source pane and every other pane sharing its
 * non-"none" group get the new symbol; unlinked/other-group panes
 * and ALL intervals are untouched (symbol-only linking). Works on
 * any pane list length (grid slots or a saved layout's panes) and
 * never invents panes. Invalid symbol or out-of-range index
 * returns an unchanged copy. Pure: inputs are not mutated.
 */
export function applyLinkedSymbol(
  panes: readonly LayoutPane[], index: number, symbol: string,
): LayoutPane[] {
  const out = panes.map((p) => ({ ...p }));
  const clean = typeof symbol === "string" ? symbol.trim().toUpperCase() : "";
  const source = out[index];
  if (!source || !SYMBOL_RE.test(clean)) return out;
  const group = validateLinkGroup(source.linkGroup);
  return out.map((p, i) =>
    i === index || (group !== "none" && validateLinkGroup(p.linkGroup) === group)
      ? { ...p, symbol: clean } : p);
}
/** Unique feed subscriptions for a pane set: identical
 *  symbol+interval panes share one stream (performance dedupe). */
export function gridFeedKeys(panes: readonly LayoutPane[]): string[] {
  return [...new Set(panes.map((p) => `${p.symbol}|${p.interval}`))];
}
/** Crosshair times per pane: source pane owns the time; others
 *  mirror it only when sync is on (null = no synced line). */
export function paneCrosshairTimes(
  paneCount: PaneCount, sourceIndex: number, time: number | null,
  sync: boolean,
): (number | null)[] {
  return Array.from({ length: paneCount }, (_, i) =>
    i === sourceIndex ? time : sync ? time : null);
}
/** Synced crosshair defaults ON for grid (v0.29.1 audit: default-off
 *  + toggle buried in Layouts read as broken). Only an explicit
 *  stored false turns it off; legacy layouts/cloud without the
 *  field resolve to on. */
export function resolveSyncCrosshair(value: unknown): boolean {
  return value !== false;
}

/** Escape closes the topmost layer first (v0.29.1: Esc closed the
 *  dock under the shortcuts dialog). Priority: modal dialogs,
 *  then menus/search/panels, then dock, then focus/deselect. */
export type EscapeLayer =
  | "help" | "import" | "legal" | "share" | "profile" | "gridMenu"
  | "sortMenu" | "search" | "panel" | "alerts" | "watchlist"
  | "layouts" | "dock" | "focus" | "none";
export interface EscapeOpenState {
  help?: boolean; import?: boolean; legal?: boolean; share?: boolean;
  profile?: boolean; gridMenu?: boolean; sortMenu?: boolean;
  search?: boolean; panel?: boolean; alerts?: boolean;
  watchlist?: boolean; layouts?: boolean; dock?: boolean;
  focus?: boolean;
}
export function escapeTopLayer(open: EscapeOpenState): EscapeLayer {
  const order: Exclude<EscapeLayer, "none">[] = [
    "help", "import", "legal", "share", "profile", "gridMenu",
    "sortMenu", "search", "panel", "alerts", "watchlist",
    "layouts", "dock", "focus",
  ];
  for (const layer of order) if (open[layer]) return layer;
  return "none";
}

/* ---- Watchlist multi-list engine (R2a) --------------------------- */
/**
 * Multiple named watchlists. Pure + immutable: every operation
 * returns a fresh state (inputs are never mutated) and re-normalises,
 * so caps/dedupe/active-id invariants hold even for hand-edited or
 * synced values. Invariants: 1..MAX_WATCHLISTS lists (never zero),
 * <=MAX_WATCHLIST_SYMBOLS symbols per list, symbols deduped within a
 * list (the same symbol may live in several lists), activeId always
 * points at an existing list.
 */
export interface WatchlistList { id: string; name: string; symbols: string[] }
export interface WatchlistsState { lists: WatchlistList[]; activeId: string }
/** Generous vs Basic's single list; a sane storage cap, stated honestly. */
export const MAX_WATCHLISTS = 10;
/** Per-list symbol cap (matches the legacy single-watchlist cap). */
export const MAX_WATCHLIST_SYMBOLS = 50;
export const MAX_WATCHLIST_NAME = 40;
export const DEFAULT_WATCHLIST_ID = "default";
export const DEFAULT_WATCHLIST_NAME = "Watchlist";

/** Trim + uppercase; null when not a valid symbol (DXY included). */
function cleanWatchSymbol(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toUpperCase();
  return SYMBOL_RE.test(s) ? s : null;
}

/** Valid symbols only, deduped in order, capped per list. */
function cleanWatchSymbols(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const s = cleanWatchSymbol(item);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= MAX_WATCHLIST_SYMBOLS) break;
  }
  return out;
}

/** Trimmed, length-capped name; "" when nothing usable remains. */
function cleanWatchlistName(v: unknown): string {
  return typeof v === "string" ? v.trim().slice(0, MAX_WATCHLIST_NAME).trimEnd() : "";
}

function defaultList(symbols: string[]): WatchlistsState {
  return {
    lists: [{ id: DEFAULT_WATCHLIST_ID, name: DEFAULT_WATCHLIST_NAME, symbols }],
    activeId: DEFAULT_WATCHLIST_ID,
  };
}

/** Sanitise raw list records: unique ids (missing/duplicate ids are
 *  regenerated, never dropping a list's symbols), capped counts. */
function cleanWatchlistLists(raw: unknown[]): WatchlistList[] {
  const out: WatchlistList[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_WATCHLISTS) break;
    if (!isRecord(item)) continue;
    let id = typeof item.id === "string" ? item.id.trim().slice(0, 80) : "";
    if (!id || seen.has(id)) {
      let n = out.length + 1;
      id = `list-${n}`;
      while (seen.has(id)) id = `list-${++n}`;
    }
    seen.add(id);
    const name = cleanWatchlistName(item.name) ||
      (out.length === 0 ? DEFAULT_WATCHLIST_NAME : `List ${out.length + 1}`);
    out.push({ id, name, symbols: cleanWatchSymbols(item.symbols) });
  }
  return out;
}

/**
 * Validate/migrate a stored watchlists value:
 * - legacy `string[]` (pre-multi-list) becomes one default list;
 *   an empty array is a deliberate empty watchlist and stays empty,
 *   while a non-empty array with no valid symbols falls back;
 * - `{ lists, activeId }` (or a bare list-record array) is sanitised
 *   per list; an unknown/missing activeId resolves to the first list;
 * - anything else (null, junk, no usable lists) falls back to
 *   `fallbackSymbols` in one default list. Fallback symbols are
 *   sanitised the same way, so the result always satisfies the
 *   invariants above.
 */
export function validateWatchlists(
  value: unknown, fallbackSymbols: readonly string[] = [],
): WatchlistsState {
  const fallback = () => defaultList(cleanWatchSymbols([...fallbackSymbols]));
  if (Array.isArray(value)) {
    if (value.some(isRecord)) {
      const lists = cleanWatchlistLists(value);
      return lists.length > 0 ? { lists, activeId: lists[0]!.id } : fallback();
    }
    // Legacy single watchlist.
    if (value.length === 0) return defaultList([]);
    const symbols = cleanWatchSymbols(value);
    return symbols.length > 0 ? defaultList(symbols) : fallback();
  }
  if (isRecord(value) && Array.isArray(value.lists)) {
    const lists = cleanWatchlistLists(value.lists);
    if (lists.length === 0) return fallback();
    const activeId = typeof value.activeId === "string" &&
      lists.some((l) => l.id === value.activeId)
      ? value.activeId : lists[0]!.id;
    return { lists, activeId };
  }
  return fallback();
}

/** Normalised deep copy of a typed state (operations start here). */
const normalizeWatchlists = (state: WatchlistsState): WatchlistsState =>
  validateWatchlists(state, []);

/** The active list (always exists after normalisation). */
export function activeWatchlist(state: WatchlistsState): WatchlistList {
  const s = normalizeWatchlists(state);
  return s.lists.find((l) => l.id === s.activeId) ?? s.lists[0]!;
}

/** Copy of the active list's symbols. */
export function activeWatchlistSymbols(state: WatchlistsState): string[] {
  return [...activeWatchlist(state).symbols];
}

/**
 * Append a new empty list and make it active. Null when the list cap
 * is reached or the id is empty/already used, so the UI can surface
 * the cap instead of silently dropping (mirrors createLayout).
 * An empty name defaults to "List N".
 */
export function createWatchlist(
  state: WatchlistsState, name: string, id: string,
): WatchlistsState | null {
  const s = normalizeWatchlists(state);
  const cleanId = typeof id === "string" ? id.trim().slice(0, 80) : "";
  if (s.lists.length >= MAX_WATCHLISTS || !cleanId ||
      s.lists.some((l) => l.id === cleanId)) return null;
  const list: WatchlistList = {
    id: cleanId,
    name: cleanWatchlistName(name) || `List ${s.lists.length + 1}`,
    symbols: [],
  };
  return { lists: [...s.lists, list], activeId: cleanId };
}

/** Rename a list; empty name or unknown id leaves state unchanged. */
export function renameWatchlist(
  state: WatchlistsState, id: string, name: string,
): WatchlistsState {
  const s = normalizeWatchlists(state);
  const clean = cleanWatchlistName(name);
  if (!clean) return s;
  return {
    ...s,
    lists: s.lists.map((l) => (l.id === id ? { ...l, name: clean } : l)),
  };
}

/**
 * Delete a list. The last remaining list is never deleted and an
 * unknown id is a no-op. Deleting the active list activates its
 * next neighbour (or the previous one when it was last).
 */
export function deleteWatchlist(
  state: WatchlistsState, id: string,
): WatchlistsState {
  const s = normalizeWatchlists(state);
  const idx = s.lists.findIndex((l) => l.id === id);
  if (idx < 0 || s.lists.length <= 1) return s;
  const lists = s.lists.filter((l) => l.id !== id);
  const activeId = s.activeId === id
    ? lists[Math.min(idx, lists.length - 1)]!.id : s.activeId;
  return { lists, activeId };
}

/** Switch the active list; unknown id leaves state unchanged. */
export function setActiveWatchlist(
  state: WatchlistsState, id: string,
): WatchlistsState {
  const s = normalizeWatchlists(state);
  return s.lists.some((l) => l.id === id) ? { ...s, activeId: id } : s;
}

/**
 * Move a symbol between lists: removed from the source, appended to
 * the destination. No-op when the symbol is invalid, either list is
 * unknown, source === destination, or the symbol is not in the
 * source. If the destination already holds it, the source copy is
 * still removed (dedupe). If the destination is full, nothing moves
 * — the symbol is never lost from the source.
 */
export function moveSymbolToList(
  state: WatchlistsState, symbol: string, fromId: string, toId: string,
): WatchlistsState {
  const s = normalizeWatchlists(state);
  const sym = cleanWatchSymbol(symbol);
  if (!sym || fromId === toId) return s;
  const from = s.lists.find((l) => l.id === fromId);
  const to = s.lists.find((l) => l.id === toId);
  if (!from || !to || !from.symbols.includes(sym)) return s;
  const destHas = to.symbols.includes(sym);
  if (!destHas && to.symbols.length >= MAX_WATCHLIST_SYMBOLS) return s;
  return {
    ...s,
    lists: s.lists.map((l) => {
      if (l.id === fromId) return { ...l, symbols: l.symbols.filter((x) => x !== sym) };
      if (l.id === toId && !destHas) return { ...l, symbols: [...l.symbols, sym] };
      return l;
    }),
  };
}

/** Add a symbol to the active list; invalid/duplicate/full is a no-op. */
export function addSymbolToActive(
  state: WatchlistsState, symbol: string,
): WatchlistsState {
  const s = normalizeWatchlists(state);
  const sym = cleanWatchSymbol(symbol);
  if (!sym) return s;
  return {
    ...s,
    lists: s.lists.map((l) =>
      l.id === s.activeId && !l.symbols.includes(sym) &&
        l.symbols.length < MAX_WATCHLIST_SYMBOLS
        ? { ...l, symbols: [...l.symbols, sym] } : l),
  };
}

/** Toggle a symbol in the active list (add honours the per-list cap). */
export function toggleSymbolInActive(
  state: WatchlistsState, symbol: string,
): WatchlistsState {
  const s = normalizeWatchlists(state);
  const sym = cleanWatchSymbol(symbol);
  if (!sym) return s;
  if (!activeWatchlistSymbols(s).includes(sym)) return addSymbolToActive(s, sym);
  return {
    ...s,
    lists: s.lists.map((l) =>
      l.id === s.activeId
        ? { ...l, symbols: l.symbols.filter((x) => x !== sym) } : l),
  };
}

/** Replace only the active list's symbols (import/cloud legacy). */
export function replaceActiveWatchlistSymbols(
  state: WatchlistsState, symbols: readonly string[],
): WatchlistsState {
  const s = normalizeWatchlists(state);
  const clean = cleanWatchSymbols([...symbols]);
  return { ...s, lists: s.lists.map((l) =>
    l.id === s.activeId ? { ...l, symbols: clean } : l) };
}

/** Insert into a named list at an index (undo remove); other lists
 *  are never touched. Duplicate/full/unknown is a no-op. */
export function insertSymbolInList(
  state: WatchlistsState, listId: string, symbol: string, index: number,
): WatchlistsState {
  const s = normalizeWatchlists(state);
  const sym = cleanWatchSymbol(symbol);
  if (!sym) return s;
  return { ...s, lists: s.lists.map((l) => {
    if (l.id !== listId || l.symbols.includes(sym) ||
        l.symbols.length >= MAX_WATCHLIST_SYMBOLS) return l;
    const next = [...l.symbols];
    next.splice(Math.max(0, Math.min(index, next.length)), 0, sym);
    return { ...l, symbols: next };
  }) };
}

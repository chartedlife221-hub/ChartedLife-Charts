export interface Candle {
  /** Open time, ms since epoch (UTC). */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /**
   * True once the candle's interval has ended (Binance kline `k.x`, or a
   * REST candle whose close time is in the past). Absent on legacy data;
   * treat absent as not-known-closed. CLATS logic must only consume
   * closed, gap-free candles.
   */
  closed?: boolean;
}

export type Interval =
  | "1m" | "3m" | "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "6h" | "12h" | "1d" | "1w" | "1M";

/** Every timeframe the feed can serve (all Binance-native intervals). */
export const INTERVALS: readonly Interval[] = [
  "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d", "1w", "1M",
];
export const isInterval = (v: unknown): v is Interval =>
  typeof v === "string" && (INTERVALS as readonly string[]).includes(v);

/** How price is drawn. Anchors/CLATS always use real candles. */
export type ChartType = "candles" | "line" | "area" | "bars" | "heikin" | "renko" | "baseline";
export const CHART_TYPES: readonly ChartType[] = ["candles", "line", "area", "bars", "heikin", "renko", "baseline"];
export const validateChartType = (v: unknown): ChartType =>
  typeof v === "string" && (CHART_TYPES as readonly string[]).includes(v)
    ? (v as ChartType) : "candles";

export const INTERVAL_MS: Record<Interval, number> = {
  "1m": 60_000,
  "3m": 180_000,
  "5m": 300_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1h": 3_600_000,
  "2h": 7_200_000,
  "4h": 14_400_000,
  "6h": 21_600_000,
  "12h": 43_200_000,
  "1d": 86_400_000,
  "1w": 604_800_000,
  // Monthly candles are calendar months (28-31d); 30d is the spacing
  // approximation for index math only — candle times stay exact.
  "1M": 2_592_000_000,
};

/** A point anchored to market coordinates, never to pixels. */
export interface Anchor {
  time: number;
  price: number;
}

export type DrawingKind =
  | "trendline" | "hline" | "vline" | "rectangle" | "fib" | "text"
  | "ellipse" | "triangle" | "arrow" | "channel"
  | "longposition" | "shortposition"
  | "ray" | "extended" | "fibext" | "measure" | "arc"
  | "pitchfork" | "fibchannel";

export type LineStyle = "solid" | "dashed" | "dotted";
/** System font stacks only ($0, no webfont); Arabic falls back in each. */
export type TextFont = "sans" | "serif" | "mono";
export type LabelPos = "left" | "center" | "right";
export const TEXT_SIZE_MIN = 11;
export const TEXT_SIZE_MAX = 36;
export const clampTextSize = (v: number): number =>
  Number.isFinite(v) ? Math.max(TEXT_SIZE_MIN, Math.min(TEXT_SIZE_MAX, Math.round(v))) : 14;
export function textFontString(size: number | undefined, font: TextFont | undefined, bold: boolean | undefined): string {
  const px = clampTextSize(size ?? 14);
  const family = font === "serif"
    ? "Georgia, 'Times New Roman', 'Noto Naskh Arabic', serif"
    : font === "mono"
      ? "ui-monospace, Menlo, Consolas, monospace"
      : "system-ui, -apple-system, 'Segoe UI', 'Noto Sans Arabic', sans-serif";
  return `${bold ? "700 " : ""}${px}px ${family}`;
}

/** Cursor plus every drawing kind the user can arm. */
export type Tool = "cursor" | DrawingKind;

/**
 * Tool-button tap semantics: tapping the active drawing tool again
 * deselects it back to Cursor; tapping Cursor always cancels to
 * Cursor; tapping any other tool switches directly to it.
 */
export function nextToolSelection(current: Tool, tapped: Tool): Tool {
  if (tapped === "cursor" || tapped === current) return "cursor";
  return tapped;
}

/** Per-drawing style. Optional fields keep pre-v0.3 saved drawings loading. */
export interface FibLevelSetting { level: number; color: string; visible: boolean }
export interface FibSettings {
  levels: FibLevelSetting[];
  showLabels: boolean;
  /** Extend level lines to the right edge of the chart. */
  extend: boolean;
}
/** Distinct colour per level — never one colour for the whole Fib. */
export const DEFAULT_FIB_LEVELS: FibLevelSetting[] = [
  { level: 0, color: "#ef5350", visible: true },
  { level: 0.236, color: "#ff9800", visible: true },
  { level: 0.382, color: "#f0b90b", visible: true },
  { level: 0.5, color: "#26a69a", visible: true },
  { level: 0.618, color: "#42a5f5", visible: true },
  { level: 0.786, color: "#ab47bc", visible: true },
  { level: 1, color: "#ffffff", visible: true },
  { level: 1.272, color: "#5aa7e8", visible: false },
  { level: 1.618, color: "#e8c877", visible: false },
];
export const DEFAULT_FIB_SETTINGS: FibSettings = {
  levels: DEFAULT_FIB_LEVELS.map((l) => ({ ...l })), showLabels: true, extend: false,
};
export function cloneFibSettings(f?: FibSettings): FibSettings {
  const src = f ?? DEFAULT_FIB_SETTINGS;
  return { showLabels: src.showLabels, extend: src.extend, levels: src.levels.map((l) => ({ ...l })) };
}

export interface DrawingStyle {
  color: string;
  width: 1 | 2 | 3;
  lineStyle: LineStyle;
  /** Shape/channel background fill colour; absent = border colour. */
  fillColor?: string;
  /** Fill opacity 0..0.6; absent = 0.14. 0 = no background. */
  fillOpacity?: number;
  /** Fibonacci level settings; absent = defaults. */
  fib?: FibSettings;
  /** Text/label size px 11..36; absent = 14. */
  textSize?: number;
  textFont?: TextFont;
  textBold?: boolean;
  labelPos?: LabelPos;
}

export const DEFAULT_DRAWING_STYLE: DrawingStyle = {
  color: "#f0b90b",
  width: 2,
  lineStyle: "solid",
};

export interface Drawing {
  id: string;
  kind: DrawingKind;
  a: Anchor;
  /** Second anchor; for hline/text this mirrors `a`. */
  b: Anchor;
  text?: string;
  color: string;
  width?: 1 | 2 | 3;
  lineStyle?: LineStyle;
  fillColor?: string;
  fillOpacity?: number;
  fib?: FibSettings;
  /** Label text style (text kind + label on any tool). Additive. */
  textSize?: number;
  textFont?: TextFont;
  textBold?: boolean;
  labelPos?: LabelPos;
  /** Channel: point on the parallel line (offset handle).
   *  Position kinds: stop anchor (a = entry, b = target, c = stop;
   *  c.time mirrors a.time, only c.price is meaningful).
   *  Fibext: retracement point (a->b swing projected from c).
   *  Arc: quadratic Bézier control point (a/b are the endpoints).
   *  Pitchfork: a = pivot, b/c = the two swing points the median
   *  line bisects. Fib channel: a->b = base trend line, c = point
   *  on the parallel (level-1) line defining channel width. */
  c?: Anchor;
  /**
   * Who made it. Absent means "user". CLATS marks ("clats") are computed
   * from candles on the fly and never saved with the user's drawings.
   */
  source?: DrawingSource;
  /** Locked drawings can be selected but not moved or reshaped. */
  locked?: boolean;
  /** Hidden drawings are not rendered or picked; recover via Tools list. */
  hidden?: boolean;
  /** Rectangle/trendline: keep drawing to the right edge of the chart. */
  extendRight?: boolean;
  /** Hline only; absent = "both" (legacy full-width line). */
  hlineExtent?: HlineExtent;
}

export type DrawingSource = "user" | "clats";

/** Hline extent: full both ways (default), extend one way from the
 * anchor, or a short segment between two time anchors. */
export type HlineExtent = "both" | "left" | "right" | "segment";

/** Resolve a drawing's effective style, defaulting legacy drawings. */
export function drawingStyle(d: Drawing): DrawingStyle {
  return {
    color: d.color || DEFAULT_DRAWING_STYLE.color,
    width: d.width ?? DEFAULT_DRAWING_STYLE.width,
    lineStyle: d.lineStyle ?? DEFAULT_DRAWING_STYLE.lineStyle,
    ...(d.fillColor ? { fillColor: d.fillColor } : {}),
    ...(d.fillOpacity !== undefined ? { fillOpacity: d.fillOpacity } : {}),
    ...(d.fib ? { fib: cloneFibSettings(d.fib) } : {}),
    ...(d.textSize !== undefined ? { textSize: clampTextSize(d.textSize) } : {}),
    ...(d.textFont ? { textFont: d.textFont } : {}),
    ...(d.textBold !== undefined ? { textBold: d.textBold } : {}),
    ...(d.labelPos ? { labelPos: d.labelPos } : {}),
  };
}

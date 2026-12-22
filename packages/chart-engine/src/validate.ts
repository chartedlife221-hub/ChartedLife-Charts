import { defaultArcControl, defaultFibChannelThird, defaultPitchforkThird } from "./geometry.js";
import {
  DEFAULT_DRAWING_STYLE, DEFAULT_FIB_LEVELS, cloneFibSettings,
  type Anchor,
  type Drawing,
  type DrawingKind,
  type DrawingStyle, type FibSettings, type LabelPos,
  type HlineExtent, type LineStyle, type TextFont, clampTextSize,
} from "./types.js";

/**
 * Validators for values read back from localStorage. Stored data is
 * untrusted input: it may be corrupt, hand-edited, or from an older
 * app version. Every validator falls back per item/field instead of
 * throwing, so a bad stored value can never blank the app.
 */

const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const MAX_WATCHLIST = 50;
const MAX_DRAWINGS = 500;

const DRAWING_KINDS: ReadonlySet<string> = new Set<DrawingKind>([
  "trendline", "hline", "vline", "rectangle", "fib", "text",
  "ellipse", "triangle", "arrow", "channel", "longposition", "shortposition",
  "ray", "extended", "fibext", "measure", "arc", "pitchfork", "fibchannel",
]);
const LINE_STYLES: ReadonlySet<string> = new Set<LineStyle>([
  "solid", "dashed", "dotted",
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validAnchor(v: unknown): Anchor | null {
  if (!isRecord(v)) return null;
  const { time, price } = v;
  if (typeof time !== "number" || !Number.isFinite(time)) return null;
  if (typeof price !== "number" || !Number.isFinite(price)) return null;
  return { time, price };
}

/**
 * Watchlist: keep valid, de-duplicated symbol strings. A non-array, or
 * a non-empty array with no valid entries, falls back to `fallback`.
 * An empty array is a deliberate empty watchlist and stays empty.
 */
export function validateWatchlist(input: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(input)) return [...fallback];
  if (input.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== "string") continue;
    const sym = item.trim().toUpperCase();
    if (!SYMBOL_RE.test(sym) || seen.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
    if (out.length >= MAX_WATCHLIST) break;
  }
  return out.length > 0 ? out : [...fallback];
}

export function validateFibSettings(input: unknown): FibSettings | undefined {
  if (!isRecord(input) || !Array.isArray(input.levels)) return undefined;
  const known = new Map(DEFAULT_FIB_LEVELS.map((l) => [l.level, l]));
  const levels = DEFAULT_FIB_LEVELS.map((def) => {
    const raw = (input.levels as unknown[]).find(
      (l) => isRecord(l) && typeof l.level === "number" && Math.abs(l.level - def.level) < 1e-9);
    if (!isRecord(raw)) return { ...def };
    return {
      level: def.level,
      color: typeof raw.color === "string" && COLOR_RE.test(raw.color) ? raw.color : def.color,
      visible: typeof raw.visible === "boolean" ? raw.visible : def.visible,
    };
  });
  void known;
  return { levels, showLabels: input.showLabels !== false, extend: input.extend === true };
}
const TEXT_FONTS: ReadonlySet<string> = new Set<TextFont>(["sans", "serif", "mono"]);
const LABEL_POS: ReadonlySet<string> = new Set<LabelPos>(["left", "center", "right"]);
/** Additive text/label style fields; invalid values drop, never throw. */
function validTextStyle(input: Record<string, unknown>):
  { textSize?: number; textFont?: TextFont; textBold?: boolean; labelPos?: LabelPos } {
  const out: ReturnType<typeof validTextStyle> = {};
  if (typeof input.textSize === "number" && Number.isFinite(input.textSize))
    out.textSize = clampTextSize(input.textSize);
  if (typeof input.textFont === "string" && TEXT_FONTS.has(input.textFont))
    out.textFont = input.textFont as TextFont;
  if (typeof input.textBold === "boolean") out.textBold = input.textBold;
  if (typeof input.labelPos === "string" && LABEL_POS.has(input.labelPos))
    out.labelPos = input.labelPos as LabelPos;
  return out;
}
function validFill(input: Record<string, unknown>): { fillColor?: string; fillOpacity?: number } {
  const out: { fillColor?: string; fillOpacity?: number } = {};
  if (typeof input.fillColor === "string" && COLOR_RE.test(input.fillColor)) out.fillColor = input.fillColor;
  if (typeof input.fillOpacity === "number" && Number.isFinite(input.fillOpacity))
    out.fillOpacity = Math.max(0, Math.min(0.6, input.fillOpacity));
  return out;
}

/** Drawing style: each field validated independently against fallback. */
export function validateDrawingStyle(
  input: unknown,
  fallback: DrawingStyle = DEFAULT_DRAWING_STYLE,
): DrawingStyle {
  if (!isRecord(input)) return { ...fallback };
  const color =
    typeof input.color === "string" && COLOR_RE.test(input.color)
      ? input.color
      : fallback.color;
  const width =
    input.width === 1 || input.width === 2 || input.width === 3
      ? input.width
      : fallback.width;
  const lineStyle =
    typeof input.lineStyle === "string" && LINE_STYLES.has(input.lineStyle)
      ? (input.lineStyle as LineStyle)
      : fallback.lineStyle;
  const fib = validateFibSettings(input.fib) ?? (fallback.fib ? cloneFibSettings(fallback.fib) : undefined);
  return { color, width, lineStyle, ...validFill(input), ...validTextStyle(input),
    ...(input.textSize === undefined && fallback.textSize !== undefined ? { textSize: fallback.textSize } : {}),
    ...(input.textFont === undefined && fallback.textFont ? { textFont: fallback.textFont } : {}),
    ...(input.textBold === undefined && fallback.textBold !== undefined ? { textBold: fallback.textBold } : {}),
    ...(input.labelPos === undefined && fallback.labelPos ? { labelPos: fallback.labelPos } : {}),
    ...(input.fillColor === undefined && fallback.fillColor ? { fillColor: fallback.fillColor } : {}),
    ...(input.fillOpacity === undefined && fallback.fillOpacity !== undefined ? { fillOpacity: fallback.fillOpacity } : {}),
    ...(fib ? { fib } : {}) };
}

function validateDrawing(input: unknown): Drawing | null {
  if (!isRecord(input)) return null;
  // Stored drawings are the user's own. CLATS marks are recomputed from
  // candles and never persisted, so a stored "clats" drawing is dropped.
  if (input.source !== undefined && input.source !== "user") return null;
  if (typeof input.id !== "string" || input.id.length === 0) return null;
  if (typeof input.kind !== "string" || !DRAWING_KINDS.has(input.kind)) return null;
  const a = validAnchor(input.a);
  const b = validAnchor(input.b);
  if (!a || !b) return null;
  const style = validateDrawingStyle(input);
  const drawing: Drawing = {
    id: input.id,
    kind: input.kind as DrawingKind,
    a,
    b,
    color: style.color,
    width: style.width,
    lineStyle: style.lineStyle,
  };
  if (typeof input.text === "string") drawing.text = input.text.slice(0, 500);
  const c = validAnchor(input.c);
  if (c) drawing.c = c;
  if ((drawing.kind === "longposition" || drawing.kind === "shortposition") && !drawing.c) {
    // Position without a stop anchor (older/hand-edited data): derive
    // the default stop instead of dropping the user's drawing.
    const dist = Math.abs(b.price - a.price) / 2 || Math.abs(a.price) * 0.005 || 1;
    drawing.c = { time: a.time, price: drawing.kind === "shortposition" ? a.price + dist : a.price - dist };
  }
  if (input.extendRight === true) drawing.extendRight = true;
  if (drawing.kind === "hline" && typeof input.hlineExtent === "string" &&
      ["both", "left", "right", "segment"].includes(input.hlineExtent)) {
    drawing.hlineExtent = input.hlineExtent as HlineExtent;
    if (drawing.hlineExtent === "segment") {
      // Segment endpoints share one price; order them by time.
      const [lo, hi] = a.time <= b.time ? [a, b] : [b, a];
      drawing.a = { time: lo.time, price: a.price };
      drawing.b = { time: hi.time, price: a.price };
    }
  }
  if (input.locked === true) drawing.locked = true;
  if (input.hidden === true) drawing.hidden = true;
  Object.assign(drawing, validFill(input), validTextStyle(input));
  const fib = validateFibSettings(input.fib);
  if (fib) drawing.fib = fib;
  // Drop invisible zero-size two-point drawings left by the old
  // tap-to-place bug; one-point kinds legitimately have a == b.
  if (drawing.kind === "fibext" && !drawing.c) drawing.c = { ...b };
  // Arc without a control point (older/hand-edited data): derive the
  // default midpoint-offset control instead of dropping the drawing.
  if (drawing.kind === "arc" && !drawing.c) drawing.c = defaultArcControl(a, b);
  // 3-anchor kinds without c (hand-edited/older data): derive the
  // default third anchor instead of dropping the user's drawing.
  if (drawing.kind === "pitchfork" && !drawing.c) drawing.c = defaultPitchforkThird(a, b);
  if (drawing.kind === "fibchannel" && !drawing.c) drawing.c = defaultFibChannelThird(a, b);
  const twoPoint = ["trendline","rectangle","fib","ellipse","triangle","arrow","channel","longposition","shortposition","ray","extended","fibext","measure","arc","pitchfork","fibchannel"].includes(drawing.kind);
  if (twoPoint && a.time === b.time && a.price === b.price) return null;
  return drawing;
}

/**
 * Drawings: keep each individually valid drawing, drop the rest.
 * Non-array input yields an empty list. Duplicate ids keep the first.
 */
export function validateDrawings(input: unknown): Drawing[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: Drawing[] = [];
  for (const item of input) {
    const d = validateDrawing(item);
    if (!d || seen.has(d.id)) continue;
    seen.add(d.id);
    out.push(d);
    if (out.length >= MAX_DRAWINGS) break;
  }
  return out;
}

/** Merge drawing buckets (symbol bucket + legacy per-timeframe
 * buckets) into one list, first id wins. Drawings are anchored by
 * time+price, so one symbol bucket serves every timeframe. */
export function mergeDrawingBuckets(buckets: unknown[]): Drawing[] {
  const seen = new Set<string>();
  const out: Drawing[] = [];
  for (const b of buckets) for (const d of validateDrawings(b)) {
    if (seen.has(d.id)) continue;
    seen.add(d.id); out.push(d);
    if (out.length >= MAX_DRAWINGS) return out;
  }
  return out;
}

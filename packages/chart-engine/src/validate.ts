import {
  DEFAULT_DRAWING_STYLE,
  type Anchor,
  type Drawing,
  type DrawingKind,
  type DrawingStyle,
  type LineStyle,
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
  "ellipse", "triangle", "arrow", "channel",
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
  return { color, width, lineStyle };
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
  if (input.extendRight === true) drawing.extendRight = true;
  if (input.locked === true) drawing.locked = true;
  if (input.hidden === true) drawing.hidden = true;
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

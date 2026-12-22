import { INDICATOR_CATALOG, type IndicatorKind } from "./indicators.js";
import { isInterval, type Interval, type Tool } from "./types.js";

/**
 * Favourites (v0.18.0): starred tools/timeframes/indicators, persisted
 * locally and synced additively under settings.favourites. Older
 * clients ignore the field; validation drops anything unknown so a
 * corrupt/newer value can never break the panels.
 */
export interface Favourites {
  tools: Tool[];
  intervals: Interval[];
  indicators: IndicatorKind[];
}

export const EMPTY_FAVOURITES: Favourites = { tools: [], intervals: [], indicators: [] };

const TOOLS: readonly string[] = [
  "cursor", "trendline", "hline", "vline", "rectangle", "fib", "text",
  "ellipse", "triangle", "arrow", "channel", "longposition", "shortposition",
  "ray", "extended", "fibext", "measure", "arc", "pitchfork", "fibchannel",
];

function pick<T extends string>(value: unknown, known: readonly string[], max: number): T[] {
  if (!Array.isArray(value)) return [];
  const out: T[] = [];
  for (const v of value) {
    if (typeof v === "string" && known.includes(v) && !out.includes(v as T)) {
      out.push(v as T);
      if (out.length >= max) break;
    }
  }
  return out;
}

export function validateFavourites(value: unknown): Favourites {
  if (!value || typeof value !== "object") return { ...EMPTY_FAVOURITES };
  const v = value as Record<string, unknown>;
  return {
    tools: pick<Tool>(v.tools, TOOLS, TOOLS.length),
    intervals: (Array.isArray(v.intervals) ? v.intervals.filter(isInterval) : [])
      .filter((x, i, a) => a.indexOf(x) === i).slice(0, 13),
    indicators: pick<IndicatorKind>(
      v.indicators, INDICATOR_CATALOG.map((e) => e.kind), INDICATOR_CATALOG.length),
  };
}

/** Toggle one favourite, preserving order (new stars go last). */
export function toggleFavourite<T extends string>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

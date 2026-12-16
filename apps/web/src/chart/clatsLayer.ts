import type { Drawing, LineStyle } from "@chartedlife/chart-engine";
import type { ClatsMark } from "@chartedlife/clats-core";

/** A drawing on the CLATS layer. `faded` marks a broken zone on its way out. */
export type LayerDrawing = Drawing & { faded?: boolean };

const DEMAND = "#26a69a";
const SUPPLY = "#ef5350";
const NEUTRAL = "#b9c6d6";
const LIQUIDITY = "#e8c877";
const CHANNEL = "#5b9cf6";

export const CLATS_ID_PREFIX = "clats:";

function colorFor(m: ClatsMark): string {
  if (m.type === "LIQUIDITY") return LIQUIDITY;
  if (m.type === "CHANNEL") return CHANNEL;
  if (m.side === "demand") return DEMAND;
  if (m.side === "supply") return SUPPLY;
  return NEUTRAL;
}

function lineFor(m: ClatsMark): LineStyle {
  if (m.type === "LIQUIDITY") return "dotted";
  if (m.type === "FVG" || m.type === "BOS" || m.type === "CHOCH") return "dashed";
  return "solid";
}

const KIND = { rectangle: "rectangle", segment: "trendline", hline: "hline", channel: "channel" } as const;

/** CLATS marks as locked drawings on their own layer (never saved). */
export function marksToDrawings(marks: readonly ClatsMark[]): LayerDrawing[] {
  return marks.map((m) => {
    const d: LayerDrawing = {
      id: CLATS_ID_PREFIX + m.id,
      kind: KIND[m.shape],
      a: m.a,
      b: m.shape === "hline" ? m.a : m.b,
      color: colorFor(m),
      width: m.strength,
      lineStyle: lineFor(m),
      text: m.label,
      source: "clats",
      locked: true,
    };
    if (m.c) d.c = m.c;
    if (m.extendRight) d.extendRight = true;
    if (m.status === "broken" && m.type !== "BOS" && m.type !== "CHOCH") d.faded = true;
    return d;
  });
}

/** An editable copy of a CLATS mark for the user's own drawings. */
export function copyAsUserDrawing(d: Drawing): Drawing {
  const copy: Drawing = {
    id: crypto.randomUUID(),
    kind: d.kind,
    a: d.a,
    b: d.b,
    color: d.color,
    ...(d.width ? { width: d.width } : {}),
    ...(d.lineStyle ? { lineStyle: d.lineStyle } : {}),
    ...(d.text ? { text: d.text } : {}),
  };
  if (d.c) copy.c = d.c;
  if (d.extendRight) copy.extendRight = true;
  return copy;
}

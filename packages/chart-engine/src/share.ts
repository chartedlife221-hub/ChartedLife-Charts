/**
 * Share chart: link encoding + image footer text (pure logic).
 *
 * A share link carries view settings only — symbol, timeframe, CLATS
 * on/off. Never drawings, watchlist, alerts, or account data. The hash
 * form (#s=BTCUSDT&tf=15m&clats=1) must coexist with the legal hashes
 * (#privacy/#terms) and Supabase auth redirect hashes (#access_token=…):
 * anything that is not a well-formed share hash decodes to null and is
 * left entirely alone by the caller.
 */
import type { Interval } from "./types.js";

export interface ShareView {
  symbol: string;
  interval: Interval;
  clats: boolean;
  /** v0.24 split second pane (view only, same honesty rules). */
  symbol2?: string;
  interval2?: Interval;
  /** Layout name only — never layout contents/account data. */
  layoutName?: string;
}

import { INTERVALS } from "./types.js";
// Binance-style pair or a short builtin like DXY. Uppercase alphanumerics
// only, so a share hash can never smuggle markup or extra params.
const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;

export function encodeShareHash(view: ShareView): string {
  const params = new URLSearchParams({
    s: view.symbol.toUpperCase(),
    tf: view.interval,
    clats: view.clats ? "1" : "0",
  });
  if (view.symbol2 && SYMBOL_RE.test(view.symbol2.toUpperCase())) {
    params.set("s2", view.symbol2.toUpperCase());
    if (view.interval2) params.set("tf2", view.interval2);
  }
  if (view.layoutName?.trim()) params.set("layout", view.layoutName.trim().slice(0, 40));
  return `#${params.toString()}`;
}

/**
 * Decode a location hash into a share view, or null when the hash is not
 * a share hash (legal, auth, empty, or invalid). Invalid symbol/timeframe
 * values fall back per-field when the caller supplies defaults; without
 * defaults an invalid field makes the whole hash null.
 */
export function decodeShareHash(
  hash: string,
  defaults?: Partial<ShareView>,
): ShareView | null {
  if (!hash.startsWith("#") || hash.length < 2) return null;
  const body = hash.slice(1);
  // Legal and auth hashes are not share hashes: leave them alone.
  if (body === "privacy" || body === "terms") return null;
  if (body.includes("access_token") || body.includes("refresh_token")) return null;
  const params = new URLSearchParams(body);
  if (!params.has("s") && !params.has("tf") && !params.has("clats") && !params.has("s2")) return null;

  const rawSymbol = (params.get("s") ?? "").toUpperCase();
  const symbol = SYMBOL_RE.test(rawSymbol) ? rawSymbol : defaults?.symbol;
  if (!symbol) return null;

  const rawTf = params.get("tf") ?? "";
  const interval = ((INTERVALS as readonly string[]).includes(rawTf) ? rawTf : defaults?.interval) as
    | Interval
    | undefined;
  if (!interval) return null;

  const rawClats = params.get("clats");
  const clats = rawClats === "1" ? true : rawClats === "0" ? false : (defaults?.clats ?? false);

  const raw2 = (params.get("s2") ?? "").toUpperCase();
  const symbol2 = SYMBOL_RE.test(raw2) ? raw2 : undefined;
  const rawTf2 = params.get("tf2") ?? "";
  const interval2 = symbol2 && (INTERVALS as readonly string[]).includes(rawTf2)
    ? (rawTf2 as Interval) : undefined;
  const layoutName = (params.get("layout") ?? "").trim().slice(0, 40) || undefined;
  return {
    symbol, interval, clats,
    ...(symbol2 ? { symbol2 } : {}),
    ...(interval2 ? { interval2 } : {}),
    ...(layoutName ? { layoutName } : {}),
  };
}

export interface ShareFooterInput {
  /** Display label, e.g. "BTC / USDT" or "GOLD (XAUUSDT perp)". */
  symbolLabel: string;
  symbol: string;
  interval: Interval;
  /** Price shown on the chart at capture (replay close in replay). */
  price: number | null;
  /** Capture wall-clock time (ms epoch). */
  capturedAt: number;
  /** Bar Replay active: stamp REPLAY + bar date, never pass off as live. */
  replay?: { barTime: number } | null;
  /** Active layout name, stamped when sharing from a saved layout. */
  layoutName?: string;
  siteUrl: string;
}

const fmtPrice = (v: number) =>
  v.toLocaleString(undefined, {
    maximumFractionDigits: v < 1 ? 6 : v < 100 ? 4 : 2,
  });

const fmtTime = (t: number) =>
  new Date(t).toLocaleString([], {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });

/**
 * Footer strip lines for the share image. Honesty locks: replay captures
 * are stamped REPLAY with the bar date; GOLD keeps its perpetual label;
 * no buy/sell or signal language anywhere.
 */
export function shareFooterLines(input: ShareFooterInput): string[] {
  const price = input.price !== null && Number.isFinite(input.price)
    ? ` · ${fmtPrice(input.price)}`
    : "";
  const lines = [
    `${input.symbolLabel} · ${input.interval}${price}`,
  ];
  if (input.replay) {
    lines.push(`▶ REPLAY · bar ${fmtTime(input.replay.barTime)} · captured ${fmtTime(input.capturedAt)}`);
  } else {
    lines.push(`Captured ${fmtTime(input.capturedAt)}`);
  }
  if (input.symbol.toUpperCase() === "XAUUSDT") {
    lines.push("Binance XAUUSDT perpetual — not spot XAUUSD");
  } else if (input.symbol.toUpperCase() === "PAXGUSDT") {
    lines.push("PAXG token — not spot XAUUSD");
  } else if (input.symbol.toUpperCase() === "XAUTUSDT") {
    lines.push("XAUT token — not spot XAUUSD");
  }
  if (input.layoutName?.trim()) lines.push(`Layout: ${input.layoutName.trim().slice(0, 40)}`);
  lines.push("ChartedLife Charts — free drawings, alerts & replay");
  lines.push(input.siteUrl);
  return lines;
}

/** File name for the share PNG, e.g. chartedlife-BTCUSDT-15m.png */
export function shareImageFileName(view: ShareView, replay: boolean): string {
  const safe = view.symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `chartedlife-${safe}-${view.interval}${replay ? "-replay" : ""}.png`;
}

/** How the share image can leave the browser on this device. */
export type ShareImageMode = "share" | "download";

/**
 * Capability decision for the share-image button, pure so it is
 * testable without a browser. The OS share sheet is only promised
 * when navigator.share exists AND canShare confirms file sharing
 * (some in-app browsers expose share but reject files, or expose
 * neither — those download the PNG instead, and the button must
 * say so rather than promising a sheet that never opens).
 */
export function shareImageMode(cap: {
  hasShare: boolean;
  canShareFiles: boolean | null;
}): ShareImageMode {
  return cap.hasShare && cap.canShareFiles === true ? "share" : "download";
}

export function shareImageButtonLabel(mode: ShareImageMode): string {
  return mode === "share" ? "Share image (PNG)" : "Download image (PNG)";
}

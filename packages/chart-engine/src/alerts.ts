/**
 * Free price alerts: pure model + crossing evaluation.
 *
 * Honest scope: alerts are evaluated in the browser from live ticks
 * while ChartedLife Charts is open. There is no server/push at $0,
 * and the UI copy says so plainly.
 */

/** above/below: cross level that way. touch/cross: either direction
 *  (touch = from a drawing line). pct: move pct% from creation price
 *  (price holds the reference, pct the signed threshold).
 *  trendline: price touches the (moving) trendline value at now —
 *  follows the line, unlike the old static snapshot touch alert.
 *  rsi: RSI(period) crosses rsiThreshold in rsiDirection; evaluated
 *  only while that symbol's chart is open (tab-open, like all alerts). */
export type AlertCondition = "above" | "below" | "touch" | "cross" | "pct" | "trendline" | "rsi";

export interface TrendlineAlertRef {
  /** Drawing id it was created from (informational; anchors are copied
   *  so deleting/moving the drawing later does not silently retarget). */
  drawingId?: string;
  a: { time: number; price: number };
  b: { time: number; price: number };
}
export type AlertState = "active" | "paused" | "triggered";

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: AlertCondition;
  price: number;
  note?: string;
  state: AlertState;
  createdAt: number;
  triggeredAt?: number;
  triggerPrice?: number;
  /** Set when created from a horizontal-line drawing (price snapshot). */
  fromDrawing?: boolean;
  /** pct only: signed percent move from `price` that fires the alert. */
  pct?: number;
  /** Repeat: stays active after firing, needs a fresh cross to re-fire. */
  repeat?: boolean;
  /** Optional expiry (ms epoch): pauses itself, never fires after. */
  expiresAt?: number;
  /** True when paused by expiry (vs user pause). */
  expired?: boolean;
  /** trendline only: copied anchors; price holds last known line value. */
  trendline?: TrendlineAlertRef;
  /** rsi only: RSI period (default 14), threshold 1..99, direction. */
  rsiPeriod?: number;
  rsiThreshold?: number;
  rsiDirection?: "above" | "below";
}

/** Trendline value at a time: linear in time, extrapolated past both
 *  anchors (a drawn line keeps its slope into the future). Null only
 *  for a vertical/degenerate line. */
export function trendlineValueAt(
  a: { time: number; price: number }, b: { time: number; price: number }, time: number,
): number | null {
  if (!Number.isFinite(a.time) || !Number.isFinite(b.time) ||
      !Number.isFinite(a.price) || !Number.isFinite(b.price) || b.time === a.time) return null;
  return a.price + ((b.price - a.price) * (time - a.time)) / (b.time - a.time);
}

/** Level an alert fires at (pct resolves against its reference price). */
/** Quick alert-from-row target: ±pct from current price, never the
 *  current price itself (an instant cross fires within seconds). */
export function quickAlertTarget(price: number, pct: number): number {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(pct)) return NaN;
  return price * (1 + pct / 100);
}

export function alertLevel(a: Pick<PriceAlert, "condition" | "price" | "pct">): number {
  return a.condition === "pct" && a.pct ? a.price * (1 + a.pct / 100) : a.price;
}

/** Sanity bound against corrupt/hostile storage, not a product cap. */
export const MAX_ALERTS = 500;

const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function finitePositive(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/**
 * Stored/synced alerts are untrusted (corrupt, hand-edited, older or
 * newer clients): validate per item, drop what cannot be trusted.
 */
export function validateAlerts(input: unknown): PriceAlert[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: PriceAlert[] = [];
  for (const item of input) {
    if (!isRecord(item)) continue;
    const { id, symbol, condition, price, note, state, createdAt } = item;
    if (typeof id !== "string" || id.length === 0 || id.length > 80 || seen.has(id)) continue;
    if (typeof symbol !== "string" || !SYMBOL_RE.test(symbol)) continue;
    if (condition !== "above" && condition !== "below" && condition !== "touch" &&
        condition !== "cross" && condition !== "pct" &&
        condition !== "trendline" && condition !== "rsi") continue;
    if (condition === "trendline") {
      const tl = isRecord(item.trendline) ? item.trendline : null;
      const okAnchor = (v: unknown): v is { time: number; price: number } =>
        isRecord(v) && typeof v.time === "number" && Number.isFinite(v.time) &&
        finitePositive(v.price);
      if (!tl || !okAnchor(tl.a) || !okAnchor(tl.b) || tl.a.time === tl.b.time) continue;
    }
    if (condition === "rsi" &&
        !(typeof item.rsiThreshold === "number" && Number.isFinite(item.rsiThreshold) &&
          item.rsiThreshold > 0 && item.rsiThreshold < 100)) continue;
    if (condition === "pct" &&
        !(typeof item.pct === "number" && Number.isFinite(item.pct) &&
          item.pct !== 0 && item.pct > -100 && item.pct <= 1000)) continue;
    if (!finitePositive(price)) continue;
    if (state !== "active" && state !== "paused" && state !== "triggered") continue;
    seen.add(id);
    const alert: PriceAlert = {
      id,
      symbol,
      condition,
      price,
      state,
      createdAt: finitePositive(createdAt) ? createdAt : 0,
    };
    if (typeof note === "string" && note.trim()) alert.note = note.trim().slice(0, 120);
    if (finitePositive(item.triggeredAt)) alert.triggeredAt = item.triggeredAt;
    if (finitePositive(item.triggerPrice)) alert.triggerPrice = item.triggerPrice;
    if (item.fromDrawing === true) alert.fromDrawing = true;
    if (condition === "pct") alert.pct = item.pct as number;
    if (item.repeat === true) alert.repeat = true;
    if (finitePositive(item.expiresAt)) alert.expiresAt = item.expiresAt;
    if (item.expired === true) alert.expired = true;
    if (condition === "trendline" && isRecord(item.trendline)) {
      const tl = item.trendline;
      const a = tl.a as { time: number; price: number };
      const b = tl.b as { time: number; price: number };
      alert.trendline = {
        a: { time: a.time, price: a.price }, b: { time: b.time, price: b.price },
        ...(typeof tl.drawingId === "string" && tl.drawingId.length <= 80
          ? { drawingId: tl.drawingId } : {}),
      };
      alert.fromDrawing = true;
    }
    if (condition === "rsi") {
      alert.rsiThreshold = item.rsiThreshold as number;
      alert.rsiPeriod = typeof item.rsiPeriod === "number" && Number.isFinite(item.rsiPeriod)
        ? Math.max(2, Math.min(100, Math.round(item.rsiPeriod))) : 14;
      alert.rsiDirection = item.rsiDirection === "below" ? "below" : "above";
    }
    out.push(alert);
    if (out.length >= MAX_ALERTS) break;
  }
  return out;
}

/**
 * Did price cross the alert level between prev and now?
 * Landing exactly on the level counts as crossing.
 * - above: was below the level, now at/above it
 * - below: was above the level, now at/below it
 * - touch: crossed the level in either direction (drawing-line alerts)
 * Starting exactly on the level is not a fresh cross.
 */
export function crossed(condition: AlertCondition, level: number, prev: number, now: number): boolean {
  if (!Number.isFinite(prev) || !Number.isFinite(now)) return false;
  switch (condition) {
    case "above":
      return prev < level && now >= level;
    case "below":
      return prev > level && now <= level;
    case "touch":
    case "cross":
      return (prev < level && now >= level) || (prev > level && now <= level);
    case "pct":
      // Direction comes from the sign of pct, handled by caller via
      // alertLevel + crossedDirection; bare pct here means either way.
      return (prev < level && now >= level) || (prev > level && now <= level);
    case "trendline":
    case "rsi":
      // Evaluated against a moving/computed value in evaluateAlerts;
      // as a bare level cross it is either-direction.
      return (prev < level && now >= level) || (prev > level && now <= level);
  }
}

export interface AlertEvaluation {
  /** Alerts after evaluation (new array only when something triggered). */
  alerts: PriceAlert[];
  /** Alerts that fired on this tick batch, with trigger fields set. */
  triggered: PriceAlert[];
  /** Updated per-alert last-seen prices to feed the next evaluation. */
  prevPrices: Map<string, number>;
}

/**
 * Evaluate active alerts against the latest price per symbol.
 *
 * `prevPrices` is keyed by alert id (not symbol) so re-arming or
 * resuming one alert can reset only its baseline. An alert with no
 * baseline yet (just created, re-armed, resumed, or first tick after
 * load) records the current price without firing — an alert created
 * already past its level fires only on a real later cross, never
 * instantly. Paused/triggered alerts are left untouched and their
 * baselines are dropped so resume/re-arm starts fresh.
 */
export interface AlertExtraValues {
  /** Current RSI value per alert id (only for the open symbol's chart). */
  rsiByAlertId?: Readonly<Record<string, number | undefined>>;
}

export function evaluateAlerts(
  alerts: readonly PriceAlert[],
  priceBySymbol: Readonly<Record<string, number | undefined>>,
  prevPrices: ReadonlyMap<string, number>,
  now: number,
  extra: AlertExtraValues = {},
): AlertEvaluation {
  const nextPrev = new Map<string, number>();
  const triggered: PriceAlert[] = [];
  let changed = false;
  const next = alerts.map((alert) => {
    if (alert.state !== "active") return alert;
    if (alert.expiresAt !== undefined && now >= alert.expiresAt) {
      changed = true;
      return { ...alert, state: "paused" as const, expired: true };
    }
    const price = priceBySymbol[alert.symbol];
    if (price === undefined || !Number.isFinite(price) || price <= 0) {
      const prev = prevPrices.get(alert.id);
      if (prev !== undefined) nextPrev.set(alert.id, prev);
      return alert;
    }
    const prev = prevPrices.get(alert.id);
    // Trendline: the level moves with time, so the baseline stored is
    // the signed distance price - lineValue; a touch is a sign change
    // (landing exactly on the line counts, starting on it does not).
    if (alert.condition === "trendline" && alert.trendline) {
      const lineNow = trendlineValueAt(alert.trendline.a, alert.trendline.b, now);
      if (lineNow === null || !(lineNow > 0)) {
        if (prev !== undefined) nextPrev.set(alert.id, prev);
        return alert;
      }
      const diff = price - lineNow;
      nextPrev.set(alert.id, diff);
      if (prev === undefined) return alert; // baseline tick, never fires
      const hit = (prev < 0 && diff >= 0) || (prev > 0 && diff <= 0);
      if (!hit) return alert;
      changed = true;
      const fired: PriceAlert = {
        ...alert, price: lineNow,
        state: alert.repeat ? "active" : "triggered",
        triggeredAt: now, triggerPrice: price,
      };
      triggered.push(fired);
      return fired;
    }
    // RSI: value supplied by caller for the open symbol only; absent
    // value keeps the baseline and never fires on another symbol.
    if (alert.condition === "rsi") {
      const rsi = extra.rsiByAlertId?.[alert.id];
      if (rsi === undefined || !Number.isFinite(rsi)) {
        if (prev !== undefined) nextPrev.set(alert.id, prev);
        return alert;
      }
      nextPrev.set(alert.id, rsi);
      if (prev === undefined) return alert; // baseline tick, never fires
      const threshold = alert.rsiThreshold ?? 70;
      const hit = crossed(alert.rsiDirection === "below" ? "below" : "above", threshold, prev, rsi);
      if (!hit) return alert;
      changed = true;
      const fired: PriceAlert = {
        ...alert,
        state: alert.repeat ? "active" : "triggered",
        triggeredAt: now, triggerPrice: price,
      };
      triggered.push(fired);
      return fired;
    }
    nextPrev.set(alert.id, price);
    if (prev === undefined) return alert; // baseline tick, never fires
    const level = alertLevel(alert);
    const hit = alert.condition === "pct"
      ? crossed((alert.pct ?? 0) > 0 ? "above" : "below", level, prev, price)
      : crossed(alert.condition, level, prev, price);
    if (!hit) return alert;
    changed = true;
    const fired: PriceAlert = {
      ...alert,
      // Repeat alerts stay active; baseline is already this tick's
      // price, so they can only re-fire on a genuine fresh cross.
      state: alert.repeat ? "active" : "triggered",
      triggeredAt: now,
      triggerPrice: price,
    };
    triggered.push(fired);
    return fired;
  });
  return { alerts: changed ? next : [...alerts], triggered, prevPrices: nextPrev };
}

/** Re-arm a triggered (or paused) alert back to active, clearing trigger data. */
export function rearmAlert(alert: PriceAlert): PriceAlert {
  const { triggeredAt: _t, triggerPrice: _p, expired: _e, expiresAt: _x, ...rest } = alert;
  return { ...rest, state: "active" };
}

/* ---- Alert line rendering model (v0.27.1 D3.1) ------------------- */
/**
 * What the chart draws for one active alert on the open symbol.
 * Price conditions (above/below/touch/cross/pct) are a dashed line
 * at the resolved level; trendline follows its copied anchors
 * (value at `now` for the axis tag); RSI has no price level — its
 * threshold belongs in the RSI pane, never faked as a price line
 * at the creation reference.
 */
export interface AlertRenderLine {
  id: string;
  condition: AlertCondition;
  kind: "level" | "trendline" | "rsi";
  /** Level for level/trendline (trendline = value at now); NaN for RSI. */
  price: number;
  trendline?: TrendlineAlertRef;
  rsiPeriod?: number;
  rsiThreshold?: number;
  rsiDirection?: "above" | "below";
}

export function alertRenderLines(
  alerts: readonly PriceAlert[], symbol: string, now: number,
): AlertRenderLine[] {
  const out: AlertRenderLine[] = [];
  for (const a of alerts) {
    if (a.symbol !== symbol || a.state !== "active") continue;
    if (a.expiresAt !== undefined && now >= a.expiresAt) continue;
    if (a.condition === "trendline" && a.trendline) {
      const value = trendlineValueAt(a.trendline.a, a.trendline.b, now);
      if (value === null || !(value > 0)) continue;
      out.push({
        id: a.id, condition: a.condition, kind: "trendline",
        price: value, trendline: a.trendline,
      });
    } else if (a.condition === "rsi") {
      if (a.rsiThreshold === undefined) continue;
      out.push({
        id: a.id, condition: a.condition, kind: "rsi", price: NaN,
        rsiPeriod: a.rsiPeriod ?? 14, rsiThreshold: a.rsiThreshold,
        rsiDirection: a.rsiDirection ?? "above",
      });
    } else {
      const level = alertLevel(a);
      if (!Number.isFinite(level) || level <= 0) continue;
      out.push({ id: a.id, condition: a.condition, kind: "level", price: level });
    }
  }
  return out;
}

/** Where a level sits vs the visible price range. Off-plot alerts
 *  get an honest edge indicator instead of a clamped fake line. */
export function alertLevelVisibility(
  price: number, min: number, max: number,
): "on" | "above" | "below" {
  if (price > max) return "above";
  if (price < min) return "below";
  return "on";
}

/**
 * Axis-tag tops for alert/selected-line tags: centred on their
 * exact line y where possible, shifted only to avoid the reserved
 * live-chip stack and each other (min 22px separation). The line
 * itself never moves — only its tag yields.
 */
export function alertTagTops(
  ys: readonly number[], priceH: number,
  reserved: { top: number; bottom: number } | null, tagH = 20,
): number[] {
  const minGap = tagH + 2;
  const clampTop = (y: number) =>
    Math.max(0, Math.min(Math.max(0, priceH - tagH), y - tagH / 2));
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const tops = new Array<number>(ys.length).fill(0);
  let cursor = -Infinity;
  for (const { y, i } of order) {
    let top = Math.max(clampTop(y), cursor);
    if (reserved && top < reserved.bottom && top + tagH > reserved.top) {
      // Prefer below the live stack; above only if below overflows.
      top = reserved.bottom + 2;
      if (top + tagH > priceH) top = reserved.top - minGap;
      top = Math.max(top, cursor);
    }
    top = Math.min(top, Math.max(0, priceH - tagH));
    tops[i] = top;
    cursor = top + minGap;
  }
  return tops;
}

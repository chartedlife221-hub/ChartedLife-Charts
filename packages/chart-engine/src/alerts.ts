/**
 * Free price alerts: pure model + crossing evaluation.
 *
 * Honest scope: alerts are evaluated in the browser from live ticks
 * while ChartedLife Charts is open. There is no server/push at $0,
 * and the UI copy says so plainly.
 */

/** above/below: cross level that way. touch/cross: either direction
 *  (touch = from a drawing line). pct: move pct% from creation price
 *  (price holds the reference, pct the signed threshold). */
export type AlertCondition = "above" | "below" | "touch" | "cross" | "pct";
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
}

/** Level an alert fires at (pct resolves against its reference price). */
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
        condition !== "cross" && condition !== "pct") continue;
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
export function evaluateAlerts(
  alerts: readonly PriceAlert[],
  priceBySymbol: Readonly<Record<string, number | undefined>>,
  prevPrices: ReadonlyMap<string, number>,
  now: number,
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
    nextPrev.set(alert.id, price);
    const prev = prevPrices.get(alert.id);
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

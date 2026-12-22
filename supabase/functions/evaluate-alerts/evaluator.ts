/**
 * Pure server-alert evaluator (Deno/Edge + unit-testable logic).
 * Crossing only; first observation arms and never fires.
 */
export interface ServerAlert {
  id: string;
  user_id: string;
  symbol: string;
  condition: "above" | "below";
  threshold: number;
  status: string;
  last_price: number | null;
  expires_at: string;
}

export interface TriggerEvent {
  alertId: string;
  userId: string;
  symbol: string;
  condition: "above" | "below";
  threshold: number;
  price: number;
  dedupeKey: string;
}

export const CAPS = {
  maxActivePerUser: 10,
  maxPushPerUserPerDay: 20,
  alertMaxAgeDays: 30,
} as const;

export function evaluateServerAlerts(
  alerts: ServerAlert[],
  prices: Record<string, number>,
  now = Date.now(),
): { triggered: TriggerEvent[]; expiredIds: string[]; priceUpdates: { id: string; last_price: number }[] } {
  const triggered: TriggerEvent[] = [];
  const expiredIds: string[] = [];
  const priceUpdates: { id: string; last_price: number }[] = [];
  for (const a of alerts) {
    if (a.status !== "active") continue;
    if (now >= Date.parse(a.expires_at)) { expiredIds.push(a.id); continue; }
    const price = prices[a.symbol];
    if (typeof price !== "number" || !Number.isFinite(price)) continue;
    priceUpdates.push({ id: a.id, last_price: price });
    const prev = a.last_price;
    if (typeof prev !== "number") continue; // arm first
    const crossed = a.condition === "above"
      ? prev < a.threshold && price >= a.threshold
      : prev > a.threshold && price <= a.threshold;
    if (crossed) {
      triggered.push({
        alertId: a.id, userId: a.user_id, symbol: a.symbol,
        condition: a.condition, threshold: a.threshold, price,
        dedupeKey: `${a.id}:${a.threshold}:${a.condition}`,
      });
    }
  }
  return { triggered, expiredIds, priceUpdates };
}

export function buildPushPayload(event: TriggerEvent, locale = "en") {
  const ar = locale === "ar";
  const dir = event.condition === "above" ? (ar ? "فوق" : "above") : (ar ? "تحت" : "below");
  return {
    title: ar ? `تنبيه ${event.symbol}` : `${event.symbol} alert`,
    body: ar
      ? `السعر ${event.price} — تجاوز ${dir} ${event.threshold} (تجريبي، التسليم غير مضمون)`
      : `Price ${event.price} crossed ${dir} ${event.threshold} (beta, delivery not guaranteed)`,
    tag: event.dedupeKey,
    data: { alertId: event.alertId, symbol: event.symbol, url: `/?symbol=${event.symbol}` },
  };
}

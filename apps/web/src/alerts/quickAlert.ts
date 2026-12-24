import { quickAlertTarget, type PriceAlert } from "@chartedlife/chart-engine";

/** v0.36.16 alert-from-watchlist-row pure logic (testable without
 *  rendering): prefill from the row's live price, validate the
 *  edited target, and refuse an identical active duplicate instead
 *  of silently stacking a second copy. */

export type QuickAlertDirection = "above" | "below";

export interface QuickAlertDraft {
  sym: string;
  label: string;
  current: number;
  target: string;
  direction: QuickAlertDirection;
  done: boolean;
}

/** Null when the row has no live price (e.g. DXY "—"): the bell is
 *  disabled with an honest reason, never a fake-price alert. */
export function quickAlertPrefill(
  sym: string, label: string, current: number | null | undefined,
): QuickAlertDraft | null {
  if (current === null || current === undefined ||
      !Number.isFinite(current) || current <= 0) return null;
  return {
    sym, label, current,
    target: String(quickAlertTarget(current, 0.5)),
    direction: "above", done: false,
  };
}

export function quickAlertTargetFor(
  current: number, direction: QuickAlertDirection,
): string {
  return String(quickAlertTarget(current, direction === "above" ? 0.5 : -0.5));
}

/** Parsed target when it is a real level on the chosen side of the
 *  current price; null otherwise (create stays disabled). */
export function validQuickAlertTarget(
  current: number, direction: QuickAlertDirection, targetText: string,
): number | null {
  const target = Number(targetText.replace(/,/g, ""));
  if (!Number.isFinite(target) || target <= 0) return null;
  if (direction === "above" ? target <= current : target >= current) return null;
  return target;
}

/** Identical = same symbol, same direction, same price, still
 *  active. Paused/triggered copies do not block a fresh alert. */
export function findIdenticalActiveAlert(
  alerts: readonly PriceAlert[], sym: string,
  direction: QuickAlertDirection, target: number,
): PriceAlert | undefined {
  return alerts.find((a) => a.symbol === sym && a.condition === direction &&
    a.price === target && a.state === "active");
}

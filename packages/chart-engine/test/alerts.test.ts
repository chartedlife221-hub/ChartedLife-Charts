import { describe, expect, it } from "vitest";
import {
  crossed, evaluateAlerts, rearmAlert, validateAlerts, type PriceAlert,
} from "../src/index.js";

function alert(patch: Partial<PriceAlert> = {}): PriceAlert {
  return {
    id: "a1", symbol: "BTCUSDT", condition: "above", price: 100,
    state: "active", createdAt: 1, ...patch,
  };
}

describe("crossed", () => {
  it("above fires crossing up, including landing exactly on the level", () => {
    expect(crossed("above", 100, 99, 101)).toBe(true);
    expect(crossed("above", 100, 99.5, 100)).toBe(true);
    expect(crossed("above", 100, 99, 99.9)).toBe(false);
  });

  it("above does not fire when already above or starting on the level", () => {
    expect(crossed("above", 100, 101, 102)).toBe(false);
    expect(crossed("above", 100, 100, 101)).toBe(false);
    expect(crossed("above", 100, 102, 99)).toBe(false);
  });

  it("below fires crossing down, including landing exactly on the level", () => {
    expect(crossed("below", 100, 101, 99)).toBe(true);
    expect(crossed("below", 100, 100.5, 100)).toBe(true);
    expect(crossed("below", 100, 101, 100.1)).toBe(false);
    expect(crossed("below", 100, 99, 98)).toBe(false);
  });

  it("touch fires in either direction but not from exactly on the level", () => {
    expect(crossed("touch", 100, 99, 100)).toBe(true);
    expect(crossed("touch", 100, 101, 100)).toBe(true);
    expect(crossed("touch", 100, 99, 101)).toBe(true);
    expect(crossed("touch", 100, 100, 101)).toBe(false);
    expect(crossed("touch", 100, 99, 99.5)).toBe(false);
  });

  it("rejects non-finite prices", () => {
    expect(crossed("above", 100, Number.NaN, 101)).toBe(false);
    expect(crossed("above", 100, 99, Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe("evaluateAlerts", () => {
  it("first tick only sets the baseline, even if already past the level", () => {
    const r = evaluateAlerts([alert()], { BTCUSDT: 150 }, new Map(), 10);
    expect(r.triggered).toEqual([]);
    expect(r.alerts[0].state).toBe("active");
    expect(r.prevPrices.get("a1")).toBe(150);
  });

  it("fires on a later cross and stamps trigger time/price", () => {
    const prev = new Map([["a1", 99]]);
    const r = evaluateAlerts([alert()], { BTCUSDT: 100 }, prev, 1234);
    expect(r.triggered).toHaveLength(1);
    expect(r.alerts[0]).toMatchObject({
      state: "triggered", triggeredAt: 1234, triggerPrice: 100,
    });
  });

  it("paused and triggered alerts never fire and lose their baseline", () => {
    const prev = new Map([["a1", 99], ["a2", 99]]);
    const r = evaluateAlerts(
      [alert({ state: "paused" }), alert({ id: "a2", state: "triggered" })],
      { BTCUSDT: 101 }, prev, 10,
    );
    expect(r.triggered).toEqual([]);
    expect(r.prevPrices.size).toBe(0);
  });

  it("missing price for a symbol keeps the old baseline", () => {
    const prev = new Map([["a1", 99]]);
    const r = evaluateAlerts([alert()], {}, prev, 10);
    expect(r.triggered).toEqual([]);
    expect(r.prevPrices.get("a1")).toBe(99);
  });

  it("evaluates each alert against its own symbol and baseline", () => {
    const alerts = [
      alert(),
      alert({ id: "a2", symbol: "XAUUSDT", condition: "below", price: 2600 }),
    ];
    const prev = new Map([["a1", 99], ["a2", 2601]]);
    const r = evaluateAlerts(alerts, { BTCUSDT: 99.5, XAUUSDT: 2599 }, prev, 10);
    expect(r.triggered.map((a) => a.id)).toEqual(["a2"]);
    expect(r.alerts[0].state).toBe("active");
  });

  it("re-armed alert needs a fresh baseline before it can fire again", () => {
    const fired = alert({ state: "triggered", triggeredAt: 5, triggerPrice: 101 });
    const rearmed = rearmAlert(fired);
    expect(rearmed.state).toBe("active");
    expect(rearmed.triggeredAt).toBeUndefined();
    expect(rearmed.triggerPrice).toBeUndefined();
    // Price still above the level: baseline tick, no instant re-fire.
    const r1 = evaluateAlerts([rearmed], { BTCUSDT: 102 }, new Map(), 10);
    expect(r1.triggered).toEqual([]);
    // Dip below then cross up again: fires.
    const r2 = evaluateAlerts(r1.alerts, { BTCUSDT: 99 }, r1.prevPrices, 11);
    const r3 = evaluateAlerts(r2.alerts, { BTCUSDT: 100.5 }, r2.prevPrices, 12);
    expect(r3.triggered).toHaveLength(1);
  });
});

describe("validateAlerts", () => {
  it("keeps valid alerts and drops corrupt ones per item", () => {
    const out = validateAlerts([
      alert({ note: "  gold level  " }),
      { id: "x", symbol: "btcusdt", condition: "above", price: 1, state: "active" },
      { id: "y", symbol: "ETHUSDT", condition: "sideways", price: 1, state: "active" },
      { id: "z", symbol: "ETHUSDT", condition: "below", price: -5, state: "active" },
      { id: "a1", symbol: "ETHUSDT", condition: "below", price: 5, state: "active" },
      "nope",
      null,
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].note).toBe("gold level");
  });

  it("returns [] for non-array input (old clients / missing field)", () => {
    expect(validateAlerts(undefined)).toEqual([]);
    expect(validateAlerts(null)).toEqual([]);
    expect(validateAlerts({})).toEqual([]);
  });

  it("preserves triggered/fromDrawing fields, drops junk types", () => {
    const out = validateAlerts([
      alert({ state: "triggered", triggeredAt: 42, triggerPrice: 101, fromDrawing: true }),
      alert({ id: "b", triggeredAt: "soon" as unknown as number }),
    ]);
    expect(out[0]).toMatchObject({ triggeredAt: 42, triggerPrice: 101, fromDrawing: true });
    expect(out[1].triggeredAt).toBeUndefined();
  });
});

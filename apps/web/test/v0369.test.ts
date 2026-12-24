import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  dataWindowKey, dataWindowNext, keyedDataWindowCandle,
  keyedDataWindowNext, type Candle, type KeyedDataWindow,
} from "@chartedlife/chart-engine";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const read = (rel: string) =>
  readFileSync(new URL(rel, import.meta.url), "utf8");

const btc: Candle = { time: 1_700_000_000_000, open: 97000, high: 97500,
  low: 96800, close: 97200, volume: 12 };
const gold: Candle = { time: 1_700_000_000_000, open: 3610, high: 3618,
  low: 3605, close: 3616, volume: 3 };

describe("v0.36.13 footer OHLC readout keyed by symbol+interval", () => {
  it("version everywhere", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.13");
    expect(makeT("ar")("appVersion")).toContain("v0.36.13");
    expect(PWA_VERSION).toBe("v0.36.13");
    expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.13"');
    expect(read("../../../README.md")).toContain("v0.36.13 beta");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.13");
  });

  it("root cause: unkeyed pin persistence keeps prior candle on null", () => {
    // The remounted canvas reports null after a switch; the old
    // unkeyed state therefore kept showing BTC under GOLD.
    expect(dataWindowNext(btc, null, "hover", false)).toBe(btc);
    expect(dataWindowNext(btc, null, "hover", true)).toBe(btc);
  });

  it("symbol switch clears readout in the same render (no flash)", () => {
    const btcKey = dataWindowKey("BTCUSDT", "15m");
    const goldKey = dataWindowKey("XAUUSDT", "15m");
    let state: KeyedDataWindow<Candle> = { key: "", candle: null };
    state = keyedDataWindowNext(state, btcKey, btc, "tap", true);
    expect(keyedDataWindowCandle(state, btcKey)).toBe(btc);
    // Switch render, before any effect/canvas report: blank, never BTC.
    expect(keyedDataWindowCandle(state, goldKey)).toBeNull();
    // New canvas mounts and reports null: stays blank, rekeyed.
    state = keyedDataWindowNext(state, goldKey, null, "hover", false);
    expect(state).toEqual({ key: goldKey, candle: null });
    // Coarse-pointer hover cannot resurrect/replace; tap pins GOLD.
    state = keyedDataWindowNext(state, goldKey, gold, "hover", true);
    expect(keyedDataWindowCandle(state, goldKey)).toBeNull();
    state = keyedDataWindowNext(state, goldKey, gold, "tap", true);
    expect(keyedDataWindowCandle(state, goldKey)).toBe(gold);
    // Switching back does not resurrect the old BTC candle.
    expect(keyedDataWindowCandle(state, btcKey)).toBeNull();
  });

  it("interval switch (incl. custom label) also clears", () => {
    const state = keyedDataWindowNext({ key: "", candle: null },
      dataWindowKey("BTCUSDT", "15m"), btc, "hover", false);
    expect(keyedDataWindowCandle(state,
      dataWindowKey("BTCUSDT", "1h"))).toBeNull();
    expect(keyedDataWindowCandle(state,
      dataWindowKey("BTCUSDT", "90m"))).toBeNull();
    // Same symbol+interval pinning unchanged: null keeps the pin.
    const kept = keyedDataWindowNext(state,
      dataWindowKey("BTCUSDT", "15m"), null, "hover", false);
    expect(keyedDataWindowCandle(kept,
      dataWindowKey("BTCUSDT", "15m"))).toBe(btc);
  });

  it("App wires footer/data-window through the keyed state", () => {
    expect(app).toContain("const hoverCandle = keyedDataWindowCandle(hoverState, hoverKey)");
    expect(app).toContain('keyedDataWindowNext(prev, hoverKey, c, "hover"');
    expect(app).toContain('keyedDataWindowNext(prev, hoverKey, c, "tap", true)');
    // Stored candle dropped on key change (no resurrection).
    expect(app).toContain("prev.key === hoverKey");
    expect(app).not.toContain("useState<Candle | null>(null)");
  });
});

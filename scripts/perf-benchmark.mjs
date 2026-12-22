#!/usr/bin/env node
/**
 * R2-A performance proof (v0.32.0). Deterministic synthetic candles;
 * measures engine compute + built bundle gzip. This is NOT a browser
 * FPS/render claim — canvas paint depends on device/browser and is
 * explicitly not measured here. Run after `npm run build`.
 */
import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as engine from "../packages/chart-engine/dist/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const candles = (n) => {
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let price = 100;
  return Array.from({ length: n }, (_, i) => {
    const open = price;
    price = Math.max(1, price + (rnd() - 0.48) * 2);
    return {
      time: 1700000000000 + i * 900000, open,
      high: Math.max(open, price) + rnd(), low: Math.min(open, price) - rnd(),
      close: price, volume: 100 + rnd() * 900, closed: true,
    };
  });
};
const bench = (name, fn, iterations = 20) => {
  fn(); // warm-up, untimed
  const t0 = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const ms = (performance.now() - t0) / iterations;
  return { name, msPerRun: Number(ms.toFixed(3)), iterations };
};

const results = [];
for (const n of [500, 2000, 5000]) {
  const c = candles(n);
  results.push({ candles: n, ...bench("EMA20+RSI14+MACD+VWAP", () => {
    engine.emaSeries(c, 20); engine.rsiSeries(c, 14);
    engine.macdSeries(c); engine.vwapSeries(c);
  }) });
  if (engine.vwapBandsSeries) results.push({ candles: n, ...bench("VWAP bands", () => engine.vwapBandsSeries(c, 1)) });
  if (engine.smcLite) results.push({ candles: n, ...bench("SMC-lite", () => engine.smcLite(c, 5)) });
  if (engine.formulaSeries) results.push({ candles: n, ...bench("Formula EMA-RSI", () => engine.formulaSeries(c, "EMA(close,20)-EMA(close,50)")) });
  const drawings = Array.from({ length: 500 }, (_, i) => ({
    id: `d${i}`, kind: "trendline",
    a: { time: c[0].time + i * 900000, price: 90 + (i % 20) },
    b: { time: c[0].time + (i + 10) * 900000, price: 95 + (i % 20) },
    color: "#fff",
  }));
  if (engine.drawingsInBox) results.push({ candles: n, ...bench("500-drawing box select", () => engine.drawingsInBox(drawings, {
    timeMin: c[0].time, timeMax: c[Math.min(n - 1, 250)].time, priceMin: 0, priceMax: 1000,
  })) });
}

let bundle = null;
try {
  const assets = join(root, "apps/web/dist/assets");
  const files = readdirSync(assets).filter((f) => /\.(js|css)$/.test(f));
  bundle = files.map((f) => {
    const buf = readFileSync(join(assets, f));
    return { file: f, bytes: statSync(join(assets, f)).size, gzipBytes: gzipSync(buf).length };
  });
} catch { bundle = null; }

const out = {
  generatedAt: new Date().toISOString(),
  node: process.version,
  note: "Engine compute + bundle size only. No browser FPS/render claim.",
  bundle,
  bundleGzipTotal: bundle ? bundle.reduce((s, b) => s + b.gzipBytes, 0) : null,
  results,
};
writeFileSync(join(root, "PERFORMANCE.json"), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 2));

import { describe, expect, it } from "vitest";
import {
  REPLAY_DEFAULT_BARS_BACK, alertsPausedForReplay, createReplay, replayChartReservePx, replayPlotHeightPx, timeAxisBaselineY, replayAtEnd,
  replayCycleSpeed, replayIntervalMs, replayRemaining, replaySeek,
  replaySetPlaying, replaySetSpeed, replaySlice, replayStepBack,
  replayStepForward, replayTick, type Candle,
} from "../src/index.js";

const candles = (n: number): Candle[] =>
  Array.from({ length: n }, (_, i) => ({
    time: i * 900_000, open: 100 + i, high: 101 + i, low: 99 + i,
    close: 100.5 + i, volume: 1, closed: true,
  }));

describe("bar replay", () => {
  it("defaults to 100 bars back, paused, 1x", () => {
    const s = createReplay(500);
    expect(s.index).toBe(500 - 1 - REPLAY_DEFAULT_BARS_BACK);
    expect(replayRemaining(s)).toBe(100);
    expect(s.playing).toBe(false);
    expect(s.speed).toBe(1);
  });

  it("short history starts at the first bar", () => {
    expect(createReplay(40).index).toBe(0);
    expect(replayRemaining(createReplay(40))).toBe(39);
    expect(createReplay(0).index).toBe(0);
  });

  it("explicit start is clamped into range", () => {
    expect(createReplay(500, 250).index).toBe(250);
    expect(createReplay(500, 9999).index).toBe(499);
    expect(createReplay(500, -5).index).toBe(0);
  });

  it("step forward/back move one bar and clamp at both ends", () => {
    let s = createReplay(10, 5);
    s = replayStepForward(s);
    expect(s.index).toBe(6);
    s = replayStepBack(s);
    expect(s.index).toBe(5);
    expect(replayStepBack(createReplay(10, 0)).index).toBe(0);
    expect(replayStepForward(createReplay(10, 9)).index).toBe(9);
  });

  it("step back and seek pause playback", () => {
    const playing = replaySetPlaying(createReplay(100, 10), true);
    expect(playing.playing).toBe(true);
    expect(replayStepBack(playing).playing).toBe(false);
    expect(replaySeek(playing, 50).playing).toBe(false);
    expect(replaySeek(playing, 50).index).toBe(50);
  });

  it("play tick advances one bar; paused tick does nothing", () => {
    const s = replaySetPlaying(createReplay(100, 10), true);
    expect(replayTick(s).index).toBe(11);
    expect(replayTick(createReplay(100, 10)).index).toBe(10);
  });

  it("playback stops on reaching the last bar", () => {
    let s = replaySetPlaying(createReplay(10, 8), true);
    s = replayTick(s);
    expect(s.index).toBe(9);
    expect(s.playing).toBe(false);
    expect(replayAtEnd(s)).toBe(true);
    // Play at the end is a no-op, tick at the end is a no-op.
    expect(replaySetPlaying(s, true).playing).toBe(false);
    expect(replayTick(replaySetPlaying(s, true)).index).toBe(9);
  });

  it("speeds map to tick intervals and cycle in order", () => {
    expect(replayIntervalMs(0.5)).toBe(2000);
    expect(replayIntervalMs(1)).toBe(1000);
    expect(replayIntervalMs(2)).toBe(500);
    expect(replayIntervalMs(5)).toBe(200);
    expect(replayIntervalMs(0.25)).toBe(4000);
    expect(replayIntervalMs(10)).toBe(100);
    let s = createReplay(100, 0);
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) { s = replayCycleSpeed(s); seen.push(s.speed); }
    expect(seen).toEqual([2, 5, 10, 0.25, 0.5, 1]);
    expect(replaySetSpeed(s, 5).speed).toBe(5);
  });

  it("slice never contains future bars", () => {
    const all = candles(500);
    const s = createReplay(500, 250);
    const slice = replaySlice(all, s);
    expect(slice.length).toBe(251);
    expect(slice.at(-1)!.time).toBe(all[250]!.time);
    expect(slice.every((c) => c.time <= all[250]!.time)).toBe(true);
    // Stepping forward reveals exactly one more bar.
    expect(replaySlice(all, replayStepForward(s)).length).toBe(252);
  });

  it("alerts are paused while replay is active", () => {
    expect(alertsPausedForReplay(true)).toBe(true);
    expect(alertsPausedForReplay(false)).toBe(false);
  });

  it("chart reserve clears the measured panel plus offset and gap", () => {
    // Phone panel with wrapped info/note can exceed the old fixed
    // 192px reserve; measured height must always win.
    expect(replayChartReservePx(210)).toBe(210 + 8 + 16);
    expect(replayChartReservePx(210)).toBeGreaterThan(192);
    expect(replayChartReservePx(150.2)).toBe(151 + 8 + 16);
    expect(replayChartReservePx(180, 0)).toBe(188);
    expect(replayChartReservePx(0)).toBe(0);
    expect(replayChartReservePx(Number.NaN)).toBe(0);
  });

  it("plot inset puts date baseline clear above the panel (phone math)", () => {
    // Main ~520px tall, wrapped panel 190px: reserve 214, plot 306,
    // baseline 300; panel top at 520-8-190=322 -> 22px clear, glyph
    // top (~289) fully visible. Independent of CSS wrap resizing.
    const reserve = replayChartReservePx(190);
    const plotH = replayPlotHeightPx(520, reserve);
    expect(plotH).toBe(306);
    expect(timeAxisBaselineY(plotH)).toBe(300);
    expect(520 - 8 - 190 - timeAxisBaselineY(plotH)).toBe(22);
    // Taller wrapped panel still clears by the same 22px.
    const r2 = replayChartReservePx(230);
    expect(560 - 8 - 230 - timeAxisBaselineY(replayPlotHeightPx(560, r2))).toBe(22);
    // Live (no reserve): full height; degenerate inputs safe.
    expect(replayPlotHeightPx(520, 0)).toBe(520);
    expect(replayPlotHeightPx(0, 214)).toBe(0);
    expect(replayPlotHeightPx(300, 214)).toBe(240);
  });
});

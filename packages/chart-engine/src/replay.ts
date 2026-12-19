import type { Candle } from "./types.js";

/**
 * Bar Replay state logic (pure, no timers, no DOM).
 *
 * Honesty core: the visible series is always candles[0..index] of a
 * snapshot taken when replay starts. Nothing after `index` may reach
 * the chart, indicators, or CLATS marks, and live ticks arriving during
 * replay never enter the snapshot, so indices cannot shift under the
 * user when the live series trims its front.
 */

/** Playback speeds in bars per second. */
export const REPLAY_SPEEDS = [0.25, 0.5, 1, 2, 5, 10] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

/** Default replay start: this many bars before the latest loaded bar. */
export const REPLAY_DEFAULT_BARS_BACK = 100;

export interface ReplayState {
  /** Index of the last visible bar within the snapshot (inclusive). */
  index: number;
  /** Total bars in the snapshot. */
  total: number;
  playing: boolean;
  speed: ReplaySpeed;
}

const clampIndex = (index: number, total: number): number =>
  Math.max(0, Math.min(Math.max(0, total - 1), Math.floor(index)));

/**
 * Start replay over `total` snapshot bars. Without an explicit start,
 * begins REPLAY_DEFAULT_BARS_BACK bars before the latest bar (or at
 * the first bar when history is shorter). Starts paused: the user
 * presses play, nothing moves on its own.
 */
export function createReplay(total: number, startIndex?: number): ReplayState {
  const t = Math.max(0, Math.floor(total));
  const start = startIndex === undefined
    ? clampIndex(t - 1 - REPLAY_DEFAULT_BARS_BACK, t)
    : clampIndex(startIndex, t);
  return { index: start, total: t, playing: false, speed: 1 };
}

/** Bars still ahead of the replay point within the snapshot. */
export function replayRemaining(s: ReplayState): number {
  return Math.max(0, s.total - 1 - s.index);
}

export function replayAtEnd(s: ReplayState): boolean {
  return s.index >= s.total - 1;
}

/** Step one bar forward; stepping onto the last bar stops playback. */
export function replayStepForward(s: ReplayState): ReplayState {
  const index = clampIndex(s.index + 1, s.total);
  return { ...s, index, playing: s.playing && index < s.total - 1 };
}

/** Step one bar back; always pauses so the user controls the pace. */
export function replayStepBack(s: ReplayState): ReplayState {
  return { ...s, index: clampIndex(s.index - 1, s.total), playing: false };
}

/** Jump to an absolute bar (scrubber / tap-pick), clamped, paused. */
export function replaySeek(s: ReplayState, index: number): ReplayState {
  return { ...s, index: clampIndex(index, s.total), playing: false };
}

export function replaySetPlaying(s: ReplayState, playing: boolean): ReplayState {
  // Pressing play at the end does nothing; step back or exit instead.
  return { ...s, playing: playing && !replayAtEnd(s) };
}

export function replaySetSpeed(s: ReplayState, speed: ReplaySpeed): ReplayState {
  return { ...s, speed: REPLAY_SPEEDS.includes(speed) ? speed : 1 };
}

/** Next speed in the cycle, for a single tap-to-cycle speed button. */
export function replayCycleSpeed(s: ReplayState): ReplayState {
  const i = REPLAY_SPEEDS.indexOf(s.speed);
  return { ...s, speed: REPLAY_SPEEDS[(i + 1) % REPLAY_SPEEDS.length]! };
}

/** One playback tick: advance one bar if playing, stop at the end. */
export function replayTick(s: ReplayState): ReplayState {
  return s.playing ? replayStepForward(s) : s;
}

/** Milliseconds between playback ticks at a speed (bars per second). */
export function replayIntervalMs(speed: ReplaySpeed): number {
  return Math.round(1000 / speed);
}

/**
 * The only candles replay may show: snapshot[0..index]. Indicators and
 * CLATS marks must be computed from this slice, never the full series.
 */
export function replaySlice(candles: readonly Candle[], s: ReplayState): Candle[] {
  return candles.slice(0, clampIndex(s.index, candles.length) + 1);
}

/**
 * Price alerts never evaluate against replay prices. While replay is
 * active evaluation pauses entirely; baselines reset on exit so a move
 * that happened during replay cannot fire an alert on return to live.
 */
export function alertsPausedForReplay(replayActive: boolean): boolean {
  return replayActive;
}

/**
 * Bottom reserve (px) the chart must keep clear while the replay
 * controls panel is shown: measured panel height + its 8px bottom
 * offset + a gap, so the date-axis labels (drawn at the canvas
 * bottom) sit fully above the panel instead of dimmed behind its
 * translucent top edge. A fixed reserve failed live because the
 * panel grows when its info/note text wraps at phone width, so the
 * caller measures the panel (ResizeObserver) and passes the height.
 */
export function replayChartReservePx(panelHeightPx: number, gapPx = 16): number {
  if (!Number.isFinite(panelHeightPx) || panelHeightPx <= 0) return 0;
  const gap = Number.isFinite(gapPx) ? Math.max(0, gapPx) : 16;
  return Math.ceil(panelHeightPx) + 8 + gap;
}

/**
 * Plot height (px) inside a full-height canvas while replay controls
 * overlay the bottom: canvas height minus the measured reserve.
 * The inset lives in canvas geometry (not CSS shrinking the wrap),
 * so the date-axis baseline at plotHeight-6 is deterministically
 * reserve+6 px above the canvas bottom — i.e. 22px above the panel
 * top (reserve = panel + 8 offset + 16 gap) at any phone size,
 * with no ResizeObserver chain between CSS and canvas size.
 */
export function replayPlotHeightPx(canvasHeightPx: number, reservePx: number): number {
  if (!Number.isFinite(canvasHeightPx) || canvasHeightPx <= 0) return 0;
  const reserve = Number.isFinite(reservePx) ? Math.max(0, reservePx) : 0;
  return Math.max(240, Math.floor(canvasHeightPx - reserve));
}

/** Date-axis label baseline y for a given plot height. */
export function timeAxisBaselineY(plotHeightPx: number): number {
  return plotHeightPx - 6;
}

/** Index of the last bar at or before `time` (jump-to-date), clamped. */
export function replayIndexForTime(candles: readonly Candle[], time: number): number {
  if (candles.length === 0) return 0;
  let lo = 0; let hi = candles.length - 1; let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid]!.time <= time) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

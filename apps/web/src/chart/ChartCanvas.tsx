import { useCallback, useEffect, useRef, useState } from "react";
import {
  adxSeries, arrowHeadPoints, atrSeries, axisWidthPx, bollingerSeries, candleTimeRemaining, cciSeries, channelParallel,
  defaultVisibleBars,
  defaultPositionStop, distanceToSegment, ensurePositionSpan, drawingStyle, ellipseParams, emaSeries, extendSegmentToRight, isPositionKind, positionMath, positionSummaryLayout,
  formatCountdown, hexToRgba, indexToTime, selectAnchoredLabels, clatsLabelX,
  axisTagRect, decayVelocity, sessionBandsForRange, filterSpacedLabels, isTapGesture, labelAnchor, labelHitBox, pointInBox, textFontString, clampTextSize, fibLevelLines, heikinAshi, hlineExtentOf, hlineSpanPx, indicatorInstanceLabel, INTERVAL_MS, isPaneKind, macdSeries, MAX_INDICATOR_PANES, panPriceRange, panView, pickThresholdPx, placementOnRelease, pointInQuad, pointInTriangle, polylineBandPaths, priceToY, replayPlotHeightPx, rsiSeries, smaSeries, stochasticSeries, timeAxisBaselineY, timeToIndex, vwapSeries,
  triangleVertices, yToPrice, zoomView,
  extendedLineSegmentPx, fibExtensionLines, measureReadout,
  ichimokuSeries, supertrendSeries, williamsRSeries, obvSeries,
  anchoredVwapSeries, volumeProfileVisible, arcPoints, distanceToArc, vwapBandsSeries, rsiDivergenceSeries, smcLite, formulaSeries, formulaParseError, defaultArcControl, pitchforkSegmentsPx, fibChannelSegmentsPx, distanceToPitchfork, distanceToFibChannel, defaultPitchforkThird, defaultFibChannelThird, magnetSnapAnchor, toggleSelectedId, multiSelectLongPress, multiSelectTap, drawingsInBox, moveDrawings, vpLinePrices, renkoCandles, renkoBrickFromPct, baselineSeries, baselineScale, compareSeries, compareVisibleValues, compareScaleTicks, compareTickLabels, candleTimeRemainingMs, type CompareMode,
  visibleBarsForRange, endOffsetForTime, type RangePresetId,
  timeAxisLabelKind, measureLabelLayout, measurePillHitBox,
  chartContextActions, contextMenuPlacement, crosshairPriceTagY,
  crosshairTimeTagX, priceGridLines, alertRenderLines,
  alertLevelVisibility, alertTagTops, alignedTimeLabelIndices,
  type ChartContextAction, type PriceAlert,
  type Anchor, type Candle, type ChartType, type ChartView, type Drawing, type DrawingKind, type Tool,
  type DrawingStyle, type IndicatorInstance, type Interval,
} from "@chartedlife/chart-engine";
import type { LayerDrawing } from "./clatsLayer.js";
import type { SelectedBounds } from "./DrawingToolbar.js";
import { Icon } from "../ui/icons.js";
import { BASELINE_LABEL_X, BASELINE_ZERO_PILL, compareScaleY, formatBidiDateTime } from "../ui/personaFixes.js";
import { makeT, type Language } from "../i18n.js";

export type { Tool } from "@chartedlife/chart-engine";

interface Props {
  lang: Language;
  candles: Candle[];
  interval: Interval;
  tool: Tool;
  onToolChange: (t: Tool) => void;
  drawings: Drawing[];
  onDrawingsChange: (d: Drawing[]) => void;
  selectedId: string | null;
  selectedIds?: string[];
  onSelectMany?: (ids: string[]) => void;
  /** Sticky multi-select mode (entered by long-press/Shift/box):
   *  plain taps toggle membership until cleared. */
  multiSelectActive?: boolean;
  magnet?: boolean | undefined;
  onSelect: (id: string | null) => void;
  indicators: IndicatorInstance[];
  /** Style applied to the next drawing created. */
  style: DrawingStyle;
  /** Read-only CLATS layer, drawn under the user's drawings. Never saved. */
  overlay?: LayerDrawing[];
  /** Feed state for the honest LIVE/delayed pill at the price tag. */
  feedStatus?: string;
  /** Increment to reset the price scale to auto (e.g. marks cleared). */
  scaleResetSignal?: number;
  /** Screen bounds of selected user drawing, for the floating toolbar. */
  onSelectedBounds?: (b: SelectedBounds | null) => void;
  /** True while dragging a drawing body/endpoint (toolbar hides). */
  onDraggingChange?: (dragging: boolean) => void;
  /** Bar Replay active: candles passed in are the visible slice only. */
  replayMode?: boolean;
  /** Tap-a-candle to choose the replay start point. */
  replayPicking?: boolean;
  onPickCandle?: (index: number) => void;
  /** Bottom px reserved inside canvas geometry (replay controls). */
  bottomInsetPx?: number;
  /** Price rendering style; anchors/CLATS always use real candles. */
  chartType?: ChartType;
  /** Visible window start index, for older-history backfill. */
  onVisibleStartChange?: (startIndex: number) => void;
  /** London/New York session shading (default on, subtle). */
  showSessions?: boolean;
  /** Off-screen CLATS marks + zoom-hidden labels, for CLATS panel line. */
  onClatsStatus?: (s: { offscreen: number; hidden: number }) => void;
  /** Decimals from the pair's Binance tickSize (catalog); axis/OHLC/tag. */
  priceDecimals?: number | undefined;
  /** Crosshair candle for the desktop status strip (null at idle). */
  onHoverCandle?: (c: Candle | null) => void;
  /** Tap/click pinned candle for data window (v0.30.2). */
  onTapCandle?: (c: Candle) => void;
  /** Desktop context menu: price alert at the exact clicked price. */
  onAddAlertAtPrice?: (price: number) => void;
  /** Desktop context menu: open the snapshot/share panel. */
  onSnapshot?: () => void;
  /** Open symbol + its alerts: active alert lines render on-chart
   *  (v0.27.1 — an alert you cannot see is an alert you cannot
   *  trust). Deleting an alert removes its line immediately. */
  symbol?: string;
  alerts?: PriceAlert[];
  /** Tap/click on an alert line, badge, tag or edge pill. */
  onAlertLineClick?: () => void;
  /** Desktop range preset / go-to-date signal (v0.28). */
  rangeSignal?: { preset?: RangePresetId; dateMs?: number; nonce: number };
  /** Synced crosshair (v0.29 grid): time mirrored from another pane. */
  syncCrosshairTime?: number | null;
  /** Report this pane's crosshair candle time (null on leave). */
  onCrosshairTime?: (time: number | null) => void;
  /** v0.30 compare overlay: second symbol candles + mode. Own scale,
   *  labelled in App legend; never faked onto price axis. */
  compareCandles?: Candle[];
  compareMode?: CompareMode;
  compareLabel?: string;
  mainLabel?: string;
  /** Aggregated custom-interval width ms (countdown to its close). */
  customIntervalMs?: number | undefined;
  /** Renko brick size as % of last close (user setting). */
  renkoBrickPct?: number;
}

const UP = "#26a69a";
const DOWN = "#ef5350";
const GRID = "rgba(148,163,184,.09)";
const TEXT = "#c3d0df"; // v0.30.3 contrast floor for axis labels
const DRAW_COLOR = "#f0b90b"; // legacy default / handle accent
const AXIS_W = 72; // desktop; axisWidthPx(size.w) narrows it on small phones
const TIME_AXIS_H = 22;
const HANDLE_HIT = 24; // 48px diameter hit area // px touch target for drawing endpoints
const defaultView = (w: number): ChartView => ({ visible: defaultVisibleBars(w), endOffset: 0 });

interface Hover { x: number; y: number; index: number; price: number }
interface Draft { kind: DrawingKind; a: Anchor; b: Anchor; c?: Anchor; startX: number; startY: number; awaiting?: boolean; awaitingThird?: boolean; justArmedThird?: boolean; hlineExtent?: "both" | "left" | "right" | "segment" }
type Drag =
  | { type: "pan"; x: number; y: number; view: ChartView; moved: boolean;
      range: { min: number; max: number }; priceH: number;
      lastX: number; lastY: number; lastT: number; vx: number; vy: number;
      /** Deferred selection applied only on a true tap (CLATS/empty). */
      startT: number; pendingSelect?: string | null | undefined;
      /** Tap started on an alert line: opens alerts, drag still pans. */
      pendingAlert?: boolean;
      /** Multi-select tap candidate: toggles on release if unmoved;
       *  a moved drag on a member becomes a group drag instead. */
      pendingToggle?: string | undefined; toggleAnchor?: Anchor }
  | { type: "price-axis"; y: number; range: { min: number; max: number };
      startT: number; alertTap?: boolean }
  | { type: "time-axis"; x: number; view: ChartView }
  | { type: "endpoint"; id: string; which: "a" | "b" | "c" }
  | { type: "body"; id: string; start: Anchor; orig: Drawing }
  | { type: "group"; ids: string[]; start: Anchor; orig: Drawing[] }
  | { type: "box"; x: number; y: number; curX: number; curY: number };

const dateLocale = (lang: Language) => (lang === "ar" ? "ar-KW-u-nu-latn" : undefined);
/** Grouped thousands everywhere (v0.27.1): axis/crosshair/live/tags
 *  match the header/watchlist "46,200.42" — audit found axis bare.
 *  Arabic keeps Latin numerals + comma grouping (ar-KW-u-nu-latn). */
const fmtMagnitude = (v: number, locale?: string) => {
  const abs = Math.abs(v);
  if (abs >= 100) return v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (abs >= 1) return v.toLocaleString(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  return v.toPrecision(4);
};
/** Tick-size decimals when the catalog knows them, else magnitude. */
const makeFmt = (decimals?: number, locale?: string) => decimals === undefined
  ? (v: number) => fmtMagnitude(v, locale)
  : (v: number) => v.toLocaleString(locale, {
      minimumFractionDigits: decimals, maximumFractionDigits: decimals,
    });
/** Ungrouped for clipboard copy (paste into inputs/alerts cleanly). */
const makeFmtRaw = (decimals?: number) => decimals === undefined
  ? (v: number) => (Math.abs(v) >= 100 ? v.toFixed(2) : Math.abs(v) >= 1 ? v.toFixed(4) : v.toPrecision(4))
  : (v: number) => v.toFixed(decimals);

export function ChartCanvas(p: Props) {
  const t = makeT(p.lang);
  const fmt = makeFmt(p.priceDecimals, dateLocale(p.lang));
  const fmtRaw = makeFmtRaw(p.priceDecimals);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  const [view, setView] = useState<ChartView>(() => defaultView(window.innerWidth));
  const viewTouchedRef = useRef(false);
  // History growth must not move what the user is looking at: when
  // older bars prepend (backfill) or new bars append while panned
  // back, shift endOffset by the same count. Key remounts on
  // symbol/interval, so refs never span series.
  const prevSpanRef = useRef<{ first: number; last: number; interval: Interval } | null>(null);
  useEffect(() => {
    const first = p.candles[0]?.time;
    const lastT = p.candles.at(-1)?.time;
    if (first === undefined || lastT === undefined) {
      // Cleared series (symbol/interval switch): next history load
      // opens at realtime, never shifted by the old series span.
      prevSpanRef.current = null;
      return;
    }
    const prev = prevSpanRef.current;
    if (prev && prev.interval !== p.interval) {
      // Interval changed under a mounted canvas (split pane): the
      // new history is a different series — open at realtime
      // instead of treating it as a giant backfill prepend.
      setView((v) => ({ ...v, endOffset: 0 }));
      prevSpanRef.current = { first, last: lastT, interval: p.interval };
      return;
    }
    if (first !== undefined && lastT !== undefined) {
      if (prev) {
        const stepMs = INTERVAL_MS[p.interval];
        const prepended = Math.round((prev.first - first) / stepMs);
        const appended = Math.round((lastT - prev.last) / stepMs);
        if (prepended > 0 || appended > 0) {
          setView((v) => ({
            ...v,
            endOffset: v.endOffset + Math.max(0, prepended) +
              (v.endOffset > 0.5 ? Math.max(0, appended) : 0),
          }));
        }
      }
      prevSpanRef.current = { first, last: lastT, interval: p.interval };
    }
  }, [p.candles, p.interval]);
  useEffect(() => {
    p.onVisibleStartChange?.(Math.floor(p.candles.length - view.endOffset - view.visible));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.endOffset, view.visible, p.candles.length]);
  const [textEdit, setTextEdit] = useState<{ anchor: Anchor; x: number; y: number } | null>(null);
  const [textDraft, setTextDraft] = useState("");
  const [hover, setHover] = useState<Hover | null>(null);
  // D3 desktop right-click context menu (fine pointer only; phone
  // long-press behaviour unchanged).
  const [ctxMenu, setCtxMenu] = useState<
    { x: number; y: number; price: number; time: number;
      hx: number; hy: number } | null>(null);
  const [ctxCopied, setCtxCopied] = useState(false);
  const ctxCopyTimer = useRef<number | null>(null);
  const ctxMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ctxMenu) return;
    ctxMenuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onDown = (e: PointerEvent) => {
      if (!ctxMenuRef.current?.contains(e.target as Node)) setCtxMenu(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [ctxMenu]);
  const [draft, setDraftState] = useState<Draft | null>(null);
  // Ref mirror is the source of truth for pointer handlers: a fast
  // drag's move/up can fire before React commits the pointerdown
  // draft state, and the release then placed nothing.
  const draftRef = useRef<Draft | null>(null);
  const setDraft = useCallback((d: Draft | null) => {
    draftRef.current = d;
    setDraftState(d);
  }, []);
  const [selectBox, setSelectBox] = useState<{ x: number; y: number; curX: number; curY: number } | null>(null);
  const longPressRef = useRef<{ timer: number; id: string; x: number; y: number } | null>(null);
  // Live selection mirror: the long-press timer fires ~500ms after
  // pointerdown, by which time onSelect has replaced the selection —
  // reading the pointerdown closure toggled against stale state and
  // the next tap replaced instead of adding (v0.32.0 audit FAIL).
  const selectionRef = useRef({ ids: p.selectedIds ?? [], id: p.selectedId,
    multi: p.multiSelectActive ?? false });
  selectionRef.current = { ids: p.selectedIds ?? [], id: p.selectedId,
    multi: p.multiSelectActive ?? false };
  const [manualRange, setManualRange] = useState<{ min: number; max: number } | null>(null);
  // v0.21.1: no pill, no chevrons. Counts go to the CLATS panel only;
  // nothing on-chart can be hit accidentally during analysis.
  const [hiddenLabels, setHiddenLabels] = useState(0);
  const hiddenLabelsRef = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  const [flash, setFlash] = useState<{ dir: 1 | -1; until: number } | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; view: ChartView; frac: number;
    midX: number; midY: number; range: { min: number; max: number }; priceH: number } | null>(null);
  const inertiaRef = useRef<number | null>(null);
  const stopInertia = useCallback(() => {
    if (inertiaRef.current != null) cancelAnimationFrame(inertiaRef.current);
    inertiaRef.current = null;
  }, []);
  useEffect(() => stopInertia, [stopInertia]);
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null);
  const prevCloseRef = useRef<number | null>(null);

  // Candle countdown tick.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  // Tick flash on the last-price label.
  const lastClose = p.candles.at(-1)?.close;
  useEffect(() => {
    if (lastClose == null) return;
    const prev = prevCloseRef.current;
    prevCloseRef.current = lastClose;
    if (prev != null && lastClose !== prev) {
      setFlash({ dir: lastClose > prev ? 1 : -1, until: Date.now() + 600 });
    }
  }, [lastClose]);

  // Switching tools cancels any armed/draft drawing.
  const prevToolRef = useRef(p.tool);
  useEffect(() => {
    if (prevToolRef.current !== p.tool) { prevToolRef.current = p.tool; setDraft(null); setTextEdit(null); dragRef.current = null; }
  }, [p.tool]);

  // ESC cancels an in-progress drawing / returns to cursor.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT"
        || target.tagName === "TEXTAREA" || target.tagName === "SELECT"
        || target.isContentEditable)) return;
      if (e.key === "Escape") {
        setDraft(null);
        setTextEdit(null);
        dragRef.current = null;
        p.onToolChange("cursor");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(280, r.width), h: Math.max(280, r.height) });
      if (!viewTouchedRef.current) setView(defaultView(r.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plotH = replayPlotHeightPx(size.h, p.bottomInsetPx ?? 0);
  const geom = useCallback(() => {
    const plotW = size.w - axisWidthPx(size.w);
    // Visible pane instances (RSI/MACD duplicates included) stack in
    // list order, capped so the price pane always survives.
    const panes = p.indicators.filter((i) => i.visible && isPaneKind(i.kind))
      .slice(0, MAX_INDICATOR_PANES);
    const paneCount = panes.length;
    const paneH = paneCount
      ? Math.min(Math.floor(plotH * 0.2), Math.max(52, Math.floor(plotH * (paneCount === 1 ? 0.16 : paneCount === 2 ? 0.135 : 0.11))))
      : 0;
    // D3: desktop volume pane readable (~8% of plot, 56–88px);
    // phone keeps its 6% strip (pixel non-regression).
    const desktopFrame = typeof window !== "undefined"
      && window.innerWidth >= 900;
    const volH = desktopFrame
      ? Math.max(56, Math.min(88, Math.floor(plotH * 0.08)))
      : Math.floor(plotH * 0.06);
    const priceH = plotH - paneH * paneCount - volH - TIME_AXIS_H;
    const total = p.candles.length;
    const endF = total - view.endOffset;
    const startF = endF - view.visible;
    const start = Math.max(0, Math.floor(startF));
    const end = Math.min(total, Math.ceil(endF));
    let min = Infinity;
    let max = -Infinity;
    let volMax = 0;
    for (let i = start; i < end; i++) {
      const c = p.candles[i]!;
      min = Math.min(min, c.low);
      max = Math.max(max, c.high);
      volMax = Math.max(volMax, c.volume);
    }
    if (!isFinite(min)) { min = 0; max = 1; }
    const pad = (max - min) * 0.07 || 1;
    const auto = { min: min - pad, max: max + pad };
    const range = manualRange ?? auto;
    const scale = { min: range.min, max: range.max, top: 8, height: priceH - 16 };
    const step = plotW / Math.max(1, view.visible);
    const xForIndex = (i: number) => (i - startF + 0.5) * step;
    const indexForX = (x: number) => startF + x / step - 0.5;
    return { plotW, plotH, panes, paneH, volH, priceH, start, end, startF, endF, scale, step, volMax, xForIndex, indexForX, axisW: axisWidthPx(size.w), candleMin: min, candleMax: max };
  }, [manualRange, p.candles, p.indicators, plotH, size.w, view]);

  const anchorAt = useCallback((x: number, y: number, snap = true): Anchor => {
    const g = geom();
    const raw = {
      time: indexToTime(p.candles, p.interval, g.indexForX(x)),
      price: yToPrice(g.scale, y),
    };
    if (!snap || !p.magnet) return raw;
    // Magnet: snap price to nearest candle OHLC within ~14px.
    const threshold = Math.abs(yToPrice(g.scale, y) - yToPrice(g.scale, y + 14));
    return magnetSnapAnchor(raw, p.candles, threshold).anchor;
  }, [geom, p.candles, p.interval, p.magnet]);

  const xyOf = useCallback((g: ReturnType<typeof geom>, a: Anchor) => ({
    x: g.xForIndex(timeToIndex(p.candles, p.interval, a.time)),
    y: priceToY(g.scale, a.price),
  }), [p.candles, p.interval]);

  // ---- rendering -------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || p.candles.length === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.w * dpr;
    canvas.height = size.h * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    // v0.25.0 D1: desktop chart background is flat (audit: radial
    // glow unevenly dims candles at the extremes and fights data
    // legibility). Phone keeps its ambience — pixel non-regression.
    const desktopFrame = typeof window !== "undefined"
      && window.matchMedia("(min-width: 900px)").matches;
    if (desktopFrame) {
      ctx.fillStyle = "#0a0d12";
      ctx.fillRect(0, 0, size.w, size.h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, size.w, size.h);
      bg.addColorStop(0, "#14202f");
      bg.addColorStop(0.52, "#080c12");
      bg.addColorStop(1, "#0d1828");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size.w, size.h);
      const glow = (x: number, y: number, r: number, color: string) => {
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, color);
        rg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, size.w, size.h);
      };
      glow(size.w * 0.08, 0, size.w * 0.75, "rgba(232,200,119,0.10)");
      glow(size.w * 0.98, size.h * 0.06, size.w * 0.72, "rgba(38,190,170,0.10)");
      glow(size.w * 0.9, size.h * 1.02, size.w * 0.68, "rgba(90,140,235,0.08)");
    }
    const g = geom();
    const last = p.candles.at(-1)!;
    // v0.27.1 alert lines: active alerts on this symbol render as
    // dashed lines + bell badge + axis tag (both surfaces — trust).
    // Hidden in replay (evaluation paused there, honest). RSI
    // thresholds render in the RSI pane, never as a fake price line.
    const alertLines = p.replayMode ? []
      : alertRenderLines(p.alerts ?? [], p.symbol ?? "", now);
    const ALERT_COLOR = "#f0b90b";
    const chartType = p.chartType ?? "candles";
    const display = chartType === "heikin" ? heikinAshi(p.candles) : p.candles;
    const lastY = priceToY(g.scale, last.close);
    const countdown = formatCountdown(p.customIntervalMs ? candleTimeRemainingMs(last.time, p.customIntervalMs, now) : candleTimeRemaining(last.time, p.interval, now));

    ctx.font = "11.5px system-ui, sans-serif";
    // Grid: desktop nice-step lines at ~60px spacing (D3; was 6
    // fixed divisions ~155px apart, too sparse to interpolate).
    // Phone keeps the 6-division grid (pixel non-regression).
    const gridPrices = desktopFrame
      ? priceGridLines(g.scale.min, g.scale.max, g.priceH, 60)
      : Array.from({ length: 7 }, (_, i) =>
          g.scale.min + ((g.scale.max - g.scale.min) * i) / 6);
    for (const price of gridPrices) {
      const y = priceToY(g.scale, price);
      ctx.strokeStyle = GRID;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.plotW, y); ctx.stroke();
    }

    // Clip everything plot-bound so nothing bleeds into the axes.
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, g.plotW, g.plotH - TIME_AXIS_H); ctx.clip();

    // Session ribbon: London (gold) / New York (teal) shading in the
    // price pane only, DST-correct bands from the engine. Subtle by
    // design; labels only where the band is wide enough to read.
    if (p.showSessions !== false && timeAxisLabelKind(p.interval) === "time"
        && p.candles[g.start] && p.candles[g.end - 1]) {
      // Wide zoom: bands fade so they never stripe the chart.
      const bandAlpha = view.visible > 300 ? 0.02 : view.visible > 200 ? 0.035 : 0.055;
      const t0 = p.candles[g.start]!.time;
      const t1 = p.candles[g.end - 1]!.time + INTERVAL_MS[p.interval];
      for (const band of sessionBandsForRange(t0, t1)) {
        const x1 = g.xForIndex(timeToIndex(p.candles, p.interval, band.start));
        const x2 = g.xForIndex(timeToIndex(p.candles, p.interval, band.end));
        const left = Math.max(0, Math.min(x1, x2));
        const right = Math.min(g.plotW, Math.max(x1, x2));
        if (right - left < 2) continue;
        ctx.fillStyle = band.kind === "london" ? `rgba(232,200,119,${bandAlpha})` : `rgba(38,190,170,${bandAlpha})`;
        ctx.fillRect(left, 0, right - left, g.priceH);
        if (right - left > 76 && view.visible <= 300) {
          ctx.fillStyle = band.kind === "london" ? "rgba(232,200,119,.55)" : "rgba(38,190,170,.55)";
          ctx.font = "600 10px system-ui, sans-serif";
          ctx.fillText(band.kind === "london" ? t("sessionLondon") : t("sessionNewYork"), left + 6, 104);
          ctx.font = "11.5px system-ui, sans-serif";
        }
      }
    }
    // Volume
    const volTop = g.priceH;
    ctx.fillStyle = TEXT;
    ctx.fillText(chartType === "renko" || chartType === "baseline" ? `${t("volume")} · ${t("sourceCandles")}` : t("volume"), 58, volTop + 13);
    for (let i = g.start; i < g.end; i++) {
      const c = p.candles[i]!;
      const h = g.volMax ? (c.volume / g.volMax) * g.volH : 0;
      ctx.fillStyle = c.close >= c.open ? "rgba(38,166,154,.45)" : "rgba(239,83,80,.45)";
      ctx.fillRect(g.xForIndex(i) - g.step * 0.32, volTop + g.volH - h, Math.max(1, g.step * 0.64), h);
    }
    // Price-pane clip: candles + overlay indicators (EMA etc.) can
    // never escape into the volume/panes below (audit: EMA50 did).
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, g.plotW, g.priceH); ctx.clip();
    // Price series by chart type. Drawings/CLATS anchors are in
    // time+price space, so switching type never moves them; replay
    // passes a slice, so every type is replay-safe.
    if (chartType === "renko" || chartType === "baseline") {
      // drawn below in own-scale blocks; no candle bodies
    } else if (chartType === "line" || chartType === "area") {
      ctx.beginPath();
      for (let i = g.start; i < g.end; i++) {
        const x = g.xForIndex(i);
        const y = priceToY(g.scale, p.candles[i]!.close);
        if (i === g.start) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      if (chartType === "area") {
        const baseY = priceToY(g.scale, g.scale.min);
        ctx.lineTo(g.xForIndex(g.end - 1), baseY);
        ctx.lineTo(g.xForIndex(g.start), baseY);
        ctx.closePath();
        ctx.fillStyle = "rgba(90,167,232,.18)";
        ctx.fill();
        ctx.beginPath();
        for (let i = g.start; i < g.end; i++) {
          const x = g.xForIndex(i);
          const y = priceToY(g.scale, p.candles[i]!.close);
          if (i === g.start) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = "#5aa7e8";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.lineWidth = 1;
    } else {
      for (let i = g.start; i < g.end; i++) {
        const c = display[i]!;
        const x = g.xForIndex(i);
        const isLive = !p.replayMode && i === p.candles.length - 1;
        const color = c.close >= c.open ? UP : DOWN;
        ctx.strokeStyle = color;
        ctx.lineWidth = isLive ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(x, priceToY(g.scale, c.high));
        ctx.lineTo(x, priceToY(g.scale, c.low));
        ctx.stroke();
        if (chartType === "bars") {
          const tick = Math.max(2, g.step * 0.32);
          ctx.beginPath();
          ctx.moveTo(x - tick, priceToY(g.scale, c.open));
          ctx.lineTo(x, priceToY(g.scale, c.open));
          ctx.moveTo(x, priceToY(g.scale, c.close));
          ctx.lineTo(x + tick, priceToY(g.scale, c.close));
          ctx.stroke();
        } else {
          const y1 = priceToY(g.scale, Math.max(c.open, c.close));
          const y2 = priceToY(g.scale, Math.min(c.open, c.close));
          ctx.fillStyle = color;
          ctx.fillRect(x - g.step * 0.32, y1, Math.max(1, g.step * 0.64), Math.max(1, y2 - y1));
          if (isLive) {
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1;
            ctx.strokeRect(x - g.step * 0.32 - 1, y1 - 1, Math.max(1, g.step * 0.64) + 2, Math.max(1, y2 - y1) + 2);
          }
        }
        ctx.lineWidth = 1;
      }
    }
    // v0.30 Renko: bricks from visible closes, sequential across plot
    // (time axis stays candle time; brick size labelled in App).
    if (chartType === "renko") {
      const visible = p.candles.slice(g.start, g.end);
      const brickPct = p.renkoBrickPct ?? 0.5;
      const brickSize = renkoBrickFromPct(p.candles, brickPct);
      const bricks = renkoCandles(visible, brickSize);
      ctx.fillStyle = TEXT;
      ctx.fillText(`Renko · ${t("renkoBrick")} ${brickPct}% · ${fmt(brickSize)}`, 58, 86); // lane below pills+legend (v0.30.2)
      const bw = bricks.length ? g.plotW / Math.max(bricks.length, 1) : 0;
      bricks.forEach((b, i) => {
        const x = i * bw;
        const y1 = priceToY(g.scale, Math.max(b.open, b.close));
        const y2 = priceToY(g.scale, Math.min(b.open, b.close));
        ctx.fillStyle = b.close >= b.open ? UP : DOWN;
        ctx.fillRect(x + 0.5, y1, Math.max(1, bw - 1), Math.max(1, y2 - y1));
      });
    }
    // v0.30 Baseline: % from first visible close, own scale, zero line.
    if (chartType === "baseline") {
      const vals = baselineSeries(p.candles.slice(g.start, g.end));
      const nums = vals.filter((v): v is number => v !== null);
      if (nums.length) {
        const { mn, mx } = baselineScale(nums); // zero interior
        const span = mx - mn || 1;
        const yOf = (v: number) => g.priceH - ((v - mn) / span) * g.priceH;
        // Fill to the zero reference: teal above, red below.
        for (const [sign, fill] of [[1, "rgba(38,198,218,.16)"], [-1, "rgba(239,83,80,.16)"]] as const) {
          ctx.fillStyle = fill; ctx.beginPath(); let started = false;
          vals.forEach((v, i) => { if (v === null) return; const x = g.xForIndex(g.start + i); const y = yOf(sign > 0 ? Math.max(0, v) : Math.min(0, v)); if (!started) { ctx.moveTo(x, yOf(0)); ctx.lineTo(x, y); started = true; } else ctx.lineTo(x, y); });
          ctx.lineTo(g.xForIndex(g.end - 1), yOf(0)); ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = "rgba(185,198,214,.85)"; ctx.lineWidth = 1.2; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(54, yOf(0)); ctx.lineTo(g.plotW, yOf(0)); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
        ctx.fillStyle = "rgba(11,14,19,.88)"; ctx.fillRect(BASELINE_ZERO_PILL.x, yOf(0) - 8, BASELINE_ZERO_PILL.w, 15);
        ctx.fillStyle = "#e6edf5"; ctx.fillText("0%", BASELINE_ZERO_PILL.x + 5, yOf(0) + 3);
        ctx.strokeStyle = "#26c6da"; ctx.lineWidth = 1.8; ctx.beginPath();
        vals.forEach((v, i) => { if (v === null) return; const x = g.xForIndex(g.start + i); if (i === 0) ctx.moveTo(x, yOf(v)); else ctx.lineTo(x, yOf(v)); });
        ctx.stroke(); ctx.lineWidth = 1;
        ctx.fillStyle = "#26c6da"; ctx.fillText(`Baseline ${nums[nums.length - 1]!.toFixed(2)}%`, BASELINE_LABEL_X, 86); // v0.30.4 lane right of 0% pill, never overlaps it
      }
    }
    // v0.30 compare overlay (percent: both normalized; ratio: main/other).
    if (p.compareCandles?.length) {
      const cmp = compareSeries(p.candles, p.compareCandles, p.compareMode ?? "percent");
      const all = compareVisibleValues(cmp, g.start, g.end);
      if (all.length) {
        const mn = Math.min(...all); const mx = Math.max(...all);
        const yOf = (v: number) => compareScaleY(v, mn, mx, g.priceH); // v0.30.4 top lane below legend
        const drawLine = (series: (number | null)[], color: string) => {
          ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.beginPath(); let started = false;
          for (let i = g.start; i < g.end; i++) {
            const v = series[i]; if (v === null || v === undefined) { started = false; continue; }
            const x = g.xForIndex(i);
            if (!started) { ctx.moveTo(x, yOf(v)); started = true; } else ctx.lineTo(x, yOf(v));
          }
          ctx.stroke(); ctx.lineWidth = 1;
        };
        const ratio = (p.compareMode ?? "percent") === "ratio";
        // Own-scale ticks (left, faint gridlines) so values are readable.
        // Left axis lane INSIDE plot, right of the tool rail (v0.30.2:
        // ticks at x=4 sat under the rail and were invisible).
        ctx.font = "bold 10.5px system-ui, sans-serif";
        const tickVals = compareScaleTicks(mn, mx);
        const tickLabels = compareTickLabels(mn, mx, ratio ? "ratio" : "percent");
        tickVals.forEach((tick, ti) => {
          const y = yOf(tick);
          ctx.strokeStyle = "rgba(171,71,188,.22)"; ctx.setLineDash([2, 4]);
          ctx.beginPath(); ctx.moveTo(108, y); ctx.lineTo(g.plotW, y); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = "rgba(32,16,40,.88)"; ctx.fillRect(56, y - 8, 50, 15);
          ctx.strokeStyle = "rgba(171,71,188,.55)"; ctx.strokeRect(56.5, y - 7.5, 49, 14);
          ctx.fillStyle = "#e1bee7";
          ctx.fillText(tickLabels[ti]!, 60, y + 3.5);
        });
        ctx.font = "11.5px system-ui, sans-serif";
        if (!ratio) { ctx.setLineDash([5, 4]); drawLine(cmp.main, "#cfd8dc"); ctx.setLineDash([]); }
        drawLine(cmp.other, "#ab47bc");
        const lastOther = [...cmp.other].reverse().find((v) => v !== null);
        ctx.fillStyle = "#ab47bc";
        ctx.fillText(ratio
          ? `${p.mainLabel ?? ""}/${p.compareLabel ?? "Compare"} ${t("compareRatio")} ${lastOther != null ? lastOther.toFixed(2) : ""}`
          : `${p.compareLabel ?? "Compare"} ${lastOther != null ? lastOther.toFixed(2) : ""}%`, 58,
          chartType === "renko" || chartType === "baseline" ? 104 : 86); // stacked lane, never under pills
      }
    }
    // v0.30 visible volume profile: bars from right edge, POC/VA lines.
    for (const inst of p.indicators) {
      if (!inst.visible || inst.kind !== "vrvp") continue;
      const prof = volumeProfileVisible(p.candles, g.start, g.end, inst.params.period ?? 24);
      if (!prof) continue;
      const maxVol = Math.max(...prof.bins.map((b) => b.volume), 1);
      for (const bin of prof.bins) {
        const w = (bin.volume / maxVol) * Math.min(96, g.plotW * 0.16);
        const y1 = priceToY(g.scale, bin.high); const y2 = priceToY(g.scale, bin.low);
        ctx.fillStyle = "rgba(90,167,232,.28)";
        // Inside the plot with a label lane at the right edge — never
        // clipped by the price axis (v0.30.1 audit).
        ctx.fillRect(g.plotW - 42 - w, y1, w, Math.max(1, y2 - y1 - 1));
      }
      const vpColors: Record<string, string> = { POC: "#f0b90b", VAH: "#26a69a", VAL: "#ef5350" };
      for (const { price, label } of vpLinePrices(prof)) { const color = vpColors[label]!;
        const y = priceToY(g.scale, price);
        ctx.strokeStyle = color; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.plotW, y); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "rgba(11,14,19,.85)";
        ctx.fillRect(g.plotW - 40, y - 8, 38, 13);
        ctx.fillStyle = color; ctx.fillText(label, g.plotW - 36, y + 2);
      }
    }
    // Overlay instances (EMA/VWAP duplicates included), each with its
    // own color/params. Series read only the passed slice, so replay
    // shows exactly what was knowable at that bar.
    for (const inst of p.indicators) {
      if (!inst.visible || isPaneKind(inst.kind)) continue;
      if (chartType === "baseline") continue; // own % scale; price overlays would mislead
      const seriesList: { series: (number | null)[]; width: number; alpha: number; color?: string }[] =
        inst.kind === "ema" ? [{ series: emaSeries(p.candles, inst.params.period ?? 20, inst.params.source), width: 1.4, alpha: 1 }]
        : inst.kind === "sma" ? [{ series: smaSeries(p.candles, inst.params.period ?? 20, inst.params.source), width: 1.4, alpha: 1 }]
        : inst.kind === "bollinger" ? (() => {
            const b = bollingerSeries(p.candles, inst.params.period ?? 20, inst.params.mult ?? 2, inst.params.source);
            return [
              { series: b.upper, width: 1.1, alpha: 0.75 },
              { series: b.middle, width: 1.2, alpha: 0.9 },
              { series: b.lower, width: 1.1, alpha: 0.75 },
            ];
          })()
        : inst.kind === "ichimoku" ? (() => {
            const ich = ichimokuSeries(p.candles,
              inst.params.fast ?? 9, inst.params.slow ?? 26, inst.params.signal ?? 52);
            // Cloud fill between senkou spans (green above, red below).
            ctx.save(); ctx.setLineDash([]);
            for (let i = g.start; i + 1 < g.end; i++) {
              const a1 = ich.senkouA[i]; const b1 = ich.senkouB[i];
              const a2 = ich.senkouA[i + 1]; const b2 = ich.senkouB[i + 1];
              if (a1 == null || b1 == null || a2 == null || b2 == null) continue;
              ctx.fillStyle = a1 >= b1 ? "rgba(38,166,154,.13)" : "rgba(239,83,80,.13)";
              ctx.beginPath();
              ctx.moveTo(g.xForIndex(i), priceToY(g.scale, a1));
              ctx.lineTo(g.xForIndex(i + 1), priceToY(g.scale, a2));
              ctx.lineTo(g.xForIndex(i + 1), priceToY(g.scale, b2));
              ctx.lineTo(g.xForIndex(i), priceToY(g.scale, b1));
              ctx.closePath(); ctx.fill();
            }
            ctx.restore();
            // Distinct component colours (v0.28.1: all-teal lines
            // were indistinguishable from SMA20 in audit).
            return [
              { series: ich.tenkan, width: 1.1, alpha: 0.95, color: "#4fc3f7" },
              { series: ich.kijun, width: 1.4, alpha: 1, color: "#ff7043" },
              { series: ich.senkouA, width: 1, alpha: 0.8, color: "#26a69a" },
              { series: ich.senkouB, width: 1, alpha: 0.8, color: "#ef5350" },
              { series: ich.chikou, width: 1, alpha: 0.6, color: "#ab47bc" },
            ];
          })()
        : inst.kind === "supertrend" ? [{
            series: supertrendSeries(p.candles,
              inst.params.period ?? 10, inst.params.mult ?? 3).line,
            width: 1.6, alpha: 1,
          }]
        : inst.kind === "avwap" ? [{
            series: anchoredVwapSeries(p.candles,
              inst.params.anchor ?? p.candles[Math.max(0, g.start)]?.time ?? 0),
            width: 1.8, alpha: 1,
          }]
        : inst.kind === "vwapbands" ? (() => {
            const b = vwapBandsSeries(p.candles, inst.params.mult ?? 1);
            return [
              { series: b.upper, width: 1.1, alpha: 0.75 },
              { series: b.vwap, width: 1.6, alpha: 1 },
              { series: b.lower, width: 1.1, alpha: 0.75 },
            ];
          })()
        : inst.kind === "formula" ? [{
            series: formulaSeries(p.candles, inst.params.expression ?? "EMA(close,20)"),
            width: 1.6, alpha: 1,
          }]
        : inst.kind === "smc" ? []
        : inst.kind === "vrvp" ? []
        : [{ series: vwapSeries(p.candles), width: 1.6, alpha: 1 }];
      for (const { series, width, alpha, color } of seriesList) {
      ctx.strokeStyle = color ?? inst.color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      // Data-space band clip (v0.20.1): segments are cut at the price
      // pane edge before stroking, so EMA50 can never paint into
      // Volume even if canvas clip state is ever disturbed. Nulls
      // break the line (VWAP days, warm-up) as before.
      const points: ({ x: number; y: number } | null)[] = [];
      for (let i = g.start; i < g.end; i++) {
        const v = series[i];
        points.push(v == null ? null : { x: g.xForIndex(i), y: priceToY(g.scale, v) });
      }
      for (const path of polylineBandPaths(points, 0, g.priceH)) {
        ctx.beginPath();
        path.forEach((pt, j) => { if (j === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      ctx.globalAlpha = 1;
      }
    }
    // AVWAP anchor marker (v0.30.1): where the anchor sits is visible.
    for (const inst of p.indicators) {
      if (!inst.visible || inst.kind !== "avwap" || chartType === "baseline") continue;
      const anchorTime = inst.params.anchor ?? p.candles[Math.max(0, g.start)]?.time;
      if (anchorTime === undefined) continue;
      const idx = p.candles.findIndex((c) => c.time >= anchorTime);
      if (idx < g.start || idx >= g.end) continue;
      const x = g.xForIndex(idx);
      ctx.strokeStyle = inst.color; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x, g.priceH); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = inst.color;
      ctx.beginPath(); ctx.arc(x, 14, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillText(t("avwapAnchor"), x + 7, 17);
    }
    // SMC-lite (v0.32.0): OB-lite zones + BOS/CHoCH labels, honest
    // lite heuristic — confirmed swings only, no repaint.
    for (const inst of p.indicators) {
      if (!inst.visible || inst.kind !== "smc" || chartType === "baseline") continue;
      const smc = smcLite(p.candles, inst.params.period ?? 5);
      for (const zone of smc.orderBlocks.slice(-12)) {
        if (zone.createdIndex >= g.end || zone.invalidatedIndex !== null &&
            zone.invalidatedIndex < g.start) continue;
        const x1 = g.xForIndex(Math.max(g.start, zone.startIndex));
        const x2 = zone.invalidatedIndex !== null
          ? g.xForIndex(Math.min(g.end - 1, zone.invalidatedIndex)) : g.plotW;
        const y1 = priceToY(g.scale, zone.top);
        const y2 = priceToY(g.scale, zone.bottom);
        ctx.fillStyle = zone.direction === "bullish"
          ? "rgba(38,166,154,.14)" : "rgba(239,83,80,.14)";
        ctx.fillRect(x1, Math.min(y1, y2), Math.max(1, x2 - x1), Math.max(1, Math.abs(y2 - y1)));
        ctx.fillStyle = zone.direction === "bullish" ? UP : DOWN;
        ctx.font = "600 10px system-ui, sans-serif";
        ctx.fillText("OB lite", x1 + 3, Math.min(y1, y2) + 11);
      }
      ctx.font = "600 10.5px system-ui, sans-serif";
      for (const ev of smc.events) {
        if (ev.index < g.start || ev.index >= g.end) continue;
        const x = g.xForIndex(ev.index);
        const y = priceToY(g.scale, ev.level);
        ctx.strokeStyle = ev.direction === "bullish" ? UP : DOWN;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(Math.min(g.plotW, x + 48), y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = ev.direction === "bullish" ? UP : DOWN;
        ctx.fillText(ev.kind, x + 3, y - 4);
      }
      ctx.font = "11.5px system-ui, sans-serif";
    }
    ctx.restore(); // end price-pane clip
    // Pane instances stack below volume in list order (cap in geom).
    g.panes.forEach((inst, paneIdx) => {
      const top = g.priceH + g.volH + paneIdx * g.paneH;
      if (inst.kind === "rsi" || inst.kind === "rsidiv") {
        const period = inst.params.period ?? 14;
        const div = inst.kind === "rsidiv"
          ? rsiDivergenceSeries(p.candles, period) : null;
        const rsi = div ? div.rsi : rsiSeries(p.candles, period, inst.params.source);
        ctx.strokeStyle = GRID;
        for (const level of [30, 70]) {
          const y = top + g.paneH - (level / 100) * g.paneH;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.plotW, y); ctx.stroke();
        }
        ctx.strokeStyle = inst.color;
        ctx.beginPath();
        let started = false;
        for (let i = g.start; i < g.end; i++) {
          const v = rsi[i];
          if (v == null) continue;
          const x = g.xForIndex(i);
          const y = top + g.paneH - (v / 100) * g.paneH;
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        }
        ctx.stroke();
        if (div) {
          for (const m of div.markers) {
            if (m.index < g.start || m.index >= g.end) continue;
            const x = g.xForIndex(m.index);
            const y = top + g.paneH - (m.rsi / 100) * g.paneH;
            ctx.fillStyle = m.type === "bullish" ? UP : DOWN;
            ctx.beginPath();
            if (m.type === "bullish") {
              ctx.moveTo(x, y + 8); ctx.lineTo(x - 5, y + 16); ctx.lineTo(x + 5, y + 16);
            } else {
              ctx.moveTo(x, y - 8); ctx.lineTo(x - 5, y - 16); ctx.lineTo(x + 5, y - 16);
            }
            ctx.closePath(); ctx.fill();
            ctx.font = "600 9.5px system-ui, sans-serif";
            ctx.fillText(m.type === "bullish" ? "DIV+" : "DIV-", x + 6, y + 3);
            ctx.font = "11.5px system-ui, sans-serif";
          }
        }
        ctx.fillStyle = TEXT;
        const rsiLast = [...rsi].reverse().find((v) => v != null);
        ctx.fillText(rsiLast != null ? `${indicatorInstanceLabel(inst)} · ${rsiLast.toFixed(1)}` : indicatorInstanceLabel(inst), 58, top + 14);
      } else if (inst.kind === "macd") {
        const { macd, signal, histogram } = macdSeries(p.candles,
          inst.params.fast ?? 12, inst.params.slow ?? 26, inst.params.signal ?? 9, inst.params.source);
        let maxAbs = 0;
        for (let i = g.start; i < g.end; i++) {
          for (const v of [macd[i], signal[i], histogram[i]]) {
            if (v != null) maxAbs = Math.max(maxAbs, Math.abs(v));
          }
        }
        if (maxAbs > 0) {
          const midY = top + g.paneH / 2;
          const yFor = (v: number) => midY - (v / maxAbs) * (g.paneH / 2 - 4);
          ctx.strokeStyle = GRID;
          ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(g.plotW, midY); ctx.stroke();
          for (let i = g.start; i < g.end; i++) {
            const h = histogram[i];
            if (h == null) continue;
            ctx.fillStyle = h >= 0 ? "rgba(38,166,154,.55)" : "rgba(239,83,80,.55)";
            const y = yFor(h);
            ctx.fillRect(g.xForIndex(i) - g.step * 0.32, Math.min(y, midY),
              Math.max(1, g.step * 0.64), Math.max(1, Math.abs(midY - y)));
          }
          for (const [series, color] of [[macd, inst.color], [signal, "#ff9800"]] as const) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            let started = false;
            for (let i = g.start; i < g.end; i++) {
              const v = series[i];
              if (v == null) continue;
              const x = g.xForIndex(i); const y = yFor(v);
              if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.lineWidth = 1;
          }
        }
        ctx.fillStyle = TEXT;
        const mLast = [...macd].reverse().find((v) => v != null);
        const sLast = [...signal].reverse().find((v) => v != null);
        ctx.fillText(
          indicatorInstanceLabel(inst) +
          (mLast != null ? ` · ${mLast.toFixed(2)}` : "") +
          (sLast != null ? ` / ${sLast.toFixed(2)}` : ""),
          58, top + 14);
      } else {
        // ATR / Stochastic / ADX / CCI / Williams / OBV panes.
        const period = inst.params.period ?? 14;
        const lines: { series: (number | null)[]; color: string }[] =
          inst.kind === "atr" ? [{ series: atrSeries(p.candles, period), color: inst.color }]
          : inst.kind === "stochastic" ? (() => {
              const st = stochasticSeries(p.candles, period, inst.params.smooth ?? 3);
              return [{ series: st.k, color: inst.color }, { series: st.d, color: "#ff9800" }];
            })()
          : inst.kind === "cci" ? [{ series: cciSeries(p.candles, period), color: inst.color }]
          : inst.kind === "williams" ? [{ series: williamsRSeries(p.candles, period), color: inst.color }]
          : inst.kind === "obv" ? [{ series: obvSeries(p.candles), color: inst.color }]
          : (() => {
              const a = adxSeries(p.candles, period);
              return [
                { series: a.adx, color: inst.color },
                { series: a.plusDi, color: UP },
                { series: a.minusDi, color: DOWN },
              ];
            })();
        const fixed = inst.kind === "stochastic" ? { min: 0, max: 100 }
          : inst.kind === "adx" ? { min: 0, max: 100 }
          : inst.kind === "williams" ? { min: -100, max: 0 } : null;
        let lo = fixed?.min ?? Infinity;
        let hi = fixed?.max ?? -Infinity;
        if (!fixed) {
          for (const { series } of lines) {
            for (let i = g.start; i < g.end; i++) {
              const v = series[i];
              if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
            }
          }
          if (!isFinite(lo)) { lo = 0; hi = 1; }
          const padV = (hi - lo) * 0.1 || 1;
          lo -= padV; hi += padV;
          if (inst.kind === "cci") { lo = Math.min(lo, -120); hi = Math.max(hi, 120); }
        }
        const yFor = (v: number) => top + g.paneH - ((v - lo) / (hi - lo)) * g.paneH;
        const guideLevels = inst.kind === "stochastic" ? [20, 80]
          : inst.kind === "williams" ? [-20, -80]
          : inst.kind === "cci" ? [100, -100] : [];
        if (guideLevels.length > 0) {
          ctx.strokeStyle = GRID;
          for (const level of guideLevels) {
            ctx.beginPath(); ctx.moveTo(0, yFor(level)); ctx.lineTo(g.plotW, yFor(level)); ctx.stroke();
          }
        }
        for (const { series, color } of lines) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          let started = false;
          for (let i = g.start; i < g.end; i++) {
            const v = series[i];
            if (v == null) continue;
            const x = g.xForIndex(i); const y = yFor(v);
            if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.lineWidth = 1;
        }
        ctx.fillStyle = TEXT;
        const lastV = [...lines[0]!.series].reverse().find((v) => v != null);
        ctx.fillText(
          indicatorInstanceLabel(inst) + (lastV != null ? ` · ${fmt(lastV)}` : ""),
          58, top + 14);
      }
    });

    // Pane separators
    ctx.strokeStyle = "rgba(148,163,184,.22)";
    ctx.beginPath(); ctx.moveTo(0, g.priceH); ctx.lineTo(g.plotW, g.priceH); ctx.stroke();
    g.panes.forEach((_, i) => { const y = g.priceH + g.volH + i * g.paneH; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.plotW, y); ctx.stroke(); });
    // Last-price line across the plot — price pane only; a manual
    // pan can push lastY into Volume, where it must not paint.
    const liveColor = last.close >= last.open ? UP : DOWN;
    if (lastY >= 0 && lastY <= g.priceH) {
      ctx.strokeStyle = liveColor;
      ctx.globalAlpha = 0.65;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(0, lastY); ctx.lineTo(g.plotW, lastY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Chart labels (CLATS marks, user level text/prices, Fibonacci
    // levels, text drawings) are queued at their EXACT anchor and
    // painted there (v0.20.3, Founder literal requirement): no
    // deconfliction displacement, clustering, merging, clamping or
    // leader lines. Overlap hides lower-priority labels only, and
    // the hidden count is shown in the chip. Pan/zoom therefore
    // moves every shown label with the identical transform as its
    // candle/line/tool — attached together, always.
    interface QueuedLabel {
      id: string; text: string; x: number; y: number;
      width: number; height: number;
      color: string; font: string; priority: number; alpha: number;
      align?: "left" | "center" | "right";
      /** User-authored label: always shown, painted last (v0.20.4). */
      alwaysShow?: boolean;
      /** Stronger pill background (measure readout readability). */
      pill?: boolean;
    }
    const labelQueue: QueuedLabel[] = [];
    const queueLabel = (l: Omit<QueuedLabel, "id" | "alpha" | "width" | "height"> & { alpha?: number }) => {
      // Off-plot anchors are off-screen, not hidden: never queue or
      // count them (off-screen CLATS marks counted in panel only).
      if (l.y < 0 || l.y > g.priceH) return;
      const prevFont = ctx.font;
      ctx.font = l.font;
      const width = ctx.measureText(l.text).width;
      ctx.font = prevFont;
      const height = Number(/([0-9.]+)px/.exec(l.font)?.[1] ?? 11.5);
      labelQueue.push({
        alpha: ctx.globalAlpha, ...l, width, height,
        id: `lbl-${labelQueue.length}`,
      });
    };
    const labelBg = (text: string, x: number, y: number, align: CanvasTextAlign = "left", pill = false) => {
      const w = ctx.measureText(text).width;
      const px = Number(/([0-9.]+)px/.exec(ctx.font)?.[1] ?? 11.5);
      const h = Math.max(14, px + 5);
      const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
      ctx.save(); ctx.setLineDash([]);
      ctx.fillStyle = pill ? "rgba(8,12,18,.94)" : "rgba(8,12,18,.78)";
      ctx.beginPath(); ctx.roundRect(left - 5, y - px - 3, w + 10, h + 2, 5); ctx.fill();
      if (pill) { ctx.strokeStyle = "rgba(240,185,11,.5)"; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();
    };
    // Drawings (+ in-progress draft preview)
    const drawOne = (d: Drawing | Draft, isDraft: boolean) => {
      const A = xyOf(g, d.a);
      const rawB = xyOf(g, d.b);
      const ext = !isDraft && "extendRight" in d && d.extendRight === true;
      const B = !ext ? rawB
        : d.kind === "rectangle" ? { x: Math.max(rawB.x, g.plotW), y: rawB.y }
        : d.kind === "trendline" || d.kind === "channel" ? extendSegmentToRight(A, rawB, g.plotW)
        : rawB;
      const clatsLabel = !isDraft && "source" in d && d.source === "clats" ? d.text : undefined;
      const selected = !isDraft && "id" in d && (d.id === p.selectedId || (p.selectedIds?.includes(d.id) ?? false));
      const st = isDraft ? p.style : drawingStyle(d as Drawing);
      ctx.strokeStyle = st.color;
      ctx.fillStyle = st.color;
      ctx.lineWidth = st.width + (selected ? 0.8 : 0);
      ctx.setLineDash(st.lineStyle === "dashed" ? [8, 5] : st.lineStyle === "dotted" ? [2, 4] : []);
      const fillShape = (path: () => void) => {
        if ((st.fillOpacity ?? 0.14) <= 0) { path(); ctx.stroke(); return; }
        ctx.save();
        ctx.setLineDash([]);
        const opacity = st.fillOpacity ?? 0.14;
        ctx.fillStyle = hexToRgba(st.fillColor ?? st.color, opacity);
        path();
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = st.color;
        path();
        ctx.stroke();
      };
      if (d.kind === "trendline" || d.kind === "arrow") {
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        if (d.kind === "arrow") {
          const [w1, w2] = arrowHeadPoints(A, B, 13);
          ctx.save(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(w1.x, w1.y); ctx.lineTo(w2.x, w2.y);
          ctx.closePath(); ctx.fill(); ctx.restore();
        }
      } else if (d.kind === "ray" || d.kind === "extended") {
        const seg = extendedLineSegmentPx(A, B, g.plotW, d.kind);
        ctx.beginPath(); ctx.moveTo(seg.p1.x, seg.p1.y);
        ctx.lineTo(seg.p2.x, seg.p2.y); ctx.stroke();
      } else if (d.kind === "measure") {
        // Persistent measure (counts toward the 500 cap, labelled):
        // dashed connector + readout anchored at b, zero displacement.
        ctx.save(); ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, A.y);
        ctx.moveTo(B.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        ctx.restore();
        const m = measureReadout(d.a, d.b, INTERVAL_MS[p.interval]);
        const sign = m.deltaPrice >= 0 ? "+" : "";
        const mText = `${sign}${fmt(m.deltaPrice)} (${sign}${m.deltaPct.toFixed(2)}%) · ${t("measureBars", { n: m.bars })}`;
        // Full readout always fits (phone audit: only delta showed):
        // flip to the fitting side of B, pill background readable.
        ctx.save(); ctx.font = "600 11.5px system-ui, sans-serif";
        const mW = ctx.measureText(mText).width; ctx.restore();
        const mAt = measureLabelLayout(B.x, mW, g.plotW);
        queueLabel({
          text: mText,
          x: mAt.x, y: B.y - 6, color: st.color, align: mAt.align, pill: true,
          font: "600 11.5px system-ui, sans-serif", priority: 5, alwaysShow: true,
        });
      } else if (d.kind === "fibext") {
        const cAnchor = ("c" in d && d.c) ? d.c : d.b;
        const C = xyOf(g, cAnchor);
        const lines = fibExtensionLines(d.a, d.b, cAnchor);
        const x1 = Math.min(C.x, B.x);
        const x2 = Math.max(C.x, B.x, g.plotW * 0.98);
        ctx.save(); ctx.setLineDash([3, 4]); ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y);
        ctx.lineTo(C.x, C.y); ctx.stroke(); ctx.restore();
        for (const { level, price } of lines) {
          const y = priceToY(g.scale, price);
          ctx.globalAlpha = level === 1.618 ? 0.98 : 0.85;
          ctx.lineWidth = st.width + (level === 1.618 ? 0.8 : 0);
          ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
          ctx.globalAlpha = 1;
          queueLabel({
            text: `${(level * 100).toFixed(1)}% · ${fmt(price)}`,
            x: x1 + 4, y: y - 3, color: st.color,
            font: "11.5px system-ui, sans-serif", priority: 2,
          });
        }
        ctx.lineWidth = st.width;
      } else if (d.kind === "channel") {
        const cAnchor = ("c" in d && d.c) ? d.c : { time: d.a.time, price: d.a.price - (g.scale.max - g.scale.min) * 0.15 };
        const { a2, b2 } = channelParallel(d.a, d.b, cAnchor);
        const A2 = xyOf(g, a2);
        const rawB2 = xyOf(g, b2);
        // CLATS channels run to the right edge, both lines parallel.
        const B2 = ext ? extendSegmentToRight(A2, rawB2, g.plotW) : rawB2;
        fillShape(() => {
          ctx.beginPath();
          ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(B2.x, B2.y); ctx.lineTo(A2.x, A2.y);
          ctx.closePath();
        });
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(A2.x, A2.y); ctx.lineTo(B2.x, B2.y); ctx.stroke();
      } else if (d.kind === "hline") {
        const span = hlineSpanPx(hlineExtentOf(d), A, B, g.plotW);
        ctx.beginPath(); ctx.moveTo(span.x1, A.y); ctx.lineTo(span.x2, A.y); ctx.stroke();
        if (clatsLabel) {
          const label = `${clatsLabel} · ${fmt(d.a.price)}`;
          // v0.36.7: line spans the plot but its anchor time is
          // often far left of the viewport, so the label was
          // excluded and visible lines sat unlabeled (XAUUSD spot).
          // Keep label on the line, x inside the visible plot.
          ctx.save(); ctx.font = "11.5px system-ui, sans-serif";
          const lw = ctx.measureText(label).width; ctx.restore();
          queueLabel({
            text: label, x: clatsLabelX(A.x + 6, lw, g.plotW), y: A.y - 4,
            color: st.color, font: "11.5px system-ui, sans-serif", priority: 3,
          });
        } else {
          const pos = !isDraft && "labelPos" in d ? d.labelPos : undefined;
          const extent = hlineExtentOf(d);
          // Price tag anchored with the label (v0.20.6), opposite
          // side of the anchor point so the two never overlap and
          // neither is screen-pinned: label right -> price left of
          // anchor; label left -> price right; centre -> price
          // centred below the line. Segment: at segment start.
          const lp = pos ?? "right";
          const priceAnchor = extent === "segment"
            ? { x: span.x1 + 6, y: A.y - 4, align: "left" as const }
            : lp === "left"
              ? { x: A.x + 6, y: A.y - 4, align: "left" as const }
              : lp === "center"
                ? { x: A.x, y: A.y + 16, align: "center" as const }
                : { x: A.x - 6, y: A.y - 4, align: "right" as const };
          queueLabel({
            text: fmt(d.a.price), x: priceAnchor.x, y: priceAnchor.y, color: st.color,
            font: "11.5px system-ui, sans-serif", priority: 3, align: priceAnchor.align,
          });
        }
      } else if (d.kind === "vline") {
        ctx.beginPath(); ctx.moveTo(A.x, 0); ctx.lineTo(A.x, g.priceH); ctx.stroke();
        const label = new Date(d.a.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        queueLabel({
          text: label, x: A.x + 4, y: 14, color: st.color,
          font: "11.5px system-ui, sans-serif", priority: 3,
        });
      } else if (isPositionKind(d.kind)) {
        // Long/short position: a=entry, b=target, c=stop (draft derives
        // the default stop live so R:R previews while dragging).
        const stopPrice = (!isDraft && "c" in d && d.c) ? d.c.price
          : defaultPositionStop(d.kind, d.a.price, d.b.price);
        const stopY = priceToY(g.scale, stopPrice);
        const x1 = Math.min(A.x, B.x); const x2 = Math.max(A.x, B.x);
        const long = d.kind === "longposition";
        ctx.save(); ctx.setLineDash([]);
        // Reward zone entry->target, risk zone entry->stop. Colours are
        // fixed semantics (green reward / red risk), user colour = lines.
        ctx.fillStyle = "rgba(38,166,154,.16)";
        ctx.fillRect(x1, Math.min(A.y, B.y), Math.max(1, x2 - x1), Math.abs(B.y - A.y));
        ctx.fillStyle = "rgba(239,83,80,.16)";
        ctx.fillRect(x1, Math.min(A.y, stopY), Math.max(1, x2 - x1), Math.abs(stopY - A.y));
        ctx.restore();
        ctx.strokeStyle = st.color;
        ctx.beginPath(); ctx.moveTo(x1, A.y); ctx.lineTo(x2, A.y); ctx.stroke();
        ctx.strokeStyle = UP;
        ctx.beginPath(); ctx.moveTo(x1, B.y); ctx.lineTo(x2, B.y); ctx.stroke();
        ctx.strokeStyle = DOWN;
        ctx.beginPath(); ctx.moveTo(x1, stopY); ctx.lineTo(x2, stopY); ctx.stroke();
        ctx.strokeStyle = st.color;
        // Labels anchored to their data anchors (zero displacement):
        // entry at a, target at b, stop at the stop anchor point;
        // R:R summary anchored at entry, offset above/below by side.
        const m = positionMath(d.kind, d.a.price, d.b.price, stopPrice);
        const rrText = m.rr === null ? "R:R —" : `R:R ${m.rr.toFixed(2)}`;
        const side = long ? t("toolLong") : t("toolShort");
        // Summary is ALWAYS visible while the entry anchor is
        // on-plot (v0.23.3): longest variant that fits an alignment
        // around the anchor. Real phone plot is ~296px CSS, where
        // the full text fits neither side mid-chart (v0.23.2 audit
        // FAIL) — shorter variants keep R:R on screen, anchored.
        // alwaysShow: prioritised over Entry/Target/Stop and user
        // labels in collisions; gated to on-plot anchors here so
        // it never paints under the rail or past the axis.
        if (A.x >= 0 && A.x <= g.plotW) {
          const pct = `${m.targetPct >= 0 ? "+" : ""}${m.targetPct.toFixed(2)}%`;
          const variants = [
            `${side} · ${rrText} · ${pct}`,
            `${rrText} · ${pct}`,
            rrText,
          ];
          const prevFont = ctx.font;
          ctx.font = "600 11.5px system-ui, sans-serif";
          const widths = variants.map((v) => ctx.measureText(v).width);
          ctx.font = prevFont;
          const at = positionSummaryLayout(A.x, widths, g.plotW);
          queueLabel({
            text: variants[at.variant]!,
            x: at.x, y: A.y + (long ? 16 : -8), color: st.color,
            font: "600 11.5px system-ui, sans-serif", priority: 5,
            align: at.align, alwaysShow: true,
          });
        }
        // +12 clears the selection handle at the anchor (v0.23.2:
        // handles covered the labels' first letter while selected).
        queueLabel({
          text: `${t("posEntry")} ${fmt(d.a.price)}`,
          x: x1 + 12, y: A.y - 4, color: st.color,
          font: "11.5px system-ui, sans-serif", priority: 4,
        });
        queueLabel({
          text: `${t("posTarget")} ${fmt(d.b.price)}`,
          x: x1 + 12, y: B.y + (long ? -4 : 14), color: UP,
          font: "11.5px system-ui, sans-serif", priority: 4,
        });
        queueLabel({
          text: `${t("posStop")} ${fmt(stopPrice)} · ${m.stopPct.toFixed(2)}%`,
          x: x1 + 12, y: stopY + (long ? 14 : -4), color: DOWN,
          font: "11.5px system-ui, sans-serif", priority: 4,
        });
      } else if (d.kind === "arc") {
        const cAnchor = ("c" in d && d.c) ? d.c : defaultArcControl(d.a, d.b);
        const C = xyOf(g, cAnchor);
        const pts = arcPoints(A, B, C, 48);
        ctx.beginPath();
        pts.forEach((pt, i) => { if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
        ctx.stroke();
      } else if (d.kind === "pitchfork" || d.kind === "fibchannel") {
        const cAnchor = ("c" in d && d.c) ? d.c : d.kind === "pitchfork" ? defaultPitchforkThird(d.a, d.b) : defaultFibChannelThird(d.a, d.b);
        const C = xyOf(g, cAnchor);
        const segs = d.kind === "pitchfork" ? pitchforkSegmentsPx(A, B, C, g.plotW) : fibChannelSegmentsPx(A, B, C, st.fib, g.plotW);
        for (const seg of segs) { ctx.beginPath(); ctx.moveTo(seg.p1.x, seg.p1.y); ctx.lineTo(seg.p2.x, seg.p2.y); ctx.stroke(); }
        ctx.save(); ctx.setLineDash([3,4]); ctx.globalAlpha=.5; ctx.beginPath(); ctx.moveTo(A.x,A.y); ctx.lineTo(B.x,B.y); ctx.lineTo(C.x,C.y); ctx.stroke(); ctx.restore();
      } else if (d.kind === "rectangle") {
        fillShape(() => { ctx.beginPath(); ctx.rect(Math.min(A.x, B.x), Math.min(A.y, B.y), Math.abs(B.x - A.x), Math.abs(B.y - A.y)); });
      } else if (d.kind === "ellipse") {
        const e = ellipseParams(A, B);
        fillShape(() => { ctx.beginPath(); ctx.ellipse(e.cx, e.cy, Math.max(1, e.rx), Math.max(1, e.ry), 0, 0, Math.PI * 2); });
      } else if (d.kind === "triangle") {
        const [v1, v2, v3] = triangleVertices(A, B);
        fillShape(() => {
          ctx.beginPath();
          ctx.moveTo(v1.x, v1.y); ctx.lineTo(v2.x, v2.y); ctx.lineTo(v3.x, v3.y);
          ctx.closePath();
        });
      } else if (d.kind === "fib") {
        const fib = st.fib;
        const lines = fibLevelLines(d.a, d.b, fib);
        const x1 = Math.min(A.x, B.x);
        const x2 = fib?.extend ? g.plotW : Math.max(A.x, B.x);
        // Faint background bands between levels, tinted per level.
        for (let i = 0; i + 1 < lines.length; i++) {
          const y1 = priceToY(g.scale, lines[i]!.price);
          const y2 = priceToY(g.scale, lines[i + 1]!.price);
          ctx.save(); ctx.setLineDash([]);
          ctx.fillStyle = hexToRgba(lines[i]!.color, 0.05);
          ctx.fillRect(x1, Math.min(y1, y2), Math.max(0, x2 - x1), Math.abs(y2 - y1));
          ctx.restore();
        }
        // Swing diagonal so direction (which end is 0%) is visible.
        ctx.save(); ctx.setLineDash([3, 4]); ctx.globalAlpha = 0.5;
        ctx.strokeStyle = st.color; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        ctx.restore();
        for (const { level, price, color } of lines) {
          const y = priceToY(g.scale, price);
          ctx.strokeStyle = color;
          ctx.globalAlpha = level === 0.618 ? 0.98 : 0.85;
          ctx.lineWidth = st.width + (level === 0.618 ? 0.8 : 0);
          ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
          ctx.globalAlpha = 1;
          if (fib?.showLabels !== false) {
            const text = `${(level * 100).toFixed(1)}% · ${fmt(price)}`;
            ctx.font = "11.5px system-ui, sans-serif";
            queueLabel({
            text,
            x: x1 + 4, y: y - 3, color,
            font: "11.5px system-ui, sans-serif", priority: 2,
            alpha: level === 0.618 ? 0.98 : 0.85,
            });
          }
        }
        ctx.strokeStyle = st.color;
      } else if (d.kind === "text") {
        // Painted exactly at its anchor (time/price), like every
        // other label: no clamp sticking at plot edges while
        // panning. Highest priority — user text is never hidden
        // behind a system label.
        const text = ("text" in d ? d.text : "") ?? "";
        if (text) queueLabel({
          text, x: A.x, y: A.y, color: st.color,
          font: textFontString(st.textSize, st.textFont, st.textBold),
          priority: 6, alwaysShow: true,
        });
      }
      // User label on any non-text tool (e.g. "4H support" on hline).
      // Highest priority + alwaysShow (v0.20.4): live audit found it
      // invisible Left/Centre/Right after Save until the line was
      // dragged — anchored selection could hide it behind its own
      // price tag, another label, or the hidden-count chip obstacle.
      // It now renders immediately on the Save redraw, every time.
      if (!isDraft && d.kind !== "text" && !clatsLabel && "text" in d && d.text) {
        const anchor = labelAnchor(d.kind, st.labelPos, A, B, g.plotW,
          d.kind === "hline" ? hlineSpanPx(hlineExtentOf(d), A, B, g.plotW) : undefined,
          d.kind === "hline" ? hlineExtentOf(d) : undefined);
        queueLabel({
          text: d.text, x: anchor.x, y: anchor.y, color: st.color,
          font: textFontString(st.textSize, st.textFont, st.textBold),
          priority: 6, align: anchor.align, alwaysShow: true,
        });
      }
      if (clatsLabel && (d.kind === "rectangle" || d.kind === "trendline" || d.kind === "channel")) {
        ctx.save(); ctx.setLineDash([]);
        ctx.font = "600 11px system-ui, sans-serif";
        const w = ctx.measureText(clatsLabel).width;
        const rawLx = d.kind === "rectangle" ? Math.min(A.x, B.x) + 4 : (A.x + rawB.x) / 2 - w / 2;
        queueLabel({
          text: clatsLabel, x: clatsLabelX(rawLx, w, g.plotW),
          y: d.kind === "rectangle" ? Math.min(A.y, B.y) + 11 : Math.min(A.y, rawB.y) - 4,
          color: st.color, font: "600 11px system-ui, sans-serif",
          priority: 2,
        });
        ctx.restore();
      }
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
    };
    // Drawings + CLATS overlay + draft are price-space: clip to the
    // price pane (v0.20.1). They previously painted under only the
    // outer plot clip, so a gold trendline/channel/fib diagonal
    // could cross Volume exactly like the reported EMA50 escape.
    // Labels are queued here but painted after restore, bounded by
    // the label layout; handles paint last, outside this clip.
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, g.plotW, g.priceH); ctx.clip();
    for (const d of p.overlay ?? []) {
      ctx.globalAlpha = d.faded ? 0.35 : 0.9;
      drawOne(d, false);
      ctx.globalAlpha = 1;
    }
    for (const d of p.drawings) if (!d.hidden) drawOne(d, false);
    if (draft) drawOne(draft, true);
    // Alert lines above drawings (they are live commitments), still
    // price-pane clipped; badges/tags/edge pills paint later.
    for (const line of alertLines) {
      if (line.kind === "rsi") continue;
      ctx.save();
      ctx.strokeStyle = ALERT_COLOR;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      if (line.kind === "trendline" && line.trendline) {
        const A = xyOf(g, line.trendline.a);
        const B = xyOf(g, line.trendline.b);
        const slope = B.x === A.x ? 0 : (B.y - A.y) / (B.x - A.x);
        ctx.moveTo(0, A.y - slope * A.x);
        ctx.lineTo(g.plotW, A.y + slope * (g.plotW - A.x));
      } else {
        const y = priceToY(g.scale, line.price);
        ctx.moveTo(0, y); ctx.lineTo(g.plotW, y);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore(); // end drawings price-pane clip
    // Bell badges at the right end of each on-plot alert line.
    for (const line of alertLines) {
      if (line.kind === "rsi") continue;
      const y = priceToY(g.scale, line.price);
      if (y < 10 || y > g.priceH - 10) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(g.plotW - 14, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(11,14,19,.92)"; ctx.fill();
      ctx.strokeStyle = ALERT_COLOR; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.font = "9px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("🔔", g.plotW - 14, y + 3.5);
      ctx.restore();
    }
    // RSI alert threshold in its pane (matching period preferred).
    for (const line of alertLines) {
      if (line.kind !== "rsi" || line.rsiThreshold === undefined) continue;
      const paneIdx = g.panes.findIndex((i) => i.kind === "rsi"
        && (i.params.period ?? 14) === (line.rsiPeriod ?? 14));
      const idx = paneIdx >= 0 ? paneIdx
        : g.panes.findIndex((i) => i.kind === "rsi");
      if (idx < 0) continue; // no RSI pane: no fake price line
      const top = g.priceH + g.volH + idx * g.paneH;
      const y = top + g.paneH - (line.rsiThreshold / 100) * g.paneH;
      ctx.save();
      ctx.strokeStyle = ALERT_COLOR; ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.2; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.plotW, y); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      const label = `🔔 RSI ${line.rsiThreshold}`;
      ctx.font = "600 10px system-ui, sans-serif";
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = "rgba(11,14,19,.92)";
      ctx.beginPath();
      ctx.roundRect(g.plotW - w - 4, y - 9, w, 18, 4); ctx.fill();
      ctx.strokeStyle = ALERT_COLOR; ctx.stroke();
      ctx.fillStyle = ALERT_COLOR; ctx.textAlign = "center";
      ctx.fillText(label, g.plotW - w / 2 - 4, y + 3.5);
      ctx.restore();
    }

    // Select shown labels at their exact anchors. Deterministic
    // priority order (user label/text 6 alwaysShow > user price/vline
    // 3 > CLATS level/fib 2 > CLATS zone 1, input order ties);
    // overlapping lower-priority labels are hidden, never moved.
    // alwaysShow user labels are never hidden (v0.20.4).
    const selection = selectAnchoredLabels(labelQueue, {
      visibleTop: 0, visibleBottom: g.priceH,
      // Clear of the tool rail (48-52px) and price axis: system
      // labels hide rather than slide under the rail unreadable.
      visibleLeft: 54, visibleRight: g.plotW,
    });
    const byId = new Map(labelQueue.map((l) => [l.id, l]));
    const paintLabel = (placed: (typeof selection.placed)[number]) => {
      const l = byId.get(placed.id)!;
      ctx.save();
      ctx.setLineDash([]);
      ctx.globalAlpha = l.alpha;
      ctx.font = l.font;
      ctx.textAlign = l.align ?? "left";
      labelBg(l.text, placed.x, placed.y, l.align ?? "left", l.pill);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, placed.x, placed.y);
      ctx.textAlign = "left";
      ctx.restore();
    };
    // Paint system/price labels in input order at exact anchors,
    // then the hidden-count chip, then user labels LAST (v0.20.4):
    // a user label is never covered by its own price tag, another
    // label, or the chip — it is visible immediately after Save,
    // with no drag needed to reveal it.
    for (const placed of selection.placed) {
      if (!byId.get(placed.id)!.alwaysShow) paintLabel(placed);
    }
    if (hiddenLabelsRef.current !== selection.hiddenIds.length) {
      hiddenLabelsRef.current = selection.hiddenIds.length;
      setHiddenLabels(selection.hiddenIds.length);
    }
    for (const placed of selection.placed) {
      if (byId.get(placed.id)!.alwaysShow) paintLabel(placed);
    }
    ctx.font = "11.5px system-ui, sans-serif";

    // Crosshair
    if (hover && p.tool === "cursor") {
      ctx.strokeStyle = "rgba(139,152,169,.55)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hover.x, 0); ctx.lineTo(hover.x, g.plotH - TIME_AXIS_H);
      ctx.moveTo(0, hover.y); ctx.lineTo(g.plotW, hover.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Synced crosshair from another grid pane (v0.29): vertical
    // time line only — price is this pane's own scale, never faked.
    if (p.syncCrosshairTime != null && p.tool === "cursor") {
      const sx = g.xForIndex(
        timeToIndex(p.candles, p.interval, p.syncCrosshairTime));
      if (sx >= 0 && sx <= g.plotW) {
        ctx.strokeStyle = "rgba(240,185,11,.65)";
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(sx, 0); ctx.lineTo(sx, g.plotH - TIME_AXIS_H);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();

    // Price axis labels, skipping any that would sit under the price
    // chip or the LIVE/REPLAY pill (pill overlapped an axis label live).
    // De-stacked axis stack: LIVE pill (15) / price chip (20) / time
    // (14), each its own box with gaps — never one stacked box.
    const stackH = 15 + 3 + 20 + 2 + 14;
    const stackTopPre = Math.max(0, Math.min(g.plotH - TIME_AXIS_H - stackH, lastY - 28));
    const chipYPre = stackTopPre + 18;
    const feedYPre = stackTopPre;
    ctx.fillStyle = TEXT;
    for (const price of gridPrices) {
      const ay = priceToY(g.scale, price) + 4;
      if (ay < 12) continue; // only the truly clipped top label
      if (ay > feedYPre - 2 && ay < feedYPre + stackH + 6) continue;
      ctx.fillText(fmt(price), g.plotW + 8, ay);
    }
    g.panes.forEach((inst, i) => {
      if (inst.kind !== "rsi" && inst.kind !== "stochastic") return;
      const top = g.priceH + g.volH + i * g.paneH;
      for (const level of inst.kind === "rsi" ? [30, 70] : [20, 80]) {
        ctx.fillText(String(level), g.plotW + 8, top + g.paneH - (level / 100) * g.paneH + 4);
      }
    });
    // Time axis labels: collect candidates, then width-aware spacing
    // deconfliction (long date+time labels reserve full width), never
    // under the rail (left) or clipped at the price axis (right).
    const maxLabels = Math.max(4, Math.floor(g.plotW / 56));
    const labelEvery = Math.max(1, Math.ceil(view.visible / maxLabels));
    ctx.font = "11.5px system-ui, sans-serif";
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const tzLabel = tz === "Asia/Kuwait" ? (p.lang === "ar" ? "الكويت GMT+3" : "Kuwait GMT+3") : tz.replace("_", " ");
    ctx.font = "10px system-ui, sans-serif";
    const tzReserve = 50 + ctx.measureText(tzLabel).width + 10;
    const timeCandidates: { x: number; w: number; label: string; day: number }[] = [];
    let lastLabelDay = -1;
    // Epoch-aligned cadence (v0.27.1): regular rhythm while panning,
    // edge labels skipped instead of clamped/displaced.
    const labelIndices = alignedTimeLabelIndices(
      p.candles.map((c) => c.time), INTERVAL_MS[p.interval],
      labelEvery, g.start, g.end);
    for (const i of labelIndices) {
      const c = p.candles[i];
      if (!c) continue;
      const d = new Date(c.time);
      const day = d.getDate();
      const kind = timeAxisLabelKind(p.interval);
      const withDate = kind === "time" && day !== lastLabelDay;
      // Monthly: "Dec 2026" — never a repeated clock time (v0.28.0
      // audit: 1M axis repeated "03:00 AM"). Weekly/daily: dates.
      const label = kind === "month"
        ? d.toLocaleDateString(dateLocale(p.lang), { month: "short", year: "numeric" })
        : kind === "date"
          ? d.toLocaleDateString(dateLocale(p.lang), { day: "numeric", month: "short", ...(p.interval === "1w" ? { year: "2-digit" as const } : {}) })
          : (withDate ? `${d.toLocaleDateString(dateLocale(p.lang), { month: "short", day: "numeric" })} · ` : "") +
            d.toLocaleTimeString(dateLocale(p.lang), { hour: "2-digit", minute: "2-digit" });
      const w = ctx.measureText(label).width;
      const x = g.xForIndex(i) - w / 2;
      lastLabelDay = day;
      if (x < tzReserve || x + w > g.plotW - 4) continue;
      timeCandidates.push({ x, w, label, day });
    }
    ctx.fillStyle = TEXT;
    for (const t of filterSpacedLabels(timeCandidates, 8))
      ctx.fillText(t.label, t.x, timeAxisBaselineY(g.plotH));
    // Timezone honesty: axis times are device-local; label them in
    // the time-axis row itself (below volume, never over its bars).
    ctx.font = "10px system-ui, sans-serif";
    ctx.fillStyle = "rgba(185,200,216,.95)";
    ctx.fillText(tzLabel, 50, timeAxisBaselineY(g.plotH));

    // D3 crosshair axis tags (desktop fine-pointer only): price tag
    // on the price axis + time tag on the time axis, centred exactly
    // on the crosshair (zero displacement, edge-clamped only).
    // Hidden on leave (hover null) and for touch (coarse pointer).
    const fineHover = typeof window !== "undefined"
      && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    // Price tag only inside the price pane; time tag also over
    // volume/indicator panes (v0.27.1 — volume hover dropped both).
    if (desktopFrame && fineHover && hover && p.tool === "cursor"
        && hover.x <= g.plotW && hover.y <= g.plotH - TIME_AXIS_H) {
      const tag = axisTagRect(g.plotW, g.axisW);
      if (hover.y <= g.priceH) {
        const py = crosshairPriceTagY(hover.y, g.priceH, 20);
        ctx.fillStyle = "#2a3446";
        ctx.beginPath(); ctx.roundRect(tag.x, py, tag.w, 20, 4); ctx.fill();
        ctx.strokeStyle = "rgba(240,185,11,.55)"; ctx.stroke();
        ctx.fillStyle = "#e8eef6";
        ctx.font = "bold 11.5px system-ui, sans-serif";
        if (ctx.measureText(fmt(hover.price)).width > g.axisW - 10)
          ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(fmt(hover.price), tag.x + tag.w / 2, py + 14);
      }
      const hoverCandleT = p.candles[hover.index];
      if (hoverCandleT) {
        const d = new Date(hoverCandleT.time);
        const kind = timeAxisLabelKind(p.interval);
        const label = kind === "month"
          ? d.toLocaleDateString(dateLocale(p.lang), { month: "long", year: "numeric" })
          : kind === "date"
            ? d.toLocaleDateString(dateLocale(p.lang), { day: "numeric", month: "short", year: "numeric" })
            : `${d.toLocaleDateString(dateLocale(p.lang), { day: "numeric", month: "short" })} · ${d.toLocaleTimeString(dateLocale(p.lang), { hour: "2-digit", minute: "2-digit" })}`;
        ctx.font = "11px system-ui, sans-serif";
        const tw = Math.ceil(ctx.measureText(label).width) + 16;
        const tx = crosshairTimeTagX(hover.x, g.plotW, tw);
        ctx.fillStyle = "#2a3446";
        ctx.beginPath();
        ctx.roundRect(tx, g.plotH - TIME_AXIS_H + 1, tw, TIME_AXIS_H - 2, 4);
        ctx.fill();
        ctx.strokeStyle = "rgba(240,185,11,.55)"; ctx.stroke();
        ctx.fillStyle = "#e8eef6";
        ctx.fillText(label, tx + tw / 2, g.plotH - 7);
      }
      ctx.textAlign = "left";
      ctx.font = "11.5px system-ui, sans-serif";
    }

    // Alert axis tags + selected hline tag (v0.27.1): exact line y,
    // shifted only to clear the live-chip stack / each other.
    // Off-plot alerts get an edge pill with direction + price —
    // never a clamped line pretending to be at the edge.
    {
      const tagEntries: { y: number; text: string; color: string }[] = [];
      let edgeTop = 0; let edgeBottom = 0;
      for (const line of alertLines) {
        if (line.kind === "rsi") continue;
        const vis = alertLevelVisibility(line.price, g.scale.min, g.scale.max);
        if (vis === "on") {
          tagEntries.push({ y: priceToY(g.scale, line.price),
            text: fmt(line.price), color: ALERT_COLOR });
        } else {
          const label = `🔔 ${vis === "above" ? "↑" : "↓"} ${fmt(line.price)}`;
          ctx.save();
          ctx.font = "600 10.5px system-ui, sans-serif";
          const w = ctx.measureText(label).width + 14;
          const slot = vis === "above" ? edgeTop++ : edgeBottom++;
          const y = vis === "above" ? 6 + slot * 24
            : g.priceH - 26 - slot * 24;
          ctx.fillStyle = "rgba(11,14,19,.92)";
          ctx.beginPath();
          ctx.roundRect(g.plotW - w - 6, y, w, 20, 10); ctx.fill();
          ctx.strokeStyle = ALERT_COLOR; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.fillStyle = ALERT_COLOR; ctx.textAlign = "center";
          ctx.fillText(label, g.plotW - w / 2 - 6, y + 14);
          ctx.restore();
        }
      }
      const selHline = p.drawings.find((d) =>
        d.id === p.selectedId && d.kind === "hline" && !d.hidden);
      if (selHline && selHline.a.price >= g.scale.min
          && selHline.a.price <= g.scale.max) {
        tagEntries.push({ y: priceToY(g.scale, selHline.a.price),
          text: fmt(selHline.a.price),
          color: drawingStyle(selHline).color });
      }
      const tops = alertTagTops(tagEntries.map((e) => e.y), g.priceH,
        { top: stackTopPre, bottom: stackTopPre + stackH });
      tagEntries.forEach((entry, i) => {
        const tag = axisTagRect(g.plotW, g.axisW);
        ctx.save();
        ctx.fillStyle = "rgba(11,14,19,.94)";
        ctx.beginPath();
        ctx.roundRect(tag.x, tops[i]!, tag.w, 20, 4); ctx.fill();
        ctx.strokeStyle = entry.color; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = entry.color;
        ctx.font = "bold 11px system-ui, sans-serif";
        if (ctx.measureText(entry.text).width > g.axisW - 8)
          ctx.font = "bold 9.5px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(entry.text, tag.x + tag.w / 2, tops[i]! + 14);
        ctx.restore();
      });
      ctx.textAlign = "left";
      ctx.font = "11.5px system-ui, sans-serif";
    }

    // Last-price chip, countdown/time, LIVE pill: three separate
    // boxes in the axis with gaps, price centred on the last-price
    // line. Control bar is CSS-inset clear of the axis, so the LIVE
    // pill can never sit under the CLATS button.
    const flashing = flash && now < flash.until;
    const stackH2 = 15 + 3 + 20 + 2 + 14;
    const stackTop = Math.max(0, Math.min(g.plotH - TIME_AXIS_H - stackH2, lastY - 28));
    const feedY = stackTop;
    const chipY = stackTop + 18;
    const timeY = chipY + 22;
    const tag = axisTagRect(g.plotW, g.axisW);
    ctx.fillStyle = flashing ? (flash.dir > 0 ? UP : DOWN) : liveColor;
    ctx.beginPath();
    ctx.roundRect(tag.x, chipY, tag.w, 20, 4);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px system-ui, sans-serif";
    if (ctx.measureText(fmt(last.close)).width > g.axisW - 10)
      ctx.font = "bold 10.5px system-ui, sans-serif";
    ctx.fillText(fmt(last.close), tag.x + 4, chipY + 14);
    // Countdown/time in its own subtle box below the price chip.
    ctx.fillStyle = "rgba(21,27,37,.92)";
    ctx.beginPath();
    ctx.roundRect(tag.x, timeY, tag.w, 14, 4);
    ctx.fill();
    ctx.fillStyle = TEXT;
    ctx.font = "10.5px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(p.replayMode
      ? new Date(last.time).toLocaleTimeString(dateLocale(p.lang), { hour: "2-digit", minute: "2-digit" })
      : `◷ ${countdown}`, tag.x + tag.w / 2, timeY + 11);
    ctx.textAlign = "left";
    // Honest feed pill above the price chip, own box.
    const feedLabel = p.replayMode ? "REPLAY"
      : p.feedStatus === "replay-picking" ? "REPLAY?"
      : p.feedStatus === "live" ? "● LIVE"
      : p.feedStatus === "reconnecting" ? "RECONNECTING"
      : p.feedStatus === "error" ? "FEED ERROR"
      : p.feedStatus === "not-connected" ? "NO FEED" : "LOADING";
    ctx.font = "bold 10.5px system-ui, sans-serif";
    if (ctx.measureText(feedLabel).width > g.axisW - 12)
      ctx.font = "bold 8.5px system-ui, sans-serif";
    const fw = tag.w;
    const feedX = tag.x;
    ctx.fillStyle = p.replayMode || p.feedStatus === "replay-picking" ? "rgba(201,162,75,.95)"
      : p.feedStatus === "live" ? "rgba(38,166,154,.95)" : "rgba(90,100,115,.95)";
    ctx.beginPath(); ctx.roundRect(feedX, feedY, fw, 15, 7); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(feedLabel, feedX + fw / 2, feedY + 11);
    ctx.textAlign = "left";
    ctx.font = "11.5px system-ui, sans-serif";

    // Drawing handles LAST so axis/price labels never cover them.
    const handle = (x: number, y: number, active: boolean) => {
      ctx.beginPath();
      ctx.arc(x, y, active ? 9 : 7, 0, Math.PI * 2);
      ctx.fillStyle = "#0b0e13";
      ctx.fill();
      ctx.strokeStyle = active ? "#ffffff" : DRAW_COLOR;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineWidth = 1;
    };
    for (const d of p.drawings) {
      if (d.hidden || d.id !== p.selectedId) continue; // handles: selected only
      if (d.kind === "hline" || d.kind === "vline" || d.kind === "text") {
        const A = xyOf(g, d.a);
        // Text handle sits below the baseline, never over the glyphs.
        if (d.kind === "text") handle(A.x, A.y + 16, true);
        else if (d.kind === "hline" && hlineExtentOf(d) === "segment") {
          const B = xyOf(g, d.b);
          handle(A.x, A.y, true); handle(B.x, A.y, true);
        }
        else handle(A.x, A.y, d.id === p.selectedId); // exact anchor: moves with candles
      } else {
        const A = xyOf(g, d.a);
        const B = xyOf(g, d.b);
        handle(A.x, A.y, d.id === p.selectedId);
        handle(B.x, B.y, d.id === p.selectedId);
        if ((d.kind === "channel" || d.kind === "fibext" || d.kind === "arc" || d.kind === "pitchfork" || d.kind === "fibchannel" || isPositionKind(d.kind)) && d.c) {
          const C = xyOf(g, d.c);
          // Position stop handle sits at entry x, stop price y.
          if (isPositionKind(d.kind)) handle(A.x, C.y, d.id === p.selectedId);
          else handle(C.x, C.y, d.id === p.selectedId);
        }
      }
    }
    if (draft) {
      const A = xyOf(g, draft.a);
      const B = xyOf(g, draft.b);
      handle(A.x, A.y, true);
      handle(B.x, B.y, true);
      if (isPositionKind(draft.kind)) {
        handle(A.x, priceToY(g.scale, defaultPositionStop(draft.kind, draft.a.price, draft.b.price)), true);
      }
      if ((draft.kind === "fibext" || draft.kind === "arc" || draft.kind === "pitchfork" || draft.kind === "fibchannel") && draft.c) {
        const C = xyOf(g, draft.c);
        handle(C.x, C.y, true);
      }
    }
  }, [draft, flash, geom, hover, now, p.candles, p.drawings, p.overlay, p.interval, p.selectedId, p.indicators, p.style, p.tool, p.feedStatus, p.replayMode, p.lang, p.chartType, p.showSessions, p.priceDecimals, p.alerts, p.symbol, p.syncCrosshairTime, size, view.visible, xyOf]);

  // ---- interaction -----------------------------------------------------
  const localPos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const hitEndpoint = (x: number, y: number): { id: string; which: "a" | "b" | "c" } | null => {
    const g = geom();
    for (let i = p.drawings.length - 1; i >= 0; i--) {
      const d = p.drawings[i]!;
      // Only the selected drawing shows handles, so only it may claim
      // endpoint taps — unselected endpoints used to steal selection.
      if (d.hidden || d.id !== p.selectedId) continue;
      const A = xyOf(g, d.a);
      // Text handle is DRAWN below the baseline (A.y+16, clamped x);
      // hit-test that exact spot with a fatter radius, else drags miss
      // and pan the chart instead of moving the text.
      if (d.kind === "text") {
        const hx = A.x;
        if (Math.hypot(x - hx, y - (A.y + 16)) <= 34) return { id: d.id, which: "a" };
      } else if (Math.hypot(x - A.x, y - A.y) <= HANDLE_HIT) return { id: d.id, which: "a" };
      if ((d.kind !== "hline" && d.kind !== "vline" && d.kind !== "text") ||
          (d.kind === "hline" && hlineExtentOf(d) === "segment")) {
        const B = xyOf(g, d.b);
        if (Math.hypot(x - B.x, y - A.y) <= HANDLE_HIT) return { id: d.id, which: "b" };
      }
      if ((d.kind === "channel" || d.kind === "fibext" || d.kind === "arc" || d.kind === "pitchfork" || d.kind === "fibchannel" || isPositionKind(d.kind)) && d.c) {
        const C = xyOf(g, d.c);
        const hx = isPositionKind(d.kind) ? A.x : C.x;
        if (Math.hypot(x - hx, y - C.y) <= HANDLE_HIT) return { id: d.id, which: "c" };
      }
    }
    return null;
  };

  const pickDrawing = (x: number, y: number): Drawing | null =>
    pickFrom(p.drawings, x, y) ?? pickFrom(p.overlay ?? [], x, y);

  /** Tap target: alert line/badge/tag/edge pill/RSI threshold.
   *  Generous radius on touch, precise with a mouse. */
  const alertHit = (x: number, y: number): boolean => {
    if (p.replayMode || !p.onAlertLineClick) return false;
    const lines = alertRenderLines(p.alerts ?? [], p.symbol ?? "", Date.now());
    if (lines.length === 0) return false;
    const g = geom();
    const tol = window.matchMedia("(pointer: coarse)").matches ? 16 : 10;
    let edgeTop = 0; let edgeBottom = 0;
    for (const line of lines) {
      if (line.kind === "rsi") {
        if (line.rsiThreshold === undefined) continue;
        const paneIdx = g.panes.findIndex((i) => i.kind === "rsi"
          && (i.params.period ?? 14) === (line.rsiPeriod ?? 14));
        const idx = paneIdx >= 0 ? paneIdx
          : g.panes.findIndex((i) => i.kind === "rsi");
        if (idx < 0) continue;
        const top = g.priceH + g.volH + idx * g.paneH;
        const ly = top + g.paneH - (line.rsiThreshold / 100) * g.paneH;
        if (x <= g.plotW && Math.abs(y - ly) <= tol) return true;
        continue;
      }
      const ly = priceToY(g.scale, line.price);
      const vis = alertLevelVisibility(line.price, g.scale.min, g.scale.max);
      if (vis !== "on") {
        const slot = vis === "above" ? edgeTop++ : edgeBottom++;
        const py = vis === "above" ? 6 + slot * 24 : g.priceH - 26 - slot * 24;
        if (x >= g.plotW - 150 && x <= g.plotW && y >= py - 4 && y <= py + 24)
          return true;
        continue;
      }
      // Axis tag (right of plot) or bell badge / line inside plot.
      if (x > g.plotW && Math.abs(y - ly) <= tol + 4) return true;
      if (x > g.plotW) continue;
      if (line.kind === "trendline" && line.trendline) {
        const A = xyOf(g, line.trendline.a);
        const B = xyOf(g, line.trendline.b);
        const slope = B.x === A.x ? 0 : (B.y - A.y) / (B.x - A.x);
        const dist = distanceToSegment(x, y, 0, A.y - slope * A.x,
          g.plotW, A.y + slope * (g.plotW - A.x));
        if (dist <= tol) return true;
      } else if (Math.abs(y - ly) <= tol) return true;
    }
    return false;
  };

  const pickFrom = (list: readonly Drawing[], x: number, y: number): Drawing | null => {
    const g = geom();
    // Nearest candidate within its touch radius wins (thin trendlines
    // were hard to pick at 14px, and first-in-list beat closer lines).
    let best: Drawing | null = null;
    let bestDist = Infinity;
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i]!;
      if (d.hidden) continue;
      const A = xyOf(g, d.a);
      const rawB = xyOf(g, d.b);
      const B = !d.extendRight ? rawB
        : d.kind === "rectangle" ? { x: Math.max(rawB.x, g.plotW), y: rawB.y }
        : d.kind === "trendline" || d.kind === "channel" ? extendSegmentToRight(A, rawB, g.plotW)
        : rawB;
      const labelDist = d.kind !== "text" && d.source !== "clats" && d.text
        ? (() => { const sz = clampTextSize(d.textSize ?? 14);
            const w = Math.max(44, d.text.length * sz * 0.58);
            const anchor = labelAnchor(d.kind, d.labelPos, A, B, g.plotW,
              d.kind === "hline" ? hlineSpanPx(hlineExtentOf(d), A, B, g.plotW) : undefined,
              d.kind === "hline" ? hlineExtentOf(d) : undefined);
            return pointInBox(x, y, labelHitBox(anchor, w, sz)) ? -1 : Infinity; })()
        : Infinity;
      const dist = Math.min(labelDist,
        d.kind === "hline" ? (() => { const sp = hlineSpanPx(hlineExtentOf(d), A, B, g.plotW);
            return distanceToSegment(x, y, sp.x1, A.y, sp.x2, A.y); })()
        : d.kind === "vline" ? Math.abs(x - A.x)
        : d.kind === "text"
          ? (() => { const sz = clampTextSize(d.textSize ?? 14);
              const w = Math.max(44, (d.text?.length ?? 4) * sz * 0.58);
              return pointInBox(x, y, labelHitBox({ x: A.x, y: A.y, align: "left" }, w, sz, 14)) ? -1 : Infinity; })()
        : d.kind === "fib"
          ? Math.min(distanceToSegment(x, y, A.x, A.y, B.x, B.y),
              ...fibLevelLines(d.a, d.b, d.fib).map(({ price }) => {
                const ly = priceToY(g.scale, price);
                const lx2 = d.fib?.extend ? g.plotW : Math.max(A.x, B.x);
                return distanceToSegment(x, y, Math.min(A.x, B.x), ly, lx2, ly);
              }))
        : d.kind === "triangle"
          ? (pointInTriangle(x, y, triangleVertices(A, B)) ? 12
             : Math.min(...triangleVertices(A, B).map((v, i, vs) =>
                 distanceToSegment(x, y, v.x, v.y, vs[(i + 1) % 3]!.x, vs[(i + 1) % 3]!.y))))
        : isPositionKind(d.kind)
          ? (() => { const stopY = d.c ? xyOf(g, d.c).y
                : priceToY(g.scale, defaultPositionStop(d.kind, d.a.price, d.b.price));
              const top = Math.min(A.y, B.y, stopY); const bot = Math.max(A.y, B.y, stopY);
              const x1 = Math.min(A.x, B.x);
              // Label hit area (v0.23.1): entry/target/stop/R:R labels
              // extend right of the box; tapping one reselects, even
              // for a legacy zero-width box.
              const onLabel = x >= x1 - 230 && x <= x1 + 230 &&
                [A.y, B.y, stopY].some((ly) => Math.abs(y - ly) <= 16);
              return onLabel ? -1
                : x >= x1 - 10 && x <= Math.max(A.x, B.x) + 10 &&
                y >= top - 10 && y <= bot + 10 ? 12 : Infinity; })()
        : d.kind === "rectangle"
          ? (x >= Math.min(A.x, B.x) - 10 && x <= Math.max(A.x, B.x) + 10 &&
             y >= Math.min(A.y, B.y) - 10 && y <= Math.max(A.y, B.y) + 10 ? 12 : Infinity)
          : d.kind === "ellipse"
            ? (() => { const e = ellipseParams(A, B);
                const v = ((x - e.cx) / Math.max(8, e.rx)) ** 2 + ((y - e.cy) / Math.max(8, e.ry)) ** 2;
                return v <= 1.25 ? 12 : Infinity; })()
            : d.kind === "ray" || d.kind === "extended"
              ? (() => { const seg = extendedLineSegmentPx(A, B, g.plotW, d.kind);
                  return distanceToSegment(x, y, seg.p1.x, seg.p1.y, seg.p2.x, seg.p2.y); })()
            : d.kind === "measure"
              ? Math.min(distanceToSegment(x, y, A.x, A.y, B.x, B.y),
                  // Pill tap reselects reliably (v0.29): hit box is
                  // the clamped pill itself, incl. flipped-left pills
                  // a short measure near the right edge produces.
                  (() => {
                    const m = measureReadout(d.a, d.b, INTERVAL_MS[p.interval]);
                    const sign = m.deltaPrice >= 0 ? "+" : "";
                    const text = `${sign}${fmt(m.deltaPrice)} (${sign}${m.deltaPct.toFixed(2)}%) · ${t("measureBars", { n: m.bars })}`;
                    const box = measurePillHitBox(
                      B.x, B.y, text.length * 7.2, g.plotW);
                    return x >= box.left && x <= box.right
                      && y >= box.top && y <= box.bottom ? -1 : Infinity;
                  })())
            : d.kind === "fibext"
              ? Math.min(distanceToSegment(x, y, A.x, A.y, B.x, B.y),
                  ...fibExtensionLines(d.a, d.b, d.c ?? d.b).map(({ price }) =>
                    distanceToSegment(x, y, 0, priceToY(g.scale, price),
                      g.plotW, priceToY(g.scale, price))))
            : d.kind === "arc"
              ? distanceToArc(x, y, A, B, xyOf(g, d.c ?? defaultArcControl(d.a, d.b)))
            : d.kind === "pitchfork"
              ? distanceToPitchfork(x, y, A, B, xyOf(g, d.c ?? defaultPitchforkThird(d.a, d.b)), g.plotW)
            : d.kind === "fibchannel"
              ? distanceToFibChannel(x, y, A, B, xyOf(g, d.c ?? defaultFibChannelThird(d.a, d.b)), drawingStyle(d).fib, g.plotW)
            : d.kind === "channel" && d.c
              ? Math.min(distanceToSegment(x, y, A.x, A.y, B.x, B.y),
                  (() => { const { a2, b2 } = channelParallel(d.a, d.b, d.c);
                    const A2 = xyOf(g, a2); const rawB2 = xyOf(g, b2);
                    const B2 = d.extendRight ? extendSegmentToRight(A2, rawB2, g.plotW) : rawB2;
                    return pointInQuad(x, y, [A, B, B2, A2]) ? 12
                      : distanceToSegment(x, y, A2.x, A2.y, B2.x, B2.y); })())
              : distanceToSegment(x, y, A.x, A.y, B.x, B.y));
      if (dist <= pickThresholdPx(d.kind) && dist < bestDist) {
        best = d;
        bestDist = dist;
      }
    }
    return best;
  };

  useEffect(() => {
    if (p.scaleResetSignal) setManualRange(null);
  }, [p.scaleResetSignal]);


  // Snapshot the live viewport on replay entry and restore it on exit,
  // so replay zoom/scale never leaves the live chart reframed with
  // empty space (seen live after exiting v0.11.0 replay).
  const preReplayViewRef = useRef<{ view: ChartView; manualRange: { min: number; max: number } | null } | null>(null);
  const wasReplayRef = useRef(false);
  useEffect(() => {
    if (p.replayMode && !wasReplayRef.current) {
      preReplayViewRef.current = { view, manualRange };
    } else if (!p.replayMode && wasReplayRef.current && preReplayViewRef.current) {
      setView(preReplayViewRef.current.view);
      setManualRange(preReplayViewRef.current.manualRange);
      preReplayViewRef.current = null;
    }
    wasReplayRef.current = !!p.replayMode;
    // view/manualRange read only at the entry transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.replayMode]);

  // Eased view transitions for button zoom/reset (v0.27.1: audit
  // found snap-only motion). Wheel/pinch stay direct (continuous
  // input), reduced-motion is instant.
  const viewAnimRef = useRef<number | null>(null);
  const animateViewTo = useCallback((
    target: ChartView, targetRange: { min: number; max: number } | null,
  ) => {
    if (viewAnimRef.current != null) cancelAnimationFrame(viewAnimRef.current);
    viewAnimRef.current = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setView(target); setManualRange(targetRange); return;
    }
    const fromView = view;
    const fromRange = manualRange;
    const t0 = performance.now();
    const DURATION = 180;
    const frame = (t: number) => {
      const k = Math.min(1, (t - t0) / DURATION);
      const ease = 1 - (1 - k) ** 3;
      setView({
        visible: fromView.visible + (target.visible - fromView.visible) * ease,
        endOffset: fromView.endOffset + (target.endOffset - fromView.endOffset) * ease,
      });
      if (fromRange && targetRange) {
        setManualRange({
          min: fromRange.min + (targetRange.min - fromRange.min) * ease,
          max: fromRange.max + (targetRange.max - fromRange.max) * ease,
        });
      } else if (k >= 1) setManualRange(targetRange);
      viewAnimRef.current = k < 1 ? requestAnimationFrame(frame) : null;
    };
    viewAnimRef.current = requestAnimationFrame(frame);
  }, [view, manualRange]);

  const resetView = useCallback(() => {
    stopInertia();
    viewTouchedRef.current = false;
    animateViewTo(defaultView(size.w), null);
  }, [size.w, stopInertia, animateViewTo]);

  // Range presets / go-to-date (v0.28): visible-range only, clamped
  // to loaded history — All means everything loaded, honestly.
  const rangeNonceRef = useRef(0);
  useEffect(() => {
    const sig = p.rangeSignal;
    if (!sig || sig.nonce === rangeNonceRef.current || p.candles.length === 0) return;
    rangeNonceRef.current = sig.nonce;
    viewTouchedRef.current = true;
    if (sig.preset) {
      const bars = visibleBarsForRange(sig.preset, INTERVAL_MS[p.interval], p.candles.length);
      animateViewTo({ visible: bars, endOffset: 0 }, null);
    } else if (sig.dateMs !== undefined) {
      const times = p.candles.map((c) => c.time);
      animateViewTo(
        { visible: view.visible, endOffset: endOffsetForTime(times, sig.dateMs, view.visible) },
        null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.rangeSignal]);

  const zoomBy = useCallback((factor: number, frac = 0.85, animate = false) => {
    viewTouchedRef.current = true;
    if (animate) animateViewTo(zoomView(view, factor, frac, p.candles.length), manualRange);
    else setView((v) => zoomView(v, factor, frac, p.candles.length));
  }, [p.candles.length, animateViewTo, view, manualRange]);

  const placeDraft = (dft: Draft) => {
    const g = geom();
    const d: Drawing = {
      id: crypto.randomUUID(), kind: dft.kind, a: dft.a,
      // v0.23.1: position boxes get a minimum time span so entry/
      // target at the same x never makes an invisible zero-width box.
      b: dft.kind === "hline" || dft.kind === "vline" ? dft.a
        : isPositionKind(dft.kind) ? ensurePositionSpan(dft.a, dft.b, INTERVAL_MS[p.interval])
        : dft.b,
      color: p.style.color, width: p.style.width, lineStyle: p.style.lineStyle,
      ...(p.style.fillColor ? { fillColor: p.style.fillColor } : {}),
      ...(p.style.fillOpacity !== undefined ? { fillOpacity: p.style.fillOpacity } : {}),
      ...(p.style.textSize !== undefined ? { textSize: p.style.textSize } : {}),
      ...(p.style.textFont ? { textFont: p.style.textFont } : {}),
      ...(p.style.textBold !== undefined ? { textBold: p.style.textBold } : {}),
      ...(p.style.labelPos ? { labelPos: p.style.labelPos } : {}),
      ...(dft.kind === "fib" && p.style.fib ? { fib: p.style.fib } : {}),
      ...(dft.kind === "channel"
        ? { c: { time: dft.a.time, price: dft.a.price - (g.scale.max - g.scale.min) * 0.15 } }
        : {}),
      ...(isPositionKind(dft.kind)
        ? { c: { time: dft.a.time, price: defaultPositionStop(dft.kind, dft.a.price, dft.b.price) } }
        : {}),
      ...(dft.kind === "fibext" ? { c: dft.c ?? dft.b } : {}),
      ...(dft.kind === "arc" ? { c: dft.c ?? defaultArcControl(dft.a, dft.b) } : {}),
      ...(dft.kind === "pitchfork" ? { c: dft.c ?? defaultPitchforkThird(dft.a, dft.b) } : {}),
      ...(dft.kind === "fibchannel" ? { c: dft.c ?? defaultFibChannelThird(dft.a, dft.b), ...(p.style.fib ? { fib: p.style.fib } : {}) } : {}),
    };
    setDraft(null);
    p.onDrawingsChange([...p.drawings, d]);
    p.onSelect(d.id);
    p.onToolChange("cursor");
  };

  const startPan = (x: number, y: number, pendingSelect?: string | null | undefined):
    Extract<Drag, { type: "pan" }> => {
    const g = geom();
    return { type: "pan", x, y, view, moved: false,
      range: { min: g.scale.min, max: g.scale.max }, priceH: Math.max(1, g.priceH),
      lastX: x, lastY: y, lastT: performance.now(), vx: 0, vy: 0,
      startT: performance.now(), pendingSelect };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return; // context menu owns right-click
    stopInertia();
    if (viewAnimRef.current != null) cancelAnimationFrame(viewAnimRef.current);
    viewAnimRef.current = null;
    const { x, y } = localPos(e);
    pointersRef.current.set(e.pointerId, { x, y });
    canvasRef.current?.setPointerCapture(e.pointerId);
    const g = geom();

    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = {
        dist: Math.hypot(a!.x - b!.x, a!.y - b!.y),
        view,
        frac: Math.max(0, Math.min(1, ((a!.x + b!.x) / 2) / g.plotW)),
        midX: (a!.x + b!.x) / 2, midY: (a!.y + b!.y) / 2,
        range: { min: g.scale.min, max: g.scale.max }, priceH: Math.max(1, g.priceH),
      };
      dragRef.current = null;
      setDraft(null);
      return;
    }

    // Replay start pick: a tap chooses the bar, nothing else happens.
    if (p.replayPicking) {
      const idx = Math.max(0, Math.min(p.candles.length - 1, Math.round(g.indexForX(x))));
      p.onPickCandle?.(idx);
      return;
    }

    // Axis drags (TradingView style), cursor tool only.
    if (p.tool === "cursor" && x > g.plotW) {
      dragRef.current = { type: "price-axis", y,
        range: { min: g.scale.min, max: g.scale.max },
        startT: performance.now(), alertTap: alertHit(x, y) };
      return;
    }
    if (p.tool === "cursor" && y > plotH - TIME_AXIS_H) {
      dragRef.current = { type: "time-axis", x, view };
      return;
    }

    if (p.tool !== "cursor") {
      if (p.tool === "text") {
        // Inline editor: window.prompt is silently suppressed in
        // in-app browsers, which made the Text tool place nothing.
        setTextDraft("");
        setTextEdit({ anchor: anchorAt(x, y), x, y });
        return;
      }
      // Press-drag-release places; tap-tap also places (first tap arms
      // the start, second tap is the end). A lone tap never places a
      // zero-size drawing.
      const anchor = anchorAt(x, y);
      const armed = draftRef.current;
      if (armed?.awaitingThird && armed.kind === p.tool) {
        placeDraft({ ...armed, c: anchor });
        return;
      }
      if (armed?.awaiting && armed.kind === p.tool) {
        if (p.tool === "fibext" || p.tool === "arc" || p.tool === "pitchfork" || p.tool === "fibchannel") {
          // justArmedThird: this click's own release must not place
          // (v0.28.0 audit: click-click-click silently completed at
          // the second click, ignoring the third).
          setDraft({ ...armed, b: anchor, c: anchor, awaiting: false, awaitingThird: true, justArmedThird: true });
          return;
        }
        placeDraft({ ...armed, b: anchor });
        return;
      }
      setDraft({ kind: p.tool, a: anchor, b: anchor, startX: x, startY: y });
      return;
    }

    // Pin tapped candle for data window (v0.30.2); hover never overrides on touch.
    if (x <= g.plotW && y <= g.priceH) {
      const idx = Math.max(0, Math.min(p.candles.length - 1, Math.round(g.indexForX(x))));
      if (p.candles[idx]) p.onTapCandle?.(p.candles[idx]);
    }
    // Cursor: endpoint drag > body drag > pan.
    const hit = hitEndpoint(x, y);
    if (hit && p.multiSelectActive && p.onSelectMany) {
      // Endpoint tap in multi mode toggles, never replaces selection.
      const drag = startPan(x, y);
      drag.pendingToggle = hit.id;
      drag.toggleAnchor = anchorAt(x, y, false);
      dragRef.current = drag;
      return;
    }
    if (hit) {
      p.onSelect(hit.id);
      const hitDrawing = p.drawings.find((d) => d.id === hit.id);
      if (hitDrawing?.locked) {
        dragRef.current = startPan(x, y);
      } else {
        dragRef.current = { type: "endpoint", ...hit };
        p.onDraggingChange?.(true);
      }
      return;
    }
    const picked = pickDrawing(x, y);
    // Multi-select (v0.32.0): Shift-click toggles; long-press toggles
    // on touch; Shift-drag on empty chart box-selects (below).
    if (picked && picked.source !== "clats" && e.shiftKey && p.onSelectMany) {
      const base = p.selectedIds?.length ? p.selectedIds
        : p.selectedId ? [p.selectedId] : [];
      p.onSelectMany(toggleSelectedId(base, picked.id));
      dragRef.current = startPan(x, y);
      return;
    }
    if (!picked && e.shiftKey && p.onSelectMany && x <= g.plotW && y <= g.priceH) {
      dragRef.current = { type: "box", x, y, curX: x, curY: y };
      setSelectBox({ x, y, curX: x, curY: y });
      return;
    }
    if (picked && picked.source !== "clats") {
      // Sticky multi-select: plain tap toggles membership (deferred
      // to release so a drag on a member still group-moves).
      if (p.multiSelectActive && p.onSelectMany) {
        const drag = startPan(x, y);
        drag.pendingToggle = picked.id;
        drag.toggleAnchor = anchorAt(x, y, false);
        dragRef.current = drag;
        return;
      }
      // Long-press (touch AND mouse) enters multi-select. Timer
      // reads the live selection mirror, never the stale closure.
      if (p.onSelectMany && (e.pointerType === "touch" || e.pointerType === "mouse")) {
        const id = picked.id;
        const timer = window.setTimeout(() => {
          const cur = selectionRef.current;
          p.onSelectMany?.(multiSelectLongPress(cur.ids, cur.id, id));
          dragRef.current = null;
          longPressRef.current = null;
          p.onDraggingChange?.(false);
        }, 500);
        longPressRef.current = { timer, id, x, y };
      }
      // Group drag when grabbing a member of a multi-selection.
      if (p.selectedIds && p.selectedIds.length > 1 &&
          p.selectedIds.includes(picked.id) && !picked.locked) {
        dragRef.current = { type: "group", ids: [...p.selectedIds],
          start: anchorAt(x, y, false), orig: p.drawings };
        p.onDraggingChange?.(true);
        return;
      }
      // Own drawing: select immediately so body drag works.
      p.onSelect(picked.id);
      if (picked.kind === "hline" && hlineExtentOf(picked) !== "segment") {
        // v0.20.6 Founder video: dragging the chart grabbed the
        // selected full-width line and changed its price
        // (46984 -> 44736). A full/extend hline body drag now PANS
        // the chart; only its handle drag moves the price.
        // Segment body drag still moves the segment; text/rectangle
        // and other body drags remain intentional moves.
        dragRef.current = startPan(x, y);
      } else if (!picked.locked) {
        dragRef.current = { type: "body", id: picked.id, start: anchorAt(x, y, false), orig: picked };
        p.onDraggingChange?.(true);
      } else {
        dragRef.current = startPan(x, y);
      }
    } else if (!picked && alertHit(x, y)) {
      // Alert line tap opens alerts; a drag from it still pans.
      const drag = startPan(x, y);
      drag.pendingAlert = true;
      dragRef.current = drag;
    } else {
      // CLATS mark or empty chart: defer selection to pointer-up.
      // A drag/pan starting on a mark must never pop its explanation;
      // only a true tap selects (empty tap closes).
      dragRef.current = startPan(x, y, picked?.id ?? null);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const { x, y } = localPos(e);
    const g = geom();
    setHover({ x, y, index: Math.round(g.indexForX(x)), price: yToPrice(g.scale, y) });
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x, y });

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [a, b] = [...pointersRef.current.values()];
      const dist = Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y));
      viewTouchedRef.current = true;
      const factor = pinchRef.current.dist / dist;
      const zoomed = zoomView(pinchRef.current.view, factor, pinchRef.current.frac, p.candles.length);
      // Two-finger drag also pans: midpoint movement shifts time + price.
      const midX = (a!.x + b!.x) / 2;
      const midY = (a!.y + b!.y) / 2;
      const step = g.plotW / Math.max(1, zoomed.visible);
      setView(panView(zoomed, midX - pinchRef.current.midX, step, p.candles.length));
      if (Math.abs(midY - pinchRef.current.midY) > 3) {
        setManualRange(panPriceRange(pinchRef.current.range,
          midY - pinchRef.current.midY, pinchRef.current.priceH));
      }
      return;
    }

    const curDraft = draftRef.current;
    if (curDraft && (curDraft.awaiting || pointersRef.current.size > 0)) {
      let anchor = anchorAt(x, y);
      if (curDraft.kind === "ellipse" && e.shiftKey) {
        // Hold Shift: force a circle (equal pixel width/height).
        const A = xyOf(g, curDraft.a);
        const side = Math.max(Math.abs(x - A.x), Math.abs(y - A.y));
        anchor = anchorAt(A.x + Math.sign(x - A.x || 1) * side, A.y + Math.sign(y - A.y || 1) * side);
      }
      if (curDraft.awaitingThird) {
        setDraft({ ...curDraft, c: anchor });
      } else {
        setDraft({ ...curDraft, b: curDraft.kind === "hline" || curDraft.kind === "vline" ? curDraft.a : anchor, a: curDraft.kind === "hline" || curDraft.kind === "vline" ? anchor : curDraft.a });
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;
    if (longPressRef.current &&
        Math.hypot(x - longPressRef.current.x, y - longPressRef.current.y) > 10) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
    if (drag.type === "box") {
      drag.curX = x; drag.curY = y;
      setSelectBox({ x: drag.x, y: drag.y, curX: x, curY: y });
    } else if (drag.type === "group") {
      const cur = anchorAt(x, y, false);
      p.onDrawingsChange(moveDrawings(drag.orig, drag.ids,
        cur.time - drag.start.time, cur.price - drag.start.price));
    } else if (drag.type === "pan" && drag.pendingToggle &&
        Math.hypot(x - drag.x, y - drag.y) > 10 &&
        (p.selectedIds?.length ?? 0) > 1 &&
        p.selectedIds!.includes(drag.pendingToggle)) {
      // Moved drag on a multi-selected member: group move, no toggle.
      const member = p.drawings.find((d) => d.id === drag.pendingToggle);
      if (member && !member.locked && drag.toggleAnchor) {
        dragRef.current = { type: "group", ids: [...p.selectedIds!],
          start: drag.toggleAnchor, orig: p.drawings };
        p.onDraggingChange?.(true);
        return;
      }
      drag.pendingToggle = undefined;
    } else if (drag.type === "pan") {
      if (drag.pendingToggle && Math.hypot(x - drag.x, y - drag.y) > 10)
        drag.pendingToggle = undefined;
      // Free 2D pan: hold the middle of the chart and move it up/down/
      // left/right — content follows the finger in both axes.
      const dx = x - drag.x;
      const dy = y - drag.y;
      if (Math.hypot(dx, dy) > 3) { drag.moved = true; viewTouchedRef.current = true; }
      const nowMs = performance.now();
      const dt = nowMs - drag.lastT;
      if (dt > 0) {
        drag.vx = drag.vx * 0.7 + ((x - drag.lastX) / dt) * 0.3;
        drag.vy = drag.vy * 0.7 + ((y - drag.lastY) / dt) * 0.3;
        drag.lastX = x; drag.lastY = y; drag.lastT = nowMs;
      }
      setView(panView(drag.view, dx, g.step, p.candles.length));
      // Vertical pan locks the price window where the user put it;
      // a purely horizontal pan keeps auto-scale alive.
      if (Math.abs(dy) > 3) setManualRange(panPriceRange(drag.range, dy, drag.priceH));
    } else if (drag.type === "price-axis") {
      const center = (drag.range.min + drag.range.max) / 2;
      const half = ((drag.range.max - drag.range.min) / 2) * Math.exp((y - drag.y) / 150);
      setManualRange({ min: drag.range.min > 0 ? Math.max(0, center - half) : center - half, max: center + half });
    } else if (drag.type === "time-axis") {
      const factor = Math.exp((drag.x - x) / 200);
      setView(zoomView(drag.view, factor, 1, p.candles.length));
    } else if (drag.type === "endpoint") {
      const anchor = anchorAt(x, y);
      p.onDrawingsChange(p.drawings.map((d) => {
        if (d.id !== drag.id) return d;
        if (d.kind === "hline") {
          if (hlineExtentOf(d) === "segment") {
            // Endpoints resize horizontally; price locked to the line.
            return drag.which === "a"
              ? { ...d, a: { time: anchor.time, price: d.a.price } }
              : { ...d, b: { time: anchor.time, price: d.a.price } };
          }
          const a = { time: d.a.time, price: anchor.price }; return { ...d, a, b: a };
        }
        if (d.kind === "vline") { const a = { time: anchor.time, price: d.a.price }; return { ...d, a, b: a }; }
        if (d.kind === "text") return { ...d, a: anchor, b: anchor };
        if (drag.which === "c") {
          // Position stop handle: reprice only, time stays at entry.
          return isPositionKind(d.kind)
            ? { ...d, c: { time: d.a.time, price: anchor.price } }
            : { ...d, c: anchor };
        }
        if (drag.which === "a" && isPositionKind(d.kind) && d.c) {
          return { ...d, a: anchor, c: { time: anchor.time, price: d.c.price } };
        }
        return drag.which === "a" ? { ...d, a: anchor } : { ...d, b: anchor };
      }));
    } else if (drag.type === "body") {
      const cur = anchorAt(x, y, false);
      const kind = drag.orig.kind;
      const dt = kind === "hline" && hlineExtentOf(drag.orig) !== "segment" ? 0 : cur.time - drag.start.time;
      const dp = kind === "vline" ? 0 : cur.price - drag.start.price;
      const shift = (a: Anchor): Anchor => ({ time: a.time + dt, price: a.price + dp });
      p.onDrawingsChange(p.drawings.map((d) =>
        d.id === drag.id
          ? { ...d, a: shift(drag.orig.a), b: shift(drag.orig.b),
              ...(drag.orig.c ? { c: shift(drag.orig.c) } : {}) }
          : d));
    }
  };

  const endPointer = (e: React.PointerEvent) => {
    const { x, y } = localPos(e);
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    const curDraft = draftRef.current;
    if (curDraft && curDraft.awaitingThird) {
      if (curDraft.justArmedThird) {
        // Release of the second click: stay armed, hint shows the
        // third-point step; the NEXT tap/click places.
        setDraft({ ...curDraft, justArmedThird: false });
        return;
      }
      // Third point is tap/click placed; a press-drag release also
      // commits at the release anchor.
      placeDraft({ ...curDraft, c: anchorAt(x, y) });
      return;
    }
    if (curDraft && !curDraft.awaiting) {
      const dragPx = Math.hypot(x - curDraft.startX, y - curDraft.startY);
      if ((curDraft.kind === "fibext" || curDraft.kind === "arc" || curDraft.kind === "pitchfork" || curDraft.kind === "fibchannel") && placementOnRelease(curDraft.kind, dragPx) === "place") {
        const anchor = anchorAt(x, y);
        setDraft({ ...curDraft, b: anchor, c: anchor, awaitingThird: true });
      } else if (placementOnRelease(curDraft.kind, dragPx) === "await-end") {
        // Tap armed the start point; wait for the end tap/drag.
        setDraft({ ...curDraft, awaiting: true });
      } else {
        // Release point is authoritative even if the last move was missed.
        const anchor = anchorAt(x, y);
        placeDraft(curDraft.kind === "hline" || curDraft.kind === "vline"
          ? { ...curDraft, a: anchor, b: anchor }
          : { ...curDraft, b: anchor });
      }
      return;
    }

    const drag = dragRef.current;
    dragRef.current = null;
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
    if (drag?.type === "box") {
      const a1 = anchorAt(drag.x, drag.y, false);
      const a2 = anchorAt(x, y, false);
      const found = drawingsInBox(p.drawings, {
        timeMin: a1.time, timeMax: a2.time, priceMin: a1.price, priceMax: a2.price,
      }).map((d) => d.id);
      p.onSelectMany?.(found);
      setSelectBox(null);
      p.onDraggingChange?.(false);
      return;
    }
    p.onDraggingChange?.(false);
    // Crosshair reappears after a drag without waiting for the next
    // move (v0.27.1 audit defect), fine pointer only.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const g = geom();
      setHover({ x, y, index: Math.round(g.indexForX(x)),
        price: yToPrice(g.scale, y) });
    }
    if (drag?.type === "pan" && drag.pendingToggle &&
        isTapGesture(x - drag.x, y - drag.y, performance.now() - drag.startT)) {
      p.onSelectMany?.(multiSelectTap(selectionRef.current.ids, drag.pendingToggle));
    } else if (drag?.type === "pan" && drag.pendingAlert &&
        isTapGesture(x - drag.x, y - drag.y, performance.now() - drag.startT)) {
      p.onAlertLineClick?.();
    } else if (drag?.type === "price-axis" && drag.alertTap &&
        isTapGesture(0, y - drag.y, performance.now() - drag.startT)) {
      p.onAlertLineClick?.();
    } else if (drag?.type === "pan" && drag.pendingSelect !== undefined &&
        isTapGesture(x - drag.x, y - drag.y, performance.now() - drag.startT)) {
      p.onSelect(drag.pendingSelect);
    }
    // Inertia: a flick keeps gliding and settles, TradingView-style.
    if (drag?.type === "pan" && drag.moved &&
        Math.hypot(drag.vx, drag.vy) > 0.04 &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const g = geom();
      let vx = drag.vx; let vy = drag.vy;
      let last = performance.now();
      const stepPx = g.step; const priceH = drag.priceH;
      const total = p.candles.length;
      const frame = (t: number) => {
        const dt = Math.min(50, t - last); last = t;
        setView((v) => panView(v, vx * dt, stepPx, total));
        if (Math.abs(vy) > 0.02) {
          setManualRange((r) => (r ? panPriceRange(r, vy * dt, priceH) : r));
        }
        vx = decayVelocity(vx, dt); vy = decayVelocity(vy, dt);
        inertiaRef.current = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(frame) : null;
      };
      inertiaRef.current = requestAnimationFrame(frame);
    }
    // Double-tap / double-click reset (tap = pan drag that didn't move).
    if (drag?.type === "pan" && !drag.moved) {
      const t = Date.now();
      const lastTap = lastTapRef.current;
      if (lastTap && t - lastTap.t < 350 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
        resetView();
        lastTapRef.current = null;
      } else {
        lastTapRef.current = { t, x, y };
      }
    }
  };

  // Report selected user-drawing bounds for the floating toolbar.
  // Deps exclude live ticks so the bar does not jitter every candle update.
  const selectedDrawing = p.drawings.find((d) => d.id === p.selectedId && !d.hidden);
  const boundsRef = useRef<string>("");
  useEffect(() => {
    if (!selectedDrawing || p.candles.length === 0) {
      if (boundsRef.current !== "null") { boundsRef.current = "null"; p.onSelectedBounds?.(null); }
      return;
    }
    const g = geom();
    const pts = [selectedDrawing.a, selectedDrawing.b, ...(selectedDrawing.c ? [selectedDrawing.c] : [])]
      .map((a) => xyOf(g, a));
    if (selectedDrawing.kind === "hline") {
      const sp = hlineSpanPx(hlineExtentOf(selectedDrawing), pts[0]!, pts[1]!, g.plotW);
      pts.push({ x: sp.x1, y: pts[0]!.y }, { x: sp.x2, y: pts[0]!.y });
    }
    if (selectedDrawing.kind === "vline") pts.push({ x: pts[0]!.x, y: 60 }, { x: pts[0]!.x, y: g.priceH - 40 });
    const xs = pts.map((q) => q.x); const ys = pts.map((q) => q.y);
    const b: SelectedBounds = {
      x: Math.min(...xs), y: Math.min(...ys),
      w: Math.max(1, Math.max(...xs) - Math.min(...xs)),
      h: Math.max(1, Math.max(...ys) - Math.min(...ys)),
      wrapW: size.w, wrapH: size.h,
    };
    const key = [b.x, b.y, b.w, b.h, b.wrapW, b.wrapH].map((n) => Math.round(n)).join(",");
    if (key !== boundsRef.current) { boundsRef.current = key; p.onSelectedBounds?.(b); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDrawing, view, size, manualRange]);

  // CLATS marks outside visible range: count for panel only (v0.21.1).
  const scaleNow = geom().scale;
  const offscreenMarks = p.overlay
    ? p.overlay.filter((d) => d.a.price > scaleNow.max || d.a.price < scaleNow.min).length
    : 0;
  // Counts live in the CLATS panel only — no on-chart text chrome.
  const onClatsStatus = p.onClatsStatus;
  useEffect(() => {
    onClatsStatus?.({ offscreen: offscreenMarks, hidden: hiddenLabels });
  }, [onClatsStatus, offscreenMarks, hiddenLabels]);

  const hoverCandle = hover ? p.candles[hover.index] : undefined;
  const onHoverCandle = p.onHoverCandle;
  useEffect(() => {
    onHoverCandle?.(hover && p.tool === "cursor" ? (p.candles[hover.index] ?? null) : null);
  }, [onHoverCandle, hover, p.candles, p.tool]);
  const onCrosshairTime = p.onCrosshairTime;
  useEffect(() => {
    onCrosshairTime?.(hover && p.tool === "cursor"
      ? (p.candles[hover.index]?.time ?? null) : null);
  }, [onCrosshairTime, hover, p.candles, p.tool]);
  const atrAll = atrSeries(p.candles, 14);
  const atr = hover ? atrAll[hover.index] : atrAll.at(-1);
  const overlayLabels = p.indicators.filter((i) => i.visible && !isPaneKind(i.kind)
    && (p.chartType !== "baseline" || i.kind === "vrvp")) // v0.30.2: no EMA legend when not drawn
    .map((i) => ({ color: i.kind === "vrvp" ? "#f0b90b" : i.color, label: i.kind === "ichimoku"
      ? (() => {
          const ich = ichimokuSeries(p.candles, i.params.fast ?? 9, i.params.slow ?? 26, i.params.signal ?? 52);
          const tV = [...ich.tenkan].reverse().find((v) => v != null);
          const kV = [...ich.kijun].reverse().find((v) => v != null);
          return `${indicatorInstanceLabel(i)}${tV != null ? ` T ${fmt(tV)}` : ""}${kV != null ? ` K ${fmt(kV)}` : ""}`;
        })()
      : i.kind === "vwap"
      ? `VWAP (UTC day)${(() => { const v = [...vwapSeries(p.candles)].reverse().find((x) => x != null); return v != null ? ` · ${fmt(v)}` : ""; })()}`
      : i.kind === "vrvp"
      ? (() => { const gv = geom(); const prof = volumeProfileVisible(p.candles, gv.start, gv.end, i.params.period ?? 24);
          return prof ? `VP ${vpLinePrices(prof).map((l) => `${l.label} ${fmt(l.price)}`).join(" · ")}` : indicatorInstanceLabel(i); })()
      : i.kind === "avwap"
      ? (() => { const s = anchoredVwapSeries(p.candles, i.params.anchor ?? 0);
          const v = [...s].reverse().find((x) => x != null);
          return `${indicatorInstanceLabel(i)}${v != null ? ` · ${fmt(v)}` : ""}`; })()
      : i.kind === "formula" && formulaParseError(i.params.expression ?? "")
      ? `${indicatorInstanceLabel(i)} · ${t("formulaInvalid")}`
      : indicatorInstanceLabel(i) }));
  const last = p.candles.at(-1);
  // Zoom controls anchor to the MAIN pane bottom (v0.23.1), above the
  // volume/indicator panes — never over the RSI pane's right end.
  const mainPaneBottomPx = (() => {
    const paneCount = Math.min(MAX_INDICATOR_PANES,
      p.indicators.filter((i) => i.visible && isPaneKind(i.kind)).length);
    const paneH = paneCount
      ? Math.min(Math.floor(plotH * 0.2), Math.max(52, Math.floor(plotH * (paneCount === 1 ? 0.16 : paneCount === 2 ? 0.135 : 0.11))))
      : 0;
    const volH = typeof window !== "undefined" && window.innerWidth >= 900
      ? Math.max(56, Math.min(88, Math.floor(plotH * 0.08)))
      : Math.floor(plotH * 0.06);
    return plotH - paneH * paneCount - volH - 22;
  })();
  const controlsBottom = Math.max(8, size.h - mainPaneBottomPx + 8);
  const finePointer = typeof window !== "undefined"
    && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const awayFromRealtime = !p.replayMode && (view.endOffset > 0.5 || manualRange !== null);

  const onContextMenu = (e: React.MouseEvent) => {
    const desktop = window.innerWidth >= 900
      && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!desktop) return; // phone: native/long-press unchanged
    e.preventDefault();
    const { x, y } = localPos(e as unknown as React.PointerEvent);
    const g = geom();
    if (x > g.plotW || y > g.priceH) { setCtxMenu(null); return; }
    const anchor = anchorAt(x, y);
    const placed = contextMenuPlacement(x, y, size.w, size.h, 232, 196, g.axisW);
    setCtxCopied(false);
    setCtxMenu({ ...placed, price: anchor.price, time: anchor.time, hx: x, hy: y });
  };
  const runCtxAction = (action: ChartContextAction) => {
    if (!ctxMenu) return;
    const { price, time } = ctxMenu;
    if (action === "copyPrice") {
      const { hx, hy } = ctxMenu;
      void navigator.clipboard?.writeText(fmtRaw(price))
        .then(() => {
          setCtxCopied(true);
          // Brief copied state, then close + restore crosshair at
          // the click point (audit: menu hung open, crosshair gone).
          if (ctxCopyTimer.current != null)
            window.clearTimeout(ctxCopyTimer.current);
          ctxCopyTimer.current = window.setTimeout(() => {
            setCtxMenu(null);
            const g = geom();
            setHover({ x: hx, y: hy,
              index: Math.round(g.indexForX(hx)),
              price: yToPrice(g.scale, hy) });
          }, 650);
        }).catch(() => setCtxMenu(null));
      return;
    }
    setCtxMenu(null);
    if (action === "alert") p.onAddAlertAtPrice?.(price);
    else if (action === "hline") {
      const d: Drawing = {
        id: crypto.randomUUID(), kind: "hline",
        a: { time, price }, b: { time, price },
        color: p.style.color, width: p.style.width,
        lineStyle: p.style.lineStyle,
      };
      p.onDrawingsChange([...p.drawings, d]);
      p.onSelect(d.id);
    } else if (action === "reset") {
      stopInertia();
      viewTouchedRef.current = false;
      animateViewTo({ ...defaultView(size.w), visible: view.visible }, null);
    } else if (action === "snapshot") p.onSnapshot?.();
  };
  const ctxLabel = (action: ChartContextAction): string =>
    action === "alert" ? t("ctxAlertAt", { price: fmt(ctxMenu?.price ?? 0) })
    : action === "hline" ? t("ctxHlineHere")
    : action === "copyPrice" ? (ctxCopied ? t("ctxPriceCopied") : t("ctxCopyPrice"))
    : action === "reset" ? t("ctxResetRealtime") : t("ctxSnapshot");

  return (
    <div className="chart-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h, touchAction: "none", cursor: p.tool === "cursor" ? "grab" : "crosshair" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={(e) => { pointersRef.current.delete(e.pointerId); pinchRef.current = null; dragRef.current = null; if (!draftRef.current?.awaiting) setDraft(null); p.onDraggingChange?.(false); }}
        onPointerLeave={() => setHover(null)}
        onWheel={(e) => {
                const { x } = localPos(e as unknown as React.PointerEvent);
          const g = geom();
          if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
            viewTouchedRef.current = true;
            setView((v) => panView(v, -e.deltaX, g.step, p.candles.length));
            return;
          }
          zoomBy(e.deltaY > 0 ? 1.15 : 0.87, Math.max(0, Math.min(1, x / g.plotW)));
        }}
        onDoubleClick={resetView}
        onContextMenu={onContextMenu}
      />
      {selectBox && (
        <div aria-hidden="true" style={{
          position: "absolute", pointerEvents: "none", zIndex: 5,
          left: Math.min(selectBox.x, selectBox.curX), top: Math.min(selectBox.y, selectBox.curY),
          width: Math.abs(selectBox.curX - selectBox.x), height: Math.abs(selectBox.curY - selectBox.y),
          border: "1px solid rgba(201,162,75,.9)", background: "rgba(201,162,75,.12)",
        }} />
      )}
      {ctxMenu && (
        <div
          ref={ctxMenuRef}
          className="chart-ctx-menu"
          role="menu"
          aria-label={t("ctxMenu")}
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onKeyDown={(e) => {
            const items = [...(ctxMenuRef.current
              ?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
            const i = items.indexOf(document.activeElement as HTMLButtonElement);
            if (e.key === "Escape") { e.preventDefault(); setCtxMenu(null); }
            else if (e.key === "ArrowDown") {
              e.preventDefault(); items[(i + 1) % items.length]?.focus();
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              items[(i - 1 + items.length) % items.length]?.focus();
            } else if (e.key === "Tab") setCtxMenu(null);
          }}
        >
          {chartContextActions(ctxMenu.price)
            .filter((a) => a !== "alert" || p.onAddAlertAtPrice)
            .filter((a) => a !== "snapshot" || p.onSnapshot)
            .map((action) => (
            <button key={action} type="button" role="menuitem"
              onClick={() => runCtxAction(action)}>
              {ctxLabel(action)}
            </button>
          ))}
        </div>
      )}
      {(hoverCandle && p.tool === "cursor") || (overlayLabels.length > 0 && !p.replayMode) ? (
        <div className="ohlc">
          {hoverCandle && p.tool === "cursor"
            ? `${formatBidiDateTime(hoverCandle.time, dateLocale(p.lang) ?? "en")}  O ${fmt(hoverCandle.open)}  H ${fmt(hoverCandle.high)}  L ${fmt(hoverCandle.low)}  C ${fmt(hoverCandle.close)}  Vol ${hoverCandle.volume.toLocaleString(dateLocale(p.lang), { maximumFractionDigits: 0 })}${atr != null && !p.replayMode ? `  ·  ATR14 ${atr.toFixed(2)}` : ""}`
            : overlayLabels.map((l) => (
                <span key={l.label} className="legend-item">
                  <span className="legend-key" style={{ background: l.color }} />{l.label}
                </span>))}
        </div>
      ) : null}
      {overlayLabels.length > 0 && !p.replayMode && (
        <div className="ohlc-legend" aria-hidden="true">{overlayLabels.map((l) => (
          <span key={l.label} className="legend-item">
            <span className="legend-key" style={{ background: l.color }} />{l.label}
          </span>))}</div>
      )}
      {textEdit && (
        <form
          className="text-editor"
          style={{ left: Math.max(56, Math.min(textEdit.x, Math.max(56, size.w - 346))), top: Math.max(44, Math.min(textEdit.y, size.h - 120)) }}
          onSubmit={(e) => {
            e.preventDefault();
            const text = textDraft.trim().slice(0, 500);
            if (text) {
              const d: Drawing = { id: crypto.randomUUID(), kind: "text", a: textEdit.anchor, b: textEdit.anchor, color: p.style.color, width: p.style.width, lineStyle: p.style.lineStyle, text,
                ...(p.style.textSize !== undefined ? { textSize: p.style.textSize } : {}),
                ...(p.style.textFont ? { textFont: p.style.textFont } : {}),
                ...(p.style.textBold !== undefined ? { textBold: p.style.textBold } : {}) };
              p.onDrawingsChange([...p.drawings, d]);
              p.onSelect(d.id);
            }
            setTextEdit(null);
            p.onToolChange("cursor");
          }}
        >
          <input
            autoFocus value={textDraft} maxLength={500} placeholder={t("noteText")}
            aria-label={t("noteText")} onChange={(e) => setTextDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") { setTextEdit(null); p.onToolChange("cursor"); } }}
          />
          <button type="submit">{t("save")}</button>
          <button type="button" aria-label={t("cancelText")} onClick={() => { setTextEdit(null); p.onToolChange("cursor"); }}>{t("cancel")}</button>
        </form>
      )}
      {p.tool !== "cursor" && !textEdit && (
        <div className="draw-hint">
          {draft?.awaitingThird ? (draft.kind === "arc" ? t("hintArcThird") : draft.kind === "pitchfork" ? t("hintPitchforkThird") : draft.kind === "fibchannel" ? t("hintFibChannelThird") : t("hintFibExtThird"))
            : draft?.awaiting ? t(finePointer ? "hintAwaitingClick" : "hintAwaiting")
            : draft ? t("hintDragEnd")
            : p.tool === "hline" || p.tool === "vline" || p.tool === "text"
              ? t(finePointer ? "hintClickPlace" : "hintTapPlace")
              : p.tool === "arc"
                ? t("hintArc")
              : p.tool === "pitchfork"
                ? t("hintPitchfork")
              : p.tool === "fibchannel"
                ? t("hintFibChannel")
              : p.tool === "fibext"
                ? t("hintFibExt")
                : p.tool === "fib"
                ? t("hintFib")
                : isPositionKind(p.tool)
                  ? t(finePointer ? "hintPositionClick" : "hintPosition")
                  : t(finePointer ? "hintClickDrag" : "hintPressDrag")}
        </div>
      )}
      <div className="chart-controls" style={{ bottom: controlsBottom }}>
        <button aria-label={t("zoomIn")} title={t("zoomIn")} onClick={() => zoomBy(0.7, 0.85, true)}><Icon name="plus" /></button>
        <button aria-label={t("zoomOut")} title={t("zoomOut")} onClick={() => zoomBy(1.43, 0.85, true)}><Icon name="minus" /></button>
        <button aria-label={t("resetView")} title={t("resetView")} onClick={resetView}><Icon name="reset" /></button>
      </div>
      {awayFromRealtime && (
        <button className="realtime-btn" style={{ bottom: controlsBottom + 48 }} onClick={() => {
          stopInertia();
          animateViewTo({ ...view, endOffset: 0 }, null);
        }}>
          {view.endOffset > 0.5 ? t("goRealtime") : t("autoScale")}
        </button>
      )}
    </div>
  );
}

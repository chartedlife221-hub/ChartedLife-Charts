import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_DRAWING_STYLE, INTERVAL_MS, alertsPausedForReplay, cloneDrawing, createReplay,
  decodeShareHash, encodeShareHash, replayChartReservePx, shareFooterLines,
  shareImageFileName, shareImageMode, type ShareImageMode,
  alertPriceForLevel, drawingStyle, evaluateAlerts, findGapsForInterval, findGapsMs, GOLD_GAP_OPTIONS, isExpectedGoldMissing, smaSeries, atrSeries, formatDistance, formatSessionCountdown,
  nearestLevel, nearestZoneEdge, normalizeSymbolInput, rearmAlert, resolveSearchAlias, sessionStatus,
  trendlinePriceAtTime, type LevelRef,
  replayAtEnd, replayCycleSpeed, replayIntervalMs, replayRemaining, replaySeek,
  replaySetPlaying, replaySlice, replayStepBack, replayStepForward, replayTick,
  basketLevel, frankfurterUrl, fxCacheIsFresh, mergeFxCache, parseFrankfurterRates, validateFxCache,
  addIndicatorInstance, emaSeries, INDICATOR_SOURCES, indicatorInstanceLabel, resetIndicatorParams, rsiSeries, trendlineValueAt, instancesToLegacySettings, mergeDrawingBuckets, mergeHistory, mergeIndicatorInstances, migrateIndicatorSettings, needsBackfill, nextToolSelection, patchIndicatorInstance, removeIndicatorInstance, replayIndexForTime, searchIndicatorCatalog, toggleFavourite, validateAlerts, validateChartType, validateDrawings, validateDrawingStyle, validateFavourites, validateIndicatorInstances, validateIndicatorSettings, validateLanguage, validateWatchlist,
  catalogCacheIsFresh, formatPriceWithTick, searchCatalog, tickSizeDecimals, validateCatalogCache,
  languageDir, languageLocale, type CatalogEntry, type Language,
  type Candle, type ChartType, type Drawing, type DrawingStyle, type Favourites, type Interval, type PriceAlert,
  type FxCache, type IndicatorInstance, type IndicatorSource, type ReplayState,
  MAX_LAYOUTS, createLayout, deleteLayout, groupWatchRows, renameLayout,
  clampPaletteIndex, dedupePalettePopular, defaultDockTab, dockPanelsVisible, movePaletteIndex, paletteVenue, validateDockTab, type DockTab,
  RANGE_PRESETS, rangeBarsNeeded, rangeIntervalForPreset, rangePresetState, type RangePresetId,
  shortcutAction, sortWatchRows, sparklinePoints, splitFits, validateLayouts,
  validateWatchSort, type ChartLayout, type WatchSort,
  buildDrawingsExport, escapeTopLayer, mergeImportedDrawings,
  mergeWatchlistSymbols, normalizeGridPanes, paneCrosshairTimes,
  parseImportText, resolveSyncCrosshair, setGridPane, applyLinkedSymbol, gridOrientation, validateLinkGroup, LINK_GROUPS, type LinkGroup, type ScreenerInputRow,
  splitAlreadyWatched,
  validatePaneCount, visiblePaneCount,
  type ImportPreview, type LayoutPane, type PaneCount,
  aggregateCandles, candlesToCsv, dataWindowKey, explainAlert, heatIntensity, journalR,
  keyedDataWindowCandle, keyedDataWindowNext, type KeyedDataWindow,
  journalStats, journalToCsv, journalToJson, parseCustomInterval, sanitizeJournalTags,
  validateIndicatorTemplates, validateJournal, validateStyleTemplates,
  deleteSavedFormula, upsertSavedFormula, validateSavedFormulas,
  type AlertExplanation, type CompareMode, type CustomInterval,
  validateWatchlists, createWatchlist, renameWatchlist, deleteWatchlist,
  setActiveWatchlist, moveSymbolToList, activeWatchlistSymbols,
  toggleSymbolInActive, replaceActiveWatchlistSymbols, insertSymbolInList,
  deleteDrawings, type WatchlistsState,
  type IndicatorTemplate, type DrawingStyleTemplate, type JournalEntry, type SavedFormula,
} from "@chartedlife/chart-engine";
import { analyzeChart, mergeNearLevels, type ClatsMark } from "@chartedlife/clats-core";
import { ChartCanvas, type Tool } from "./chart/ChartCanvas.js";
import { DrawingToolbar, type SelectedBounds } from "./chart/DrawingToolbar.js";
import { CLATS_ID_PREFIX, copyAsUserDrawing, marksToDrawings } from "./chart/clatsLayer.js";
import { AskPanel, type ChatMessage } from "./chat/AskPanel.js";
import { askClats } from "./chat/askData.js";
import {
  INTERVALS, POPULAR_COUNT, SYMBOLS, connectKlines, connectWatchlist,
  fetchKlines, fetchSpotCatalog, fetchTickerSnapshots, fetchScreenerTickers, isGoldProxySymbol, marketOf, needsValidation, symbolDisplayName, symbolInfo,
  validateSymbol, type FeedStatus, type SymbolInfo, type Ticker,
} from "./feed/binance.js";
import { canAccessXauusdPersonal, fetchXauusdHistoryWithRetry, footerCopyKey, pollXauusdQuote, xauusdPulsePriceKey } from "./feed/sifting.js";
import { signInWithEmail, signInWithGoogle, signOutCloud, supabase, type User } from "./auth/supabase.js";
import {
  applyDrawings, clearCloudDeletedFor, cloudDeletedFor, collectDrawings,
  deleteCloudState, fetchCloudState, markCloudDeletedFor, pushCloudState, SyncConflictError,
} from "./auth/sync.js";
import { LegalPanel, type LegalDoc } from "./legal/LegalPanel.js";
import { AlertsPanel, formatAlertPrice, type NewAlertInput } from "./alerts/AlertsPanel.js";
import {
  findIdenticalActiveAlert, quickAlertPrefill, quickAlertTargetFor,
  validQuickAlertTarget, type QuickAlertDraft,
} from "./alerts/quickAlert.js";
import {
  disableServerAlerts, enableServerAlerts, isPushSubscribed, pushSupported,
  serverAlertUiState, serverAlertsEnabled, syncServerAlerts,
} from "./alerts/serverAlerts.js";
import { Icon, type IconName } from "./ui/icons.js";
import { ScreenerPanel } from "./screener/ScreenerPanel.js";
import { CalendarPanel } from "./calendar/CalendarPanel.js";
import { makeT, type StringKey } from "./i18n.js";
import { installEntryState, isIosDevice, isStandaloneDisplay, registerServiceWorker, type BeforeInstallPromptEvent } from "./pwa.js";
import { compareHelperKey, displayStatusView, feedStatusView, formatBidiDateTime, nextPhonePanels, priceIsStale, STALE_SHOW_AFTER_MS, tickerLiveForMarket, type PhonePanel, type TickerMarketState } from "./ui/personaFixes.js";

const TOOL_GROUPS: { label: StringKey; tools: { id: Tool; label: StringKey }[] }[] = [
  {
    label: "toolLines",
    tools: [
      { id: "cursor", label: "toolCursor" },
      { id: "trendline", label: "toolTrendline" },
      { id: "hline", label: "toolHline" },
      { id: "vline", label: "toolVline" },
      { id: "arrow", label: "toolArrow" },
      { id: "channel", label: "toolChannel" },
      { id: "pitchfork", label: "toolPitchfork" },
      { id: "ray", label: "toolRay" },
      { id: "extended", label: "toolExtended" },
    ],
  },
  {
    label: "toolShapes",
    tools: [
      { id: "rectangle", label: "toolRectangle" },
      { id: "ellipse", label: "toolEllipse" },
      { id: "triangle", label: "toolTriangle" },
      { id: "arc", label: "toolArc" },
    ],
  },
  {
    label: "toolPosition",
    tools: [
      { id: "longposition", label: "toolLong" },
      { id: "shortposition", label: "toolShort" },
    ],
  },
  {
    label: "toolMore",
    tools: [
      { id: "fib", label: "toolFib" },
      { id: "fibext", label: "toolFibExt" },
      { id: "fibchannel", label: "toolFibChannel" },
      { id: "measure", label: "toolMeasure" },
      { id: "text", label: "toolText" },
    ],
  },
];

const TOOL_ICONS: Record<Tool, IconName> = {
  cursor: "cursor", trendline: "trendline", hline: "hline", vline: "vline",
  arrow: "arrow", channel: "channel", rectangle: "rectangle", ellipse: "ellipse",
  triangle: "triangle", fib: "fib", text: "text",
  longposition: "longposition", shortposition: "shortposition",
  ray: "ray", extended: "extended", fibext: "fibext", measure: "measure", arc: "arc", pitchfork: "pitchfork", fibchannel: "fibchannel",
};

const COLORS = [
  "#c9a24b", "#ffffff", "#e8c877", "#5aa7e8", "#b388d9",
  "#26a69a", "#ef5350", "#ff9800", "#42a5f5", "#ab47bc",
];
const DEFAULT_WATCHLIST = ["BTCUSDT", "ETHUSDT", "XAUUSDT", "DXY"];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function loadStored(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

// Stored values are untrusted (corrupt, hand-edited, old versions):
// always validate with per-item fallback so they cannot crash the app.
// Drawings belong to the SYMBOL, not the timeframe: a trendline drawn
// on 15m must still be there on 1h/4h/1d (anchors are time+price).
// Legacy keys were per-timeframe (chartedlife.drawings.SYM.TF); merge
// every legacy TF bucket for the symbol once, dedupe by id, save under
// the symbol key and remove the legacy keys.
function loadDrawings(symbol: string): Drawing[] {
  const key = `chartedlife.drawings.${symbol}`;
  let migrated = false;
  const buckets: unknown[] = [loadStored(key)];
  try {
    const legacy: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(`${key}.`)) legacy.push(k);
    }
    for (const k of legacy) { buckets.push(loadStored(k)); localStorage.removeItem(k); migrated = true; }
  } catch { /* storage unavailable */ }
  const out = mergeDrawingBuckets(buckets);
  if (migrated) saveJson(key, out);
  return out;
}

function saveJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Surface, never silent: quota/private-mode save loss must be seen.
    window.dispatchEvent(new CustomEvent("chartedlife:storage-error"));
    return false;
  }
}

// A share link (#s=BTCUSDT&tf=15m&clats=1) opens that view for anyone,
// guest included. It carries view settings only — never drawings,
// watchlist, alerts or account data. Legal/auth hashes decode to null.
// An unverified share symbol (typed pair or XAUT) is validated against
// Binance on landing; watchlist add stays gated until that passes.
const INITIAL_SHARE = decodeShareHash(window.location.hash, {
  symbol: "BTCUSDT", interval: "15m", clats: false,
});
const initialSymbol = INITIAL_SHARE &&
  (SYMBOLS.some((x) => x.symbol === INITIAL_SHARE.symbol) || (INITIAL_SHARE.symbol.endsWith("USDT") || INITIAL_SHARE.symbol.endsWith("USDC")))
  ? INITIAL_SHARE.symbol : "BTCUSDT";

/**
 * Fingerprint of everything a cloud push would upload. Used by the
 * delete-tombstone hold: after re-sign-in following a cloud delete,
 * pushes stay held while this signature is unchanged, so signing in
 * (or switching symbol, which does not change it) can never silently
 * re-upload the pre-delete state. A real edit changes it and sync
 * resumes — that edit is the user opting back in.
 */
function syncedStateSignature(parts: {
  watchlist: unknown; alerts: unknown; style: unknown;
  indicators: unknown; showClats: unknown; lang: unknown;
  chartType?: unknown; favourites?: unknown;
  layouts?: unknown; activeLayoutId?: unknown; grid?: unknown; watchlists?: unknown;
  savedFormulas?: unknown;
}): string {
  return JSON.stringify({ ...parts, drawings: collectDrawings() });
}

/** datetime-local value in the viewer's timezone (not UTC). */
function localDateTimeValue(time: number): string {
  const d = new Date(time - new Date(time).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}


/** Grid panes 3/4 (v0.29): own symbol/timeframe feed + per-symbol
 *  drawings, same honesty rules as pane 2. Identical symbol+interval
 *  panes share one stream via the feed dedupe registry. */
function ExtraPane(props: {
  index: number; pane: LayoutPane; active: boolean;
  onActivate: () => void; lang: Language;
  tool: Tool; onToolChange: (t: Tool) => void;
  indicators: IndicatorInstance[]; style: DrawingStyle;
  chartType: ChartType; showSessions: boolean; drawingsVisible: boolean;
  alerts: PriceAlert[]; onAlertLineClick: () => void;
  catalogEntry?: CatalogEntry | undefined;
  syncCrosshairTime: number | null;
  onCrosshairTime: (time: number | null) => void;
  headLabel: string; magnet?: boolean;
}) {
  const t = makeT(props.lang);
  const info = symbolInfo(props.pane.symbol, props.catalogEntry);
  // Candles tagged with their feed key (v0.29.1): on symbol change
  // the old pane's candles never render under the new header, not
  // even for the one render before the effect clears them.
  const feedKey = `${props.pane.symbol}|${props.pane.interval}`;
  const [feed, setFeed] = useState<{ key: string; candles: Candle[] }>(
    { key: "", candles: [] });
  const candles = feed.key === feedKey ? feed.candles : [];
  const setCandles = (next: Candle[] |
    ((prev: Candle[]) => Candle[])) =>
    setFeed((prev) => ({ key: feedKey, candles:
      typeof next === "function"
        ? (next as (p: Candle[]) => Candle[])(
            prev.key === feedKey ? prev.candles : [])
        : next }));
  const [status, setStatus] = useState<FeedStatus>("loading");
  const [drawings, setDrawings] = useState<Drawing[]>(() =>
    loadDrawings(props.pane.symbol));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    setDrawings(loadDrawings(props.pane.symbol));
    setSelectedId(null);
  }, [props.pane.symbol]);
  useEffect(() => {
    if (!info.pair) { setCandles([]); setStatus("not-connected"); return; }
    let live = true;
    let closeWs: (() => void) | undefined;
    setStatus("loading");
    setCandles([]);
    fetchKlines(info.pair, props.pane.interval)
      .then((history) => {
        if (!live) return;
        setCandles(history);
        closeWs = connectKlines(info.pair!, props.pane.interval, (c) => {
          if (live) setCandles((prev) =>
            mergeHistory(prev, [c], INTERVAL_MS[props.pane.interval]).candles);
        }, (st) => { if (live) setStatus(st); }, () => { /* gap visible */ });
      })
      .catch(() => { if (live) setStatus("error"); });
    return () => { live = false; closeWs?.(); };
    // info identity changes with catalog; pair+interval are the feed key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info.pair, props.pane.interval]);
  return (
    <main className={`split-pane pane${props.active ? " pane-active" : ""}`}
      onPointerDownCapture={props.onActivate}
      aria-label={`${props.headLabel} ${info.label} ${props.pane.interval}`}>
      <div className={`split-pane-head${props.active ? " pane-head-active" : ""}`}>
        <strong dir="ltr">{info.label}</strong>
        <span dir="ltr">{props.pane.interval}</span>
        <span className={`status status-${status}`}><span className="dot" /> {t(status === "live" ? "statusLive" : status === "loading" ? "statusLoading" : status === "reconnecting" ? "statusReconnecting" : status === "error" ? "statusError" : "statusNotConnected")}</span>
      </div>
      {info.pair ? (
        <ChartCanvas
          lang={props.lang}
          key={`grid-${props.index}-${props.pane.symbol}-${props.pane.interval}`}
          candles={candles}
          interval={props.pane.interval}
          tool={props.tool}
          onToolChange={props.onToolChange}
          drawings={props.drawingsVisible ? drawings : []}
          onDrawingsChange={(d) => {
            setDrawings(d);
            saveJson(`chartedlife.drawings.${props.pane.symbol}`, d);
          }}
          selectedId={selectedId}
          onSelect={setSelectedId}
          indicators={props.indicators}
          style={props.style}
          feedStatus={status}
          chartType={props.chartType}
          showSessions={props.showSessions}
          priceDecimals={tickSizeDecimals(info.tickSize)}
          symbol={props.pane.symbol}
          alerts={props.alerts}
          onAlertLineClick={props.onAlertLineClick}
          syncCrosshairTime={props.syncCrosshairTime}
          onCrosshairTime={props.onCrosshairTime}
          magnet={props.magnet}
        />
      ) : (
        <div className="empty">
          <h2>{info.symbol === "XAUUSD" ? t("xauusdSetup") : t("feedNotConnectedYet", { label: info.label })}</h2>
          <p>{info.symbol === "XAUUSD" ? t("xauusdSetupBody") : t("noFakeData")}</p>
        </div>
      )}
      {info.pair && candles.length === 0 && status === "loading" && (
        <div className="overlay skeleton pane-loading"
          aria-label={t("loadingCandles")}>
          <p>{t("loadingSymbol", { label: info.label })}</p>
        </div>
      )}
    </main>
  );
}

export function App() {
  // v0.31.0: last symbol/timeframe persist across refresh (guest
  // localStorage). Share link still wins for that landing; the
  // effect below then saves it as the new last view.
  const [symbol, setSymbol] = useState<string>(() => {
    if (INITIAL_SHARE) return initialSymbol;
    const v = loadStored("chartedlife.symbol");
    return typeof v === "string" && (/^[A-Z0-9]{2,20}(USDT|USDC)$/.test(v) || v === "DXY")
      ? (v as string) : initialSymbol;
  });
  const [interval, setInterval] = useState<Interval>(() => {
    if (INITIAL_SHARE) return INITIAL_SHARE.interval;
    const v = loadStored("chartedlife.interval");
    return typeof v === "string" && ["1m","3m","5m","15m","30m","1h","2h","4h","6h","12h","1d","1w","1M"].includes(v)
      ? (v as Interval) : "15m";
  });
  useEffect(() => { saveJson("chartedlife.symbol", symbol); }, [symbol]);
  useEffect(() => { saveJson("chartedlife.interval", interval); }, [interval]);
  // UI language EN/AR: persisted on device, synced additively under
  // settings.language. Arabic flips chrome to RTL; chart canvas,
  // rail, price axis, symbols and numbers stay LTR (see styles).
  const [lang, setLang] = useState<Language>(() =>
    validateLanguage(loadStored("chartedlife.language")));
  const t = useMemo(() => makeT(lang), [lang]);
  const indicatorName = (kind: string, fallback: string): string =>
    lang === "ar" ? t(`indName_${kind}` as StringKey) : fallback;
  // Pointer-aware a11y wording (v0.23.2): desktop says click, not tap.
  const finePointer = typeof window !== "undefined"
    && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const locale = languageLocale(lang);
  const langDirtyRef = useRef(false);
  const chooseLanguage = useCallback((next: Language) => {
    langDirtyRef.current = true;
    setLang(next);
    saveJson("chartedlife.language", next);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = languageDir(lang);
  }, [lang]);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState<FeedStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("cursor");
  // Indicator instances (v0.17.0 library): persisted on device, synced
  // additively under settings.indicatorInstances; legacy settings are
  // migrated on load and still derived back for old clients.
  const [indicators, setIndicators] = useState<IndicatorInstance[]>(() =>
    validateIndicatorInstances(loadStored("chartedlife.indicatorInstances")) ??
    migrateIndicatorSettings(validateIndicatorSettings(loadStored("chartedlife.indicators"))));
  const legacyIndicators = useMemo(() => instancesToLegacySettings(indicators), [indicators]);
  // Chart type + favourites (v0.18.0): persisted, synced additively
  // under settings.chartType / settings.favourites; old clients ignore.
  const [chartType, setChartType] = useState<ChartType>(() =>
    validateChartType(loadStored("chartedlife.chartType")));
  const [favourites, setFavourites] = useState<Favourites>(() =>
    validateFavourites(loadStored("chartedlife.favourites")));
  const prefsDirtyRef = useRef(false);
  const chooseChartType = useCallback((next: ChartType) => {
    prefsDirtyRef.current = true;
    setChartType(next);
    saveJson("chartedlife.chartType", next);
  }, []);
  const updateFavourites = useCallback((fn: (prev: Favourites) => Favourites) => {
    prefsDirtyRef.current = true;
    setFavourites((prev) => { const next = fn(prev); saveJson("chartedlife.favourites", next); return next; });
  }, []);
  // v0.30 best-of-best: compare overlay, custom interval aggregation,
  // templates, replay journal, alert explanation. Local-persisted;
  // honest labels, paper only, deterministic explanation.
  const [compareSymbol, setCompareSymbol] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState<CompareMode>("percent");
  const [compareCandles, setCompareCandles] = useState<Candle[]>([]);
  const [customInterval, setCustomInterval] = useState<CustomInterval | null>(null);
  const [compareQuery, setCompareQuery] = useState("");
  const [renkoBrickPct, setRenkoBrickPct] = useState<number>(() => {
    const v = loadStored("chartedlife.renkoBrickPct");
    return typeof v === "number" && [0.1, 0.25, 0.5, 1].includes(v) ? v : 0.5;
  });
  const [heatmapOn, setHeatmapOn] = useState<boolean>(() =>
    loadStored("chartedlife.heatmap") !== false);
  const [customDraft, setCustomDraft] = useState("");
  const [indTemplates, setIndTemplates] = useState<IndicatorTemplate[]>(() =>
    validateIndicatorTemplates(loadStored("chartedlife.indTemplates")));
  const [styleTemplates, setStyleTemplates] = useState<DrawingStyleTemplate[]>(() =>
    validateStyleTemplates(loadStored("chartedlife.styleTemplates")));
  const [templateName, setTemplateName] = useState("");
  const [journal, setJournal] = useState<JournalEntry[]>(() =>
    validateJournal(loadStored("chartedlife.journal")));
  const [journalNote, setJournalNote] = useState("");
  const [journalTagsDraft, setJournalTagsDraft] = useState("");
  const [journalEpisodeDraft, setJournalEpisodeDraft] = useState("");
  // v0.34 saved custom-formula library: local-persisted, synced
  // additively under settings.savedFormulas (old clients ignore it).
  const [savedFormulas, setSavedFormulas] = useState<SavedFormula[]>(() =>
    validateSavedFormulas(loadStored("chartedlife.savedFormulas")));
  const [formulaNameDraft, setFormulaNameDraft] = useState("");
  const [formulaExprDraft, setFormulaExprDraft] = useState("EMA(close,20)-EMA(close,50)");
  const updateSavedFormulas = useCallback((next: SavedFormula[]) => {
    setSavedFormulas(next);
    saveJson("chartedlife.savedFormulas", next);
  }, []);
  const [lastExplanation, setLastExplanation] = useState<AlertExplanation | null>(null);
  const downloadText = useCallback((name: string, text: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: name.endsWith(".json") ? "application/json" : "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, []);
  // v0.24 layouts + split: persisted local, synced additively under
  // settings.layouts. Drawings stay per-symbol; a layout only records
  // panes/indicators/visibility, never copies or deletes drawings.
  const [layouts, setLayouts] = useState<ChartLayout[]>(() =>
    validateLayouts(loadStored("chartedlife.layouts")));
  const [activeLayoutId, setActiveLayoutId] = useState<string | null>(() => {
    const v = loadStored("chartedlife.activeLayoutId");
    return typeof v === "string" ? v : null;
  });
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importReplaceArmed, setImportReplaceArmed] = useState(false);
  // True only after Preview pressed for current text (v0.29.2:
  // 'nothing recognisable' must never show pre-preview/stale).
  const [importPreviewed, setImportPreviewed] = useState(false);
  // Import opened from Watch returns there on close (v0.29.2).
  const [importFromWatch, setImportFromWatch] = useState(false);
  const [importNonce, setImportNonce] = useState(0);
  const [layoutNameDraft, setLayoutNameDraft] = useState("");
  const [renameDraft, setRenameDraft] = useState<{ id: string; name: string } | null>(null);
  // v0.29 grid: 1/2/4 panes (desktop >=900px; phone single).
  // Migrates the legacy splitOn boolean; layouts carry panes+sync.
  const [paneCount, setPaneCount] = useState<PaneCount>(() =>
    INITIAL_SHARE?.symbol2 !== undefined ? 2
      : validatePaneCount(loadStored("chartedlife.paneCount"),
        loadStored("chartedlife.splitOn")));
  const splitOn = paneCount > 1;
  // Default ON for grid (v0.29.1); only explicit stored false is off.
  const [syncCrosshair, setSyncCrosshair] = useState<boolean>(() =>
    resolveSyncCrosshair(loadStored("chartedlife.syncCrosshair")));
  const [gridMenuOpen, setGridMenuOpen] = useState(false);
  const toggleSyncCrosshair = useCallback(() => {
    setSyncCrosshair((prev) => {
      saveJson("chartedlife.syncCrosshair", !prev);
      return !prev;
    });
  }, []);
  const [crosshairSync, setCrosshairSync] = useState<
    { time: number | null; source: number }>({ time: null, source: 0 });
  const [extraPanes, setExtraPanes] = useState<LayoutPane[]>(() =>
    normalizeGridPanes(loadStored("chartedlife.gridPanes")).slice(2));
  // v0.33 colour-linked panes: same colour = symbol changes together.
  const [paneLinks, setPaneLinks] = useState<LinkGroup[]>(() => {
    const stored = loadStored("chartedlife.paneLinks");
    const fromPanes = normalizeGridPanes(loadStored("chartedlife.gridPanes"))
      .map((x) => validateLinkGroup(x.linkGroup));
    return Array.from({ length: 6 }, (_, i) =>
      validateLinkGroup(Array.isArray(stored) ? stored[i] : fromPanes[i]));
  });
  const setPaneLink = useCallback((index: number, group: LinkGroup) => {
    setPaneLinks((prev) => {
      const next = [...prev]; next[index] = group;
      saveJson("chartedlife.paneLinks", next);
      return next;
    });
  }, []);
  const [screenerOpen, setScreenerOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [screenerRows, setScreenerRows] = useState<ScreenerInputRow[]>([]);
  const [screenerLoading, setScreenerLoading] = useState(false);
  const [screenerError, setScreenerError] = useState(false);
  const [screenerAsOf, setScreenerAsOf] = useState<number | null>(null);
  const [symbol2, setSymbol2] = useState<string>(() =>
    INITIAL_SHARE?.symbol2 ?? (typeof loadStored("chartedlife.symbol2") === "string"
      ? (loadStored("chartedlife.symbol2") as string) : "ETHUSDT"));
  const [interval2, setInterval2] = useState<Interval>(INITIAL_SHARE?.interval2 ?? "1h");
  const [candles2, setCandles2] = useState<Candle[]>([]);
  // Feed key candles2 belongs to (v0.29.1 stale-candle guard).
  const [candles2For, setCandles2For] = useState("");
  const [status2, setStatus2] = useState<FeedStatus>("loading");
  const [drawings2, setDrawings2] = useState<Drawing[]>([]);
  const [selected2Id, setSelected2Id] = useState<string | null>(null);
  const [drawingsVisible, setDrawingsVisible] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [watchSort, setWatchSort] = useState<WatchSort>(() =>
    validateWatchSort(loadStored("chartedlife.watchSort")));
  const [, setDockWatch] = useState<boolean>(() =>
    loadStored("chartedlife.dockWatch") === true);
  // v0.26.0 D2: tabbed right dock (desktop). Stored choice wins;
  // default open only >=1600px. Panels keep their own state/logic —
  // the dock only decides which one is shown, non-modally.
  const [rangeSignal, setRangeSignal] = useState<
    { preset?: RangePresetId; dateMs?: number; nonce: number }>({ nonce: 0 });
  const [activeRange, setActiveRange] = useState<RangePresetId | null>(null);
  const [rangeNote, setRangeNote] = useState<string | null>(null);
  const pendingRangeRef = useRef<RangePresetId | null>(null);
  const [goDate, setGoDate] = useState("");
  const [dockTab, setDockTab] = useState<DockTab | null>(() =>
    defaultDockTab(typeof window !== "undefined" ? window.innerWidth : 0,
      validateDockTab(loadStored("chartedlife.dockTab"))));
  const [focusMode, setFocusMode] = useState(false);
  const [activePane, setActivePane] = useState(1);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [sparks, setSparks] = useState<Record<string, number[]>>({});
  const [wideViewport, setWideViewport] = useState<boolean>(() =>
    typeof window !== "undefined" && splitFits(window.innerWidth));
  useEffect(() => {
    const onResize = () => setWideViewport(splitFits(window.innerWidth));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const updateLayouts = useCallback((next: ChartLayout[]) => {
    setLayouts(next);
    saveJson("chartedlife.layouts", next);
  }, []);
  const choosePaneCount = useCallback((next: PaneCount) => {
    setPaneCount(next);
    saveJson("chartedlife.paneCount", next);
    saveJson("chartedlife.splitOn", next > 1);
    if (next === 1) setActivePane(1);
  }, []);
  const updateExtraPane = useCallback((index: number, patch: Partial<LayoutPane>) => {
    setExtraPanes((prev) => {
      const all = setGridPane(
        [{ symbol: "BTCUSDT", interval: "15m" },
         { symbol: "ETHUSDT", interval: "1h" }, ...prev], index, patch);
      const next = all.slice(2);
      saveJson("chartedlife.gridPanes",
        [{ symbol: "BTCUSDT", interval: "15m" },
         { symbol: "ETHUSDT", interval: "1h" }, ...next]);
      return next;
    });
  }, []);
  const reportCrosshair = useCallback((source: number, time: number | null) => {
    setCrosshairSync((prev) =>
      time === null && prev.source !== source ? prev
        : prev.time === time && prev.source === source ? prev
        : { time, source });
  }, []);
  // Visible sync state (outside profile) + ticker-stream honesty.
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "error" | "paused">("idle");
  const [syncRetryNonce, setSyncRetryNonce] = useState(0);
  // v0.36.8: per-market ticker liveness (spot/futures), scoped to
  // the open symbol below — never one global flag for every feed.
  const [tickerMarkets, setTickerMarkets] = useState<TickerMarketState>({ spot: true, futures: true });
  const [backfilling, setBackfilling] = useState(false);
  const [firstRunHint, setFirstRunHint] = useState<boolean>(() =>
    loadStored("chartedlife.firstRunHintSeen") !== true);
  const dismissFirstRunHint = useCallback(() => {
    setFirstRunHint(false);
    saveJson("chartedlife.firstRunHintSeen", true);
  }, []);
  const [indicatorQuery, setIndicatorQuery] = useState("");
  const [indSettingsOpen, setIndSettingsOpen] = useState<string | null>(null);
  // Set when the user changes indicators/CLATS while the sign-in cloud
  // fetch is still in flight: their latest choice wins over the fetch.
  const indicatorDirtyRef = useRef(false);
  const saveIndicators = useCallback((next: IndicatorInstance[]) => {
    saveJson("chartedlife.indicatorInstances", next);
    saveJson("chartedlife.indicators", instancesToLegacySettings(next));
  }, []);
  const updateIndicators = useCallback((fn: (prev: IndicatorInstance[]) => IndicatorInstance[]) => {
    indicatorDirtyRef.current = true;
    setIndicators((prev) => { const next = fn(prev); saveIndicators(next); return next; });
  }, [saveIndicators]);
  // CLATS layer is off until the user turns it on (remembered on this device).
  const [showClats, setShowClats] = useState<boolean>(() =>
    INITIAL_SHARE ? INITIAL_SHARE.clats : loadStored("chartedlife.showClats") === true);
  // Session ribbon on by default (subtle), remembered on device.
  const [showSessions, setShowSessions] = useState<boolean>(() =>
    loadStored("chartedlife.showSessions") !== false);
  const [recentSymbols, setRecentSymbols] = useState<string[]>(() => {
    const v = loadStored("chartedlife.recentSymbols");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  });
  const [minuteNow, setMinuteNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setMinuteNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);
  // Ask CLATS chat: what was said and what it drew (session only, never saved).
  const [askOpen, setAskOpen] = useState(false);
  const [askBusy, setAskBusy] = useState(false);
  const [askMessages, setAskMessages] = useState<ChatMessage[]>([]);
  const [askMarks, setAskMarks] = useState<ClatsMark[]>([]);
  const [askMeta, setAskMeta] = useState<string | null>(null);
  const [askMinimized, setAskMinimized] = useState(false);
  const [scaleReset, setScaleReset] = useState(0);
  const [validated, setValidated] = useState<ReadonlySet<string>>(() => {
    const v = loadStored("chartedlife.validatedSymbols");
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  });
  const markValidated = useCallback((sym: string) => {
    setValidated((prev) => {
      if (prev.has(sym)) return prev;
      const next = new Set(prev).add(sym);
      saveJson("chartedlife.validatedSymbols", [...next]);
      return next;
    });
  }, []);
  // Share-link landings already attempted this session (no retry loop;
  // a failed attempt is cleared so a later landing can retry).
  const landingValidationRef = useRef<Set<string>>(new Set());
  const askToken = useRef(0);
  const askSeq = useRef(0);
  const [tickers, setTickers] = useState<Record<string, Ticker>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [multiSelect, setMultiSelect] = useState(false);
  const [magnet, setMagnet] = useState<boolean>(() => loadStored("chartedlife.magnet") === true);
  const [, setSelectedBounds] = useState<SelectedBounds | null>(null);
  const [draggingDrawing, setDraggingDrawing] = useState(false);
  // CLATS marks whose explanation was dismissed this session: tapping
  // them selects silently; tapping the same mark again reopens.
  const [dismissedMarks, setDismissedMarks] = useState<ReadonlySet<string>>(new Set());
  const [undo, setUndo] = useState<{ drawings: Drawing[]; selectedId: string | null; label: string } | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const showNotice = useCallback((msg: string) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(msg);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);
  const [profile, setProfile] = useState<string>(() => {
    const v = loadStored("chartedlife.profile");
    return typeof v === "string" ? v.slice(0, 40) : "";
  });
  const [profileDraft, setProfileDraft] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  // v0.30.5 PWA install/update/offline honesty.
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pwaUpdate, setPwaUpdate] = useState<(() => void) | null>(null);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallPrompt(e as BeforeInstallPromptEvent); };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    registerServiceWorker((apply) => setPwaUpdate(() => apply));
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);
  const installState = installEntryState({
    standalone: isStandaloneDisplay((q) => window.matchMedia(q),
      (navigator as { standalone?: boolean }).standalone),
    hasPrompt: installPrompt !== null,
    ios: isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
  });
  const runInstall = async () => {
    if (!installPrompt) { setInstallHelpOpen(true); return; }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  };
  const legalDocFromHash = useCallback((): LegalDoc | null =>
    window.location.hash === "#privacy" ? "privacy" : window.location.hash === "#terms" ? "terms" : window.location.hash === "#trust" ? "trust" : null, []);
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(() => legalDocFromHash());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const openLegal = useCallback((d: LegalDoc) => { setProfileOpen(false); setLegalDoc(d); window.location.hash = d; }, []);
  const closeLegal = useCallback(() => {
    setLegalDoc(null);
    // Only clear our own legal hash; never touch Supabase auth hashes
    // (#access_token=... etc.) that may still be processing.
    if (window.location.hash === "#privacy" || window.location.hash === "#terms" || window.location.hash === "#trust") {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);
  // In-page hash changes (pasted #privacy/#terms, back/forward) open/close
  // the panel. Auth redirect hashes are ignored entirely.
  useEffect(() => {
    const onHashChange = () => {
      const doc = legalDocFromHash();
      if (doc) { setLegalDoc(doc); return; }
      if (window.location.hash === "") { setLegalDoc(null); return; }
      // Pasted share link while already on the page: apply its view.
      // Auth redirect hashes decode to null and are ignored entirely.
      const share = decodeShareHash(window.location.hash, {
        symbol: "BTCUSDT", interval: "15m", clats: false,
      });
      if (share && (SYMBOLS.some((x) => x.symbol === share.symbol) || (share.symbol.endsWith("USDT") || share.symbol.endsWith("USDC")))) {
        exitReplayRef.current();
        setSymbol(share.symbol);
        setInterval(share.interval);
        setShowClats(share.clats);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [legalDocFromHash]);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudAccessToken, setCloudAccessToken] = useState<string | null>(null);
  // v0.36.7 XAUUSD spot personal-use gate (UX mirror; proxy re-verifies).
  const xauusdPersonalAccess = canAccessXauusdPersonal(cloudUser);
  // v0.36.18: stable identity for the feed effect. Supabase auth
  // events hand back a fresh user object (and refreshed token) on
  // focus/refresh; depending on object identity re-ran the feed
  // effect, cleared candles and re-fetched — part of the spot
  // first-open flash. Identity key + token ref keep one fetch.
  const cloudIdentity = useMemo(
    () => cloudUser ? { id: cloudUser.id, email: cloudUser.email ?? null } : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cloudUser?.id, cloudUser?.email]);
  const cloudAccessTokenRef = useRef<string | null>(null);
  cloudAccessTokenRef.current = cloudAccessToken;
  const [authEmail, setAuthEmail] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setCloudUser(data.session?.user ?? null);
      setCloudAccessToken(data.session?.access_token ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setCloudUser(session?.user ?? null);
      setCloudAccessToken(session?.access_token ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const watchlistKey = cloudUser
    ? `chartedlife.watchlist.cloud.${cloudUser.id}`
    : profile
      ? `chartedlife.watchlist.${profile.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : "chartedlife.watchlist";
  // v0.32.1 single source of truth: `watchlists` owns every list;
  // `watchlist` is DERIVED from the active list. The old dual state
  // (watchlist + watchlists synced by two effects) raced: adding a
  // symbol while a custom list was active could write the main
  // list's symbols over it and counts disagreed (audit defect 5).
  const loadWatchlistsFor = (key: string): WatchlistsState =>
    validateWatchlists(loadStored(`${key}.lists`),
      validateWatchlist(loadStored(key) ?? loadStored("chartedlife.watchlist"),
        DEFAULT_WATCHLIST));
  const [watchlists, setWatchlists] = useState<WatchlistsState>(() => {
    const v = loadStored("chartedlife.profile");
    const name = typeof v === "string" ? v.slice(0, 40) : "";
    const key = name
      ? `chartedlife.watchlist.${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : "chartedlife.watchlist";
    return loadWatchlistsFor(key);
  });
  const [watchlistsIdentity, setWatchlistsIdentity] = useState(watchlistKey);
  const [watchlistNameDraft, setWatchlistNameDraft] = useState("");
  const watchlist = useMemo(() => activeWatchlistSymbols(watchlists), [watchlists]);
  // On identity change load that identity's lists. Persist effect
  // below is identity-gated so the previous identity's lists are
  // never written under the new identity's key.
  useEffect(() => {
    if (watchlistsIdentity === watchlistKey) return;
    setWatchlists(loadWatchlistsFor(watchlistKey));
    setWatchlistsIdentity(watchlistKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchlistKey, watchlistsIdentity]);
  useEffect(() => {
    if (watchlistsIdentity !== watchlistKey) return;
    saveJson(`${watchlistKey}.lists`, watchlists);
    saveJson(watchlistKey, activeWatchlistSymbols(watchlists));
  }, [watchlists, watchlistKey, watchlistsIdentity]);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  // Free price alerts: guest + signed-in, persisted locally and synced
  // additively in cloud state. Evaluated in-browser while open (no push).
  const [alerts, setAlerts] = useState<PriceAlert[]>(() =>
    validateAlerts(loadStored("chartedlife.alerts")));
  const [alertsOpen, setAlertsOpen] = useState(false);
  // v0.32.1 alert-from-row quick sheet: never an instant cross at
  // the current price (fired within seconds, toast behind panel).
  const [quickAlert, setQuickAlert] = useState<QuickAlertDraft | null>(null);
  const [alertToast, setAlertToast] = useState<string | null>(null);
  const alertToastTimer = useRef<number | undefined>(undefined);
  const alertPrevPrices = useRef<Map<string, number>>(new Map());
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(
    () => ("Notification" in window ? Notification.permission : "unsupported"));
  useEffect(() => { saveJson("chartedlife.alerts", alerts); }, [alerts]);
  // v0.31.0 server alerts (beta setup): flag-gated off until a VAPID
  // public key is configured; tab-open alerts above are unchanged.
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [serverAlertError, setServerAlertError] = useState<string | null>(null);
  useEffect(() => {
    if (serverAlertsEnabled) void isPushSubscribed().then(setPushSubscribed);
  }, []);
  const serverState = serverAlertUiState({
    enabled: serverAlertsEnabled,
    signedIn: cloudUser !== null,
    supported: typeof window !== "undefined" && pushSupported(),
    ios: typeof navigator !== "undefined"
      && isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
    standalone: typeof window !== "undefined"
      && isStandaloneDisplay((q) => window.matchMedia(q),
        (navigator as { standalone?: boolean }).standalone),
    permission: notifPermission,
    subscribed: pushSubscribed,
  });
  // Mirror eligible alerts while opted in; no-op when flag off.
  useEffect(() => {
    if (!serverAlertsEnabled || !cloudUser || !pushSubscribed) return;
    void syncServerAlerts(cloudUser.id, alerts).then((err) => {
      if (err) setServerAlertError(err);
    });
  }, [alerts, cloudUser, pushSubscribed]);
  // Frankfurter daily FX reference for Pulse (USD/KWD + USD Basket
  // proxy, not DXY). Cached 6h in localStorage; stale cache renders
  // labelled; no cache + fetch failure hides the FX row entirely.
  const [fxCache, setFxCache] = useState<FxCache | null>(() =>
    validateFxCache(loadStored("chartedlife.fx.v1")));
  const [fxStale, setFxStale] = useState(false);
  useEffect(() => {
    const cached = validateFxCache(loadStored("chartedlife.fx.v1"));
    if (cached && fxCacheIsFresh(cached, Date.now())) return;
    let cancelled = false;
    void fetch(frankfurterUrl(new Date()))
      .then(async (res) => {
        if (!res.ok) throw new Error(`fx ${res.status}`);
        const ref = parseFrankfurterRates(await res.json() as unknown);
        if (!ref) throw new Error("fx malformed");
        if (cancelled) return;
        const merged = mergeFxCache(cached, ref, Date.now());
        saveJson("chartedlife.fx.v1", merged);
        setFxCache(merged);
        setFxStale(false);
      })
      .catch(() => { if (!cancelled && cached) setFxStale(true); });
    return () => { cancelled = true; };
  }, []);

  const [shareOpen, setShareOpen] = useState(false);
  // Detected when the share sheet opens: some in-app browsers cannot
  // share files, so the button must say Download there, not Share.
  const [shareMode, setShareMode] = useState<ShareImageMode>("download");
  useEffect(() => {
    if (!shareOpen) return;
    const nav = navigator as Navigator & {
      canShare?: (data: { files: File[] }) => boolean;
      share?: unknown;
    };
    let canFiles: boolean | null = null;
    try {
      const probe = new File([""], "probe.png", { type: "image/png" });
      canFiles = nav.canShare ? nav.canShare({ files: [probe] }) : null;
    } catch { canFiles = false; }
    setShareMode(shareImageMode({ hasShare: typeof nav.share === "function", canShareFiles: canFiles }));
  }, [shareOpen]);
  const [style, setStyle] = useState<DrawingStyle>(() =>
    validateDrawingStyle(loadStored("chartedlife.drawingStyle"), DEFAULT_DRAWING_STYLE));
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchResults, setSearchResults] = useState<SymbolInfo[]>(SYMBOLS.slice(0, POPULAR_COUNT));
  const [paletteIndex, setPaletteIndex] = useState(0);
  // v0.36.9: footer/data-window OHLC is keyed by symbol+interval.
  // Unkeyed, the pinned candle survived a symbol switch (the new
  // canvas reports null, pin persistence keeps prev) and the footer
  // showed the prior symbol's values. Keyed derivation reads blank
  // in the switch render itself; the effect drops the stored candle
  // so switching back cannot resurrect it either.
  const [hoverState, setHoverState] = useState<KeyedDataWindow<Candle>>(
    { key: "", candle: null });
  const hoverKey = dataWindowKey(symbol,
    customInterval && customInterval.base === interval
      ? customInterval.label : interval);
  const hoverCandle = keyedDataWindowCandle(hoverState, hoverKey);
  useEffect(() => {
    setHoverState((prev) => prev.key === hoverKey
      ? prev : { key: hoverKey, candle: null });
  }, [hoverKey]);
  // Binance spot catalog (v0.22.0): cached 6h on device, fetched
  // browser-direct on first search open. Stale cache stays usable
  // while refreshing; failure keeps builtins + typed-pair checks and
  // the search sheet says so (catalogOffline), never silently.
  const [catalogCache, setCatalogCache] = useState(
    () => validateCatalogCache(loadStored("chartedlife.catalog.v1")));
  const catalog: CatalogEntry[] = catalogCache?.entries ?? [];
  // Saved catalog past its 6h TTL is labelled stale in the search
  // sheet until a refresh lands — never passed off as live.
  const catalogStale = catalogCache !== null && !catalogCacheIsFresh(catalogCache, minuteNow);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const catalogFetchRef = useRef(false);
  const catalogBySymbol = useMemo(
    () => new Map(catalog.map((e) => [e.symbol, e])), [catalog]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [openPanel, setOpenPanel] = useState<"timeframe" | "indicators" | "clats" | "tools" | "plan" | null>(null);
  // Tap active tool again -> Cursor (deselect); tap Cursor -> cancel;
  // tap another tool -> switch directly. ChartCanvas cancels any
  // armed/draft drawing whenever the tool value changes.
  const chooseTool = useCallback((tapped: Tool) => {
    setTool((cur) => nextToolSelection(cur, tapped));
    setOpenPanel(null);
  }, []);
  const seqRef = useRef(0);
  const candlesRef = useRef<Candle[]>([]);
  candlesRef.current = candles;
  const searchRef = useRef<HTMLInputElement>(null);

  const info = useMemo(() => symbolInfo(symbol, catalogBySymbol.get(symbol)), [symbol, catalogBySymbol]);
  // v0.36.7: owner XAUUSD personal feed is a connected feed (pair null
  // only means no Binance pair). Guests/non-owners unchanged.
  const hasConnectedFeed = Boolean(info.pair) || (symbol === "XAUUSD" && xauusdPersonalAccess);
  const tickerLive = tickerLiveForMarket(info.pair ? marketOf(info.pair) : null, tickerMarkets);
  const info2 = useMemo(() => symbolInfo(symbol2, catalogBySymbol.get(symbol2)), [symbol2, catalogBySymbol]);
  const splitActive = splitOn && wideViewport;
  const gridPanesAll: LayoutPane[] = [
    { symbol, interval, linkGroup: paneLinks[0] ?? "none" },
    { symbol: symbol2, interval: interval2, linkGroup: paneLinks[1] ?? "none" },
    ...extraPanes.map((x, i) => ({ ...x, linkGroup: paneLinks[i + 2] ?? "none" })),
  ];
  const gridVisible = visiblePaneCount(paneCount,
    wideViewport ? 900 : 0);
  const gridState = useMemo(() => ({
    paneCount,
    panes: gridPanesAll,
    syncCrosshair,
  }), [paneCount, symbol, interval, symbol2, interval2, extraPanes, paneLinks,
    syncCrosshair]);
  const crosshairTimes = paneCrosshairTimes(
    gridVisible, crosshairSync.source, crosshairSync.time, syncCrosshair);
  const activePaneInfo = splitActive && activePane > 1
    ? symbolInfo(gridPanesAll[activePane - 1]?.symbol ?? symbol,
        catalogBySymbol.get(gridPanesAll[activePane - 1]?.symbol ?? symbol))
    : info;
  const activePaneInterval = splitActive && activePane > 1
    ? (gridPanesAll[activePane - 1]?.interval ?? interval) : interval;
  // Second pane drawings: same per-symbol storage as the primary.
  useEffect(() => {
    setDrawings2(loadDrawings(symbol2));
    setSelected2Id(null);
  }, [symbol2]);
  const updateDrawings2 = useCallback((d: Drawing[]) => {
    setDrawings2(d);
    saveJson(`chartedlife.drawings.${symbol2}`, d);
  }, [symbol2]);
  // Second pane feed: independent symbol/interval, same honesty rules.
  useEffect(() => {
    if (!splitActive) return;
    if (!info2.pair) { setCandles2([]); setStatus2("not-connected"); return; }
    let live = true;
    let closeWs: (() => void) | undefined;
    const feedKey2 = `${symbol2}|${interval2}`;
    setStatus2("loading");
    setCandles2([]);
    fetchKlines(info2.pair, interval2)
      .then((history) => {
        if (!live) return;
        setCandles2For(feedKey2);
        setCandles2(history);
        closeWs = connectKlines(info2.pair!, interval2, (c) => {
          if (live) setCandles2((prev) => mergeHistory(prev, [c], INTERVAL_MS[interval2]).candles);
        }, (st) => { if (live) setStatus2(st); }, () => { /* gap stays visible */ });
      })
      .catch(() => { if (live) setStatus2("error"); });
    return () => { live = false; closeWs?.(); };
  }, [splitActive, info2, interval2, symbol2]);
  const activeLayout = layouts.find((l) => l.id === activeLayoutId) ?? null;
  // Bar Replay: snapshot of candles taken on entry. The chart, EMA/RSI/
  // ATR and CLATS marks all read only the visible slice of this snapshot,
  // so live ticks can never leak future bars into replay. Ask CLATS is
  // off in replay (it reads other timeframes live); alerts pause.
  const [replay, setReplay] = useState<{ state: ReplayState; snapshot: Candle[] } | null>(null);
  const [replayPicking, setReplayPicking] = useState(false);
  const topStackRef = useRef<HTMLDivElement>(null);
  const [topStackH, setTopStackH] = useState(0);
  useEffect(() => {
    const el = topStackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTopStackH(el.offsetHeight));
    ro.observe(el); setTopStackH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);
  // Measured replay-controls height: the chart reserves exactly this
  // much bottom space so date-axis labels clear the panel at any
  // phone width (a fixed reserve failed when panel text wrapped).
  const replayBarRef = useRef<HTMLDivElement | null>(null);
  const [replayReserve, setReplayReserve] = useState(0);
  // Inset applied inside canvas geometry (not CSS wrap shrink):
  // fallback covers the first frame before panel measurement.
  const replayInset = replay ? (replayReserve > 0 ? replayReserve : 228) : 0;
  useEffect(() => {
    const el = replayBarRef.current;
    if (!replay || !el) { setReplayReserve(0); return; }
    const update = () => setReplayReserve(replayChartReservePx(el.getBoundingClientRect().height));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [replay]);
  const displayCandles = useMemo(() => {
    const base = replay ? replaySlice(replay.snapshot, replay.state) : candles;
    return customInterval && customInterval.base === interval
      ? aggregateCandles(base, customInterval.factor) : base;
  }, [replay, candles, customInterval, interval]);
  // Compare feed: same interval, REST snapshot (overlay, not alerts).
  useEffect(() => {
    if (!compareSymbol) { setCompareCandles([]); return; }
    const pair = symbolInfo(compareSymbol, catalogBySymbol.get(compareSymbol)).pair;
    if (!pair) { setCompareCandles([]); return; }
    let live = true;
    fetchKlines(pair, interval).then((rows) => { if (live) setCompareCandles(rows); })
      .catch(() => { if (live) setCompareCandles([]); });
    return () => { live = false; };
  }, [compareSymbol, interval, catalogBySymbol]);
  const exitReplay = useCallback(() => {
    setReplay(null);
    setReplayPicking(false);
    alertPrevPrices.current.clear(); // fresh alert baselines back on live
  }, []);
  const exitReplayRef = useRef(exitReplay);
  exitReplayRef.current = exitReplay;
  const enterReplay = useCallback((startIndex?: number) => {
    const snapshot = candlesRef.current;
    if (snapshot.length < 20) {
      showNotice(t("replayNeedsHistory", { n: snapshot.length }));
      return;
    }
    setReplay({ state: createReplay(snapshot.length, startIndex), snapshot: [...snapshot] });
    setReplayPicking(false);
    setAskOpen(false);
    setAskMarks([]);
    setAskMeta(null);
    setAlertsOpen(false);
    setOpenPanel(null);
    alertPrevPrices.current.clear();
  }, [showNotice, t]);
  const startReplayPicking = useCallback(() => {
    if (replay) { exitReplay(); return; }
    if (!hasConnectedFeed || candlesRef.current.length < 20) {
      showNotice(hasConnectedFeed
        ? t("replayNeedsHistory", { n: candlesRef.current.length })
        : t("replayNeedsFeed"));
      return;
    }
    setTool("cursor");
    setOpenPanel(null);
    setAlertsOpen(false);
    setWatchlistOpen(false);
    setReplayPicking(true);
  }, [replay, exitReplay, hasConnectedFeed, showNotice, t]);
  // Playback clock: one bar per tick at the chosen speed.
  useEffect(() => {
    if (!replay?.state.playing) return;
    const id = window.setInterval(() => {
      setReplay((r) => (r ? { ...r, state: replayTick(r.state) } : r));
    }, replayIntervalMs(replay.state.speed));
    return () => window.clearInterval(id);
  }, [replay?.state.playing, replay?.state.speed]);
  // Replay keyboard: arrows step, space plays/pauses, Escape exits.
  useEffect(() => {
    if (!replay && !replayPicking) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key === "Escape") {
        if (helpOpen || importOpen || shareOpen) return;
        exitReplay(); return;
      }
      if (!replay) return;
      if (e.key === "ArrowRight") setReplay((r) => (r ? { ...r, state: replayStepForward(r.state) } : r));
      else if (e.key === "ArrowLeft") setReplay((r) => (r ? { ...r, state: replayStepBack(r.state) } : r));
      else if (e.key === " ") {
        e.preventDefault();
        setReplay((r) => (r ? { ...r, state: replaySetPlaying(r.state, !r.state.playing) } : r));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [replay, replayPicking, exitReplay, helpOpen, importOpen, shareOpen]);
  const drawingKey = `chartedlife.drawings.${symbol}`;
  const [drawings, setDrawings] = useState<Drawing[]>(() => loadDrawings(symbol));

  useEffect(() => {
    setDrawings(loadDrawings(symbol));
    setSelectedId(null);
  }, [drawingKey]);

  const updateDrawings = useCallback((d: Drawing[]) => {
    setDrawings(d);
    saveJson(drawingKey, d);
  }, [drawingKey]);

  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [pulseExpanded, setPulseExpanded] = useState(false);
  useEffect(() => {
    const onStorageError = () => setNotice(t("storageFull"));
    window.addEventListener("chartedlife:storage-error", onStorageError);
    return () => window.removeEventListener("chartedlife:storage-error", onStorageError);
  }, [t]);
  const [syncAt, setSyncAt] = useState<number | null>(null);
  // v0.20.7 quiet chart: CLATS legend teaches once (first activation),
// dismissal/auto-hide persisted across symbols and sessions.
  const [legendSeen, setLegendSeen] = useState<boolean>(() => loadStored("chartedlife.clatsLegendSeen") === true);
  const [clatsStatus, setClatsStatus] = useState({ offscreen: 0, hidden: 0 });
  const handleClatsStatus = useCallback((st: { offscreen: number; hidden: number }) => {
    setClatsStatus((prev) => (prev.offscreen === st.offscreen && prev.hidden === st.hidden ? prev : st));
  }, []);
  const dismissLegend = useCallback(() => {
    setLegendSeen(true);
    saveJson("chartedlife.clatsLegendSeen", true);
  }, []);
  const [watchUndo, setWatchUndo] = useState<{ sym: string; index: number; listId: string } | null>(null);
  const [alertUndo, setAlertUndo] = useState<PriceAlert | null>(null);
  // v0.23.1: one-tap drawing alerts offer Undo (same pattern as
  // deletion) instead of silently creating with no way back.
  const [alertCreated, setAlertCreated] = useState<{ id: string; label: string } | null>(null);
  const alertCreatedTimer = useRef<number | undefined>(undefined);
  const offerAlertUndo = useCallback((id: string, label: string) => {
    window.clearTimeout(alertCreatedTimer.current);
    setAlertCreated({ id, label });
    alertCreatedTimer.current = window.setTimeout(() => setAlertCreated(null), 6000);
  }, []);
  const syncReadyRef = useRef<string | null>(null);
  // User id whose initial sign-in sync already ran (or is running).
  // Supabase emits a fresh user object on TOKEN_REFRESHED (~hourly);
  // without this guard the effect re-fetched and cloud-wins overwrote
  // any local edit whose debounced push had not landed yet.
  const initialSyncForRef = useRef<string | null>(null);
  // Delete-tombstone hold: while set and the synced-state signature is
  // unchanged, debounced pushes are suppressed (see signature helper).
  const pushHoldRef = useRef<{ userId: string; signature: string } | null>(null);
  const cloudRevRef = useRef<number | undefined>(undefined);
  const stateRef = useRef({ watchlist, watchlists, style, indicators, showClats, alerts, lang, chartType, favourites, layouts, activeLayoutId, grid: gridState, savedFormulas });
  stateRef.current = { watchlist, watchlists, style, indicators, showClats, alerts, lang, chartType, favourites, layouts, activeLayoutId, grid: gridState, savedFormulas };
  // L2: on sign-in, cloud wins if present; first time, import this
  // device — unless this account deleted its cloud data on this
  // device (tombstone), in which case import is suppressed.
  useEffect(() => {
    if (!cloudUser) {
      syncReadyRef.current = null;
      initialSyncForRef.current = null;
      pushHoldRef.current = null;
      setSyncStatus("idle");
      return;
    }
    if (initialSyncForRef.current === cloudUser.id) return;
    initialSyncForRef.current = cloudUser.id;
    setSyncStatus("syncing");
    let cancelled = false;
    let completed = false;
    void (async () => {
      try {
        const cloud = await fetchCloudState(cloudUser.id);
        cloudRevRef.current = typeof cloud?.rev === "number" ? cloud.rev : 0;
        if (cancelled) return;
        if (cloud && (cloud.watchlist !== undefined || cloud.drawings || cloud.alerts !== undefined)) {
          if (cloud.settings?.watchlists !== undefined) {
            setWatchlists(validateWatchlists(cloud.settings.watchlists,
              validateWatchlist(cloud.watchlist, DEFAULT_WATCHLIST)));
          } else if (cloud.watchlist !== undefined) {
            setWatchlists((prev) => replaceActiveWatchlistSymbols(prev,
              validateWatchlist(cloud.watchlist, DEFAULT_WATCHLIST)));
          }
          if (cloud.drawings) { applyDrawings(cloud.drawings); setDrawings(loadDrawings(symbol)); }
          if (cloud.alerts !== undefined) setAlerts(validateAlerts(cloud.alerts));
          const st = cloud.settings;
          if (st && !indicatorDirtyRef.current) {
            const merged = mergeIndicatorInstances(st);
            if (merged) {
              setIndicators(merged);
              saveIndicators(merged);
            }
            if (typeof st.showClats === "boolean") { setShowClats(st.showClats); saveJson("chartedlife.showClats", st.showClats); }
            if (!prefsDirtyRef.current) {
              if (st.chartType !== undefined) {
                const ct = validateChartType(st.chartType);
                setChartType(ct); saveJson("chartedlife.chartType", ct);
              }
              if (st.favourites !== undefined) {
                const fav = validateFavourites(st.favourites);
                setFavourites(fav); saveJson("chartedlife.favourites", fav);
              }
            }
            if (st.layouts !== undefined) {
              const cloudLayouts = validateLayouts(st.layouts);
              setLayouts(cloudLayouts);
              saveJson("chartedlife.layouts", cloudLayouts);
              const aid = typeof st.activeLayoutId === "string" ? st.activeLayoutId : null;
              setActiveLayoutId(aid && cloudLayouts.some((l) => l.id === aid) ? aid : null);
              saveJson("chartedlife.activeLayoutId", aid);
            }
            if (isRecord(st.grid)) {
              const cloudPanes = normalizeGridPanes(st.grid.panes);
              choosePaneCount(validatePaneCount(st.grid.paneCount));
              setSymbol2(cloudPanes[1]!.symbol);
              setInterval2(cloudPanes[1]!.interval);
              saveJson("chartedlife.symbol2", cloudPanes[1]!.symbol);
              setExtraPanes(cloudPanes.slice(2));
              setPaneLinks(cloudPanes.map((x) => validateLinkGroup(x.linkGroup)));
              saveJson("chartedlife.paneLinks", cloudPanes.map((x) => validateLinkGroup(x.linkGroup)));
              saveJson("chartedlife.gridPanes", cloudPanes);
              const sync = resolveSyncCrosshair(st.grid.syncCrosshair);
              setSyncCrosshair(sync);
              saveJson("chartedlife.syncCrosshair", sync);
            }
            if (st.savedFormulas !== undefined) {
              const cloudFormulas = validateSavedFormulas(st.savedFormulas);
              setSavedFormulas(cloudFormulas);
              saveJson("chartedlife.savedFormulas", cloudFormulas);
            }
            if (st.language !== undefined && !langDirtyRef.current) {
              const cloudLang = validateLanguage(st.language);
              setLang(cloudLang);
              saveJson("chartedlife.language", cloudLang);
            }
          }
          if (st?.style) setStyle(validateDrawingStyle(st.style, DEFAULT_DRAWING_STYLE));
          clearCloudDeletedFor(cloudUser.id);
          setSyncStatus("synced");
          setSyncMsg(t("syncedAccount")); setSyncAt(Date.now());
        } else if (cloudDeletedFor() === cloudUser.id) {
          // Tombstone: cloud is empty because the user deleted it.
          // Do not import this device. Local data stays local-only
          // until a real edit changes the signature and sync resumes.
          pushHoldRef.current = {
            userId: cloudUser.id,
            signature: syncedStateSignature(stateRef.current),
          };
          setSyncStatus("paused");
          setSyncMsg(t("syncPausedAfterDelete"));
        } else {
          const cur = stateRef.current;
          cloudRevRef.current = await pushCloudState(cloudUser.id, {
            watchlist: cur.watchlist, drawings: collectDrawings(), alerts: cur.alerts,
            settings: { style: cur.style, indicators: instancesToLegacySettings(cur.indicators), indicatorInstances: cur.indicators, showEma: instancesToLegacySettings(cur.indicators).showEma, showRsi: instancesToLegacySettings(cur.indicators).showRsi, showClats: cur.showClats, language: cur.lang, chartType: cur.chartType, favourites: cur.favourites, layouts: cur.layouts, activeLayoutId: cur.activeLayoutId, grid: cur.grid, watchlists: cur.watchlists, savedFormulas: cur.savedFormulas },
          }, cloudRevRef.current);
          clearCloudDeletedFor(cloudUser.id);
          if (!cancelled) { setSyncStatus("synced"); setSyncMsg(t("importedDevice")); }
          setSyncAt(Date.now());
        }
        syncReadyRef.current = cloudUser.id;
        completed = true;
      } catch (e) {
        if (!cancelled) {
          initialSyncForRef.current = null; // allow retry on next auth event
          setSyncStatus("error");
          setSyncMsg(t("syncUnavailable", { error: e instanceof Error ? e.message : "error" }));
        }
      }
    })();
    return () => {
      cancelled = true;
      // If this run was cut short (StrictMode remount, auth object
      // replaced mid-fetch), let the next run redo initial sync.
      if (!completed && initialSyncForRef.current === cloudUser.id) {
        initialSyncForRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudUser, syncRetryNonce]);
  // L2: debounced push on change.
  useEffect(() => {
    if (!cloudUser || syncReadyRef.current !== cloudUser.id) return;
    const signature = syncedStateSignature(
      { watchlist, watchlists, alerts, style, indicators, showClats, lang, chartType, favourites, layouts, activeLayoutId, grid: gridState, savedFormulas });
    const hold = pushHoldRef.current;
    if (hold?.userId === cloudUser.id && hold.signature === signature) return;
    const timer = setTimeout(() => {
      // Re-check inside the timer: sign-out/delete during the debounce
      // window must not let a queued push recreate the cloud row, and
      // the tombstone hold must still be honoured if state reverted.
      if (syncReadyRef.current !== cloudUser.id) return;
      const h = pushHoldRef.current;
      if (h?.userId === cloudUser.id && h.signature === signature) return;
      setSyncStatus("syncing");
      void pushCloudState(cloudUser.id, {
        watchlist, drawings: collectDrawings(), alerts,
        settings: { style, indicators: legacyIndicators, indicatorInstances: indicators, showEma: legacyIndicators.showEma, showRsi: legacyIndicators.showRsi, showClats, language: lang, chartType, favourites, layouts, activeLayoutId, grid: gridState, watchlists, savedFormulas },
      }, cloudRevRef.current).then((rev) => {
        cloudRevRef.current = rev;
        if (pushHoldRef.current?.userId === cloudUser.id) {
          pushHoldRef.current = null;
          clearCloudDeletedFor(cloudUser.id);
        }
        setSyncStatus("synced");
        setSyncMsg(t("synced")); setSyncAt(Date.now());
      }).catch((e: unknown) => { setSyncStatus("error"); setSyncMsg(e instanceof SyncConflictError ? t("syncConflict") : t("syncFailed")); });
    }, 1200);
    return () => clearTimeout(timer);
  }, [cloudUser, watchlist, watchlists, drawings, style, indicators, legacyIndicators, showClats, alerts, lang, chartType, favourites, layouts, activeLayoutId, gridState, savedFormulas, syncRetryNonce, t]);

  const retrySync = useCallback(() => {
    // Initial sync failed: allow it to run again. Push failed: the
    // nonce re-runs the debounced push with current state.
    if (cloudUser && syncReadyRef.current !== cloudUser.id) {
      initialSyncForRef.current = null;
    }
    setSyncStatus("syncing");
    setSyncRetryNonce((n) => n + 1);
  }, [cloudUser]);

  // Live mini-tickers cover the watchlist plus every symbol with an
  // active alert, so alerts evaluate even off-watchlist while open.
  const watchPairs = useMemo(
    () => [...new Set([
      ...watchlist,
      ...alerts.filter((a) => a.state === "active").map((a) => a.symbol),
      // Palette LAST/% columns: subscribe visible results + recent
      // while search is open so columns populate, never fake.
      ...(searchOpen
        ? [...searchResults.map((r) => r.symbol), ...recentSymbols].slice(0, 40)
        : []),
    ])].map((s) => symbolInfo(s, catalogBySymbol.get(s)).pair).filter((p): p is string => !!p),
    [watchlist, alerts, searchOpen, searchResults, recentSymbols, catalogBySymbol],
  );
  const watchPairsKey = watchPairs.join(",");
  useEffect(
    () => connectWatchlist(watchPairsKey ? watchPairsKey.split(",") : [], (pair, t) =>
      setTickers((prev) => ({ ...prev, [pair]: t })),
      (connected, market) => setTickerMarkets((prev) =>
        prev[market] === connected ? prev : { ...prev, [market]: connected })),
    [watchPairsKey],
  );
  // v0.36.8: mini-tickers only push on change, so an illiquid pair
  // (GOLD perp after refresh) sat at "--" while BTC/ETH populated.
  // Seed missing watchlist/alert pairs from REST 24h snapshots
  // (futures included); WS ticks overwrite. Re-seed still-missing
  // pairs every 60s; existing tickers are never overwritten by REST.
  const tickersRef = useRef(tickers);
  tickersRef.current = tickers;
  useEffect(() => {
    if (!watchPairsKey) return;
    let live = true;
    const seedMissing = () => {
      const missing = watchPairsKey.split(",").filter((p) => !tickersRef.current[p]);
      if (!missing.length) return;
      void fetchTickerSnapshots(missing).then((snap) => {
        if (live && Object.keys(snap).length)
          setTickers((prev) => ({ ...snap, ...prev }));
      });
    };
    seedMissing();
    const id = window.setInterval(seedMissing, 60_000);
    return () => { live = false; window.clearInterval(id); };
  }, [watchPairsKey]);
  // Palette LAST/% snapshot (v0.26.1): REST 24h tickers populate the
  // columns immediately on open/results change; WS keeps them live.
  const palettePairsKey = searchOpen
    ? [...searchResults.map((r) => r.pair), ...recentSymbols.map((sym) => symbolInfo(sym, catalogBySymbol.get(sym)).pair)]
        .filter((x): x is string => !!x).slice(0, 40).join(",")
    : "";
  useEffect(() => {
    if (!palettePairsKey) return;
    let live = true;
    void fetchTickerSnapshots(palettePairsKey.split(",")).then((snap) => {
      if (live && Object.keys(snap).length) {
        setTickers((prev) => ({ ...snap, ...prev }));
      }
    });
    return () => { live = false; };
  }, [palettePairsKey]);

  useEffect(() => {
    const seq = ++seqRef.current;
    setError(null);
    if (symbol === "XAUUSD") {
      if (!xauusdPersonalAccess || !cloudAccessToken) { setCandles([]); setStatus("not-connected"); return; }
      setStatus("loading"); setCandles([]);
      let stopPoll: (() => void) | undefined;
      fetchXauusdHistoryWithRetry(interval, { accessToken: cloudAccessTokenRef.current, user: cloudIdentity }).then((history) => {
        if (seqRef.current !== seq) return;
        if (!history.length) { setCandles([]); setStatus("error"); return; }
        setCandles(history); setStatus("live");
        let pollFailures = 0;
        stopPoll = pollXauusdQuote((q) => {
          if (seqRef.current !== seq) return;
          setCandles((prev) => {
            if (!prev.length) return prev;
            const last = prev[prev.length - 1]!;
            const bucket = Math.floor((q.time ?? Date.now()) / INTERVAL_MS[interval]) * INTERVAL_MS[interval];
            const updated: Candle = bucket > last.time
              ? { time: bucket, open: q.price, high: q.price, low: q.price, close: q.price, volume: 0, closed: false }
              : { ...last, high: Math.max(last.high, q.price), low: Math.min(last.low, q.price), close: q.price };
            // Bucket roll closes the previous bar (CLATS consumes it);
            // cap series at 1000 bars.
            return bucket > last.time
              ? [...prev.slice(-999).map((c, i, a) => i === a.length - 1 ? { ...c, closed: true } : c), updated]
              : [...prev.slice(0, -1), updated];
          });
        }, { accessToken: cloudAccessTokenRef.current, user: cloudIdentity }, 5000, (ok) => {
          if (seqRef.current !== seq) return;
          // Spot STALE only when its own quote poll keeps failing.
          pollFailures = ok ? 0 : pollFailures + 1;
          if (ok) setStatus("live");
          else if (pollFailures >= 2) setStatus("reconnecting");
        });
      }).catch((e: unknown) => {
        if (seqRef.current !== seq) return;
        setStatus("error");
        // Safe diagnostic code only (e.g. "no_bars · upstream 200 · bars 0").
        setError(e instanceof Error ? e.message : "feed_error");
      });
      return () => stopPoll?.();
    }
    if (!info.pair) {
      setCandles([]);
      setStatus("not-connected");
      return;
    }
    setStatus("loading");
    setCandles([]); // never show the previous symbol's candles/marks while loading
    let closeWs: (() => void) | undefined;
    fetchKlines(info.pair, interval)
      .then((history) => {
        if (seqRef.current !== seq) return;
        setCandles(history);
        closeWs = connectKlines(info.pair!, interval, (c) => {
          if (seqRef.current !== seq) return;
          setCandles((prev) =>
            mergeHistory(prev, [c], INTERVAL_MS[interval]).candles);
        }, (s) => {
          if (seqRef.current === seq) setStatus(s);
        }, () => {
          // Reconnected: backfill anything missed while disconnected.
          const lastCandle = candlesRef.current[candlesRef.current.length - 1];
          if (!lastCandle || seqRef.current !== seq) return;
          fetchKlines(info.pair!, interval, lastCandle.time)
            .then((rows) => {
              if (seqRef.current !== seq) return;
              setCandles((prev) =>
                mergeHistory(prev, rows, INTERVAL_MS[interval]).candles);
            })
            .catch(() => { /* gap indicator stays visible until backfill succeeds */ });
        });
      })
      .catch((e: unknown) => {
        if (seqRef.current !== seq) return;
        setStatus("error");
        setError(e instanceof Error && !/failed to fetch/i.test(e.message) ? e.message : t("marketLoadFailed"));
      });
    return () => closeWs?.();
  }, [symbol, info.pair, interval, xauusdPersonalAccess, Boolean(cloudAccessToken), cloudIdentity]);

  // Older-history backfill: when the visible window nears the oldest
  // loaded bar, fetch the previous page (endTime paging) and merge.
  // Bounded by MAX_HISTORY_BARS in mergeHistory; one fetch in flight;
  // never during replay (snapshot must not shift).
  const backfillRef = useRef<string | null>(null);
  const onVisibleStartChange = useCallback((startIndex: number) => {
    if (replay || !info.pair) return;
    const loaded = candlesRef.current;
    if (!needsBackfill(loaded.length, startIndex)) return;
    const oldest = loaded[0];
    if (!oldest) return;
    const key = `${symbol}:${interval}:${oldest.time}`;
    if (backfillRef.current === key) return;
    backfillRef.current = key;
    const seq = seqRef.current;
    setBackfilling(true);
    fetchKlines(info.pair, interval, { endTime: oldest.time - 1, limit: 1000 })
      .then((rows) => {
        if (seqRef.current !== seq || rows.length === 0) return;
        setCandles((prev) => mergeHistory(prev, rows, INTERVAL_MS[interval]).candles);
      })
      .catch(() => { /* keep loaded history; gap note stays honest */ })
      .finally(() => { if (seqRef.current === seq) setBackfilling(false); });
  }, [replay, info.pair, symbol, interval]);

  // Range presets (v0.28.1 honesty): backfill enough history where
  // the feed allows, view long ranges on a readable interval, show
  // active state, and say plainly when history is capped.
  const loadRangeHistory = useCallback(async (
    preset: RangePresetId, iv: Interval,
  ) => {
    if (!info.pair) return;
    const seq = seqRef.current;
    const needed = preset === "All" ? 5000
      : Math.min(5000, rangeBarsNeeded(preset, iv));
    let pages = 0;
    while (candlesRef.current.length < needed && pages < 5) {
      const oldest = candlesRef.current[0];
      if (!oldest) break;
      setBackfilling(true);
      try {
        const rows = await fetchKlines(info.pair, iv,
          { endTime: oldest.time - 1, limit: 1000 });
        if (seqRef.current !== seq || rows.length === 0) break;
        const before = candlesRef.current.length;
        const merged = mergeHistory(candlesRef.current, rows, INTERVAL_MS[iv]).candles;
        candlesRef.current = merged;
        setCandles(merged);
        pages++;
        if (merged.length <= before || rows.length < 1000) break;
      } catch { break; } finally {
        if (seqRef.current === seq) setBackfilling(false);
      }
    }
    if (seqRef.current !== seq) return;
    const loaded = candlesRef.current;
    const state = rangePresetState(preset, iv, loaded.length,
      loaded[0]?.time ?? null);
    setRangeNote(state.capped && state.oldestTime !== null
      ? t("rangeCapped", { date: new Date(state.oldestTime)
          .toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) })
      : null);
    setRangeSignal((prev) => ({ preset, nonce: prev.nonce + 1 }));
  }, [info.pair, locale, t]);
  const applyRangePreset = useCallback((preset: RangePresetId) => {
    setActiveRange(preset);
    setRangeNote(null);
    const target = rangeIntervalForPreset(preset, interval);
    if (target !== interval) {
      pendingRangeRef.current = preset;
      setOpenPanel(null);
      setCandles([]);
      setStatus("loading");
      setInterval(target);
      return;
    }
    void loadRangeHistory(preset, interval);
  }, [interval, loadRangeHistory]);
  useEffect(() => {
    const preset = pendingRangeRef.current;
    if (!preset || candles.length === 0 || status === "loading") return;
    pendingRangeRef.current = null;
    void loadRangeHistory(preset, interval);
  }, [candles.length, status, interval, loadRangeHistory]);

  // D2 dock wiring: opening a tab shows exactly that panel; closing
  // the dock closes all four. Desktop only — phone sheets unchanged.
  const openDock = useCallback((tab: DockTab) => {
    // Single-active: exactly one dock panel visible (v0.26.1 — the
    // watchlist previously stayed mounted via legacy dockWatch when
    // switching tabs, stacking two panels and two gold tabs).
    const vis = dockPanelsVisible(tab);
    setDockTab(tab);
    saveJson("chartedlife.dockTab", tab);
    setWatchlistOpen(vis.watch);
    setAlertsOpen(vis.alerts);
    setLayoutOpen(vis.layouts);
    setOpenPanel(vis.clats ? "clats" : null);
    setDockWatch(vis.watch);
    saveJson("chartedlife.dockWatch", vis.watch);
    setSortMenuOpen(false);
  }, []);
  const closeDock = useCallback(() => {
    setDockTab(null);
    saveJson("chartedlife.dockTab", "closed");
    setWatchlistOpen(false); setAlertsOpen(false); setLayoutOpen(false);
    setDockWatch(false); saveJson("chartedlife.dockWatch", false);
    setSortMenuOpen(false);
    setOpenPanel((cur) => (cur === "clats" ? null : cur));
  }, []);
  // Import open/close single path (v0.29.2): every close
  // (Cancel/Esc/X/apply) clears text/preview/arm so reopening is
  // fresh, and closing returns to Watch when opened from there.
  const openImport = useCallback((fromWatch: boolean) => {
    setImportText(""); setImportPreview(null);
    setImportReplaceArmed(false); setImportPreviewed(false);
    setImportFromWatch(fromWatch);
    setImportOpen(true);
  }, []);
  const closeImport = useCallback(() => {
    setImportOpen(false); setImportText(""); setImportPreview(null);
    setImportReplaceArmed(false); setImportPreviewed(false);
    if (importFromWatch) {
      setImportFromWatch(false);
      if (wideViewport) openDock("watch");
      else setWatchlistOpen(true);
    }
  }, [importFromWatch, wideViewport, openDock]);
  // First mount / crossing into desktop: honour the dock tab.
  const dockInitRef = useRef(false);
  useEffect(() => {
    if (!wideViewport || dockInitRef.current) return;
    dockInitRef.current = true;
    if (dockTab) openDock(dockTab);
  }, [wideViewport, dockTab, openDock]);

  // Capture-phase Escape (v0.29.2): closes the topmost layer even
  // when a textarea/input is focused, before the canvas tool-cancel
  // listener. No layer open -> event untouched (typing/tool safe).
  useEffect(() => {
    const onKeyCapture = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (quickAlert) {
        e.preventDefault(); e.stopPropagation();
        setQuickAlert(null); return;
      }
      const layer = escapeTopLayer({
        help: helpOpen, import: importOpen, legal: legalDoc !== null,
        share: shareOpen, profile: profileOpen,
        gridMenu: gridMenuOpen, sortMenu: sortMenuOpen,
        search: searchOpen || searchExpanded,
        panel: openPanel !== null,
        alerts: !wideViewport && alertsOpen,
        watchlist: !wideViewport && watchlistOpen,
        layouts: !wideViewport && layoutOpen,
        dock: wideViewport && dockTab !== null, focus: focusMode,
      });
      if (layer === "none") return;
      e.preventDefault(); e.stopPropagation();
      switch (layer) {
        case "help": setHelpOpen(false); return;
        case "import": closeImport(); return;
        case "legal": closeLegal(); return;
        case "share": setShareOpen(false); return;
        case "profile": setProfileOpen(false); return;
        case "gridMenu": setGridMenuOpen(false); return;
        case "sortMenu": setSortMenuOpen(false); return;
        case "search":
          setSearchOpen(false); setSearchExpanded(false); setQuery("");
          setSearchError(null); searchRef.current?.blur(); return;
        case "panel": setOpenPanel(null); return;
        case "alerts": setAlertsOpen(false); return;
        case "watchlist": setWatchlistOpen(false); return;
        case "layouts": setLayoutOpen(false); return;
        case "dock": closeDock(); return;
        case "focus": setFocusMode(false); return;
      }
    };
    window.addEventListener("keydown", onKeyCapture, true);
    return () => window.removeEventListener("keydown", onKeyCapture, true);
  }, [quickAlert, helpOpen, importOpen, legalDoc, closeLegal, shareOpen,
    profileOpen, gridMenuOpen, sortMenuOpen, searchOpen,
    searchExpanded, openPanel, alertsOpen, watchlistOpen, layoutOpen,
    wideViewport, dockTab, focusMode, closeDock, closeImport]);

  // v0.24 desktop shortcuts: pure mapping in chart-engine, never
  // fires while typing (shortcutAction guards input targets).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const action = shortcutAction({
        key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey,
        targetTag: target?.tagName ?? null,
        targetEditable: target?.isContentEditable === true,
      });
      if (!action) return;
      switch (action.type) {
        case "focus":
          if (wideViewport) setFocusMode((v) => !v);
          return;
        case "escape": {
          // Esc closes the topmost layer first (v0.29.1: it closed
          // the dock under the shortcuts dialog).
          const layer = escapeTopLayer({
            help: helpOpen, import: importOpen, legal: legalDoc !== null,
            share: shareOpen, profile: profileOpen,
            gridMenu: gridMenuOpen, sortMenu: sortMenuOpen,
            search: searchOpen || searchExpanded,
            panel: openPanel !== null,
            alerts: !wideViewport && alertsOpen,
            watchlist: !wideViewport && watchlistOpen,
            layouts: !wideViewport && layoutOpen,
            dock: wideViewport && dockTab !== null, focus: focusMode,
          });
          const typing = target !== null && (target.tagName === "INPUT"
            || target.tagName === "TEXTAREA" || target.tagName === "SELECT"
            || target.isContentEditable);
          if (typing && layer === "none") return;
          switch (layer) {
            case "help": setHelpOpen(false); return;
            case "import": closeImport(); return;
            case "legal": closeLegal(); return;
            case "share": setShareOpen(false); return;
            case "profile": setProfileOpen(false); return;
            case "gridMenu": setGridMenuOpen(false); return;
            case "sortMenu": setSortMenuOpen(false); return;
            case "search":
              setSearchOpen(false); setSearchExpanded(false); setQuery("");
              setSearchError(null); searchRef.current?.blur(); return;
            case "panel": setOpenPanel(null); return;
            case "alerts": setAlertsOpen(false); return;
            case "watchlist": setWatchlistOpen(false); return;
            case "layouts": setLayoutOpen(false); return;
            case "dock": closeDock(); return;
            case "focus": setFocusMode(false); return;
            default:
              setSelectedId(null); setTool("cursor"); return;
          }
        }
        case "search":
          e.preventDefault();
          setSearchExpanded(true); setSearchOpen(true);
          window.setTimeout(() => searchRef.current?.focus(), 60);
          return;
        case "help":
          e.preventDefault();
          setHelpOpen((o) => !o);
          return;
        case "interval":
          if (splitActive && activePane === 2) {
            if (action.interval !== interval2) {
              setCandles2([]); setStatus2("loading"); setInterval2(action.interval);
            }
            return;
          }
          if (splitActive && activePane > 2) {
            updateExtraPane(activePane - 1, { interval: action.interval });
            return;
          }
          if (action.interval !== interval) {
            exitReplay();
            setCandles([]); setStatus("loading"); setInterval(action.interval);
          }
          return;
        case "tool":
          setTool((cur) => nextToolSelection(cur, action.tool));
          setOpenPanel(null);
          return;
        case "undo":
          if (undo) {
            e.preventDefault();
            window.clearTimeout(undoTimer.current);
            updateDrawings(undo.drawings);
            setSelectedId(undo.selectedId);
            setUndo(null);
          }
          return;
        case "duplicate": {
          if (!selectedId || selectedId.startsWith(CLATS_ID_PREFIX)) return;
          e.preventDefault();
          const src = drawings.find((d) => d.id === selectedId);
          if (src) {
            const copy = cloneDrawing(src, crypto.randomUUID(), interval);
            updateDrawings([...drawings, copy]);
            setSelectedId(copy.id);
          }
          return;
        }
        case "delete": {
          if (selectedIds.length > 1) {
            window.clearTimeout(undoTimer.current);
            setUndo({ drawings, selectedId, label: t("drawingDeleted") });
            undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
            updateDrawings(deleteDrawings(drawings, selectedIds));
            setSelectedIds([]); setSelectedId(null); setMultiSelect(false);
            return;
          }
          if (!selectedId || selectedId.startsWith(CLATS_ID_PREFIX)) return;
          if (drawings.find((d) => d.id === selectedId)?.locked) {
            showNotice(t("lockedUnlockDelete")); return;
          }
          window.clearTimeout(undoTimer.current);
          setUndo({ drawings, selectedId, label: t("drawingDeleted") });
          undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
          updateDrawings(drawings.filter((d) => d.id !== selectedId));
          setSelectedId(null);
          return;
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawings, selectedId, selectedIds, updateDrawings, interval, showNotice, t, undo, exitReplay, wideViewport, focusMode, splitActive, activePane, interval2, updateExtraPane, dockTab, closeDock, closeImport, sortMenuOpen, helpOpen, importOpen, legalDoc, closeLegal, shareOpen, profileOpen, gridMenuOpen, searchOpen, searchExpanded, openPanel, alertsOpen, watchlistOpen, layoutOpen]);

  // Fetch/refresh the spot catalog when search opens (or landing on a
  // catalog-only pair) and the cache is stale/absent. The ref is an
  // in-flight guard only: after a failure, closing and reopening
  // search retries; after success the fresh 6h cache gates refetch.
  // No fetch on plain chart view of a builtin.
  useEffect(() => {
    const needsCatalog = searchOpen || importOpen
      || !SYMBOLS.some((s) => s.symbol === symbol);
    if (!needsCatalog || catalogFetchRef.current) return;
    const cached = validateCatalogCache(loadStored("chartedlife.catalog.v1"));
    if (catalogCacheIsFresh(cached, Date.now())) return;
    catalogFetchRef.current = true;
    // No cancellation on search close: the app outlives the sheet and
    // a quick close must not lose the catalog for the session.
    void fetchSpotCatalog()
      .then((entries) => {
        const fetchedAt = Date.now();
        saveJson("chartedlife.catalog.v1", { fetchedAt, entries });
        setCatalogCache({ fetchedAt, entries });
        setCatalogFailed(false);
      })
      .catch(() => setCatalogFailed(true))
      .finally(() => { catalogFetchRef.current = false; });
  }, [searchOpen, importOpen, symbol]);

  // Share-link landing (initial hash or pasted hash) on an unverified
  // symbol — typed pair or XAUT — validates it against Binance right
  // away, same check as tapping it in search. Until it passes, the
  // symbol-line watchlist add stays gated (needsValidation). Failure
  // is surfaced, never silent; the chart error state stays honest.
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;
  useEffect(() => {
    if (!needsValidation(info, validated)) return;
    if (landingValidationRef.current.has(info.symbol)) return;
    landingValidationRef.current.add(info.symbol);
    const target = info;
    void validateSymbol(target.pair!)
      .then(() => markValidated(target.symbol))
      .catch((e: unknown) => {
        landingValidationRef.current.delete(target.symbol); // later landing may retry
        if (symbolRef.current !== target.symbol) return;
        showNotice(e instanceof Error && !/failed to fetch/i.test(e.message)
          ? e.message
          : t("noPair", { base: target.symbol.replace(/USD[TC]$/, "") }));
      });
  }, [info, validated, markValidated, showNotice, t]);

  useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => {
      const q = query.trim().toUpperCase();
      // Arabic + English aliases (الذهب, بيتكوين, gold…) resolve first.
      const alias = resolveSearchAlias(query);
      const enrich = (s: SymbolInfo) => symbolInfo(s.symbol, catalogBySymbol.get(s.symbol));
      const results: SymbolInfo[] = [];
      const seen = new Set<string>();
      const push = (s: SymbolInfo) => {
        if (!seen.has(s.symbol)) { seen.add(s.symbol); results.push(s); }
      };
      if (!q) {
        SYMBOLS.slice(0, POPULAR_COUNT).forEach((s) => push(enrich(s)));
        setSearchResults(results);
        return;
      }
      // GOLD/XAU aliases resolve to the GOLD perp + PAXG + XAUT
      // builtins (each honestly labelled); never an unverified
      // GOLD/USDT twin beside them.
      if (alias === "GOLD") {
        push(symbolInfo("XAUUSD")); for (const sym of ["XAUUSDT", "PAXGUSDT", "XAUTUSDT"]) push(enrich(symbolInfo(sym)));
      } else if (alias) {
        push(enrich(symbolInfo(alias)));
      }
      // Curated builtins matching the ticker/label.
      for (const s of SYMBOLS) {
        if (s.symbol.includes(q) || s.label.toUpperCase().includes(q)) push(enrich(s));
      }
      // Full live catalog (USDT/USDC, TRADING, liquidity-filtered).
      for (const entry of searchCatalog(catalog, query, 30)) {
        push(symbolInfo(entry.symbol, entry));
      }
      // Typed-pair fallback: unverified until tapped (klines check).
      const normalized = normalizeSymbolInput(query);
      const goldAlias = normalized === "GOLDUSDT" || normalized === "XAUUSDUSDT";
      if (normalized && !goldAlias) push(symbolInfo(normalized));
      setSearchResults(results.slice(0, 30));
    }, 250);
    return () => window.clearTimeout(id);
  }, [query, searchOpen, catalog, catalogBySymbol]);

  /** User grid choice (menu/layouts): going back to 1 keeps the
   *  active pane's symbol/timeframe as the single chart (v0.29.1 —
   *  previously it discarded the active view for pane 1). Layout
   *  apply / cloud restore use choosePaneCount directly. */
  const choosePaneCountUser = useCallback((next: PaneCount) => {
    if (next === 1 && splitActive && activePane > 1) {
      const pane = gridPanesAll[activePane - 1];
      if (pane && (pane.symbol !== symbol || pane.interval !== interval)) {
        exitReplay();
        setCandles([]); setStatus("loading");
        setSymbol(pane.symbol); setInterval(pane.interval);
      }
    }
    choosePaneCount(next);
    setGridMenuOpen(false);
    if (next > 1 && !wideViewport) showNotice(t("gridPhoneNote"));
  }, [splitActive, activePane, gridPanesAll, symbol, interval,
    exitReplay, choosePaneCount, wideViewport, showNotice, t]);

  const loadScreener = useCallback(async () => {
    setScreenerLoading(true); setScreenerError(false);
    try {
      const snaps = await fetchScreenerTickers();
      const entries: CatalogEntry[] = (catalog.length ? catalog : SYMBOLS.map((x) => ({
        symbol: x.symbol, base: x.symbol.replace(/USDT$/, ""), quote: "USDT" as const, lowLiquidity: false,
      }))).filter((e) => snaps[e.symbol]);
      const ranked = [...entries].sort((a, b) =>
        (snaps[b.symbol]?.volume ?? b.quoteVolume ?? 0) - (snaps[a.symbol]?.volume ?? a.quoteVolume ?? 0)).slice(0, 200);
      // RSI(14) daily closes for top 40 only — capped, labelled in panel;
      // rest show — honestly, never estimated.
      const closesBy = new Map<string, number[]>();
      await Promise.all(ranked.slice(0, 40).map(async (e) => {
        try {
          const cs = await fetchKlines(e.symbol, "1d");
          closesBy.set(e.symbol, cs.slice(-40).map((c) => c.close));
        } catch { /* RSI stays — */ }
      }));
      setScreenerRows(ranked.map((e) => ({
        symbol: e.symbol, label: symbolInfo(e.symbol, catalogBySymbol.get(e.symbol)).label,
        price: snaps[e.symbol]!.price, changePct: snaps[e.symbol]!.changePct,
        volumeQuote: snaps[e.symbol]!.volume ?? e.quoteVolume ?? null,
        closes: closesBy.get(e.symbol),
      })));
      setScreenerAsOf(Date.now());
      if (ranked.length === 0) setScreenerError(true);
    } catch { setScreenerError(true); }
    finally { setScreenerLoading(false); }
  }, [catalog, catalogBySymbol]);
  useEffect(() => { if (screenerOpen) void loadScreener(); }, [screenerOpen, loadScreener]);

  // Apply colour-linked symbol change: source pane + same-colour
  // panes move together; intervals untouched (v0.33).
  const applyLinked = useCallback((sourceIndex: number, nextSymbol: string) => {
    const linked = applyLinkedSymbol(gridPanesAll, sourceIndex, nextSymbol);
    linked.forEach((pane, i) => {
      if (pane.symbol === gridPanesAll[i]?.symbol) return;
      if (i === 0) { setCandles([]); setStatus("loading"); setSymbol(pane.symbol); }
      else if (i === 1) { setCandles2([]); setStatus2("loading"); setSymbol2(pane.symbol); saveJson("chartedlife.symbol2", pane.symbol); }
      else updateExtraPane(i, { symbol: pane.symbol });
    });
  }, [gridPanesAll, updateExtraPane]);

  const switchSymbol = useCallback(async (target: SymbolInfo) => {
    setSearchError(null);
    if (target.symbol === symbol && !(splitActive && activePane > 1)) {
      // Re-selecting the current symbol must be a no-op for data:
      // clearing candles here would never reload, because the feed
      // effect is keyed on symbol/interval and neither changes —
      // the chart blanked to one live candle with a mismatched axis
      // (Phase A scorecard defect, v0.22.3). Just close the sheets;
      // exitReplay still returns a replaying user to live.
      exitReplay();
      setSearchOpen(false);
      setSearchExpanded(false);
      setQuery("");
      setWatchlistOpen(false);
      return;
    }
    if (target.pair && target.verified === false && !validated.has(target.symbol)) {
      setSearchBusy(true);
      try {
        await validateSymbol(target.pair);
      } catch (e) {
        setSearchBusy(false);
        setSearchError(e instanceof Error && !/failed to fetch/i.test(e.message) ? e.message : t("noPair", { base: target.symbol.replace(/USD[TC]$/, "") }));
        return;
      }
      setSearchBusy(false);
      markValidated(target.symbol);
    }
    setRecentSymbols((prev) => {
      const next = [target.symbol, ...prev.filter((x) => x !== target.symbol)].slice(0, 6);
      saveJson("chartedlife.recentSymbols", next);
      return next;
    });
    // Active grid pane owns search: panes 2-4 change in place,
    // primary (and replay) untouched.
    if (splitActive && activePane > 1) {
      applyLinked(activePane - 1, target.symbol);
      if (activePane === 2) {
        setCandles2([]); setStatus2("loading");
        setSymbol2(target.symbol);
        saveJson("chartedlife.symbol2", target.symbol);
      } else {
        updateExtraPane(activePane - 1, { symbol: target.symbol });
      }
      setSearchOpen(false); setSearchExpanded(false); setQuery("");
      setWatchlistOpen(false);
      return;
    }
    exitReplay(); // symbol switch always returns to live first
    applyLinked(0, target.symbol);
    setCandles([]); setStatus("loading"); // no stale-candle flash under new label
    setSymbol(target.symbol);
    setSearchOpen(false);
    setSearchExpanded(false);
    setQuery("");
    setWatchlistOpen(false);
  }, [exitReplay, validated, markValidated, t, symbol, splitActive, activePane, updateExtraPane, applyLinked]);

  const switchInterval = useCallback((next: Interval) => {
    setOpenPanel(null);
    if (splitActive && activePane === 2) {
      if (next !== interval2) {
        setCandles2([]); setStatus2("loading"); setInterval2(next);
      }
      return;
    }
    if (splitActive && activePane > 2) {
      updateExtraPane(activePane - 1, { interval: next });
      return;
    }
    if (!pendingRangeRef.current) { setActiveRange(null); setRangeNote(null); }
    setCustomInterval(null); // native timeframe choice ends aggregation
    exitReplay();
    // Same no-op guard as switchSymbol: clearing candles for the
    // already-active interval would never reload (feed effect keyed
    // on symbol/interval), blanking the chart.
    if (next === interval) return;
    setCandles([]);
    setStatus("loading");
    setInterval(next);
  }, [exitReplay, interval, splitActive, activePane, interval2, updateExtraPane]);

  const applyLayout = useCallback((layout: ChartLayout) => {
    exitReplay();
    const [primary, second] = layout.panes;
    if (!primary) return;
    if (primary.symbol !== symbol) { setCandles([]); setStatus("loading"); setSymbol(primary.symbol); }
    if (primary.interval !== interval) { setCandles([]); setStatus("loading"); setInterval(primary.interval); }
    const count: PaneCount = layout.panes.length >= 6 ? 6
      : layout.panes.length >= 4 ? 4
      : layout.panes.length === 2 ? 2 : 1;
    setPaneLinks(Array.from({ length: 6 }, (_, i) =>
      validateLinkGroup(layout.panes[i]?.linkGroup)));
    saveJson("chartedlife.paneLinks", Array.from({ length: 6 }, (_, i) =>
      validateLinkGroup(layout.panes[i]?.linkGroup)));
    if (second) {
      setCandles2([]); setStatus2("loading");
      setSymbol2(second.symbol);
      setInterval2(second.interval);
      saveJson("chartedlife.symbol2", second.symbol);
    }
    if (count >= 4) {
      const all = normalizeGridPanes(layout.panes);
      setExtraPanes(all.slice(2));
      saveJson("chartedlife.gridPanes", all);
    }
    choosePaneCount(count);
    const sync = resolveSyncCrosshair(layout.syncCrosshair);
    setSyncCrosshair(sync);
    saveJson("chartedlife.syncCrosshair", sync);
    chooseChartType(layout.chartType);
    updateIndicators(() => layout.indicators);
    setShowClats(layout.showClats);
    saveJson("chartedlife.showClats", layout.showClats);
    setDrawingsVisible(layout.drawingsVisible);
    setActiveLayoutId(layout.id);
    saveJson("chartedlife.activeLayoutId", layout.id);
    setLayoutOpen(false);
    if (second && !splitFits(window.innerWidth)) showNotice(t("gridPhoneNote"));
  }, [exitReplay, symbol, interval, chooseChartType, updateIndicators, choosePaneCount, showNotice, t]);

  const saveCurrentLayout = useCallback(() => {
    const panes = gridPanesAll.slice(0, paneCount);
    const next = createLayout(layouts, {
      name: layoutNameDraft, panes, chartType, indicators,
      showClats, drawingsVisible, syncCrosshair,
    }, crypto.randomUUID(), Date.now());
    if (!next) { showNotice(t("layoutLimit")); return; }
    updateLayouts(next);
    const saved = next[next.length - 1]!;
    setActiveLayoutId(saved.id);
    saveJson("chartedlife.activeLayoutId", saved.id);
    setLayoutNameDraft("");
    showNotice(t("layoutSaved", { name: saved.name }));
  }, [layouts, layoutNameDraft, gridPanesAll, paneCount, syncCrosshair,
    chartType, indicators, showClats, drawingsVisible, updateLayouts, showNotice, t]);

  const toggleWatchlist = useCallback((sym: string) => {
    // Active list only — other lists (incl. main) never touched.
    setWatchlists((prev) => toggleSymbolInActive(prev, sym));
  }, []);

  const signInLocal = useCallback(() => {
    const name = profileDraft.trim().slice(0, 40);
    if (!name) return;
    const key = `chartedlife.watchlist.${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    setProfile(name);
    saveJson("chartedlife.profile", name);
    setWatchlists(loadWatchlistsFor(key));
    setWatchlistsIdentity(key);
    setProfileOpen(false);
    setProfileDraft("");
  }, [profileDraft]);
  const signOutLocal = useCallback(() => {
    setProfile("");
    saveJson("chartedlife.profile", "");
    setWatchlists(loadWatchlistsFor("chartedlife.watchlist"));
    setWatchlistsIdentity("chartedlife.watchlist");
    setProfileOpen(false);
  }, []);

  const exportMyData = useCallback(() => {
    const data = {
      app: "ChartedLife Charts", exportedAt: new Date().toISOString(),
      account: cloudUser?.email ?? null, localProfile: profile || null,
      watchlist, drawings: collectDrawings(), alerts, layouts, activeLayoutId,
      settings: { style, indicators: legacyIndicators, indicatorInstances: indicators, showEma: legacyIndicators.showEma, showRsi: legacyIndicators.showRsi, showClats, language: lang, chartType, favourites, grid: gridState, watchlists, savedFormulas },
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "chartedlife-my-data.json"; a.click();
    URL.revokeObjectURL(url);
  }, [cloudUser, profile, watchlist, watchlists, style, indicators, legacyIndicators, showClats, alerts, lang, chartType, favourites, layouts, activeLayoutId, gridState, savedFormulas]);
  const knownImportSymbols = useCallback(() => new Set([
    ...SYMBOLS.map((x) => x.symbol), ...catalog.map((e) => e.symbol),
  ]), [catalog]);
  const previewImport = useCallback((text: string) => {
    setImportReplaceArmed(false);
    setImportPreviewed(true);
    setImportPreview(parseImportText(text, knownImportSymbols()));
  }, [knownImportSymbols]);
  const exportDrawingsJson = useCallback(() => {
    const data = buildDrawingsExport(symbol, drawings, new Date().toISOString());
    const url = URL.createObjectURL(new Blob(
      [JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `chartedlife-drawings-${symbol}.json`; a.click();
    URL.revokeObjectURL(url);
  }, [symbol, drawings]);
  /** Apply a previewed import. Drawings merge unless mode=replace,
   *  which the UI only reaches after a separate confirmation. */
  const applyImport = useCallback((mode: "merge" | "replace") => {
    const preview = importPreview;
    if (!preview) return;
    const parts: string[] = [];
    if (preview.kind === "watchlist") {
      const merged = mergeWatchlistSymbols(
        watchlist, preview.mapped.map((m) => m.symbol));
      setWatchlists((prev) => replaceActiveWatchlistSymbols(prev, merged.watchlist));
      parts.push(`${merged.added} watchlist`);
    } else {
      let added = 0;
      for (const [sym, imported] of Object.entries(preview.drawingsBySymbol)) {
        const existing = loadDrawings(sym);
        const next = mode === "replace" ? imported
          : mergeImportedDrawings(existing, imported).drawings;
        added += mode === "replace" ? imported.length
          : next.length - existing.length;
        saveJson(`chartedlife.drawings.${sym}`, next);
        if (sym === symbol) { setDrawings(next); setSelectedId(null); }
        if (sym === symbol2) { setDrawings2(next); setSelected2Id(null); }
      }
      setImportNonce((n) => n + 1);
      parts.push(`${added} drawings (${mode})`);
      if (preview.kind === "charts-export") {
        if (preview.watchlist.length > 0) {
          const merged = mergeWatchlistSymbols(watchlist, preview.watchlist);
          setWatchlists((prev) => replaceActiveWatchlistSymbols(prev, merged.watchlist));
          parts.push(`${merged.added} watchlist`);
        }
        if (preview.layouts.length > 0) {
          const ids = new Set(layouts.map((l) => l.id));
          const fresh = preview.layouts.filter((l) => !ids.has(l.id));
          const nextLayouts = [...layouts, ...fresh].slice(0, MAX_LAYOUTS);
          updateLayouts(nextLayouts);
          parts.push(`${nextLayouts.length - layouts.length} layouts`);
        }
        if (preview.alerts.length > 0) {
          const ids = new Set(alerts.map((a) => a.id));
          const fresh = preview.alerts.filter((a) => !ids.has(a.id));
          if (fresh.length > 0) setAlerts((prev) => [...prev, ...fresh]);
          parts.push(`${fresh.length} alerts`);
        }
        if (preview.indicators) updateIndicators(() => preview.indicators!);
        if (preview.chartType) chooseChartType(preview.chartType);
      }
    }
    closeImport();
    showNotice(t("importDone", { summary: parts.join(" · ") }));
  }, [importPreview, watchlist, symbol, symbol2, layouts, alerts,
    updateLayouts, updateIndicators, chooseChartType, showNotice, t,
    closeImport]);

  const deleteMyCloudData = useCallback(async () => {
    if (!cloudUser) return;
    try {
      syncReadyRef.current = null;
      await deleteCloudState(cloudUser.id);
      // Tombstone before sign-out: a later sign-in must not silently
      // re-import and re-upload this device copy (see sign-in effect).
      markCloudDeletedFor(cloudUser.id);
      initialSyncForRef.current = null;
      pushHoldRef.current = null;
      await signOutCloud();
      setConfirmDelete(false); setProfileOpen(false);
      showNotice(t("cloudDeleted"));
    } catch (e) {
      showNotice(t("deleteFailed", { error: e instanceof Error ? e.message : "error" }));
    }
  }, [cloudUser, showNotice, t]);

  const selected = drawings.find((d) => d.id === selectedId);

  const patchSelected = useCallback((patch: Partial<Drawing>) => {
    if (!selected) return;
    if (patch.hidden) {
      window.clearTimeout(undoTimer.current);
      setUndo({ drawings, selectedId, label: t("drawingHidden") });
      undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
    }
    updateDrawings(drawings.map((d) => {
      if (d.id !== selected.id) return d;
      const next = { ...d, ...patch };
      // Choosing Segment on a full line: give it two time anchors
      // (anchor .. +20 candles) so endpoints can be dragged shorter.
      if (next.kind === "hline" && patch.hlineExtent === "segment" &&
          next.b.time <= next.a.time) {
        next.b = { time: next.a.time + 20 * INTERVAL_MS[interval], price: next.a.price };
      }
      return next;
    }));
    if (patch.hidden) setSelectedId(null);
  }, [drawings, selected, selectedId, updateDrawings, interval, t]);

  const offerUndo = useCallback((label: string) => {
    window.clearTimeout(undoTimer.current);
    setUndo({ drawings, selectedId, label });
    undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
  }, [drawings, selectedId]);

  const deleteSelected = useCallback(() => {
    if (!selectedId || selectedId.startsWith(CLATS_ID_PREFIX)) return;
    if (selected?.locked) { showNotice(t("lockedUnlockDelete")); return; }
    offerUndo(t("drawingDeleted"));
    updateDrawings(drawings.filter((d) => d.id !== selectedId));
    setSelectedId(null);
  }, [drawings, selected, selectedId, updateDrawings, offerUndo, showNotice, t]);

  const cloneSelected = useCallback(() => {
    if (!selected) return;
    const copy = cloneDrawing(selected, crypto.randomUUID(), interval);
    updateDrawings([...drawings, copy]);
    setSelectedId(copy.id);
  }, [drawings, selected, interval, updateDrawings]);
  // CLATS Phase 1 marks: recomputed only when a candle closes, never saved.
  let closedCount = 0;
  let lastClosedTime = 0;
  for (const c of displayCandles) if (c.closed) { closedCount++; lastClosedTime = c.time; }
  const clats = useMemo(
    () => (showClats && hasConnectedFeed ? analyzeChart(displayCandles, INTERVAL_MS[interval],
      symbol === "XAUUSD" ? { isExpectedMissing: isExpectedGoldMissing } : {}) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showClats, hasConnectedFeed, interval, closedCount, lastClosedTime, symbol],
  );
  const dedupedAskMarks = useMemo(() => {
    const toggleIds = new Set((clats?.marks ?? []).map((m) => m.id));
    const toggleGeo = new Set((clats?.marks ?? []).map((m) => `${m.type}|${m.a.price.toFixed(6)}|${m.b.price.toFixed(6)}`));
    return askMarks.filter((m) => !toggleIds.has(m.id.replace(/^[a-z0-9]+:/, "")) &&
      !toggleGeo.has(`${m.type}|${m.a.price.toFixed(6)}|${m.b.price.toFixed(6)}`));
  }, [clats, askMarks]);
  const overlay = useMemo(
    () => marksToDrawings(mergeNearLevels([...(clats?.marks ?? []), ...dedupedAskMarks])),
    [clats, dedupedAskMarks],
  );
  useEffect(() => {
    if (legendSeen || overlay.length === 0) return;
    const id = window.setTimeout(dismissLegend, 8000);
    return () => window.clearTimeout(id);
  }, [legendSeen, overlay.length, dismissLegend]);
  const selectedMark = selectedId?.startsWith(CLATS_ID_PREFIX)
    ? [...(clats?.marks ?? []), ...askMarks].find((m) => CLATS_ID_PREFIX + m.id === selectedId)
    : undefined;
  const handleSelect = useCallback((id: string | null) => {
    if (id && id.startsWith(CLATS_ID_PREFIX) && dismissedMarks.has(id)) {
      // Second deliberate tap on a dismissed mark reopens its card.
      setDismissedMarks((prev) => { const next = new Set(prev); next.delete(id); return next; });
    }
    setSelectedId(id);
    setSelectedIds(id && !id.startsWith(CLATS_ID_PREFIX) ? [id] : []);
    setMultiSelect(false);
  }, [selectedId, dismissedMarks]);
  const deleteSelectedMany = useCallback(() => {
    if (selectedIds.length === 0) return;
    offerUndo(t("drawingDeleted"));
    updateDrawings(deleteDrawings(drawings, selectedIds));
    setSelectedIds([]); setSelectedId(null); setMultiSelect(false);
  }, [drawings, selectedIds, updateDrawings, offerUndo, t]);
  const dismissMark = useCallback(() => {
    if (selectedId?.startsWith(CLATS_ID_PREFIX))
      setDismissedMarks((prev) => new Set(prev).add(selectedId));
    setSelectedId(null);
  }, [selectedId]);

  // Marks drawn by Ask CLATS belong to one symbol: drop them when it changes.
  useEffect(() => {
    askToken.current++;
    setAskMarks([]);
    setAskMeta(null);
    setAskBusy(false);
    setSelectedId((id) => (id?.startsWith(CLATS_ID_PREFIX) ? null : id));
  }, [symbol, interval]);

  const ask = useCallback(async (text: string) => {
    if (replay) {
      setAskMessages((prev) => [...prev.slice(-40),
        { id: ++askSeq.current, from: "you", lines: [text] },
        { id: ++askSeq.current, from: "clats", lines: [t("askOffReplayMsg")] }]);
      return;
    }
    const add = (from: ChatMessage["from"], lines: string[]) =>
      setAskMessages((prev) => [...prev.slice(-40), { id: ++askSeq.current, from, lines }]);
    add("you", [text]);
    const token = ++askToken.current;
    setAskBusy(true);
    try {
      const reply = await askClats(text, { symbol, pair: info.pair, interval, candles });
      if (token !== askToken.current) return; // symbol/timeframe changed mid-flight
      if (reply.clear) {
        setAskMarks([]);
        setAskMeta(null);
        setSelectedId((id) => (id?.startsWith(CLATS_ID_PREFIX) ? null : id));
      } else if (reply.marks.length > 0) {
        // Each question replaces the previous Ask set: no silent stacking
        // across questions/timeframes, header provenance stays exact.
        setAskMarks(reply.marks.slice(-60));
        setAskMeta(reply.meta ?? `${info.label} · ${interval}`);
      } else if (!reply.clear) {
        setAskMarks([]);
        setAskMeta(null);
      }
      setAskMinimized(false); // answer opens full-height at its start
      add("clats", reply.lines);
    } catch {
      if (token === askToken.current) { setAskMinimized(true); add("clats", [t("askError")]); }
    } finally {
      if (token === askToken.current) setAskBusy(false);
    }
  }, [symbol, info.pair, interval, candles, replay, t]);
  const clearAsk = useCallback(() => {
    askToken.current++;
    setAskMarks([]);
    setAskMeta(null);
    setSelectedId((id) => (id?.startsWith(CLATS_ID_PREFIX) ? null : id));
  }, []);
  const toggleClats = useCallback(() => {
    indicatorDirtyRef.current = true;
    // Toggle reflects Ask marks too: turning off clears both layers.
    if (showClats || askMarks.length > 0) {
      setShowClats(false);
      saveJson("chartedlife.showClats", false);
      setAskMarks([]);
      setAskMeta(null);
      // No scale reset: toggling marks must not reframe the chart.
    } else {
      setShowClats(true);
      saveJson("chartedlife.showClats", true);
    }
    setSelectedId((id) => (id?.startsWith(CLATS_ID_PREFIX) ? null : id));
  }, [showClats, askMarks.length]);
  const copyMark = useCallback(() => {
    const d = overlay.find((x) => x.id === selectedId);
    if (!d) return;
    const copy = copyAsUserDrawing(d);
    updateDrawings([...drawings, copy]);
    setSelectedId(copy.id);
  }, [overlay, drawings, selectedId, updateDrawings]);

  const last = displayCandles[displayCandles.length - 1];
  const liveLast = candles[candles.length - 1];
  // Alert evaluation on every live tick batch. Baseline per alert id:
  // first tick after create/re-arm/resume/load never fires.
  useEffect(() => {
    if (alertsPausedForReplay(replay !== null)) return; // never fire on replay prices
    if (!alerts.some((a) => a.state === "active")) return;
    const priceBySymbol: Record<string, number | undefined> = {};
    for (const a of alerts) {
      const pair = symbolInfo(a.symbol).pair;
      // v0.36.8: open symbol evaluates on its own live chart feed
      // (kline/spot poll), so a dead mini-ticker stream for another
      // market cannot pause its alerts; others use their tickers.
      if (a.symbol === symbol && status === "live" && liveLast)
        priceBySymbol[a.symbol] = liveLast.close;
      else if (pair && tickers[pair]) priceBySymbol[a.symbol] = tickers[pair].price;
      else if (a.symbol === "XAUUSD" && symbol === "XAUUSD" && xauusdPersonalAccess && liveLast)
        priceBySymbol[a.symbol] = liveLast.close;
    }
    // Ticker stream only: when it drops, no prices arrive and nothing
    // fires on stale data — exactly what the alerts panel copy says.
    // RSI alerts evaluate only on the open symbol's chart (honest copy
    // in the panel): compute per distinct period from live candles.
    const rsiByAlertId: Record<string, number | undefined> = {};
    const rsiCache = new Map<number, number | undefined>();
    for (const a of alerts) {
      if (a.condition !== "rsi" || a.state !== "active" || a.symbol !== symbol) continue;
      const period = a.rsiPeriod ?? 14;
      if (!rsiCache.has(period)) {
        const series = rsiSeries(candles, period);
        rsiCache.set(period, [...series].reverse().find((v) => v != null) ?? undefined);
      }
      rsiByAlertId[a.id] = rsiCache.get(period);
    }
    const result = evaluateAlerts(alerts, priceBySymbol, alertPrevPrices.current, Date.now(),
      { rsiByAlertId });
    alertPrevPrices.current = result.prevPrices;
    // Apply state changes even without a trigger (expiry pauses).
    if (result.alerts.some((a, i) => a !== alerts[i])) setAlerts(result.alerts);
    if (result.triggered.length === 0) return;
    const lines = result.triggered.map((a) =>
      a.condition === "rsi"
        ? `${symbolInfo(a.symbol).label} RSI(${a.rsiPeriod ?? 14}) ${t(a.rsiDirection === "below" ? "condBelow" : "condAbove")} ${a.rsiThreshold ?? 70}` +
          (a.triggerPrice !== undefined ? ` · ${t("nowPrice", { price: formatAlertPrice(a.triggerPrice) })}` : "")
        : `${symbolInfo(a.symbol).label} ${a.condition === "touch" || a.condition === "cross" || a.condition === "trendline" ? t("touched") : a.condition === "pct" ? t("condPct", { pct: a.pct ?? 0 }) : t("crossed", { condition: t(a.condition === "above" ? "above" : "below") })} ${formatAlertPrice(a.price)}` +
      (a.triggerPrice !== undefined ? ` · ${t("nowPrice", { price: formatAlertPrice(a.triggerPrice) })}` : "") +
      (a.note ? ` · ${a.note}` : ""));
    const first = result.triggered[0]!;
    setLastExplanation(explainAlert(
      first.condition,
      first.condition === "rsi" ? (first.rsiThreshold ?? 70) : first.price,
      first.triggerPrice ?? priceBySymbol[first.symbol] ?? first.price));
    window.clearTimeout(alertToastTimer.current);
    setAlertToast(t("alertTriggered", { lines: lines.join(" · ") }));
    alertToastTimer.current = window.setTimeout(() => setAlertToast(null), 10000);
    if ("Notification" in window && Notification.permission === "granted") {
      for (const line of lines) {
        try { new Notification("ChartedLife Charts", { body: line }); } catch { /* blocked */ }
      }
    }
  }, [alerts, tickers, liveLast, symbol, replay, t, candles, status]);

  const createAlert = useCallback((input: NewAlertInput) => {
    const alert: PriceAlert = {
      id: crypto.randomUUID(), symbol, condition: input.condition, price: input.price,
      ...(input.note ? { note: input.note } : {}),
      ...(input.pct !== undefined ? { pct: input.pct } : {}),
      ...(input.condition === "rsi" ? {
        rsiPeriod: input.rsiPeriod ?? 14,
        rsiThreshold: input.rsiThreshold ?? 70,
        rsiDirection: input.rsiDirection ?? "above",
      } : {}),
      ...(input.repeat ? { repeat: true } : {}),
      ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
      state: "active", createdAt: Date.now(),
    };
    setAlerts((prev) => [alert, ...prev]);
    if (input.condition === "rsi") {
      showNotice(t("alertSetRsi", {
        label: info.label, period: input.rsiPeriod ?? 14,
        direction: t(input.rsiDirection === "below" ? "below" : "above"),
        threshold: input.rsiThreshold ?? 70,
      }));
      return;
    }
    showNotice(input.condition === "pct"
      ? t("alertSetCross", { label: info.label, condition: t("condPct", { pct: input.pct ?? 0 }), price: formatAlertPrice(input.price) })
      : t("alertSetCross", {
          label: info.label,
          condition: t(input.condition === "cross" ? "condCross" : input.condition === "above" ? "above" : "below"),
          price: formatAlertPrice(input.price),
        }));
  }, [symbol, info.label, showNotice, t]);
  const createTrendlineAlert = useCallback((d: Drawing) => {
    if (alerts.some((a) => a.symbol === symbol && a.condition === "trendline" &&
        a.state === "active" && a.trendline?.drawingId === d.id)) {
      showNotice(t("alertDuplicate", { label: info.label, price: formatAlertPrice(d.a.price) }));
      return;
    }
    const lineNow = trendlineValueAt(d.a, d.b, Date.now());
    const alert: PriceAlert = {
      id: crypto.randomUUID(), symbol, condition: "trendline",
      price: lineNow !== null && lineNow > 0 ? lineNow : d.a.price,
      note: d.text || t("trendlineWord"), state: "active", createdAt: Date.now(),
      fromDrawing: true,
      trendline: { drawingId: d.id, a: { ...d.a }, b: { ...d.b } },
    };
    setAlerts((prev) => [alert, ...prev]);
    offerAlertUndo(alert.id, t("alertSetTrendline", { label: info.label }));
  }, [alerts, symbol, info.label, showNotice, offerAlertUndo, t]);
  const createLineAlert = useCallback((price: number) => {
    if (alerts.some((a) => a.symbol === symbol && a.condition === "touch" && a.price === price)) {
      showNotice(t("alertDuplicate", { label: info.label, price: formatAlertPrice(price) }));
      return;
    }
    const alert: PriceAlert = {
      id: crypto.randomUUID(), symbol, condition: "touch", price,
      note: t("horizontalLine"), state: "active", createdAt: Date.now(), fromDrawing: true,
    };
    setAlerts((prev) => [alert, ...prev]);
    offerAlertUndo(alert.id, t("alertSetTouch", { label: info.label, price: formatAlertPrice(price) }));
  }, [alerts, symbol, info.label, showNotice, offerAlertUndo, t]);
  const createLevelAlert = useCallback((price: number, note: string) => {
    const p = alertPriceForLevel(price);
    if (p === null) return;
    if (alerts.some((a) => a.symbol === symbol && a.condition === "touch" && a.price === p)) {
      showNotice(t("alertDuplicate", { label: info.label, price: formatAlertPrice(p) }));
      return;
    }
    const alert: PriceAlert = {
      id: crypto.randomUUID(), symbol, condition: "touch", price: p,
      note, state: "active", createdAt: Date.now(), fromDrawing: true,
    };
    setAlerts((prev) => [alert, ...prev]);
    offerAlertUndo(alert.id, t("alertSetTouch", { label: info.label, price: formatAlertPrice(p) }));
  }, [alerts, symbol, info.label, showNotice, offerAlertUndo, t]);
  const deleteAlert = useCallback((id: string) => {
    alertPrevPrices.current.delete(id);
    setAlerts((prev) => {
      const gone = prev.find((a) => a.id === id);
      if (gone) setAlertUndo(gone);
      return prev.filter((a) => a.id !== id);
    });
  }, []);
  const togglePauseAlert = useCallback((id: string) => {
    alertPrevPrices.current.delete(id); // resume starts from a fresh baseline
    setAlerts((prev) => prev.map((a) => {
      if (a.id !== id) return a;
      if (a.state !== "paused") return { ...a, state: "paused" as const };
      const { expiresAt: _x, expired: _e, ...rest } = a;
      return { ...rest, state: "active" as const };
    }));
  }, []);
  const rearm = useCallback((id: string) => {
    alertPrevPrices.current.delete(id);
    setAlerts((prev) => prev.map((a) => (a.id === id ? rearmAlert(a) : a)));
  }, []);
  const requestNotifications = useCallback(() => {
    if (!("Notification" in window)) { setNotifPermission("unsupported"); return; }
    void Notification.requestPermission().then((p) => {
      setNotifPermission(p);
      showNotice(p === "granted" ? t("notifOn") : t("notifOff"));
    }).catch(() => setNotifPermission(Notification.permission));
  }, [showNotice, t]);
  const enableServer = useCallback(() => {
    if (!cloudUser) return;
    setServerAlertError(null);
    void enableServerAlerts(cloudUser.id, lang).then(async (err) => {
      if ("Notification" in window) setNotifPermission(Notification.permission);
      if (err) { setServerAlertError(err); return; }
      setPushSubscribed(true);
      const syncErr = await syncServerAlerts(cloudUser.id, alerts);
      if (syncErr) setServerAlertError(syncErr);
    });
  }, [cloudUser, lang, alerts]);
  const disableServer = useCallback(() => {
    if (!cloudUser) return;
    void disableServerAlerts(cloudUser.id).then(() => setPushSubscribed(false));
  }, [cloudUser]);

  // Watchlist sparklines: real last-24 hourly closes, fetched only
  // while the watchlist is open/docked, cached per symbol in-session.
  useEffect(() => {
    if (!watchlistOpen && !(wideViewport && dockTab === "watch")) return;
    let live = true;
    for (const sym of watchlist) {
      if (sparks[sym]) continue;
      const pair = symbolInfo(sym, catalogBySymbol.get(sym)).pair;
      if (!pair) continue;
      void fetchKlines(pair, "1h", { limit: 24 })
        .then((rows) => {
          if (live && rows.length > 1) {
            setSparks((prev) => ({ ...prev, [sym]: rows.map((r) => r.close) }));
          }
        })
        .catch(() => { /* no sparkline rather than a fake one */ });
    }
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchlistOpen, dockTab, wideViewport, watchlist]);

  // Share chart (v0.12.0): image = exactly the visible chart canvas plus
  // a branded footer strip; link = view settings only (symbol, timeframe,
  // CLATS on/off), never drawings/watchlist/alerts/account data.
  const shareView = {
    symbol, interval, clats: showClats,
    ...(splitOn ? { symbol2, interval2 } : {}),
    ...(activeLayout ? { layoutName: activeLayout.name } : {}),
  };
  const copyShareLink = useCallback(async () => {
    const url = `${window.location.origin}${window.location.pathname}${encodeShareHash(shareView)}`;
    try {
      await navigator.clipboard.writeText(url);
      showNotice(t("shareLinkCopied"));
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showNotice(t("shareLinkCopied"));
      } catch {
        showNotice(t("copyThisLink", { url }));
      }
      ta.remove();
    }
    setShareOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, showClats, splitOn, symbol2, interval2, activeLayout, showNotice, t]);

  const shareChartImage = useCallback(async (mode: "share" | "download" | "copy" = "share") => {
    const canvas = document.querySelector<HTMLCanvasElement>(".chart-wrap canvas");
    if (!canvas || !last) {
      showNotice(t("chartNotReady"));
      return;
    }
    try {
      const dpr = window.devicePixelRatio || 1;
      const lines = shareFooterLines({
        symbolLabel: info.label, symbol, interval,
        price: last.close, capturedAt: Date.now(),
        replay: replay ? { barTime: last.time } : null,
        ...(activeLayout ? { layoutName: activeLayout.name } : {}),
        siteUrl: `${window.location.host}${window.location.pathname}`,
      });
      const footerH = Math.round((lines.length * 18 + 18) * dpr);
      // Crop the replay-controls inset strip: image is the chart only.
      const sourceH = Math.max(1, canvas.height - Math.round(replayInset * dpr));
      const out = document.createElement("canvas");
      out.width = canvas.width;
      out.height = sourceH + footerH;
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("canvas unavailable");
      ctx.fillStyle = "#0a0f16";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(canvas, 0, 0, canvas.width, sourceH, 0, 0, canvas.width, sourceH);
      // Gold rule + footer text, scaled by dpr so the PNG stays legible.
      ctx.fillStyle = "#c9a24b";
      ctx.fillRect(0, sourceH, out.width, Math.max(2, 2 * dpr));
      ctx.textBaseline = "top";
      lines.forEach((line, i) => {
        const first = i === 0;
        const brand = line.startsWith("ChartedLife Charts");
        ctx.font = `${first || brand ? "700 " : ""}${Math.round((first ? 15 : 12.5) * dpr)}px system-ui, sans-serif`;
        ctx.fillStyle = first ? "#ffffff" : brand ? "#e8c877" : "#a7b4c4";
        ctx.fillText(line, Math.round(14 * dpr), sourceH + Math.round((10 + i * 18) * dpr));
      });
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("image export failed");
      const file = new File([blob], shareImageFileName(shareView, replay !== null), { type: "image/png" });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files: File[]; title: string }) => Promise<void>;
      };
      if (mode === "copy") {
        const clip = navigator.clipboard as Clipboard & {
          write?: (items: ClipboardItem[]) => Promise<void>;
        };
        if (!clip.write || typeof ClipboardItem === "undefined") {
          showNotice(t("copyImageFailed"));
          return;
        }
        await clip.write([new ClipboardItem({ "image/png": blob })]);
        showNotice(t("imageCopied"));
      } else if (mode === "share" && nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: `${info.label} ${interval} — ChartedLife Charts` });
        showNotice(replay ? t("replayShared") : t("chartShared"));
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        showNotice(replay ? t("replayDownloaded") : t("chartDownloaded"));
      }
      setShareOpen(false);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // user closed share sheet
      showNotice(t("shareFailed", { error: e instanceof Error ? e.message : "unknown error" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, showClats, splitOn, symbol2, interval2, activeLayout, info.label, last, replay, showNotice, t]);
  const activeAlertCount = alerts.filter((a) => a.state === "active").length;

  // Spot gold closures (daily break/weekend) are not missing data:
  // only genuinely missing trading opens warn (v0.36.7).
  const gaps = useMemo(
    () => customInterval && customInterval.base === interval
      ? findGapsMs(displayCandles, customInterval.ms,
          symbol === "XAUUSD" ? GOLD_GAP_OPTIONS : {})
      : findGapsForInterval(displayCandles, interval,
          symbol === "XAUUSD" ? GOLD_GAP_OPTIONS : {}),
    [displayCandles, interval, customInterval, symbol],
  );
  const customActive = customInterval !== null && customInterval.base === interval;
  const displayIntervalLabel = customActive ? customInterval.label : interval;
  const currentToolLabel = t(
    TOOL_GROUPS.flatMap((g) => g.tools).find((x) => x.id === tool)?.label ?? "toolCursor");
  const fmtTick = (v: number, tickSize?: string) => formatPriceWithTick(v, tickSize, locale);
  // Gold-proxy notes persist after validation and beside a live price:
  // XAUT checked on Binance still reads token-not-spot, never a plain
  // "verified" that drops the disclosure (EN/AR).
  const symbolNote = (s: SymbolInfo): string =>
    s.symbol === "XAUUSDT" ? t("noteGoldPerp")
    : s.symbol === "PAXGUSDT" ? t("notePaxg")
    : s.symbol === "XAUTUSDT" ? t(validated.has(s.symbol) ? "noteXautChecked" : "noteXaut")
    : s.symbol === "XAUUSD" ? t(xauusdPersonalAccess ? "xauusdPersonal" : "xauusdSetup")
    : s.symbol === "DXY" ? t("noteDxy")
    : s.verified === false ? t(validated.has(s.symbol) ? "binanceChecked" : "noteNotVerified")
    : t("noteBinanceLive");
  const lowLiqBadge = (s: SymbolInfo) => s.lowLiquidity ? (
    <span className="low-liq-badge"
      title={`${t("lowLiquidityTitle")}${catalogStale ? ` · ${t("stale")}` : ""}`}>
      {t("lowLiquidity")}
    </span>
  ) : null;
  // Search/watch row subline: price first, then the gold-proxy
  // not-spot note on its own wrapping line (never ellipsized away).
  const rowSubline = (s: SymbolInfo, tick: Ticker | undefined) => (
    <>
      <small className={tick ? (tick.changePct >= 0 ? "chg-up" : "chg-down") : isGoldProxySymbol(s.symbol) || s.symbol === "XAUUSD" ? "proxy-note" : ""}>
        {tick
          ? <bdi dir="ltr">{fmtTick(tick.price, s.tickSize)} ({tick.changePct >= 0 ? "+" : ""}{tick.changePct.toFixed(2)}% 24h)</bdi>
          : symbolNote(s)}
      </small>
      {tick && (isGoldProxySymbol(s.symbol) || s.symbol === "XAUUSD") && (
        <small className="proxy-note">{symbolNote(s)}</small>
      )}
    </>
  );
  // v0.30.3 persona repair: single-active phone panels — opening
  // one swaps, never stacks (Profile under Layouts defect).
  const phonePanelsNow = (): Set<PhonePanel> => new Set([
    ...(watchlistOpen ? ["watchlist" as const] : []),
    ...(layoutOpen ? ["layouts" as const] : []),
    ...(alertsOpen ? ["alerts" as const] : []),
    ...(profileOpen ? ["profile" as const] : []),
    ...(shareOpen ? ["share" as const] : []),
    ...(helpOpen ? ["help" as const] : []),
    ...(openPanel ? ["panel" as const] : []),
  ]);
  const applyPhonePanels = (next: Set<PhonePanel>) => {
    setWatchlistOpen(next.has("watchlist"));
    setLayoutOpen(next.has("layouts"));
    setAlertsOpen(next.has("alerts"));
    setProfileOpen(next.has("profile"));
    setShareOpen(next.has("share"));
    setHelpOpen(next.has("help"));
    if (!next.has("panel")) setOpenPanel(null);
  };
  const togglePhonePanel = (name: PhonePanel) => {
    if (wideViewport) return false;
    applyPhonePanels(nextPhonePanels(phonePanelsNow(), name));
    return true;
  };
  // v0.30.3: one status source for pill, pulse, strip and alerts.
  const rawStatusView = feedStatusView(status, tickerLive);
  // v0.30.4 STALE anti-flicker: brief drops keep the live label; the
  // stale label appears only after a sustained disconnect. Alert
  // pausing (priceIsStale) stays immediate — grace is display-only.
  const [disconnectedSince, setDisconnectedSince] = useState<number | null>(null);
  const [, setStaleTick] = useState(0);
  const prevRawStatusRef = useRef(rawStatusView);
  useEffect(() => {
    const prev = prevRawStatusRef.current;
    prevRawStatusRef.current = rawStatusView;
    if (rawStatusView !== "reconnecting") { setDisconnectedSince(null); return; }
    // Grace only after a drop from live (or an ongoing disconnect).
    if (prev === "live" || prev === "reconnecting" || status === "live") // v0.30.5 ticker-dead/candles-live grace origin
      setDisconnectedSince((since) => since ?? Date.now());
    const timer = window.setTimeout(() => setStaleTick((n) => n + 1), STALE_SHOW_AFTER_MS + 50);
    return () => window.clearTimeout(timer);
  }, [rawStatusView, status]);
  const statusView = displayStatusView(status, tickerLive, disconnectedSince, Date.now());
  const togglePanel = (panel: NonNullable<typeof openPanel>) => {
    if (!wideViewport && openPanel !== panel) applyPhonePanels(new Set(["panel"]));
    setOpenPanel((prev) => (prev === panel ? null : panel));
  };

  // Search closes itself when nothing was typed: outside tap, blur,
  // or Escape collapses it back to the icon and stays on this page.
  useEffect(() => { setPaletteIndex(0); }, [query, searchOpen]);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchExpanded(false);
    setQuery("");
    setSearchError(null);
    searchRef.current?.blur();
  }, []);
  useEffect(() => {
    if (!searchExpanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-search-root]")) closeSearch();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [searchExpanded, closeSearch]);

  // Collapsed controls: panels close on outside tap; Escape is
  // owned by the shortcut handler (topmost layer first), like a
  // native trading app. Selection handlers close their own panel.
  useEffect(() => {
    if (!openPanel) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-panel-root]")) setOpenPanel(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [openPanel]);

  const session = sessionStatus(minuteNow);
  const sessionLabel = session.active.length === 2 ? t("sessionOverlap")
    : session.active.length === 1
      ? t("sessionNow", { session: t(session.active[0] === "london" ? "sessionLondon" : "sessionNewYork") })
      : session.next
        ? t("sessionOpensIn", {
            session: t(session.next.kind === "london" ? "sessionLondon" : "sessionNewYork"),
            in: formatSessionCountdown(session.next.inMs),
            time: session.kuwaitTimeForNext ?? "",
          })
        : "";
  const levelRefs: LevelRef[] = [
    ...drawings.filter((d) => !d.hidden).flatMap((d): LevelRef[] =>
      d.kind === "hline" ? [{ price: d.a.price, ...(d.text ? { label: d.text } : {}), source: "drawing" }]
      : d.kind === "rectangle" ? [
          { price: d.a.price, ...(d.text ? { label: d.text } : {}), source: "drawing" },
          { price: d.b.price, ...(d.text ? { label: d.text } : {}), source: "drawing" }]
      : []),
    ...overlay.flatMap((d): LevelRef[] =>
      d.kind === "hline" ? [{ price: d.a.price, ...(d.text ? { label: d.text } : {}), source: "clats" }]
      : d.kind === "rectangle" ? [
          { price: d.a.price, ...(d.text ? { label: d.text } : {}), source: "clats" },
          { price: d.b.price, ...(d.text ? { label: d.text } : {}), source: "clats" }]
      : []),
  ];
  const nearest = !replay && last ? nearestLevel(last.close, levelRefs) : null;
  // "Alert me here" target for the selected drawing: hline = its price,
  // rectangle = edge nearest current price, trendline = following
  // trendline-touch alert evaluated against the line value over time.
  const selectedAlert = (() => {
    if (!selected || !last) return null;
    if (selected.kind === "hline") {
      const price = alertPriceForLevel(selected.a.price);
      return price === null ? null : { price, note: t("alertMeHereNote") };
    }
    if (selected.kind === "rectangle") {
      const edge = nearestZoneEdge(selected.a.price, selected.b.price, last.close);
      const price = edge ? alertPriceForLevel(edge.price) : null;
      if (!edge || price === null) return null;
      return { price, note: edge.edge === "level" ? t("alertMeHereNote")
        : t("alertEdgeNote", { edge: t(edge.edge === "top" ? "edgeTop" : "edgeBottom"), price: formatAlertPrice(price) }) };
    }
    if (selected.kind === "trendline") {
      const raw = trendlineValueAt(selected.a, selected.b, Date.now());
      const price = raw === null ? null : alertPriceForLevel(raw);
      return price === null ? null
        : { price, note: t("trendlineAlertNote"), trendline: true as const };
    }
    return null;
  })();
  // Same disclosure for a tapped CLATS mark (zone edge / segment snapshot).
  const markAlert = (() => {
    if (!selectedMark || !last) return null;
    if (selectedMark.shape === "segment" || selectedMark.shape === "channel") {
      const raw = trendlinePriceAtTime(selectedMark.a, selectedMark.b, last.time);
      const price = raw === null ? null : alertPriceForLevel(raw);
      return price === null ? null
        : { price, note: t("alertTrendlineNote", { price: formatAlertPrice(price) }) };
    }
    const edge = nearestZoneEdge(selectedMark.a.price, selectedMark.b.price, last.close);
    const price = edge ? alertPriceForLevel(edge.price) : null;
    if (!edge || price === null) return null;
    return { price, note: edge.edge === "level" ? t("alertMeHereNote")
      : t("alertEdgeNote", { edge: t(edge.edge === "top" ? "edgeTop" : "edgeBottom"), price: formatAlertPrice(price) }) };
  })();
  const currentTicker = symbolInfo(symbol).pair ? tickers[symbolInfo(symbol).pair!] : undefined;
  const nearestNear = !!nearest && !!last && (nearest.direction === "at" || nearest.absDistance / Math.max(1, last.close) <= 0.002);
  const pulseRows = watchlist
    .map((sym) => { const inf = symbolInfo(sym, catalogBySymbol.get(sym)); return { sym, info: inf, ticker: inf.pair ? tickers[inf.pair] : undefined }; })
    .filter((r) => r.ticker);
  const pulseAvg = pulseRows.length
    ? pulseRows.reduce((a, r) => a + r.ticker!.changePct, 0) / pulseRows.length
    : null;
  const pulseBest = pulseRows.length ? [...pulseRows].sort((a, b) => b.ticker!.changePct - a.ticker!.changePct)[0] : null;
  const pulseWorst = pulseRows.length ? [...pulseRows].sort((a, b) => a.ticker!.changePct - b.ticker!.changePct)[0] : null;
  const pulseMood = pulseAvg === null ? t("waitingLive") : pulseAvg > 0.5 ? t("riskOn") : pulseAvg < -0.5 ? t("riskOff") : t("balanced");
  const pulseFx = fxCache ? (
      
        <div className="pulse-fx" title={`Daily reference rates from Frankfurter (blended), fixing ${fxCache.reference.date}. Not live quotes. USD Basket is our equal-weight geometric proxy of EUR/JPY/GBP/CAD/SEK/CHF vs USD, rebased to 100 on ${fxCache.basketBaseDate} — not DXY. KWD hint mixes the daily FX reference with the live USD price, so it is approximate. 1 KWD = ${(1 / fxCache.reference.usdKwd).toFixed(3)} USD.`}>
          <span className="pulse-fx-item"><small>USD/KWD</small><b>{fxCache.reference.usdKwd.toFixed(4)}</b></span>
          {last && symbol.endsWith("USDT") && (
            <span className="pulse-fx-item"><small>≈ KWD</small><b>{(last.close * fxCache.reference.usdKwd).toLocaleString(undefined, { maximumFractionDigits: last.close * fxCache.reference.usdKwd >= 100 ? 0 : 2 })}</b></span>
          )}
          <span className="pulse-fx-item"><small>{t("usdBasket")}</small><b>{basketLevel(fxCache).toFixed(1)}</b><span className={fxCache.reference.basketChangePct >= 0 ? "chg-up" : "chg-down"}>{fxCache.reference.basketChangePct >= 0 ? "+" : ""}{fxCache.reference.basketChangePct.toFixed(2)}%</span></span>
          <span className="pulse-fx-note">{t("dailyRef")} · {new Date(`${fxCache.reference.date}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" })}{fxStale ? ` · ${t("stale")}` : ""} · {t("notDxy")} · Frankfurter</span>
        </div>
  ) : null;

  // Object tree lite (v0.28): drawings + indicators + alerts for the
  // open symbol in one list — desktop dock tab, phone tools sheet.
  const objectTree = (closeSheet: boolean) => {
    const symbolAlerts = alerts.filter((a) => a.symbol === symbol);
    const toolLabel = (kind: string) =>
      t(TOOL_GROUPS.flatMap((g) => g.tools).find((x) => x.id === kind)?.label ?? "toolCursor");
    return (
      <div className="object-tree">
        <div className="panel-group-label">{t("objectsDrawings")} ({drawings.length}/500)</div>
        {drawings.length === 0 && <p className="plan-note">{t("objectsEmpty")}</p>}
        <div className="object-list">
          {drawings.map((d) => (
            <div key={d.id} className={`object-row${d.id === selectedId ? " selected" : ""}${d.hidden ? " is-hidden" : ""}`}>
              <button className="object-main" aria-pressed={d.id === selectedId}
                onClick={() => {
                  if (d.hidden) updateDrawings(drawings.map((x) => (x.id === d.id ? { ...x, hidden: false } : x)));
                  setSelectedId(d.id);
                  if (closeSheet) setOpenPanel(null);
                }}>
                <span className="hidden-dot" style={{ background: drawingStyle(d).color }} />
                <span className="object-label">{toolLabel(d.kind)} · <bdi dir="ltr">{d.a.price.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</bdi>
                  {d.text ? ` · ${d.text}` : ""}{d.locked ? ` · ${t("locked")}` : ""}</span>
              </button>
              <button className="icon-btn" aria-label={`${d.hidden ? t("show") : t("hide")} ${toolLabel(d.kind)}`}
                aria-pressed={!d.hidden}
                onClick={() => {
                  // Hiding the selected drawing also hides its toolbar.
                  if (!d.hidden && selectedId === d.id) setSelectedId(null);
                  updateDrawings(drawings.map((x) => (x.id === d.id ? { ...x, hidden: !x.hidden } : x)));
                }}>
                <Icon name="eye" size={16} />
              </button>
              <button className="icon-btn" aria-label={`${d.locked ? t("unlock") : t("lock")} ${toolLabel(d.kind)}`}
                aria-pressed={!!d.locked}
                onClick={() => updateDrawings(drawings.map((x) => (x.id === d.id ? { ...x, locked: !x.locked } : x)))}>
                <Icon name="lock" size={16} />
              </button>
              <button className="icon-btn" aria-label={`${t("clone")} ${toolLabel(d.kind)}`}
                onClick={() => {
                  const copy = cloneDrawing(d, crypto.randomUUID(), interval);
                  updateDrawings([...drawings, copy]);
                  setSelectedId(copy.id);
                }}>
                <Icon name="clone" size={16} />
              </button>
              <button className="icon-btn" aria-label={`${t("deleteSelected")} ${toolLabel(d.kind)}`}
                onClick={() => {
                  if (d.locked) { showNotice(t("lockedUnlockDelete")); return; }
                  offerUndo(t("drawingDeleted"));
                  updateDrawings(drawings.filter((x) => x.id !== d.id));
                  if (selectedId === d.id) setSelectedId(null);
                }}>
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
        </div>
        <div className="panel-group-label">{t("objectsIndicators")} ({indicators.length}/12)</div>
        {indicators.length === 0 && <p className="plan-note">{t("objectsEmpty")}</p>}
        <div className="object-list">
          {indicators.map((inst) => (
            <div key={inst.id} className={`object-row${inst.visible ? "" : " is-hidden"}`}>
              <button className="object-main"
                onClick={() => { setOpenPanel("indicators"); setIndSettingsOpen(inst.id); }}>
                <span className="hidden-dot" style={{ background: inst.color }} />
                <span><bdi dir="ltr">{indicatorInstanceLabel(inst)}</bdi></span>
              </button>
              <button className="icon-btn" aria-label={`${inst.visible ? t("hide") : t("show")} ${indicatorInstanceLabel(inst)}`}
                aria-pressed={inst.visible}
                onClick={() => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id, { visible: !inst.visible }))}>
                <Icon name="eye" size={16} />
              </button>
              <button className="icon-btn" aria-label={t("removeIndicator", { name: indicatorInstanceLabel(inst) })}
                onClick={() => updateIndicators((prev) => removeIndicatorInstance(prev, inst.id))}>
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
        </div>
        <div className="panel-group-label">{t("objectsAlerts")} ({symbolAlerts.length})</div>
        {symbolAlerts.length === 0 && <p className="plan-note">{t("objectsEmpty")}</p>}
        <div className="object-list">
          {symbolAlerts.map((a) => (
            <div key={a.id} className="object-row">
              <button className="object-main"
                onClick={() => { if (wideViewport) openDock("alerts"); else { setAlertsOpen(true); setOpenPanel(null); } }}>
                <Icon name="bell" size={15} />
                <span><bdi dir="ltr">{a.condition} {a.price.toLocaleString(locale)}</bdi>
                  {a.state !== "active" ? ` · ${a.state}` : ""}</span>
              </button>
              <button className="icon-btn" aria-label={`${a.state === "paused" ? t("show") : t("hide")} ${a.condition}`}
                aria-pressed={a.state === "active"}
                onClick={() => togglePauseAlert(a.id)}>
                <Icon name="eye" size={16} />
              </button>
              <button className="icon-btn" aria-label={`${t("deleteSelected")} ${a.condition}`}
                onClick={() => deleteAlert(a.id)}>
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
        </div>
        {/* v0.30 best-of-best panel: compare, data window, templates,
            journal, alert explanation, favourite tools. */}
        <div className="panel-group-label">{t("compareTitle")}</div>
        <div className="best-row">
          <input value={compareQuery} onChange={(e) => setCompareQuery(e.target.value)}
            placeholder={t("compareSearch")} aria-label={t("compareSearch")} dir="ltr" />
          <select aria-label={t("compareTitle")} value={compareSymbol ?? ""}
            onChange={(e) => setCompareSymbol(e.target.value || null)}>
            <option value="">{t("compareNone")}</option>
            {(() => {
              const q = compareQuery.trim().toUpperCase();
              const pool = [...new Set([...watchlist,
                ...SYMBOLS.map((x) => x.symbol),
                ...catalog.map((x) => x.symbol)])]
                .filter((sym) => sym !== symbol && sym !== "DXY"
                  && (!q || sym.includes(q)
                    || symbolInfo(sym, catalogBySymbol.get(sym)).label.toUpperCase().includes(q)));
              const shown = compareSymbol && !pool.includes(compareSymbol)
                ? [compareSymbol, ...pool] : pool;
              return shown.slice(0, 60).map((sym) => (
                <option key={sym} value={sym}>{symbolInfo(sym, catalogBySymbol.get(sym)).label}</option>
              ));
            })()}
          </select>
          <span className="compare-mode" role="group" aria-label={t("compareTitle")}>
          <button type="button" className={compareMode === "percent" ? "option selected" : "option"}
            aria-pressed={compareMode === "percent"} onClick={() => setCompareMode("percent")}>{t("comparePercent")}</button>
          <button type="button" className={compareMode === "ratio" ? "option selected" : "option"}
            aria-pressed={compareMode === "ratio"} onClick={() => setCompareMode("ratio")}>{t("compareRatio")}</button>
          </span>
          {compareSymbol && (
            <button type="button" className="option" onClick={() => setCompareSymbol(null)}>{t("compareRemove")}</button>
          )}
        </div>
        <p className="plan-note">{t(compareHelperKey(compareMode))}</p>
        <div className="panel-group-label">{t("dataWindow")}</div>
        {hoverCandle ? (
          <div className="data-window" dir="ltr">
            <span><bdi>{formatBidiDateTime(hoverCandle.time, locale, "Asia/Kuwait")}</bdi> GMT+3</span>
            <span>O {fmtTick(hoverCandle.open, info.tickSize)}</span>
            <span>H {fmtTick(hoverCandle.high, info.tickSize)}</span>
            <span>L {fmtTick(hoverCandle.low, info.tickSize)}</span>
            <span>C {fmtTick(hoverCandle.close, info.tickSize)}</span>
            <span>{hoverCandle.open ? `${(((hoverCandle.close - hoverCandle.open) / hoverCandle.open) * 100).toFixed(2)}%` : ""}</span>
            <span>Vol {hoverCandle.volume.toLocaleString(locale, { maximumFractionDigits: 0 })}</span>
            {indicators.filter((i) => i.visible
              && ["ema", "sma", "rsi", "atr"].includes(i.kind)).slice(0, 5).map((inst) => {
              const idx = displayCandles.findIndex((c) => c.time === hoverCandle.time);
              const series = inst.kind === "ema"
                ? emaSeries(displayCandles, inst.params.period ?? 20, inst.params.source)
                : inst.kind === "sma"
                  ? smaSeries(displayCandles, inst.params.period ?? 20, inst.params.source)
                  : inst.kind === "atr"
                    ? atrSeries(displayCandles, inst.params.period ?? 14)
                    : rsiSeries(displayCandles, inst.params.period ?? 14, inst.params.source);
              const v = idx >= 0 ? series[idx] : null;
              return <span key={inst.id}>{indicatorInstanceLabel(inst)} {v != null ? fmtTick(v, info.tickSize) : "—"}</span>;
            })}
          </div>
        ) : <p className="plan-note">{t("dataWindowHint")}</p>}
        {hoverCandle && indicators.some((i) => i.kind === "avwap") && (
          <button type="button" className="option" onClick={() => {
            updateIndicators((prev) => prev.map((i) => i.kind === "avwap"
              ? { ...i, params: { ...i.params, anchor: hoverCandle.time } } : i));
            showNotice(t("avwapReanchored"));
          }}>{t("avwapReanchor")}</button>
        )}
        <button type="button" className="option"
          onClick={() => downloadText(`${symbol}-${customInterval?.label ?? interval}.csv`, candlesToCsv(displayCandles))}>
          {t("exportCsv")}
        </button>
        <div className="panel-group-label">{t("templatesTitle")}</div>
        <div className="best-row">
          <input value={templateName} onChange={(e) => setTemplateName(e.target.value)}
            placeholder={t("templateName")} aria-label={t("templateName")} />
          <button type="button" className="option" onClick={() => {
            const name = templateName.trim() || `Template ${indTemplates.length + 1}`;
            const next = [...indTemplates.filter((x) => x.name !== name), { name, instances: indicators }];
            setIndTemplates(next); saveJson("chartedlife.indTemplates", next);
            setTemplateName(""); showNotice(t("templateSaved"));
          }}>{t("templateSaveIndicators")}</button>
          <button type="button" className="option" onClick={() => {
            const name = templateName.trim() || `Style ${styleTemplates.length + 1}`;
            const next = [...styleTemplates.filter((x) => x.name !== name), { name, style }];
            setStyleTemplates(next); saveJson("chartedlife.styleTemplates", next);
            setTemplateName(""); showNotice(t("templateSaved"));
          }}>{t("templateSaveStyle")}</button>
        </div>
        {indTemplates.map((tpl) => (
          <div key={`ind-${tpl.name}`} className="best-row">
            <span>{tpl.name} · {tpl.instances.length}</span>
            <button type="button" className="option" onClick={() => updateIndicators(() => tpl.instances)}>{t("templateApply")}</button>
            <button type="button" className="icon-btn" aria-label={`${t("deleteSelected")} ${tpl.name}`}
              onClick={() => { const next = indTemplates.filter((x) => x.name !== tpl.name); setIndTemplates(next); saveJson("chartedlife.indTemplates", next); }}>
              <Icon name="trash" size={15} /></button>
          </div>
        ))}
        {styleTemplates.map((tpl) => (
          <div key={`sty-${tpl.name}`} className="best-row">
            <span>{tpl.name}</span>
            <button type="button" className="option" onClick={() => setStyle(tpl.style)}>{t("templateApply")}</button>
            <button type="button" className="icon-btn" aria-label={`${t("deleteSelected")} ${tpl.name}`}
              onClick={() => { const next = styleTemplates.filter((x) => x.name !== tpl.name); setStyleTemplates(next); saveJson("chartedlife.styleTemplates", next); }}>
              <Icon name="trash" size={15} /></button>
          </div>
        ))}
        {favourites.tools.length > 0 && (<>
          <div className="panel-group-label">{t("favToolsBar")}</div>
          <div className="best-row fav-tools-bar">
            {favourites.tools.map((toolId) => {
              const def = TOOL_GROUPS.flatMap((g) => g.tools).find((x) => x.id === toolId);
              if (!def) return null;
              return (
                <button key={toolId} type="button" className={toolId === tool ? "option selected" : "option"}
                  aria-pressed={toolId === tool} aria-label={t(def.label)}
                  onClick={() => chooseTool(toolId)}>
                  <Icon name={TOOL_ICONS[toolId]} size={16} />
                </button>
              );
            })}
          </div>
        </>)}
        <div className="panel-group-label">{t("journalTitle")}</div>
        {journal.length === 0 && <p className="plan-note">{t("journalEmpty")}</p>}
        {journal.length > 0 && (() => {
          const st = journalStats(journal);
          const fmtR = (v: number | null) => v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}R`;
          return (<>
            <p className="plan-note journal-stats">{t("journalStats", {
              total: st.total, wins: st.wins, losses: st.losses, be: st.breakeven,
              winRate: st.winRate === null ? "—" : `${Math.round(st.winRate * 100)}%`,
              expectancy: fmtR(st.expectancyR), totalR: fmtR(st.totalR),
              avgWin: fmtR(st.avgWinR), avgLoss: fmtR(st.avgLossR),
            })}</p>
            <p className="plan-note">{t("journalStatsNote")}</p>
          </>);
        })()}
        {journal.slice(-5).map((e) => {
          const r = journalR(e);
          return (
            <div key={e.id} className="best-row">
              <span dir="ltr">{e.symbol} {e.side} {e.entry} → {e.exit}{r !== null ? ` · ${r.toFixed(2)}R` : ""}</span>
              <span>{e.note}{(e.tags?.length || e.clatsEpisode) ? <small className="toggle-sub" dir="auto">{[...(e.tags ?? []), ...(e.clatsEpisode ? [`CLATS: ${e.clatsEpisode}`] : [])].join(" · ")}</small> : null}</span>
              <button type="button" className="icon-btn" aria-label={t("deleteSelected")}
                onClick={() => { const next = journal.filter((x) => x.id !== e.id); setJournal(next); saveJson("chartedlife.journal", next); }}>
                <Icon name="trash" size={15} /></button>
            </div>
          );
        })}
        <div className="best-row">
          <input value={journalNote} onChange={(e) => setJournalNote(e.target.value)}
            placeholder={t("journalNote")} aria-label={t("journalNote")} />
          <input value={journalTagsDraft} onChange={(e) => setJournalTagsDraft(e.target.value)}
            placeholder={t("journalTags")} aria-label={t("journalTags")} />
          <input value={journalEpisodeDraft} onChange={(e) => setJournalEpisodeDraft(e.target.value)}
            placeholder={t("journalClatsEpisode")} aria-label={t("journalClatsEpisode")} />
          <button type="button" className="option" disabled={!displayCandles.length}
            onClick={() => {
              const px = displayCandles[displayCandles.length - 1]!.close;
              const entry: JournalEntry = {
                id: crypto.randomUUID(), symbol, side: "long",
                entry: px, exit: px, stop: px * 0.99,
                note: journalNote.trim(), time: displayCandles[displayCandles.length - 1]!.time,
                ...(sanitizeJournalTags(journalTagsDraft).length
                  ? { tags: sanitizeJournalTags(journalTagsDraft) } : {}),
                ...(journalEpisodeDraft.trim()
                  ? { clatsEpisode: journalEpisodeDraft.trim().slice(0, 64) } : {}),
              };
              const next = [...journal, entry];
              setJournal(next); saveJson("chartedlife.journal", next);
              setJournalNote(""); setJournalTagsDraft(""); setJournalEpisodeDraft("");
            }}>{t("journalAdd")}</button>
          <button type="button" className="option" disabled={!journal.length}
            onClick={() => downloadText("chartedlife-journal.csv", journalToCsv(journal))}>
            {t("journalExport")}</button>
          <button type="button" className="option" disabled={!journal.length}
            onClick={() => downloadText("chartedlife-journal.json", journalToJson(journal))}>
            {t("journalExportJson")}</button>
        </div>
        {lastExplanation && (<>
          <div className="panel-group-label">{t("alertWhy")}</div>
          <p className="plan-note" dir="ltr">
            {lastExplanation.kind} {lastExplanation.relation} {lastExplanation.threshold}
            {" · actual "}{lastExplanation.actual.toFixed(2)}
            {" · "}{lastExplanation.distancePct.toFixed(2)}%
          </p>
        </>)}
      </div>
    );
  };

  return (
    <div className={`app${wideViewport && dockTab && !focusMode ? " dock-open" : ""}${focusMode ? " focus-mode" : ""}`} dir={languageDir(lang)} lang={lang} style={topStackH ? ({ "--top-stack-h": `${topStackH}px` } as React.CSSProperties) : undefined}>
      <div className="top-stack" ref={topStackRef}>
      <header>
        <button
          className="symbol-btn"
          onClick={() => { setSearchExpanded(true); setSearchOpen(true); window.setTimeout(() => searchRef.current?.focus(), 60); }}
          title={t("searchSymbol")}
        >
          <span className="brand-lockup" dir="ltr"><img className="brand-logo" src="./icon-512.png" alt="" aria-hidden="true" draggable={false} /><span className="brand-mark" aria-hidden="true">ChartedLife</span></span>
          <strong dir="ltr">{activePaneInfo.label}{lowLiqBadge(activePaneInfo)}</strong>
          <span dir="ltr">{splitActive && activePane > 1 ? activePaneInterval : displayIntervalLabel}{splitActive && activePane > 1
            ? (activePaneInfo.pair && tickers[activePaneInfo.pair] ? ` · ${fmtTick(tickers[activePaneInfo.pair]!.price, activePaneInfo.tickSize)}` : "")
            : (last ? ` · ${fmtTick(last.close, info.tickSize)}` : "")}</span>
          {currentTicker && (
            <span dir="ltr" className={`topbar-chg ${currentTicker.changePct >= 0 ? "chg-up" : "chg-down"}`}>
              {currentTicker.changePct >= 0 ? "+" : ""}{currentTicker.changePct.toFixed(2)}%
            </span>
          )}
        </button>
        <div data-search-root className={searchExpanded ? "search-box expanded" : "search-box collapsed"}>
          {!searchExpanded && (
            <button
              className="search-icon-btn"
              aria-label={t("searchSymbol")}
              title={t("searchSymbol")}
              onClick={() => { setSearchExpanded(true); setSearchOpen(true); window.setTimeout(() => searchRef.current?.focus(), 60); }}
            >
              <Icon name="search" />
            </button>
          )}
          <input
            ref={searchRef}
            value={query}
            placeholder={t("searchPlaceholder")}
            aria-label={t("symbolSearch")}
            onFocus={() => { setSearchExpanded(true); setSearchOpen(true); }}
            onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); setSearchError(null); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setPaletteIndex((cur) => movePaletteIndex(cur, searchResults.length, e.key === "ArrowDown" ? 1 : -1));
              }
              if (e.key === "Enter") {
                const pick = searchResults[clampPaletteIndex(paletteIndex, searchResults.length)];
                if (pick) void switchSymbol(pick);
              }
            }}
          />
          {searchExpanded && (
            <button className="search-cancel" aria-label={t("closeSearch")} onClick={closeSearch}><Icon name="close" /></button>
          )}
          {searchOpen && (
            <>
            <button className="panel-backdrop" aria-label={t("closeSearch")} onClick={closeSearch} />
            <div className="search-results" role="listbox">
              <div className="palette-head" aria-hidden="true">
                <span>{t("paletteSymbol")}</span><span>{t("paletteName")}</span>
                <span>{t("paletteVenue")}</span><span className="palette-r">{t("paletteLast")}</span>
                <span className="palette-r">24h %</span><span />
              </div>
              {!query.trim() && recentSymbols.length > 0 && (
                <>
                  <div className="search-note search-popular">{t("recentSearches")}</div>
                  {recentSymbols.map((sym) => {
                    const info2 = symbolInfo(sym, catalogBySymbol.get(sym));
                    const tick = !replay && info2.pair ? tickers[info2.pair] : undefined;
                    return (
                      <div key={`recent-${sym}`} className="search-row">
                        <button className="search-main" onClick={() => void switchSymbol(info2)}>
                          <span><bdi dir="ltr">{info2.label}</bdi>{lowLiqBadge(info2)}</span>
                          {rowSubline(info2, tick)}
                          <span className="palette-cols" aria-hidden="true">
                            <span className="palette-name" title={symbolDisplayName(info2)}>{symbolDisplayName(info2)}</span>
                            <span className="palette-venue" dir="ltr">{paletteVenue(info2.pair, info2.market)}</span>
                            <span className="palette-r" dir="ltr">{tick ? fmtTick(tick.price, info2.tickSize) : "—"}</span>
                            <span className={`palette-r ${tick ? (tick.changePct >= 0 ? "chg-up" : "chg-down") : ""}`} dir="ltr">
                              {tick ? `${tick.changePct >= 0 ? "+" : ""}${tick.changePct.toFixed(2)}%` : "—"}
                            </span>
                          </span>
                        </button>
                        <button className="icon-btn"
                          disabled={!info2.pair}
                          aria-label={watchlist.includes(info2.symbol) ? t("removeFromWatchlist", { label: info2.label }) : t("addToWatchlist", { label: info2.label })}
                          onClick={() => toggleWatchlist(info2.symbol)}>
                          <Icon name={watchlist.includes(info2.symbol) ? "starFilled" : "star"} />
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
              {!query.trim() && <div className="search-note search-popular">{t("popular")}</div>}
              {searchBusy && <div className="search-note">{t("checkingBinance")}</div>}
              {catalogFailed && catalog.length === 0 && <div className="search-note">{t("catalogOffline")}</div>}
              {catalogStale && <div className="search-note" role="status">{t("catalogStale")}</div>}
              {searchError && <div className="search-note search-error" role="alert">{searchError}</div>}
              {query.trim() && searchResults.length > 0 && !searchResults.some((s) => s.verified !== false || validated.has(s.symbol)) && (
                <div className="search-note">{t("noVerifiedMatch")}</div>
              )}
              {(query.trim() ? searchResults : dedupePalettePopular(recentSymbols, searchResults)).map((s, idx) => {
                const tick = !replay && s.pair ? tickers[s.pair] : undefined;
                return (
                  <div key={s.symbol} className={`search-row${idx === clampPaletteIndex(paletteIndex, searchResults.length) ? " palette-sel" : ""}`}
                    onMouseEnter={() => setPaletteIndex(idx)}>
                    <button className={`search-main${s.symbol === symbol ? " current" : ""}`} aria-current={s.symbol === symbol || undefined} onClick={() => void switchSymbol(s)}>
                      <span><bdi dir="ltr">{s.label}</bdi>{s.symbol === symbol ? ` · ${t("current")}` : ""}{lowLiqBadge(s)}</span>
                      {rowSubline(s, tick)}
                      <span className="palette-cols" aria-hidden="true">
                        <span className="palette-name" title={symbolDisplayName(s)}>{symbolDisplayName(s)}</span>
                        <span className="palette-venue" dir="ltr">{paletteVenue(s.pair, s.market)}</span>
                        <span className="palette-r" dir="ltr">{tick ? fmtTick(tick.price, s.tickSize) : "—"}</span>
                        <span className={`palette-r ${tick ? (tick.changePct >= 0 ? "chg-up" : "chg-down") : ""}`} dir="ltr">
                          {tick ? `${tick.changePct >= 0 ? "+" : ""}${tick.changePct.toFixed(2)}%` : "—"}
                        </span>
                      </span>
                    </button>
                    <button
                      className="icon-btn"
                      disabled={!s.pair || (s.verified === false && !validated.has(s.symbol) && !watchlist.includes(s.symbol))}
                      title={!s.pair ? t("feedCannotAdd")
                        : s.verified === false && !validated.has(s.symbol) && !watchlist.includes(s.symbol)
                          ? t("verifyFirst") : undefined}
                      aria-label={watchlist.includes(s.symbol) ? t("removeFromWatchlist", { label: s.label })
                        : s.verified === false && !validated.has(s.symbol)
                          ? t("notVerifiedAdd", { label: s.label })
                          : t("addToWatchlist", { label: s.label })}
                      onClick={() => toggleWatchlist(s.symbol)}
                    >
                      <Icon name={watchlist.includes(s.symbol) ? "starFilled" : "star"} />
                    </button>
                  </div>
                );
              })}
              {searchResults.length === 0 && (
                <div className="search-note">{t("noResults")}</div>
              )}
              <div className="palette-foot" aria-hidden="true">{t("paletteHint")}</div>
            </div>
            </>
          )}
        </div>
        <div className="topbar-controls" data-panel-root>
          <nav className="tf-seg" aria-label={t("timeframe")}>
            {(["1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M"] as const).map((i) => (
              <button key={i} type="button" dir="ltr"
                className={i === activePaneInterval ? "tf-seg-btn active" : "tf-seg-btn"}
                aria-pressed={i === activePaneInterval}
                onClick={() => switchInterval(i)}>{i}</button>
            ))}
            <button type="button" className="tf-seg-btn" aria-haspopup="true"
              aria-expanded={openPanel === "timeframe"}
              onClick={() => togglePanel("timeframe")}>{t("allTimeframes")} ▾</button>
          </nav>
          <button type="button" className="topbar-ghost" aria-haspopup="true"
            aria-expanded={openPanel === "timeframe"} title={t("chartType")}
            onClick={() => togglePanel("timeframe")}>
            {t(chartType === "candles" ? "typeCandles" : chartType === "line" ? "typeLine"
              : chartType === "area" ? "typeArea" : chartType === "bars" ? "typeBars"
              : chartType === "renko" ? "typeRenko" : chartType === "baseline" ? "typeBaseline" : "typeHeikin")}
          </button>
          <button type="button" className="topbar-ghost" aria-haspopup="true"
            aria-expanded={openPanel === "indicators"}
            onClick={() => togglePanel("indicators")}>
            {t("indicators")}
            <span className="topbar-count">{indicators.filter((i) => i.visible).length}</span>
          </button>
          <span className="topbar-spacer" />
          <span className="grid-menu-wrap">
            <button type="button" className={splitOn ? "topbar-ghost active" : "topbar-ghost"}
              aria-haspopup="menu" aria-expanded={gridMenuOpen}
              title={t("gridView")} aria-label={t("gridView")}
              onClick={() => setGridMenuOpen((o) => !o)}>
              <Icon name="layouts" size={16} />
              <span className="topbar-count" dir="ltr">{paneCount}</span>
              <span aria-hidden="true">▾</span>
            </button>
            {gridMenuOpen && (
              <span className="grid-menu" role="menu" aria-label={t("gridView")}>
                {([1, 2, 4, 6] as const).map((count) => (
                  <button key={count} type="button" role="menuitemradio"
                    aria-checked={paneCount === count}
                    className={paneCount === count ? "sort-item active" : "sort-item"}
                    onClick={() => choosePaneCountUser(count)}>
                    {t(count === 1 ? "gridSingle" : count === 2 ? "gridSplit" : count === 4 ? "gridFour" : "gridSix")}
                    {paneCount === count ? " ✓" : ""}
                  </button>
                ))}
                {paneCount > 1 && (
                  <button type="button" role="menuitemcheckbox"
                    aria-checked={syncCrosshair}
                    className={syncCrosshair ? "sort-item active" : "sort-item"}
                    onClick={toggleSyncCrosshair}>
                    {t("syncCrosshair")}{syncCrosshair ? " ✓" : ""}
                  </button>
                )}
              </span>
            )}
          </span>
          {paneCount > 1 && (
            <button type="button"
              className={syncCrosshair ? "topbar-ghost active" : "topbar-ghost"}
              aria-pressed={syncCrosshair} title={t("syncCrosshairNote")}
              aria-label={t("syncCrosshair")}
              onClick={toggleSyncCrosshair}>
              {t("syncCrosshair")}{syncCrosshair ? " ✓" : ""}
            </button>
          )}
          <button type="button" className={alertsOpen || dockTab === "alerts" ? "topbar-ghost active" : "topbar-ghost"}
            aria-expanded={alertsOpen} title={t("freeAlerts")}
            aria-label={t("alertsActiveAria", { n: activeAlertCount })}
            onClick={() => { if (wideViewport) { if (dockTab === "alerts") closeDock(); else openDock("alerts"); } else togglePhonePanel("alerts"); }}>
            <Icon name="bell" size={16} />
            {activeAlertCount > 0 && <span className="topbar-count">{activeAlertCount}</span>}
          </button>
          <button type="button" className={shareOpen ? "topbar-ghost active" : "topbar-ghost"}
            aria-expanded={shareOpen} title={t("shareTitle")} aria-label={t("shareAria")}
            onClick={() => { if (!togglePhonePanel("share")) { setShareOpen((o) => !o); setOpenPanel(null); } }}>
            {t("shareChart")}
          </button>
        </div>
        <button
          className={layoutOpen || dockTab === "layouts" ? "watchlist-btn active layouts-btn" : "watchlist-btn layouts-btn"}
          aria-label={t("layouts")}
          title={t("layouts")}
          aria-expanded={layoutOpen}
          onClick={() => { if (wideViewport) { if (dockTab === "layouts") closeDock(); else openDock("layouts"); } else togglePhonePanel("layouts"); }}
        >
          <Icon name="layouts" size={18} /><span className="watchlist-label">{activeLayout ? activeLayout.name : t("layouts")}</span>
        </button>
        <button
          className="watchlist-btn shortcuts-btn"
          aria-label={t("shortcuts")}
          title={`${t("shortcuts")} (?)`}
          aria-expanded={helpOpen}
          onClick={() => { if (!togglePhonePanel("help")) setHelpOpen((o) => !o); }}
        >
          <span aria-hidden="true">?</span>
        </button>
        <button
          className={watchlistOpen || dockTab === "watch" ? "watchlist-btn active" : "watchlist-btn"}
          aria-label={t("watchlist")}
          onClick={() => { if (wideViewport) { if (dockTab === "watch") closeDock(); else openDock("watch"); } else togglePhonePanel("watchlist"); }}
          aria-expanded={watchlistOpen}
        >
          <Icon name="star" size={18} /><span className="watchlist-label">{t("watchlist")}</span>
        </button>
        <button
          className="profile-btn"
          aria-label={cloudUser ? `${t("profile")} ${cloudUser.email ?? t("signedIn")}` : profile ? `${t("profile")} ${profile}` : t("signIn")}
          aria-expanded={profileOpen}
          onClick={() => { if (!togglePhonePanel("profile")) setProfileOpen(!profileOpen); }}
        >
          {cloudUser ? (cloudUser.email ?? "C").slice(0, 1).toUpperCase() : profile ? profile.slice(0, 1).toUpperCase() : <><Icon name="user" size={18} /><span className="signin-label">{t("signIn")}</span></>}
        </button>
        <div className={`status status-${replay ? "replay" : statusView}`}>
          <span className="dot" /> {replay ? "REPLAY" : t(statusView === "live" ? "statusLive" : statusView === "loading" ? "statusLoading" : statusView === "reconnecting" ? "statusReconnecting" : statusView === "error" ? "statusError" : "statusNotConnected")}
        </div>
      </header>
      {(replay || replayPicking) && last ? (
        <section className="pulse-strip pulse-replay" aria-label={t("replayControls")}>
          <span className="pulse-tag">{t("replayTag")}</span>
          <strong dir="ltr">{fmtTick(last.close, info.tickSize)}</strong>{lowLiqBadge(info)}
          <span className="pulse-live">
            {replay
              ? `${formatBidiDateTime(last.time, locale)} · ${t("replayAlertsPaused")}`
              : t("replayPickHint")}
          </span>
          {pulseFx}
        </section>
      ) : (
      <section className={pulseExpanded ? "pulse-strip expanded" : "pulse-strip collapsed"} aria-label={t("pulse")}>
        <span className="pulse-tag">{t("pulse")}</span>
        <strong dir={last || symbol !== "XAUUSD" ? "ltr" : undefined} className={statusView === "reconnecting" ? "price-stale" : undefined} /* v0.30.4 sustained-only */>{last ? fmtTick(last.close, info.tickSize) : symbol === "XAUUSD" ? t(xauusdPulsePriceKey(statusView, xauusdPersonalAccess)) : "—"}</strong>{lowLiqBadge(info)}
        {currentTicker && <span dir="ltr" className={currentTicker.changePct >= 0 ? "pulse-change chg-up" : "pulse-change chg-down"}>{currentTicker.changePct >= 0 ? "+" : ""}{currentTicker.changePct.toFixed(2)}%</span>}
        <button type="button" className="pulse-toggle" aria-expanded={pulseExpanded} aria-label={t(pulseExpanded ? "pulseCollapse" : "pulseExpand")} onClick={() => setPulseExpanded((v) => !v)}>{pulseExpanded ? "▴" : "▾"}</button>
        <span className="pulse-live">{statusView === "live" ? (symbol === "XAUUSDT" ? t("liveGoldPerp") : symbol === "XAUUSD" ? t("xauusdPersonalLive") : t("liveBinance")) : statusView === "error" && symbol === "XAUUSD" && xauusdPersonalAccess ? t("xauusdError") : statusView === "not-connected" ? (symbol === "XAUUSD" ? t("xauusdSetup") : t("feedNotConnected")) : statusView === "reconnecting" ? t("staleFeed") : t("loading")}</span>
        <span
          className={pulseAvg === null ? "pulse-mood pulse-mood-text" : pulseAvg >= 0 ? "pulse-mood-text chg-up" : "pulse-mood-text chg-down"}
          title={t("avgTitle")}
        >
          {pulseAvg === null ? pulseMood : <>{pulseMood}<span className="pulse-avg"> · {t("watchlistAvg")} <bdi dir="ltr">{pulseAvg >= 0 ? "+" : ""}{pulseAvg.toFixed(2)}% 24h</bdi></span></>}
        </span>
        {sessionLabel && <span className="pulse-session" title={`${t("sessionsToggle")} — ${t("sessionsNote")}`}>{sessionLabel}</span>}
        {nearest && (pulseExpanded || nearestNear) && (
          <span className="pulse-distance" title={`${t("nearestLevel")}${nearest.level.label ? ` · ${nearest.level.label}` : ""}`}>
            <span className="pulse-distance-label">{t("nearestLevel")}{nearest.level.label ? ` · ${nearest.level.label}` : ""}:</span>{" "}
            {nearest.direction === "at"
              ? <span>{t("atLevel")}</span>
              : <bdi dir="ltr">{t("ptsAway", { pts: formatDistance(nearest.absDistance), dir: t(nearest.direction === "above" ? "above" : "below") })}</bdi>}
          </span>
        )}
        {pulseBest && (
          <button className="pulse-chip" aria-label={t("strongestAria", { label: pulseBest.info.label })} title={t("strongestTitle")} onClick={() => void switchSymbol(pulseBest.info)}>
            <small>{t("strongest")}</small>
            <b>{pulseBest.info.label}</b>{lowLiqBadge(pulseBest.info)}
            <span className={pulseBest.ticker!.changePct >= 0 ? "chg-up" : "chg-down"}>{pulseBest.ticker!.changePct >= 0 ? "+" : ""}{pulseBest.ticker!.changePct.toFixed(2)}%</span>
          </button>
        )}
        {pulseWorst && pulseWorst.sym !== pulseBest?.sym && (
          <button className="pulse-chip" aria-label={t("weakestAria", { label: pulseWorst.info.label })} title={t("weakestTitle")} onClick={() => void switchSymbol(pulseWorst.info)}>
            <small>{t("weakest")}</small>
            <b>{pulseWorst.info.label}</b>{lowLiqBadge(pulseWorst.info)}
            <span className={pulseWorst.ticker!.changePct >= 0 ? "chg-up" : "chg-down"}>{pulseWorst.ticker!.changePct >= 0 ? "+" : ""}{pulseWorst.ticker!.changePct.toFixed(2)}%</span>
          </button>
        )}
        {pulseFx}
      </section>
      )}
      {cloudUser && syncStatus === "error" && (
        <button className="sync-error-bar" onClick={retrySync} role="status">
          {t("syncErrorRetry")}
        </button>
      )}
      {firstRunHint && !replay && !selected && !watchlistOpen && !profileOpen && !openPanel && !alertsOpen && !shareOpen && !layoutOpen && !helpOpen && !searchOpen && !askOpen && !dockTab && !screenerOpen && !calendarOpen && !importOpen && !gridMenuOpen && !sortMenuOpen && !installHelpOpen && !legalDoc && (
        <div className="first-run-hint" role="note" aria-label={t("firstRunHint")}>
          <button className="hint-chip" onClick={() => { dismissFirstRunHint(); setOpenPanel("tools"); }}>
            {t("hintDraw")}
          </button>
          <button className="hint-chip" onClick={() => { dismissFirstRunHint(); setProfileOpen(true); }}>
            {t("hintClats")}
          </button>
          <button className="hint-chip" onClick={() => { dismissFirstRunHint(); setProfileOpen(true); }}>
            {t("hintSignIn")}
          </button>
          <button className="icon-btn" aria-label={t("hintDismiss")} onClick={dismissFirstRunHint}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      </div>
      {profileOpen && (
        <div className="profile-panel" role="dialog" aria-label={t("profile")}>
          <button
            className={showClats || askMarks.length > 0 ? "option profile-clats on" : "option profile-clats"}
            data-panel-root
            aria-haspopup="true"
            aria-expanded={openPanel === "clats"}
            onClick={() => { setProfileOpen(false); if (wideViewport) openDock("clats"); else setOpenPanel("clats"); }}
          >
            <span className="profile-clats-name">CLATS <span aria-hidden="true">✦</span></span>
            <span className="premium-badge">{t("clatsPremium")}</span>
            <span className="profile-clats-beta">{t("betaFree")}</span>
            {(showClats || askMarks.length > 0) && <span className="active-dot" aria-hidden="true" />}
          </button>
          <button
            className={showSessions ? "option on" : "option"}
            aria-pressed={showSessions}
            onClick={() => { const next = !showSessions; setShowSessions(next); saveJson("chartedlife.showSessions", next); }}
          >
            {t("sessionsToggle")}{showSessions ? " ✓" : ""}
            <small className="option-sub">{t("sessionsNote")}</small>
          </button>
          <button className="option" data-panel-root onClick={() => { setProfileOpen(false); setOpenPanel("plan"); }}>
            {t("decisionDeskSoon")}
          </button>
          {cloudUser ? (
            <>
              <h3>{cloudUser.email ?? t("signedIn")}</h3>
              <p>{t("signedInBody")}</p>
              {syncMsg && <p role="status">{syncMsg.replace(/\.$/, "")}{syncAt ? ` ${new Date(syncAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}` : ""}</p>}
              <button className="option" onClick={exportMyData}>{t("exportData")}</button>
              <button className="option" onClick={() => { setProfileOpen(false); openImport(false); }}>{t("importData")}</button>
              <button className="option" onClick={exportDrawingsJson}>{t("exportDrawings", { label: info.label })}</button>
              <button className="option" onClick={() => { void signOutCloud(); setProfileOpen(false); }}>{t("signOut")}</button>
              {!confirmDelete ? (
                <button className="danger-link" onClick={() => setConfirmDelete(true)}>{t("deleteCloud")}</button>
              ) : (
                <>
                  <p>{t("deleteCloudBody")}</p>
                  <button className="option danger" onClick={() => void deleteMyCloudData()}>{t("yesDeleteCloud")}</button>
                  <button className="option" onClick={() => setConfirmDelete(false)}>{t("cancel")}</button>
                </>
              )}
            </>
          ) : (
            <>
              <h3>{t("signIn")}</h3>
              <p>{t("signInBody")}</p>
              <button className="option selected" onClick={() => { void signInWithGoogle().then((e) => setAuthMsg(e)); }}>
                {t("continueGoogle")}
              </button>
              <input
                value={authEmail}
                placeholder={t("emailMagic")}
                aria-label={t("emailMagic")}
                type="email"
                onChange={(e) => setAuthEmail(e.target.value)}
              />
              <button className="option" onClick={() => {
                if (!authEmail.trim()) { setAuthMsg(t("enterEmail")); return; }
                void signInWithEmail(authEmail.trim()).then((e) => setAuthMsg(e ?? t("magicSent")));
              }}>
                {t("emailMagicBtn")}
              </button>
              {authMsg && <p role="status">{authMsg}</p>}
              <p>{t("localProfileHint")}</p>
              <input
                value={profileDraft}
                placeholder={t("yourName")}
                aria-label={t("yourName")}
                maxLength={40}
                onChange={(e) => setProfileDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") signInLocal(); }}
              />
              <button className="option" onClick={signInLocal}>{t("saveLocalProfile")}</button>
              {profile && <button className="option" onClick={signOutLocal}>{t("signOutLocal", { name: profile })}</button>}
            </>
          )}
          {!cloudUser && (<>
            <button className="option" onClick={exportMyData}>{t("exportData")}</button>
            <button className="option" onClick={() => { setProfileOpen(false); openImport(false); }}>{t("importData")}</button>
            <button className="option" onClick={exportDrawingsJson}>{t("exportDrawings", { label: info.label })}</button>
          </>)}
          <a className="option beta-feedback-link" href="https://docs.google.com/forms/d/e/1FAIpQLScgv9u2osU2Feco8KGE_eftrNQ2nWiD78P1Qs9sJ8r3DbP2Hg/viewform" target="_blank" rel="noreferrer">
            {t("betaFeedback")}
          </a>
          {installState !== "installed" ? (
            <button className="option install-entry" onClick={runInstall}>{t("installApp")}</button>
          ) : <p className="plan-note">{t("installedApp")}</p>}
          <p className="app-version">{t("appVersion")}</p>
          <div className="lang-row" role="group" aria-label={t("language")}>
            <span>{t("language")}</span>
            <button className={lang === "en" ? "option selected" : "option"} aria-pressed={lang === "en"} onClick={() => chooseLanguage("en")}>English</button>
            <button className={lang === "ar" ? "option selected" : "option"} aria-pressed={lang === "ar"} onClick={() => chooseLanguage("ar")}>العربية</button>
          </div>
          <p>
            <button className="footer-link" onClick={() => openLegal("trust")}>{t("trustTitle")}</button>
            <button className="footer-link" onClick={() => openLegal("privacy")}>{t("privacyPolicy")}</button>
            <button className="footer-link" onClick={() => openLegal("terms")}>{t("termsOfUse")}</button>
          </p>
          <button className="icon-btn drawer-close" aria-label={t("closeProfile")} onClick={() => setProfileOpen(false)}><Icon name="close" /></button>
        </div>
      )}


      {importOpen && (
        <div className="profile-panel import-panel" role="dialog" aria-label={t("importTitle")}>
          <div className="drawer-head">
            <strong>{t("importTitle")}</strong>
            <button className="icon-btn drawer-close" aria-label={t("closePanel")}
              onClick={closeImport}><Icon name="close" size={18} /></button>
          </div>
          <p className="plan-note">{t("importNote")}</p>
          <p className="plan-note">{t("importCatalogNote")}</p>
          <label className="option import-file">
            {t("importFile")}
            <input type="file" accept=".json,.csv,.txt,application/json,text/csv,text/plain"
              aria-label={t("importFile")}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void file.text().then((text) => {
                  setImportText(text);
                  previewImport(text);
                });
              }} />
          </label>
          <textarea className="import-text" dir="ltr" rows={6}
            value={importText}
            placeholder={t("importPastePlaceholder")}
            aria-label={t("importTitle")}
            onChange={(e) => {
              setImportText(e.target.value);
              setImportPreview(null);
              setImportPreviewed(false);
              setImportReplaceArmed(false);
            }} />
          <button className="option selected" disabled={!importText.trim()}
            onClick={() => previewImport(importText)}>
            {t("importPreviewBtn")}
          </button>
          <button className="option import-cancel"
            onClick={closeImport}>
            {t("cancel")}
          </button>
          {importPreviewed && importText.trim()
            && importPreview === null && (
            <p className="plan-note" role="status">{t("importNothing")}</p>
          )}
          {importPreview?.kind === "watchlist" && (() => {
            const split = splitAlreadyWatched(
              importPreview.mapped.map((m) => m.symbol), watchlist);
            return (
            <div className="import-preview" role="status">
              <p>{t("importMapped", { n: importPreview.mapped.length })}</p>
              <p dir="ltr">{importPreview.mapped.map((m) => m.symbol).join(", ")}</p>
              {split.already.length > 0 && (
                <p>{t("importAlreadyWatched",
                  { list: split.already.join(", ") })}</p>
              )}
              {importPreview.unmapped.length > 0 && (
                <p>{t("importUnmapped",
                  { list: importPreview.unmapped.join(", ") })}</p>
              )}
              <button className="option selected"
                disabled={split.fresh.length === 0}
                onClick={() => applyImport("merge")}>
                {t("importApplyWatchlist", { n: split.fresh.length })}
              </button>
            </div>
            );
          })()}
          {importPreview?.kind === "unsupported" && (
            <div className="import-preview" role="status">
              <p>{t("importUnsupported")}</p>
              {importPreview.symbolHints.length > 0 && (
                <p dir="ltr">{t("importUnsupportedHints", { list: importPreview.symbolHints.join(", ") })}</p>
              )}
            </div>
          )}
          {importPreview && importPreview.kind !== "watchlist" && importPreview.kind !== "unsupported" && (
            <div className="import-preview" role="status">
              <p>{t("importDrawingsSummary", {
                n: importPreview.drawingCount,
                s: Object.keys(importPreview.drawingsBySymbol).length,
              })}</p>
              {importPreview.kind === "charts-export" && (
                <p>{t("importLayoutsAlerts", {
                  l: importPreview.layouts.length,
                  a: importPreview.alerts.length,
                  w: importPreview.watchlist.length,
                })}</p>
              )}
              {(() => {
                const conflicts = Object.keys(importPreview.drawingsBySymbol)
                  .filter((sym) => loadDrawings(sym).length > 0);
                return conflicts.length > 0 ? (
                  <p>{t("importExistingNote",
                    { list: conflicts.join(", ") })}</p>
                ) : null;
              })()}
              <button className="option selected"
                onClick={() => applyImport("merge")}>
                {t("importApplyMerge")}
              </button>
              {!importReplaceArmed ? (
                <button className="option"
                  onClick={() => setImportReplaceArmed(true)}>
                  {t("importReplaceDrawings")}
                </button>
              ) : (
                <button className="option danger"
                  onClick={() => applyImport("replace")}>
                  {t("importReplaceConfirm")}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {screenerOpen && (
        <div className="profile-panel screener-drawer" role="dialog" aria-label={t("screener")}>
          <div className="drawer-head">
            <strong>{t("screener")}</strong>
            <button className="icon-btn drawer-close" aria-label={t("close")} onClick={() => setScreenerOpen(false)}><Icon name="close" size={18} /></button>
          </div>
          <ScreenerPanel rows={screenerRows} lang={lang === "ar" ? "ar" : "en"}
            loading={screenerLoading} error={screenerError}
            onRetry={() => void loadScreener()} asOf={screenerAsOf}
            activeSymbol={symbol}
            onOpen={(sym) => { setScreenerOpen(false); void switchSymbol(symbolInfo(sym, catalogBySymbol.get(sym))); }} />
        </div>
      )}

      {calendarOpen && (
        <div className="profile-panel calendar-drawer" role="dialog" aria-label={t("calendarLite")}>
          <div className="drawer-head">
            <strong>{t("calendarLite")}</strong>
            <button className="icon-btn drawer-close" aria-label={t("close")} onClick={() => setCalendarOpen(false)}><Icon name="close" size={18} /></button>
          </div>
          <CalendarPanel lang={lang === "ar" ? "ar" : "en"} />
        </div>
      )}

      {layoutOpen && (
        <div className="profile-panel layout-panel" role="dialog" aria-label={t("layouts")}>
          <div className="drawer-head">
            <strong>{t("layouts")} ({layouts.length}/{MAX_LAYOUTS})</strong>
            <button className="icon-btn drawer-close" aria-label={t("closePanelNamed", { name: t("layouts") })} onClick={() => { if (wideViewport) closeDock(); else setLayoutOpen(false); }}><Icon name="close" size={18} /></button>
          </div>
          <p className="plan-note">{t("layoutsNote")}</p>
          <div className="panel-group-label">{t("gridView")}</div>
          <div className="grid-count-row" role="group" aria-label={t("gridView")}>
            {([1, 2, 4, 6] as const).map((count) => (
              <button key={count} type="button"
                className={paneCount === count ? "option selected" : "option"}
                aria-pressed={paneCount === count}
                onClick={() => choosePaneCountUser(count)}>
                {t(count === 1 ? "gridSingle" : count === 2 ? "gridSplit" : count === 4 ? "gridFour" : "gridSix")}
              </button>
            ))}
          </div>
          {paneCount > 1 && !wideViewport && (
            <p className="plan-note">{t("gridPhoneNote")}</p>
          )}
          {gridPanesAll.slice(1, paneCount).map((pane, i) => (
            <div className="layout-second" key={i + 2}>
              <span>{t("paneChart", { n: i + 2 })}</span>
              <select aria-label={t("paneChart", { n: i + 2 })} value={pane.symbol}
                onChange={(e) => {
                  applyLinked(i + 1, e.target.value);
                  if (i === 0) {
                    setCandles2([]); setStatus2("loading");
                    setSymbol2(e.target.value);
                    saveJson("chartedlife.symbol2", e.target.value);
                  } else {
                    updateExtraPane(i + 1, { symbol: e.target.value });
                  }
                }}>
                {[...new Set([pane.symbol, ...watchlist,
                  ...SYMBOLS.map((x) => x.symbol)])].map((sym) => (
                  <option key={sym} value={sym}>{symbolInfo(sym).label}</option>
                ))}
              </select>
              <select aria-label={t("timeframe")} value={pane.interval}
                onChange={(e) => {
                  if (i === 0) {
                    setCandles2([]); setStatus2("loading");
                    setInterval2(e.target.value as Interval);
                  } else {
                    updateExtraPane(i + 1,
                      { interval: e.target.value as Interval });
                  }
                }}>
                {INTERVALS.map((iv) => <option key={iv} value={iv}>{iv}</option>)}
              </select>
            </div>
          ))}
          {paneCount > 1 && (
            <div className="layout-links">
              <p className="plan-note">{t("linkNote")}</p>
              {gridPanesAll.slice(0, paneCount).map((pane, i) => (
                <label key={i} className="layout-second">
                  <span>{t("paneChart", { n: i + 1 })} · {t("linkGroup")}</span>
                  <select aria-label={`${t("paneChart", { n: i + 1 })} ${t("linkGroup")}`}
                    value={paneLinks[i] ?? "none"}
                    onChange={(e) => setPaneLink(i, validateLinkGroup(e.target.value))}>
                    {LINK_GROUPS.map((g) => (
                      <option key={g} value={g}>{g === "none" ? t("linkNone") : g}</option>
                    ))}
                  </select>
                  <span className={`link-dot link-${paneLinks[i] ?? "none"}`} aria-hidden="true" />
                </label>
              ))}
            </div>
          )}
          {paneCount > 1 && (
            <button
              className={syncCrosshair ? "option on" : "option"}
              aria-pressed={syncCrosshair}
              onClick={toggleSyncCrosshair}
            >
              {t("syncCrosshair")}{syncCrosshair ? " ✓" : ""}
              <small className="option-sub">{t("syncCrosshairNote")}</small>
            </button>
          )}
          <button
            className={drawingsVisible ? "option on" : "option"}
            aria-pressed={drawingsVisible}
            onClick={() => setDrawingsVisible((v) => !v)}
          >
            {t("drawingsVisible")}{drawingsVisible ? " ✓" : ""}
          </button>
          <div className="layout-save">
            <input
              value={layoutNameDraft}
              placeholder={t("layoutName")}
              aria-label={t("layoutName")}
              maxLength={40}
              onChange={(e) => setLayoutNameDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") saveCurrentLayout(); }}
            />
            <button className="option selected" onClick={saveCurrentLayout}>{t("saveLayout")}</button>
          </div>
          {layouts.length === 0 && <p className="plan-note">{t("noLayouts")}</p>}
          <div className="object-list">
            {layouts.map((layout) => (
              <div key={layout.id} className={`object-row${layout.id === activeLayoutId ? " selected" : ""}`}>
                {renameDraft?.id === layout.id ? (
                  <>
                    <input
                      value={renameDraft.name}
                      aria-label={t("renameLayout")}
                      maxLength={40}
                      autoFocus
                      onChange={(e) => setRenameDraft({ id: layout.id, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          updateLayouts(renameLayout(layouts, layout.id, renameDraft.name, Date.now()));
                          setRenameDraft(null);
                        }
                        if (e.key === "Escape") setRenameDraft(null);
                      }}
                    />
                    <button className="icon-btn" aria-label={t("renameLayout")}
                      onClick={() => {
                        updateLayouts(renameLayout(layouts, layout.id, renameDraft.name, Date.now()));
                        setRenameDraft(null);
                      }}>✓</button>
                  </>
                ) : (
                  <>
                    <button className="object-main" aria-label={t("applyLayout", { name: layout.name })}
                      aria-pressed={layout.id === activeLayoutId}
                      onClick={() => applyLayout(layout)}>
                      <span>{layout.name}
                        <small className="toggle-sub">
                          {layout.panes.map((pane) => `${symbolInfo(pane.symbol).label} ${pane.interval}`).join(" + ")}
                        </small>
                      </span>
                    </button>
                    <button className="icon-btn" aria-label={t("renameLayout")}
                      onClick={() => setRenameDraft({ id: layout.id, name: layout.name })}>
                      <Icon name="text" size={16} />
                    </button>
                    <button className="icon-btn" aria-label={t("deleteLayout")}
                      onClick={() => {
                        updateLayouts(deleteLayout(layouts, layout.id));
                        if (activeLayoutId === layout.id) {
                          setActiveLayoutId(null);
                          saveJson("chartedlife.activeLayoutId", null);
                        }
                      }}>
                      <Icon name="trash" size={16} />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {helpOpen && (
        <div className="profile-panel help-panel" role="dialog" aria-label={t("shortcuts")}>
          <div className="drawer-head">
            <strong>{t("shortcuts")}</strong>
            <button className="icon-btn drawer-close" aria-label={t("closePanelNamed", { name: t("shortcuts") })} onClick={() => setHelpOpen(false)}><Icon name="close" size={18} /></button>
          </div>
          <p className="plan-note">{t("shortcutsNote")}</p>
          <dl className="shortcut-list">
            <div><dt><kbd>Ctrl/⌘ K</kbd> <kbd>/</kbd></dt><dd>{t("scSearch")}</dd></div>
            <div><dt><kbd>1–9</kbd></dt><dd>{t("scInterval")}</dd></div>
            <div><dt><kbd>C T H V R E A F X L S</kbd></dt><dd>{t("scTool")}</dd></div>
            <div><dt><kbd>Delete</kbd></dt><dd>{t("scDelete")}</dd></div>
            <div><dt><kbd>Ctrl/⌘ Z</kbd></dt><dd>{t("scUndo")}</dd></div>
            <div><dt><kbd>Ctrl/⌘ D</kbd></dt><dd>{t("scDuplicate")}</dd></div>
            <div><dt><kbd>Shift+F</kbd></dt><dd>{t("scFocus")}</dd></div>
            <div><dt><kbd>Esc</kbd></dt><dd>{t("scEscape")}</dd></div>
            <div><dt><kbd>?</kbd></dt><dd>{t("scHelp")}</dd></div>
          </dl>
        </div>
      )}
      {openPanel && (
        <button className="panel-backdrop" aria-label={t("closePanel")} onClick={() => setOpenPanel(null)} />
      )}
      <div className="control-bar" data-panel-root>
        <button
          className="pill"
          onClick={() => togglePanel("timeframe")}
          aria-expanded={openPanel === "timeframe"}
          aria-haspopup="true"
        >
          {displayIntervalLabel}<span className="chev"><Icon name="chevron" size={16} /></span>
        </button>
        <button
          className="pill"
          onClick={() => togglePanel("indicators")}
          aria-expanded={openPanel === "indicators"}
          aria-haspopup="true"
        >
          {t("indicators")}{indicators.some((i) => i.visible) && <span className="active-dot" />}
        </button>

        {openPanel === "timeframe" && (
          <div className="panel panel-timeframe" role="menu" aria-label={t("timeframe")}>
            <div className="panel-head"><h3>{t("timeframe")}</h3><button className="panel-close" aria-label={t("closePanelNamed", { name: t("timeframe") })} onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
            {favourites.intervals.length > 0 && (
              <>
                <div className="panel-group-label">{t("favourites")}</div>
                <div className="panel-grid">
                  {favourites.intervals.map((i) => (
                    <button key={i} className={i === activePaneInterval ? "option selected" : "option"}
                      onClick={() => switchInterval(i)}>
                      ★ {i}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="panel-grid">
              {INTERVALS.map((i) => (
                <span key={i} className="fav-cell">
                  <button
                    className={i === activePaneInterval ? "option selected" : "option"}
                    onClick={() => switchInterval(i)}
                  >
                    {i}
                  </button>
                  <button
                    className="fav-star"
                    aria-pressed={favourites.intervals.includes(i)}
                    aria-label={t(favourites.intervals.includes(i) ? "removeFavourite" : "addFavourite", { name: i })}
                    onClick={() => updateFavourites((f) => ({ ...f, intervals: toggleFavourite(f.intervals, i) }))}
                  >
                    <Icon name={favourites.intervals.includes(i) ? "starFilled" : "star"} size={18} />
                  </button>
                </span>
              ))}
            </div>
            <div className="panel-group-label">{t("chartType")}</div>
            <div className="panel-grid">
              {([
                ["candles", "typeCandles"], ["line", "typeLine"], ["area", "typeArea"],
                ["bars", "typeBars"], ["heikin", "typeHeikin"],
                ["renko", "typeRenko"], ["baseline", "typeBaseline"],
              ] as const).map(([id, label]) => (
                <button key={id} className={chartType === id ? "option selected" : "option"}
                  aria-pressed={chartType === id}
                  onClick={() => { chooseChartType(id); setOpenPanel(null); }}>
                  {t(label)}
                </button>
              ))}
            </div>
            {chartType === "renko" && (<>
              <p className="plan-note">{t("renkoNote")}</p>
              <div className="best-row" role="group" aria-label={t("renkoBrick")}>
                {[0.1, 0.25, 0.5, 1].map((pct) => (
                  <button key={pct} type="button" aria-pressed={renkoBrickPct === pct}
                    className={renkoBrickPct === pct ? "option selected" : "option"}
                    onClick={() => { setRenkoBrickPct(pct); saveJson("chartedlife.renkoBrickPct", pct); }}>
                    {pct}%
                  </button>
                ))}
              </div>
            </>)}
            <div className="panel-group-label">{t("customInterval")}</div>
            <div className="best-row">
              <input value={customDraft} onChange={(e) => setCustomDraft(e.target.value)}
                placeholder="90m" dir="ltr" aria-label={t("customInterval")} />
              <button type="button" className="option" onClick={() => {
                const parsed = parseCustomInterval(customDraft);
                if (!parsed) { showNotice(t("customIntervalBad")); return; }
                setCustomInterval(parsed);
                setInterval(parsed.base);
                setOpenPanel(null);
              }}>{t("customIntervalApply")}</button>
              {customInterval && (
                <button type="button" className="option" onClick={() => { setCustomInterval(null); setOpenPanel(null); }}>
                  {t("customIntervalRemove")}</button>
              )}
            </div>
            <p className="plan-note">{customInterval
              ? t("customIntervalActive", { label: customInterval.label, base: customInterval.base, factor: customInterval.factor })
              : t("customIntervalHint")}</p>
          <div className="goto-date-row">
            <label>{t("goToDate")}
              <input type="date" dir="ltr" value={goDate}
                aria-label={t("goToDate")}
                onChange={(e) => setGoDate(e.target.value)} />
            </label>
            <button type="button" className="option" disabled={!goDate}
              onClick={() => {
                const ms = Date.parse(`${goDate}T12:00:00Z`);
                if (Number.isFinite(ms)) {
                  setRangeSignal((prev) => ({ dateMs: ms, nonce: prev.nonce + 1 }));
                  setOpenPanel(null);
                }
              }}>{t("go")}</button>
          </div>
          </div>
        )}

        {openPanel === "indicators" && (
          <div className="panel panel-indicators" role="menu" aria-label={t("indicators")}>
            <div className="panel-head"><h3>{t("indicators")}</h3><button className="panel-close" aria-label={t("closePanelNamed", { name: t("indicators") })} onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
            <span className="ind-search-wrap">
              <input
                className="ind-search" type="search" value={indicatorQuery}
                placeholder={t("searchIndicators")} aria-label={t("searchIndicators")}
                onChange={(e) => setIndicatorQuery(e.target.value)}
              />
              {indicatorQuery && (
                <button type="button" className="ind-search-clear"
                  aria-label={t("clearSearch")} title={t("clearSearch")}
                  onClick={() => setIndicatorQuery("")}>
                  <Icon name="close" size={14} />
                </button>
              )}
            </span>
            <div className="ind-catalog">
              {[...searchIndicatorCatalog(indicatorQuery)]
                .sort((a, b) => Number(favourites.indicators.includes(b.kind)) - Number(favourites.indicators.includes(a.kind)))
                .map((entry) => (
                <div key={entry.kind} className="ind-catalog-row">
                  <button type="button" className="ind-catalog-main"
                    aria-label={t("addIndicator", { name: indicatorName(entry.kind, entry.name) })}
                    onClick={() => {
                      let next = addIndicatorInstance(indicators, entry.kind, crypto.randomUUID());
                      if (next.length === indicators.length) { showNotice(t("indicatorLimit")); return; }
                      if (entry.kind === "avwap") {
                        const anchor = candles[Math.max(0, candles.length - 100)]?.time;
                        const added = next[next.length - 1]!;
                        next = anchor ? patchIndicatorInstance(next, added.id, { params: { anchor } }) : next;
                      }
                      updateIndicators(() => next);
                    }}>
                    <span>{indicatorName(entry.kind, entry.name)}<small className="toggle-sub">{t(
                      entry.kind === "ema" ? "emaSub" : entry.kind === "sma" ? "smaSub"
                      : entry.kind === "bollinger" ? "bollingerSub" : entry.kind === "vwap" ? "vwapSub"
                      : entry.kind === "rsi" ? "rsiSub" : entry.kind === "atr" ? "atrSub"
                      : entry.kind === "stochastic" ? "stochasticSub" : entry.kind === "adx" ? "adxSub"
                      : entry.kind === "ichimoku" ? "ichimokuSub"
                      : entry.kind === "supertrend" ? "supertrendSub"
                      : entry.kind === "cci" ? "cciSub"
                      : entry.kind === "williams" ? "williamsSub"
                      : entry.kind === "obv" ? "obvSub"
                      : entry.kind === "avwap" ? "avwapSub"
                      : entry.kind === "vrvp" ? "vrvpSub"
                      : entry.kind === "vwapbands" ? "vwapBandsSub"
                      : entry.kind === "rsidiv" ? "rsiDivSub"
                      : entry.kind === "smc" ? "smcSub"
                      : entry.kind === "formula" ? "formulaSub"
                      : "macdSub")}</small></span>
                    <Icon name="plus" size={18} />
                  </button>
                  <button type="button" className="fav-star"
                    aria-pressed={favourites.indicators.includes(entry.kind)}
                    aria-label={t(favourites.indicators.includes(entry.kind) ? "removeFavourite" : "addFavourite", { name: indicatorName(entry.kind, entry.name) })}
                    onClick={() => updateFavourites((f) => ({ ...f, indicators: toggleFavourite(f.indicators, entry.kind) }))}>
                    <Icon name={favourites.indicators.includes(entry.kind) ? "starFilled" : "star"} size={16} />
                  </button>
                </div>
              ))}
              {searchIndicatorCatalog(indicatorQuery).length === 0 && (
                <p className="plan-note">{t("noIndicatorMatch")}</p>
              )}
            </div>
            <div className="panel-group-label">{t("onChart")}</div>
            {indicators.length === 0 && <p className="plan-note">{t("noIndicatorsOnChart")}</p>}
            {indicators.map((inst) => (
              <div className="ind-row" key={inst.id}>
                <span className="ind-instance-name">
                  <span className="style-dot" style={{ background: inst.color }} />
                  <bdi dir="ltr">{indicatorInstanceLabel(inst)}</bdi>
                </span>
                <button type="button" className={inst.visible ? "icon-btn" : "icon-btn ind-hidden"}
                  aria-label={`${inst.visible ? t("hide") : t("show")} ${indicatorInstanceLabel(inst)}`}
                  aria-pressed={inst.visible}
                  onClick={() => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id, { visible: !inst.visible }))}>
                  <Icon name="eye" size={18} />
                </button>
                <button type="button" className={indSettingsOpen === inst.id ? "icon-btn on" : "icon-btn"}
                  aria-label={`${t("indSettings")} ${indicatorInstanceLabel(inst)}`}
                  aria-expanded={indSettingsOpen === inst.id}
                  onClick={() => setIndSettingsOpen((o) => (o === inst.id ? null : inst.id))}>
                  <Icon name="settings" size={18} />
                </button>
                <button type="button" className="icon-btn"
                  aria-label={t("removeIndicator", { name: indicatorInstanceLabel(inst) })}
                  onClick={() => updateIndicators((prev) => removeIndicatorInstance(prev, inst.id))}>
                  <Icon name="trash" size={18} />
                </button>
                {indSettingsOpen === inst.id && (
                <div className="ind-settings" ref={(el) => {
                  // v0.23.1: settings opened below the panel fold on
                  // desktop — scroll them into view on open.
                  el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
                }}>
                {(inst.kind === "ema" || inst.kind === "sma" || inst.kind === "bollinger" ||
                  inst.kind === "rsi" || inst.kind === "atr" || inst.kind === "stochastic" ||
                  inst.kind === "adx" || inst.kind === "cci" || inst.kind === "williams" ||
                  inst.kind === "supertrend" || inst.kind === "rsidiv" || inst.kind === "smc") && (
                  <label>{t("period")}<input type="number" min={1} max={inst.kind === "ema" || inst.kind === "sma" ? 500 : 100} inputMode="numeric" dir="ltr"
                    aria-label={`${indicatorInstanceLabel(inst)} ${t("period")}`}
                    value={inst.params.period ?? 14}
                    onChange={(e) => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id, { params: { period: Number(e.target.value) } }))} /></label>
                )}
                {(inst.kind === "bollinger" || inst.kind === "supertrend" || inst.kind === "vwapbands") && (
                  <label>{t("mult")}<input type="number" min={0.1} max={5} step={0.1} inputMode="decimal" dir="ltr"
                    aria-label={`${indicatorInstanceLabel(inst)} ${t("mult")}`}
                    value={inst.params.mult ?? 2}
                    onChange={(e) => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id, { params: { mult: Number(e.target.value) } }))} /></label>
                )}
                {inst.kind === "stochastic" && (
                  <label>{t("smooth")}<input type="number" min={1} max={20} inputMode="numeric" dir="ltr"
                    aria-label={`${indicatorInstanceLabel(inst)} ${t("smooth")}`}
                    value={inst.params.smooth ?? 3}
                    onChange={(e) => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id, { params: { smooth: Number(e.target.value) } }))} /></label>
                )}
                {(inst.kind === "macd" || inst.kind === "ichimoku") && (<>
                  <label>{t("fast")}<input type="number" min={1} max={100} inputMode="numeric" dir="ltr" aria-label="MACD fast period"
                    value={inst.params.fast ?? 12}
                    onChange={(e) => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id, { params: { fast: Number(e.target.value) } }))} /></label>
                  <label>{t("slow")}<input type="number" min={2} max={200} inputMode="numeric" dir="ltr" aria-label="MACD slow period"
                    value={inst.params.slow ?? 26}
                    onChange={(e) => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id, { params: { slow: Number(e.target.value) } }))} /></label>
                  <label>{inst.kind === "ichimoku" ? t("senkouB") : t("signal")}<input type="number" min={1} max={300} inputMode="numeric" dir="ltr" aria-label={inst.kind === "ichimoku" ? "Senkou B period" : "MACD signal period"}
                    value={inst.params.signal ?? (inst.kind === "ichimoku" ? 52 : 9)}
                    onChange={(e) => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id, { params: { signal: Number(e.target.value) } }))} /></label>
                </>)}
                {(inst.kind === "ema" || inst.kind === "sma" || inst.kind === "bollinger" ||
                  inst.kind === "rsi" || inst.kind === "macd") && (
                  <label>{t("indSource")}
                    <select dir="ltr" aria-label={`${indicatorInstanceLabel(inst)} ${t("indSource")}`}
                      value={inst.params.source ?? "close"}
                      onChange={(e) => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id,
                        { params: { source: e.target.value as IndicatorSource } }))}>
                      {INDICATOR_SOURCES.map((src) => (
                        <option key={src} value={src}>
                          {t(src === "close" ? "srcClose" : src === "open" ? "srcOpen"
                            : src === "high" ? "srcHigh" : src === "low" ? "srcLow"
                            : src === "hl2" ? "srcHl2" : "srcHlc3")}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {inst.kind === "formula" && (
                  <label className="formula-field">{t("formulaExpression")}
                    <textarea className="formula-input" dir="ltr" rows={3}
                      value={inst.params.expression ?? ""}
                      aria-label={t("formulaExpression")}
                      onChange={(e) => updateIndicators((prev) => patchIndicatorInstance(prev, inst.id,
                        { params: { expression: e.target.value } }))} />
                    <small className="toggle-sub">{t("formulaHint")}</small>
                  </label>
                )}
                <button type="button" className="mini-btn"
                  onClick={() => updateIndicators((prev) => resetIndicatorParams(prev, inst.id))}>
                  {t("indReset")}
                </button>
                </div>
                )}
              </div>
            ))}
            <div className="panel-group-label">{t("formulaLibrary")} ({savedFormulas.length})</div>
            {savedFormulas.length === 0 && <p className="plan-note">{t("formulaLibraryEmpty")}</p>}
            {savedFormulas.map((f) => (
              <div key={f.id} className="best-row formula-library-row">
                <span><bdi dir="auto">{f.name}</bdi>
                  <small className="toggle-sub" dir="ltr">{f.expression}</small></span>
                <button type="button" className="option" onClick={() => {
                  let next = addIndicatorInstance(indicators, "formula", crypto.randomUUID());
                  if (next.length === indicators.length) { showNotice(t("indicatorLimit")); return; }
                  const added = next[next.length - 1]!;
                  next = patchIndicatorInstance(next, added.id, { params: { expression: f.expression } });
                  updateIndicators(() => next);
                }}>{t("formulaApply")}</button>
                <button type="button" className="icon-btn"
                  aria-label={t("formulaDelete", { name: f.name })}
                  onClick={() => updateSavedFormulas(deleteSavedFormula(savedFormulas, f.id))}>
                  <Icon name="trash" size={15} /></button>
              </div>
            ))}
            <div className="best-row">
              <input value={formulaNameDraft} maxLength={48}
                onChange={(e) => setFormulaNameDraft(e.target.value)}
                placeholder={t("formulaName")} aria-label={t("formulaName")} />
            </div>
            <label className="formula-field">{t("formulaExpression")}
              <textarea className="formula-input" dir="ltr" rows={2}
                value={formulaExprDraft} aria-label={t("formulaExpression")}
                onChange={(e) => setFormulaExprDraft(e.target.value)} />
              <small className="toggle-sub">{t("formulaHint")}</small>
            </label>
            <button type="button" className="option" onClick={() => {
              const next = upsertSavedFormula(savedFormulas, formulaNameDraft,
                formulaExprDraft, crypto.randomUUID(), Date.now());
              if (!next) { showNotice(t("formulaLibraryFull")); return; }
              updateSavedFormulas(next); setFormulaNameDraft("");
              showNotice(t("formulaSaved"));
            }}>{t("formulaSave")}</button>
          </div>
        )}

        {openPanel === "clats" && (
          <div className="panel panel-clats" role="menu" aria-label="CLATS">
            <div className="panel-head"><h3>CLATS <span aria-hidden="true">✦</span></h3><button className="panel-close" aria-label={t("closePanelNamed", { name: "CLATS" })} onClick={() => { if (wideViewport) closeDock(); else setOpenPanel(null); }}><Icon name="close" size={18} /></button></div>
            <p className="plan-note"><span className="premium-badge">{t("clatsPremium")}</span> {t("betaFree")} — {t("clatsPanelSub")}</p>
            <p className="plan-note">{t("clatsLegendExplain")}</p>
            {(clatsStatus.offscreen > 0 || clatsStatus.hidden > 0) && (
              <p className="plan-note">{t("clatsCounts", { off: clatsStatus.offscreen, hidden: clatsStatus.hidden })}</p>
            )}
            <div className="toggle-row" onClick={toggleClats}>
              <span>
                {t("clatsMarks")}{!showClats && askMarks.length > 0 ? ` ${t("askMarksShowing")}` : ""}
                <small className="toggle-sub">{t("clatsMarksSub")}</small>
              </span>
              <button
                className={showClats || askMarks.length > 0 ? "toggle on" : "toggle"}
                aria-label={t("toggleClatsMarks")}
                aria-pressed={showClats || askMarks.length > 0}
              />
            </div>
            <button type="button" className="option selected" onClick={() => {
              if (replay) { showNotice(t("askOffReplay")); return; }
              setOpenPanel(null); setAskOpen(true); setAskMinimized(false);
            }}>
              {t("askClats")}
            </button>
          </div>
        )}

        {openPanel === "plan" && (
          <div className="panel panel-plan" role="menu" aria-label={t("decisionDesk")}>
            <div className="panel-head"><h3>{t("decisionDesk")}</h3><button className="panel-close" aria-label={t("closePanelNamed", { name: t("decisionDesk") })} onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
            <p className="plan-note">{t("planNote1")}</p>
            <p className="plan-note">{t("planNote2")}</p>
          </div>
        )}
      </div>

      <div className="symbol-line">
        <strong dir="ltr">{info.label}</strong> · <bdi dir="ltr">{displayIntervalLabel}</bdi>
        {last && <> · {replay ? t("replayWord") : t("last")} <bdi dir="ltr">{fmtTick(last.close, info.tickSize)}</bdi></>}
        <span className="note">{symbolNote(info)}</span>{lowLiqBadge(info)}
        {backfilling && <span className="note" role="status">{t("loadingOlder")}</span>}
        {gaps.length > 0 && (
          <span className="gap-note" role="status">
            ⚠ {t("dataGap", { n: gaps.length })}
          </span>
        )}
        {clats && (
          <span className="clats-note" role="status">
            CLATS: {clats.notes.length > 0 && clats.marks.length === 0
              ? clats.notes[0]
              : t("clatsStructure", { structure: clats.structure, n: clats.marks.length })}
          </span>
        )}
        {!watchlist.includes(symbol) && (
          <button className="mini-btn"
            disabled={needsValidation(info, validated)}
            title={needsValidation(info, validated) ? t("noteNotVerified") : undefined}
            aria-label={needsValidation(info, validated)
              ? t("notVerifiedAdd", { label: info.label }) : undefined}
            onClick={() => toggleWatchlist(symbol)}>{t("addWatchlistBtn")}</button>
        )}
      </div>

      {gaps.length > 0 && (
        <div className="status-line" role="status">
          {t("dataGapLong", { n: gaps.length })}
        </div>
      )}
      <div className="content">
        <div className={splitActive
          ? `chart-split split-on${gridVisible === 4 ? " grid-4" : gridVisible === 6 ? ` grid-6 grid-${gridOrientation(6, window.innerWidth, window.innerHeight).label}` : ""}`
          : "chart-split"}>
        <main
          onPointerDownCapture={(e) => {
            if (splitActive) setActivePane(1);
            // Panel open: first tap outside a panel root only closes
            // it — never also pans/draws on the chart underneath.
            if (openPanel && !(e.target as HTMLElement).closest("[data-panel-root]")) {
              e.stopPropagation();
              setOpenPanel(null);
            }
          }}
          className={`${replay ? "replay-active " : ""}${splitActive ? `pane pane-primary${activePane === 1 ? " pane-active" : ""}` : ""}` || undefined}
          style={replay && replayReserve > 0
            ? ({ "--replay-reserve": `${replayReserve}px` } as React.CSSProperties)
            : undefined}
        >
          {splitActive && (
            <div className={`split-pane-head pane-head-primary${activePane === 1 ? " pane-head-active" : ""}`}>
              <strong dir="ltr">{info.label}</strong>
              <span dir="ltr">{displayIntervalLabel}</span>
              <span className={`status status-${status}`}><span className="dot" /> {t(status === "live" ? "statusLive" : status === "loading" ? "statusLoading" : status === "reconnecting" ? "statusReconnecting" : status === "error" ? "statusError" : "statusNotConnected")}</span>
            </div>
          )}
          {info.pair || (symbol === "XAUUSD" && xauusdPersonalAccess && status !== "error") ? (
            <ChartCanvas
              lang={lang}
              key={`${symbol}-${interval}`}
              candles={displayCandles}
              interval={interval}
              tool={tool}
              onToolChange={setTool}
              drawings={drawingsVisible ? drawings : []}
              onDrawingsChange={updateDrawings}
              selectedId={selectedId}
              selectedIds={selectedIds}
              multiSelectActive={multiSelect}
              onSelectMany={(ids) => { setSelectedIds(ids); setSelectedId(ids[ids.length - 1] ?? null); setMultiSelect(ids.length > 0); }}
              magnet={magnet}
              onSelect={handleSelect}
              indicators={indicators}
              style={style}
              overlay={overlay}
              feedStatus={replayPicking ? "replay-picking" : status}
              replayMode={replay !== null}
              bottomInsetPx={replayInset}
              replayPicking={replayPicking}
              onPickCandle={(idx) => enterReplay(idx)}
              scaleResetSignal={scaleReset}
              onSelectedBounds={setSelectedBounds}
              onDraggingChange={setDraggingDrawing}
              chartType={chartType}
              showSessions={showSessions}
              priceDecimals={tickSizeDecimals(info.tickSize)}
              onVisibleStartChange={onVisibleStartChange}
              onClatsStatus={handleClatsStatus}
              onHoverCandle={(c) => setHoverState((prev) =>
                keyedDataWindowNext(prev, hoverKey, c, "hover",
                  typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches))}
              onTapCandle={(c) => setHoverState((prev) =>
                keyedDataWindowNext(prev, hoverKey, c, "tap", true))}
              onAddAlertAtPrice={(price) =>
                createLevelAlert(price, t("alertFromChart"))}
              onSnapshot={() => { setShareOpen(true); setOpenPanel(null); }}
              symbol={symbol}
              compareCandles={compareSymbol
                ? (customInterval && customInterval.base === interval
                  ? aggregateCandles(compareCandles, customInterval.factor) : compareCandles) : []}
              mainLabel={info.label}
              customIntervalMs={customInterval && customInterval.base === interval ? customInterval.ms : undefined}
              renkoBrickPct={renkoBrickPct}
              compareMode={compareMode}
              compareLabel={compareSymbol ? symbolInfo(compareSymbol, catalogBySymbol.get(compareSymbol)).label : ""}
              rangeSignal={rangeSignal}
              alerts={alerts}
              onAlertLineClick={() => {
                if (wideViewport) openDock("alerts");
                else { setAlertsOpen(true); setOpenPanel(null); }
              }}
              syncCrosshairTime={crosshairSync.source === 0
                ? null : crosshairTimes[0] ?? null}
              onCrosshairTime={(time) => reportCrosshair(0, time)}
            />
          ) : (
            <div className="empty">
              <h2>{info.symbol === "XAUUSD" ? t(xauusdPersonalAccess ? "xauusdError" : "xauusdSetup") : t("feedNotConnectedYet", { label: info.label })}</h2>
<p>{info.symbol === "XAUUSD" ? t(xauusdPersonalAccess ? "xauusdErrorBody" : "xauusdSetupBody") : t("noFakeData")}</p>
              {info.symbol === "XAUUSD" && xauusdPersonalAccess && error && (
                <p><code dir="ltr">{error}</code></p>
              )}
            </div>
          )}
          {overlay.length > 0 && (() => {
            const labels = overlay.map((d) => d.text ?? "");
            const hasRS = labels.some((t) => /^[RS] /.test(t) || t.includes("zone"));
            const hasTrend = overlay.some((d) => d.kind === "trendline" || d.kind === "channel");
            const text = hasRS ? t("legendRS") : hasTrend ? t("legendTrend") : t("legendMarks");
            if (legendSeen) return null;
            return (
              <div className="clats-legend" aria-label={t("clatsLegend")}>
                <span>{text}</span>
                <button aria-label={t("dismissLegend")} onClick={dismissLegend}><Icon name="close" size={18} /></button>
              </div>
            );
          })()}
          {selected && tool === "cursor" && !askOpen && !openPanel && (
            <DrawingToolbar
              lang={lang}
              drawing={selected}
              dragging={draggingDrawing}
              colors={COLORS}
              onPatch={patchSelected}
              onClone={cloneSelected}
              onDelete={deleteSelected}
              alertHereLabel={selectedAlert
                ? t("alertMeHerePrice", { price: formatAlertPrice(selectedAlert.price) }) : undefined}
              alertHereNote={selectedAlert?.note}
              onAlertHere={selectedAlert ? () => {
                if ("trendline" in selectedAlert && selectedAlert.trendline) createTrendlineAlert(selected);
                else createLevelAlert(selectedAlert.price, selected.text || t("alertFromDrawing"));
              } : undefined}
            />
          )}
          {multiSelect && selectedIds.length >= 1 && (
            <div className="multi-select-bar" role="status">
              <span>{t("selectedCount", { n: selectedIds.length })}</span>
              <button type="button" className="option" onClick={deleteSelectedMany}>
                {t("deleteSelectedMany", { n: selectedIds.length })}
              </button>
              <button type="button" className="option"
                onClick={() => { setSelectedIds([]); setSelectedId(null); setMultiSelect(false); }}>
                {t("clearSelection")}
              </button>
            </div>
          )}
          <div className="toast-stack">
          {undo && (
            <div className="undo-toast" role="status">
              <span>{undo.label}</span>
              <button onClick={() => {
                window.clearTimeout(undoTimer.current);
                updateDrawings(undo.drawings);
                setSelectedId(undo.selectedId);
                setUndo(null);
              }}>{t("undo")}</button>
              <button aria-label={t("dismiss")} onClick={() => setUndo(null)}><Icon name="close" size={18} /></button>
            </div>
          )}
          {notice && !undo && (
            <div className="undo-toast" role="status">
              <span>{notice}</span>
              <button aria-label={t("dismiss")} onClick={() => setNotice(null)}><Icon name="close" size={18} /></button>
            </div>
          )}
          {watchUndo && (
            <div className="undo-toast" role="status">
              <span>{t("removedWatchlist", { label: symbolInfo(watchUndo.sym).label })}</span>
              <button onClick={() => {
                setWatchlists((prev) => insertSymbolInList(
                  prev, watchUndo.listId, watchUndo.sym, watchUndo.index));
                setWatchUndo(null);
              }}>{t("undo")}</button>
              <button aria-label={t("dismiss")} onClick={() => setWatchUndo(null)}><Icon name="close" size={16} /></button>
            </div>
          )}
          {alertUndo && (
            <div className="undo-toast" role="status">
              <span>{t("alertDeleted")}</span>
              <button onClick={() => { setAlerts((prev) => [alertUndo, ...prev]); setAlertUndo(null); }}>{t("undo")}</button>
              <button aria-label={t("dismiss")} onClick={() => setAlertUndo(null)}><Icon name="close" size={16} /></button>
            </div>
          )}
          {alertCreated && (
            <div className="undo-toast" role="status">
              <span>{alertCreated.label}</span>
              <button onClick={() => {
                window.clearTimeout(alertCreatedTimer.current);
                alertPrevPrices.current.delete(alertCreated.id);
                setAlerts((prev) => prev.filter((a) => a.id !== alertCreated.id));
                setAlertCreated(null);
              }}>{t("undo")}</button>
              <button aria-label={t("dismiss")} onClick={() => setAlertCreated(null)}><Icon name="close" size={16} /></button>
            </div>
          )}
          {alertToast && (
            <div className="undo-toast alert-toast" role="alert">
              <span>{alertToast}</span>
              <button onClick={() => { setAlertToast(null); setAlertsOpen(true); }}>{t("view")}</button>
              <button aria-label={t("dismissAlert")} onClick={() => setAlertToast(null)}><Icon name="close" size={18} /></button>
            </div>
          )}
          </div>
          {askOpen && (
            <AskPanel
              lang={lang}
              messages={askMessages}
              busy={askBusy}
              marksShown={askMarks.length}
              meta={askMeta}
              onAsk={(t) => { void ask(t); }}
              onClear={clearAsk}
              minimized={askMinimized}
              onExpand={() => setAskMinimized(false)}
              onCollapse={() => setAskMinimized(true)}
              onClose={() => { setAskOpen(false); setAskMinimized(false); }}
            />
          )}
          {selectedMark && !draggingDrawing && !dismissedMarks.has(selectedId ?? "") && (
            <div className="clats-card" role="dialog" aria-label={t("whyClats")}>
              <div className="clats-card-head">
                <strong>{selectedMark.label}</strong>
                <span className={`clats-status clats-${selectedMark.status}`}>{selectedMark.status}</span>
              </div>
              <p>{selectedMark.reason}</p>
              <p className="clats-disclaimer">{t("clatsDisclaimer")}</p>
              <div className="clats-card-actions">
                {markAlert && (
                  <button className="option" onClick={() => {
                    createLevelAlert(markAlert.price, `${selectedMark.label} · ${t("alertFromZone")}`);
                  }}>{t("alertMeHerePrice", { price: formatAlertPrice(markAlert.price) })}</button>
                )}
                <button className="option" onClick={copyMark}>{t("copyDrawings")}</button>
                <button className="option" onClick={dismissMark}>{t("close")}</button>
              </div>
              <p className="clats-disclaimer">{markAlert?.note ?? t("alertMeHereNote")}</p>
            </div>
          )}
          <div className="tool-rail" data-panel-root aria-label={t("drawingRail")}>
            <button
              className={tool === "cursor" ? "rail-btn on" : "rail-btn"}
              onClick={() => chooseTool("cursor")}
              aria-label={t("cursorCancel")}
              aria-pressed={tool === "cursor"}
              title={`${t("toolCursor")} (C)`} data-tip={`${t("toolCursor")} · C`}
            >
              <Icon name="cursor" />
            </button>
            <button
              className={openPanel === "tools" ? "rail-btn on" : "rail-btn"}
              onClick={() => togglePanel("tools")}
              aria-expanded={openPanel === "tools"}
              aria-haspopup="true"
              aria-label={t("drawingToolsCurrent", { label: currentToolLabel })}
              title={currentToolLabel} data-tip={currentToolLabel}
            >
              <Icon name="tools" />
              {tool !== "cursor" && tool !== "fib" && tool !== "hline" && tool !== "text" && <span className="rail-dot" aria-hidden="true" />}
            </button>
            <button
              className={tool === "fib" ? "rail-btn on" : "rail-btn"}
              onClick={() => chooseTool("fib")}
              aria-label={t(finePointer ? "clickAgainDeselect" : "tapAgainDeselect", { label: t("toolFib") })}
              aria-pressed={tool === "fib"}
              title={`${t("toolFib")} (F)`} data-tip={`${t("toolFib")} · F`}
            >
              <Icon name="fib" />
            </button>
            <button
              className={tool === "hline" ? "rail-btn on" : "rail-btn"}
              onClick={() => chooseTool("hline")}
              aria-label={t(finePointer ? "clickAgainDeselect" : "tapAgainDeselect", { label: t("toolHlineLong") })}
              aria-pressed={tool === "hline"}
              title={`${t("toolHlineLong")} (H)`} data-tip={`${t("toolHlineLong")} · H`}
            >
              <Icon name="hline" />
            </button>
            <button
              className={tool === "text" ? "rail-btn on" : "rail-btn"}
              onClick={() => chooseTool("text")}
              aria-label={t(finePointer ? "clickAgainDeselect" : "tapAgainDeselect", { label: t("toolText") })}
              aria-pressed={tool === "text"}
              title={`${t("toolText")} (X)`} data-tip={`${t("toolText")} · X`}
            >
              <Icon name="text" />
            </button>
            <button
              className={replay || replayPicking ? "rail-btn on replay-rail-btn" : "rail-btn replay-rail-btn"}
              onClick={startReplayPicking}
              aria-pressed={replay !== null}
              aria-label={replay ? t("exitReplay") : t(finePointer ? "barReplayFreeClick" : "barReplayFree")}
              title={t("barReplayTitle")} data-tip={t("barReplayTitle")}
            >
              <Icon name="replay" />
            </button>
            <button
              className={shareOpen ? "rail-btn on share-rail-btn" : "rail-btn share-rail-btn"}
              onClick={() => { setShareOpen((o) => !o); setOpenPanel(null); }}
              aria-expanded={shareOpen}
              aria-label={t("shareAria")}
              title={t("shareTitle")}
            >
              <Icon name="share" />
            </button>
            <button
              className={alertsOpen ? "rail-btn on alerts-rail-btn" : "rail-btn alerts-rail-btn"}
              onClick={() => { if (wideViewport) openDock("alerts"); else togglePhonePanel("alerts"); }}
              aria-expanded={alertsOpen}
              aria-label={t("alertsActiveAria", { n: activeAlertCount })}
              title={t("freeAlerts")}
            >
              <Icon name="bell" />{activeAlertCount > 0 && <span className="alert-count">{activeAlertCount}</span>}
            </button>
            {openPanel === "tools" && (
              <div className="panel tools-sheet" role="menu" aria-label={t("drawingTools")}>
                <div className="panel-head"><h3>{t("drawingTools")}</h3><button className="panel-close" aria-label={t("closePanelNamed", { name: t("drawingTools") })} onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
                {favourites.tools.length > 0 && (
                  <>
                    <div className="panel-group-label">{t("favourites")}</div>
                    <div className="panel-grid">
                      {favourites.tools.map((toolId) => {
                        const def = TOOL_GROUPS.flatMap((g) => g.tools).find((x) => x.id === toolId);
                        if (!def) return null;
                        return (
                          <button key={toolId} className={toolId === tool ? "option selected" : "option"}
                            aria-pressed={toolId === tool} onClick={() => chooseTool(toolId)}>
<Icon name={TOOL_ICONS[toolId]} size={17} /> {t(def.label)}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
                {TOOL_GROUPS.map((g) => (
                  <div key={g.label}>
                    <div className="panel-group-label">{t(g.label)}</div>
                    <div className="panel-grid">
                      {g.tools.map((toolDef) => (
                        <span key={toolDef.id} className="fav-cell">
                          <button
                            className={toolDef.id === tool ? "option selected" : "option"}
                            aria-pressed={toolDef.id === tool}
                            onClick={() => chooseTool(toolDef.id)}
                          >
<Icon name={TOOL_ICONS[toolDef.id]} size={17} /><span className="tool-label">{t(toolDef.label)}</span>
                          </button>
                          <button
                            className="fav-star"
                            aria-pressed={favourites.tools.includes(toolDef.id)}
                            aria-label={t(favourites.tools.includes(toolDef.id) ? "removeFavourite" : "addFavourite", { name: t(toolDef.label) })}
                            onClick={() => updateFavourites((f) => ({ ...f, tools: toggleFavourite(f.tools, toolDef.id) }))}
                          >
                            <Icon name={favourites.tools.includes(toolDef.id) ? "starFilled" : "star"} size={18} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="best-row">
                  <button type="button" className={magnet ? "option selected" : "option"}
                    aria-pressed={magnet}
                    onClick={() => { setMagnet(!magnet); saveJson("chartedlife.magnet", !magnet); showNotice(t(!magnet ? "magnetOn" : "magnetOff")); }}>
                    <Icon name="magnet" size={16} /> {t("magnet")}
                  </button>
                </div>
                <p className="plan-note">{t("multiSelectHint")}</p>
                <p className="plan-note">{t("drawingsCapNote")}</p>
                {objectTree(true)}
                <div className="sheet-actions">
                  <button
                    className="option"
                    onClick={() => { deleteSelected(); setOpenPanel(null); }}
                    disabled={!selected || !!selectedMark}
                  >
                    {t("deleteSelected")}
                  </button>
                  <button
                    className="option"
                    onClick={() => {
                      const locked = drawings.filter((d) => d.locked);
                      offerUndo(locked.length ? t("clearedUnlocked") : t("clearedAll"));
                      updateDrawings(locked);
                      setSelectedId(null); setOpenPanel(null);
                      if (locked.length) showNotice(t("lockedKept", { n: locked.length }));
                    }}
                    disabled={drawings.length === 0}
                  >
                    {t("clearAll")}
                  </button>
                </div>
              </div>
            )}
          </div>
          {shareOpen && (
            <div className="share-panel" role="dialog" aria-label={t("shareChart")}>
              <div className="drawer-head">
                <strong>{t("shareChart")}</strong>
                <button className="icon-btn drawer-close" aria-label={t("closeShare")} onClick={() => setShareOpen(false)}><Icon name="close" size={18} /></button>
              </div>
<p className="alerts-note">{t("shareBody", { replay: replay ? t("shareBodyReplay") : "" })}</p>
              <button className="option selected alerts-create" onClick={() => void shareChartImage("share")}>
                {shareMode === "share" ? t("shareImage") : t("downloadImage")}
              </button>
              <button className="option alerts-create" onClick={() => void shareChartImage("copy")}>
                {t("copyImage")}
              </button>
              {shareMode === "share" && (
                <button className="option alerts-create" onClick={() => void shareChartImage("download")}>
                  {t("downloadImageBtn")}
                </button>
              )}
              <button className="option alerts-create" onClick={() => void copyShareLink()}>
                {t("copyShareLink")}
              </button>
            </div>
          )}
          {replayPicking && !replay && (
            <div className="replay-pick" role="status">
              <span>{t("replayPick", { n: candles.length })}</span>
              <button onClick={() => enterReplay()}>{t("start100Back")}</button>
              <button aria-label={t("cancelReplayStart")} onClick={() => setReplayPicking(false)}><Icon name="close" size={18} /></button>
            </div>
          )}
          {replay && last && (
            <div className="replay-bar" ref={replayBarRef} role="group" aria-label={t("replayControls")}>
              <div className="replay-info">
                <span>
                  <bdi dir="ltr">{t("barOf", { i: replay.state.index + 1, total: replay.state.total })}</bdi>
                  {" · "}{t("left", { n: replayRemaining(replay.state) })}
                  {replayAtEnd(replay.state) ? ` · ${t("replayEnd")}` : ""}
                </span>
              </div>
              <input
                className="replay-scrub"
                type="range"
                min={0}
                max={replay.state.total - 1}
                value={replay.state.index}
                aria-label={t("replayPosition")}
                onChange={(e) => setReplay((r) => (r ? { ...r, state: replaySeek(r.state, Number(e.target.value)) } : r))}
              />
              <div className="replay-controls">
                <button aria-label={t("stepBack")}
                  onClick={() => setReplay((r) => (r ? { ...r, state: replayStepBack(r.state) } : r))}><Icon name="stepBack" /></button>
                <button
                  className="replay-play"
                  aria-label={replay.state.playing ? t("pauseReplay") : t("playReplay")}
                  onClick={() => setReplay((r) => (r ? { ...r, state: replaySetPlaying(r.state, !r.state.playing) } : r))}
                ><Icon name={replay.state.playing ? "pause" : "play"} /></button>
                <button aria-label={t("stepForward")}
                  onClick={() => setReplay((r) => (r ? { ...r, state: replayStepForward(r.state) } : r))}><Icon name="stepForward" /></button>
                <button aria-label={t("replaySpeed")}
                  onClick={() => setReplay((r) => (r ? { ...r, state: replayCycleSpeed(r.state) } : r))}>
                  {replay.state.speed}×
                </button>
                <button className="replay-exit" onClick={exitReplay}>{t("exit")}</button>
              </div>
              <label className="replay-date">
                {t("jumpToDate")}
                <input
                  type="datetime-local"
                  aria-label={t("jumpToDate")}
                  min={localDateTimeValue(replay.snapshot[0]!.time)}
                  max={localDateTimeValue(replay.snapshot[replay.snapshot.length - 1]!.time)}
                  onChange={(e) => {
                    const when = Date.parse(e.target.value);
                    if (!Number.isFinite(when)) return;
                    setReplay((r) => (r
                      ? { ...r, state: replaySeek(r.state, replayIndexForTime(r.snapshot, when)) }
                      : r));
                  }}
                />
              </label>
<small className="replay-note">{t("replayNote")}</small>
            </div>
          )}
          {error && (
            <div className="overlay" role="alert">
              <h2>{t("marketUnavailable")}</h2>
              <p>{error}</p>
            </div>
          )}
          {status === "loading" && info.pair && candles.length === 0 && (
            <div className="overlay skeleton" aria-label={t("loadingCandles")}>
              <div className="skeleton-bars" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <span key={i} style={{ height: `${28 + ((i * 37) % 55)}%` }} />)}</div>
              <p>{t("loadingSymbol", { label: info.label })}</p>
            </div>
          )}
        </main>
        {splitActive && (
          <main className={`split-pane pane${activePane === 2 ? " pane-active" : ""}`} onPointerDownCapture={() => setActivePane(2)} aria-label={`${t("secondChart")} ${info2.label} ${interval2}`}>
            <div className={`split-pane-head${activePane === 2 ? " pane-head-active" : ""}`}>
              <strong dir="ltr">{info2.label}</strong>
              <span dir="ltr">{interval2}</span>
              <span className={`status status-${status2}`}><span className="dot" /> {t(status2 === "live" ? "statusLive" : status2 === "loading" ? "statusLoading" : status2 === "reconnecting" ? "statusReconnecting" : status2 === "error" ? "statusError" : "statusNotConnected")}</span>
            </div>
            {info2.pair ? (
              <ChartCanvas
                lang={lang}
                key={`split-${symbol2}-${interval2}-${importNonce}`}
                candles={candles2For === `${symbol2}|${interval2}`
                  ? candles2 : []}
                interval={interval2}
                tool={tool}
                onToolChange={setTool}
                drawings={drawingsVisible ? drawings2 : []}
                onDrawingsChange={updateDrawings2}
                selectedId={selected2Id}
                onSelect={setSelected2Id}
                indicators={indicators}
                style={style}
                feedStatus={status2}
                chartType={chartType}
                showSessions={showSessions}
                priceDecimals={tickSizeDecimals(info2.tickSize)}
                symbol={symbol2}
                alerts={alerts}
                onAlertLineClick={() => openDock("alerts")}
                syncCrosshairTime={crosshairSync.source === 1
                  ? null : crosshairTimes[1] ?? null}
                onCrosshairTime={(time) => reportCrosshair(1, time)}
                magnet={magnet}
              />
            ) : (
              <div className="empty">
                <h2>{info2.symbol === "XAUUSD" ? t("xauusdSetup") : t("feedNotConnectedYet", { label: info2.label })}</h2>
                <p>{info2.symbol === "XAUUSD" ? t("xauusdSetupBody") : t("noFakeData")}</p>
              </div>
            )}
            {info2.pair && status2 === "loading"
              && (candles2For !== `${symbol2}|${interval2}`
                || candles2.length === 0) && (
              <div className="overlay skeleton pane-loading"
                aria-label={t("loadingCandles")}>
                <p>{t("loadingSymbol", { label: info2.label })}</p>
              </div>
            )}
          </main>
        )}
        {splitActive && gridVisible >= 4 && extraPanes.slice(0, gridVisible - 2).map((pane, i) => (
          <ExtraPane
            key={`extra-${i + 3}-${importNonce}`}
            index={i + 2}
            pane={pane}
            active={activePane === i + 3}
            onActivate={() => setActivePane(i + 3)}
            lang={lang}
            tool={tool}
            onToolChange={setTool}
            indicators={indicators}
            style={style}
            chartType={chartType}
            showSessions={showSessions}
            drawingsVisible={drawingsVisible}
            alerts={alerts}
            onAlertLineClick={() => openDock("alerts")}
            catalogEntry={catalogBySymbol.get(pane.symbol)}
            syncCrosshairTime={crosshairSync.source === i + 2
              ? null : crosshairTimes[i + 2] ?? null}
            onCrosshairTime={(time) => reportCrosshair(i + 2, time)}
            headLabel={t("paneChart", { n: i + 3 })} magnet={magnet}
          />
        ))}
        </div>

        {((wideViewport && dockTab === "watch") || (!wideViewport && watchlistOpen)) && (
          <>
          {!wideViewport && (
            <button className="drawer-backdrop" aria-label={t("closeWatchlist")} onClick={() => setWatchlistOpen(false)} />
          )}
          <aside className={wideViewport ? "watchlist-drawer docked watchlist-panel" : "watchlist-drawer watchlist-panel"} aria-label={t("watchlist")}>
            <div className="watch-head">
            <div className="drawer-head">
              <strong>{t("watchlist")} ({watchlist.length}/50) · 24h</strong>
              <button className="icon-btn drawer-close" aria-label={t("closeWatchlist")} onClick={() => { if (wideViewport) closeDock(); else { setWatchlistOpen(false); setDockWatch(false); saveJson("chartedlife.dockWatch", false); } }}><Icon name="close" size={18} /></button>
            </div>
            <div className="watch-pulse-line">
              {t("pulseLine", { mood: pulseMood })}
              {pulseAvg !== null && <> · <bdi dir="ltr">{pulseAvg >= 0 ? "+" : ""}{pulseAvg.toFixed(2)}% 24h</bdi></>}
              {pulseBest && <> · {t("strongest")} <bdi dir="ltr">{pulseBest.info.label}</bdi></>}
              {pulseWorst && pulseWorst.sym !== pulseBest?.sym && <> · {t("weakest")} <bdi dir="ltr">{pulseWorst.info.label}</bdi></>}
              {sessionLabel && <> · {sessionLabel}</>}
            </div>
            </div>
            <div className="watch-scroll">
            <div className="watch-lists" role="tablist" aria-label={t("watchlists")}>
              {watchlists.lists.map((list) => (
                <button key={list.id} type="button" role="tab"
                  aria-selected={list.id === watchlists.activeId}
                  className={list.id === watchlists.activeId ? "watch-list-tab active" : "watch-list-tab"}
                  onClick={() => setWatchlists((prev) => setActiveWatchlist(prev, list.id))}>
                  {list.name} ({list.symbols.length})
                </button>
              ))}
            </div>
            {groupWatchRows(sortWatchRows(
              watchlist.map((sym) => {
                const inf = symbolInfo(sym, catalogBySymbol.get(sym));
                const tick = !replay && inf.pair ? tickers[inf.pair] : undefined;
                return { symbol: sym, info: inf, tick, changePct: tick?.changePct, price: tick?.price };
              }), watchSort)).map((group) => (
              <div key={group.section}>
                <div className="panel-group-label">
                  {t(group.section === "gold" ? "sectionGold" : group.section === "crypto" ? "sectionCrypto" : "sectionOther")}
                </div>
                {group.rows.map(({ symbol: sym, info: s2, tick }) => {
                  const spark = sparks[sym] ? sparklinePoints(sparks[sym]) : "";
                  return (
                    <div key={sym} className={`watch-row${sym === symbol ? " active" : ""}`}
                      title={sym === "DXY" ? t("noteDxy") : undefined}
                      style={heatmapOn && tick ? { background: tick.changePct >= 0
                        ? `rgba(38,166,154,${0.05 + heatIntensity(tick.changePct) * 0.16})`
                        : `rgba(239,83,80,${0.05 + heatIntensity(tick.changePct) * 0.16})` } : undefined}>
                      <button className="search-main" onClick={() => void switchSymbol(s2)}>
                        <span dir="ltr" title={s2.label}>{s2.symbol === "DXY" ? "DXY" : s2.label}</span>{lowLiqBadge(s2)}
                        {rowSubline(s2, tick)}
                        <span className="watch-cols" aria-hidden="true">
                          <span className="watch-last" dir="ltr">{tick ? fmtTick(tick.price, s2.tickSize) : "—"}</span>
                          <span className={`watch-chg ${tick ? (tick.changePct >= 0 ? "chg-up" : "chg-down") : ""}`} dir="ltr">
                            {tick ? `${tick.changePct >= 0 ? "+" : ""}${tick.changePct.toFixed(2)}%` : "—"}
                          </span>
                          <span className="watch-vol" dir="ltr">
                            {tick?.volume !== undefined ? Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(tick.volume) : "—"}
                          </span>
                        </span>
                      </button>
                      {spark ? (
                        <svg className="sparkline" width="56" height="18" viewBox="0 0 56 18" aria-hidden="true">
                          <polyline points={spark} fill="none" strokeWidth="1.5"
                            stroke={tick && tick.changePct < 0 ? "#ef5350" : "#26a69a"} />
                        </svg>
                      ) : <span className="sparkline spark-empty" aria-hidden="true" />}
                      <button type="button" className="icon-btn watch-alert-btn"
                        disabled={!tick || !(tick.price > 0)}
                        aria-haspopup="dialog"
                        aria-label={tick && tick.price > 0
                          ? t("alertFromRow", { label: s2.label })
                          : t("alertQuickNoPrice", { label: s2.label })}
                        title={tick && tick.price > 0
                          ? t("alertFromRow", { label: s2.label })
                          : t("alertQuickNoPrice", { label: s2.label })}
                        onClick={() => {
                          const draft = quickAlertPrefill(sym, s2.label, tick?.price, s2.tickSize ? Number(s2.tickSize) : undefined);
                          if (draft) setQuickAlert(draft);
                        }}>
                        <Icon name="bell" size={17} />
                      </button>
                      {watchlists.lists.length > 1 && (
                        <span className="watch-move-wrap">
                          <span className="watch-move-icon" aria-hidden="true">⇄</span>
                          <select className="watch-move" aria-label={t("moveToList")}
                            title={t("moveToList")}
                            value="" onChange={(e) => {
                              if (!e.target.value) return;
                              setWatchlists((prev) => moveSymbolToList(
                                prev, sym, prev.activeId, e.target.value));
                            }}>
                            <option value="">{t("moveToListShort")}</option>
                            {watchlists.lists.filter((l) => l.id !== watchlists.activeId)
                              .map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                          </select>
                        </span>
                      )}
                      <button
                        className="icon-btn"
                        aria-label={t("removeFromWatchlist", { label: s2.label })}
                        onClick={() => {
                          setWatchUndo({ sym, index: watchlist.indexOf(sym), listId: watchlists.activeId });
                          toggleWatchlist(sym);
                        }}
                      >
                        <Icon name="close" size={18} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
            {watchlist.length === 0 && (
              <p className="search-note">{t("watchlistEmpty")}</p>
            )}
            <div className="watch-list-actions">
              <input value={watchlistNameDraft} maxLength={40}
                placeholder={t("watchlistName")} aria-label={t("watchlistName")}
                onChange={(e) => setWatchlistNameDraft(e.target.value)} />
              <button type="button" className="option" onClick={() => {
                const next = createWatchlist(watchlists,
                  watchlistNameDraft.trim() || `${t("watchlist")} ${watchlists.lists.length + 1}`,
                  crypto.randomUUID());
                if (!next) { showNotice(t("indicatorLimit")); return; }
                setWatchlists(next); setWatchlistNameDraft("");
              }}>{t("newWatchlist")}</button>
              <button type="button" className="option" disabled={!watchlistNameDraft.trim()}
                onClick={() => { setWatchlists((prev) =>
                  renameWatchlist(prev, prev.activeId, watchlistNameDraft.trim()));
                  setWatchlistNameDraft(""); }}>
                {t("renameWatchlist")}</button>
              <button type="button" className="option" disabled={watchlists.lists.length <= 1}
                onClick={() => setWatchlists((prev) => deleteWatchlist(prev, prev.activeId))}>
                {t("deleteWatchlist")}</button>
            </div>
            <button type="button" className="option screener-entry"
              onClick={() => setScreenerOpen(true)}>{t("screenerOpen")}</button>
            <button type="button" className="option screener-entry"
              onClick={() => setCalendarOpen(true)}>{t("calendarOpen")}</button>
            <div className="watch-tools">
              <div className="sort-menu-wrap">
                <button type="button" className="sort-menu-btn" aria-haspopup="menu"
                  aria-expanded={sortMenuOpen} aria-label={t("watchSort")}
                  onClick={() => setSortMenuOpen((o) => !o)}>
                  {t(watchSort === "changeDesc" ? "sortChangeDesc" : watchSort === "changeAsc" ? "sortChangeAsc" : watchSort === "priceDesc" ? "sortPriceDesc" : watchSort === "priceAsc" ? "sortPriceAsc" : watchSort === "name" ? "sortName" : "sortDefault")} ▾
                </button>
                {sortMenuOpen && (
                  <div className="sort-menu" role="menu">
                    {([["default", "sortDefault"], ["changeDesc", "sortChangeDesc"],
                      ["changeAsc", "sortChangeAsc"], ["priceDesc", "sortPriceDesc"],
                      ["priceAsc", "sortPriceAsc"], ["name", "sortName"]] as const).map(([v, label]) => (
                      <button key={v} type="button" role="menuitemradio" aria-checked={watchSort === v}
                        className={watchSort === v ? "sort-item active" : "sort-item"}
                        onClick={() => { setWatchSort(v); saveJson("chartedlife.watchSort", v); setSortMenuOpen(false); }}>
                        {t(label)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <select className="watch-sort-native" aria-label={t("watchSort")} value={watchSort}
                onChange={(e) => {
                  const v = validateWatchSort(e.target.value);
                  setWatchSort(v);
                  saveJson("chartedlife.watchSort", v);
                }}>
                <option value="default">{t("sortDefault")}</option>
                <option value="changeDesc">{t("sortChangeDesc")}</option>
                <option value="changeAsc">{t("sortChangeAsc")}</option>
                <option value="priceDesc">{t("sortPriceDesc")}</option>
                <option value="priceAsc">{t("sortPriceAsc")}</option>
                <option value="name">{t("sortName")}</option>
              </select>
            </div>
            <p className="plan-note">{t("watchCapNote")} {t("watchSortScope")}</p>
            <div className="best-row">
              <button type="button" className={heatmapOn ? "option selected" : "option"}
                aria-pressed={heatmapOn}
                onClick={() => { setHeatmapOn(!heatmapOn); saveJson("chartedlife.heatmap", !heatmapOn); }}>
                {t("heatmap")}
              </button>
              {heatmapOn && <span className="plan-note">{t("heatmapLegend")}</span>}
            </div>
            </div>
            <div className="watchlist-footer">
            <button
              className="option watchlist-add"
              onClick={() => { setWatchlistOpen(false); setSearchExpanded(true); setSearchOpen(true); window.setTimeout(() => searchRef.current?.focus(), 60); }}
            >
              <Icon name="search" size={18} /> {t("addSymbol")}
            </button>
            <button
              className="option watchlist-import"
              onClick={() => {
                if (wideViewport) closeDock(); else setWatchlistOpen(false);
                openImport(true);
              }}
            >
              {t("importData")}
            </button>
            </div>
          </aside>
          </>
        )}
        {wideViewport && dockTab === "objects" && (
          <aside className="watchlist-drawer docked objects-drawer" aria-label={t("objects")}>
            <div className="drawer-head">
              <strong>{t("objects")} · <bdi dir="ltr">{info.label}</bdi></strong>
              <button className="icon-btn drawer-close" aria-label={t("closePanel")}
                onClick={closeDock}><Icon name="close" size={18} /></button>
            </div>
            {objectTree(false)}
          </aside>
        )}
        {quickAlert && (
          <div className="quick-alert-backdrop" role="presentation"
            onClick={() => setQuickAlert(null)}>
            <div className="quick-alert-sheet" role="dialog" aria-modal="true"
              aria-label={t("alertFromRow", { label: quickAlert.label })}
              onClick={(e) => e.stopPropagation()}>
              {quickAlert.done ? (<>
                <strong>{t("alertQuickDone", { label: quickAlert.label,
                  price: formatAlertPrice(Number(quickAlert.target)) })}</strong>
                <p className="plan-note">{t("alertQuickTabOpen")}</p>
                <button type="button" className="option selected"
                  onClick={() => setQuickAlert(null)}>{t("done")}</button>
              </>) : (<>
                <strong>{t("alertFromRow", { label: quickAlert.label })}</strong>
                <p className="plan-note">{t("alertQuickCurrent", {
                  price: formatAlertPrice(quickAlert.current) })}</p>
                <div className="quick-alert-presets">
                  <button type="button" className={quickAlert.direction === "above" ? "option selected" : "option"}
                    onClick={() => setQuickAlert({ ...quickAlert, direction: "above",
                      target: quickAlertTargetFor(quickAlert.current, "above", quickAlert.tickSize) })}>
                    {t("alertQuickAbove")}</button>
                  <button type="button" className={quickAlert.direction === "below" ? "option selected" : "option"}
                    onClick={() => setQuickAlert({ ...quickAlert, direction: "below",
                      target: quickAlertTargetFor(quickAlert.current, "below", quickAlert.tickSize) })}>
                    {t("alertQuickBelow")}</button>
                </div>
                <label className="quick-alert-price">{t("alertPrice")}
                  <input type="number" inputMode="decimal" dir="ltr" step="any" min="0"
                    value={quickAlert.target} aria-label={t("alertPrice")}
                    onChange={(e) => setQuickAlert({ ...quickAlert, target: e.target.value })} />
                </label>
                {(() => {
                  const target = validQuickAlertTarget(
                    quickAlert.current, quickAlert.direction, quickAlert.target);
                  const duplicate = target !== null && findIdenticalActiveAlert(
                    alerts, quickAlert.sym, quickAlert.direction, target);
                  return (<>
                    {target === null && <p className="plan-note">{t("alertQuickInvalid")}</p>}
                    {duplicate && (
                      <p className="plan-note" role="status">
                        {t("alertQuickDuplicate", {
                          label: quickAlert.label,
                          price: formatAlertPrice(duplicate.price),
                        })}
                      </p>
                    )}
                    <div className="quick-alert-actions">
                      <button type="button" className="option"
                        onClick={() => setQuickAlert(null)}>{t("cancel")}</button>
                      <button type="button" className="option selected"
                        disabled={target === null || Boolean(duplicate)}
                        onClick={() => {
                          if (target === null) return;
                          const alert: PriceAlert = {
                            id: crypto.randomUUID(), symbol: quickAlert.sym,
                            condition: quickAlert.direction, price: target,
                            note: t("alertFromRow", { label: quickAlert.label }),
                            state: "active", createdAt: Date.now(),
                          };
                          // Functional guard: a double-tap before the
                          // done state renders still creates exactly one.
                          setAlerts((prev) => findIdenticalActiveAlert(
                            prev, alert.symbol, quickAlert.direction, target)
                            ? prev : [alert, ...prev]);
                          setQuickAlert({ ...quickAlert, done: true });
                        }}>{t("alertQuickCreate")}</button>
                    </div>
                  </>);
                })()}
              </>)}
            </div>
          </div>
        )}
        {alertsOpen && (
          <AlertsPanel
            lang={lang}
            alerts={alerts}
            symbol={symbol}
            symbolLabel={info.label}
            currentPrice={!replay && hasConnectedFeed && liveLast ? liveLast.close : null}
            replayPaused={replay !== null}
            streamDown={priceIsStale(status, tickerLive) || status === "error"}
            hlines={drawings
              .filter((d) => d.kind === "hline" && !d.hidden)
              .map((d) => ({ id: d.id, price: d.a.price, text: d.text }))}
            notifPermission={notifPermission}
            trendlines={drawings
              .filter((d) => d.kind === "trendline" && !d.hidden)
              .map((d) => ({ id: d.id, text: d.text }))}
            onCreate={createAlert}
            onCreateFromLine={createLineAlert}
            onCreateFromTrendline={(id) => {
              const d = drawings.find((x) => x.id === id);
              if (d) createTrendlineAlert(d);
            }}
            onDelete={deleteAlert}
            onTogglePause={togglePauseAlert}
            onRearm={rearm}
            onRequestNotifications={requestNotifications}
            serverState={serverState}
            serverError={serverAlertError}
            onEnableServerAlerts={enableServer}
            onDisableServerAlerts={disableServer}
            onClose={() => { if (wideViewport) closeDock(); else setAlertsOpen(false); }}
          />
        )}
      </div>

      {wideViewport && dockTab && !focusMode && (
        <nav className="dock-tabs" aria-label={t("dockTabs")}>
          {([["watch", t("watchShort")], ["alerts", t("alertsShort")],
            ["layouts", t("layouts")], ["objects", t("objects")],
            ["clats", "CLATS"]] as [DockTab, string][]).map(([tab, label]) => (
            <button key={tab} type="button" role="tab" aria-selected={dockTab === tab}
              className={dockTab === tab ? "dock-tab active" : "dock-tab"}
              onClick={() => openDock(tab)}>{label}</button>
          ))}
          <button type="button" className="dock-collapse" aria-label={t("collapse")}
            title={t("collapse")} onClick={closeDock}>›</button>
        </nav>
      )}
      <div className="status-strip" role="status">
        <span className={`status-feed status-${replay ? "replay" : statusView}`}>
          <span className="dot" />
          {replay ? "REPLAY" : statusView === "live"
            ? (symbol === "XAUUSDT" ? t("liveGoldPerp") : symbol === "XAUUSD" ? t("xauusdPersonalLive") : t("liveBinance"))
            : statusView === "error" && symbol === "XAUUSD" && xauusdPersonalAccess ? t("xauusdError") : statusView === "not-connected" ? (symbol === "XAUUSD" ? t("xauusdSetup") : t("feedNotConnected"))
            : statusView === "reconnecting" ? t("staleFeed") : t("loading")}
        </span>
        <span className="status-ohlc">
          {hoverCandle
            ? `${formatBidiDateTime(hoverCandle.time, locale)}  O ${fmtTick(hoverCandle.open, info.tickSize)}  H ${fmtTick(hoverCandle.high, info.tickSize)}  L ${fmtTick(hoverCandle.low, info.tickSize)}  C ${fmtTick(hoverCandle.close, info.tickSize)}  ${hoverCandle.open ? `${(((hoverCandle.close - hoverCandle.open) / hoverCandle.open) * 100).toFixed(2)}%` : ""}`
            : ""}
        </span>
        {nearest && nearestNear && (
          <span className="status-nearest" title={t("nearestLevel")}>
            {t("nearestLevel")}:{" "}
            {nearest.direction === "at" ? t("atLevel")
              : <bdi dir="ltr">{t("ptsAway", { pts: formatDistance(nearest.absDistance), dir: t(nearest.direction === "above" ? "above" : "below") })}</bdi>}
          </span>
        )}
        {isGoldProxySymbol(symbol) || symbol === "DXY" || symbol === "XAUUSD" ? <span className="status-note" title={symbolNote(info)}>{symbolNote(info)}</span> : null}
        {gaps.length > 0 && <span className="status-gap" role="status">⚠ {t("dataGap", { n: gaps.length })}</span>}
        <span className="status-range" role="group" aria-label={t("rangeLabel")}>
          {RANGE_PRESETS.map((r) => (
            <button key={r.id} type="button"
              className={activeRange === r.id ? "status-range-btn active" : "status-range-btn"}
              aria-pressed={activeRange === r.id}
              title={`${t("rangeLabel")} ${r.id}`}
              onClick={() => applyRangePreset(r.id)}>
              {r.id === "All" ? t("allTimeframes") : r.id}
            </button>
          ))}
        </span>
        {rangeNote && <span className="status-range-note" role="status">{rangeNote}</span>}
        <span className="status-right">
          <span>{drawings.length === 1 ? t("statusDrawingOne") : t("statusDrawings", { n: drawings.length })}</span>
          <button className="status-link" onClick={() => openLegal("trust")}>{t("trustShort")}</button>
          <button className="status-link" onClick={() => openLegal("privacy")}>{t("privacy")}</button>
          <button className="status-link" onClick={() => openLegal("terms")}>{t("terms")}</button>
          <button className="status-link" aria-label={t("language")}
            onClick={() => chooseLanguage(lang === "ar" ? "en" : "ar")}>
            {lang === "ar" ? t("switchToEnglish") : t("switchToArabic")}
          </button>
          <span dir="ltr">{t("appVersion")}</span>
        </span>
      </div>
      {!online && <div className="pwa-banner offline-banner" role="status">{t("offlineBanner")}</div>}
      {pwaUpdate && (
        <div className="pwa-banner" role="status">
          <span>{t("updateAvailable")}</span>
          <button className="footer-link" onClick={pwaUpdate}>{t("updateNow")}</button>
        </div>
      )}
      <footer title={t(symbol === "XAUUSD" ? "footerTitleSpot" : symbol === "XAUUSDT" ? "footerTitle" : "footerTitleGeneric")}>
        <span className="footer-copy">{t(footerCopyKey(symbol))}</span>
        {installState !== "installed" && (
          <button className="footer-link install-entry" onClick={runInstall}>{t("installApp")}</button>
        )}
        <button className="footer-link" onClick={() => openLegal("trust")}>{t("trustShort")}</button>
        <button className="footer-link" onClick={() => openLegal("privacy")}>{t("privacy")}</button>
        <button className="footer-link" onClick={() => openLegal("terms")}>{t("terms")}</button>
        <button
          className="footer-link lang-toggle"
          aria-label={t("language")}
          onClick={() => chooseLanguage(lang === "ar" ? "en" : "ar")}
        >
          {lang === "ar" ? t("switchToEnglish") : t("switchToArabic")}
        </button>
      </footer>
      {installHelpOpen && (
        <div className="install-help" role="dialog" aria-modal="true" aria-label={t("installHelpTitle")}>
          <h3>{t("installHelpTitle")}</h3>
          <p>{t("installHelpAndroid")}</p>
          <p>{t("installHelpIos")}</p>
          <button className="option install-entry" onClick={() => setInstallHelpOpen(false)}>{t("installHelpClose")}</button>
        </div>
      )}
      {legalDoc && <LegalPanel doc={legalDoc} lang={lang} onClose={closeLegal} onSwitch={openLegal} />}
    </div>
  );
}

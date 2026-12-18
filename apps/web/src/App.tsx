import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_DRAWING_STYLE, INTERVAL_MS, alertsPausedForReplay, cloneDrawing, createReplay,
  decodeShareHash, encodeShareHash, replayChartReservePx, shareFooterLines,
  shareImageButtonLabel, shareImageFileName, shareImageMode, type ShareImageMode,
  drawingStyle, evaluateAlerts, findGaps, mergeCandles, normalizeSymbolInput, rearmAlert,
  replayAtEnd, replayCycleSpeed, replayIntervalMs, replayRemaining, replaySeek,
  replaySetPlaying, replaySlice, replayStepBack, replayStepForward, replayTick,
  basketLevel, frankfurterUrl, fxCacheIsFresh, mergeFxCache, parseFrankfurterRates, validateFxCache,
  mergeDrawingBuckets, mergeIndicatorSettings, nextToolSelection, validateAlerts, validateDrawings, validateDrawingStyle, validateIndicatorSettings, validateWatchlist,
  type Candle, type Drawing, type DrawingStyle, type Interval, type LineStyle, type PriceAlert,
  type FxCache, type IndicatorSettings, type ReplayState,
} from "@chartedlife/chart-engine";
import { analyzeChart, mergeNearLevels, type ClatsMark } from "@chartedlife/clats-core";
import { ChartCanvas, type Tool } from "./chart/ChartCanvas.js";
import { DrawingSettings, DrawingToolbar, type SelectedBounds } from "./chart/DrawingToolbar.js";
import { CLATS_ID_PREFIX, copyAsUserDrawing, marksToDrawings } from "./chart/clatsLayer.js";
import { AskPanel, type ChatMessage } from "./chat/AskPanel.js";
import { askClats } from "./chat/askData.js";
import {
  INTERVALS, SYMBOLS, connectKlines, connectWatchlist, fetchKlines, symbolInfo,
  validateSymbol, type FeedStatus, type SymbolInfo, type Ticker,
} from "./feed/binance.js";
import { signInWithEmail, signInWithGoogle, signOutCloud, supabase, type User } from "./auth/supabase.js";
import { applyDrawings, collectDrawings, deleteCloudState, fetchCloudState, pushCloudState } from "./auth/sync.js";
import { LegalPanel, type LegalDoc } from "./legal/LegalPanel.js";
import { AlertsPanel, formatAlertPrice } from "./alerts/AlertsPanel.js";
import { Icon, type IconName } from "./ui/icons.js";

const TOOL_GROUPS: { label: string; tools: { id: Tool; label: string }[] }[] = [
  {
    label: "Lines",
    tools: [
      { id: "cursor", label: "Cursor" },
      { id: "trendline", label: "Trendline" },
      { id: "hline", label: "H-Line" },
      { id: "vline", label: "V-Line" },
      { id: "arrow", label: "Arrow" },
      { id: "channel", label: "Channel" },
    ],
  },
  {
    label: "Shapes",
    tools: [
      { id: "rectangle", label: "Rectangle" },
      { id: "ellipse", label: "Ellipse" },
      { id: "triangle", label: "Triangle" },
    ],
  },
  {
    label: "More",
    tools: [
      { id: "fib", label: "Fibonacci" },
      { id: "text", label: "Text" },
    ],
  },
];

const TOOL_ICONS: Record<Tool, IconName> = {
  cursor: "trendline", trendline: "trendline", hline: "hline", vline: "vline",
  arrow: "arrow", channel: "channel", rectangle: "rectangle", ellipse: "ellipse",
  triangle: "triangle", fib: "fib", text: "text",
};

const COLORS = [
  "#c9a24b", "#ffffff", "#e8c877", "#5aa7e8", "#b388d9",
  "#26a69a", "#ef5350", "#ff9800", "#42a5f5", "#ab47bc",
];
const WIDTHS: DrawingStyle["width"][] = [1, 2, 3];
const LINE_STYLES: { id: LineStyle; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "dashed", label: "Dashed" },
  { id: "dotted", label: "Dotted" },
];
const DEFAULT_WATCHLIST = ["BTCUSDT", "ETHUSDT", "XAUUSDT", "DXY"];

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

function saveJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

// A share link (#s=BTCUSDT&tf=15m&clats=1) opens that view for anyone,
// guest included. It carries view settings only — never drawings,
// watchlist, alerts or account data. Legal/auth hashes decode to null.
const INITIAL_SHARE = decodeShareHash(window.location.hash, {
  symbol: "BTCUSDT", interval: "15m", clats: false,
});
const initialSymbol = INITIAL_SHARE &&
  (SYMBOLS.some((x) => x.symbol === INITIAL_SHARE.symbol) || INITIAL_SHARE.symbol.endsWith("USDT"))
  ? INITIAL_SHARE.symbol : "BTCUSDT";

export function App() {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [interval, setInterval] = useState<Interval>(INITIAL_SHARE?.interval ?? "15m");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState<FeedStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("cursor");
  // Indicator settings: persisted on device, synced additively under
  // settings.indicators (legacy showEma/showRsi kept for old clients).
  const [indicators, setIndicators] = useState<IndicatorSettings>(() =>
    validateIndicatorSettings(loadStored("chartedlife.indicators")));
  // Set when the user changes indicators/CLATS while the sign-in cloud
  // fetch is still in flight: their latest choice wins over the fetch.
  const indicatorDirtyRef = useRef(false);
  const patchIndicators = useCallback((patch: Partial<IndicatorSettings>) => {
    indicatorDirtyRef.current = true;
    setIndicators((prev) => {
      const next = validateIndicatorSettings({ ...prev, ...patch });
      saveJson("chartedlife.indicators", next);
      return next;
    });
  }, []);
  // CLATS layer is off until the user turns it on (remembered on this device).
  const [showClats, setShowClats] = useState<boolean>(() =>
    INITIAL_SHARE ? INITIAL_SHARE.clats : loadStored("chartedlife.showClats") === true);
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
  const askToken = useRef(0);
  const askSeq = useRef(0);
  const [tickers, setTickers] = useState<Record<string, Ticker>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedBounds, setSelectedBounds] = useState<SelectedBounds | null>(null);
  const [draggingDrawing, setDraggingDrawing] = useState(false);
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
  const legalDocFromHash = useCallback((): LegalDoc | null =>
    window.location.hash === "#privacy" ? "privacy" : window.location.hash === "#terms" ? "terms" : null, []);
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(() => legalDocFromHash());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const openLegal = useCallback((d: LegalDoc) => { setProfileOpen(false); setLegalDoc(d); window.location.hash = d; }, []);
  const closeLegal = useCallback(() => {
    setLegalDoc(null);
    // Only clear our own legal hash; never touch Supabase auth hashes
    // (#access_token=... etc.) that may still be processing.
    if (window.location.hash === "#privacy" || window.location.hash === "#terms") {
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
      if (share && (SYMBOLS.some((x) => x.symbol === share.symbol) || share.symbol.endsWith("USDT"))) {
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
  const [authEmail, setAuthEmail] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setCloudUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setCloudUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  const watchlistKey = cloudUser
    ? `chartedlife.watchlist.cloud.${cloudUser.id}`
    : profile
      ? `chartedlife.watchlist.${profile.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : "chartedlife.watchlist";
  const [watchlist, setWatchlist] = useState<string[]>(() => {
    const v = loadStored("chartedlife.profile");
    const name = typeof v === "string" ? v.slice(0, 40) : "";
    const key = name
      ? `chartedlife.watchlist.${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : "chartedlife.watchlist";
    return validateWatchlist(loadStored(key) ?? loadStored("chartedlife.watchlist"), DEFAULT_WATCHLIST);
  });
  const watchlistKeyRef = useRef(watchlistKey);
  // On identity change (Google sign-in/out, local profile), load that
  // identity's saved watchlist; first time, carry current list over.
  useEffect(() => {
    if (watchlistKeyRef.current === watchlistKey) return;
    watchlistKeyRef.current = watchlistKey;
    const saved = loadStored(watchlistKey);
    if (saved !== undefined) {
      setWatchlist(validateWatchlist(saved, DEFAULT_WATCHLIST));
    } else {
      setWatchlist((cur) => { saveJson(watchlistKey, cur); return cur; });
    }
  }, [watchlistKey]);
  // Persist every change under current identity key.
  useEffect(() => { saveJson(watchlistKey, watchlist); }, [watchlist, watchlistKey]);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  // Free price alerts: guest + signed-in, persisted locally and synced
  // additively in cloud state. Evaluated in-browser while open (no push).
  const [alerts, setAlerts] = useState<PriceAlert[]>(() =>
    validateAlerts(loadStored("chartedlife.alerts")));
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertToast, setAlertToast] = useState<string | null>(null);
  const alertToastTimer = useRef<number | undefined>(undefined);
  const alertPrevPrices = useRef<Map<string, number>>(new Map());
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(
    () => ("Notification" in window ? Notification.permission : "unsupported"));
  useEffect(() => { saveJson("chartedlife.alerts", alerts); }, [alerts]);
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
  const [searchResults, setSearchResults] = useState<SymbolInfo[]>(SYMBOLS);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [openPanel, setOpenPanel] = useState<"timeframe" | "indicators" | "tools" | "style" | "plan" | null>(null);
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

  const info = useMemo(() => symbolInfo(symbol), [symbol]);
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
  const displayCandles = useMemo(
    () => (replay ? replaySlice(replay.snapshot, replay.state) : candles),
    [replay, candles],
  );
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
      showNotice(`Replay needs more loaded history — only ${snapshot.length} bars on this chart.`);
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
  }, [showNotice]);
  const startReplayPicking = useCallback(() => {
    if (replay) { exitReplay(); return; }
    if (!info.pair || candlesRef.current.length < 20) {
      showNotice(info.pair
        ? `Replay needs more loaded history — only ${candlesRef.current.length} bars on this chart.`
        : "Replay needs a connected feed on this symbol first.");
      return;
    }
    setTool("cursor");
    setOpenPanel(null);
    setAlertsOpen(false);
    setWatchlistOpen(false);
    setReplayPicking(true);
  }, [replay, exitReplay, info.pair, showNotice]);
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
      if (e.key === "Escape") { exitReplay(); return; }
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
  }, [replay, replayPicking, exitReplay]);
  useEffect(() => {
    if (!alertsOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setAlertsOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [alertsOpen]);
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
  const [syncAt, setSyncAt] = useState<number | null>(null);
  const [legendDismissed, setLegendDismissed] = useState<string | null>(null);
  const [watchUndo, setWatchUndo] = useState<{ sym: string; index: number } | null>(null);
  const [alertUndo, setAlertUndo] = useState<PriceAlert | null>(null);
  const syncReadyRef = useRef<string | null>(null);
  const stateRef = useRef({ watchlist, style, indicators, showClats, alerts });
  stateRef.current = { watchlist, style, indicators, showClats, alerts };
  // L2: on sign-in, cloud wins if present; first time, import this device.
  useEffect(() => {
    if (!cloudUser) { syncReadyRef.current = null; return; }
    let cancelled = false;
    void (async () => {
      try {
        const cloud = await fetchCloudState(cloudUser.id);
        if (cancelled) return;
        if (cloud && (cloud.watchlist !== undefined || cloud.drawings || cloud.alerts !== undefined)) {
          if (cloud.watchlist !== undefined) {
            setWatchlist(validateWatchlist(cloud.watchlist, DEFAULT_WATCHLIST));
          }
          if (cloud.drawings) { applyDrawings(cloud.drawings); setDrawings(loadDrawings(symbol)); }
          if (cloud.alerts !== undefined) setAlerts(validateAlerts(cloud.alerts));
          const st = cloud.settings;
          if (st && !indicatorDirtyRef.current) {
            const merged = mergeIndicatorSettings(st);
            if (merged) {
              setIndicators(merged);
              saveJson("chartedlife.indicators", merged);
            }
            if (typeof st.showClats === "boolean") { setShowClats(st.showClats); saveJson("chartedlife.showClats", st.showClats); }
          }
          if (st?.style) setStyle(validateDrawingStyle(st.style, DEFAULT_DRAWING_STYLE));
          setSyncMsg("Synced from your account."); setSyncAt(Date.now());
        } else {
          const cur = stateRef.current;
          await pushCloudState(cloudUser.id, {
            watchlist: cur.watchlist, drawings: collectDrawings(), alerts: cur.alerts,
            settings: { style: cur.style, indicators: cur.indicators, showEma: cur.indicators.showEma, showRsi: cur.indicators.showRsi, showClats: cur.showClats },
          });
          if (!cancelled) setSyncMsg("This device imported to your account."); setSyncAt(Date.now());
        }
        syncReadyRef.current = cloudUser.id;
      } catch (e) {
        if (!cancelled) setSyncMsg(`Sync unavailable: ${e instanceof Error ? e.message : "error"}`);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudUser]);
  // L2: debounced push on change.
  useEffect(() => {
    if (!cloudUser || syncReadyRef.current !== cloudUser.id) return;
    const t = setTimeout(() => {
      void pushCloudState(cloudUser.id, {
        watchlist, drawings: collectDrawings(), alerts,
        settings: { style, indicators, showEma: indicators.showEma, showRsi: indicators.showRsi, showClats },
      }).then(() => { setSyncMsg("Synced."); setSyncAt(Date.now()); }).catch(() => setSyncMsg("Sync failed — will retry on next change."));
    }, 1200);
    return () => clearTimeout(t);
  }, [cloudUser, watchlist, drawings, style, indicators, showClats, alerts]);

  // Live mini-tickers cover the watchlist plus every symbol with an
  // active alert, so alerts evaluate even off-watchlist while open.
  const watchPairs = useMemo(
    () => [...new Set([
      ...watchlist,
      ...alerts.filter((a) => a.state === "active").map((a) => a.symbol),
    ])].map((s) => symbolInfo(s).pair).filter((p): p is string => !!p),
    [watchlist, alerts],
  );
  const watchPairsKey = watchPairs.join(",");
  useEffect(
    () => connectWatchlist(watchPairsKey ? watchPairsKey.split(",") : [], (pair, t) =>
      setTickers((prev) => ({ ...prev, [pair]: t }))),
    [watchPairsKey],
  );

  useEffect(() => {
    const seq = ++seqRef.current;
    setError(null);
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
            mergeCandles(prev, [c], INTERVAL_MS[interval]).candles.slice(-500));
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
                mergeCandles(prev, rows, INTERVAL_MS[interval]).candles.slice(-500));
            })
            .catch(() => { /* gap indicator stays visible until backfill succeeds */ });
        });
      })
      .catch((e: unknown) => {
        if (seqRef.current !== seq) return;
        setStatus("error");
        setError(e instanceof Error && !/failed to fetch/i.test(e.message) ? e.message : "Market data could not be loaded. Check your connection and try again.");
      });
    return () => closeWs?.();
  }, [info, interval]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key === "Escape") { setSelectedId(null); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && selectedId && !selectedId.startsWith(CLATS_ID_PREFIX)) {
        e.preventDefault();
        const src = drawings.find((d) => d.id === selectedId);
        if (src) {
          const copy = cloneDrawing(src, crypto.randomUUID(), interval);
          updateDrawings([...drawings, copy]);
          setSelectedId(copy.id);
        }
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId && !selectedId.startsWith(CLATS_ID_PREFIX)) {
        if (drawings.find((d) => d.id === selectedId)?.locked) { showNotice("Locked drawing — unlock it to delete."); return; }
        window.clearTimeout(undoTimer.current);
        setUndo({ drawings, selectedId, label: "Drawing deleted" });
        undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
        updateDrawings(drawings.filter((d) => d.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawings, selectedId, updateDrawings, interval, showNotice]);

  useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => {
      const q = query.trim().toUpperCase();
      const builtins = SYMBOLS.filter(
        (s) => !q || s.symbol.includes(q) || s.label.toUpperCase().includes(q) ||
          ((q === "GOLD" || q === "XAU" || q === "XAUUSD") && (s.symbol === "XAUUSDT" || s.symbol === "PAXGUSDT")),
      );
      const normalized = normalizeSymbolInput(query);
      const results = [...builtins];
      // GOLD/XAU aliases resolve to the verified GOLD perp + PAXG
      // builtins; never add an unverified GOLD/USDT twin beside them.
      const goldAlias = normalized === "GOLDUSDT" || normalized === "XAUUSDUSDT";
      if (normalized && !goldAlias && !results.some((s) => s.symbol === normalized)) {
        results.push(symbolInfo(normalized));
      }
      setSearchResults(results);
    }, 250);
    return () => window.clearTimeout(id);
  }, [query, searchOpen]);

  const switchSymbol = useCallback(async (target: SymbolInfo) => {
    setSearchError(null);
    if (target.pair && !SYMBOLS.some((s) => s.symbol === target.symbol) && !validated.has(target.symbol)) {
      setSearchBusy(true);
      try {
        await validateSymbol(target.pair);
      } catch (e) {
        setSearchBusy(false);
        setSearchError(e instanceof Error && !/failed to fetch/i.test(e.message) ? e.message : `No Binance pair ${target.symbol.replace(/USDT$/, "")}/USDT found`);
        return;
      }
      setSearchBusy(false);
      setValidated((prev) => {
        const next = new Set(prev).add(target.symbol);
        saveJson("chartedlife.validatedSymbols", [...next]);
        return next;
      });
    }
    exitReplay(); // symbol switch always returns to live first
    setCandles([]); setStatus("loading"); // no stale-candle flash under new label
    setSymbol(target.symbol);
    setSearchOpen(false);
    setSearchExpanded(false);
    setQuery("");
    setWatchlistOpen(false);
  }, [exitReplay, validated]);

  const toggleWatchlist = useCallback((sym: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym];
      saveJson(watchlistKey, next);
      return next;
    });
  }, [watchlistKey]);

  const signInLocal = useCallback(() => {
    const name = profileDraft.trim().slice(0, 40);
    if (!name) return;
    const key = `chartedlife.watchlist.${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    setProfile(name);
    saveJson("chartedlife.profile", name);
    setWatchlist(validateWatchlist(loadStored(key) ?? loadStored("chartedlife.watchlist"), DEFAULT_WATCHLIST));
    setProfileOpen(false);
    setProfileDraft("");
  }, [profileDraft]);
  const signOutLocal = useCallback(() => {
    saveJson(watchlistKey, watchlist);
    setProfile("");
    saveJson("chartedlife.profile", "");
    setWatchlist(validateWatchlist(loadStored("chartedlife.watchlist"), DEFAULT_WATCHLIST));
    setProfileOpen(false);
  }, [watchlist, watchlistKey]);

  const exportMyData = useCallback(() => {
    const data = {
      app: "ChartedLife Charts", exportedAt: new Date().toISOString(),
      account: cloudUser?.email ?? null, localProfile: profile || null,
      watchlist, drawings: collectDrawings(), alerts,
      settings: { style, indicators, showEma: indicators.showEma, showRsi: indicators.showRsi, showClats },
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "chartedlife-my-data.json"; a.click();
    URL.revokeObjectURL(url);
  }, [cloudUser, profile, watchlist, style, indicators, showClats, alerts]);
  const deleteMyCloudData = useCallback(async () => {
    if (!cloudUser) return;
    try {
      syncReadyRef.current = null;
      await deleteCloudState(cloudUser.id);
      await signOutCloud();
      setConfirmDelete(false); setProfileOpen(false);
      showNotice("Cloud data deleted and signed out. This device copy remains.");
    } catch (e) {
      showNotice(`Delete failed: ${e instanceof Error ? e.message : "error"}`);
    }
  }, [cloudUser, showNotice]);

  const selected = drawings.find((d) => d.id === selectedId);
  const activeStyle = selected ? drawingStyle(selected) : style;

  // Selected drawing: style edits that drawing only. Nothing selected:
  // edits the default for the next drawing. Never silently both.
  const applyStyle = useCallback((patch: Partial<DrawingStyle>) => {
    if (selected) {
      updateDrawings(drawings.map((d) => (d.id === selected.id ? { ...d, ...patch } : d)));
    } else {
      setStyle((prev) => {
        const next = { ...prev, ...patch };
        saveJson("chartedlife.drawingStyle", next);
        return next;
      });
    }
  }, [drawings, selected, updateDrawings]);

  const patchSelected = useCallback((patch: Partial<Drawing>) => {
    if (!selected) return;
    if (patch.hidden) {
      window.clearTimeout(undoTimer.current);
      setUndo({ drawings, selectedId, label: "Drawing hidden" });
      undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
    }
    updateDrawings(drawings.map((d) => (d.id === selected.id ? { ...d, ...patch } : d)));
    if (patch.hidden) setSelectedId(null);
  }, [drawings, selected, selectedId, updateDrawings]);

  const offerUndo = useCallback((label: string) => {
    window.clearTimeout(undoTimer.current);
    setUndo({ drawings, selectedId, label });
    undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
  }, [drawings, selectedId]);

  const deleteSelected = useCallback(() => {
    if (!selectedId || selectedId.startsWith(CLATS_ID_PREFIX)) return;
    if (selected?.locked) { showNotice("Locked drawing — unlock it to delete."); return; }
    offerUndo("Drawing deleted");
    updateDrawings(drawings.filter((d) => d.id !== selectedId));
    setSelectedId(null);
  }, [drawings, selected, selectedId, updateDrawings, offerUndo, showNotice]);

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
    () => (showClats && info.pair ? analyzeChart(displayCandles, INTERVAL_MS[interval]) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showClats, info.pair, interval, closedCount, lastClosedTime, symbol],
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
  const selectedMark = selectedId?.startsWith(CLATS_ID_PREFIX)
    ? [...(clats?.marks ?? []), ...askMarks].find((m) => CLATS_ID_PREFIX + m.id === selectedId)
    : undefined;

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
        { id: ++askSeq.current, from: "clats", lines: ["Ask CLATS is off during Bar Replay — it reads live timeframes, and replay must not see future bars. Exit replay to ask."] }]);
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
      if (token === askToken.current) { setAskMinimized(true); add("clats", ["Something went wrong reading the chart. Try again in a moment."]); }
    } finally {
      if (token === askToken.current) setAskBusy(false);
    }
  }, [symbol, info.pair, interval, candles, replay]);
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
      if (pair && tickers[pair]) priceBySymbol[a.symbol] = tickers[pair].price;
    }
    if (liveLast) priceBySymbol[symbol] = liveLast.close;
    const result = evaluateAlerts(alerts, priceBySymbol, alertPrevPrices.current, Date.now());
    alertPrevPrices.current = result.prevPrices;
    if (result.triggered.length === 0) return;
    setAlerts(result.alerts);
    const lines = result.triggered.map((a) =>
      `${symbolInfo(a.symbol).label} ${a.condition === "touch" ? "touched" : `crossed ${a.condition}`} ${formatAlertPrice(a.price)}` +
      (a.triggerPrice !== undefined ? ` · now ${formatAlertPrice(a.triggerPrice)}` : "") +
      (a.note ? ` · ${a.note}` : ""));
    window.clearTimeout(alertToastTimer.current);
    setAlertToast(`Alert triggered — ${lines.join(" · ")}`);
    alertToastTimer.current = window.setTimeout(() => setAlertToast(null), 10000);
    if ("Notification" in window && Notification.permission === "granted") {
      for (const line of lines) {
        try { new Notification("ChartedLife Charts alert", { body: line }); } catch { /* blocked */ }
      }
    }
  }, [alerts, tickers, liveLast, symbol, replay]);

  const createAlert = useCallback((condition: "above" | "below", price: number, note: string) => {
    const alert: PriceAlert = {
      id: crypto.randomUUID(), symbol, condition, price,
      ...(note ? { note } : {}), state: "active", createdAt: Date.now(),
    };
    setAlerts((prev) => [alert, ...prev]);
    showNotice(`Alert set — ${info.label} crosses ${condition} ${formatAlertPrice(price)}. Free, no expiry.`);
  }, [symbol, info.label, showNotice]);
  const createLineAlert = useCallback((price: number) => {
    const alert: PriceAlert = {
      id: crypto.randomUUID(), symbol, condition: "touch", price,
      note: "horizontal line", state: "active", createdAt: Date.now(), fromDrawing: true,
    };
    setAlerts((prev) => [alert, ...prev]);
    showNotice(`Alert set — ${info.label} touches your line at ${formatAlertPrice(price)}.`);
  }, [symbol, info.label, showNotice]);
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
    setAlerts((prev) => prev.map((a) =>
      a.id === id ? { ...a, state: a.state === "paused" ? "active" : "paused" } : a));
  }, []);
  const rearm = useCallback((id: string) => {
    alertPrevPrices.current.delete(id);
    setAlerts((prev) => prev.map((a) => (a.id === id ? rearmAlert(a) : a)));
  }, []);
  const requestNotifications = useCallback(() => {
    if (!("Notification" in window)) { setNotifPermission("unsupported"); return; }
    void Notification.requestPermission().then((p) => {
      setNotifPermission(p);
      showNotice(p === "granted"
        ? "Browser notifications on while this browser is running."
        : "Notifications not enabled — in-app banners still show while Charts is open.");
    }).catch(() => setNotifPermission(Notification.permission));
  }, [showNotice]);

  // Share chart (v0.12.0): image = exactly the visible chart canvas plus
  // a branded footer strip; link = view settings only (symbol, timeframe,
  // CLATS on/off), never drawings/watchlist/alerts/account data.
  const shareView = { symbol, interval, clats: showClats };
  const copyShareLink = useCallback(async () => {
    const url = `${window.location.origin}${window.location.pathname}${encodeShareHash(shareView)}`;
    try {
      await navigator.clipboard.writeText(url);
      showNotice("Share link copied — drawings not included.");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showNotice("Share link copied — drawings not included.");
      } catch {
        showNotice(`Copy this share link: ${url}`);
      }
      ta.remove();
    }
    setShareOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, showClats, showNotice]);

  const shareChartImage = useCallback(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>(".chart-wrap canvas");
    if (!canvas || !last) {
      showNotice("Chart is not ready to share yet.");
      return;
    }
    try {
      const dpr = window.devicePixelRatio || 1;
      const lines = shareFooterLines({
        symbolLabel: info.label, symbol, interval,
        price: last.close, capturedAt: Date.now(),
        replay: replay ? { barTime: last.time } : null,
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
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: `${info.label} ${interval} — ChartedLife Charts` });
        showNotice(replay ? "Replay chart image shared — stamped REPLAY." : "Chart image shared.");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        showNotice(replay ? "Replay chart image downloaded — stamped REPLAY." : "Chart image downloaded.");
      }
      setShareOpen(false);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // user closed share sheet
      showNotice(`Share image failed: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, showClats, info.label, last, replay, showNotice]);
  const activeAlertCount = alerts.filter((a) => a.state === "active").length;

  const gaps = useMemo(
    () => findGaps(displayCandles, INTERVAL_MS[interval]),
    [displayCandles, interval],
  );
  const currentToolLabel =
    TOOL_GROUPS.flatMap((g) => g.tools).find((t) => t.id === tool)?.label ?? "Cursor";
  const togglePanel = (panel: NonNullable<typeof openPanel>) =>
    setOpenPanel((prev) => (prev === panel ? null : panel));

  // Search closes itself when nothing was typed: outside tap, blur,
  // or Escape collapses it back to the icon and stays on this page.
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

  // Collapsed controls: panels close on outside tap or Escape, like a
  // native trading app. Selection handlers close their own panel.
  useEffect(() => {
    if (!openPanel) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-panel-root]")) setOpenPanel(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPanel(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openPanel]);

  const pulseRows = watchlist
    .map((sym) => ({ sym, info: symbolInfo(sym), ticker: symbolInfo(sym).pair ? tickers[symbolInfo(sym).pair!] : undefined }))
    .filter((r) => r.ticker);
  const pulseAvg = pulseRows.length
    ? pulseRows.reduce((a, r) => a + r.ticker!.changePct, 0) / pulseRows.length
    : null;
  const pulseBest = pulseRows.length ? [...pulseRows].sort((a, b) => b.ticker!.changePct - a.ticker!.changePct)[0] : null;
  const pulseWorst = pulseRows.length ? [...pulseRows].sort((a, b) => a.ticker!.changePct - b.ticker!.changePct)[0] : null;
  const pulseMood = pulseAvg === null ? "Waiting for live data" : pulseAvg > 0.5 ? "Risk-on" : pulseAvg < -0.5 ? "Risk-off" : "Balanced";

  return (
    <div className="app" style={topStackH ? ({ "--top-stack-h": `${topStackH}px` } as React.CSSProperties) : undefined}>
      <div className="top-stack" ref={topStackRef}>
      <header>
        <button
          className="symbol-btn"
          onClick={() => { setSearchExpanded(true); setSearchOpen(true); window.setTimeout(() => searchRef.current?.focus(), 60); }}
          title="Search symbol"
        >
          <strong>{info.label}</strong>
          <span>{interval}{last ? ` · ${last.close.toLocaleString()}` : ""}</span>
        </button>
        <div data-search-root className={searchExpanded ? "search-box expanded" : "search-box collapsed"}>
          {!searchExpanded && (
            <button
              className="search-icon-btn"
              aria-label="Search symbol"
              title="Search symbol"
              onClick={() => { setSearchExpanded(true); setSearchOpen(true); window.setTimeout(() => searchRef.current?.focus(), 60); }}
            >
              <Icon name="search" />
            </button>
          )}
          <input
            ref={searchRef}
            value={query}
            placeholder="Search symbol…"
            aria-label="Symbol search"
            onFocus={() => { setSearchExpanded(true); setSearchOpen(true); }}
            onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); setSearchError(null); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
              if (e.key === "Enter" && searchResults[0]) void switchSymbol(searchResults[0]);
            }}
          />
          {searchExpanded && (
            <button className="search-cancel" aria-label="Close search" onClick={closeSearch}><Icon name="close" /></button>
          )}
          {searchOpen && (
            <>
            <button className="panel-backdrop" aria-label="Close search" onClick={closeSearch} />
            <div className="search-results" role="listbox">
              {!query.trim() && <div className="search-note search-popular">Popular</div>}
              {searchBusy && <div className="search-note">Checking symbol on Binance…</div>}
              {searchError && <div className="search-note search-error" role="alert">{searchError}</div>}
              {query.trim() && searchResults.length > 0 && !searchResults.some((s) => s.verified !== false || validated.has(s.symbol)) && (
                <div className="search-note">No verified match. Tap to check on Binance.</div>
              )}
              {searchResults.map((s) => {
                const t = !replay && s.pair ? tickers[s.pair] : undefined;
                return (
                  <div key={s.symbol} className="search-row">
                    <button className={`search-main${s.symbol === symbol ? " current" : ""}`} aria-current={s.symbol === symbol || undefined} onClick={() => void switchSymbol(s)}>
                      <span>{s.label}{s.symbol === symbol ? " · current" : ""}</span>
                      <small className={t ? (t.changePct >= 0 ? "chg-up" : "chg-down") : ""}>{t ? `${t.price.toLocaleString()} (${t.changePct >= 0 ? "+" : ""}${t.changePct.toFixed(2)}% 24h)` : validated.has(s.symbol) ? "Verified · Binance live" : s.note}</small>
                    </button>
                    <button
                      className="icon-btn"
                      disabled={!s.pair || (s.verified === false && !validated.has(s.symbol) && !watchlist.includes(s.symbol))}
                      title={!s.pair ? "Feed not connected — cannot add yet"
                        : s.verified === false && !validated.has(s.symbol) && !watchlist.includes(s.symbol)
                          ? "Tap the result to verify this pair first" : undefined}
                      aria-label={watchlist.includes(s.symbol) ? `Remove ${s.label} from watchlist`
                        : s.verified === false && !validated.has(s.symbol)
                          ? `${s.label} not verified — tap the result to check it before adding`
                          : `Add ${s.label} to watchlist`}
                      onClick={() => toggleWatchlist(s.symbol)}
                    >
                      <Icon name={watchlist.includes(s.symbol) ? "starFilled" : "star"} />
                    </button>
                  </div>
                );
              })}
              {searchResults.length === 0 && (
                <div className="search-note">No results. Try a ticker like SOL or a pair like SOLUSDT.</div>
              )}
            </div>
            </>
          )}
        </div>
        <button
          className={watchlistOpen ? "watchlist-btn active" : "watchlist-btn"}
          aria-label="Watchlist"
          onClick={() => setWatchlistOpen(!watchlistOpen)}
          aria-expanded={watchlistOpen}
        >
          <Icon name="star" size={18} /><span className="watchlist-label">Watchlist</span>
        </button>
        <button
          className="profile-btn"
          aria-label={cloudUser ? `Profile ${cloudUser.email ?? "signed in"}` : profile ? `Profile ${profile}` : "Sign in"}
          aria-expanded={profileOpen}
          onClick={() => setProfileOpen(!profileOpen)}
        >
          {cloudUser ? (cloudUser.email ?? "C").slice(0, 1).toUpperCase() : profile ? profile.slice(0, 1).toUpperCase() : <><Icon name="user" size={18} /><span className="signin-label">Sign in</span></>}
        </button>
        <div className={`status status-${replay ? "replay" : status}`}>
          <span className="dot" /> {replay ? "REPLAY" : status}
        </div>
      </header>
      {(replay || replayPicking) && last ? (
        <section className="pulse-strip pulse-replay" aria-label="Bar Replay status">
          <span className="pulse-tag">Replay</span>
          <strong>{last.close.toLocaleString()}</strong>
          <span className="pulse-live">
            {replay
              ? `${new Date(last.time).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · alerts paused`
              : "Pick a candle to start · not live prices in replay"}
          </span>
        </section>
      ) : (
      <section className="pulse-strip" aria-label="Charted Pulse">
        <span className="pulse-tag">Pulse</span>
        <strong>{last ? last.close.toLocaleString() : "—"}</strong>
        <span className="pulse-live">{status === "live" ? (symbol === "XAUUSDT" ? "Live · GOLD perp" : "Live · Binance") : status === "not-connected" ? "Feed not connected" : status === "reconnecting" ? "Reconnecting…" : "Loading…"}</span>
        <span
          className={pulseAvg === null ? "pulse-mood" : pulseAvg >= 0 ? "chg-up" : "chg-down"}
          title="Simple average of 24h changes across your watchlist"
        >
          {pulseAvg === null ? pulseMood : <>{pulseMood}<span className="pulse-avg"> · watchlist avg {pulseAvg >= 0 ? "+" : ""}{pulseAvg.toFixed(2)}% 24h</span></>}
        </span>
        {pulseBest && (
          <button className="pulse-chip" aria-label={`Strongest in your watchlist: ${pulseBest.info.label}`} title="Strongest in your watchlist, 24h" onClick={() => void switchSymbol(pulseBest.info)}>
            <small>Strongest</small>
            <b>{pulseBest.info.label}</b>
            <span className={pulseBest.ticker!.changePct >= 0 ? "chg-up" : "chg-down"}>{pulseBest.ticker!.changePct >= 0 ? "+" : ""}{pulseBest.ticker!.changePct.toFixed(2)}%</span>
          </button>
        )}
        {pulseWorst && pulseWorst.sym !== pulseBest?.sym && (
          <button className="pulse-chip" aria-label={`Weakest in your watchlist: ${pulseWorst.info.label}`} title="Weakest in your watchlist, 24h" onClick={() => void switchSymbol(pulseWorst.info)}>
            <small>Weakest</small>
            <b>{pulseWorst.info.label}</b>
            <span className={pulseWorst.ticker!.changePct >= 0 ? "chg-up" : "chg-down"}>{pulseWorst.ticker!.changePct >= 0 ? "+" : ""}{pulseWorst.ticker!.changePct.toFixed(2)}%</span>
          </button>
        )}
        {fxCache && (
          <div className="pulse-fx" title={`Daily reference rates from Frankfurter (blended), fixing ${fxCache.reference.date}. Not live quotes. USD Basket is our equal-weight geometric proxy of EUR/JPY/GBP/CAD/SEK/CHF vs USD, rebased to 100 on ${fxCache.basketBaseDate} — not DXY. KWD hint mixes the daily FX reference with the live USD price, so it is approximate. 1 KWD = ${(1 / fxCache.reference.usdKwd).toFixed(3)} USD.`}>
            <span className="pulse-fx-item"><small>USD/KWD</small><b>{fxCache.reference.usdKwd.toFixed(4)}</b></span>
            {last && symbol.endsWith("USDT") && (
              <span className="pulse-fx-item"><small>≈ KWD</small><b>{(last.close * fxCache.reference.usdKwd).toLocaleString(undefined, { maximumFractionDigits: last.close * fxCache.reference.usdKwd >= 100 ? 0 : 2 })}</b></span>
            )}
            <span className="pulse-fx-item"><small>USD Basket</small><b>{basketLevel(fxCache).toFixed(1)}</b><span className={fxCache.reference.basketChangePct >= 0 ? "chg-up" : "chg-down"}>{fxCache.reference.basketChangePct >= 0 ? "+" : ""}{fxCache.reference.basketChangePct.toFixed(2)}%</span></span>
            <span className="pulse-fx-note">daily ref · {new Date(`${fxCache.reference.date}T00:00:00Z`).toLocaleDateString([], { day: "numeric", month: "short", timeZone: "UTC" })}{fxStale ? " · stale" : ""} · not DXY · Frankfurter</span>
          </div>
        )}
      </section>
      )}
      </div>
      {profileOpen && (
        <div className="profile-panel" role="dialog" aria-label="Profile">
          <button className="option" data-panel-root onClick={() => { setProfileOpen(false); setOpenPanel("plan"); }}>
            Decision Desk — coming soon
          </button>
          {cloudUser ? (
            <>
              <h3>{cloudUser.email ?? "Signed in"}</h3>
              <p>Signed in. Watchlist, drawings, alerts and settings sync to your account and follow you across devices.</p>
              {syncMsg && <p role="status">{syncMsg.replace(/\.$/, "")}{syncAt ? ` ${new Date(syncAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}</p>}
              <button className="option" onClick={exportMyData}>Export my data (JSON)</button>
              <button className="option" onClick={() => { void signOutCloud(); setProfileOpen(false); }}>Sign out</button>
              {!confirmDelete ? (
                <button className="danger-link" onClick={() => setConfirmDelete(true)}>Delete my cloud data</button>
              ) : (
                <>
                  <p>Delete your synced watchlist, drawings, alerts and settings from the cloud and sign out? This cannot be undone. Export first if you want a copy. To delete the account itself, email chartedlife221@gmail.com.</p>
                  <button className="option danger" onClick={() => void deleteMyCloudData()}>Yes, delete cloud data</button>
                  <button className="option" onClick={() => setConfirmDelete(false)}>Cancel</button>
                </>
              )}
            </>
          ) : (
            <>
              <h3>Sign in</h3>
              <p>Keep your watchlist, drawings and layouts when you change device. Guest use stays free, no account wall.</p>
              <button className="option selected" onClick={() => { void signInWithGoogle().then((e) => setAuthMsg(e)); }}>
                Continue with Google
              </button>
              <input
                value={authEmail}
                placeholder="Email for magic link"
                aria-label="Email for magic link"
                type="email"
                onChange={(e) => setAuthEmail(e.target.value)}
              />
              <button className="option" onClick={() => {
                if (!authEmail.trim()) { setAuthMsg("Enter your email first."); return; }
                void signInWithEmail(authEmail.trim()).then((e) => setAuthMsg(e ?? "Magic link sent — check your email."));
              }}>
                Email me a magic link
              </button>
              {authMsg && <p role="status">{authMsg}</p>}
              <p>Or save a local profile on this device only:</p>
              <input
                value={profileDraft}
                placeholder="Your name"
                aria-label="Your name"
                maxLength={40}
                onChange={(e) => setProfileDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") signInLocal(); }}
              />
              <button className="option" onClick={signInLocal}>Save local profile</button>
              {profile && <button className="option" onClick={signOutLocal}>Sign out local profile ({profile})</button>}
            </>
          )}
          {!cloudUser && <button className="option" onClick={exportMyData}>Export my data (JSON)</button>}
          <p>
            <button className="footer-link" onClick={() => openLegal("privacy")}>Privacy Policy</button>
            <button className="footer-link" onClick={() => openLegal("terms")}>Terms of Use</button>
          </p>
          <button className="icon-btn drawer-close" aria-label="Close profile" onClick={() => setProfileOpen(false)}><Icon name="close" /></button>
        </div>
      )}

      {openPanel && (
        <button className="panel-backdrop" aria-label="Close panel" onClick={() => setOpenPanel(null)} />
      )}
      <div className="control-bar" data-panel-root>
        <button
          className="pill"
          onClick={() => togglePanel("timeframe")}
          aria-expanded={openPanel === "timeframe"}
          aria-haspopup="true"
        >
          {interval}<span className="chev"><Icon name="chevron" size={16} /></span>
        </button>
        <button
          className="pill"
          onClick={() => togglePanel("indicators")}
          aria-expanded={openPanel === "indicators"}
          aria-haspopup="true"
        >
          Indicators{(indicators.showEma || indicators.showRsi || indicators.showMacd || indicators.showVwap || showClats || askMarks.length > 0) && <span className="active-dot" />}
        </button>
        <button
          className={askOpen ? "pill on" : "pill"}
          onClick={() => {
            if (replay) { showNotice("Ask CLATS is off during Bar Replay — exit replay to ask."); return; }
            setAskOpen((o) => !o); setAskMinimized(false);
          }}
          aria-pressed={askOpen}
        >
          Ask CLATS{askMarks.length > 0 && <span className="active-dot" />}
        </button>
        {(tool !== "cursor" || selected) && (
          <button
            className="pill"
            onClick={() => togglePanel("style")}
            aria-expanded={openPanel === "style"}
            aria-haspopup="true"
          >
            <span className="style-dot" style={{ background: activeStyle.color }} />
            Draw style
          </button>
        )}

        {openPanel === "timeframe" && (
          <div className="panel panel-timeframe" role="menu" aria-label="Timeframe">
            <div className="panel-head"><h3>Timeframe</h3><button className="panel-close" aria-label="Close Timeframe panel" onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
            <div className="panel-grid">
              {INTERVALS.map((i) => (
                <button
                  key={i}
                  className={i === interval ? "option selected" : "option"}
                  onClick={() => { exitReplay(); setCandles([]); setStatus("loading"); setInterval(i); setOpenPanel(null); }}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>
        )}

        {openPanel === "indicators" && (
          <div className="panel" role="menu" aria-label="Indicators">
            <div className="panel-head"><h3>Indicators</h3><button className="panel-close" aria-label="Close Indicators panel" onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
            <div className="ind-row">
              <button type="button" className="ind-main" aria-pressed={indicators.showEma}
                onClick={() => patchIndicators({ showEma: !indicators.showEma })}>
                <span>EMA<small className="toggle-sub">Fast / slow periods</small></span>
                <span className={indicators.showEma ? "toggle on" : "toggle"} aria-hidden="true" />
              </button>
              <label>Fast<input type="number" min={1} max={200} inputMode="numeric" aria-label="EMA fast period"
                value={indicators.emaFast} onChange={(e) => patchIndicators({ emaFast: Number(e.target.value) })} /></label>
              <label>Slow<input type="number" min={2} max={200} inputMode="numeric" aria-label="EMA slow period"
                value={indicators.emaSlow} onChange={(e) => patchIndicators({ emaSlow: Number(e.target.value) })} /></label>
            </div>
            <div className="ind-row">
              <button type="button" className="ind-main" aria-pressed={indicators.showVwap}
                onClick={() => patchIndicators({ showVwap: !indicators.showVwap })}>
                <span>VWAP<small className="toggle-sub">Anchored to the UTC day (24/7 market, no exchange session)</small></span>
                <span className={indicators.showVwap ? "toggle on" : "toggle"} aria-hidden="true" />
              </button>
            </div>
            <div className="ind-row">
              <button type="button" className="ind-main" aria-pressed={indicators.showRsi}
                onClick={() => patchIndicators({ showRsi: !indicators.showRsi })}>
                <span>RSI<small className="toggle-sub">Momentum pane, 30 / 70 guides</small></span>
                <span className={indicators.showRsi ? "toggle on" : "toggle"} aria-hidden="true" />
              </button>
              <label>Period<input type="number" min={1} max={100} inputMode="numeric" aria-label="RSI period"
                value={indicators.rsiPeriod} onChange={(e) => patchIndicators({ rsiPeriod: Number(e.target.value) })} /></label>
            </div>
            <div className="ind-row">
              <button type="button" className="ind-main" aria-pressed={indicators.showMacd}
                onClick={() => patchIndicators({ showMacd: !indicators.showMacd })}>
                <span>MACD<small className="toggle-sub">Histogram + MACD / signal lines pane</small></span>
                <span className={indicators.showMacd ? "toggle on" : "toggle"} aria-hidden="true" />
              </button>
              <label>Fast<input type="number" min={1} max={100} inputMode="numeric" aria-label="MACD fast period"
                value={indicators.macdFast} onChange={(e) => patchIndicators({ macdFast: Number(e.target.value) })} /></label>
              <label>Slow<input type="number" min={2} max={200} inputMode="numeric" aria-label="MACD slow period"
                value={indicators.macdSlow} onChange={(e) => patchIndicators({ macdSlow: Number(e.target.value) })} /></label>
              <label>Signal<input type="number" min={1} max={100} inputMode="numeric" aria-label="MACD signal period"
                value={indicators.macdSignal} onChange={(e) => patchIndicators({ macdSignal: Number(e.target.value) })} /></label>
            </div>
            <div className="toggle-row" onClick={toggleClats}>
              <span>
                CLATS marks{!showClats && askMarks.length > 0 ? " (Ask marks showing)" : ""}
                <small className="toggle-sub">Zones, S/R levels and structure. Turning off clears Ask marks too — chart goes clean. Analysis only, not advice. S/R = support/resistance, FVG = fair value gap, OB = order block, BOS/CHoCH = structure breaks.</small>
              </span>
              <button
                className={showClats || askMarks.length > 0 ? "toggle on" : "toggle"}
                aria-label="Toggle CLATS marks"
                aria-pressed={showClats || askMarks.length > 0}
              />
            </div>
          </div>
        )}

        {openPanel === "style" && (
          <div className="panel panel-style" role="menu" aria-label="Drawing style">
            <div className="panel-head"><h3>{selected ? "Selected drawing style (this drawing only)" : "Next drawing style"}</h3><button className="panel-close" aria-label="Close style panel" onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
            <div className="swatches">
              {COLORS.map((c) => (
                <button
                  key={c}
                  className={`swatch${activeStyle.color === c ? " active" : ""}`}
                  style={{ background: c }}
                  aria-label={`Color ${c}`}
                  onClick={() => applyStyle({ color: c })}
                />
              ))}
            </div>
            <div className="panel-group-label">Width</div>
            <div className="panel-grid">
              {WIDTHS.map((w) => (
                <button
                  key={w}
                  className={activeStyle.width === w ? "option selected" : "option"}
                  onClick={() => applyStyle({ width: w })}
                >
                  {w}px
                </button>
              ))}
            </div>
            <div className="panel-group-label">Line</div>
            <div className="panel-grid">
              {LINE_STYLES.map((ls) => (
                <button
                  key={ls.id}
                  className={activeStyle.lineStyle === ls.id ? "option selected" : "option"}
                  onClick={() => applyStyle({ lineStyle: ls.id })}
                >
                  {ls.label}
                </button>
              ))}
            </div>
            <DrawingSettings kind={selected?.kind ?? tool} style={activeStyle} colors={COLORS}
              onPatch={(patch) => applyStyle(patch)} />
          </div>
        )}
        {openPanel === "plan" && (
          <div className="panel panel-plan" role="menu" aria-label="Decision Desk plan">
            <div className="panel-head"><h3>Decision Desk</h3><button className="panel-close" aria-label="Close Decision Desk panel" onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
            <p className="plan-note">
              Plan-first trading is coming to ChartedLife. The plan tool
              is not active yet — this space is reserved for it.
            </p>
            <p className="plan-note">
              Shadow outcomes are hypothetical and may differ materially from
              executable broker fills. The assumptions used are shown.
            </p>
          </div>
        )}
      </div>

      <div className="symbol-line">
        <strong>{info.label}</strong> · {interval}
        {last && <> · {replay ? "replay" : "last"} {last.close.toLocaleString()}</>}
        <span className="note">{info.verified === false && validated.has(symbol) ? "Binance live (checked on tap)" : info.note}</span>
        {gaps.length > 0 && (
          <span className="gap-note" role="status">
            ⚠ data gap: {gaps.length} missing candle{gaps.length === 1 ? "" : "s"}
          </span>
        )}
        {clats && (
          <span className="clats-note" role="status">
            CLATS: {clats.notes.length > 0 && clats.marks.length === 0
              ? clats.notes[0]
              : `structure ${clats.structure} · ${clats.marks.length} marks`}
          </span>
        )}
        {!watchlist.includes(symbol) && (
          <button className="mini-btn" onClick={() => toggleWatchlist(symbol)}>Add to watchlist</button>
        )}
      </div>

      {gaps.length > 0 && (
        <div className="status-line" role="status">
          Data gap: {gaps.length} missing candle{gaps.length === 1 ? "" : "s"} in loaded history.
        </div>
      )}
      <div className="content">
        <main
          onPointerDownCapture={(e) => {
            // Panel open: first tap outside a panel root only closes
            // it — never also pans/draws on the chart underneath.
            if (openPanel && !(e.target as HTMLElement).closest("[data-panel-root]")) {
              e.stopPropagation();
              setOpenPanel(null);
            }
          }}
          className={replay ? "replay-active" : undefined}
          style={replay && replayReserve > 0
            ? ({ "--replay-reserve": `${replayReserve}px` } as React.CSSProperties)
            : undefined}
        >
          {info.pair ? (
            <ChartCanvas
              key={`${symbol}-${interval}`}
              candles={displayCandles}
              interval={interval}
              tool={tool}
              onToolChange={setTool}
              drawings={drawings}
              onDrawingsChange={updateDrawings}
              selectedId={selectedId}
              onSelect={setSelectedId}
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
            />
          ) : (
            <div className="empty">
              <h2>{info.label} feed not connected yet</h2>
              <p>
                No fake data here. DXY needs a licensed provider feed through the
                API gateway (keys stay server-side). See the README roadmap.
              </p>
            </div>
          )}
          {overlay.length > 0 && (() => {
            const labels = overlay.map((d) => d.text ?? "");
            const hasRS = labels.some((t) => /^[RS] /.test(t) || t.includes("zone"));
            const hasTrend = overlay.some((d) => d.kind === "trendline" || d.kind === "channel");
            const text = hasRS
              ? "R/S · dashed nearest · tap mark"
              : hasTrend ? "CLATS trendlines · tap mark"
              : "CLATS marks · tap mark";
            const legendKey = `${symbol}:${text}`;
            if (legendDismissed === legendKey) return null;
            return (
              <div className="clats-legend" aria-label="CLATS legend">
                <span>{text}</span>
                <button aria-label="Dismiss legend" onClick={() => setLegendDismissed(legendKey)}><Icon name="close" size={14} /></button>
              </div>
            );
          })()}
          {selected && selectedBounds && !draggingDrawing && tool === "cursor" && !askOpen && !openPanel && (
            <DrawingToolbar
              drawing={selected}
              bounds={selectedBounds}
              colors={COLORS}
              onPatch={patchSelected}
              onClone={cloneSelected}
              onDelete={deleteSelected}
            />
          )}
          {undo && (
            <div className="undo-toast" role="status">
              <span>{undo.label}</span>
              <button onClick={() => {
                window.clearTimeout(undoTimer.current);
                updateDrawings(undo.drawings);
                setSelectedId(undo.selectedId);
                setUndo(null);
              }}>Undo</button>
              <button aria-label="Dismiss" onClick={() => setUndo(null)}><Icon name="close" size={18} /></button>
            </div>
          )}
          {notice && !undo && (
            <div className="undo-toast" role="status">
              <span>{notice}</span>
              <button aria-label="Dismiss" onClick={() => setNotice(null)}><Icon name="close" size={18} /></button>
            </div>
          )}
          {watchUndo && (
            <div className="undo-toast" role="status">
              <span>{symbolInfo(watchUndo.sym).label} removed from watchlist</span>
              <button onClick={() => {
                setWatchlist((prev) => {
                  if (prev.includes(watchUndo.sym)) return prev;
                  const next = [...prev];
                  next.splice(Math.min(watchUndo.index, next.length), 0, watchUndo.sym);
                  return next;
                });
                setWatchUndo(null);
              }}>Undo</button>
              <button aria-label="Dismiss" onClick={() => setWatchUndo(null)}><Icon name="close" size={16} /></button>
            </div>
          )}
          {alertUndo && (
            <div className="undo-toast" role="status">
              <span>Alert deleted</span>
              <button onClick={() => { setAlerts((prev) => [alertUndo, ...prev]); setAlertUndo(null); }}>Undo</button>
              <button aria-label="Dismiss" onClick={() => setAlertUndo(null)}><Icon name="close" size={16} /></button>
            </div>
          )}
          {alertToast && (
            <div className="undo-toast alert-toast" role="alert">
              <span>{alertToast}</span>
              <button onClick={() => { setAlertToast(null); setAlertsOpen(true); }}>View</button>
              <button aria-label="Dismiss alert" onClick={() => setAlertToast(null)}><Icon name="close" size={18} /></button>
            </div>
          )}
          {askOpen && (
            <AskPanel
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
          {selectedMark && (
            <div className="clats-card" role="dialog" aria-label="Why CLATS drew this">
              <div className="clats-card-head">
                <strong>{selectedMark.label}</strong>
                <span className={`clats-status clats-${selectedMark.status}`}>{selectedMark.status}</span>
              </div>
              <p>{selectedMark.reason}</p>
              <p className="clats-disclaimer">CLATS describes the chart. It does not tell you to buy or sell.</p>
              <div className="clats-card-actions">
                <button className="option" onClick={copyMark}>Copy to my drawings</button>
                <button className="option" onClick={() => setSelectedId(null)}>Close</button>
              </div>
            </div>
          )}
          <div className="tool-rail" data-panel-root aria-label="Drawing rail">
            <button
              className={tool === "cursor" ? "rail-btn on" : "rail-btn"}
              onClick={() => chooseTool("cursor")}
              aria-label="Cursor — cancel drawing tool"
              aria-pressed={tool === "cursor"}
              title="Cursor"
            >
              <Icon name="cursor" />
            </button>
            <button
              className={tool !== "cursor" ? "rail-btn on" : "rail-btn"}
              onClick={() => togglePanel("tools")}
              aria-expanded={openPanel === "tools"}
              aria-haspopup="true"
              aria-label={`Drawing tools, current: ${currentToolLabel}`}
              title={currentToolLabel}
            >
              <Icon name={TOOL_ICONS[tool]} />
            </button>
            <button
              className={tool === "fib" ? "rail-btn on" : "rail-btn"}
              onClick={() => chooseTool("fib")}
              aria-label="Fibonacci — tap again to deselect"
              aria-pressed={tool === "fib"}
              title="Fibonacci"
            >
              <Icon name="fib" />
            </button>
            <button
              className={tool === "hline" ? "rail-btn on" : "rail-btn"}
              onClick={() => chooseTool("hline")}
              aria-label="Horizontal line — tap again to deselect"
              aria-pressed={tool === "hline"}
              title="Horizontal line"
            >
              <Icon name="hline" />
            </button>
            <button
              className={tool === "text" ? "rail-btn on" : "rail-btn"}
              onClick={() => chooseTool("text")}
              aria-label="Text — tap again to deselect"
              aria-pressed={tool === "text"}
              title="Text"
            >
              <Icon name="text" />
            </button>
            <button
              className={replay || replayPicking ? "rail-btn on replay-rail-btn" : "rail-btn replay-rail-btn"}
              onClick={startReplayPicking}
              aria-pressed={replay !== null}
              aria-label={replay ? "Exit Bar Replay" : "Bar Replay — free, tap a candle to start"}
              title="Bar Replay (free)"
            >
              <Icon name="replay" />
            </button>
            <button
              className={shareOpen ? "rail-btn on share-rail-btn" : "rail-btn share-rail-btn"}
              onClick={() => { setShareOpen((o) => !o); setOpenPanel(null); }}
              aria-expanded={shareOpen}
              aria-label="Share chart image or link"
              title="Share chart (free)"
            >
              <Icon name="share" />
            </button>
            <button
              className={alertsOpen ? "rail-btn on alerts-rail-btn" : "rail-btn alerts-rail-btn"}
              onClick={() => { setAlertsOpen((o) => !o); setOpenPanel(null); }}
              aria-expanded={alertsOpen}
              aria-label={`Price alerts, ${activeAlertCount} active`}
              title="Free price alerts"
            >
              <Icon name="bell" />{activeAlertCount > 0 && <span className="alert-count">{activeAlertCount}</span>}
            </button>
            {openPanel === "tools" && (
              <div className="panel tools-sheet" role="menu" aria-label="Drawing tools">
                <div className="panel-head"><h3>Drawing tools</h3><button className="panel-close" aria-label="Close Drawing tools panel" onClick={() => setOpenPanel(null)}><Icon name="close" size={18} /></button></div>
                {TOOL_GROUPS.map((g) => (
                  <div key={g.label}>
                    <div className="panel-group-label">{g.label}</div>
                    <div className="panel-grid">
                      {g.tools.map((t) => (
                        <button
                          key={t.id}
                          className={t.id === tool ? "option selected" : "option"}
                          aria-pressed={t.id === tool}
                          onClick={() => chooseTool(t.id)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {drawings.some((d) => d.hidden) && (
                  <>
                    <div className="panel-group-label">Hidden drawings ({drawings.filter((d) => d.hidden).length})</div>
                    <div className="hidden-list">
                    {drawings.filter((d) => d.hidden).map((d) => (
                      <div key={d.id} className="hidden-row">
                        <span className="hidden-label">
                          <span className="hidden-dot" style={{ background: drawingStyle(d).color }} />
                          {d.kind} · {d.a.price.toLocaleString()}{d.locked ? " · locked" : ""}{d.text ? ` · ${d.text}` : ""}
                        </span>
                        <button className="mini-btn" onClick={() => {
                          updateDrawings(drawings.map((x) => (x.id === d.id ? { ...x, hidden: false } : x)));
                          setSelectedId(d.id);
                          setOpenPanel(null);
                        }}>Show</button>
                      </div>
                    ))}
                    </div>
                  </>
                )}
                <div className="sheet-actions">
                  <button
                    className="option"
                    onClick={() => { deleteSelected(); setOpenPanel(null); }}
                    disabled={!selected || !!selectedMark}
                  >
                    Delete selected
                  </button>
                  <button
                    className="option"
                    onClick={() => {
                      const locked = drawings.filter((d) => d.locked);
                      offerUndo(locked.length ? "Unlocked drawings cleared" : "All drawings cleared");
                      updateDrawings(locked);
                      setSelectedId(null); setOpenPanel(null);
                      if (locked.length) showNotice(`${locked.length} locked drawing${locked.length === 1 ? "" : "s"} kept — unlock to delete.`);
                    }}
                    disabled={drawings.length === 0}
                  >
                    Clear all
                  </button>
                </div>
              </div>
            )}
          </div>
          {shareOpen && (
            <div className="share-panel" role="dialog" aria-label="Share chart">
              <div className="drawer-head">
                <strong>Share chart</strong>
                <button className="icon-btn drawer-close" aria-label="Close share" onClick={() => setShareOpen(false)}><Icon name="close" size={18} /></button>
              </div>
              <p className="alerts-note">
                Image shows the chart exactly as you see it{replay ? ", stamped REPLAY with the bar date" : ""},
                with a ChartedLife footer. The link shares this symbol,
                timeframe and CLATS setting only — drawings, watchlist and
                alerts are never in the link.
              </p>
              <button className="option selected alerts-create" onClick={() => void shareChartImage()}>
                {shareImageButtonLabel(shareMode)}
              </button>
              <button className="option alerts-create" onClick={() => void copyShareLink()}>
                Copy share link
              </button>
            </div>
          )}
          {replayPicking && !replay && (
            <div className="replay-pick" role="status">
              <span>Bar Replay — tap a candle to start there. {candles.length} bars loaded.</span>
              <button onClick={() => enterReplay()}>Start 100 bars back</button>
              <button aria-label="Cancel replay start" onClick={() => setReplayPicking(false)}><Icon name="close" size={18} /></button>
            </div>
          )}
          {replay && last && (
            <div className="replay-bar" ref={replayBarRef} role="group" aria-label="Bar Replay controls">
              <div className="replay-info">
                <span>
                  Bar {replay.state.index + 1}/{replay.state.total}
                  {" · "}{replayRemaining(replay.state)} left
                  {replayAtEnd(replay.state) ? " · end — exit for live" : ""}
                </span>
              </div>
              <input
                className="replay-scrub"
                type="range"
                min={0}
                max={replay.state.total - 1}
                value={replay.state.index}
                aria-label="Replay position"
                onChange={(e) => setReplay((r) => (r ? { ...r, state: replaySeek(r.state, Number(e.target.value)) } : r))}
              />
              <div className="replay-controls">
                <button aria-label="Step back one bar"
                  onClick={() => setReplay((r) => (r ? { ...r, state: replayStepBack(r.state) } : r))}><Icon name="stepBack" /></button>
                <button
                  className="replay-play"
                  aria-label={replay.state.playing ? "Pause replay" : "Play replay"}
                  onClick={() => setReplay((r) => (r ? { ...r, state: replaySetPlaying(r.state, !r.state.playing) } : r))}
                ><Icon name={replay.state.playing ? "pause" : "play"} /></button>
                <button aria-label="Step forward one bar"
                  onClick={() => setReplay((r) => (r ? { ...r, state: replayStepForward(r.state) } : r))}><Icon name="stepForward" /></button>
                <button aria-label="Replay speed, tap to change"
                  onClick={() => setReplay((r) => (r ? { ...r, state: replayCycleSpeed(r.state) } : r))}>
                  {replay.state.speed}×
                </button>
                <button className="replay-exit" onClick={exitReplay}>Exit</button>
              </div>
              <small className="replay-note">
                Indicators/CLATS use only bars up to here. Ask and alerts pause until exit.
              </small>
            </div>
          )}
          {error && (
            <div className="overlay" role="alert">
              <h2>Market data unavailable</h2>
              <p>{error}</p>
            </div>
          )}
          {status === "loading" && info.pair && candles.length === 0 && (
            <div className="overlay skeleton" aria-label="Loading candles">
              <div className="skeleton-bars" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <span key={i} style={{ height: `${28 + ((i * 37) % 55)}%` }} />)}</div>
              <p>Loading {info.label}…</p>
            </div>
          )}
        </main>

        {watchlistOpen && (
          <>
          <button className="drawer-backdrop" aria-label="Close watchlist" onClick={() => setWatchlistOpen(false)} />
          <aside className="watchlist-drawer" aria-label="Watchlist">
            <div className="drawer-head">
              <strong>Watchlist ({watchlist.length}) · 24h</strong>
              <button className="icon-btn drawer-close" aria-label="Close watchlist" onClick={() => setWatchlistOpen(false)}><Icon name="close" size={18} /></button>
            </div>
            {watchlist.map((sym) => {
              const s = symbolInfo(sym);
              const t = !replay && s.pair ? tickers[s.pair] : undefined;
              return (
                <div key={sym} className={`watch-row${sym === symbol ? " active" : ""}`}>
                  <button className="search-main" onClick={() => void switchSymbol(s)}>
                    <span>{s.label}</span>
                    <small className={t ? (t.changePct >= 0 ? "chg-up" : "chg-down") : ""}>
                      {t
                        ? `${t.price.toLocaleString()} (${t.changePct >= 0 ? "+" : ""}${t.changePct.toFixed(2)}% 24h)`
                        : validated.has(sym) ? "Verified · Binance live" : s.note}
                    </small>
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Remove ${s.label} from watchlist`}
                    onClick={() => {
                      setWatchUndo({ sym, index: watchlist.indexOf(sym) });
                      toggleWatchlist(sym);
                    }}
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
              );
            })}
            {watchlist.length === 0 && (
              <p className="search-note">Watchlist is empty. Search a symbol and tap the star to add it.</p>
            )}
            <button
              className="option watchlist-add"
              onClick={() => { setWatchlistOpen(false); setSearchExpanded(true); setSearchOpen(true); window.setTimeout(() => searchRef.current?.focus(), 60); }}
            >
              <Icon name="search" size={18} /> Add symbol
            </button>
          </aside>
          </>
        )}
        {alertsOpen && (
          <AlertsPanel
            alerts={alerts}
            symbol={symbol}
            symbolLabel={info.label}
            currentPrice={!replay && info.pair && liveLast ? liveLast.close : null}
            replayPaused={replay !== null}
            hlines={drawings
              .filter((d) => d.kind === "hline" && !d.hidden)
              .map((d) => ({ id: d.id, price: d.a.price, text: d.text }))}
            notifPermission={notifPermission}
            onCreate={createAlert}
            onCreateFromLine={createLineAlert}
            onDelete={deleteAlert}
            onTogglePause={togglePauseAlert}
            onRearm={rearm}
            onRequestNotifications={requestNotifications}
            onClose={() => setAlertsOpen(false)}
          />
        )}
      </div>

      <footer title="Charting and research only — no order placement, no profitability claims. Gold is the Binance XAUUSDT perpetual: tracks gold closely, not spot XAUUSD, trades 24/7. Data may be delayed or interrupted.">
        <span className="footer-copy">Charting only · GOLD = perp · v0.15.2</span>
        <button className="footer-link" onClick={() => openLegal("privacy")}>Privacy</button>
        <button className="footer-link" onClick={() => openLegal("terms")}>Terms</button>
      </footer>
      {legalDoc && <LegalPanel doc={legalDoc} onClose={closeLegal} onSwitch={openLegal} />}
    </div>
  );
}

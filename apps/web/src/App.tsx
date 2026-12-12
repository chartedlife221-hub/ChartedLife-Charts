import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_DRAWING_STYLE, drawingStyle, normalizeSymbolInput,
  type Candle, type Drawing, type DrawingStyle, type Interval, type LineStyle,
} from "@chartedlife/chart-engine";
import { ChartCanvas, type Tool } from "./chart/ChartCanvas.js";
import {
  INTERVALS, SYMBOLS, connectKlines, connectWatchlist, fetchKlines, symbolInfo,
  validateSymbol, type FeedStatus, type SymbolInfo, type Ticker,
} from "./feed/binance.js";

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

const COLORS = [
  "#f0b90b", "#ffffff", "#ffeb3b", "#00e5ff", "#ff40ff",
  "#26a69a", "#ef5350", "#ff9800", "#42a5f5", "#ab47bc",
];
const WIDTHS: DrawingStyle["width"][] = [1, 2, 3];
const LINE_STYLES: { id: LineStyle; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "dashed", label: "Dashed" },
  { id: "dotted", label: "Dotted" },
];
const DEFAULT_WATCHLIST = ["BTCUSDT", "ETHUSDT", "PAXGUSDT", "DXY"];

function loadDrawings(key: string): Drawing[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Drawing[]) : [];
  } catch {
    return [];
  }
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

export function App() {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState<Interval>("15m");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState<FeedStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("cursor");
  const [showEma, setShowEma] = useState(true);
  const [showRsi, setShowRsi] = useState(false);
  const [tickers, setTickers] = useState<Record<string, Ticker>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>(() =>
    loadJson("chartedlife.watchlist", DEFAULT_WATCHLIST));
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [style, setStyle] = useState<DrawingStyle>(() =>
    loadJson("chartedlife.drawingStyle", DEFAULT_DRAWING_STYLE));
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<SymbolInfo[]>(SYMBOLS);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const seqRef = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);

  const info = useMemo(() => symbolInfo(symbol), [symbol]);
  const drawingKey = `chartedlife.drawings.${symbol}.${interval}`;
  const [drawings, setDrawings] = useState<Drawing[]>(() => loadDrawings(drawingKey));

  useEffect(() => {
    setDrawings(loadDrawings(drawingKey));
    setSelectedId(null);
  }, [drawingKey]);

  const updateDrawings = useCallback((d: Drawing[]) => {
    setDrawings(d);
    saveJson(drawingKey, d);
  }, [drawingKey]);

  const watchPairs = useMemo(
    () => watchlist.map((s) => symbolInfo(s).pair).filter((p): p is string => !!p),
    [watchlist],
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
    let closeWs: (() => void) | undefined;
    fetchKlines(info.pair, interval)
      .then((history) => {
        if (seqRef.current !== seq) return;
        setCandles(history);
        closeWs = connectKlines(info.pair!, interval, (c) => {
          if (seqRef.current !== seq) return;
          setCandles((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.time === c.time) return [...prev.slice(0, -1), c];
            if (last && c.time > last.time) return [...prev.slice(-499), c];
            return prev;
          });
        }, (s) => {
          if (seqRef.current === seq) setStatus(s);
        });
      })
      .catch((e: unknown) => {
        if (seqRef.current !== seq) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Failed to load market data.");
      });
    return () => closeWs?.();
  }, [info, interval]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        updateDrawings(drawings.filter((d) => d.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawings, selectedId, updateDrawings]);

  useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => {
      const q = query.trim().toUpperCase();
      const builtins = SYMBOLS.filter(
        (s) => !q || s.symbol.includes(q) || s.label.toUpperCase().includes(q) ||
          (q === "GOLD" && s.symbol === "PAXGUSDT"),
      );
      const normalized = normalizeSymbolInput(query);
      const results = [...builtins];
      if (normalized && !results.some((s) => s.symbol === normalized)) {
        results.push(symbolInfo(normalized));
      }
      setSearchResults(results);
    }, 250);
    return () => window.clearTimeout(id);
  }, [query, searchOpen]);

  const switchSymbol = useCallback(async (target: SymbolInfo) => {
    setSearchError(null);
    if (target.pair && !SYMBOLS.some((s) => s.symbol === target.symbol)) {
      setSearchBusy(true);
      try {
        await validateSymbol(target.pair);
      } catch (e) {
        setSearchBusy(false);
        setSearchError(e instanceof Error ? e.message : "Symbol unavailable.");
        return;
      }
      setSearchBusy(false);
    }
    setSymbol(target.symbol);
    setSearchOpen(false);
    setQuery("");
    setWatchlistOpen(false);
  }, []);

  const toggleWatchlist = useCallback((sym: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym];
      saveJson("chartedlife.watchlist", next);
      return next;
    });
  }, []);

  const selected = drawings.find((d) => d.id === selectedId);
  const activeStyle = selected ? drawingStyle(selected) : style;

  const applyStyle = useCallback((patch: Partial<DrawingStyle>) => {
    setStyle((prev) => {
      const next = { ...(selected ? drawingStyle(selected) : prev), ...patch };
      saveJson("chartedlife.drawingStyle", next);
      return next;
    });
    if (selected) {
      updateDrawings(drawings.map((d) =>
        d.id === selected.id
          ? { ...d,
              ...(patch.color ? { color: patch.color } : {}),
              ...(patch.width ? { width: patch.width } : {}),
              ...(patch.lineStyle ? { lineStyle: patch.lineStyle } : {}) }
          : d));
    }
  }, [drawings, selected, updateDrawings]);

  const last = candles[candles.length - 1];

  return (
    <div className="app">
      <header>
        <button
          className="symbol-btn"
          onClick={() => { setSearchOpen(true); searchRef.current?.focus(); }}
          title="Search symbol"
        >
          <strong>{info.label}</strong>
          <span>{interval}{last ? ` · ${last.close.toLocaleString()}` : ""}</span>
        </button>
        <div className="search-box">
          <input
            ref={searchRef}
            value={query}
            placeholder="Search symbol — BTC, SOL, XRPUSDT…"
            aria-label="Symbol search"
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); setSearchError(null); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") { setSearchOpen(false); setQuery(""); }
              if (e.key === "Enter" && searchResults[0]) void switchSymbol(searchResults[0]);
            }}
          />
          {searchOpen && (
            <div className="search-results" role="listbox">
              {searchBusy && <div className="search-note">Checking symbol on Binance…</div>}
              {searchError && <div className="search-note search-error" role="alert">{searchError}</div>}
              {searchResults.map((s) => {
                const t = s.pair ? tickers[s.pair] : undefined;
                return (
                  <div key={s.symbol} className="search-row">
                    <button className="search-main" onClick={() => void switchSymbol(s)}>
                      <span>{s.label}</span>
                      <small>{t ? `${t.price.toLocaleString()} (${t.changePct >= 0 ? "+" : ""}${t.changePct.toFixed(2)}%)` : s.note}</small>
                    </button>
                    <button
                      className="icon-btn"
                      aria-label={watchlist.includes(s.symbol) ? `Remove ${s.label} from watchlist` : `Add ${s.label} to watchlist`}
                      onClick={() => toggleWatchlist(s.symbol)}
                    >
                      {watchlist.includes(s.symbol) ? "★" : "☆"}
                    </button>
                  </div>
                );
              })}
              {searchResults.length === 0 && (
                <div className="search-note">No match. Try a ticker like SOL or a pair like SOLUSDT.</div>
              )}
            </div>
          )}
        </div>
        <button
          className={watchlistOpen ? "active" : ""}
          onClick={() => setWatchlistOpen(!watchlistOpen)}
          aria-expanded={watchlistOpen}
        >
          ★ Watchlist
        </button>
        <div className={`status status-${status}`}>
          <span className="dot" /> {status}
        </div>
      </header>

      <div className="toolbar">
        <div className="group" aria-label="Timeframe">
          {INTERVALS.map((i) => (
            <button key={i} className={i === interval ? "active" : ""} onClick={() => setInterval(i)}>
              {i}
            </button>
          ))}
        </div>
        <div className="group" aria-label="Indicators">
          <button className={showEma ? "active" : ""} onClick={() => setShowEma(!showEma)}>EMA</button>
          <button className={showRsi ? "active" : ""} onClick={() => setShowRsi(!showRsi)}>RSI</button>
        </div>
      </div>

      <div className="toolbar tools-row" aria-label="Drawing tools">
        {TOOL_GROUPS.map((g) => (
          <div className="group tool-group" key={g.label} aria-label={g.label}>
            <span className="group-label">{g.label}</span>
            {g.tools.map((t) => (
              <button key={t.id} className={t.id === tool ? "active" : ""} onClick={() => setTool(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        ))}
        <div className="group">
          <button
            onClick={() => {
              if (selectedId) updateDrawings(drawings.filter((d) => d.id !== selectedId));
              setSelectedId(null);
            }}
            disabled={!selectedId}
          >
            Delete
          </button>
          <button onClick={() => { updateDrawings([]); setSelectedId(null); }} disabled={drawings.length === 0}>
            Clear
          </button>
        </div>
      </div>

      <div className="toolbar style-row" aria-label="Drawing style">
        <span className="group-label">{selected ? "Selected style" : "Style"}</span>
        <div className="group swatches">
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
        <div className="group" aria-label="Line width">
          {WIDTHS.map((w) => (
            <button key={w} className={activeStyle.width === w ? "active" : ""} onClick={() => applyStyle({ width: w })}>
              {w}px
            </button>
          ))}
        </div>
        <div className="group" aria-label="Line style">
          {LINE_STYLES.map((ls) => (
            <button
              key={ls.id}
              className={activeStyle.lineStyle === ls.id ? "active" : ""}
              onClick={() => applyStyle({ lineStyle: ls.id })}
            >
              {ls.label}
            </button>
          ))}
        </div>
      </div>

      <div className="symbol-line">
        <strong>{info.label}</strong> · {interval}
        {last && <> · last {last.close.toLocaleString()}</>}
        <span className="note">{info.note}</span>
        {!watchlist.includes(symbol) && (
          <button className="mini-btn" onClick={() => toggleWatchlist(symbol)}>☆ Add to watchlist</button>
        )}
      </div>

      <div className="content">
        <main>
          {info.pair ? (
            <ChartCanvas
              key={`${symbol}-${interval}`}
              candles={candles}
              interval={interval}
              tool={tool}
              onToolChange={setTool}
              drawings={drawings}
              onDrawingsChange={updateDrawings}
              selectedId={selectedId}
              onSelect={setSelectedId}
              showEma={showEma}
              showRsi={showRsi}
              style={style}
            />
          ) : (
            <div className="empty">
              <h2>{info.label} feed not connected yet</h2>
              <p>
                No fake data here. DXY and spot XAUUSD need a provider feed through the
                API gateway (keys stay server-side). See the README roadmap.
              </p>
            </div>
          )}
          {error && (
            <div className="overlay" role="alert">
              <h2>Market data unavailable</h2>
              <p>{error}</p>
            </div>
          )}
          {status === "loading" && info.pair && <div className="overlay"><p>Loading candles…</p></div>}
        </main>

        {watchlistOpen && (
          <aside className="watchlist-drawer" aria-label="Watchlist">
            <div className="drawer-head">
              <strong>Watchlist</strong>
              <button className="icon-btn" aria-label="Close watchlist" onClick={() => setWatchlistOpen(false)}>✕</button>
            </div>
            {watchlist.map((sym) => {
              const s = symbolInfo(sym);
              const t = s.pair ? tickers[s.pair] : undefined;
              return (
                <div key={sym} className={`watch-row${sym === symbol ? " active" : ""}`}>
                  <button className="search-main" onClick={() => void switchSymbol(s)}>
                    <span>{s.label}</span>
                    <small>
                      {t
                        ? `${t.price.toLocaleString()} (${t.changePct >= 0 ? "+" : ""}${t.changePct.toFixed(2)}%)`
                        : s.note}
                    </small>
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Remove ${s.label} from watchlist`}
                    onClick={() => toggleWatchlist(sym)}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
            {watchlist.length === 0 && (
              <p className="search-note">Watchlist is empty — search a symbol and tap ☆ to add it.</p>
            )}
          </aside>
        )}
      </div>

      <footer>
        Charting and research only — no order placement, no profitability claims.
        Gold is a PAXG token proxy, not spot XAUUSD. Data may be delayed or interrupted.
      </footer>
    </div>
  );
}

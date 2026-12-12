import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Candle, Drawing, Interval } from "@chartedlife/chart-engine";
import { ChartCanvas, type Tool } from "./chart/ChartCanvas.js";
import {
  INTERVALS, SYMBOLS, connectKlines, connectWatchlist, fetchKlines,
  type FeedStatus, type Ticker,
} from "./feed/binance.js";

const TOOLS: { id: Tool; label: string }[] = [
  { id: "cursor", label: "Cursor" },
  { id: "trendline", label: "Trendline" },
  { id: "hline", label: "H-Line" },
  { id: "vline", label: "V-Line" },
  { id: "rectangle", label: "Rectangle" },
  { id: "fib", label: "Fibonacci" },
  { id: "text", label: "Text" },
];

function loadDrawings(key: string): Drawing[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Drawing[]) : [];
  } catch {
    return [];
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
  const seqRef = useRef(0);

  const info = useMemo(() => SYMBOLS.find((s) => s.symbol === symbol) ?? SYMBOLS[0]!, [symbol]);
  const drawingKey = `chartedlife.drawings.${symbol}.${interval}`;
  const [drawings, setDrawings] = useState<Drawing[]>(() => loadDrawings(drawingKey));

  useEffect(() => {
    setDrawings(loadDrawings(drawingKey));
    setSelectedId(null);
  }, [drawingKey]);

  const updateDrawings = useCallback((d: Drawing[]) => {
    setDrawings(d);
    try {
      localStorage.setItem(drawingKey, JSON.stringify(d));
    } catch {
      /* storage unavailable */
    }
  }, [drawingKey]);

  useEffect(() => connectWatchlist((pair, t) =>
    setTickers((prev) => ({ ...prev, [pair]: t }))), []);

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
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        updateDrawings(drawings.filter((d) => d.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawings, selectedId, updateDrawings]);

  const last = candles[candles.length - 1];

  return (
    <div className="app">
      <header>
        <div className="brand">
          <strong>ChartedLife Charts</strong>
          <span>CLATS-ready · charting only</span>
        </div>
        <div className={`status status-${status}`}>
          <span className="dot" /> {status}
        </div>
      </header>

      <nav className="watchlist" aria-label="Watchlist">
        {SYMBOLS.map((s) => {
          const t = s.pair ? tickers[s.pair] : undefined;
          return (
            <button
              key={s.symbol}
              className={s.symbol === symbol ? "active" : ""}
              onClick={() => setSymbol(s.symbol)}
              title={s.note}
            >
              <span>{s.label}</span>
              <small>
                {t ? `${t.price.toLocaleString()} (${t.changePct >= 0 ? "+" : ""}${t.changePct.toFixed(2)}%)` : s.note}
              </small>
            </button>
          );
        })}
      </nav>

      <div className="toolbar">
        <div className="group" aria-label="Timeframe">
          {INTERVALS.map((i) => (
            <button key={i} className={i === interval ? "active" : ""} onClick={() => setInterval(i)}>
              {i}
            </button>
          ))}
        </div>
        <div className="group" aria-label="Drawing tools">
          {TOOLS.map((t) => (
            <button key={t.id} className={t.id === tool ? "active" : ""} onClick={() => setTool(t.id)}>
              {t.label}
            </button>
          ))}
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
        <div className="group" aria-label="Indicators">
          <button className={showEma ? "active" : ""} onClick={() => setShowEma(!showEma)}>EMA</button>
          <button className={showRsi ? "active" : ""} onClick={() => setShowRsi(!showRsi)}>RSI</button>
        </div>
      </div>

      <div className="symbol-line">
        <strong>{info.label}</strong> · {interval}
        {last && <> · last {last.close.toLocaleString()}</>}
        <span className="note">{info.note}</span>
      </div>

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

      <footer>
        Charting and research only — no order placement, no profitability claims.
        Gold is a PAXG token proxy, not spot XAUUSD. Data may be delayed or interrupted.
      </footer>
    </div>
  );
}

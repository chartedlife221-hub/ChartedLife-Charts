import { useCallback, useEffect, useRef, useState } from "react";
import {
  atrSeries, distanceToSegment, emaSeries, fibPrices, indexToTime, priceToY,
  rsiSeries, timeToIndex, yToPrice,
  type Anchor, type Candle, type Drawing, type DrawingKind, type Interval,
} from "@chartedlife/chart-engine";

export type Tool = "cursor" | DrawingKind;

interface Props {
  candles: Candle[];
  interval: Interval;
  tool: Tool;
  drawings: Drawing[];
  onDrawingsChange: (d: Drawing[]) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  showEma: boolean;
  showRsi: boolean;
}

const UP = "#26a69a";
const DOWN = "#ef5350";
const GRID = "#1e2530";
const TEXT = "#8b98a9";
const DRAW_COLOR = "#f0b90b";

interface View { visible: number; endOffset: number }
interface Hover { x: number; y: number; index: number; price: number }

export function ChartCanvas(p: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  const [view, setView] = useState<View>({ visible: 120, endOffset: 0 });
  const [hover, setHover] = useState<Hover | null>(null);
  const pendingRef = useRef<Anchor | null>(null);
  const dragRef = useRef<{ x: number; view: View } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(280, r.width), h: Math.max(280, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geom = useCallback(() => {
    const axisW = 64;
    const plotW = size.w - axisW;
    const rsiH = p.showRsi ? Math.floor(size.h * 0.16) : 0;
    const volH = Math.floor(size.h * 0.12);
    const priceH = size.h - rsiH - volH - 22;
    const end = Math.max(1, p.candles.length - view.endOffset);
    const start = Math.max(0, end - view.visible);
    const slice = p.candles.slice(start, end);
    let min = Infinity;
    let max = -Infinity;
    let volMax = 0;
    for (const c of slice) {
      min = Math.min(min, c.low);
      max = Math.max(max, c.high);
      volMax = Math.max(volMax, c.volume);
    }
    if (!isFinite(min)) { min = 0; max = 1; }
    const pad = (max - min) * 0.07 || 1;
    const scale = { min: min - pad, max: max + pad, top: 8, height: priceH - 16 };
    const step = plotW / Math.max(1, view.visible);
    const xForIndex = (i: number) => (i - start + 0.5) * step;
    const indexForX = (x: number) => start + x / step - 0.5;
    return { axisW, plotW, rsiH, volH, priceH, start, end, slice, scale, step, volMax, xForIndex, indexForX };
  }, [p.candles, p.showRsi, size, view]);

  const anchorAt = useCallback((x: number, y: number): Anchor => {
    const g = geom();
    return {
      time: indexToTime(p.candles, p.interval, g.indexForX(x)),
      price: yToPrice(g.scale, y),
    };
  }, [geom, p.candles, p.interval]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || p.candles.length === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.w * dpr;
    canvas.height = size.h * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0b0e13";
    ctx.fillRect(0, 0, size.w, size.h);
    const g = geom();
    const fmt = (v: number) => (v >= 100 ? v.toFixed(2) : v >= 1 ? v.toFixed(4) : v.toPrecision(4));

    // Grid + price axis
    ctx.font = "11px system-ui, sans-serif";
    for (let i = 0; i <= 6; i++) {
      const price = g.scale.min + ((g.scale.max - g.scale.min) * i) / 6;
      const y = priceToY(g.scale, price);
      ctx.strokeStyle = GRID;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.plotW, y); ctx.stroke();
      ctx.fillStyle = TEXT;
      ctx.fillText(fmt(price), g.plotW + 6, y + 4);
    }
    // Time axis (sparse)
    const labelEvery = Math.max(1, Math.floor(view.visible / 6));
    for (let i = g.start; i < g.end; i += labelEvery) {
      const c = p.candles[i];
      if (!c) continue;
      const d = new Date(c.time);
      const label = p.interval === "1d"
        ? d.toLocaleDateString([], { month: "short", day: "numeric" })
        : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      ctx.fillStyle = TEXT;
      ctx.fillText(label, g.xForIndex(i) - 16, size.h - 6);
    }
    // Volume
    const volTop = g.priceH;
    for (let i = g.start; i < g.end; i++) {
      const c = p.candles[i]!;
      const h = g.volMax ? (c.volume / g.volMax) * g.volH : 0;
      ctx.fillStyle = c.close >= c.open ? "rgba(38,166,154,.45)" : "rgba(239,83,80,.45)";
      ctx.fillRect(g.xForIndex(i) - g.step * 0.32, volTop + g.volH - h, g.step * 0.64, h);
    }
    // Candles
    for (let i = g.start; i < g.end; i++) {
      const c = p.candles[i]!;
      const x = g.xForIndex(i);
      const color = c.close >= c.open ? UP : DOWN;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, priceToY(g.scale, c.high));
      ctx.lineTo(x, priceToY(g.scale, c.low));
      ctx.stroke();
      const y1 = priceToY(g.scale, Math.max(c.open, c.close));
      const y2 = priceToY(g.scale, Math.min(c.open, c.close));
      ctx.fillStyle = color;
      ctx.fillRect(x - g.step * 0.32, y1, g.step * 0.64, Math.max(1, y2 - y1));
    }
    // EMA lines
    if (p.showEma) {
      for (const [period, color] of [[20, "#42a5f5"], [50, "#ab47bc"]] as const) {
        const ema = emaSeries(p.candles, period);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        let started = false;
        for (let i = g.start; i < g.end; i++) {
          const v = ema[i];
          if (v == null) continue;
          const x = g.xForIndex(i);
          const y = priceToY(g.scale, v);
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    }
    // RSI pane
    if (p.showRsi) {
      const top = g.priceH + g.volH;
      const rsi = rsiSeries(p.candles, 14);
      ctx.strokeStyle = GRID;
      for (const level of [30, 70]) {
        const y = top + g.rsiH - (level / 100) * g.rsiH;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.plotW, y); ctx.stroke();
        ctx.fillStyle = TEXT;
        ctx.fillText(String(level), g.plotW + 6, y + 4);
      }
      ctx.strokeStyle = "#ffb74d";
      ctx.beginPath();
      let started = false;
      for (let i = g.start; i < g.end; i++) {
        const v = rsi[i];
        if (v == null) continue;
        const x = g.xForIndex(i);
        const y = top + g.rsiH - (v / 100) * g.rsiH;
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = TEXT;
      ctx.fillText("RSI 14", 6, top + 14);
    }
    // Drawings
    const xy = (a: Anchor) => ({
      x: g.xForIndex(timeToIndex(p.candles, p.interval, a.time)),
      y: priceToY(g.scale, a.price),
    });
    for (const d of p.drawings) {
      const A = xy(d.a);
      const B = xy(d.b);
      ctx.strokeStyle = d.id === p.selectedId ? "#ffffff" : d.color;
      ctx.fillStyle = d.color;
      ctx.lineWidth = d.id === p.selectedId ? 2 : 1.4;
      if (d.kind === "trendline") {
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      } else if (d.kind === "hline") {
        ctx.beginPath(); ctx.moveTo(0, A.y); ctx.lineTo(g.plotW, A.y); ctx.stroke();
        ctx.fillText(fmt(d.a.price), 6, A.y - 4);
      } else if (d.kind === "rectangle") {
        ctx.strokeRect(Math.min(A.x, B.x), Math.min(A.y, B.y), Math.abs(B.x - A.x), Math.abs(B.y - A.y));
      } else if (d.kind === "fib") {
        for (const { level, price } of fibPrices(d.a, d.b)) {
          const y = priceToY(g.scale, price);
          ctx.globalAlpha = 0.75;
          ctx.beginPath();
          ctx.moveTo(Math.min(A.x, B.x), y);
          ctx.lineTo(Math.max(A.x, B.x), y);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillText(`${level} · ${fmt(price)}`, Math.min(A.x, B.x) + 4, y - 3);
        }
      } else if (d.kind === "text") {
        ctx.font = "13px system-ui, sans-serif";
        ctx.fillText(d.text ?? "", A.x, A.y);
        ctx.font = "11px system-ui, sans-serif";
      }
      ctx.lineWidth = 1;
    }
    // Last price line
    const last = p.candles[p.candles.length - 1];
    if (last) {
      const y = priceToY(g.scale, last.close);
      ctx.strokeStyle = "rgba(240,185,11,.5)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(g.plotW, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#f0b90b";
      ctx.fillText(fmt(last.close), g.plotW + 6, y + 4);
    }
    // Crosshair
    if (hover) {
      ctx.strokeStyle = "rgba(139,152,169,.55)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hover.x, 0); ctx.lineTo(hover.x, size.h - 22);
      ctx.moveTo(0, hover.y); ctx.lineTo(g.plotW, hover.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [geom, hover, p.candles, p.drawings, p.interval, p.selectedId, p.showEma, p.showRsi, size, view.visible]);

  const localPos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const pickDrawing = (x: number, y: number): string | null => {
    const g = geom();
    const xy = (a: Anchor) => ({
      x: g.xForIndex(timeToIndex(p.candles, p.interval, a.time)),
      y: priceToY(g.scale, a.price),
    });
    for (let i = p.drawings.length - 1; i >= 0; i--) {
      const d = p.drawings[i]!;
      const A = xy(d.a);
      const B = xy(d.b);
      const dist = d.kind === "hline"
        ? Math.abs(y - A.y)
        : d.kind === "text"
          ? Math.hypot(x - A.x, y - A.y)
          : distanceToSegment(x, y, A.x, A.y, B.x, B.y);
      if (dist < 8) return d.id;
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const { x, y } = localPos(e);
    pointersRef.current.set(e.pointerId, { x, y });
    canvasRef.current?.setPointerCapture(e.pointerId);
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      return;
    }
    if (p.tool === "cursor") {
      const picked = pickDrawing(x, y);
      p.onSelect(picked);
      dragRef.current = { x, view };
      return;
    }
    const anchor = anchorAt(x, y);
    if (p.tool === "hline" || p.tool === "text") {
      const text = p.tool === "text" ? window.prompt("Note text") ?? "" : undefined;
      if (p.tool === "text" && !text) return;
      const d: Drawing = {
        id: crypto.randomUUID(), kind: p.tool, a: anchor, b: anchor,
        color: DRAW_COLOR, ...(text ? { text } : {}),
      };
      p.onDrawingsChange([...p.drawings, d]);
      p.onSelect(d.id);
      return;
    }
    if (!pendingRef.current) {
      pendingRef.current = anchor;
    } else {
      const d: Drawing = {
        id: crypto.randomUUID(), kind: p.tool, a: pendingRef.current, b: anchor, color: DRAW_COLOR,
      };
      pendingRef.current = null;
      p.onDrawingsChange([...p.drawings, d]);
      p.onSelect(d.id);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const { x, y } = localPos(e);
    const g = geom();
    setHover({ x, y, index: Math.round(g.indexForX(x)), price: yToPrice(g.scale, y) });
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x, y });
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [a, b] = [...pointersRef.current.values()];
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const ratio = pinchRef.current / Math.max(1, dist);
      pinchRef.current = dist;
      setView((v) => ({ ...v, visible: Math.max(20, Math.min(500, Math.round(v.visible * ratio))) }));
      return;
    }
    if (dragRef.current && p.tool === "cursor") {
      const dx = x - dragRef.current.x;
      const candlesMoved = Math.round(dx / Math.max(1, g.step));
      setView({
        visible: dragRef.current.view.visible,
        endOffset: Math.max(0, Math.min(p.candles.length - 20, dragRef.current.view.endOffset + candlesMoved)),
      });
    }
  };

  const endPointer = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    dragRef.current = null;
  };

  const hoverCandle = hover ? p.candles[hover.index] : undefined;
  const atr = atrSeries(p.candles, 14).at(-1);

  return (
    <div className="chart-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h, touchAction: "none", cursor: p.tool === "cursor" ? "grab" : "crosshair" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={() => setHover(null)}
        onWheel={(e) => {
          const factor = e.deltaY > 0 ? 1.12 : 0.89;
          setView((v) => ({ ...v, visible: Math.max(20, Math.min(500, Math.round(v.visible * factor))) }));
        }}
        onDoubleClick={() => setView({ visible: 120, endOffset: 0 })}
      />
      <div className="ohlc">
        {hoverCandle
          ? `O ${hoverCandle.open}  H ${hoverCandle.high}  L ${hoverCandle.low}  C ${hoverCandle.close}`
          : atr != null ? `ATR14 ${atr.toFixed(2)}` : ""}
      </div>
    </div>
  );
}

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { CHALLENGE_IDS, CLATS_STAGES } from "@chartedlife/clats-core";

/**
 * Market-data gateway. Plain Node http on purpose: the surface is three
 * GET endpoints, so a framework would add dependency/security weight for
 * no benefit. Future provider API keys (real XAUUSD/DXY) live ONLY here,
 * in server environment variables — never in the browser bundle.
 */

export const ALLOWED_SYMBOLS = ["BTCUSDT", "ETHUSDT", "PAXGUSDT"] as const;
export const ALLOWED_INTERVALS = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d", "1w"] as const;

const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 120;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, OPTIONS",
  });
  res.end(JSON.stringify(body));
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (req.method === "OPTIONS") return send(res, 204, {});
  if (req.method !== "GET") return send(res, 405, { error: "method_not_allowed" });
  if (rateLimited(req.socket.remoteAddress ?? "unknown")) {
    return send(res, 429, { error: "rate_limited" });
  }

  if (url.pathname === "/health") {
    return send(res, 200, {
      ok: true,
      service: "chartedlife-api",
      clats: { stages: CLATS_STAGES.length, challenges: CHALLENGE_IDS.length, status: "port-in-progress" },
    });
  }

  if (url.pathname === "/api/symbols") {
    return send(res, 200, {
      symbols: [
        { symbol: "BTCUSDT", label: "BTC / USDT", feed: "binance-live" },
        { symbol: "ETHUSDT", label: "ETH / USDT", feed: "binance-live" },
        { symbol: "PAXGUSDT", label: "GOLD (PAXG proxy — not spot XAUUSD)", feed: "binance-live-proxy" },
        { symbol: "DXY", label: "US Dollar Index", feed: "not-connected" },
      ],
    });
  }

  if (url.pathname === "/api/klines") {
    const symbol = url.searchParams.get("symbol") ?? "";
    const interval = url.searchParams.get("interval") ?? "";
    const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit") ?? 500) || 500));
    if (!(ALLOWED_SYMBOLS as readonly string[]).includes(symbol)) {
      return send(res, 400, { error: "symbol_not_allowed", allowed: ALLOWED_SYMBOLS });
    }
    if (!(ALLOWED_INTERVALS as readonly string[]).includes(interval)) {
      return send(res, 400, { error: "interval_not_allowed", allowed: ALLOWED_INTERVALS });
    }
    try {
      const upstream = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
        { signal: AbortSignal.timeout(10_000) },
      );
      if (!upstream.ok) return send(res, 502, { error: "upstream_error", status: upstream.status });
      const rows = (await upstream.json()) as unknown[][];
      const candles = rows.map((r) => ({
        time: r[0], open: Number(r[1]), high: Number(r[2]),
        low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]),
      }));
      return send(res, 200, { symbol, interval, candles });
    } catch {
      return send(res, 502, { error: "upstream_unreachable" });
    }
  }

  return send(res, 404, { error: "not_found" });
}

export function createApiServer(): Server {
  return createServer((req, res) => {
    handle(req, res).catch(() => send(res, 500, { error: "internal" }));
  });
}

# ChartedLife Charts

Own live charting system, built so CLATS (Charted Life Advanced Trading
System) can run on charts we own — no TradingView subscription gate.
**Charting and research only: no order placement, no profitability claims.**

## Founding vision
ChartedLife Charts began as an alternative to TradingView's free
experience — distracting advertisements, usage limitations and
restrictions on drawings for free users. The aim is more freedom and
a better charting experience for an international trading audience.
Arabic and English are supported today; more languages are planned.
It is not yet a complete TradingView replacement.

In-app **Trust & data sources** page (footer/profile, `#trust`,
English/Arabic interface): honest data sources (Binance spot/perp,
GOLD perpetual not spot, DXY not connected, tab-open alerts,
drawings up to 500/symbol never the paywall, export/delete, beta
terms) plus an honest comparison vs TradingView Basic (free) —
drawings stay, free Volume Profile/Anchored VWAP, phone/Arabic;
TradingView ahead on data breadth, Pine/community and server
alerts. Basic figures checked Dec 2026; plans change. No ads on
Charts; not a complete TradingView replacement.

## What works today (v0.36.15 beta)
- XAUUSD spot personal-use only: Sifting Free key behind owner gate
  (personal flag + signed-in allowlisted owner; proxy verifies
  Supabase JWT + allowlist secret, key server-side only). Guests and
  other accounts see setup-required; not public display. GOLD
  XAUUSDT perp unchanged for everyone.
- Calendar & news lite: indicative recurring-pattern macro dates computed on-device (weekly US jobless claims, first-Friday Employment Situation, mid-month CPI/PPI windows) plus link-outs to official BLS/BEA/Federal Reserve calendars and press pages. Not live, not an official schedule, no headlines scraped or republished — no free source grants those display rights at $0. Replay journal depth: win/loss + R stats (expectancy, avg win/loss), CSV + JSON export, tags + CLATS episode tags. Saved custom-formula library: named formulas (safe parser, no eval), apply/delete, local + settings sync. Screener RSI column no longer clips in portrait.
- R2-B desktop depth: 6-pane grid + colour-linked panes, screener-lite over Binance catalog snapshot (RSI/%/volume, top-200 by volume, RSI daily top-40, tap opens; client snapshot, not live whole-market), pitchfork + fib channel (19 drawing tools), TradingView layout/drawings JSON honestly refused as undocumented (watchlist TXT + own JSON import remain). Server alerts still flag-off/not live.
- PWA: installable app (manifest + two-tier logo: tier-1 HD rendered header/og/app icons, tier-2 silhouette favicon, theme = tile navy), offline cached shell with honest offline/stale label, update prompt; market data is never cached or shown as live offline.

- Live candlestick charts: **40 curated symbols** (BTC, ETH, SOL, XRP,
  DOGE, ADA and other majors, Binance public feed) plus the **full
  Binance spot catalog** in search (USDT/USDC pairs, TRADING status
  only, fetched browser-direct from exchangeInfo and cached 6h on
  device; a saved catalog past 6h is labelled possibly out of date
  until it refreshes, and a failed catalog fetch retries when search
  is reopened; 24h-volume liquidity filter with a low-liquidity badge
  under ~$100k/day in search, watchlist, header, chart symbol line
  and Pulse — exact ticker matches still show, badged; unknown volume
  is never labelled).
  **GOLD via Binance XAUUSDT perpetual** (clearly labeled — tracks gold,
  *not* spot XAUUSD, trades 24/7), PAXG and XAUT gold tokens (labelled
  tokens, *not* spot XAUUSD; the not-spot note stays beside the price
  and after validation in search, watchlist and the symbol line,
  EN/AR; XAUT is checked against Binance on first tap or share-link
  landing before it can be watchlisted),
  **DXY** in the watchlist with an honest "feed not connected" state.
  Prices format at each pair's Binance tickSize precision once the
  catalog has loaded (magnitude fallback before that).
- Best-of-best (v0.30): compare % overlay + ratio (own scale,
  labelled), Renko (brick 0.5% of last close) + Baseline chart
  types, custom interval aggregation (e.g. 90m/3d, labelled),
  data window + visible CSV export, indicator/drawing-style
  templates, favourite-tools bar, watchlist price sort + volume
  column + heatmap-lite, replay paper journal (export CSV, paper
  only), deterministic alert-explanation card.
- Saved layouts (up to 20) with 1/2/4/6-chart grid (6 = 3×2 wide / 2×3 tall, colour-linked symbol sync) on desktop
  (>=900px; phone stays single-chart honestly and remembers the
  grid), each pane its own symbol/timeframe + per-symbol drawings,
  optional synced crosshair time, desktop keyboard
  shortcuts with ? help, branded snapshot share (share sheet / copy /
  download PNG + link with split/layout name), watchlist sections,
  % sort, 24h hourly sparklines and a docked column on wide screens.
- Import/export: own data export (JSON) re-imports round-trip
  (drawings/watchlist/layouts/alerts, preview first, drawings merge
  by default — replace only after separate confirmation),
  per-symbol drawings JSON export, and TradingView watchlist
  CSV/text import (e.g. `BINANCE:BTCUSDT`) mapped against the
  Binance catalog with unmapped symbols reported, never guessed
  (spot XAUUSD does not silently become the gold perpetual).
- Timeframes 1m-1M (13 intervals incl. monthly), desktop range
  presets (1D/5D/1M/3M/1Y/All visible range) + go-to-date, 1,000 candles + pan-left backfill to 5,000 + live updates,
  reconnect with backoff, connection status, visible error states.
- Own canvas chart engine: smooth pan, cursor-anchored wheel zoom,
  midpoint-anchored pinch zoom, +/- zoom buttons, double-tap reset,
  price-axis and time-axis drag scaling, crosshair + OHLC, volume,
  EMA 20/50, RSI 14, ATR readout. Indicator library (20 kinds,
  search-and-add, up to 12 instances): EMA, SMA, Bollinger, VWAP,
  Ichimoku Cloud, Supertrend, RSI, MACD, ATR, Stochastic, ADX, CCI,
  Williams %R, OBV, Anchored VWAP, Visible Volume Profile (POC/VAH/VAL), VWAP Bands (UTC day), RSI Divergence (confirmed pivots), SMC-lite (BOS/CHoCH + order-block lite, heuristic not advice), Formula lite (EMA/SMA/RSI arithmetic, safe parser, no code execution). Object tree (desktop dock tab, phone tools
  sheet) lists drawings/indicators/alerts with hide/lock/delete.
- Live candle countdown (legend + price-axis chip), last-price line with
  tick flash, highlighted live candle, "go to realtime" button.
- Symbol switching TradingView-style: top-bar symbol search (curated
  built-ins, the live Binance spot catalog, English/Arabic aliases
  such as الذهب/بيتكوين (Arabic names with or without ال, e.g.
  الكاردانو/كاردانو), plus any typed Binance spot pair — type `SOL`
  or `SOLUSDT`; typed pairs validated against Binance before
  switching, honest error for invalid tickers; a share link landing
  on an unverified pair or XAUT runs the same Binance check on
  landing and watchlist add stays gated until it passes; if the
  catalog fetch fails the sheet says so, popular + typed search still
  work, and reopening search retries the fetch) and a
  toggleable watchlist drawer (named multi-lists up to 10, move symbol between lists, alert-from-row quick cross alert, live price/24h %, add/remove, persisted + synced).
  No symbol tabs on the chart page.
- Drawing tools: trendline, ray, extended line, horizontal/vertical
  line, arrow, parallel channel (draggable offset handle), rectangle,
  ellipse (Shift = circle), triangle, arc (3-point curve), ready-made Fibonacci (drag
  swing-to-swing, levels auto-drawn), Fibonacci extension (3-point),
  measure (price/%/bars readout, persistent),
  long/short position (entry/target/stop zones with R:R and % labels
  anchored to the drawing; analysis only, no orders, no profit claim),
  text. Magnet mode snaps drawing points to candle OHLC; multi-select via Shift-click, long-press, or Shift-drag box-select with group move/delete. Drag-draw with live preview, auto-return to cursor after placing,
  drag endpoints/body to adjust, anchored to time+price, persisted
  per symbol across timeframes (up to 500 per symbol —
  drawings are never the paywall, never claim unlimited).
- Drawing styles: 10-color palette, line width 1/2/3, solid/dashed/dotted.
  Applies to the next drawing (default persisted) and live to the
  selected drawing; stored per drawing, legacy drawings load with defaults.
- Dark, mobile-responsive; tool/style rows scroll horizontally on phones.
- Alerts (tab open only live today; server push in beta setup, flag-gated off until VAPID + Edge Function deploy + real-device test — see supabase/README-server-alerts.md): price cross/touch,
  %-move, trendline-touch that follows the line's value over time, and
  RSI-cross (custom period/threshold) checked while that symbol's
  chart is open. Indicator settings per instance (periods, source
  close/open/high/low/hl2/hlc3, reset to defaults), persisted + synced.
- **Ask CLATS (v0.8.0):** a trading-only chat beside the chart. Ask for
  support and resistance, trendlines, channels, order blocks, FVG,
  liquidity or structure on any timeframe, or a full analysis, and CLATS
  draws it and explains it. It never tells you to buy or sell.
- **CLATS marks (v0.7.0, Phase 1):** Indicators → CLATS marks draws
  swings-based structure (BOS / CHoCH), order blocks, fair value gaps,
  equal highs/lows and support/resistance on their own locked layer.
  Tap a mark for why it was drawn. Analysis only: no direction, entry,
  stop or target, and nothing is saved.
- Hardening (v0.3.1): local-storage values are validated with per-item
  fallback (corrupt/old data cannot crash the app); candles carry a
  closed flag, WebSocket reconnect backfills missed candles from REST,
  and any remaining gap is shown as a "data gap" indicator instead of
  being hidden; CLATS `survives()` requires exactly one result per
  challenge.

## Architecture

npm-workspaces monorepo — see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
and [SECURITY.md](SECURITY.md).

| Path | What |
| --- | --- |
| `apps/web` | React + TypeScript + Vite frontend |
| `apps/api` | Node + TypeScript market-data gateway (plain http, allowlisted proxy) |
| `packages/chart-engine` | Typed indicators/drawing/geometry core + unit tests |
| `packages/clats-core` | CLATS types + Phase 1 marks (S0-S2: structure, zones, levels), trendlines/channels and the Ask CLATS request reader — no signals |

## Local development

Requires Node 20+.

```bash
npm install
npm run dev        # web on http://localhost:5173
npm run dev:api    # API gateway on http://localhost:8787 (optional)
npm run typecheck
npm test
npm run build
```

## Deployment

- **Web:** GitHub Pages, deployed **manually by the owner only**:
  Actions → "Deploy web to GitHub Pages" → Run workflow, branch `main`.
  Pushes never deploy by themselves. The workflow refuses to release
  anything except `main` and runs typecheck + all tests before upload.
  Release procedure: (1) implementer reports the final commit SHA,
  (2) owner confirms that commit is on `main`, (3) owner confirms the
  CI `verify` check is green for it, (4) owner runs the deploy workflow
  on `main`, (5) reviewers check the live site.
- **API:** deploy `apps/api` to any Node host when provider feeds need
  keys; set secrets in that host's environment, never in this repo.
- **CI:** `.github/workflows/ci.yml` runs `npm ci`, typecheck, tests and
  build on every push to `main` and every PR. CodeQL
  (`.github/workflows/codeql.yml`) runs on push, PR and weekly.
  Dependabot watches npm and Actions. All workflow actions are pinned
  to full commit SHAs. Owner: enable branch protection on `main`
  requiring the `verify` check and blocking force pushes (SECURITY.md).

## Data-source honesty

BTC/ETH are real live Binance prices. Gold is Binance's XAUUSDT perpetual
contract: it tracks the gold price closely but is not spot XAUUSD, can
differ by a small basis, and keeps trading on weekends when spot is closed.
PAXG/XAUT are gold-backed tokens, also not spot XAUUSD. The spot catalog
is cached on device for 6h; a stale saved catalog is labelled as such,
and low-liquidity badges reflect known 24h volume at last catalog fetch.
DXY has no connected feed yet and the
UI says so instead of faking data. Feeds may be delayed or interrupted
(e.g. regional HTTP 451); the UI surfaces that.

## Bundle size (measured, v0.32.0 production build)

Honest numbers from `npm run build` (vite) on 2026-12-22:
JS 894.27 kB minified / 266.93 kB gzip, CSS 119.21 kB / 21.75 kB
gzip, HTML 3.79 kB / 1.19 kB gzip — about 290 kB gzip total
(v0.32.0 measured; `npm run perf` writes PERFORMANCE.json with
engine compute at 500/2,000/5,000 candles — no browser FPS claim).
It is a single JS chunk (vite warns >500 kB); code-splitting is
roadmap work, not done. No runtime FPS/memory claim is made here —
bundle size is what was measured. Grid panes with identical
symbol+interval share one REST request and one WebSocket
(feed dedupe), so a 4-pane grid does not open four duplicate
streams for the same series.

## Roadmap

1. Spot XAUUSD + DXY through the API gateway (provider key server-side).
   Free provider tiers do not allow public display; this needs a paid
   display licence (owner decision).
2. Code-split the web bundle (single JS chunk today, see below).
3. Port CLATS engines into `packages/clats-core` in stages (S0-S2 marks
   done in v0.7.0), journaling
   Stage 3 hypothetical plans from day one; Shadow validation on 5m/15m
   before any authority switch.
4. Saved layouts, trade journal. (Price/drawing-touch alerts and
   Google cloud sync already ship in beta; alerts evaluate only
   while the tab is open — no server/push alerts yet.)

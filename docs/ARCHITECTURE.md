# Architecture

## Layout

```
apps/web            React + TypeScript + Vite frontend (GitHub Pages)
apps/api            Node + TypeScript market-data gateway (plain http)
packages/chart-engine  Typed candle/indicator/drawing/geometry core + tests
packages/clats-core    CLATS Decision OS typed skeleton (port in progress)
docs/               Architecture and decisions
.github/workflows   CI, Pages deploy, CodeQL
```

npm workspaces tie it together. The chart engine is framework-free so the
same code can later power a multi-chart grid, a journal, or backtests.

## Why plain Node http for the API?

The gateway surface is three GET endpoints (`/health`, `/api/symbols`,
allowlisted `/api/klines` proxy). A framework would add dependency and
attack surface for no benefit today. If auth, accounts, or many routes
arrive, adopt Fastify then — behind the same endpoint contract.

## Data flow

- Browser → Binance public REST/WebSocket directly for BTC/ETH/PAXG
  (no key needed, nothing secret to leak).
- Browser → API gateway (when deployed) for provider feeds that need keys:
  real spot XAUUSD and DXY. Keys exist only in gateway environment
  variables; the browser never sees them.
- Drawings persist in `localStorage` per symbol+timeframe, anchored to
  time+price (never pixels), so pan/zoom/reload keep them correct.
  Stored watchlist/style/drawings are validated on load with per-item
  fallback (`packages/chart-engine/src/validate.ts`); corrupt or
  old-format values degrade to defaults instead of crashing the app.
- Candles carry a `closed` flag (WebSocket `k.x`; REST close time in
  the past). On WebSocket reconnect the app refetches from the last
  candle and merges by open time (`mergeCandles`); a closed candle is
  never overwritten by a partial, and remaining gaps are surfaced in
  the UI as a "data gap" indicator. CLATS logic must only consume
  closed, gap-free candles.

## SHA-256 vs encryption (using the right tool)

- **SHA-256 is hashing**: a one-way fingerprint. It proves integrity
  (data unchanged), it does not hide data. Uses here: dependency integrity
  hashes in `package-lock.json`, signed-commit verification, future
  journal/record fingerprints.
- **TLS (HTTPS/WSS) is encryption in transit**: it hides data on the wire.
  All feeds use it.
- **AES is encryption at rest**: for future stored secrets/layouts if the
  API gains accounts. Passwords, if ever added, use Argon2/bcrypt —
  never plain SHA, which is far too fast for password storage.

## Security controls in place

Strict TypeScript, CSP with no inline scripts (meta-delivered, so
`frame-ancestors` has no effect — see SECURITY.md), allowlisted API
proxy, rate limiting, security headers, minimal Actions permissions
with actions pinned to full commit SHAs, Dependabot, CI + CodeQL on
push/PR, secret-free repo (`.env.example` documents names only).
Pages deployment is manual, owner-triggered, `main`-only, and gated on
typecheck + tests; pushes never deploy. Owner-side: branch protection
requiring the CI `verify` check + signed commits (see SECURITY.md).

## CLATS port plan

`packages/clats-core` holds the stage/challenge/lifecycle types and,
since v0.7.0, Phase 1 marks (`marks.ts`, S0-S2): swings, structure,
order blocks, fair value gaps, liquidity and levels. Marks are computed
in the browser from closed, gap-free candles, shown on a locked layer,
and never persisted. Port order: S0 facts → S1 context → S2 understanding → S3 hypotheses →
11 challenges → lifecycle, journaling Stage 3 hypothetical plans from day
one, validated in Shadow on 5m/15m before any authority switch. No signal
is shown until that validation exists.

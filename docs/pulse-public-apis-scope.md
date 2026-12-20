# Pulse Public APIs Scope — Frankfurter + CoinGecko/CoinCap

Date: 2026-12-17 (Asia/Kuwait). Status: scoped, no code yet. Budget: $0 hard.
Source directory: https://github.com/public-apis/public-apis (MIT list; listing ≠ licence).

## Verdicts

| API | Verdict | One-line reason |
|---|---|---|
| Frankfurter v2 (blended) | **GO** | No key, CORS `*`, no quotas, blended rates free for commercial use, KWD covered |
| CoinGecko keyless / Demo | **NO-GO at $0** | Keyless ~5 calls/min shared-IP, not for production; Demo/keyless carry **no commercial rights** — paid plan required |
| CoinCap v3 | **NO-GO at $0** | Key required on every plan (500 credits/mo free); key would sit exposed in browser; display terms unverified |
| CoinPaprika free (checked as alternative) | **NO-GO at $0** | No key, 20k calls/mo/IP, `/v1/global` has BTC dominance — but free plan is personal-use only; commercial from $99/mo |

Charts is heading to a paid founder offer, so "free for personal use" APIs are
treated as commercial use from day one. That single rule kills every free
dominance source found. Dominance/total-market-cap is deferred until revenue
covers a paid licence (cheapest clean route: CoinGecko Basic, ~$29/mo billed
yearly at check time) — do not ship it on a personal-use tier and hope.

## Frankfurter — verified facts (2026-12-17)

- Base: `https://api.frankfurter.dev/v2` — `/v2/rates?base=USD&quotes=...`,
  `/v2/rate/{base}/{quote}`, optional `from`/`to` range, `providers=` filter.
- Auth: none. CORS: `access-control-allow-origin: *` (browser-direct OK).
- Limits: no quotas / no daily or monthly caps; rate-limited only to prevent
  abuse (no published number). Self-hostable (MIT code, Docker) as escape hatch.
- Licence: code MIT. **Blended rates are Frankfurter's own calculation and free
  to use, including commercially.** Direct single-provider queries remain under
  that provider's terms — so Charts uses the **blended default only**, never
  `providers=ecb` etc.
- Coverage: ~220 currencies from 100+ central banks/official sources.
  **KWD: yes** — listed 1991–present, 52 providers. (ECB alone does not publish
  KWD; the blend is what makes KWD work — another reason to stay blended.)
- Freshness: **daily reference rates**, not live quotes. Sources publish on
  working days; weekends/holidays return the last fixing. Every response
  carries a `date` — the UI must show it.
- Attribution: not legally required for blended rates; still credit
  "FX reference: Frankfurter (daily)" in Pulse for honesty.

## CoinGecko — verified facts (2026-12-17)

- Keyless: `https://api.coingecko.com/api/v3/global` returns total market cap,
  BTC/ETH dominance (`market_cap_percentage`), 24h change. No key/signup.
- Keyless limit: ~5 calls/min, IP-shared pool, dynamic; docs say designed for
  quick testing, **not recommended for production**, not suitable for polling.
- Attribution required for any display.
- **Licence blocker:** Demo (free key, 100/min, 10k/mo) and keyless include no
  commercial rights; attribution alone does not grant them. Commercial public
  display requires a paid plan (Basic+), with "Data powered by CoinGecko"
  attribution. Caching on paid plans must refresh ≥ every 24h; delete on
  termination.
- Conclusion: technically perfect data, legally a no at $0 for Charts.

## CoinCap — verified facts (2026-12-17)

- v3 at `rest.coincap.io/v3`; **all calls require a bearer token**, including
  free tier (500 credits/mo, 5 calls/min, no WebSocket). Keyless route is
  x402 pay-per-call in USDC — not $0.
- A browser-shipped key is public; 500 credits/mo shared across all users
  would exhaust immediately. No-go regardless of terms.

## Minimal Pulse additions (Frankfurter only)

Keep Pulse compact; add one FX row group, nothing else:

1. **USD/KWD reference** — `1 USD = 0.31xx KWD · daily reference · 17 Dec`
   plus inverse on tap/hover if space allows. KWD hint serves Kuwait users; product audience international, genuinely useful
   for converting gold/crypto prices mentally.
2. **KWD price hint for hero symbol** (optional, same data): hero price ×
   USD/KWD shown small, labelled "≈ KWD (daily FX ref)". Never presented as a
   live KWD quote.
3. **USD Basket (proxy)** — own calculation from blended daily rates for
   EUR, JPY, GBP, CAD, SEK, CHF vs USD, geometric mean, shown as day change %
   and level rebased to 100 on first fetch date stored locally.
   - Label exactly: **"USD Basket — daily reference proxy, not DXY"**.
   - Never call it DXY, never use ICE weights/branding claim; equal-weight
     geometric basket is our own index and must be described as such.
   - Needs two dates: one `/v2/rates` range call (from = 7 days ago, to =
     today) and take last two distinct fixing dates. Handles weekends.

Out of scope: dominance, total market cap, trending, news, any keyed API,
any server poller, alerts on FX.

## Fetch, cache, fallback

- One request total: `GET /v2/rates?base=USD&quotes=KWD,EUR,JPY,GBP,CAD,SEK,CHF&from=<today-7d>&to=<today>`
  (verify exact v2 param shape against docs at build time; fixture-test it).
- Cache in localStorage with fetched-at + fixing date; TTL 6h; render cached
  instantly, refresh in background. Daily data ⇒ most opens = zero requests.
- Failure/offline/429/5xx: show last cached values with "FX ref · <date>"
  stale label; if no cache, hide the FX group entirely — Pulse must never
  show blank spinners, zeros, or invented rates.
- Validate response shape strictly (finite positive numbers, expected quotes,
  parseable date); anything else = treat as failure.
- CSP: add `https://api.frankfurter.dev` to `connect-src` only.
- Privacy page: add one line — browser contacts Frankfurter for FX reference
  rates (IP visible to them, no account/data sent).
- Tests: fixture response → KWD row, basket math (known inputs), weekend
  two-fixing selection, stale-cache render, malformed response hides group.
- Phone check: Pulse height growth ≤ one row group; no overflow at 360px.

## Honest labelling rules (non-negotiable)

- "Daily reference" + fixing date wherever FX appears. Not "live".
- USD Basket ≠ DXY, stated in UI, not just docs.
- KWD conversion is approximate (daily ref × live USD price mixes two clocks —
  say so in the tooltip/footnote).
- No dominance number until a licensed source exists; do not approximate
  dominance from Binance top-N and label it dominance.

## Go / no-go summary

- **GO:** Frankfurter blended v2 for USD/KWD + USD Basket proxy, as scoped.
- **NO-GO:** CoinGecko keyless/Demo, CoinCap, CoinPaprika free — all fail the
  $0 commercial-display licence test, not the technical test.
- Revisit dominance when Charts revenue exists: CoinGecko Basic paid plan,
  attribution "Data powered by CoinGecko", cache refresh < 24h, `/global`
  polled ≤ 1/min server- or client-cached.
